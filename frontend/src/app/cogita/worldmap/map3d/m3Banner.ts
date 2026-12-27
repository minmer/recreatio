/**
 * 2026-12-25 (owner: "think carefully how to show that this tower is conquered. At this moment, it's looking like everything else") —
 * THE CONQUERED LOOK, pure (three-free, both pictures: `gl/models/tower.ts` and `regions/rgBanner.ts` draw it). A conquered tower
 * carries ONE sign nothing else on the map has — a banner on a pole — and turns light; nothing about it is dark grey any more.
 * <code>
 *   held      how well it is held, on the guardians' scale (`model/challenge.guardianTone`: 1 just won · 0.65 half of its holding time
 *             left · 0.3 near its end) — the host gives it (`RegionLayer.held`); without the learner's model it comes from the scene
 *             (`heldOfPlace`: fresh, soon, a few / some / many cards due)
 *   banner    a swallow-tailed cloth on a pole over the middle of the tower's top: the cloth in the held colour (`bannerColour`: the
 *             hues of the guardians' tones, `m3Guardians.toneHue` — green … yellow … orange), a pale rim round it (`bannerRim`: it reads
 *             on grass, sand and water, by day and by night), a pale knob on the pole; masterly (★): a gold star over the pole; won, but not that yet: the same star pale and empty (`starOf`).
 *             World size by the tower's radius (BANNER_POLE, BANNER_W, BANNER_H), never smaller on the screen than BANNER_MIN_PX (like
 *             the names, it does not vanish when zoomed out). It stands still; W6 raises it (the flag's 0 → 1). 2026-12-26: close enough
 *             for figures it stands in its guardian's hand (`m3Guardians.IN_HAND`), one banner per tower either way
 *   plaza     the tower itself after W6: a low stone wider than the tower (PLAZA_R) — its top pale (`stoneOf`), its side in the region's
 *             colour (the band), its level ring fully lit (2026-12-26 on the learner's own map: the knowledge circle, `m3Circle.ts`), no
 *             crown: never a dark drum, never a stump
 *   quiet     outside the focus, lens or chain (dimmed) the banner keeps its shape and loses most of its colour (`quietOf`)
 * </code>
 */

import { oklch } from '../wmColors';
import { TONE_PARTS, toneHue } from './m3Guardians';
import type { M3Tier, Rgb } from './m3Types';

/** The pole over the tower's top (tower radii), the cloth (shares of the pole) and its swallow-tail notch (share of its width). */
export const BANNER_POLE = 1.45, BANNER_W = 0.62, BANNER_H = 0.42, BANNER_NOTCH = 0.24;
/** The cloth hangs from just under the pole's top (share of the pole). */
export const BANNER_TOP = 0.97;
/** The pole is never shorter than this on the screen (px): the banner of a conquered tower is seen at every zoom. */
export const BANNER_MIN_PX: Readonly<Record<M3Tier, number>> = { phone: 18, desktop: 16 };
/** The conquered tower's stone is this much wider than the tower (it reads as a plaza, never as a stump: `tower.ts` STUB_R 0.62). */
export const PLAZA_R = 1.12;
/** The banner's lightness and chroma (OKLCh) by day and in the dark look; how much colour a quiet banner keeps. */
export const BANNER_L = { day: 0.64, dark: 0.72 } as const, BANNER_C = 0.16, QUIET_KEEP = 0.4;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const COLOURS = new Map<number, Rgb>();

/** The banner's colour for a held tone (0 … 1, the guardians' scale; without steps one could see: TONE_PARTS, cached). */
export function bannerColour(tone: number, dark: boolean): Rgb {
  const step = Math.round(clamp01(Number.isFinite(tone) ? tone : 1) * TONE_PARTS), k = step * 2 + (dark ? 1 : 0);
  const had = COLOURS.get(k);
  if (had !== undefined) return had;
  const c = oklch(dark ? BANNER_L.dark : BANNER_L.day, BANNER_C, toneHue(step / TONE_PARTS));
  COLOURS.set(k, c);
  return c;
}
/** The pale rim round the cloth (and the pole's knob): nearly white, a little darker in the dark look so it does not glare. */
export const bannerRim = (dark: boolean): Rgb => (dark ? oklch(0.9, 0.012, 85) : oklch(0.985, 0.008, 85));
/** The pole: dark on the light land, light on the dark land. */
export const bannerPole = (dark: boolean): Rgb => (dark ? oklch(0.86, 0.01, 80) : oklch(0.33, 0.012, 60));
/** The conquered tower's pale stone (its top): a clean warm white by day, a softer one in the dark look. */
export const stoneOf = (dark: boolean): Rgb => (dark ? oklch(0.8, 0.014, 85) : oklch(0.93, 0.016, 85));
/** A quiet banner (dimmed): its colour mostly given up to its own grey. */
export function quietOf(c: Rgb, quiet: boolean): Rgb {
  if (!quiet) return c;
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return [l + (c[0] - l) * QUIET_KEEP, l + (c[1] - l) * QUIET_KEEP, l + (c[2] - l) * QUIET_KEEP];
}

/**
 * How well a conquered tower is held when the host gives no tone (no learner's model: a class view, a playback): from what the scene
 * knows — cards due (many 0.3 · some 0.42 · few 0.55), soon due (0.65, the guardians' yellow), else fresh (1).
 */
export function heldOfPlace(p: { readonly due: boolean; readonly dueShare: number; readonly dot: 'green' | 'yellow' | 'orange' | null }): number {
  if (p.due) return p.dueShare >= 0.5 ? 0.3 : p.dueShare >= 0.2 ? 0.42 : 0.55;
  return p.dot === 'yellow' ? 0.65 : 1;
}

/**
 * 2026-12-26 (the owner: "there should be the star as something not reached yet, so that it is clear that something could be done") — THE
 * STAR OVER THE BANNER: 'full' (gold) — the tower is fully won, a round without a mistake that leaves no question unknown (`perfect`); 'open' (the
 * same star, pale, only its outline) — won, but not that yet; null — nothing to reach (not won, a world without levels, a tower without
 * questions). The tower's box says the same in words. The empty one shows from a pole of STAR_OPEN_PX on (smaller it is a speck).
 */
export type TowerStar = 'full' | 'open' | null;
export const starOf = (p: { readonly conquered: boolean; readonly perfect: boolean; readonly levels: number; readonly total: number }): TowerStar =>
  (p.perfect ? 'full' : p.conquered && p.levels > 0 && p.total > 0 ? 'open' : null);
export const STAR_OPEN_PX = 22;

/** How many times larger than its world size the banner is drawn so its pole keeps BANNER_MIN_PX (`unitsPerPx`: world units per px there). */
export const bannerGrow = (pole: number, unitsPerPx: number, tier: M3Tier): number => Math.max(1, (BANNER_MIN_PX[tier] * unitsPerPx) / Math.max(1e-6, pole));
/** The pole's length on the screen (px) for a tower of radius `rPx` px seen upright (`up`: how much of an upright length shows, 0 … 1). */
export const bannerPx = (rPx: number, up: number, tier: M3Tier): number => Math.max(BANNER_MIN_PX[tier], BANNER_POLE * rPx * up);
