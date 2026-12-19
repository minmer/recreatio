/**
 * 2026-12-19 (map round 3, the natural island) — THE ISLAND'S WARP, pure: one smooth displacement field per island, seeded by its hash.
 * <code>
 *   warp     three octaves of gradient noise (WARP_LOW / WARP_MID / WARP_FINE): bends the long straight runs of the hex territories
 *            into bays and capes; each octave turned by its own odd angle (no axis, no 60° direction is preferred)
 *   shape    a scalar field (bays and capes of the land threshold): a low gradient noise plus bumps that never fall quiet (BUMPS):
 *            gradient noise alone has calm stretches where a coast runs straight for several tower spacings
 *   cell     a jitter per territory cell (offset and radius): the land field's outline loses its straight hex rows before the blur
 *   used by  `m3Terrain.ts` (the territory land field sampled at p − warp(p)); `warpLine` bends a polyline by the same field (for the
 *            borders of round 4: the field edges and the coast then bend together — not yet wired, the borders are still the rings)
 * </code>
 * The same seed and point give the same value on every device (integer hashing, no Math.random). All sizes in cell spacings
 * (CELL·√3·SCALE world units).
 */

export const WARP_LOW = { wave: 2.5, amp: 0.8 } as const;
export const WARP_MID = { wave: 1.0, amp: 0.35 } as const;
export const WARP_FINE = { wave: 0.5, amp: 0.2 } as const;
/** The lattice of the shape's bumps; the second, finer layer is 0.6 of it. */
export const BUMPS = 0.6;
/** How far a territory cell may move for the land field. */
export const CELL_JITTER = 0.3;

/** A seed from a text (FNV-1a). */
export function warpSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const mix = (i: number, j: number, seed: number): number => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
/** 256 unit gradients (fixed angles: no trigonometry per lookup). */
const GX = new Float64Array(256), GY = new Float64Array(256);
for (let k = 0; k < 256; k += 1) { const a = ((k + 0.5) / 256) * Math.PI * 2; GX[k] = Math.cos(a); GY[k] = Math.sin(a); }

/** Gradient noise in about −1 … 1 with lattice cells of `wave` world units, the lattice turned by `turn` radians. */
function gradientOf(seed: number, wave: number, turn: number): (x: number, y: number) => number {
  const c = Math.cos(turn) / wave, s = Math.sin(turn) / wave;
  return (x, y) => {
    const fx = x * c - y * s, fy = x * s + y * c;
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const g00 = mix(i, j, seed) & 255, g10 = mix(i + 1, j, seed) & 255, g01 = mix(i, j + 1, seed) & 255, g11 = mix(i + 1, j + 1, seed) & 255;
    const a = GX[g00]! * u + GY[g00]! * v, b = GX[g10]! * (u - 1) + GY[g10]! * v;
    const d = GX[g01]! * u + GY[g01]! * (v - 1), e = GX[g11]! * (u - 1) + GY[g11]! * (v - 1);
    const U = u * u * u * (u * (u * 6 - 15) + 10), V = v * v * v * (v * (v * 6 - 15) + 10);
    return 1.6 * ((a + (b - a) * U) * (1 - V) + (d + (e - d) * U) * V);
  };
}

/**
 * Bumps that never fall quiet (sparse convolution noise with a floor): one per cell of a turned lattice of `size` world units, at a
 * seeded spot inside it, a seeded sign and a height of 0.6 … 1, a smooth kernel of radius BUMP_R × `size` — every point has several
 * bumps within reach, so there is no calm stretch longer than about a lattice cell. About −1 … 1.
 */
const BUMP_R = 1.15;
function bumpsOf(seed: number, size: number, turn: number): (x: number, y: number) => number {
  const c = Math.cos(turn) / size, s = Math.sin(turn) / size, R2 = BUMP_R * BUMP_R;
  return (x, y) => {
    const fx = x * c - y * s, fy = x * s + y * c;
    const i0 = Math.floor(fx), j0 = Math.floor(fy);
    let sum = 0;
    for (let j = j0 - 2; j <= j0 + 2; j += 1) for (let i = i0 - 2; i <= i0 + 2; i += 1) {
      const h = mix(i, j, seed);
      const px = i + 0.15 + 0.7 * ((h & 1023) / 1024), py = j + 0.15 + 0.7 * (((h >>> 10) & 1023) / 1024);
      const d2 = ((fx - px) * (fx - px) + (fy - py) * (fy - py)) / R2;
      if (d2 >= 1) continue;
      const k = (1 - d2) * (1 - d2);
      sum += k * ((h >>> 20) & 1 ? 1 : -1) * (0.6 + 0.4 * (((h >>> 21) & 1023) / 1024));
    }
    return Math.max(-1, Math.min(1, sum * 0.85));
  };
}

export interface IslandWarp {
  /** The displacement at a point (world units). */
  readonly at: (x: number, y: number) => readonly [number, number];
  /** Bays and capes of the land: about −1 … 1. */
  readonly shape: (x: number, y: number) => number;
  /** A territory cell's own jitter (by its centre): an offset (world units) and a radius factor. */
  readonly cell: (x: number, y: number) => readonly [number, number, number];
  /** The cell spacing it was made for (world units). */
  readonly spacing: number;
}

/** The warp of an island (`seed`: `warpSeed(hash)`, `spacing`: the cell spacing in world units). */
export function warpOf(seed: number, spacing: number): IslandWarp {
  const S = spacing;
  const lx = gradientOf(seed ^ 0x1b873593, WARP_LOW.wave * S, 0.41), ly = gradientOf(seed ^ 0x2c1b3c6d, WARP_LOW.wave * S, 1.13);
  const mx = gradientOf(seed ^ 0x297a2d39, WARP_MID.wave * S, 0.77), my = gradientOf(seed ^ 0x5bd1e995, WARP_MID.wave * S, 1.91);
  const fx = gradientOf(seed ^ 0x3c6ef372, WARP_FINE.wave * S, 0.53), fy = gradientOf(seed ^ 0x7f4a7c15, WARP_FINE.wave * S, 2.29);
  const s1 = gradientOf(seed ^ 0x68e31da4, 2.6 * S, 0.23), b1 = bumpsOf(seed ^ 0x1656667b, BUMPS * S, 1.37), b2 = bumpsOf(seed ^ 0x27d4eb2f, 0.6 * BUMPS * S, 0.61);
  const la = WARP_LOW.amp * S, ma = WARP_MID.amp * S, fa = WARP_FINE.amp * S;
  return {
    spacing,
    at: (x, y) => [lx(x, y) * la + mx(x, y) * ma + fx(x, y) * fa, ly(x, y) * la + my(x, y) * ma + fy(x, y) * fa],
    shape: (x, y) => 0.3 * s1(x, y) + 0.55 * b1(x, y) + 0.15 * b2(x, y),
    cell: (x, y) => {
      let h = mix(Math.round(x), Math.round(y), seed ^ 0x61c88647);
      const r = (): number => { h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; };
      const a = r() * Math.PI * 2, d = CELL_JITTER * S * Math.sqrt(r());
      return [Math.cos(a) * d, Math.sin(a) * d, 0.8 + 0.5 * r()];
    }
  };
}

/**
 * Densified and warped polyline: every segment cut into pieces of at most `step` world units, every point moved by `w.at` scaled by
 * `hold(x, y, length)` (0 … 1: how much of the displacement may be taken there), rounded to 0.1. A pure function of the points: a piece
 * shared by two rings gives the same points in both (walked in either direction).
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
    /* The points of a segment from its lexically smaller end, so both directions give the same points. */
    const fwd = ax < bx || (ax === bx && ay <= by);
    const px = fwd ? ax : bx, py = fwd ? ay : by, qx = fwd ? bx : ax, qy = fwd ? by : ay;
    for (let k = 0; k < m; k += 1) {
      const t = fwd ? k / m : 1 - k / m;
      move(px + (qx - px) * t, py + (qy - py) * t);
    }
  }
  if (!closed && n > 0) move(points[(n - 1) * 2]!, points[(n - 1) * 2 + 1]!);
  return out;
}
