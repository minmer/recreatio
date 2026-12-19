/**
 * 2026-12-18 — THE ATTACK ON A REGION AND THE BATTLE FOR A TOWER (spec Part B5). Pure state machines; the UI shows the questions,
 * records every answer as an ordinary answer (`learner.record(card, q, { via: question.via, ms })`) and calls `answer`.
 * <code>
 *   start      the height of the rank (rank 2–4), else the learner's self-rating at first entry ("jestem tu nowy / trochę znam / znam
 *              dobrze", value ~self.<region> = 1/2/3), else "new" — as a quantile of the region's tower depths
 *   bounded    12 + 2 per nesting level below the region, at most 20 (`attackBudget`) — whatever the number of towers
 *   spread     a region with sub-regions: first ONE question per sub-region (in their order), at the start height
 *   adaptive   per sub-region an interval [held, failed] of heights: a correct answer raises the lower end and the next question there
 *              goes higher (after one confirming question on the same tower, which a held tower needs: SAMPLE_STEP × 2); a wrong
 *              answer lowers the upper end and the next question goes ONE LEVEL DOWN (a direct prerequisite of that tower); after
 *              that, the sub-region with the widest interval (most unsure) is asked
 *   timed      the contest clock (`rules.ts` LiveRules: round timer, bonus window, speed growth) × the question's `time`; an answer
 *              after the clock is wrong; a fast correct answer earns a speed bonus (0–1, `grow`) — shown, never evidence
 *   evidence   every answer goes into the model state the machine carries (`applyAnswers`, source attack: a sample of the tower)
 *   result     honest, per asked tower from the model afterwards: held (conquered) / unsure (some right or a level) / notYet;
 *              "3 z 8 utrzymane"; the prediction ("Ile wież utrzymasz?") is compared and stored with the result, never counted
 *   battle     the attack in small for ONE tower: its missing groups first, a wrong answer goes one level down (an unconquered
 *              direct prerequisite) and back up when that one is held; ends when the tower's announced questions are asked or the
 *              size is spent. Won = the tower conquered; won with every question right, its direct prerequisites are conquered
 *              by derived evidence ("a win at the top conquers the towers below"). `battleSize` tells the size before it starts
 * </code>
 */

import { DEFAULT_RULES, grow, type Growth, type LiveRules } from '../../rules';
import { roundMinutes, SECONDS_PER_QUESTION } from '../regions/rgEffort';
import { freshAt, VIA } from './evidence';
import type { Rank } from './ranks';
import { applyAnswers, childHolding, leafOf, type ModelState, type ModelWorld } from './world';

/* -- Self-rating --------------------------------------------------------------------------------------------------------------- */

export type SelfRating = 'new' | 'some' | 'good';
export const SELF_RATINGS: readonly SelfRating[] = ['new', 'some', 'good'];
export const selfRatingKey = (region: string): string => `~self.${region}`;

export function readSelfRating(values: Readonly<Record<string, number>> | undefined, region: string): SelfRating | null {
  const v = values?.[selfRatingKey(region)];
  return v === 1 ? 'new' : v === 2 ? 'some' : v === 3 ? 'good' : null;
}

/** What to store at first entry (additive, once). */
export const selfRatingWrite = (region: string, rating: SelfRating): Record<string, number> => ({ [selfRatingKey(region)]: SELF_RATINGS.indexOf(rating) + 1 });

/** Offer the self-rating: none stored yet, and nothing in the region met so far (the first entry). */
export function asksSelfRating(values: Readonly<Record<string, number>> | undefined, region: string, state: ModelState): boolean {
  const r = state.regions.get(region);
  return readSelfRating(values, region) === null && r !== undefined && r.metTowers === 0 && r.conqueredTowers === 0;
}

/* -- Clock --------------------------------------------------------------------------------------------------------------------- */

export interface AttackClock {
  /** Seconds per question of `time` 1. */
  readonly seconds: number;
  /** The speed-bonus window per question of `time` 1. */
  readonly bonusSeconds: number;
  readonly growth: Growth;
}

/** The contest clock (`LiveRules`, default the contest's own default rules). */
export const clockOfRules = (rules: LiveRules = DEFAULT_RULES): AttackClock => ({ seconds: rules.roundTimer.seconds, bonusSeconds: rules.bonusTimer.seconds, growth: rules.speedBonus.growth });

/** The speed bonus of one answer (0–1): full at once, nothing after the window. */
export function speedOf(clock: AttackClock, time: number, ms: number, correct: boolean): number {
  const w = clock.bonusSeconds * time * 1000;
  return !correct || !(w > 0) || ms >= w ? 0 : grow(clock.growth, (w - Math.max(0, ms)) / w);
}

/* -- Shapes -------------------------------------------------------------------------------------------------------------------- */

export interface AttackQuestion {
  readonly index: number;
  readonly tower: string;
  readonly group: string;
  /** The sub-region it was asked for (the region itself when it has none). */
  readonly bucket: string;
  readonly phase: 'spread' | 'adaptive' | 'confirm' | 'down' | 'battle';
  /** The clock of this question (× its `time`). */
  readonly seconds: number;
  readonly bonusSeconds: number;
  /** Record the answer with this `via`. */
  readonly via: string;
}

export interface AttackAnswer {
  /** Right or wrong, or the correctness 0–1. */
  readonly correct: boolean | number;
  readonly ms: number;
  /** When it was answered (default: the machine's clock + ms). */
  readonly at?: number;
}

export interface AttackRecord {
  readonly question: AttackQuestion;
  /** What counted (0 after the clock ran out). */
  readonly correctness: number;
  readonly ms: number;
  readonly at: number;
  readonly late: boolean;
  readonly speed: number;
}

interface Cursor { readonly lo: number; readonly hi: number }
interface TowerTally { readonly right: number; readonly wrong: number; readonly groups: readonly string[] }

export interface AttackState {
  readonly kind: 'attack' | 'battle';
  readonly id: string;
  readonly world: ModelWorld;
  readonly region: string;
  /** The battle's tower. */
  readonly target: string | null;
  readonly budget: number;
  /** The start height (0–1) and where it came from. */
  readonly start: number;
  readonly startFrom: 'rank' | 'self' | 'default';
  readonly prediction: number | null;
  readonly clock: AttackClock;
  /** The sub-regions asked first (empty: none). */
  readonly buckets: readonly string[];
  readonly cursors: Readonly<Record<string, Cursor>>;
  readonly tally: Readonly<Record<string, TowerTally>>;
  /** Battle: the towers being fought, the target at the bottom of the stack. */
  readonly stack: readonly string[];
  readonly log: readonly AttackRecord[];
  readonly current: AttackQuestion | null;
  /** The model before and with this round's answers. */
  readonly before: ModelState;
  readonly model: ModelState;
  readonly time: number;
  readonly done: boolean;
  /** 2026-12-19 (Pomiń) — the questions skipped in this round (never answers: no tally, no model change, no budget). */
  readonly skipped?: readonly AttackQuestion[];
}

/* -- Heights ------------------------------------------------------------------------------------------------------------------- */

const RANK_START: Readonly<Record<Rank, number>> = { 1: 0.25, 2: 0.45, 3: 0.7, 4: 0.9 };
const SELF_START: Readonly<Record<SelfRating, number>> = { new: 0.15, some: 0.5, good: 0.85 };

/** A tower's height in a region: the rank of its depth among the region's depths (0 lowest … 1 highest). */
function heightsOf(world: ModelWorld, region: string): Map<string, number> {
  const ids = world.regions.get(region)?.towers ?? [];
  const depths = [...new Set(ids.map((id) => world.towers.get(id)!.depth))].sort((a, b) => a - b);
  const at = new Map(depths.map((d, i) => [d, depths.length <= 1 ? 0 : i / (depths.length - 1)] as const));
  return new Map(ids.map((id) => [id, at.get(world.towers.get(id)!.depth)!] as const));
}
const HEIGHTS = new WeakMap<ModelWorld, Map<string, Map<string, number>>>();
function heightIn(world: ModelWorld, region: string): Map<string, number> {
  let byRegion = HEIGHTS.get(world);
  if (byRegion === undefined) { byRegion = new Map(); HEIGHTS.set(world, byRegion); }
  let h = byRegion.get(region);
  if (h === undefined) { h = heightsOf(world, region); byRegion.set(region, h); }
  return h;
}

const hash = (s: string): number => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };

/** Questions an attack on this region asks: 12 + 2 per nesting level below it, 12–20. */
export const attackBudget = (world: ModelWorld, region: string): number => Math.max(12, Math.min(20, 12 + 2 * (world.regions.get(region)?.below ?? 0)));

/* -- Start --------------------------------------------------------------------------------------------------------------------- */

export interface AttackInput {
  readonly id: string;
  readonly world: ModelWorld;
  /** The learner's model now. */
  readonly state: ModelState;
  readonly region: string;
  readonly now: number;
  /** The region's shown rank (`rankStep(...).rank`). */
  readonly rank?: Rank;
  /** The self-rating (`readSelfRating`). */
  readonly self?: SelfRating | null;
  readonly clock?: AttackClock;
  /** "Ile wież utrzymasz?" — may also be given later (`predict`). */
  readonly prediction?: number;
}

/** The groups a round may still ask on a tower (a battle asks only groups without fresh evidence). */
function askable(s: Pick<AttackState, 'model' | 'tally' | 'world' | 'kind'>, tower: string): string[] {
  const asked = new Set(s.tally[tower]?.groups ?? []);
  return (s.world.towers.get(tower)?.groups ?? []).filter((g) => {
    if (asked.has(g)) return false;
    if (s.kind !== 'battle') return true;
    const st = s.model.groups.get(g);
    return st === undefined || !freshAt(st, s.model.now);
  });
}

/** A tower the round may ask: not conquered (a battle's own tower: also when conquered, until its announced questions are asked), with a group left to ask. */
const open = (s: Pick<AttackState, 'model' | 'tally' | 'world' | 'kind' | 'target'>, id: string): boolean => {
  const t = s.model.towers.get(id);
  return t !== undefined && (!t.conquered || (s.kind === 'battle' && id === s.target)) && askable(s, id).length > 0;
};

export function startAttack(input: AttackInput): AttackState {
  const { world, region } = input;
  const r = world.regions.get(region);
  const fromRank = input.rank !== undefined && input.rank > 1;
  const start = fromRank ? RANK_START[input.rank!] : input.self !== undefined && input.self !== null ? SELF_START[input.self] : input.rank !== undefined ? RANK_START[input.rank] : SELF_START.new;
  const startFrom = fromRank ? 'rank' : input.self !== undefined && input.self !== null ? 'self' : 'default';
  const buckets = r === undefined || r.children.length === 0 ? [region] : r.children.slice();
  const cursors: Record<string, Cursor> = {};
  for (const b of buckets) cursors[b] = { lo: -0.01, hi: 1.01 };
  const s0: AttackState = {
    kind: 'attack', id: input.id, world, region, target: null, budget: attackBudget(world, region), start, startFrom,
    prediction: input.prediction ?? null, clock: input.clock ?? clockOfRules(), buckets: buckets.length > 1 ? buckets : [], cursors, tally: {}, stack: [],
    log: [], current: null, before: input.state, model: input.state, time: input.now, done: false
  };
  return withNext(s0);
}

/** The prediction, before the first answer. */
export const predict = (s: AttackState, towers: number): AttackState => (s.log.length > 0 ? s : { ...s, prediction: Math.max(0, Math.round(towers)) });

/** The question to show now (null: the round is over). */
export const nextQuestion = (s: AttackState): AttackQuestion | null => s.current;

/* -- Choosing ------------------------------------------------------------------------------------------------------------------ */

function groupFor(s: AttackState, tower: string): string | null {
  const gs = askable(s, tower);
  if (gs.length === 0) return null;
  const score = (g: string) => { const st = s.model.groups.get(g); return st !== undefined && freshAt(st, s.time) ? 1 : 0; };
  return gs.slice().sort((a, b) => score(a) - score(b) || hash(`${s.id}|${a}`) - hash(`${s.id}|${b}`))[0]!;
}

function question(s: AttackState, tower: string, bucket: string, phase: AttackQuestion['phase']): AttackQuestion | null {
  const group = groupFor(s, tower);
  if (group === null) return null;
  const time = s.world.groups.get(group)?.time ?? 1;
  const via = s.kind === 'battle' ? VIA.battle(s.target ?? tower, s.id) : VIA.attack(s.region, s.id);
  return { index: s.log.length + (s.skipped?.length ?? 0), tower, group, bucket, phase, seconds: s.clock.seconds * time, bonusSeconds: s.clock.bonusSeconds * time, via };
}

const bucketOf = (s: AttackState, tower: string): string => (s.buckets.length === 0 ? s.region : childHolding(s.world, s.region, tower) ?? s.region);

/**
 * The open tower of a bucket nearest the height q (ties: more effort, then the round's own order). Towers not asked yet first; in
 * a small region, when every tower was asked, the least asked ones again (with another group).
 */
function nearest(s: AttackState, bucket: string, q: number): string | null {
  const h = heightIn(s.world, s.region);
  const all = (s.world.regions.get(bucket)?.towers ?? []).filter((id) => open(s, id));
  const fewest = Math.min(...all.map((id) => s.tally[id]?.groups.length ?? 0));
  const ids = all.filter((id) => (s.tally[id]?.groups.length ?? 0) === fewest);
  let best: string | null = null, bd = Infinity;
  for (const id of ids) {
    const d = Math.abs((h.get(id) ?? 0) - q);
    const better = d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best !== null && ((s.world.towers.get(id)!.effort - s.world.towers.get(best)!.effort) || (hash(`${s.id}|${best}`) - hash(`${s.id}|${id}`))) > 0);
    if (best === null || better) { best = id; bd = d; }
  }
  return best;
}

const mid = (c: Cursor): number => Math.max(0, Math.min(1, (Math.max(0, c.lo) + Math.min(1, c.hi)) / 2));

function nextAttack(s: AttackState): AttackQuestion | null {
  const last = s.log[s.log.length - 1];
  /* Confirm: a first right answer on a tower that is not held yet asks it once more (outside the spread). */
  if (last !== undefined && last.correctness >= 0.9 && last.question.phase !== 'spread') {
    const t = last.question.tower;
    const tl = s.tally[t];
    if (tl !== undefined && tl.right === 1 && tl.wrong === 0 && open(s, t)) { const q = question(s, t, last.question.bucket, 'confirm'); if (q !== null) return q; }
  }
  /* Spread: one question per sub-region first. */
  const askedBuckets = new Set(s.log.map((r) => r.question.bucket));
  for (const b of s.buckets) {
    if (askedBuckets.has(b)) continue;
    const t = nearest(s, b, s.start);
    if (t !== null) { const q = question(s, t, b, 'spread'); if (q !== null) return q; }
  }
  /* One level down after a wrong answer: the highest open direct prerequisite inside the region. */
  if (last !== undefined && last.correctness < 0.9) {
    const h = heightIn(s.world, s.region);
    const down = (s.world.towers.get(last.question.tower)?.needs ?? []).filter((n) => h.has(n) && open(s, n) && (s.tally[n]?.groups.length ?? 0) === 0)
      .sort((a, b) => (h.get(b)! - h.get(a)!) || (hash(`${s.id}|${a}`) - hash(`${s.id}|${b}`)));
    if (down.length > 0) { const q = question(s, down[0]!, bucketOf(s, down[0]!), 'down'); if (q !== null) return q; }
  }
  /* The most unsure bucket (widest interval, then more open effort, then order), at the middle of its interval. */
  const buckets = s.buckets.length === 0 ? [s.region] : s.buckets;
  const ranked = buckets.map((b, i) => {
    const c = s.cursors[b] ?? { lo: -0.01, hi: 1.01 };
    const openEffort = (s.world.regions.get(b)?.towers ?? []).reduce((sum, id) => sum + (open(s, id) ? s.world.towers.get(id)!.effort / (1 + (s.tally[id]?.groups.length ?? 0)) : 0), 0);
    return { b, i, width: openEffort > 0 ? Math.max(0, c.hi - c.lo) : -1, openEffort, q: mid(c) };
  }).filter((x) => x.openEffort > 0).sort((a, b) => b.width - a.width || b.openEffort - a.openEffort || a.i - b.i);
  for (const x of ranked) {
    const t = nearest(s, x.b, s.log.length === 0 ? s.start : x.q);
    if (t !== null) { const q = question(s, t, x.b, 'adaptive'); if (q !== null) return q; }
  }
  return null;
}

/** The battle asks the top of its stack (the tower fought now); towers that are held or spent drop off. */
function nextBattle(s: AttackState): { readonly q: AttackQuestion | null; readonly stack: string[] } {
  const stack = s.stack.slice();
  while (stack.length > 0) {
    const focus = stack[stack.length - 1]!;
    const q = open(s, focus) ? question(s, focus, s.region, 'battle') : null;
    if (q !== null) return { q, stack };
    stack.pop();
  }
  return { q: null, stack };
}

/** One level down in a battle: the highest unconquered direct prerequisite still open. */
const downOf = (s: AttackState, tower: string, stack: readonly string[]): string | undefined =>
  (s.world.towers.get(tower)?.needs ?? []).filter((n) => !stack.includes(n) && open(s, n)).sort((a, b) => s.world.towers.get(b)!.depth - s.world.towers.get(a)!.depth || (a < b ? -1 : 1))[0];

/** Fills `current` (and `stack`, `done`) for the state as it is. */
function withNext(s: AttackState): AttackState {
  const target = s.target;
  if (s.log.length >= s.budget) return { ...s, current: null, done: true };
  if (s.kind === 'battle') {
    /* A wrong answer on the tower fought now pushes one level down; a held or spent tower drops off (back up). */
    let stack = s.stack.length === 0 && target !== null ? [target] : s.stack.slice();
    const last = s.log[s.log.length - 1];
    if (last !== undefined && last.correctness < 0.9 && stack[stack.length - 1] === last.question.tower) {
      const down = downOf(s, last.question.tower, stack);
      if (down !== undefined) stack = [...stack, down];
    }
    const next = nextBattle({ ...s, stack });
    return next.q === null ? { ...s, stack: next.stack, current: null, done: true } : { ...s, stack: next.stack, current: next.q };
  }
  const q = nextAttack(s);
  return q === null ? { ...s, current: null, done: true } : { ...s, current: q };
}

/* -- Answering ----------------------------------------------------------------------------------------------------------------- */

export function answer(s: AttackState, a: AttackAnswer): AttackState {
  const q = s.current;
  if (q === null || s.done) return s;
  const ms = Math.max(0, Number.isFinite(a.ms) ? a.ms : 0);
  const at = a.at ?? s.time + ms;
  const late = ms > q.seconds * 1000;
  const raw = typeof a.correct === 'number' ? Math.max(0, Math.min(1, a.correct)) : a.correct ? 1 : 0;
  const correctness = late ? 0 : raw;
  const right = correctness >= 0.9;
  const time = s.world.groups.get(q.group)?.time ?? 1;
  const record: AttackRecord = { question: q, correctness, ms, at, late, speed: speedOf(s.clock, time, ms, right) };
  const model = applyAnswers(s.world, s.model, [{ key: q.group, group: q.group, at, correctness, via: q.via, ms }], Math.max(s.time, at));
  const was = s.tally[q.tower] ?? { right: 0, wrong: 0, groups: [] };
  const tally = { ...s.tally, [q.tower]: { right: was.right + (right ? 1 : 0), wrong: was.wrong + (right ? 0 : 1), groups: [...was.groups, q.group] } };
  const cursors = { ...s.cursors };
  if (s.kind === 'attack') {
    const h = heightIn(s.world, s.region).get(q.tower) ?? 0;
    const c = cursors[q.bucket] ?? { lo: -0.01, hi: 1.01 };
    const held = model.towers.get(q.tower)?.conquered === true;
    /* A right answer that holds (or a first right one) raises the held end; a wrong one lowers the failed end. */
    cursors[q.bucket] = right ? (held || was.right === 0 ? { lo: Math.max(c.lo, h), hi: Math.max(c.hi, h + 1e-6) } : c) : { lo: Math.min(c.lo, h - 1e-6), hi: Math.min(c.hi, h) };
  }
  return withNext({ ...s, model, tally, cursors, log: [...s.log, record], time: at, current: null });
}

/**
 * 2026-12-19 (owner: "skip a question without any bad consequences") — „POMIŃ” in an attack or a battle: the next question, nothing
 * else. Not an answer: no tally (no shield segment breaks or holds), no model change, no cursor move, no budget used. Its group is
 * set aside for this round (so the round asks another group of the tower, or another tower; groups are finite, so it ends).
 */
export function skipQuestion(s: AttackState): AttackState {
  const q = s.current;
  if (q === null || s.done) return s;
  const was = s.tally[q.tower] ?? { right: 0, wrong: 0, groups: [] };
  const tally = { ...s.tally, [q.tower]: { ...was, groups: [...was.groups, q.group] } };
  return withNext({ ...s, tally, skipped: [...(s.skipped ?? []), q], current: null });
}

/* -- Result -------------------------------------------------------------------------------------------------------------------- */

export type Verdict = 'held' | 'unsure' | 'notYet';

export interface AttackResult {
  readonly kind: 'attack' | 'battle';
  readonly region: string;
  readonly target: string | null;
  readonly questions: number;
  readonly correct: number;
  /** Per asked tower, in the order first asked. */
  readonly towers: readonly { readonly tower: string; readonly verdict: Verdict; readonly level: number; readonly right: number; readonly wrong: number }[];
  readonly held: readonly string[];
  readonly unsure: readonly string[];
  readonly notYet: readonly string[];
  /** Towers not asked whose level rose (derived evidence below a held tower). */
  readonly below: readonly string[];
  /** "3 z 8 utrzymane": held of asked. */
  readonly summary: { readonly held: number; readonly of: number };
  /** Fewer than half held: "resztę lepiej najpierw trenować". */
  readonly tooEarly: boolean;
  /** Battle: the tower is conquered. */
  readonly won: boolean;
  readonly prediction: number | null;
  /** held − prediction (null without a prediction). */
  readonly predictionOff: number | null;
  /** Σ speed bonus (0–1 each) and how many answers earned one. */
  readonly speed: number;
  readonly fast: number;
  readonly late: number;
  /** Learner values to store with the result (`~attack.<region>…`); never read for any measure. */
  readonly write: Readonly<Record<string, number>>;
}

export const attackKeys = (region: string) => ({ at: `~attack.${region}`, held: `~attack.${region}.held`, of: `~attack.${region}.of`, guess: `~attack.${region}.guess` });

export function result(s: AttackState): AttackResult {
  const order: string[] = [];
  for (const r of s.log) if (!order.includes(r.question.tower)) order.push(r.question.tower);
  const towers = order.map((tower) => {
    const t = s.model.towers.get(tower);
    const tl = s.tally[tower] ?? { right: 0, wrong: 0, groups: [] };
    const verdict: Verdict = t?.conquered === true ? 'held' : tl.right > 0 || (t?.level ?? 0) > 0 ? 'unsure' : 'notYet';
    return { tower, verdict, level: t?.level ?? 0, right: tl.right, wrong: tl.wrong };
  });
  const held = towers.filter((x) => x.verdict === 'held').map((x) => x.tower);
  const asked = new Set(order);
  const scope = s.world.regions.get(s.region)?.towers ?? [];
  const below = scope.filter((id) => !asked.has(id) && (s.model.towers.get(id)?.level ?? 0) > (s.before.towers.get(id)?.level ?? 0));
  const won = s.target !== null && s.model.towers.get(s.target)?.conquered === true;
  const k = attackKeys(s.kind === 'battle' ? `${s.target ?? s.region}` : s.region);
  const finishedAt = s.log[s.log.length - 1]?.at ?? s.time;
  const write: Record<string, number> = { [k.at]: finishedAt, [k.held]: held.length, [k.of]: order.length, ...(s.prediction === null ? {} : { [k.guess]: s.prediction }) };
  return {
    kind: s.kind, region: s.region, target: s.target, questions: s.log.length, correct: s.log.filter((r) => r.correctness >= 0.9).length, towers,
    held, unsure: towers.filter((x) => x.verdict === 'unsure').map((x) => x.tower), notYet: towers.filter((x) => x.verdict === 'notYet').map((x) => x.tower),
    below, summary: { held: held.length, of: order.length }, tooEarly: order.length > 0 && held.length * 2 < order.length, won,
    prediction: s.prediction, predictionOff: s.prediction === null ? null : held.length - s.prediction,
    speed: s.log.reduce((sum, r) => sum + r.speed, 0), fast: s.log.filter((r) => r.speed > 0).length, late: s.log.filter((r) => r.late).length, write
  };
}

/* -- Battle -------------------------------------------------------------------------------------------------------------------- */

export interface BattleSize {
  /** Questions still missing for the tower and its unconquered foundation. */
  readonly questions: number;
  readonly minutes: number;
  /** Unconquered towers directly beneath it (could be conquered first). */
  readonly below: readonly string[];
  readonly size: 'none' | 'small' | 'medium' | 'large';
  /** The towers the battle may ask (the tower first, then its unconquered foundation by depth, highest first). */
  readonly scope: readonly string[];
}

/** The size of the battle for `tower`, shown before it starts ("duża bitwa, ok. 60 pytań · ok. 25 min · albo najpierw 2 wieże pod spodem"). */
export function battleSize(world: ModelWorld, state: ModelState, tower: string): BattleSize {
  const scope: string[] = [];
  const seen = new Set<string>();
  const walk = [tower];
  while (walk.length > 0) {
    const id = walk.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    if (id === tower || state.towers.get(id)?.conquered === false) {
      scope.push(id);
      for (const n of world.towers.get(id)?.needs ?? []) walk.push(n);
    }
  }
  const foundation = scope.slice(1).sort((a, b) => world.towers.get(b)!.depth - world.towers.get(a)!.depth || (a < b ? -1 : 1));
  let questions = 0, seconds = 0;
  for (const id of [tower, ...foundation]) {
    if (state.towers.get(id)?.conquered === true) continue;
    for (const g of world.towers.get(id)?.groups ?? []) {
      const st = state.groups.get(g);
      if (st !== undefined && freshAt(st, state.now)) continue;
      questions += 1;
      seconds += (world.groups.get(g)?.time ?? 1) * SECONDS_PER_QUESTION;
    }
  }
  const below = (world.towers.get(tower)?.needs ?? []).filter((n) => state.towers.get(n)?.conquered === false).sort();
  const size = questions === 0 ? 'none' : questions < 15 ? 'small' : questions < 40 ? 'medium' : 'large';
  return { questions, minutes: roundMinutes(seconds / 60), below, size, scope: [tower, ...foundation] };
}

export interface BattleInput {
  readonly id: string;
  readonly world: ModelWorld;
  readonly state: ModelState;
  readonly tower: string;
  readonly now: number;
  readonly clock?: AttackClock;
  readonly prediction?: number;
}

export function startBattle(input: BattleInput): AttackState {
  const { world, tower } = input;
  const size = battleSize(world, input.state, tower);
  const s0: AttackState = {
    kind: 'battle', id: input.id, world, region: leafOf(world, tower), target: tower, budget: size.questions, start: 1, startFrom: 'default',
    prediction: input.prediction ?? null, clock: input.clock ?? clockOfRules(), buckets: [], cursors: {}, tally: {}, stack: [tower],
    log: [], current: null, before: input.state, model: input.state, time: input.now, done: false
  };
  return withNext(s0);
}
