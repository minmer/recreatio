/**
 * 2026-12-02 — ZAWODY IN DER NAUKA (Reiter „Zawody", `#/workspace/learn/<baza>/zawody[/<sitzung>[/ekran]]`).
 *
 * <code>
 *   die Liste     meine Zawody dieser Baza (und die anderer, bei denen ich mitmachen kann); neue entstehen auf der Weltkarte (☰)
 *   das Pult      NUR FÜR DEN GASTGEBER: die Steuerung (Start, Aufdecken, Dalej, Pause, QR auf der Leinwand, Ende) immer oben;
 *                 darunter „Live" (die Frage mit der richtigen Antwort und wer was antwortete, wie schnell — sonst sieht das
 *                 niemand), „Personen" (Verbindung, entfernen, wieder aufnehmen, ein neues Gerät mit einer Person
 *                 zusammenführen), „Statistik" (`ContestStats.tsx`) und „Beitreten" (QR, Code, Link, Regeln)
 *   die Leinwand  …/ekran: zeigt allen, was geschieht — und ENTSCHEIDET (`useDecider`): sie meldet sich beim Öffnen; gibt es
 *                 keine, kann das Pult selbst entscheiden. Die Frage in jeder Form (`QuestionView`), nach dem Aufdecken wie
 *                 viele was wählten; in einer Pause ein Vorhang; auf Wunsch der QR zum (Wieder-)Beitreten
 * </code>
 *
 * 2026-12-04 — WER HERAUSFÄLLT: wer nur die Verbindung verliert, ist mit demselben Gerät sofort wieder da (das Geheimnis liegt
 * im Gerät; im Pult wird der Punkt gelb, dann rot). Wer entfernt wurde, sieht es auf dem Gerät und kann wieder aufgenommen
 * werden. Wer auf einem neuen Gerät weitermacht (Akku leer), tritt mit dem QR neu bei; das Pult führt das neue Gerät mit der
 * Person zusammen — ihre Punkte und Antworten bleiben eins. Während das geschieht, hält die Pause alle Uhren an.
 */

import { QrCode } from '../../ui/QrCode';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { myEpochKeys } from '../../areas/area';
import { fmtDate, useT } from '../../core/i18n';
import { askText } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { FullFrame, InFullFrame } from '../../ui/FullFrame';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { deleteSession, joinSecretFor, loadSessions, openTitle, sessionKeyOf, setSessionState, type Credentials, type SessionRow } from '../live';
import { WorthTag } from '../DifficultyTag';
import { describeRules } from '../rules';
import { useBusy, useCtx } from '../ui';
import { ContestPlay } from './ContestPlay';
import { PromptText, QuestionView, secondsLeft, shownGiven } from './ContestBits';
import { BoardLegend, LiveBoard, Move, Podium, StartCall, Streak, TimerRing } from './ContestBoard';
import { Honours } from './CurioList';
import { StatsPortal } from './ContestPortal';
import { firstCorrect, standings } from './contestStandings';
import { contestLink, deckOf, newRejoinToken, postHost, rejoinHash, rejoinLink, screenTab, useContestStream } from './contestApi';
import { RejoinButton, RejoinProvider, type RejoinMade } from './RejoinQr';
import { serverNow, useServerClock, useTick } from './clock';
import {
  activeEntrants, clockOf, contestRosterFacts, effectiveReaction, MAX_ENTRANTS, pausedBetween, phaseOf, raceEnd, removedEntrants, startCall, tallyOf, type ContestState, type Entrant, type Phase,
  rulesFor
} from './contestModel';
import { useDecider } from './useDecider';
import { Corrected, PauseButtons, PauseWait } from './ContestHold';
import { ClassRoster, type RosterFacts } from '../classes/ClassRoster';
import type { ClassOf } from '../classes/classModel';
import { myClasses } from '../classes/classes';
import { Marker } from '../../ui/useMarker';
import './contest.css';

/* -- Der Reiter ----------------------------------------------------------------------------------------------------------- */

export function ContestTab({ trail, cards, go }: { trail: readonly string[]; cards: readonly Card[] | null; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const [rows, setRows] = useState<readonly SessionRow[] | null>(null);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const [tick, setTick] = useState(0);
  /* 2026-12-06 — die Klassen, die ich mit dieser Baza führe: Zawody für eine Klasse zeigen im Pult, wer aus der Klasse da ist. */
  const [classes, setClasses] = useState<readonly ClassOf[]>([]);
  useEffect(() => {
    if (me === null) return undefined;
    let alive = true;
    void myClasses(true, lib.libraryId).then((found) => { if (alive) setClasses(found); }, () => undefined);
    return () => { alive = false; };
  }, [me, lib.libraryId]);
  useEffect(() => {
    let alive = true;
    void loadSessions(undefined, lib.libraryId).then(async (r) => {
      const mine = r.sessions.filter((s) => s.kind === 'contest');
      if (!alive) return;
      setRows(mine);
      if (me === null) return;
      const names = new Map<string, string>();
      for (const s of mine) {
        try {
          const key = (await myEpochKeys(me.ring, s.areaId)).get(s.epoch);
          if (key !== undefined) names.set(s.sessionId, (await openTitle(await sessionKeyOf(key, s.sessionId, s.epoch), s)) ?? t('contest.tab.untitled'));
        } catch { /* ohne Namen */ }
      }
      if (alive) setTitles(names);
    }, () => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [lib.libraryId, me, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = trail[0];
  const chosen = rows?.find((r) => r.sessionId === open);
  if (open !== undefined && rows === null) return <Loading />;
  if (open !== undefined && chosen !== undefined) {
    const title = titles.get(chosen.sessionId) ?? t('contest.tab.untitled');
    /* 2026-12-22 (STAGE, W9/W17) — a contest is a place of the one stage, opened by its address at once; on the stage without flights (a soft change). */
    return (
      <FullFrame title={title} startOpen onExit={() => { go(); setTick((n) => n + 1); }} what="contest" kind="contest">
        {!chosen.host ? <MemberPlay session={chosen} onBack={() => go()} />
          : trail[1] === 'ekran' ? <ContestScreen session={chosen} cards={cards} />
          : <ContestPanel session={chosen} title={title} cards={cards} klass={classes.find((c) => c.areaId.toLowerCase() === chosen.areaId.toLowerCase()) ?? null} onBack={() => { go(); setTick((n) => n + 1); }} />}
      </FullFrame>
    );
  }

  return (
    <div className="cg" data-contest-tab="">
      <p className="wk-lede">{t('contest.tab.lede')} <a className="wk-link-btn" href={href('swiat')}>{t('contest.tab.toMap')}</a></p>
      {open !== undefined && <p className="wk-note">{t('contest.tab.gone')}</p>}
      {rows === null ? <Loading /> : rows.length === 0 ? <p className="wk-empty">{t('contest.tab.none')}</p> : (
        <ul className="lib-list">
          {rows.map((s) => (
            <li key={s.sessionId}>
              <button type="button" className="lib-row cg-card" onClick={() => go(s.sessionId)} data-contest-row={s.sessionId}>
                <span className="lib-row-title">{titles.get(s.sessionId) ?? t('contest.tab.untitled')} <span className={`cg-tag${s.state === 'running' ? ' is-ok' : ''}`}>{t(`contest.state.${s.state}`)}</span></span>
                <span className="lib-row-meta">{fmtDate(new Date(s.createdAt), { dateStyle: 'medium', timeStyle: 'short' }, t.lang)} · {s.host ? t('contest.tab.hosting') : t('contest.tab.canJoin')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Ein Mitglied des Bereichs macht mit — mit dem Schlüssel aus dem eigenen Ring, ohne Link. */
function MemberPlay({ session, onBack }: { session: SessionRow; onBack: () => void }) {
  const t = useT();
  const keys = useSessionKeys(session);
  /* 2026-12-23 (Z6, C.5 "one header") — in a place of the stage its ‹ is the way back: no second one */
  const inPlace = useContext(InFullFrame);
  return (
    <div className="cg">
      {!inPlace && <button type="button" className="wk-link-btn" onClick={onBack}>{t('contest.back')}</button>}
      {keys === null ? <Loading /> : <ContestPlay sessionId={session.sessionId} cred={{}} initialKeys={keys} />}
    </div>
  );
}

/** Die Schlüssel der Sitzung je Epoche — aus denen des Bereichs. */
function useSessionKeys(session: SessionRow): ReadonlyMap<number, Uint8Array> | null {
  const { me } = useCtx();
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array> | null>(null);
  useEffect(() => {
    if (me === null) { setKeys(new Map()); return; }
    void myEpochKeys(me.ring, session.areaId).then(async (area) => {
      const out = new Map<number, Uint8Array>();
      for (const [epoch, key] of area) out.set(epoch, await sessionKeyOf(key, session.sessionId, epoch));
      setKeys(out);
    }, () => setKeys(new Map()));
  }, [me, session.areaId, session.sessionId]);
  return keys;
}

/** Was Pult und Leinwand gemeinsam brauchen: Schlüssel, Strom, Karten, die Entscheidung. */
function useHost(session: SessionRow, cards: readonly Card[] | null, role: 'panel' | 'screen') {
  return useHostWith(session, useSessionKeys(session), cards, role);
}

/** Dasselbe mit gegebenen Schlüsseln — auch ohne Konto: eine vorübergehende Sitzung führt, wer ihr Geheimnis hat (`secret`, `temporary.ts`). */
export function useHostWith(session: SessionRow, keys: ReadonlyMap<number, Uint8Array> | null, cards: readonly Card[] | null, role: 'panel' | 'screen', hostSecret?: string) {
  const cred = useMemo<Credentials>(() => ({ participant: role, ...(hostSecret === undefined ? {} : { host: hostSecret }) }), [role, hostSecret]);
  const stream = useContestStream(session.sessionId, cred, keys ?? new Map());
  const epoch = Math.max(session.epoch, ...(keys === null ? [] : [...keys.keys()]));
  const key = keys?.get(epoch) ?? keys?.get(session.epoch);
  const keyEpoch = keys?.get(epoch) !== undefined ? epoch : session.epoch;
  const byKey = useMemo(() => new Map((cards ?? []).map((c) => [c.key, c] as const)), [cards]);
  const deck = useMemo(() => deckOf(stream.state.config, byKey), [stream.state.config, byKey]);
  /** Die GANZE Karte einer Frage (nach ihrem Schlüssel, sonst nach ihrer Stelle) — der Strom trägt sie ohne Antwort. */
  const cardOf = useCallback((k: string | null, index: number): Card | undefined => (k !== null ? byKey.get(k) : undefined) ?? deck[index], [byKey, deck]);
  const tab = useMemo(() => screenTab(), [session.sessionId, role]);
  /* 2026-12-21 — whose device has not been heard for a few seconds (the end waits a moment for its last answer). */
  const absent = useMemo(() => {
    const seen = stream.pulse?.pulse?.present ?? null;
    if (seen === null) return undefined;
    const near = new Set(seen.filter((p) => p.ago < 4000).map((p) => p.participant));
    return new Set(activeEntrants(stream.state).map((e) => e.id).filter((id) => !near.has(id)));
  }, [stream.pulse, stream.state]);
  const decider = useDecider({ sessionId: session.sessionId, state: stream.state, deck, byKey, ready: stream.ready && cards !== null, key, epoch: keyEpoch, tab, sessionState: stream.session?.state ?? session.state, poke: stream.poke, cred, ...(absent === undefined ? {} : { absent }) });
  /* Der Befehl nennt die Frage und den Stand, die das Pult sah — ein doppelter Klick trifft so nicht die nächste Frage. */
  const command = async (cmd: string) => {
    if (key === undefined) return;
    const q = stream.state.current;
    await postHost(session.sessionId, key, keyEpoch, [{ kind: 'cmd', plain: { cmd, index: q?.index ?? -1, revealed: q === null ? false : stream.state.reveals.has(q.index) } }], cred);
    stream.poke();
  };
  /** Ein offenes Ereignis des Gastgebers (entfernen, wieder aufnehmen, zusammenführen, Pause, QR). */
  const host = async (kind: 'kick' | 'readmit' | 'alias' | 'pause' | 'resume' | 'hold' | 'qr', plain: Record<string, unknown> = {}) => {
    if (key === undefined) return;
    await postHost(session.sessionId, key, keyEpoch, [{ kind, plain }], cred);
    stream.poke();
  };
  /* 2026-12-04 — das Geheimnis kommt aus dem Sitzungsschlüssel: QR und Link auch auf jedem anderen Gerät der Verwaltung. */
  const [secret, setSecret] = useState<string | null>(null);
  useEffect(() => { if (key === undefined) return; let alive = true; void joinSecretFor(session, key).then((v) => { if (alive) setSecret(v); }, () => undefined); return () => { alive = false; }; }, [session, key]);
  const link = secret !== null && key !== undefined ? contestLink(session.sessionId, secret, key, keyEpoch) : null;
  /** 2026-12-23 — der QR zum Wiedereinstieg einer Person (`RejoinQr.tsx`): ein neues Geheimnis, im Strom nur sein Abdruck. */
  const rejoin = key === undefined || link === null ? null : async (participant: string, name: string): Promise<RejoinMade> => {
    const token = newRejoinToken();
    const hash = await rejoinHash(token);
    await postHost(session.sessionId, key, keyEpoch, [{ kind: 'rejoin', plain: { participant, hash }, body: { name } }], cred);
    stream.poke();
    return { link: rejoinLink(link, token), hash };
  };
  return { keys, stream, deck, cardOf, decider, command, host, link, tab, rejoin };
}

/* -- Das Pult --------------------------------------------------------------------------------------------------------------- */

type Translate = ReturnType<typeof useT>;

const presenceOf = (ago: number | undefined): 'on' | 'slow' | 'off' => (ago === undefined ? 'off' : ago < 4000 ? 'on' : ago < 15_000 ? 'slow' : 'off');

type PanelTab = 'live' | 'people' | 'stats' | 'join';

/** 2026-12-06 — die Klasse in den Zawody (`contestRosterFacts`), dazu die Punkte unter der Person der Klasse. */
function classFacts(s: ContestState, present: readonly string[]): RosterFacts {
  const f = contestRosterFacts(s, present);
  return { ...f, scores: new Map(standings(s).map((r) => [f.memberOf(r.participant).toLowerCase(), r.total] as const)) };
}

function ContestPanel({ session, title, cards, klass, onBack }: { session: SessionRow; title: string; cards: readonly Card[] | null; klass: ClassOf | null; onBack: () => void }) {
  const t = useT();
  const { href } = useCtx();
  /* 2026-12-23 (Z6, C.5 "one header") — in a place of the stage its header says the name and ‹ leads back: neither twice */
  const inPlace = useContext(InFullFrame);
  const clock = useServerClock();
  useTick(500);
  const { stream, deck, cardOf, decider, command, host, link, rejoin } = useHost(session, cards, 'panel');
  const { busy, failed, run } = useBusy();
  const [tab, setTab] = useState<PanelTab>('live');
  const s = stream.state;
  const now = serverNow();
  const phase = phaseOf(s, now);
  const config = s.config;
  const people = activeEntrants(s);
  const present = useMemo(() => new Map((stream.pulse?.pulse?.present ?? []).map((p) => [p.participant, p.ago] as const)), [stream.pulse]);
  const q = s.current;
  const answeredNow = q === null ? new Set<string>() : s.answered.get(q.index) ?? new Set<string>();
  const deciderAlive = s.beat !== null && now - s.beat < 40_000;
  const c = q === null ? null : clockOf(s, q, now);
  const left = c === null ? null : secondsLeft(c.end, now);
  const closed = stream.session?.state === 'closed' || session.state === 'closed';

  if (config === null) return <Loading label={t('contest.panel.opening')} />;
  const raceDone = s.race === null ? 0 : people.filter((p) => deck.every((_, i) => s.answered.get(i)?.has(p.id) ?? false)).length;
  const live = config.mode === 'live';
  const offline = people.filter((p) => presenceOf(present.get(p.id)) === 'off').length;
  const removedCount = removedEntrants(s).length;

  return (
    <RejoinProvider value={{ state: s, make: rejoin }}>
    <div className="cg cg-ct-panel" data-contest-panel={phase}>
      <div className="cg-row-between">
        <span className="cg-row">
          {!inPlace && <button type="button" className="wk-link-btn" onClick={onBack}>{t('contest.back')}</button>}
          {!inPlace && <strong>{title}</strong>}
          <span className="cg-tag">{t(`contest.mode.${config.mode}`)}</span>
          <span className="cg-tag">{t(`contest.theme.${config.theme}`)}</span>
          <span className={`cg-tag${stream.realtime ? ' is-ok' : ''}`}>{stream.realtime ? t('contest.panel.realtime') : t('contest.panel.polling')}</span>
        </span>
        <span className="cg-row">
          <a className="wk-btn is-small" href={href('zawody', session.sessionId, 'ekran')} target="_blank" rel="noreferrer" data-contest-screen-link="">{t('contest.panel.openScreen')}</a>
          {!closed && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => setSessionState(session.sessionId, 'closed'))}>{t('contest.panel.close')}</button>}
          <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.deleteAsk'))) void run(async () => { await deleteSession(session.sessionId); onBack(); }); }}>{t('common.delete')}</button>
        </span>
      </div>

      <p className={`wk-note cg-ct-decider${decider.deciding || deciderAlive ? ' is-ok' : ' is-warn'}`} data-contest-decider={decider.deciding ? 'here' : deciderAlive ? 'screen' : 'none'}>
        {decider.deciding ? t('contest.panel.decidesHere') : deciderAlive ? t('contest.panel.decidesScreen') : t('contest.panel.noScreen')}
        {!decider.deciding && <button type="button" className="wk-link-btn" onClick={() => void run(decider.claim)} data-contest-decide-here="">{t('contest.panel.decideHere')}</button>}
      </p>
      {decider.problem !== null && <p className="wk-error">{decider.problem}</p>}
      {stream.failing !== null && <p className="wk-warn">{stream.failing}</p>}

      {/* Die Steuerung — immer oben, in jedem Reiter. */}
      <section className={`cg-card cg-ct-controlbar${s.paused ? ' is-paused' : ''}`} data-contest-control="">
        <p className="cg-ct-phase" data-contest-phase={phase}>
          {s.paused && <span className="cg-tag is-warn" data-contest-paused=""><Icon name="pause" /> {t('contest.pause.title')}</span>}
          {phase === 'lobby' && !startCall(s).waiting && t('contest.panel.lobby', { count: people.length, max: MAX_ENTRANTS, questions: deck.length })}
          {phase === 'lobby' && startCall(s).waiting && t('contest.call.panel', { ready: startCall(s).ready, of: startCall(s).of, missing: people.filter((p) => startCall(s).missing.includes(p.id)).map((p) => p.name || t('contest.someone')).join(', ') || '–' })}
          {(phase === 'countdown' || phase === 'question') && q !== null && t('contest.panel.question', { n: q.index + 1, total: q.total, answered: people.filter((p) => answeredNow.has(p.id)).length, count: people.length })}
          {phase === 'reveal' && q !== null && t('contest.panel.revealed', { n: q.index + 1, total: q.total })}
          {phase === 'race' && s.race !== null && t('contest.panel.race', { done: raceDone, count: people.length, left: secondsLeft(raceEnd(s, now) ?? s.race.endsAt, now) ?? 0 })}
          {phase === 'finished' && t('contest.panel.finished')}
          {left !== null && phase === 'question' && <span className="cg-timer"> {left}</span>}
          {offline > 0 && phase !== 'finished' && <span className="cg-tag is-warn">{t('contest.panel.offline', { count: offline })}</span>}
        </p>
        <div className="wk-actions">
          {phase === 'lobby' && <button type="button" className="wk-btn" disabled={busy || deck.length === 0 || people.length === 0 || closed} onClick={() => void run(() => command('start'))} data-contest-cmd="start">{startCall(s).waiting ? t('contest.call.now') : t('contest.panel.start')}</button>}
          {live && phase === 'question' && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => command('reveal'))} data-contest-cmd="reveal">{t('contest.panel.reveal')}</button>}
          {live && (phase === 'reveal' || phase === 'question') && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(() => command('next'))} data-contest-cmd="next">{q !== null && q.index + 1 >= q.total && phase === 'reveal' ? t('contest.panel.finish') : t('contest.panel.next')}</button>}
          {phase !== 'lobby' && phase !== 'finished' && <PauseButtons state={s} busy={busy} run={run} host={host} />}
          {phase !== 'finished' && <button type="button" className={`wk-btn ${s.qr ? '' : 'wk-btn-line'}`} aria-pressed={s.qr} disabled={busy || link === null} onClick={() => void run(() => host('qr', { show: !s.qr }))} data-contest-qr={s.qr ? 'on' : 'off'}><Icon name="grid" /> {s.qr ? t('contest.panel.qrHide') : t('contest.panel.qrShow')}</button>}
          {phase !== 'lobby' && phase !== 'finished' && <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.endAsk'))) void run(() => command('end')); }} data-contest-cmd="end">{t('contest.panel.end')}</button>}
        </div>
        {phase !== 'finished' && <PauseWait state={s} now={now} present={present} />}
        <Corrected state={s} now={now} />
        {deck.length < config.cards.length && <p className="wk-warn">{t('contest.panel.missingCards', { count: config.cards.length - deck.length })}</p>}
        {failed !== null && <p className="wk-error">{failed}</p>}
      </section>

      {/* 2026-12-06 — Zawody für eine Klasse: jede Person der Klasse — verbunden, beigetreten, noch nicht (sie treten auf der Seite der Klasse von selbst bei). */}
      {klass !== null && <ClassRoster klass={klass} live={live} facts={classFacts(s, [...present.keys()])} />}

      <div className="wk-tabs mo-bar" role="tablist" aria-label={t('contest.panel.tabs')}>
        {(['live', 'people', 'stats', 'join'] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'wk-tab wk-tab-on' : 'wk-tab'} onClick={() => setTab(id)} data-contest-panel-tab={id}>
            {t(`contest.panel.tab.${id}`)}
            {id === 'people' && <span className="wk-tab-n">{people.length}{removedCount > 0 ? ` · −${removedCount}` : ''}</span>}
          </button>
        ))}
        <Marker on={tab} />
      </div>

      {tab === 'live' && <LiveTab state={s} deck={deck} cardOf={cardOf} present={present} now={now} />}
      {tab === 'people' && <PeopleTab state={s} present={present} busy={busy} run={run} host={host} />}
      {tab === 'stats' && <StatsPortal state={s} cardOf={cardOf} />}
      {tab === 'join' && (
        <div className="cg-ct-panel-grid">
          <section className="cg-card cg-ct-join" data-contest-join="">
            <h3>{t('contest.panel.joinTitle')}</h3>
            {session.joinCode !== null && <p><span className="cg-muted">{t('contest.panel.code')}</span> <span className="cg-live-code" data-contest-code={session.joinCode}>{session.joinCode}</span></p>}
            {link !== null && <div className="cg-qr"><QrCode value={link} size={168} /></div>}
            {link !== null && <button type="button" className="wk-link-btn" onClick={() => void navigator.clipboard?.writeText(link)}>{t('contest.panel.copyLink')}</button>}
            {link === null && <p className="cg-muted">{t('contest.panel.noLink')}</p>}
            <p className="cg-muted">{t('contest.panel.codeSays', { where: `${window.location.origin}${window.location.pathname}#/zawody` })}</p>
          </section>
          <section className="cg-card">
            <h3>{t('contest.panel.rules')}</h3>
            <ul className="cg-muted">{describeRules(config.rules).map((l, i) => <li key={i}>{l}</li>)}</ul>
            <p className="cg-muted cg-ct-clock" data-contest-rtt={clock.rtt}>{t('contest.panel.clock', { rtt: clock.rtt, skew: clock.skew })}</p>
          </section>
        </div>
      )}
    </div>
    </RejoinProvider>
  );
}

/**
 * „LIVE" (nur das Pult): die Frage mit der richtigen Antwort und der Verteilung, während sie läuft; daneben jede Person — hat sie
 * geantwortet, was, richtig oder nicht, wie schnell (die Zeit, die zählt), ihre Verbindung. Im Rennen: wie weit jede ist.
 */
export function LiveTab({ state: s, deck, cardOf, present, now }: { state: ContestState; deck: readonly Card[]; cardOf: (key: string | null, index: number) => Card | undefined; present: ReadonlyMap<string, number>; now: number }) {
  const t = useT();
  const people = activeEntrants(s);
  const rows = standings(s);
  const rowOf = new Map(rows.map((r) => [r.participant, r] as const));

  if (s.config?.mode === 'race') {
    if (s.race === null) return <PeopleWaiting people={people} present={present} />;
    return (
      <section className="cg-card" data-contest-live-race="">
        <table className="cg-ct-table">
          <thead><tr><th>#</th><th>{t('contest.panel.colName')}</th><th>{t('contest.panel.colLink')}</th><th className="is-num">{t('contest.panel.colAnswered')}</th><th className="is-num">{t('contest.portal.colRight')}</th><th className="is-num">{t('contest.panel.colPoints')}</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const done = deck.filter((_, i) => s.answered.get(i)?.has(r.participant) ?? false).length;
              const right = s.marks.filter((m) => m.participant === r.participant && m.correct).length;
              const online = presenceOf(present.get(r.participant));
              return (
                <tr key={r.participant}>
                  <td>{r.place}</td><td>{r.name || t('contest.someone')}</td>
                  <td><span className={`cg-ct-dot is-${online}`} aria-hidden="true" />{t(`contest.panel.link.${online}`)}{online !== 'on' && <> <RejoinButton participant={r.participant} name={r.name || t('contest.someone')} /></>}</td>
                  <td className="is-num">{done}/{deck.length}</td><td className="is-num">{right}</td><td className="is-num"><strong>{r.total}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    );
  }

  const q = s.current;
  if (q === null) return <PeopleWaiting people={people} present={present} />;
  const card = cardOf(q.key, q.index) ?? s.reveals.get(q.index)?.card;
  const reveal = s.reveals.get(q.index) ?? null;
  const opened = s.answers.get(q.index);
  const counted = new Set(people.map((p) => p.id));
  const tally = tallyOf([...(opened?.values() ?? [])].filter((a) => counted.has(a.participant)));
  const answeredNow = s.answered.get(q.index) ?? new Set<string>();
  const list = people.map((p) => {
    const a = opened?.get(p.id);
    const reaction = a === undefined ? null : effectiveReaction(a, q.startsAt, a.at, pausedBetween(s.pauses, q.startsAt, a.at));
    const result = reveal?.results.find((r) => r.participant === p.id) ?? null;
    return { p, a, reaction, result, sentNotOpen: a === undefined && answeredNow.has(p.id), correct: a === undefined || card === undefined ? null : checkCard(card, a.given).correct };
  }).sort((x, y) => (x.reaction ?? Number.MAX_SAFE_INTEGER) - (y.reaction ?? Number.MAX_SAFE_INTEGER) || x.p.seq - y.p.seq);
  const fastest = reveal === null ? null : firstCorrect(reveal);

  return (
    <div className="cg-ct-live" data-contest-live={q.index}>
      <section className="cg-card cg-ct-liveq">
        <p className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })} · {t('contest.panel.onlyYou')} <WorthTag card={q.card} rules={s.config === null ? undefined : rulesFor(s.config.rules, q.card)} usual={s.config?.rules} /></p>
        <div className="cg-prompt"><PromptText card={card ?? q.card} /></div>
        {card !== undefined
          ? <div className="ct-theme cg-ct-preview" data-ct-theme="studio"><QuestionView card={card} tally={tally} show={reveal === null ? 'live' : 'reveal'} size="panel" /></div>
          : <p className="wk-warn">{t('contest.panel.missingCards', { count: 1 })}</p>}
      </section>
      <section className="cg-card cg-ct-answers">
        <h3>{t('contest.panel.answersTitle', { count: list.filter((x) => x.a !== undefined || x.sentNotOpen).length, total: people.length })}</h3>
        <div className="cg-ct-scroll">
          <table className="cg-ct-table" data-contest-live-answers={list.length}>
            <thead><tr><th>{t('contest.panel.colName')}</th><th>{t('contest.panel.colLink')}</th><th>{t('contest.portal.colAnswer')}</th><th>{t('contest.portal.colResult')}</th><th className="is-num">{t('contest.portal.colTime')}</th><th className="is-num">{t('contest.panel.colPoints')}</th></tr></thead>
            <tbody>
              {list.map(({ p, a, reaction, result, sentNotOpen, correct }) => {
                const online = presenceOf(present.get(p.id));
                const sc = rowOf.get(p.id);
                return (
                  <tr key={p.id} className={a === undefined ? 'is-waiting' : ''} data-contest-live-person={p.id}>
                    <td>{p.name || t('contest.someone')}{p.id === fastest && <span className="cg-ct-first" title={t('contest.board.first')}><Icon name="bolt" /></span>}{sc !== undefined && <Streak count={sc.streak} />}</td>
                    <td><span className={`cg-ct-dot is-${online}`} aria-hidden="true" /><span className="cg-muted">{t(`contest.panel.link.${online}`)}</span>{online !== 'on' && <> <RejoinButton participant={p.id} name={p.name || t('contest.someone')} /></>}</td>
                    <td>{a !== undefined && card !== undefined ? shownGiven(card, a.given) || '—' : sentNotOpen ? <span className="cg-muted">{t('contest.panel.opening')}</span> : <span className="cg-muted">{t('contest.now.waiting')}</span>}</td>
                    <td>{result !== null ? (result.late ? t('contest.now.late') : result.correct ? <span className="cg-ct-ok"><Icon name="check" /></span> : <span className="cg-ct-bad"><Icon name="x" /></span>)
                      : correct === null ? '' : correct ? <span className="cg-ct-ok"><Icon name="check" /></span> : <span className="cg-ct-bad"><Icon name="x" /></span>}</td>
                    <td className="is-num">{reaction === null || reaction >= Number.MAX_SAFE_INTEGER ? '–' : (reaction / 1000).toFixed(1)}</td>
                    <td className="is-num">{result?.points != null && result.points.total !== 0 && <span className={result.points.total > 0 ? 'cg-ct-ok' : 'cg-ct-bad'}>{result.points.total > 0 ? '+' : ''}{result.points.total} </span>}<strong>{sc?.total ?? 0}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {phaseOf(s, now) === 'reveal' && <LiveBoard rows={rows} variant="device" round={q.index} />}
      </section>
    </div>
  );
}

function PeopleWaiting({ people, present }: { people: readonly Entrant[]; present: ReadonlyMap<string, number> }) {
  const t = useT();
  if (people.length === 0) return <p className="wk-empty">{t('contest.panel.nobody')}</p>;
  return (
    <ul className="cg-ct-waiting">
      {people.map((p) => { const online = presenceOf(present.get(p.id)); return <li key={p.id}><span className={`cg-ct-dot is-${online}`} aria-hidden="true" />{p.name || t('contest.someone')}{p.team !== null && <span className="cg-muted"> · {p.team}</span>}</li>; })}
    </ul>
  );
}

/**
 * „PERSONEN": wer da ist (Verbindung, Laufzeit, Punkte), entfernen; wer entfernt ist, wieder aufnehmen; ein Gerät einer Person
 * zuordnen („dieses Gerät ist Ania" — wer auf einem neuen Gerät weiterspielt) und das wieder lösen.
 */
export function PeopleTab({ state: s, present, busy, run, host }: {
  state: ContestState; present: ReadonlyMap<string, number>; busy: boolean; run: (todo: () => Promise<unknown>) => Promise<void>;
  host: (kind: 'kick' | 'readmit' | 'alias', plain: Record<string, unknown>) => Promise<void>;
}) {
  const t = useT();
  const rowOf = new Map(standings(s).map((r) => [r.participant, r] as const));
  /* Nach dem Platz, dann nach dem Beitritt. */
  const people = activeEntrants(s).sort((a, b) => (rowOf.get(a.id)?.place ?? 999) - (rowOf.get(b.id)?.place ?? 999) || a.seq - b.seq);
  const [merging, setMerging] = useState<string | null>(null);
  const [into, setInto] = useState('');
  const merged = [...s.entrants.values()].filter((e) => e.mergedInto !== null);
  const gone = removedEntrants(s);
  const nameOf = (id: string) => s.entrants.get(id)?.name || t('contest.someone');
  const live = s.config?.mode !== 'race';
  const devicesOf = (id: string) => merged.filter((e) => e.mergedInto === id).length;

  return (
    <div className="cg-ct-people-tab">
      <section className="cg-card" data-contest-people={people.length}>
        <h3>{t('contest.panel.people', { count: people.length, max: MAX_ENTRANTS })}</h3>
        {people.length === 0 ? <p className="cg-muted">{t('contest.panel.nobody')}</p> : (
          <div className="cg-ct-scroll">
            <table className="cg-ct-table cg-ct-people">
              <thead>
                <tr><th>#</th><th>{t('contest.panel.colName')}</th><th>{t('contest.panel.colLink')}</th><th className="is-num">{t('contest.panel.colRtt')}</th><th className="is-num">{t('contest.panel.colStreak')}</th><th className="is-num">{t('contest.panel.colFirsts')}</th><th className="is-num">{t('contest.panel.colPoints')}</th><th /></tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const online = presenceOf(present.get(p.id));
                  const sc = rowOf.get(p.id);
                  const others = people.filter((o) => o.id !== p.id);
                  return (
                    <tr key={p.id} data-contest-person={p.id}>
                      <td className="ct-panel-place">{sc?.place ?? '–'}{sc !== undefined && <Move place={sc.place} prev={sc.prevPlace} />}</td>
                      <td>
                        {p.name || t('contest.someone')}{p.team !== null && <span className="cg-muted"> · {p.team}</span>}
                        {devicesOf(p.id) > 0 && <span className="cg-tag">{t('contest.portal.devices', { count: devicesOf(p.id) + 1 })}</span>}
                        {!p.hasKey && !s.granted.has(p.id) && <span className="cg-tag">{t('contest.panel.waitingKey')}</span>}
                      </td>
                      <td><span className={`cg-ct-dot is-${online}`} aria-hidden="true" />{t(`contest.panel.link.${online}`)}</td>
                      <td className="is-num">{p.rtt === null ? '–' : t('contest.panel.ms', { ms: Math.round(p.rtt) })}</td>
                      <td className="is-num">{sc === undefined ? '' : <Streak count={sc.streak} />}</td>
                      <td className="is-num">{sc?.firsts ?? 0}</td>
                      <td className="is-num"><strong>{sc?.total ?? 0}</strong></td>
                      <td className="cg-ct-acts">
                        {merging === p.id ? (
                          <span className="cg-row" data-contest-merge-form={p.id}>
                            <label className="cg-row"><span className="cg-muted">{t('contest.panel.mergeInto')}</span>
                              <select value={into} onChange={(e) => setInto(e.target.value)} data-contest-merge-into="">
                                <option value="">—</option>
                                {others.map((o) => <option key={o.id} value={o.id}>{o.name || t('contest.someone')}</option>)}
                              </select>
                            </label>
                            <button type="button" className="wk-btn is-small" disabled={busy || into === ''} onClick={() => void run(async () => { await host('alias', { from: p.id, to: into }); setMerging(null); setInto(''); })} data-contest-merge-go="">{t('contest.panel.mergeGo')}</button>
                            <button type="button" className="wk-link-btn" onClick={() => { setMerging(null); setInto(''); }}>{t('common.cancel')}</button>
                          </span>
                        ) : (
                          <>
                            <RejoinButton participant={p.id} name={p.name || t('contest.someone')} strong={online !== 'on'} />
                            {others.length > 0 && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setMerging(p.id); setInto(''); }} data-contest-merge={p.id}>{t('contest.panel.merge')}</button>}
                            <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.kickAsk', { name: p.name || t('contest.someone') }))) void run(() => host('kick', { participant: p.id })); }} data-contest-kick={p.id}>{t('contest.panel.kick')}</button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="cg-muted">{live ? t('contest.panel.mergeSays') : t('contest.panel.mergeSaysRace')}</p>
      </section>

      {merged.length > 0 && (
        <section className="cg-card" data-contest-merged={merged.length}>
          <h3>{t('contest.panel.mergedTitle')}</h3>
          <ul className="cg-ct-list">
            {merged.map((e) => (
              <li key={e.id}>
                <span>{t('contest.panel.mergedLine', { device: e.name || t('contest.someone'), person: nameOf(e.mergedInto!) })}</span>
                <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => host('alias', { from: e.id, to: e.id }))} data-contest-unmerge={e.id}>{t('contest.panel.unmerge')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {gone.length > 0 && (
        <section className="cg-card" data-contest-removed={gone.length}>
          <h3>{t('contest.panel.removedTitle')}</h3>
          <ul className="cg-ct-list">
            {gone.map((e) => (
              <li key={e.id}>
                <span>{e.name || t('contest.someone')}</span>
                <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => host('readmit', { participant: e.id }))} data-contest-readmit={e.id}>{t('contest.panel.readmit')}</button>
              </li>
            ))}
          </ul>
          <p className="cg-muted">{t('contest.panel.removedSays')}</p>
        </section>
      )}
    </div>
  );
}

/* -- Die Leinwand ----------------------------------------------------------------------------------------------------------- */

function ContestScreen({ session, cards }: { session: SessionRow; cards: readonly Card[] | null }) {
  const t = useT();
  useServerClock();
  useTick(200);
  useWakeLock();
  const { stream, deck, cardOf, decider, link } = useHost(session, cards, 'screen');
  const s = stream.state;
  const claimed = useRef(false);
  /* Die Leinwand meldet sich beim Öffnen — einmal; übernimmt eine andere, sagt sie es. */
  useEffect(() => {
    if (claimed.current || s.config === null || cards === null) return;
    claimed.current = true;
    if (!decider.deciding) void decider.claim();
  }, [s.config, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = s.config === null || cards === null ? <Loading label={t('contest.panel.opening')} /> : <ScreenBody state={s} deck={deck} link={link} code={session.joinCode} cardOf={cardOf} />;
  return (
    <div className="cg-projector ct-theme ct-screen" data-ct-theme={s.config?.theme ?? 'studio'} data-projector="" data-contest-screen={decider.deciding ? 'deciding' : 'watching'}>
      {body}
      <footer className="ct-foot">
        {decider.deciding ? <span className="ct-tag is-ok">{t('contest.screen.decides')}</span> : (
          <span className="ct-tag">{t('contest.screen.watching')} <button type="button" className="ct-linkbtn" onClick={() => void decider.claim()} data-contest-take-over="">{t('contest.screen.takeOver')}</button></span>
        )}
        {decider.problem !== null && <span className="ct-tag is-bad">{decider.problem}</span>}
        {stream.failing !== null && <span className="ct-tag is-bad">{stream.failing}</span>}
      </footer>
    </div>
  );
}

/** Die Fragen als Punkte: erledigt, jetzt, noch offen. */
function QuestionDots({ total, at }: { total: number; at: number }) {
  if (total > 40) return null;
  return <ol className="ct-qdots" aria-hidden="true">{Array.from({ length: total }, (_, i) => <li key={i} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} />)}</ol>;
}

/** Der QR zum Beitreten (und Wiederkommen) — mit Code und Adresse. */
function JoinCard({ link, code, size, title }: { link: string | null; code: string | null; size: number; title?: string }) {
  const t = useT();
  return (
    <div className="ct-lobby-join ct-panel">
      {link !== null && <div className="ct-qr"><QrCode value={link} size={size} /></div>}
      <div className="ct-lobby-code">
        {title !== undefined && <strong className="ct-join-title">{title}</strong>}
        {code !== null && <><span className="ct-muted">{t('contest.screen.code')}</span><span className="ct-code">{code}</span></>}
        <span className="ct-muted">{t('contest.screen.where', { where: `${window.location.host}${window.location.pathname}#/zawody` })}</span>
      </div>
    </div>
  );
}

export function ScreenBody({ state: s, deck, link, code, cardOf }: { state: ContestState; deck: readonly Card[]; link: string | null; code: string | null; cardOf?: (key: string | null, index: number) => Card | undefined }) {
  const t = useT();
  const now = serverNow();
  const phase = phaseOf(s, now);
  /* 2026-12-04 — am Ende: Podium oder Statistik (ein Knopf wechselt). */
  const [stats, setStats] = useState(false);
  const byIndex = useCallback((key: string | null, index: number): Card | undefined => s.reveals.get(index)?.card ?? cardOf?.(key, index) ?? deck[index], [s, cardOf, deck]);
  if (phase === 'finished' && stats) {
    return (
      <div className="ct-final-stats" data-contest-screen-stats="">
        <div className="ct-final-statshead">
          <h1 className="ct-title">{t('contest.screen.final', { title: s.config?.title ?? '' })}</h1>
          <button type="button" className="ct-send is-small" onClick={() => setStats(false)} data-contest-show-podium=""><Icon name="badge" /> {t('contest.screen.showPodium')}</button>
        </div>
        <div className="cg-ct-sheet"><StatsPortal state={s} cardOf={byIndex} view="screen" /></div>
      </div>
    );
  }
  const statsButton = phase === 'finished' ? <button type="button" className="ct-send is-small ct-final-statsbtn" onClick={() => setStats(true)} data-contest-show-stats=""><Icon name="flow" /> {t('contest.screen.showStats')}</button> : null;
  /* In einer Pause ein Vorhang über allem (mit dem QR, wenn er gewünscht ist); sonst der QR klein in der Ecke. */
  const over = s.paused && phase !== 'lobby' && phase !== 'finished'
    ? (
      <div className="ct-curtain" data-contest-curtain="">
        <div className="ct-curtain-box">
          <span className="ct-curtain-icon"><Icon name="pause" /></span>
          <h2 className="ct-title">{t('contest.pause.title')}</h2>
          <p className="ct-muted">{t('contest.pause.screen')}</p>
          {s.qr && <JoinCard link={link} code={code} size={220} title={t('contest.screen.rejoin')} />}
        </div>
      </div>
    )
    : s.qr && phase !== 'lobby' ? <aside className="ct-qr-float" data-contest-qr-float=""><JoinCard link={link} code={code} size={124} title={t('contest.screen.rejoin')} /></aside> : null;
  return <>{screenMain(s, deck, link, code, phase, now, t, byIndex)}<Corrected state={s} now={now} />{statsButton}{over}</>;
}

function screenMain(s: ContestState, deck: readonly Card[], link: string | null, code: string | null, phase: Phase, now: number, t: Translate, byIndex: (key: string | null, index: number) => Card | undefined) {
  const people = activeEntrants(s);
  const config = s.config!;
  const rows = standings(s);

  if (phase === 'lobby') {
    return (
      <div className="ct-lobby" data-contest-lobby={people.length}>
        <h1 className="ct-title">{config.title}</h1>
        <JoinCard link={link} code={code} size={260} />
        <p className="ct-joined"><strong>{people.length}</strong> / {MAX_ENTRANTS} · {t('contest.screen.joinedShort')}</p>
        {startCall(s).waiting && <StartCall ready={startCall(s).ready} of={startCall(s).of} />}
        <ul className="ct-names">{people.map((p) => <li key={p.id} className={`ct-name-chip${startCall(s).waiting && s.ready.has(p.id) ? ' is-ready' : ''}`}>{p.name || t('contest.someone')}</li>)}</ul>
        <p className="ct-muted">{t(`contest.mode.${config.mode}`)} · {t('contest.screen.questions', { count: deck.length })}</p>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className={`ct-final${rows.length > 3 ? ' has-rest' : ''}`} data-contest-final="">
        <h1 className="ct-title">{t('contest.screen.final', { title: config.title })}</h1>
        <div className="ct-final-main">
          <Podium rows={rows} />
          <Honours rows={rows} state={s} cardOf={byIndex} />
        </div>
        {rows.length > 3 && <section className="ct-panel ct-final-rest"><LiveBoard rows={rows.slice(3)} variant="screen" /></section>}
      </div>
    );
  }

  const side = (round: number | null) => (
    <aside className="ct-stage-side ct-panel">
      <h2 className="ct-side-title">{t('contest.board.title')}</h2>
      <LiveBoard rows={rows} variant="screen" round={round} />
      <BoardLegend />
    </aside>
  );

  if (config.mode === 'race' && s.race !== null) {
    const left = secondsLeft(phase === 'countdown' ? s.race.startsAt : raceEnd(s, now) ?? s.race.endsAt, now) ?? 0;
    return (
      <div className={`ct-stage${rows.length > 15 ? ' is-crowd' : ''}`} data-contest-race="">
        <section className="ct-stage-main ct-panel">
          <header className="ct-qhead"><span className="ct-qno">{config.title}</span></header>
          {phase === 'countdown' ? <Countdown seconds={left} /> : <p className="ct-bigclock" role="timer">{clockText(left)}</p>}
          <ul className="ct-progress">
            {rows.map((r) => {
              const done = deck.filter((_, i) => s.answered.get(i)?.has(r.participant) ?? false).length;
              return (
                <li key={r.participant}>
                  <span className="ct-name">{r.name || t('contest.someone')}</span>
                  <span className="ct-track"><span className="ct-bar" data-share={Math.round((done / Math.max(1, deck.length)) * 10)} /></span>
                  <span className="ct-muted">{done}/{deck.length}</span>
                </li>
              );
            })}
          </ul>
        </section>
        {side(null)}
      </div>
    );
  }

  const q = s.current!;
  const reveal = s.reveals.get(q.index) ?? null;
  const answeredNow = s.answered.get(q.index) ?? new Set<string>();
  const count = people.filter((p) => answeredNow.has(p.id)).length;
  const clock = clockOf(s, q, now);
  const fastest = reveal === null ? null : firstCorrect(reveal);
  const fastestMs = reveal?.results.find((r) => r.participant === fastest)?.reaction ?? null;
  const fastestName = rows.find((r) => r.participant === fastest)?.name ?? '';
  /* Aufgedeckt: die Karte des Aufdeckens (mit der Antwort) und die gezählten Antworten; davor die Frage, wie sie gestellt ist. */
  const card = reveal?.card ?? q.card;
  const counted = new Set(people.map((p) => p.id));
  const tally = reveal?.tally.length ? reveal.tally : tallyOf([...(s.answers.get(q.index)?.values() ?? [])].filter((a) => counted.has(a.participant)));
  return (
    <div className={`ct-stage${rows.length > 15 ? ' is-crowd' : ''}`} data-contest-question={q.index} data-contest-revealed={reveal === null ? '' : 'yes'} data-contest-countdown={phase === 'countdown' ? q.index : undefined}>
      <section className="ct-stage-main ct-panel">
        <header className="ct-qhead">
          <span className="ct-qno">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
          <WorthTag card={q.card} rules={s.config === null ? undefined : rulesFor(s.config.rules, q.card)} usual={s.config?.rules} />
          <QuestionDots total={q.total} at={q.index} />
          {phase === 'question' && reveal === null && clock !== null && <TimerRing end={clock.end} span={clock.span} now={now} />}
        </header>
        {phase === 'countdown' ? <Countdown seconds={secondsLeft(q.startsAt, now) ?? 0} /> : (
          <>
            <div className={`ct-prompt${card.drawing === undefined && card.prompt.every((p) => (p.markup ?? p.text).trim() === '') ? ' is-empty' : ''}`}><PromptText card={card} /></div>
            <QuestionView card={card} tally={tally} show={reveal === null ? 'ask' : 'reveal'} size="screen" />
            {reveal === null ? (
              <div className="ct-answered" data-contest-answered={count}>
                <span className="ct-track"><span className="ct-bar" data-share={Math.round((count / Math.max(1, people.length)) * 10)} /></span>
                <span>{t('contest.screen.answered', { count, total: people.length })}</span>
              </div>
            ) : (
              <p className="ct-summary ct-reveal">
                <span>{t('contest.screen.correctCount', { count: reveal.results.filter((r) => r.correct).length, total: people.length })}</span>
                {fastest !== null && fastestMs !== null && <span className="ct-fastest"><Icon name="bolt" /> {t('contest.screen.fastest', { name: fastestName || t('contest.someone'), s: (fastestMs / 1000).toFixed(1) })}</span>}
              </p>
            )}
          </>
        )}
      </section>
      {side(reveal === null ? null : q.index)}
    </div>
  );
}

/** Der Countdown: jede Sekunde springt neu auf. */
function Countdown({ seconds }: { seconds: number }) {
  const t = useT();
  return (
    <div className="ct-countdown">
      <span key={seconds} className="ct-count">{seconds}</span>
      <span className="ct-muted">{t('contest.screen.getReady')}</span>
    </div>
  );
}

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Der Bildschirm bleibt an, solange die Leinwand steht (wo es der Browser kann). */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (gone) void l.release().catch(() => undefined); else lock = l; }).catch(() => undefined);
    return () => { gone = true; void lock?.release().catch(() => undefined); };
  }, []);
}
