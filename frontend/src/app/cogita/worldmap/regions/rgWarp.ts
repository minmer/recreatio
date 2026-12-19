/**
 * 2026-12-19 (map round 3, the natural island) — THE ISLAND'S WARP, pure: one smooth displacement field per island, seeded by its hash.
 * <code>
 *   warp     three octaves (WARP_LOW / WARP_MID / WARP_FINE: wavelengths 3.4 / 1.1 / 0.7 cell spacings): bends the long straight
 *            runs of the hex territories into bays and capes and leaves no straight piece longer than about a tower spacing; each
 *            octave turned by its own odd angle (no axis is preferred)
 *   shape    a scalar field (bays and capes of the land threshold): a low gradient noise plus bumps that never fall quiet (BUMPS)
 *   used by  `rgIsland.ts` (region borders and rings: every point moved by the warp, held back near towers and hubs) and
 *            `m3Terrain.ts` (the territory land field sampled at p − warp(p)) — the same field, so coast, borders and tints bend together
 * </code>
 * The same seed and point give the same value on every device (integer hashing, no Math.random).
 */

/** A seed from a text (FNV-1a). */
export function warpSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Gradient noise in about −1 … 1 with lattice cells of `wave` world units, the lattice turned by `turn` radians. */
function gradientOf(seed: number, wave: number, turn: number): (x: number, y: number) => number {
  const c = Math.cos(turn), s = Math.sin(turn);
  const grad = (i: number, j: number): [number, number] => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const a = (((h ^ (h >>> 16)) >>> 0) / 4294967296) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const fx = (x * c - y * s) / wave, fy = (x * s + y * c) / wave;
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const dot = (di: number, dj: number) => { const g = grad(i + di, j + dj); return g[0] * (u - di) + g[1] * (v - dj); };
    const a = dot(0, 0), b = dot(1, 0), d = dot(0, 1), e = dot(1, 1);
    const U = fade(u), V = fade(v);
    return 1.6 * ((a * (1 - U) + b * U) * (1 - V) + (d * (1 - U) + e * U) * V);
  };
}

/**
 * Bumps that never fall quiet: one per cell of a turned lattice of `size` world units, at a seeded spot inside it, a seeded sign and a
 * height of 0.6 … 1, a smooth kernel of radius BUMP_R × `size` (every point has several bumps within reach) (sparse convolution noise with a floor) — unlike gradient noise there is no
 * calm stretch longer than about a lattice cell, so no coast runs straight for long. About −1 … 1.
 */
const BUMP_R = 1.15;
function bumpsOf(seed: number, size: number, turn: number): (x: number, y: number) => number {
  const c = Math.cos(turn), s = Math.sin(turn);
  const h = (i: number, j: number, o: number): number => {
    let v = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed ^ o, 2246822519)) | 0;
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y) => {
    const fx = (x * c - y * s) / size, fy = (x * s + y * c) / size;
    const i0 = Math.floor(fx), j0 = Math.floor(fy);
    let sum = 0;
    for (let j = j0 - 2; j <= j0 + 2; j += 1) for (let i = i0 - 2; i <= i0 + 2; i += 1) {
      const px = i + 0.15 + 0.7 * h(i, j, 1), py = j + 0.15 + 0.7 * h(i, j, 2);
      const d2 = ((fx - px) ** 2 + (fy - py) ** 2) / (BUMP_R * BUMP_R);
      if (d2 >= 1) continue;
      const k = (1 - d2) * (1 - d2);
      sum += k * (h(i, j, 3) < 0.5 ? -1 : 1) * (0.6 + 0.4 * h(i, j, 4));
    }
    return Math.max(-1, Math.min(1, sum * 0.85));
  };
}

/** Wavelengths and amplitudes in cell spacings (CELL·√3·SCALE world units). */
export const WARP_LOW = { wave: 3.4, amp: 0.8 } as const;
export const WARP_MID = { wave: 1.3, amp: 0.3 } as const;
/** The lattice of the shape's bumps (cell spacings). */
export const BUMPS = 1.0;
export const WARP_FINE = { wave: 0.65, amp: 0.15 } as const;

export interface IslandWarp {
  /** The displacement at a point (world units). */
  readonly at: (x: number, y: number) => readonly [number, number];
  /** Bays and capes of the land: about −1 … 1. */
  readonly shape: (x: number, y: number) => number;
  /** The cell spacing it was made for (world units). */
  readonly spacing: number;
}

/** The warp of an island (`seed`: `warpSeed(hash)`, `spacing`: the cell spacing in world units). */
export function warpOf(seed: number, spacing: number): IslandWarp {
  const lw = WARP_LOW.wave * spacing, mw = WARP_MID.wave * spacing;
  const lx = gradientOf(seed ^ 0x1b873593, lw, 0.41), ly = gradientOf(seed ^ 0x2c1b3c6d, lw, 1.13);
  const mx = gradientOf(seed ^ 0x297a2d39, mw, 0.77), my = gradientOf(seed ^ 0x5bd1e995, mw, 1.91);
  const s1 = gradientOf(seed ^ 0x68e31da4, 2.6 * spacing, 0.23), b1 = bumpsOf(seed ^ 0x1656667b, BUMPS * spacing, 1.37), b2 = bumpsOf(seed ^ 0x27d4eb2f, 0.6 * BUMPS * spacing, 0.61);
  const fw = WARP_FINE.wave * spacing;
  const fx = gradientOf(seed ^ 0x3c6ef372, fw, 0.53), fy = gradientOf(seed ^ 0x7f4a7c15, fw, 2.29);
  const la = WARP_LOW.amp * spacing, ma = WARP_MID.amp * spacing, fa = WARP_FINE.amp * spacing;
  return {
    spacing,
    at: (x, y) => [lx(x, y) * la + mx(x, y) * ma + fx(x, y) * fa, ly(x, y) * la + my(x, y) * ma + fy(x, y) * fa],
    shape: (x, y) => 0.4 * s1(x, y) + 0.35 * b1(x, y) + 0.25 * b2(x, y)
  };
}

/**
 * Densified and warped polyline: every segment cut into pieces of at most `step` world units, every point moved by `w.at` scaled by
 * `hold(x, y, length)` (0 … 1: how much of the displacement may be taken there). Pure function of the points: a shared piece of two
 * rings gives the same points in both (walked in either direction).
 */
export function warpLine(points: readonly number[], w: IslandWarp, step: number, hold: (x: number, y: number, len: number) => number, closed = false): number[] {
  const out: number[] = [];
  const n = points.length / 2;
  const move = (x: number, y: number) => {
    const d = w.at(x, y), len = Math.hypot(d[0], d[1]);
    const k = len < 1e-9 ? 0 : hold(x, y, len);
    out.push(Math.round((x + d[0] * k) * 10) / 10, Math.round((y + d[1] * k) * 10) / 10);
  };
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i += 1) {
    const ax = points[i * 2]!, ay = points[i * 2 + 1]!, bx = points[((i + 1) % n) * 2]!, by = points[((i + 1) % n) * 2 + 1]!;
    const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    /* Points of a segment from its lexically smaller end, so both directions give the same points. */
    const fwd = ax < bx || (ax === bx && ay <= by);
    for (let k = 0; k < m; k += 1) {
      const t = fwd ? k / m : 1 - k / m;
      const [px, py, qx, qy] = fwd ? [ax, ay, bx, by] : [bx, by, ax, ay];
      move(px + (qx - px) * t, py + (qy - py) * t);
    }
  }
  if (!closed && n > 0) move(points[(n - 1) * 2]!, points[(n - 1) * 2 + 1]!);
  return out;
}
