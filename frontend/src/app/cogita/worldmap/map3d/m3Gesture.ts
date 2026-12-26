/**
 * 2026-12-18 (r8, Part 3) — THE 3D MAP'S GESTURES as pure functions (Map3D calls them; the check tests their directions). One rule
 * for mouse and touch, the same as the app's other landscape:
 * <code>
 *   tilt      drag DOWN = look more from above (tilt up), drag UP = more from the side, towards the horizon — mouse orbit (right button /
 *             Ctrl / Shift) and two fingers moving up or down together
 *   turn      mouse: drag RIGHT = the ground at the near side (the bottom of the picture) moves right, as if grabbing a turntable at
 *             its near rim; two fingers: the map turns WITH the fingers (a clockwise twist turns the picture clockwise)
 *   pivot     the ground point looked at: under the cursor at the press (mouse), under the fingers' midpoint (touch) — it keeps its
 *             place on the screen while turning and tilting (`orbitAbout`), and while pinching (`zoomAbout`)
 *   two       2026-12-26 (the owner: "the double touch should give rotation and tilting at once") — ONE gesture with every movement at
 *             the same time, none chosen beforehand: the fingers' twist turns, their COMMON way up or down tilts (UP = towards the
 *             horizon, DOWN = back to top-down, as Google Maps), their distance zooms, their way sideways moves the ground along. Each
 *             of turn, tilt and pinch has a small dead zone, taken off its movement, so a pure one stays pure and nothing jumps. The
 *             common way is the smaller of the two when both fingers go the same way: one finger alone, a pinch or a twist about the
 *             middle never tilts.
 * </code>
 */

import { orbitAbout, panTo, zoomAbout, type Cam3, type CamLimits, type Vec3, type Viewport } from './m3Camera';

/** Radians per CSS px of a mouse orbit drag (turn, tilt) and of a two-finger tilt. */
export const ORBIT_YAW = 0.006;
export const ORBIT_TILT = 0.004;
/** px one of the two fingers moves before anything happens (two resting fingers shake). */
export const TWO_START = 6;
/** Dead zones: px of the common way before it tilts, px of the arc before it turns, px of the distance before it zooms. */
export const TWO_DEAD = { tilt: 8, turn: 6, pinch: 10 } as const;

export interface Finger { readonly x: number; readonly y: number }

/** Mouse orbit from the camera at the press, about the pivot P (x, y, height), after a drag of (dx, dy) px. */
export const mouseOrbit = (start: Cam3, P: Vec3, dx: number, dy: number): Cam3 => orbitAbout(start, P, dx * ORBIT_YAW, dy * ORBIT_TILT);

/** Whether the two fingers have begun to move (from where they started, a0 and b0, to now). */
export const twoStarted = (a0: Finger, b0: Finger, a1: Finger, b1: Finger): boolean =>
  Math.max(Math.hypot(a1.x - a0.x, a1.y - a0.y), Math.hypot(b1.x - b0.x, b1.y - b0.y)) >= TWO_START;

/** `v` without its dead zone (0 inside it, then from 0 on: nothing jumps). */
const past = (v: number, dead: number): number => (Math.abs(v) <= dead ? 0 : v - Math.sign(v) * dead);
/** The way both fingers went together up or down (px): the smaller of the two, 0 when they went apart. */
const common = (ya: number, yb: number): number => (Math.sign(ya) !== Math.sign(yb) ? 0 : Math.sign(ya) * Math.min(Math.abs(ya), Math.abs(yb)));

const angle = (a: Finger, b: Finger): number => Math.atan2(b.y - a.y, b.x - a.x);
const wrapPi = (v: number): number => { let a = v % (2 * Math.PI); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };

/**
 * Two fingers: from the camera at the start (fingers at a0, b0; P the ground point under their midpoint then) to the fingers now: turn
 * and tilt about P, pinch towards P, then P follows the midpoint (its way up or down only as far as it was not the tilt).
 */
export function twoFinger(start: Cam3, vp: Viewport, span: number, L: CamLimits, P: Vec3, a0: Finger, b0: Finger, a1: Finger, b1: Finger): Cam3 {
  const d0 = Math.max(1, Math.hypot(b0.x - a0.x, b0.y - a0.y)), d1 = Math.max(1, Math.hypot(b1.x - a1.x, b1.y - a1.y));
  const both = common(a1.y - a0.y, b1.y - b0.y), up = past(both, TWO_DEAD.tilt);
  const arc = d0 / 2, turn = past(wrapPi(angle(a1, b1) - angle(a0, b0)) * arc, TWO_DEAD.turn) / arc;
  /* Screen angles grow clockwise (y down): a clockwise twist turns the view anticlockwise, so the picture turns with the fingers. */
  let c = orbitAbout(start, P, -turn, up * ORBIT_TILT);
  c = zoomAbout(c, L, P, Math.max(1, d0 + past(d1 - d0, TWO_DEAD.pinch)) / d0);
  return panTo(c, vp, span, P, (a1.x + b1.x) / 2, (a1.y + b1.y) / 2 - both);
}
