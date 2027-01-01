/**
 * ORBIS — WHICH PART OF THE WORLD A LEARNER HAS CHOSEN, for whoever shows it: what there is to choose, what is on, what a choice would bring, and
 * what a tower says about itself. It knows no map and gives no sentences, so that every view can use it. It is a choice of what is shown and no
 * protection.
 */

import { atOnce, propose, type Missing, type Offer, type Scope, type Stand, type Steps } from '../core/filters';
import type { GroupId, RegionId, TowerId } from '../core/types';
import { choiceOf, nothingOn, type DocChoice } from '../store/choice';
import type { OrbisLearner } from '../store/learner';
import type { LearnerDoc } from '../store/learnerDoc';
import type { World, WorldFilter } from '../world/world';
import type { RegionLook, SavedGoal } from './session';
import type { Standing } from './standing';

export type Picked = Omit<DocChoice, 'at'>;
export const NOTHING_PICKED: Picked = { tracks: [], extras: [], single: [], own: [] };

/** One tower as somebody sees it with their choice. */
export interface ChosenTower {
  /** `hidden`: nobody chose it and nothing needs it. `waits`: chosen, but it needs something of a higher class. */
  readonly how: 'chosen' | 'along' | 'waits' | 'hidden';
  /** The groups that are there, of so many. */
  readonly on: number;
  readonly of: number;
  /** Groups a higher step of a chosen subject brings. What nobody chose is not among them and is not mentioned (rule 11). */
  readonly coming: readonly { readonly group: GroupId; readonly step: Stand }[];
  /** `along`: for which tower, and the chosen one at the top. */
  readonly cameFor: { readonly by: TowerId; readonly top: TowerId } | null;
  readonly waitsFor: readonly Missing[];
  /** Won over so many of the groups that are there; since then it has grown. */
  readonly grown: number | null;
}
/** The one sentence at the end of choosing: "140 towers, you already have 60". `towers` holds what comes along: it has to be learned too. */
export interface Extent { readonly towers: number; readonly won: number; readonly along: number; readonly waits: number }

/** What the choice adds to the look of a tower. */
export interface TowerMark { readonly part: boolean; readonly waits: boolean; readonly along: boolean; readonly grown: boolean; readonly lit: boolean }
/** A choice as a map or a list shows it. Made anew after every change of what is known. */
export interface PartView {
  there(tower: TowerId): boolean;
  /** `null`: it looks as in a whole world. */
  mark(tower: TowerId): TowerMark | null;
  /** Nothing of the choice lies in it or beneath it. */
  empty(region: RegionId): boolean;
}
/** Why towers came along: for a chosen filter, or for a tower taken singly. */
export interface AlongFor { readonly filter: WorldFilter | null; readonly towers: readonly TowerId[] }

/** What a choice would bring. */
export interface Tried {
  readonly extent: Extent;
  readonly scope: Scope | null;
  readonly along: readonly AlongFor[];
  /** What it would leave in a region, with everything beneath it; what waits is not counted. */
  readonly sum: (region: RegionId) => RegionLook;
}
const NO_SUM: RegionLook = { towers: 0, won: 0, due: 0, warn: 0, fallen: 0 };
/** So many towers are looked at in one step. */
const MANY = 4000;

export interface ChosenIn { readonly world: World; readonly standing: Standing; readonly doc: LearnerDoc; readonly learner: OrbisLearner; readonly now: () => number }

/** A school year is called by its first calendar year and begins in August. */
export const schoolYear = (at: Date): number => at.getFullYear() - (at.getMonth() < 7 ? 1 : 0);
export function withFilter(now: Picked, { id, curriculum, subject, class: at }: Pick<WorldFilter, 'id' | 'curriculum' | 'subject' | 'class'>): Picked {
  if (curriculum === undefined || subject === undefined || at === undefined) return { ...now, extras: [...now.extras.filter((x) => x !== id), id] };
  const had = now.tracks.find((t) => t.curriculum === curriculum && t.subject === subject)?.class ?? -1;
  return { ...now, tracks: [...now.tracks.filter((t) => t.subject !== subject || (t.curriculum === curriculum && had >= at)), ...(had >= at ? [] : [{ curriculum, subject, class: at }])] };
}

export class Chosen {
  constructor(private readonly from: ChosenIn) {}

  private get scope(): Scope | null { return this.from.standing.sieve.scope; }
  /** Nothing to choose here and nothing chosen: nobody is asked anything. */
  get none(): boolean { return this.from.world.filters.length === 0 && this.scope === null; }
  /** Every filter in it is a `WorldFilter`. */
  get offer(): Offer { return this.from.standing.sieve.filters.offer; }
  /** `null`: nothing was ever chosen. */
  get now(): DocChoice | null { return this.from.doc.doc.choice ?? null; }
  /** Is a part of the world chosen? */
  get part(): boolean { return this.scope !== null; }

  /** Kept with the goals, and beside the answers (`store/choice.ts`). Nothing that was learned changes by it. */
  set(picked: Picked): void {
    const { doc, learner, standing } = this.from;
    const choice = choiceOf(Math.max(this.from.now(), (this.now?.at ?? 0) + 1), picked);
    doc.setChoice(choice);
    learner.choose(choice);
    standing.rechoose();
  }
  /** One tower more, with all it needs: for going straight to it. */
  add(tower: TowerId): void {
    const { at: _, ...now } = this.now ?? { at: 0, ...NOTHING_PICKED };
    if (this.scope !== null && !now.single.includes(tower)) this.set({ ...now, single: [...now.single, tower] });
  }

  /** Somebody goes to this tower or makes it a goal: if it is not in the choice, it comes in. */
  want(tower: TowerId): void { if (this.scope?.there(tower) === false) this.add(tower); }

  /** `null`: the whole world is shown, there is nothing to say. */
  tower(id: TowerId): ChosenTower | null {
    const { scope } = this, { standing } = this.from;
    if (scope === null) return null;
    const there = scope.there(id), of = standing.groupsOf(id)?.length ?? 0;
    return {
      how: !there ? 'hidden' : standing.waiting(id) ? 'waits' : scope.chose(id) ? 'chosen' : 'along', on: standing.sieve.groupsOf(id).length, of,
      coming: there ? scope.restOf(id).coming : [], cameFor: scope.cameFor(id), waitsFor: standing.waiting(id) ? scope.waitsFor(id).filter((m) => !standing.won(m.tower)) : [], grown: standing.grown(id)
    };
  }
  /** Conquered in some way, whatever is chosen. */
  wonAlready(id: TowerId): boolean { return this.from.standing.won(id); }
  /** So many towers wait for something of a higher class. */
  get waiting(): number { const { standing } = this.from; let n = 0; for (const id of this.scope?.towers() ?? []) if (standing.waiting(id)) n += 1; return n; }
  /** Conquered, but not in the choice now. */
  wonHidden(id: TowerId): boolean { const { standing } = this.from; return this.scope?.there(id) === false && standing.won(id); }
  /** The progress of one step or extra: only its own towers, without what came along and what waits, as the map counts them. */
  progress(of: Stand | string): { readonly towers: number; readonly won: number } {
    const { standing } = this.from, its = (this.scope?.of(of) ?? []).filter((id) => !standing.waiting(id));
    return { towers: its.length, won: its.filter((id) => standing.state(id).level >= 1 && standing.level(id) >= 1).length };
  }
  /** Why nothing of a goal is done now: nobody chose it, or it waits for something nobody chose. `null`: it does not rest. A tower that was won does not either. */
  rests(goal: SavedGoal): 'hidden' | 'waits' | null {
    const { scope } = this, { world, standing } = this.from;
    if (scope === null) return null;
    if (goal.kind === 'tower') return !world.towers.has(goal.id) || standing.won(goal.id) ? null : !scope.there(goal.id) ? 'hidden' : standing.waiting(goal.id) ? 'waits' : null;
    const towers = this.beneath(goal.id).flatMap((r) => world.regions.get(r)?.towers ?? []);
    if (towers.length === 0 || towers.some((id) => scope.there(id) && !standing.waiting(id))) return null;
    return towers.some((id) => scope.there(id)) ? 'waits' : 'hidden';
  }
  private beneath(region: RegionId): RegionId[] { const its = new Set<RegionId>([region]); for (const id of its) for (const r of this.from.world.regions.get(id)?.regions ?? []) its.add(r); return [...its]; }

  /** The choice as it is now, `null`: the whole world. */
  view(): PartView | null {
    const { scope } = this, { standing } = this.from;
    return scope === null ? null : this.viewOf(scope, (id) => ({ waits: standing.waiting(id), grown: standing.grown(id) !== null, lit: false }));
  }
  /** One that is only being tried. `was`: the one before it; what comes along newly is lit. */
  viewTried(scope: Scope | null, was: Scope | null = scope): PartView | null {
    return scope === null ? null : this.viewOf(scope, (id) => ({ waits: this.from.standing.waiting(id, scope), grown: false, lit: was !== scope && !scope.chose(id) && was?.there(id) !== true }));
  }
  private readonly filled = new WeakMap<Scope, ReadonlySet<RegionId>>();
  private *fill(scope: Scope): Steps<ReadonlySet<RegionId>> {
    let its = this.filled.get(scope);
    if (its === undefined) {
      const { world } = this.from, regions = new Set<RegionId>();
      let n = 0;
      for (const id of scope.towers()) { for (let at = world.towers.get(id)?.region ?? null; at !== null && !regions.has(at); at = world.regions.get(at)?.parent ?? null) regions.add(at); if ((n += 1) % MANY === 0) yield; }
      this.filled.set(scope, its = regions);
    }
    return its;
  }
  private viewOf(scope: Scope, more: (id: TowerId) => Pick<TowerMark, 'waits' | 'grown' | 'lit'>): PartView {
    const marks = new Map<TowerId, TowerMark | null>(), full = atOnce(this.fill(scope));
    return {
      there: (id) => scope.there(id), empty: (id) => !full.has(id),
      mark: (id) => {
        let mark = marks.get(id);
        if (mark === undefined) {
          const its = { part: scope.restOf(id).coming.length > 0, along: !scope.chose(id), ...more(id) };
          marks.set(id, mark = !scope.there(id) || !(its.part || its.along || its.waits || its.grown) ? null : its);
        }
        return mark;
      }
    };
  }
  /** What came along, and what for, in the order in which it was chosen. */
  private *alongIn(scope: Scope): Steps<AlongFor[]> {
    const out = new Map<string, { filter: WorldFilter | null; towers: TowerId[] }>();
    let n = 0;
    for (const id of scope.towers()) {
      if (scope.chose(id)) continue;
      if ((n += 1) % 500 === 0) yield;
      const top = scope.cameFor(id)?.top, filter = top === undefined ? null : scope.by(top) as WorldFilter | null;
      const key = filter === null ? '' : filter.track === undefined ? filter.id : JSON.stringify([filter.curriculum, filter.subject]), had = out.get(key);
      if (had === undefined) out.set(key, { filter, towers: [id] }); else had.towers.push(id);
    }
    return [...out.values()];
  }
  /** So many towers each filter names, by its id. */
  get sizes(): ReadonlyMap<string, number> {
    const { filters } = this.from.standing.sieve;
    if (this.sized?.[0] !== filters) this.sized = [filters, new Map(filters.brings(null).map((b) => [b.filter.id, b.towers]))];
    return this.sized[1];
  }
  private sized: readonly [unknown, ReadonlyMap<string, number>] | null = null;

  /** What a choice would bring, without making it. */
  try(picked: Picked): Tried { return atOnce(this.trying(picked)); }
  /** The same in steps, with everything a picture of it needs. */
  *trying(picked: Picked): Steps<Tried> {
    const { world, standing } = this.from, choice = choiceOf(0, picked);
    yield* standing.sieve.ready(choice);
    const scope = nothingOn(choice) ? null : standing.sieve.filters.choose(choice), sums = new Map<RegionId, { towers: number; won: number }>();
    let towers = 0, won = 0, along = 0, waits = 0, n = 0;
    for (const id of scope?.towers() ?? world.towers.keys()) {
      if ((n += 1) % MANY === 0) yield;
      if (standing.waiting(id, scope)) { waits += 1; continue; }
      const mine = standing.won(id) ? 1 : 0;
      towers += 1; won += mine;
      if (scope === null) continue;
      if (!scope.chose(id)) along += 1;
      for (let at = world.towers.get(id)?.region ?? null; at !== null; at = world.regions.get(at)?.parent ?? null) {
        let sum = sums.get(at);
        if (sum === undefined) sums.set(at, sum = { towers: 0, won: 0 });
        sum.towers += 1; sum.won += mine;
      }
    }
    if (scope !== null) yield* this.fill(scope);
    return { extent: { towers, won, along, waits }, scope, along: scope === null ? [] : yield* this.alongIn(scope), sum: (region) => ({ ...NO_SUM, ...sums.get(region) }) };
  }
  /** What each filter would bring to a region in which nothing is on, everything beneath it included. */
  brings(region: RegionId): { readonly filter: WorldFilter; readonly towers: number }[] {
    return this.from.standing.sieve.filters.brings(new Set(this.beneath(region))) as { filter: WorldFilter; towers: number }[];
  }
  /** The one thing each subject and extra could bring to such a region: the lowest further step, in the curriculum one has already. */
  invites(region: RegionId, now: Picked | null = this.now): { readonly filter: WorldFilter; readonly towers: number }[] {
    const mine = new Set(now?.tracks.map((t) => t.curriculum) ?? []), found = this.brings(region);
    const usual = (f: WorldFilter): boolean => mine.has(f.curriculum!) || !found.some((o) => o.filter.subject === f.subject && o.filter.curriculum !== undefined && mine.has(o.filter.curriculum));
    const out = new Map<string, { filter: WorldFilter; towers: number }>();
    for (const one of found) {
      const { filter } = one, key = filter.track === undefined ? filter.id : `/${filter.subject}`, had = out.get(key);
      if (filter.track === undefined ? now?.extras.includes(filter.id) === true : !usual(filter)) continue;
      if (had === undefined || (had.filter.curriculum === filter.curriculum && filter.class! < had.filter.class!)) out.set(key, one);
    }
    return [...out.values()].sort((a, b) => b.towers - a.towers);
  }
  /** One filter more: an extra, or a step with all beneath it. */
  take(filter: Pick<WorldFilter, 'id' | 'curriculum' | 'subject' | 'class'>): void {
    const { at: _, ...now } = this.now ?? { at: 0, ...NOTHING_PICKED };
    this.set(withFilter(now, filter));
  }
  /** To begin with, for a class in a school year (its first calendar year). */
  propose(at: number, year: number): Stand[] { return propose(this.offer, at, year, (f) => (f as WorldFilter).since); }
  /** The classes one can be in here, from the lowest. */
  classes(year: number): number[] {
    return [...new Set(this.offer.tracks.flatMap((t) => t.steps.map((s) => s.class)))].sort((a, b) => a - b).filter((k) => this.propose(k, year).length > 0);
  }
  /**
   * Which classes learn by a curriculum in this school year, as far as its author has said since when (`since`); before the first one does, the
   * year in which that will be. `null`: nothing was said, or there is nothing to say.
   */
  learnsBy(curriculum: string, year: number): { readonly classes: readonly number[]; readonly from: number | null } | null {
    const since = this.offer.tracks.flatMap((t) => t.steps.flatMap((s) => s.filters.flatMap((f) => { const at = (f as WorldFilter).since; return at === undefined ? [] : [{ curriculum: t.curriculum, at }]; })));
    if (since.length === 0) return null;
    const classes = this.classes(year).filter((k) => this.propose(k, year)[0]?.curriculum === curriculum);
    const later = since.filter((s) => s.curriculum === curriculum && s.at > year).map((s) => s.at);
    return classes.length > 0 ? { classes, from: null } : later.length > 0 ? { classes, from: Math.min(...later) } : null;
  }
  /** What is laid out for somebody who has not chosen yet: the lowest class that holds everything they have won here; nothing won: the lowest. */
  *starting(year: number): Steps<Picked> {
    const { standing } = this.from;
    yield* standing.sieve.making();
    const won = standing.conquered();
    let best: Picked = NOTHING_PICKED, most = -1;
    for (const k of this.classes(year)) {
      const one = { ...NOTHING_PICKED, tracks: this.propose(k, year) };
      if (won.length === 0) return one;
      const scope = yield* standing.sieve.filters.choosing(choiceOf(0, one));
      const its = won.filter((id) => scope === null || (scope.there(id) && !standing.waiting(id, scope))).length;
      if (its > most) { best = one; most = its; }
    }
    return best;
  }
  start(year: number): Picked { return atOnce(this.starting(year)); }
}
