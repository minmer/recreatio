/**
 * 2026-11-24 (Tryb prowadzony) — WAS DIE KLASSE SIEHT, solange die Lehrerin führt: oben „Prowadzi nauczyciel", darunter genau ihr Inhalt
 * — ihre Karte (geführt: dieselbe Kamera, dasselbe Gewählte, kein Bedienen), eine Folie, eine Frage zum Beantworten (eine Stimme wie in
 * jeder Stunde) oder eine Wahl. Kein Weiter, kein Wegnavigieren. Dieselbe Ansicht für die Leinwand (ohne Stimme).
 *
 * 2026-12-26 (documentation/COGITA-ORDER.md F4/F5) — with a big screen in the room a pupil's device says "Look to the front"
 * (`PupilFront.tsx`); a question comes by itself; what the big screen shows can be taken onto the own device and enlarged or moved there
 * (`lesson/ZoomView.tsx`; the map: `loose`). On their own (`own`) the thing lies over everything (`OwnRun.tsx`). Answers are kept on the
 * device until they have arrived, and count for the pupil once they are shown (`keptVotes.ts`).
 *
 * `FollowGate` sucht für die Klasse (ein Konto: seine Sitzungen; eine Person ohne Konto: die ihres Platzes) eine laufende Folge-Stunde
 * und legt die Ansicht ÜBER die Seite — ist sie zu, ist man wieder, wo man war.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { myEpochKeys } from '../../areas/area';
import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { useMe, type Me } from '../../core/me';
import type { Who } from '../../core/session';
import { partSize } from '../../pages/part';
import { usePerson } from '../../pages/pagePerson';
import { TexText } from '../../ui/tex/Tex';
import { loadSeatChats, seatIdentity } from '../../seats/seatChat';
import { seatsExactly } from '../../seats/seatKeep';
import { holderOfKeptSeat, holderOfMe, holderOfSeat, seatAreaKeys, seatPassOf, useLearner, type SeatPass } from '../holders';
import { LessonPlay, LessonScreen } from '../lesson/LessonHost';
import { lessonNow, voteOpen } from '../lesson/lessonEvents';
import { ZoomView } from '../lesson/ZoomView';
import { checkCard } from '../cards';
import { intakeOf, type Holder } from '../learn';
import { usePageBase } from '../pageBase';
import { loadSessions, postEvents, sealForIntake, sealForSession, seatSessions, sessionKeyOf, unwrapForSeat, type Credentials, type SessionRow } from '../live';
import { plains, useEvents, type Opened, type RoomPulse } from '../sessionEvents';
import { InClassOver } from '../../ui/stage/inStage';
import { useOverPage, useStage } from '../classes/stage';
import { followMetaOf, oldestFirst } from './followHost';
import { followNow, isOwnRun, ownThingOf, pupilView, type FollowMapState } from './followModel';
import { hasOpenVotes, useKeptVotes } from './keptVotes';
import { PupilFront } from './PupilFront';
import { ownCounts, ownRows, PROGRESS, whereEvent, whereSender, type OnWhere, type WhereSender } from './pupilWhere';
import '../classes/classes.css';
import { FollowViewContext } from './followView';
import './follow.css';

const OwnRun = lazy(() => import('./OwnRun').then((m) => ({ default: m.OwnRun })));
const ViewView = lazy(() => import('../../pages/parts/viewViews').then((m) => ({ default: m.ViewView })));

/** Die Ansicht der Klasse (und der Leinwand) aus den Ereignissen einer Folge-Stunde. */
export function FollowScreen({ session, opened, slots, sent, onVote, projector = false, room = null, own = null, clock = Date.now() }: {
  session: SessionRow;
  opened: readonly Opened[];
  slots: readonly { readonly index: number; readonly form: string; readonly count: number }[];
  sent: ReadonlyMap<number, unknown>;
  /** Eine Stimme (Schüler) — `null`: nur ansehen (Leinwand). */
  onVote: ((index: number, given: unknown, letter?: boolean) => void) | null;
  projector?: boolean;
  /** 2026-11-25 (LiveRoom) — beim Schüler: wie die Verbindung steht und ob er angemeldet ist. */
  room?: { readonly state: RoomState; readonly joined: boolean; /** Answers on their way. */ readonly waiting?: number } | null;
  /** 2026-12-26 — the pupil's own player while the class works on its own. */
  own?: ReactNode;
  /** The clock of the service (ms): is a big screen open? */
  clock?: number;
}) {
  const t = useT();
  const now = followNow(opened, session.state === 'closed', clock);
  const lesson = lessonNow(opened);
  /* This device, this lesson: the pupil took the big screen here (F4); in "the same as the big screen": moves the map alone. */
  const [mine, setMine] = useState(false);
  const [moves, setMoves] = useState(false);
  const pupil = projector ? null : pupilView(now, voteOpen(lesson), mine);
  const size = useMemo(() => partSize({ colSpan: 6, rowSpan: 5 }), []);
  const map = now.map;
  const overlay = now.content === 'slide' || now.content === 'question' || now.content === 'choice';
  const mirrored = now.mode === 'mirror';
  const loose = pupil === 'map' && mirrored && ((mine && now.pupils === 'front') || moves);
  /* Let loose, the map stays where the pupil has it: another camera of the teacher does not pull it away (another map of the world does). */
  const held = useRef<FollowMapState | null>(null);
  const kept: FollowMapState | null = !loose || map === null ? null : held.current !== null && held.current.view === map.view ? held.current : map;
  held.current = kept;
  const seen = kept ?? map;
  /* 2026-12-07 — selbst erkunden: die eigene Karte (bedienbar, eigener Fortschritt), dorthin gestellt, wo die Lehrerin ist. Die Leinwand bleibt geführt. */
  const explore = (now.mode === 'explore' || now.mode === 'path') && !projector;
  /* A run from the desk opens in its own player; said as a plain yes or no, so the older kind keeps its type. */
  const byDesk: boolean = isOwnRun(now.run);
  const run = now.mode === 'path' && !projector && !byDesk ? now.run : null;
  /* Nur eine neue Meldung (ihr `at`) stellt die Karte neu hin — der Abruf jede Sekunde baut sonst stets ein neues Objekt. */
  const view = useMemo(() => (seen === null ? null : { map: seen, explore, loose, run }), [seen?.at, seen?.view, seen === null, explore, loose, run?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  /* "Look to the front" and the own players need no map behind them. */
  const mapHere = projector ? now.content !== 'own' : pupil === 'map' || (pupil === 'lesson' && now.pupils === 'same');
  const toFront = mine && now.pupils === 'front' && mirrored && !voteOpen(lesson)
    ? <button type="button" className="wk-link-btn" onClick={() => setMine(false)} data-follow-to-front="">‹ {t('cogitaFollow.front.look')}</button> : null;
  const row = pupil === 'map' && mirrored ? toFront ?? (
    <button type="button" className="wk-link-btn" onClick={() => setMoves((x) => !x)} data-follow-moves={moves ? '1' : '0'}>{moves ? `‹ ${t('cogitaFollow.front.followAgain')}` : t('cogitaFollow.front.moveMyself')}</button>
  ) : null;
  const thing = projector && isOwnRun(now.run) && now.content === 'own' ? ownThingOf(now.run) : null;
  const count = thing === null ? null : ownCounts(ownRows(opened, thing, null, 0));
  const revealed = lesson.vote?.kind === 'question' && lesson.vote.reveal !== null && lesson.vote.q.step === lesson.step?.step ? lesson.vote.reveal : null;
  return (
    <div className={`cg-follow${projector ? ' is-projector' : ''}${explore ? ' is-explore' : ''}${row !== null ? ' has-row' : ''}`} data-follow-screen={now.content} data-follow-pupil={pupil ?? undefined} data-follow-loose={loose ? '1' : undefined} data-follow-mode={now.mode} data-follow-session={session.sessionId}>
      {/* 2026-11-25 (Eigentümer) — die Leinwand wie die einer Stunde: ohne Leiste, die Karte über den ganzen Schirm, Folie und Frage als ihre Leinwand. */}
      {!projector && <p className="cg-follow-banner" role="status"><span className="cg-follow-dot" aria-hidden="true" />{pupil === 'own' ? t('cogitaFollow.own.banner') : run !== null ? t('cogitaFollow.screen.bannerPath') : explore ? t('cogitaFollow.screen.bannerExplore') : t('cogitaFollow.screen.banner')}{now.config !== null && now.config.title !== '' && <> · <TexText text={now.config.title} /></>}
        {room !== null && (
          <span className={`cg-follow-room is-${room.state}`} data-follow-room-state={room.state}>
            {(room.waiting ?? 0) > 0 && room.state !== 'ok' ? t('cogitaFollow.screen.roomKept') : room.state === 'ok' ? ((room.waiting ?? 0) > 0 ? t('cogitaFollow.screen.roomSending') : room.joined ? t('cogitaFollow.screen.roomOk') : t('cogitaFollow.screen.roomJoining'))
              : room.state === 'teacher-away' ? t('cogitaFollow.screen.roomTeacherAway') : t('cogitaFollow.screen.roomDown')}
          </span>
        )}
      </p>}
      {row !== null && <div className="cg-follow-row">{row}</div>}
      <div className="cg-follow-body">
        {mapHere && now.config !== null && seen !== null && view !== null && (
          <div className={`cg-follow-map${overlay ? ' is-under' : ''}`} data-follow-map={seen.view} data-follow-cam={seen.cam === null ? '' : `${seen.cam.cx.toFixed(1)},${seen.cam.cy.toFixed(1)},${seen.cam.rot.toFixed(0)}`} aria-hidden={overlay ? true : undefined}>
            <FollowViewContext.Provider value={view}>
              <Suspense fallback={null}>
                <ViewView config={{ title: '', library: now.config.library, view: seen.view, mode: 'krajobraz', answers: now.config.classArea, rewards: '', switching: false }}
                  ctx={{ moduleId: `follow-${session.sessionId}`, size, whole: true }} />
              </Suspense>
            </FollowViewContext.Provider>
          </div>
        )}
        {overlay && (projector || pupil === 'lesson') && (
          <div className="cg-follow-content" data-follow-content={now.content}>
            {projector ? <LessonScreen opened={opened} title={now.config?.title ?? ''} />
              : <ZoomView watch={`${lesson.step?.flow ?? ''}:${lesson.step?.step ?? ''}`} lead={toFront}><LessonPlay sessionId={session.sessionId} opened={opened} slots={slots} learner={null} sent={sent} onTheWay={(room?.waiting ?? 0) > 0} onVote={onVote ?? (() => undefined)} /></ZoomView>}
          </div>
        )}
        {pupil === 'front' && <PupilFront title={now.config?.title ?? ''} onShow={() => setMine(true)} last={revealed === null || !sent.has(revealed.index) || lesson.vote?.kind !== 'question' || lesson.vote.q.predict === true ? null : wordOf(revealed.card, sent.get(revealed.index))} />}
        {pupil === 'own' && <div className="cg-follow-content" data-follow-content="own">{own}</div>}
        {count !== null && (
          <div className="cg-own-screen" data-own-screen="" data-own-screen-done={count.done} data-own-screen-total={count.total}>
            <p>{t('cogitaFollow.own.screen')}</p>
            {now.run?.title !== undefined && <h2><TexText text={now.run.title} /></h2>}
            {count.total > 0 && <p className="cg-own-screen-n">{t('cogitaFollow.own.screenDone', { done: count.done, count: count.total })}</p>}
          </div>
        )}
        {(projector ? now.content === 'none' : pupil === 'none') && <p className="cg-follow-wait" data-follow-wait="">{t('cogitaFollow.screen.wait')}</p>}
      </div>
    </div>
  );
}

/** One's own answer in one word, for "Look to the front". */
function wordOf(card: Parameters<typeof checkCard>[0], given: unknown): 'right' | 'partly' | 'wrong' | null {
  try { const c = checkCard(card, given).correctness; return c >= 0.999 ? 'right' : c > 0 ? 'partly' : 'wrong'; } catch { return null; }
}

/* -- Der Schüler: suchen, folgen, abstimmen ------------------------------------------------------------------------------ */

/**
 * 2026-11-25 (LiveRoom, Eigentümer: „eine echte Live-Stunde: wer mit einem neuen Link kommt, ist dabei; jede Sekunde Verbindung") —
 * DER WEG DES SCHÜLERS, Schritt für Schritt und sichtbar:
 *
 * <code>
 *   suchen       alle 3 s: läuft in dieser Baza eine Folge-Stunde, die ich (Konto) oder mein Platz lesen darf?
 *   Schlüssel    SELBST GERECHNET aus dem Schlüssel der Klasse — ein Konto aus seinem Ring, ein Platz aus der Rolle, die ihm der
 *                Link der Klasse gab (`seatAreaKeys`). Keine Identität, kein Warten auf die Lehrerin. Nur wenn das fehlt: der
 *                verpackte Schlüssel, den ihr Gerät Plätzen alle 5 s gibt (der alte Weg, als Rückfall).
 *   anmelden     „join" (versiegelt für die Przyjęcia der Klasse; ohne sie unter dem Schlüssel der Stunde) — wiederholt, bis es
 *                angekommen ist
 *   im Raum      jede Sekunde ein Abruf (zugleich der Herzschlag: die Lehrerin sieht, wer da ist); der Dienst sagt, wann die
 *                Lehrerin zuletzt da war — die Zeile oben sagt es dem Schüler
 * </code>
 */
type Stage = { readonly code: 'nokey' | 'noclass' | 'search'; readonly why: string };

interface Found {
  readonly row: SessionRow;
  readonly cred: Credentials;
  readonly keys: ReadonlyMap<number, Uint8Array>;
  readonly participant: string;
  readonly name: string;
}

/** 2026-12-26 — a lesson that ended while this device was away, with answers that were not counted yet: opened once more, unseen (`keptVotes.ts`). */
const leftOpen = (s: SessionRow, participant: string): boolean => (s.state === 'finished' || s.state === 'closed') && hasOpenVotes(s.sessionId, participant);
const runningFirst = (a: SessionRow, b: SessionRow): number => Number(b.state === 'running') - Number(a.state === 'running');

const deriveAll = async (sessionId: string, area: ReadonlyMap<number, Uint8Array>): Promise<Map<number, Uint8Array>> => {
  const keys = new Map<number, Uint8Array>();
  for (const [e, k] of area) keys.set(e, await sessionKeyOf(k, sessionId, e));
  return keys;
};

function useFollowSession(libraryId: string, me: Me | null | undefined, pass: SeatPass | null, seatName: string, onStage: (s: Stage | null) => void): Found | null {
  const [found, setFound] = useState<Found | null>(null);
  const stageRef = useRef(onStage);
  stageRef.current = onStage;
  const passSig = pass?.token ?? '';
  useEffect(() => {
    let alive = true;
    let waiting = false;
    let noClass = false;
    /* Die Schlüssel der Klasse, die der Platz hält — je Bereich gemerkt (und wieder geholt, solange die Epoche fehlt). */
    const held = new Map<string, Map<number, Uint8Array>>();
    let wrapPrivate: Uint8Array | null | undefined;
    const look = async (): Promise<Found | null> => {
      waiting = false;
      noClass = false;
      if (pass !== null) {
        const { sessions } = await seatSessions(pass.token);
        /* 2026-11-26 — die älteste laufende zuerst: dieselbe, die die Lehrerin übernimmt (`oldestFirst`). */
        for (const one of [...sessions].sort((a, b) => runningFirst(a.session, b.session) || oldestFirst(a.session, b.session))) {
          const s = one.session;
          if (s.kind !== 'lesson' || !(s.state === 'running' || leftOpen(s, pass.seatId)) || (s.libraryId ?? '').toLowerCase() !== libraryId.toLowerCase()) continue;
          if (!(await followMetaOf(s.sessionId, { seat: pass.token })).follow) continue;
          let area = held.get(s.areaId);
          if (area === undefined || !area.has(s.epoch)) {
            area = await seatAreaKeys(pass, s.areaId).catch(() => new Map<number, Uint8Array>());
            held.set(s.areaId, area);
          }
          const keys = await deriveAll(s.sessionId, area);
          if (!keys.has(s.epoch) && one.keys.length > 0) {
            /* Der Rückfall: der verpackte Schlüssel (dafür braucht es die Identität des Platzes). */
            if (wrapPrivate === undefined) {
              wrapPrivate = await (async () => {
                const { identity } = await loadSeatChats(pass.token);
                if (identity === null) return null;
                return (await seatIdentity(pass.token, pass.seatId, pass.seatKey, identity)).wrapPrivateKey;
              })().catch(() => null);
            }
            if (wrapPrivate !== null) {
              for (const k of one.keys) {
                if (keys.has(k.epoch)) continue;
                const key = await unwrapForSeat(s.sessionId, pass.seatId, k.epoch, wrapPrivate, k.keySealed);
                if (key !== null) keys.set(k.epoch, key);
              }
            }
          }
          if (!keys.has(s.epoch)) { waiting = true; noClass ||= area.size === 0; continue; }
          return { row: s, cred: { seat: pass.token, participant: pass.seatId.toLowerCase() }, keys, participant: pass.seatId, name: seatName };
        }
        return null;
      }
      if (me == null) return null;
      const { sessions } = await loadSessions(undefined, libraryId);
      for (const s of sessions.filter((x) => x.kind === 'lesson' && (x.state === 'running' || leftOpen(x, me.person.id)) && !x.host).sort((a, b) => runningFirst(a, b) || oldestFirst(a, b)).slice(0, 8)) {
        if (!(await followMetaOf(s.sessionId)).follow) continue;
        const keys = await deriveAll(s.sessionId, await myEpochKeys(me.ring, s.areaId).catch(() => new Map<number, Uint8Array>()));
        if (!keys.has(s.epoch)) { waiting = true; continue; }
        return { row: s, cred: { participant: me.person.id.toLowerCase() }, keys, participant: me.person.id, name: me.names.get(me.person.id) ?? '' };
      }
      return null;
    };
    let timer = 0;
    const tick = () => {
      void look().then((f) => {
        if (!alive) return;
        stageRef.current(f === null && waiting ? { code: noClass ? 'noclass' : 'nokey', why: '' } : null);
        setFound((was) => (was !== null && f !== null && was.row.sessionId === f.row.sessionId ? was : f));
      }, (e: unknown) => {
        console.warn('follow: search failed', e);
        if (alive) stageRef.current({ code: 'search', why: e instanceof Error ? e.message : String(e) });
      }).finally(() => { if (alive) timer = window.setTimeout(tick, 3000); });
    };
    tick();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [libraryId, me, passSig]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

const deviceOf = (): string => {
  try { const k = 'recreatio:cogita:device'; let d = localStorage.getItem(k); if (d === null) { d = newId(); localStorage.setItem(k, d); } return d; } catch { return newId(); }
};

/** Wie die Verbindung gerade steht — aus dem letzten Abruf (jede Sekunde). */
type RoomState = 'ok' | 'teacher-away' | 'down';

function roomStateOf(pulse: RoomPulse | null, failing: string | null, now: number): RoomState {
  if (failing !== null || pulse === null || now - pulse.at > 6000) return 'down';
  if (pulse.pulse === null) return 'ok';
  return pulse.pulse.hostAgo === null || pulse.pulse.hostAgo > 10_000 ? 'teacher-away' : 'ok';
}

const ROOM = { room: true } as const;

/** Folgen: die Ereignisse (jede Sekunde), die eigene Stimme, „ich bin da" — wiederholt, bis es angekommen ist. */
function FollowLive({ found, holderHere }: { found: Found; /** Who learns here (the same person who follows). */ holderHere: () => Promise<Holder | null> }) {
  const t = useT();
  const { opened, raw, poke, session, pulse, failing, ready } = useEvents(found.row.sessionId, found.cred, found.keys, null, ROOM);
  const [intake, setIntake] = useState<Uint8Array | null | undefined>(undefined);
  const [joined, setJoined] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const device = useMemo(deviceOf, []);
  /* Die Przyjęcia der Klasse — fehlt sie, gehen Anmeldung und Stimmen unter dem Schlüssel der Stunde (andere Schüler bekommen sie nie). */
  useEffect(() => {
    let alive = true;
    void intakeOf(found.row.areaId).then((k) => { if (alive) setIntake(k); }, () => { if (alive) setIntake(null); });
    return () => { alive = false; };
  }, [found.row.areaId]);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const post = async (kind: 'join' | typeof PROGRESS, body: unknown) => {
    const eventId = newId();
    const viaIntake = intake != null;
    const sealed = viaIntake ? await sealForIntake(intake, eventId, body) : await sealForSession(found.keys.get(found.row.epoch)!, eventId, body);
    await postEvents(found.row.sessionId, [{ eventId, kind, epoch: viaIntake ? 0 : found.row.epoch, sealed }], found.cred);
    poke();
  };
  /* Anmelden, sobald klar ist, wohin — bei einem Fehler nach 3 s wieder, bis es angekommen ist. */
  useEffect(() => {
    if (intake === undefined || joined) return undefined;
    let alive = true;
    let timer = 0;
    const tryJoin = () => {
      void post('join', { participant: found.participant, name: found.name || found.participant.slice(-4), team: null, device })
        .then(() => { if (alive) setJoined(true); }, (e: unknown) => { console.warn('follow: join failed', e); if (alive) timer = window.setTimeout(tryJoin, 3000); });
    };
    tryJoin();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [intake, joined]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = session ?? found.row;
  const offset = pulse?.offset ?? 0;
  const said = useMemo(() => followNow(opened), [opened]);
  const ended = row.state === 'closed' || row.state === 'finished';
  /* 2026-12-26 — who learns here, in the base as this class has it: right answers count, and the own places are found (F4, F5). */
  const [holder, setHolder] = useState<Holder | null>(null);
  useEffect(() => {
    let alive = true;
    let timer = 0;
    const ask = () => { void holderHere().then((h) => { if (alive) setHolder(h); }, (e: unknown) => { console.warn('follow: the learner could not be opened', e); if (alive) timer = window.setTimeout(ask, 5000); }); };
    ask();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [found.row.sessionId, found.participant]); // eslint-disable-line react-hooks/exhaustive-deps
  const libraryId = said.config?.library ?? '';
  const base = usePageBase(libraryId, found.row.areaId);
  const { learner, failed: learnerFailed, retry } = useLearner(base.lib ?? null, holder, found.row.areaId);
  const sessionKey = found.keys.get(found.row.epoch)!;
  const { sent, vote, waiting } = useKeptVotes({ sessionId: found.row.sessionId, epoch: found.row.epoch, sessionKey, participant: found.participant, device, cred: found.cred, intake, opened, ready, ended, learner, offset, poke });
  /* Where this pupil is, one sender for each thing opened. */
  const ownRun = said.mode === 'path' && isOwnRun(said.run) && !ended ? said.run : null;
  const ownKey = ownRun === null ? '' : `${ownThingOf(ownRun).what}:${ownThingOf(ownRun).id}`;
  const sender = useRef<WhereSender | null>(null);
  const postRef = useRef(post);
  postRef.current = post;
  useEffect(() => {
    if (ownRun === null || intake === undefined) return undefined;
    const thing = ownThingOf(ownRun);
    const mine = whereSender((w) => postRef.current(PROGRESS, whereEvent(found.participant, thing, w, Date.now() + offsetRef.current)));
    sender.current = mine;
    if (lastWhere.current !== null) mine.tell(lastWhere.current);
    return () => { mine.stop(); if (sender.current === mine) sender.current = null; lastWhere.current = null; };
  }, [ownKey, intake === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  /* The player may speak before the post box of the class is known. */
  const lastWhere = useRef<Parameters<OnWhere>[0] | null>(null);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  const tellWhere = useMemo<OnWhere>(() => (w) => { lastWhere.current = w; sender.current?.tell(w); }, []);
  /*
    2026-12-07 — frei: nichts über der Seite. Sonst liegt die Stunde nur oben, wenn die Lehrerin ihr zuletzt etwas gezeigt hat
    (`classes/stage.ts`) — eine Sitzung, die danach begann, liegt darüber, und die Stunde wartet als Hinweis.
  */
  const [bumped, setBumped] = useState(0);
  const shows = !ended && said.mode !== 'free' && said.config !== null;
  const top = useStage(`follow:${found.row.sessionId}`, shows, Math.max(bumped, said.lastAt || Date.parse(found.row.createdAt) || 0));
  useOverPage(!shows ? null : top ? 'over' : 'call');
  if (!shows) return null;
  const state = roomStateOf(pulse, failing, now);
  if (!top) {
    return (
      <div className="cl-watch is-page" data-follow-behind={found.row.sessionId}>
        <section className="cl-session is-banner is-running">
          <div className="cl-session-head">
            <span className="cl-live-dot" aria-hidden="true" />
            <span className="cl-session-text"><strong>{t('cogitaFollow.screen.banner')}</strong></span>
            <button type="button" className="wk-btn" onClick={() => setBumped(Date.now())} data-follow-front="">{t('cogitaFollow.screen.lookBack')}</button>
          </div>
        </section>
      </div>
    );
  }
  return (
    <InClassOver.Provider value>
    <div className="cg-follow-overlay" data-follow-overlay={found.row.sessionId} data-follow-joined={joined ? '1' : '0'}>
      <FollowScreen session={row} opened={opened} slots={plains<{ index: number; form: string; count: number }>(raw, 'slot')} sent={sent} room={{ state, joined, waiting }} clock={now + offset} onVote={vote}
        own={ownRun === null ? null : (
          <Suspense fallback={null}>
            <OwnRun run={ownRun} library={libraryId} base={base} learner={learner} learnerFailed={learnerFailed === null ? null : retry} sessionKey={sessionKey} keepAs={`${found.row.sessionId}:${found.participant}`} onWhere={tellWhere} />
          </Suspense>
        )} />
    </div>
    </InClassOver.Provider>
  );
}

/**
 * IN DER KLASSE: führt die Lehrerin gerade (eine laufende Folge-Stunde dieser Baza), liegt ihre Ansicht über der Seite. Unter einem
 * `PersonProvider` gilt die gewählte Person ohne Konto; ohne Konto auf der Klassenseite (`aim`) der Platz, den dieser Browser für
 * sie hält (der eigene Link); sonst das Konto.
 */
export function FollowGate({ libraryId, who, aim }: { libraryId: string; who: Who | null; aim?: string }) {
  const me = useMe(who);
  const person = usePerson();
  const seat = person?.chosen?.kind === 'seat' ? person.chosen.seat : null;
  const kept = seat === null && who === null && aim !== undefined ? seatsExactly(aim)[0] ?? null : null;
  const t = useT();
  const [pass, setPass] = useState<SeatPass | null>(null);
  const [passProblem, setPassProblem] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const asSeat = seat !== null || kept !== null;
  useEffect(() => {
    let alive = true;
    setPassProblem(null);
    setPass(null);
    if (!asSeat) return undefined;
    void seatPassOf(seat, kept).then((p) => {
      if (!alive) return;
      setPass(p);
      if (p === null) setPassProblem(t('cogitaFollow.screen.noSeatKey'));
    }, (e: unknown) => {
      console.warn('follow: the seat could not be opened', e);
      if (alive) setPassProblem(e instanceof Error ? e.message : String(e));
    });
    return () => { alive = false; };
  }, [seat?.token, kept]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useFollowSession(libraryId, asSeat ? null : me, pass, person?.chosen?.name ?? '', setStage);
  const holderHere = async (): Promise<Holder | null> => (seat !== null ? holderOfSeat(seat) : kept !== null ? holderOfKeptSeat(kept)
    : me == null ? null : holderOfMe(me, person?.chosen?.kind === 'role' ? person.chosen.id : me.person.id));
  if (found !== null) return <FollowLive key={found.row.sessionId} found={found} holderHere={holderHere} />;
  /* Woran es hängt — nur, wenn etwas hängt. */
  const said = passProblem !== null ? { code: 'holder', text: t('cogitaFollow.screen.problemHolder', { why: passProblem }) }
    : stage?.code === 'nokey' ? { code: 'nokey', text: t('cogitaFollow.screen.problemKey') }
    : stage?.code === 'noclass' ? { code: 'noclass', text: t('cogitaFollow.screen.problemNoClass') }
    : stage?.code === 'search' ? { code: 'search', text: t('cogitaFollow.screen.problemSearch', { why: stage.why }) }
    : null;
  return said === null ? null : <p className="wk-note cg-follow-problem" role="status" data-follow-problem={said.code}>{said.text}</p>;
}
