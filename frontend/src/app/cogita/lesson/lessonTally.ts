/**
 * 2026-11-22 (Part B, class) — WAS DIE KLASSE ANTWORTET, rein gerechnet (ohne Netz, ohne React; geprüft in
 * `scripts/app-lesson-check.mjs`).
 *
 * Eine Stunde ist eine Erzählung, die alle zusammen gehen: der Leiter drückt „Dalej", die Klasse stimmt ab. Hier steht,
 * wie aus den einzelnen Stimmen die Verteilung (je Möglichkeit, je getippter Antwort, je benanntem Fehler), die Antwort
 * der Klasse und der Hinweis für den Leiter werden:
 *
 * <code>
 *   eine Möglichkeit / wahr-falsch / mehrere   die häufigste Antwort ist die der Klasse
 *   getippt (Text, Zahl, Lücke, Reihenfolge …)   richtig, wenn die Mehrheit richtig getippt hat
 *   Wahl (Gabelung) und Kapitel                  die meisten Stimmen; bei Gleichstand die erste Möglichkeit
 *   mit `seed` (2026-12-21, die Stunde)          Gleichstand und keine Stimme entscheidet das Los (`together.ts`)
 *   Hinweis (einstellbar)                        ≥ 70 % weiter · 30–70 % Nachbarn + zweite Runde · < 30 % zurück zur Folie
 * </code>
 *
 * Es zählt die LETZTE Stimme jedes Teilnehmers in einer Runde (wer umentscheidet, bevor der Leiter schliesst, zählt so).
 */

import { readPupilsShow, type PupilsShow } from '../follow/followModel';
import { answerSignals } from '../adaptive';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { choseNone } from '../check';
import { drawnAnswer, pickOf, readTogether, type Together } from './together';
import { givenLines, givenSpan, isReadingForm, readingGivenText, type ReadingSpec } from '../reading/readingSpec';

/** 2026-11-22 (Homer-Einheit) — eine Lektüre-Antwort als Schlüssel: Zeilen sortiert, Bereich geordnet, Zuordnung je Zeile. */
const readingKey = (card: Card, given: unknown): string => {
  const f = card.answer.form;
  if (f === 'lines') return JSON.stringify(givenLines(given));
  if (f === 'span') return JSON.stringify(givenSpan(given));
  return JSON.stringify(Array.isArray(given) ? given.map((g) => (typeof g === 'number' ? g : -1)) : []);
};

export interface Vote {
  readonly participant: string;
  readonly given: unknown;
  readonly at: number;
}

/** Ab welchem Anteil richtiger Stimmen der Leiter weitergehen kann, ab welchem er zurück zur Folie sollte. */
export interface Thresholds {
  readonly high: number;
  readonly low: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { high: 0.7, low: 0.3 };

type Advice = 'move-on' | 'discuss' | 'back';

/** Die Schwellen gelesen (0–1, low ≤ high); Unlesbares fällt auf 70 % / 30 % zurück. */
export function readThresholds(raw: unknown): Thresholds {
  const o = typeof raw === 'object' && raw !== null ? raw as Record<string, unknown> : {};
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v > 1 ? v / 100 : v)) : d);
  const high = num(o.high, DEFAULT_THRESHOLDS.high);
  const low = Math.min(high, num(o.low, DEFAULT_THRESHOLDS.low));
  return { high, low };
}

/** Der Hinweis zu einem Anteil richtiger Stimmen. */
export function adviceOf(share: number, th: Thresholds = DEFAULT_THRESHOLDS): Advice {
  if (share >= th.high) return 'move-on';
  if (share >= th.low) return 'discuss';
  return 'back';
}

/** Die letzte Stimme je Teilnehmer, in der Reihenfolge der ersten Stimme. */
function lastVotes(votes: readonly Vote[]): Vote[] {
  const order: string[] = [];
  const last = new Map<string, Vote>();
  for (const v of [...votes].sort((a, b) => a.at - b.at)) {
    if (!last.has(v.participant)) order.push(v.participant);
    last.set(v.participant, v);
  }
  return order.map((p) => last.get(p)!);
}

export interface Bar {
  /** Stabil je Möglichkeit (`o0`, `true`; 2026-12-26: `none` — „nichts davon" bei „kilka z kilku") oder je getippter Antwort (`t:<normalisiert>`). */
  readonly key: string;
  /** Was auf dem Balken steht: die Möglichkeit, die getippte Antwort — oder leer, dann nennt die Oberfläche ihn. */
  readonly label: string;
  readonly count: number;
  readonly correct: boolean;
  /** Der benannte Fehler dieser Möglichkeit (`tags` der Frage), wenn sie falsch ist. */
  readonly tag?: string;
}

interface Tally {
  /** Wie viele Teilnehmer gestimmt haben (je einer, die letzte Stimme). */
  readonly votes: number;
  readonly correct: number;
  /** correct / votes (0 ohne Stimmen). */
  readonly share: number;
  readonly bars: readonly Bar[];
  /** Die benannten Fehler, die in der Klasse stecken — die häufigsten zuerst. */
  readonly tags: readonly { readonly tag: string; readonly count: number }[];
  /** Die Antwort der Klasse — `null` ohne Stimmen. */
  readonly answer: ClassAnswer | null;
}

/** Wodurch eine Antwort die der Klasse ist: die meisten Stimmen, das Los unter gleich vielen, das Los ohne jede Stimme. */
export type PickedBy = 'most' | 'tie' | 'none';
export interface ClassAnswer { readonly given: unknown; readonly correct: boolean; readonly by?: PickedBy }

const MAX_TYPED = 6;

const typedKey = (given: unknown): string => {
  if (typeof given === 'string') return given.trim().toLowerCase().replace(/\s+/g, ' ');
  try { return JSON.stringify(given) ?? ''; } catch { return String(given); }
};
const typedLabel = (given: unknown): string => {
  if (typeof given === 'string') return given.trim();
  if (Array.isArray(given)) return given.map((x) => (Array.isArray(x) ? x.join('→') : String(x))).join(' · ');
  if (given === null || given === undefined) return '';
  return typeof given === 'object' ? JSON.stringify(given) : String(given);
};

/** Wie oft dieselbe Antwort kam — die häufigste zuerst, bei Gleichstand die zuerst gegebene. */
function groups(votes: readonly Vote[], key: (g: unknown) => string): { key: string; given: unknown; count: number }[] {
  const out = new Map<string, { key: string; given: unknown; count: number }>();
  for (const v of votes) {
    const k = key(v.given);
    const had = out.get(k);
    if (had === undefined) out.set(k, { key: k, given: v.given, count: 1 });
    else out.set(k, { ...had, count: had.count + 1 });
  }
  return [...out.values()].sort((a, b) => b.count - a.count);
}

/**
 * DIE VERTEILUNG EINER FRAGE: je Möglichkeit (one, many, truefalse) ein Balken in ihrer Reihenfolge, sonst die getippten
 * Antworten (die häufigsten sechs); dazu die Fehler-Tags und die Antwort der Klasse. `data`: die Daten der Frage (ihre
 * `tags`) — ohne sie keine benannten Fehler.
 */
export function tallyQuestion(card: Card, votes: readonly Vote[], data: Readonly<Record<string, unknown>> | null = null, seed?: string): Tally {
  const counted = lastVotes(votes);
  const a = card.answer;
  const outcomes = counted.map((v) => ({ v, outcome: checkCard(card, v.given) }));
  const correct = outcomes.filter((o) => o.outcome.correct).length;
  const tagCount = new Map<string, number>();
  for (const { v, outcome } of outcomes) {
    for (const tag of answerSignals(card, data, v.given, outcome).tags) tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1);
  }
  const tags = [...tagCount.entries()].map(([tag, count]) => ({ tag, count })).sort((x, y) => y.count - x.count || x.tag.localeCompare(y.tag));
  const optionTag = (given: unknown): string | undefined => {
    const outcome = checkCard(card, given);
    if (outcome.correct) return undefined;
    return answerSignals(card, data, given, outcome).tags[0];
  };

  let bars: Bar[];
  if (a.form === 'one') {
    bars = a.options.map((label, i) => ({ key: `o${i}`, label, count: counted.filter((v) => v.given === i).length, correct: a.correct === i, ...withTag(optionTag(i)) }));
  } else if (a.form === 'truefalse') {
    bars = [true, false].map((value) => ({ key: String(value), label: '', count: counted.filter((v) => v.given === value).length, correct: a.value === value }));
  } else if (a.form === 'many') {
    bars = a.options.map((label, i) => ({
      key: `o${i}`, label, count: counted.filter((v) => Array.isArray(v.given) && v.given.includes(i)).length, correct: a.correct.includes(i),
      ...withTag(a.correct.includes(i) ? undefined : optionTag([i]))
    }));
    /* 2026-12-26 — „nichts davon" ist eine Antwort wie die anderen: ihr Balken steht am Ende, auch wenn etwas richtig ist. */
    bars.push({ key: 'none', label: '', count: counted.filter((v) => choseNone(v.given)).length, correct: a.correct.length === 0 });
  } else {
    /* 2026-11-22 (Homer-Einheit) — Lektüre: dieselben Zeilen in anderer Folge sind dieselbe Antwort; als Zeilen benannt („3–5, 9”). */
    const reading = isReadingForm(a.form);
    const all = groups(counted, reading ? (g) => readingKey(card, g) : typedKey);
    bars = all.slice(0, MAX_TYPED).map((g) => ({ key: `t:${g.key}`, label: reading ? readingGivenText(a as ReadingSpec, g.given) : typedLabel(g.given), count: g.count, correct: checkCard(card, g.given).correct, ...withTag(optionTag(g.given)) }));
    const rest = all.slice(MAX_TYPED).reduce((n, g) => n + g.count, 0);
    if (rest > 0) bars.push({ key: 'rest', label: '', count: rest, correct: false });
  }

  return { votes: counted.length, correct, share: counted.length === 0 ? 0 : correct / counted.length, bars, tags, answer: classAnswer(card, counted, seed) };
}

const withTag = (tag: string | undefined): { tag?: string } => (tag === undefined || tag === '' ? {} : { tag });

/**
 * DIE ANTWORT DER KLASSE: bei Möglichkeiten die häufigste (genau gleich gewählte) Antwort; getippt richtig, wenn die
 * Mehrheit richtig getippt hat — dann die häufigste richtige, sonst die häufigste falsche (der Fehler, der in der Klasse
 * steckt). Mit ihr geht der Schritt weiter (ihr Fehler-Tag wählt `wrong:<tag>`, wie bei einem Lernenden).
 * `seed`: gleich viele Stimmen oder gar keine entscheidet das Los (sonst: die zuerst gegebene, ohne Stimmen keine).
 */
export function classAnswer(card: Card, votes: readonly Vote[], seed?: string): ClassAnswer | null {
  const counted = lastVotes(votes);
  if (counted.length === 0) {
    if (seed === undefined) return null;
    const given = drawnAnswer(card, seed);
    return { given, correct: given !== null && checkCard(card, given).correct, by: 'none' };
  }
  /** Unter den häufigsten: die erste — mit `seed` das Los. */
  const topOf = <T extends { readonly key: string; readonly count: number }>(list: readonly T[]): { readonly one: T; readonly by?: PickedBy } => {
    const tied = list.filter((g) => g.count === list[0]!.count);
    if (seed === undefined) return { one: list[0]! };
    if (tied.length === 1) return { one: tied[0]!, by: 'most' };
    /* Nach dem Schlüssel geordnet: das Los hängt nicht davon ab, wessen Stimme zuerst ankam. */
    return { one: [...tied].sort((a, b) => (a.key < b.key ? -1 : 1))[pickOf(seed, tied.length)]!, by: 'tie' };
  };
  const choice = card.answer.form === 'one' || card.answer.form === 'truefalse' || card.answer.form === 'many';
  const key = (g: unknown) => (isReadingForm(card.answer.form) ? readingKey(card, g) : Array.isArray(g) ? JSON.stringify([...g].sort()) : typedKey(g));
  const all = groups(counted, key);
  if (choice) {
    const { one: top, by } = topOf(all);
    return { given: top.given, correct: checkCard(card, top.given).correct, ...(by === undefined ? {} : { by }) };
  }
  const right = all.filter((g) => checkCard(card, g.given).correct);
  const rightVotes = right.reduce((n, g) => n + g.count, 0);
  const majority = rightVotes * 2 > counted.length;
  const wrong = all.filter((g) => !checkCard(card, g.given).correct);
  const { one: pick, by } = topOf(majority ? right : wrong.length > 0 ? wrong : all);
  return { given: pick.given, correct: majority, ...(by === undefined ? {} : { by }) };
}

interface PollTally {
  readonly votes: number;
  readonly counts: readonly number[];
  /** Die Möglichkeit mit den meisten Stimmen (bei Gleichstand die erste) — `null` ohne Stimmen. */
  readonly winner: number | null;
  /** Alle Möglichkeiten nach Stimmen (bei Gleichstand in ihrer Reihenfolge) — die Reihenfolge der Themen. */
  readonly order: readonly number[];
  readonly by?: PickedBy;
}

/** Eine Abstimmung über einen Weg (Gabelung) oder die Reihenfolge der Themen (Kapitel). */
export function tallyPoll(options: number, votes: readonly Vote[], open: readonly number[] = [], seed?: string): PollTally {
  const counted = lastVotes(votes).filter((v) => typeof v.given === 'number' && Number.isInteger(v.given) && (v.given as number) >= 0 && (v.given as number) < options);
  const counts = Array.from({ length: options }, (_, i) => counted.filter((v) => v.given === i).length);
  const allowed = (i: number) => open.length === 0 || open.includes(i);
  const order = counts.map((n, i) => ({ n, i })).filter((x) => allowed(x.i)).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.i);
  if (seed !== undefined && order.length > 0) {
    const tied = order.filter((i) => counts[i] === counts[order[0]!]);
    const winner = tied[pickOf(seed, tied.length)]!;
    return { votes: counted.length, counts, winner, order: [winner, ...order.filter((i) => i !== winner)], by: counted.length === 0 ? 'none' : tied.length > 1 ? 'tie' : 'most' };
  }
  return { votes: counted.length, counts, winner: counted.length === 0 ? null : order[0] ?? null, order };
}

/* -- Zadania (B7): ein Ziel, eine Klasse, eine Frist — erledigt aus dem Fortschritt gerechnet ----------------------- */

export type AssignKind = 'tower' | 'trail' | 'review';

export interface AssignTarget {
  readonly kind: AssignKind;
  /** Turm (Ort der Karte), Erzählung (Ablauf) oder der Turm, dessen Karten wiederholt werden. */
  readonly id: string;
}

export interface AssignFacts {
  /** Der Turm ist erobert. */
  readonly conquered: (tower: string) => boolean;
  /** Die Erzählung ist zu Ende gegangen. */
  readonly flowDone: (flow: string) => boolean;
  /** So viele Karten des Turms sind jetzt fällig. */
  readonly due: (tower: string) => number;
  /** Seit diesem Zeitpunkt wurde eine Karte des Turms beantwortet. */
  readonly answeredSince: (tower: string, at: number) => boolean;
}

export type AssignState = 'done' | 'open' | 'late';

/**
 * ERLEDIGT? Nie gespeichert — immer aus dem Fortschritt: Turm erobert, Erzählung zu Ende, Wiederholung = seit der Aufgabe
 * gelernt und nichts mehr fällig. Offen nach der Frist: `late` (sie bleibt stehen, bis sie erledigt ist).
 */
export function assignmentState(target: AssignTarget, facts: AssignFacts, given: { readonly at: number; readonly until: number | null }, now: number): AssignState {
  const done = target.kind === 'tower' ? facts.conquered(target.id)
    : target.kind === 'trail' ? facts.flowDone(target.id)
    : facts.due(target.id) === 0 && facts.answeredSince(target.id, given.at);
  if (done) return 'done';
  return given.until !== null && now > given.until ? 'late' : 'open';
}

/** Offene zuerst (die nächste Frist oben), dann verspätete, dann erledigte. */
export function sortAssignments<T extends { readonly state: AssignState; readonly until: number | null }>(list: readonly T[]): T[] {
  const rank = (s: AssignState) => (s === 'late' ? 0 : s === 'open' ? 1 : 2);
  return [...list].sort((a, b) => rank(a.state) - rank(b.state) || (a.until ?? Infinity) - (b.until ?? Infinity));
}

/* -- Die Ereignisse einer Stunde -------------------------------------------------------------------------------- */

/** Wer die Verteilung sieht: nur der Leiter, die Klasse nach dem Schliessen (Standard), oder die Klasse schon live. */
export type ShowVotes = 'never' | 'after' | 'live';

const readShowVotes = (v: unknown): ShowVotes => (v === 'never' || v === 'live' ? v : 'after');

/** Eine Erzählung der Stunde: ihr Ablauf und, wenn nicht am Anfang, wo sie beginnt (ein Schritt, an einer Wahl ihr Ausgang). */
export interface LessonFlowPart {
  readonly flow: string;
  readonly start?: { readonly step: string; readonly exit?: string };
  /** 2026-12-26 — the story this flow belongs to: its own questions ("scope": narrative) may be asked in the lesson. */
  readonly episode?: string;
}

/**
 * 2026-11-22 (I11) — FRAGEN NACHEINANDER: „Pfad und Turm" — die Klasse beantwortet die Fragen eines Turms gemeinsam (Abstimmung,
 * Verteilung, Antwort der Klasse), oder den Abschluss eines Weges zu einer Frage. `questions`: Schlüssel der Karten.
 */
export interface LessonQuestionsPart {
  readonly questions: readonly string[];
  readonly tower?: string;
  readonly path?: string;
}

export type LessonPart = LessonFlowPart | LessonQuestionsPart;

export const isFlowPart = (part: LessonPart | undefined): part is LessonFlowPart => part !== undefined && 'flow' in part;

export interface LessonConfig {
  readonly title: string;
  readonly parts: readonly LessonPart[];
  readonly showVotes: ShowVotes;
  readonly thresholds: Thresholds;
  /** 2026-11-22 (I11) — der Plan, aus dem die Stunde entstand (`lessonPlan.ts` liest ihn); reist ungelesen mit. */
  readonly plan?: unknown;
  /** 2026-12-21 — die Uhr der Fragen und ob es von selbst weitergeht (`together.ts`); fehlt: eine Stunde von früher, alles von Hand. */
  readonly together?: Together;
  /**
   * 2026-12-26 (COGITA-ORDER F1) — THE LESSON OF A CLASS IS ITS RUNNING FOLLOW SESSION: its `config` also carries `parts`. All of these are
   * optional: an older website ignores them, an older lesson has none and stays as it was.
   */
  readonly follow?: true;
  readonly classArea?: string;
  readonly library?: string;
  /** What the pupils' devices show between questions; absent: 'same' (what the big screen shows). */
  readonly pupils?: PupilsShow;
  /** Steps the teacher leaves out: '<flow>:<step>'. */
  readonly skipped?: readonly string[];
}

/** The name of a step in `skipped`. */
export const skipKey = (flow: string, step: string): string => `${flow}:${step}`;

/** Höchstens so viele Fragen in einem Teil „Fragen nacheinander". */
const QUESTIONS_MAX = 40;

/** Die Einstellung einer Stunde gelesen (aus dem versiegelten `config`). */
export function readLessonConfig(raw: unknown): LessonConfig | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const parts = (Array.isArray(o.parts) ? o.parts : []).flatMap((p): LessonPart[] => {
    if (typeof p !== 'object' || p === null) return [];
    const x = p as Record<string, unknown>;
    if (Array.isArray(x.questions)) {
      const questions = x.questions.filter((q): q is string => typeof q === 'string' && q !== '').slice(0, QUESTIONS_MAX);
      if (questions.length === 0) return [];
      return [{ questions, ...(typeof x.tower === 'string' && x.tower !== '' ? { tower: x.tower } : {}), ...(typeof x.path === 'string' && x.path !== '' ? { path: x.path } : {}) }];
    }
    if (typeof x.flow !== 'string' || x.flow === '') return [];
    const s = typeof x.start === 'object' && x.start !== null ? x.start as Record<string, unknown> : null;
    const start = s !== null && typeof s.step === 'string' && s.step !== '' ? { step: s.step, ...(typeof s.exit === 'string' && s.exit !== '' ? { exit: s.exit } : {}) } : undefined;
    return [{ flow: x.flow, ...(start === undefined ? {} : { start }), ...(typeof x.episode === 'string' && x.episode !== '' ? { episode: x.episode } : {}) }];
  });
  if (parts.length === 0) return null;
  const together = readTogether(o.together);
  const pupils = readPupilsShow(o.pupils);
  const skipped = (Array.isArray(o.skipped) ? o.skipped : []).filter((k): k is string => typeof k === 'string' && k.includes(':'));
  return {
    title: typeof o.title === 'string' ? o.title : '', parts, showVotes: readShowVotes(o.showVotes), thresholds: readThresholds(o.thresholds),
    ...(typeof o.plan === 'object' && o.plan !== null ? { plan: o.plan } : {}),
    ...(together === undefined ? {} : { together }),
    ...(o.follow === true ? { follow: true as const } : {}),
    ...(typeof o.classArea === 'string' && o.classArea !== '' ? { classArea: o.classArea } : {}),
    ...(typeof o.library === 'string' && o.library !== '' ? { library: o.library } : {}),
    ...(pupils === null ? {} : { pupils }),
    ...(skipped.length === 0 ? {} : { skipped })
  };
}

/** Die Einstellung einer Zadanie gelesen. */
interface AssignConfig {
  readonly title: string;
  readonly target: AssignTarget;
  /** Der Name des Ziels, wie der Leiter ihn sah (die Karte nennt es neu, wenn sie es kennt). */
  readonly name: string;
  readonly at: number;
}

export function readAssignConfig(raw: unknown): AssignConfig | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const t = typeof o.target === 'object' && o.target !== null ? o.target as Record<string, unknown> : null;
  const kind = t?.kind === 'tower' || t?.kind === 'trail' || t?.kind === 'review' ? t.kind : null;
  if (kind === null || typeof t?.id !== 'string' || t.id === '') return null;
  return {
    title: typeof o.title === 'string' ? o.title : '',
    target: { kind, id: t.id },
    name: typeof o.name === 'string' ? o.name : '',
    at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0
  };
}

/**
 * 2026-11-25 (LiveRoom, Eigentümer: „ein Wettbewerb — wer zuerst richtig antwortet") — DIE SCHNELLSTEN: je Teilnehmer seine letzte
 * Stimme (wie die Verteilung), nur richtige, nach der Zeit seit dem Öffnen der Frage. Die Zeiten sind die des DIENSTES (wann die
 * Stimme ankam, wann die Frage hinausging) — kein Gerät kann sich vordrängeln; gleiche Zeit: wer zuerst ankam (`order`).
 */
export interface Fast { readonly participant: string; readonly ms: number }

export function fastestCorrect(card: Card, votes: readonly (Vote & { readonly order?: number })[], openedAt: number, n = 3): Fast[] {
  return lastVotes(votes)
    .filter((v) => checkCard(card, v.given).correct)
    .map((v) => ({ participant: v.participant, ms: Math.max(0, v.at - openedAt), order: (v as { order?: number }).order ?? 0 }))
    .sort((a, b) => a.ms - b.ms || a.order - b.order)
    .slice(0, n)
    .map(({ participant, ms }) => ({ participant, ms }));
}
