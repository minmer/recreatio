/**
 * ORBIS MAP — WHAT THERE IS TO SHOW (pure): the regions with a bounding circle each, the towers in a grid over the plane, so that
 * a picture of 100,000 towers asks only for the ones in sight. Built once per world; values of the learner are asked for later.
 */

import type { Circle } from '../../content/content';
import type { RegionId, TowerId } from '../../core/types';
import type { World } from '../../world/world';
import type { Box } from './camera';

export interface MapRegion {
  readonly id: RegionId;
  readonly parent: RegionId | null;
  /** 0: directly in the world (a continent). */
  readonly depth: number;
  readonly regions: readonly RegionId[];
  readonly land: readonly Circle[];
  /** A circle around all its land. */
  readonly x: number;
  readonly y: number;
  readonly r: number;
  /** A number from 0 to 1 that depends on the id alone: the shade of its land, the run of its coast. */
  readonly seed: number;
}

export const CELL = 480;

export interface MapIndex {
  readonly world: World;
  readonly regions: ReadonlyMap<RegionId, MapRegion>;
  readonly top: readonly RegionId[];
  readonly ids: readonly TowerId[];
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly at: ReadonlyMap<TowerId, number>;
  readonly grid: ReadonlyMap<number, readonly number[]>;
  /** The whole world with its coasts. */
  readonly bounds: Box;
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const cellKey = (cx: number, cy: number): number => (cx + 32768) * 65536 + (cy + 32768);

export function mapIndex(world: World): MapIndex {
  const n = world.towers.size;
  const ids: TowerId[] = new Array(n);
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const at = new Map<TowerId, number>();
  const grid = new Map<number, number[]>();
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const take = (x: number, y: number, r: number): void => {
    if (x - r < x0) x0 = x - r;
    if (y - r < y0) y0 = y - r;
    if (x + r > x1) x1 = x + r;
    if (y + r > y1) y1 = y + r;
  };
  let i = 0;
  for (const t of world.towers.values()) {
    ids[i] = t.id; xs[i] = t.x; ys[i] = t.y; at.set(t.id, i);
    const key = cellKey(Math.floor(t.x / CELL), Math.floor(t.y / CELL));
    const list = grid.get(key);
    if (list === undefined) grid.set(key, [i]); else list.push(i);
    take(t.x, t.y, 60);
    i += 1;
  }
  const regions = new Map<RegionId, MapRegion>();
  const walk = (id: RegionId, depth: number): void => {
    const region = world.regions.get(id);
    if (region === undefined || regions.has(id)) return;
    let land = region.land;
    /* A region without land of its own (a broken or half-made world) is drawn around its towers. */
    if (land.length === 0) land = region.towers.flatMap((t) => { const tower = world.towers.get(t); return tower === undefined ? [] : [{ x: tower.x, y: tower.y, r: 90 }]; });
    let sum = 0; let cx = 0; let cy = 0;
    for (const c of land) { const w = c.r * c.r; sum += w; cx += c.x * w; cy += c.y * w; take(c.x, c.y, c.r + 40); }
    cx = sum === 0 ? 0 : cx / sum; cy = sum === 0 ? 0 : cy / sum;
    let r = 0;
    for (const c of land) r = Math.max(r, Math.hypot(c.x - cx, c.y - cy) + c.r);
    regions.set(id, { id, parent: region.parent, depth, regions: region.regions, land, x: cx, y: cy, r, seed: seedOf(id) });
    for (const kid of region.regions) walk(kid, depth + 1);
  };
  for (const id of world.top) walk(id, 0);
  const bounds = x0 === Infinity ? { x0: -500, y0: -500, x1: 500, y1: 500 } : { x0, y0, x1, y1 };
  return { world, regions, top: world.top.filter((id) => regions.has(id)), ids, xs, ys, at, grid, bounds };
}

/** The grid cells a box touches, without walking through empty space when the box is large. */
function cells(index: MapIndex, box: Box, each: (list: readonly number[], whole: boolean) => void): void {
  const cx0 = Math.floor(box.x0 / CELL); const cx1 = Math.floor(box.x1 / CELL);
  const cy0 = Math.floor(box.y0 / CELL); const cy1 = Math.floor(box.y1 / CELL);
  const whole = (cx: number, cy: number): boolean => cx > cx0 && cx < cx1 && cy > cy0 && cy < cy1;
  if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > index.grid.size) {
    for (const [key, list] of index.grid) {
      const cx = Math.floor(key / 65536) - 32768; const cy = (key % 65536) - 32768;
      if (cx >= cx0 && cx <= cx1 && cy >= cy0 && cy <= cy1) each(list, whole(cx, cy));
    }
    return;
  }
  for (let cx = cx0; cx <= cx1; cx += 1) for (let cy = cy0; cy <= cy1; cy += 1) {
    const list = index.grid.get(cellKey(cx, cy));
    if (list !== undefined) each(list, whole(cx, cy));
  }
}

/** The towers in the box (their numbers in `ids`); `null` when there are more than `most`. */
export function towersIn(index: MapIndex, box: Box, most: number): number[] | null {
  let inside = 0;
  cells(index, box, (list, whole) => { if (whole) inside += list.length; });
  if (inside > most) return null;
  const out: number[] = [];
  cells(index, box, (list) => {
    if (out.length > most) return;
    for (const i of list) if (index.xs[i]! >= box.x0 && index.xs[i]! <= box.x1 && index.ys[i]! >= box.y0 && index.ys[i]! <= box.y1) out.push(i);
  });
  return out.length > most ? null : out;
}

/** The tower nearest to the point, no further than `reach` units. */
export function towerNear(index: MapIndex, x: number, y: number, reach: number): TowerId | null {
  let best: TowerId | null = null;
  let far = reach * reach;
  cells(index, { x0: x - reach, y0: y - reach, x1: x + reach, y1: y + reach }, (list) => {
    for (const i of list) {
      const d = (index.xs[i]! - x) ** 2 + (index.ys[i]! - y) ** 2;
      if (d <= far) { far = d; best = index.ids[i]!; }
    }
  });
  return best;
}

export const onLand = (region: MapRegion, x: number, y: number): boolean => region.land.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 <= c.r * c.r);

/** How far the coast of one circle lies outside it, and how uneven it is (world units, at `s` pixels per unit). */
export function coastOf(region: MapRegion, r: number, s: number): { readonly pad: number; readonly wave: number } {
  const wave = Math.min(r * 0.07, region.depth === 0 ? 260 : 22);
  /* From afar the circles of a continent are widened a few pixels more, so that they grow into one land without pin holes. */
  return { wave, pad: region.depth === 0 ? Math.max(34 + wave, 6 / s) : 10 };
}

/**
 * Does a box (world units) lie on no coastline: wholly on the land or wholly off it? Asked at a few points of the box; `margin`
 * is the width of the painted coast.
 */
export function offCoast(regions: readonly MapRegion[], box: Box, s: number, margin: number): boolean {
  /* How far a box is from a point: 0 inside it. */
  const off = (x: number, y: number): number => Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1));
  for (const region of regions) {
    const most = coastOf(region, 1e9, s);
    if (off(region.x, region.y) > region.r + most.pad + most.wave + margin) continue;
    /* Only the circles whose coast reaches the box; one that surely holds all of it settles the region. */
    const near: { x: number; y: number; in: number; out: number }[] = [];
    let held = false;
    for (const c of region.land) {
      const { pad, wave } = coastOf(region, c.r, s);
      const out = c.r + pad + wave + margin;
      if (off(c.x, c.y) >= out) continue;
      const inner = c.r + pad - wave - margin;
      if (Math.hypot(Math.max(Math.abs(c.x - box.x0), Math.abs(c.x - box.x1)), Math.max(Math.abs(c.y - box.y0), Math.abs(c.y - box.y1))) <= inner) { held = true; break; }
      near.push({ x: c.x, y: c.y, in: inner, out });
    }
    if (held || near.length === 0) continue;
    let inside = 0; let water = 0;
    for (let i = 0; i <= 4; i += 1) for (let k = 0; k <= 2; k += 1) {
      const x = box.x0 + ((box.x1 - box.x0) * i) / 4; const y = box.y0 + ((box.y1 - box.y0) * k) / 2;
      let within = false; let clear = true;
      for (const c of near) {
        const d = (x - c.x) ** 2 + (y - c.y) ** 2;
        if (c.in > 0 && d <= c.in * c.in) { within = true; break; }
        if (d < c.out * c.out) clear = false;
      }
      if (within) inside += 1; else if (clear) water += 1; else return false;
      if (inside > 0 && water > 0) return false;
    }
  }
  return true;
}

/** The box around the land of a region. */
export function regionBox(region: MapRegion): Box {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const c of region.land) { x0 = Math.min(x0, c.x - c.r); y0 = Math.min(y0, c.y - c.r); x1 = Math.max(x1, c.x + c.r); y1 = Math.max(y1, c.y + c.r); }
  return x0 === Infinity ? { x0: region.x - 200, y0: region.y - 200, x1: region.x + 200, y1: region.y + 200 } : { x0, y0, x1, y1 };
}

/** What a tower still needs: the entrance with the fewest towers not yet won, as the session chooses it too. */
export function needsOf(index: MapIndex, tower: TowerId, won: (id: TowerId) => boolean): { readonly chosen: readonly TowerId[]; readonly others: readonly TowerId[]; readonly missing: readonly TowerId[] } {
  const entrances = index.world.towers.get(tower)?.entrances ?? [];
  let chosen: readonly TowerId[] = [];
  let missing: TowerId[] | null = null;
  for (const e of entrances) {
    const open = e.needs.filter((t) => index.world.towers.has(t) && !won(t));
    if (missing === null || open.length < missing.length || (open.length === missing.length && e.needs.length < chosen.length)) { chosen = e.needs; missing = open; }
  }
  const mine = new Set(chosen);
  const others = [...new Set(entrances.flatMap((e) => e.needs))].filter((t) => !mine.has(t) && index.world.towers.has(t));
  return { chosen: chosen.filter((t) => index.world.towers.has(t)), others, missing: missing ?? [] };
}
