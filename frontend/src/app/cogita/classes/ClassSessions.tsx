/**
 * 2026-12-06 (Eigentümer: „lege ich in den Sitzungen eine Sitzung für eine Klasse an, sind alle Schüler darin; starte ich sie, macht
 * jeder auf dem Bildschirm seiner Klasse mit") — DIE SITZUNGEN DER KLASSE AUF IHRER SEITE (`ClassPage.tsx`) UND ÜBER ALLEN SEITEN
 * (`ClassSessionWatch`, in `App.tsx` um beide Werkstätten).
 *
 * <code>
 *   suchen       alle 4 s: offene Sitzungen, an denen die Klasse teilnimmt (`classTakes`: live, async, story, Spiel, Zawody, eine
 *                Stunde mit Code) — ein Konto über seine Sitzungen (die Wache: EIN Abruf für alle seine Klassen, nur solange der Tab
 *                zu sehen ist), eine Person ohne Konto über die ihres Platzes (`seatSessions`)
 *   Schlüssel    SELBST GERECHNET aus dem Schlüssel der Klasse (Konto: sein Ring; Platz: die Rolle, die ihm der Link der Klasse
 *                gab, `seatAreaKeys`), wie in der geführten Stunde — kein Code; als Rückfall der verpackte Schlüssel, den das Gerät
 *                der Lehrerin Plätzen gibt, in den Zawody die Freigabe der Leinwand (`grant`)
 *   anmelden     „join" mit dem eigenen Namen, von selbst, sobald die Sitzung zu sehen ist (versiegelt für die Przyjęcia der
 *                Klasse) — so steht man auf der Liste der Lehrerin, schon bevor sie beginnt; einmal je Gerät. Die Zawody treten mit
 *                ihrem eigenen Beitritt je Gerät bei (`ContestPlay` `auto`: der Name in der Klasse, ohne Formular)
 *   mitmachen    die Ansicht des Teilnehmers gleich hier; LÄUFT eine Sitzung, die alle zugleich spielen (live, Stunde, Spiel,
 *                Zawody), legt sie sich über die ganze Seite — auf der Seite der Klasse wie auf jeder anderen (Weltkarte, Nauka,
 *                kleine Werkstatt). Tippt man gerade in ein Feld, erst ein Hinweis mit „Jetzt mitmachen" und 10 s Countdown.
 *                Wartet sie (Warteraum), nur ein Hinweis mit „Öffnen". Im eigenen Tempo: auf Tippen
 *   danach       beendet: noch 20 s das Ergebnis über der Seite, dann zurück, wo man war; das eigene Ergebnis bleibt als Karte, bis
 *                man es wegklickt (höchstens drei Stunden); geschlossen: weg
 * </code>
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { myEpochKeys } from '../../areas/area';
import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { useMe, type Me } from '../../core/me';
import type { Who } from '../../core/session';
import { usePerson } from '../../pages/pagePerson';
import { loadSeatChats, seatIdentity } from '../../seats/seatChat';
import type { SeatView } from '../../seats/seatContext';
import { seatsExactly } from '../../seats/seatKeep';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { holderOfKeptSeat, holderOfMe, holderOfSeat, seatAreaKeys, seatPassOf, useLearner, type SeatPass } from '../holders';
import { intakeOf, type Holder } from '../learn';
import {
  loadSessions, openTitle, postEvents, sealForIntake, sealForSession, seatSessions, sessionKeyOf, SESSION_KIND_LABEL, unwrapForSeat,
  type Credentials, type SessionRow
} from '../live';
import { usePageBase } from '../pageBase';
import type { CogitaLibrary } from '../store';
import { myClasses } from './classes';
import { bareGuestName } from './classModel';
import { markClassMember } from './classMember';
import './classes.css';
import { AUTO_OPEN_KINDS, classSessionsOf, type ClassSessionShow } from './classSessionModel';
import { InClassOver } from '../../ui/stage/inStage';
import { useOverPage, useStage } from './stage';

const SessionPlay = lazy(() => import('../Sessions').then((m) => ({ default: m.SessionPlay })));
const ContestPlay = lazy(() => import('../contest/ContestPlay').then((m) => ({ default: m.ContestPlay })));

type Where = { readonly areaId: string; readonly libraryId: string };

/** Wer hier mitmacht: ein Konto (seine Person) oder ein Platz (ohne Konto). */
type Taker =
  | { readonly kind: 'account'; readonly me: Me; readonly id: string; readonly name: string }
  | { readonly kind: 'seat'; readonly pass: SeatPass; readonly seat: SeatView | null; readonly id: string; readonly name: string };

const POLL_MS = 4000;
/** So lange zählt der Hinweis herunter, wenn man gerade in ein Feld tippt (s). */
const COUNTDOWN_S = 10;
/** So lange bleibt eine beendete Sitzung über der Seite, bevor es zurückgeht (ms). */
const HOLD_MS = 20_000;
/** So oft liest die Wache die Klassen des Kontos neu (ms). */
const CLASSES_MS = 5 * 60_000;

/* Dasselbe Gerät wie in `Sessions.tsx` (`deviceId`): der Gastgeber nimmt Antworten nur vom Gerät der ersten Anmeldung an. */
const DEVICE = 'recreatio:cogita:device';
const deviceId = (): string => {
  try { let d = localStorage.getItem(DEVICE); if (d === null) { d = newId(); localStorage.setItem(DEVICE, d); } return d; } catch { return 'tab'; }
};

const JOINED = (sessionId: string, participant: string) => `recreatio:cogita:class-joined:${sessionId}:${participant.toLowerCase()}`;
const DISMISSED = 'recreatio:cogita:class-dismissed';
const tookHere = (sessionId: string, participant: string): boolean => { try { return localStorage.getItem(JOINED(sessionId, participant)) === '1'; } catch { return false; } };
const markTook = (sessionId: string, participant: string): void => { try { localStorage.setItem(JOINED(sessionId, participant), '1'); } catch { /* nur jetzt */ } };
const dismissedList = (): string[] => { try { return JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as string[]; } catch { return []; } };
const dismiss = (sessionId: string): void => { try { localStorage.setItem(DISMISSED, JSON.stringify([...dismissedList(), sessionId].slice(-50))); } catch { /* nur jetzt */ } };

/* -- Welche Klassen gerade ihre eigene Seite zeigen (dort steht die Sitzung schon — die Wache zeigt sie nicht doppelt) ------- */

const onPage = new Map<string, number>();
const pageListeners = new Set<() => void>();
let pageVersion = 0;
const pageChanged = (): void => { pageVersion += 1; for (const l of pageListeners) l(); };
function useOnPage(areaId: string): void {
  useEffect(() => {
    const k = areaId.toLowerCase();
    onPage.set(k, (onPage.get(k) ?? 0) + 1);
    pageChanged();
    return () => { const n = (onPage.get(k) ?? 1) - 1; if (n <= 0) onPage.delete(k); else onPage.set(k, n); pageChanged(); };
  }, [areaId]);
}
const usePageVersion = (): number => useSyncExternalStore((l) => { pageListeners.add(l); return () => { pageListeners.delete(l); }; }, () => pageVersion);

/** Die Adresse (nach der Raute) — die Wache lässt eine Sitzung in Ruhe, die man gerade selbst offen hat. */
function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => { const on = () => setHash(window.location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return hash;
}

/** Tippt man gerade in ein Feld (ausserhalb der Karte)? Dann reisst die Sitzung die Seite nicht weg. */
function typingNow(inside: Element | null): boolean {
  const a = document.activeElement;
  if (!(a instanceof HTMLElement) || (inside !== null && inside.contains(a))) return false;
  if (a.isContentEditable || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return true;
  return a instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(a.type);
}

/** Wer mitmacht — aus dem Konto oder aus dem Platz, den die Seite gewählt hat (`PersonProvider`) oder den dieser Browser hält. */
function useTaker(who: Who | null, aim: string | null): Taker | null {
  const me = useMe(who);
  const person = usePerson();
  const seat = person?.chosen?.kind === 'seat' ? person.chosen.seat : null;
  const kept = seat === null && who === null && aim !== null ? seatsExactly(aim)[0] ?? null : null;
  const asSeat = seat !== null || kept !== null;
  /* 2026-12-23 — P0.5 (B14): in der Sitzung der Klasse nur der Name — ein alter Name trug die Klasse in Klammern. */
  const seatName = bareGuestName(person?.chosen?.name ?? '');
  const [pass, setPass] = useState<SeatPass | null>(null);
  useEffect(() => {
    let alive = true;
    setPass(null);
    if (!asSeat) return undefined;
    void seatPassOf(seat, kept).then((p) => { if (alive) setPass(p); }, () => undefined);
    return () => { alive = false; };
  }, [seat?.token, kept]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo((): Taker | null => {
    if (asSeat) return pass === null ? null : { kind: 'seat', pass, seat, id: pass.seatId, name: seatName };
    if (me == null) return null;
    return { kind: 'account', me, id: me.person.id, name: me.names.get(me.person.id) ?? '' };
  }, [asSeat, pass, seat, seatName, me]);
}

type Found = { readonly rows: readonly SessionRow[]; readonly wrapped: ReadonlyMap<string, readonly { epoch: number; keySealed: string }[]> };
const NOTHING: Found = { rows: [], wrapped: new Map() };

/**
 * Die offenen Sitzungen der Klassen — alle 4 s neu; für einen Platz dazu die Schlüssel, die ihm das Gerät der Lehrerin gab. Eine
 * Klasse: nur ihr Bereich; mehrere (die Wache): EIN Abruf für alle. `quiet`: nur, solange der Tab zu sehen ist.
 */
function useClassSessions(taker: Taker | null, wheres: readonly Where[], quiet: boolean): Found {
  const [found, setFound] = useState<Found>(NOTHING);
  const sig = taker === null ? '' : `${taker.kind}:${taker.id}`;
  const places = wheres.map((w) => `${w.areaId}|${w.libraryId}`).join(',');
  useEffect(() => {
    if (taker === null || (taker.kind === 'account' && wheres.length === 0)) { setFound(NOTHING); return undefined; }
    let alive = true;
    let timer = 0;
    const look = async (): Promise<Found> => {
      if (taker.kind === 'seat') {
        const { sessions } = await seatSessions(taker.pass.token);
        return { rows: sessions.map((s) => s.session), wrapped: new Map(sessions.map((s) => [s.session.sessionId, s.keys])) };
      }
      const one = wheres.length === 1 ? wheres[0]! : null;
      return { rows: (await (one === null ? loadSessions() : loadSessions(one.areaId, one.libraryId))).sessions, wrapped: new Map() };
    };
    const tick = () => {
      window.clearTimeout(timer);
      const hidden = document.visibilityState === 'hidden';
      if (hidden && quiet) { timer = window.setTimeout(tick, POLL_MS); return; }
      void look().then((r) => { if (alive) setFound(r); }, () => undefined)
        .finally(() => { if (alive) timer = window.setTimeout(tick, hidden ? POLL_MS * 4 : POLL_MS); });
    };
    /* Wieder zu sehen: gleich nachsehen (eine Sitzung, die eben begann, öffnet sich nicht erst nach Sekunden). */
    const seen = () => { if (document.visibilityState === 'visible' && alive) tick(); };
    document.addEventListener('visibilitychange', seen);
    tick();
    return () => { alive = false; window.clearTimeout(timer); document.removeEventListener('visibilitychange', seen); };
  }, [sig, places, quiet]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

/**
 * DIE SITZUNGEN DER KLASSE, oben auf ihrer Seite — für Konten und für Personen ohne Konto (unter `WithSeat`/`PersonProvider`
 * der Seite). Nichts, solange keine läuft.
 */
export function ClassSessions({ where, who, aim, lib }: { where: Where; who: Who | null; aim: string; lib: CogitaLibrary | null | undefined }) {
  const taker = useTaker(who, aim);
  useOnPage(where.areaId);
  /* Ein Konto auf der Seite seiner Klasse: ab jetzt wacht die App über allen Seiten (`classMember.ts`). */
  useEffect(() => { if (who !== null && taker?.kind === 'account') markClassMember(who.accountId, true); }, [who, taker]);
  const wheres = useMemo(() => [where], [where.areaId, where.libraryId]); // eslint-disable-line react-hooks/exhaustive-deps
  const { rows, wrapped } = useClassSessions(taker, wheres, false);
  const [gone, setGone] = useState<readonly string[]>(dismissedList);
  if (taker === null) return null;
  const shown = classSessionsOf(rows, where, Date.now(), (id) => tookHere(id, taker.id), (id) => gone.includes(id));
  if (shown.length === 0) return null;
  /*
    2026-12-07 (Eigentümer: „während einer Sitzung automatisch in voller Grösse; sonst die Karte in voller Grösse") — auf der Seite der
    Klasse ist eine Sitzung entweder ganz da (über der ganzen Seite, jede Art, sobald sie läuft) oder ein kleiner Hinweis unten über
    der Karte — nie ein Kasten zwischen Kopf und Karte.
  */
  return (
    <div className="cl-watch is-page" data-class-sessions={shown.length}>
      <Cards shown={shown} taker={taker} wrapped={wrapped} lib={lib ?? null} watch page busy={false} onDismiss={(id) => { dismiss(id); setGone(dismissedList()); }} />
    </div>
  );
}

/**
 * 2026-12-06 (Eigentümer: „startet die Lehrerin die Zawody, öffnet sich die Sitzung auf jedem Gerät, das gerade die Karte erkundet —
 * wo Recreatio offen ist") — DIE WACHE ÜBER ALLEN SEITEN eines Kontos (`App.tsx`, um die ganze und die kleine Werkstatt): die
 * Sitzungen ALLER Klassen, in denen ich lerne — mit einem Abruf, nur solange der Tab zu sehen ist. Steht die Seite der Klasse offen,
 * zeigt sie die Sitzung selbst; hat man die Sitzung gerade selbst offen (ihre Adresse), lässt die Wache sie in Ruhe; ist man in
 * einer anderen Sitzung (Sesje, Zawody), nur ein Hinweis. (Eine Person ohne Konto ist ohnehin auf der Seite ihrer Klasse.)
 */
export default function ClassSessionWatch({ who }: { who: Who }) {
  const taker = useTaker(who, null);
  const [classes, setClasses] = useState<readonly Where[]>([]);
  useEffect(() => {
    let alive = true;
    const look = () => void myClasses(false).then((found) => {
      if (!alive) return;
      setClasses(found.flatMap((c) => c.bases.map((b) => ({ areaId: c.areaId, libraryId: b.libraryId }))));
      markClassMember(who.accountId, found.length > 0);
    }, () => undefined);
    look();
    const timer = window.setInterval(look, CLASSES_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, [who.accountId]);
  const { rows, wrapped } = useClassSessions(taker, classes, true);
  usePageVersion();
  const hash = useHash();
  const [gone, setGone] = useState<readonly string[]>(dismissedList);
  if (taker === null || classes.length === 0) return null;
  const elsewhere = /(^|\/)(sesje|zawody)(\/|\?|$)/.test(hash.replace(/^#\/?/, ''));
  const shown = classSessionsOf(rows, classes, Date.now(), (id) => tookHere(id, taker.id), (id) => gone.includes(id))
    .filter(({ row }) => !onPage.has(row.areaId.toLowerCase()) && !hash.toLowerCase().includes(row.sessionId.toLowerCase()));
  if (shown.length === 0) return null;
  return (
    <div className="cl-watch" data-class-watch={shown.length}>
      <Cards shown={shown} taker={taker} wrapped={wrapped} lib={null} watch busy={elsewhere} onDismiss={(id) => { dismiss(id); setGone(dismissedList()); }} />
    </div>
  );
}

/** Die Karten — die erste laufende, die alle zugleich spielen, darf sich über die Seite legen (nie zwei zugleich). */
function Cards({ shown, taker, wrapped, lib, watch, page = false, busy, onDismiss }: {
  shown: readonly { row: SessionRow; show: ClassSessionShow }[]; taker: Taker; wrapped: ReadonlyMap<string, readonly { epoch: number; keySealed: string }[]>;
  lib: CogitaLibrary | null; watch: boolean; page?: boolean; busy: boolean; onDismiss: (sessionId: string) => void;
}) {
  const first = busy ? null : shown.find(({ row, show }) => show === 'open' && row.state === 'running' && (page || AUTO_OPEN_KINDS.includes(row.kind)))?.row.sessionId ?? null;
  return (
    <>
      {shown.map(({ row, show }) => (
        <ClassSessionCard key={row.sessionId} row={row} show={show} taker={taker} wrapped={wrapped.get(row.sessionId) ?? []} lib={lib}
          watch={watch} page={page} mayOpen={row.sessionId === first} onDismiss={() => onDismiss(row.sessionId)} />
      ))}
    </>
  );
}

/** Die Schlüssel der Sitzung je Epoche — selbst gerechnet; für einen Platz notfalls aus dem verpackten. */
async function keysFor(taker: Taker, row: SessionRow, wrapped: readonly { epoch: number; keySealed: string }[]): Promise<Map<number, Uint8Array>> {
  const area = taker.kind === 'account'
    ? await myEpochKeys(taker.me.ring, row.areaId).catch(() => new Map<number, Uint8Array>())
    : await seatAreaKeys(taker.pass, row.areaId).catch(() => new Map<number, Uint8Array>());
  const keys = new Map<number, Uint8Array>();
  for (const [e, k] of area) keys.set(e, await sessionKeyOf(k, row.sessionId, e));
  if (taker.kind === 'seat' && !keys.has(row.epoch) && wrapped.length > 0) {
    const { identity } = await loadSeatChats(taker.pass.token);
    if (identity !== null) {
      const { wrapPrivateKey } = await seatIdentity(taker.pass.token, taker.pass.seatId, taker.pass.seatKey, identity);
      for (const w of wrapped) {
        if (keys.has(w.epoch)) continue;
        const key = await unwrapForSeat(row.sessionId, taker.pass.seatId, w.epoch, wrapPrivateKey, w.keySealed);
        if (key !== null) keys.set(w.epoch, key);
      }
    }
  }
  return keys;
}

function ClassSessionCard({ row, show, taker, wrapped, lib, watch, page = false, mayOpen, onDismiss }: {
  row: SessionRow; show: ClassSessionShow; taker: Taker; wrapped: readonly { epoch: number; keySealed: string }[]; lib: CogitaLibrary | null;
  /** Auf der Seite der Klasse: jede laufende Sitzung legt sich über die Seite (nicht nur die, die alle zugleich spielen). */
  page?: boolean;
  /** Die Wache (über einer anderen Seite): ohne Ansicht in der Karte — offen heisst über der ganzen Seite. */
  watch: boolean;
  /** Diese Karte darf sich von selbst öffnen (die erste laufende; nicht, während man in einer anderen Sitzung ist). */
  mayOpen: boolean;
  onDismiss: () => void;
}) {
  const t = useT();
  const contest = row.kind === 'contest';
  const together = AUTO_OPEN_KINDS.includes(row.kind);
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array> | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [joined, setJoined] = useState(() => tookHere(row.sessionId, taker.id));
  const [problem, setProblem] = useState<string | null>(null);
  /* Seite der Klasse: live, Stunde, Spiel, Zawody gleich offen; im eigenen Tempo auf Tippen. Die Wache: offen nur über der Seite. */
  const [open, setOpen] = useState(!watch && together);
  /* Über der ganzen Seite (von selbst, sobald sie läuft, oder auf Tippen in der Wache). */
  const [lifted, setLifted] = useState(false);
  /* „Ausblenden" über der Seite: dann bleibt sie in der Karte (Seite der Klasse) bzw. als Hinweis (Wache). */
  const [minimized, setMinimized] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [holdUntil, setHoldUntil] = useState<number | null>(null);
  const [, setNow] = useState(0);
  const self = useRef<HTMLElement | null>(null);
  /* Was der letzte Abruf der offenen Ansicht sagt (jede Sekunde bis 15 s) — die Liste kommt nur alle 4 s. */
  const [heard, setHeard] = useState<SessionRow['state'] | null>(null);
  const cred = useMemo<Credentials>(() => (taker.kind === 'seat' ? { seat: taker.pass.token, participant: taker.id.toLowerCase() } : { participant: taker.id.toLowerCase() }), [taker]);

  /* Die Schlüssel — neu, solange die Epoche der Sitzung fehlt (der Platz bekommt den verpackten vielleicht erst gleich). */
  const wrappedSig = wrapped.map((w) => w.epoch).join(',');
  useEffect(() => {
    if (keys?.has(row.epoch)) return undefined;
    let alive = true;
    void keysFor(taker, row, wrapped).then(async (k) => {
      if (!alive) return;
      setKeys(k);
      const key = k.get(row.epoch);
      /* Zawody: ohne den Schlüssel der Klasse gibt ihn die Leinwand frei (`grant`) — kein Problem. */
      if (key === undefined) { if (!contest) setProblem(t('cogitaClass.session.noKey')); return; }
      setProblem(null);
      const said = await openTitle(key, row);
      if (alive) setTitle(said);
    }, () => { if (alive) { setKeys(new Map()); if (!contest) setProblem(t('cogitaClass.session.noKey')); } });
    return () => { alive = false; };
  }, [row.sessionId, row.epoch, taker, wrappedSig]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Von selbst anmelden — einmal je Gerät; geht es nicht, beim nächsten Blick wieder. (Die Zawody treten selbst bei.) */
  const joining = useRef(false);
  const key = keys?.get(row.epoch);
  useEffect(() => {
    if (contest || joined || show !== 'open' || key === undefined || joining.current) return;
    joining.current = true;
    void (async () => {
      const intake = await intakeOf(row.areaId).catch(() => null);
      const eventId = newId();
      const body = { participant: taker.id, name: taker.name.trim() || t('cogitaViewsStats.sess.participant'), team: null, device: deviceId() };
      const sealed = intake !== null ? await sealForIntake(intake, eventId, body) : await sealForSession(key, eventId, body);
      await postEvents(row.sessionId, [{ eventId, kind: 'join', epoch: intake !== null ? 0 : row.epoch, sealed }], cred);
      markTook(row.sessionId, taker.id);
      setJoined(true);
    })().catch((e: unknown) => { console.warn('class session: join failed', e); }).finally(() => { joining.current = false; });
  }); // eslint-disable-line react-hooks/exhaustive-deps

  /* Was die Liste als Ende sagt, gilt auch ohne offene Ansicht (die sonst den Zustand meldet). */
  const state = row.state === 'finished' || row.state === 'closed' ? row.state : heard ?? row.state;
  const running = state === 'running';
  const ended = state === 'finished' || state === 'closed';
  /* Sie läuft und alle spielen zugleich: über die Seite legen — tippt man gerade, erst der Hinweis mit dem Countdown. */
  const wants = mayOpen && show === 'open' && running && (together || page) && !minimized && !lifted;
  useEffect(() => {
    if (!wants) { setCountdown(null); return undefined; }
    if (countdown === null) {
      if (typingNow(self.current)) setCountdown(COUNTDOWN_S);
      else setLifted(true);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      if (countdown > 1) setCountdown(countdown - 1);
      else if (typingNow(self.current)) setCountdown(COUNTDOWN_S);
      else { setCountdown(null); setLifted(true); }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [wants, countdown]);
  const over = lifted && !minimized && (show === 'open' || ended);
  /* Endet sie über der Seite, bleibt das Ergebnis noch 20 s — dann zurück, wo man war. */
  const wasOver = useRef(false);
  useEffect(() => {
    if (over && !ended) { wasOver.current = true; return; }
    if (ended && wasOver.current && holdUntil === null) { wasOver.current = false; setHoldUntil(Date.now() + HOLD_MS); }
  }, [over, ended, holdUntil]);
  useEffect(() => {
    if (holdUntil === null) return undefined;
    const timer = window.setInterval(() => { setNow(Date.now()); if (Date.now() >= holdUntil) { setHoldUntil(null); setLifted(false); setMinimized(true); } }, 1000);
    return () => window.clearInterval(timer);
  }, [holdUntil]);
  const holding = holdUntil !== null && !minimized;
  /* 2026-12-07 — oben liegt nur das Jüngste (`stage.ts`): kam danach die geführte Stunde, wartet diese Sitzung als Hinweis. */
  const [bumped, setBumped] = useState(0);
  const since = Math.max(bumped, Date.parse(row.updatedAt) || 0);
  const top = useStage(`session:${row.sessionId}`, over || holding, since);
  const behind = (over || holding) && !top;
  const full = (over || holding) && top;
  /* 2026-12-26 — also over the pupil's map in full size; what only waits is a line over it. */
  useOverPage(full ? 'over' : watch ? 'call' : null);
  const lift = () => { setCountdown(null); setMinimized(false); setLifted(true); setBumped(Date.now()); };
  const back = () => { setHoldUntil(null); setLifted(false); setMinimized(true); };

  const head = show === 'done' ? t('cogitaClass.session.done')
    : running ? t('cogitaClass.session.running')
    : state === 'paused' ? t('cogitaClass.session.paused')
    : ended ? t('cogitaClass.session.done')
    : t('cogitaClass.session.lobby');
  /*
    Die Zawody treten nur über ihre eigene Ansicht bei (Gerät, Paar, Freigabe): in der Wache steht sie verborgen schon im Warteraum —
    so ist man auf der Liste der Lehrerin (und „Start" geht), auch wenn niemand die Seite der Klasse offen hat.
  */
  const hiddenJoin = watch && contest && !full && show === 'open' && !ended;
  const body = (contest ? keys !== null : key !== undefined && keys !== null && (joined || show === 'done'))
    && (full || hiddenJoin || (!watch && (open || show === 'done')));
  const cls = `cl-session${running ? ' is-running' : ''}${show === 'done' ? ' is-done' : ''}${full ? ' is-full' : ''}${watch && !full ? ' is-banner' : ''}`;
  /* Der Knopf der Karte: zurück (nach dem Ende) · ausblenden (über der Seite) · Ergebnis/schliessen · öffnen/mitmachen. */
  let action: ReactNode;
  if (behind) {
    action = <button type="button" className="wk-btn" onClick={lift} data-class-session-front="">{t('cogitaClass.session.take')}</button>;
  } else if (holding) {
    action = <button type="button" className="wk-btn" onClick={back} data-class-session-back="">{t('cogitaClass.session.back', { seconds: Math.max(0, Math.ceil(((holdUntil ?? 0) - Date.now()) / 1000)) })}</button>;
  } else if (full) {
    action = <button type="button" className="wk-btn wk-btn-line" onClick={() => setMinimized(true)} data-class-session-minimize="">{t('cogitaClass.session.hide')}</button>;
  } else if (show === 'done') {
    action = (
      <span className="cl-session-acts">
        {watch && <button type="button" className="wk-btn wk-btn-line" onClick={() => { lift(); setHoldUntil(Date.now() + HOLD_MS * 3); }} data-class-session-result="">{t('cogitaClass.session.result')}</button>}
        <button type="button" className="wk-icon-btn is-small" aria-label={t('common.close')} title={t('common.close')} onClick={onDismiss} data-class-session-dismiss=""><Icon name="x" /></button>
      </span>
    );
  } else if (watch) {
    action = <button type="button" className="wk-btn" onClick={lift} data-class-session-open="">{running ? t('cogitaClass.session.take') : t('cogitaClass.session.open')}</button>;
  } else {
    action = <button type="button" className={open ? 'wk-btn wk-btn-line' : 'wk-btn'} aria-expanded={open} onClick={() => { if (running && together) lift(); else setOpen((o) => !o); }} data-class-session-open="">{open ? t('cogitaClass.session.hide') : t('cogitaClass.session.take')}</button>;
  }
  return (
    <section ref={self} className={cls} data-class-session={row.sessionId} data-class-session-state={state} data-class-session-joined={joined ? '1' : '0'}
      data-class-session-full={full ? '1' : '0'} data-class-session-kind={row.kind} aria-live="polite">
      <div className="cl-session-head">
        {show === 'open' && !ended && <span className="cl-live-dot" aria-hidden="true" />}
        <span className="cl-session-text">
          <strong>{head}</strong>
          <span>{title ?? t('cogitaViewsStats.sess.session')} · {SESSION_KIND_LABEL[row.kind]}{joined && show === 'open' && !ended ? ` · ${t('cogitaClass.session.onList')}` : ''}</span>
        </span>
        {action}
      </div>
      {countdown !== null && !full && (
        <p className="cl-session-countdown" role="alert" data-class-session-countdown={countdown}>
          <span>{t('cogitaClass.session.startsIn', { seconds: countdown })}</span>
          <button type="button" className="wk-btn" onClick={lift} data-class-session-join-now="">{t('cogitaClass.session.joinNow')}</button>
        </p>
      )}
      {problem !== null && <p className="wk-note" role="status" data-class-session-problem="">{problem}</p>}
      {body && keys !== null && (
        <div className="cl-session-body" data-class-session-body="" hidden={hiddenJoin}>
          <InClassOver.Provider value>
          <Suspense fallback={<Loading />}>
            {contest
              ? <ContestPlay sessionId={row.sessionId} cred={cred} initialKeys={keys} onState={setHeard}
                  auto={{ name: taker.name, member: taker.id, ...(taker.kind === 'account' ? { author: taker.me.person.id } : {}) }}
                  onJoined={() => { markTook(row.sessionId, taker.id); setJoined(true); }} />
              : <PlayHere row={row} title={title ?? t('cogitaViewsStats.sess.session')} cred={cred} keys={keys} taker={taker} lib={lib} onState={setHeard} />}
          </Suspense>
          </InClassOver.Provider>
        </div>
      )}
      {(open || full) && show === 'open' && !contest && key !== undefined && !joined && <p className="cl-busy" role="status"><span className="cl-spin" aria-hidden="true" />{t('cogitaClass.session.joining')}</p>}
    </section>
  );
}

type PlayProps = { row: SessionRow; title: string; cred: Credentials; keys: ReadonlyMap<number, Uint8Array>; taker: Taker; onState: (state: SessionRow['state']) => void };

/** Die Ansicht des Teilnehmers — ohne die Baza der Seite (die Wache) mit der Baza der Sitzung, für den eigenen Fortschritt. */
function PlayHere({ lib, ...rest }: PlayProps & { lib: CogitaLibrary | null }) {
  return lib !== null ? <PlayWith {...rest} lib={lib} /> : <PlayWithBase {...rest} />;
}

function PlayWithBase(props: PlayProps) {
  const { lib } = usePageBase(props.row.libraryId ?? '');
  return <PlayWith {...props} lib={lib ?? null} />;
}

/** Als das Konto (seine Person) oder als der Platz; die eigenen Antworten auch in den eigenen Fortschritt. */
function PlayWith({ row, title, cred, keys, taker, lib, onState }: PlayProps & { lib: CogitaLibrary | null }) {
  const [holder, setHolder] = useState<Holder | null>(null);
  useEffect(() => {
    let alive = true;
    if (taker.kind === 'account') { setHolder(holderOfMe(taker.me, taker.me.person.id)); return undefined; }
    void (taker.seat !== null ? holderOfSeat(taker.seat) : holderOfKeptSeat(taker.pass.token)).then((h) => { if (alive) setHolder(h); }, () => undefined);
    return () => { alive = false; };
  }, [taker]);
  const { learner } = useLearner(lib, holder, row.areaId);
  return <SessionPlay session={row} title={title} cred={cred} keys={keys} participant={taker.id} name={taker.name} learner={learner} autoJoined onState={onState} />;
}
