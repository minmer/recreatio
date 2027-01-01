/**
 * ORBIS 3D — A LAND AS A GRID (pure): where it is broadest, so that its name has room, and the pin holes between its circles. Made once per region.
 */

import { regionBox, type MapRegion } from '../map/model';

export interface Ground {
  /** Places for a name, the roomiest first; they belong to the land, so a name moves with it and never wanders. */
  readonly places: readonly (readonly [number, number])[];
  /** Squares (middle, half a side) that close the small holes. */
  readonly holes: readonly (readonly [number, number])[];
  readonly half: number;
}

const KEPT = new WeakMap<MapRegion, Ground>();

/** How far the coast surely reaches beyond each circle. */
export const reachOf = (region: MapRegion): number => (region.depth === 0 ? 34 : 4);

export function groundOf(region: MapRegion): Ground {
  const had = KEPT.get(region);
  if (had !== undefined) return had;
  const box = regionBox(region);
  const wide = Math.max(box.x1 - box.x0, box.y1 - box.y0, 1);
  const n = region.land.length > 120 ? 110 : region.land.length > 20 ? 64 : 36;
  const cell = wide / (n - 4);
  const ox = (box.x0 + box.x1) / 2 - (n / 2) * cell, oy = (box.y0 + box.y1) / 2 - (n / 2) * cell;
  const on = new Uint8Array(n * n);
  const reach = reachOf(region);
  for (const c of region.land) {
    const r = c.r + reach;
    const y0 = Math.max(0, Math.ceil((c.y - r - oy) / cell - 0.5)), y1 = Math.min(n - 1, Math.floor((c.y + r - oy) / cell - 0.5));
    for (let y = y0; y <= y1; y += 1) {
      const dy = oy + (y + 0.5) * cell - c.y;
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const x0 = Math.max(0, Math.ceil((c.x - half - ox) / cell - 0.5)), x1 = Math.min(n - 1, Math.floor((c.x + half - ox) / cell - 0.5));
      for (let x = x0; x <= x1; x += 1) on[y * n + x] = 1;
    }
  }
  /* What the water does not reach from outside is a hole. */
  const water = new Uint8Array(n * n);
  const queue = [0];
  water[0] = 1;
  while (queue.length > 0) {
    const at = queue.pop()!;
    const x = at % n, y = (at - x) / n;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const k = ny * n + nx;
      if (on[k] === 1 || water[k] === 1) continue;
      water[k] = 1; queue.push(k);
    }
  }
  const close = new Set<number>();
  for (let start = 0; start < n * n; start += 1) {
    if (on[start] === 1 || water[start] === 1) continue;
    /* One hole; a real lake stays a lake. */
    const hole = [start];
    on[start] = 1;
    for (let q = 0; q < hole.length; q += 1) for (const k of [hole[q]! - 1, hole[q]! + 1, hole[q]! - n, hole[q]! + n]) if (on[k] === 0 && water[k] === 0) { on[k] = 1; hole.push(k); }
    if (hole.length > n * n * 0.012) { for (const k of hole) { on[k] = 0; water[k] = 1; } continue; }
    for (const k of hole) {
    const x = k % n, y = (k - x) / n;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < n && ny < n && water[ny * n + nx] !== 1) close.add(ny * n + nx);
    }
    }
  }
  /* Room for a name at each cell: how far the land goes to both sides, and up and down (a name is broad and low). */
  const run = (step: number): Uint16Array => {
    const out = new Uint16Array(n * n);
    for (let k = 0; k < n * n; k += 1) {
      const line = step === 1 ? k % n : Math.floor(k / n);
      out[k] = on[k] === 0 ? 0 : 1 + (line === 0 ? 0 : out[k - step]!);
    }
    return out;
  };
  const left = run(1), up = run(n);
  const right = new Uint16Array(n * n), down = new Uint16Array(n * n);
  for (let k = n * n - 1; k >= 0; k -= 1) {
    if (on[k] === 0) continue;
    right[k] = 1 + (k % n === n - 1 ? 0 : right[k + 1]!);
    down[k] = 1 + (k >= n * (n - 1) ? 0 : down[k + n]!);
  }
  const room: { k: number; v: number }[] = [];
  for (let k = 0; k < n * n; k += 1) if (on[k] === 1) room.push({ k, v: Math.min(left[k]!, right[k]!, Math.min(up[k]!, down[k]!) * 2.2) });
  room.sort((a, b) => b.v - a.v || a.k - b.k);
  const places: [number, number][] = [];
  const apart = n / 9;
  const taken: [number, number][] = [];
  for (const { k, v } of room) {
    if (taken.length >= 16 || (taken.length > 0 && v < room[0]!.v * 0.3)) break;
    const x = k % n, y = (k - x) / n;
    if (taken.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.6) < apart)) continue;
    taken.push([x, y]);
    places.push([ox + (x + 0.5) * cell, oy + (y + 0.5) * cell]);
  }
  if (places.length === 0) places.push([region.x, region.y]);
  const holes = [...close].map((k) => { const x = k % n, y = (k - x) / n; return [ox + (x + 0.5) * cell, oy + (y + 0.5) * cell] as const; });
  const made = { places, holes, half: cell / 2 };
  KEPT.set(region, made);
  return made;
}
