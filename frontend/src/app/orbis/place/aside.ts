/**
 * ORBIS — WHERE THE THINGS OF AN UPPER LAYER ARE SHOWN. A base knows nothing of what lies above it, so it may later give a place
 * that somebody above has already taken. Then the base wins: what the upper layer put there moves aside, only in the picture of
 * that world, computed at every merge and always alike. Nothing of it is stored, and what is not in the way stays where it is.
 *
 *   1. further land of this layer for lower regions, from the outside in: kept if still free, else left out;
 *   2. its regions in lower regions (or in the sea) and its towers in lower regions, if still free;
 *   3. the others: a region with everything in it as a whole, a tower alone, to the nearest free place, found exactly as for new
 *      things. A lower region without room gets a further circle, in this picture only.
 */

import type { RegionId, TowerId } from '../core/types';
import { Ground, moved, type GroundOf, type GroundRegion } from './ground';
import { chance, middleOf, type Circle, type Point } from './shapes';

/** The world beneath, as shown. `aside`: how far a region stands from where it is stored. */
export interface Below extends GroundOf { readonly regions: ReadonlyMap<RegionId, GroundRegion & { readonly aside?: Point }> }
/** One layer as stored. `regions`: the parents before their subregions. */
export interface Upper {
  readonly regions: readonly { readonly id: RegionId; readonly parent: RegionId | null; readonly land: readonly Circle[] }[];
  readonly further: readonly { readonly region: RegionId; readonly land: readonly Circle[] }[];
  /** Only those in lower regions. */
  readonly towers: readonly { readonly id: TowerId; readonly region: RegionId; readonly x: number; readonly y: number }[];
}
export interface Shown {
  /** How far the regions of the layer stand from where they are stored; missing: not at all. */
  readonly aside: ReadonlyMap<RegionId, Point>;
  /** Land that lower regions have more in this world. */
  readonly further: ReadonlyMap<RegionId, readonly Circle[]>;
  /** The places of the towers given. */
  readonly towers: ReadonlyMap<TowerId, Point>;
}

const NONE: Point = { x: 0, y: 0 };
const byId = (a: { readonly id: string }, b: { readonly id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function showUpper(below: Below, upper: Upper): Shown {
  const ground = new Ground(below);
  const asideOf = (id: RegionId | null): Point => (id === null ? NONE : below.regions.get(id)?.aside ?? NONE);

  const depth = (id: RegionId): number => { let n = 0; for (let at: RegionId | null = id; at !== null; at = below.regions.get(at)?.parent ?? null) n += 1; return n; };
  const further = upper.further.map((f) => ({ ...f, id: f.region, depth: depth(f.region) })).sort((a, b) => a.depth - b.depth || byId(a, b));
  for (const f of further) for (const c of moved(f.land, asideOf(f.region))) {
    if (ground.fits(below.regions.get(f.region)?.parent ?? null, [c], 0, 0, f.region, 0)) ground.extend(f.region, c);
  }

  const aside = new Map<RegionId, Point>();
  const say = (id: RegionId, by: Point): void => { if (by.x !== 0 || by.y !== 0) aside.set(id, by); };
  const roots = upper.regions.filter((r) => r.parent === null || below.regions.has(r.parent));
  const late: typeof roots = [];
  for (const r of roots) {
    const by = asideOf(r.parent);
    if (!ground.fits(r.parent, r.land, by.x, by.y, undefined, 0)) { late.push(r); continue; }
    ground.found(r.id, r.parent, moved(r.land, by));
    say(r.id, by);
  }

  const towers = new Map<TowerId, Point>();
  const crowded: { id: TowerId; region: RegionId; at: Point }[] = [];
  for (const t of upper.towers) {
    const by = asideOf(t.region);
    const at = { x: t.x + by.x, y: t.y + by.y };
    if (ground.open(t.region, at.x, at.y)) { ground.stand(t.region, at); towers.set(t.id, at); } else crowded.push({ id: t.id, region: t.region, at });
  }

  for (const r of late.sort(byId)) {
    const middle = middleOf(r.land);
    const to = asideOf(r.parent);
    const by = ground.spotFor(r.parent, r.land, { x: middle.x + to.x, y: middle.y + to.y }, chance(r.id));
    ground.found(r.id, r.parent, moved(r.land, by));
    say(r.id, by);
  }
  const many = new Map<RegionId, number>();
  for (const t of crowded) many.set(t.region, (many.get(t.region) ?? 0) + 1);
  for (const [region, n] of [...many].sort(([a], [b]) => (a < b ? -1 : 1))) ground.prepare(region, n);
  for (const t of crowded.sort(byId)) towers.set(t.id, ground.settle(t.region, t.at, chance(t.id)));

  for (const r of upper.regions) if (r.parent !== null && !below.regions.has(r.parent)) say(r.id, aside.get(r.parent) ?? NONE);
  return { aside, further: ground.added, towers };
}
