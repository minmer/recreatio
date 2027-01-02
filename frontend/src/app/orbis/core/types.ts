/**
 * ORBIS — THE TERMS OF THE CORE (documentation/orbis/ARCHITECTURE.md; the rules: ORBIS-ORDER.md section 4).
 *
 * Everything in `orbis/core/` is pure: no React, no browser, no store, no clock of its own (`now` is always passed in),
 * no randomness of its own (a `Random` is passed in). Checked by `scripts/app-orbis-*-check.mjs`.
 *
 * All times are milliseconds since 1970, all shares and knownesses run from 0 to 1 (1 = 100 percent).
 */

/* -- Who is who ------------------------------------------------------------------------------------------ */

/**
 * A layer is one collection of kind `orbis`. A world is what one opens: its own layer and every layer beneath it
 * (order section 5). `LayerId` is the id of the collection.
 */
export type LayerId = string;

/**
 * Lasting ids. A tower gets a number that is never used again in its layer; a group or a question gets a number that is
 * never used again in its tower and layer. The author sees and writes only names; the import translates (`names` in the
 * package). An id stays when a name changes, so an answer always finds its question.
 *
 *   tower     `<layer>:<n>`             the tower n of that layer
 *   group     `<tower>#<layer>:<n>`     short form `<tower>#<n>` when the group comes from the tower's own layer
 *   question  `<tower>?<layer>:<n>`     short form `<tower>?<n>` when the question comes from the tower's own layer
 *
 * The long forms exist because an upper layer may add groups and questions to a tower of the base. Build and read ids
 * only with the functions of `ids.ts`.
 */
export type TowerId = string;
export type GroupId = string;
export type QuestionId = string;
export type RegionId = string;

/* -- What an author makes -------------------------------------------------------------------------------- */

export interface Region {
  readonly id: RegionId;
  /** The region above it; `null`: the world itself, the topmost region. */
  readonly parent: RegionId | null;
}

/** One way into a tower: all of `needs` have to be won (level 1 or more) before. Core slides exist once, outside. */
export interface Entrance {
  readonly id: string;
  readonly needs: readonly TowerId[];
}

/** What the core knows of a tower. Slides, bridges and words are not its business. */
export interface Tower {
  readonly id: TowerId;
  readonly region: RegionId;
  /** At least one; an entrance without needs is a tower on the ground. */
  readonly entrances: readonly Entrance[];
  /** The groups in the author's order, those added by upper layers after them. Never empty in a valid world. */
  readonly groups: readonly GroupId[];
}

/** Knowledge a question needs on the side. A wrong answer takes only this contribution away. */
export interface Cover {
  readonly group: GroupId;
  /** How much of the group's knowledge the question needs on the side: above 0, at most 1. */
  readonly share: number;
}

/**
 * A known mistake. `answer` is what `answerKey` of the question gives for this wrong answer; `loss` says how much each
 * direct group loses, 0 to 1. A direct group that is not named loses nothing. The values need not add up to 1.
 */
export interface Mistake {
  readonly answer: string;
  readonly loss: Readonly<Record<GroupId, number>>;
}

export interface Question {
  readonly id: QuestionId;
  /** The groups whose content it tests: at least one, also in several towers. Its wrong answer lowers them. */
  readonly direct: readonly GroupId[];
  /** Written by the author; finished lists across several levels are `Reach`. */
  readonly covers: readonly Cover[];
  readonly mistakes: readonly Mistake[];
}

/**
 * The finished list of a question: every group it covers across all levels with its final share (`covers.ts`). Computed at
 * import for everybody and stored with the question. Direct groups never stand in it.
 */
export type Reach = readonly Cover[];

/* -- What a learner does --------------------------------------------------------------------------------- */

/** Where an answer was given. `tower`/`region` say which one, so that a tower's own learning path can be left out. */
export type Way = 'path' | 'tower' | 'arena' | 'repeat' | 'tree';
export interface Place {
  readonly way: Way;
  /** `path`, `tower`, `tree`: the tower; `arena`: the region; `repeat`: nothing. */
  readonly at?: TowerId | RegionId;
  /** `path`, asked by a story; `at` is the tower of the question: it counts for what is known, but does not win this tower in that moment. */
  readonly story?: string;
}

/** One answer, stored once, with the question. Everything else is computed from these and from the wins. */
export interface Answer {
  /** Given once, on the device, when the answer is given: merging devices is the union by it. */
  readonly id: string;
  readonly question: QuestionId;
  readonly at: number;
  /** How right the question itself says it was, 0 to 1 (partial answers included). */
  readonly right: number;
  /** What was answered, as `answerKey` gives it; only wrong or partly right answers need it (mistake tables). */
  readonly key?: string;
  readonly place: Place;
}

/**
 * −1 fallen · 0 never conquered · 1 "You can go on" · 2 "You know this tower" · 3 "You are a specialist" (with a star).
 */
export type Level = -1 | 0 | 1 | 2 | 3;
export type WinLevel = 1 | 2 | 3;

/** A win is an entry of its own: a later computation never takes a tower away (order 4.4). */
export interface Win {
  readonly tower: TowerId;
  readonly at: number;
  readonly level: WinLevel;
  readonly by: 'arena' | 'moment';
  /**
   * Until when the tower stood without any further answer, as computed at the moment of the win. Counts until the first
   * answer after the win that lowers one of its groups; from then on only the computation does.
   */
  readonly holds: number;
  /** It rests on knowledge carried over from an earlier world: it counts only as long as such knowledge does (DECISIONS D85). */
  readonly carried?: true;
  /** Won over a part of the tower, because no more of it was chosen (`filters.ts`): the groups that counted. Left out: the whole tower. */
  readonly of?: readonly GroupId[];
}

/* -- What an earlier world left (DECISIONS D85) ----------------------------------------------------------- */

/**
 * WHAT A GROUP HELD THERE when it was taken along, as a starting state. A group has up to two: what its own answers left (`real`), and
 * what it was given without an answer to it, by a harder question for instance (no `real`): then like a right answer at `at`.
 */
export interface Seed {
  /** The same one is never counted twice. */
  readonly id: string;
  /** The real moment there, not the one of taking it along. */
  readonly at: number;
  readonly interval: number;
  /** When it was taken along. */
  readonly taken: number;
  readonly real?: {
    /** The best interval before the last mistake, how right the last answer was, no right one since the last mistake: as `CardState`. */
    readonly best: number;
    readonly q: number;
    readonly lapsed: boolean;
    /** The last answer that was not right; `null`: none. */
    readonly wrong: number | null;
  };
}

/** How a tower stood there when it was taken along: −1 conquered once and fallen. An event in its life like a win. */
export interface Carried {
  readonly tower: TowerId;
  /** When it was taken along. */
  readonly at: number;
  readonly level: -1 | WinLevel;
  readonly by: 'carried';
  /** When it would have fallen there; `Infinity`: it could not, until one of its groups is known. */
  readonly holds: number;
}

/* -- What is computed ------------------------------------------------------------------------------------ */

/**
 * One curve: flat first, then falling: `min(height, scale / √(now − start))`; 0 when height is 0.
 * `start` lies before the answer it comes from.
 */
export interface Curve {
  readonly height: number;
  readonly scale: number;
  readonly start: number;
}

/**
 * The last moment at which a group stands at 100, 30 and 10 percent, seen from the last answer that touched it. So the
 * dates depend on the answers alone and never on when they are computed; a date may have passed. `null`: it stood below
 * already at that answer (or was never known).
 */
export interface Dates {
  readonly due: number | null;
  readonly warn: number | null;
  readonly gone: number | null;
}

/** What is stored for a group: nine numbers and three dates. The dates are exact, the curves only serve the display. */
export interface GroupState extends Dates {
  readonly own: Curve;
  readonly quick: Curve;
  readonly slow: Curve;
  /** What an earlier world had given it without an answer: the better of this and of the sum of the three counts. Left out: nothing. */
  readonly past?: readonly Curve[];
}

/**
 * What is stored for a tower and shown on the map (order 4.7: a value and three dates). `level` is the one after the last
 * answer or win; what holds now says `levelNow` (`wins.ts`): past `fall` a tower that stood is fallen.
 */
export interface TowerState {
  readonly level: Level;
  /** The earliest `due` of its groups; a group that has been asked and is below 100 counts from its last answer. */
  readonly repeat: number | null;
  /** The latest `warn` of its groups. */
  readonly warn: number | null;
  /** The latest `gone` of its groups, or the end of a win that still holds; only while the tower stands. */
  readonly fall: number | null;
}

/** 0 ≤ next() < 1. */
export interface Random { next(): number }

/* -- The rules as numbers, in one place ------------------------------------------------------------------- */

/** From here on it is secure; below it is due for repetition. */
export const SECURE = 1;
export const WARN = 0.3;
export const GONE = 0.1;
/** Sums of shares such as three times one third are meant to be 1. */
export const EPS = 1e-9;
/** Shares of the groups for level 1 and level 2; level 3 needs all of them. */
export const LEVEL_1 = 0.7;
export const LEVEL_2 = 0.9;
/** An unknown mistake costs every direct group `min(1, 2 / number of direct groups)`. */
export const UNKNOWN_LOSS = 2;

/** How many of `n` groups are at least `share` of them: 70 percent of 6 are 5. */
export const atLeast = (share: number, n: number): number => Math.min(n, Math.max(1, Math.ceil(share * n - EPS)));
