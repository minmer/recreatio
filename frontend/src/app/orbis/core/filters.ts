/**
 * ORBIS — FILTERS (documentation/orbis/ORBIS-FILTERS.md, FILTERS-DESIGN.md): which part of ONE world somebody has chosen. A filter only
 * switches on; what is known, covered and needed is always computed over the whole world and never here.
 *
 *   on       a question: one filter names it, or names every group of its own tower that it tests directly, and does not except it.
 *            The narrower word counts: question before group before tower before region, a region before the one around it
 *   there    a group with an independent question that is on; a tower with a group that is there
 *   track    the filters of one subject of one curriculum, in the order of their classes; standing at a class means all steps up to it
 *   extra    a filter without a class
 *   along    a tower nobody chose that a chosen one needs. It comes by itself, as far as it is there at the class that needs it
 *   waits    a chosen tower that needs one of a higher class of the same curriculum. It locks nothing and counts in no progress
 *
 * Everything works on the skeleton (towers, groups, needs), so no content is loaded for it, and nothing here knows a map. It is a choice of
 * what is shown and no protection: whoever may read the world may read all of it. Ids nobody can see here are passed over without a word.
 */

import { isIndependent } from './covers';
import { towerOf } from './ids';
import type { GroupId, Question, QuestionId, RegionId, Tower, TowerId } from './types';

export interface Things {
  readonly regions: readonly RegionId[];
  readonly towers: readonly TowerId[];
  readonly groups: readonly GroupId[];
  readonly questions: readonly QuestionId[];
}
export const NO_THINGS: Things = { regions: [], towers: [], groups: [], questions: [] };

export interface Filter extends Things {
  readonly id: string;
  /** All three, or it is an extra. */
  readonly curriculum?: string;
  readonly subject?: string;
  readonly class?: number;
  readonly except: Things;
  /** Computed from the questions (`cutOf`), only where the lists above leave it open: groups that are there although they are not named … */
  readonly more?: readonly GroupId[];
  /** … and named ones that are not there, because no independent question of theirs is on. */
  readonly less?: readonly GroupId[];
}
/** Classes are whole numbers from 0 to this. */
export const CLASS_MAX = 99;
export interface Step { readonly curriculum: string; readonly subject: string; readonly class: number }
/** Where somebody stands in a track is written like the step they stand on. */
export type Stand = Step;
export const stepOf = (f: Pick<Filter, 'curriculum' | 'subject' | 'class'>): Step | null =>
  (f.curriculum === undefined || f.subject === undefined || f.class === undefined ? null : { curriculum: f.curriculum, subject: f.subject, class: f.class });

/** What one learner has switched on. `own`: filters they made themselves; one is on when its id is among the `extras`. */
export interface Choice {
  readonly tracks: readonly Stand[];
  readonly extras: readonly string[];
  /** Towers taken singly, whole, with everything they need. */
  readonly single: readonly TowerId[];
  readonly own: readonly Filter[];
}
export const NO_CHOICE: Choice = { tracks: [], extras: [], single: [], own: [] };

/** `higher`: what a needed tower of a higher class does. The owner may still decide that everything comes along (4a). */
export interface Rules { readonly higher: 'waits' | 'comes' }
export const RULES: Rules = { higher: 'waits' };

/** What is needed of a world. */
export interface Grid {
  readonly towers: ReadonlyMap<TowerId, Pick<Tower, 'region' | 'groups' | 'entrances'>>;
  readonly regions: ReadonlyMap<RegionId, { readonly parent: RegionId | null }>;
}
export type AskedOf = Pick<Question, 'id' | 'direct'>;

/* -- Sets of groups as bits -------------------------------------------------------------------------------- */

type Bits = Uint32Array;
const has = (bits: Bits, i: number): boolean => (bits[i >> 5]! & (1 << (i & 31))) !== 0;
const set = (bits: Bits, i: number): void => { bits[i >> 5] = bits[i >> 5]! | (1 << (i & 31)); };
const drop = (bits: Bits, i: number): void => { bits[i >> 5] = bits[i >> 5]! & ~(1 << (i & 31)); };
const add = (to: Bits, from: Bits): void => { for (let i = 0; i < to.length; i += 1) to[i] = to[i]! | from[i]!; };

/** LONG WORK IN STEPS: whoever goes through them may let the browser have its turn between two (`run/pieces.ts`). */
export type Steps<T> = Generator<void, T>;
/** All of it in a row. */
export function atOnce<T>(steps: Steps<T>): T { for (;;) { const one = steps.next(); if (one.done === true) return one.value; } }

/** The world as numbers: made once for each state of it. */
class Layout {
  readonly ids: TowerId[];
  readonly at = new Map<TowerId, number>();
  /** The groups of tower `i` are the bits from `first[i]` to `first[i + 1]`. */
  readonly first: Uint32Array;
  readonly region: Int32Array;
  readonly regions: RegionId[];
  readonly regionAt = new Map<RegionId, number>();
  /** The entrances of tower `i`, and the needs of entrance `e`, each as a range. */
  readonly doors: Uint32Array;
  from: Uint32Array = new Uint32Array(0);
  needs: Uint32Array = new Uint32Array(0);
  /** Needs before what needs them. */
  order: Uint32Array = new Uint32Array(0);

  static *of(grid: Grid): Steps<Layout> {
    const its = new Layout(grid);
    yield;
    yield* its.read();
    yield;
    its.order = its.ordered();
    yield;
    its.weigh();
    return its;
  }
  private constructor(readonly grid: Grid) {
    const { towers, regions } = grid;
    this.ids = [...towers.keys()];
    this.regions = [...regions.keys()];
    this.regions.forEach((r, i) => this.regionAt.set(r, i));
    const n = this.ids.length;
    this.first = new Uint32Array(n + 1);
    this.region = new Int32Array(n);
    this.doors = new Uint32Array(n + 1);
    for (let i = 0; i < n; i += 1) this.at.set(this.ids[i]!, i);
  }
  private *read(): Steps<void> {
    const from: number[] = [0], needs: number[] = [];
    let i = 0;
    for (const t of this.grid.towers.values()) {
      if (i % 20000 === 19999) yield;
      this.first[i + 1] = this.first[i]! + t.groups.length;
      this.region[i] = this.regionAt.get(t.region) ?? -1;
      for (const e of t.entrances) {
        for (const need of e.needs) { const at = this.at.get(need); if (at !== undefined) needs.push(at); }
        from.push(needs.length);
      }
      this.doors[i + 1] = from.length - 1;
      i += 1;
    }
    this.from = Uint32Array.from(from);
    this.needs = Uint32Array.from(needs);
  }
  get size(): number { return this.ids.length; }
  empty(): Bits { return new Uint32Array((this.first[this.size]! + 31) >> 5); }
  groupsOf(i: number): readonly GroupId[] { return this.grid.towers.get(this.ids[i]!)!.groups; }
  /** −1: there is no such group. */
  bit(group: GroupId): number {
    const i = this.at.get(towerOf(group));
    if (i === undefined) return -1;
    const k = this.groupsOf(i).indexOf(group);
    return k < 0 ? -1 : this.first[i]! + k;
  }
  fill(bits: Bits, i: number): void { for (let b = this.first[i]!; b < this.first[i + 1]!; b += 1) set(bits, b); }
  /** How many towers the lightest way beneath each brings, where nothing is chosen. */
  weights = new Float64Array(0);
  private weigh(): void {
    const { size, order, doors, from, needs } = this, out = new Float64Array(size);
    for (let at = 0; at < size; at += 1) {
      const i = order[at]!;
      let light = doors[i] === doors[i + 1] ? 0 : FAR;
      for (let e = doors[i]!; e < doors[i + 1]!; e += 1) { let sum = 0; for (let n = from[e]!; n < from[e + 1]!; n += 1) sum += out[needs[n]!]!; if (sum < light) light = sum; }
      out[i] = Math.min(FAR, light + 1);
    }
    this.weights = out;
  }
  /** In a curriculum, where nothing is chosen: how high one has to reach for all beneath a tower, and by which entrance (the lowest, then the lightest). */
  stillOf(c: Curriculum): { readonly least: Uint8Array; readonly door: Int32Array } {
    let its = this.still.get(c);
    if (its !== undefined) return its;
    const { size, order, doors, from, needs, weights } = this;
    this.still.set(c, its = { least: new Uint8Array(size), door: new Int32Array(size).fill(-1) });
    for (let at = 0; at < size; at += 1) {
      const i = order[at]!;
      let low = doors[i] === doors[i + 1] ? 0 : Infinity, light = Infinity;
      for (let e = doors[i]!; e < doors[i + 1]!; e += 1) {
        let most = 0, sum = 0;
        for (let n = from[e]!; n < from[e + 1]!; n += 1) { const need = needs[n]!; most = Math.max(most, costOf(c, need), its.least[need]!); sum += weights[need]!; }
        if (most < low || (most === low && sum < light)) { low = most; light = sum; its.door[i] = e; }
      }
      its.least[i] = low;
    }
    return its;
  }
  private readonly still = new Map<Curriculum, { readonly least: Uint8Array; readonly door: Int32Array }>();
  any(bits: Bits, i: number): boolean { for (let b = this.first[i]!; b < this.first[i + 1]!; b += 1) if (has(bits, b)) return true; return false; }

  /** Depth first without recursion: a chain may be 100,000 long. */
  private ordered(): Uint32Array {
    const { size, doors, from, needs } = this;
    const out = new Uint32Array(size), state = new Uint8Array(size), next = new Uint32Array(size), path = new Uint32Array(size);
    let done = 0;
    for (let start = 0; start < size; start += 1) {
      if (state[start] !== 0) continue;
      let depth = 0;
      path[0] = start;
      state[start] = 1;
      next[start] = from[doors[start]!]!;
      while (depth >= 0) {
        const i = path[depth]!;
        if (next[i]! >= from[doors[i + 1]!]!) { state[i] = 2; out[done] = i; done += 1; depth -= 1; continue; }
        const to = needs[next[i]!]!;
        next[i] = next[i]! + 1;
        /* `mergeWorld` lets no circle through; one that came all the same must not hang the app. */
        if (state[to] !== 0) continue;
        state[to] = 1;
        next[to] = from[doors[to]!]!;
        depth += 1;
        path[depth] = to;
      }
    }
    return out;
  }
}

/* -- One filter -------------------------------------------------------------------------------------------- */

/** A filter laid over the world. */
class Cut {
  readonly named: Bits;
  /** The groups that are there because of it. */
  readonly there: Bits;
  readonly towers: Bits;
  readonly count: number;
  private readonly questions: ReadonlySet<QuestionId>;
  private readonly not: ReadonlySet<QuestionId>;

  constructor(readonly filter: Filter, private readonly layout: Layout) {
    const { except } = filter;
    const { size, first, region, regions, regionAt, grid } = layout;
    const said = new Map<RegionId, boolean>([...except.regions.map((r) => [r, false] as const), ...filter.regions.map((r) => [r, true] as const)]);
    const inside = new Uint8Array(regions.length);
    if (said.size > 0) regions.forEach((id, i) => {
      const seen = new Set<RegionId>();
      for (let at: RegionId | null = id; at !== null && !seen.has(at); at = grid.regions.get(at)?.parent ?? null) { seen.add(at); const one = said.get(at); if (one !== undefined) { inside[i] = one ? 1 : 0; return; } }
    });
    const towers = new Map<number, boolean>();
    for (const [list, on] of [[except.towers, false], [filter.towers, true]] as const) for (const t of list) { const i = layout.at.get(t); if (i !== undefined) towers.set(i, on); }
    const named = layout.empty();
    const fill = (i: number): void => { for (let b = first[i]!; b < first[i + 1]!; b += 1) set(named, b); };
    if (filter.regions.some((r) => regionAt.has(r))) for (let i = 0; i < size; i += 1) if (region[i]! >= 0 && inside[region[i]!] === 1 && !towers.has(i)) fill(i);
    for (const [i, on] of towers) if (on) fill(i);
    for (const g of except.groups) { const b = layout.bit(g); if (b >= 0) drop(named, b); }
    for (const g of filter.groups) { const b = layout.bit(g); if (b >= 0) set(named, b); }
    this.named = named;
    this.questions = new Set(filter.questions);
    this.not = new Set(except.questions);
    const { more = [], less = [] } = filter;
    if (more.length + less.length === 0) this.there = named;
    else {
      this.there = named.slice();
      for (const g of less) { const b = layout.bit(g); if (b >= 0) drop(this.there, b); }
      for (const g of more) { const b = layout.bit(g); if (b >= 0) set(this.there, b); }
    }
    this.towers = new Uint32Array((size + 31) >> 5);
    let count = 0;
    for (let i = 0; i < size; i += 1) if (layout.any(this.there, i)) { set(this.towers, i); count += 1; }
    this.count = count;
  }

  /** Towers of which only the questions say which groups are there: named in part, or with a question named or excepted. */
  *open(): Iterable<number> {
    const { size, first, at } = this.layout, homes = new Set<number>();
    for (const q of [...this.questions, ...this.not]) { const i = at.get(towerOf(q)); if (i !== undefined) homes.add(i); }
    for (let i = 0; i < size; i += 1) {
      let on = 0;
      for (let b = first[i]!; b < first[i + 1]!; b += 1) if (has(this.named, b)) on += 1;
      if (homes.has(i) || (on > 0 && on < first[i + 1]! - first[i]!)) yield i;
    }
  }
  get empty(): boolean { return this.count === 0; }
  /** Is tower `i` there because of it? */
  has(i: number): boolean { return has(this.towers, i); }

  asks(q: AskedOf): boolean {
    if (this.questions.has(q.id)) return true;
    if (this.not.has(q.id)) return false;
    const home = towerOf(q.id);
    let own = false;
    for (const g of q.direct) {
      if (towerOf(g) !== home) continue;
      const b = this.layout.bit(g);
      if (b < 0 || !has(this.named, b)) return false;
      own = true;
    }
    return own;
  }
}

/** The groups of a tower that are there because of these questions: each has an independent one that is on. */
export function groupsAsked(tower: TowerId, questions: Iterable<AskedOf>, asks: (q: AskedOf) => boolean): Set<GroupId> {
  const out = new Set<GroupId>();
  for (const q of questions) if (isIndependent(q) && towerOf(q.direct[0]!) === tower && asks(q)) for (const g of q.direct) out.add(g);
  return out;
}

/** ONE FILTER LAID OVER THE WORLD, for whoever writes or checks it. */
export interface Laid {
  readonly filter: Filter;
  readonly towers: () => TowerId[];
  readonly has: (tower: TowerId) => boolean;
  /** Its groups by name, without a look at the questions; and those that are there. */
  readonly named: (tower: TowerId) => readonly GroupId[];
  readonly there: (tower: TowerId) => readonly GroupId[];
  readonly asks: (q: AskedOf) => boolean;
  /** Towers whose questions have to be seen to know which groups are there (`Filter.more`, `less`). */
  readonly open: () => TowerId[];
}

/* -- What is offered ---------------------------------------------------------------------------------------- */

export interface Track { readonly curriculum: string; readonly subject: string; readonly steps: readonly { readonly class: number; readonly filters: readonly Filter[] }[] }
export interface Offer { readonly tracks: readonly Track[]; readonly extras: readonly Filter[] }

/** What a tower lacks of itself: groups that are not on. */
export interface Rest {
  /** A higher step of a subject that is chosen brings them: that may be said ("the rest comes in class 7"). The lowest class for each. */
  readonly coming: readonly { readonly group: GroupId; readonly step: Step }[];
  /** Nobody chose what would bring these. They are not mentioned (rule 11); the number is here in case the owner decides otherwise. */
  readonly silent: readonly GroupId[];
}
/** What a waiting tower waits for: the needed tower and the lowest step that brings it. */
export interface Missing { readonly tower: TowerId; readonly step: Step }

/** All filters of one state of a world. Made once; then every choice is one quick pass. */
export class Filters {
  private readonly layout: Layout;
  private readonly own = new Map<string, Cut>();
  private readonly curricula = new Map<string, Curriculum>();
  /** What was looked at alone, by what it is: made when it is first wanted. */
  private readonly parts = new Map<string, Part>();
  private readonly cuts: Cut[] = [];
  /** Filters that bring nothing somebody could see here are in none of it. */
  offer: Offer = { tracks: [], extras: [] };

  /** `layout`: only for `of`. */
  constructor(grid: Grid, private readonly given: readonly Filter[], layout?: Layout) {
    this.layout = layout ?? atOnce(Layout.of(grid));
    if (layout === undefined) atOnce(this.lay());
  }
  static *of(grid: Grid, filters: readonly Filter[]): Steps<Filters> {
    const its = new Filters(grid, filters, yield* Layout.of(grid));
    yield* its.lay();
    return its;
  }
  private *lay(): Steps<void> {
    const { layout } = this;
    for (const f of this.given) {
      yield;
      const cut = new Cut(f, layout), step = stepOf(f);
      this.cuts.push(cut);
      if (step === null) continue;
      let one = this.curricula.get(step.curriculum);
      if (one === undefined) this.curricula.set(step.curriculum, one = { name: step.curriculum, lowest: new Uint8Array(layout.size).fill(NEVER), cuts: [] });
      one.cuts.push(cut);
      for (let i = 0; i < layout.size; i += 1) if (step.class < one.lowest[i]! && cut.has(i)) one.lowest[i] = step.class;
    }
    const tracks = new Map<string, { curriculum: string; subject: string; steps: Map<number, Filter[]> }>();
    const visible = this.cuts.filter((c) => !c.empty).map((c) => c.filter);
    for (const filter of visible) {
      const step = stepOf(filter);
      if (step === null) continue;
      const key = JSON.stringify([step.curriculum, step.subject]);
      let track = tracks.get(key);
      if (track === undefined) tracks.set(key, track = { curriculum: step.curriculum, subject: step.subject, steps: new Map() });
      track.steps.set(step.class, [...(track.steps.get(step.class) ?? []), filter]);
    }
    this.offer = {
      tracks: [...tracks.values()].map(({ curriculum, subject, steps }) => ({ curriculum, subject, steps: [...steps].sort((a, b) => a[0] - b[0]).map(([c, list]) => ({ class: c, filters: list })) })),
      extras: visible.filter((f) => stepOf(f) === null)
    };
  }

  /** The filters one by one, in the order given. */
  each(): Laid[] {
    const { layout } = this;
    const groups = (bits: Bits, tower: TowerId): readonly GroupId[] => { const i = layout.at.get(tower); return i === undefined ? [] : layout.groupsOf(i).filter((_, k) => has(bits, layout.first[i]! + k)); };
    return this.cuts.map((c) => ({
      filter: c.filter, towers: () => layout.ids.filter((_, i) => c.has(i)), has: (t) => { const i = layout.at.get(t); return i !== undefined && c.has(i); },
      named: (t) => groups(c.named, t), there: (t) => groups(c.there, t), asks: (q) => c.asks(q), open: () => [...c.open()].map((i) => layout.ids[i]!)
    }));
  }

  private readonly scopes = new Map<string, Scope | null>();
  /** `null`: nothing of this world is switched on by it, so it is shown whole, as without filters. */
  choose(choice: Choice, rules: Rules = RULES): Scope | null { return atOnce(this.choosing(choice, rules)); }
  /** The same in steps. The last few are kept: what was tried on a slider is taken next. */
  *choosing(choice: Choice, rules: Rules = RULES): Steps<Scope | null> {
    const key = JSON.stringify([choice.tracks.map((t) => [t.curriculum, t.subject, t.class]), choice.extras, choice.single, choice.own.filter((f) => choice.extras.includes(f.id)), rules.higher]);
    let scope = this.scopes.get(key);
    if (scope === undefined) scope = yield* this.scopeOf(choice, rules); else this.scopes.delete(key);
    this.scopes.set(key, scope);
    for (const old of this.scopes.keys()) { if (this.scopes.size <= SCOPES_KEPT) break; this.scopes.delete(old); }
    return scope;
  }
  private *scopeOf(choice: Choice, rules: Rules): Steps<Scope | null> {
    const own = choice.own.filter((f) => choice.extras.includes(f.id)).map((f) => {
      const key = JSON.stringify(f);
      let cut = this.own.get(key);
      if (cut === undefined) this.own.set(key, cut = new Cut(f, this.layout));
      return cut;
    });
    const single = choice.single.flatMap((t) => this.layout.at.get(t) ?? []);
    const extras = [...this.cuts.filter((c) => stepOf(c.filter) === null && choice.extras.includes(c.filter.id)), ...own];
    const parts: Part[] = [];
    for (const t of choice.tracks) { const its = yield* this.stand(t, rules); if (its !== null) parts.push(its); }
    for (const c of extras) if (!c.empty) parts.push(yield* this.part(`+${own.includes(c) ? JSON.stringify(c.filter) : c.filter.id}`, () => Part.of(this.layout, [c], null, null)));
    for (const i of single) parts.push(yield* this.part(`#${i}`, () => Part.beneath(this.layout, i)));
    /* One without a group of its own brings nothing, but its questions are on wherever something else brings their tower. */
    const chosen = [...this.cuts.filter((c) => { const step = stepOf(c.filter); return step !== null && choice.tracks.some((t) => t.curriculum === step.curriculum && t.subject === step.subject && step.class <= t.class); }), ...extras];
    return parts.length === 0 ? null : yield* Scope.of(this.layout, this.cuts, chosen, [...new Set(parts)], choice);
  }
  private *part(key: string, make: () => Steps<Part>): Steps<Part> { let one = this.parts.get(key); if (one === undefined) { yield; this.parts.set(key, one = yield* make()); } return one; }
  /** Class by class from the lowest, each upon the one before. `null`: nothing of it is here. */
  private *stand({ curriculum, subject, class: at }: Stand, rules: Rules): Steps<Part | null> {
    const c = this.curricula.get(curriculum);
    if (c === undefined) return null;
    const mine = c.cuts.filter((cut) => cut.filter.subject === subject && !cut.empty);
    let part: Part | null = null;
    for (const k of [...new Set(mine.map((cut) => cut.filter.class!))].filter((x) => x <= at).sort((a, b) => a - b)) {
      const lower: Part | null = part;
      part = yield* this.part(`/${rules.higher}${JSON.stringify([curriculum, subject, k])}`, () => Part.of(this.layout, mine.filter((cut) => cut.filter.class! <= k), rules.higher === 'comes' ? null : c, lower));
    }
    return part;
  }

  /** How many towers each filter would bring to a region alone (`null`: to the world), for a region in which nothing is on. */
  brings(regions: ReadonlySet<RegionId> | null): { readonly filter: Filter; readonly towers: number }[] {
    const { layout } = this, inside: number[] = [], its = regions === null ? null : new Set([...regions].map((r) => layout.regionAt.get(r)));
    if (its !== null) for (let i = 0; i < layout.size; i += 1) if (its.has(layout.region[i]!)) inside.push(i);
    return this.cuts.flatMap((c) => {
      let towers = its === null ? c.count : 0;
      for (const i of inside) if (c.has(i)) towers += 1;
      return towers === 0 ? [] : [{ filter: c.filter, towers }];
    });
  }
}

const SCOPES_KEPT = 12;
const NEVER = 255;
/** The size of a way is counted along each branch, a shared tower twice; beyond this nobody compares. */
const FAR = 1e9;
/** A tower that came along is there whole. */
const WHOLE = 1000;

/* -- What one thing brings alone ------------------------------------------------------------------------------ */

/** A curriculum: the lowest class of each tower in it (`NEVER`: none), and its filters. */
interface Curriculum { readonly name: string; readonly lowest: Uint8Array; readonly cuts: Cut[] }
const costOf = (c: Curriculum, i: number): number => (c.lowest[i] === NEVER ? 0 : c.lowest[i]! + 1);

/**
 * WHAT ONE STAND, ONE EXTRA OR ONE SINGLE TOWER BRINGS, looked at alone: what it chooses, what comes along for it (4a), what waits in it. It does
 * not depend on what else is chosen, so a choice is the union of its pieces, and adding one takes nothing away. A higher stand holds the lower one.
 */
class Part {
  /** The groups that are there, by choice and along. */
  readonly bits: Bits;
  /** Towers it chooses; towers that are there because of it and wait for nothing. */
  readonly mine: Bits;
  readonly good: Bits;
  /** What came along: for whom, and how far it is there: the class of who needs it + 1, or `WHOLE`. */
  readonly why = new Map<number, number>();
  readonly level = new Map<number, number>();
  /** Chosen, but alone it needs something of a higher class. */
  readonly waits: number[] = [];

  /** `within`: the curriculum whose classes bound it; `null`: nothing does. `lower`: the next lower stand of the same subject. */
  static *of(layout: Layout, cuts: readonly Cut[], within: Curriculum | null, lower: Part | null): Steps<Part> { const its = new Part(layout, cuts, null, within, lower); yield* its.settle(); return its; }
  /** A single tower with all it needs. */
  static *beneath(layout: Layout, tower: number): Steps<Part> { return new Part(layout, [], tower, null, null); }
  private constructor(private readonly layout: Layout, readonly cuts: readonly Cut[], readonly single: number | null, readonly within: Curriculum | null, readonly lower: Part | null) {
    const { size } = layout;
    this.bits = lower === null ? layout.empty() : lower.bits.slice();
    this.mine = new Uint32Array((size + 31) >> 5);
    this.good = lower === null ? new Uint32Array((size + 31) >> 5) : lower.good.slice();
    if (single !== null) { set(this.mine, single); layout.fill(this.bits, single); this.walk(single); return; }
    for (const cut of cuts) { add(this.bits, cut.there); add(this.mine, cut.towers); }
    if (lower !== null) { for (const [i, by] of lower.why) if (!has(this.mine, i)) this.why.set(i, by); for (const [i, l] of lower.level) this.level.set(i, l); }
  }

  /** A single tower: the lightest ways beneath it, and nothing else has to be looked at. */
  private walk(top: number): void {
    const { layout } = this, { from, needs } = layout, weight = layout.weights;
    const seen = [top];
    set(this.good, top);
    for (let n = 0; n < seen.length; n += 1) {
      const i = seen[n]!, door = lightest(layout, i, weight, () => true);
      for (let k = from[door]!; k < from[door + 1]!; k += 1) {
        const need = needs[k]!;
        if (has(this.good, need)) continue;
        set(this.good, need); this.why.set(need, i); this.level.set(need, WHOLE); layout.fill(this.bits, need);
        seen.push(need);
      }
    }
  }

  /**
   * First from the bottom up: up to which class one has to reach so that a tower needs nothing higher; then from the top down, what comes along.
   * What came along for one tower may be what another one waited for, so it is looked at again until nothing changes.
   */
  private *settle(): Steps<void> {
    const { layout, within, mine, good, why } = this;
    const { size, order, doors, from, needs } = layout;
    const least = new Uint8Array(size), weight = new Float64Array(size), reach = new Uint8Array(size), wait = new Uint8Array(size);
    const cost = (n: number): number => (has(good, n) ? 0 : Math.max(has(mine, n) ? 0 : costOf(within!, n), least[n]!));
    const costs = (e: number): number => { let most = 0; for (let n = from[e]!; n < from[e + 1]!; n += 1) most = Math.max(most, cost(needs[n]!)); return most; };
    let todo: Uint8Array | null = null;
    for (;;) {
      for (let at = 0; at < size; at += 1) {
        const i = order[at]!, first = doors[i]!, last = doors[i + 1]!;
        let light = first === last ? 0 : FAR, low = first === last ? 0 : NEVER;
        for (let e = first; e < last; e += 1) {
          let sum = 0, most = 0;
          for (let n = from[e]!; n < from[e + 1]!; n += 1) { const need = needs[n]!; sum += weight[need]!; if (within !== null) most = Math.max(most, cost(need)); }
          if (sum < light) light = sum;
          if (most < low) low = most;
        }
        least[i] = low;
        if (has(mine, i) && (within === null || low <= costOf(within, i))) { if (todo === null && !has(good, i)) wait[i] = 2; set(good, i); }
        weight[i] = has(good, i) ? 0 : Math.min(FAR, light + 1);
      }
      yield;
      const next = new Uint8Array(size);
      let any = false, left = false;
      for (let at = size - 1; at >= 0; at -= 1) {
        const i = order[at]!, own = has(mine, i);
        /* What the lower stand has settled is settled; `wait` 2: good by itself, only its needs have to be brought. */
        const asks = own && (todo === null ? wait[i] === 2 || !has(good, i) : todo[i] === 1);
        if (!asks && next[i] === 0) continue;
        const bound = Math.max(reach[i]!, own && within !== null ? costOf(within, i) : 0);
        const door = lightest(layout, i, weight, (e) => within === null || costs(e) <= bound);
        if (door < 0) { wait[i] = 1; left = true; continue; }
        if (wait[i] === 1) any = true;
        wait[i] = 0;
        set(good, i);
        for (let n = from[door]!; n < from[door + 1]!; n += 1) {
          const need = needs[n]!;
          if (has(mine, need) && has(good, need)) continue;
          if (!has(mine, need) && !why.has(need)) why.set(need, i);
          next[need] = 1;
          any = true;
          if (bound > reach[need]!) reach[need] = bound;
        }
      }
      yield;
      if (!any || !left) break;
      todo = wait.map((w) => (w === 1 ? 1 : 0));
    }
    for (let i = 0; i < size; i += 1) if (wait[i] === 1) this.waits.push(i);
    for (const i of why.keys()) {
      const l = within === null || within.lowest[i] === NEVER ? WHOLE : reach[i]!;
      if (l > (this.level.get(i) ?? 0)) { this.level.set(i, l); bring(layout, this.bits, i, l, within); }
    }
  }
}

/** The entrance to take: the lightest way, one that needs nothing more first, then the author's order. −1: none may be taken. */
function lightest({ doors, from, needs }: Layout, i: number, weight: Float64Array, may: (e: number) => boolean): number {
  let best = -1, least = Infinity;
  for (let e = doors[i]!; e < doors[i + 1]!; e += 1) {
    let sum = 0;
    for (let n = from[e]!; n < from[e + 1]!; n += 1) sum += weight[needs[n]!]!;
    if (sum < least && may(e)) { best = e; least = sum; }
  }
  /* A tower without any entrance is broken; it needs nothing. */
  return best < 0 && doors[i] === doors[i + 1] ? from.length - 1 : best;
}
/** A tower that came along is there as at the class that needs it; whole where it has no class there, or for something without a class. */
function bring(layout: Layout, bits: Bits, i: number, level: number, within: Curriculum | null): void {
  if (level === WHOLE || within === null) { layout.fill(bits, i); return; }
  for (const { there, filter } of within.cuts) if (filter.class! < level) for (let b = layout.first[i]!; b < layout.first[i + 1]!; b += 1) if (has(there, b)) set(bits, b);
}

/* -- What is there for one choice ---------------------------------------------------------------------------- */

const HIDDEN = 0, CHOSEN = 1, ALONG = 2;

/** In one order, whatever came first: by curriculum and subject, then what has no class. */
const byName = (a: Part, b: Part): number => { const [x, y] = [a, b].map((p) => (p.single !== null ? `3${String(p.single).padStart(9, '0')}` : p.within === null ? `2${p.cuts[0]?.filter.id ?? ''}` : `1${JSON.stringify([p.within.name, p.cuts[0]?.filter.subject])}${String(p.cuts.length).padStart(5, '0')}`)) as [string, string]; return x < y ? -1 : x > y ? 1 : 0; };

export class Scope {
  /** The groups that are there, by choice and along. */
  private readonly bits: Bits;
  private readonly how: Uint8Array;
  /** Towers that were chosen; towers that are there and wait for nothing. */
  private readonly mine: Bits;
  private readonly good: Bits;
  private readonly parts: readonly Part[];
  /** What came along because one part gave another what it waited for: for whom, and how far it is there in each curriculum. */
  private readonly why = new Map<number, number>();
  private readonly late: { readonly within: Curriculum; readonly level: Uint8Array }[] = [];
  /** By curriculum: the lowest bound with which a tower and all beneath it can be there. Only where something waits. */
  private readonly least = new Map<Curriculum, Uint8Array>();

  static *of(layout: Layout, all: readonly Cut[], chosen: readonly Cut[], parts: readonly Part[], choice: Choice): Steps<Scope> {
    const its = new Scope(layout, all, chosen, parts, choice);
    yield;
    if (its.parts.length > 1 && its.parts.some((p) => p.waits.length > 0)) yield* its.meet();
    else for (const p of its.parts) if (p.waits.length > 0) its.up(p.within!);
    for (let i = 0; i < layout.size; i += 1) if (its.how[i] === HIDDEN && has(its.good, i)) its.how[i] = ALONG;
    return its;
  }
  private constructor(private readonly layout: Layout, private readonly all: readonly Cut[], private readonly chosen: readonly Cut[], parts: readonly Part[], readonly choice: Choice) {
    const { size } = layout;
    /* What waited in a lower stand may have been opened by something else already, so it is looked at there too. */
    const lower = parts.flatMap((p) => { const out: Part[] = []; for (let one = p.lower; one !== null; one = one.lower) if (one.waits.length > 0) out.push(one); return out; });
    this.parts = [...parts, ...lower].sort(byName);

    this.bits = layout.empty();
    this.good = new Uint32Array((size + 31) >> 5);
    this.mine = new Uint32Array((size + 31) >> 5);
    for (const p of this.parts) { add(this.bits, p.bits); add(this.good, p.good); add(this.mine, p.mine); }
    this.how = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) if (has(this.mine, i)) this.how[i] = CHOSEN;
  }

  /**
   * What waits alone may have here what it needs. Everything it needs comes then, by each entrance that has opened so: only like this nothing goes
   * away again when more is chosen. One pass from the top down for each class of who waits, until nothing changes; `who` says, by bits, for which parts.
   */
  private *meet(): Steps<void> {
    const { layout, mine, good, late } = this, { size, order, doors, from, needs } = layout;
    const curricula = [...new Set(this.parts.filter((p) => p.waits.length > 0).map((p) => p.within!))].map((c) => {
      const all = this.parts.filter((p) => p.within === c && p.waits.length > 0), lots = [];
      for (let k = 0; k < all.length; k += 32) lots.push({ its: all.slice(k, k + 32), own: new Uint32Array(size), done: new Uint32Array(size) });
      for (const { its, own, done } of lots) its.forEach((p, k) => { for (let i = 0; i < size; i += 1) if (has(p.mine, i)) { own[i] = own[i]! | (1 << k); if (has(p.good, i)) done[i] = done[i]! | (1 << k); } });
      return { c, lots, bounds: [...new Set(all.flatMap((p) => p.waits.map((i) => costOf(c, i))))].sort((a, b) => a - b), level: new Uint8Array(size) };
    });
    for (let grown = true; grown;) {
      grown = false;
      for (const { c, lots, bounds, level } of curricula) {
        yield;
        const least = this.up(c), still = layout.stillOf(c);
        for (const bound of bounds) for (const { its, own, done } of lots) {
          yield;
          const who = new Uint32Array(size);
          its.forEach((p, k) => { for (const i of p.waits) if (least[i]! <= bound && costOf(c, i) === bound) who[i] = who[i]! | (1 << k); });
          for (let at = size - 1; at >= 0; at -= 1) {
            const i = order[at]!, mask = who[i]!;
            if (mask === 0) continue;
            if (!has(good, i)) { set(good, i); grown = true; }
            for (let e = doors[i]!; e < doors[i + 1]!; e += 1) {
              /* Without help from others its way is always the same one. */
              if (still.least[i]! <= bound ? e !== still.door[i] : this.costs(c, e, least) > bound) continue;
              for (let n = from[e]!; n < from[e + 1]!; n += 1) {
                const need = needs[n]!;
                /* What a part has chosen itself stays as it is there; only where it waits, its needs come. */
                who[need] = who[need]! | (mask & own[need]! & ~done[need]!);
                const others = mask & ~own[need]!;
                if (others === 0 || least[need]! > bound) continue;
                if (costOf(c, need) > bound) { if (has(mine, need)) who[need] = who[need]! | others; continue; }
                who[need] = who[need]! | others;
                if (!has(mine, need) && !this.why.has(need)) this.why.set(need, i);
                const l = c.lowest[need] === NEVER ? NEVER : bound;
                if (l > level[need]!) level[need] = l;
              }
            }
          }
        }
      }
    }
    for (const { c, level } of curricula) {
      yield;
      late.push({ within: c, level });
      for (let i = 0; i < size; i += 1) if (level[i] === NEVER) layout.fill(this.bits, i);
      for (const cut of c.cuts) for (let i = 0; i < size; i += 1) if (level[i] !== 0 && level[i] !== NEVER && cut.filter.class! < level[i]! && cut.has(i)) for (let b = layout.first[i]!; b < layout.first[i + 1]!; b += 1) if (has(cut.there, b)) set(this.bits, b);
    }
  }
  private up(c: Curriculum): Uint8Array {
    const { doors, order, size } = this.layout, least = new Uint8Array(size);
    this.least.set(c, least);
    for (let at = 0; at < size; at += 1) {
      const i = order[at]!, last = doors[i + 1]!;
      let low = doors[i] === last ? 0 : NEVER;
      for (let e = doors[i]!; e < last && low > 0; e += 1) { const x = this.costs(c, e, least); if (x < low) low = x; }
      least[i] = low;
    }
    return least;
  }
  /** A tower somebody chose has no class of its own to be measured by; only what it needs counts. */
  private costs(c: Curriculum, e: number, least: Uint8Array): number {
    const { from, needs } = this.layout, { good, mine } = this;
    let most = 0;
    for (let n = from[e]!; n < from[e + 1]!; n += 1) {
      const need = needs[n]!;
      if (has(good, need)) continue;
      if (least[need]! > most) most = least[need]!;
      if (!has(mine, need) && costOf(c, need) > most) most = costOf(c, need);
    }
    return most;
  }

  /* -- Asked by whoever shows or asks something ----------------------------------------------------------------- */

  private at(tower: TowerId): number { return this.layout.at.get(tower) ?? -1; }
  /** Chosen, or came along. */
  there(tower: TowerId): boolean { const i = this.at(tower); return i >= 0 && this.how[i] !== HIDDEN; }
  chose(tower: TowerId): boolean { const i = this.at(tower); return i >= 0 && this.how[i] === CHOSEN; }
  /** Those that wait, needs before what needs them. */
  waitingOnes(): readonly TowerId[] {
    if (this.waitingList === null) { const out: TowerId[] = []; for (const i of this.layout.order) if (this.how[i] !== HIDDEN && !has(this.good, i)) out.push(this.layout.ids[i]!); this.waitingList = out; }
    return this.waitingList;
  }
  private waitingList: readonly TowerId[] | null = null;
  /** It needs something of a higher class that is not there. */
  waits(tower: TowerId): boolean { const i = this.at(tower); return i >= 0 && this.how[i] !== HIDDEN && !has(this.good, i); }
  on(group: GroupId): boolean { const b = this.layout.bit(group); return b >= 0 && has(this.bits, b); }
  /** The groups that count, in the author's order. */
  groupsOf(tower: TowerId): readonly GroupId[] {
    const i = this.at(tower);
    if (i < 0) return [];
    const all = this.layout.groupsOf(i), first = this.layout.first[i]!;
    return all.every((_, k) => has(this.bits, first + k)) ? all : all.filter((_, k) => has(this.bits, first + k));
  }
  /** Which filters ask here: those that were chosen, and those by which it came along for something. `null`: it is there whole. */
  private readonly asking = new Map<number, readonly Cut[] | null>();
  private askingAt(i: number): readonly Cut[] | null {
    let its = this.asking.get(i);
    if (its !== undefined) return its;
    const cuts = new Set(this.chosen);
    const levels = [...this.parts.map((p) => ({ within: p.within, level: p.single === i ? WHOLE : p.level.get(i) ?? 0 })), ...this.late.map((l) => ({ within: l.within, level: l.level[i] === NEVER ? WHOLE : l.level[i]! }))];
    its = levels.some((l) => l.level === WHOLE) ? null : (() => { for (const { within, level } of levels) if (within !== null) for (const cut of within.cuts) if (cut.filter.class! < level && cut.has(i)) cuts.add(cut); return [...cuts]; })();
    this.asking.set(i, its);
    return its;
  }
  asks(q: AskedOf): boolean {
    const i = this.at(towerOf(q.id));
    if (i < 0 || this.how[i] === HIDDEN) return false;
    return this.askingAt(i)?.some((c) => c.asks(q)) ?? true;
  }

  /** Why it came along: the tower that needs it, and the chosen one at the top of that way. `null`: it did not. */
  cameFor(tower: TowerId): { readonly by: TowerId; readonly top: TowerId } | null {
    const i = this.at(tower);
    if (i < 0 || this.how[i] !== ALONG) return null;
    const part = this.parts.find((p) => p.why.has(i)), why = part?.why ?? this.why;
    const by = why.get(i)!;
    let top = by;
    while (part === undefined ? this.how[top] === ALONG : !has(part.mine, top)) top = why.get(top)!;
    return { by: this.layout.ids[by]!, top: this.layout.ids[top]! };
  }

  /** The first filter by which it was chosen. `null`: none; it came along or was taken singly. */
  by(tower: TowerId): Filter | null { const i = this.at(tower); return i < 0 ? null : this.chosen.find((c) => c.has(i))?.filter ?? null; }

  /** What a waiting tower waits for, over the entrance that needs the lowest class. */
  waitsFor(tower: TowerId): Missing[] {
    const i = this.at(tower);
    if (i < 0 || !this.waits(tower)) return [];
    const { layout } = this;
    let c: Curriculum | null = null, best = Infinity;
    for (const p of this.parts) if (p.within !== null && has(p.mine, i)) { const its = this.least.get(p.within)?.[i] ?? Infinity; if (its < best) { c = p.within; best = its; } }
    if (c === null) return [];
    const bound = costOf(c, i), least = this.least.get(c)!;
    const cost = (n: number): number => (has(this.good, n) ? 0 : Math.max(this.how[n] === CHOSEN ? 0 : costOf(c, n), least[n]!));
    const out: Missing[] = [], seen = new Set<number>([i]);
    for (const one of seen) {
      let door = -1, low = Infinity;
      for (let e = layout.doors[one]!; e < layout.doors[one + 1]!; e += 1) { let x = 0; for (let n = layout.from[e]!; n < layout.from[e + 1]!; n += 1) x = Math.max(x, cost(layout.needs[n]!)); if (x < low) { door = e; low = x; } }
      if (door < 0) continue;
      for (let n = layout.from[door]!; n < layout.from[door + 1]!; n += 1) {
        const need = layout.needs[n]!;
        if (has(this.good, need) || seen.has(need)) continue;
        if (this.how[need] === HIDDEN && costOf(c, need) > bound) { if (!out.some((m) => m.tower === layout.ids[need])) out.push({ tower: layout.ids[need]!, step: this.stepOf(need, c.name, c.lowest[need]!) }); } else seen.add(need);
      }
    }
    return out;
  }
  private stepOf(i: number, curriculum: string, its: number): Step {
    return stepOf(this.all.find((cut) => cut.filter.curriculum === curriculum && cut.filter.class === its && cut.has(i))!.filter)!;
  }

  private higher: readonly { readonly cut: Cut; readonly step: Step }[] | null = null;
  /** Two numbers instead of one, so that both ways of telling it stay possible (rules 9 and 11). */
  restOf(tower: TowerId): Rest {
    const i = this.at(tower);
    if (i < 0) return { coming: [], silent: [] };
    const coming: { group: GroupId; step: Step }[] = [], silent: GroupId[] = [];
    const higher = this.higher ??= this.all.flatMap((cut) => {
      const step = stepOf(cut.filter);
      return step !== null && this.choice.tracks.some((t) => t.curriculum === step.curriculum && t.subject === step.subject && step.class > t.class) ? [{ cut, step }] : [];
    }).sort((a, b) => a.step.class - b.step.class);
    this.layout.groupsOf(i).forEach((group, k) => {
      const b = this.layout.first[i]! + k;
      if (has(this.bits, b)) return;
      const by = higher.find(({ cut }) => has(cut.there, b));
      if (by === undefined) silent.push(group); else coming.push({ group, step: by.step });
    });
    return { coming, silent };
  }

  /** Every tower that is there. */
  *towers(): Iterable<TowerId> { for (let i = 0; i < this.layout.size; i += 1) if (this.how[i] !== HIDDEN) yield this.layout.ids[i]!; }

  /** The towers one step or extra has chosen, for its own progress (4h); those that wait are among them (`Standing.waiting` knows them). */
  of(wanted: Stand | string): TowerId[] {
    const { layout } = this;
    const cuts = this.chosen.filter(({ filter }) => {
      if (typeof wanted === 'string') return filter.id === wanted;
      const step = stepOf(filter);
      return step !== null && step.curriculum === wanted.curriculum && step.subject === wanted.subject && step.class <= wanted.class;
    });
    const out: TowerId[] = [];
    for (let i = 0; i < layout.size; i += 1) if (cuts.some((c) => c.has(i))) out.push(layout.ids[i]!);
    return out;
  }

  /**
   * The questions of a tower are at hand: do its groups stand as the lists of the filters say? They do, unless a layer beneath has changed
   * since they were computed. `true`: it was corrected.
   */
  learn(tower: TowerId, questions: Iterable<AskedOf>): boolean {
    const i = this.at(tower);
    if (i < 0 || this.how[i] === HIDDEN || this.askingAt(i) === null) return false;
    const now = groupsAsked(tower, questions, (q) => this.asks(q));
    let changed = false;
    this.layout.groupsOf(i).forEach((g, k) => {
      const b = this.layout.first[i]! + k;
      if (has(this.bits, b) === now.has(g)) return;
      changed = true;
      if (now.has(g)) set(this.bits, b); else drop(this.bits, b);
    });
    return changed;
  }
}

/* -- A question that needs more than is there (4f) ------------------------------------------------------------- */

/**
 * OF THE QUESTIONS THAT ARE ON, those that may be asked now. One that tests or covers a group which is neither there nor known waits: it would
 * ask for something this learner never met, of whatever class. Only where a group would have no question of its own left are its own asked all
 * the same, so that nobody gets stuck; the check tells the author. `met`: asked before, so it is nothing new.
 */
export function waitsNot<Q extends AskedOf>(questions: readonly Q[], needs: (q: Q) => Iterable<GroupId>, ready: (group: GroupId) => boolean, met: (q: QuestionId) => boolean = () => false): Q[] {
  const waits = new Set<Q>();
  for (const q of questions) if (!met(q.id)) for (const g of needs(q)) if (!ready(g)) { waits.add(q); break; }
  if (waits.size === 0) return [...questions];
  const has = new Set<GroupId>();
  const own = (q: Q): boolean => isIndependent(q) && towerOf(q.direct[0]!) === towerOf(q.id);
  for (const q of questions) if (!waits.has(q) && own(q)) for (const g of q.direct) has.add(g);
  return questions.filter((q) => !waits.has(q) || (own(q) && q.direct.some((g) => !has.has(g))));
}

/* -- A proposal to begin with (4d) ------------------------------------------------------------------------------- */

/**
 * For somebody in this class in this school year (its first calendar year): the newest curriculum that has begun for the class, every subject of it
 * up to the class. `sinceOf`: from which school year on the class of a filter follows its curriculum. Empty: there is no filter for the class.
 */
export function propose(offer: Offer, at: number, year: number, sinceOf: (f: Filter) => number | undefined): Stand[] {
  const begun = new Map<string, number>();
  for (const track of offer.tracks) for (const step of track.steps) if (step.class === at) for (const f of step.filters) {
    const since = sinceOf(f) ?? -Infinity;
    if (since <= year) begun.set(track.curriculum, Math.max(begun.get(track.curriculum) ?? -Infinity, since));
  }
  const newest = [...begun].reduce<readonly [string, number] | null>((best, one) => (best === null || one[1] > best[1] ? one : best), null);
  if (newest === null) return [];
  return offer.tracks.filter((t) => t.curriculum === newest[0]).flatMap((t) => { const steps = t.steps.filter((s) => s.class <= at); return steps.length === 0 ? [] : [{ curriculum: t.curriculum, subject: t.subject, class: steps[steps.length - 1]!.class }]; });
}
