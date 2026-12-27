/**
 * 2026-12-26 (the owner: "the paths … should be displayed directly on the grass and every coloring and so on is going on it") — THE WAYS
 * PAINTED INTO THE GROUND of the 3D map. Pure (no three.js); `gl/m3Ground.ts` makes textures of it, the terrain shader reads them.
 * <code>
 *   why        until now a way was a strip of its own, laid over the ground a little higher. Now it has no height and no surface: the
 *              ground's own pixels ask how far the nearest way is. It follows every bend by itself and cannot float or stand out.
 *              (The gaps in the owner's pictures were not the strip's: strands of the trails did not meet, see `rgTrails.ts` step 7)
 *   field      a grid over the ways' box; every cell knows the pieces of ways that pass within `reach` of it (`cells`: first entry and
 *              count; `segs`: the pieces, once per cell; `strand`: whose piece). A pixel looks at its own cell only — most cells are
 *              empty, there it costs one texture read
 *   built      once per island (the strands never change with a choice, the zoom or the learner); what is walked or coloured is one
 *              byte per piece (`wayState`), eased with everything that glides (GLIDE_MS)
 *   sharp      lines, not a picture of lines: the same clean edge at every zoom; far away never thinner than WAY_MIN_PX (paved:
 *              WAY_MIN_PAVED_PX)
 *   paved      2026-12-27 — a walked way is paved and twice as wide; where it meets a trodden one the pixel belongs to the way whose
 *              edge is further outside (the distance less the half width), so a trodden way never cuts into the stones
 * </code>
 */

import { straighten, type GroundWays } from '../regions/rgWays';
import { PAVING, WAY_MIN_PAVED_PX, WAY_MIN_PX, WAY_W } from './m3Own';

export interface WayField {
  readonly x0: number; readonly y0: number; readonly cell: number; readonly w: number; readonly h: number;
  /** World units around a way the cells know about it: nothing of a way (edge, far-away width) reaches further. */
  readonly reach: number;
  /** Per cell RGBA: the first entry (24 bits: r + 256 g + 65536 b) and how many (a). */
  readonly cells: Uint8Array;
  /** Per entry a piece (ax, ay, bx, by), world units; padded to whole rows of WAY_ROW. */
  readonly segs: Float32Array;
  /** Per entry its strand. */
  readonly strand: Uint16Array;
  readonly entries: number;
}

/** Entries per texture row, and the most pieces one cell keeps (the nearest to its middle first; the shader's loop). */
export const WAY_ROW = 1024, WAY_MAX = 40;
const toSeg = (x: number, y: number, s: readonly [number, number, number, number]): number => {
  const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy, u = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / L2));
  return Math.hypot(x - s[0] - dx * u, y - s[1] - dy * u);
};

const FIELDS = new WeakMap<GroundWays['strands'], WayField | null>();
/** The field of the ways (kept per strands: the same island, the same field); null: no way. */
export function wayFieldOf(strands: GroundWays['strands']): WayField | null {
  const had = FIELDS.get(strands);
  if (had !== undefined) return had;
  const segs: { s: [number, number, number, number]; n: number }[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  strands.forEach((st, n) => {
    const p = straighten(st.points);
    for (let i = 2; i + 1 < p.length; i += 2) {
      const s: [number, number, number, number] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!];
      segs.push({ s, n });
      x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]);
    }
  });
  let out: WayField | null = null;
  if (segs.length > 0) {
    const span = Math.max(x1 - x0, y1 - y0, 1);
    /* The reach: a way with its edge close up, and a paved one as wide as it is from afar where the whole island lies in a phone's width. */
    const reach = Math.max(WAY_W.walked * 0.5 + 6, Math.min(48, (span / 340) * WAY_MIN_PAVED_PX * 0.5 * 1.5));
    const cell = Math.max(28, reach * 1.6, span / 420);
    x0 -= reach + 1; y0 -= reach + 1;
    const w = Math.ceil((x1 + reach + 1 - x0) / cell), h = Math.ceil((y1 + reach + 1 - y0) / cell);
    const at: number[][] = Array.from({ length: w * h }, () => []);
    const half = cell * Math.SQRT1_2 + reach;
    segs.forEach(({ s }, k) => {
      const i0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - reach - x0) / cell)), i1 = Math.min(w - 1, Math.floor((Math.max(s[0], s[2]) + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - reach - y0) / cell)), j1 = Math.min(h - 1, Math.floor((Math.max(s[1], s[3]) + reach - y0) / cell));
      for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) if (toSeg(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, s) <= half) at[j * w + i]!.push(k);
    });
    const cells = new Uint8Array(w * h * 4);
    const list: number[] = [];
    at.forEach((l, c) => {
      if (l.length === 0) return;
      let keep = l;
      if (l.length > WAY_MAX) { const cx = x0 + ((c % w) + 0.5) * cell, cy = y0 + (Math.floor(c / w) + 0.5) * cell; keep = [...l].sort((a, b) => toSeg(cx, cy, segs[a]!.s) - toSeg(cx, cy, segs[b]!.s) || a - b).slice(0, WAY_MAX); }
      const first = list.length;
      cells.set([first & 255, (first >> 8) & 255, (first >> 16) & 255, keep.length], c * 4);
      list.push(...keep);
    });
    const rows = Math.max(1, Math.ceil(list.length / WAY_ROW));
    const data = new Float32Array(rows * WAY_ROW * 4), strand = new Uint16Array(list.length);
    list.forEach((k, e) => { data.set(segs[k]!.s, e * 4); strand[e] = segs[k]!.n; });
    out = { x0, y0, cell, w, h, reach, cells, segs: data, strand, entries: list.length };
  }
  FIELDS.set(strands, out);
  return out;
}

/**
 * What the ways look like now, one RGBA8 texel per entry: walked (r) and coloured (g) as they become, walked (b) and coloured (a) as
 * they were — the shader goes from one to the other (`k` 0 … 1). `shown`: per strand what is on the screen now (0 … 1 each).
 */
export function wayState(f: WayField, now: Pick<GroundWays, 'walked' | 'lit'>, was: { readonly walked: ArrayLike<number>; readonly lit: ArrayLike<number> }): Uint8Array {
  const out = new Uint8Array(Math.max(1, Math.ceil(f.entries / WAY_ROW)) * WAY_ROW * 4);
  for (let e = 0; e < f.entries; e += 1) {
    const n = f.strand[e]!;
    out[e * 4] = now.walked[n]! * 255; out[e * 4 + 1] = now.lit[n]! * 255;
    out[e * 4 + 2] = Math.round((was.walked[n] ?? 0) * 255); out[e * 4 + 3] = Math.round((was.lit[n] ?? 0) * 255);
  }
  return out;
}

/** The nearest way at a ground point as the shader finds it (its own cell only): distance and strand; null: none within reach. */
export function wayAt(f: WayField, x: number, y: number): { readonly d: number; readonly strand: number } | null {
  const i = Math.floor((x - f.x0) / f.cell), j = Math.floor((y - f.y0) / f.cell);
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return null;
  const c = (j * f.w + i) * 4, first = f.cells[c]! + 256 * f.cells[c + 1]! + 65536 * f.cells[c + 2]!, n = f.cells[c + 3]!;
  let best: { d: number; strand: number } | null = null;
  for (let e = first; e < first + n; e += 1) {
    const d = toSeg(x, y, [f.segs[e * 4]!, f.segs[e * 4 + 1]!, f.segs[e * 4 + 2]!, f.segs[e * 4 + 3]!]);
    if (d <= f.reach && (best === null || d < best.d)) best = { d, strand: f.strand[e]! };
  }
  return best;
}

/* -- The shader's side ---------------------------------------------------------------------------------------------------------------- */

/** Read once per ground pixel (`gl/m3Shaders.TERRAIN_FS`); needs GROUND_GLSL (`vnoise`) and `uDpr`. */
export const WAYS_GLSL = /* glsl */ `
uniform float uWayOn;
uniform sampler2D uWayCells;
uniform highp sampler2D uWaySegs;
uniform sampler2D uWayState;
/* The field's corner, cell size and reach; its cells. */
uniform vec4 uWayBox;
uniform vec2 uWayN;
/* From the ways' earlier look (0) to the present one (1). */
uniform float uWayK;
uniform vec3 uWayEarth;
uniform vec3 uWayWorn;
uniform vec3 uWayLit;
const float WAY_HALF = ${(WAY_W.unwalked / 2).toFixed(3)};
const float WAY_HALF_PAVED = ${(WAY_W.walked / 2).toFixed(3)};
const float WAY_MIN_PX = ${WAY_MIN_PX.toFixed(3)};
const float WAY_MIN_PAVED = ${WAY_MIN_PAVED_PX.toFixed(3)};
const float WAY_STONE = ${PAVING.stone.toFixed(3)};
#ifndef M3_LEAN
/* Paving stones of every shape: how far the joint is (0: on it), and the stone's own shade (0 … 1). */
vec2 paving(vec2 p) {
  vec2 i = floor(p), f = p - i;
  float a = 8.0, b = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = i + o;
    vec2 v = o + 0.5 + 0.6 * (vec2(hash21(c), hash21(c + 17.3)) - 0.5) - f;
    float d = dot(v, v);
    if (d < a) { b = a; a = d; id = hash21(c + 5.7); } else if (d < b) b = d;
  }
  return vec2(sqrt(b) - sqrt(a), id);
}
#endif
/*
  The ground's colour with the way that lies here (col unchanged where none does). g: the ground point, gx/gy: its change per pixel,
  blade: the grass here (1 on average) — the way is trodden into the same grass: its edge frays where blades grow in, its middle is
  bare earth, the grass beside it a little pressed. A walked way (look.x): paved, twice as wide. Coloured: the same way, tinted.
*/
vec3 withWays(vec3 col, vec2 g, vec2 gx, vec2 gy, float blade) {
  vec2 q = (g - uWayBox.xy) / uWayBox.z;
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uWayN.x || q.y >= uWayN.y) return col;
  vec4 c = texelFetch(uWayCells, ivec2(q), 0) * 255.0 + 0.5;
  int n = int(c.a);
  if (n == 0) return col;
  int first = int(c.r) + 256 * int(c.g) + 65536 * int(c.b);
  /* How much nearer the edge of a paved way is than that of a trodden one at the same distance. */
  float more = max(WAY_HALF_PAVED - WAY_HALF, 0.5 * (WAY_MIN_PAVED - WAY_MIN_PX) * uDpr * sqrt(abs(gx.x * gy.y - gx.y * gy.x)));
  float best = 1e6, d = 1e6;
  vec4 st = vec4(0.0);
  vec2 r = vec2(1.0, 0.0);
  for (int i = 0; i < ${WAY_MAX}; i++) {
    if (i >= n) break;
    int e = first + i;
    vec4 s = texelFetch(uWaySegs, ivec2(e % ${WAY_ROW}, e / ${WAY_ROW}), 0);
    vec2 ab = s.zw - s.xy, ap = g - s.xy;
    vec2 v = ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float dv = length(v);
    if (dv - more >= best) continue;
    vec4 se = texelFetch(uWayState, ivec2(e % ${WAY_ROW}, e / ${WAY_ROW}), 0);
    float edge = dv - more * mix(se.b, se.r, uWayK);
    if (edge < best) { best = edge; d = dv; r = v; st = se; }
  }
  if (d >= uWayBox.w) return col;
  vec2 look = mix(st.ba, st.rg, uWayK);
  /* How many world units one pixel spans ACROSS the way (seen flat, a way running away from the eye does not grow wider). */
  vec2 across = d > 1e-3 ? r / d : vec2(0.70710678);
  float px = max(length(vec2(dot(across, gx), dot(across, gy))), 1e-5);
  float near = 1.0 - smoothstep(0.45, 1.6, px * uDpr);
  float own = mix(WAY_HALF, WAY_HALF_PAVED, look.x), want = max(own, 0.5 * mix(WAY_MIN_PX, WAY_MIN_PAVED, look.x) * uDpr * px), hw = min(want, uWayBox.w * 0.8);
#ifdef M3_LEAN
  float fray = 0.0;
#else
  float fray = near * ((vnoise(g / 6.5) - 0.5) * 1.5 + (vnoise(g / 2.1 + 31.0) - 0.5) * 0.9 + (blade - 1.0) * 0.9) * (1.0 - 0.9 * look.x);
#endif
  float e = d + fray, soft = max(px * 0.75, near * mix(0.9, 0.3, look.x));
  float body = (1.0 - smoothstep(hw - soft, hw + soft, e)) * (hw / want);
  /* The pressed grass beside it: darker, never a line. */
  float rim = (1.0 - smoothstep(hw, min(hw + max(2.4, px * 1.5), uWayBox.w), d)) * (hw / want);
  if (rim + body <= 0.002) return col;
  col *= 1.0 - 0.2 * rim;
  float mid = 1.0 - smoothstep(0.1, 0.95, d / hw);
  vec3 earth = uWayEarth;
#ifndef M3_LEAN
  earth *= 1.0 + near * (0.1 * (vnoise(g / 4.0 + 9.0) - 0.5) + 0.07 * (vnoise(g / 1.1) - 0.5));
#endif
  earth *= mix(1.0, blade, near * 0.3 * (1.0 - 0.6 * mid));
  earth *= 0.94 + 0.08 * mid;
  /* The paving: stones with their joints between two rows of kerb; from afar one even band. */
  float stone = 1.0;
  if (look.x > 0.0) {
#ifndef M3_LEAN
    float seen = 1.0 - smoothstep(WAY_STONE / ${(PAVING.px * 2).toFixed(1)}, WAY_STONE / ${PAVING.px.toFixed(1)}, px * uDpr);
    if (seen > 0.0) {
      vec2 p = paving(g / WAY_STONE);
      float line = max(0.05, 0.6 * px / WAY_STONE), kerb = smoothstep(hw - 1.5, hw - 1.1, d), joint = 1.0 - smoothstep(line, line + 0.12, p.x);
      float slab = mix((0.92 + 0.15 * p.y) * (1.0 - 0.38 * joint), 0.8, kerb);
      stone = mix(1.0, slab, seen);
    }
#endif
    earth = mix(earth, uWayWorn * stone, look.x);
  }
  earth = mix(earth, uWayLit * mix(0.94 + 0.08 * mid, stone, look.x), 0.92 * look.y);
  return mix(col, earth, body);
}
`;
