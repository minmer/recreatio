/**
 * 2026-12-26 — A TOWER FROM KNOWNESS (owner, night order part 2: "knowness is the one measure for winning and keeping towers"). Pure.
 *
 * A tower is a small state machine over the moments of its counting answers (`evidence.ts` GroupState.trail). Nothing of it is stored:
 * the same answers always give the same tower. Between two answers knowness only sinks, so a tower can be won only at an answer.
 * <code>
 *   known      a question group with a knowness of 10 % or more at that moment
 *   level      the world's rules (`rules.ts`; recommended: level 1 from 75 % of the groups known at once, level 2 from 90 %). "attempts"
 *              counts only above the winning level: enough groups known at once win, whatever it took. Every group known at once: every
 *              level. It rises at an answer and stays until the tower falls
 *   won        level ≥ the world's winning level (`ModelWorld.win`: from this level on the next towers open, `openAt`). So "won", "the
 *              ways go on" and "his Guardian holds the banner" are one thing. It happens by itself, wherever the answer was given
 *   mark       a Guardian who gave way in the arena (`~gave.<run>.<tower>`): his dots stay green until the round ends, however long it
 *              takes — at that moment the tower is won with every level, also when some groups sank below 10 % meanwhile
 *   marks      2026-12-26 — nobody loses a won tower because something else changed: the host stores that a tower was won
 *              (`~gave.w<level>.<tower>`, `marks.ts`). From that moment it is won here, too, whatever the answers say about it today (a
 *              question added, removed, moved or suspended, other levels, a late wrong answer of another device), and falls like any other.
 *              Was none of its present questions known then (they came later), nothing of them can be forgotten: it stays won until one
 *              of them has been known. When the host saw it fall (`~gave.f`), its older marks win nothing any more; when the spacing
 *              changed (`~gave.k<level>-…`), what was won until then holds at least a day
 *   warns      won, and every group is below 30 %, or it would fall within 24 hours
 *   falls      only when EVERY group is below 10 % (one known group holds the tower). Then it is `fallen` until it is won again
 *   circle     its groups now: firm (≥ 100 %), due (10 – 100 %), unknown (< 10 %)
 *   start      the day of the change (`legacy.ts`): the machine starts at the learner's moment with what the old rules had won; such a
 *              tower falls at the earliest 24 hours after it, and warns until then
 *   nextAt     the next moment at which anything of this changes without an answer (`world.ts` advance recomputes the tower then)
 * </code>
 */

import { FORGOTTEN, KNOWN } from '../../knowness';
import { DAY, knownessIn, reachAt, type GroupState, type Held } from './evidence';
import { fitsAttempts, type LevelRuleIn } from './rules';

/** So long before it falls a tower warns at the latest. */
export const WARN_BEFORE = DAY;

/** The day of the change: from `at` on the machine runs; `level` is what the old rules had won before (0: nothing). */
export interface TowerStart { readonly at: number; readonly level: number }

/**
 * A STORED MOMENT OF A TOWER (`~gave.<run>.<tower>`), by its run: 'gave' — his Guardian gave way in the arena (every level); 'won' — the host
 * saw it won (`w<level>`); 'kept' — held when the spacing changed (`k<level>-…`); 'fell' — the host saw it fallen (`f`).
 */
export interface TowerMark { readonly at: number; readonly kind: 'gave' | 'won' | 'kept' | 'fell'; readonly level: number }

const OWN_RUN = /^(?:([wk])(\d)|f)(?:-[0-9a-z]+)?$/;
export function markOf(run: string, at: number): TowerMark {
  const m = OWN_RUN.exec(run);
  if (m === null) return { at, kind: 'gave', level: Infinity };
  return { at, kind: m[1] === 'w' ? 'won' : m[1] === 'k' ? 'kept' : 'fell', level: Number(m[2] ?? 0) };
}

/** What a tower's computation reads. */
export interface TowerInput {
  readonly groups: readonly GroupState[];
  readonly start?: TowerStart;
  /** Oldest first. */
  readonly marks?: readonly TowerMark[];
}

export type TowerPhase = 'never' | 'won' | 'fallen';
/** The knowledge circle: how many question groups are firm (≥ 100 %), due (10 – 100 %) and unknown (< 10 %) — their sum is `groups`. */
export interface TowerCircle { readonly firm: number; readonly due: number; readonly unknown: number }

export interface TowerState {
  readonly id: string;
  /** Never won · won (held now) · won once and fallen. */
  readonly phase: TowerPhase;
  /** phase 'won': his Guardian holds the banner, the next towers open. */
  readonly conquered: boolean;
  /** phase 'fallen'. */
  readonly faded: boolean;
  /** The level reached and held (0 … levels). */
  readonly level: number;
  /** How many levels the world has; `win`: from which on the tower is won. */
  readonly levels: number;
  readonly win: number;
  readonly groups: number;
  /** Groups known now (≥ 10 %: firm + due). */
  readonly known: number;
  readonly circle: TowerCircle;
  /** known / groups (0–1; without groups 1). */
  readonly share: number;
  /** Any group answered (also on the own path), or seen elsewhere — "odkryte". */
  readonly met: boolean;
  /** It warns now (won, and it will fall when nothing is repeated). */
  readonly warns: boolean;
  /** Without another answer: when it begins to warn, and when it falls (`null`: not won, or it cannot fall — without questions, or held
   *  by its mark, because none of its present questions was ever known; that one warns). */
  readonly warnsAt: number | null;
  readonly fallsAt: number | null;
  /** When it was won last (the day of the change for what was won before); `null`: never, or a tower without questions. */
  readonly wonAt: number | null;
  readonly nextAt: number;
  /** What each group holds (same order as the tower's groups) — `toneOf` reads the knowness of any moment from it. */
  readonly held: readonly (Held | null)[];
  /** The share of known groups its win needs (0–1). */
  readonly needs: number;
}

/** The tries a rule reads: what came with another question (or a seed) never cost one. */
const triesOf = (h: Held, t: number): number => (h.extra !== null && reachAt({ ...h.extra, q: 1 }, FORGOTTEN) > t ? 1 : h.tries);

/** The level that `held` gives at `t` by the rules (see the header); up to `win` only how many are known counts. */
export function levelAt(held: readonly (Held | null)[], rules: readonly LevelRuleIn[], win: number, t: number): number {
  const n = held.length;
  const known = held.filter((h): h is Held => h !== null && h.knownUntil > t);
  if (known.length === n) return rules.length;
  let level = 0;
  for (const r of rules) {
    const fit = level < win || r.attempts === 'any' ? known.length : known.filter((h) => fitsAttempts(triesOf(h, t), r.attempts)).length;
    if (fit * 100 < r.pct * n - 1e-9) break;
    level += 1;
  }
  return level;
}

/** The share of known groups the win needs: the highest pct up to the winning level. */
export const shareOfWin = (rules: readonly LevelRuleIn[], win: number): number => Math.max(0.01, Math.max(0, ...rules.slice(0, win).map((r) => r.pct)) / 100);

/** The whole state of a tower at `now`. `seen`: also met elsewhere (`ModelOptions.seen`). */
export function towerStateOf(id: string, input: TowerInput, rules: readonly LevelRuleIn[], win: number, now: number, seen = false): TowerState {
  const { groups } = input;
  const n = groups.length;
  const levels = rules.length;
  const needs = shareOfWin(rules, win);
  if (n === 0) {
    return { id, phase: 'won', conquered: true, faded: false, level: levels, levels, win, groups: 0, known: 0, circle: { firm: 0, due: 0, unknown: 0 }, share: 1, met: true, warns: false, warnsAt: null, fallsAt: null, wonAt: null, nextAt: Infinity, held: [], needs };
  }
  const cur: (Held | null)[] = new Array<Held | null>(n).fill(null);
  const from = input.start?.at ?? -Infinity;
  /* The moments from the start on: a group's new state (`i`), or a mark (`i` = -1; after the answers of its moment). */
  const events: { readonly at: number; readonly i: number; readonly h: Held | null; readonly m?: TowerMark }[] = [];
  groups.forEach((g, i) => { for (const h of g.trail) { if (h.at < from) cur[i] = h; else events.push({ at: h.at, i, h }); } });
  const before: TowerMark[] = [];
  for (const m of input.marks ?? []) if (m.at >= from) events.push({ at: m.at, i: -1, h: null, m }); else if (m.kind !== 'gave') before.push(m);
  events.sort((a, b) => a.at - b.at || (a.i < 0 ? 1 : 0) - (b.i < 0 ? 1 : 0));

  let level = 0;
  let won = false, fallen = false;
  let wonAt: number | null = null;
  /* What the old rules had won holds at least a day after the change. */
  let floor = input.start !== undefined && input.start.level > 0 ? input.start.at + DAY : 0;
  /* Held by its mark alone: none of its present groups was known then, and none has been since. */
  let free = false;
  const knows = (t: number): boolean => cur.some((h) => h !== null && h.knownUntil > t);
  const lasts = (): number => { if (free) return Infinity; let m = floor; for (const h of cur) if (h !== null && h.knownUntil > m) m = h.knownUntil; return m; };
  const rise = (to: number, t: number) => { if (to > level) level = to; if (!won && level >= win) { won = true; fallen = false; wonAt = t; } };
  /** Nothing is known any more at `t`: the level is gone, a won tower has fallen. */
  const settle = (t: number) => { if (level > 0 && lasts() <= t) { level = 0; if (won) { won = false; fallen = true; } } };
  /** What a mark says at its moment (`any`: a present group was known then). */
  const marked = (m: TowerMark, t: number, any: boolean) => {
    if (m.kind === 'fell') { free = false; settle(t); if (!won) fallen = true; return; }
    rise(Math.max(win, Math.min(levels, m.level)), t);
    if (m.kind === 'kept') floor = Math.max(floor, t + DAY);
    else if (!any) free = true;
  };
  if (input.start !== undefined) {
    const at = input.start.at;
    /* Marks from before the start (a device whose clock is behind, a browser's progress taken into an account): the last of them. */
    const m = before[before.length - 1];
    if (m !== undefined) {
      const any = groups.some((g) => { let last: Held | null = null; for (const h of g.trail) if (h.at <= m.at) last = h; return last !== null && last.knownUntil > m.at; });
      if (m.kind === 'fell' || (!knows(at) && (any || m.kind === 'kept'))) fallen = true;
      else { rise(Math.max(win, Math.min(levels, m.level)), at); free = !knows(at); }
    }
    rise(Math.max(Math.min(levels, input.start.level), levelAt(cur, rules, win, at)), at);
  }
  for (let k = 0; k < events.length;) {
    const t = events[k]!.at;
    settle(t);
    const marks: TowerMark[] = [];
    for (; k < events.length && events[k]!.at === t; k += 1) { const e = events[k]!; if (e.i < 0) marks.push(e.m!); else cur[e.i] = e.h; }
    const any = knows(t);
    if (any) free = false;
    rise(levelAt(cur, rules, win, t), t);
    for (const m of marks) marked(m, t, any);
    settle(t);
  }
  settle(now);

  let firm = 0, known = 0, low = 0, nextAt = Infinity;
  const next = (t: number) => { if (t > now && t < nextAt) nextAt = t; };
  for (const h of cur) {
    if (h === null) continue;
    if (h.firmUntil > now) firm += 1;
    if (h.knownUntil > now) known += 1;
    if (h.lowFrom > low) low = h.lowFrom;
    next(h.firmUntil); next(h.knownUntil);
  }
  const until = won ? lasts() : null;
  const warnsAt = until === null ? null : Math.max(wonAt ?? 0, Math.min(low, until - WARN_BEFORE));
  const fallsAt = until === Infinity ? null : until;
  /* A level below the winning one sinks with its last known group, too. */
  if (level > 0) next(lasts());
  if (warnsAt !== null) next(warnsAt);
  return {
    id, phase: won ? 'won' : fallen ? 'fallen' : 'never', conquered: won, faded: fallen, level, levels, win, groups: n, known,
    circle: { firm, due: known - firm, unknown: n - known }, share: known / n, met: seen || won || fallen || level > 0 || groups.some((g) => g.answered),
    warns: warnsAt !== null && warnsAt <= now, warnsAt, fallsAt, wonAt, nextAt, held: cur, needs
  };
}

/** How well one question group is known at `now`, 0 (10 % or less) … 1 (firm, 100 % or more) without steps: a dot's colour in a repetition. */
export const toneOfGroup = (h: Held | null | undefined, now: number): number => Math.max(0, Math.min(1, (knownessIn(h, now) - FORGOTTEN) / (KNOWN - FORGOTTEN)));

/**
 * HOW WELL A TOWER IS KNOWN NOW, 0 … 1 without steps — the colour of his Guardian (green 1, over yellow and orange to red 0).
 * Each group gives 0 (unknown, 10 %) … 1 (firm, 100 % or more); their sum is measured against the groups the win needs. So a tower
 * just won is green, one whose last group sinks to 10 % is red. A fallen tower: 0. Never won: `null` (pale, no colour).
 */
export function toneOf(t: TowerState, now: number): number | null {
  if (t.phase === 'never') return null;
  if (t.phase === 'fallen') return 0;
  if (t.groups === 0) return 1;
  let sum = 0;
  for (const h of t.held) sum += toneOfGroup(h, now);
  return Math.min(1, sum / (t.groups * t.needs));
}

/** How many towers warn now (the map's count of a region). */
export const warningCount = (towers: Iterable<TowerState | undefined>): number => {
  let n = 0;
  for (const t of towers) if (t?.warns === true) n += 1;
  return n;
};
