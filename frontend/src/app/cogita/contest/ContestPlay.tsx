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
import { AnswerInput, Verdict } from '../CardFace';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { joinByCode, keepTicket, loadSession, ticketFromAddress, ticketOf, type Credentials, type Ticket } from '../live';
import { Leaderboard, Podium, PromptText, secondsLeft } from './ContestBits';
import { entrantIdOf, entrantPair, entrantSecret, joinedAs, metaOf, openGrant, postEntrant, rememberJoined, useContestStream } from './contestApi';
import { serverNow, useServerClock, useTick } from './clock';
import { phaseOf } from './contestModel';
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

  if (meta === null) return stream.failing !== null ? <p className="wk-error">{stream.failing}</p> : <Loading label={t('contest.play.opening')} />;
  const title = s.config?.title ?? t('contest.play.title');

  if (joined === null) {
    return (
      <form className="wk-form cg cg-ct-joinform" data-contest-joinform="" onSubmit={(e) => { e.preventDefault(); void join(); }}>
        <h2 className="wk-h2">{title}</h2>
        <label className="wk-field"><span>{t('contest.play.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus data-contest-name="" /></label>
        <label className="wk-field"><span>{t('contest.play.team')}</span><input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={40} /></label>
        <button type="submit" className="wk-btn" disabled={busy || name.trim() === '' || me === null || pair === null} data-contest-join-btn="">{t('contest.play.join')}</button>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      </form>
    );
  }

  const myScore = s.scores.find((x) => x.participant === me) ?? null;
  const place = myScore === null ? null : s.scores.indexOf(myScore) + 1;
  const status = (
    <p className="cg-muted cg-ct-me" data-contest-me={me ?? ''}>
      {joined.name}{place !== null ? ` · ${t('contest.play.place', { place, count: s.scores.length })}` : ''}{myScore !== null ? ` · ${t('contest.play.points', { count: myScore.total })}` : ''}
      <span className={`cg-ct-dot is-${stream.failing === null ? 'on' : 'off'}`} aria-hidden="true" /> {t('contest.panel.ms', { ms: clock.latency })}
    </p>
  );
  const wrap = (body: ReactNode, mark: string) => (
    <div className="cg-live-screen cg-ct-play" data-contest-play={mark}>
      {status}
      {body}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );

  if (keys.size === 0) return wrap(<><h2>{title}</h2><p>{t('contest.play.waitKey')}</p></>, 'key');
  if (phase === 'finished') {
    return wrap(<><h2>{t('contest.play.over')}</h2>{place !== null && <p className="cg-ct-bigplace">{t('contest.play.yourPlace', { place })}</p>}<Podium scores={s.scores} me={me} /></>, 'final');
  }
  if (phase === 'lobby') return wrap(<><h2>{title}</h2><p>{t('contest.play.waitStart')}</p></>, 'lobby');

  if (!live && s.race !== null) {
    if (phase === 'countdown') return wrap(<p className="cg-ct-count">{secondsLeft(s.race.startsAt, now)}</p>, 'countdown');
    const left = secondsLeft(s.race.endsAt, now) ?? 0;
    const mine = s.marks.filter((m) => m.participant === me);
    const card = raceIndex >= 0 ? s.race.cards[raceIndex] : undefined;
    return wrap(
      <>
        <p className="cg-timer">{t('contest.play.raceLeft', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })} · {t('contest.play.raceAt', { n: Math.min(sent.size + 1, s.race.total), total: s.race.total })}</p>
        <ol className="cg-ct-dots" aria-label={t('contest.play.yourAnswers')}>
          {s.race.cards.map((_, i) => { const m = mine.find((x) => x.index === i); return <li key={i} className={m === undefined ? (sent.has(i) ? 'is-sent' : '') : m.correct ? 'is-right' : 'is-wrong'} />; })}
        </ol>
        {card !== undefined && left > 0 ? (
          <section className="cg-face" key={raceIndex} data-contest-race-q={raceIndex}>
            <div className="cg-prompt"><PromptText card={card} /></div>
            <AnswerInput card={card} onSubmit={(g) => void answer(raceIndex, g)} />
          </section>
        ) : <p>{t('contest.play.raceDone')}</p>}
        <Leaderboard scores={s.scores} limit={5} me={me} showLast={false} />
      </>, 'race');
  }

  if (q === null) return wrap(<p>{t('contest.play.waitStart')}</p>, 'lobby');
  if (phase === 'countdown') return wrap(<><span className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span><p className="cg-ct-count">{secondsLeft(q.startsAt, now)}</p></>, 'countdown');
  const reveal = s.reveals.get(q.index) ?? null;
  if (reveal !== null) {
    const mine = reveal.results.find((r) => r.participant === me);
    return wrap(
      <>
        <span className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
        {sent.has(q.index)
          ? <Verdict card={reveal.card} outcome={checkCard(reveal.card, sent.get(q.index))} given={sent.get(q.index)} extra={mine === undefined ? null : <span>{mine.late ? t('contest.play.late') : t('contest.play.got', { count: mine.points?.total ?? 0 })}</span>} />
          : <p>{t('contest.play.noAnswer')}</p>}
        <Leaderboard scores={reveal.scores} limit={5} me={me} />
      </>, 'reveal');
  }
  const timerEnd = Math.min(...[q.deadline, s.timers.get(q.index) ?? null].filter((x): x is number => x !== null), Number.POSITIVE_INFINITY);
  const left = Number.isFinite(timerEnd) ? secondsLeft(timerEnd, now) : null;
  const over = left !== null && left <= 0;
  const waitText = sent.has(q.index) ? t('contest.play.sent') : over ? t('contest.play.timeUp') : null;
  return wrap(
    <>
      <span className="cg-muted">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}{left !== null ? ` · ${t('contest.play.left', { left })}` : ''}</span>
      {waitText !== null && <p>{waitText}</p>}
      {waitText === null && (
        <section className="cg-face" key={q.index} data-contest-q={q.index}>
          <div className="cg-prompt"><PromptText card={q.card as Card} /></div>
          <AnswerInput card={q.card} onSubmit={(g) => void answer(q.index, g)} />
        </section>
      )}
    </>, 'question');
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
