/**
 * 2026-12-02 — ZAWODY AUF DEM GERÄT EINES TEILNEHMERS: `#/zawody?sesja=…&j=…&k=…&e=…` (der QR der Leinwand) oder `#/zawody`
 * (den Code tippen); ein Mitglied des Bereichs auch in der Nauka (Reiter „Zawody").
 *
 * <code>
 *   beitreten   Name (und Team) — versiegelt an den Gastgeber; offen nur die Kennung aus dem Geheimnis des Geräts und sein
 *               P-256-Schlüssel. Wer mit dem Code kam, wartet, bis die Leinwand den Schlüssel freigibt (Sekunden).
 *   live        ein Countdown bis zur gemeinsamen Dienstzeit `startsAt`, dann die Frage; die Reaktionszeit misst das Gerät
 *               (vom Erscheinen bis zum Absenden, ohne Pausen); nach dem Aufdecken OBEN die Frage, wie sie war — was richtig
 *               war, was ich wählte —, DARUNTER die Punkte, der Platz
 *   Rennen      alle Fragen nacheinander im eigenen Tempo bis zum Ende der gemeinsamen Zeit; jede Antwort wird gleich gewertet
 * </code>
 *
 * 2026-12-21 — A BAD LINE (`contestNet.ts`): an answer is kept here with its time and goes out until the service has it, also after the
 * reveal — the main screen counts it then; the next question opens at the moment the rules name, without waiting for a message.
 *
 * 2026-12-04 — WAS SCHIEFGEHEN KANN, OHNE DASS JEMAND HERAUSFÄLLT: eine Antwort, die nicht ankam, geht wieder hinaus (gezählt wird nur die
 * erste, die ankam); die Verbindung reisst — das Gerät sagt es und holt nach;
 * Pause des Gastgebers — die Frage verschwindet, die Zeit steht; entfernt — das Gerät sagt es und kommt von selbst zurück, sobald
 * der Gastgeber wieder aufnimmt; ein neues Gerät, vom Gastgeber mit der Person zusammengeführt — es spielt als sie weiter.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { Icon } from '../../ui/icons';
import { newId } from '../../core/ids';
import { useCardsAhead, useDeckAhead } from '../ahead';
import { AnswerInput } from '../CardFace';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { joinByCode, keepTicket, loadSession, ticketFromAddress, ticketOf, type Credentials, type SessionRow, type Ticket } from '../live';
import { ChoiceButtons, isChoice, PromptText, QuestionView, RightAnswer, secondsLeft, shownGiven } from './ContestBits';
import { BadgeChip, CountUp, LiveBoard, Move, PointsParts, Podium, StartCall, Streak, StreakMeter, TimerRing } from './ContestBoard';
import { BADGES, standings, type Standing } from './contestStandings';
import { entrantIdOf, entrantPair, entrantSecret, joinedAs, metaOf, openGrant, postAnswers, postEntrant, rejoinHash, rememberJoined, useContestStream } from './contestApi';
import { serverNow, useServerClock, useTick } from './clock';
import { foresee, nextTry } from './contestNet';
import { Honours } from './CurioList';
import { StatsPortal } from './ContestPortal';
import { Corrected } from './ContestHold';
import { WorthTag } from '../DifficultyTag';
import { streakValue, type LiveRules } from '../rules';
import { clockOf, pausedBetween, personOf, phaseOf, raceEnd, rejoinByHash, rulesFor, startCall, type Reveal, type Tally } from './contestModel';
import './contest.css';

/** Was dieses Gerät zu einer Frage schickte — mit seiner Zeit, damit ein zweiter Versuch dieselbe Zeit meldet. */
interface Sent {
  readonly given: unknown;
  readonly reaction: number;
  readonly shownAt: number;
  /** Der Dienst hat sie angenommen (ein Gerät sieht die Antworten im Strom nicht — auch die eigenen nicht). */
  readonly ok: boolean;
  /** 2026-12-21 — its number (the same at every attempt), when it was given (service time), how good the clock was, asked by the device itself. */
  readonly eventId?: string;
  readonly answeredAt?: number;
  readonly synced?: boolean;
  readonly rtt?: number;
  readonly ahead?: boolean;
}

/** No word from the service for this long: out of contact (ms). */
const SILENCE = 6000;
/** A clock compared over a slower line than this is not good enough to decide by (ms, there and back). */
const CLOCK_RTT = 4000;
/** So many answers go out in one request. */
const AT_ONCE = 20;

/** Was dieses Gerät je Frage gab (bleibt beim Neuladen — die Leinwand nimmt ohnehin nur die erste Antwort). */
function useSent(sessionId: string): [ReadonlyMap<number, Sent>, (index: number, sent: Sent) => void, (indexes: readonly number[]) => void] {
  const slot = `recreatio:cogita:contest:sent:${sessionId}`;
  const [sent, setSent] = useState<ReadonlyMap<number, Sent>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(slot) ?? '{}') as Record<string, unknown>;
      /* Bis 2026-12-03 lag dort nur die Antwort selbst. */
      return new Map(Object.entries(raw).map(([k, v]) => [Number(k), (typeof v === 'object' && v !== null && !Array.isArray(v) && 'v' in v ? { ...(v as unknown as Sent), ok: (v as { ok?: boolean }).ok ?? true } : { given: v, reaction: 0, shownAt: 0, ok: true })] as const));
    } catch { return new Map(); }
  });
  const keep = (next: ReadonlyMap<number, Sent>) => { try { localStorage.setItem(slot, JSON.stringify(Object.fromEntries([...next].map(([k, v]) => [k, { v: 1, ...v }])))); } catch { /* nur jetzt */ } };
  const add = (index: number, one: Sent) => setSent((was) => { const next = new Map(was).set(index, one); keep(next); return next; });
  const delivered = (indexes: readonly number[]) => setSent((was) => {
    const next = new Map(was);
    for (const index of indexes) { const one = was.get(index); if (one !== undefined) next.set(index, { ...one, ok: true }); }
    keep(next);
    return next;
  });
  return [sent, add, delivered];
}

/**
 * 2026-12-06 (Eigentümer: „die Mitglieder der Klasse sollen automatisch Teil dieser Sitzung sein") — `auto`: die Seite der Klasse
 * (`classes/ClassSessions.tsx`) tritt von selbst bei, unter dem Namen in der Klasse, ohne Formular; `author` ist die eigene Person
 * eines Kontos (ein Platz ist ohnehin als er selbst benannt) — so erkennt der Gastgeber die Person der Klasse. Das Geheimnis des
 * Geräts gilt dann je Person (`slot`): zwei Schüler am selben Gerät sind zwei Teilnehmende.
 */
export interface ContestAuto {
  readonly name: string;
  readonly member: string;
  readonly author?: string;
}

/** Alle Bild-Adressen in Karten (jede Zeichenkette, die wie ein Bild aussieht). */
function imageUrls(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') { if (/^(https?:\/\/|\/)[^\s"]+\.(png|jpe?g|gif|webp|svg|avif)(\?[^\s"]*)?$/i.test(value)) out.add(value); }
  else if (Array.isArray(value)) for (const v of value) imageUrls(v, out);
  else if (value !== null && typeof value === 'object') for (const v of Object.values(value)) imageUrls(v, out);
  return out;
}

export function ContestPlay({ sessionId, cred: given, initialKeys, auto, rejoin = null, onJoined, onState }: {
  sessionId: string; cred: Credentials; initialKeys: ReadonlyMap<number, Uint8Array>; auto?: ContestAuto;
  /** 2026-12-23 — der QR zum Wiedereinstieg einer Person: dieses Gerät tritt als sie bei, ohne Formular (`RejoinOffer`). */
  rejoin?: string | null;
  onJoined?: () => void; onState?: (state: SessionRow['state']) => void;
}) {
  const t = useT();
  const clock = useServerClock();
  useTick(200);
  /* Wo dieses Gerät sich merkt, wer es ist (Geheimnis, Paar, Name, Gesendetes) — für die Klasse je Person. */
  const slot = auto === undefined ? sessionId : `${sessionId}:${auto.member.toLowerCase()}`;
  const secret = useMemo(() => entrantSecret(slot), [slot]);
  const [me, setMe] = useState<string | null>(null);
  const [pair, setPair] = useState<{ publicKey: string; privateKey: string } | null>(null);
  useEffect(() => { void entrantIdOf(secret).then(setMe); void entrantPair(slot).then(setPair); }, [secret, slot]);
  const [keys, setKeys] = useState<ReadonlyMap<number, Uint8Array>>(initialKeys);
  const cred = useMemo<Credentials>(() => ({ ...given, entrant: secret }), [given, secret]);
  const stream = useContestStream(sessionId, cred, keys);
  /* 2026-12-21 — what this device shows: what it heard, and what the rules say comes next (`foresee`). */
  const heard = stream.state;
  const cut = stream.failing !== null || Date.now() - stream.heardAt > SILENCE;
  const at = serverNow();
  const s = foresee(heard, at, cut);
  const meta = metaOf(stream.raw);
  const [joined, setJoined] = useState(() => joinedAs(slot));
  const [name, setName] = useState(joined?.name ?? auto?.name ?? '');
  const [team, setTeam] = useState(joined?.team ?? '');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, addSent, delivered] = useSent(slot);
  useEffect(() => { if (joined !== null) onJoined?.(); }, [joined !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = stream.session?.state;
  useEffect(() => { if (state !== undefined) onState?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useRef(new Map<number, { perf: number; at: number; wall: number }>());
  /* The post: one request at a time, with all answers that wait. */
  const mail = useRef({ failures: 0, last: 0, flying: false });
  const [tab, setTab] = useState<'play' | 'rank' | 'stats'>('play');
  /* Die Person dieses Geräts — nach einer Zusammenführung die, für die es weiterspielt. */
  const person = me === null ? null : personOf(s, me);

  /* 2026-12-07 — DER AUFRUF VOR DEM START: dieses Gerät hat die Zawody offen — es bestätigt (einmal je Aufruf, bei Fehlschlag wieder). */
  const confirmed = useRef<number | null>(null);
  const call = startCall(s);
  useEffect(() => {
    if (!call.waiting || me === null || meta === null || joined === null || s.call === null || person === null || s.ready.has(person)) return;
    /* Live: erst bereit, wenn der Vorrat da ist (alle Karten — dann geht live nur noch der Moment). */
    if (s.config?.mode !== 'race' && (s.deck.size === 0 || s.deck.size < s.call.total)) return;
    if (confirmed.current === s.call.at) return;
    confirmed.current = s.call.at;
    void postEntrant(sessionId, cred, meta.hostPublic, 'ready', { participant: me }, {}).catch(() => { confirmed.current = null; });
  }, [call.waiting, s.call?.at, s.ready.size, s.deck.size, me, meta, joined, person]);

  /* 2026-12-21 — a pause is being prepared: this device knows (and no longer goes on by itself). */
  const told = useRef<number | null>(null);
  const hold = heard.hold;
  useEffect(() => {
    if (hold === null || me === null || meta === null || joined === null || told.current === hold.seq) return;
    told.current = hold.seq;
    void postEntrant(sessionId, cred, meta.hostPublic, 'ready', { participant: me, hold: hold.seq }, {}).catch(() => { told.current = null; });
  }, [hold?.seq, me, meta !== null, joined !== null, stream.failing]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 2026-12-21 — formulas, maps, drawings of every question: loaded in the lobby. */
  useDeckAhead(() => [...heard.deck.entries()].filter(([i]) => i > (heard.current?.index ?? -1)).sort((a, b) => a[0] - b[0]).map(([, card]) => card), `${heard.deck.size}:${heard.current?.index ?? -1}`);

  /* 2026-12-07 — die Bilder des Vorrats schon jetzt laden (im Zwischenraum, nicht im Moment der Frage). */
  const warmed = useRef(0);
  useEffect(() => {
    if (s.deck.size === warmed.current) return;
    warmed.current = s.deck.size;
    for (const url of imageUrls([...s.deck.values()])) { const img = new Image(); img.decoding = 'async'; img.src = url; }
  }, [s.deck.size]); // eslint-disable-line react-hooks/exhaustive-deps // eslint-disable-line react-hooks/exhaustive-deps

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

  /* 2026-12-23 — mit dem QR einer Person: für wen dieses Gerät weiterspielt (das offene Angebot zum Abdruck des Geheimnisses). */
  const [rejoinAt, setRejoinAt] = useState<string | null>(null);
  useEffect(() => { if (rejoin !== null) void rejoinHash(rejoin).then(setRejoinAt); }, [rejoin]);
  const offer = rejoinAt === null ? null : rejoinByHash(heard, rejoinAt, serverNow());
  /** Der Strom ist gelesen: fehlt das Angebot jetzt, ist der QR verbraucht oder zu alt. */
  const rejoinLost = rejoin !== null && rejoinAt !== null && offer === null && heard.config !== null;

  const join = async (as: string = name, back: string | null = null) => {
    if (me === null || pair === null || meta === null) return;
    const n = as.trim().slice(0, 60);
    if (n === '') return;
    setBusy(true);
    setFailed(null);
    try {
      await postEntrant(sessionId, cred, meta.hostPublic, 'join', { participant: me, publicKey: pair.publicKey, hasKey: keys.size > 0, rtt: clock.rtt }, { name: n, team: team.trim() || null, ...(auto === undefined ? {} : { member: auto.member }), ...(back === null ? {} : { rejoin: back }) }, auto?.author);
      rememberJoined(slot, n, team.trim() || null);
      setJoined({ name: n, team: team.trim() || null });
      stream.poke();
    } catch (e) {
      setFailed(e instanceof Error ? e.message : t('contest.play.failed'));
    } finally {
      setBusy(false);
    }
  };

  /* 2026-12-06 — die Seite der Klasse: beitreten, sobald das Gerät seine Kennung, sein Paar und die offene Hälfte kennt. */
  const autoTried = useRef(false);
  useEffect(() => {
    if (auto === undefined || joined !== null || me === null || pair === null || meta === null || autoTried.current) return;
    autoTried.current = true;
    void join(auto.name.trim() || t('cogitaViewsStats.sess.participant'));
  }, [auto, joined, me, pair, meta !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * 2026-12-23 — der QR einer Person: sobald das Angebot gelesen ist, als sie beitreten. Sein Name steht im versiegelten Teil, der einen
   * Augenblick nach dem offenen geöffnet ist — darauf wird gewartet (höchstens 4 s, dann ohne Namen: die Person bleibt dieselbe).
   */
  const rejoinTried = useRef(false);
  const [rejoinSeen, setRejoinSeen] = useState<number | null>(null);
  useEffect(() => { if (offer !== null && rejoinSeen === null) setRejoinSeen(Date.now()); }, [offer !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (rejoin === null || offer === null || joined !== null || me === null || pair === null || meta === null || rejoinTried.current) return;
    if (offer.name.trim() === '' && Date.now() - (rejoinSeen ?? Date.now()) < 4000) return;
    rejoinTried.current = true;
    void join(offer.name.trim() || t('contest.someone'), rejoin);
  });

  /**
   * 2026-12-21 — THE POST: every answer the service has not confirmed goes out, with the time it was given and the same number at each
   * attempt — during the round, after the reveal and after the end, until it arrived (the pauses between attempts grow, `nextTry`).
   */
  const deliver = async (list: readonly (readonly [number, Sent])[]) => {
    if (me === null || meta === null || mail.current.flying || list.length === 0) return;
    mail.current = { ...mail.current, flying: true };
    const failures = mail.current.failures;
    try {
      await postAnswers(sessionId, cred, meta.hostPublic, me, list.slice(0, AT_ONCE).map(([index, one]) => ({
        eventId: one.eventId!, index,
        body: { given: one.given, reaction: one.reaction, shownAt: one.shownAt, answeredAt: one.answeredAt, synced: one.synced === true, ahead: one.ahead === true, rtt: one.rtt ?? clock.rtt }
      })), failures);
      delivered(list.slice(0, AT_ONCE).map(([index]) => index));
      setFailed(null);
      mail.current = { failures: 0, last: 0, flying: false };
      stream.poke();
    } catch (e) {
      /* The service said no (removed, closed): say so and ask rarely. No connection: the line above the question says it. */
      const refused = typeof (e as { status?: unknown } | null)?.status === 'number';
      if (refused) setFailed(e instanceof Error ? e.message : t('contest.play.failed'));
      mail.current = { failures: refused ? 8 : failures + 1, last: Date.now(), flying: false };
    }
  };

  const answer = (index: number, givenAnswer: unknown) => {
    if (me === null || meta === null || sent.has(index) || s.paused) return;
    const seen = shown.current.get(index);
    const at = seen?.at ?? serverNow();
    /* Die Zeit vom Erscheinen bis jetzt — ohne die Pausen dazwischen. Did the device sleep meanwhile, its running clock stood: then the wall clock. */
    const ran = seen === undefined ? 0 : performance.now() - seen.perf, wall = seen === undefined ? 0 : Date.now() - seen.wall;
    const span = wall > ran + 1500 ? wall : ran;
    const paused = pausedBetween(s.pauses, at, at + span);
    const one: Sent = {
      given: givenAnswer, reaction: Math.max(0, Math.round(span - paused)), shownAt: at, ok: false,
      eventId: newId(), answeredAt: Math.round(at + span), synced: clock.ready && clock.rtt < CLOCK_RTT, rtt: clock.rtt, ...(s.current?.index === index && s.current.ahead === true ? { ahead: true } : {})
    };
    addSent(index, one);
    mail.current = { ...mail.current, last: 0, failures: Math.min(mail.current.failures, 1) };
    void deliver([[index, one]]);
  };

  /* Was der Dienst nicht annahm (Netz weg), geht wieder hinaus — auch nach dem Aufdecken; gezählt wird nur die erste, die ankam. */
  const live = s.config?.mode !== 'race';
  const waiting = [...sent].filter(([, one]) => !one.ok && one.eventId !== undefined);
  useEffect(() => {
    if (person === null || waiting.length === 0 || mail.current.flying || stream.gone || stream.session?.state === 'closed') return;
    if (Date.now() - mail.current.last < nextTry(mail.current.failures)) return;
    void deliver(waiting);
  });
  /* The line is back: at once, not after the pause. */
  useEffect(() => { if (stream.failing === null) mail.current = { ...mail.current, last: 0, failures: Math.min(mail.current.failures, 1) }; }, [stream.failing === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = serverNow();
  const phase = phaseOf(s, now);
  const q = s.current;
  /* Wann die Frage HIER erschien: in dem Bild, in dem sie zuerst gezeichnet wird (nie in einer Pause). */
  const raceIndex = s.race === null ? -1 : s.race.cards.findIndex((_, i) => !sent.has(i));
  useCardsAhead(() => (raceIndex < 0 ? [] : s.race?.cards.slice(raceIndex + 1, raceIndex + 4) ?? []), raceIndex);
  const showing = s.paused ? null : live ? (phase === 'question' && q !== null ? q.index : null) : (phase === 'race' && raceIndex >= 0 ? raceIndex : null);
  useLayoutEffect(() => {
    if (showing !== null && !shown.current.has(showing)) shown.current.set(showing, { perf: performance.now(), at: serverNow(), wall: Date.now() });
  });
  /* Kommt eine neue Frage (oder beginnt das Rennen), geht das Gerät zurück zum Spiel — niemand verpasst sie in der Rangliste. */
  const turn = live ? (q === null ? -1 : q.index) : (s.race === null ? -1 : 0);
  useEffect(() => { if (turn >= 0) setTab('play'); }, [turn]);
  const rows = useMemo(() => standings(s), [s]);
  /* 2026-12-04 — die Statistik am Ende: die ganze Karte jeder Frage (aus dem Aufdecken), die eigenen Antworten (was dieses Gerät schickte). */
  const cardOf = useCallback((_key: string | null, index: number): Card | undefined => s.reveals.get(index)?.card ?? s.race?.cards[index], [s]);
  const ownGiven = useCallback((index: number): unknown => sent.get(index)?.given, [sent]);

  /* 2026-12-21 — beendet, bevor sie zu Ende war: gelöscht, abgelaufen oder durch eine neue ersetzt. Wer schon beim Ergebnis ist, behält es. */
  if ((stream.gone || state === 'closed') && phase !== 'finished') {
    return (
      <div className="ct-theme ct-device" data-ct-theme={s.config?.theme ?? meta?.theme ?? 'studio'} data-contest-over="">
        <div className="ct-wait-block">
          <span className="ct-result-icon"><Icon name="clock" /></span>
          <h2 className="ct-title">{t('contest.play.endedTitle')}</h2>
          <p>{t('contest.play.endedSays')}</p>
        </div>
      </div>
    );
  }
  if (meta === null) return stream.failing !== null ? <p className="wk-error">{stream.failing}</p> : <Loading label={t('contest.play.opening')} />;
  const theme = s.config?.theme ?? meta.theme;
  const title = s.config?.title ?? t('contest.play.title');

  /* 2026-12-06 — die Klasse: von selbst beitreten (einmal je Laden; misslingt es, das Formular mit dem Namen und dem Grund). */
  if (joined === null && auto !== undefined && failed === null) {
    return (
      <div className="ct-theme ct-device" data-ct-theme={theme} data-contest-autojoin="">
        <div className="ct-wait-block"><h2 className="ct-title">{title}</h2><p className="ct-pulse">{t('cogitaClass.session.joining')}</p></div>
      </div>
    );
  }
  /* 2026-12-23 — mit dem QR einer Person: einen Augenblick, dann ist dieses Gerät sie. */
  if (joined === null && rejoin !== null && !rejoinLost && failed === null) {
    return (
      <div className="ct-theme ct-device" data-ct-theme={theme} data-contest-rejoining="">
        <div className="ct-wait-block"><h2 className="ct-title">{title}</h2><p className="ct-pulse">{offer === null ? t('contest.play.opening') : t('contest.rejoin.joining', { name: offer.name || t('contest.someone') })}</p></div>
      </div>
    );
  }
  if (joined === null) {
    return (
      <div className="ct-theme ct-device" data-ct-theme={theme}>
        <form className="ct-panel ct-joinform" data-contest-joinform="" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <h2 className="ct-title">{title}</h2>
          {rejoinLost && <p className="ct-error" data-contest-rejoin-lost="">{t('contest.rejoin.lost')}</p>}
          <label className="ct-field"><span>{t('contest.play.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus data-contest-name="" /></label>
          <label className="ct-field"><span>{t('contest.play.team')}</span><input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={40} /></label>
          <button type="submit" className="ct-send" disabled={busy || name.trim() === '' || me === null || pair === null} data-contest-join-btn="">{t('contest.play.join')}</button>
          {failed !== null && <p className="ct-error" role="alert">{failed}</p>}
        </form>
      </div>
    );
  }

  const mine = rows.find((r) => r.participant === person) ?? null;
  /* 2026-12-07 — die Punkte der Runde (+N) nur, solange ihr Ergebnis gezeigt wird — nie schon während der nächsten Frage. */
  const lastReveal = phase === 'reveal' && q !== null ? q.index : -1;
  const removed = me !== null && (s.removed.has(me) || (person !== null && s.removed.has(person)));
  const frame = (body: ReactNode, mark: string) => (
    <div className="ct-theme ct-device" data-ct-theme={theme} data-contest-play={mark} data-contest-tab={tab}>
      <header className="ct-device-head" data-contest-me={me ?? ''}>
        <span className="ct-me-name">{mine?.name || joined.name}</span>
        {mine !== null && <span className="ct-me-place">{t('contest.play.placeShort', { place: mine.place })}</span>}
        <strong className="ct-me-points"><CountUp value={mine?.total ?? 0} /></strong>
        {mine !== null && <Streak count={mine.streak} />}
        <span className={`ct-dot is-${stream.failing === null ? 'on' : 'off'}`} title={t('contest.panel.ms', { ms: clock.latency })} />
      </header>
      {(stream.failing !== null || waiting.some(([, one]) => now - (one.answeredAt ?? now) > 3000)) && !stream.gone && <p className="ct-offline" role="status" data-contest-offline={waiting.length}>{waiting.length === 0 ? t('contest.play.offline') : t('contest.play.kept', { count: waiting.length })}</p>}
      {hold !== null && phase !== 'finished' && <p className="ct-offline" role="status" data-contest-holding="">{t('contest.pause.soon')}</p>}
      <Corrected state={s} now={now} me={person} />
      {keys.size > 0 && !removed && (
        <nav className={`ct-tabs${phase === 'finished' ? ' is-three' : ''}`} role="tablist" aria-label={t('contest.tabs.label')}>
          <button type="button" role="tab" aria-selected={tab === 'play'} className={tab === 'play' ? 'is-on' : ''} onClick={() => setTab('play')} data-contest-tab-btn="play">{t('contest.tabs.play')}</button>
          <button type="button" role="tab" aria-selected={tab === 'rank'} className={tab === 'rank' ? 'is-on' : ''} onClick={() => setTab('rank')} data-contest-tab-btn="rank">
            {t('contest.tabs.rank')}{mine !== null && <span className="ct-tab-note">{t('contest.play.placeShort', { place: mine.place })}</span>}
          </button>
          {phase === 'finished' && <button type="button" role="tab" aria-selected={tab === 'stats'} className={tab === 'stats' ? 'is-on' : ''} onClick={() => setTab('stats')} data-contest-tab-btn="stats">{t('contest.tabs.stats')}</button>}
        </nav>
      )}
      <div className="ct-device-body">
        {tab === 'rank' && keys.size > 0 && !removed ? <RankTab rows={rows} mine={mine} me={person} round={lastReveal < 0 ? null : lastReveal} />
          : tab === 'stats' && phase === 'finished' && keys.size > 0 && !removed ? <div className="cg-ct-sheet" data-contest-device-stats=""><StatsPortal state={s} cardOf={cardOf} view="device" me={person} own={ownGiven} /></div>
            : body}
      </div>
      {failed !== null && !removed && <p className="ct-error" role="alert">{failed}</p>}
    </div>
  );

  if (removed) {
    return frame(
      <div className="ct-wait-block" data-contest-removed="">
        <span className="ct-result-icon"><Icon name="minus" /></span>
        <h2 className="ct-title">{t('contest.play.removedTitle')}</h2>
        <p>{t('contest.play.removedSays')}</p>
        <p className="ct-muted">{t('contest.play.removedBack')}</p>
      </div>, 'removed');
  }
  if (keys.size === 0) return frame(<div className="ct-wait-block"><h2 className="ct-title">{title}</h2><p>{t('contest.play.waitKey')}</p></div>, 'key');
  if (phase === 'finished') {
    return frame(
      <div className="ct-final is-device">
        <h2 className="ct-title">{t('contest.play.over')}</h2>
        {mine !== null && <p className="ct-bigplace">{t('contest.play.yourPlace', { place: mine.place })} <span className="ct-muted">/ {rows.length}</span></p>}
        <Podium rows={rows} me={person} />
        <Honours rows={rows} state={s} cardOf={cardOf} me={person} />
        {mine !== null && mine.badges.length > 0 && <div className="ct-badges">{mine.badges.map((b) => <BadgeChip key={b} id={b} />)}</div>}
        <button type="button" className="ct-send" onClick={() => setTab('stats')} data-contest-open-stats=""><Icon name="flow" /> {t('contest.play.seeStats')}</button>
      </div>, 'final');
  }
  if (phase === 'lobby') {
    return frame(
      <div className="ct-wait-block">
        <h2 className="ct-title">{title}</h2>
        {call.waiting
          ? <StartCall ready={call.ready} of={call.of} meReady={person !== null && s.ready.has(person)} />
          : <p className="ct-pulse">{t('contest.play.waitStart')}</p>}
        <p className="ct-muted">{t('contest.play.toCollect')}</p>
        <div className="ct-badges">{BADGES.map((b) => <BadgeChip key={b} id={b} locked />)}</div>
      </div>, 'lobby');
  }
  /* In einer Pause: keine Frage, die Uhr steht. */
  if (s.paused && phase !== 'reveal') return frame(<Paused />, 'paused');

  if (!live && s.race !== null) {
    if (phase === 'countdown') return frame(<DeviceCountdown seconds={secondsLeft(s.race.startsAt, now) ?? 0} label={title} />, 'countdown');
    const left = secondsLeft(raceEnd(s, now) ?? s.race.endsAt, now) ?? 0;
    const marks = s.marks.filter((m) => m.participant === person);
    const card = raceIndex >= 0 ? s.race.cards[raceIndex] : undefined;
    return frame(
      <>
        <p className="ct-qhead"><span className="ct-qno">{t('contest.play.raceAt', { n: Math.min(sent.size + 1, s.race.total), total: s.race.total })}</span><span className="ct-bigclock is-small">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</span></p>
        <ol className="ct-dots" aria-label={t('contest.play.yourAnswers')}>
          {s.race.cards.map((_, i) => { const m = marks.find((x) => x.index === i); return <li key={i} className={m === undefined ? (sent.has(i) ? 'is-sent' : '') : m.correct ? 'is-right' : 'is-wrong'} />; })}
        </ol>
        {card !== undefined && left > 0 ? <Ask key={raceIndex} card={card} onAnswer={(g) => answer(raceIndex, g)} mark={`r${raceIndex}`} /> : <p>{t('contest.play.raceDone')}</p>}
        <LiveBoard rows={rows} me={person} variant="compact" limit={5} />
      </>, 'race');
  }

  if (q === null) return frame(<p className="ct-pulse">{t('contest.play.waitStart')}</p>, 'lobby');
  if (phase === 'countdown') return frame(<DeviceCountdown seconds={secondsLeft(q.startsAt, now) ?? 0} label={t('contest.screen.questionOf', { n: q.index + 1, total: q.total })} />, 'countdown');
  const reveal = s.reveals.get(q.index) ?? null;
  const mySent = sent.get(q.index);
  if (reveal !== null) {
    return frame(
      <>
        <p className="ct-qhead"><span className="ct-qno">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span></p>
        <section className="ct-ask is-revealed" data-contest-q={String(q.index)}>
          <div className="ct-prompt is-device"><PromptText card={reveal.card} /></div>
          <DeviceReveal card={reveal.card} given={mySent?.given} tally={reveal.tally} />
        </section>
        <RoundResult mine={mine} reveal={reveal} answered={mySent !== undefined} unsent={mySent !== undefined && (!mySent.ok || !reveal.results.some((r) => r.participant === person))} count={rows.length} rules={s.config?.rules === undefined ? undefined : rulesFor(s.config.rules, reveal.card)} />
        <LiveBoard rows={rows} me={person} variant="compact" limit={5} round={q.index} />
      </>, 'reveal');
  }
  const c = clockOf(s, q, now);
  const over = c !== null && c.end <= now;
  const arrived = mySent?.ok === true;
  /* 2026-12-21 — the time is long over and no word came: the device shows the right answer itself (it has the whole card); points follow. */
  const whole = s.deck.get(q.index);
  if (c !== null && cut && whole !== undefined && now > c.end + (q.pace?.grace ?? 1500) + 2000) {
    return frame(
      <>
        <p className="ct-qhead"><span className="ct-qno">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span></p>
        <section className="ct-ask is-revealed" data-contest-q={String(q.index)} data-contest-own-reveal="">
          <div className="ct-prompt is-device"><PromptText card={whole} /></div>
          <DeviceReveal card={whole} given={mySent?.given} tally={[]} />
        </section>
        <p className="ct-locked ct-panel"><Icon name="clock" /> {t('contest.play.pointsLater')}</p>
      </>, 'own-reveal');
  }
  return frame(
    <>
      <p className="ct-qhead">
        <span className="ct-qno">{t('contest.screen.questionOf', { n: q.index + 1, total: q.total })}</span>
        {c !== null && <TimerRing end={c.end} span={c.span} now={now} />}
      </p>
      {arrived && <p className="ct-locked ct-panel" data-contest-sent=""><Icon name="check" /> {t('contest.play.sent')}</p>}
      {!arrived && mySent !== undefined && <p className="ct-locked ct-panel is-sending" data-contest-sending=""><span className="ct-wait" /> {t('contest.play.sending')}</p>}
      {!arrived && mySent === undefined && over && <p className="ct-locked ct-panel">{t('contest.play.timeUp')}</p>}
      {!arrived && mySent === undefined && !over && <Ask key={q.index} card={q.card} usual={s.config?.rules} onAnswer={(g) => answer(q.index, g)} mark={String(q.index)} />}
    </>, 'question');
}

/** Eine Frage auf dem Gerät: Felder zum Antippen (in der Folge der Leinwand) oder das gewöhnliche Eingabefeld. */
function Ask({ card, onAnswer, mark, usual }: { card: Card; onAnswer: (given: unknown) => void; mark: string; usual?: LiveRules }) {
  return (
    <section className="ct-ask" data-contest-q={mark}>
      <WorthTag card={card} rules={usual === undefined ? undefined : rulesFor(usual, card)} usual={usual} />
      <div className="ct-prompt is-device"><PromptText card={card} /></div>
      {isChoice(card) ? <ChoiceButtons card={card} onSubmit={onAnswer} /> : <div className="ct-panel ct-input"><AnswerInput card={card} onSubmit={onAnswer} /></div>}
    </section>
  );
}

/**
 * NACH DEM AUFDECKEN, OBEN: die Frage so, wie sie gestellt war, mit dem, was richtig war, und dem, was ich gab — Wahl als dieselben
 * Felder wie auf der Leinwand (wie viele was wählten als Füllung), andere Formen als das eigene Eingabefeld mit seinen Zeichen.
 */
export function DeviceReveal({ card, given, tally }: { card: Card; given: unknown; tally: Tally }) {
  const t = useT();
  if (isChoice(card) || given === undefined) {
    return (
      <>
        <QuestionView card={card} tally={tally} show="reveal" size="device" {...(given === undefined ? {} : { mine: given })} />
        {given === undefined && <p className="ct-muted ct-center">{t('contest.play.noOwn')}</p>}
      </>
    );
  }
  const outcome = checkCard(card, given);
  const a = card.answer;
  /* Paare, Folge und mehrere Lücken zeigen die eigene Antwort an ihrem Platz, mit Zeichen; getippte Antworten als Zeile darüber. */
  if (a.form === 'match' || a.form === 'order' || (a.form === 'gap' && a.gaps !== undefined)) {
    return (
      <div className="ct-mine" data-contest-mine={outcome.correct ? 'right' : 'wrong'}>
        <div className="ct-panel ct-input"><AnswerInput card={card} onSubmit={() => undefined} reveal={{ outcome, given }} autoFocus={false} /></div>
        {!outcome.correct && a.form !== 'match' && <p className="ct-right"><span className="ct-muted">{t('contest.screen.rightIs')}</span> <strong><RightAnswer card={card} /></strong></p>}
      </div>
    );
  }
  return (
    <div className="ct-mine" data-contest-mine={outcome.correct ? 'right' : 'wrong'}>
      <p className={`ct-yours ct-panel is-${outcome.correct ? 'right' : 'wrong'}`}>
        <Icon name={outcome.correct ? 'check' : 'x'} />
        <span className="ct-muted">{t('contest.view.yourAnswer')}</span>
        <strong>{shownGiven(card, given) || '—'}</strong>
      </p>
      <QuestionView card={card} tally={tally} show="reveal" size="device" />
    </div>
  );
}

function Paused() {
  const t = useT();
  return (
    <div className="ct-wait-block" data-contest-paused="">
      <span className="ct-result-icon"><Icon name="pause" /></span>
      <h2 className="ct-title">{t('contest.pause.title')}</h2>
      <p className="ct-muted">{t('contest.pause.device')}</p>
    </div>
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

/** NACH DEM AUFDECKEN, DARUNTER: richtig oder nicht, die Punkte (laufen hoch, in Teilen), zuerst?, Serie, Platz, neue Abzeichen. */
export function RoundResult({ mine, reveal, answered, count, rules, unsent = false }: { mine: Standing | null; reveal: Reveal; answered: boolean; /** Answered here, but not counted yet (it is still on its way). */ unsent?: boolean; count: number; rules?: LiveRules }) {
  const t = useT();
  const state = mine?.now ?? (answered ? 'late' : 'none');
  const points = mine?.last ?? null;
  const partly = state === 'wrong' && (points?.share ?? 0) > 0;
  const shownState = state === 'waiting' || state === 'answered' ? 'none' : partly ? 'partly' : state;
  const right = reveal.results.filter((r) => r.correct).length;
  if (unsent && mine?.now !== 'right' && mine?.now !== 'wrong' && mine?.now !== 'late') {
    return (
      <section className="ct-result ct-panel is-none" data-contest-result="unsent">
        <div className="ct-result-head"><span className="ct-result-icon"><Icon name="clock" /></span><h2 className="ct-result-title">{t('contest.round.unsent')}</h2></div>
        <p>{t('contest.round.unsentSays')}</p>
      </section>
    );
  }
  /* 2026-12-07 — die Serie: wächst (richtig), zerbricht (falsch nach ≥ 2), hält (keine oder späte Antwort, ≥ 2). */
  const sc = rules?.scoring;
  const meter: { mode: 'grow' | 'broken' | 'kept'; count: number; next: number | null } | null = mine === null ? null
    : shownState === 'right' && mine.streak >= 2 ? { mode: 'grow', count: mine.streak, next: sc === undefined || sc.streakBaseBonus <= 0 ? null : streakValue(sc.streakBaseBonus, mine.streak + 1, sc.streakLimit, sc.streakGrowth) }
    : (shownState === 'wrong' || shownState === 'partly') && mine.lost >= 2 ? { mode: 'broken', count: mine.lost, next: null }
    : (shownState === 'none' || shownState === 'late') && mine.streak >= 2 ? { mode: 'kept', count: mine.streak, next: null } : null;
  return (
    <section className={`ct-result ct-panel is-${shownState}`} data-contest-result={shownState}>
      <div className="ct-result-head">
        <span className="ct-result-icon">{shownState === 'right' || shownState === 'partly' ? <Icon name="check" /> : shownState === 'wrong' ? <Icon name="x" /> : shownState === 'late' ? <Icon name="clock" /> : <Icon name="minus" />}</span>
        <h2 className="ct-result-title">{shownState === 'partly' ? t('contest.round.partly', { percent: Math.round((points?.share ?? 0) * 100) }) : t(`contest.round.${shownState}`)}</h2>
        {points !== null && points.total !== 0 && <p className={`ct-result-points${points.total < 0 ? ' is-down' : ''}`}>{points.total > 0 ? '+' : ''}<CountUp value={points.total} from={0} /></p>}
      </div>
      {points !== null && <PointsParts points={points} rules={rules} />}
      {meter !== null && <StreakMeter mode={meter.mode} count={meter.count} limit={rules?.scoring.streakLimit ?? 5} next={meter.next} />}
      {mine !== null && (
        <ul className="ct-result-lines">
          {mine.firstNow && <li className="is-first"><Icon name="bolt" /> {t('contest.round.first')}</li>}
          <li className="is-place">{t('contest.round.place', { place: mine.place, count })} <Move place={mine.place} prev={mine.prevPlace} /></li>
          <li className="ct-muted">{t('contest.round.others', { right, count: reveal.results.length })}</li>
        </ul>
      )}
      {mine !== null && mine.fresh.length > 0 && <div className="ct-badges is-fresh"><span className="ct-muted">{t('contest.round.newBadge')}</span>{mine.fresh.map((b) => <BadgeChip key={b} id={b} fresh />)}</div>}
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
  return <ContestPlay sessionId={ticket.sessionId} cred={cred} initialKeys={keys} rejoin={ticket.rejoin ?? null} />;
}
