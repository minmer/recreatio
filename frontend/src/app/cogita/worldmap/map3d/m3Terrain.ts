/**
 * 2026-12-18 (r7, Part F) — THE TERRAIN of the 3D map, pure (no three.js): one heightfield for the GPU mesh, the CPU picking and the
 * label occlusion, so all three stand on the same ground.
 * <code>
 *   land depth   per grid vertex the signed distance into the island's land discs (>0 land, <0 water; the beach lies BEACH outside)
 *   height       base(depth) — sea floor, beach, a calm plateau — plus (r8 Part 3) two channels of the terrain of effort: the hills
 *                × amp and the massif (with the coast's bank) × massifAmp(amp), both masked to low shores within ~0.4 tower spacings
 *                of the coast (the land depth is a union of discs: a wider mask would print a dome per tower); flat PADS under towers,
 *                fortresses and buildings (mixed, neighbours sharing a terrace when too close for the grid); the mesh splits every
 *                quad the same way (`heightAt` interpolates on the same two triangles)
 *   AO           baked light per vertex: valleys darker, ridges lighter, the feet of towers darker (phone tier: no shadow maps)
 *   raster       the deepest region per texel (scanline fill of the smoothed rings) and per texel the distance to the nearest top-level
 *                and sub-level border (linear-filtered on the GPU: borders stay crisp lines at every zoom, in the terrain shader)
 *   shore        a small texture of the land depth for the sea shader (shallow water lighter towards the beach)
 * </code>
 */

import type { Box, M3Fields, M3Own, M3OwnState, M3Region, M3Relief } from './m3Types';
import { massifAmp, noiseOf } from './m3Relief';
import type { IslandWarp } from '../regions/rgWarp';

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
  if (d <= -beach) return -1 + (FLOOR + 1) * Math.min(1, (-d - beach) / 22);
  if (d <= 0) return -1 + (BEACH_TOP + 1) * ((d + beach) / beach);
  return BEACH_TOP + (PLATEAU - BEACH_TOP) * smooth(0, 60, d);
}
/**
 * r8 Part 3 — where the relief may lift the ground: nothing on the beach, full a tower spacing inland (`reach`), so the shores stay
 * low and the massif rises behind them.
 */
export const reliefMask = (d: number, reach = 40): number => smooth(4, Math.max(20, reach), d);
/** 2026-12-19 (the natural island) — how far inland (tower spacings) the relief reaches full height: the land depth is the smooth field of the territories now (no dome per tower), so the massif rises gently behind the coast instead of a wall right at it (was 0.4). */
export const RELIEF_REACH = 0.45;
/**
 * The coast's thickness, in relief units (× the amplitude, so it grows with the island's exaggeration): a low bank right behind the
 * beach — the island is a landmass, not a sticker.
 */
export const BANK = 0.09;
/**
 * Feedback 2026-12-19 (point 10) — THE COASTAL MARGIN: a towerless strip of land (MARGIN_K tower spacings) between the outermost fields
 * and the water. Inside the island's own land the relief stands at full height (a high field is never lowered where it nears the
 * sea — the staircase holds everywhere); across the margin it goes down to the sea, its character varying along the coast
 * (`coastCharacter`, seeded by the island): 0 = a soft slope over the whole margin into shallow water, 1 = a sharp cliff at the
 * water's edge, mixed in between. Rejected: lowering the deep fields near the sea (broke the staircase; towers stood on columns).
 */
export const MARGIN_K = 0.55;
/** A soft stretch runs out over SOFT_RUN x its drop (world units), at most SOFT_MAX_K spacings: a gentle slope, never a wall. */
export const SOFT_RUN = 2.2, SOFT_MAX_K = 1.8;
/** Where along the coast a cliff stands (0 soft … 1 cliff): seeded value noise over ~2.5 tower spacings, sharpened. */
export function coastCharacter(seed: number, spacing: number): (x: number, y: number) => number {
  const nz = noiseOf(seed * 7 + 13, 2.5 * Math.max(20, spacing));
  return (x, y) => smooth(-0.12, 0.12, nz(x, y));
}
/**
 * Owner 2026-12-21 (a high coast stood as a saw-toothed wall): the real distances in the margin, over the grid (two sweeps, chamfer) — from the
 * water and from the own land — and the share of the way between them, so a height comes down over all the room there is, evenly.
 */
export function shoreWays(depth: Float32Array, wide: Float32Array, nx: number, ny: number, step: number): { readonly way: Float32Array; readonly fall: Float32Array } {
  const n = nx * ny, D = step * Math.SQRT2;
  const from = (zero: (k: number) => boolean): Float32Array => {
    const d = new Float32Array(n);
    for (let k = 0; k < n; k += 1) d[k] = zero(k) ? 0 : 1e9;
    const take = (k: number, i: number, j: number, di: number, dj: number, w: number) => {
      const p = i + di, q = j + dj;
      if (p >= 0 && q >= 0 && p < nx && q < ny && d[q * nx + p]! + w < d[k]!) d[k] = d[q * nx + p]! + w;
    };
    for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) { const k = j * nx + i; take(k, i, j, -1, 0, step); take(k, i, j, 0, -1, step); take(k, i, j, -1, -1, D); take(k, i, j, 1, -1, D); }
    for (let j = ny - 1; j >= 0; j -= 1) for (let i = nx - 1; i >= 0; i -= 1) { const k = j * nx + i; take(k, i, j, 1, 0, step); take(k, i, j, 0, 1, step); take(k, i, j, 1, 1, D); take(k, i, j, -1, 1, D); }
    return d;
  };
  const way = from((k) => !(depth[k]! > 0)), own = from((k) => depth[k]! >= wide[k]!);
  const fall = new Float32Array(n);
  for (let k = 0; k < n; k += 1) fall[k] = own[k] === 0 ? 1 : way[k]! / Math.max(step, Math.min(way[k]! + own[k]!, Math.max(wide[k]!, way[k]!)));
  return { way, fall };
}
/** The relief's share at land depth d (from the new coast) with a margin and a coast character s (0 soft … 1 cliff). */
export function coastMask(d: number, margin: number, s: number, reach = 40): number {
  if (!(margin > 0)) return reliefMask(d, reach);
  const u = d / margin;
  if (u >= 1) return 1;
  if (u <= 0) return 0;
  const soft = smooth(0, 1, u), cliff = smooth(0.03, 0.17, u);
  return soft + (cliff - soft) * s;
}
export const bankOf = (d: number): number => BANK * smooth(4, 40, d);
/**
 * A coast cliff is steep but never a needle: the hills rise at most this much per unit of way from the water (a narrow cape stays low;
 * owner 2026-12-19, screenshot 150).
 */
export const CLIFF_MAX = 3;
/**
 * Owner 2026-12-21 ("a little more space, so that it is not so sharp"): since the ground follows the number of foundations, whole coasts stand
 * high, and a cliff over one or two grid steps drew a saw-toothed wall there. Only a low coast ends in a cliff now: from LOW_DROP x its
 * margin on a drop takes more and more of the whole way, from HIGH_DROP on all of it, and the margin itself is at least CLIFF_RUN x the drop —
 * more room, not a sharper edge. The fields inland keep their height either way.
 */
/** Up to this depth (world units) from the water the land depth is a true distance. */
const SHORE_EVEN = 80;
export const LOW_DROP = 0.3, HIGH_DROP = 0.75, CLIFF_RUN = 0.6;
/** Two close pads share one terrace only when their relief differs by less than this (relief units: half a staircase step). */
export const PAD_SHARE = 0.06;
/** … and whose footprints leave less than this between them (world units: the same on every grid). */
export const PAD_NEAR = 36;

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
export function reliefSample(r: M3Relief | null, x: number, y: number, channel: 'h' | 'm' = 'h'): number {
  if (r === null) return 0;
  const a = r[channel];
  const fx = (x - r.x0) / r.cell, fy = (y - r.y0) / r.cell;
  if (fx < 0 || fy < 0 || fx > r.nx - 1 || fy > r.ny - 1) return 0;
  const i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(r.nx - 1, i0 + 1), j1 = Math.min(r.ny - 1, j0 + 1);
  const u = fx - i0, v = fy - j0;
  const q = (i: number, j: number) => a[j * r.nx + i]!;
  return (q(i0, j0) * (1 - u) + q(i1, j0) * u) * (1 - v) + (q(i0, j1) * (1 - u) + q(i1, j1) * u) * v;
}

/* -- The heightfield ------------------------------------------------------------------------------------------------------------- */

/** The layout part of the terrain (cached per layout hash): the grid, land depth and base height per vertex, the land discs. */
export interface LandGrid {
  readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number;
  readonly beach: number;
  readonly depth: Float32Array;
  readonly base: Float32Array;
  /** The land discs in buckets (the raw union; `landDepth` reads the smoothed grid). */
  readonly buckets: Buckets;
  readonly ms: number;
  /** Feedback 2026-12-19 (point 10): the towerless coastal margin (world units; 0 / absent: none) — the land reaches this far past the
      island's own coast (`depth` counts from the new coast: depth − margin is the old one); the seed of the coast's character. */
  readonly margin?: number;
  readonly coastSeed?: number;
  /** Per vertex: the margin there (world units, >= margin): wider where the coast is soft and high (the slope stays gentle); the old
      coast lies at depth - wide. Absent: margin everywhere. */
  readonly wide?: Float32Array;
  /** Per vertex of the margin: the real way to the water (world units) and how much of the way from the water to the own land that is
      (0 … 1; `shoreWays`). `depth` says where the land is, but it is no distance: where the margin widens it runs up to four times faster. */
  readonly way?: Float32Array;
  readonly fall?: Float32Array;
}

export interface Terrain extends LandGrid {
  /**
   * Per vertex: the hills (`relief`, × the eased amplitude) and the massif with the coast's bank (`massif`, × `massifAmp`), both
   * masked to the land; baked light (below 1: valleys and feet darker — AO; above 1: ridges lighter); gradients (base x, base y,
   * hills x, hills y, massif x, massif y). `base` here is the LandGrid's base with the pads flattened in.
   */
  readonly relief: Float32Array;
  readonly massif: Float32Array;
  /** The relief's reference amplitude (world units; 0 without relief) — `massifAmp` needs it. */
  readonly ampRef: number;
  readonly ao: Float32Array;
  readonly grad: Float32Array;
  /** The camera's aim: base and relief blurred over about half a tower spacing (`aimAt`). */
  readonly aimBase: Float32Array;
  readonly aimRel: Float32Array;
  readonly aimMas: Float32Array;
  /** Highest base, hills and massif on the grid (rays start below them). */
  readonly baseMax: number;
  readonly reliefMax: number;
  readonly massifMax: number;
  readonly reliefMs: number;
  /**
   * r8 Part 4 — a FINER PATCH near the camera (or null): the same fields evaluated again on a grid `k` times finer over whole tiles,
   * stitched to this grid at its edges; `heightAt` reads it inside its box, so picking, labels, feet and the GPU stay on one
   * ground. Set by `setFine` (the host, when the camera rests close), counted by `fineV`.
   */
  fine: FinePatch | null;
  fineV: number;
}

/** A finer patch: its terrain (a grid of its own, no patch inside) over the coarse vertex range [i0, i1] × [j0, j1]. */
export interface FinePatch { readonly t: Terrain; readonly box: Box; readonly i0: number; readonly j0: number; readonly i1: number; readonly j1: number; readonly k: number }

/** A pad: a flat round place under a tower, fortress or building (x, y, flat radius, radius where it has blended into the slope, the footprint it carries). */
export type Pad = readonly [number, number, number, number, number];

/** Separable box blur (radius r cells, clamped at the edges), twice: about a Gaussian of σ ≈ 0.8 r. */
function blur(src: Float32Array, nx: number, ny: number, r: number): Float32Array {
  if (r < 1) return src.slice();
  let a = src.slice(), b = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, horiz: boolean) => {
    const n = horiz ? nx : ny, m = horiz ? ny : nx;
    const at = (line: number, i: number) => from[horiz ? line * nx + clamp(i, 0, n - 1) : clamp(i, 0, n - 1) * nx + line]!;
    for (let line = 0; line < m; line += 1) {
      let s = 0;
      for (let i = -r; i <= r; i += 1) s += at(line, i);
      for (let i = 0; i < n; i += 1) {
        to[horiz ? line * nx + i : i * nx + line] = s / (2 * r + 1);
        s += at(line, i + r + 1) - at(line, i - r);
      }
    }
  };
  for (let k = 0; k < 2; k += 1) { pass(a, b, true); pass(b, a, false); }
  return a;
}

/** Bilinear sample of a grid array (vertex grid of `t`). */
function bilinear(t: { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number }, a: Float32Array, x: number, y: number): number {
  const fx = clamp((x - t.x0) / t.step, 0, t.nx - 1.000001), fy = clamp((y - t.y0) / t.step, 0, t.ny - 1.000001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const q = (ii: number, jj: number) => a[jj * t.nx + ii]!;
  return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
}

const nowMs = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/**
 * Signed distance (world units, > 0 inside) to the outline of a 0/1 mask on a grid of `step`, by a two-pass chamfer transform
 * (1, √2 per step; within ~8 % of the true distance — the field is blurred afterwards), clamped to ±cap.
 */
export function signedDistance(mask: Uint8Array, nx: number, ny: number, step: number, cap: number, inside = false): Float32Array {
  const n = nx * ny;
  const D2 = Math.SQRT2;
  const pass = (want: number): Float32Array => {
    /* Distance (in steps) from each cell with mask === want to the nearest cell without. */
    const d = new Float32Array(n);
    const big = cap / step + 2;
    for (let k = 0; k < n; k += 1) d[k] = mask[k] === want ? big : 0;
    for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      if (d[k] === 0) continue;
      let v = d[k]!;
      if (i > 0) v = Math.min(v, d[k - 1]! + 1);
      if (j > 0) { v = Math.min(v, d[k - nx]! + 1); if (i > 0) v = Math.min(v, d[k - nx - 1]! + D2); if (i < nx - 1) v = Math.min(v, d[k - nx + 1]! + D2); }
      d[k] = v;
    }
    for (let j = ny - 1; j >= 0; j -= 1) for (let i = nx - 1; i >= 0; i -= 1) {
      const k = j * nx + i;
      if (d[k] === 0) continue;
      let v = d[k]!;
      if (i < nx - 1) v = Math.min(v, d[k + 1]! + 1);
      if (j < ny - 1) { v = Math.min(v, d[k + nx]! + 1); if (i < nx - 1) v = Math.min(v, d[k + nx + 1]! + D2); if (i > 0) v = Math.min(v, d[k + nx - 1]! + D2); }
      d[k] = v;
    }
    return d;
  };
  /* `inside`: only the distance inside the mask is wanted (0 outside) — half the work. */
  const din = pass(1), dout = inside ? new Float32Array(n).fill(0.5) : pass(0);
  const out = new Float32Array(n);
  /* The outline lies half a step between an inside and an outside cell. */
  for (let k = 0; k < n; k += 1) out[k] = clamp(mask[k] === 1 ? (din[k]! - 0.5) * step : -(dout[k]! - 0.5) * step, -cap, cap);
  return out;
}

/** How strongly the territories are blurred (σ in cell spacings), how far the shape field moves their coast (cell spacings). */
export const TERRITORY_BLUR = 0.4;
const SHAPE_K = 1.3;
/** Islets: at most this many, radius in cell spacings. */
const ISLETS = 2;
const ISLET_R = [0.17, 0.27] as const;

/** Under the warp the discs still hold this much land (world units less than their radius): a road (72) keeps ≥ 12 either side, a tower (radius + 105) ≥ 73. */
const DISC_FLOOR = 60;
/** Land broken off by the shape, smaller than this (cell spacings²) and with nothing on it, becomes a shoal. */
const SPECK_AREA = 1.2;

/**
 * 2026-12-19 (the natural island) — the territories as a SOFT land field: the signed distance to the union of their hex cells, blurred
 * strongly (σ ≈ TERRITORY_BLUR cell spacings: no hex scallops, no corners), sampled at p − warp(p) (the island's warp, the same that
 * bends the region borders: the long straight runs of the hex outline become bays and capes) and shifted by the shape field; it REPLACES
 * the smoothed discs in `depth` (their blurred union drew a straight coast along every row of towers near a territory's edge) — the raw
 * discs less DISC_FLOOR stay as a floor (towers, buildings and roads stay on land; the footprints are kept afterwards). Then one or two islets out in open water (seeded,
 * never touching the coast). Deterministic: integer-seeded noise only.
 */
function territoryInto(depth: Float32Array, rawDiscs: Float32Array, g: { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number }, cells: readonly Disc[], w: IslandWarp, beach: number): void {
  const { x0, y0, step, nx, ny } = g;
  const n = nx * ny, CS = w.spacing;
  const bx: Box = [x0, y0, x0 + (nx - 1) * step, y0 + (ny - 1) * step];
  /*
    Inside the union of the cells — and of every cell moved and resized by its own jitter (only adding: no holes, no lakes), so the
    outline loses its straight hex rows before the blur — or not; then the signed distance to its outline (a chamfer transform: deep
    inside is deep land).
  */
  const b = bucketsOf(cells, bx, 160, 0);
  const bj = bucketsOf(cells.map((c) => { const j = w.cell(c[0], c[1]); return [c[0] + j[0], c[1] + j[1], c[2] * j[2]] as const; }), bx, 160, 0);
  const inside = new Uint8Array(n);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) { const x = x0 + i * step, y = y0 + j * step; inside[j * nx + i] = depthIn(b, x, y) > 0 || depthIn(bj, x, y) > 0 ? 1 : 0; }
  const raw = signedDistance(inside, nx, ny, step, 2 * CS);
  const soft = blur(raw, nx, ny, Math.max(1, Math.round((TERRITORY_BLUR * CS) / step / 0.8)));
  let cx = 0, cy = 0;
  for (const c of cells) { cx += c[0]; cy += c[1]; }
  cx /= cells.length; cy /= cells.length;
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const x = x0 + i * step, y = y0 + j * step;
    const d = w.at(x, y);
    const k = j * nx + i;
    const v = Math.max(bilinear(g, soft, x - d[0], y - d[1]) + w.shape(x, y) * SHAPE_K * CS, rawDiscs[k]! - DISC_FLOOR);
    depth[k] = clamp(v, -DEPTH_RANGE, DEPTH_RANGE);
  }
  /*
    Specks: a piece of land the shape broke off (no tower, road or building on it, smaller than SPECK_AREA cell spacings²) sinks to a
    shoal just under the beach — the sea keeps only the seeded islets below.
  */
  const comp = new Int32Array(n).fill(-1);
  const stack: number[] = [];
  for (let s = 0; s < n; s += 1) {
    if (comp[s] !== -1 || !(depth[s]! > 0)) continue;
    const members: number[] = [];
    let held = false;
    comp[s] = s; stack.push(s);
    while (stack.length > 0) {
      const k = stack.pop()!;
      members.push(k);
      if (rawDiscs[k]! > 0) held = true;
      const i = k % nx, j = (k - i) / nx;
      for (const o of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, j > 0 ? k - nx : -1, j < ny - 1 ? k + nx : -1]) if (o >= 0 && comp[o] === -1 && depth[o]! > 0) { comp[o] = s; stack.push(o); }
    }
    if (held || members.length * step * step >= SPECK_AREA * CS * CS) continue;
    /* The speck and its beach around it (two steps; never a kept piece of land). */
    const shoal = -beach - 26;
    for (const k of members) {
      const i = k % nx, j = (k - i) / nx;
      for (let dj = -2; dj <= 2; dj += 1) for (let di = -2; di <= 2; di += 1) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const o = jj * nx + ii;
        if ((comp[o] === -1 || comp[o] === s) && depth[o]! > shoal) depth[o] = shoal;
      }
    }
  }
  /* Islets: along a seeded direction from the middle, beyond the outermost land, where the open sea has room. */
  const rnd = (k: number) => { const s = w.shape(cx + 977 * k, cy - 613 * k); return (s + 1) / 2; };
  const placed: [number, number, number][] = [];
  for (let q = 0; q < ISLETS * 3 && placed.length < ISLETS; q += 1) {
    const a = rnd(q + 1) * 12.566 + q * 2.39996, dx = Math.cos(a), dy = Math.sin(a);
    let last = -1;
    for (let s = 0; ; s += step) {
      const x = cx + dx * s, y = cy + dy * s;
      if (x < bx[0] || y < bx[1] || x > bx[2] || y > bx[3]) break;
      if (bilinear(g, depth, x, y) > 0) last = s;
    }
    if (last < 0) continue;
    const r = CS * (ISLET_R[0] + (ISLET_R[1] - ISLET_R[0]) * rnd(q + 11));
    for (let s = last + r + beach + 0.25 * CS; ; s += step) {
      const x = cx + dx * s, y = cy + dy * s;
      if (x - r - beach < bx[0] || y - r - beach < bx[1] || x + r + beach > bx[2] || y + r + beach > bx[3]) break;
      /* Open water all round (well beyond the beach) and away from the other islets. */
      let open = placed.every((p) => Math.hypot(p[0] - x, p[1] - y) > p[2] + r + 0.5 * CS);
      for (let t = 0; t < 16 && open; t += 1) {
        const an = (t / 16) * Math.PI * 2;
        for (const rr of [0, r * 0.6, r + beach + 0.2 * CS]) if (bilinear(g, depth, x + Math.cos(an) * rr, y + Math.sin(an) * rr) > -beach - 8) { open = false; break; }
      }
      if (!open) continue;
      placed.push([x, y, r]);
      break;
    }
  }
  for (const [ix, iy, r] of placed) {
    const R = r * 1.5 + step;
    const i0 = clamp(Math.floor((ix - R - x0) / step), 0, nx - 1), i1 = clamp(Math.ceil((ix + R - x0) / step), 0, nx - 1);
    const j0 = clamp(Math.floor((iy - R - y0) / step), 0, ny - 1), j1 = clamp(Math.ceil((iy + R - y0) / step), 0, ny - 1);
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const x = x0 + i * step, y = y0 + j * step, d = w.at(x, y);
      /* The islet's own shape: the warp's detail at a third, so it is no disc. */
      const v = r - Math.hypot(x + d[0] * 0.35 - ix, y + d[1] * 0.35 - iy) + w.shape(x * 3, y * 3) * r * 0.2;
      const k = j * nx + i;
      if (v > depth[k]!) depth[k] = v;
    }
  }
}

/**
 * The grid over `box` (plus a margin of sea) with about `target` vertices: land depth and base height per vertex.
 * r8 Part 3 fix — a natural coast: the land is a union of discs (a chain of round lumps), so its depth is blurred over `smooth`
 * world units and shaped by a low-frequency noise seeded by the island (`seed`: gentle bays and capes); the coast never retreats
 * more than 0.6 × smooth from the discs, and everything in `keep` (towers, fortresses, buildings: x, y, r) keeps its footprint plus
 * the beach and a margin on land. Without `smooth`: the discs as they are.
 */
export function landGridOf(o: {
  readonly box: Box; readonly land: readonly Disc[]; readonly beach: number; readonly target: number; readonly smooth?: number; readonly seed?: number; readonly keep?: readonly Disc[];
  /** 2026-12-19 (the natural island) — the territories (hex-cell discs) and the island's warp: a soft field joined to the discs. */
  readonly territory?: readonly Disc[]; readonly warp?: IslandWarp;
  /** Feedback 2026-12-19 (point 10): the coastal margin (world units) added round the whole island. */
  readonly margin?: number;
  /** ... and the relief (static): a soft stretch of coast widens with the height it has to come down. */
  readonly relief?: M3Relief | null;
}): LandGrid {
  const t0 = nowMs();
  const soft = o.territory !== undefined && o.territory.length > 0 && o.warp !== undefined && (o.smooth ?? 0) > 0;
  /* The same grid as before the natural island (the fine patch's tiles and every check depend on it); islets fit where the sea has room. */
  const margin = Math.max(0, o.margin ?? 0);
  const S = o.relief?.spacing ?? 120;
  const pad = o.beach + 60 + (margin > 0 ? Math.max(margin, SOFT_MAX_K * S) : 0);
  const bx: Box = [o.box[0] - pad, o.box[1] - pad, o.box[2] + pad, o.box[3] + pad];
  const W = bx[2] - bx[0], H = bx[3] - bx[1];
  const step = Math.max(3, Math.sqrt((W * H) / Math.max(1000, o.target)));
  const nx = Math.max(2, Math.ceil(W / step) + 1), ny = Math.max(2, Math.ceil(H / step) + 1);
  const n = nx * ny;
  const buckets = bucketsOf(o.land, bx, 160, pad);
  let depth: Float32Array = new Float32Array(n);
  const base = new Float32Array(n);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) depth[j * nx + i] = depthIn(buckets, bx[0] + i * step, bx[1] + j * step);
  const sm = o.smooth ?? 0;
  if (sm > 0) {
    const raw = depth;
    depth = blur(raw, nx, ny, Math.max(1, Math.round(sm / step / 1.6)));
    const noise = noiseOf(o.seed ?? 0, sm * 6);
    for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      depth[k] = clamp(Math.max(depth[k]! + noise(bx[0] + i * step, bx[1] + j * step) * sm * 0.45, raw[k]! - sm * 0.6), -DEPTH_RANGE, DEPTH_RANGE);
    }
    if (soft) territoryInto(depth, raw, { x0: bx[0], y0: bx[1], step, nx, ny }, o.territory!, o.warp!, o.beach);
    for (const f of o.keep ?? []) {
      const R = f[2] + o.beach + 24;
      const i0 = clamp(Math.floor((f[0] - R - bx[0]) / step), 0, nx - 1), i1 = clamp(Math.ceil((f[0] + R - bx[0]) / step), 0, nx - 1);
      const j0 = clamp(Math.floor((f[1] - R - bx[1]) / step), 0, ny - 1), j1 = clamp(Math.ceil((f[1] + R - bx[1]) / step), 0, ny - 1);
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
        const k = j * nx + i, v = R - Math.hypot(bx[0] + i * step - f[0], bx[1] + j * step - f[1]);
        if (v > depth[k]!) depth[k] = v;
      }
    }
  }
  /* Feedback 2026-12-19 (point 10): the land grows by the margin all round (bays narrow, capes widen alike): towers, pads and lines
     keep their places on the old land, the new strip between them and the water is towerless shore. */
  let wide: Float32Array | undefined;
  if (margin > 0) {
    /* Where the coast is soft (coastCharacter) the margin widens to SOFT_RUN x the drop there (the relief continued past the fields,
       x its amplitude), capped; smoothed over half a spacing so the coast line stays calm. Cliffs keep the plain margin. */
    const ch = coastCharacter(o.seed ?? 0, S), amp = o.relief?.ampRef ?? 0, maxW = Math.max(margin, SOFT_MAX_K * S);
    const w0 = new Float32Array(n);
    for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
      const x = bx[0] + i * step, y = bx[1] + j * step, k = j * nx + i;
      const drop = (reliefSample(o.relief ?? null, x, y, 'h') + BANK) * amp;
      w0[k] = margin + Math.max((1 - ch(x, y)) * clamp(SOFT_RUN * drop - margin, 0, maxW - margin), clamp(CLIFF_RUN * drop - margin, 0, maxW - margin));
    }
    wide = blur(w0, nx, ny, Math.max(1, Math.round((0.5 * S) / step / 1.6)));
    for (let k = 0; k < n; k += 1) depth[k] = clamp(depth[k]! + wide[k]!, -DEPTH_RANGE, DEPTH_RANGE + maxW);
    /* Near the water the depth is made a distance again (divided by how fast it runs; the coast line itself stays): where the margin widens
       quickly the whole beach was squeezed into a third of a grid step and its edge came out as a saw. */
    const fast = new Float32Array(n).fill(1);
    for (let j = 1; j < ny - 1; j += 1) for (let i = 1; i < nx - 1; i += 1) {
      const k = j * nx + i;
      fast[k] = Math.max(1, Math.hypot(depth[k + 1]! - depth[k - 1]!, depth[k + nx]! - depth[k - nx]!) / (2 * step));
    }
    const even = blur(fast, nx, ny, 2);
    for (let k = 0; k < n; k += 1) { const near = 1 - smooth(SHORE_EVEN * 0.3, SHORE_EVEN, Math.abs(depth[k]!)); depth[k] = depth[k]! * (1 - near + near / even[k]!); }
  }
  for (let k = 0; k < n; k += 1) base[k] = baseHeight(depth[k]!, o.beach);
  return { x0: bx[0], y0: bx[1], step, nx, ny, beach: o.beach, depth, base, buckets, ms: nowMs() - t0, ...(margin > 0 ? { margin, coastSeed: o.seed ?? 0, wide } : {}), ...(wide === undefined ? {} : shoreWays(depth, wide, nx, ny, step)) };
}

/**
 * The heightfield (r8 Part 3): the grid with the terrain of effort (masked: low shores, the massif inland) and the coast's bank,
 * flattened PADS under towers, fortresses and buildings (base and relief both flattened, so a pad stays flat at every amplitude and
 * nothing tilts or floats), the gradients, the baked light — valleys darker and ridges lighter (the relief against its neighbourhood
 * over ~0.35 tower spacings), the feet of things (`feet`: x, y, r) darker — and the camera's smoothed aim.
 */
export function terrainOf(g: LandGrid, reliefGrid: M3Relief | null, feetDiscs: readonly Disc[], pads: readonly Pad[] = []): Terrain {
  const t0 = nowMs();
  const { nx, ny, step, depth } = g;
  const n = nx * ny;
  const S = reliefGrid?.spacing ?? 120;
  const coastSharp = coastCharacter(g.coastSeed ?? 0, S);
  const relief = new Float32Array(n), massif = new Float32Array(n), ao = new Float32Array(n), grad = new Float32Array(n * 6);
  const base = g.base.slice();
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    const d = depth[k]!;
    /* Where the margin is wider than plain (a soft stretch, or the blurred edge of one) the slope is soft whatever the character says:
       a wide margin never ends in a cliff at the water. */
    const M = g.margin ?? 0, w = g.wide?.[k] ?? M;
    const x = g.x0 + i * step, y = g.y0 + j * step, h = reliefSample(reliefGrid, x, y, 'h'), drop = w > 0 ? (h * (reliefGrid?.ampRef ?? 0)) / w : 0;
    const sc = coastSharp(x, y) * (1 - smooth(M * 1.02, M * 1.5, w)) * (1 - smooth(LOW_DROP, HIGH_DROP, drop)), u = g.fall?.[k] ?? (w > 0 ? clamp(d / w, 0, 1) : 1), mask = coastMask(w > 0 ? u * w : d, w, sc, S * RELIEF_REACH);
    const way = Math.max(0, Math.min(d, g.way?.[k] ?? d)) / Math.max(1, reliefGrid?.ampRef ?? 1);
    relief[k] = w > 0 && u >= 1 ? h : Math.min(h * mask, CLIFF_MAX * way);
    massif[k] = reliefGrid === null ? 0 : reliefSample(reliefGrid, x, y, 'm') * mask + bankOf(d);
  }
  /* No needles: a vertex never stands above (or below) all eight of its neighbours — a cape, an islet or a crest one grid step wide. */
  if (reliefGrid !== null) for (let turn = 0; turn < 3; turn += 1) {
    const src = relief.slice();
    for (let j = 1; j < ny - 1; j += 1) for (let i = 1; i < nx - 1; i += 1) {
      const k = j * nx + i;
      if (!(depth[k]! > 0)) continue;
      let lo = Infinity, hi = -Infinity, sum = 0;
      for (let dj = -nx; dj <= nx; dj += nx) for (let di = -1; di <= 1; di += 1) if (di !== 0 || dj !== 0) { const v = src[k + dj + di]!; sum += v; if (v < lo) lo = v; if (v > hi) hi = v; }
      /* On the towerless shore an edge is rounded too: hardly above the mean of what lies round it. */
      if (g.fall !== undefined && g.fall[k]! < 1) hi = Math.min(hi, sum / 8 + (0.15 * step) / Math.max(1, reliefGrid.ampRef));
      relief[k] = clamp(src[k]!, Math.min(lo, hi), hi);
    }
  }
  const bx: Box = [g.x0, g.y0, g.x0 + (nx - 1) * step, g.y0 + (ny - 1) * step];
  /* Pads: the height at the centre (before any pad), blended out to the slope with a smoothstep. A blend ring ends where the
   * next pad's flat begins; where two rings overlap they add up (at most 1) towards the weighted mean of their heights. Owner
   * 2026-12-20: the strongest pad alone used to hold its height up to the middle between two towers — wide plates with a sharp edge. Things standing closer than their footprints plus ~3 grid steps cannot both be flat at different heights on this grid:
   * they share one terrace (the mean of their centre heights): closer than footprints + PAD_NEAR. */
  if (pads.length > 0) {
    const b0 = base.slice(), r0 = relief.slice(), m0 = massif.slice();
    const W = new Float32Array(n), sw = new Float64Array(n), sb = new Float64Array(n), sr = new Float64Array(n), sm = new Float64Array(n);
    const P = pads.length, up = Array.from({ length: P }, (_, i) => i);
    const root = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
    /* Feedback 2026-12-19 (point 11): only pads on about the same step share a terrace — a chain of close pads across a staircase
       joined deep and shallow fields into one mean (a tower of depth 1 stood 10 steps high, on a column). Pads further apart in height
       keep their own flats; placement leaves them the room of a slope (rgPlace.slopeGap). */
    const rc = pads.map((p) => bilinear(g, r0, p[0], p[1]));
    for (let a = 0; a < P; a += 1) for (let b = a + 1; b < P; b += 1) {
      const pa = pads[a]!, pb = pads[b]!;
      if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < pa[4] + pb[4] + PAD_NEAR && Math.abs(rc[a]! - rc[b]!) < PAD_SHARE) up[root(a)] = root(b);
    }
    /* How far each blend ring may reach. */
    const reach = pads.map((p, a) => {
      let R = p[3];
      pads.forEach((q, b) => { if (b === a) return; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d - q[2] < R) R = d - q[2]; });
      return Math.max(R, p[2] + Math.min(step, p[4]) * 0.5);
    });
    const cs = new Float64Array(P * 4);
    pads.forEach((p, i) => {
      const r = root(i) * 4;
      cs[r] += 1; cs[r + 1] += bilinear(g, b0, p[0], p[1]); cs[r + 2] += bilinear(g, r0, p[0], p[1]); cs[r + 3] += bilinear(g, m0, p[0], p[1]);
    });
    for (let pi = 0; pi < P; pi += 1) {
      const p = pads[pi]!, r = root(pi) * 4;
      const cb = cs[r + 1]! / cs[r]!, cr = cs[r + 2]! / cs[r]!, cm = cs[r + 3]! / cs[r]!;
      const R = reach[pi]!;
      const i0 = clamp(Math.floor((p[0] - R - g.x0) / step), 0, nx - 1), i1 = clamp(Math.ceil((p[0] + R - g.x0) / step), 0, nx - 1);
      const j0 = clamp(Math.floor((p[1] - R - g.y0) / step), 0, ny - 1), j1 = clamp(Math.ceil((p[1] + R - g.y0) / step), 0, ny - 1);
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
        const dd = Math.hypot(g.x0 + i * step - p[0], g.y0 + j * step - p[1]);
        if (dd >= R) continue;
        const w = 1 - smooth(p[2], R, dd);
        if (!(w > 0)) continue;
        /* 2026-12-19: within its footprint (+ 1–1.5 grid steps, smoothly) a pad alone decides — two pads whose flat discs overlap but
         * whose footprints are apart kept a few % of each other there, a step of several units on steep ground. Footprints closer than
         * 3 steps share one terrace (above), so these zones never overlap. */
        const own = 1 + 1e6 * (1 - smooth(p[4] + step, p[4] + 1.5 * step, dd));
        const k = j * nx + i, om = w * own;
        W[k] = Math.min(1, W[k]! + w);
        sw[k] += om; sb[k] += om * cb; sr[k] += om * cr; sm[k] += om * cm;
      }
    }
    for (let k = 0; k < n; k += 1) {
      const w = W[k]!;
      if (!(w > 0)) continue;
      const q = sw[k]!;
      base[k] = base[k]! + (sb[k]! / q - base[k]!) * w;
      relief[k] = relief[k]! + (sr[k]! / q - relief[k]!) * w;
      massif[k] = massif[k]! + (sm[k]! / q - massif[k]!) * w;
    }
  }
  /* Gradients (central differences); light: the relief against its blurred neighbourhood, the feet of things. */
  const at = (a: Float32Array, i: number, j: number) => a[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)]!;
  /*
    Feedback 2026-12-19 (phone, point 2) — the baked light is ONLY contact shade now (the feet of things, the wet beach). The old
    "valleys darker, ridges lighter" term compared the raw relief channels (fractions of an amplitude for the hills, world units for
    the bank) with their blur over 0.35 spacings — not the drawn surface: every field lower than a neighbour field turned dark as a
    whole and every staircase step left a smeared dark band at its foot. The surface's own light comes from its facet normals (shader).
  */
  const feet = bucketsOf(feetDiscs, bx, 160, 0);
  let baseMax = -Infinity, reliefMax = 0, massifMax = 0;
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    grad[k * 6] = (at(base, i + 1, j) - at(base, i - 1, j)) / (2 * step);
    grad[k * 6 + 1] = (at(base, i, j + 1) - at(base, i, j - 1)) / (2 * step);
    grad[k * 6 + 2] = (at(relief, i + 1, j) - at(relief, i - 1, j)) / (2 * step);
    grad[k * 6 + 3] = (at(relief, i, j + 1) - at(relief, i, j - 1)) / (2 * step);
    grad[k * 6 + 4] = (at(massif, i + 1, j) - at(massif, i - 1, j)) / (2 * step);
    grad[k * 6 + 5] = (at(massif, i, j + 1) - at(massif, i, j - 1)) / (2 * step);
    let a = 1;
    const x = bx[0] + i * step, y = bx[1] + j * step;
    const fi = clamp(Math.floor((x - feet.x0) / feet.size), 0, feet.nx - 1), fj = clamp(Math.floor((y - feet.y0) / feet.size), 0, feet.ny - 1);
    for (const f of feet.cells.get(fj * feet.nx + fi) ?? []) {
      const dd = Math.hypot(x - f[0], y - f[1]);
      if (dd < f[2] * 2) a *= 1 - 0.24 * (1 - smooth(f[2] * 0.8, f[2] * 2, dd));
    }
    /* The beach slope a little darker under the water line. */
    if (depth[k]! < -g.beach * 0.5) a *= 0.9;
    ao[k] = clamp(a, 0.45, 1);
    baseMax = Math.max(baseMax, base[k]!);
    reliefMax = Math.max(reliefMax, relief[k]!);
    massifMax = Math.max(massifMax, massif[k]!);
  }
  const R = Math.max(1, Math.round((0.5 * S) / step / 1.6));
  return {
    ...g, base, relief, massif, ampRef: reliefGrid?.ampRef ?? 0, ao, grad, aimBase: blur(base, nx, ny, R), aimRel: blur(relief, nx, ny, R), aimMas: blur(massif, nx, ny, R),
    baseMax, reliefMax, massifMax, reliefMs: nowMs() - t0, fine: null, fineV: 0
  };
}

/** A grid array at (x, y) on the mesh's own triangles (like `heightAt`, one channel). */
function triAt(t: { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number }, a: Float32Array, x: number, y: number, stride = 1, o = 0): number {
  const fx = clamp((x - t.x0) / t.step, 0, t.nx - 1.000001), fy = clamp((y - t.y0) / t.step, 0, t.ny - 1.000001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const q = (ii: number, jj: number) => a[(jj * t.nx + ii) * stride + o]!;
  const A = q(i, j), B = q(i + 1, j), C = q(i, j + 1);
  if (u + v <= 1) return A + u * (B - A) + v * (C - A);
  const D = q(i + 1, j + 1);
  return D + (1 - u) * (C - D) + (1 - v) * (B - D);
}

/**
 * r8 Part 4 — the finer patch over the coarse vertex range [i0, i1] × [j0, j1], `k` times finer: the land depth sampled bilinearly
 * (it is smooth), the base height, hills, massif, bank and pads evaluated again per fine vertex (`terrainOf` on the fine grid: a
 * round beach and crisp pad edges instead of one coarse triangle), then stitched: within 1.5 coarse steps of the patch's edge every
 * channel slides to the coarse mesh's own value, exactly equal on the edge (no crack, no step).
 */
export function finePatchOf(t: Terrain, range: { readonly i0: number; readonly j0: number; readonly i1: number; readonly j1: number }, k: number, reliefGrid: M3Relief | null, feet: readonly Disc[], pads: readonly Pad[]): FinePatch {
  const i0 = clamp(range.i0, 0, t.nx - 2), j0 = clamp(range.j0, 0, t.ny - 2), i1 = clamp(range.i1, i0 + 1, t.nx - 1), j1 = clamp(range.j1, j0 + 1, t.ny - 1);
  const step = t.step / k, nx = (i1 - i0) * k + 1, ny = (j1 - j0) * k + 1, n = nx * ny;
  const x0 = t.x0 + i0 * t.step, y0 = t.y0 + j0 * t.step;
  const depth = new Float32Array(n), base = new Float32Array(n), wide = t.wide === undefined ? undefined : new Float32Array(n);
  const way = t.way === undefined ? undefined : new Float32Array(n), fall = t.fall === undefined ? undefined : new Float32Array(n);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const o = j * nx + i, d = bilinear(t, t.depth, x0 + i * step, y0 + j * step);
    depth[o] = d; base[o] = baseHeight(d, t.beach);
    if (wide !== undefined) wide[o] = bilinear(t, t.wide!, x0 + i * step, y0 + j * step);
    if (way !== undefined) way[o] = bilinear(t, t.way!, x0 + i * step, y0 + j * step);
    if (fall !== undefined) fall[o] = bilinear(t, t.fall!, x0 + i * step, y0 + j * step);
  }
  const g: LandGrid = { x0, y0, step, nx, ny, beach: t.beach, depth, base, buckets: t.buckets, ms: 0, ...(t.margin === undefined ? {} : { margin: t.margin, coastSeed: t.coastSeed ?? 0, wide }), ...(way === undefined || fall === undefined ? {} : { way, fall }) };
  const ft = terrainOf(g, reliefGrid, feet, pads);
  const X1 = x0 + (nx - 1) * step, Y1 = y0 + (ny - 1) * step, seam = t.step * 1.5;
  const mut = ft as unknown as { base: Float32Array; relief: Float32Array; massif: Float32Array; ao: Float32Array; grad: Float32Array; depth: Float32Array; wide?: Float32Array };
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const x = x0 + i * step, y = y0 + j * step, e = Math.min(x - x0, X1 - x, y - y0, Y1 - y);
    if (e >= seam) continue;
    const w = smooth(0, seam, e), o = j * nx + i;
    const mix = (a: Float32Array, c: Float32Array, stride = 1, ch = 0) => { a[o * stride + ch] = triAt(t, c, x, y, stride, ch) + (a[o * stride + ch]! - triAt(t, c, x, y, stride, ch)) * w; };
    mix(mut.base, t.base); mix(mut.relief, t.relief); mix(mut.massif, t.massif); mix(mut.ao, t.ao); mix(mut.depth, t.depth);
    if (mut.wide !== undefined && t.wide !== undefined) mix(mut.wide, t.wide);
    for (let ch = 0; ch < 6; ch += 1) mix(mut.grad, t.grad, 6, ch);
  }
  return { t: ft, box: [x0, y0, X1, Y1], i0, j0, i1, j1, k };
}

/** Puts a finer patch on a terrain (or takes it away): `heightAt` reads it from now on. */
export function setFine(t: Terrain, p: FinePatch | null): void {
  if (t.fine === p) return;
  t.fine = p;
  t.fineV += 1;
}

/** The camera's aim height at (x, y): the ground smoothed over about half a tower spacing (no bobbing over every hill and pad). */
export const aimAt = (t: Terrain, x: number, y: number, amp: number): number => bilinear(t, t.aimBase, x, y) + bilinear(t, t.aimRel, x, y) * amp + bilinear(t, t.aimMas, x, y) * massifAmp(amp, t.ampRef);

/** Land depth at any ground point (the same discs). */
/** The land depth anywhere — from the (smoothed) grid, the same coast the mesh shows. */
export const landDepth = (t: LandGrid, x: number, y: number): number => bilinear(t, t.depth, x, y);
/** Feedback 2026-12-19 (point 10): the depth from the island's OWN coast (inside the coastal margin: below 0 — towerless shore). */
export const innerDepth = (t: LandGrid, x: number, y: number): number => bilinear(t, t.depth, x, y) - (t.wide !== undefined ? bilinear(t, t.wide, x, y) : t.margin ?? 0);

/**
 * The ground's height at (x, y) with the hills at `amp` (the massif at massifAmp(amp)) — interpolated on the mesh's own two triangles per quad (a, b, c) and
 * (b, d, c), so CPU and GPU agree to float precision.
 */
export function heightAt(t: Terrain, x: number, y: number, amp: number): number {
  const fp = t.fine;
  if (fp !== null && x >= fp.box[0] && y >= fp.box[1] && x <= fp.box[2] && y <= fp.box[3]) return heightAt(fp.t, x, y, amp);
  const fx = clamp((x - t.x0) / t.step, 0, t.nx - 1.000001), fy = clamp((y - t.y0) / t.step, 0, t.ny - 1.000001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const am = massifAmp(amp, t.ampRef);
  const h = (ii: number, jj: number) => { const k = jj * t.nx + ii; return t.base[k]! + t.relief[k]! * amp + t.massif[k]! * am; };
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

/** How many quads a tile has a side: few draw calls (≤ ~100 tiles, most of them out of view close up), but small enough to cull. */
export const tileQuads = (t: LandGrid): number => Math.max(16, Math.ceil(Math.max(t.nx, t.ny) / 10));

/* -- The region raster ------------------------------------------------------------------------------------------------------------ */

export interface RegionRaster {
  readonly x0: number; readonly y0: number; readonly texel: number; readonly w: number; readonly h: number;
  /** RGBA: R + 256·G the deepest region's index (0: none), B its top region's index (mod 256). */
  readonly ids: Uint8Array;
  /**
   * RGBA: R distance to the nearest top-level border, G to the nearest deeper border (0–255 = 0–`reach` world units); A (2026-12-19)
   * to the nearest edge of the texel's deepest region, of any kind (0–255 = 0–TINT_FADE): the tints fade out towards it.
   */
  readonly borders: Uint8Array;
  readonly reach: number;
  /** Index → region key (1-based; 0 none) and the leaf's index. */
  readonly leaves: readonly string[];
  readonly index: ReadonlyMap<string, number>;
  /** Border segments found (top, deeper; round 4: field borders) — for checks. */
  readonly segments: { readonly top: number; readonly sub: number; readonly field?: number };
  readonly ms: number;
  /**
   * 2026-12-19 (map round 4) — a raster of FIELDS (`fieldRaster`): `leaves` are the fields (tower ids, 1-based), `region` the deepest
   * region of each (same index), `plot` per texel the way from its seat to its field's edge (0 at the seat … 255 at the edge: the plot
   * before conquest grows over it). Borders: R top-level, G deeper region borders, B field borders (each arc stamped once).
   */
  readonly fields?: { readonly region: readonly string[]; readonly plot: Uint8Array };
}

/** 2026-12-19 — over how many world units a region's tint fades out towards its edge (the raster's A channel). */
export const TINT_FADE = 56;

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
    /* 2026-12-19: crossings per row from each segment's own rows (the warped rings have many short segments). */
    const rows: number[][] = Array.from({ length: j1 - j0 + 1 }, () => []);
    for (const ring of r.rings) {
      const m = ring.length / 2;
      for (let e = 0; e < m; e += 1) {
        const ax = ring[e * 2]!, ay = ring[e * 2 + 1]!, bx = ring[((e + 1) % m) * 2]!, by = ring[((e + 1) % m) * 2 + 1]!;
        if (ay === by) continue;
        const lo = Math.min(ay, by), hi = Math.max(ay, by);
        const ja = Math.max(j0, Math.ceil((lo - box[1]) / texel - 0.5)), jb = Math.min(j1, Math.floor((hi - box[1]) / texel - 0.5));
        for (let j = ja; j <= jb; j += 1) {
          const yc = box[1] + (j + 0.5) * texel;
          if ((ay <= yc) === (by <= yc)) continue;
          rows[j - j0]!.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
        }
      }
    }
    for (let j = j0; j <= j1; j += 1) {
      const xs = rows[j - j0]!;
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
  /*
    2026-12-19 (the natural island) — A: the distance to the nearest edge of a deepest region (to another region, or to no region:
    the rings' outer edge), 0–255 = 0–TINT_FADE world units: the terrain shader fades the tints out towards it, so a tint never ends
    in a hard line where the land runs on past its region (the coast is the land's, not the rings').
  */
  const edge = new Uint8Array(w * h).fill(1);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const o = j * w + i, k = idAt[o]!;
    if (k === 0) continue;
    if ((i > 0 && idAt[o - 1] !== k) || (i < w - 1 && idAt[o + 1] !== k) || (j > 0 && idAt[o - w] !== k) || (j < h - 1 && idAt[o + w] !== k)) edge[o] = 0;
  }
  const fade = signedDistance(edge, w, h, texel, TINT_FADE, true);
  for (let o = 0; o < w * h; o += 1) borders[o * 4 + 3] = clamp(Math.round((Math.max(0, fade[o]! + texel * 0.5) / TINT_FADE) * 255), 0, 255);
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now();
  return { x0: box[0], y0: box[1], texel, w, h, ids, borders, reach, leaves, index, segments: { top: nTop, sub: nSub }, ms: t1 - t0 };
}

/** The ids' alpha of a texel past the fields that only carries a colour on (the coastal margin): nobody's ground for picking. */
const SHORE_FILL = 128;

/** The deepest region at a ground point (its key; null: none). */
export function regionAt(r: RegionRaster, x: number, y: number): string | null {
  const i = Math.floor((x - r.x0) / r.texel), j = Math.floor((y - r.y0) / r.texel);
  if (i < 0 || j < 0 || i >= r.w || j >= r.h) return null;
  const o = (j * r.w + i) * 4;
  const k = r.ids[o]! + 256 * r.ids[o + 1]!;
  if (k === 0 || r.ids[o + 3] === SHORE_FILL) return null;
  return r.fields !== undefined ? r.fields.region[k] ?? null : r.leaves[k] ?? null;
}

/** 2026-12-19 (map round 4) — the field (tower id) at a ground point on a field raster; null: none (or a region raster). */
export function fieldAtRaster(r: RegionRaster, x: number, y: number): string | null {
  if (r.fields === undefined) return null;
  const i = Math.floor((x - r.x0) / r.texel), j = Math.floor((y - r.y0) / r.texel);
  if (i < 0 || j < 0 || i >= r.w || j >= r.h) return null;
  const o = (j * r.w + i) * 4;
  const k = r.ids[o]! + 256 * r.ids[o + 1]!;
  return k === 0 || r.ids[o + 3] === SHORE_FILL ? null : r.leaves[k] ?? null;
}

/* -- 2026-12-19 (map round 4): fields, one stamp per arc, ownership ---------------------------------------------------------------- */

/** Stamps the distance to a polyline into one channel of an RGBA raster (the smaller value wins; 0–255 = 0–reach). */
function stampLine(out: Uint8Array, ch: number, pts: readonly number[], g: { readonly x0: number; readonly y0: number; readonly texel: number; readonly w: number; readonly h: number }, reach: number): number {
  let n = 0;
  for (let e = 0; e + 3 < pts.length; e += 2) {
    const ax = pts[e]!, ay = pts[e + 1]!, bx = pts[e + 2]!, by = pts[e + 3]!;
    const i0 = clamp(Math.floor((Math.min(ax, bx) - reach - g.x0) / g.texel), 0, g.w - 1), i1 = clamp(Math.ceil((Math.max(ax, bx) + reach - g.x0) / g.texel), 0, g.w - 1);
    const j0 = clamp(Math.floor((Math.min(ay, by) - reach - g.y0) / g.texel), 0, g.h - 1), j1 = clamp(Math.ceil((Math.max(ay, by) + reach - g.y0) / g.texel), 0, g.h - 1);
    const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    n += 1;
    /* 2026-12-28: outside this window (close up most of the arcs) there is nothing to draw. */
    if (Math.max(ax, bx) + reach < g.x0 || Math.max(ay, by) + reach < g.y0 || Math.min(ax, bx) - reach > g.x0 + g.w * g.texel || Math.min(ay, by) - reach > g.y0 + g.h * g.texel) continue;
    for (let j = j0; j <= j1; j += 1) {
      const py = g.y0 + (j + 0.5) * g.texel;
      for (let i = i0; i <= i1; i += 1) {
        const px = g.x0 + (i + 0.5) * g.texel;
        const u = L2 === 0 ? 0 : clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2, 0, 1);
        const ex = px - (ax + (bx - ax) * u), ey = py - (ay + (by - ay) * u), d2 = ex * ex + ey * ey;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2);
        const o = (j * g.w + i) * 4 + ch;
        const v = Math.round((d / reach) * 255);
        if (v < out[o]!) out[o] = v;
      }
    }
  }
  return n;
}

/**
 * 2026-12-19 (map round 4) — THE RASTER OF FIELDS over `box` (at most `size` texels a side): ids = the field (scanline fill of its
 * rings, built from the arcs), borders stamped ONCE PER ARC by the level it separates (R the top regions, G deeper regions, B two
 * fields of one region; the coast and Start not drawn), A the distance to the edge of the texel's deepest region (the tints fade
 * there, as before), and per texel the plot coordinate: distance to the seat / (that + distance to the field's edge).
 */
export function fieldRaster(regions: readonly M3Region[], F: M3Fields, box: Box, size: number, withPlot = true): RegionRaster {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now();
  const W = box[2] - box[0], H = box[3] - box[1];
  const texel = Math.max(W, H) / size;
  const w = Math.max(1, Math.ceil(W / texel)), h = Math.max(1, Math.ceil(H / texel));
  const ids = new Uint8Array(w * h * 4);
  const leaves: string[] = ['', ...F.towers];
  const region: string[] = ['', ...F.leaf];
  const index = new Map<string, number>(F.towers.map((id, i) => [id, i + 1] as const));
  const byKey = new Map(regions.map((r) => [r.key, r] as const));
  const tops = new Map<string, number>();
  let topN = 0;
  for (const r of regions) if (r.parent === null) { topN += 1; tops.set(r.key, topN); }
  const idAt = new Uint16Array(w * h);
  F.rings.forEach((rings, f) => {
    const k = f + 1;
    const top = tops.get(topOf(byKey, F.leaf[f]!)) ?? 0;
    let y0 = Infinity, y1 = -Infinity;
    for (const ring of rings) for (let i = 1; i < ring.length; i += 2) { y0 = Math.min(y0, ring[i]!); y1 = Math.max(y1, ring[i]!); }
    if (!Number.isFinite(y0)) return;
    const j0 = clamp(Math.floor((y0 - box[1]) / texel), 0, h - 1), j1 = clamp(Math.ceil((y1 - box[1]) / texel), 0, h - 1);
    const rows: number[][] = Array.from({ length: j1 - j0 + 1 }, () => []);
    for (const ring of rings) {
      const m = ring.length / 2;
      for (let e = 0; e < m; e += 1) {
        const ax = ring[e * 2]!, ay = ring[e * 2 + 1]!, bx = ring[((e + 1) % m) * 2]!, by = ring[((e + 1) % m) * 2 + 1]!;
        if (ay === by) continue;
        const lo = Math.min(ay, by), hi = Math.max(ay, by);
        const ja = Math.max(j0, Math.ceil((lo - box[1]) / texel - 0.5)), jb = Math.min(j1, Math.floor((hi - box[1]) / texel - 0.5));
        for (let j = ja; j <= jb; j += 1) {
          const yc = box[1] + (j + 0.5) * texel;
          if ((ay <= yc) === (by <= yc)) continue;
          rows[j - j0]!.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
        }
      }
    }
    for (let j = j0; j <= j1; j += 1) {
      const xs = rows[j - j0]!;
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
  });
  const reach = Math.max(texel * 6, 18);
  const borders = new Uint8Array(w * h * 4).fill(255);
  const g = { x0: box[0], y0: box[1], texel, w, h };
  let nTop = 0, nSub = 0, nField = 0;
  for (const a of F.arcs) {
    if (a.kind === 'coast' || a.kind === 'start') continue;
    if (a.kind === 'field') nField += stampLine(borders, 2, a.points, g, reach);
    else if (a.depth === 0) nTop += stampLine(borders, 0, a.points, g, reach);
    else nSub += stampLine(borders, 1, a.points, g, reach);
  }
  /* A: the distance to the edge of the texel's deepest region (field edges inside one region do not count). */
  const regIdx = new Map<string, number>();
  const regOf = new Uint16Array(w * h);
  for (let o = 0; o < w * h; o += 1) { const k = idAt[o]!; if (k === 0) continue; const rk = region[k]!; let ri = regIdx.get(rk); if (ri === undefined) { ri = regIdx.size + 1; regIdx.set(rk, ri); } regOf[o] = ri; }
  const edge = new Uint8Array(w * h).fill(1), fedge = new Uint8Array(w * h).fill(1);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const o = j * w + i;
    if (idAt[o] === 0) { fedge[o] = 0; continue; }
    const k = regOf[o]!, f = idAt[o]!;
    /* 2026-12-28: four plain comparisons — a list and two functions per texel were a third of this raster's time (it is made anew when the map comes to rest). */
    const l = i > 0 ? o - 1 : o, r = i < w - 1 ? o + 1 : o, u = j > 0 ? o - w : o, b = j < h - 1 ? o + w : o;
    if (idAt[l] === f && idAt[r] === f && idAt[u] === f && idAt[b] === f) continue;
    fedge[o] = 0;
    if (regOf[l] !== k || regOf[r] !== k || regOf[u] !== k || regOf[b] !== k) edge[o] = 0;
  }
  const fade = signedDistance(edge, w, h, texel, TINT_FADE, true);
  for (let o = 0; o < w * h; o += 1) borders[o * 4 + 3] = clamp(Math.round((Math.max(0, fade[o]! + texel * 0.5) / TINT_FADE) * 255), 0, 255);
  /* The plot coordinate: 0 at the seat, 1 at the field's edge (both sides of a border read 1: smooth under linear filtering). */
  const toEdge = withPlot ? signedDistance(fedge, w, h, texel, 4 * F.spacing, true) : new Float32Array(0);
  const plot = new Uint8Array(withPlot ? w * h : 0);
  if (withPlot) for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const o = j * w + i, k = idAt[o]!;
    if (k === 0) { plot[o] = 255; continue; }
    const s = F.seat[k - 1]!;
    const ds = Math.hypot(box[0] + (i + 0.5) * texel - s[0], box[1] + (j + 0.5) * texel - s[1]);
    const de = Math.max(0, toEdge[o]! + texel * 0.5);
    plot[o] = clamp(Math.round((ds / Math.max(1e-6, ds + de)) * 255), 0, 255);
  }
  /* Owner 2026-12-20: the colours run on over the coastal margin — every texel past the fields takes its nearest field (never Start's
     clearing: it is enclosed by the arcs of kind 'start' and stays plain), as a colour only (SHORE_FILL). */
  {
    const isStart = (o: number): boolean => { const G = F.grid, x = box[0] + ((o % w) + 0.5) * texel, y = box[1] + (Math.floor(o / w) + 0.5) * texel, i = Math.round((x - G.x0) / G.step), j = Math.round((y - G.y0) / G.step); return i >= 0 && j >= 0 && i < G.nx && j < G.ny && G.label[j * G.nx + i] === -2; };
    let front: number[] = [];
    for (let o = 0; o < w * h; o += 1) if (idAt[o] !== 0) { const i = o % w; if ((i > 0 && idAt[o - 1] === 0) || (i < w - 1 && idAt[o + 1] === 0) || (o >= w && idAt[o - w] === 0) || (o + w < w * h && idAt[o + w] === 0)) front.push(o); }
    const rounds = Math.ceil((2.6 * F.spacing) / texel);
    for (let r = 0; r < rounds && front.length > 0; r += 1) {
      const next: number[] = [];
      for (const o of front) {
        const i = o % w, j = (o - i) / w;
        /* Four and eight neighbours in turn: round, not diamond-shaped, fronts. */
        for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
          if ((di === 0 && dj === 0) || (r % 2 === 0 && di !== 0 && dj !== 0)) continue;
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= w || b >= h) continue;
          const q = b * w + a;
          if (idAt[q] !== 0 || isStart(q)) continue;
          idAt[q] = idAt[o]!;
          ids[q * 4] = ids[o * 4]!; ids[q * 4 + 1] = ids[o * 4 + 1]!; ids[q * 4 + 2] = ids[o * 4 + 2]!; ids[q * 4 + 3] = SHORE_FILL;
          next.push(q);
        }
      }
      front = next;
    }
  }
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now();
  return { x0: box[0], y0: box[1], texel, w, h, ids, borders, reach, leaves, index, segments: { top: nTop, sub: nSub, field: nField }, ms: t1 - t0, fields: { region, plot } };
}

/** The ownership texture: R the distance to the frontier (0–255 = 0–reach), G the plot coordinate (static), A 255. */
export interface OwnRaster { readonly data: Uint8Array; readonly w: number; readonly h: number; readonly reach: number; readonly key: string; readonly frontier: number; readonly ms: number }

let ownBuilds = 0;
/** How many ownership textures were built — the check proves they are built only when the ownership changes. */
export const ownRasterBuilds = (): number => ownBuilds;

/** Mine = held or contested (contested still is; lost is no longer). */
export const isMine = (s: M3OwnState | undefined): boolean => s === 'held' || s === 'contested';

/** The label of Start's own area in the fields (`rgFields.START`). */
export const START_LABEL = -2;

/**
 * The frontier: every arc with exactly one side mine — closed curves round my territory (the coast parts included; the shader draws
 * it on land only). 2026-12-19 (owner, evening): START'S AREA IS MINE from the beginning (a new learner sees a small home round
 * Start); the sea is never mine.
 */
export function frontierArcs(F: M3Fields, own: M3Own): number[] {
  const mine = (l: number) => l === START_LABEL || (l >= 0 && isMine(own.state[l]));
  const out: number[] = [];
  F.arcs.forEach((a, i) => { if (mine(a.left) !== mine(a.right)) out.push(i); });
  return out;
}

/** The ownership texture of a field raster (`key`: which fields are mine — the frontier depends on nothing else). */
export function ownRaster(R: RegionRaster, F: M3Fields, own: M3Own): OwnRaster {
  const t0 = typeof performance === 'undefined' ? Date.now() : performance.now();
  ownBuilds += 1;
  const data = new Uint8Array(R.w * R.h * 4);
  const plot = R.fields?.plot;
  for (let o = 0; o < R.w * R.h; o += 1) { data[o * 4] = 255; data[o * 4 + 1] = plot?.[o] ?? 255; data[o * 4 + 3] = 255; }
  const arcs = frontierArcs(F, own);
  const reach = R.reach;
  for (const i of arcs) stampLine(data, 0, F.arcs[i]!.points, R, reach);
  const t1 = typeof performance === 'undefined' ? Date.now() : performance.now();
  return { data, w: R.w, h: R.h, reach, key: mineKey(own), frontier: arcs.length, ms: t1 - t0 };
}

/** Which fields are mine, as a short text (the ownership texture's key). */
export const mineKey = (own: M3Own): string => own.state.map((s) => (isMine(s) ? '1' : '0')).join('');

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
