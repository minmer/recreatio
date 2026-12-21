/**
 * COGITA — DIE REGELN EINER SITZUNG (COGITA.md §10, [I5, F24]).
 *
 * Aus dem Altbestand (`legacy/pages/cogita/live/liveSessionRules.ts`,
 * `liveScoring.ts` und der Rechnung im alten Dienst), jetzt als Vorlage, die
 * man selbst erklärt: was die erste Antwort auslöst und was „alle haben
 * geantwortet", die Uhren, die Boni für Schnelligkeit und den Ersten, die
 * Abzüge, die Serien. Die Voreinstellungen von damals sind Vorlagen.
 *
 * <b>Gezählt wird beim Gastgeber</b>: der Dienst liest keine Antwort. Der
 * Browser des Gastgebers öffnet die Antworten (Annahme des Bereichs), zählt
 * nach diesen Regeln und gibt die Punkte versiegelt an alle.
 */
import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import type { Card } from './cardBasics';

/**
 * 2026-12-07 — wie ein Bonus wächst: linear, logarithmisch (schnell am Anfang, dann flacher) oder exponentiell (langsam am
 * Anfang, spät steil). Das alte „limited" (min(1, 1,6·x): schnell, dann gekappt) wird als „logarithmic" gelesen.
 */
export type Growth = 'linear' | 'logarithmic' | 'exponential';
export const GROWTHS: readonly Growth[] = ['linear', 'logarithmic', 'exponential'];
type FirstAnswerAction = 'none' | 'start_timer' | 'reveal' | 'next';
type AllAnsweredAction = 'none' | 'reveal' | 'next';
type ExpireAction = 'none' | 'reveal' | 'next';

export interface LiveRules {
  readonly firstAnswerAction: FirstAnswerAction;
  readonly allAnsweredAction: AllAnsweredAction;
  readonly roundTimer: { readonly enabled: boolean; readonly seconds: number; readonly onExpire: ExpireAction };
  readonly actionTimer: { readonly enabled: boolean; readonly seconds: number; readonly onExpire: ExpireAction };
  readonly nextQuestion: { readonly mode: 'manual' | 'timer'; readonly seconds: number };
  readonly sessionTimer: { readonly enabled: boolean; readonly seconds: number };
  readonly bonusTimer: { readonly enabled: boolean; readonly seconds: number; readonly startMode: 'round_start' | 'first_answer' };
  readonly speedBonus: { readonly enabled: boolean; readonly maxPoints: number; readonly growth: Growth };
  readonly scoring: {
    readonly baseCorrect: number;
    readonly firstBonusMode: 'first_answer' | 'first_correct';
    readonly firstCorrectBonus: number;
    readonly wrongAnswerPenalty: number;
    readonly firstWrongPenaltyMode: 'first_overall_answer' | 'first_wrong';
    readonly firstWrongPenalty: number;
    readonly streakBaseBonus: number;
    readonly streakGrowth: Growth;
    readonly streakLimit: number;
    readonly wrongStreakBasePenalty: number;
    readonly wrongStreakGrowth: Growth;
    readonly wrongStreakLimit: number;
    /** 2026-12-21 — the points follow the "difficulty" of a question (`questionWeight`). */
    readonly byDifficulty: boolean;
    /** 2026-12-21 — the points follow the work of a question, its "time" (`questionWeight`). */
    readonly byWork: boolean;
  };
}

export const DEFAULT_RULES: LiveRules = {
  firstAnswerAction: 'start_timer',
  allAnsweredAction: 'reveal',
  roundTimer: { enabled: true, seconds: 60, onExpire: 'reveal' },
  actionTimer: { enabled: true, seconds: 10, onExpire: 'reveal' },
  nextQuestion: { mode: 'manual', seconds: 6 },
  sessionTimer: { enabled: false, seconds: 1800 },
  bonusTimer: { enabled: true, seconds: 10, startMode: 'first_answer' },
  speedBonus: { enabled: true, maxPoints: 500, growth: 'exponential' },
  scoring: {
    baseCorrect: 1000, firstBonusMode: 'first_answer', firstCorrectBonus: 500, wrongAnswerPenalty: 0,
    firstWrongPenaltyMode: 'first_overall_answer', firstWrongPenalty: 0, streakBaseBonus: 1000, streakGrowth: 'logarithmic',
    streakLimit: 5, wrongStreakBasePenalty: 0, wrongStreakGrowth: 'logarithmic', wrongStreakLimit: 5, byDifficulty: true, byWork: false
  }
};

/**
 * 2026-12-21 (Eigentümer: „was richtig ist, bringt Punkte, was nicht richtig ist, kostet welche") — WOMIT EINE NEUE SITZUNG BEGINNT: wie
 * die Vorgabe, dazu ein Abzug für den falschen Teil (halb richtig: +500 − 250) und mehr Punkte für mehr Arbeit (`byWork`). DEFAULT_RULES
 * bleibt, was ältere ohne diese Angabe meinen.
 */
export const NEW_RULES: LiveRules = { ...DEFAULT_RULES, scoring: { ...DEFAULT_RULES.scoring, wrongAnswerPenalty: 500, byWork: true } };

type SessionMode = 'simultaneous' | 'asynchronous';
type HostView = 'panel' | 'question' | 'score';
type ParticipantView = 'question' | 'score' | 'fullscreen';

export interface Preset {
  readonly id: string;
  readonly label: string;
  readonly says: string;
  readonly mode: SessionMode;
  readonly hostView: HostView;
  readonly participantView: ParticipantView;
  readonly rules: LiveRules;
}

const r = (patch: Omit<Partial<LiveRules>, 'scoring'> & { scoring?: Partial<LiveRules['scoring']> }): LiveRules => ({
  ...DEFAULT_RULES, ...patch, scoring: { ...DEFAULT_RULES.scoring, ...(patch.scoring ?? {}) }
});

/**
 * Die Voreinstellungen des Altbestands [F24]. 2026-12-07 — nirgends mehr angeboten (statt ihrer: eigene Vorlagen, `rulesTemplates.ts`);
 * nur noch gelesen, wo ein gespeicherter Entwurf oder ein älteres Dokument eine dieser Kennungen nennt.
 */
export const PRESETS: readonly Preset[] = [
  {
    id: 'balanced_duel', get label() { return t('cogitaData.rules.preset.balanced_duel.label'); }, get says() { return t('cogitaData.rules.preset.balanced_duel.says'); },
    mode: 'simultaneous', hostView: 'panel', participantView: 'question', rules: DEFAULT_RULES
  },
  {
    id: 'first_strike', get label() { return t('cogitaData.rules.preset.first_strike.label'); }, get says() { return t('cogitaData.rules.preset.first_strike.says'); },
    mode: 'simultaneous', hostView: 'question', participantView: 'fullscreen',
    rules: r({
      firstAnswerAction: 'next', allAnsweredAction: 'none',
      roundTimer: { enabled: false, seconds: 20, onExpire: 'none' }, actionTimer: { enabled: false, seconds: 10, onExpire: 'none' },
      nextQuestion: { mode: 'manual', seconds: 5 }, bonusTimer: { enabled: false, seconds: 10, startMode: 'first_answer' },
      speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' },
      scoring: { baseCorrect: 1500, firstCorrectBonus: 0, wrongAnswerPenalty: 1000, firstWrongPenalty: 500, streakBaseBonus: 0, streakGrowth: 'linear', wrongStreakBasePenalty: 250, wrongStreakLimit: 4 }
    })
  },
  {
    id: 'sprint_race', get label() { return t('cogitaData.rules.preset.sprint_race.label'); }, get says() { return t('cogitaData.rules.preset.sprint_race.says'); },
    mode: 'simultaneous', hostView: 'question', participantView: 'fullscreen',
    rules: r({
      firstAnswerAction: 'start_timer', allAnsweredAction: 'next',
      roundTimer: { enabled: true, seconds: 12, onExpire: 'next' }, actionTimer: { enabled: true, seconds: 8, onExpire: 'next' },
      nextQuestion: { mode: 'manual', seconds: 4 }, bonusTimer: { enabled: true, seconds: 8, startMode: 'first_answer' },
      speedBonus: { enabled: true, maxPoints: 700, growth: 'exponential' },
      scoring: { baseCorrect: 900, firstCorrectBonus: 600, streakBaseBonus: 900, streakLimit: 4, wrongStreakLimit: 4 }
    })
  },
  {
    id: 'accuracy_focus', get label() { return t('cogitaData.rules.preset.accuracy_focus.label'); }, get says() { return t('cogitaData.rules.preset.accuracy_focus.says'); },
    mode: 'simultaneous', hostView: 'panel', participantView: 'question',
    rules: r({
      firstAnswerAction: 'none', allAnsweredAction: 'reveal',
      roundTimer: { enabled: true, seconds: 35, onExpire: 'reveal' }, actionTimer: { enabled: false, seconds: 20, onExpire: 'none' },
      nextQuestion: { mode: 'manual', seconds: 8 }, bonusTimer: { enabled: false, seconds: 20, startMode: 'round_start' },
      speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' },
      scoring: { baseCorrect: 1200, firstBonusMode: 'first_correct', firstCorrectBonus: 200, streakBaseBonus: 800, streakLimit: 6, wrongStreakLimit: 6 }
    })
  },
  {
    id: 'streak_master', get label() { return t('cogitaData.rules.preset.streak_master.label'); }, get says() { return t('cogitaData.rules.preset.streak_master.says'); },
    mode: 'simultaneous', hostView: 'score', participantView: 'question',
    rules: r({
      roundTimer: { enabled: true, seconds: 14, onExpire: 'reveal' }, actionTimer: { enabled: true, seconds: 12, onExpire: 'reveal' },
      nextQuestion: { mode: 'manual', seconds: 5 }, bonusTimer: { enabled: true, seconds: 12, startMode: 'first_answer' },
      speedBonus: { enabled: true, maxPoints: 300, growth: 'linear' },
      scoring: { baseCorrect: 800, firstCorrectBonus: 300, streakBaseBonus: 1400, streakLimit: 6, wrongStreakLimit: 6 }
    })
  },
  {
    id: 'marathon_classic', get label() { return t('cogitaData.rules.preset.marathon_classic.label'); }, get says() { return t('cogitaData.rules.preset.marathon_classic.says'); },
    mode: 'simultaneous', hostView: 'panel', participantView: 'score',
    rules: r({
      firstAnswerAction: 'none', allAnsweredAction: 'reveal',
      roundTimer: { enabled: true, seconds: 20, onExpire: 'reveal' }, actionTimer: { enabled: false, seconds: 15, onExpire: 'reveal' },
      nextQuestion: { mode: 'timer', seconds: 5 }, bonusTimer: { enabled: true, seconds: 15, startMode: 'round_start' },
      speedBonus: { enabled: true, maxPoints: 250, growth: 'linear' },
      scoring: { baseCorrect: 1100, firstCorrectBonus: 250, streakBaseBonus: 900, streakLimit: 7, wrongStreakLimit: 7 }
    })
  },
  {
    id: 'async_challenge', get label() { return t('cogitaData.rules.preset.async_challenge.label'); }, get says() { return t('cogitaData.rules.preset.async_challenge.says'); },
    mode: 'asynchronous', hostView: 'score', participantView: 'question',
    rules: r({
      firstAnswerAction: 'none', allAnsweredAction: 'none',
      roundTimer: { enabled: false, seconds: 30, onExpire: 'none' }, actionTimer: { enabled: false, seconds: 10, onExpire: 'none' },
      nextQuestion: { mode: 'timer', seconds: 6 }, sessionTimer: { enabled: true, seconds: 1800 },
      bonusTimer: { enabled: false, seconds: 10, startMode: 'round_start' }, speedBonus: { enabled: false, maxPoints: 0, growth: 'linear' },
      scoring: { firstCorrectBonus: 0 }
    })
  }
];

export const presetOf = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id);

/* -- Duldsam lesen ---------------------------------------------------------------------- */

const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
};
/** Eine Kurve, duldsam gelesen — das alte „limited" ist „logarithmic". */
export const growthOf = (v: unknown): Growth => (v === 'exponential' ? 'exponential' : v === 'logarithmic' || v === 'limited' ? 'logarithmic' : 'linear');
const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const pickOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

export function readRules(raw: unknown): LiveRules {
  const d = isObject(raw) ? raw : {};
  const part = (key: string) => (isObject(d[key]) ? (d[key] as Record<string, unknown>) : {});
  const round = part('roundTimer');
  const action = part('actionTimer');
  const next = part('nextQuestion');
  const session = part('sessionTimer');
  const bonus = part('bonusTimer');
  const speed = part('speedBonus');
  const s = part('scoring');
  const D = DEFAULT_RULES;
  const firstAnswerAction = pickOf(d.firstAnswerAction, ['none', 'start_timer', 'reveal', 'next'] as const, D.firstAnswerAction);
  const speedOn = flag(speed.enabled, D.speedBonus.enabled);
  return {
    firstAnswerAction,
    allAnsweredAction: pickOf(d.allAnsweredAction, ['none', 'reveal', 'next'] as const, D.allAnsweredAction),
    roundTimer: { enabled: flag(round.enabled, D.roundTimer.enabled), seconds: clampInt(round.seconds, 3, 600, D.roundTimer.seconds), onExpire: pickOf(round.onExpire, ['none', 'reveal', 'next'] as const, D.roundTimer.onExpire) },
    actionTimer: {
      enabled: firstAnswerAction === 'start_timer' && flag(action.enabled, D.actionTimer.enabled),
      seconds: clampInt(action.seconds, 3, 600, D.actionTimer.seconds),
      onExpire: pickOf(action.onExpire, ['none', 'reveal', 'next'] as const, D.actionTimer.onExpire)
    },
    nextQuestion: { mode: next.mode === 'timer' ? 'timer' : 'manual', seconds: clampInt(next.seconds, 1, 120, D.nextQuestion.seconds) },
    sessionTimer: { enabled: flag(session.enabled, D.sessionTimer.enabled), seconds: clampInt(session.seconds, 10, 86_400, D.sessionTimer.seconds) },
    bonusTimer: { enabled: speedOn && flag(bonus.enabled, D.bonusTimer.enabled), seconds: clampInt(bonus.seconds, 1, 600, D.bonusTimer.seconds), startMode: bonus.startMode === 'round_start' ? 'round_start' : 'first_answer' },
    speedBonus: { enabled: speedOn, maxPoints: clampInt(speed.maxPoints, 0, 500_000, D.speedBonus.maxPoints), growth: growthOf(speed.growth ?? D.speedBonus.growth) },
    scoring: {
      baseCorrect: clampInt(s.baseCorrect, 0, 500_000, D.scoring.baseCorrect),
      firstBonusMode: s.firstBonusMode === 'first_correct' ? 'first_correct' : 'first_answer',
      firstCorrectBonus: clampInt(s.firstCorrectBonus, 0, 500_000, D.scoring.firstCorrectBonus),
      wrongAnswerPenalty: clampInt(s.wrongAnswerPenalty, 0, 500_000, D.scoring.wrongAnswerPenalty),
      firstWrongPenaltyMode: s.firstWrongPenaltyMode === 'first_wrong' ? 'first_wrong' : 'first_overall_answer',
      firstWrongPenalty: clampInt(s.firstWrongPenalty, 0, 500_000, D.scoring.firstWrongPenalty),
      streakBaseBonus: clampInt(s.streakBaseBonus, 0, 500_000, D.scoring.streakBaseBonus),
      streakGrowth: growthOf(s.streakGrowth ?? D.scoring.streakGrowth),
      streakLimit: clampInt(s.streakLimit, 1, 200, D.scoring.streakLimit),
      wrongStreakBasePenalty: clampInt(s.wrongStreakBasePenalty, 0, 500_000, D.scoring.wrongStreakBasePenalty),
      wrongStreakGrowth: growthOf(s.wrongStreakGrowth ?? D.scoring.wrongStreakGrowth),
      wrongStreakLimit: clampInt(s.wrongStreakLimit, 1, 200, D.scoring.wrongStreakLimit),
      byDifficulty: flag(s.byDifficulty, D.scoring.byDifficulty),
      byWork: flag(s.byWork, D.scoring.byWork)
    }
  };
}

/* -- Zählen ---------------------------------------------------------------------------------- */

/**
 * Wie ein Bonus mit dem Anteil `ratio` (0…1) wächst — stetig, monoton, grow(0) = 0, grow(1) = 1:
 * <code>
 *   linear        x
 *   logarithmic   log(1 + 9x) / log 10      schnell am Anfang (bei x = ½: 0,74), dann flacher
 *   exponential   (10^x − 1) / 9            langsam am Anfang (bei x = ½: 0,24), spät steil — die Umkehrung von logarithmic
 * </code>
 */
export function grow(mode: Growth, ratio: number): number {
  const x = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  if (mode === 'logarithmic') return Math.log1p(9 * x) / Math.LN10;
  if (mode === 'exponential') return (Math.pow(10, x) - 1) / 9;
  return x;
}

/** 2026-12-07 — die Faktoren einer Frage (`"time"`, seit 2026-12-21 auch `"difficulty"`): eine Zahl 0,2…10, Vorgabe 1. */
export const FACTOR_MIN = 0.2;
export const FACTOR_MAX = 10;
/** Der gespeicherte Faktor, wenn er gilt (eine Zahl > 0, in die Grenzen gesetzt) — `undefined`: keiner (also 1). */
export function readFactor(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : Number.NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const f = Math.round(Math.max(FACTOR_MIN, Math.min(FACTOR_MAX, n)) * 1000) / 1000;
  return f === 1 ? undefined : f;
}

/**
 * 2026-12-07 — DIE ZEIT EINER FRAGE (`"time"` einer Frage, `Card.time`, Vorgabe 1): jede Uhr je Frage wächst mit ihr — die Rundenuhr,
 * die Uhr nach der ersten Antwort und das Fenster des Schnelligkeitsbonus. Gastgeber, Geräte und Rennen rechnen mit denselben Regeln
 * (`contestModel.ts`). Die Sekunden sind danach vielleicht gebrochen: diese Regeln werden nur gerechnet, nie wieder gelesen.
 */
export function timedRules(rules: LiveRules, factor: number | undefined): LiveRules {
  const f = factor === undefined || !Number.isFinite(factor) || factor <= 0 ? 1 : factor;
  if (f === 1) return rules;
  return {
    ...rules,
    roundTimer: { ...rules.roundTimer, seconds: rules.roundTimer.seconds * f },
    actionTimer: { ...rules.actionTimer, seconds: rules.actionTimer.seconds * f },
    bonusTimer: { ...rules.bonusTimer, seconds: rules.bonusTimer.seconds * f }
  };
}

/**
 * 2026-12-21 (owner: "different difficulties for the questions … more points for the questions that are more difficult, or plenty of work";
 * "the difficulty and the time should be doubles; the normal situation is 1") — WHAT A QUESTION IS WORTH. The author says two numbers, each
 * for itself, 1 = ordinary, less than 1 = less, more than 1 = more (`FACTOR_MIN` … `FACTOR_MAX`):
 * <code>
 *   "difficulty"   how hard it is to find the answer
 *   "time"         how much work it is (its clocks grow with it as well, `timedRules`)
 * </code>
 * Their product multiplies what a right answer brings: the points and the most the speed can add. Penalties, "first" and streaks stay as
 * they are — nobody loses more for having tried a hard question.
 */
type Weighed = Pick<Card, 'time' | 'difficulty'>;

/** How many times the usual points a right answer to this question brings. */
export function questionWeight(card: Weighed | null | undefined, by: { readonly byDifficulty: boolean; readonly byWork: boolean } = { byDifficulty: true, byWork: true }): number {
  const w = (by.byDifficulty ? card?.difficulty ?? 1 : 1) * (by.byWork ? card?.time ?? 1 : 1);
  return Math.round(w * 10_000) / 10_000;
}

/**
 * THE RULES OF ONE QUESTION: its clocks (`timedRules`) and what it is worth (`questionWeight`). Everything that counts or shows a round uses
 * these — competitions, the race, prepared and live sessions. They are only for counting, never read again.
 */
export function questionRules(rules: LiveRules, card: Weighed | null | undefined): LiveRules {
  const timed = timedRules(rules, card?.time);
  const w = questionWeight(card, rules.scoring);
  if (w === 1) return timed;
  return {
    ...timed,
    speedBonus: { ...timed.speedBonus, maxPoints: Math.round(timed.speedBonus.maxPoints * w) },
    scoring: { ...timed.scoring, baseCorrect: Math.round(timed.scoring.baseCorrect * w) }
  };
}

/** Was eine Serie bringt: ab der zweiten richtigen Antwort, voll nach `limit` weiteren. */
export function streakValue(base: number, count: number, limit: number, mode: Growth): number {
  const max = Math.max(0, Math.round(base));
  const extra = Math.max(0, Math.round(count) - 1);
  if (max === 0 || extra === 0) return 0;
  return Math.max(0, Math.min(500_000, Math.round(max * grow(mode, Math.min(1, extra / Math.max(1, limit))))));
}

interface RoundAnswer {
  readonly participant: string;
  /** Wann (ms) — die Reihenfolge entscheidet „wer zuerst". */
  readonly at: number;
  readonly correctness: number;
}

export interface Points {
  readonly total: number;
  readonly base: number;
  readonly first: number;
  readonly speed: number;
  readonly streak: number;
  readonly wrong: number;
  readonly firstWrong: number;
  readonly wrongStreak: number;
  readonly correct: boolean;
  /** 2026-12-21 — eine teils richtige Antwort: der richtige Teil (0 … 1, ausschliesslich). */
  readonly share?: number;
}

/**
 * 2026-12-21 (Eigentümer: „so viel richtig war, so viel gibt Punkte") — DER RICHTIGE TEIL EINER ANTWORT für die Punkte (0 … 1).
 * <code>
 *   mehrere wählen   (richtig gewählte − falsch gewählte) / richtige — wer alles ankreuzt oder nichts, bekommt nichts
 *   Lücken, Paare, Reihenfolge, Bauen, Lektüre   der Anteil, den `check.ts` rechnet
 *   eine wählen, wahr/falsch, Text, Zahl, Datum   ganz oder gar nicht (ein ähnliches Wort ist keine halbe Antwort)
 * </code>
 */
export function creditOf(card: Pick<Card, 'answer'>, given: unknown, correctness: number): number {
  if (correctness >= 0.999) return correctness;
  const a = card.answer;
  if (a.form === 'many') {
    if (!Array.isArray(given) || a.correct.length === 0) return 0;
    const chosen = [...new Set(given)];
    const right = chosen.filter((i) => a.correct.includes(i as number)).length;
    return Math.max(0, (right - (chosen.length - right)) / a.correct.length);
  }
  return a.form === 'one' || a.form === 'truefalse' || a.form === 'text' || a.form === 'number' || a.form === 'date' || a.form === 'flash' ? 0 : Math.max(0, Math.min(1, correctness));
}

/**
 * EINE RUNDE ZÄHLEN. `history`: je Teilnehmer die früheren Runden, die
 * jüngste zuerst (richtig/falsch) — daraus die Serien. `roundStart`: wann die
 * Frage kam; die Uhr des Bonus läuft ab da oder ab der ersten Antwort.
 *
 * 2026-12-21 — TEILS RICHTIG (`correctness` zwischen 0 und 1, `creditOf`): der richtige Teil bekommt seinen Anteil der Punkte und des
 * Zeitbonus, der falsche Teil seinen Anteil der Abzüge. Serie und „wer zuerst" gibt es nur für eine ganz richtige Antwort.
 */
export function scoreRound(rules: LiveRules, answers: readonly RoundAnswer[], roundStart: number, history: (participant: string) => readonly boolean[], correctAt = 0.999): Map<string, Points> {
  const out = new Map<string, Points>();
  const sorted = answers.slice().sort((a, b) => a.at - b.at);
  const firstAt = sorted[0]?.at ?? roundStart;
  let firstSeen = false;
  let firstCorrectSeen = false;
  let firstWrongSeen = false;
  const s = rules.scoring;

  for (const one of sorted) {
    if (out.has(one.participant)) continue;
    const correct = one.correctness >= correctAt;
    /** Der richtige Teil: ganz (1), teils, nichts (0). */
    const share = correct ? 1 : Number.isFinite(one.correctness) ? Math.max(0, Math.min(1, one.correctness)) : 0;
    const past = history(one.participant);
    const streakBefore = past.findIndex((x) => !x) === -1 ? past.length : past.findIndex((x) => !x);
    const wrongBefore = past.findIndex((x) => x) === -1 ? past.length : past.findIndex((x) => x);
    const isFirst = !firstSeen;
    const isFirstCorrect = correct && !firstCorrectSeen;
    const isFirstWrong = !correct && !firstWrongSeen;
    firstSeen = true;
    if (correct) firstCorrectSeen = true; else firstWrongSeen = true;

    let first = 0;
    if (s.firstCorrectBonus > 0 && ((s.firstBonusMode === 'first_answer' && isFirst && correct) || (s.firstBonusMode === 'first_correct' && isFirstCorrect))) first = s.firstCorrectBonus;

    let base = 0;
    let speed = 0;
    let streak = 0;
    let wrong = 0;
    let firstWrong = 0;
    let wrongStreak = 0;
    if (share > 0) {
      base = Math.round(s.baseCorrect * share);
      if (rules.bonusTimer.enabled && rules.speedBonus.enabled && rules.speedBonus.maxPoints > 0) {
        const start = rules.bonusTimer.startMode === 'first_answer' ? firstAt : roundStart;
        /* Am Anfang des Fensters (Frage oder erste Antwort) der volle Bonus, am Ende und danach nichts, dazwischen nach der Kurve des verbleibenden Anteils. */
        const end = start + Math.max(FACTOR_MIN, rules.bonusTimer.seconds) * 1000;
        if (one.at < end) speed = Math.round(share * rules.speedBonus.maxPoints * grow(rules.speedBonus.growth, (end - one.at) / Math.max(1, end - start)));
      }
      if (correct) streak = streakValue(s.streakBaseBonus, streakBefore + 1, s.streakLimit, s.streakGrowth);
    }
    if (!correct) {
      const missed = 1 - share;
      wrong = Math.round(missed * s.wrongAnswerPenalty);
      firstWrong = Math.round(missed * ((s.firstWrongPenaltyMode === 'first_overall_answer' && isFirst) || (s.firstWrongPenaltyMode === 'first_wrong' && isFirstWrong) ? s.firstWrongPenalty : 0));
      wrongStreak = Math.round(missed * streakValue(s.wrongStreakBasePenalty, wrongBefore + 1, s.wrongStreakLimit, s.wrongStreakGrowth));
    }
    const total = Math.max(-500_000, Math.min(500_000, base + first + speed + streak - wrong - firstWrong - wrongStreak));
    out.set(one.participant, { total, base, first, speed, streak, wrong, firstWrong, wrongStreak, correct, ...(share > 0 && !correct ? { share } : {}) });
  }
  return out;
}

/* -- Was als Nächstes geschieht -------------------------------------------------------------- */

export type Phase = 'lobby' | 'question' | 'reveal' | 'finished';

/** Was die Regeln jetzt verlangen — der Gastgeber führt es aus. */
export type Move = 'none' | 'reveal' | 'next' | 'start_timer';

/** Nach der ersten Antwort einer Runde. */
export const onFirstAnswer = (rules: LiveRules): Move => (rules.firstAnswerAction === 'start_timer' ? (rules.actionTimer.enabled ? 'start_timer' : 'none') : rules.firstAnswerAction);

/** Wenn alle geantwortet haben. */
export const onAllAnswered = (rules: LiveRules): Move => rules.allAnsweredAction;

/** Wann die Runde von selbst endet (ms) — die Rundenuhr, oder die nach der ersten Antwort, was früher kommt. */
export function roundDeadline(rules: LiveRules, roundStart: number, firstAnswerAt: number | null): { at: number; move: Move } | null {
  const options: { at: number; move: Move }[] = [];
  if (rules.roundTimer.enabled) options.push({ at: roundStart + rules.roundTimer.seconds * 1000, move: rules.roundTimer.onExpire });
  if (rules.actionTimer.enabled && firstAnswerAt !== null && rules.firstAnswerAction === 'start_timer') options.push({ at: firstAnswerAt + rules.actionTimer.seconds * 1000, move: rules.actionTimer.onExpire });
  const live = options.filter((o) => o.move !== 'none');
  if (live.length === 0) return null;
  return live.reduce((a, b) => (b.at < a.at ? b : a));
}

/** Die Regeln in Sätzen — für den Gastgeber vor dem Start und die Teilnehmer im Warteraum. */
export function describeRules(rules: LiveRules, mode: SessionMode = 'simultaneous'): string[] {
  const R = 'cogitaData.rules.describe';
  const action = (m: string) => (m === 'next' ? t(`${R}.actionNext`) : m === 'reveal' ? t(`${R}.actionReveal`) : m === 'start_timer' ? t(`${R}.actionTimer`) : t(`${R}.actionNone`));
  const lines: string[] = [];
  if (mode === 'asynchronous') lines.push(t(`${R}.async`));
  if (rules.roundTimer.enabled) lines.push(t(`${R}.round`, { seconds: rules.roundTimer.seconds, action: action(rules.roundTimer.onExpire) }));
  lines.push(rules.actionTimer.enabled
    ? t(`${R}.firstTimed`, { action: action(rules.firstAnswerAction), seconds: rules.actionTimer.seconds })
    : t(`${R}.first`, { action: action(rules.firstAnswerAction) }));
  lines.push(t(`${R}.all`, { action: action(rules.allAnsweredAction) }));
  const plus = [
    rules.scoring.firstCorrectBonus > 0 ? t(`${R}.firstBonus`, { points: rules.scoring.firstCorrectBonus }) : '',
    rules.speedBonus.enabled && rules.bonusTimer.enabled ? t(`${R}.speedBonus`, { points: rules.speedBonus.maxPoints }) : '',
    rules.scoring.streakBaseBonus > 0 ? t(`${R}.streakBonus`, { points: rules.scoring.streakBaseBonus }) : ''
  ].join('');
  lines.push(t(`${R}.correct`, { points: rules.scoring.baseCorrect, more: plus }));
  lines.push(t(`${R}.partly`));
  if (rules.scoring.byDifficulty || rules.scoring.byWork) lines.push(t(`${R}.${rules.scoring.byDifficulty && rules.scoring.byWork ? 'weighed' : rules.scoring.byDifficulty ? 'byDifficulty' : 'byWork'}`));
  if (rules.scoring.wrongAnswerPenalty > 0 || rules.scoring.firstWrongPenalty > 0 || rules.scoring.wrongStreakBasePenalty > 0) {
    const minus = [
      rules.scoring.firstWrongPenalty > 0 ? t(`${R}.firstWrong`, { points: rules.scoring.firstWrongPenalty }) : '',
      rules.scoring.wrongStreakBasePenalty > 0 ? t(`${R}.wrongStreak`, { points: rules.scoring.wrongStreakBasePenalty }) : ''
    ].join('');
    lines.push(t(`${R}.wrong`, { points: rules.scoring.wrongAnswerPenalty, more: minus }));
  }
  lines.push(rules.nextQuestion.mode === 'timer' ? t(`${R}.nextTimer`, { seconds: rules.nextQuestion.seconds }) : t(`${R}.nextManual`));
  if (rules.sessionTimer.enabled) lines.push(t(`${R}.session`, { minutes: Math.round(rules.sessionTimer.seconds / 60) }));
  return lines;
}
