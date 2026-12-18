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
 *   two       decided once the fingers have moved 8 px: both moving up or down together (mostly vertical, the distance and the angle
 *             between them nearly kept) = tilt only; anything else = turn + pinch + pan together (no tilt)
 * </code>
 */

import { orbitAbout, panTo, zoomAbout, type Cam3, type CamLimits, type Vec3, type Viewport } from './m3Camera';

/** Radians per CSS px of a mouse orbit drag (turn, tilt) and of a two-finger tilt. */
export const ORBIT_YAW = 0.006;
export const ORBIT_TILT = 0.004;
/** px the fingers move before the two-finger gesture is decided. */
export const TWO_DECIDE = 8;

export interface Finger { readonly x: number; readonly y: number }
export type TwoMode = 'tilt' | 'free';

/** Mouse orbit from the camera at the press, about the pivot P (x, y, height), after a drag of (dx, dy) px. */
export const mouseOrbit = (start: Cam3, P: Vec3, dx: number, dy: number): Cam3 => orbitAbout(start, P, dx * ORBIT_YAW, dy * ORBIT_TILT);

/** The two-finger gesture's kind from where the fingers started (a0, b0) and are now (a1, b1); null: not decided yet. */
export function twoModeOf(a0: Finger, b0: Finger, a1: Finger, b1: Finger): TwoMode | null {
  const da = Math.hypot(a1.x - a0.x, a1.y - a0.y), db = Math.hypot(b1.x - b0.x, b1.y - b0.y);
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y), d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  const turn = Math.abs(angle(a1, b1) - angle(a0, b0)) * Math.max(1, d0) / 2;
  if (Math.max(da, db, Math.abs(d1 - d0), turn) < TWO_DECIDE) return null;
  const ya = a1.y - a0.y, yb = b1.y - b0.y, xa = a1.x - a0.x, xb = b1.x - b0.x;
  const together = Math.sign(ya) === Math.sign(yb) && Math.abs(ya) > 1.6 * Math.abs(xa) && Math.abs(yb) > 1.6 * Math.abs(xb);
  const kept = Math.abs(d1 - d0) < 0.35 * Math.min(Math.abs(ya), Math.abs(yb)) + 2 && turn < 0.5 * Math.min(Math.abs(ya), Math.abs(yb)) + 2;
  return together && kept ? 'tilt' : 'free';
}

const angle = (a: Finger, b: Finger): number => Math.atan2(b.y - a.y, b.x - a.x);
const wrapPi = (v: number): number => { let a = v % (2 * Math.PI); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };

/**
 * Two fingers: from the camera at the start (fingers at a0, b0; P the ground point under their midpoint then) to the fingers now.
 * tilt: the mean vertical move tilts about P. free: turn with the fingers about P, pinch towards P, then P follows the midpoint.
 */
export function twoFinger(start: Cam3, vp: Viewport, span: number, L: CamLimits, P: Vec3, mode: TwoMode, a0: Finger, b0: Finger, a1: Finger, b1: Finger): Cam3 {
  if (mode === 'tilt') return orbitAbout(start, P, 0, ((a1.y - a0.y + b1.y - b0.y) / 2) * ORBIT_TILT);
  const d0 = Math.max(1, Math.hypot(b0.x - a0.x, b0.y - a0.y)), d1 = Math.max(1, Math.hypot(b1.x - a1.x, b1.y - a1.y));
  /* Screen angles grow clockwise (y down): a clockwise twist turns the view anticlockwise, so the picture turns with the fingers. */
  let c = orbitAbout(start, P, -wrapPi(angle(a1, b1) - angle(a0, b0)), 0);
  c = zoomAbout(c, L, P, d1 / d0);
  return panTo(c, vp, span, P, (a1.x + b1.x) / 2, (a1.y + b1.y) / 2);
}
