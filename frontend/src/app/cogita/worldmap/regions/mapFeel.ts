/**
 * 2026-12-24 — HOW THE MAP FEELS UNDER A FINGER AND A MOUSE (documentation/world-map/MAP-USE-ORDER.md §4). Every number of the
 * zoom-led levels and of the tap lives here, so both pictures (3D `Map3D.tsx`, simple `WorldPillars.tsx`) and the view
 * (`MapView.tsx`) agree.
 * <code>
 *   tap / drag   one limit per pointer type (`pointerType` of each event, never the screen size): below it a press is a tap, at it
 *                the drag starts — no movement falls in between. No time limit: a slow tap is a tap
 *   zoom levels  the view follows what one looks at: a region becomes the current one when it fills LEVEL_IN of the picture (along
 *                its fuller side) and lies under its middle; it stays until it fills less than LEVEL_OUT (hysteresis: no flicker at a
 *                limit). Checked only when the fingers or the wheel have rested SETTLE_MS — the camera never moves for it
 *   tower hit    a tower drawn at least TOWER_HIT_PX wide is chosen by one tap at any level
 *   fresh box    a box opened by a tap ignores presses for BOX_FRESH_MS (the lifted finger never presses its button)
 * </code>
 */

/** Movement (CSS px) below which a press is a tap; at or above it the world moves. */
export const TAP_SLOP_TOUCH = 10;
export const TAP_SLOP_MOUSE = 4;
export const tapSlop = (pointerType: string): number => (pointerType === 'mouse' ? TAP_SLOP_MOUSE : TAP_SLOP_TOUCH);

/** A region becomes current when it fills this share of the picture… */
export const LEVEL_IN = 0.6;
/** …and stays current until it fills less than this. */
export const LEVEL_OUT = 0.4;
/** The camera must rest this long (ms) after a drag, pinch or wheel before the level follows. */
export const SETTLE_MS = 220;

/** A tower at least this wide on the screen (CSS px) is hit directly, whatever the level. */
export const TOWER_HIT_PX = 22;

/** A box opened by a tap does not take presses for this long (ms). */
export const BOX_FRESH_MS = 380;

/**
 * 2026-12-24 (GUARDIANS-ORDER §4, §6) — how long the map shows a moment of a challenge before it goes on by itself (ms; a tap ends it
 * earlier): the guardians gather within about three seconds, the light on the paths runs about 1.5 s and fades, he gets his light, he
 * bows and goes. With reduced motion or none the pictures stand at their end at once: only the line is read.
 */
export const MOMENT_MS = { gather: 3400, right: 2100, wrong: 1800, gaveWay: 1800 } as const;
export const MOMENT_QUICK_MS = { gather: 900, right: 1000, wrong: 1400, gaveWay: 1000 } as const;

/** The visible ground (island units): its box and the ground point under the middle of the picture. */
export interface GroundView { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly cx: number; readonly cy: number }

/** How much of the picture a box fills, along the side it fills more (0–1). */
export function fillOf(view: GroundView, box: readonly [number, number, number, number]): number {
  const vw = Math.max(1e-6, view.x1 - view.x0), vh = Math.max(1e-6, view.y1 - view.y0);
  const ix = Math.max(0, Math.min(view.x1, box[2]) - Math.max(view.x0, box[0]));
  const iy = Math.max(0, Math.min(view.y1, box[3]) - Math.max(view.y0, box[1]));
  if (ix <= 0 || iy <= 0) return 0;
  return Math.max(ix / vw, iy / vh);
}

/**
 * The region the view stands in now: walking the regions under the middle of the picture from the top down, each is entered while
 * it fills enough (LEVEL_IN; LEVEL_OUT for one already entered — `inside`). Pure.
 */
export function levelRegion(path: readonly string[], fill: (key: string) => number, inside: (key: string) => boolean): string | null {
  let at: string | null = null;
  for (const k of path) {
    if (fill(k) >= (inside(k) ? LEVEL_OUT : LEVEL_IN)) at = k;
    else break;
  }
  return at;
}
