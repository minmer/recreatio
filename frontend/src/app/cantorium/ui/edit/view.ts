/**
 * 2026-12-25 — THE EDITOR'S GEOMETRY (documentation/CANTORIUM.md "Editor"): where a time and a pitch sit on the canvas and back, the
 * zoom steps, the regions of the canvas (ruler, piano roll, waveform, take lanes, suggestions) and what lies under the pointer.
 *
 * Zoom is in steps of 2^(1/4) (one wheel notch, a quarter octave of scale), so the drawn tiles of a zoom step are exact and reused
 * (`tiles.ts`). Times are session seconds; pitch is cents on the MIDI scale (6000 = C4). The tiles' "world" space at a zoom step:
 * x = t · pps, y = (hi − cents) / 100 · pxs, `hi` the top of the session's pitch range. Pure.
 */

export const GUTTER = 52;
export const RULER = 26;
export const WAVE = 54;
export const LANE = 22;
const SUGG = 26;
const GAP = 6;

const PPS_BASE = 100;
const PXS_BASE = 14;
const ZX_MIN = -24;
const ZX_MAX = 20;
const ZY_MIN = -4;
const ZY_MAX = 10;

export const ppsOf = (zx: number): number => PPS_BASE * 2 ** (zx / 4);
export const pxsOf = (zy: number): number => PXS_BASE * 2 ** (zy / 4);

/** What the canvas shows: the left edge (session s), the top edge (cents), the zoom steps, the canvas size (css px). */
export interface View {
  readonly t0: number;
  readonly top: number;
  readonly zx: number;
  readonly zy: number;
  readonly width: number;
  readonly height: number;
}

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export interface Layout {
  readonly ruler: Box;
  readonly roll: Box;
  readonly wave: Box;
  /** One row per take lane of the active track. */
  readonly lanes: Box;
  readonly laneRows: number;
  readonly sugg: Box;
}

/** The regions of a canvas `width × height` with `rows` take lanes. */
export function layoutOf(width: number, height: number, rows: number): Layout {
  const w = Math.max(10, width - GUTTER);
  const lanesH = Math.max(1, rows) * LANE;
  const below = WAVE + lanesH + SUGG + 3 * GAP;
  const rollH = Math.max(80, height - RULER - below);
  const ruler = { x: GUTTER, y: 0, w, h: RULER };
  const roll = { x: GUTTER, y: RULER, w, h: rollH };
  const wave = { x: GUTTER, y: RULER + rollH + GAP, w, h: WAVE };
  const lanes = { x: GUTTER, y: wave.y + WAVE + GAP, w, h: lanesH };
  const sugg = { x: GUTTER, y: lanes.y + lanesH + GAP, w, h: SUGG };
  return { ruler, roll, wave, lanes, laneRows: Math.max(1, rows), sugg };
}

export const pps = (v: View): number => ppsOf(v.zx);
export const pxs = (v: View): number => pxsOf(v.zy);

export const xOf = (v: View, t: number): number => GUTTER + (t - v.t0) * pps(v);
export const tAt = (v: View, x: number): number => v.t0 + (x - GUTTER) / pps(v);
export const yOf = (v: View, cents: number): number => RULER + ((v.top - cents) / 100) * pxs(v);
export const centsAt = (v: View, y: number): number => v.top - ((y - RULER) / pxs(v)) * 100;

/** The session's extent: times and the pitch range drawn (cents). */
export interface Bounds { readonly t0: number; readonly t1: number; readonly lo: number; readonly hi: number }

/** A view kept inside the bounds (a little room past the ends). */
export function clampView(v: View, b: Bounds, layout: Layout): View {
  const visT = layout.roll.w / pps(v);
  const visC = (layout.roll.h / pxs(v)) * 100;
  const minT = b.t0 - visT * 0.1, maxT = Math.max(minT, b.t1 - visT * 0.9);
  const t0 = Math.min(maxT, Math.max(minT, v.t0));
  const maxTop = b.hi, minTop = Math.min(maxTop, b.lo + visC);
  const top = Math.min(maxTop, Math.max(minTop, v.top));
  return t0 === v.t0 && top === v.top ? v : { ...v, t0, top };
}

/** Zoom the time axis by `steps` around the screen x `anchor` (the time there stays put). */
export function zoomTime(v: View, steps: number, anchor: number): View {
  const zx = Math.max(ZX_MIN, Math.min(ZX_MAX, v.zx + steps));
  if (zx === v.zx) return v;
  const at = tAt(v, anchor);
  return { ...v, zx, t0: at - (anchor - GUTTER) / ppsOf(zx) };
}

/** Zoom the pitch axis by `steps` around the screen y `anchor`. */
export function zoomPitch(v: View, steps: number, anchor: number): View {
  const zy = Math.max(ZY_MIN, Math.min(ZY_MAX, v.zy + steps));
  if (zy === v.zy) return v;
  const at = centsAt(v, anchor);
  return { ...v, zy, top: at + ((anchor - RULER) / pxsOf(zy)) * 100 };
}

/** The time zoom step whose scale shows `seconds` across `width` px (rounded down to a step). */
export function zxFor(seconds: number, width: number): number {
  const want = width / Math.max(0.5, seconds);
  return Math.max(ZX_MIN, Math.min(ZX_MAX, Math.floor(4 * Math.log2(want / PPS_BASE))));
}

/* -- frames: where painting goes ----------------------------------------------------------------------------------------------- */

/**
 * A painting frame: x = ox + t · pps, y = oy − cents / 100 · pxs, and what it shows (times t0…t1, cents lo…hi) for culling. The screen
 * and every tile are frames.
 */
export interface Frame {
  readonly ox: number;
  readonly oy: number;
  readonly pps: number;
  readonly pxs: number;
  readonly t0: number;
  readonly t1: number;
  readonly lo: number;
  readonly hi: number;
}

/** The screen's frame for the roll's box. */
export function screenFrame(v: View, roll: Box): Frame {
  const p = pps(v), s = pxs(v);
  return {
    ox: GUTTER - v.t0 * p, oy: RULER + (v.top / 100) * s, pps: p, pxs: s,
    t0: v.t0, t1: v.t0 + roll.w / p, lo: v.top - (roll.h / s) * 100, hi: v.top
  };
}

/** The tiles' size (css px): world x = t · pps, world y = (top − cents) / 100 · pxs, a tile (i, j) covers [i·T, (i+1)·T) × [j·T, (j+1)·T). */
export const TILE = 512;

/** The frame of tile (i, j) at a zoom, with `top` the cents at world y 0. */
export function tileFrame(zx: number, zy: number, top: number, i: number, j: number): Frame {
  const p = ppsOf(zx), s = pxsOf(zy);
  const t0 = (i * TILE) / p, hi = top - ((j * TILE) / s) * 100;
  return { ox: -i * TILE, oy: (top / 100) * s - j * TILE, pps: p, pxs: s, t0, t1: t0 + TILE / p, lo: hi - (TILE / s) * 100, hi };
}

/** The tiles the screen needs: index ranges (inclusive) and where tile (0, 0) lies on the screen. */
export function tilesOf(v: View, roll: Box, top: number): { readonly i0: number; readonly i1: number; readonly j0: number; readonly j1: number; readonly x0: number; readonly y0: number } {
  const p = pps(v), s = pxs(v);
  const wx = v.t0 * p, wy = ((top - v.top) / 100) * s;
  return {
    i0: Math.floor(wx / TILE), i1: Math.floor((wx + roll.w - 1) / TILE),
    j0: Math.floor(wy / TILE), j1: Math.floor((wy + roll.h - 1) / TILE),
    x0: roll.x - wx, y0: roll.y - wy
  };
}

/* -- hit testing -------------------------------------------------------------------------------------------------------------- */

/** A note as drawn: where it starts and ends (session s, after timing edits) and the pitch of its body (cents). */
export interface DrawnNote {
  readonly key: string;
  readonly from: number;
  readonly to: number;
  readonly cents: number;
}

/** The note under a point of the roll (the nearest in pitch within half a semitone above or below its body), or null. */
export function noteAt<N extends DrawnNote>(v: View, notes: readonly N[], x: number, y: number): N | null {
  const t = tAt(v, x), c = centsAt(v, y);
  const slack = 3 / pps(v);
  let best: N | null = null, bestD = Infinity;
  for (const n of notes) {
    if (t < n.from - slack || t > n.to + slack) continue;
    const d = Math.abs(n.cents - c);
    if (d <= 60 && d < bestD) { best = n; bestD = d; }
  }
  return best;
}

/** The notes whose bodies meet a rectangle of the screen. */
export function notesIn<N extends DrawnNote>(v: View, notes: readonly N[], x0: number, y0: number, x1: number, y1: number): N[] {
  const ta = tAt(v, Math.min(x0, x1)), tb = tAt(v, Math.max(x0, x1));
  const ca = centsAt(v, Math.max(y0, y1)), cb = centsAt(v, Math.min(y0, y1));
  return notes.filter((n) => n.to >= ta && n.from <= tb && n.cents >= ca - 50 && n.cents <= cb + 50);
}

/** Which part of the canvas a point is in. */
export type Region = 'ruler' | 'roll' | 'wave' | 'lanes' | 'sugg' | 'gutter' | 'none';

export function regionAt(layout: Layout, x: number, y: number): Region {
  const inside = (b: Box) => y >= b.y && y < b.y + b.h;
  if (x < GUTTER) return 'gutter';
  if (inside(layout.ruler)) return 'ruler';
  if (inside(layout.roll)) return 'roll';
  if (inside(layout.wave)) return 'wave';
  if (inside(layout.lanes)) return 'lanes';
  if (inside(layout.sugg)) return 'sugg';
  return 'none';
}

/** The take lane row at a screen y (0-based), or −1. */
export const laneAt = (layout: Layout, y: number): number => {
  const r = Math.floor((y - layout.lanes.y) / LANE);
  return r >= 0 && r < layout.laneRows ? r : -1;
};

/** Steps of the time ruler: the beat lines' spacing chooses whether beats, bars or every n-th bar are labelled. */
export function labelEvery(pxPerBar: number): number {
  for (const n of [1, 2, 4, 8, 16, 32]) if (pxPerBar * n >= 56) return n;
  return 64;
}
