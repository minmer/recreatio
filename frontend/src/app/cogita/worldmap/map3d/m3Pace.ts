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
const TRY_KEY = 'cg-wm-plain';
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
 * 1 without smoothed edges and with the least memory, 2 with the fewest pixels as well, 3 the simple map at once. Every failure before the
 * first picture goes one further; the device remembers it for a week after the last time; a choice in the map's menu begins at 0 again.
 */
export const TRY_PLAIN = 1, TRY_LEAST = 2, TRY_NONE = 3;
export const triedOf = (): number => Math.min(TRY_NONE, kept(TRY_KEY));
export const keepTried = (step: number): void => keep(TRY_KEY, Math.min(TRY_NONE, step));
export const forgetTried = (): void => { try { localStorage.removeItem(TRY_KEY); } catch { /* no storage */ } };

/** One for the page: the maps of it share the device. */
export const framePace = new FramePace(triedOf() >= TRY_LEAST ? PACE_MOST : kept(KEY));
