/**
 * 2026-12-18 (r7, Part F) — PICKING AND OCCLUSION ON THE CPU, pure: simple proxies (upright cylinders for towers, upright boxes for
 * fortresses and buildings) in a ground grid, and the terrain heightfield; a ray from the eye returns the nearest hit (never a GPU
 * readback). The same test tells the overlay whether a label's anchor is hidden behind the ground or a tower.
 */

import type { Vec3 } from './m3Camera';
import type { M3Target } from './m3Types';
import { heightAt, type Terrain } from './m3Terrain';

export interface ProxyCyl { readonly kind: 'cyl'; readonly target: M3Target; readonly x: number; readonly y: number; readonly r: number; readonly h0: number; readonly h1: number }
export interface ProxyBox { readonly kind: 'box'; readonly target: M3Target; readonly x: number; readonly y: number; readonly hx: number; readonly hy: number; readonly h0: number; readonly h1: number }
export type Proxy = ProxyCyl | ProxyBox;

export interface PickIndex {
  readonly x0: number; readonly y0: number; readonly cell: number; readonly nx: number; readonly ny: number;
  readonly cells: ReadonlyMap<number, readonly number[]>;
  readonly items: readonly Proxy[];
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const footprint = (p: Proxy): readonly [number, number, number, number] => (p.kind === 'cyl' ? [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r] : [p.x - p.hx, p.y - p.hy, p.x + p.hx, p.y + p.hy]);

/** The proxies in a ground grid (cells about two towers wide). */
export function pickIndex(items: readonly Proxy[], cell = 64): PickIndex {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of items) { const f = footprint(p); x0 = Math.min(x0, f[0]); y0 = Math.min(y0, f[1]); x1 = Math.max(x1, f[2]); y1 = Math.max(y1, f[3]); }
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const cells = new Map<number, number[]>();
  items.forEach((p, k) => {
    const f = footprint(p);
    for (let j = Math.floor((f[1] - y0) / cell); j <= Math.floor((f[3] - y0) / cell); j += 1) for (let i = Math.floor((f[0] - x0) / cell); i <= Math.floor((f[2] - x0) / cell); i += 1) {
      const key = j * nx + i;
      const l = cells.get(key);
      if (l === undefined) cells.set(key, [k]); else l.push(k);
    }
  });
  return { x0, y0, cell, nx, ny, cells, items };
}

/** Ray (three.js space: origin, unit direction) against an upright cylinder; the distance or null. */
export function hitCyl(o: Vec3, d: Vec3, p: Pick<ProxyCyl, 'x' | 'y' | 'r' | 'h0' | 'h1'>): number | null {
  /* Ground plane: (x, −z); height: y. */
  const ox = o[0] - p.x, oy = -o[2] - p.y, dx = d[0], dy = -d[2];
  let best: number | null = null;
  const a = dx * dx + dy * dy;
  if (a > 1e-12) {
    const b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - p.r * p.r;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) {
        if (t <= 0) continue;
        const h = o[1] + d[1] * t;
        if (h >= p.h0 && h <= p.h1) { best = best === null ? t : Math.min(best, t); break; }
      }
    }
  }
  /* The top (and the bottom) as discs. */
  if (Math.abs(d[1]) > 1e-12) for (const hh of [p.h1, p.h0]) {
    const t = (hh - o[1]) / d[1];
    if (t <= 0) continue;
    const x = ox + dx * t, y = oy + dy * t;
    if (x * x + y * y <= p.r * p.r) best = best === null ? t : Math.min(best, t);
  }
  return best;
}

/** Ray against an upright, ground-aligned box; the distance or null. */
export function hitBox(o: Vec3, d: Vec3, p: Pick<ProxyBox, 'x' | 'y' | 'hx' | 'hy' | 'h0' | 'h1'>): number | null {
  const lo: Vec3 = [p.x - p.hx, p.h0, -(p.y + p.hy)], hi: Vec3 = [p.x + p.hx, p.h1, -(p.y - p.hy)];
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a += 1) {
    if (Math.abs(d[a]!) < 1e-12) { if (o[a]! < lo[a]! || o[a]! > hi[a]!) return null; continue; }
    let ta = (lo[a]! - o[a]!) / d[a]!, tb = (hi[a]! - o[a]!) / d[a]!;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return t0 > 0 ? t0 : null;
}

const hitOf = (o: Vec3, d: Vec3, p: Proxy): number | null => (p.kind === 'cyl' ? hitCyl(o, d, p) : hitBox(o, d, p));

/** The cells a ground segment passes (sampled at a third of a cell). */
function cellsAlong(ix: PickIndex, ax: number, ay: number, bx: number, by: number): number[] {
  const out = new Set<number>();
  const L = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(L / (ix.cell / 3)));
  for (let s = 0; s <= n; s += 1) {
    const x = ax + ((bx - ax) * s) / n, y = ay + ((by - ay) * s) / n;
    const i = Math.floor((x - ix.x0) / ix.cell), j = Math.floor((y - ix.y0) / ix.cell);
    for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < ix.nx && jj < ix.ny) out.add(jj * ix.nx + ii);
    }
  }
  return [...out];
}

/** The nearest proxy on a ray up to `maxT` (skipping `skip`): its index and distance, or null. */
export function rayProxies(ix: PickIndex, o: Vec3, d: Vec3, maxT: number, skip?: (p: Proxy) => boolean): { readonly k: number; readonly t: number } | null {
  /* Only the part of the ray that is low enough to meet anything (below the highest proxy). */
  let top = -Infinity;
  for (const p of ix.items) top = Math.max(top, p.h1);
  let tA = 0, tB = maxT;
  if (d[1] < -1e-9) tA = Math.max(0, (top - o[1]) / d[1]);
  if (tA > tB) return null;
  const ax = o[0] + d[0] * tA, ay = -(o[2] + d[2] * tA), bx = o[0] + d[0] * tB, by = -(o[2] + d[2] * tB);
  let best: { k: number; t: number } | null = null;
  const seen = new Set<number>();
  for (const c of cellsAlong(ix, ax, ay, bx, by)) for (const k of ix.cells.get(c) ?? []) {
    if (seen.has(k)) continue;
    seen.add(k);
    const p = ix.items[k]!;
    if (skip?.(p) === true) continue;
    const t = hitOf(o, d, p);
    if (t !== null && t <= maxT && (best === null || t < best.t)) best = { k, t };
  }
  return best;
}

/** Where the ray meets the terrain (distance), or null — marched in steps of half a grid cell, then bisected. */
export function rayGround(tr: Terrain, amp: number, o: Vec3, d: Vec3, maxT: number, hMax: number): number | null {
  if (d[1] >= 0 && o[1] > hMax) return null;
  let t = d[1] < -1e-9 ? Math.max(0, (hMax - o[1]) / d[1]) : 0;
  const step = tr.step * 0.5;
  const below = (tt: number) => o[1] + d[1] * tt < heightAt(tr, o[0] + d[0] * tt, -(o[2] + d[2] * tt), amp);
  if (below(t)) return t;
  for (; t <= maxT; t += step) {
    if (!below(t + step)) continue;
    let a = t, b = t + step;
    for (let i = 0; i < 14; i += 1) { const m = (a + b) / 2; if (below(m)) b = m; else a = m; }
    return b;
  }
  return null;
}

export interface PickHit { readonly kind: 'proxy' | 'ground'; readonly t: number; readonly proxy: Proxy | null; readonly x: number; readonly y: number; readonly h: number }

/** The first thing on the ray: a proxy in front of the ground, else the ground point; null: the sky. */
export function raycast(ix: PickIndex, tr: Terrain, amp: number, hMax: number, o: Vec3, d: Vec3, maxT: number, skip?: (p: Proxy) => boolean): PickHit | null {
  const g = rayGround(tr, amp, o, d, maxT, hMax);
  const p = rayProxies(ix, o, d, g ?? maxT, skip);
  const at = (t: number) => ({ x: o[0] + d[0] * t, y: -(o[2] + d[2] * t), h: o[1] + d[1] * t });
  if (p !== null) return { kind: 'proxy', t: p.t, proxy: ix.items[p.k]!, ...at(p.t) };
  if (g !== null) return { kind: 'ground', t: g, proxy: null, ...at(g) };
  return null;
}

/**
 * Is a point (three.js space) hidden from the eye — by the terrain or a proxy other than `own`? The last bit of the way is not tested
 * (the point sits on its own surface): 3 % of it, at most 24 world units (far cameras: a hill just in front of a tower still hides it).
 */
export function occluded(ix: PickIndex, tr: Terrain, amp: number, hMax: number, eye: Vec3, p: Vec3, own?: (q: Proxy) => boolean): boolean {
  const v: Vec3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
  const L = Math.hypot(v[0], v[1], v[2]);
  if (L < 1e-6) return false;
  const d: Vec3 = [v[0] / L, v[1] / L, v[2] / L];
  const maxT = L - Math.min(L * 0.03, 24);
  if (rayProxies(ix, eye, d, maxT, own) !== null) return true;
  const g = rayGround(tr, amp, eye, d, maxT, hMax);
  return g !== null && g < maxT;
}

/** Same targets (a hint stays while the pointer stays on it). */
export const sameTarget = (a: M3Target | null, b: M3Target | null): boolean => {
  if (a === null || b === null) return a === b;
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'region': case 'connector': case 'hub': return a.key === (b as typeof a).key;
    case 'start': return true;
    case 'ground': return false;
    default: return a.id === (b as { readonly id: string }).id;
  }
};

/** A key per target (hover is announced once per thing). */
export const targetKey = (tg: M3Target | null): string => (tg === null ? '' : tg.kind === 'ground' ? `g:${Math.round(tg.x / 12)},${Math.round(tg.y / 12)}`
  : tg.kind === 'region' || tg.kind === 'connector' || tg.kind === 'hub' ? `${tg.kind}:${tg.key}` : tg.kind === 'start' ? 'start' : `${tg.kind}:${tg.id}`);

/** Distance from a point to a screen polyline (px). */
export function polyDist(pts: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!;
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const u = L2 === 0 ? 0 : clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, 0, 1);
    best = Math.min(best, Math.hypot(x - (ax + (bx - ax) * u), y - (ay + (by - ay) * u)));
  }
  return best;
}

/*
  2026-12-19 (owner, evening, point 9 exactly) — WATER UNDER THE POINTER: the sea is the plane y = SEA_Y drawn over everything; a ray
  that reaches it before any land is water. Decided by the actual ground the ray meets (the rendered terrain at its height): ground
  below the water line, or no ground at all while the ray goes down → water; a cliff wall or the beach above the line → land. A proxy
  (a tower, a hub) counts only if it is met before the water. No tolerance, no region raster.
*/
export const SEA_Y = 0;
export function waterUnder(hit: PickHit | null, o: Vec3, d: Vec3): boolean {
  const tSea = d[1] < -1e-9 ? (SEA_Y - o[1]) / d[1] : Infinity;
  if (hit === null) return Number.isFinite(tSea) && tSea > 0;
  if (hit.kind === 'ground') return hit.h < SEA_Y + 1e-3;
  return hit.t > tSea;
}
