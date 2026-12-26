/**
 * 2026-12-26 (the owner: "a pie chart, the whole circle = all its groups; green from 100 %, orange 10–100 %, red below 10 %") — THE
 * KNOWLEDGE CIRCLE on top of a WON tower, pure (three-free, both pictures: `gl/models/tower.ts` and `WorldPillars.tsx` draw it; the
 * tower's box says the same numbers in words, `regions/KnowCircle.tsx`). It stands where the level ring stood; a tower not won keeps its
 * levels on the crown, and a map without a learner's model (a class picker, a guest) its lit ring.
 * <code>
 *   parts     equal colours stand together, from the top clockwise: firm (green, 100 % and more) · due (orange, 10–100 %) · unknown (red,
 *             below 10 %); their sum is every question group of the tower (`TowerState.circle`)
 *   sectors   `knowSectors`: each part's angles (radians, 0 = the top, clockwise); an empty part has none
 *   turns     `knowTurns`: where the green and the orange end, as shares of the whole turn (what the shader reads)
 *   colours   `knowColour`: three hues of the guardians' tones, apart in lightness too (a green, a lighter orange, a darker red: they
 *             read without colour vision), thin lines of the stone between them (`KNOW_LINE`)
 * </code>
 */

import { oklch } from '../wmColors';
import type { Rgb } from './m3Types';

/** A won tower's question groups by how well they are known now (`TowerState.circle`). */
export interface KnowCircle { readonly firm: number; readonly due: number; readonly unknown: number }
export type KnowPart = 'firm' | 'due' | 'unknown';
/** The order round the circle. */
export const KNOW_PARTS: readonly KnowPart[] = ['firm', 'due', 'unknown'];
export interface KnowSector { readonly part: KnowPart; readonly n: number; readonly a0: number; readonly a1: number }

const countOf = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0);
/** All groups of the circle (0: no circle is drawn). */
export const knowTotal = (c: KnowCircle): number => countOf(c.firm) + countOf(c.due) + countOf(c.unknown);

/** The parts round the circle: angles in radians from the top, clockwise; together exactly one turn. */
export function knowSectors(c: KnowCircle): readonly KnowSector[] {
  const all = knowTotal(c), out: KnowSector[] = [];
  if (all === 0) return out;
  let before = 0;
  for (const part of KNOW_PARTS) {
    const n = countOf(c[part]);
    if (n === 0) continue;
    out.push({ part, n, a0: (before / all) * 2 * Math.PI, a1: ((before + n) / all) * 2 * Math.PI });
    before += n;
  }
  return out;
}

/** Where the green ends and where the orange ends (shares of a turn, 0 … 1). */
export function knowTurns(c: KnowCircle): readonly [number, number] {
  const all = knowTotal(c);
  return all === 0 ? [0, 0] : [countOf(c.firm) / all, (countOf(c.firm) + countOf(c.due)) / all];
}

/** The disc on the tower's top (share of the top's radius) and the line between two parts (share of it). */
export const KNOW_R = 0.92, KNOW_LINE = 0.035;

const LOOK: Readonly<Record<KnowPart, readonly [number, number, number]>> = { firm: [0.62, 0.155, 146], due: [0.78, 0.15, 68], unknown: [0.52, 0.18, 27] };
const COLOURS = new Map<string, Rgb>();
/** A part's colour (a little lighter in the dark look). */
export function knowColour(part: KnowPart, dark: boolean): Rgb {
  const k = `${part}${dark ? 1 : 0}`, had = COLOURS.get(k);
  if (had !== undefined) return had;
  const [l, c, h] = LOOK[part], out = oklch(dark ? l + 0.04 : l, c, h);
  COLOURS.set(k, out);
  return out;
}
