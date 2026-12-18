/**
 * 2026-12-18 — THE ONE MEASURE: EVIDENCE PER QUESTION GROUP (world model, spec Part B3). Pure: no React, no store, no texts.
 *
 * A "question group" is the unit of a card (`variants.ts` `unitOf`: its `"group"`, else the card itself). The world stores nothing
 * new about the learner: everything here is derived from the answer records that already exist (`learn.ts` `AnswerRecord`).
 * <code>
 *   source      from `AnswerRecord.via` (`sourceOf`): attack:/placement (samples), battle:/run: (a whole tower), fortress:, episode:
 *               (helper), worksheet: (lab), class: (class on the own device), a task session, a flow (explanation path) or anything
 *               else (review: revisions, live sessions, old answers without `via`)
 *   own path    an answer given on a flow whose sections lead to a tower holding this group (`pathTargets`) does NOT count — one can
 *               page back there; it only starts the review clock. Answers on OTHER towers' paths count
 *   votes       class votes and predictions never count (`isVote(via)` — the lesson session ids —, `classOnly(card)` — "use": "lesson"
 *               questions); they do not even start the clock. `podglad` (the preview memory base) is ignored
 *   evidence    the latest counting answer, if it was correct (≥ 0,9, `knowness.ts` `gradeOf`); a later counting answer that is not
 *               correct voids it (`wrongNow`). `tries`: 1 + the wrong answers to the group just before it under the same `via`
 *               (firstTry = tries 1; the level rule "one" allows 2)
 *   fresh       while the card is not due in review: until `due` (the group's own review state from all non-vote answers, own path
 *               included), but at least `freshFloor` after the evidence (default one day: a first correct answer is due after 15
 *               minutes — without the floor a tower won in a 25-minute battle would fade before the battle ends). Floor 0 = literal
 *   sample      the latest unvoided correct attack/placement answer: an attack samples towers, so it counts for the tower as a whole
 *               (`towers.ts`, SAMPLE_STEP per sampled group)
 * </code>
 * Incremental: a group's state depends only on its own answers (`groupStateOf`); `world.ts` recomputes only the groups an answer
 * changed, their towers and the regions above.
 */

import { DEFAULT_SPACING, gradeOf, stateOf, type Spacing } from '../../knowness';
import { mergeMarks } from '../../variants';

export const DAY = 86_400_000;

/** Where an answer was given. */
export type Source =
  | 'review' | 'attack' | 'placement' | 'battle' | 'run' | 'fortress' | 'helper' | 'lab' | 'class' | 'task' | 'path'
  | 'own' | 'vote' | 'ignore';

/** Sources whose correct answers are evidence. */
export const COUNTING: ReadonlySet<Source> = new Set<Source>(['review', 'attack', 'placement', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'task', 'path']);
/** Sources that move the review clock (everything but votes and the preview). */
export const CLOCK: ReadonlySet<Source> = new Set<Source>([...COUNTING, 'own']);
/** Sources that sample a tower (one correct answer stands for part of the whole tower). */
export const SAMPLING: ReadonlySet<Source> = new Set<Source>(['attack', 'placement']);

/** The `via` of answers given in the engine's own rounds (the UI records them with `learner.record(card, q, { via, ms })`). */
export const VIA = {
  attack: (region: string, id: string): string => `attack:${region}:${id}`,
  battle: (tower: string, id: string): string => `battle:${tower}:${id}`,
  fortress: (lab: string, id: string): string => `fortress:${lab}:${id}`
} as const;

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
      case 'worksheet': return 'lab';
      case 'class': return 'class';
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
}

export interface Evidence {
  readonly at: number;
  readonly correct: boolean;
  readonly firstTry: boolean;
  readonly tries: number;
  readonly source: Source;
  /** 1 for every direct answer; derived evidence (a tower's dependants) is weighed in `towers.ts` (DERIVED_WEIGHT). */
  readonly weight: number;
}

export interface GroupState {
  readonly group: string;
  /** Any answer but votes and the preview — also on the own path ("met"). */
  readonly answered: boolean;
  /** Counting answers. */
  readonly counted: number;
  /** The latest counting answer was not correct: the group counts 0, whatever else the tower has. */
  readonly wrongNow: boolean;
  /** When that wrong answer was given (0 unless `wrongNow`) — a credit given later still stands (`towers.ts` credits). */
  readonly wrongAt: number;
  /** When the group is due in review (`null`: never answered). */
  readonly due: number | null;
  /** The latest counting answer, if correct. */
  readonly evidence: Evidence | null;
  /** Until when that evidence is fresh (0: none). */
  readonly freshUntil: number;
  /** The latest unvoided correct attack / placement answer and its freshness. */
  readonly sample: { readonly tries: number; readonly at: number; readonly freshUntil: number } | null;
  readonly lastAt: number;
}

export interface EvidenceOptions {
  readonly spacing?: Spacing;
  /** Evidence stays fresh at least this long (ms); default DAY. */
  readonly freshFloor?: number;
}

export const emptyGroup = (group: string): GroupState => ({ group, answered: false, counted: 0, wrongNow: false, wrongAt: 0, due: null, evidence: null, freshUntil: 0, sample: null, lastAt: 0 });

const byTime = (a: Classified, b: Classified): number => a.at - b.at || a.correctness - b.correctness;

/** Every counting answer of a group as evidence items (oldest first). */
export function evidenceOf(list: readonly Classified[]): Evidence[] {
  const out: Evidence[] = [];
  let wrongVia: string | null = null;
  let wrongRun = 0;
  for (const a of list.filter((x) => Number.isFinite(x.at)).slice().sort(byTime)) {
    if (!COUNTING.has(a.source)) continue;
    const ok = gradeOf(a.correctness) === 'correct';
    const tries = ok ? 1 + (wrongVia === a.via ? wrongRun : 0) : 1;
    out.push({ at: a.at, correct: ok, firstTry: ok && tries === 1, tries, source: a.source, weight: 1 });
    if (ok) { wrongRun = 0; wrongVia = null; } else if (wrongVia === a.via) wrongRun += 1; else { wrongVia = a.via; wrongRun = 1; }
  }
  return out;
}

/** The state of one group from its answers (any order). */
export function groupStateOf(group: string, list: readonly Classified[], o: EvidenceOptions = {}): GroupState {
  const floor = Math.max(0, o.freshFloor ?? DAY);
  const sorted = list.filter((x) => Number.isFinite(x.at)).slice().sort(byTime);
  const clock = sorted.filter((a) => CLOCK.has(a.source));
  if (clock.length === 0) return emptyGroup(group);
  const st = stateOf(mergeMarks([clock.map((a) => ({ at: a.at, correctness: a.correctness }))]), o.spacing ?? DEFAULT_SPACING);
  const due = st === null ? null : st.at + st.interval;
  const items = evidenceOf(sorted);
  let evidence: Evidence | null = null;
  let sample: { tries: number; at: number } | null = null;
  for (const e of items) {
    if (!e.correct) { evidence = null; sample = null; continue; }
    evidence = e;
    if (SAMPLING.has(e.source)) sample = { tries: e.tries, at: e.at };
  }
  const last = items[items.length - 1];
  const fresh = (at: number) => Math.max(due ?? 0, at + floor);
  const wrongNow = last !== undefined && !last.correct;
  return {
    group, answered: true, counted: items.length, wrongNow, wrongAt: wrongNow ? last.at : 0, due, evidence,
    freshUntil: evidence === null ? 0 : fresh(evidence.at),
    sample: sample === null ? null : { ...sample, freshUntil: fresh(sample.at) },
    lastAt: clock[clock.length - 1]!.at
  };
}

/** Fresh at `t` (and, `always`, regardless of time: still unvoided). */
export const freshAt = (g: GroupState, t: number, always = false): boolean => g.evidence !== null && (always || g.freshUntil > t);
