/**
 * 2026-12-18 — THE VISUAL LANGUAGE OF A SCENE, as numbers (pure; the drawing writes them, the checks test them).
 * The means are fixed; a scene only maps its values to them (`world.look`):
 * <code>
 *   flow    moving dots on a connection: speed ∝ |value|, direction = sign, still at 0; with reduced motion the dots stand
 *           and static arrows show the direction
 *   color   a colour by value — sequential (low → high) or diverging (− | 0 | +), from the theme's variables (light and dark)
 *   width   a line width by value, linear between `from` and `to`
 *   number  the value as a number with its unit next to the element
 * </code>
 */

import { fmt, toNum, type Val } from '../expr';

export const num = (v: Val | undefined): number => toNum(v ?? 0);

/** Dots: the gap between two dots (drawing units at unit 1) and drawing units per second for a value of 1. */
export const FLOW = { period: 14, perUnit: 28, maxSpeed: 220, still: 1e-9 } as const;

export interface FlowLook {
  readonly mode: 'still' | 'dots' | 'arrows';
  /** +1: from end a to end b, −1: back, 0: nothing flows. */
  readonly dir: -1 | 0 | 1;
  /** Drawing units per second (before the drawing's unit). */
  readonly speed: number;
  /** Seconds for the dots to move by one gap (the CSS animation's duration). */
  readonly duration: number;
}

export function flowLook(value: number, scale: number, reduced: boolean): FlowLook {
  const v = Number.isFinite(value) ? value * scale : 0;
  if (Math.abs(v) <= FLOW.still) return { mode: 'still', dir: 0, speed: 0, duration: 0 };
  const dir = v > 0 ? 1 : -1;
  const speed = Math.min(FLOW.maxSpeed, Math.abs(v) * FLOW.perUnit);
  return { mode: reduced ? 'arrows' : 'dots', dir, speed, duration: FLOW.period / speed };
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Where a value lies between min and max (0…1) — a range of zero gives the middle. */
export function share(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return max === min ? 0.5 : clamp01((value - min) / (max - min));
}

/**
 * A COLOUR FOR A VALUE: mixtures of the theme's colours (they follow light and dark) — sequential from `info` to
 * `danger` through `warn`, diverging from `info` (−) through the ink at low strength (0) to `danger` (+).
 */
export function colorOf(value: number, min: number, max: number, scheme: 'sequential' | 'diverging'): string {
  const s = share(value, min, max);
  const pct = (x: number) => `${Math.round(clamp01(x) * 100)}%`;
  if (scheme === 'diverging') {
    if (s < 0.5) return `color-mix(in srgb, var(--wk-info, #3b82c4) ${pct(1 - s * 2)}, var(--wk-muted, #8a8f98))`;
    return `color-mix(in srgb, var(--wk-danger, #e05252) ${pct(s * 2 - 1)}, var(--wk-muted, #8a8f98))`;
  }
  if (s < 0.5) return `color-mix(in srgb, var(--wk-warn, #d99a1e) ${pct(s * 2)}, var(--wk-info, #3b82c4))`;
  return `color-mix(in srgb, var(--wk-danger, #e05252) ${pct(s * 2 - 1)}, var(--wk-warn, #d99a1e))`;
}

/** The colours of a legend (low, middle, high) — for the bar under the drawing. */
export function legendStops(scheme: 'sequential' | 'diverging'): readonly string[] {
  return [0, 0.5, 1].map((s) => colorOf(s, 0, 1, scheme));
}

export function widthOf(value: number, min: number, max: number, from: number, to: number): number {
  return from + (to - from) * share(value, min, max);
}

/** A number with its unit (the app's decimal comma). */
export function numberText(value: number, digits: number, unit: string): string {
  const text = fmt(value, digits);
  return unit === '' ? text : [text, unit].join('\u00a0');
}

/** The smallest text (drawing units) that is still 11 px when the drawing is 330 px wide. */
export function minFont(drawingWidth: number): number {
  return (11.5 * drawingWidth) / 330;
}

/** The range of a mapping: given, else what the values show (never empty). */
export function rangeOf(values: readonly number[], min: number | null, max: number | null): readonly [number, number] {
  const finite = values.filter((v) => Number.isFinite(v));
  const lo = min ?? (finite.length === 0 ? 0 : Math.min(...finite));
  const hi = max ?? (finite.length === 0 ? 1 : Math.max(...finite));
  return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
}
