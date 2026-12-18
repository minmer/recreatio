/**
 * 2026-12-18 (r7, Part F) — THE TERRAIN of the 3D map, pure (no three.js): one heightfield for the GPU mesh, the CPU picking and the
 * label occlusion, so all three stand on the same ground.
 * <code>
 *   land depth   per grid vertex the signed distance into the island's land discs (>0 land, <0 water; the beach lies BEACH outside)
 *   height       base(depth) — sea floor, beach, a calm plateau — plus the terrain of effort (0–1) × amp where it is land; the mesh
 *                splits every quad the same way (`heightAt` interpolates on the same two triangles)
 *   AO           baked ambient occlusion per vertex: valleys of the relief and the feet of towers darker (phone tier: no shadow maps)
 *   raster       the deepest region per texel (scanline fill of the smoothed rings) and per texel the distance to the nearest top-level
 *                and sub-level border (linear-filtered on the GPU: borders stay crisp lines at every zoom, in the terrain shader)
 *   shore        a small texture of the land depth for the sea shader (shallow water lighter towards the beach)
 * </code>
 */

import type { Box, M3Region, M3Relief } from './m3Types';

/** The plateau of the land, the beach, the sea floor (world units). */
export const PLATEAU = 6;
export const BEACH_TOP = 1.2;
const FLOOR = -6;
/** How far the land depth is measured (beyond: clamped). */
const DEPTH_RANGE = 160;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The ground's base height at land depth `d` (no relief). Continuous: sea floor → beach → plateau. */
export function baseHeight(d: number, beach: number): number {
  if (d <= -beach) return -1 + (FLOOR + 1) * Math.min(1, (-d - beach) / 30);
  if (d <= 0) return -1 + (BEACH_TOP + 1) * ((d + beach) / beach);
  return BEACH_TOP + (PLATEAU - BEACH_TOP) * smooth(0, 60, d);
}
/** Where the relief may lift the ground (never at the coast). */
export const reliefMask = (d: number): number => smooth(0, 40, d);

/* -- Discs in buckets ---------------------------------------------------------------------------------------------------------- */

export type Disc = readonly [number, number, number];
interface Buckets { readonly x0: number; readonly y0: number; readonly size: number; readonly nx: number; readonly ny: number; readonly cells: Map<number, Disc[]> }

function bucketsOf(discs: readonly Disc[], box: Box, size: number, reach: number): Buckets {
  const nx = Math.max(1, Math.ceil((box[2] - box[0]) / size) + 1), ny = Math.max(1, Math.ceil((box[3] - box[1]) / size) + 1);
  const cells = new Map<number, Disc[]>();
  for (const d of discs) {
    const R = d[2] + reach;
    const i0 = clamp(Math.floor((d[0] - R - box[0]) / size), 0, nx - 1), i1 = clamp(Math.floor((d[0] + R - box[0]) / size), 0, nx - 1);
    const j0 = clamp(Math.floor((d[1] - R - box[1]) / size), 0, ny - 1), j1 = clamp(Math.floor((d[1] + R - box[1]) / size), 0, ny - 1);
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) { const k = j * nx + i; const l = cells.get(k); if (l === undefined) cells.set(k, [d]); else l.push(d); }
  }
  return { x0: box[0], y0: box[1], size, nx, ny, cells };
}

function depthIn(b: Buckets, x: number, y: number): number {
  const i = clamp(Math.floor((x - b.x0) / b.size), 0, b.nx - 1), j = clamp(Math.floor((y - b.y0) / b.size), 0, b.ny - 1);
  let best = -DEPTH_RANGE;
  for (const d of b.cells.get(j * b.nx + i) ?? []) { const v = d[2] - Math.hypot(x - d[0], y - d[1]); if (v > best) best = v; }
  return clamp(best, -DEPTH_RANGE, DEPTH_RANGE);
}

/* -- Relief ---------------------------------------------------------------------------------------------------------------------- */

/** The terrain of effort at a ground point (0–1, bilinear; outside: 0). */
export function reliefSample(r: M3Relief | null, x: number, y: number): number {
  if (r === null) return 0;
  const fx = (x - r.x0) / r.cell, fy = (y - r.y0) / r.cell;
  if (fx < 0 || fy < 0 || fx > r.nx - 1 || fy > r.ny - 1) return 0;
  const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(r.nx - 1, i0 + 1), j1 = Math.min(r.ny - 1, j0 + 1);
  const u = fx - i0, v = fy - j0;
  const q = (i: number, j: number) => r.h[j * r.nx + i]!;
  return (q(i0, j0) * (1 - u) + q(i1, j0) * u) * (1 - v) + (q(i0, j1) * (1 - u) + q(i1, j1) * u) * v;
}

/* -- The heightfield ------------------------------------------------------------------------------------------------------------- */

/** The layout part of the terrain (cached per layout hash): the grid, land depth and base height per vertex, the land discs. */
export interface LandGrid {
  readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number;
  readonly beach: number;
  readonly depth: Float32Array;
  readonly base: Float32Array;
  /** The land discs in buckets (land depth anywhere, `landDepth`). */
  readonly buckets: Buckets;
  readonly ms: number;
}

export interface Terrain extends LandGrid {
  /** Per vertex: relief (0–1, masked), baked AO (0–1), gradients (base x, base y, relief x, relief y). */
  readonly relief: Float32Array;
  readonly ao: Float32Array;
  readonly grad: Float32Array;
  readonly reliefMs: number;
}

const nowMs = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The grid over `box` (plus a margin of sea) with about `target` vertices: land depth and base height per vertex. */
export function landGridOf(o: { readonly box: Box; readonly land: readonly Disc[]; readonly beach: number; readonly target: number }): LandGrid {
  const t0 = nowMs();
  const pad = o.beach + 60;
  const bx: Box = [o.box[0] - pad, o.box[1] - pad, o.box[2] + pad, o.box[3] + pad];
  const W = bx[2] - bx[0], H = bx[3] - bx[1];
  const step = Math.max(3, Math.sqrt((W * H) / Math.max(1000, o.target)));
  const nx = Math.max(2, Math.ceil(W / step) + 1), ny = Math.max(2, Math.ceil(H / step) + 1);
  const n = nx * ny;
  const buckets = bucketsOf(o.land, bx, 160, pad);
  const depth = new Float32Array(n), base = new Float32Array(n);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    const d = depthIn(buckets, bx[0] + i * step, bx[1] + j * step);
    depth[k] = d;
    base[k] = baseHeight(d, o.beach);
  }
  return { x0: bx[0], y0: bx[1], step, nx, ny, beach: o.beach, depth, base, buckets, ms: nowMs() - t0 };
}

/**
 * The heightfield: the grid with the terrain of effort (0–1, masked to the land), its gradients and baked AO — valleys of the relief
 * (the laplacian) and the feet of towers, fortresses and buildings (`feet`: x, y, r) a little darker.
 */
export function terrainOf(g: LandGrid, reliefGrid: M3Relief | null, feetDiscs: readonly Disc[]): Terrain {
  const t0 = nowMs();
  const { nx, ny, step, depth, base } = g;
  const n = nx * ny;
  const relief = new Float32Array(n), ao = new Float32Array(n), grad = new Float32Array(n * 4);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    relief[k] = reliefSample(reliefGrid, g.x0 + i * step, g.y0 + j * step) * reliefMask(depth[k]!);
  }
  const bx: Box = [g.x0, g.y0, g.x0 + (nx - 1) * step, g.y0 + (ny - 1) * step];
  const o = { beach: g.beach };
  /* Gradients (central differences) and AO: valleys of the relief (the laplacian) and the feet of things. */
  const at = (a: Float32Array, i: number, j: number) => a[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)]!;
  const feet = bucketsOf(feetDiscs, bx, 160, 0);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    grad[k * 4] = (at(base, i + 1, j) - at(base, i - 1, j)) / (2 * step);
    grad[k * 4 + 1] = (at(base, i, j + 1) - at(base, i, j - 1)) / (2 * step);
    grad[k * 4 + 2] = (at(relief, i + 1, j) - at(relief, i - 1, j)) / (2 * step);
    grad[k * 4 + 3] = (at(relief, i, j + 1) - at(relief, i, j - 1)) / (2 * step);
    const lap = at(relief, i + 1, j) + at(relief, i - 1, j) + at(relief, i, j + 1) + at(relief, i, j - 1) - 4 * relief[k]!;
    let a = 1 - clamp(lap * 6, 0, 0.22);
    const x = bx[0] + i * step, y = bx[1] + j * step;
    const fi = clamp(Math.floor((x - feet.x0) / feet.size), 0, feet.nx - 1), fj = clamp(Math.floor((y - feet.y0) / feet.size), 0, feet.ny - 1);
    for (const f of feet.cells.get(fj * feet.nx + fi) ?? []) {
      const dd = Math.hypot(x - f[0], y - f[1]);
      if (dd < f[2] * 2) a *= 1 - 0.28 * (1 - smooth(f[2] * 0.8, f[2] * 2, dd));
    }
    /* The beach slope a little darker under the water line. */
    if (depth[k]! < -o.beach * 0.5) a *= 0.9;
    ao[k] = clamp(a, 0.45, 1);
  }
  return { ...g, relief, ao, grad, reliefMs: nowMs() - t0 };
}

/** Land depth at any ground point (the same discs). */
export const landDepth = (t: LandGrid, x: number, y: number): number => depthIn(t.buckets, x, y);

/**
 * The ground's height at (x, y) with the relief at `amp` — interpolated on the mesh's own two triangles per quad (a, b, c) and
 * (b, d, c), so CPU and GPU agree to float precision.
 */
export function heightAt(t: Terrain, x: number, y: number, amp: number): number {
  const fx = clamp((x - t.x0) / t.step, 0, t.nx - 1.000001), fy = clamp((y - t.y0) / t.step, 0, t.ny - 1.000001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const h = (ii: number, jj: number) => { const k = jj * t.nx + ii; return t.base[k]! + t.relief[k]! * amp; };
  const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1);
  if (u + v <= 1) return a + u * (b - a) + v * (c - a);
  const d = h(i + 1, j + 1);
  return d + (1 - u) * (c - d) + (1 - v) * (b - d);
}

/** Grid tiles of the mesh (one draw call each, frustum-culled), without tiles that lie wholly under the sea. */
export function terrainTiles(t: LandGrid, quads: number): { readonly i0: number; readonly j0: number; readonly i1: number; readonly j1: number }[] {
  const out: { i0: number; j0: number; i1: number; j1: number }[] = [];
  for (let j0 = 0; j0 < t.ny - 1; j0 += quads) for (let i0 = 0; i0 < t.nx - 1; i0 += quads) {
    const i1 = Math.min(t.nx - 1, i0 + quads), j1 = Math.min(t.ny - 1, j0 + quads);
    let wet = true;
    for (let j = j0; j <= j1 && wet; j += 1) for (let i = i0; i <= i1; i += 1) if (t.depth[j * t.nx + i]! > -t.beach - 12) { wet = false; break; }
    if (!wet) out.push({ i0, j0, i1, j1 });
  }
  return out;
}

/** How many quads a tile has a side: few draw calls (≤ ~40 tiles), but small enough to cull. */
export const tileQuads = (t: LandGrid): number => Math.max(16, Math.ceil(Math.max(t.nx, t.ny) / 6));

/* -- The region raster ------------------------------------------------------------------------------------------------------------ */

export interface RegionRaster {
  readonly x0: number; readonly y0: number; readonly texel: number; readonly w: number; readonly h: number;
  /** RGBA: R + 256·G the deepest region's index (0: none), B its top region's index (mod 256). */
  readonly ids: Uint8Array;
  /** RGBA: R distance to the nearest top-level border, G to the nearest deeper border (0–255 = 0–`reach` world units). */
  readonly borders: Uint8Array;
  readonly reach: number;
  /** Index → region key (1-based; 0 none) and the leaf's index. */
  readonly leaves: readonly string[];
  readonly index: ReadonlyMap<string, number>;
  /** Border segments found (top, deeper) — for checks. */
  readonly segments: { readonly top: number; readonly sub: number };
  readonly ms: number;
}

/** The top region of a key. */
function topOf(byKey: ReadonlyMap<string, M3Region>, key: string): string {
  let k = key;
  for (let g = 0; g < 16; g += 1) { const p = byKey.get(k)?.parent ?? null; if (p === null) return k; k = p; }
  return k;
}

/**
 * The raster of the deepest regions over `box` at most `size` texels a side: ids by scanline fill (even-odd per region), then every
 * ring segment classified by the region on its other side (top-level border, deeper border, or the coast — not drawn) and stamped
 * as a distance field.
 */
export function regionRaster(regions: readonly M3Region[], box: Box, size: number): RegionRaster {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now();
  const W = box[2] - box[0], H = box[3] - box[1];
  const texel = Math.max(W, H) / size;
  const w = Math.max(1, Math.ceil(W / texel)), h = Math.max(1, Math.ceil(H / texel));
  const ids = new Uint8Array(w * h * 4);
  const leaves: string[] = [''];
  const index = new Map<string, number>();
  const byKey = new Map(regions.map((r) => [r.key, r] as const));
  const tops = new Map<string, number>();
  let topN = 0;
  for (const r of regions) if (r.parent === null) { topN += 1; tops.set(r.key, topN); }
  const leafList = regions.filter((r) => r.leaf && r.rings.length > 0);
  for (const r of leafList) { index.set(r.key, leaves.length); leaves.push(r.key); }
  const idAt = new Uint16Array(w * h);
  for (const r of leafList) {
    const k = index.get(r.key)!;
    const top = tops.get(topOf(byKey, r.key)) ?? 0;
    let y0 = Infinity, y1 = -Infinity;
    for (const ring of r.rings) for (let i = 1; i < ring.length; i += 2) { y0 = Math.min(y0, ring[i]!); y1 = Math.max(y1, ring[i]!); }
    const j0 = clamp(Math.floor((y0 - box[1]) / texel), 0, h - 1), j1 = clamp(Math.ceil((y1 - box[1]) / texel), 0, h - 1);
    const xs: number[] = [];
    for (let j = j0; j <= j1; j += 1) {
      const yc = box[1] + (j + 0.5) * texel;
      xs.length = 0;
      for (const ring of r.rings) {
        const m = ring.length / 2;
        for (let e = 0; e < m; e += 1) {
          const ax = ring[e * 2]!, ay = ring[e * 2 + 1]!, bx = ring[((e + 1) % m) * 2]!, by = ring[((e + 1) % m) * 2 + 1]!;
          if ((ay <= yc) === (by <= yc)) continue;
          xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
        }
      }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const i0 = clamp(Math.ceil((xs[q]! - box[0]) / texel - 0.5), 0, w), i1 = clamp(Math.ceil((xs[q + 1]! - box[0]) / texel - 0.5), 0, w);
        for (let i = i0; i < i1; i += 1) {
          const o = j * w + i;
          idAt[o] = k;
          ids[o * 4] = k & 255; ids[o * 4 + 1] = k >> 8; ids[o * 4 + 2] = top & 255; ids[o * 4 + 3] = 255;
        }
      }
    }
  }
  /* Borders: per ring segment, the region on its other side (sampled just outside its middle). */
  const reach = Math.max(texel * 6, 18);
  const borders = new Uint8Array(w * h * 4).fill(255);
  for (let o = 0; o < w * h; o += 1) { borders[o * 4 + 2] = 0; }
  const leafAt = (x: number, y: number): number => {
    const i = Math.floor((x - box[0]) / texel), j = Math.floor((y - box[1]) / texel);
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : idAt[j * w + i]!;
  };
  let nTop = 0, nSub = 0;
  const stamp = (ax: number, ay: number, bx: number, by: number, ch: 0 | 1) => {
    const i0 = clamp(Math.floor((Math.min(ax, bx) - reach - box[0]) / texel), 0, w - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + reach - box[0]) / texel), 0, w - 1);
    const j0 = clamp(Math.floor((Math.min(ay, by) - reach - box[1]) / texel), 0, h - 1), j1 = clamp(Math.ceil((Math.max(ay, by) + reach - box[1]) / texel), 0, h - 1);
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    for (let j = j0; j <= j1; j += 1) {
      const py = box[1] + (j + 0.5) * texel;
      for (let i = i0; i <= i1; i += 1) {
        const px = box[0] + (i + 0.5) * texel;
        const u = L2 === 0 ? 0 : clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2, 0, 1);
        const d = Math.hypot(px - (ax + (bx - ax) * u), py - (ay + (by - ay) * u));
        if (d >= reach) continue;
        const o = (j * w + i) * 4 + ch;
        const v = Math.round((d / reach) * 255);
        if (v < borders[o]!) borders[o] = v;
      }
    }
  };
  for (const r of leafList) {
    const k = index.get(r.key)!;
    const myTop = topOf(byKey, r.key);
    for (const ring of r.rings) {
      const m = ring.length / 2;
      for (let e = 0; e < m; e += 1) {
        const ax = ring[e * 2]!, ay = ring[e * 2 + 1]!, bx = ring[((e + 1) % m) * 2]!, by = ring[((e + 1) % m) * 2 + 1]!;
        const L = Math.hypot(bx - ax, by - ay);
        if (L < 1e-6) continue;
        /* Both sides, a texel and a half out (the ring's direction is not known): the one that is not this region. */
        const nxv = -(by - ay) / L, nyv = (bx - ax) / L, mx = (ax + bx) / 2, my = (ay + by) / 2, off = texel * 1.6;
        let other = leafAt(mx + nxv * off, my + nyv * off);
        if (other === k) other = leafAt(mx - nxv * off, my - nyv * off);
        if (other === 0 || other === k) continue;
        /* Each shared segment is in both rings: stamp it once (from the smaller index). */
        if (other < k) continue;
        const top = topOf(byKey, leaves[other]!) !== myTop;
        if (top) nTop += 1; else nSub += 1;
        stamp(ax, ay, bx, by, top ? 0 : 1);
      }
    }
  }
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now();
  return { x0: box[0], y0: box[1], texel, w, h, ids, borders, reach, leaves, index, segments: { top: nTop, sub: nSub }, ms: t1 - t0 };
}

/** The deepest region at a ground point (its key; null: none). */
export function regionAt(r: RegionRaster, x: number, y: number): string | null {
  const i = Math.floor((x - r.x0) / r.texel), j = Math.floor((y - r.y0) / r.texel);
  if (i < 0 || j < 0 || i >= r.w || j >= r.h) return null;
  const o = (j * r.w + i) * 4;
  const k = r.ids[o]! + 256 * r.ids[o + 1]!;
  return k === 0 ? null : r.leaves[k] ?? null;
}

/** The land depth on a small raster (R8: 0 = −128 units … 255 = +127) for the sea shader. */
export function shoreRaster(t: LandGrid, box: Box, size: number): { readonly data: Uint8Array; readonly w: number; readonly h: number; readonly box: Box } {
  const W = box[2] - box[0], H = box[3] - box[1];
  const k = Math.max(W, H) / size;
  const w = Math.max(1, Math.ceil(W / k)), h = Math.max(1, Math.ceil(H / k));
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const d = landDepth(t, box[0] + (i + 0.5) * k, box[1] + (j + 0.5) * k);
    const o = (j * w + i) * 4;
    data[o] = clamp(Math.round(d + 128), 0, 255); data[o + 3] = 255;
  }
  return { data, w, h, box: [box[0], box[1], box[0] + w * k, box[1] + h * k] };
}
