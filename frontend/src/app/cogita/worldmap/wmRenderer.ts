/**
 * 2026-12-18 — THE RENDERER INTERFACE of the world map. `WorldPillars` prepares one frame per drawing (`MapFrame`: the camera's view,
 * the ground, the lanes, every visible pillar with its drawn height and colours, trees, helpers, relief) — the SAME numbers for both
 * renderers — and hands it to the renderer of the chosen graphics mode:
 * <code>
 *   simple   Canvas 2D (`WorldPillars`' own painter draws everything on one canvas; this object only keeps picking)
 *   full     WebGL with three.js (`gl/wmGl.ts`, loaded lazily): sea, ground, lanes, under-marks, pillars with their discs and rings,
 *            trees, relief hills and walking helpers on the GPU; text, symbols and flags stay on the 2D canvas laid over it
 * </code>
 * Both pick on the CPU from the same drawn boxes (`wmPick.ts`) and report the same label boxes; heights are animated by one shared
 * `HeightAnimator` (so both renderers show the same heights at the same moment). The model is never computed here.
 */

import type { View } from './wmCamera';
import { pickAt, pickGrid, type DrawnPillar, type PickGrid } from './wmPick';

export type RendererKind = 'simple' | 'full';
export type Rgb3 = readonly [number, number, number];

/** The ground raster (world units → canvas pixels: k per unit, from x0/y0). `ver`: a new object = new pixels. */
export interface FrameGround { readonly canvas: HTMLCanvasElement; readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly w: number; readonly h: number; readonly ver: object }

/** The sea: a linear gradient in screen pixels from g0 to g1, three stops at 0, 0.5, 1 (as the 2D painter's). */
export interface FrameSea { readonly g0: readonly [number, number]; readonly g1: readonly [number, number]; readonly c0: Rgb3; readonly c1: Rgb3; readonly c2: Rgb3 }

/** One lane as drawn: its ground points (the level of simplification of this zoom), colour, screen width, dash, casing (route). */
export interface FrameLane { readonly pts: ArrayLike<number>; readonly colour: Rgb3; readonly width: number; readonly dash: readonly number[]; readonly casing: Rgb3 | null; readonly rank: number }
/** All lanes of a frame; `key` changes when any of them changes (the GPU buffers are rebuilt only then). */
export interface FrameLanes { readonly key: string; readonly lanes: readonly FrameLane[] }

/** A pillar as drawn: world place and radius (pillar width applied), drawn height (world, height scale applied), and its look. */
export interface FramePillar {
  readonly x: number; readonly y: number; readonly r: number; readonly h: number; readonly nDisc: number;
  /** Conquered: the top sits 1.5 units higher (the 2D painter's rule). */
  readonly lifted: boolean;
  /** Far: the body is a flat bar; `plainTop` a rectangle top as well. */
  readonly dot: boolean; readonly plainTop: boolean;
  readonly top: Rgb3; readonly side: Rgb3; readonly rest: Rgb3;
  /** Ring of the top: 0 none, 1 levels (`levels`, reached `level`, `from`, `flash`), 2 share (`share` in colour `band`). */
  readonly ring: 0 | 1 | 2; readonly levels: number; readonly level: number; readonly from: number; readonly flash: number; readonly share: number; readonly band: Rgb3;
  readonly outline: Rgb3 | null; readonly outlineW: number;
  readonly alpha: number;
  /** The painter's depth (bigger = nearer), the same as `wmCamera.depth`. */
  readonly depth: number;
}

/** Helpers walking to a chosen tower: per figure its ground path (the last point is its slot at the foot, this frame), state, delay. */
export interface FrameHelpers { readonly key: string; readonly paths: readonly (readonly number[])[]; readonly states: readonly (0 | 1 | 2)[]; readonly t: number; readonly fill: Rgb3; readonly ink: Rgb3; readonly empty: Rgb3 }

/** The terrain of effort as GPU hills: the grid (0–1 of the reference height) and the current hill height in world units. */
export interface FrameRelief { readonly key: string; readonly x0: number; readonly y0: number; readonly cell: number; readonly nx: number; readonly ny: number; readonly h: Float32Array; readonly amp: number }

export interface FrameColours { readonly ink: Rgb3; readonly surface: Rgb3; readonly lit: Rgb3; readonly trunk: Rgb3; readonly tree: Rgb3; readonly treeShade: Rgb3; readonly treeLight: Rgb3 }

export interface MapFrame {
  readonly view: View;
  readonly w: number; readonly h: number; readonly dpr: number;
  readonly sea: FrameSea;
  readonly ground: FrameGround | null;
  /** What the 2D painter drew on the ground this frame (borders, chevrons, rings, routes, …): a screen-sized layer under the pillars. */
  readonly under: HTMLCanvasElement | null;
  readonly lanes: FrameLanes | null;
  readonly pillars: readonly FramePillar[];
  /** One disc's height on the screen (px). */
  readonly discPx: number;
  readonly trees: { readonly data: Float32Array; readonly key: object } | null;
  readonly treesUpright: boolean;
  readonly helpers: FrameHelpers | null;
  readonly relief: FrameRelief | null;
  /** The depth range of the world (to map the painter's depth into the GPU's). */
  readonly dmid: number; readonly dspan: number;
  readonly colours: FrameColours;
}

export interface MapRenderer {
  readonly kind: RendererKind;
  /** Draw the scene for the frame's camera (simple: nothing — the 2D painter has drawn it). */
  draw(frame: MapFrame): void;
  /** Keep the pillars as drawn this frame (picking and labels). */
  keep(drawn: readonly DrawnPillar[]): PickGrid;
  /** The tower at a screen point (CPU, `wmPick.ts`), or null. */
  pick(x: number, y: number): string | null;
  /** The drawn pillars' screen boxes (labels, buttons and flags are placed from them). */
  labelBoxes(): readonly DrawnPillar[];
  /** The shared height animation (the same for both renderers). */
  readonly heights: HeightAnimator;
  dispose(): void;
}

/* -- Height animation (shared) ------------------------------------------------------------------------------------------------- */

export type MotionKind = 'full' | 'reduced' | 'off';
/** A tower's drawn height now: from → to after t0, over ms; through its discs disc by disc (`stack`). */
export interface Grow { readonly from: number; readonly to: number; readonly t0: number; readonly ms: number; readonly disc: number; readonly discs: number }
export interface GrowTarget { readonly to: number; readonly disc: number; readonly discs: number }

/**
 * The height targets and their animation (round 5 rules, moved here unchanged): a new target starts from the height drawn now;
 * changes together are staggered; reduced motion: at once and faded in (`fade`); off: at once.
 */
export class HeightAnimator {
  first = true;
  readonly h = new Map<string, Grow>();
  readonly fade = new Map<string, number>();
  until = 0;
  constructor(
    private readonly stack: (u: number, from: number, to: number, disc: number, discs: number) => number,
    private readonly ease: (k: number) => number,
    private readonly growMs: (delta: number) => number,
    private readonly stagger: (n: number) => number,
    private readonly fadeMs: number
  ) {}
  at(id: string, now: number): number {
    const e = this.h.get(id);
    return e === undefined ? 0 : now <= e.t0 ? e.from : now >= e.t0 + e.ms ? e.to : this.stack(this.ease((now - e.t0) / e.ms), e.from, e.to, e.disc, e.discs);
  }
  /** New targets (in stagger order); returns how many started to move. */
  set(targets: Iterable<readonly [string, GrowTarget]>, now: number, motion: MotionKind): number {
    const changed: { id: string; from: number; t: GrowTarget }[] = [];
    for (const [id, t] of targets) {
      const e = this.h.get(id);
      if (e !== undefined && Math.abs(e.to - t.to) < 0.01) continue;
      const cur = this.first || e === undefined ? t.to : this.at(id, now);
      if (this.first || e === undefined || motion !== 'full' || Math.abs(cur - t.to) < 0.01) {
        this.h.set(id, { from: t.to, to: t.to, t0: 0, ms: 0, disc: t.disc, discs: t.discs });
        if (!this.first && e !== undefined && motion === 'reduced' && Math.abs(cur - t.to) >= 0.01) { this.fade.set(id, now); this.until = Math.max(this.until, now + this.fadeMs); }
      } else changed.push({ id, from: cur, t });
    }
    this.first = false;
    const gap = this.stagger(changed.length);
    changed.forEach((c, k) => {
      const ms = this.growMs(c.t.to - c.from);
      const t0 = now + k * gap;
      this.h.set(c.id, { from: c.from, to: c.t.to, t0, ms, disc: c.t.disc, discs: c.t.discs });
      this.until = Math.max(this.until, t0 + ms);
    });
    for (const [id, t1] of this.fade) if (now - t1 > this.fadeMs) this.fade.delete(id);
    return changed.length;
  }
  busy(now: number): boolean { return now < this.until; }
}

/** The part both renderers share: picking and label boxes from the pillars as drawn. */
export class PickedPillars {
  private drawn: readonly DrawnPillar[] = [];
  private grid: PickGrid | null = null;
  keep(drawn: readonly DrawnPillar[]): PickGrid { this.drawn = drawn; this.grid = pickGrid(drawn); return this.grid; }
  pick(x: number, y: number): string | null { return this.grid === null ? null : pickAt(this.grid, x, y); }
  labelBoxes(): readonly DrawnPillar[] { return this.drawn; }
}

/** The simple renderer: Canvas 2D — the painter in `WorldPillars` draws everything; this keeps picking and heights. */
export function simpleRenderer(heights: HeightAnimator): MapRenderer {
  const picked = new PickedPillars();
  return {
    kind: 'simple',
    draw: () => undefined,
    keep: (d) => picked.keep(d),
    pick: (x, y) => picked.pick(x, y),
    labelBoxes: () => picked.labelBoxes(),
    heights,
    dispose: () => undefined
  };
}

/** The full renderer behind the same interface: the GPU part (`gl/wmGl.ts`, loaded lazily) draws; picking stays on the CPU. */
export function fullRenderer(gpu: { draw(frame: MapFrame): void; dispose(): void }, heights: HeightAnimator): MapRenderer {
  const picked = new PickedPillars();
  return {
    kind: 'full',
    draw: (f) => gpu.draw(f),
    keep: (d) => picked.keep(d),
    pick: (x, y) => picked.pick(x, y),
    labelBoxes: () => picked.labelBoxes(),
    heights,
    dispose: () => gpu.dispose()
  };
}

/* -- Colours and hills both renderers must agree on --------------------------------------------------------------------------- */

/** A CSS `oklch(L C h)` (as `scoreColour` writes it) → sRGB 0–255, clipped to the gamut (the GPU needs numbers). */
export function oklchRgb(css: string): Rgb3 {
  const m = /oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/.exec(css);
  if (m === null) return [128, 128, 128];
  const L = Number(m[1]) / (m[2] === '%' ? 100 : 1), C = Number(m[3]), h = (Number(m[4]) * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s];
  const enc = (x: number) => { const c = Math.max(0, Math.min(1, x)); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); };
  return [enc(lin[0]!), enc(lin[1]!), enc(lin[2]!)];
}

/**
 * The hill under a ground point in world units — exactly what the GPU samples (R8 texture, linear filter, half a cell of edge,
 * 0 outside), so pillars, labels and picking stand on the same hill in the overlay as in the GPU picture.
 */
export function reliefLift(r: Pick<FrameRelief, 'x0' | 'y0' | 'cell' | 'nx' | 'ny' | 'h' | 'amp'>, x: number, y: number): number {
  if (!(r.amp > 0)) return 0;
  const fx = (x - r.x0) / r.cell, fy = (y - r.y0) / r.cell;
  if (fx < -0.5 || fy < -0.5 || fx > r.nx - 0.5 || fy > r.ny - 0.5) return 0;
  const cx = Math.max(0, Math.min(r.nx - 1, fx)), cy = Math.max(0, Math.min(r.ny - 1, fy));
  const i0 = Math.floor(cx), j0 = Math.floor(cy), i1 = Math.min(r.nx - 1, i0 + 1), j1 = Math.min(r.ny - 1, j0 + 1);
  const u = cx - i0, w = cy - j0;
  const q = (i: number, j: number) => Math.round(Math.max(0, Math.min(1, r.h[j * r.nx + i]!)) * 255) / 255;
  const top = q(i0, j0) * (1 - u) + q(i1, j0) * u, bot = q(i0, j1) * (1 - u) + q(i1, j1) * u;
  return (top * (1 - w) + bot * w) * r.amp;
}

/* -- Can the device draw the full map (no three.js needed to ask) ----------------------------------------------------------- */

export type GlFailureKind = 'nowebgl' | 'blocked';

/** Test harnesses (headless browsers render WebGL in software): accept a software context there. */
const softwareOk = (): boolean => (globalThis as { __wmGlSoftware?: boolean }).__wmGlSoftware === true;

/** Can this device draw the full map? null: yes; otherwise why not. */
export function glSupport(): GlFailureKind | null {
  try {
    const c = document.createElement('canvas');
    const strict = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (strict !== null) { strict.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
    const c2 = document.createElement('canvas');
    const any = c2.getContext('webgl2');
    if (any === null) return 'nowebgl';
    any.getExtension('WEBGL_lose_context')?.loseContext();
    /* Only a software (or blocklisted) GPU: the simple map is smoother there. */
    return softwareOk() ? null : 'blocked';
  } catch { return 'nowebgl'; }
}


/* -- The projection the GPU uses (mirrored here for checks: the same formulas as the shaders) ---------------------------------- */

/** Ground (x, y, height z) → screen px, exactly `wmCamera.toScr`. */
export function project(v: View, x: number, y: number, z = 0): [number, number] {
  const dx = x - v.cx, dy = y - v.cy;
  return [v.ox + (dx * v.ca - dy * v.sa) * v.s, v.oy - (dx * v.sa + dy * v.ca) * v.fore * v.s - z * v.lift * v.s];
}

/** A pillar's screen box as the GPU draws it: X, bottom, top, rx, ry (the 2D painter's numbers). */
export function pillarBox(v: View, p: Pick<FramePillar, 'x' | 'y' | 'r' | 'h' | 'lifted'>): { X: number; Yb: number; Yt: number; rx: number; ry: number } {
  const [X, Yb] = project(v, p.x, p.y, 0);
  const rx = p.r * v.s, ry = rx * v.fore;
  const Yt = Yb - p.h * v.lift * v.s - (p.lifted ? 1.5 * v.lift * v.s : 0);
  return { X, Yb, Yt, rx, ry };
}

/** The GPU's depth in clip space for a painter's depth (nearer = smaller; the ground stays behind everything). */
export const clipDepth = (d: number, dmid: number, dspan: number): number => Math.max(-0.98, Math.min(0.98, -(d - dmid) / Math.max(1, dspan)));
