/**
 * 2026-12-26 — THE ONE MEASURE: KNOWNESS PER QUESTION GROUP (world model). Pure: no React, no store, no texts.
 * (2026-12-18 to 2026-12-25 the measure was "fresh evidence"; what it had won is read once more in `legacy.ts`, nowhere else.)
 *
 * A "question group" is the unit of a card (`variants.ts` `unitOf`: its `"group"`, else the card itself). The world stores nothing
 * new about the learner: everything here is derived from the answer records that already exist (`learn.ts` `AnswerRecord`).
 * <code>
 *   source      from `AnswerRecord.via` (`sourceOf`): attack:/placement, battle:/run:, fortress:, episode:/talk: (helper), worksheet:
 *               (lab), class: (class on the own device), challenge: (the arena), a task session, a flow (explanation path) or anything
 *               else (review: revisions, live sessions, old answers without `via`, `repeat:` — a repetition round in the arena)
 *   own path    an answer given on a flow whose sections lead to a tower holding this group (`pathTargets`) does NOT count — one can
 *               page back there; it only records the contact and moves the review clock. Answers on OTHER towers' paths count
 *   votes       class votes and predictions never count (`isVote(via)` — the lesson session ids —, `classOnly(card)` — "use": "lesson"
 *               questions); they do not even move the clock. `podglad` (the preview memory base) is ignored
 *   two states  the review clock (`due`): from ALL answers but votes, own path included; and what counts (`trail`, `held`): the same
 *               steps (`knowness.ts` `step`, the learner's spacing) from the COUNTING answers only — right, partly right and wrong
 *   knowness    `knownessIn`: `knowness.ts` `knownessAt` of what counts; a wrong answer is 0. KNOWN from 10 % (`FORGOTTEN`), FIRM from
 *               100 % (`KNOWN`), LOW below 30 % (`LOW`). Between two answers it only sinks, so each `Held` says once when it passes
 *               100 %, 30 % and 10 % (`reachAt`: closed form, no clock runs anywhere)
 *   challenge   an answer given in the arena counts always and at once, right or wrong, whether the round is finished or broken off
 *   covered     a right answer to a question that `covers` others (`ModelWorld.covers`, transitive, without loops) is also a right
 *               answer for those: `world.ts` adds a covered record (`Classified.covered`) to each. It counts, it never moves the review
 *               clock and never takes anything away; it holds only COVER_SHARE of the time a real right answer would hold at that moment.
 *               A later real answer that is not right ends it
 *   seed        what was won without an answer of one's own (a placement credit; before 2026-12-26 also samples, derived towers and
 *               stored runs, `legacy.ts`): like a right answer with the interval the old rule had granted
 *   tries       1 + the answers just before it under the same `via` that were not right (level rule "one" allows 2); in a challenge
 *               always 1: there a wrong answer already costs a try of the round
 * </code>
 * Incremental: a group's state depends only on its own answers (`groupStateOf`); `world.ts` recomputes only the groups an answer
 * changed, their towers and the regions above.
 */

import { DEFAULT_SPACING, FORGOTTEN, gradeOf, KNOWN, knownessAt, stateOf, step, type CardState, type Spacing } from '../../knowness';
import { mergeMarks } from '../../variants';

export const DAY = 86_400_000;

/** A covered record (`covers`) holds this share of the time a real right answer would hold. */
export const COVER_SHARE = 0.5;
/** Below this every group of a tower must be for its warning (`towers.ts`). */
export const LOW = 0.3;

/** Where an answer was given. */
export type Source =
  | 'review' | 'attack' | 'placement' | 'battle' | 'run' | 'fortress' | 'helper' | 'lab' | 'class' | 'task' | 'path' | 'challenge'
  | 'own' | 'vote' | 'ignore';

/** Sources whose answers count for towers. */
export const COUNTING: ReadonlySet<Source> = new Set<Source>(['review', 'attack', 'placement', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'task', 'path', 'challenge']);
/** Sources that move the review clock (everything but votes and the preview). */
export const CLOCK: ReadonlySet<Source> = new Set<Source>([...COUNTING, 'own']);

/** A run id as it stands in a `via` and in a learner value key (no ':' or '.'). */
export const runKey = (id: string): string => id.replace(/[.:\s]/g, '-');

/** The `via` of answers given in the engine's own rounds (the UI records them with `learner.record(card, q, { via, ms })`). */
export const VIA = {
  attack: (region: string, id: string): string => `attack:${region}:${id}`,
  battle: (tower: string, id: string): string => `battle:${tower}:${id}`,
  fortress: (lab: string, id: string): string => `fortress:${lab}:${id}`,
  /** 2026-12-24 — a challenge run (the arena); 2026-12-26: its answers count always, also of a broken-off round. */
  challenge: (id: string): string => `challenge:${runKey(id)}`,
  /** 2026-12-24 — a person of a story asks before she talks (§7): ordinary answers (source `helper`). */
  talk: (story: string, id: string): string => `talk:${story}:${runKey(id)}`,
  /** 2026-12-25 — a repetition round in the arena (documentation/world-map/ARENA.md): ordinary review answers (source `review`). */
  repeat: (id: string): string => `repeat:${runKey(id)}`
} as const;

/** The run of a challenge `via` (null: not a challenge). */
export const challengeRunOf = (via: string | undefined): string | null => (via !== undefined && via.startsWith('challenge:') ? via.slice('challenge:'.length) : null);

/** An answer as stored (`AnswerRecord` fits as it is). */
export interface AnswerIn {
  /** The card key (`AnswerRecord.key`). */
  readonly key: string;
  /** ms since 1970. */
  readonly at: number;
  /** 0–1. */
  readonly correctness: number;
  readonly via?: string;
  readonly ms?: number;
  /** The group, when known (the engine's own rounds); otherwise looked up from `key`. */
  readonly group?: string;
}

export interface SourceContext {
  /** Flow id → the towers its sections lead to (`fromWorld.ts` `pathTargetsOf`). */
  readonly pathTargets: ReadonlyMap<string, ReadonlySet<string>>;
  /** A `via` that is a class vote (the ids of lesson sessions). Absent: no bare id is a vote. */
  readonly isVote?: (via: string) => boolean;
  /** A `via` that is a task session (assignment) — counts as `task`. */
  readonly isTask?: (via: string) => boolean;
  /** A card that only exists for class votes / predictions ("use": "lesson"). */
  readonly classOnly?: (card: string) => boolean;
}

/** The source of an answer for a group held by `groupTowers`. */
export function sourceOf(answer: Pick<AnswerIn, 'key' | 'via'>, groupTowers: readonly string[], ctx: SourceContext): Source {
  if (ctx.classOnly?.(answer.key) === true) return 'vote';
  const via = (answer.via ?? '').trim();
  if (via === '') return 'review';
  if (ctx.isVote?.(via) === true) return 'vote';
  if (via === 'podglad') return 'ignore';
  if (via === 'placement') return 'placement';
  const colon = via.indexOf(':');
  if (colon > 0) {
    switch (via.slice(0, colon)) {
      case 'attack': return 'attack';
      case 'battle': return 'battle';
      case 'run': return 'run';
      case 'fortress': return 'fortress';
      case 'episode': return 'helper';
      case 'talk': return 'helper';
      case 'worksheet': return 'lab';
      case 'class': return 'class';
      case 'repeat': return 'review';
      case 'challenge': return 'challenge';
      default: break;
    }
  }
  if (ctx.isTask?.(via) === true) return 'task';
  const targets = ctx.pathTargets.get(via);
  if (targets !== undefined) return groupTowers.some((t) => targets.has(t)) ? 'own' : 'path';
  return 'review';
}

/** An answer with its source (what a group keeps). */
export interface Classified {
  readonly at: number;
  readonly correctness: number;
  readonly source: Source;
  readonly via: string;
  /** 2026-12-24 — not an answer to this group: a right answer to a question that covers it (`covers`). */
  readonly covered?: boolean;
}

/** Won without an answer of one's own (see the header): from `at` on like a right answer with this interval (ms). */
export interface Seed { readonly at: number; readonly interval: number }

/**
 * WHAT A GROUP HOLDS after one of its counting answers (or a covered record, or a seed), until the next: a knowness that only sinks.
 * The better of the real answers (`real`) and of what came with other questions (`extra`) counts.
 */
export interface Held {
  /** When it began. */
  readonly at: number;
  /** The state of the counting answers (`null`: none yet). */
  readonly real: CardState | null;
  /** The tries of the latest of them (see the header); 1 without one. */
  readonly tries: number;
  /** Covered records and seeds: like a right answer at `at` with this interval. */
  readonly extra: Seed | null;
  /** Firm (≥ 100 %) before this moment, not low (≥ 30 %) before this one, known (≥ 10 %) before this one; 0: not at all. */
  readonly firmUntil: number;
  readonly lowFrom: number;
  readonly knownUntil: number;
}

export interface GroupState {
  readonly group: string;
  /** Any answer but votes and the preview — also on the own path ("met"). */
  readonly answered: boolean;
  /** Counting answers (without covered records and seeds). */
  readonly counted: number;
  /** When the group is due in review — from all answers, the own path included (`null`: never answered). */
  readonly due: number | null;
  /** What it held after each counting moment, oldest first (the towers replay it, `towers.ts`). */
  readonly trail: readonly Held[];
  /** The latest of them (`null`: nothing counted yet). */
  readonly held: Held | null;
  readonly lastAt: number;
}

export interface EvidenceOptions {
  /** The learner's spacing (`learner.spacing`); default DEFAULT_SPACING. */
  readonly spacing?: Spacing;
}

export const emptyGroup = (group: string): GroupState => ({ group, answered: false, counted: 0, due: null, trail: [], held: null, lastAt: 0 });

/** Oldest first; at the same moment a covered record before a real answer, the less right one first (`mergeMarks` keeps that one). */
const byTime = (a: Classified, b: Classified): number => a.at - b.at || (a.covered === true ? 0 : 1) - (b.covered === true ? 0 : 1) || a.correctness - b.correctness;

/**
 * WHEN A STATE FALLS BELOW `k` — `knownessAt` solved for the time: q · √(10 / (1 + 9 · t / interval)) = k. 0: never that high (or a
 * wrong answer). A right answer passes 100 % after 1 interval, 30 % after 12.2, 10 % after 111.
 */
export function reachAt(s: Pick<CardState, 'at' | 'interval' | 'q'> | null, k: number): number {
  if (s === null || gradeOf(s.q) === 'wrong') return 0;
  const x = (10 * s.q * s.q) / (k * k) - 1;
  return x <= 0 ? 0 : s.at + (Math.max(1, s.interval) * x) / 9;
}

const right = (at: number) => ({ at, correctness: 1 });
/** A seed as a state (`knownessAt`, `reachAt`). */
const seedState = (s: Seed): CardState => ({ at: s.at, interval: s.interval, elapsed: 0, best: 0, q: 1, lapsed: false, answers: 0, right: true });

function heldOf(at: number, real: CardState | null, tries: number, extra: Seed | null): Held {
  const x = extra === null ? null : seedState(extra);
  const until = (k: number) => Math.max(reachAt(real, k), reachAt(x, k));
  return { at, real, tries, extra, firmUntil: until(KNOWN), lowFrom: until(LOW), knownUntil: until(FORGOTTEN) };
}

/** The knowness of what a group holds at `t` (0 … 3.16; a wrong answer: 0). */
export function knownessIn(h: Held | null | undefined, t: number): number {
  if (h === null || h === undefined) return 0;
  const real = h.real === null || gradeOf(h.real.q) === 'wrong' ? 0 : knownessAt(h.real, t);
  return h.extra === null ? real : Math.max(real, knownessAt(seedState(h.extra), t));
}

/** The state of one group from its answers (any order) and what was won for it without an answer (`seeds`). */
export function groupStateOf(group: string, list: readonly Classified[], o: EvidenceOptions = {}, seeds: readonly Seed[] = []): GroupState {
  const sp = o.spacing ?? DEFAULT_SPACING;
  const sorted = list.filter((x) => Number.isFinite(x.at)).slice().sort(byTime);
  const clock = sorted.filter((a) => CLOCK.has(a.source) && a.covered !== true);
  const st = clock.length === 0 ? null : stateOf(mergeMarks([clock.map((a) => ({ at: a.at, correctness: a.correctness }))]), sp);
  const trail: Held[] = [];
  let real: CardState | null = null;
  let tries = 1;
  let wrongVia: string | null = null;
  let wrongRun = 0;
  /* The covered records alone, as if each were a right answer (its interval grows with them). */
  let covers: CardState | null = null;
  let extra: Seed | null = null;
  let counted = 0;
  let last = 0;
  const put = (at: number) => { const h = heldOf(at, real, tries, extra); if (trail.length > 0 && trail[trail.length - 1]!.at === at) trail[trail.length - 1] = h; else trail.push(h); };
  const sow = (s: Seed) => { extra = { at: s.at, interval: Math.max(s.interval, (extra as Seed | null)?.interval ?? 0) }; };
  const seedsLeft = seeds.slice().sort((a, b) => a.at - b.at || a.interval - b.interval);
  let si = 0;
  const sowUntil = (t: number) => { while (si < seedsLeft.length && seedsLeft[si]!.at <= t) { const s = seedsLeft[si]!; si += 1; sow(s); put(s.at); } };
  for (const a of sorted) {
    if (!COUNTING.has(a.source)) continue;
    /* A seed of the same moment comes first: a real answer then is the later word. */
    sowUntil(a.at);
    if (a.covered === true) {
      covers = step(covers, right(a.at), sp);
      const own: number = real === null ? 0 : step(real, right(a.at), sp).interval;
      sow({ at: a.at, interval: COVER_SHARE * Math.max(covers.interval, own) });
    } else {
      counted += 1;
      last = a.at;
      /* Two real answers of one moment are one: the less right one (as `mergeMarks`). */
      if (real !== null && real.at === a.at) continue;
      real = step(real, { at: a.at, correctness: a.correctness }, sp);
      if (gradeOf(a.correctness) === 'correct') {
        tries = a.source === 'challenge' ? 1 : 1 + (wrongVia === a.via ? wrongRun : 0);
        wrongVia = null; wrongRun = 0;
      } else {
        wrongRun = wrongVia === a.via ? wrongRun + 1 : 1; wrongVia = a.via;
        tries = 1 + wrongRun;
        covers = null; extra = null;
      }
    }
    put(a.at);
  }
  sowUntil(Infinity);
  if (clock.length === 0 && trail.length === 0) return emptyGroup(group);
  return {
    group, answered: clock.length > 0, counted, due: st === null ? null : st.at + st.interval, trail, held: trail[trail.length - 1] ?? null,
    lastAt: Math.max(clock.length === 0 ? 0 : clock[clock.length - 1]!.at, last)
  };
}

/** KNOWN AT `t`: 10 % or more — the one rule for the dots of the arena, the people of the stories and the towers. */
export const knownAt = (g: GroupState | undefined, t: number): boolean => g !== undefined && g.held !== null && g.held.knownUntil > t;
