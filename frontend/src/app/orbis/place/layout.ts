/**
 * ORBIS — LAND FOR NEW REGIONS, from the inside out: a region without subregions is a few circles grown into each other; one with
 * subregions first lays them side by side, in the author's order, and then gets a shore around all of them. So a part of a world
 * is finished in itself (around the point 0/0) and is then put down as a whole.
 */

import type { RegionId } from '../core/types';
import { areaOf, chance, direction, Discs, LAND_GAP, middleOf, more, ROOM, ROOM_MIN, SHORE, shifted, Spiral, type Circle, type Point } from './shapes';

export interface NewRegion { readonly id: RegionId; /** Towers directly in it. */ readonly towers: number; readonly regions: readonly NewRegion[] }
export interface Laid { readonly id: RegionId; readonly land: readonly Circle[]; readonly regions: readonly { readonly laid: Laid; readonly by: Point }[] }

/** Land for so many towers: a middle and three to five bays around it, no two regions alike. */
export function blob(id: RegionId, towers: number): Circle[] {
  const seed = chance(id);
  const parts: Circle[] = [{ x: 0, y: 0, r: 1 }];
  const bays = 3 + Math.floor(more(seed, 1) * 3);
  for (let k = 0; k < bays; k += 1) {
    const to = direction((k + 0.7 * more(seed, k + 10)) / bays + more(seed, 2));
    const far = 0.6 + 0.5 * more(seed, k + 20);
    parts.push({ x: to.x * far, y: to.y * far, r: 0.45 + 0.35 * more(seed, k + 30) });
  }
  /* The shape is made at a size of 1; `areaOf` needs whole steps, so it is measured at 1,000. */
  const unit = Math.sqrt(areaOf(parts.map((c) => ({ x: c.x * 1000, y: c.y * 1000, r: c.r * 1000 })))) / 1000;
  const scale = Math.sqrt(towers * ROOM) / unit;
  /* The strip along the shore in which no tower stands comes on top. */
  return parts.map((c) => ({ x: Math.round(c.x * (scale + SHORE)), y: Math.round(c.y * (scale + SHORE)), r: Math.ceil(c.r * scale + SHORE) }));
}

/** Pieces side by side around 0/0, each near the one before it: where each one goes. */
function pack(pieces: readonly (readonly Circle[])[], seed: number): Point[] {
  const taken = new Discs<number>();
  const turn = direction(more(seed, 3));
  const long = 1 + 0.35 * more(seed, 4);
  const out: Point[] = [];
  /** Within `far` there was no room for a piece of this size. */
  let full = { r: Infinity, far: 0 };
  let last: Point | null = null;
  pieces.forEach((land, i) => {
    const size = middleOf(land);
    const spiral = new Spiral(Math.max(20, size.r * 0.12), more(seed, i + 100));
    const from = size.r >= full.r * 0.95 ? full.far * 0.92 : 0;
    let first = Infinity;
    let best: Point = { x: 0, y: 0 };
    let least = Infinity;
    for (;;) {
      spiral.next();
      if (spiral.far < from) continue;
      if (spiral.far > first * 1.15) break;
      const a = spiral.dx * long;
      const b = spiral.dy / long;
      const x = Math.round(a * turn.x - b * turn.y);
      const y = Math.round(a * turn.y + b * turn.x);
      const cost: number = spiral.far + (last === null ? 0 : 0.25 * Math.sqrt((last.x - x) ** 2 + (last.y - y) ** 2));
      if (cost >= least || land.some((c) => taken.hits(c.x + x - size.x, c.y + y - size.y, c.r, LAND_GAP))) continue;
      if (first === Infinity) first = spiral.far;
      least = cost;
      best = { x, y };
    }
    full = { r: size.r, far: first };
    last = best;
    const by = { x: best.x - size.x, y: best.y - size.y };
    for (const c of land) taken.add(shifted(c, by.x, by.y), i);
    out.push(by);
  });
  return out;
}

/** A shore around the pieces: few circles, each piece's circles lying each in one of them, wide enough to close the gaps between. */
function around(pieces: readonly (readonly Circle[])[]): Circle[] {
  const sizes = pieces.map((land) => middleOf(land).r).sort((a, b) => a - b);
  const wide = LAND_GAP + 0.2 * (sizes[Math.floor(sizes.length / 2)] ?? 0);
  const out: Circle[] = [];
  for (const c of pieces.flat().sort((a, b) => b.r - a.r || a.x - b.x || a.y - b.y)) {
    const need = c.r + LAND_GAP;
    if (out.some((o) => need <= o.r && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 <= (o.r - need) ** 2)) continue;
    out.push({ x: c.x, y: c.y, r: Math.ceil(c.r * 1.12 + wide) });
  }
  return out;
}

export function layout(region: NewRegion): Laid {
  if (region.regions.length === 0) return { id: region.id, land: blob(region.id, Math.max(ROOM_MIN, region.towers)), regions: [] };
  const seed = chance(region.id);
  const kids = region.regions.map(layout);
  const pieces: (readonly Circle[])[] = kids.map((k) => k.land);
  /* Its own towers get an open field among the subregions. */
  const field = region.towers === 0 ? -1 : Math.floor(more(seed, 5) * (pieces.length + 1));
  if (field >= 0) pieces.splice(field, 0, blob(`${region.id}/field`, region.towers * 1.1 + 2));
  const at = pack(pieces, seed);
  const land = around(pieces.map((p, i) => p.map((c) => shifted(c, at[i]!.x, at[i]!.y))));
  if (field >= 0) at.splice(field, 1);
  return { id: region.id, land, regions: kids.map((laid, i) => ({ laid, by: at[i]! })) };
}
