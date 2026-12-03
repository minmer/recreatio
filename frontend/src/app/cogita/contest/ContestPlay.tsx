/**
 * 2026-12-02 — ZAWODY AUF DEM GERÄT EINES TEILNEHMERS: `#/zawody?sesja=…&j=…&k=…&e=…` (der QR der Leinwand) oder `#/zawody`
 * (den Code tippen); ein Mitglied des Bereichs auch in der Nauka (Reiter „Zawody").
 *
 * <code>
 *   beitreten   Name (und Team) — versiegelt an den Gastgeber; offen nur die Kennung aus dem Geheimnis des Geräts und sein
 *               P-256-Schlüssel. Wer mit dem Code kam, wartet, bis die Leinwand den Schlüssel freigibt (Sekunden).
 *   live        ein Countdown bis zur gemeinsamen Dienstzeit `startsAt`, dann die Frage; die Reaktionszeit misst das Gerät
 *               (vom Erscheinen bis zum Absenden); nach dem Aufdecken: richtig/falsch, die Punkte, der Platz
 *   Rennen      alle Fragen nacheinander im eigenen Tempo bis zum Ende der gemeinsamen Zeit; jede Antwort wird gleich gewertet
 * </code>
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { Icon } from '../../ui/icons';
import { AnswerInput } from '../CardFace';
import type { Card } from '../cardBasics';
import { joinByCode, keepTicket, loadSession, ticketFromAddress, ticketOf, type Credentials, type Ticket } from '../live';
import { ChoiceButtons, isChoice, PromptText, RightAnswer, secondsLeft } from './ContestBits';
import { Awards, BadgeChip, CountUp, LiveBoard, Move, PointsParts, Podium, Streak, TimerRing } from './ContestBoard';
import { awards, BADGES, standings, type Standing } from './contestStandings';
import { entrantIdOf, entrantPair, entrantSecret, joinedAs, metaOf, openGrant, postEntrant, rememberJoined, useContestStream } from './contestApi';
import { serverNow, useServerClock, useTick } from './clock';
import { clockOf, phaseOf, type Reveal } from './contestModel';
import './contest.css';

/** Was dieses Gerät je Frage gab (bleibt beim Neuladen — die Leinwand nimmt ohnehin nur die erste Antwort). */
function useSent(sessionId: string): [ReadonlyMap<number, unknown>, (index: number, given: unknown) => void] {
  const slot = `recreatio:cogita:contest:sent:${sessionId}`;
  const [sent, setSent] = useState<ReadonlyMap<number, unknown>>(() => {
    try { return new Map(Object.entries(JSON.parse(localStorage.getItem(slot) ?? '{}') as Record<string, unknown>).map(([k, v]) => [Number(k), v] as const)); } catch { return new Map(); }
  });
  const add = (index: number, given: unknown) => setSent((was) => {
    const next = new Map(was).set(index, given);
    try { localStorage.setItem(slot, JSON.stringify(Object.fromEntries(next))); } catch { /* nur jetzt */ }
    return next;
  });
  return [sent, add];
}

export function ContestPlay({ sessionId, cred: given, initialKeys }: { sessionId: string; cred: Credentials; initialKeys: ReadonlyMap<number, Uint8Array> }) {
  const t = useT();
  const clock = useServerClock();
  useTick(200);
  const secret = useMemo(() => entrantSecret(sessionId), [sessionId]);
  const [me, setMe] = useState<string | null>(null);
  const [pair, setPair] = useState<{ publicKey: string; privateKey: string } | null>(null);
  useEffect(() => { void entrantIdOf(secret).then(setMe); void entrantPair(sessionId).then(setPair); }, [secret, sessionId]);
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array>>(initialKeys);
  const cred = useMemo<Credentials>(() => ({ ...given, entrant: secret }), [given, secret]);
  const stream = useContestStream(sessionId, cred, keys);
  const s = stream.state;
  const meta = metaOf(stream.raw);
  const [joined, setJoined] = useState(() => joinedAs(sessionId));
  const [name, setName] = useState(joined?.name ?? '');
  const [team, setTeam] = useState(joined?.team ?? '');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, addSent] = useSent(sessionId);
  const shown = useRef(new Map<number, { perf: number; at: number }>());
  const [tab, setTab] = useState<'play' | 'rank'>('play');

  /* Die Freigabe des Schlüssels (wer mit dem Code kam). */
  useEffect(() => {
    if (me === null || pair === null || keys.size > 0) return;
    for (const e of stream.raw) {
      if (e.kind !== 'grant' || e.plain === null) continue;
      try {
        const g = JSON.parse(e.plain) as { participant?: string; epoch?: number; key?: string };
        if (g.participant !== me || typeof g.epoch !== 'number' || typeof g.key !== 'string') continue;
        const epoch = g.epoch;
        void openGrant(sessionId, me, pair.privateKey, epoch, g.key).then((key) => { if (key !== null) setKeys(new Map([[epoch, key]])); });
        break;
      } catch { /* weiter */ }
    }
  }, [stream.raw, me, pair, keys.size, sessionId]);

  const join = async () => {
    if (me === null || pair === null || meta === null) return;
    const n = name.trim().slice(0, 60);
    if (n === '') return;
    setBusy(true);
    setFailed(null);
    try {
      await postEntrant(sessionId, cred, meta.hostPublic, 'join', { participant: me, publicKey: pair.publicKey, hasKey: keys.size > 0, rtt: clock.rtt }, { name: n, team: team.trim() || null });
      rememberJoined(sessionId, n, team.trim() || null);
      setJoined({ name: n, team: team.trim() || null });
      stream.poke();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('contest.play.failed'));
    } finally {
      setBusy(false);
    }
  };

  const answer = async (index: number, givenAnswer: unknown) => {
    if (me === null || meta === null || sent.has(index)) return;
    const seen = shown.current.get(index);
    const reaction = seen === undefined ? 0 : Math.round(performance.now() - seen.perf);
    addSent(index, givenAnswer);
    try {
      await postEntrant(sessionId, cred, meta.hostPublic, 'answer', { participant: me, index },
        { participant: me, index, given: givenAnswer, reaction, shownAt: seen?.at ?? serverNow(), sentAt: serverNow(), rtt: clock.rtt });
      setFailed(null);
      stream.poke();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('contest.play.failed'));
    }
  };

  const now = serverNow();
  const phase = phaseOf(s, now);
  const q = s.current;
  const live = s.config?.mode !== 'race';
  /* Wann die Frage HIER erschien: in dem Bild, in dem sie zuerst gezeichnet wird. */
  const raceIndex = s.race === null ? -1 : s.race.cards.findIndex((_, i) => !sent.has(i));
  const showing = live ? (phase === 'question' && q !== null ? q.index : null) : (phase === 'race' && raceIndex >= 0 ? raceIndex : null);
  useLayoutEffect(() => {
    if (showing !== null && !shown.current.has(showing)) shown.current.set(showing, { perf: performance.now(), at: serverNow() });
  });
  /* Kommt eine neue Frage (oder beginnt das Rennen), geht das Gerät zurück zum Spiel — niemand verpasst sie in der Rangliste. */
  const turn = live ? (q === null ? -1 : q.index) : (s.race === null ? -1 : 0);
  useEffect(() => { if (turn >= 0) setTab('play'); }, [turn]);
  const rows = useMemo(() => standings(s), [s]);

  if (meta === null) return stream.failing !== null ? <p className="wk-error">{stream.failing}</p> : <Loading label={t('contest.play.opening')} />;
  const theme = s.config?.theme ?? meta.theme;
  const title = s.config?.title ?? t('contest.play.title');

  if (joined === null) {
    return (
      <div className="ct-theme ct-device" data-ct-theme={theme}>
        <form className="ct-panel ct-joinform" data-contest-joinform="" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <h2 className="ct-title">{title}</h2>
          <label className="ct-field"><span>{t('contest.play.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus data-contest-name="" /></label>
          <label className="ct-field"><span>{t('contest.play.team')}</span><input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={40} /></label>
          <button type="submit" className="ct-send" disabled={busy || name.trim() === '' || me === null || pair === null} data-contest-join-btn="">{t('contest.play.join')}</button>
          {failed !== null && <p className="ct-error" role="alert">{failed}</p>}
        </form>
      </div>
    );
  }

  const mine = rows.find((r) => r.participant === me) ?? null;
  const lastReveal = [...s.reveals.keys()].reduce((a, b) => Math.max(a, b), -1);
  const frame = (body: ReactNode, mark: string) => (
    <div className="ct-theme ct-device" data-ct-theme={theme} data-contest-play={mark} data-contest-tab={tab}>
      <header className="ct-device-head" data-contest-me={me ?? ''}>
        <span className="ct-me-name">{joined.name}</span>
        {mine !== null && <span className="ct-me-place">{t('contest.play.placeShort', { place: mine.place })}</span>}
        <strong className="ct-me-points"><CountUp value={mine?.total ?? 0} /></strong>
        {mine !== null && <Streak count={mine.streak} />}
        <span className={`ct-dot is-${stream.failing === null ? 'on' : 'off'}`} title={t('contest.panel.ms', { ms: clock.latency })} />
      </header>
      {keys.size > 0 && (
        <nav className="ct-tabs" role="tablist" aria-label={t('contest.tabs.label')}>
          <button type="button" role="tab" aria-selected={tab === 'play'} className={tab === 'play' ? 'is-on' : ''} onClick={() => setTab('play')} data-contest-tab-btn="play">{t('contest.tabs.play')}</button>
          <button type="button" role="tab" aria-selected={tab === 'rank'} className={tab === 'rank' ? 'is-on' : ''} onClick={() => setTab('rank')} data-contest-tab-btn="rank">
            {t('contest.tabs.rank')}{mine !== null && <span className="ct-tab-note">{t('contest.play.placeShort', { place: mine.place })}</span>}
          </button>
        </nav>
      )}
      <div className="ct-device-body">
        {tab === 'rank' && keys.size > 0 ? <RankTab rows={rows} mine={mine} me={me} round={lastReveal < 0 ? null : lastReveal} /> : body}
      </div>
      {failed !== null && <p className="ct-error" role="alert">{failed}</p>}
    </div>
  );

  if (keys.size === 0) return frame(<div className="ct-wait-block"><h2 className="ct-title">{title}</h2><p>{t('contest.play.waitKey')}</p></div>, 'key');
  if (phase === 'finished') {
    return frame(
      <div className="ct-final is-device">
        <h2 className="ct-title">{t('contest.play.over')}</h2>
        {mine !== null && <p className="ct-bigplace">{t('contest.play.yourPlace', { place: mine.place })} <span className="ct-muted">/ {rows.length}</span></p>}
        <Podium rows={rows} me={me} />
        <Awards list={awards(rows)} me={me} />
        {mine !== null && mine.badges.length > 0 && <div className="ct-badges">{mine.badges.map((b) => <BadgeChip key={b} id={b} />)}</div>}
      </div>, 'final');
  }
  if (phase === 'lobby') {
    return frame(
      <div className="ct-wait-block">
        <h2 className="ct-title">{title}</h2>
        <p className="ct-pulse">{t('contest.play.waitStart')}</p>
        <p className="ct-muted">{t('contest.play.toCollect')}</p>
        <div className="ct-badges">{BADGES.map((b) => <BadgeChip key={b} id={b} locked />)}</div>
      </div>, 'lobby');
  }

  if (!live && s.race !== null) {
    if (phase === 'countdown') return frame(<DeviceCountdown seconds={secondsLeft(s.race.startsAt, now) ?? 0} label={title} />, 'countdown');
    const left = secondsLeft(s.race.endsAt, now) ?? 0;
    const marks = s.marks.filter((m) => m.participant === me);
    const card = raceIndex >= 0 ? s.race.cards[raceIndex] : undefined;
    return frame(
      <>
        <p className="ct-qhead"><span className="ct-qno">{t('contest.play.raceAt', { n: Math.min(sent.size + 1, s.race.total), total: s.race.total })}</span><span className="ct-bigclock is-small">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</span></p>
        <ol className="ct-dots" aria-label={t('contest.play.yourAnswers')}>
          {s.race.cards.map((_, i) => { const m = marks.find((x) => x.index === i); return <li key={i} className={m === undefined ? (sent.has(i) ? 'is-sent' : '') : m.correct ? 'is-right' : 'is-wrong'} />; })}
        </ol>
        {card !== undefined && left > 0 ? <Ask key={raceIndex} card={card} onAnswer={(g) => void answer(raceIndex, g)} mark={`r${raceIndex}`} /> : <p>{t('contest.play.raceDone')}</p>}
        <LiveBoard rows={rows} me={me} variant="compact" limit={5} />
      </>, 'race');
  }

  if (q === null) return frame(<p className="ct-pulse">{t('contest.play.waitStart')}</p>, 'lobby');
  if (phase === 'countdown') return frame(<DeviceCountdown seconds={secondsLeft(q.startsAt, now) ?? 0} label={t('contest.screen.questionOf', { n: q.index + 1, total: q.total })} />, 'countdown');
  const reveal = s.reveals.get(q.index) ?? null;
  if (reveal !== null) {
    return frame(
      <>
        <RoundResult mine={mine} reveal={reveal} answered={sent.has(q.index)} count={rows.length} />
        <LiveBoard rows={rows} me={me} variant="compact" limit={5} round={q.index} />
      </>, 'reveal');
  }
  const c = clockOf(s, q);
  const over = c !== null && c.end <= now;
  return frame(
    <>
      <p className="ct-qhead">
        <span className="ct-qno">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
        {c !== null && <TimerRing end={c.end} span={c.span} now={now} />}
      </p>
      {sent.has(q.index) && <p className="ct-locked ct-panel" data-contest-sent=""><Icon name="check" /> {t('contest.play.sent')}</p>}
      {!sent.has(q.index) && over && <p className="ct-locked ct-panel">{t('contest.play.timeUp')}</p>}
      {!sent.has(q.index) && !over && <Ask key={q.index} card={q.card} onAnswer={(g) => void answer(q.index, g)} mark={String(q.index)} />}
    </>, 'question');
}

/** Eine Frage auf dem Gerät: Felder zum Antippen (in der Folge der Leinwand) oder das gewöhnliche Eingabefeld. */
function Ask({ card, onAnswer, mark }: { card: Card; onAnswer: (given: unknown) => void; mark: string }) {
  return (
    <section className="ct-ask" data-contest-q={mark}>
      <div className="ct-prompt is-device"><PromptText card={card} /></div>
      {isChoice(card) ? <ChoiceButtons card={card} onSubmit={onAnswer} /> : <div className="ct-panel ct-input"><AnswerInput card={card} onSubmit={onAnswer} /></div>}
    </section>
  );
}

function DeviceCountdown({ seconds, label }: { seconds: number; label: string }) {
  const t = useT();
  return (
    <div className="ct-countdown is-device">
      <span className="ct-muted">{label}</span>
      <span key={seconds} className="ct-count">{seconds}</span>
      <span className="ct-muted">{t('contest.screen.getReady')}</span>
    </div>
  );
}

/** NACH DEM AUFDECKEN, auf dem eigenen Gerät: richtig oder nicht, die Punkte (laufen hoch, in Teilen), zuerst?, Serie, Platz, neue Abzeichen. */
export function RoundResult({ mine, reveal, answered, count }: { mine: Standing | null; reveal: Reveal; answered: boolean; count: number }) {
  const t = useT();
  const state = mine?.now ?? (answered ? 'late' : 'none');
  const shownState = state === 'waiting' || state === 'answered' ? 'none' : state;
  const points = mine?.last ?? null;
  return (
    <section className={`ct-result ct-panel is-${shownState}`} data-contest-result={shownState}>
      <span className="ct-result-icon">{shownState === 'right' ? <Icon name="check" /> : shownState === 'wrong' ? <Icon name="x" /> : shownState === 'late' ? <Icon name="clock" /> : <Icon name="minus" />}</span>
      <h2 className="ct-result-title">{t(`contest.round.${shownState}`)}</h2>
      {points !== null && points.total !== 0 && <p className={`ct-result-points${points.total < 0 ? ' is-down' : ''}`}>{points.total > 0 ? '+' : ''}<CountUp value={points.total} from={0} /></p>}
      {points !== null && <PointsParts points={points} />}
      {mine !== null && (
        <ul className="ct-result-lines">
          {mine.firstNow && <li className="is-first"><Icon name="bolt" /> {t('contest.round.first')}</li>}
          {mine.streak >= 2 && <li className="is-streak"><Streak count={mine.streak} /> {t('contest.round.streak', { count: mine.streak })}</li>}
          {mine.lost >= 2 && <li className="is-lost">{t('contest.round.lost', { count: mine.lost })}</li>}
          <li className="is-place">{t('contest.round.place', { place: mine.place, count })} <Move place={mine.place} prev={mine.prevPlace} /></li>
        </ul>
      )}
      {mine !== null && mine.fresh.length > 0 && <div className="ct-badges is-fresh"><span className="ct-muted">{t('contest.round.newBadge')}</span>{mine.fresh.map((b) => <BadgeChip key={b} id={b} fresh />)}</div>}
      {shownState !== 'right' && <p className="ct-right"><span className="ct-muted">{t('contest.screen.rightIs')}</span> <strong><RightAnswer card={reveal.card} /></strong></p>}
    </section>
  );
}

/** DER REITER „RANGLISTE": der eigene Stand in Zahlen, die Abzeichen (gesammelt und noch offen), die ganze Liste. */
export function RankTab({ rows, mine, me, round }: { rows: readonly Standing[]; mine: Standing | null; me: string | null; round: number | null }) {
  const t = useT();
  return (
    <div className="ct-rank" data-contest-rank={rows.length}>
      {mine !== null && (
        <section className="ct-panel ct-mystats">
          <div><span className="ct-muted">{t('contest.stats.place')}</span><strong>{mine.place}<span className="ct-muted"> / {rows.length}</span></strong></div>
          <div><span className="ct-muted">{t('contest.stats.points')}</span><strong><CountUp value={mine.total} /></strong></div>
          <div><span className="ct-muted">{t('contest.stats.correct')}</span><strong>{mine.correct}<span className="ct-muted"> / {mine.answered}</span></strong></div>
          <div><span className="ct-muted">{t('contest.stats.streak')}</span><strong>{mine.streak}<span className="ct-muted"> · {t('contest.stats.best', { count: mine.bestStreak })}</span></strong></div>
          {mine.average !== null && <div><span className="ct-muted">{t('contest.stats.average')}</span><strong>{t('contest.award.seconds', { s: (mine.average / 1000).toFixed(1) })}</strong></div>}
          {mine.firsts > 0 && <div><span className="ct-muted">{t('contest.stats.firsts')}</span><strong>{mine.firsts}</strong></div>}
        </section>
      )}
      <div className="ct-badges">{BADGES.map((b) => <BadgeChip key={b} id={b} locked={!(mine?.badges.includes(b) ?? false)} />)}</div>
      <section className="ct-panel"><LiveBoard rows={rows} me={me} variant="device" round={round} /></section>
    </div>
  );
}

/* -- Die öffentliche Seite ------------------------------------------------------------------------------------------------ */

/** `#/zawody`: mit dem Link (QR) gleich dabei, sonst den Code tippen. Ohne Konto. */
export function ContestJoinPage() {
  const t = useT();
  const [ticket, setTicket] = useState<Ticket | null>(() => {
    const hash = window.location.hash;
    const fresh = ticketFromAddress(hash);
    const at = hash.indexOf('?');
    if (fresh !== null) {
      /* Geheimnis und Schlüssel verlassen die Adresszeile (wie beim Platz) — sie liegen im Tab. */
      window.history.replaceState(null, '', `${hash.slice(0, at)}?sesja=${encodeURIComponent(fresh.sessionId)}`);
      return fresh;
    }
    const id = at < 0 ? null : new URLSearchParams(hash.slice(at + 1)).get('sesja');
    return id === null ? null : ticketOf(id);
  });
  const [code, setCode] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (ticket === null) return;
    void loadSession(ticket.sessionId, { join: ticket.join }).then((r) => setOk(r.session.kind === 'contest' && r.session.state !== 'closed'), () => setOk(false));
  }, [ticket]);

  const enter = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const r = await joinByCode(code);
      if (r.session.kind !== 'contest') throw new Error(t('contest.play.notContest'));
      const made: Ticket = { sessionId: r.session.sessionId, join: r.join, key: null, epoch: null };
      keepTicket(made);
      window.history.replaceState(null, '', `#/zawody?sesja=${encodeURIComponent(made.sessionId)}`);
      setTicket(made);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('contest.play.failed'));
    } finally {
      setBusy(false);
    }
  };

  const keys = useMemo<ReadonlyMap<number, Uint8Array>>(() => (ticket?.key != null && ticket.epoch !== null ? new Map([[ticket.epoch, ticket.key]]) : new Map()), [ticket]);
  const cred = useMemo<Credentials>(() => (ticket === null ? {} : { join: ticket.join }), [ticket]);

  if (ticket === null || ok === false) {
    return (
      <form className="wk-form cg cg-ct-codeform" data-contest-code-form="" onSubmit={(e) => { e.preventDefault(); void enter(); }}>
        <h1 className="wk-h2">{t('contest.play.codeTitle')}</h1>
        {ok === false && <p className="wk-warn">{t('contest.play.gone')}</p>}
        <label className="wk-field"><span>{t('contest.play.code')}</span>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} autoFocus autoCapitalize="characters" autoComplete="off" inputMode="text" data-contest-code-input="" />
        </label>
        <button type="submit" className="wk-btn" disabled={busy || code.trim().length !== 6}>{t('contest.play.enter')}</button>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </form>
    );
  }
  if (ok === null) return <Loading label={t('contest.play.opening')} />;
  return <ContestPlay sessionId={ticket.sessionId} cred={cred} initialKeys={keys} />;
}
