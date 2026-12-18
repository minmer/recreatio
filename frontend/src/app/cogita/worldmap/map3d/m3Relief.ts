/**
 * 2026-12-18 (r8, Part 3) — THE RELIEF OF EFFORT for the 3D map, pure (main chunk). Relief = effort, as before: every tower's full
 * height (own part + one disc per missing prerequisite) raises the ground around it — now in two channels so it reads at every zoom.
 * <code>
 *   effort    e = 1 − exp(−h / H_REF) per tower (soft: a world where little is missing stays low, a huge tower never makes a spike;
 *             no hard clamp, so there are no flat-topped plateaus)
 *   massif    the smoothed effort of the neighbourhood (σ = 1.5 × the tower spacing, a weighted mean that thins out where towers
 *             thin out) × W_MASSIF: the island's shape — a high massif where much is missing, low shores
 *   hills     one round hill per tower (σ = 0.42 × spacing: neighbours stay apart by a shallow saddle) × W_HILL: the tower stands on
 *             the summit of its own hill
 *   amplitude one eased number per level, `amp` = the hills' amplitude (world units); the massif's follows from it (`massifAmp`).
 *             The reference A = AMP_K × spacing × height scale. Region levels: hills A, massif A. Whole island: hills 0.45 A,
 *             massif 1.9 A — a gentle vertical exaggeration of the island's shape while the single hills calm down (no egg crate
 *             from afar). Region of regions: in between.
 * </code>
 */

import type { Box, M3Level, M3Relief } from './m3Types';

/** Effort reference (world units of tower height at height scale 1). */
const H_REF = 130;
/** The reference amplitude: AMP_K × the tower spacing (× the height scale). */
export const AMP_K = 0.75;
/** The hills' share of the reference amplitude per level (island · region of regions · region · tower). */
export const HILL_K: Readonly<Record<M3Level, number>> = { 0: 0.3, 1: 0.7, 2: 1, 3: 1 };
/** The massif at the island (× the reference amplitude) — reached when the hills are at HILL_K[0]. */
const MASSIF_ISLAND = 1.9;
/** Weights of the two channels (relief values 0 … ~0.5 each). */
const W_MASSIF = 0.55, W_HILL = 0.5;

export interface EffortPoint { readonly x: number; readonly y: number; readonly h: number }

/** The reference amplitude (world units) of a spacing and height scale. */
export const ampRefOf = (spacing: number, hs: number): number => AMP_K * spacing * hs;
/** The hills' amplitude at a level (the eased number, `Map3DInput.reliefAmp`). */
export const ampOf = (ampRef: number, level: M3Level): number => ampRef * HILL_K[level];

/**
 * The massif's amplitude for a hills' amplitude `amp` (both world units): A at the region levels, rising to 1.9 A while the hills
 * calm down to 0.45 A at the island; towards 0 with the hills when the relief is switched off (continuous, so easing never jumps).
 */
export function massifAmp(amp: number, ampRef: number): number {
  if (!(ampRef > 0) || !(amp > 0)) return 0;
  const k = Math.min(1, amp / ampRef), k0 = HILL_K[0];
  const up = 1 + (MASSIF_ISLAND - 1) * Math.min(1, (1 - k) / (1 - k0));
  return ampRef * up * Math.min(1, k / k0);
}

/** Gaussian splat of weights `w` on a grid (and, when `sum` is given, the plain kernel sum too). */
function splat(pts: readonly EffortPoint[], w: readonly number[], x0: number, y0: number, cell: number, nx: number, ny: number, sigma: number, out: Float32Array, sum?: Float32Array): void {
  const reach = 3 * sigma, inv = 1 / (2 * sigma * sigma);
  pts.forEach((p, k) => {
    const wk = w[k]!;
    const i0 = Math.max(0, Math.floor((p.x - reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((p.x + reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((p.y - reach - y0) / cell)), j1 = Math.min(ny - 1, Math.ceil((p.y + reach - y0) / cell));
    for (let j = j0; j <= j1; j += 1) {
      const dy = y0 + j * cell - p.y;
      for (let i = i0; i <= i1; i += 1) {
        const dx = x0 + i * cell - p.x;
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        const g = Math.exp(-d2 * inv);
        out[j * nx + i] += wk * g;
        if (sum !== undefined) sum[j * nx + i] += g;
      }
    }
  });
}

/**
 * The relief grids over `box` (hills and massif, each 0 … ~0.5) from the towers' full heights (`h`, world units incl. the height scale
 * `hs`) and the tower spacing (median nearest-neighbour distance). At most MAX cells a side.
 */
export function reliefField(pts: readonly EffortPoint[], box: Box, spacing: number, hs: number): M3Relief {
  const MAX = 380;
  const S = Math.max(20, spacing);
  const sH = 0.42 * S, sM = 1.5 * S;
  const W = Math.max(1, box[2] - box[0]), H = Math.max(1, box[3] - box[1]);
  const cell = Math.max(sH / 3, W / MAX, H / MAX);
  const nx = Math.max(2, Math.ceil(W / cell) + 1), ny = Math.max(2, Math.ceil(H / cell) + 1);
  const e = pts.map((p) => (p.h > 0.01 ? 1 - Math.exp(-p.h / (H_REF * Math.max(0.05, hs))) : 0));
  /* Hills on the fine grid. */
  const h = new Float32Array(nx * ny);
  splat(pts, e.map((v) => v * W_HILL), box[0], box[1], cell, nx, ny, sH, h);
  /* The massif on a coarse grid (a weighted mean of the effort around; thin where towers are few), sampled bilinearly. */
  const cM = Math.max(sM / 3, cell);
  const mx = Math.max(2, Math.ceil(W / cM) + 1), my = Math.max(2, Math.ceil(H / cM) + 1);
  const A = new Float32Array(mx * my), Wt = new Float32Array(mx * my);
  splat(pts, e, box[0], box[1], cM, mx, my, sM, A, Wt);
  for (let k = 0; k < A.length; k += 1) A[k] = A[k]! / (Wt[k]! + 1.5);
  const m = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j += 1) {
    const fy = Math.min(my - 1.000001, (j * cell) / cM), j0 = Math.floor(fy), v = fy - j0;
    for (let i = 0; i < nx; i += 1) {
      const fx = Math.min(mx - 1.000001, (i * cell) / cM), i0 = Math.floor(fx), u = fx - i0;
      const q = (a: number, b: number) => A[b * mx + a]!;
      m[j * nx + i] = W_MASSIF * ((q(i0, j0) * (1 - u) + q(i0 + 1, j0) * u) * (1 - v) + (q(i0, j0 + 1) * (1 - u) + q(i0 + 1, j0 + 1) * u) * v);
    }
  }
  let sum = 0;
  pts.forEach((p, k) => { sum = (sum * 31 + Math.round(e[k]! * 997) * 7 + Math.round(p.x) * 13 + Math.round(p.y) * 17) % 2147483647; });
  const ampRef = ampRefOf(S, hs);
  return { x0: box[0], y0: box[1], cell, nx, ny, h, m, spacing: S, ampRef, ampMax: ampRef * MASSIF_ISLAND, key: `p3:${nx}x${ny}:${sum.toString(36)}:${S.toFixed(1)}:${hs.toFixed(2)}` };
}
