/**
 * 2026-12-02 (Eigentümer: „jede und jeder mit Zugang zu einer Welt startet Zawody, live, bis zu 30 Personen; die Leinwand
 * entscheidet; die Zeiten synchron, auch wenn das Netz nicht für alle gut ist") — DAS MODELL DER ZAWODY, ohne React und ohne Netz
 * (geprüft in `scripts/app-contest-check.mjs`).
 *
 * <b>Wer entscheidet.</b> Die Leinwand des Gastgebers (`ContestScreen.tsx`) ist die einzige Stelle, die zählt: sie stellt die
 * Fragen, nimmt die Antworten, deckt auf und vergibt Punkte. Das Pult (`ContestPanel.tsx`) schickt nur Befehle (`cmd`), die die
 * Leinwand ausführt; zwei Leinwände streiten nicht — es gilt die jüngste Meldung `decider`.
 *
 * <b>Die Zeit</b> ist die des Dienstes. Jedes Gerät gleicht seine Uhr an `GET /cogita/clock` ab (`clock.ts`); jedes Ereignis
 * trägt die Zeit, zu der der Dienst es annahm (`createdAt`). Daraus:
 * <code>
 *   eine Frage      geht mit einem Vorlauf hinaus (`leadTime`, nach der langsamsten Leitung) und erscheint auf allen Geräten
 *                   zur selben Dienstzeit `startsAt` — wer sie später bekommt, sieht sie, sobald sie da ist
 *   wie schnell     misst das Gerät selbst (vom Erscheinen bis zum Tippen, `performance.now`) — unabhängig von Uhr und Netz;
 *                   nach unten begrenzt durch das, was der Dienst sah (`effectiveReaction`): wer sich schneller meldet, als
 *                   seine Antwort ankam, bekommt die Zeit des Dienstes (abzüglich Laufzeit und spätem Erscheinen, zusammen
 *                   höchstens 2 s); eine Antwort, die vor `startsAt` ankam, zählt als zu spät
 *   wer zuerst      wer die kürzeste Reaktionszeit hat — nicht, wessen Paket zuerst ankam
 *   rechtzeitig     Reaktionszeit ≤ Dauer der Runde (+¼ s); aufgedeckt wird erst nach einer Gnadenfrist (`revealGrace`,
 *                   nach der langsamsten Leitung, ⅘–4 s) — oder sofort, wenn alle geantwortet haben
 * </code>
 */

import type { Card } from '../cardBasics';
import { isObject } from '../../core/jsonKit';
import { creditOf, onAllAnswered, onFirstAnswer, readRules, questionRules, scoreRound, type LiveRules, type Points } from '../rules';

/** What says how long a question takes and what it is worth. */
type Weighed = Pick<Card, 'time' | 'difficulty'>;

/**
 * 2026-12-07 — DIE REGELN EINER FRAGE: die Uhren (Runde, nach der ersten Antwort) und das Fenster des Schnelligkeitsbonus wachsen mit
 * dem Zeitfaktor der Karte (`Card.time`, `"time"` einer Frage). Die Karte reist im Ereignis `question` / `race` mit (`stripCard` lässt
 * `time` stehen) — Leinwand, Pult und Geräte rechnen also mit demselben Faktor. 2026-12-21 — dazu, was sie wert ist (`difficulty`, `questionRules`).
 */
export const rulesFor = (rules: LiveRules, card: Weighed | null | undefined): LiveRules => questionRules(rules, card);

/** Das Ende der Rundenuhr einer Frage (Dienstzeit) — `null`: keine. */
export const roundDeadlineOf = (rules: LiveRules, card: Weighed | null | undefined, startsAt: number): number | null => {
  const r = rulesFor(rules, card);
  return r.roundTimer.enabled ? startsAt + Math.round(r.roundTimer.seconds * 1000) : null;
};

/* -- Was eingestellt wird ----------------------------------------------------------------------------------------------- */

/** `live`: alle dieselbe Frage zur selben Zeit; `race`: alle dieselben Fragen, jede und jeder im eigenen Tempo, bis die Zeit um ist. */
export type ContestMode = 'live' | 'race';
/** Die Reihenfolge der Fragen: Turm für Turm (wie die Karte sie ordnet), ganz gemischt, oder abwechselnd aus jedem Turm. */
export type ContestOrder = 'tower' | 'random' | 'mixed';

export const MAX_ENTRANTS = 30;

/**
 * 2026-12-03 — DAS AUSSEHEN, vom Gastgeber für das ganze Spiel gewählt (Leinwand, Geräte, Pult): `studio` (hell, ruhig — die
 * Vorgabe), `slate` (dunkel, Graphit mit Bernstein), `arcade` (bunt, kräftige Antwortfelder), `neon` (dunkelblau, leuchtende
 * Ränder). Farben nur in `contest.css`; die Antwortfelder tragen zusätzlich eine Form (▲ ◆ ● ■), nie nur die Farbe.
 */
export const CONTEST_THEMES = ['studio', 'slate', 'arcade', 'neon'] as const;
export type ContestTheme = (typeof CONTEST_THEMES)[number];
export const readTheme = (v: unknown): ContestTheme => (CONTEST_THEMES as readonly unknown[]).includes(v) ? v as ContestTheme : 'studio';
export const MAX_QUESTIONS = 200;

export interface ContestConfig {
  readonly v: 1;
  readonly title: string;
  readonly mode: ContestMode;
  readonly rules: LiveRules;
  readonly theme: ContestTheme;
  readonly libraryId: string;
  readonly viewKey: string;
  readonly towers: readonly string[];
  /** Die Karten in der Reihenfolge, in der sie gefragt werden — nur Schlüssel, nie Antworten. */
  readonly cards: readonly string[];
  readonly order: ContestOrder;
  /** Im Rennen: wie lange es dauert (s). */
  readonly raceSeconds: number;
  /** Das Paar, an das Teilnehmende ihre Anmeldung und ihre Antworten versiegeln (P-256, Base64url: spki / pkcs8). */
  readonly hostPublic: string;
  readonly hostPrivate: string;
}

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export function readConfig(raw: unknown): ContestConfig | null {
  if (!isObject(raw) || raw.v !== 1) return null;
  const hostPublic = str(raw.hostPublic);
  const hostPrivate = str(raw.hostPrivate);
  if (hostPublic === '' || hostPrivate === '') return null;
  return {
    v: 1,
    title: str(raw.title),
    mode: raw.mode === 'race' ? 'race' : 'live',
    rules: readRules(raw.rules),
    theme: readTheme(raw.theme),
    libraryId: str(raw.libraryId),
    viewKey: str(raw.viewKey),
    towers: strings(raw.towers),
    cards: strings(raw.cards).slice(0, MAX_QUESTIONS),
    order: raw.order === 'random' || raw.order === 'mixed' ? raw.order : 'tower',
    raceSeconds: Math.max(30, Math.min(7200, Math.round(num(raw.raceSeconds, 600)))),
    hostPublic,
    hostPrivate
  };
}

/* -- Welche Fragen, in welcher Folge ------------------------------------------------------------------------------------ */

/** Ein Zufall mit Saat (mulberry32) — dieselbe Saat, dieselbe Folge. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * DIE FRAGEN DER ZAWODY: aus jedem gewählten Turm (in der Folge der Karte) seine Karten — höchstens `perTower` je Turm (im Turm
 * die ersten, sonst zufällig gewählt) —, oder `total` zufällig aus allen gewählten Türmen zusammen; dann nach `order` gereiht
 * (bei `total` und `tower` bleibt die Folge im Turm). Eine Karte zweier Türme kommt einmal. Höchstens 200.
 */
export function contestCards(towers: readonly { readonly id: string; readonly cards: readonly string[] }[], opts: { readonly order: ContestOrder; readonly perTower: number | null; readonly total?: number | null; readonly seed: number }): string[] {
  const rnd = seeded(opts.seed);
  const seen = new Set<string>();
  const total = opts.total ?? null;
  let per = towers.map((tower) => {
    const own = tower.cards.filter((k) => !seen.has(k));
    for (const k of own) seen.add(k);
    if (total !== null) return own;
    return opts.perTower === null || opts.perTower >= own.length ? own : (opts.order === 'tower' ? own.slice(0, opts.perTower) : shuffle(own, rnd).slice(0, opts.perTower));
  });
  if (total !== null) {
    const kept = new Set(shuffle(per.flat(), rnd).slice(0, Math.max(0, total)));
    per = per.map((list) => list.filter((k) => kept.has(k)));
  }
  if (opts.order !== 'tower') per = per.map((list) => shuffle(list, rnd));
  let out: string[];
  if (opts.order === 'tower') out = per.flat();
  else if (opts.order === 'random') out = shuffle(per.flat(), rnd);
  else {
    out = [];
    for (let round = 0; per.some((list) => round < list.length); round++) for (const list of per) if (round < list.length) out.push(list[round]!);
  }
  return out.slice(0, MAX_QUESTIONS);
}

const hash = (text: string): number => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };

/** Die Folge der Möglichkeiten — überall gleich (aus dem Schlüssel der Karte), nie die ursprüngliche. Wahr/falsch: wahr, falsch. */
export function contestOrder(card: Card): number[] {
  const a = card.answer;
  if (a.form === 'truefalse') return [0, 1];
  const n = a.form === 'one' || a.form === 'many' ? a.options.length : 0;
  const rnd = seeded(hash(`${card.key}|${n}`));
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** Antworten, die der Computer allein beurteilt — keine Selbsteinschätzung (`flash`), kein Code, dessen Ergebnis das Gerät meldet. */
export const contestable = (card: Card): boolean => card.answer.form !== 'flash' && card.answer.form !== 'code';

/* -- Zeit ---------------------------------------------------------------------------------------------------------------- */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const worst = (rtts: readonly number[]) => rtts.reduce((m, x) => (Number.isFinite(x) && x > m ? x : m), 0);

/** Wie lange eine Frage vor ihrem Erscheinen hinausgeht: anderthalbmal die langsamste Leitung + 0,6 s (1,2–4 s). */
export const leadTime = (rtts: readonly number[]): number => Math.round(clamp(worst(rtts) * 1.5 + 600, 1200, 4000));

/** Wie lange nach dem Ende einer Runde noch Antworten kommen dürfen: die langsamste Leitung + 0,5 s (0,8–4 s). */
export const revealGrace = (rtts: readonly number[]): number => Math.round(clamp(worst(rtts) + 500, 800, 4000));

export interface Timing {
  /** Vom Erscheinen der Frage bis zum Tippen (ms, gemessen auf dem Gerät). */
  readonly reaction: number;
  /** Wann die Frage auf dem Gerät erschien (Dienstzeit, ms). */
  readonly shownAt: number;
  /** Die Laufzeit hin und zurück, die das Gerät zuletzt maß (ms). */
  readonly rtt: number;
  /** 2026-12-21 — when the person answered (service time, as the device reckons it) — kept through every later attempt to send. */
  readonly answeredAt?: number;
  /** The device had compared its clock with the service's. */
  readonly synced?: boolean;
  /** The device opened the question by itself, without the main screen's word (`contestNet.foresee`). */
  readonly ahead?: boolean;
}

/** Was ein Gerät von der Zeit des Dienstes höchstens abziehen darf (spätes Erscheinen + Laufzeit, beides selbst gemeldet). */
export const MAX_ALLOWANCE = 2000;

/**
 * 2026-12-21 (owner: "normally the server wins, but if there is a huge delay, then the device wins, with a cost of 1–2 seconds") — what a
 * long delay costs at most (ms). Without it a person whose answer hung for 20 s was counted as if they had thought for 20 s.
 */
export const DELAY_COST = 1500;

/** The clock of a device may differ this much from the service's and still be believed (ms). */
const CLOCK_SLACK = 1000;

/**
 * May the device's own time be believed? Only when its clock was compared with the service's (`synced`) and its three statements fit each
 * other: shown + reaction ≤ answered ≤ received.
 */
export const deviceTrusted = (a: Timing, receivedAt: number): boolean => a.synced === true && a.answeredAt !== undefined
  && a.answeredAt <= receivedAt + CLOCK_SLACK && a.answeredAt >= a.shownAt + a.reaction - CLOCK_SLACK;

/** Eine Antwort, die so früh vor dem Erscheinen ankam, ist unmöglich (die Frage war noch verborgen) — sie zählt als zu spät. */
export const TOO_EARLY = 300;

/**
 * DIE REAKTIONSZEIT, DIE ZÄHLT: die des Geräts — aber nie weniger als das, was der Dienst sah: (Annahme − Erscheinen) abzüglich
 * eines späten Erscheinens und der Laufzeit, zusammen höchstens 2 s (beides meldet das Gerät selbst). So schadet ein langsames
 * Netz kaum, und wer eine zu kleine Zahl schickt, gewinnt höchstens 2 s. Kam die Antwort vor dem Erscheinen an: unendlich.
 * 2026-12-21 — a long delay costs at most `DELAY_COST` when the device's time can be believed (`deviceTrusted`).
 */
export function effectiveReaction(a: Timing, startsAt: number, receivedAt: number, paused = 0): number {
  const trusted = deviceTrusted(a, receivedAt);
  const own = clamp(a.reaction, 0, 3_600_000);
  if (receivedAt < startsAt - TOO_EARLY) return trusted && a.ahead === true ? Math.round(own + DELAY_COST) : Number.MAX_SAFE_INTEGER;
  const allowance = Math.min(MAX_ALLOWANCE, clamp(a.shownAt - startsAt, 0, 5000) + clamp(a.rtt, 150, 2500));
  /* 2026-12-04 — eine Pause zählt nie mit (`paused`: wie lange zwischen Erscheinen und Annahme pausiert wurde). */
  const floor = receivedAt - startsAt - allowance - Math.max(0, paused);
  const seen = Math.max(own, floor);
  return Math.max(0, Math.round(trusted ? Math.min(seen, own + DELAY_COST) : seen));
}

/** Rechtzeitig? `window`: wie lange die Runde für Antworten offen war (ms; `null`: ohne Uhr). Eine Viertelsekunde Spiel. */
export const inTime = (reaction: number, window: number | null): boolean => window === null || reaction <= window + 250;

/**
 * 2026-12-21 — THE TIME OF AN ANSWER AND WHETHER IT CAME IN TIME, before the reveal and long after it. The device's own time decides when it
 * can be believed: the person must have answered inside the window and before the answer was shown to everybody (`revealAt`). Otherwise
 * the service's time decides, as before.
 */
export function judge(a: Timing, startsAt: number, receivedAt: number, window: number | null, revealAt: number | null, paused = 0): { readonly reaction: number; readonly late: boolean } {
  const reaction = effectiveReaction(a, startsAt, receivedAt, paused);
  if (reaction >= Number.MAX_SAFE_INTEGER) return { reaction, late: true };
  if (deviceTrusted(a, receivedAt)) {
    const before = revealAt === null || a.answeredAt! <= revealAt + 250;
    return { reaction, late: !before || !inTime(a.reaction, window) };
  }
  return { reaction, late: !inTime(reaction, window) || (revealAt !== null && receivedAt > revealAt + MAX_ALLOWANCE) };
}

/* -- Die Ereignisse, gelesen ---------------------------------------------------------------------------------------------- */

/** Ein Ereignis, wie das Modell es liest: offen (`plain`) und — wo dieser Browser es öffnen kann — versiegelt (`body`). */
export interface Ev {
  readonly seq: number;
  readonly kind: string;
  /** Wann der Dienst es annahm (ms). */
  readonly at: number;
  readonly plain: unknown;
  readonly body: unknown;
  /**
   * 2026-12-06 — wer es schickte, wie der Dienst es bestätigt (die eigene Person eines Kontos oder der Platz einer Person ohne
   * Konto, `authorPersonId`/`authorSeatId`) — `null`: niemand Benanntes (QR, Code).
   */
  readonly author?: string | null;
}

export interface Entrant {
  readonly id: string;
  readonly name: string;
  readonly team: string | null;
  readonly publicKey: string;
  /** Kam mit dem Schlüssel (QR); sonst braucht es eine Freigabe (`grant`). */
  readonly hasKey: boolean;
  readonly seq: number;
  readonly rtt: number | null;
  readonly kicked: boolean;
  /**
   * 2026-12-04 — ZUSAMMENGEFÜHRT: dieses Gerät gehört zu einer anderen Person der Zawody (`alias` des Gastgebers: jemand ging auf
   * einem neuen Gerät weiter). Seine Antworten zählen für sie; selbst steht es in keiner Liste. `null`: eigenständig.
   */
  readonly mergedInto: string | null;
  /**
   * 2026-12-06 — DIE PERSON DER KLASSE (Zawody für eine Klasse): wer beitrat — wie der Dienst es bestätigt (`Ev.author` des
   * Beitritts: ein Konto tritt als seine Person bei), sonst wie die Seite der Klasse es versiegelt nennt (eine Person ohne Konto:
   * ihr Platz — der Dienst sieht sie über den Link der Klasse, nicht als Platz; wie in jeder Sitzung der Klasse). `null`: von aussen.
   */
  readonly member: string | null;
  /** Vom Dienst bestätigt — nur dann führt die Leinwand ein zweites Gerät von selbst mit der Person zusammen. */
  readonly memberVerified: boolean;
  /** 2026-12-23 — kam mit dem QR zum Wiedereinstieg: sein Geheimnis (versiegelt für den Gastgeber, `rejoins`); sonst `null`. */
  readonly rejoin: string | null;
}

/**
 * 2026-12-23 (Eigentümer: „jemanden leicht wieder verbinden") — DER QR ZUM WIEDEREINSTIEG für EINE Person: der Gastgeber legt ein
 * Geheimnis fest und nennt im Strom nur seinen Abdruck (`rejoin`: plain {participant, hash}, body {name}). Wer mit dem QR beitritt,
 * schickt das Geheimnis versiegelt für den Gastgeber; die Leinwand prüft es und führt das Gerät mit der Person zusammen (`alias` mit
 * `rejoin`: dem Abdruck — damit ist das Angebot verbraucht). Je Person gilt nur das neueste; es gilt einmal.
 */
export interface RejoinOffer {
  readonly participant: string;
  readonly hash: string;
  readonly name: string;
  readonly seq: number;
  readonly at: number;
  readonly used: boolean;
}

/** Die Person der Klasse eines Beitritts: bestätigt (Absender) vor genannt (versiegelt); ein späterer Beitritt ohne beides behält sie. */
function memberOfJoin(author: string | null | undefined, body: Record<string, unknown> | null, had: Entrant | undefined): { member: string | null; memberVerified: boolean } {
  if (typeof author === 'string' && author !== '') return { member: author.toLowerCase(), memberVerified: true };
  if (body !== null && typeof body.member === 'string' && body.member !== '') return { member: body.member.toLowerCase().slice(0, 64), memberVerified: had?.memberVerified ?? false };
  return { member: had?.member ?? null, memberVerified: had?.memberVerified ?? false };
}

/** 2026-12-04 — eine Pause (Dienstzeit, ms); `to: null` — sie dauert noch. */
export interface Pause { readonly from: number; readonly to: number | null }

export interface Question {
  readonly index: number;
  /** Der Schlüssel der Karte (gezählt wird mit genau dieser Karte, nicht mit der an derselben Stelle). */
  readonly key: string | null;
  readonly total: number;
  readonly card: Card;
  /** Wann sie auf allen Geräten erscheint (Dienstzeit). */
  readonly startsAt: number;
  /** Ende der Rundenuhr (Dienstzeit) — `null`: keine. */
  readonly deadline: number | null;
  /** 2026-12-04 — die Stelle im Strom (wer danach beitrat, war bei dieser Frage noch nicht dabei). */
  readonly seq: number;
  /** 2026-12-21 — how long the main screen waits for answers and before a question (ms): from it a device reckons what comes next. */
  readonly pace?: { readonly grace: number; readonly lead: number };
  /** 2026-12-21 — this device opened it by itself (`contestNet.foresee`); the main screen's word is still to come. */
  readonly ahead?: boolean;
}

export interface AnswerIn extends Timing {
  /** Die Person (nach Zusammenführung, `Entrant.mergedInto`). */
  readonly participant: string;
  /** 2026-12-04 — das Gerät, das sie schickte (bei einer zusammengeführten Person: vielleicht ein anderes). */
  readonly device: string;
  readonly index: number;
  readonly given: unknown;
  readonly seq: number;
  /** Wann der Dienst sie annahm (ms). */
  readonly at: number;
}

export interface Result {
  readonly participant: string;
  readonly correct: boolean;
  readonly reaction: number;
  readonly late: boolean;
  readonly points: Points | null;
}

export interface Score {
  readonly participant: string;
  readonly name: string;
  readonly team: string | null;
  readonly total: number;
  readonly correct: number;
  readonly answered: number;
  readonly last: Points | null;
}

export interface Reveal {
  readonly index: number;
  readonly card: Card;
  /** Bis zu welcher Nummer des Stroms Antworten zählten. */
  readonly upto: number;
  /** Wann aufgedeckt wurde (Dienstzeit). */
  readonly at: number;
  /** `next`: gleich danach die nächste Frage (die Regel sagte „weiter"). */
  readonly then: 'next' | 'stay';
  readonly results: readonly Result[];
  readonly scores: readonly Score[];
  /**
   * 2026-12-04 — WAS GEANTWORTET WURDE, GEZÄHLT (die erste Antwort jeder Mitzählenden, gleiche zusammen): damit auch die Geräte
   * zeigen können, wie viele was wählten — ohne die Antworten der anderen zu sehen (sie sind an den Gastgeber versiegelt).
   */
  readonly tally: Tally;
  /** 2026-12-21 — when the next question opens (service time), if it comes by itself and nobody pauses. */
  readonly nextAt?: number;
}

/** 2026-12-21 — a round counted again because an answer came late: only what changed (`contestNet.settleLate`). */
export interface Recount { readonly index: number; readonly results: readonly Result[]; readonly tally: Tally }

/** 2026-12-21 — a correction, for the screens: whose answers to which question came late and were counted after all. */
export interface Correction { readonly index: number; readonly participants: readonly string[]; readonly at: number }

/** 2026-12-04 — gegebene Antworten, gezählt (gleich als JSON), die häufigste zuerst. */
export type Tally = readonly { readonly given: unknown; readonly count: number }[];

/** Eine Antwort so, dass gleiche gleich aussehen (mehrere Wahl: sortiert; Paare: nach der linken Seite). */
const normalGiven = (given: unknown): unknown => {
  if (!Array.isArray(given) || given.length === 0) return given;
  if (given.every((x) => typeof x === 'number')) return [...given].sort((a, b) => a - b);
  if (given.every((x) => Array.isArray(x) && x.length === 2)) return given.map((x) => [x[0], x[1]]).sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'en', { numeric: true }));
  return given;
};

/** 2026-12-04 — die Antworten zählen (höchstens `limit` verschiedene, die häufigsten). */
export function tallyOf(answers: Iterable<{ readonly given: unknown }>, limit = 40): Tally {
  const counts = new Map<string, { given: unknown; count: number }>();
  for (const a of answers) {
    const given = normalGiven(a.given);
    /* Getippte Antworten zählen zusammen, wie sie gemeint sind: ohne Leerraum am Rand, gross oder klein gleich. */
    const key = typeof given === 'string' ? JSON.stringify(given.trim().toLocaleLowerCase()) : JSON.stringify(given ?? null);
    const had = counts.get(key);
    if (had === undefined) counts.set(key, { given, count: 1 }); else had.count += 1;
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

const readTally = (raw: unknown): Tally => (Array.isArray(raw) ? raw.filter(isObject).map((x) => ({ given: x.given, count: num(x.count, 0) })).filter((x) => x.count > 0) : []);

/** Im Rennen: alle Fragen auf einmal (ohne Antworten), in Teilen. */
export interface RacePart {
  readonly from: number;
  readonly keys: readonly string[];
  readonly total: number;
  readonly cards: readonly Card[];
  readonly startsAt: number;
  readonly endsAt: number;
}

/** Im Rennen: die Wertung einer Antwort, für alle sichtbar (nicht die Antwort selbst). */
export interface Mark {
  readonly participant: string;
  readonly index: number;
  readonly correct: boolean;
  readonly points: number;
  readonly total: number;
}

export type Cmd = 'start' | 'reveal' | 'next' | 'end';

/** Ein Befehl des Pults — mit der Frage und dem Stand, die das Pult sah (ein doppelter Klick trifft nicht die nächste Frage). */
export interface Command { readonly cmd: Cmd; readonly index?: number; readonly revealed?: boolean }

export interface ContestState {
  readonly config: ContestConfig | null;
  readonly decider: { readonly tab: string; readonly seq: number; readonly at: number } | null;
  /** Das letzte Lebenszeichen der entscheidenden Leinwand (Dienstzeit). */
  readonly beat: number | null;
  readonly entrants: ReadonlyMap<string, Entrant>;
  readonly granted: ReadonlySet<string>;
  readonly questions: readonly Question[];
  readonly current: Question | null;
  /** Je Frage das Ende der Uhr, die die erste Antwort startete (Dienstzeit). */
  readonly timers: ReadonlyMap<number, number>;
  readonly reveals: ReadonlyMap<number, Reveal>;
  /** Je Frage die ERSTE Antwort jeder Person (nur der Gastgeber sieht sie). */
  readonly answers: ReadonlyMap<number, ReadonlyMap<string, AnswerIn>>;
  /** Je Frage, wer geantwortet hat — aus der offenen Hälfte (auch, bevor sie geöffnet ist). */
  readonly answered: ReadonlyMap<number, ReadonlySet<string>>;
  readonly race: { readonly cards: readonly Card[]; readonly keys: readonly string[]; readonly total: number; readonly startsAt: number; readonly endsAt: number } | null;
  readonly marks: readonly Mark[];
  readonly scores: readonly Score[];
  readonly final: boolean;
  readonly cmds: readonly (Command & { readonly seq: number })[];
  readonly lastSeq: number;
  /** 2026-12-04 — die Pausen des Gastgebers, in Folge; die letzte offen, solange pausiert wird. */
  readonly pauses: readonly Pause[];
  readonly paused: boolean;
  /** 2026-12-04 — der QR zum (Wieder-)Beitreten steht auf der Leinwand (der Gastgeber schaltet ihn). */
  readonly qr: boolean;
  /** 2026-12-04 — zusammengeführte Geräte: Gerät → Person (auch ein Gerät sieht das: `alias` ist ein offenes Ereignis). */
  readonly aliases: ReadonlyMap<string, string>;
  /** 2026-12-04 — wer jetzt entfernt ist (aus `kick`/`readmit`; auch ein Gerät sieht es, ohne die Beitritte zu kennen). */
  readonly removed: ReadonlySet<string>;
  /**
   * 2026-12-21 — A PAUSE IS BEING PREPARED (`hold`): the devices are asked whether they know; the main screen pauses when all have answered,
   * the host may pause at once. `null`: none. While it lasts no new question comes and no device goes on by itself.
   */
  readonly hold: { readonly seq: number; readonly at: number; readonly acks: ReadonlySet<string> } | null;
  /** 2026-12-21 — what was counted again after late answers, in the order it happened. */
  readonly corrections: readonly Correction[];
  /** 2026-12-06 — jedes Gerät, das ein `alias` je nannte (`memberAliases` lässt es in Ruhe). */
  readonly touched: ReadonlySet<string>;
  /** 2026-12-23 — je Person das neueste Angebot zum Wiedereinstieg. */
  readonly rejoins: ReadonlyMap<string, RejoinOffer>;
  /** 2026-12-07 — DER AUFRUF VOR DEM START (`call`): seit wann, bis wann höchstens gewartet wird (Dienstzeit); `null`: keiner. */
  readonly call: { readonly at: number; readonly until: number; /** How many questions the store has when it is whole. */ readonly total: number } | null;
  /** Wer den Aufruf bestätigte (Personen) — das Gerät hat die Zawody offen und ist bereit. */
  readonly ready: ReadonlySet<string>;
  /** 2026-12-07 — der Vorrat: je Stelle die ganze Karte, schon beim Aufruf verteilt (`deck`). */
  readonly deck: ReadonlyMap<number, Card>;
}

/** Die Person eines Geräts (nach Zusammenführung). */
export const personOf = (s: ContestState, device: string): string => s.aliases.get(device) ?? device;

const CMDS: ReadonlySet<string> = new Set(['start', 'reveal', 'next', 'end']);

/**
 * 2026-12-04 — WIE LANGE ZWISCHEN `a` UND `b` PAUSIERT WURDE (ms, Dienstzeit): jede Pause, soweit sie in [a, b] liegt; eine offene
 * reicht bis `b`. Damit verlängert eine Pause die laufende Runde und zählt nie in eine Reaktionszeit.
 */
export function pausedBetween(pauses: readonly Pause[], a: number, b: number): number {
  let sum = 0;
  for (const p of pauses) {
    const from = Math.max(a, p.from);
    const to = Math.min(b, p.to ?? b);
    if (to > from) sum += to - from;
  }
  return sum;
}

function readCard(raw: unknown): Card | null {
  return isObject(raw) && isObject(raw.answer) && Array.isArray(raw.prompt) ? (raw as unknown as Card) : null;
}

function readScores(raw: unknown): Score[] {
  return Array.isArray(raw) ? raw.filter(isObject).map((s) => ({
    participant: str(s.participant), name: str(s.name), team: typeof s.team === 'string' ? s.team : null,
    total: num(s.total, 0), correct: num(s.correct, 0), answered: num(s.answered, 0), last: isObject(s.last) ? (s.last as unknown as Points) : null
  })) : [];
}

const readResults = (raw: unknown): Result[] => (Array.isArray(raw) ? raw.filter(isObject).map((r) => ({
  participant: str(r.participant), correct: r.correct === true, reaction: num(r.reaction, 0), late: r.late === true, points: isObject(r.points) ? (r.points as unknown as Points) : null
})) : []);

const readRounds = (raw: unknown): Recount[] => (Array.isArray(raw) ? raw.filter(isObject).filter((r) => typeof r.index === 'number').map((r) => ({ index: r.index as number, results: readResults(r.results), tally: readTally(r.tally) })) : []);

/**
 * 2026-12-21 — ROUNDS COUNTED AGAIN, put into the revealed rounds: the changed results replace the old ones, and every later standing moves by
 * the difference (so places, arrows and badges are those of the corrected game).
 */
export function applyRounds(reveals: ReadonlyMap<number, Reveal>, rounds: readonly Recount[]): Map<number, Reveal> {
  const out = new Map(reveals);
  if (rounds.length === 0) return out;
  const byIndex = new Map(rounds.map((r) => [r.index, r] as const));
  const delta = new Map<string, { total: number; correct: number; answered: number }>();
  for (const index of [...out.keys()].sort((a, b) => a - b)) {
    const was = out.get(index)!;
    const change = byIndex.get(index);
    let results = was.results;
    if (change !== undefined) {
      const fresh = new Map(change.results.map((r) => [r.participant, r] as const));
      for (const [p, r] of fresh) {
        const old = was.results.find((x) => x.participant === p);
        const d = delta.get(p) ?? { total: 0, correct: 0, answered: 0 };
        delta.set(p, {
          total: d.total + (r.points?.total ?? 0) - (old?.points?.total ?? 0),
          correct: d.correct + (r.correct ? 1 : 0) - (old?.correct === true ? 1 : 0),
          answered: d.answered + (old === undefined ? 1 : 0)
        });
      }
      results = [...was.results.map((r) => fresh.get(r.participant) ?? r), ...change.results.filter((r) => !was.results.some((x) => x.participant === r.participant))];
    }
    if (delta.size === 0) continue;
    const scores = rank(was.scores.map((x) => {
      const d = delta.get(x.participant);
      const last = change === undefined ? x.last : results.find((r) => r.participant === x.participant)?.points ?? x.last;
      return d === undefined ? { ...x, last } : { ...x, total: x.total + d.total, correct: x.correct + d.correct, answered: x.answered + d.answered, last };
    }));
    out.set(index, { ...was, results, scores, tally: change !== undefined && change.tally.length > 0 ? change.tally : was.tally });
  }
  return out;
}

/** DEN STROM LESEN — in der Reihenfolge des Dienstes. Was dieser Browser nicht öffnen kann, fehlt einfach. */
export function readContest(events: readonly Ev[]): ContestState {
  let config: ContestConfig | null = null;
  let decider: ContestState['decider'] = null;
  let beat: number | null = null;
  const entrants = new Map<string, Entrant>();
  const granted = new Set<string>();
  const questions: Question[] = [];
  const timers = new Map<number, number>();
  let reveals = new Map<number, Reveal>();
  let hold: { seq: number; at: number; acks: Set<string> } | null = null;
  const corrections: Correction[] = [];
  const recount = (raw: unknown, at: number) => {
    const rounds = readRounds(raw).filter((r) => reveals.has(r.index));
    for (const r of rounds) {
      const had = new Set(reveals.get(r.index)!.results.map((x) => x.participant));
      const participants = r.results.filter((x) => !had.has(x.participant) && !x.late).map((x) => x.participant);
      if (participants.length > 0) corrections.push({ index: r.index, participants, at });
    }
    reveals = applyRounds(reveals, rounds);
  };
  const answers = new Map<number, Map<string, AnswerIn>>();
  const answered = new Map<number, Set<string>>();
  const raceParts: RacePart[] = [];
  const marks: Mark[] = [];
  let scores: Score[] = [];
  let final = false;
  const cmds: (Command & { seq: number })[] = [];
  let lastSeq = 0;
  const pauses: Pause[] = [];
  let qr = false;
  const removed = new Set<string>();
  let call: ContestState['call'] = null;
  const deck = new Map<number, Card>();
  const ready = new Set<string>();
  const ordered = [...events].sort((a, b) => a.seq - b.seq);
  /*
   * 2026-12-04 — ZUSAMMENFÜHRUNGEN zuerst (der Gastgeber: „das neue Gerät ist Ania"): sie gelten für den ganzen Strom, auch für
   * Antworten, die das neue Gerät schon vorher schickte. Ketten (a → b → c) enden bei der letzten; ein Kreis wird nicht befolgt.
   */
  const alias = new Map<string, string>();
  /* 2026-12-06 — jedes Gerät, das der Gastgeber je zuordnete oder löste (eine Zusammenführung von selbst wiederholt das nie). */
  const touched = new Set<string>();
  const usedOffers = new Set<string>();
  const rejoins = new Map<string, RejoinOffer>();
  for (const e of ordered) {
    const p = isObject(e.plain) ? e.plain : null;
    if (e.kind === 'alias' && p !== null && typeof p.from === 'string') touched.add(p.from);
    if (e.kind === 'alias' && p !== null && typeof p.rejoin === 'string') usedOffers.add(p.rejoin);
    /* `to` gleich `from`: die Zusammenführung wird gelöst (das Gerät steht wieder für sich). */
    if (e.kind === 'alias' && p !== null && typeof p.from === 'string' && typeof p.to === 'string') { if (p.from === p.to) alias.delete(p.from); else alias.set(p.from, p.to); }
  }
  const person = (id: string): string => {
    const seen = new Set<string>([id]);
    let at = id;
    while (alias.has(at)) {
      const next = alias.get(at)!;
      if (seen.has(next)) return id;
      seen.add(next);
      at = next;
    }
    return at;
  };

  for (const e of ordered) {
    lastSeq = Math.max(lastSeq, e.seq);
    const p = isObject(e.plain) ? e.plain : null;
    const b = isObject(e.body) ? e.body : null;
    switch (e.kind) {
      case 'config': { const c = readConfig(e.body); if (c !== null) config = c; break; }
      case 'decider': if (p !== null && typeof p.tab === 'string') { decider = { tab: p.tab, seq: e.seq, at: e.at }; beat = e.at; } break;
      case 'beat': if (p !== null && decider !== null && p.tab === decider.tab) beat = e.at; break;
      case 'join': {
        if (p === null || typeof p.participant !== 'string') break;
        const had = entrants.get(p.participant);
        const name = b !== null && typeof b.name === 'string' ? b.name.trim().slice(0, 60) : had?.name ?? '';
        const team = b !== null && typeof b.team === 'string' && b.team.trim() !== '' ? b.team.trim().slice(0, 40) : had?.team ?? null;
        const into = person(p.participant);
        entrants.set(p.participant, {
          id: p.participant, name, team, publicKey: str(p.publicKey, had?.publicKey ?? ''), hasKey: p.hasKey === true || (had?.hasKey ?? false),
          seq: had?.seq ?? e.seq, rtt: typeof p.rtt === 'number' ? p.rtt : had?.rtt ?? null, kicked: had?.kicked ?? false,
          mergedInto: into === p.participant ? null : into,
          rejoin: b !== null && typeof b.rejoin === 'string' && b.rejoin.length <= 128 ? b.rejoin : had?.rejoin ?? null,
          ...memberOfJoin(e.author, b, had)
        });
        break;
      }
      case 'kick': if (p !== null && typeof p.participant === 'string') removed.add(p.participant);
        if (p !== null && typeof p.participant === 'string') { const had = entrants.get(p.participant); if (had !== undefined) entrants.set(had.id, { ...had, kicked: true }); } break;
      /* 2026-12-04 — wieder aufgenommen (der Dienst nimmt ihre Antworten wieder an). */
      case 'readmit': if (p !== null && typeof p.participant === 'string') removed.delete(p.participant);
        if (p !== null && typeof p.participant === 'string') { const had = entrants.get(p.participant); if (had !== undefined) entrants.set(had.id, { ...had, kicked: false }); } break;
      /* 2026-12-04 — Pause und weiter (Dienstzeit des Ereignisses); der QR auf der Leinwand. */
      case 'hold': hold = p !== null && p.on === true ? { seq: e.seq, at: e.at, acks: new Set() } : null; break;
      case 'pause': hold = null; if (pauses.length === 0 || pauses[pauses.length - 1]!.to !== null) pauses.push({ from: e.at, to: null }); break;
      case 'resume': if (pauses.length > 0 && pauses[pauses.length - 1]!.to === null) pauses[pauses.length - 1] = { from: pauses[pauses.length - 1]!.from, to: e.at }; break;
      /* 2026-12-07 — der Aufruf vor dem Start und die Bestätigungen der Geräte. */
      case 'call': if (p !== null && typeof p.until === 'number') { call = { at: e.at, until: p.until, total: num(p.total, 0) }; ready.clear(); } break;
      case 'ready': if (p !== null && typeof p.participant === 'string' && typeof p.hold === 'number') { if (hold !== null && hold.seq === p.hold) hold.acks.add(person(p.participant)); break; }
        if (p !== null && typeof p.participant === 'string' && call !== null) ready.add(person(p.participant)); break;
      case 'qr': if (p !== null && typeof p.show === 'boolean') qr = p.show; break;
      case 'rejoin': if (p !== null && typeof p.participant === 'string' && typeof p.hash === 'string' && p.hash.length >= 32) {
        rejoins.set(p.participant, { participant: p.participant, hash: p.hash, name: b !== null && typeof b.name === 'string' ? b.name.slice(0, 60) : '', seq: e.seq, at: e.at, used: usedOffers.has(p.hash) });
      } break;
      case 'grant': if (p !== null && typeof p.participant === 'string') granted.add(p.participant); break;
      /* 2026-12-07 — DER VORRAT: alle Karten (ganz, mit Antworten — die Geräte sind vertrauenswürdig) schon beim Aufruf; live geht
         dann nur noch der Moment (Frage i ab `startsAt`, Aufdecken i mit den Ergebnissen). */
      case 'deck': if (b !== null && Array.isArray(b.cards)) b.cards.forEach((c, i) => { const card = readCard(c); if (card !== null) deck.set(num(b.from, 0) + i, card); }); break;
      case 'question': {
        const card = b === null ? null : readCard(b.card) ?? (typeof b.index === 'number' ? deck.get(b.index) ?? null : null);
        if (b === null || card === null || typeof b.index !== 'number') break;
        questions.push({ index: b.index, key: typeof b.key === 'string' ? b.key : null, total: num(b.total, 0), card, startsAt: num(b.startsAt, e.at), deadline: typeof b.deadline === 'number' ? b.deadline : null, seq: e.seq,
          ...(isObject(b.pace) ? { pace: { grace: num(b.pace.grace, 1500), lead: num(b.pace.lead, 1500) } } : {}) });
        break;
      }
      case 'timer': if (b !== null && typeof b.index === 'number' && typeof b.deadline === 'number' && !timers.has(b.index)) timers.set(b.index, b.deadline); break;
      case 'answer': {
        if (p === null || typeof p.participant !== 'string' || typeof p.index !== 'number') break;
        const device = p.participant;
        /* 2026-12-04 — die Person (ein zusammengeführtes Gerät antwortet für sie; zählt die erste Antwort, gleich von welchem Gerät). */
        const who = person(device);
        const set = answered.get(p.index) ?? new Set<string>();
        set.add(who);
        answered.set(p.index, set);
        if (b === null || b.participant !== device || b.index !== p.index) break;
        const per = answers.get(p.index) ?? new Map<string, AnswerIn>();
        if (!per.has(who)) per.set(who, { participant: who, device, index: p.index, given: b.given, reaction: num(b.reaction, Number.MAX_SAFE_INTEGER), shownAt: num(b.shownAt, e.at), rtt: num(b.rtt, 0), seq: e.seq, at: e.at,
          ...(typeof b.answeredAt === 'number' ? { answeredAt: b.answeredAt, synced: b.synced === true, ahead: b.ahead === true } : {}) });
        answers.set(p.index, per);
        const had = entrants.get(device);
        if (had !== undefined && typeof b.rtt === 'number') entrants.set(device, { ...had, rtt: b.rtt });
        break;
      }
      case 'reveal': {
        const card = b === null ? null : readCard(b.card) ?? (typeof b.index === 'number' ? deck.get(b.index) ?? null : null);
        if (b === null || card === null || typeof b.index !== 'number' || reveals.has(b.index)) break;
        const results = readResults(b.results);
        /* Late answers to earlier rounds are counted with this one: first those, then its own standing. */
        recount(b.rounds, e.at);
        const sc = readScores(b.scores);
        reveals.set(b.index, { index: b.index, card, upto: num(b.upto, e.seq), at: num(b.at, e.at), then: b.then === 'next' ? 'next' : 'stay', results, scores: sc, tally: readTally(b.tally), ...(typeof b.nextAt === 'number' ? { nextAt: b.nextAt } : {}) });
        scores = sc;
        break;
      }
      case 'race': {
        if (b === null || !Array.isArray(b.cards)) break;
        const cards = b.cards.map(readCard).filter((c): c is Card => c !== null);
        raceParts.push({ from: num(b.from, 0), keys: strings(b.keys), total: num(b.total, 0), cards, startsAt: num(b.startsAt, e.at), endsAt: num(b.endsAt, e.at) });
        break;
      }
      case 'mark': if (b !== null && typeof b.participant === 'string' && typeof b.index === 'number') marks.push({ participant: b.participant, index: b.index, correct: b.correct === true, points: num(b.points, 0), total: num(b.total, 0) }); break;
      case 'scores': if (b !== null) { recount(b.rounds, e.at); scores = readScores(b.scores); if (b.final === true) final = true; } break;
      case 'cmd': if (p !== null && typeof p.cmd === 'string' && CMDS.has(p.cmd)) cmds.push({ seq: e.seq, cmd: p.cmd as Cmd, ...(typeof p.index === 'number' ? { index: p.index } : {}), ...(typeof p.revealed === 'boolean' ? { revealed: p.revealed } : {}) }); break;
      default: break;
    }
  }

  let race: ContestState['race'] = null;
  if (raceParts.length > 0) {
    const total = raceParts[0]!.total;
    const cards: Card[] = [];
    const keys: string[] = [];
    for (const part of raceParts.sort((a, b) => a.from - b.from)) {
      part.cards.forEach((c, i) => { cards[part.from + i] = c; });
      part.keys.forEach((k, i) => { keys[part.from + i] = k; });
    }
    race = { cards, keys, total, startsAt: raceParts[0]!.startsAt, endsAt: raceParts[0]!.endsAt };
  }
  const current = questions.length === 0 ? null : questions[questions.length - 1]!;
  return { config, decider, beat, entrants, granted, questions, current, timers, reveals, answers, answered, race, marks, scores, final, cmds, lastSeq, pauses, paused: pauses.length > 0 && pauses[pauses.length - 1]!.to === null, qr,
    aliases: new Map([...alias.keys()].map((k) => [k, person(k)] as const).filter(([k, v]) => k !== v)), removed, touched, rejoins, call, ready, deck, hold, corrections };
}

/** So lange gilt ein QR zum Wiedereinstieg (ms, Dienstzeit). */
export const REJOIN_FOR = 30 * 60_000;

/** Das Angebot, das jetzt gilt: das neueste der Person, nicht verbraucht, nicht zu alt, die Person noch dabei. */
export function openRejoin(s: ContestState, participant: string, now: number): RejoinOffer | null {
  const o = s.rejoins.get(participant);
  const who = s.entrants.get(participant);
  if (o === undefined || o.used || now - o.at > REJOIN_FOR || s.removed.has(participant) || who?.kicked === true || (who !== undefined && who.mergedInto !== null)) return null;
  return o;
}

/** Zu einem Abdruck: das offene Angebot (das neue Gerät sucht damit, für wen es weiterspielt). */
export function rejoinByHash(s: ContestState, hash: string, now: number): RejoinOffer | null {
  for (const o of s.rejoins.values()) if (o.hash === hash) return openRejoin(s, o.participant, now);
  return null;
}

/**
 * Die Geräte, die mit einem QR zum Wiedereinstieg kamen und noch für sich stehen — die Leinwand prüft ihr Geheimnis gegen den Abdruck
 * (`useDecider`). Ein Gerät, das der Gastgeber schon einmal zuordnete oder löste, bleibt, wie er es wollte.
 */
export const rejoinCandidates = (s: ContestState): Entrant[] =>
  [...s.entrants.values()].filter((e) => e.rejoin !== null && e.mergedInto === null && !e.kicked && !s.touched.has(e.id)).sort((a, b) => a.seq - b.seq);

/**
 * 2026-12-06 — DIESELBE PERSON DER KLASSE AUF EINEM ZWEITEN GERÄT: die Leinwand führt es von selbst mit dem Gerät zusammen, mit dem
 * sie zuerst beitrat (`alias`, wie von Hand im Pult) — nur, wo der Dienst die Person bestätigt (`Entrant.member`), nie in eine
 * entfernte Person, und nie ein Gerät, das der Gastgeber schon einmal zuordnete oder löste.
 */
export function memberAliases(s: ContestState): { readonly from: string; readonly to: string }[] {
  const first = new Map<string, string>();
  const out: { from: string; to: string }[] = [];
  for (const e of [...s.entrants.values()].sort((a, b) => a.seq - b.seq)) {
    if (e.member === null || !e.memberVerified) continue;
    const to = first.get(e.member);
    if (to === undefined) {
      const person = e.mergedInto ?? e.id;
      if (!(s.entrants.get(person)?.kicked ?? e.kicked)) first.set(e.member, person);
      continue;
    }
    if (e.id === to || e.mergedInto !== null || e.kicked || s.touched.has(e.id)) continue;
    out.push({ from: e.id, to });
  }
  return out;
}

/**
 * 2026-12-06 — DIE KLASSE IN DEN ZAWODY, für die Liste der Lehrerin (`classes/ClassRoster.tsx`): wer beitrat (unter der Person
 * der Klasse, sonst unter dem Gerät), wer jetzt verbunden ist (`present`: die Geräte im Raum), wer welche Frage beantwortete
 * (richtig erst nach dem Aufdecken bzw. der Wertung im Rennen), die jetzige Frage (live, solange sie nicht aufgedeckt ist).
 */
export function contestRosterFacts(s: ContestState, present: readonly string[]): {
  readonly joins: readonly { participant: string; name: string }[];
  readonly answers: readonly { participant: string; index: number; correctness?: number }[];
  readonly present: readonly string[];
  readonly current: number | null;
  readonly memberOf: (device: string) => string;
} {
  const memberOf = (id: string): string => {
    const person = personOf(s, id);
    return s.entrants.get(person)?.member ?? s.entrants.get(id)?.member ?? person;
  };
  const joins = activeEntrants(s).map((e) => ({ participant: memberOf(e.id), name: e.name }));
  const answers: { participant: string; index: number; correctness?: number }[] = [];
  const race = s.config?.mode === 'race';
  for (const [index, who] of s.answered) {
    const reveal = s.reveals.get(index);
    for (const person of who) {
      const mark = race ? s.marks.find((m) => m.participant === person && m.index === index) : undefined;
      const result = reveal?.results.find((r) => r.participant === person);
      const correct = mark !== undefined ? mark.correct : result !== undefined ? result.correct : null;
      answers.push({ participant: memberOf(person), index, ...(correct === null ? {} : { correctness: correct ? 1 : 0 }) });
    }
  }
  const q = s.current;
  return {
    joins, answers, memberOf,
    present: [...new Set(present.map(memberOf))],
    current: race || q === null || s.reveals.has(q.index) ? null : q.index
  };
}

/** Wer mitzählt: beigetreten, nicht entfernt. */
export const activeEntrants = (s: ContestState): Entrant[] => [...s.entrants.values()].filter((e) => !e.kicked && e.mergedInto === null).sort((a, b) => a.seq - b.seq);

/** 2026-12-04 — jedes Gerät, das mitspielt (auch ein zusammengeführtes): es braucht den Schlüssel der Sitzung (`grant`). */
export const liveDevices = (s: ContestState): Entrant[] => [...s.entrants.values()].filter((e) => !e.kicked && (e.mergedInto === null || !(s.entrants.get(e.mergedInto)?.kicked ?? false)));

/** 2026-12-04 — wer entfernt wurde (für das Pult: wieder aufnehmen). */
export const removedEntrants = (s: ContestState): Entrant[] => [...s.entrants.values()].filter((e) => e.kicked && e.mergedInto === null);

/** Die Laufzeiten der Mitzählenden (für Vorlauf und Gnadenfrist) — ohne Messung 1 s. */
export const rttsOf = (s: ContestState): number[] => activeEntrants(s).map((e) => e.rtt ?? 1000);

/* -- Zählen (nur auf der Leinwand) --------------------------------------------------------------------------------------- */

/** Wie lange die Antworten einer Frage offen waren (ms ab `startsAt`), nach Rundenuhr und Uhr der ersten Antwort — `null`: ohne Uhr. */
export function answerWindow(q: Question, timerDeadline: number | undefined): number | null {
  const ends = [q.deadline, timerDeadline ?? null].filter((x): x is number => x !== null);
  return ends.length === 0 ? null : Math.min(...ends) - q.startsAt;
}

/** Je Person die Antworten früherer Runden, die jüngste zuerst (richtig/falsch) — für die Serien. */
export function historyOf(reveals: readonly Reveal[], before: number): (p: string) => boolean[] {
  const past = reveals.filter((r) => r.index < before).sort((a, b) => b.index - a.index);
  return (p) => past.flatMap((r) => { const one = r.results.find((x) => x.participant === p); return one === undefined || one.late ? [] : [one.correct]; });
}

/**
 * EINE RUNDE AUFDECKEN (live): die erste Antwort jeder Mitzählenden, ihre Reaktionszeit (`effectiveReaction`), rechtzeitig oder
 * nicht, richtig oder nicht (`check`: 0…1), Punkte nach den Regeln (`scoreRound`, „wer zuerst" nach der Reaktionszeit), dazu
 * die Summen aus der vorigen Wertung.
 */
export function scoreLive(s: ContestState, q: Question, card: Card, check: (card: Card, given: unknown) => number): { results: Result[]; scores: Score[] } {
  const rules = s.config?.rules;
  if (rules === undefined) return { results: [], scores: s.scores.slice() };
  const window = answerWindow(q, s.timers.get(q.index));
  const people = activeEntrants(s);
  const mine = s.answers.get(q.index) ?? new Map<string, AnswerIn>();
  const timed = people.flatMap((p) => {
    const a = mine.get(p.id);
    if (a === undefined) return [];
    const { reaction, late } = judge(a, q.startsAt, a.at, window, null, pausedBetween(s.pauses, q.startsAt, a.at));
    return [{ a, reaction, late, correctness: creditOf(card, a.given, check(card, a.given)) }];
  });
  const prior = [...s.reveals.values()];
  /* 2026-12-07 — das Bonusfenster mit dem Zeitfaktor der Frage (wie ihre Uhren). */
  const points = scoreRound(rulesFor(rules, q.card), timed.filter((x) => !x.late).map((x) => ({ participant: x.a.participant, at: q.startsAt + x.reaction, correctness: x.correctness })), q.startsAt, historyOf(prior, q.index));
  const results: Result[] = timed.map((x) => ({ participant: x.a.participant, correct: !x.late && x.correctness >= 0.999, reaction: x.reaction, late: x.late, points: points.get(x.a.participant) ?? null }));
  /* 2026-12-04 — was ein zusammengeführtes Gerät schon hatte, nimmt seine Person mit (`foldScores`). */
  const before = new Map(foldScores(s, s.scores).map((sc) => [sc.participant, sc] as const));
  const scores = people.map((p): Score => {
    const was = before.get(p.id);
    const r = results.find((x) => x.participant === p.id);
    const got = r?.points ?? null;
    return {
      participant: p.id, name: p.name, team: p.team, total: (was?.total ?? 0) + (got?.total ?? 0),
      correct: (was?.correct ?? 0) + (r?.correct === true ? 1 : 0), answered: (was?.answered ?? 0) + (r === undefined ? 0 : 1), last: got
    };
  });
  return { results, scores: rank(scores) };
}

/**
 * 2026-12-04 — SUMMEN JE PERSON: die Zeile eines zusammengeführten Geräts (aus Runden vor der Zusammenführung) geht in die Zeile
 * seiner Person auf — Punkte, richtige und beantwortete Fragen zusammen; „zuletzt" bleibt das der Person.
 */
export function foldScores(s: ContestState, scores: readonly Score[]): Score[] {
  const out = new Map<string, Score>();
  for (const x of scores) {
    const who = personOf(s, x.participant);
    const had = out.get(who);
    if (had === undefined) out.set(who, who === x.participant ? x : { ...x, participant: who, name: s.entrants.get(who)?.name ?? x.name, team: s.entrants.get(who)?.team ?? x.team });
    else out.set(who, { ...(who === x.participant ? x : had), participant: who, total: had.total + x.total, correct: had.correct + x.correct, answered: had.answered + x.answered });
  }
  return [...out.values()];
}

/** Nach Punkten, dann nach richtigen Antworten, dann nach dem Namen. */
export const rank = (scores: readonly Score[]): Score[] => scores.slice().sort((a, b) => b.total - a.total || b.correct - a.correct || a.name.localeCompare(b.name));

/**
 * DAS RENNEN ZÄHLEN — jedes Mal ganz, aus allen Antworten: je Frage die Antworten (Reaktionszeit ab dem Erscheinen dieser Frage
 * auf dem Gerät; „wer zuerst" nach ihr), Serien über die eigenen früheren Fragen. Gibt die Wertung je Antwort und die Summen.
 */
export function scoreRace(s: ContestState, cards: readonly Card[], check: (card: Card, given: unknown) => number, endsAt: number): { marks: Mark[]; scores: Score[] } {
  const rules = s.config?.rules;
  if (rules === undefined) return { marks: [], scores: [] };
  /* Im Rennen beginnt die Bonusuhr mit jeder Frage selbst. */
  const raceRules: LiveRules = { ...rules, bonusTimer: { ...rules.bonusTimer, startMode: 'round_start' } };
  const people = activeEntrants(s);
  const live = new Set(people.map((p) => p.id));
  const past = new Map<string, boolean[]>();
  const sums = new Map<string, { total: number; correct: number; answered: number; last: Points | null }>();
  const marks: Mark[] = [];
  for (let index = 0; index < cards.length; index++) {
    const card = cards[index];
    if (card === undefined) continue;
    const list = [...(s.answers.get(index)?.values() ?? [])].filter((a) => live.has(a.participant) && (deviceTrusted(a, a.at) ? a.answeredAt! <= endsAt + 250 : a.at <= endsAt + 2000));
    const round = list.map((a) => ({ participant: a.participant, at: Math.max(0, a.reaction), correctness: creditOf(card, a.given, check(card, a.given)) }));
    /* 2026-12-07 — das Bonusfenster jeder Frage mit ihrem Zeitfaktor. */
    const points = scoreRound(rulesFor(raceRules, card), round, 0,(p) => (past.get(p) ?? []).slice().reverse());
    for (const r of round) {
      const got = points.get(r.participant);
      const correct = r.correctness >= 0.999;
      past.set(r.participant, [...(past.get(r.participant) ?? []), correct]);
      const was = sums.get(r.participant) ?? { total: 0, correct: 0, answered: 0, last: null };
      const now = { total: was.total + (got?.total ?? 0), correct: was.correct + (correct ? 1 : 0), answered: was.answered + 1, last: got ?? null };
      sums.set(r.participant, now);
      marks.push({ participant: r.participant, index, correct, points: got?.total ?? 0, total: now.total });
    }
  }
  const scores = people.map((p): Score => {
    const sum = sums.get(p.id);
    return { participant: p.id, name: p.name, team: p.team, total: sum?.total ?? 0, correct: sum?.correct ?? 0, answered: sum?.answered ?? 0, last: sum?.last ?? null };
  });
  return { marks, scores: rank(scores) };
}

/** Die Uhr, die jetzt läuft: Ende und ganze Länge (ms) — die der ersten Antwort, wenn sie früher endet; `null`: keine. */
export function clockOf(s: ContestState, q: Question, now: number): { end: number; span: number } | null {
  const timer = s.timers.get(q.index);
  const rules = s.config?.rules;
  /* 2026-12-04 — die Uhr steht, solange pausiert wird: jede Pause seit dem Erscheinen schiebt das Ende hinaus. */
  const shift = pausedBetween(s.pauses, q.startsAt, now);
  const round = q.deadline === null ? null : { end: q.deadline + shift, span: q.deadline - q.startsAt };
  /* 2026-12-07 — die ganze Länge der Uhr nach der ersten Antwort mit dem Zeitfaktor der Frage. */
  const action = timer === undefined || rules === undefined ? null : { end: timer + shift, span: Math.round(rulesFor(rules, q.card).actionTimer.seconds * 1000) };
  if (round === null) return action;
  if (action === null) return round;
  return action.end < round.end ? action : round;
}

/** 2026-12-04 — das Ende eines Rennens, hinausgeschoben um jede Pause seit seinem Beginn. */
export const raceEnd = (s: ContestState, now: number): number | null => (s.race === null ? null : s.race.endsAt + pausedBetween(s.pauses, s.race.startsAt, now));

/* -- Was die Regeln jetzt verlangen (live) --------------------------------------------------------------------------------- */

export type Decision =
  | { readonly kind: 'none' }
  | { readonly kind: 'timer'; readonly index: number; readonly deadline: number }
  | { readonly kind: 'reveal'; readonly index: number; readonly then: 'next' | 'stay'; readonly why: string }
  | { readonly kind: 'ask'; readonly index: number }
  | { readonly kind: 'final' }
  | { readonly kind: 'call' };

/** 2026-12-07 — so lange wartet der Aufruf höchstens auf alle Geräte (ms); danach beginnt es ohne die Fehlenden. */
export const CALL_WAIT = 25_000;

/** Ob die Zawody gerade auf die Bestätigung aller warten — und wer noch fehlt. */
export function startCall(s: ContestState): { readonly waiting: boolean; readonly ready: number; readonly of: number; readonly missing: readonly string[] } {
  const started = s.current !== null || s.race !== null || s.final;
  const people = activeEntrants(s);
  const missing = people.filter((p) => !s.ready.has(p.id)).map((p) => p.id);
  return { waiting: !started && s.call !== null, ready: people.length - missing.length, of: people.length, missing };
}

/** Wann der Aufruf endet: alle bestätigt, oder die Wartezeit ist um. */
export function callDecision(s: ContestState, now: number): Decision {
  const c = startCall(s);
  if (!c.waiting || s.paused) return { kind: 'none' };
  return (c.of > 0 && c.missing.length === 0) || now >= s.call!.until ? { kind: 'ask', index: 0 } : { kind: 'none' };
}

/** Wie lange nach einem „weiter"-Aufdecken die nächste Frage kommt (ms). */
export const NEXT_AFTER_REVEAL = 3500;

/** How long after a reveal the next question comes by itself (ms) — `null`: only when the host goes on. */
export const afterReveal = (rules: LiveRules, then: 'next' | 'stay'): number | null => (rules.nextQuestion.mode === 'timer' ? rules.nextQuestion.seconds * 1000 : then === 'next' ? NEXT_AFTER_REVEAL : null);

/**
 * DIE LEINWAND FRAGT SICH JEDEN AUGENBLICK, WAS DIE REGELN VERLANGEN — rein, aus dem gelesenen Strom und der Dienstzeit `now`.
 * Die Befehle des Pults (`cmd`) führt die Leinwand selbst aus (`commandDecision`).
 */
export function autoDecision(s: ContestState, now: number, grace: number): Decision {
  const rules = s.config?.rules;
  if (rules === undefined || s.final || s.config?.mode !== 'live') return { kind: 'none' };
  /* 2026-12-04 — in einer Pause geschieht von selbst nichts; jede Uhr steht (die Pause schiebt ihr Ende hinaus). */
  if (s.paused) return { kind: 'none' };
  const q = s.current;
  if (q === null) return { kind: 'none' };
  /* 2026-12-21 — a pause is being prepared: the round goes on to its end, but no new question comes. */
  if (s.hold !== null && s.reveals.has(q.index)) return { kind: 'none' };
  const total = q.total;
  const shift = (from: number) => pausedBetween(s.pauses, from, now);
  const revealed = s.reveals.get(q.index);
  if (revealed !== undefined) {
    const first = s.questions[0];
    const sessionEnd = rules.sessionTimer.enabled && first !== undefined ? first.startsAt + rules.sessionTimer.seconds * 1000 + shift(first.startsAt) : null;
    if (sessionEnd !== null && now >= sessionEnd) return { kind: 'final' };
    /* 2026-12-04 — „Nächste Frage nach … s" gilt immer, wenn es eingestellt ist (vorher zählte nach „aufdecken und weiter" fest 3,5 s). */
    const after = afterReveal(rules, revealed.then);
    if (after !== null && now >= revealed.at + after + shift(revealed.at)) return q.index + 1 >= total ? { kind: 'final' } : { kind: 'ask', index: q.index + 1 };
    return { kind: 'none' };
  }
  if (now < q.startsAt) return { kind: 'none' };
  const people = activeEntrants(s);
  const who = s.answered.get(q.index) ?? new Set<string>();
  const count = people.filter((p) => who.has(p.id)).length;
  const asMove = (m: string, why: string): Decision => (m === 'reveal' || m === 'next' ? { kind: 'reveal', index: q.index, then: m === 'next' ? 'next' : 'stay', why } : { kind: 'none' });

  if (people.length > 0 && count >= people.length) {
    const d = asMove(onAllAnswered(rules), 'all');
    if (d.kind !== 'none') return d;
  }
  const opened = [...(s.answers.get(q.index)?.values() ?? [])].filter((a) => people.some((p) => p.id === a.participant));
  if (count > 0) {
    const first = onFirstAnswer(rules);
    if (first === 'start_timer' && rules.actionTimer.enabled && !s.timers.has(q.index) && opened.length > 0) {
      const firstReaction = Math.min(...opened.map((a) => effectiveReaction(a, q.startsAt, a.at, pausedBetween(s.pauses, q.startsAt, a.at))));
      /* 2026-12-07 — mit dem Zeitfaktor der Frage. */
      return { kind: 'timer', index: q.index, deadline: q.startsAt + firstReaction + Math.round(rulesFor(rules, q.card).actionTimer.seconds * 1000) };
    }
    if (first === 'reveal' || first === 'next') return asMove(first, 'first');
  }
  const ends: { at: number; move: string }[] = [];
  const moved = shift(q.startsAt);
  if (q.deadline !== null && rules.roundTimer.onExpire !== 'none') ends.push({ at: q.deadline + moved, move: rules.roundTimer.onExpire });
  const timer = s.timers.get(q.index);
  if (timer !== undefined && rules.actionTimer.onExpire !== 'none') ends.push({ at: timer + moved, move: rules.actionTimer.onExpire });
  /* Läuft eine Uhr ab, auf die keine Regel folgt, deckt die Leinwand trotzdem auf — sonst stünde die Runde still. */
  if (q.deadline !== null && rules.roundTimer.onExpire === 'none') ends.push({ at: q.deadline + moved, move: 'reveal' });
  if (ends.length > 0) {
    const soonest = ends.reduce((a, b) => (b.at < a.at ? b : a));
    if (now >= soonest.at + grace) return asMove(soonest.move, 'timer');
  }
  return { kind: 'none' };
}

/** Was ein Befehl des Pults jetzt bedeutet — nichts, wenn er eine andere Frage oder einen anderen Stand meinte. */
export function commandDecision(s: ContestState, c: Command | Cmd): Decision {
  const { cmd, index, revealed: sawRevealed }: Command = typeof c === 'string' ? { cmd: c } : c;
  if (s.final) return { kind: 'none' };
  if (cmd !== 'end' && index !== undefined && index !== (s.current?.index ?? -1)) return { kind: 'none' };
  if (cmd !== 'end' && sawRevealed !== undefined && s.current !== null && sawRevealed !== s.reveals.has(s.current.index)) return { kind: 'none' };
  if (cmd === 'end') return { kind: 'final' };
  /* 2026-12-07 — „Start" ruft erst alle auf (`call`); ein zweites „Start" während des Aufrufs beginnt sofort. */
  if (cmd === 'start' && s.current === null && s.race === null) return s.call === null ? { kind: 'call' } : { kind: 'ask', index: 0 };
  if (s.config?.mode === 'race') return { kind: 'none' };
  const q = s.current;
  if (cmd === 'start') return { kind: 'none' };
  if (q === null) return cmd === 'next' ? { kind: 'ask', index: 0 } : { kind: 'none' };
  const revealed = s.reveals.has(q.index);
  if (cmd === 'reveal') return revealed ? { kind: 'none' } : { kind: 'reveal', index: q.index, then: 'stay', why: 'host' };
  /* „Dalej": eine offene Runde erst aufdecken; eine aufgedeckte geht weiter. */
  if (!revealed) return { kind: 'reveal', index: q.index, then: 'stay', why: 'host' };
  return q.index + 1 >= q.total ? { kind: 'final' } : { kind: 'ask', index: q.index + 1 };
}

/** Wo die Zawody stehen — für Anzeigen. */
export type Phase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'race' | 'finished';

export function phaseOf(s: ContestState, now: number): Phase {
  if (s.final) return 'finished';
  if (s.config?.mode === 'race') return s.race === null ? 'lobby' : now < s.race.startsAt ? 'countdown' : 'race';
  const q = s.current;
  if (q === null) return 'lobby';
  if (s.reveals.has(q.index)) return 'reveal';
  return now < q.startsAt ? 'countdown' : 'question';
}
