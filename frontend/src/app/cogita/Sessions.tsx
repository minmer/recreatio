/**
 * COGITA — SITZUNGEN (COGITA.md §10): anlegen, führen, mitmachen, an die Wand
 * werfen.
 *
 * <code>
 *   live     ein Gastgeber, Teilnehmer, eine Leinwand — Regeln, Punkte, Teams
 *   async    eine Aufgabe für die Gruppe: jeder wiederholt im eigenen Tempo bis zur Frist
 *   sync     mehrere Menschen an einem Gerät, sie wechseln sich ab
 *   story    eine Erzählung mit Code: Antworten und Versuche je Schritt, Ergebnisse für den Besitzer
 *   game     ein Spiel im Gelände
 * </code>
 *
 * Der Gastgeber zählt: er öffnet die Antworten (Annahme des Bereichs) und gibt
 * Punkte und Aufdeckungen versiegelt an alle. Fragen gehen OHNE Antworten
 * hinaus [L3]; die richtige Antwort erst mit dem Aufdecken.
 */

import { QrCode } from '../ui/QrCode';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { saveEvent } from '../calendar/agenda';
import { myEpochKeys } from '../areas/area';
import { loadIntake, openIntakeKey } from '../forms/intake';
import { newId } from '../core/ids';
import { fmtDate, rich, useT } from '../core/i18n';
import { AnswerInput, answerText, Verdict } from './CardFace';
import { checkCard } from './cards';
import { NONE_OF_THESE } from './check';
import type { Card } from './cardBasics';
import { contentOfLibrary, FlowPlayer } from './FlowPlayer';
import { readGame, startGame } from './game';
import { GameHost, GamePlay } from './GamePanel';
import { intakeOf, type Learner } from './learn';
import {
  deleteSession, deliverSessionKeys, JOIN_SECRET_KIND, joinLink, loadSessions, openTitle, postEvents, secretOf, secretToCarry,
  sealForIntake, sealForSession, sessionKeyOf, SESSION_KIND_LABEL, setSessionState, stripCard,
  type Credentials, type SessionEvent, type SessionRow
} from './live';
import { hostRowOf, linkRound, linkSecretFor, type LinkRow } from './sessionLink';
import { JoinHere, SessionLinkPanel, useLinkLives } from './SessionLinkPanel';
import { bodies, lastOf, plains, useEvents, type Opened } from './sessionEvents';
import { deckCards, deckKeysOf, DECK_KIND, hostTab, LEAD_KIND, leadOf, leadsHere } from './hostSync';
import { isPlanSession } from './lesson/lessonApi';
import { LessonHost, LessonPlay, LessonScreen, type Send } from './lesson/LessonHost';
import { UnitHost } from './unit/UnitHost';
import { UnitPlay } from './unit/UnitPlay';
import { UnitScreen } from './unit/UnitScreen';
import { unitConfigOf } from './unit/unitSession';
import { LessonDesk, LessonStart } from './lesson/desk/LessonDesk';
import { readAssignConfig, readLessonConfig } from './lesson/lessonTally';
import { inVoteOrder, optionOfLetter, orderToSend } from './lesson/letters';
import { holderOfMe, useLearner } from './holders';
import { creditOf, describeRules, onAllAnswered, onFirstAnswer, questionRules, roundDeadline, scoreRound, type LiveRules, type Move, type Points } from './rules';
import { planFor, RevisionRun } from './RevisionRun';
import { PageRevisionRun } from './PublicRun';
import { usePageBase } from './pageBase';
import { hashQuery } from '../routes';
import { CogitaContext, CogitaProvider, useAsync, useBusy, useCtx } from './ui';
import { askText } from '../ui/dialogs';
import { Loading } from '../ui/Loading';
import { TexText } from '../ui/tex/Tex';
import { FollowScreen } from './follow/FollowScreen';
import { FOLLOW_LEAD, followTab } from './follow/followHost';
import { followNow } from './follow/followModel';
import { useBigScreen } from './follow/bigScreen';
import { refused } from './follow/keptVotes';
import { myClasses } from './classes/classes';
import type { ClassOf } from './classes/classModel';
import { ClassRoster, sessionRosterFacts } from './classes/ClassRoster';
import { NewSessionPanel } from './SessionForm';

const NO_SENT: ReadonlyMap<number, unknown> = new Map();
/** Bis zu dieser Breite des Fensters führt man eine Stunde am Pult (`lesson/desk/`). */
const DESK_WIDTH = 900;
const IN_ROOM = { room: true } as const;
const NOT_IN_ROOM = {} as const;

/** 2026-11-01 — die Frage einer Karte als eine Zeile, ihre Wzory gesetzt (`$…$` bleibt in `prompt` stehen, `cards.ts`). */
const PromptLine = ({ card }: { card: Card | undefined }) => <TexText text={card === undefined ? '' : card.prompt.map((p) => p.text).join(' ')} />;

/* -- Was in den Ereignissen steht ----------------------------------------------------------- */

interface Config { readonly title: string; readonly total: number; readonly rules: LiveRules; readonly revisionId?: string; readonly flowId?: string; readonly view?: string }
/** `order`: in welcher Folge die Möglichkeiten auf der Leinwand stehen; `letter`: geantwortet mit dem Buchstaben der Leinwand (`lesson/letters.ts`). */
interface Question { readonly index: number; readonly total: number; readonly card: Card; readonly startedAt: number; readonly deadline: number | null; readonly order?: readonly number[] }
interface Reveal { readonly index: number; readonly card: Card; readonly answered: number; readonly correct: number; readonly scores: readonly Score[]; readonly teams: readonly { team: string; total: number }[] }
interface Score { readonly participant: string; readonly name: string; readonly team: string | null; readonly total: number; readonly last: Points | null }
/** Die offene Hälfte einer Frage (`slot`): welche Art, wie viele Wahlen — ohne Schlüssel lesbar. */
interface Slot { readonly index: number; readonly form: string; readonly count: number }
interface Join { readonly participant: string; readonly name: string; readonly team: string | null; readonly device: string }
interface Answer { readonly participant: string; readonly device: string; readonly index: number; readonly given: unknown; readonly at: number; readonly letter?: true; readonly step?: string; readonly correctness?: number; readonly attempt?: number }

const last = lastOf;

const DEVICE = 'recreatio:cogita:device';
const deviceId = (): string => {
  try { let d = localStorage.getItem(DEVICE); if (d === null) { d = newId(); localStorage.setItem(DEVICE, d); } return d; } catch { return 'tab'; }
};

/** Der Bildschirm bleibt an, solange die Ansicht steht (wo es der Browser kann). Kommt die Sperre erst nach dem Verlassen, wird sie gleich wieder gelöst. */
function useWakeLock(): void {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (gone) void l.release().catch(() => undefined); else lock = l; }).catch(() => undefined);
    return () => { gone = true; void lock?.release().catch(() => undefined); };
  }, []);
}

/* -- Die Liste ------------------------------------------------------------------------------- */

function ToContest({ id, rest }: { id: string; rest: readonly string[] }) {
  const { href } = useCtx();
  useEffect(() => { window.location.replace(href('zawody', id, ...rest)); }, [href, id, rest]);
  return <Loading />;
}

export function SessionsTab({ trail, go }: { trail: readonly string[]; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, writes, me } = useCtx();
  const [all, setAll] = useState<readonly SessionRow[] | null>(null);
  /* 2026-11-22 (I11) — gespeicherte Planungen sind keine Sitzungen zum Mitmachen: sie stehen unter „Klasy" (`LessonPlanner.tsx`). */
  const rows = useMemo(() => all?.filter((s) => !isPlanSession(s)) ?? null, [all]);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const [tick, setTick] = useState(0);
  /* 2026-12-06 — die Klassen, die ich mit dieser Baza führe: eine Sitzung für eine Klasse liegt in ihrem Bereich (`classes/ClassSessions.tsx`). */
  const [classes, setClasses] = useState<readonly ClassOf[]>([]);
  useEffect(() => {
    if (me === null) return undefined;
    let alive = true;
    void myClasses(true, lib.libraryId).then((found) => { if (alive) setClasses(found); }, () => undefined);
    return () => { alive = false; };
  }, [me, lib.libraryId]);
  const classOf = (areaId: string): ClassOf | null => classes.find((c) => c.areaId.toLowerCase() === areaId.toLowerCase()) ?? null;
  useEffect(() => {
    let alive = true;
    void loadSessions(undefined, lib.libraryId).then(async (r) => {
      if (!alive) return;
      setAll(r.sessions);
      if (me === null) return;
      const names = new Map<string, string>();
      for (const s of r.sessions) {
        try {
          const area = await myEpochKeys(me.ring, s.areaId);
          const key = area.get(s.epoch);
          if (key !== undefined) names.set(s.sessionId, (await openTitle(await sessionKeyOf(key, s.sessionId, s.epoch), s)) ?? t('cogitaViewsStats.sess.session'));
        } catch { /* ohne Namen */ }
      }
      if (alive) setTitles(names);
    }, () => { if (alive) setAll([]); });
    return () => { alive = false; };
  }, [lib.libraryId, me, tick]);

  const open = trail[0];
  /* 2026-12-26 — unter allen: eine halbwegs angehaltene Stunde einer Klasse sieht für den Dienst wie eine Planung aus (`SessionHost` schickt eine Planung zurück). */
  const chosen = all?.find((r) => r.sessionId === open);
  /* 2026-12-26 — eine eben begonnene Stunde (`startClassLesson`) steht noch nicht in der geladenen Liste: einmal neu laden, erst dann ist sie „nicht da". */
  const asked = useRef<string | null>(null);
  const absent = open !== undefined && open !== 'klasa' && all !== null && chosen === undefined;
  useEffect(() => { if (absent && asked.current !== open) { asked.current = open; setAll(null); setTick((n) => n + 1); } }, [absent, open]);
  /*
    2026-12-07 — Zawody haben ihr eigenes Pult (`contest/ContestHost.tsx`). Kommt man über „Sesje" (Liste, Link, anderes Gerät) hinein,
    sah man nur die allgemeine Sitzung ohne Aufdecken/Weiter — also dorthin, wo der Wettbewerb geführt wird.
  */
  if (chosen?.kind === 'contest') return <ToContest id={chosen.sessionId} rest={trail.slice(1)} />;
  if (open !== undefined && chosen !== undefined) {
    return chosen.host
      ? <SessionHost session={chosen} klass={classOf(chosen.areaId)} title={titles.get(chosen.sessionId) ?? t('cogitaViewsStats.sess.session')} screen={trail[1] === 'ekran'} onBack={() => { go(); setTick((n) => n + 1); }} />
      : <SessionJoinAsMember session={chosen} title={titles.get(chosen.sessionId) ?? t('cogitaViewsStats.sess.session')} onBack={() => go()} />;
  }
  /* 2026-12-06 — `…/sesje/klasa/<klasse>`: von der Karte der Klasse („Nowa sesja dla klasy") — das Formular offen, die Klasse gewählt. */
  const forClass = open === 'klasa' && trail[1] !== undefined ? trail[1] : undefined;

  return (
    <div className="cg">
      {/* 2026-12-06 — das eine Formular jeder neuen Sitzung (`SessionForm.tsx`); „später": sie bleibt in der Liste und wartet. */}
      {/* 2026-12-26 — auch wer die Baza nur liest, aber eine Klasse führt: die Sitzung liegt im Bereich der Klasse (dort schreibt er), nie im Bereich der Baza. */}
      {(writes || classes.length > 0) && me !== null && <NewSessionPanel key={`${forClass ?? ''}:${writes ? '' : classes.length}`} classes={classes} forClass={forClass} classOnly={!writes} onMade={(id, open) => { setTick((n) => n + 1); if (open) go(id); }} />}
      {rows === null ? <Loading label={t('cogitaViewsStats.sess.loading')} /> : rows.length === 0 ? <p className="wk-empty">{t('cogitaViewsStats.sess.none')}</p> : (
        <ul className="lib-list">
          {rows.map((s) => (
            <li key={s.sessionId}>
              <button type="button" className="lib-row cg-card" onClick={() => go(s.sessionId)} data-sess-row={s.sessionId}>
                <span className="lib-row-title">{titles.get(s.sessionId) ?? t('cogitaViewsStats.sess.session')} <span className="cg-tag">{SESSION_KIND_LABEL[s.kind]}</span> <span className={`cg-tag${s.state === 'running' ? ' is-ok' : ''}`}>{t(`cogitaViewsStats.sess.state.${s.state}`)}</span>{classOf(s.areaId) !== null && <> <span className="cg-tag" data-sess-row-class="">{t('cogitaClass.session.forClassTag', { name: classOf(s.areaId)!.name })}</span></>}</span>
                <span className="lib-row-meta">{fmtDate(new Date(s.createdAt), { dateStyle: 'medium', timeStyle: 'short' }, t.lang)}{s.joinCode !== null ? t('cogitaViewsStats.sess.code', { code: s.joinCode }) : ''}{s.host ? t('cogitaViewsStats.sess.hosting') : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* -- Der Gastgeber ---------------------------------------------------------------------------- */

function SessionHost({ session, klass, title, screen, onBack }: { session: SessionRow; klass: ClassOf | null; title: string; screen: boolean; onBack: () => void }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array>>(new Map());
  /* 2026-12-23 (§14.6) — die Schlüssel des Bereichs: aus dem der Epoche der Sitzung kommt das Geheimnis jedes neuen Links (`sessionLink.ts`). */
  const [areaKeys, setAreaKeys] = useState<ReadonlyMap<number, Uint8Array>>(new Map());
  const [intakeKey, setIntakeKey] = useState<Uint8Array | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { busy, failed, run } = useBusy();
  /* 2026-12-06 — eine Sitzung der Klasse: im Raum (jede Sekunde; die Lehrerin sieht, wer da ist), der Gastgeber als `t-<rolle>` wie in der geführten Stunde. */
  const forClass = klass !== null && !screen;
  const cred = useMemo<Credentials>(() => (forClass ? { participant: `t-${(session.hostRoleId ?? '').toLowerCase()}` } : {}), [forClass, session.hostRoleId]);

  useEffect(() => {
    if (me === null) return;
    void (async () => {
      const area = await myEpochKeys(me.ring, session.areaId);
      const out = new Map<number, Uint8Array>();
      for (const [epoch, key] of area) out.set(epoch, await sessionKeyOf(key, session.sessionId, epoch));
      setAreaKeys(area);
      setKeys(out);
      void deliverSessionKeys(session.sessionId, out, session.hostRoleId ?? '').catch(() => undefined);
      try { setIntakeKey(await openIntakeKey(await loadIntake(session.areaId), me.ring)); }
      catch { setProblem(t('cogitaViewsStats.sess.noIntake')); }
    })();
  }, [me, session.areaId, session.sessionId, session.hostRoleId]);

  const { opened, raw, poke, live, session: fresh, pulse, ready } = useEvents(session.sessionId, cred, keys, intakeKey, forClass ? IN_ROOM : NOT_IN_ROOM);
  /* 2026-12-06 — wer später in die Klasse kommt (ein Platz ohne Konto), bekommt den Schlüssel auch: alle 15 s (sonst rechnet er ihn aus dem der Klasse). */
  useEffect(() => {
    if (!forClass || keys.size === 0) return undefined;
    const timer = window.setInterval(() => { void deliverSessionKeys(session.sessionId, keys, session.hostRoleId ?? '').catch(() => undefined); }, 15_000);
    return () => window.clearInterval(timer);
  }, [forClass, keys, session.sessionId, session.hostRoleId]);
  /* 2026-11-22 (Homer) — eine Einheit über mehrere Stunden: ihre Konsole, ihre Leinwand (`unit/`). */
  const unit = session.kind === 'lesson' ? unitConfigOf(opened) : null;
  /* 2026-11-24 (Tryb prowadzony) — eine Folge-Stunde: die Leinwand (und diese Seite) zeigen, was die Klasse sieht. */
  const followCfg = session.kind === 'lesson' ? followNow(opened).config : null;
  const config = last(bodies<Config>(opened, 'config'))?.body ?? null;
  /*
    2026-12-26 (COGITA-ORDER F3) — EINE STUNDE MIT TEILEN führt die Lehrkraft am Pult (`lesson/desk/`): auf dem Handy, oder mit `?desk`;
    am Computer die breite Ansicht. Auch die Stunde einer Klasse (eine Folge-Stunde, deren `config` Teile trägt).
  */
  const lessonCfg = session.kind === 'lesson' && unit === null ? readLessonConfig(config) : null;
  const [desk, setDesk] = useState(() => hashQuery().has('desk') || window.innerWidth < DESK_WIDTH);
  const row = fresh ?? session;
  /* Eine Planung (ohne Code, angehalten, nie gestartet) führt niemand von hier: zurück zur Liste. */
  const isPlan = isPlanSession(row) && lessonCfg !== null && lessonCfg.follow !== true;
  useEffect(() => { if (isPlan) onBack(); }, [isPlan]); // eslint-disable-line react-hooks/exhaustive-deps
  const epoch = Math.max(0, ...keys.keys());
  const key = keys.get(epoch);

  /* 2026-11-22 (Part B) — die Stunde schickt Ereignisse mit eigener offener Hälfte (`slot` für Wahlen ohne Schlüssel). */
  const send: Send = useCallback(async (kind, body, plain) => {
    if (key === undefined) return;
    const eventId = newId();
    await postEvents(session.sessionId, [
      { eventId, kind, epoch, sealed: await sealForSession(key, eventId, body) },
      ...(plain === undefined ? [] : [{ eventId: newId(), kind: plain.kind, epoch, plain: JSON.stringify(plain.body) }])
    ]);
    poke();
  }, [key, epoch, session.sessionId, poke]);

  /* Die Live-Sitzung: die offene Hälfte ist `slot` (für eine Frage) oder `<kind>-p`. */
  const post = useCallback((kind: string, body: unknown, plain?: unknown) => send(kind, body, plain === undefined ? undefined : { kind: kind === 'question' ? 'slot' : `${kind}-p`, body: plain }), [send]);
  /* 2026-12-06 — „Prowadź stąd": dieser Tab macht ab jetzt die selbsttätigen Schritte (die jüngste Meldung gilt, `hostSync.ts`). */
  const claimLead = useCallback(async () => {
    await postEvents(session.sessionId, [{ eventId: newId(), kind: LEAD_KIND, epoch, plain: JSON.stringify({ tab: hostTab(), at: Date.now() }) }]);
    poke();
  }, [epoch, session.sessionId, poke]);
  /* 2026-12-26 — die Stunde einer Klasse hat den Anspruch der Folge-Stunde (`follow-lead`): das Pult, die Karte und jeder andere Tab sehen denselben. */
  const inClass = lessonCfg?.follow === true;
  const claimClass = useCallback(async () => {
    await postEvents(session.sessionId, [{ eventId: newId(), kind: FOLLOW_LEAD, epoch, plain: JSON.stringify({ tab: followTab, at: Date.now() }) }]);
    poke();
  }, [epoch, session.sessionId, poke]);
  /* 2026-12-26 (F4) — the big screen of a class says that it is open: then the pupils' devices say "Look to the front". */
  useBigScreen(screen && inClass && (fresh ?? session).state === 'running' && ready, session.sessionId, epoch);
  const classLead = inClass ? last(raw.filter((e) => e.kind === FOLLOW_LEAD && e.plain !== null)) : undefined;
  const leadsLesson = !inClass ? leadsHere(raw, hostTab(), screen) : classLead === undefined || (() => { try { return (JSON.parse(classLead.plain!) as { tab?: unknown }).tab === followTab; } catch { return true; } })();

  /*
    2026-12-23 (§14.6) — DIE ZEILE, WIE DER GASTGEBER SIE SIEHT: nach „Zakończ link"/„Nowy link" (hier oder auf einem anderen Gerät)
    die neueste — mit Runde, Code und Ende. Der Hub schickt nach einer Zustandsänderung allen eine Zeile ohne sie; die zählt nicht.
  */
  const [made, setMade] = useState<LinkRow | null>(null);
  const linkRow: LinkRow = hostRowOf<LinkRow>([made, fresh, session]) ?? session;
  const linkLives = useLinkLives(linkRow);
  const areaKey = areaKeys.get(linkRow.epoch) ?? null;

  /* 2026-12-04 — das Geheimnis kommt aus dem Sitzungsschlüssel: QR und Link auch auf jedem anderen Gerät der Verwaltung. */
  const [secret, setSecret] = useState<string | null>(null);
  /* 2026-12-06 — eine ältere Sitzung: das gemerkte Geheimnis geht einmal versiegelt in den Strom, die anderen Geräte nehmen es von dort. */
  const carried = last(bodies<{ secret?: unknown }>(opened, JOIN_SECRET_KIND))?.body.secret;
  const gaveSecret = useRef(false);
  useEffect(() => {
    if (key === undefined) return undefined;
    let alive = true;
    void (async () => {
      /* 2026-12-23 — das Geheimnis der Runde (Runde 0 wie bisher), sonst das gemerkte oder weitergegebene — immer nur, wenn sein Abdruck stimmt. */
      const v = await linkSecretFor(linkRow, { session: key, area: areaKey }, [secretOf(session.sessionId), carried]);
      if (alive) setSecret(v);
      /* Weitergegeben wird nur das zufällige Geheimnis einer älteren Sitzung (Runde 0) — nie das einer neuen Runde. */
      if (!ready || carried !== undefined || gaveSecret.current || screen || linkRound(linkRow) > 0) return;
      const give = await secretToCarry(session, key);
      if (give !== null && alive) { gaveSecret.current = true; await post(JOIN_SECRET_KIND, { secret: give }); }
    })().catch(() => undefined);
    return () => { alive = false; };
  }, [session, key, areaKey, linkRow.joinHash, linkRow.joinRound, carried, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = session.pagePath ?? lib.settings().joinPage ?? null;
  /* Nach dem Ende des Links zeigt die Seite weder QR noch Code — sie würden niemanden mehr hineinlassen. */
  const link = linkLives && secret !== null && key !== undefined && page !== null ? joinLink(page, session.sessionId, secret, key, epoch) : null;
  const shownCode = linkLives ? linkRow.joinCode : null;

  const head = (
    <div className="cg-row-between">
      <span className="cg-row">
        <button type="button" className="wk-link-btn" onClick={onBack}>{t('cogitaViewsStats.sess.back')}</button>
        <strong>{title}</strong>
        <span className="cg-tag">{SESSION_KIND_LABEL[session.kind]}</span>
        <span className={`cg-tag${live ? ' is-ok' : ''}`}>{live ? t('cogitaViewsStats.sess.live') : t('cogitaViewsStats.sess.polling')}</span>
      </span>
      <span className="cg-row">
        {(session.kind === 'live' || session.kind === 'lesson') && <a className="wk-link-btn" data-lesson-screen-link="" href={href('sesje', session.sessionId, 'ekran')} target="_blank" rel="noreferrer">{t('cogitaViewsStats.sess.screen')}</a>}
        {session.state !== 'closed' && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => setSessionState(session.sessionId, 'closed'))}>{t('cogitaViewsStats.sess.close')}</button>}
        <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('cogitaViewsStats.sess.removeAsk'))) void run(async () => { await deleteSession(session.sessionId); onBack(); }); }}>{t('common.delete')}</button>
      </span>
    </div>
  );

  const roster = klass !== null && !screen ? <ClassRoster klass={klass} live={session.kind === 'live'} facts={sessionRosterFacts(session.kind, opened, pulse)} /> : null;
  if (isPlan) return <Loading />;
  if (lessonCfg !== null && !screen && desk) {
    return (
      <LessonDesk session={row} title={lessonCfg.title !== '' ? lessonCfg.title : title} opened={opened} slots={plains<Slot>(raw, 'slot')} send={send} ready={ready && key !== undefined} leading={leadsLesson} onLead={inClass ? claimClass : claimLead}
        onBack={onBack} screenHref={href('sesje', session.sessionId, 'ekran')} onWide={() => setDesk(false)}
        {...(shownCode === null && link === null && linkLives ? {} : { join: (
          <>
            <JoinHere code={shownCode} link={link} size={200} />
            {link !== null && <button type="button" className="wk-btn wk-btn-line" onClick={() => void navigator.clipboard?.writeText(link)}>{t('cogitaViewsStats.sess.copyLink')}</button>}
            {/* Gone on with on another day the link is over: a new one is made here, not only in the computer's layout. */}
            {!linkLives && <SessionLinkPanel row={linkRow} keys={key === undefined ? null : { session: key, area: areaKey }} onRow={setMade} />}
          </>
        ) })}
        {...(roster === null ? {} : { who: roster })} pulse={pulse} />
    );
  }
  const waits = lessonCfg !== null && !screen && row.state === 'paused';

  return (
    /* 2026-11-22 (Homer) — die Leinwand („…/ekran") füllt den ganzen Bildschirm: ohne Leiste, Kopf und Reiter des Arbeitsbereichs. */
    <div className={screen ? 'cg-live cg-projector' : 'cg-live'} data-projector={screen ? '' : undefined}>
      {!screen && head}
      {!screen && (shownCode !== null || link !== null) && (
        <div className="cg-row">
          {shownCode !== null && <div className="cg-card"><span className="cg-muted">{t('cogitaViewsStats.sess.codeLabel')}</span><span className="cg-live-code">{shownCode}</span></div>}
          {link !== null && <div className="cg-card"><span className="cg-muted">{t('cogitaViewsStats.sess.keyLink')}</span><div className="cg-qr"><QrCode value={link} size={150} /></div><button type="button" className="wk-link-btn" onClick={() => void navigator.clipboard?.writeText(link)}>{t('cogitaViewsStats.sess.copyLink')}</button></div>}
          {link === null && secret !== null && linkLives && <p className="wk-hint">{t('cogitaViewsStats.sess.joinPageHint')}</p>}
        </div>
      )}
      {/* 2026-12-23 (§14.6) — bis wann Link und Code gelten, „Zakończ link", „Nowy link". */}
      {!screen && <SessionLinkPanel row={linkRow} keys={key === undefined ? null : { session: key, area: areaKey }} onRow={setMade} />}
      {!screen && session.state !== 'closed' && session.state !== 'finished' && <PlanInCalendar session={linkRow} title={title} link={link} />}
      {problem !== null && !screen && <p className="wk-warn">{problem}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
      {roster}
      {lessonCfg !== null && !screen && <p><button type="button" className="wk-btn wk-btn-line" onClick={() => setDesk(true)} data-lesson-desk-open="">{t('cogitaDesk.desk.open')}</button></p>}
      {/* 2026-12-26 — halbwegs angehalten: nichts geht hinaus, bis die Lehrkraft weitermacht. */}
      {waits && <LessonStart state="paused" at={last(bodies<{ title?: unknown }>(opened, 'step').map((s) => (typeof s.body.title === 'string' ? s.body.title : ''))) ?? ''} busy={busy || !ready} onStart={() => void run(() => setSessionState(session.sessionId, 'running'))} />}
      {config === null ? <Loading label={t('cogitaViewsStats.sess.loading')} />
        : session.kind === 'live' ? <LiveHost session={session} config={config} opened={opened} raw={raw} ready={ready} post={post} claimLead={claimLead} screen={screen} />
        : waits ? null
        : followCfg !== null && (screen || lessonCfg === null) ? <FollowScreen session={fresh ?? session} opened={opened} slots={plains<Slot>(raw, 'slot')} sent={NO_SENT} onVote={null} projector={screen} />
        : unit !== null ? (screen ? <UnitScreen session={fresh ?? session} config={unit} opened={opened} link={link} code={shownCode} /> : <UnitHost session={fresh ?? session} config={unit} opened={opened} send={send} ready={ready} />)
        : session.kind === 'lesson' ? (screen ? <LessonScreen opened={opened} title={title} join={shownCode === null && link === null ? undefined : <JoinHere code={shownCode} link={link} size={320} />} /> : <LessonHost session={session} opened={opened} send={send} ready={ready} leading={leadsLesson} onLead={inClass ? claimClass : claimLead} pulse={pulse} />)
        : session.kind === 'task' ? <TaskHost session={session} config={config} />
        : session.kind === 'game' ? <GameHostPanel session={session} config={config} raw={raw} />
        : <ResultsTable session={session} opened={opened} config={config} />}
    </div>
  );
}

/**
 * DIE SITZUNG IM KALENDER [I11, P02]: ein Termin im Terminarz des Bereichs, mit
 * dem Link zum Dołączenie (er öffnet die Sitzung gleich) und dem Code. Sehen
 * kann ihn, wer den Bereich liest — dieselben, die mitmachen dürfen.
 */
function PlanInCalendar({ session, title, link }: { session: SessionRow; title: string; link: string | null }) {
  const t = useT();
  const { me } = useCtx();
  const { busy, failed, run } = useBusy();
  const [date, setDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [time, setTime] = useState('18:00');
  const [minutes, setMinutes] = useState(45);
  const [said, setSaid] = useState<string | null>(null);
  if (me === null) return null;
  return (
    <details className="cg-card">
      <summary>{t('cogitaViewsStats.sess.plan')}</summary>
      <div className="cg-row">
        <input type="date" value={date} aria-label={t('cogitaViewsStats.sess.day')} onChange={(e) => setDate(e.target.value)} />
        <input type="time" value={time} aria-label={t('cogitaViewsStats.sess.hour')} onChange={(e) => setTime(e.target.value)} />
        <label className="cg-row"><span className="cg-muted">{t('cogitaViewsStats.sess.minutes')}</span>
          <input type="number" min={5} max={600} value={minutes} className="cg-in-number" onChange={(e) => setMinutes(Math.max(5, Math.min(600, Number(e.target.value) || 45)))} /></label>
        <button type="button" className="wk-btn" disabled={busy || date === ''} onClick={() => void run(async () => {
          await saveEvent(me.ring, {
            title, location: '', notes: session.joinCode === null ? '' : t('cogitaViewsStats.sess.calNotes', { code: session.joinCode }),
            ...(link === null ? {} : { link, linkLabel: t('cogitaViewsStats.sess.joinLabel') }),
            areaId: session.areaId, ownerRoleId: me.person.id,
            date, time, minutes, allDay: false, repeat: 'none', every: 1, weekdays: 0, until: null, count: null
          });
          setSaid(link === null ? t('cogitaViewsStats.sess.planned', { date, time }) : t('cogitaViewsStats.sess.plannedLink', { date, time }));
        })}>{t('cogitaViewsStats.sess.addAppointment')}</button>
      </div>
      <p className="wk-hint">{link === null ? (session.joinCode === null ? t('cogitaViewsStats.sess.seenBy') : t('cogitaViewsStats.sess.seenByCode')) : t('cogitaViewsStats.sess.seenByLink')}</p>
      {said !== null && <p className="wk-done" role="status">{said}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </details>
  );
}

/** 2026-11-22 (Part B, B7) — eine Zadanie: was, für wen, bis wann; erledigt sieht jede und jeder auf der eigenen Karte, die Lehrerin in „Postępy". */
function TaskHost({ session, config }: { session: SessionRow; config: unknown }) {
  const t = useT();
  const { href } = useCtx();
  const a = readAssignConfig(config);
  if (a === null) return <p className="wk-error">{t('cogitaLesson.task.unreadable')}</p>;
  return (
    <div className="cg-card" data-task-host={session.sessionId}>
      <p><strong>{a.title || a.name}</strong> <span className="cg-tag">{t(`cogitaLesson.task.kind.${a.target.kind}`)}</span></p>
      <p className="cg-muted">{t('cogitaLesson.task.target', { name: a.name })}{session.endsAt !== null ? t('cogitaLesson.task.until', { date: fmtDate(new Date(session.endsAt), { dateStyle: 'medium', timeStyle: 'short' }, t.lang) }) : ''}</p>
      <p className="cg-muted">{t('cogitaLesson.task.hostSays')}</p>
      <a className="wk-link-btn" href={href('postepy')}>{t('cogitaLesson.task.progress')}</a>
    </div>
  );
}

function GameHostPanel({ session, config, raw }: { session: SessionRow; config: Config; raw: readonly SessionEvent[] }) {
  const t = useT();
  const { lib } = useCtx();
  const { busy, failed, run } = useBusy();
  const entry = config.flowId === undefined ? undefined : lib.docs('flow').find((e) => e.id === config.flowId);
  const rules = readGame(entry?.data.game);
  return (
    <div className="cg">
      {session.state !== 'running' ? (
        <div className="cg-card">
          <p>{t('cogitaViewsStats.sess.game', { name: String(entry?.data.name ?? t('cogitaViewsStats.sess.flow')), zones: rules.zones.length, triggers: rules.triggers.length })}</p>
          <p className="wk-hint">{t('cogitaViewsStats.sess.gameHint')}</p>
          <button type="button" className="wk-btn" disabled={busy || rules.zones.length === 0} onClick={() => void run(async () => { await startGame(session.sessionId, rules); await setSessionState(session.sessionId, 'running'); })}>{t('cogitaViewsStats.sess.startGame')}</button>
        </div>
      ) : (
        <>
          <GameHost sessionId={session.sessionId} cred={{}} events={raw} />
          <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => setSessionState(session.sessionId, 'finished'))}>{t('cogitaViewsStats.sess.endGame')}</button>
        </>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

/** Wyniki sesji bez taktu (asynchroniczna, opowieść): odpowiedzi i próby uczestników. */
function ResultsTable({ session, opened, config }: { session: SessionRow; opened: readonly Opened[]; config: Config }) {
  const t = useT();
  const joins = new Map(bodies<Join>(opened, 'join').map((j) => [j.body.participant, j.body]));
  const answers = bodies<Answer>(opened, 'answer').map((a) => a.body);
  const by = new Map<string, Answer[]>();
  for (const a of answers) by.set(a.participant, [...(by.get(a.participant) ?? []), a]);
  return (
    <div className="cg">
      <p className="cg-muted">{session.kind === 'async' ? t('cogitaViewsStats.sess.asyncHint') : t('cogitaViewsStats.sess.story', { title: config.title })}{session.endsAt !== null ? t('cogitaViewsStats.sess.endsAt', { date: fmtDate(new Date(session.endsAt), { dateStyle: 'short', timeStyle: 'short' }, t.lang) }) : ''}</p>
      {by.size === 0 ? <p className="wk-empty">{t('cogitaViewsStats.sess.nobody')}</p> : (
        <table className="cg-table">
          <thead><tr><th>{t('cogitaViewsStats.sess.th.participant')}</th><th>{t('cogitaViewsStats.sess.th.answers')}</th><th>{t('cogitaViewsStats.sess.th.right')}</th><th>{t('cogitaViewsStats.sess.th.last')}</th></tr></thead>
          <tbody>
            {[...by.entries()].map(([p, list]) => (
              <tr key={p}>
                <td>{joins.get(p)?.name ?? p.slice(-6)}{joins.get(p)?.team ? ` (${joins.get(p)?.team})` : ''}</td>
                <td>{list.length}</td>
                <td>{list.filter((a) => (a.correctness ?? 0) >= 0.999).length}</td>
                <td>{fmtDate(new Date(Math.max(...list.map((a) => a.at))), { hour: '2-digit', minute: '2-digit', second: '2-digit' }, t.lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* -- Live: der Gastgeber zählt ------------------------------------------------------------------- */

/**
 * 2026-12-06 — AUF JEDEM GERÄT DES GASTGEBERS GLEICH (`hostSync.ts`): die Folge der Fragen steht mit der ersten Frage im Strom (`deck`),
 * jede Frage wird mit der Karte ihres Schlüssels gezählt; die SELBSTTÄTIGEN Schritte der Regeln macht nur der führende Tab (wer
 * startete oder „Prowadź stąd" wählte) — Knöpfe wirken auf jedem Gerät, was schon im Strom steht, geschieht nicht zweimal.
 */
function LiveHost({ session, config, opened, raw, ready, post, claimLead, screen }: {
  session: SessionRow; config: Config; opened: readonly Opened[]; raw: readonly SessionEvent[]; ready: boolean;
  post: (kind: string, body: unknown, plain?: unknown) => Promise<void>; claimLead: () => Promise<void>; screen: boolean;
}) {
  const t = useT();
  const { lib } = useCtx();
  /* Der eigene Plan (vor der ersten Frage) und jede Karte der Powtórka nach Schlüssel. */
  const [planned, setPlanned] = useState<{ readonly plan: readonly Card[]; readonly all: ReadonlyMap<string, Card> } | null>(null);
  const [now, setNow] = useState(Date.now());
  const { busy, failed, run } = useBusy();
  const rules = config.rules;
  useEffect(() => { const tm = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(tm); }, []);
  /* Das „gleich weiter" nach dem Aufdecken — wer die Seite verlässt, stellt keine Frage mehr. */
  const nextSoon = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(nextSoon.current), []);
  useEffect(() => {
    if (config.revisionId === undefined) { setPlanned({ plan: [], all: new Map() }); return; }
    void planFor(lib, config.revisionId, null, `live:${session.sessionId}`).then((p) => {
      const every = p.plan === null ? [] : p.plan.cards;
      const list = p.plan === null ? [] : p.plan.mode === 'random' ? every.slice(0, p.plan.count) : every;
      setPlanned({ plan: list, all: new Map(every.map((c) => [c.key, c] as const)) });
    }, () => setPlanned({ plan: [], all: new Map() }));
  }, [lib, config.revisionId, session.sessionId]);
  const deckKeys = useMemo(() => deckKeysOf(opened), [opened]);
  const cards = useMemo(() => (planned === null ? null : deckCards(deckKeys, planned.plan, planned.all)), [planned, deckKeys]);
  const leading = leadsHere(raw, hostTab(), screen);
  const lead = leadOf(raw);

  const joins = new Map<string, Join>();
  const devices = new Map<string, Set<string>>();
  for (const j of bodies<Join>(opened, 'join')) {
    joins.set(j.body.participant, j.body);
    devices.set(j.body.participant, (devices.get(j.body.participant) ?? new Set()).add(j.body.device));
  }
  const approved = new Set(bodies<{ participant: string; device: string }>(opened, 'approve').map((a) => `${a.body.participant}:${a.body.device}`));
  const firstDevice = new Map<string, string>();
  for (const j of bodies<Join>(opened, 'join')) if (!firstDevice.has(j.body.participant)) firstDevice.set(j.body.participant, j.body.device);
  const allowed = (a: Answer) => firstDevice.get(a.participant) === a.device || approved.has(`${a.participant}:${a.device}`);
  const waiting = [...devices.entries()].flatMap(([p, set]) => [...set].filter((d) => d !== firstDevice.get(p) && !approved.has(`${p}:${d}`)).map((d) => ({ p, d })));

  const questions = bodies<Question>(opened, 'question').map((q) => q.body);
  const reveals = bodies<Reveal>(opened, 'reveal').map((r) => r.body);
  const current = last(questions) ?? null;
  /* Die ganze Karte der jetzigen Frage — nach dem Schlüssel, den die Frage trägt (der Strom trägt sie ohne Antwort). */
  const cardNow: Card | undefined = current === null ? undefined : planned?.all.get(current.card.key) ?? cards?.[current.index];
  const revealed = current !== null && reveals.some((r) => r.index === current.index);
  const answers = current === null ? [] : bodies<Answer>(opened, 'answer').map((a) => a.body).filter((a) => a.index === current.index && allowed(a))
    .map((a) => (a.letter === true ? { ...a, given: optionOfLetter(a.given, true, cardNow, current.order) } : a));
  const firstPer = new Map<string, Answer>();
  for (const a of answers) if (!firstPer.has(a.participant)) firstPer.set(a.participant, a);
  const lastScores = last(reveals)?.scores ?? [];
  const finished = bodies<{ final: boolean }>(opened, 'scores').some((s) => s.body.final);

  /* Was die Regeln verlangen: nach der ersten Antwort, wenn alle geantwortet haben, wenn die Uhr abläuft. */
  /* 2026-12-21 — with the question's own time, as in the competitions. */
  const deadline = current === null || revealed ? null : roundDeadline(questionRules(rules, current.card), current.startedAt, answers.length > 0 ? Math.min(...answers.map((a) => a.at)) : null);
  const acted = useRef(new Set<string>());
  const doMove = (move: Move, why: string) => {
    if (current === null || revealed || move === 'none' || move === 'start_timer') return;
    const slot = `${current.index}:${why}`;
    if (acted.current.has(slot)) return;
    acted.current.add(slot);
    void reveal(move === 'next');
  };
  useEffect(() => {
    if (current === null || revealed || !leading || !ready) return;
    if (firstPer.size === 1) doMove(onFirstAnswer(rules), 'first');
    if (joins.size > 0 && firstPer.size >= joins.size) doMove(onAllAnswered(rules), 'all');
    if (deadline !== null && now >= deadline.at) doMove(deadline.move, 'timer');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstPer.size, joins.size, now, revealed, current?.index, leading, ready]);

  /* Nach dem Aufdecken von selbst weiter, wenn die Regeln es sagen. */
  const lastReveal = last(reveals);
  useEffect(() => {
    if (!revealed || rules.nextQuestion.mode !== 'timer' || cards === null || current === null || !leading) return undefined;
    const tm = window.setTimeout(() => { if (!acted.current.has(`next:${current.index}`)) { acted.current.add(`next:${current.index}`); void ask(current.index + 1); } }, rules.nextQuestion.seconds * 1000);
    return () => window.clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, lastReveal?.index, leading]);

  const ask = (index: number) => run(async () => {
    if (cards === null || planned === null) return;
    /* Schon gefragt (ein anderes Gerät war schneller): nicht noch einmal. */
    if (current !== null && current.index >= index) return;
    /* Die erste Frage legt die Folge für jedes Gerät fest. */
    if (deckKeys === null && cards.length > 0) await post(DECK_KIND, { keys: cards.map((c) => c.key) });
    if (index >= cards.length) {
      await post('scores', { final: true, scores: lastScores });
      await setSessionState(session.sessionId, 'finished');
      return;
    }
    if (session.state === 'lobby') await setSessionState(session.sessionId, 'running');
    const card = cards[index];
    const round = questionRules(rules, card).roundTimer;
    await post('question', { index, total: cards.length, card: stripCard(card), startedAt: Date.now(), deadline: round.enabled ? Date.now() + Math.round(round.seconds * 1000) : null, ...orderToSend(card) } satisfies Question,
      { index, form: card.answer.form, count: card.answer.form === 'one' || card.answer.form === 'many' ? card.answer.options.length : card.answer.form === 'truefalse' ? 2 : 0 });
  });

  const reveal = (thenNext: boolean) => run(async () => {
    if (cards === null || current === null || revealed) return;
    const card = cardNow;
    if (card === undefined) throw new Error(t('cogitaViewsStats.sess.cardMissing'));
    const history = (p: string) => reveals.slice().reverse().map((r) => r.scores.find((s) => s.participant === p)?.last?.correct ?? false);
    const round = [...firstPer.values()].map((a) => ({ participant: a.participant, at: a.at, correctness: creditOf(card, a.given, checkCard(card, a.given, undefined).correctness) }));
    const points = scoreRound(questionRules(rules, card), round, current.startedAt, history);
    const totals = new Map(lastScores.map((s) => [s.participant, s.total]));
    const scores: Score[] = [...joins.values()].map((j) => {
      const last = points.get(j.participant) ?? null;
      return { participant: j.participant, name: j.name, team: j.team, total: (totals.get(j.participant) ?? 0) + (last?.total ?? 0), last };
    }).sort((a, b) => b.total - a.total);
    const teams = new Map<string, number>();
    for (const s of scores) if (s.team !== null) teams.set(s.team, (teams.get(s.team) ?? 0) + s.total);
    await post('reveal', {
      index: current.index, card, answered: round.length, correct: round.filter((r) => r.correctness >= 0.999).length,
      scores, teams: [...teams.entries()].map(([team, total]) => ({ team, total })).sort((a, b) => b.total - a.total)
    } satisfies Reveal);
    if (thenNext) nextSoon.current = window.setTimeout(() => void ask(current.index + 1), 2500);
  });

  const left = deadline === null ? null : Math.max(0, Math.ceil((deadline.at - now) / 1000));
  if (cards === null) return <p className="wk-hint">{t('cogitaViewsStats.sess.preparing')}</p>;

  if (screen) return <Screen config={config} current={current} reveal={revealed ? reveals.find((r) => r.index === current!.index) ?? null : null} answered={firstPer.size} joined={joins.size} left={left} finished={finished} scores={lastScores} />;

  return (
    <div className="cg-split">
      <div className="cg">
        {finished ? <p className="wk-lede">{t('cogitaViewsStats.sess.finished')}</p>
          : current === null ? (
            <div className="cg-card">
              <strong>{t('cogitaViewsStats.sess.waiting', { joined: joins.size, count: cards.length })}</strong>
              <ul className="cg-muted">{describeRules(rules).map((l, i) => <li key={i}>{l}</li>)}</ul>
              {/* Wer startet, macht die selbsttätigen Schritte (2026-12-06). */}
              <button type="button" className="wk-btn" disabled={busy || cards.length === 0} onClick={() => void run(claimLead).then(() => ask(0))} data-live-start="">{t('cogitaViewsStats.sess.start')}</button>
            </div>
          ) : (
            <div className="cg-card">
              <div className="cg-row-between"><strong>{t('cogitaViewsStats.sess.questionOf', { n: current.index + 1, total: current.total })}</strong>{left !== null && <span className="cg-timer">{left}</span>}</div>
              <p className="cg-prompt"><PromptLine card={cardNow ?? current.card} /></p>
              <p className="cg-muted">{t('cogitaViewsStats.sess.answered', { count: firstPer.size, total: joins.size })}{revealed && cardNow !== undefined ? <>{t('cogitaViewsStats.sess.correctIs')}<TexText text={answerText(cardNow)} /></> : ''}</p>
              <div className="cg-row">
                {!revealed && <button type="button" className="wk-btn" disabled={busy} onClick={() => void reveal(false)} data-live-reveal="">{t('cogitaViewsStats.sess.showResult')}</button>}
                {revealed && <button type="button" className="wk-btn" disabled={busy} onClick={() => void ask(current.index + 1)} data-live-next="">{current.index + 1 >= cards.length ? t('cogitaViewsStats.sess.end') : t('cogitaViewsStats.sess.next')}</button>}
              </div>
            </div>
          )}
        {/* 2026-12-06 — wer die selbsttätigen Schritte macht; ein anderes Gerät übernimmt mit einem Klick. */}
        {lead !== null && current !== null && !finished && (
          <p className={`wk-note${leading ? ' is-ok' : ''}`} data-live-lead={leading ? 'here' : 'elsewhere'}>
            {leading ? t('cogitaViewsStats.sess.leadHere') : t('cogitaViewsStats.sess.leadElsewhere')}
            {!leading && <> <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(claimLead)} data-live-lead-take="">{t('cogitaViewsStats.sess.leadTake')}</button></>}
          </p>
        )}
        {failed !== null && <p className="wk-error">{failed}</p>}
        {waiting.length > 0 && (
          <div className="cg-card">
            <strong>{t('cogitaViewsStats.sess.newDevice')}</strong>
            {waiting.map((w) => (
              <span key={`${w.p}:${w.d}`} className="cg-row">{joins.get(w.p)?.name ?? w.p.slice(-6)}
                <button type="button" className="wk-link-btn" onClick={() => void post('approve', { participant: w.p, device: w.d })}>{t('cogitaViewsStats.sess.approve')}</button>
              </span>
            ))}
          </div>
        )}
      </div>
      <aside className="cg">
        <h3>{t('cogitaViewsStats.sess.results')}</h3>
        <ol className="cg-scores">
          {(lastScores.length > 0 ? lastScores : [...joins.values()].map((j) => ({ participant: j.participant, name: j.name, team: j.team, total: 0, last: null }))).map((s) => (
            <li key={s.participant}><span>{s.name}{s.team ? <span className="cg-muted"> · {s.team}</span> : null}</span><strong>{s.total}</strong></li>
          ))}
        </ol>
        {(last(reveals)?.teams.length ?? 0) > 0 && (
          <>
            <h3>{t('cogitaViewsStats.sess.teams')}</h3>
            <ol className="cg-scores">{last(reveals)!.teams.map((t: { team: string; total: number }) => <li key={t.team}><span>{t.team}</span><strong>{t.total}</strong></li>)}</ol>
          </>
        )}
      </aside>
    </div>
  );
}

/** Die Leinwand: Frage, Uhr, wie viele geantwortet haben, Aufdecken, Punkte. */
function Screen({ config, current, reveal, answered, joined, left, finished, scores }: {
  config: Config; current: Question | null; reveal: Reveal | null; answered: number; joined: number; left: number | null; finished: boolean; scores: readonly Score[];
}) {
  const t = useT();
  useWakeLock();
  if (finished || current === null) {
    return (
      <div className="cg-live-screen">
        <h1>{config.title}</h1>
        {finished ? <ol className="cg-scores">{scores.slice(0, 10).map((s) => <li key={s.participant}><span>{s.name}</span><strong>{s.total}</strong></li>)}</ol>
          : <p className="cg-muted">{t('cogitaViewsStats.sess.joined', { count: joined })}</p>}
      </div>
    );
  }
  const a = current.card.answer;
  return (
    <div className="cg-live-screen">
      <span className="cg-muted">{t('cogitaViewsStats.sess.questionOf', { n: current.index + 1, total: current.total })}</span>
      <div className="cg-prompt"><PromptLine card={current.card} /></div>
      {(a.form === 'one' || a.form === 'many') && (
        <div className="cg-live-buttons">
          {inVoteOrder(current.card, current.order, a.options.map((o, i) => ({ o, i }))).map(({ o, i }) => <button key={i} type="button" className={reveal !== null && reveal.card.answer.form === a.form && (reveal.card.answer.form === 'one' ? reveal.card.answer.correct === i : reveal.card.answer.form === 'many' && reveal.card.answer.correct.includes(i)) ? 'is-on' : ''}><TexText text={o} /></button>)}
          {a.form === 'many' && <button type="button" data-live-none="" className={`cg-live-none${reveal !== null && reveal.card.answer.form === 'many' && reveal.card.answer.correct.length === 0 ? ' is-on' : ''}`}>{t('cogitaLearn.choice.none')}</button>}
        </div>
      )}
      {reveal === null ? <span className="cg-timer">{left === null ? `${answered}/${joined}` : `${left} s · ${answered}/${joined}`}</span>
        : (
          <>
            <strong>{rich(t('cogitaViewsStats.sess.screenCorrect', { answer: answerText(reveal.card), count: reveal.correct, total: reveal.answered }), { b: () => <TexText text={answerText(reveal.card)} /> })}</strong>
            <ol className="cg-scores">{reveal.scores.slice(0, 8).map((s) => <li key={s.participant}><span>{s.name}</span><strong>{s.total}</strong></li>)}</ol>
          </>
        )}
    </div>
  );
}

/* -- Mitmachen ---------------------------------------------------------------------------------- */

/** Ein Mitglied des Bereichs öffnet eine Sitzung, die es nicht führt — mit seinem Konto. */
function SessionJoinAsMember({ session, title, onBack }: { session: SessionRow; title: string; onBack: () => void }) {
  const t = useT();
  const { me, lib } = useCtx();
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array> | null>(null);
  /*
    2026-11-22 (Part B, B4) — DIE ANTWORTEN EINES MITGLIEDS GEHEN IN SEINEN FORTSCHRITT, mit den Antworten an den Bereich der
    Sitzung (die Klasse): dort sieht die Lehrerin sie in „Postępy". Vorher hatte ein Mitglied hier keinen Lernenden.
  */
  const holder = useMemo(() => (me === null ? null : holderOfMe(me, me.person.id)), [me]);
  const { learner } = useLearner(lib, holder, session.areaId);
  useEffect(() => {
    if (me === null) return;
    void myEpochKeys(me.ring, session.areaId).then(async (area) => {
      const out = new Map<number, Uint8Array>();
      for (const [epoch, key] of area) out.set(epoch, await sessionKeyOf(key, session.sessionId, epoch));
      setKeys(out);
    }, () => setKeys(new Map()));
  }, [me, session.areaId, session.sessionId]);
  if (me === null || keys === null) return <p className="wk-hint">{t('cogitaViewsStats.sess.opening')}</p>;
  return (
    <div className="cg">
      <button type="button" className="wk-link-btn" onClick={onBack}>{t('cogitaViewsStats.sess.back')}</button>
      <SessionPlay session={session} title={title} cred={{}} keys={keys} participant={me.person.id} name={me.names.get(me.person.id) ?? t('cogitaViewsStats.sess.participant')} learner={learner} />
    </div>
  );
}

/**
 * ALS TEILNEHMER: anmelden (Name, Team), Fragen beantworten, das Aufdecken
 * sehen — und die eigenen Antworten auch in den eigenen Fortschritt.
 */
export function SessionPlay({ session, title, cred, keys, participant, name: given, learner, autoJoined = false, onState }: {
  session: SessionRow;
  title: string;
  cred: Credentials;
  keys: ReadonlyMap<number, Uint8Array>;
  participant: string;
  name: string | null;
  learner?: Learner | null;
  /** 2026-12-06 — schon angemeldet (die Seite der Klasse meldet ihre Schüler von selbst an, `classes/ClassSessions.tsx`): kein Formular. */
  autoJoined?: boolean;
  /** 2026-12-06 — der Zustand, wie ihn der letzte Abruf sagt (die Karte der Klasse zeigt ihn gleich, nicht erst mit ihrer Liste). */
  onState?: (state: SessionRow['state']) => void;
}) {
  const t = useT();
  const [name, setName] = useState(given ?? '');
  /* 2026-11-22 — der Name kommt später (eine eben vorgestellte Person): eingesetzt, solange niemand selbst getippt hat. */
  useEffect(() => { if (given != null && given !== '') setName((was) => (was === '' ? given : was)); }, [given]);
  const [team, setTeam] = useState('');
  const [joined, setJoined] = useState(autoJoined);
  const [intake, setIntake] = useState<Uint8Array | null>(null);
  const [sent, setSent] = useState<ReadonlyMap<number, unknown>>(new Map());
  const [jump, setJump] = useState<{ step: string; at: number } | null>(null);
  const { busy, failed, run } = useBusy();
  const device = useMemo(deviceId, []);
  const ctx = useContext(CogitaContext);
  useEffect(() => { void intakeOf(session.areaId).then(setIntake); }, [session.areaId]);
  const { opened, raw, poke, session: fresh } = useEvents(session.sessionId, cred, keys, null);
  useEffect(() => { if (fresh !== null) onState?.(fresh.state); }, [fresh?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const unit = session.kind === 'lesson' ? unitConfigOf(opened) : null;
  const epoch = Math.max(0, ...keys.keys());
  const key = keys.get(epoch);

  const seal = async (eventId: string, body: unknown): Promise<{ sealed: string; epoch: number }> => {
    if (intake !== null) return { sealed: await sealForIntake(intake, eventId, body), epoch: 0 };
    if (key !== undefined) return { sealed: await sealForSession(key, eventId, body), epoch };
    /* 2026-12-26 — wer schneller tippt, als der Briefkasten des Bereichs lädt: auf ihn warten, nicht scheitern. */
    const box = await intakeOf(session.areaId);
    if (box !== null) return { sealed: await sealForIntake(box, eventId, body), epoch: 0 };
    throw new Error(t('cogitaViewsStats.sess.cannotOpen'));
  };
  const sealRef = useRef(seal);
  sealRef.current = seal;
  /** Sagt, ob es angekommen ist (`run` zeigt den Fehler und wirft ihn nicht weiter). */
  const send = async (kind: 'join' | 'answer' | 'progress' | 'help' | 'prompt', body: unknown): Promise<boolean> => {
    let arrived = false;
    await run(async () => {
      const eventId = newId();
      const s = await seal(eventId, body);
      await postEvents(session.sessionId, [{ eventId, kind, epoch: s.epoch, sealed: s.sealed }], cred);
      arrived = true;
      poke();
    });
    return arrived;
  };

  /*
    2026-12-26 — AN ANSWER IN A LESSON IS NOT LOST with the network: it is sent under the same number until it has arrived (the service keeps an
    event once), and the page says so. A "no" of the service (the lesson is over) gives the question back and shows why. In a lesson of the
    class the answers also outlive the page (`follow/keptVotes.ts`).
  */
  const [onTheWay, setOnTheWay] = useState(0);
  const vote = (i: number, given2: unknown, letter?: boolean) => {
    setSent((m) => new Map(m).set(i, given2));
    const eventId = newId();
    const body = { participant, device, index: i, given: given2, ...(letter === true ? { letter } : {}), at: Date.now() } satisfies Answer;
    const go = async (): Promise<void> => {
      try {
        const s = await sealRef.current(eventId, body);
        await postEvents(session.sessionId, [{ eventId, kind: 'answer', epoch: s.epoch, sealed: s.sealed }], cred, 12_000);
      } catch (e) {
        if (!refused(e)) { window.setTimeout(() => { void go(); }, 3000); return; }
        setSent((m) => { const less = new Map(m); less.delete(i); return less; });
        void run(() => Promise.reject(e));
      }
      setOnTheWay((n) => n - 1);
      poke();
    };
    setOnTheWay((n) => n + 1);
    void go();
  };

  const config = last(bodies<Config>(opened, 'config'))?.body ?? null;
  const meta = last(raw.filter((e) => e.kind === 'meta' && e.plain !== null).map((e): { flow?: string | null; library?: string; revision?: string | null } => { try { return JSON.parse(e.plain!) as { flow?: string | null; library?: string; revision?: string | null }; } catch { return {}; } })) ?? null;
  const questions = bodies<Question>(opened, 'question').map((q) => q.body);
  /* 2026-12-06 — der Zustand kommt auch mit jedem Abruf (`fresh`): ein Ende sieht man gleich, nicht erst mit der nächsten Liste. */
  const now = fresh ?? session;
  const slots = raw.filter((e) => e.kind === 'slot' && e.plain !== null).map((e) => { try { return JSON.parse(e.plain!) as Slot; } catch { return null; } }).filter((s): s is Slot => s !== null);
  const reveals = bodies<Reveal>(opened, 'reveal').map((r) => r.body);
  const current = last(questions) ?? null;
  const slot = last(slots) ?? null;
  const index = current?.index ?? slot?.index ?? -1;
  const reveal = reveals.find((r) => r.index === index) ?? null;
  const mine = last(reveals)?.scores.find((s: Score) => s.participant === participant) ?? null;
  const finished = now.state === 'finished' || bodies<{ final: boolean }>(opened, 'scores').some((s) => s.body.final);

  useWakeLock();

  /* Das Aufgedeckte geht auch in den eigenen Fortschritt. */
  const recorded = useRef(new Set<number>());
  useEffect(() => {
    /* Eine Stunde zählt selbst (`LessonPlay`: nur die erste Runde). */
    if (session.kind === 'lesson' || reveal === null || learner == null || recorded.current.has(reveal.index) || !sent.has(reveal.index)) return;
    recorded.current.add(reveal.index);
    learner.record(reveal.card, checkCard(reveal.card, sent.get(reveal.index)).correctness, { via: session.sessionId });
  }, [reveal, learner, sent, session.sessionId, session.kind]);

  /* 2026-11-22 (Homer) — eine Einheit: einmal beitreten (mit dem eigenen Namen, ohne Formular), dann bleibt das Gerät dabei. */
  const JOINED = `recreatio:cogita:unit-joined:${session.sessionId}:${participant}`;
  const unitJoined = (() => { try { return localStorage.getItem(JOINED) === '1'; } catch { return false; } })();
  const keepJoined = () => { try { localStorage.setItem(JOINED, '1'); } catch { /* nur jetzt */ } };
  useEffect(() => {
    if (unit === null || joined || given == null || given === '') return;
    if (unitJoined) { setJoined(true); return; }
    void send('join', { participant, name: given, team: null, device } satisfies Join).then((arrived) => { if (arrived) { keepJoined(); setJoined(true); } });
  }, [unit !== null, given]); // eslint-disable-line react-hooks/exhaustive-deps
  if (unit !== null && (joined || unitJoined)) {
    return <UnitPlay session={fresh ?? session} config={unit} opened={opened} cred={cred} seal={intake !== null || key !== undefined ? seal : null} participant={participant} learner={learner ?? null}
      slots={plains<Slot>(raw, 'slot')} sent={sent} onVote={vote} />;
  }

  /* 2026-12-26 — a lesson too: who loads the page again is still in it, under the same name. */
  if (!joined && !(session.kind === 'lesson' && unitJoined)) {
    return (
      <form className="wk-form cg" onSubmit={(e) => { e.preventDefault(); void send('join', { participant, name: name.trim() || t('cogitaViewsStats.sess.participant'), team: team.trim() || null, device } satisfies Join).then((arrived) => { if (arrived) { keepJoined(); setJoined(true); } }); }}>
        <h2 className="wk-h2">{title}</h2>
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.yourName')}</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} /></label>
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.team')}</span><input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={40} /></label>
        <button type="submit" className="wk-btn" disabled={busy || name.trim() === ''}>{t('cogitaViewsStats.sess.join')}</button>
        {failed !== null && <p className="wk-error">{failed}</p>}
      </form>
    );
  }

  /* 2026-11-22 (Part B) — eine Stunde: Folie, Frage, Wahl; die eigene Stimme der ersten Runde in den eigenen Fortschritt. */
  if (session.kind === 'lesson') {
    if (finished) return <div className="cg-live-screen"><h2>{t('cogitaViewsStats.sess.theEnd')}</h2></div>;
    return (
      <>
        <LessonPlay sessionId={session.sessionId} opened={opened} slots={plains<Slot>(raw, 'slot')} learner={learner ?? null} sent={sent} onTheWay={onTheWay > 0} onVote={vote} />
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </>
    );
  }

  if (session.kind === 'story' || session.kind === 'game') {
    return <StoryPlay session={session} meta={meta} learner={learner ?? null} jump={jump} raw={raw}
      onAnswer={(step, correctness, given2) => void send('answer', { participant, device, index: -1, step, given: given2, correctness, at: Date.now() } satisfies Answer)}
      game={session.kind === 'game' ? { cred, player: participant, team: team.trim() || null, onOpen: (step) => setJump({ step, at: Date.now() }) } : null} />;
  }

  /*
   * IM EIGENEN TEMPO: aus der Bibliothek, wenn sie hier offen ist — sonst (ein
   * Code, ein Link ohne Konto) aus der Baza, so wie ihr Bereich sie diesem
   * Teilnehmer zeigt (2026-10-22, Schritt 8: öffentlich, Link, Platz), mit der
   * Powtórka, die die Sitzung offen nennt (`meta`). Jede Antwort geht auch an
   * den Gastgeber.
   */
  const asyncRevision = session.kind === 'async' ? (config?.revisionId ?? meta?.revision ?? null) : null;
  if (asyncRevision !== null) {
    const report = (card: Card, correctness: number, given2: unknown) =>
      void send('answer', { participant, device, index: -1, step: card.key, given: given2, correctness, at: Date.now() } satisfies Answer);
    if (ctx !== null && ctx.lib.entry(asyncRevision) !== undefined) {
      return <RevisionRun lib={ctx.lib} source={{ revisionId: asyncRevision, title }} learner={learner ?? null} via={session.sessionId} onAnswer={report} />;
    }
    const libraryId = meta?.library ?? session.libraryId;
    if (libraryId != null) return <PageRevisionRun libraryId={libraryId} revisionId={asyncRevision} learner={learner ?? null} title={title} via={session.sessionId} onAnswer={report} />;
  }

  if (finished) return <div className="cg-live-screen"><h2>{t('cogitaViewsStats.sess.theEnd')}</h2>{mine !== null && <p className="cg-live-code">{mine.total}</p>}</div>;
  if (index < 0) return <div className="cg-live-screen"><h2>{title}</h2><p className="cg-muted">{t('cogitaViewsStats.sess.soon')}</p>{mine !== null && <p>{t('cogitaViewsStats.sess.points', { count: mine.total })}</p>}</div>;

  const answered = sent.has(index);
  return (
    <div className="cg-live-screen">
      <span className="cg-muted">{t('cogitaViewsStats.sess.q', { n: index + 1 })}{current !== null ? t('cogitaViewsStats.sess.qOf', { total: current.total }) : ''}{mine !== null ? t('cogitaViewsStats.sess.pts', { count: mine.total }) : ''}</span>
      {current !== null && reveal === null && !answered && (
        <section className="cg-face">
          <div className="cg-prompt"><PromptLine card={current.card} /></div>
          <AnswerInput card={current.card} onSubmit={(given2) => { setSent((m) => new Map(m).set(index, given2)); void send('answer', { participant, device, index, given: given2, at: Date.now() } satisfies Answer); }} />
        </section>
      )}
      {current === null && slot !== null && reveal === null && !answered && (
        <div className="cg-live-buttons">
          {Array.from({ length: slot.form === 'truefalse' ? 2 : Math.max(1, slot.count) }, (_, i) => (
            <button key={i} type="button" onClick={() => { const v = slot.form === 'truefalse' ? i === 0 : slot.form === 'many' ? [i] : i; setSent((m) => new Map(m).set(index, v)); void send('answer', { participant, device, index, given: v, ...(slot.form === 'one' || slot.form === 'many' ? { letter: true as const } : {}), at: Date.now() } satisfies Answer); }}>
              {slot.form === 'truefalse' ? (i === 0 ? t('cogitaViewsStats.sess.true') : t('cogitaViewsStats.sess.false')) : String.fromCharCode(65 + i)}
            </button>
          ))}
          {slot.form === 'many' && (
            <button type="button" className="cg-live-none" data-live-none="" onClick={() => { const v = [NONE_OF_THESE]; setSent((m) => new Map(m).set(index, v)); void send('answer', { participant, device, index, given: v, at: Date.now() } satisfies Answer); }}>{t('cogitaLearn.choice.none')}</button>
          )}
        </div>
      )}
      {answered && reveal === null && <p className="cg-muted">{t('cogitaViewsStats.sess.sent')}</p>}
      {reveal !== null && (
        <Verdict card={reveal.card} outcome={checkCard(reveal.card, sent.get(index))} given={sent.get(index)} extra={mine?.last != null ? <span>{t('cogitaViewsStats.sess.plusPts', { count: mine.last.total })}</span> : null} />
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

/**
 * Eine Erzählung oder ein Spiel in einer Sitzung — 2026-10-22 (Schritt 8) aus
 * der Baza wiedzy selbst, wie dieser Teilnehmer sie lesen darf (öffentlicher
 * Bereich, Link, Konto): der Code allein bringt keinen Schlüssel.
 */
function StoryPlay({ session, meta, learner, jump, raw, onAnswer, game }: {
  session: SessionRow;
  meta: { flow?: string | null; library?: string } | null;
  learner: Learner | null;
  jump: { step: string; at: number } | null;
  raw: readonly SessionEvent[];
  onAnswer: (step: string, correctness: number, given: unknown) => void;
  game: { cred: Credentials; player: string; team: string | null; onOpen: (step: string) => void } | null;
}) {
  const t = useT();
  const libraryId = meta?.library ?? session.libraryId ?? '';
  const flowId = meta?.flow ?? null;
  const { lib, ctx } = usePageBase(libraryId);
  const cards = useAsync(lib == null ? null : () => lib.cards('flow').then((r) => r.cards), [lib, lib?.revision]);
  const content = useMemo(() => (lib == null || cards == null ? null : contentOfLibrary(lib, cards)), [lib, cards]);
  const flow = content === null || flowId === null ? undefined : content.flow(flowId);
  if (lib === undefined || (lib !== null && content === null)) return <Loading label={t('cogitaViewsStats.sess.loadingBase')} />;
  if (lib === null || ctx === null || content === null) return <p className="wk-error">{t('cogitaViewsStats.sess.cannotRead')}</p>;
  if (flow === undefined) return <p className="wk-error">{t('cogitaViewsStats.sess.noFlow')}</p>;
  return (
    <CogitaProvider value={ctx}>
      <div className="cg">
        {game !== null && <GamePlay sessionId={session.sessionId} cred={game.cred} player={game.player} team={game.team} events={raw} onOpen={game.onOpen} />}
        <FlowPlayer flow={flow} content={content} learner={learner} jumpTo={jump} gate={false} onAnswer={(step, _card, correctness, given) => onAnswer(step, correctness, given)} />
      </div>
    </CogitaProvider>
  );
}
