/**
 * ORBIS TOWN — PLACES THAT ARE KEPT (pure): what the store holds of a town (`WorldEntry.town`, `store/town.ts`), and how a kept town grows. A house that has
 * a place keeps it: new towers go into the gardens of their quarter; where none is left, or for a new region, a suburb is laid at the nearest free edge of
 * the city; a new city finds room between the others. Only whoever may change the world lays it out anew, by hand.
 *
 * The places of the two maps are others and are never touched; what somebody has learned hangs on the tower, not on its place.
 */

import { isObject } from '../../../core/jsonKit';
import type { TownHead } from '../../content/content';
import type { RegionId, TowerId } from '../../core/types';
import type { World } from '../../world/world';
import type { City, TownWorld } from './cities';
import { gateway, moved } from './cover';
import { KINDS, type Kind } from './houses';
import { addTowers, layTown, type Lane, type Market, type Plot, type TownPlan, type TownQuarter } from './plan';

export interface KeptCity { readonly id: RegionId; readonly x: number; readonly y: number; readonly r: number; readonly main: number; /** In the units and at the place of the town world. */ readonly plan: TownPlan; /** The regions of each quarter. */ readonly of: readonly (readonly RegionId[])[] }
export interface KeptTown { readonly level: number; readonly variant: number; readonly scale: number; readonly seat: RegionId; readonly cities: ReadonlyMap<RegionId, KeptCity> }
/** What is to be planned of one city; the answer lies at its place in the country. */
export interface Ask { readonly x: number; readonly y: number; readonly quarters: readonly TownQuarter[]; readonly variant: number; readonly kept?: KeptCity; /** Other cities, which are not built over, and the body of each. */ readonly others: readonly (readonly [x: number, y: number, r: number])[]; readonly body: number }

const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);

/** The highest layer that keeps places; what it says holds for the whole world. */
export function headOf(world: World): { readonly head: TownHead; readonly layer: number } | null {
  for (let i = world.layers.length - 1; i >= 0; i -= 1) { const head = world.layers[i]!.world.town; if (head !== undefined) return { head, layer: i }; }
  return null;
}

/* -- Growing --------------------------------------------------------------------------------------------------------------------- */

export function planFor(a: Ask): TownPlan {
  return a.kept === undefined ? moved(layTown(a.quarters, a.variant, { x: a.x, y: a.y, body: a.body, others: a.others }), a.x, a.y) : grow(a.kept, a.quarters, a.variant, a.others);
}
/** Sixteen directions: whole numbers, so that every device goes the same way. */
const ROUND = [[100, 0], [92, 38], [71, 71], [38, 92], [0, 100], [-38, 92], [-71, 71], [-92, 38], [-100, 0], [-92, -38], [-71, -71], [-38, -92], [0, -100], [38, -92], [71, -71], [92, -38]] as const;

/** `quarters`: those that are kept, in their order, then the new ones. */
function grow(kept: KeptCity, quarters: readonly TownQuarter[], variant: number, others: Ask['others']): TownPlan {
  const here = new Set(quarters.flatMap((q) => q.towers.map((t) => t.id))), root = (q: number): number => kept.plan.quarters[q]?.home ?? q;
  const at = new Map([...kept.plan.at].filter(([id]) => here.has(id)));
  let plan: TownPlan = { ...kept.plan, at, plots: kept.plan.plots.map((p) => (p.tower !== null && !here.has(p.tower) ? { ...p, tower: null, kind: undefined } : p)) };
  if (at.size < here.size) {
    /* Gardens of a suburb belong to the region it was laid for. */
    const as = addTowers({ ...plan, plots: plan.plots.map((p) => ({ ...p, quarter: root(p.quarter) })) }, quarters.map((q, i) => (i < kept.plan.quarters.length ? q : { ...q, towers: [] })));
    plan = { ...plan, at: as.at, plots: plan.plots.map((p, i) => ({ ...p, tower: as.plots[i]!.tower })) };
  }
  quarters.forEach((q, i) => {
    const rest = q.towers.filter((t) => !plan.at.has(t.id)); if (rest.length === 0) return;
    plan = suburb(plan, { ...q, towers: rest }, i < kept.plan.quarters.length ? i : undefined, variant, others);
  });
  return plan;
}

/** A small town of its own beside the city, as near as there is room to what it needs, and a lane to it. */
function suburb(city: TownPlan, quarter: TownQuarter, home: number | undefined, variant: number, others: Ask['others']): TownPlan {
  const small = layTown([quarter], variant), needs = quarter.towers.flatMap((t) => t.needs).flatMap((n) => { const i = city.at.get(n); return i === undefined ? [] : [city.plots[i]!]; });
  const m = home === undefined ? null : city.quarters[home]!.market, goal = m !== null ? [m.x, m.y] as const : needs.length > 0 ? [needs.reduce((a, p) => a + p.x, 0) / needs.length, needs.reduce((a, p) => a + p.y, 0) / needs.length] as const : [city.x, city.y] as const;
  const bits = city.lanes.flatMap((l) => l.line), clear = (ox: number, oy: number): boolean => {
    for (const [x, y, r] of others) if (len(ox - x, oy - y) < r + small.r + 40) return false;
    for (const p of small.plots) { const x = p.x - small.x + ox, y = p.y - small.y + oy; for (const o of city.plots) if ((o.x - x) ** 2 + (o.y - y) ** 2 < 40 * 40) return false; for (const b of bits) if ((b[0] - x) ** 2 + (b[1] - y) ** 2 < 26 * 26) return false; }
    for (const l of small.lanes) for (const b of l.line) for (const o of city.plots) if ((o.x - b[0] + small.x - ox) ** 2 + (o.y - b[1] + small.y - oy) ** 2 < 26 * 26) return false;
    for (const q of city.quarters) if (len(q.market.x - ox, q.market.y - oy) < q.market.r + small.r * 0.6) return false;
    return true;
  };
  let best: readonly [number, number] | null = null, least = Infinity;
  for (const crowded of [false, true]) {
    for (const [dx, dy] of ROUND) for (let d = small.r * 0.5; d < city.r + small.r + 3000; d += 14) {
      const x = Math.round(city.x + (dx * d) / 100), y = Math.round(city.y + (dy * d) / 100), v = d * 0.6 + len(x - goal[0], y - goal[1]); if (v >= least) continue;
      if (crowded ? len(x - city.x, y - city.y) > city.r + small.r : clear(x, y)) { best = [x, y]; least = v; break; }
    }
    if (best !== null) break;
  }
  const s = moved(small, ...(best ?? [Math.round(city.x + city.r + small.r + 30), Math.round(city.y)])), n = city.quarters.length, from = city.plots.length;
  /* The lane that leads there: from the nearest of its own. */
  let way: readonly (readonly [number, number])[] = [], short = Infinity;
  for (const l of s.lanes) for (const p of [l.line[0]!, l.line[l.line.length - 1]!]) { const g = gateway(city, p[0], p[1]); if (g.length < 2) continue; const v = len(g[1]![0] - p[0], g[1]![1] - p[1]); if (v < short) { short = v; way = g; } }
  const lanes: Lane[] = [...city.lanes, ...s.lanes.map((l) => ({ ...l, between: l.between.map((b) => b + n) })), ...(way.length < 2 ? [] : [{ kind: 'lane' as const, half: 3.6, line: way.map(([x, y]) => [Math.round(x * 4) / 4, Math.round(y * 4) / 4] as const), needs: 0, between: [n] }])];
  const plots = [...city.plots, ...s.plots.map((p) => ({ ...p, quarter: n, far: p.far + Math.round(len(s.x - city.x, s.y - city.y)) }))], at = new Map(city.at); for (const [id, i] of s.at) at.set(id, i + from);
  return { quarters: [...city.quarters, ...s.quarters.map((q) => (home === undefined ? q : { ...q, home }))], plots, lanes, at, x: city.x, y: city.y, r: Math.max(city.r, Math.ceil(len(s.x - city.x, s.y - city.y) + s.r)) };
}

/* -- From what is shown to what is kept ------------------------------------------------------------------------------------------- */

/** `kinds`: which house each tower is, so that it stays that house. */
export function keptFrom(town: TownWorld, plans: ReadonlyMap<number, TownPlan>, variant: number, kinds: (id: TowerId, plan: TownPlan) => Kind): KeptTown {
  const cities = new Map<RegionId, KeptCity>();
  for (const c of town.cities) {
    const plan = plans.get(c.n); if (plan === undefined) continue;
    const of = plan.quarters.map((q) => (q.home !== undefined ? [] : c.of[c.quarters.findIndex((o) => o.id === q.id)] ?? [q.id]));
    cities.set(c.id, { id: c.id, x: c.x, y: c.y, r: Math.max(c.r, Math.ceil(plan.r)), main: c.main, of, plan: { ...plan, plots: plan.plots.map((p) => (p.tower === null ? p : { ...p, kind: p.kind ?? kinds(p.tower, plan) })) } });
  }
  return { level: town.level, variant, scale: town.scale, seat: town.cities[town.seat]?.id ?? '', cities };
}
/** How many houses would stand elsewhere, and how many have no place yet. */
export function changeOf(was: KeptTown | null, now: KeptTown): { readonly houses: number; readonly moved: number } {
  const old = new Map<TowerId, readonly [number, number]>(); for (const c of was?.cities.values() ?? []) for (const [id, i] of c.plan.at) old.set(id, [c.plan.plots[i]!.x, c.plan.plots[i]!.y]);
  let houses = 0, n = 0; for (const c of now.cities.values()) for (const [id, i] of c.plan.at) { houses += 1; const o = old.get(id), p = c.plan.plots[i]!; if (o === undefined || len(o[0] - p.x, o[1] - p.y) > 1) n += 1; }
  return { houses, moved: n };
}
/** Is every tower of the world where it is kept? */
export function complete(world: World, kept: KeptTown, town: TownWorld): boolean {
  for (const t of world.towers.values()) { const n = t.region === undefined ? undefined : town.cityOf.get(t.region); if (n !== undefined && kept.cities.get(town.cities[n]!.id)?.plan.at.has(t.id) !== true) return false; }
  return true;
}
export const askFor = (town: TownWorld, n: number, kept: KeptTown | null, variant: number): Ask => {
  const c = town.cities[n]!, had = kept?.cities.get(c.id);
  return { x: c.x, y: c.y, quarters: c.quarters, variant, ...(had === undefined ? {} : { kept: had }), body: c.body,
    others: town.cities.filter((o: City) => o.n !== n && len(o.x - c.x, o.y - c.y) < (had === undefined ? (o.body + c.body) * 1.3 + 60 : o.r + c.r + 3600)).map((o: City) => [o.x, o.y, had === undefined ? o.body : o.r] as const) };
};

/* -- As text: small whole numbers, each city from its own middle ------------------------------------------------------------------- */

const LANES = ['road', 'street', 'lane'] as const, WIDE = 12, HOUSES = 3000;
const cut = (id: string): readonly [string, number] => { const i = id.lastIndexOf(':'); return [id.slice(0, i), Number(id.slice(i + 1))]; };
const q4 = (v: number): number => Math.round(v * 4);

export function pack(kept: KeptTown): { readonly head: Omit<TownHead, 'parts' | 'at' | 'was'>; readonly parts: readonly string[] } {
  const parts: string[] = []; let cities: unknown[] = [], layers: string[] = [], houses = 0;
  const end = (): void => { if (cities.length > 0) parts.push(JSON.stringify({ v: 1, layers, cities })); cities = []; layers = []; houses = 0; };
  for (const c of kept.cities.values()) {
    const { plan } = c, p: number[] = [], l: unknown[] = [];
    for (const o of plan.plots) {
      let layer = -1, n = 0; if (o.tower !== null) { const [a, b] = cut(o.tower); layer = layers.indexOf(a); if (layer < 0) { layer = layers.length; layers.push(a); } n = b; }
      p.push(o.quarter, q4(o.x - c.x), q4(o.y - c.y), Math.round(o.dx * 1000), Math.round(o.dy * 1000), q4(o.w), q4(o.d), Math.round(o.far), layer, n, o.kind === undefined ? -1 : KINDS.indexOf(o.kind), 0);
    }
    for (const o of plan.lanes) { let x = 0, y = 0; const line: number[] = []; for (const [a, b] of o.line) { const u = q4(a - c.x), v = q4(b - c.y); line.push(u - x, v - y); x = u; y = v; } l.push([LANES.indexOf(o.kind), Math.round(o.half * 100), o.needs, o.between, line]); }
    const fine = (v: number): number => Math.round(v * 100);
    cities.push({ id: c.id, x: c.x, y: c.y, r: c.r, main: c.main, q: plan.quarters.map((q, i) => ({ id: q.id, of: c.of[i] ?? [], c: [fine(q.x - c.x), fine(q.y - c.y), fine(q.r), fine(q.high)], m: [fine(q.market.x - c.x), fine(q.market.y - c.y), fine(q.market.r), ...q.market.ring.flatMap(([x, y]) => [fine(x - c.x), fine(y - c.y)])], ...(q.home === undefined ? {} : { home: q.home }) })), p, l });
    houses += plan.at.size; if (houses >= HOUSES) end();
  }
  end();
  return { head: { level: kept.level, variant: kept.variant, scale: kept.scale, seat: kept.seat }, parts };
}

const numbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((n) => typeof n === 'string');
/** `null`: not to be understood; then nothing of it is used. */
export function unpack(head: TownHead, parts: readonly unknown[]): KeptTown | null {
  const cities = new Map<RegionId, KeptCity>();
  for (const part of parts) {
    if (!isObject(part) || part.v !== 1 || !strings(part.layers) || !Array.isArray(part.cities)) return null;
    const { layers } = part;
    for (const raw of part.cities as unknown[]) {
      if (!isObject(raw) || typeof raw.id !== 'string' || !numbers([raw.x, raw.y, raw.r, raw.main]) || !Array.isArray(raw.q) || !numbers(raw.p) || raw.p.length % WIDE !== 0 || !Array.isArray(raw.l)) return null;
      const x = raw.x as number, y = raw.y as number, r = raw.r as number, plots: Plot[] = [], at = new Map<TowerId, number>(), of: string[][] = [], lanes: Lane[] = [], quarters: TownPlan['quarters'][number][] = [];
      for (const q of raw.q as unknown[]) {
        if (!isObject(q) || typeof q.id !== 'string' || !strings(q.of) || !numbers(q.c) || q.c.length < 4 || !numbers(q.m) || q.m.length < 9) return null;
        const [a, b, c, high] = q.c as [number, number, number, number], m = q.m, ring: [number, number][] = []; for (let i = 3; i + 1 < m.length; i += 2) ring.push([x + m[i]! / 100, y + m[i + 1]! / 100]);
        const market: Market = { x: x + m[0]! / 100, y: y + m[1]! / 100, r: m[2]! / 100, ring };
        of.push(q.of); quarters.push({ id: q.id, x: x + a / 100, y: y + b / 100, r: c / 100, high: high / 100, market, ...(typeof q.home === 'number' ? { home: q.home } : {}) });
      }
      for (let i = 0; i < raw.p.length; i += WIDE) {
        const [quarter, px, py, dx, dy, w, d, far, layer, n, kind] = raw.p.slice(i, i + WIDE) as number[], tower = layer! < 0 ? null : `${layers[layer!]}:${n}`; if (quarters[quarter!] === undefined || (layer! >= 0 && layers[layer!] === undefined)) return null;
        if (tower !== null) at.set(tower, plots.length);
        plots.push({ quarter: quarter!, x: x + px! / 4, y: y + py! / 4, dx: dx! / 1000, dy: dy! / 1000, w: w! / 4, d: d! / 4, far: far!, tower, ...(KINDS[kind!] === undefined ? {} : { kind: KINDS[kind!]! }) });
      }
      for (const l of raw.l as unknown[]) {
        if (!Array.isArray(l) || LANES[l[0] as number] === undefined || !numbers(l[3]) || !numbers(l[4]) || !numbers([l[1], l[2]])) return null;
        const line: [number, number][] = []; let u = 0, v = 0; for (let i = 0; i + 1 < l[4].length; i += 2) { u += l[4][i]!; v += l[4][i + 1]!; line.push([x + u / 4, y + v / 4]); }
        if (line.length > 1) lanes.push({ kind: LANES[l[0] as number]!, half: (l[1] as number) / 100, needs: l[2] as number, between: l[3], line });
      }
      if (quarters.length === 0) return null;
      cities.set(raw.id, { id: raw.id, x, y, r, main: Math.min(quarters.length - 1, Math.max(0, raw.main as number)), of, plan: { quarters, plots, lanes, at, x, y, r } });
    }
  }
  return cities.size === 0 ? null : { level: head.level, variant: head.variant, scale: head.scale, seat: head.seat, cities };
}
