/**
 * 2026-12-02 — ZAWODY IN DER NAUKA (Reiter „Zawody", `#/workspace/learn/<baza>/zawody[/<sitzung>[/ekran]]`).
 *
 * <code>
 *   die Liste     meine Zawody dieser Baza (und die anderer, bei denen ich mitmachen kann); neue entstehen auf der Weltkarte (☰)
 *   das Pult      QR, Code, Link; wer da ist (Verbindung, Laufzeit, hat geantwortet, Punkte, entfernen); Start, Aufdecken, Dalej,
 *                 Ende — als Befehle an die Leinwand; „Leinwand öffnen" (ein eigener Tab, für den Beamer)
 *   die Leinwand  …/ekran: zeigt allen, was geschieht — und ENTSCHEIDET (`useDecider`): sie meldet sich beim Öffnen; gibt es
 *                 keine, kann das Pult selbst entscheiden
 * </code>
 */

import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { myEpochKeys } from '../../areas/area';
import { fmtDate, useT } from '../../core/i18n';
import { askText } from '../../ui/dialogs';
import { Loading } from '../../ui/Loading';
import type { Card } from '../cardBasics';
import { deleteSession, loadSessions, openTitle, secretOf, sessionKeyOf, setSessionState, type Credentials, type SessionRow } from '../live';
import { describeRules } from '../rules';
import { useBusy, useCtx } from '../ui';
import { ContestPlay } from './ContestPlay';
import { ChoiceBars, Leaderboard, Podium, PromptText, RightAnswer, secondsLeft } from './ContestBits';
import { contestLink, deckOf, postHost, screenTab, useContestStream } from './contestApi';
import { serverNow, useServerClock, useTick } from './clock';
import { activeEntrants, MAX_ENTRANTS, phaseOf, type ContestState } from './contestModel';
import { useDecider } from './useDecider';
import './contest.css';

/* -- Der Reiter ----------------------------------------------------------------------------------------------------------- */

export function ContestTab({ trail, cards, go }: { trail: readonly string[]; cards: readonly Card[] | null; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, me, href } = useCtx();
  const [rows, setRows] = useState<readonly SessionRow[] | null>(null);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const [tick, setTick] = useState(0);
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
    if (!chosen.host) return <MemberPlay session={chosen} onBack={() => go()} />;
    return trail[1] === 'ekran'
      ? <ContestScreen session={chosen} cards={cards} />
      : <ContestPanel session={chosen} title={title} cards={cards} onBack={() => { go(); setTick((n) => n + 1); }} />;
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
  return (
    <div className="cg">
      <button type="button" className="wk-link-btn" onClick={onBack}>{t('contest.back')}</button>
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
  const keys = useSessionKeys(session);
  const cred = useMemo<Credentials>(() => ({ participant: role }), [role]);
  const stream = useContestStream(session.sessionId, cred, keys ?? new Map());
  const epoch = Math.max(session.epoch, ...(keys === null ? [] : [...keys.keys()]));
  const key = keys?.get(epoch) ?? keys?.get(session.epoch);
  const keyEpoch = keys?.get(epoch) !== undefined ? epoch : session.epoch;
  const byKey = useMemo(() => new Map((cards ?? []).map((c) => [c.key, c] as const)), [cards]);
  const deck = useMemo(() => deckOf(stream.state.config, byKey), [stream.state.config, byKey]);
  const tab = useMemo(() => screenTab(), [session.sessionId, role]);
  const decider = useDecider({ sessionId: session.sessionId, state: stream.state, deck, byKey, ready: stream.ready && cards !== null, key, epoch: keyEpoch, tab, sessionState: stream.session?.state ?? session.state, poke: stream.poke });
  /* Der Befehl nennt die Frage und den Stand, die das Pult sah — ein doppelter Klick trifft so nicht die nächste Frage. */
  const command = async (cmd: string) => {
    if (key === undefined) return;
    const q = stream.state.current;
    await postHost(session.sessionId, key, keyEpoch, [{ kind: 'cmd', plain: { cmd, index: q?.index ?? -1, revealed: q === null ? false : stream.state.reveals.has(q.index) } }]);
    stream.poke();
  };
  const kick = async (participant: string) => { if (key !== undefined) { await postHost(session.sessionId, key, keyEpoch, [{ kind: 'kick', plain: { participant } }]); stream.poke(); } };
  const secret = secretOf(session.sessionId);
  const link = secret !== null && key !== undefined ? contestLink(session.sessionId, secret, key, keyEpoch) : null;
  return { keys, stream, deck, decider, command, kick, link, tab };
}

/* -- Das Pult --------------------------------------------------------------------------------------------------------------- */

const presenceOf = (ago: number | undefined): 'on' | 'slow' | 'off' => (ago === undefined ? 'off' : ago < 4000 ? 'on' : ago < 15_000 ? 'slow' : 'off');

function ContestPanel({ session, title, cards, onBack }: { session: SessionRow; title: string; cards: readonly Card[] | null; onBack: () => void }) {
  const t = useT();
  const { href } = useCtx();
  const clock = useServerClock();
  useTick(500);
  const { stream, deck, decider, command, kick, link } = useHost(session, cards, 'panel');
  const { busy, failed, run } = useBusy();
  const s = stream.state;
  const now = serverNow();
  const phase = phaseOf(s, now);
  const config = s.config;
  const people = activeEntrants(s);
  const present = new Map((stream.pulse?.pulse?.present ?? []).map((p) => [p.participant, p.ago] as const));
  const q = s.current;
  const answeredNow = q === null ? new Set<string>() : s.answered.get(q.index) ?? new Set<string>();
  const scoreOf = new Map(s.scores.map((sc, i) => [sc.participant, { ...sc, place: i + 1 }] as const));
  const deciderAlive = s.beat !== null && now - s.beat < 40_000;
  const timerEnd = q === null ? null : Math.min(...[q.deadline, s.timers.get(q.index) ?? null].filter((x): x is number => x !== null), Number.POSITIVE_INFINITY);
  const left = timerEnd === null || !Number.isFinite(timerEnd) ? null : secondsLeft(timerEnd, now);
  const closed = stream.session?.state === 'closed' || session.state === 'closed';

  if (config === null) return <Loading label={t('contest.panel.opening')} />;
  const raceDone = s.race === null ? 0 : people.filter((p) => deck.every((_, i) => s.answered.get(i)?.has(p.id) ?? false)).length;

  return (
    <div className="cg cg-ct-panel" data-contest-panel={phase}>
      <div className="cg-row-between">
        <span className="cg-row">
          <button type="button" className="wk-link-btn" onClick={onBack}>{t('contest.back')}</button>
          <strong>{title}</strong>
          <span className="cg-tag">{t(`contest.mode.${config.mode}`)}</span>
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

      <div className="cg-ct-panel-grid">
        <section className="cg-card cg-ct-join" data-contest-join="">
          <h3>{t('contest.panel.joinTitle')}</h3>
          {session.joinCode !== null && <p><span className="cg-muted">{t('contest.panel.code')}</span> <span className="cg-live-code" data-contest-code={session.joinCode}>{session.joinCode}</span></p>}
          {link !== null && <div className="cg-qr"><QRCodeSVG value={link} size={168} /></div>}
          {link !== null && <button type="button" className="wk-link-btn" onClick={() => void navigator.clipboard?.writeText(link)}>{t('contest.panel.copyLink')}</button>}
          {link === null && <p className="cg-muted">{t('contest.panel.noLink')}</p>}
          <p className="cg-muted">{t('contest.panel.codeSays', { where: `${window.location.origin}${window.location.pathname}#/zawody` })}</p>
        </section>

        <section className="cg-card cg-ct-control" data-contest-control="">
          <h3>{t('contest.panel.controlTitle')}</h3>
          <p data-contest-phase={phase}>
            {phase === 'lobby' && t('contest.panel.lobby', { count: people.length, max: MAX_ENTRANTS, questions: deck.length })}
            {(phase === 'countdown' || phase === 'question') && q !== null && t('contest.panel.question', { n: q.index + 1, total: q.total, answered: [...answeredNow].filter((id) => people.some((p) => p.id === id)).length, count: people.length })}
            {phase === 'reveal' && q !== null && t('contest.panel.revealed', { n: q.index + 1, total: q.total })}
            {phase === 'race' && s.race !== null && t('contest.panel.race', { done: raceDone, count: people.length, left: secondsLeft(s.race.endsAt, now) ?? 0 })}
            {phase === 'finished' && t('contest.panel.finished')}
            {left !== null && (phase === 'question') && <span className="cg-timer"> {left}</span>}
          </p>
          {q !== null && deck[q.index] !== undefined && phase !== 'finished' && config.mode === 'live' && (
            <div className="cg-ct-hostq">
              <p className="cg-prompt"><PromptText card={deck[q.index]!} /></p>
              <p className="cg-muted">{t('contest.panel.right')} <RightAnswer card={deck[q.index]!} /></p>
            </div>
          )}
          <div className="wk-actions">
            {phase === 'lobby' && <button type="button" className="wk-btn" disabled={busy || deck.length === 0 || people.length === 0 || closed} onClick={() => void run(() => command('start'))} data-contest-cmd="start">{t('contest.panel.start')}</button>}
            {config.mode === 'live' && phase === 'question' && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => command('reveal'))} data-contest-cmd="reveal">{t('contest.panel.reveal')}</button>}
            {config.mode === 'live' && (phase === 'reveal' || phase === 'question') && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(() => command('next'))} data-contest-cmd="next">{q !== null && q.index + 1 >= q.total && phase === 'reveal' ? t('contest.panel.finish') : t('contest.panel.next')}</button>}
            {phase !== 'lobby' && phase !== 'finished' && <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.endAsk'))) void run(() => command('end')); }} data-contest-cmd="end">{t('contest.panel.end')}</button>}
          </div>
          {deck.length < config.cards.length && <p className="wk-warn">{t('contest.panel.missingCards', { count: config.cards.length - deck.length })}</p>}
          {failed !== null && <p className="wk-error">{failed}</p>}
          <details className="cg-ct-rules"><summary>{t('contest.panel.rules')}</summary><ul className="cg-muted">{describeRules(config.rules).map((l, i) => <li key={i}>{l}</li>)}</ul></details>
          <p className="cg-muted cg-ct-clock" data-contest-rtt={clock.rtt}>{t('contest.panel.clock', { rtt: clock.rtt, skew: clock.skew })}</p>
        </section>
      </div>

      <section className="cg-card" data-contest-people={people.length}>
        <h3>{t('contest.panel.people', { count: people.length, max: MAX_ENTRANTS })}</h3>
        {people.length === 0 ? <p className="cg-muted">{t('contest.panel.nobody')}</p> : (
          <table className="cg-ct-people">
            <thead>
              <tr><th>#</th><th>{t('contest.panel.colName')}</th><th>{t('contest.panel.colLink')}</th><th>{t('contest.panel.colRtt')}</th><th>{t('contest.panel.colAnswered')}</th><th>{t('contest.panel.colPoints')}</th><th /></tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const online = presenceOf(present.get(p.id));
                const sc = scoreOf.get(p.id);
                const answered = config.mode === 'race' ? deck.filter((_, i) => s.answered.get(i)?.has(p.id) ?? false).length : null;
                return (
                  <tr key={p.id} data-contest-person={p.id}>
                    <td>{sc?.place ?? '–'}</td>
                    <td>{p.name || t('contest.someone')}{p.team !== null && <span className="cg-muted"> · {p.team}</span>}{!p.hasKey && !s.granted.has(p.id) && <span className="cg-tag">{t('contest.panel.waitingKey')}</span>}</td>
                    <td><span className={`cg-ct-dot is-${online}`} aria-hidden="true" />{t(`contest.panel.link.${online}`)}</td>
                    <td>{p.rtt === null ? '–' : t('contest.panel.ms', { ms: Math.round(p.rtt) })}</td>
                    <td>{answered !== null ? `${answered}/${deck.length}` : answeredNow.has(p.id) ? '✓' : '·'}</td>
                    <td>{sc?.total ?? 0}</td>
                    <td><button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.kickAsk', { name: p.name || t('contest.someone') }))) void run(() => kick(p.id)); }} data-contest-kick={p.id}>{t('contest.panel.kick')}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/* -- Die Leinwand ----------------------------------------------------------------------------------------------------------- */

function ContestScreen({ session, cards }: { session: SessionRow; cards: readonly Card[] | null }) {
  const t = useT();
  useServerClock();
  useTick(200);
  useWakeLock();
  const { stream, deck, decider, link } = useHost(session, cards, 'screen');
  const s = stream.state;
  const claimed = useRef(false);
  /* Die Leinwand meldet sich beim Öffnen — einmal; übernimmt eine andere, sagt sie es. */
  useEffect(() => {
    if (claimed.current || s.config === null || cards === null) return;
    claimed.current = true;
    if (!decider.deciding) void decider.claim();
  }, [s.config, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = s.config === null || cards === null ? <Loading label={t('contest.panel.opening')} /> : <ScreenBody state={s} deck={deck} link={link} code={session.joinCode} />;
  return (
    <div className="cg-live cg-projector cg-ct-screen" data-projector="" data-contest-screen={decider.deciding ? 'deciding' : 'watching'}>
      {body}
      <footer className="cg-ct-foot">
        {decider.deciding ? <span className="cg-tag is-ok">{t('contest.screen.decides')}</span> : (
          <span className="cg-row"><span className="cg-tag">{t('contest.screen.watching')}</span><button type="button" className="wk-link-btn" onClick={() => void decider.claim()} data-contest-take-over="">{t('contest.screen.takeOver')}</button></span>
        )}
        {decider.problem !== null && <span className="wk-error">{decider.problem}</span>}
        {stream.failing !== null && <span className="wk-warn">{stream.failing}</span>}
      </footer>
    </div>
  );
}

function ScreenBody({ state: s, deck, link, code }: { state: ContestState; deck: readonly Card[]; link: string | null; code: string | null }) {
  const t = useT();
  const now = serverNow();
  const phase = phaseOf(s, now);
  const people = activeEntrants(s);
  const config = s.config!;

  if (phase === 'lobby') {
    return (
      <div className="cg-live-screen cg-ct-lobby" data-contest-lobby={people.length}>
        <h1>{config.title}</h1>
        <div className="cg-ct-lobby-join">
          {link !== null && <div className="cg-qr cg-ct-bigqr"><QRCodeSVG value={link} size={260} /></div>}
          <div>
            {code !== null && <p className="cg-ct-codehint">{t('contest.screen.code')}<span className="cg-live-code">{code}</span></p>}
            <p className="cg-muted">{t('contest.screen.where', { where: `${window.location.host}${window.location.pathname}#/zawody` })}</p>
          </div>
        </div>
        <p>{t('contest.screen.joined', { count: people.length, max: MAX_ENTRANTS })}</p>
        <ul className="cg-ct-names">{people.map((p) => <li key={p.id}>{p.name || t('contest.someone')}</li>)}</ul>
        <p className="cg-muted">{t('contest.screen.questions', { count: deck.length })}</p>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className="cg-live-screen" data-contest-final="">
        <h1>{t('contest.screen.final', { title: config.title })}</h1>
        <Podium scores={s.scores} />
      </div>
    );
  }

  if (config.mode === 'race' && s.race !== null) {
    const left = secondsLeft(phase === 'countdown' ? s.race.startsAt : s.race.endsAt, now);
    return (
      <div className="cg-live-screen" data-contest-race="">
        <h1>{config.title}</h1>
        {phase === 'countdown' ? <p className="cg-ct-count">{left}</p> : <p className="cg-timer">{t('contest.screen.raceLeft', { time: clockText(left ?? 0) })}</p>}
        <ul className="cg-ct-progress">
          {people.map((p) => {
            const done = deck.filter((_, i) => s.answered.get(i)?.has(p.id) ?? false).length;
            return <li key={p.id}><span>{p.name || t('contest.someone')}</span><progress max={Math.max(1, deck.length)} value={done} /><span>{done}/{deck.length}</span></li>;
          })}
        </ul>
        <Leaderboard scores={s.scores} limit={10} showLast={false} />
      </div>
    );
  }

  const q = s.current!;
  const reveal = s.reveals.get(q.index) ?? null;
  const answeredNow = s.answered.get(q.index) ?? new Set<string>();
  const count = people.filter((p) => answeredNow.has(p.id)).length;
  if (phase === 'countdown') {
    return (
      <div className="cg-live-screen" data-contest-countdown={q.index}>
        <span className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
        <p className="cg-ct-count">{secondsLeft(q.startsAt, now)}</p>
      </div>
    );
  }
  const timerEnd = Math.min(...[q.deadline, s.timers.get(q.index) ?? null].filter((x): x is number => x !== null), Number.POSITIVE_INFINITY);
  const left = Number.isFinite(timerEnd) ? secondsLeft(timerEnd, now) : null;
  const answers = [...(s.answers.get(q.index)?.values() ?? [])];
  return (
    <div className="cg-live-screen" data-contest-question={q.index} data-contest-revealed={reveal === null ? '' : 'yes'}>
      <span className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
      <div className="cg-prompt"><PromptText card={q.card} /></div>
      <ChoiceBars card={q.card} answers={answers} reveal={reveal === null ? null : reveal.card} />
      {reveal === null ? (
        <p className="cg-timer" data-contest-answered={count}>{left === null ? t('contest.screen.answered', { count, total: people.length }) : t('contest.screen.answeredLeft', { count, total: people.length, left })}</p>
      ) : (
        <>
          <p className="cg-ct-right"><strong>{t('contest.screen.rightIs')}</strong> <RightAnswer card={reveal.card} /></p>
          <p className="cg-muted">{t('contest.screen.correctCount', { count: reveal.results.filter((r) => r.correct).length, total: people.length })}</p>
          <Leaderboard scores={reveal.scores} limit={8} />
        </>
      )}
    </div>
  );
}

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Der Bildschirm bleibt an, solange die Leinwand steht (wo es der Browser kann). */
function useWakeLock(): void {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (gone) void l.release().catch(() => undefined); else lock = l; }).catch(() => undefined);
    return () => { gone = true; void lock?.release().catch(() => undefined); };
  }, []);
}
