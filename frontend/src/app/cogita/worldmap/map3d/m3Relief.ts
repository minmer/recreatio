/**
 * 2026-12-19 (map round 4, §4): the ground now rises with the PREREQUISITES (`reliefFromFields` at the end: hills = each field's
 * elevation, massif = its deepest region's mean, same weights and amplitudes) — static, the same for every learner; the relief of
 * effort below is no longer used by the map (2026-12-19 evening: no progress in the terrain; `reliefField` kept for the checks).
 * 2026-12-18 (r8, Part 3) — THE RELIEF OF EFFORT for the 3D map, pure (main chunk). Relief = effort, as before: every tower's full
 * height (own part + one disc per missing prerequisite) raises the ground around it — now in two channels so it reads at every zoom.
 * <code>
 *   effort    e = 1 − exp(−h / H_REF) per tower (soft: a world where little is missing stays low, a huge tower never makes a spike;
 *             no hard clamp, so there are no flat-topped plateaus)
 *   massif    the smoothed effort of the neighbourhood (σ = 2.2 × the tower spacing, a weighted mean that thins out where towers
 *             thin out) × W_MASSIF: the island's shape — a high massif where much is missing, low shores
 *   hills     (r8 Part 3 fix) ONE continuous landscape, not a dome per tower: the effort of the neighbourhood again, but over σ = 0.7 ×
 *             spacing (normalised, thinning where towers thin out) — related high-effort towers merge into ridges, groups part by
 *             saddles and valleys, towers stand on slopes and shoulders as well as on tops — × W_HILL
 *   shape     a low-frequency noise seeded by the island's hash (wavelength ~4 spacings) adds a little shape — never more than
 *             ±NOISE_K of the hills, so the order of effort stays
 *   amplitude one eased number per level, `amp` = the hills' amplitude (world units); the massif's follows from it (`massifAmp`).
 *             The reference A = AMP_K × spacing × height scale. Region levels: hills A, massif A. Whole island: hills 0.45 A,
 *             massif 1.9 A — a gentle vertical exaggeration of the island's shape while the single hills calm down (no egg crate
 *             from afar). Region of regions: in between.
 * </code>
 */

import type { Box, M3Level, M3Relief } from './m3Types';

/** Effort reference (world units of tower height at height scale 1). */
const H_REF = 130;
/** The reference amplitude: AMP_K × the tower spacing (× the height scale). 2026-12-19 (owner, evening: "a little higher"): 0.75 → 1. */
export const AMP_K = 1;
/** The hills' share of the reference amplitude per level (island · region of regions · region · tower). */
export const HILL_K: Readonly<Record<M3Level, number>> = { 0: 0.3, 1: 0.7, 2: 1, 3: 1 };
/** The massif at the island (× the reference amplitude) — reached when the hills are at HILL_K[0]. */
const MASSIF_ISLAND = 1.9;
/** Weights of the two channels (relief values 0 … ~0.5 each). */
const W_MASSIF = 0.55, W_HILL = 0.5;

/** How much the island's noise may shape the hills (relief units). */
const NOISE_K = 0.06;

/** A deterministic hash of a string (the island's hash → the noise's seed). */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Smooth value noise in −1 … 1 (two octaves) with lattice cells of `wave` world units, seeded — the same seed and point give the
 * same value everywhere (CPU only; the GPU reads the baked heights).
 */
export function noiseOf(seed: number, wave: number): (x: number, y: number) => number {
  const lat = (i: number, j: number, o: number): number => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed ^ o, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1;
  };
  const one = (x: number, y: number, w: number, o: number): number => {
    const fx = x / w, fy = y / w, i = Math.floor(fx), j = Math.floor(fy);
    let u = fx - i, v = fy - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = lat(i, j, o), b = lat(i + 1, j, o), c = lat(i, j + 1, o), d = lat(i + 1, j + 1, o);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  return (x, y) => (one(x, y, wave, 17) * 0.7 + one(x + 911, y - 377, wave * 0.45, 91) * 0.3);
}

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
export function reliefField(pts: readonly EffortPoint[], box: Box, spacing: number, hs: number, seed = 0): M3Relief {
  const MAX = 380;
  const S = Math.max(20, spacing);
  const sH = 0.7 * S, sM = 2.2 * S;
  const W = Math.max(1, box[2] - box[0]), H = Math.max(1, box[3] - box[1]);
  const cell = Math.max(sH / 3, W / MAX, H / MAX);
  const nx = Math.max(2, Math.ceil(W / cell) + 1), ny = Math.max(2, Math.ceil(H / cell) + 1);
  const e = pts.map((p) => (p.h > 0.01 ? 1 - Math.exp(-p.h / (H_REF * Math.max(0.05, hs))) : 0));
  /* Hills on the fine grid: the neighbourhood's effort, normalised (a lone tower or a clearing thins out to a valley), plus the
   * island's noise where there is land to shape. */
  const h = new Float32Array(nx * ny), hw = new Float32Array(nx * ny);
  splat(pts, e, box[0], box[1], cell, nx, ny, sH, h, hw);
  const noise = noiseOf(seed, 4 * S);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i, w = hw[k]!, thin = w / (w + 0.8);
    h[k] = W_HILL * (h[k]! / (w + 0.8) + NOISE_K * noise(box[0] + i * cell, box[1] + j * cell) * thin);
  }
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
  return { x0: box[0], y0: box[1], cell, nx, ny, h, m, spacing: S, ampRef, ampMax: ampRef * MASSIF_ISLAND, key: `p3b:${seed}:${nx}x${ny}:${sum.toString(36)}:${S.toFixed(1)}:${hs.toFixed(2)}` };
}

/* -- 2026-12-19 (map round 4, §4) — HEIGHT = PREREQUISITES ------------------------------------------------------------------------ */

/** Separable box blur (radius r cells), twice: about a Gaussian of σ ≈ 0.8 r. */
function boxBlur(src: Float32Array, nx: number, ny: number, r: number): Float32Array {
  if (r < 1) return src.slice();
  const a = src.slice(), b = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, horiz: boolean) => {
    const n = horiz ? nx : ny, m = horiz ? ny : nx;
    const at = (line: number, i: number) => from[horiz ? line * nx + Math.max(0, Math.min(n - 1, i)) : Math.max(0, Math.min(n - 1, i)) * nx + line]!;
    for (let line = 0; line < m; line += 1) {
      let s = 0;
      for (let i = -r; i <= r; i += 1) s += at(line, i);
      for (let i = 0; i < n; i += 1) { to[horiz ? line * nx + i : i * nx + line] = s / (2 * r + 1); s += at(line, i + r + 1) - at(line, i - r); }
    }
  };
  for (let k = 0; k < 2; k += 1) { pass(a, b, true); pass(b, a, false); }
  return a;
}

/**
 * Point 11 (the owner's second word, 2026-12-19: "avoid such differences — make there more space") — the slope strips on a grid of
 * field heights `h` (labels `lab`: ≥ 0 a field, -2 Start; -1 the sea: none). THE GROUND IS NEVER STEEPER THAN SLOPE_MAX: first every cell
 * takes the lowest of (field height q + slope × way to q), the way measured over the land with the flats of what stands (`keep`) free
 * of cost — so every flat is level, between two flats the ground climbs evenly, and a jump that has no room for its climb becomes a
 * smaller jump instead of a wall or a spike; then the same from above, and the mean of both (the higher field gives half, the lower half). Solved by sweeps until nothing changes; then a light blur.
 */
export function slopeStrips(h: Float32Array, lab: Int32Array, nx: number, ny: number, cell: number, slope: number, keep: readonly (readonly [number, number, number])[], box: Box, seat: readonly (readonly [number, number])[] = [], needs: readonly (readonly number[])[] = []): Float32Array {
  const n = nx * ny;
  const land = new Uint8Array(n);
  for (let k = 0; k < n; k += 1) land[k] = lab[k]! >= 0 || lab[k] === -2 ? 1 : 0;
  const cost = new Float32Array(n).fill(1);
  for (const [x, y, r] of keep) {
    const R = r + cell;
    const i0 = Math.max(0, Math.floor((x - R - box[0]) / cell)), i1 = Math.min(nx - 1, Math.ceil((x + R - box[0]) / cell));
    const j0 = Math.max(0, Math.floor((y - R - box[1]) / cell)), j1 = Math.min(ny - 1, Math.ceil((y + R - box[1]) / cell));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const k = j * nx + i;
      cost[k] = Math.min(cost[k]!, Math.max(0, Math.min(1, (Math.hypot(box[0] + i * cell - x, box[1] + j * cell - y) - r) / cell)));
    }
  }
  const out = h.slice();
  const L = slope * cell * 0.5;
  const nb = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]] as const;
  let changed = true;
  /* Owner 2026-12-21: what a tower needs never stands above it — one more rule of the same kind (a height at most another's), so the solution
     that keeps it and the slope at once is found by the same sweeps, and the mean of the two solutions below keeps both. */
  const cellOf = (s: readonly [number, number]): number => Math.max(0, Math.min(ny - 1, Math.round((s[1] - box[1]) / cell))) * nx + Math.max(0, Math.min(nx - 1, Math.round((s[0] - box[0]) / cell)));
  const links: (readonly [number, number])[] = [];
  needs.forEach((list, d) => { for (const p of list) if (seat[p] !== undefined && seat[d] !== undefined) links.push([cellOf(seat[p]!), cellOf(seat[d]!)]); });
  const order = (up: boolean): void => {
    for (const [p, d] of links) {
      const low = up ? d : p, high = up ? p : d;
      if (land[low] === 1 && land[high] === 1 && out[high]! + NEED_SLACK < out[low]! - 1e-6) { out[low] = out[high]! + NEED_SLACK; changed = true; }
    }
  };
  const relax = (i: number, j: number): void => {
    const k = j * nx + i;
    if (land[k] === 0) return;
    for (const [di, dj, w] of nb) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const q = b * nx + a;
      if (land[q] === 0) continue;
      const v = out[q]! + L * w * (cost[k]! + cost[q]!);
      if (v < out[k]! - 1e-6) { out[k] = v; changed = true; }
    }
  };
  const solve = (up: boolean): void => {
    changed = true;
    for (let round = 0; changed && round < 40; round += 1) {
      changed = false;
      order(up);
      for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) relax(i, j);
      for (let j = ny - 1; j >= 0; j -= 1) for (let i = nx - 1; i >= 0; i -= 1) relax(i, j);
    }
  };
  solve(false);
  /* Where a jump has no room both sides give way: half way between the highest ground under all fields (above) and the lowest ground
     over all of them — both no steeper than the slope, so their mean is not either. Only lowering pulled whole chains flat and put
     prerequisites above what needs them. */
  const low = out.slice();
  for (let k = 0; k < n; k += 1) out[k] = -h[k]!;
  solve(true);
  for (let k = 0; k < n; k += 1) out[k] = (low[k]! - out[k]!) / 2;
  /* The lowest fields come back down to the shore plain. */
  if (seat.length > 0) {
    const at = seat.map(([x, y]) => out[Math.max(0, Math.min(ny - 1, Math.round((y - box[1]) / cell))) * nx + Math.max(0, Math.min(nx - 1, Math.round((x - box[0]) / cell)))]!).sort((p, q) => p - q);
    const base = at[Math.floor(at.length * SHORE_SHARE)]!;
    for (let k = 0; k < n; k += 1) if (land[k] === 1) out[k] = Math.max(0, out[k]! - base);
  }
  /* A light blur over the land (the sea's cells keep 0 and weigh nothing: no false step at the border). */
  const m = new Float32Array(n);
  for (let k = 0; k < n; k += 1) { m[k] = land[k]!; if (land[k] === 0) out[k] = 0; }
  const b = boxBlur(out, nx, ny, 1), bm = boxBlur(m, nx, ny, 1);
  for (let k = 0; k < n; k += 1) b[k] = land[k] === 0 ? 0 : b[k]! / Math.max(1e-6, bm[k]!);
  return b;
}

/** How far the open ground is smoothed, and how far a tower's own height reaches (× the tower spacing, wide to narrow). */
export const FLOW_BLUR = 0.55, FLOW_REACH = [0.5, 0.34, 0.24] as const;
/** The gentle swells of the open ground between towers: their height (relief units; a staircase step is 0.12) and length (× the spacing). */
export const SWELL = 0.15, SWELL_LENGTH = 0.8;

/**
 * Owner 2026-12-20 ("every tower has an area that is completely flat around … a more fluent shaping of the terrain") — ONE FLOWING
 * GROUND through the towers' heights. The staircase `strips` (every field its own level) only says how high each tower stands; the
 * ground between is the smoothed land, pulled to each tower's exact height by soft bells, wide ones first, then narrower ones for what
 * is still missing. No terrace, no field edge: the only flat left is the footprint itself (`terrainOf`: the pads).
 */
export function flowingGround(strips: Float32Array, lab: Int32Array, nx: number, ny: number, cell: number, spacing: number, seat: readonly (readonly [number, number, number?])[], box: Box, seed = 0): Float32Array {
  const n = nx * ny, land = new Float32Array(n), v = new Float32Array(n);
  for (let k = 0; k < n; k += 1) if (lab[k]! !== -1) { land[k] = 1; v[k] = strips[k]!; }
  const r = Math.max(1, Math.round((FLOW_BLUR * spacing) / cell / 0.8));
  const a = boxBlur(v, nx, ny, r), w = boxBlur(land, nx, ny, r), out = new Float32Array(n);
  /* Swells before the bells: they shape the open ground, the towers keep their exact heights. Past the last fields all fades to 0. */
  const swell = noiseOf(seed + 7, SWELL_LENGTH * spacing);
  /* Round a tower, and between two close ones, the swells die away: no ditch between neighbours on the same height. */
  const calm = new Float32Array(n), sc = 0.36 * spacing, Rc = 3 * sc;
  for (const [x, y] of seat) {
    const i0 = Math.max(0, Math.ceil((x - Rc - box[0]) / cell)), i1 = Math.min(nx - 1, Math.floor((x + Rc - box[0]) / cell));
    const j0 = Math.max(0, Math.ceil((y - Rc - box[1]) / cell)), j1 = Math.min(ny - 1, Math.floor((y + Rc - box[1]) / cell));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const dx = box[0] + i * cell - x, dy = box[1] + j * cell - y, k = j * nx + i;
      calm[k] = calm[k]! + Math.exp(-(dx * dx + dy * dy) / (2 * sc * sc));
    }
  }
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    if (!(w[k]! > 0.001)) continue;
    /* A soft floor: the low shore plain keeps its swells instead of being cut level at 0. */
    const v0 = a[k]! + (SWELL / (1 + 3 * calm[k]! * calm[k]!)) * w[k]! * swell(box[0] + i * cell, box[1] + j * cell);
    out[k] = ((v0 + Math.sqrt(v0 * v0 + 0.01)) / 2) * Math.min(1, w[k]! * 2);
  }
  const at = (g: Float32Array, x: number, y: number): number => {
    const fx = Math.max(0, Math.min(nx - 1.000001, (x - box[0]) / cell)), fy = Math.max(0, Math.min(ny - 1.000001, (y - box[1]) / cell));
    const i = Math.floor(fx), j = Math.floor(fy), p = fx - i, q = fy - j, k = j * nx + i;
    return (g[k]! * (1 - p) + g[k + 1]! * p) * (1 - q) + (g[k + nx]! * (1 - p) + g[k + nx + 1]! * p) * q;
  };
  const want = seat.map(([x, y]) => at(strips, x, y));
  const sum = new Float32Array(n), ws = new Float32Array(n);
  for (const reach of [FLOW_REACH[0], FLOW_REACH[0], FLOW_REACH[1], FLOW_REACH[1], FLOW_REACH[2], FLOW_REACH[2], FLOW_REACH[2]]) {
    const s = reach * spacing, R = 3 * s;
    sum.fill(0); ws.fill(0);
    seat.forEach(([x, y], t) => {
      const miss = want[t]! - at(out, x, y);
      const i0 = Math.max(0, Math.ceil((x - R - box[0]) / cell)), i1 = Math.min(nx - 1, Math.floor((x + R - box[0]) / cell));
      const j0 = Math.max(0, Math.ceil((y - R - box[1]) / cell)), j1 = Math.min(ny - 1, Math.floor((y + R - box[1]) / cell));
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
        const dx = box[0] + i * cell - x, dy = box[1] + j * cell - y, g = Math.exp(-(dx * dx + dy * dy) / (2 * s * s)), k = j * nx + i;
        sum[k] = sum[k]! + g * miss; ws[k] = ws[k]! + g;
      }
    });
    /* Where bells overlap their mean counts, alone a bell fades out to nothing (1.2 makes up for that). */
    for (let k = 0; k < n; k += 1) if (ws[k]! > 0) out[k] = Math.max(0, out[k]! + (sum[k]! / Math.sqrt(1 + ws[k]! * ws[k]!)) * 1.2 * w[k]!);
  }
  return out;
}

/** The fields the relief is made of (`m3Types.M3Fields` fits). */
export interface ReliefFields {
  readonly leaf: readonly string[];
  readonly elevation: readonly number[];
  readonly regionElevation: ReadonlyMap<string, number>;
  /** Per field: the longest prerequisite chain below it and how many lie below (transitive) — the staircase (absent: elevation). */
  readonly chain?: readonly number[];
  readonly below?: readonly number[];
  /** Per field: the fields it needs directly (none of them stands above it). */
  readonly needs?: readonly (readonly number[])[];
  readonly grid: { readonly x0: number; readonly y0: number; readonly step: number; readonly nx: number; readonly ny: number; readonly label: Int32Array };
  readonly spacing: number;
  /** Feedback 2026-12-19 (point 11): what must stand on its own field's flat (x, y, flat radius): seats, hubs, labs, buildings. */
  readonly keep?: readonly (readonly [number, number, number])[];
  /** Per field: where its tower stands (its terrace lies at the height the tower gets). */
  readonly seat?: readonly (readonly [number, number])[];
  /** 2026-12-23 — the towers' most transitive prerequisites (with laboratories' fields: the scale they never raise); absent: of every field. */
  readonly belowMax?: number;
}

/** How steep a jump between two fields is: the hills' blur (× the tower spacing) — small, so a big jump is a ridge on purpose. */
export const FIELD_BLUR = 0.16;
/** The massif's blur (× the tower spacing): a region reads as one plateau. */
export const MASSIF_BLUR = 0.6;
/*
  2026-12-19 (owner, evening) — THE STAIRCASE OF PREREQUISITES: a field stands STEP_K × (amplitude = the tower spacing) higher per step
  of its longest prerequisite chain, plus BELOW_K of a step × its share of all transitive prerequisites; foundations (depth 0, Start)
  lie on a low shore plain just above the water (the base plateau, PLATEAU units). Beyond DEPTH_SOFT steps a gentle compression
  (DEPTH_SOFT + 2(√(c − DEPTH_SOFT + 1) − 1)) keeps very deep worlds sensible. No massif from the region means any more (it lifted the
  foundations): only the coast's bank. Static: the same for every learner and zoom.
*/
/** Feedback 2026-12-19 (point 10): how far past the fields their heights are continued (× the spacing; > the coastal margin). */
export const FILL_K = 2.6;
/*
  Feedback 2026-12-19 (phone, points 10 + 11) — SLOPE STRIPS, ONE RULE FOR THE INSIDE: the height changes only across a towerless
  strip, and nowhere faster than SLOPE_MAX (rise per way, at the reference amplitude). The strip lies in the HIGHER field (its own
  climb: the lower field keeps its whole terrace; the field borders, region outlines and fills stay where they are, so regions still
  touch along one shared outline). A bigger jump takes a wider strip; where the room ends (a tower of the higher field stands near) the
  two fields share the missing height — never a wall, never a spike. Placement leaves the room (`rgPlace.slopeGap`). The coast is the same
  strip to the water (`m3Terrain.coastMask`: the margin; soft or cliff by the coast's character — there, and only there, a cliff may
  stand, with no tower near). Rejected: a capped strip width with cones kept around every tower, hub and satellite (the first build of
  this point): jumps of ten steps in one spacing, needle spikes where a satellite's own field was high, jagged walls (screenshot 150).
*/
export const SLOPE_MAX = 0.65;
/** The level ground round a tower that the climb keeps out of (× the tower's radius): its foot and a step. The ground flows, so no more is needed. */
export const TOWER_FLAT = 1.25;
/** The share of the fields that lies on the shore plain, just above the water. */
const SHORE_SHARE = 0.15;
export const STEP_K = 0.12, BELOW_K = 0.35, DEPTH_SOFT = 8;
export const depthUnits = (c: number): number => (c <= DEPTH_SOFT ? c : DEPTH_SOFT + 2 * (Math.sqrt(c - DEPTH_SOFT + 1) - 1));
/**
 * Owner 2026-12-21 ("the field where the tower stays should be higher because of these dependencies") — HOW HIGH A FIELD STANDS, in steps:
 * the longest chain below it OR how many towers lie below it, whichever says more. The chain alone left a tower with twenty foundations
 * under it one step above the shore (its chain is 1). A chain of n has n below, so the count weighs less (BREADTH): 22 below ≈ 9 steps.
 * Both only grow from a tower to what needs it, so what is needed still always stands lower.
 */
export const BREADTH = 0.7;
export const standUnits = (chain: number, below: number): number => depthUnits(Math.max(chain, Math.pow(Math.max(0, below), BREADTH)));
/** How far the ground of a tower may stand above one that needs it (one step): to the last bit it would press deep worlds flat. */
export const NEED_SLACK = 0.12;
const RELIEFS_BY_FIELDS = new WeakMap<object, Map<string, M3Relief>>();

/**
 * 2026-12-19 (map round 4, §4) — THE RELIEF FROM PREREQUISITES: static, the same for every learner. Hills = each field's own
 * elevation (`rgFields`: longest chain below + all transitive prerequisites, normalised) — flat inside a field, a slope where two
 * fields meet (blur FIELD_BLUR spacings: a big jump between neighbours is a steep ridge); massif = the mean elevation of its
 * deepest region (blur MASSIF_BLUR spacings): the far view shows the regions as massifs. Foundations are lowland near Start,
 * advanced topics highland. The same weights and amplitudes as the relief of effort (`reliefField`).
 */
export function reliefFromFields(f: ReliefFields, box: Box, hs: number, seed = 0, flowing = true): M3Relief {
  const key = `${flowing ? 'f' : 't'}:${box.map((v) => Math.round(v)).join(',')}:${hs.toFixed(3)}:${seed}:${f.keep?.length ?? 0}`;
  let per = RELIEFS_BY_FIELDS.get(f);
  const had = per?.get(key);
  if (had !== undefined) return had;
  const MAX = 380;
  const S = Math.max(20, f.spacing);
  const sH = 0.7 * S;
  const W = Math.max(1, box[2] - box[0]), H = Math.max(1, box[3] - box[1]);
  const stair = f.chain !== undefined && f.below !== undefined;
  /* Point 11: the staircase needs cells finer than its strips (one step climbs over about a quarter of a spacing). */
  const cell = stair ? Math.max(S / 8, W / 520, H / 520) : Math.max(sH / 3, W / MAX, H / MAX);
  const nx = Math.max(2, Math.ceil(W / cell) + 1), ny = Math.max(2, Math.ceil(H / cell) + 1);
  const g = f.grid;
  const belowMax = f.belowMax ?? Math.max(1, ...(f.below ?? [1]));
  const h = new Float32Array(nx * ny), m = new Float32Array(nx * ny);
  /* Feedback 2026-12-19 (point 10): past the fields (the sea label, never Start) every cell takes its nearest field within FILL_K
     spacings — the coastal margin continues the field's height (the terrain's coast mask brings it down to the sea), so a field ends
     in no step of its own at the coast. */
  const lab = new Int32Array(nx * ny);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const x = box[0] + i * cell, y = box[1] + j * cell;
    const gi = Math.round((x - g.x0) / g.step), gj = Math.round((y - g.y0) / g.step);
    lab[j * nx + i] = gi < 0 || gj < 0 || gi >= g.nx || gj >= g.ny ? -1 : g.label[gj * g.nx + gi]!;
  }
  const past = new Float32Array(nx * ny);
  {
    let front: number[] = [];
    for (let k = 0; k < lab.length; k += 1) if (lab[k]! >= 0) front.push(k);
    const rounds = Math.ceil((FILL_K * S) / cell);
    for (let r = 0; r < rounds && front.length > 0; r += 1) {
      const next: number[] = [];
      for (const k of front) {
        const i = k % nx, j = (k - i) / nx;
        for (const o of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, j > 0 ? k - nx : -1, j < ny - 1 ? k + nx : -1]) if (o >= 0 && lab[o] === -1) { lab[o] = lab[k]! + 0; past[o] = r + 1; next.push(o); }
      }
      front = next;
    }
  }
  /* How far past the fields a cell lies (cells of the fill), for the soft shore below. */
  const fieldH = (l: number): number => (stair ? STEP_K * (standUnits(f.chain![l] ?? 0, f.below![l] ?? 0) + BELOW_K * (f.below![l] ?? 0) / belowMax) : (f.elevation[l] ?? 0) * W_HILL);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const l = lab[j * nx + i]!;
    if (l < 0) continue;
    h[j * nx + i] = fieldH(l);
    m[j * nx + i] = f.chain !== undefined ? 0 : (f.regionElevation.get(f.leaf[l] ?? '') ?? 0);
  }
  const terraces = stair ? slopeStrips(h, lab, nx, ny, cell, SLOPE_MAX / ampRefOf(S, hs), f.keep ?? [], box, f.seat, f.needs) : boxBlur(h, nx, ny, Math.max(1, Math.round((FIELD_BLUR * S) / cell / 0.8)));
  /* Everything that stands (towers, hubs, their houses) keeps its height, so close footprints still share theirs. */
  const stand = f.keep !== undefined && f.keep.length > 0 ? f.keep : f.seat ?? [];
  const flow = stair && flowing && stand.length > 0;
  const hb = flow ? flowingGround(terraces, lab, nx, ny, cell, S, stand, box, seed) : terraces;
  /* Owner 2026-12-20 (screenshot: cut flat tops with jagged rims on the coast): past the fields the continued terraces melt into one
     rounded shore — blurred over half a spacing, fully from a third of a spacing past the last field. */
  if (stair && !flow) {
    const soft = boxBlur(hb, nx, ny, Math.max(1, Math.round((0.5 * S) / cell)));
    for (let k = 0; k < hb.length; k += 1) if (past[k]! > 0) { const u = Math.min(1, (past[k]! * cell) / (0.35 * S)); hb[k] = hb[k]! + (soft[k]! - hb[k]!) * u; }
  }
  const mb = boxBlur(m, nx, ny, Math.max(1, Math.round((MASSIF_BLUR * S) / cell / 0.8)));
  const noise = noiseOf(seed, 4 * S);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const k = j * nx + i;
    if (!flow) hb[k] = hb[k]! + W_HILL * NOISE_K * 0.5 * noise(box[0] + i * cell, box[1] + j * cell);
    mb[k] = W_MASSIF * mb[k]!;
  }
  const ampRef = ampRefOf(S, hs);
  const r: M3Relief = { x0: box[0], y0: box[1], cell, nx, ny, h: hb, m: mb, spacing: S, ampRef, ampMax: ampRef * MASSIF_ISLAND, key: `${flow ? 'flow' : 'stair'}:${seed}:${nx}x${ny}:${S.toFixed(1)}:${hs.toFixed(2)}` };
  if (per === undefined) { per = new Map(); RELIEFS_BY_FIELDS.set(f, per); }
  per.set(key, r);
  return r;
}
