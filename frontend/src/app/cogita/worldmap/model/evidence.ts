/**
 * 2026-12-18 — THE ONE MEASURE: EVIDENCE PER QUESTION GROUP (world model, spec Part B3). Pure: no React, no store, no texts.
 *
 * A "question group" is the unit of a card (`variants.ts` `unitOf`: its `"group"`, else the card itself). The world stores nothing
 * new about the learner: everything here is derived from the answer records that already exist (`learn.ts` `AnswerRecord`).
 * <code>
 *   source      from `AnswerRecord.via` (`sourceOf`): attack:/placement (samples), battle:/run: (a whole tower), fortress:, episode:
 *               (helper), worksheet: (lab), class: (class on the own device), a task session, a flow (explanation path) or anything
 *               else (review: revisions, live sessions, old answers without `via`, 2026-12-25 `repeat:` — a repetition round in the arena)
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
 *   sample      LEGACY ONLY (2026-12-24, guardians order §5): the latest unvoided correct attack/placement answer given before the
 *               learner's cut-over (`legacyUntil`) — an old attack sampled towers, so it still counts for the tower as a whole
 *               (`towers.ts`, SAMPLE_STEP per sampled group). New answers never sample
 *   legacy      the latest unvoided correct counting answer given before the cut-over: what derived evidence (`towers.ts`) still reads,
 *               so towers won by derivation under the old rules stay won; new answers never derive
 *   challenge   2026-12-24 (guardians order §5) — `challenge:<run>`: an answer of a challenge run counts (source `challenge`) only for a
 *               group of a tower whose guardian gave way in that run, and only up to that moment (`ctx.challengeWon`, the learner values
 *               `~gave.<run>.<tower>`); otherwise it is a `trial`: it moves the review clock and people know it (`knownUntil`), but
 *               it is no evidence — half-finished work does not count for a tower. Its tries are always 1: in a challenge a wrong
 *               answer already costs an extra light
 *   covered     2026-12-24 — a right answer to a question that `covers` others (`ModelWorld.covers`, transitive, without loops) is
 *               also a right answer for those: `world.ts` adds a covered record (`Classified.covered`) to each. It counts as evidence
 *               (and as known), never moves the review clock, never voids anything, and is fresh only COVER_SHARE of the floor — so a
 *               covered question comes up for review earlier than one really answered. At the same moment a real answer wins
 *   known       `knownUntil`: until when the latest right answer of any counting source, a trial or a covered record stays fresh
 *               (0: none, or the latest of them was wrong) — what a person of a story reads (`person.ts`)
 * </code>
 * Incremental: a group's state depends only on its own answers (`groupStateOf`); `world.ts` recomputes only the groups an answer
 * changed, their towers and the regions above.
 */

import { DEFAULT_SPACING, gradeOf, stateOf, type Spacing } from '../../knowness';
import { mergeMarks } from '../../variants';

export const DAY = 86_400_000;

/** A covered record (`covers`) stays fresh this share of the fresh floor (a real answer: the whole floor at least). */
export const COVER_SHARE = 0.5;

/** Where an answer was given. */
export type Source =
  | 'review' | 'attack' | 'placement' | 'battle' | 'run' | 'fortress' | 'helper' | 'lab' | 'class' | 'task' | 'path' | 'challenge'
  | 'trial' | 'own' | 'vote' | 'ignore';

/** Sources whose correct answers are evidence. */
export const COUNTING: ReadonlySet<Source> = new Set<Source>(['review', 'attack', 'placement', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'task', 'path', 'challenge']);
/** Sources that move the review clock (everything but votes and the preview). */
export const CLOCK: ReadonlySet<Source> = new Set<Source>([...COUNTING, 'own', 'trial']);
/** Sources whose right answers people of a stories know (`knownUntil`): counting ones and the trials of a challenge. */
export const KNOWING: ReadonlySet<Source> = new Set<Source>([...COUNTING, 'trial']);
/** Sources that sampled a tower under the old rules (one correct answer stood for part of the whole tower) — legacy only. */
export const SAMPLING: ReadonlySet<Source> = new Set<Source>(['attack', 'placement']);

/** A run id as it stands in a `via` and in a learner value key (no ':' or '.'). */
export const runKey = (id: string): string => id.replace(/[.:\s]/g, '-');

/** The `via` of answers given in the engine's own rounds (the UI records them with `learner.record(card, q, { via, ms })`). */
export const VIA = {
  attack: (region: string, id: string): string => `attack:${region}:${id}`,
  battle: (tower: string, id: string): string => `battle:${tower}:${id}`,
  fortress: (lab: string, id: string): string => `fortress:${lab}:${id}`,
  /** 2026-12-24 — a challenge run (guardians order §5): counts only for the towers whose guardian gave way in it. */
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
  /**
   * 2026-12-24 — did challenge run `run` win one of `towers` (its guardian gave way) at or after `at`? Absent: never (every
   * challenge answer is a trial). `world.ts` builds it from `ModelOptions.gave`.
   */
  readonly challengeWon?: (run: string, towers: readonly string[], at: number) => boolean;
}

/** The source of an answer for a group held by `groupTowers`. */
export function sourceOf(answer: Pick<AnswerIn, 'key' | 'via'> & { readonly at?: number }, groupTowers: readonly string[], ctx: SourceContext): Source {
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
      case 'challenge': return ctx.challengeWon?.(via.slice(colon + 1), groupTowers, answer.at ?? Infinity) === true ? 'challenge' : 'trial';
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

export interface Evidence {
  readonly at: number;
  readonly correct: boolean;
  readonly firstTry: boolean;
  readonly tries: number;
  readonly source: Source;
  /** 1 for every direct answer; derived evidence (a tower's dependants) is weighed in `towers.ts` (DERIVED_WEIGHT). */
  readonly weight: number;
  /** 2026-12-24 — a covered record (a right answer to a question covering this one). */
  readonly covered?: boolean;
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
  /** The latest unvoided correct attack / placement answer given before the cut-over (`legacyUntil`) and its freshness — legacy only. */
  readonly sample: { readonly tries: number; readonly at: number; readonly freshUntil: number } | null;
  /**
   * 2026-12-24 — the latest unvoided correct counting answer given before the cut-over (`legacyUntil`) and its freshness: what derived
   * evidence still reads (`towers.ts`), so a tower won by derivation under the old rules stays won. Null for every new answer.
   */
  readonly legacy: { readonly tries: number; readonly at: number; readonly freshUntil: number } | null;
  /** 2026-12-24 — until when the group is known (the latest right counting, trial or covered answer, fresh); 0: not known. */
  readonly knownUntil: number;
  readonly lastAt: number;
}

export interface EvidenceOptions {
  readonly spacing?: Spacing;
  /** Evidence stays fresh at least this long (ms); default DAY. */
  readonly freshFloor?: number;
  /**
   * 2026-12-24 (guardians order §5) — THE CUT-OVER: answers given before this moment keep the old rules — sampling (SAMPLE_STEP)
   * and derived evidence still count from them, so every tower won before stays won; answers from then on never sample and never
   * derive. Default 0: every answer is new. The map passes the learner's own moment (`RULES_SINCE_KEY`, written once).
   */
  readonly legacyUntil?: number;
}

export const emptyGroup = (group: string): GroupState => ({ group, answered: false, counted: 0, wrongNow: false, wrongAt: 0, due: null, evidence: null, freshUntil: 0, sample: null, legacy: null, knownUntil: 0, lastAt: 0 });

/** Oldest first; at the same moment a covered record before a real answer (the real one is the latest: it wins). */
const byTime = (a: Classified, b: Classified): number => a.at - b.at || (a.covered === true ? 0 : 1) - (b.covered === true ? 0 : 1) || a.correctness - b.correctness;

/** Every counting answer of a group as evidence items (oldest first). */
export function evidenceOf(list: readonly Classified[]): Evidence[] {
  const out: Evidence[] = [];
  let wrongVia: string | null = null;
  let wrongRun = 0;
  for (const a of list.filter((x) => Number.isFinite(x.at)).slice().sort(byTime)) {
    if (!COUNTING.has(a.source)) continue;
    const ok = gradeOf(a.correctness) === 'correct';
    if (a.covered === true) {
      /* A covered record: always right, one try, outside the tries of the real answers. */
      if (ok) out.push({ at: a.at, correct: true, firstTry: true, tries: 1, source: a.source, weight: 1, covered: true });
      continue;
    }
    /* In a challenge a wrong answer costs a light, never a try (the guardian gave way only when nothing was missing). */
    const tries = ok ? (a.source === 'challenge' ? 1 : 1 + (wrongVia === a.via ? wrongRun : 0)) : 1;
    out.push({ at: a.at, correct: ok, firstTry: ok && tries === 1, tries, source: a.source, weight: 1 });
    if (ok) { wrongRun = 0; wrongVia = null; } else if (wrongVia === a.via) wrongRun += 1; else { wrongVia = a.via; wrongRun = 1; }
  }
  return out;
}

/** The state of one group from its answers (any order). */
export function groupStateOf(group: string, list: readonly Classified[], o: EvidenceOptions = {}): GroupState {
  const floor = Math.max(0, o.freshFloor ?? DAY);
  const cut = o.legacyUntil ?? 0;
  const sorted = list.filter((x) => Number.isFinite(x.at)).slice().sort(byTime);
  const clock = sorted.filter((a) => CLOCK.has(a.source) && a.covered !== true);
  const items = evidenceOf(sorted);
  const knowing = sorted.filter((a) => KNOWING.has(a.source));
  if (clock.length === 0 && items.length === 0 && knowing.length === 0) return emptyGroup(group);
  const st = clock.length === 0 ? null : stateOf(mergeMarks([clock.map((a) => ({ at: a.at, correctness: a.correctness }))]), o.spacing ?? DEFAULT_SPACING);
  const due = st === null ? null : st.at + st.interval;
  let evidence: Evidence | null = null;
  let sample: { tries: number; at: number } | null = null;
  let legacy: { tries: number; at: number } | null = null;
  for (const e of items) {
    if (!e.correct) { evidence = null; sample = null; legacy = null; continue; }
    evidence = e;
    if (e.at < cut && e.covered !== true) {
      legacy = { tries: e.tries, at: e.at };
      if (SAMPLING.has(e.source)) sample = { tries: e.tries, at: e.at };
    }
  }
  const last = items[items.length - 1];
  const fresh = (at: number, covered = false) => Math.max(due ?? 0, at + (covered ? COVER_SHARE * floor : floor));
  const wrongNow = last !== undefined && !last.correct;
  /* Known: the latest right answer of a counting source, a trial or a covered record — unless a later one of them was wrong. */
  let knownAt: Classified | null = null;
  for (const a of knowing) knownAt = a.covered === true || gradeOf(a.correctness) === 'correct' ? a : null;
  const lastAt = Math.max(clock.length === 0 ? 0 : clock[clock.length - 1]!.at, last === undefined ? 0 : last.at);
  return {
    group, answered: clock.length > 0, counted: items.length, wrongNow, wrongAt: wrongNow ? last.at : 0, due, evidence,
    freshUntil: evidence === null ? 0 : fresh(evidence.at, evidence.covered === true),
    sample: sample === null ? null : { ...sample, freshUntil: fresh(sample.at) },
    legacy: legacy === null ? null : { ...legacy, freshUntil: fresh(legacy.at) },
    knownUntil: knownAt === null ? 0 : fresh(knownAt.at, knownAt.covered === true),
    lastAt
  };
}

/** Known at `t` (the person's measure: any fresh right answer, also a trial or a covered one). */
export const knownAt = (g: GroupState | undefined, t: number): boolean => g !== undefined && g.knownUntil > t;

/** Fresh at `t` (and, `always`, regardless of time: still unvoided). */
export const freshAt = (g: GroupState, t: number, always = false): boolean => g.evidence !== null && (always || g.freshUntil > t);
