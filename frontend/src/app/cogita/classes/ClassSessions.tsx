/**
 * 2026-12-06 (Eigentümer: „lege ich in den Sitzungen eine Sitzung für eine Klasse an, sind alle Schüler darin; starte ich sie, macht
 * jeder auf dem Bildschirm seiner Klasse mit") — DIE SITZUNGEN DER KLASSE AUF IHRER SEITE (`ClassPage.tsx`).
 *
 * <code>
 *   suchen       alle 4 s: offene Sitzungen (live, async, story) im Bereich der Klasse — ein Konto über seine Sitzungen, eine
 *                Person ohne Konto über die ihres Platzes (`seatSessions`)
 *   Schlüssel    SELBST GERECHNET aus dem Schlüssel der Klasse (Konto: sein Ring; Platz: die Rolle, die ihm der Link der Klasse
 *                gab, `seatAreaKeys`), wie in der geführten Stunde — kein Code; nur als Rückfall der verpackte Schlüssel, den das
 *                Gerät der Lehrerin Plätzen gibt
 *   anmelden     „join" mit dem eigenen Namen, von selbst, sobald die Sitzung zu sehen ist (versiegelt für die Przyjęcia der
 *                Klasse) — so steht man auf der Liste der Lehrerin, schon bevor sie beginnt; einmal je Gerät
 *   mitmachen    die Ansicht des Teilnehmers (`SessionPlay`) gleich hier: eine Live-Sitzung offen, eine im eigenen Tempo auf Tippen
 *   danach       beendet: das eigene Ergebnis, bis man es wegklickt (höchstens drei Stunden); geschlossen: weg
 * </code>
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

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
import type { CogitaLibrary } from '../store';
import { classSessionsOf, type ClassSessionShow } from './classSessionModel';

const SessionPlay = lazy(() => import('../Sessions').then((m) => ({ default: m.SessionPlay })));

type Where = { readonly areaId: string; readonly libraryId: string };

/** Wer hier mitmacht: ein Konto (seine Person) oder ein Platz (ohne Konto). */
type Taker =
  | { readonly kind: 'account'; readonly me: Me; readonly id: string; readonly name: string }
  | { readonly kind: 'seat'; readonly pass: SeatPass; readonly seat: SeatView | null; readonly id: string; readonly name: string };

const POLL_MS = 4000;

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

/** Wer mitmacht — aus dem Konto oder aus dem Platz, den die Seite gewählt hat (`PersonProvider`) oder den dieser Browser hält. */
function useTaker(who: Who | null, aim: string): Taker | null {
  const me = useMe(who);
  const person = usePerson();
  const seat = person?.chosen?.kind === 'seat' ? person.chosen.seat : null;
  const kept = seat === null && who === null ? seatsExactly(aim)[0] ?? null : null;
  const asSeat = seat !== null || kept !== null;
  const seatName = person?.chosen?.name ?? '';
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

/** Die offenen Sitzungen der Klasse — alle 4 s neu; für einen Platz dazu die Schlüssel, die ihm das Gerät der Lehrerin gab. */
function useClassSessions(taker: Taker | null, where: Where): { readonly rows: readonly SessionRow[]; readonly wrapped: ReadonlyMap<string, readonly { epoch: number; keySealed: string }[]> } {
  const [found, setFound] = useState<{ rows: readonly SessionRow[]; wrapped: ReadonlyMap<string, readonly { epoch: number; keySealed: string }[]> }>({ rows: [], wrapped: new Map() });
  const sig = taker === null ? '' : `${taker.kind}:${taker.id}`;
  useEffect(() => {
    if (taker === null) { setFound({ rows: [], wrapped: new Map() }); return undefined; }
    let alive = true;
    let timer = 0;
    const look = async () => {
      if (taker.kind === 'seat') {
        const { sessions } = await seatSessions(taker.pass.token);
        return { rows: sessions.map((s) => s.session), wrapped: new Map(sessions.map((s) => [s.session.sessionId, s.keys])) };
      }
      return { rows: (await loadSessions(where.areaId, where.libraryId)).sessions, wrapped: new Map() };
    };
    const tick = () => {
      void look().then((r) => { if (alive) setFound(r); }, () => undefined)
        .finally(() => { if (alive) timer = window.setTimeout(tick, document.visibilityState === 'hidden' ? POLL_MS * 4 : POLL_MS); });
    };
    tick();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [sig, where.areaId, where.libraryId]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

/**
 * DIE SITZUNGEN DER KLASSE, oben auf ihrer Seite — für Konten und für Personen ohne Konto (unter `WithSeat`/`PersonProvider`
 * der Seite). Nichts, solange keine läuft.
 */
export function ClassSessions({ where, who, aim, lib }: { where: Where; who: Who | null; aim: string; lib: CogitaLibrary | null | undefined }) {
  const taker = useTaker(who, aim);
  const { rows, wrapped } = useClassSessions(taker, where);
  const [gone, setGone] = useState<readonly string[]>(dismissedList);
  if (taker === null) return null;
  const shown = classSessionsOf(rows, where, Date.now(), (id) => tookHere(id, taker.id), (id) => gone.includes(id));
  if (shown.length === 0) return null;
  return (
    <div className="cl-sessions" data-class-sessions={shown.length}>
      {shown.map(({ row, show }) => (
        <ClassSessionCard key={row.sessionId} row={row} show={show} taker={taker} wrapped={wrapped.get(row.sessionId) ?? []} lib={lib ?? null}
          onDismiss={() => { dismiss(row.sessionId); setGone(dismissedList()); }} />
      ))}
    </div>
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

function ClassSessionCard({ row, show, taker, wrapped, lib, onDismiss }: {
  row: SessionRow; show: ClassSessionShow; taker: Taker; wrapped: readonly { epoch: number; keySealed: string }[]; lib: CogitaLibrary | null; onDismiss: () => void;
}) {
  const t = useT();
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array> | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [joined, setJoined] = useState(() => tookHere(row.sessionId, taker.id));
  const [problem, setProblem] = useState<string | null>(null);
  /* Live: gleich offen; im eigenen Tempo: auf Tippen. */
  const [open, setOpen] = useState(row.kind === 'live' || row.kind === 'lesson');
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
      if (key === undefined) { setProblem(t('cogitaClass.session.noKey')); return; }
      setProblem(null);
      const said = await openTitle(key, row);
      if (alive) setTitle(said);
    }, () => { if (alive) setProblem(t('cogitaClass.session.noKey')); });
    return () => { alive = false; };
  }, [row.sessionId, row.epoch, taker, wrappedSig]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Von selbst anmelden — einmal je Gerät; geht es nicht, beim nächsten Blick wieder. */
  const joining = useRef(false);
  const key = keys?.get(row.epoch);
  useEffect(() => {
    if (joined || show !== 'open' || key === undefined || joining.current) return;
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

  const state = open && heard !== null ? heard : row.state;
  const running = state === 'running';
  const head = show === 'done' ? t('cogitaClass.session.done')
    : running ? t('cogitaClass.session.running')
    : state === 'paused' ? t('cogitaClass.session.paused')
    : t('cogitaClass.session.lobby');
  return (
    <section className={`cl-session${running ? ' is-running' : ''}${show === 'done' ? ' is-done' : ''}`} data-class-session={row.sessionId} data-class-session-state={state} data-class-session-joined={joined ? '1' : '0'}>
      <div className="cl-session-head">
        {show === 'open' && <span className="cl-live-dot" aria-hidden="true" />}
        <span className="cl-session-text">
          <strong>{head}</strong>
          <span>{title ?? t('cogitaViewsStats.sess.session')} · {SESSION_KIND_LABEL[row.kind]}{joined && show === 'open' ? ` · ${t('cogitaClass.session.onList')}` : ''}</span>
        </span>
        {show === 'done'
          ? <button type="button" className="wk-icon-btn is-small" aria-label={t('common.close')} title={t('common.close')} onClick={onDismiss} data-class-session-dismiss=""><Icon name="x" /></button>
          : <button type="button" className={open ? 'wk-btn wk-btn-line' : 'wk-btn'} aria-expanded={open} onClick={() => setOpen((o) => !o)} data-class-session-open="">{open ? t('cogitaClass.session.hide') : t('cogitaClass.session.take')}</button>}
      </div>
      {problem !== null && <p className="wk-note" role="status" data-class-session-problem="">{problem}</p>}
      {(open || show === 'done') && key !== undefined && keys !== null && (joined || show === 'done') && (
        <div className="cl-session-body" data-class-session-body="">
          <Suspense fallback={<Loading />}>
            <PlayHere row={row} title={title ?? t('cogitaViewsStats.sess.session')} cred={cred} keys={keys} taker={taker} lib={lib} onState={setHeard} />
          </Suspense>
        </div>
      )}
      {open && show === 'open' && key !== undefined && !joined && <p className="cl-busy" role="status"><span className="cl-spin" aria-hidden="true" />{t('cogitaClass.session.joining')}</p>}
    </section>
  );
}

/** Die Ansicht des Teilnehmers — als das Konto (seine Person) oder als der Platz; die eigenen Antworten auch in den eigenen Fortschritt. */
function PlayHere({ row, title, cred, keys, taker, lib, onState }: { row: SessionRow; title: string; cred: Credentials; keys: ReadonlyMap<number, Uint8Array>; taker: Taker; lib: CogitaLibrary | null; onState: (state: SessionRow['state']) => void }) {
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
