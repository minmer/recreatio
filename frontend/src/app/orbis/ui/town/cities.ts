/**
 * ORBIS TOWN — WHICH REGIONS ARE A CITY, AND WHERE THEY LIE (pure). Every world says for itself how deep: `cityLevel` 1 makes each region that lies
 * directly in the world one city, 2 each region inside those, and so on. Everything below such a region is a quarter of the city, everything above it is
 * land around cities. A region that ends earlier is a city where it ends; towers that lie directly in a region above the level are a city of their own.
 *
 * Places: as the map has the regions, but every city is drawn to the ones beside it until they touch: grown up, they are one large city with many quarters
 * and not many small ones with land between. What lies open between three of them is a park, and the outline stays as uneven as the map. Roads: only where towers need each other; a need between cities far apart goes through the ones between.
 * Nothing is stored. Same world, same places on every device.
 */

import type { RegionId, TowerId } from '../../core/types';
import type { World } from '../../world/world';
import type { MapIndex } from '../map/model';
import type { KeptCity, KeptTown } from './kept';
import { bodyOf, type TownQuarter } from './plan';

/** Houses a city may have: what is chosen by itself, and what can be chosen at all. */
export const GOOD = 300, MOST_HOUSES = 600;
/** More quarters than this are laid together with the ones beside them. */
const QUARTERS = 12;

/* -- The level ---------------------------------------------------------------------------------------------------------- */

interface Cut { readonly id: RegionId; readonly depth: number; /** Only the towers directly in it. */ readonly alone: boolean }

function cut(world: World, level: number): Cut[] {
  const out: Cut[] = [];
  const walk = (id: RegionId, depth: number): void => {
    const r = world.regions.get(id); if (r === undefined) return;
    if (depth >= level || r.regions.length === 0) { out.push({ id, depth, alone: false }); return; }
    if (r.towers.length > 0) out.push({ id, depth, alone: true });
    for (const kid of r.regions) walk(kid, depth + 1);
  };
  for (const id of world.top) walk(id, 1);
  return out;
}

/** How many towers lie in each region with everything beneath it. */
function counts(world: World): Map<RegionId, number> {
  const out = new Map<RegionId, number>();
  const sum = (id: RegionId): number => { const r = world.regions.get(id); if (r === undefined) return 0; let n = r.towers.length; for (const kid of r.regions) n += sum(kid); out.set(id, n); return n; };
  for (const id of world.top) sum(id);
  return out;
}

export interface LevelFacts { readonly level: number; readonly cities: number; /** Houses: in the middle city and in the largest. */ readonly usual: number; readonly largest: number; readonly fits: boolean }

/** Every level this world has, with what it would make of it. */
export function levelsOf(world: World): LevelFacts[] {
  const size = counts(world), out: LevelFacts[] = [];
  let deep = 1;
  const depth = (id: RegionId, d: number): void => { deep = Math.max(deep, d); for (const kid of world.regions.get(id)?.regions ?? []) depth(kid, d + 1); };
  for (const id of world.top) depth(id, 1);
  for (let level = 1; level <= deep; level += 1) {
    const n = cut(world, level).map((c) => (c.alone ? world.regions.get(c.id)!.towers.length : size.get(c.id)!)).filter((v) => v > 0).sort((a, b) => a - b);
    const largest = n[n.length - 1] ?? 0;
    out.push({ level, cities: n.length, usual: n[n.length >> 1] ?? 0, largest, fits: largest <= MOST_HOUSES });
  }
  return out;
}

/** What the world says itself: the highest layer that says something. */
export const saidLevel = (world: World): number | null => { for (let i = world.layers.length - 1; i >= 0; i -= 1) { const v = world.layers[i]!.world.cityLevel; if (v !== undefined) return v; } return null; };

/** The level that is shown: the one the world says, where its cities are not too large; else the first at which no city has more than `GOOD` houses. */
export function levelOf(world: World, said: number | null = saidLevel(world), facts: readonly LevelFacts[] = levelsOf(world)): number {
  const deepest = facts.length;
  if (said !== null) { const level = Math.min(deepest, Math.max(1, said)); if (facts[level - 1]?.fits === true || level === deepest) return Math.max(1, level); return facts.find((f) => f.level > level && f.fits)?.level ?? deepest; }
  return facts.find((f) => f.largest <= GOOD)?.level ?? deepest;
}

/* -- The cities ----------------------------------------------------------------------------------------------------------- */

export interface City {
  readonly n: number;
  readonly id: RegionId;
  /** The region around it, and the one that lies directly in the world. */
  readonly parent: RegionId | null; readonly top: RegionId;
  /** `id`s of the regions whose towers stand here. */
  readonly regions: readonly RegionId[];
  readonly quarters: readonly TownQuarter[];
  /** The regions of each quarter, in the same order. */
  readonly of: readonly (readonly RegionId[])[];
  readonly houses: number;
  /** Where its middle lies in the town world (y to the north; on the map it grows to the south), and how far what is built may reach. */
  readonly x: number; readonly y: number; readonly r: number;
  /** The circle with as much ground as its quarters need: by it the border to the next city is drawn. */
  readonly body: number;
  /** Mean height of its towers. */
  readonly high: number;
  /** 1: the seat of a land around it, 2: of the whole world; and the quarter whose market is the one of that land. */
  readonly rank: number; readonly main: number;
}
export interface Road { readonly a: number; readonly b: number; /** How many needs go along it. */ readonly needs: number }
/** A region above the cities: its name, and the city that is its seat. */
export interface Around { readonly id: RegionId; readonly depth: number; readonly x: number; readonly y: number; readonly r: number; readonly seat: number; readonly parent: RegionId | null }
export interface TownWorld {
  readonly level: number;
  readonly cities: readonly City[];
  readonly around: readonly Around[];
  readonly roads: readonly Road[];
  readonly cityOf: ReadonlyMap<RegionId, number>;
  /** Units of the town world for one of the map. */
  readonly scale: number;
  /** The city with the town hall. */
  readonly seat: number;
  readonly x: number; readonly y: number; readonly r: number;
}

/** So far what is built reaches, a corner between two others included. */
export const reachOf = (body: number): number => Math.round(body * 1.16 + 12);
type Beside = { readonly body: number; readonly parent: RegionId | null; readonly top: RegionId };
/** A strip of green between cities of different lands. */
const beltOf = (a: Beside, b: Beside): number => (a.parent === b.parent ? 0 : a.top === b.top ? 6 : 12);
/* A little into each other: the border between them is a line then, and hardly a hole is left between three. */
/** How near to its middle another city may come: a large one has room to spare at its edge, a small one has not. */
export const holdOf = (body: number): number => body * (0.93 - 0.06 * Math.min(1, Math.max(0, (body - 150) / 110)));
const touchOf = (a: Beside, b: Beside): number => holdOf(a.body) + holdOf(b.body) + beltOf(a, b);
const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** Things in squares. */
class Squares {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly size: number) {}
  add(x: number, y: number, n: number): void { const k = (Math.floor(x / this.size) + 50_000) * 100_003 + Math.floor(y / this.size) + 50_000, l = this.cells.get(k); if (l === undefined) this.cells.set(k, [n]); else l.push(n); }
  each(x: number, y: number, r: number, f: (n: number) => void): void { const s = this.size; for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i += 1) for (let j = Math.floor((y - r) / s); j <= Math.floor((y + r) / s); j += 1) for (const n of this.cells.get((i + 50_000) * 100_003 + j + 50_000) ?? []) f(n); }
}

/** Quarters beside each other laid together until there are few enough: a region takes up the ones in it, the smallest first. */
function quartersOf(index: MapIndex, regions: readonly RegionId[], home: RegionId): { id: RegionId; of: RegionId[] }[] {
  const { world } = index, groups = new Map<RegionId, RegionId[]>(regions.map((r) => [r, [r]]));
  const size = (of: readonly RegionId[]): number => of.reduce((a, r) => a + world.regions.get(r)!.towers.length, 0);
  while (groups.size > QUARTERS) {
    /* The parents, the one with the fewest houses first; one that is the city itself only when nothing else is left. */
    const up = new Map<RegionId, RegionId[]>();
    for (const id of groups.keys()) { if (id === home) continue; const p = world.regions.get(id)?.parent; if (p !== null && p !== undefined) { const l = up.get(p); if (l === undefined) up.set(p, [id]); else l.push(id); } }
    const all = [...up].filter(([p, l]) => p !== home && (l.length > 1 || !groups.has(p))).map(([p, l]) => ({ p, l, n: l.reduce((a, id) => a + size(groups.get(id)!), 0) })).sort((a, b) => a.n - b.n || (a.p < b.p ? -1 : 1));
    if (all.length > 0) { const { p, l } = all[0]!; const of = [...(groups.get(p) ?? []), ...l.flatMap((id) => groups.get(id)!)]; for (const id of l) groups.delete(id); groups.set(p, of); continue; }
    /* Side by side in the city itself: the smallest joins its nearest neighbour. */
    const ids = [...groups.keys()].sort((a, b) => size(groups.get(a)!) - size(groups.get(b)!) || (a < b ? -1 : 1)), least = ids[0]!, at = index.regions.get(least)!;
    let best = ids[1]!, near = Infinity;
    for (const id of ids.slice(1)) { const o = index.regions.get(id)!, d = len(o.x - at.x, o.y - at.y) + size(groups.get(id)!) * 4; if (d < near) { near = d; best = id; } }
    groups.set(best, [...groups.get(best)!, ...groups.get(least)!]); groups.delete(least);
  }
  return [...groups].map(([id, of]) => ({ id, of }));
}

/**
 * From the map to the country: first one factor for all, then every city is drawn to its neighbours of the map until they touch. Only sums, products and roots,
 * in the order of the cities, so it is the same everywhere. Returns the factor.
 */
function gather(made: Made, raw: readonly { readonly x: number; readonly y: number; readonly r: number }[]): number {
  const n = made.length; if (n === 1) { made[0]!.x = 0; made[0]!.y = 0; return Math.min(1.5, Math.max(0.05, (made[0]!.r + 200) / Math.max(1, raw[0]!.r))); }
  /* A tree of the shortest ways over all cities, and who else lies so near that nobody stands between. */
  const ties: (readonly [a: number, b: number])[] = [], cost = new Float64Array(n).fill(1e18), from = new Int32Array(n).fill(-1), inside = new Uint8Array(n); cost[0] = 0;
  const gap = (a: number, b: number): number => Math.max(1, len(raw[a]!.x - raw[b]!.x, raw[a]!.y - raw[b]!.y)) * (made[a]!.parent === made[b]!.parent ? 1 : made[a]!.top === made[b]!.top ? 1.3 : 1.6);
  const near: { k: number; d: number }[][] = raw.map((_, a) => raw.map((_o, k) => ({ k, d: k === a ? 1e18 : gap(a, k) })).sort((p, q) => p.d - q.d || p.k - q.k).slice(0, 8));
  for (let turn = 0; turn < n; turn += 1) { let at = -1; for (let k = 0; k < n; k += 1) if (inside[k] === 0 && (at < 0 || cost[k]! < cost[at]!)) at = k; inside[at] = 1; if (from[at]! >= 0) ties.push([from[at]!, at]); for (let k = 0; k < n; k += 1) if (inside[k] === 0) { const d = gap(at, k); if (d < cost[k]!) { cost[k] = d; from[k] = at; } } }
  const had = new Set(ties.map(([a, b]) => (a < b ? a * n + b : b * n + a)));
  near.forEach((list, a) => { for (const { k, d } of list) { const key = a < k ? a * n + k : k * n + a; if (had.has(key) || list.some((o) => o.k !== k && o.d < d && gap(o.k, k) < d)) continue; had.add(key); ties.push([a, k]); } });
  const want = ties.map(([a, b]) => touchOf(made[a]!, made[b]!) / Math.max(1, len(raw[a]!.x - raw[b]!.x, raw[a]!.y - raw[b]!.y))).sort((a, b) => a - b), scale = Math.min(1.5, Math.max(0.02, want[want.length >> 1]!));
  made.forEach((c, i) => { c.x = raw[i]!.x * scale; c.y = raw[i]!.y * scale; });
  const big = Math.max(...made.map((c) => c.body)), sets = [...new Map(made.map((c) => [c.parent, made.filter((o) => o.parent === c.parent)])).values()].filter((l) => l.length > 2);
  for (let turn = 0; turn < 460; turn += 1) {
    /* Drawn together, less and less; at the end they only make room for each other. */
    const pull = turn < 340 ? 0.3 * (1 - turn / 400) : 0;
    if (pull > 0) for (const [i, k] of ties) {
      const a = made[i]!, b = made[k]!, dx = b.x - a.x, dy = b.y - a.y, d = Math.max(0.01, len(dx, dy)), over = d - touchOf(a, b); if (over <= 0) continue;
      const m = (b.body * b.body) / (a.body * a.body + b.body * b.body), f = (Math.min(over, big) * pull * 0.5) / d; a.x += dx * f * m; a.y += dy * f * m; b.x -= dx * f * (1 - m); b.y -= dy * f * (1 - m);
    }
    /* What belongs together gathers a little round its middle. */
    if (pull > 0) for (const list of [made, ...sets]) { let x = 0, y = 0, m = 0; for (const c of list) { const a = c.body * c.body; x += c.x * a; y += c.y * a; m += a; } x /= m; y /= m; const f = pull * (list === made ? 0.05 : 0.07); for (const c of list) { c.x += (x - c.x) * f; c.y += (y - c.y) * f; } }
    const at = new Squares(big * 2 + 60); made.forEach((c, i) => at.add(c.x, c.y, i));
    let moved = false;
    made.forEach((a, i) => at.each(a.x, a.y, big + a.body + 50, (k) => {
      if (k <= i) return;
      const b = made[k]!; let dx = b.x - a.x, dy = b.y - a.y, d = len(dx, dy); if (d < 0.01) { dx = 1; dy = 0; d = 1; }
      const over = touchOf(a, b) - d; if (over <= 0.5) return;
      const m = (b.body * b.body) / (a.body * a.body + b.body * b.body), f = over * 0.7; moved = true;
      a.x -= (dx / d) * f * m; a.y -= (dy / d) * f * m; b.x += (dx / d) * f * (1 - m); b.y += (dy / d) * f * (1 - m);
    }));
    if (!moved && pull === 0) break;
  }
  let mx = 0, my = 0, m = 0; for (const c of made) { mx += c.x * c.houses; my += c.y * c.houses; m += c.houses; }
  for (const c of made) { c.x = Math.round(c.x - mx / m); c.y = Math.round(c.y - my / m); }
  return scale;
}

/** `kept`: cities that have a place stay there, with the quarters they have. */
export function townWorldOf(index: MapIndex, level: number, kept: KeptTown | null = null): TownWorld {
  const { world } = index, had: (KeptCity | undefined)[] = [], made: { -readonly [K in keyof City]: City[K] }[] = [], cityOf = new Map<RegionId, number>();
  const under = (id: RegionId): RegionId[] => { const r = world.regions.get(id)!; return [...(r.towers.length > 0 ? [id] : []), ...r.regions.flatMap(under)]; };
  const topOf = (id: RegionId): RegionId => { let at = id; for (;;) { const p = world.regions.get(at)?.parent ?? null; if (p === null) return at; at = p; } };
  const raw: { x: number; y: number; r: number }[] = [];
  for (const c of cut(world, level)) {
    const regions = c.alone ? [c.id] : under(c.id); if (regions.length === 0) continue;
    const at = index.regions.get(c.id)!, n = made.length;
    let houses = 0, high = 0, mx = 0, my = 0;
    for (const r of regions) for (const t of world.regions.get(r)!.towers) { const o = world.towers.get(t)!; houses += 1; high += o.height; mx += o.x; my += o.y; cityOf.set(r, n); }
    const old = kept?.cities.get(c.id), cut_ = old === undefined ? quartersOf(index, regions, c.id) : stayed(old, regions); had.push(old);
    const quarters: TownQuarter[] = cut_.map(({ id, of }) => {
      const q = index.regions.get(id) ?? { x: 0, y: 0 };
      return { id, x: q.x, y: -q.y, towers: of.flatMap((r) => world.regions.get(r)!.towers).map((t) => { const o = world.towers.get(t)!; return { id: t, needs: [...new Set(o.entrances.flatMap((e) => e.needs))].filter((v) => v !== t), height: o.height, above: world.above.get(t)?.length ?? 0 }; }) };
    });
    /* A city of the towers above the level stands where they stand. */
    raw.push(c.alone ? { x: mx / houses, y: -my / houses, r: at.r * 0.3 } : { x: at.x, y: -at.y, r: at.r });
    made.push({ n, id: c.id, parent: c.alone ? c.id : world.regions.get(c.id)!.parent, top: topOf(c.id), regions, quarters, of: cut_.map((q) => q.of), houses, x: 0, y: 0, body: 0, r: old?.r ?? 0, high: high / houses, rank: 0, main: old !== undefined ? old.main : quarters.reduce((a, q, i) => (q.towers.length > quarters[a]!.towers.length ? i : a), 0) });
  }
  for (const c of made) { c.body = bodyOf(c.quarters.map((q) => q.towers.length)); c.r = Math.max(c.r, reachOf(c.body)); }
  if (made.length === 0) return { level, cities: [], around: [], roads: [], cityOf, scale: 1, seat: -1, x: 0, y: 0, r: 400 };

  if (had.some((o) => o !== undefined)) return around_(index, level, made, kept!.scale, cityOf, (made_) => { beside(made_, raw, had, kept!.scale); return made_.findIndex((c) => c.id === kept!.seat); });

  const scale = gather(made, raw);
  return around_(index, level, made, scale, cityOf, () => -1);
}

type Made = { -readonly [K in keyof City]: City[K] }[];
/** The quarters of a city that stands; a region that is new there is a quarter of its own. */
function stayed(old: KeptCity, regions: readonly RegionId[]): { id: RegionId; of: RegionId[] }[] {
  const here = new Set(regions), known = new Set(old.of.flat()), out = old.plan.quarters.map((q, i) => ({ id: q.id, of: (old.of[i] ?? []).filter((r) => here.has(r)) }));
  return [...out, ...regions.filter((r) => !known.has(r)).map((r) => ({ id: r, of: [r] }))];
}
/** Cities that have a place stand there; a new one comes where it lies on the map beside the nearest of them, and looks for room. */
function beside(made: Made, raw: readonly { readonly x: number; readonly y: number }[], had: readonly (KeptCity | undefined)[], scale: number): void {
  made.forEach((c, i) => { const o = had[i]; if (o !== undefined) { c.x = o.x; c.y = o.y; } });
  const fresh = made.filter((c) => had[c.n] === undefined);
  for (const c of fresh) {
    let best = -1, least = Infinity; had.forEach((o, i) => { if (o === undefined) return; const d = len(raw[i]!.x - raw[c.n]!.x, raw[i]!.y - raw[c.n]!.y); if (d < least) { least = d; best = i; } });
    c.x = made[best]!.x + (raw[c.n]!.x - raw[best]!.x) * scale + 1; c.y = made[best]!.y + (raw[c.n]!.y - raw[best]!.y) * scale;
  }
  for (let turn = 0; turn < 300; turn += 1) {
    let moved = false;
    for (const a of fresh) for (const b of made) {
      if (a === b) continue; let dx = a.x - b.x, dy = a.y - b.y, d = len(dx, dy); if (d < 0.01) { dx = 1; dy = 0; d = 1; }
      /* What stands already was not laid out for this neighbour: a little more room. */
      const over = touchOf(a, b) + (had[b.n] === undefined ? 0 : 0.14 * b.body + 30) - d; if (over <= 1) continue; moved = true;
      /* A little to the side as well, so that it does not go to and fro between two. */
      const k = had[b.n] === undefined ? 0.4 : 0.8, s = turn > 40 ? 0.3 : 0; a.x += ((dx - dy * s) / d) * over * k; a.y += ((dy + dx * s) / d) * over * k;
    }
    if (!moved) break;
  }
  for (const c of fresh) { c.x = Math.round(c.x); c.y = Math.round(c.y); }
}

/** The lands around: in the middle of their cities; and the roads. */
function around_(index: MapIndex, level: number, made: Made, scale: number, cityOf: Map<RegionId, number>, seated: (made: Made) => number): TownWorld {
  const { world } = index, held = seated(made);
  const inside = new Map<RegionId, number[]>();
  made.forEach((c, i) => { for (let p = c.parent; p !== null; p = world.regions.get(p)?.parent ?? null) { const l = inside.get(p); if (l === undefined) inside.set(p, [i]); else l.push(i); } });
  const middle = (list: readonly number[]): { x: number; y: number; r: number; seat: number } => {
    let x = 0, y = 0, w = 0; for (const i of list) { const c = made[i]!; x += c.x * c.houses; y += c.y * c.houses; w += c.houses; } x /= w; y /= w;
    let r = 0, seat = list[0]!, least = Infinity; for (const i of list) { const c = made[i]!, d = len(c.x - x, c.y - y); r = Math.max(r, d + c.r); const v = d - c.r * 1.5; if (v < least) { least = v; seat = i; } }
    return { x, y, r, seat };
  };
  const around: Around[] = [...inside].map(([id, list]) => ({ id, depth: index.regions.get(id)!.depth, parent: world.regions.get(id)!.parent, ...middle(list) })).sort((a, b) => a.depth - b.depth || (a.id < b.id ? -1 : 1));
  const whole = middle(made.map((_, i) => i));
  /* The market of a land is larger, that of the world the largest. */
  for (const a of around) made[a.seat]!.rank = 1;
  const seat = held >= 0 ? held : whole.seat;
  made[seat]!.rank = 2;
  for (const c of made) if (c.rank > 0) c.quarters = c.quarters.map((q, i) => (i === c.main ? { ...q, rank: c.rank } : q));
  return { level, cities: made, around, roads: roadsOf(index, made, cityOf), cityOf, scale, seat, x: whole.x, y: whole.y, r: whole.r };
}

/** Needs between cities go along short ways from neighbour to neighbour; where many go, the road is a trade road. */
function roadsOf(index: MapIndex, cities: readonly City[], cityOf: ReadonlyMap<RegionId, number>): Road[] {
  const { world } = index, needs = new Map<number, Map<number, number>>(), home = (t: TowerId): number | undefined => { const r = world.towers.get(t)?.region; return r === undefined ? undefined : cityOf.get(r); };
  for (const t of world.towers.values()) {
    const a = home(t.id); if (a === undefined) continue;
    for (const n of new Set(t.entrances.flatMap((e) => e.needs))) { const b = home(n); if (b === undefined || b === a || cities[a]!.top !== cities[b]!.top) continue; const i = Math.min(a, b), k = Math.max(a, b); let m = needs.get(i); if (m === undefined) needs.set(i, m = new Map()); m.set(k, (m.get(k) ?? 0) + 1); }
  }
  if (needs.size === 0) return [];
  /* Who lies beside whom: nobody nearer to both (on land). */
  const near = cities.map((a) => cities.filter((b) => b.n !== a.n && b.top === a.top).map((b) => ({ b: b.n, d: len(a.x - b.x, a.y - b.y) })).sort((p, q) => p.d - q.d || p.b - q.b).slice(0, 9));
  const ties = near.map((list, a) => list.filter(({ b, d }) => !list.some((o) => o.b !== b && o.d < d && len(cities[o.b]!.x - cities[b]!.x, cities[o.b]!.y - cities[b]!.y) < d * 0.98 && o.d + len(cities[o.b]!.x - cities[b]!.x, cities[o.b]!.y - cities[b]!.y) < d * 1.5)).map(({ b, d }) => ({ a, b, d })));
  const to = cities.map(() => new Map<number, number>()); for (const l of ties) for (const { a, b, d } of l) { to[a]!.set(b, d); to[b]!.set(a, d); }
  const load = new Map<string, number>();
  for (const [from, goals] of needs) {
    const cost = new Map<number, number>([[from, 0]]), back = new Map<number, number>(), open = new Set<number>([from]), left = new Set(goals.keys());
    while (open.size > 0 && left.size > 0) {
      let at = -1, least = Infinity; for (const n of open) { const v = cost.get(n)!; if (v < least) { least = v; at = n; } }
      open.delete(at); left.delete(at);
      for (const [n, d] of to[at]!) { const v = least + d; if (v < (cost.get(n) ?? Infinity)) { cost.set(n, v); back.set(n, at); open.add(n); } }
    }
    for (const [goal, count] of goals) for (let at = goal; back.has(at);) { const b = back.get(at)!, k = at < b ? `${at}|${b}` : `${b}|${at}`; load.set(k, (load.get(k) ?? 0) + count); at = b; }
  }
  return [...load].map(([k, n]) => { const [a, b] = k.split('|').map(Number); return { a: a!, b: b!, needs: n }; }).sort((p, q) => p.a - q.a || p.b - q.b);
}
