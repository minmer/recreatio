/**
 * 2026-12-27 (telemetry: a phone with an Adreno 610 needed 157 ms per picture, its processor only 4 of them) — FEWER PIXELS WHEN THE
 * GRAPHICS CHIP IS TOO SLOW. The map measures its own pictures while something moves: when the middle one of eight (of four, when
 * they took more than a second) takes longer than 45 ms, it is drawn with fewer pixels, in at most three steps; names, buttons and lines of the overlay keep their sharpness (their
 * own canvas). The step holds for this page and is remembered on the device for a week. Never back up within a page: with more pixels
 * it would only be slow again. If it stays slow, the simple map takes over as before (`wmGraphics.ts`).
 */

const SLOW_MS = 45;
const WINDOW = 8;
/** A very slow chip: four pictures that took this long together say enough. */
const FEW = 4;
const FEW_MS = 1200;
const KEY = 'cg-wm-pace';
/* (Another name than before: what failed with the heavy ground says nothing about the lean one.) */
const TRY_KEY = 'cg-wm-tried';
const WEEK_MS = 7 * 86_400_000;

/** The most pixels per CSS px at each step: while moving, at rest. */
const STEPS: readonly (readonly [number, number])[] = [[Infinity, Infinity], [1, 1.5], [0.75, 1.25], [0.6, 1]];
export const PACE_MOST = STEPS.length - 1;
export const pacedDpr = (dpr: number, step: number, rest: boolean): number => Math.min(dpr, STEPS[Math.min(step, PACE_MOST)]![rest ? 1 : 0]);

/* A drawing program without a graphics chip (the checks) is slow by nature; `__m3Pace` lets a check measure it. */
const off = (): boolean => { const g = globalThis as { readonly __wmGlSoftware?: boolean; readonly __m3Pace?: boolean }; return g.__wmGlSoftware === true && g.__m3Pace !== true; };

const kept = (key: string): number => {
  try {
    const [value, at] = (localStorage.getItem(key) ?? '').split('@').map(Number);
    return value !== undefined && Number.isInteger(value) && value > 0 && at !== undefined && Date.now() - at < WEEK_MS ? value : 0;
  } catch { return 0; }
};
const keep = (key: string, value: number): void => { try { localStorage.setItem(key, `${value}@${Date.now()}`); } catch { /* no storage: this page only */ } };

export class FramePace {
  private last: number[] = [];
  private now: number;
  constructor(from = 0) { this.now = Math.max(0, Math.min(PACE_MOST, from)); }
  get step(): number { return this.now; }
  /** The first picture's measure (`stepFor`) asks for fewer pixels: for this page only, it is measured anew each time. */
  atLeast(step: number): void { this.now = Math.max(this.now, Math.min(PACE_MOST, step)); }
  /** One picture's time while something moves; true: from now on fewer pixels. */
  feed(ms: number): boolean {
    if (this.now >= PACE_MOST || off()) return false;
    this.last.push(ms);
    const n = this.last.length;
    if (n < WINDOW && (n < FEW || this.last.reduce((a, b) => a + b, 0) < FEW_MS)) return false;
    const middle = [...this.last].sort((a, b) => a - b)[Math.floor((n - 1) / 2)]!;
    if (n >= WINDOW) this.last.shift();
    if (middle <= SLOW_MS) return false;
    this.last = [];
    this.now += 1;
    keep(KEY, this.now);
    return true;
  }
}

/**
 * WHAT THIS DEVICE FAILED AT (`MapStage.tsx`). 2026-12-27 (telemetry: an Android tablet took the graphics away before the first picture
 * and gave the same page none any more) — a second try in the same page is no try there, so the next page begins gentler: 0 as usual,
 * 1 without smoothed edges, with the least memory and the lean ground, 2 with the fewest pixels as well, 3 the simple map at once. Every failure before the
 * first picture goes one further; the device remembers it for a week after the last time; a choice in the map's menu begins at 0 again.
 */
export const TRY_PLAIN = 1, TRY_LEAST = 2, TRY_NONE = 3;
export const triedOf = (): number => Math.min(TRY_NONE, kept(TRY_KEY));
export const keepTried = (step: number): void => keep(TRY_KEY, Math.min(TRY_NONE, step));
export const forgetTried = (): void => { try { localStorage.removeItem(TRY_KEY); } catch { /* no storage */ } };

/**
 * 2026-12-27 (telemetry: "Web page caused context loss and was blocked") — A GRAPHICS CHIP THAT NEEDS TOO LONG FOR ONE PICTURE CAN BE
 * RESET, and the page loses its graphics (whether that is what happens on the tablet, the stage told with the loss will show). So the first picture is not the largest one: two small ones are timed, and what a
 * larger one will take follows from them (a fixed part and one per pixel). `small`, `mid`: pixel ratio and ms.
 */
export const FEEL = [0.25, 0.6] as const;
const REST_MOST_MS = 400, MOVE_MOST_MS = 80;
export const msFor = (small: readonly [number, number], mid: readonly [number, number], dpr: number): number => {
  const per = Math.max(0, mid[1] - small[1]) / (mid[0] * mid[0] - small[0] * small[0]);
  return mid[1] + per * (dpr * dpr - mid[0] * mid[0]);
};
/** The first step whose pictures, moving and at rest, stay short enough (`rest`, `move`: the pixel ratios of step 0). */
export function stepFor(small: readonly [number, number], mid: readonly [number, number], rest: number, move: number): number {
  for (let s = 0; s < PACE_MOST; s += 1) if (msFor(small, mid, pacedDpr(rest, s, true)) <= REST_MOST_MS && msFor(small, mid, pacedDpr(move, s, false)) <= MOVE_MOST_MS) return s;
  return PACE_MOST;
}
/** Whether to measure at all (not in the checks' software drawing, unless asked). */
export const feels = (): boolean => !off();

/** One for the page: the maps of it share the device. */
export const framePace = new FramePace(triedOf() >= TRY_LEAST ? PACE_MOST : kept(KEY));
