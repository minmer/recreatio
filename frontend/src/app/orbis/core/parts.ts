/**
 * ORBIS — A TOWER OF WHICH ONLY A PART IS CHOSEN (documentation/orbis/FILTERS-DESIGN.md, section 6). A win over the whole tower stays what it
 * is, whatever is chosen (`wins.ts`). A win over a part says which groups it counted (`Win.of`), and it counts for a choice only if it covers
 * every group that is there; so it is never worth more than what was asked, whatever is chosen, renamed, divided or taken away later.
 *
 *   level    the best of: a whole win, a part win that covers what is there, and the moment (70, 90, 100 percent) over what is there,
 *            looked for in all answers from the first on. So it hangs on the answers, the wins and the choice, never on the way there
 *   grown    nothing of these stands, but a win over less: the choice has grown. Towers above stay open
 *   falling  as for every tower, by ALL its groups: what is hidden is still known
 */

import { Knowing, byTime, towersOf, type FactsOf } from './knowing';
import type { Answer, GroupId, Level, Seed, TowerId, TowerState, Win, WinLevel } from './types';
import type { Spacing } from '../../cogita/knowness';
import { allGone, levelNow, lowers, momentOf } from './wins';

export interface PartIn {
  readonly tower: TowerId;
  /** Every group of the tower that can be asked about, and those that are there now. */
  readonly all: readonly GroupId[];
  readonly there: readonly GroupId[];
  readonly facts: FactsOf;
  readonly spacing?: Spacing;
  /** Everything that touches the tower. */
  readonly answers: readonly Answer[];
  /** Wins over a part of it. */
  readonly wins: readonly Win[];
  /** What an earlier world left: it keeps a tower standing, but alone it wins no part by the moment. */
  readonly seeds?: readonly (readonly [GroupId, Seed])[];
}

/** How long a level lasts: until `fall`, if nothing is answered. */
export interface Stands { readonly level: Level; readonly fall: number | null }
export interface PartState {
  /** By wins that cover what is there. −1: it stood and has fallen. */
  readonly covers: Stands;
  /** By any win over a part. */
  readonly any: Stands;
  /** The most groups of those that are there now which one standing win counted. */
  readonly won: number;
  /** The moments found in the answers. */
  readonly moments: readonly Win[];
  /** The best of them that stands and that no win given says already; as for a whole tower as of the last answer, if it held then. */
  readonly unsaid: Win | null;
  /** Until when a win made now would hold. `carried`: it rests on an earlier world too. */
  holds(at: number, carried: boolean): number;
}

interface Claim { readonly win: Win; readonly covers: boolean; stands: boolean }

export function standPart({ tower, all, there, facts, spacing, answers, wins, seeds = [] }: PartIn): PartState {
  const plain = new Knowing(facts, spacing), known = seeds.length === 0 ? plain : new Knowing(facts, spacing);
  const claims: Claim[] = [], moments: Win[] = [];
  let last = -Infinity;
  /** Until then the wins hold the tower, all that stand together, as for a whole one (`Win.holds`). */
  let held = -Infinity;
  const fall = (at: number): void => { if (at > held && claims.some((c) => c.stands) && allGone(known, all, at)) for (const c of claims) c.stands = false; };
  const claim = (win: Win): void => {
    fall(win.at);
    held = claims.some((c) => c.stands) ? Math.max(held, win.holds) : win.holds;
    claims.push({ win, covers: there.length > 0 && there.every((g) => win.of?.includes(g) === true), stands: true });
  };
  const waiting = [...wins].sort((a, b) => a.at - b.at || a.level - b.level), sown = [...seeds].sort((a, b) => a[1].at - b[1].at);
  /* A win belongs to the answer given at the same moment, so it comes after it. */
  const until = (at: number): void => {
    while (waiting.length > 0 && waiting[0]!.at < at) claim(waiting.shift()!);
    while (sown.length > 0 && sown[0]![1].at <= at) { const [g, seed] = sown.shift()!; known.sow(g, seed); }
  };

  for (const a of [...answers].sort(byTime)) {
    const f = facts(a.question);
    /* A question that is gone, or never had to do with this tower. */
    if (f === undefined || !towersOf(f).has(tower)) continue;
    until(a.at);
    fall(a.at);
    plain.add(a);
    if (known !== plain) known.add(a);
    if (lowers(f, a, tower)) { held = -Infinity; fall(a.at); }
    if (there.length === 0 || (a.place.way === 'path' && a.place.at === tower) || allGone(known, all, a.at)) continue;
    last = a.at;
    const level = momentOf(plain, tower, there, a.at);
    if (level === 0 || claims.some((c) => c.stands && c.covers && c.win.level >= level)) continue;
    const win: Win = { tower, at: a.at, level: level as WinLevel, by: 'moment', holds: holdsOf(plain, all, a.at), of: there };
    moments.push(win);
    claim(win);
  }
  until(Infinity);
  let top: Win | null = null;
  for (const c of claims) if (c.stands && c.covers && c.win.level >= (top?.level ?? 0)) top = c.win;
  if (top !== null && claims.some((c) => c.stands && c.covers && !moments.includes(c.win) && c.win.level >= top!.level)) top = null;
  const later = top === null || last <= top.at ? 0 : momentOf(plain, tower, there, last);
  let gone = held;
  for (const g of all) gone = Math.max(gone, known.dates(g).gone ?? -Infinity);
  const best = (its: readonly Claim[]): Stands => {
    const up = its.filter((c) => c.stands);
    if (up.length === 0) return { level: its.length === 0 ? 0 : -1, fall: null };
    return { level: Math.max(...up.map((c) => c.win.level)) as Level, fall: Number.isFinite(gone) ? gone : null };
  };
  const now = new Set(there);
  return {
    covers: best(claims.filter((c) => c.covers)), any: best(claims), moments,
    unsaid: top !== null && later >= top.level ? { ...top, at: last, level: later as WinLevel, holds: holdsOf(plain, all, last) } : top, holds: (at, carried) => holdsOf(carried ? known : plain, all, at),
    won: Math.max(0, ...claims.filter((c) => c.stands).map((c) => c.win.of?.filter((g) => now.has(g)).length ?? 0))
  };
}

/** Until when a tower won at `at` stands without another answer. */
export function holdsOf(knowing: Knowing, all: readonly GroupId[], at: number): number {
  let holds = at;
  for (const g of all) holds = Math.max(holds, knowing.dates(g).gone ?? at);
  return holds;
}

/** What the map and the tower show for a choice. */
export interface PartView {
  /** `repeat` and `warn` by what is there, `fall` by the whole tower. */
  readonly state: TowerState;
  /** Whether the towers above are open: any win that stands. */
  readonly opens: Stands;
  /** So many of the groups that are there one win counted: said when the tower has grown since (`grownAt`). */
  readonly won: number;
}
/** It was won over less than is there now, and that win still stands: so many groups of it. `null`: it stands, or nothing does. */
export const grownAt = (view: PartView, now: number): number | null => (levelNow(view.state, now) < 1 && levelNow(view.opens, now) >= 1 ? view.won : null);

/** `whole`: the tower as its answers and whole wins have it, dates by what is there (`Towers.state`). */
export function viewOf(whole: TowerState, part: PartState): PartView {
  const join = (a: Stands, b: Stands): Stands => {
    const level = Math.max(a.level, b.level) as Level;
    if (level < 1) return { level: a.level === -1 || b.level === -1 ? -1 : 0, fall: null };
    const ends = [a, b].filter((x) => x.level >= 1);
    return { level, fall: ends.some((x) => x.fall === null) ? null : Math.max(...ends.map((x) => x.fall!)) };
  };
  const its = join(whole, part.covers), opens = join(whole, part.any);
  return { state: { ...whole, level: its.level, fall: its.fall }, opens, won: part.won };
}
