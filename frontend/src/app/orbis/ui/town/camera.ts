/**
 * ORBIS TOWN — THE EYE (pure). From afar it looks straight down on a flat map; where a city fills the picture the land rises and the eye sinks until it looks
 * along the lanes (`rise`). Turned by hand, and tilted a little where there is something to look along. Ground: x east, y north, z up.
 */

export interface TownCam { readonly x: number; readonly y: number; readonly dist: number; readonly turn: number; readonly lean: number }
export interface Size { readonly w: number; readonly h: number }
export interface Eye {
  readonly cam: TownCam; readonly size: Size;
  readonly ex: number; readonly ey: number; readonly ez: number;
  /** Forward, right, up. */
  readonly f: readonly [number, number, number]; readonly r: readonly [number, number, number]; readonly u: readonly [number, number, number];
  /** Pixels per unit at a distance of 1. */
  readonly k: number; readonly pitch: number;
  /** 0: a flat map, 1: the town as it stands. All heights count only by so much. */
  readonly rise: number;
}
export const FOV = 0.6, NEAREST = 75;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smooth = (t: number): number => t * t * (3 - 2 * t);

const scaleOf = (size: Size): number => size.h / 2 / Math.tan(FOV / 2);
/** By pixels for a unit, so that it is the same on a phone: a house of 24 units is 20 pixels wide when it begins to rise, and 30 when it stands. */
export const FLAT = 0.85, TALL = 1.25;
export const riseAt = (dist: number, size: Size): number => smooth(clamp(Math.log(scaleOf(size) / dist / FLAT) / Math.log(TALL / FLAT), 0, 1));
export const pitchAt = (dist: number, lean: number, rise: number): number => Math.PI / 2 + (clamp(0.4 + 0.52 * smooth(clamp(Math.log(dist / 110) / Math.log(12), 0, 1)) + lean, 0.16, 1.4) - Math.PI / 2) * rise;

export function eyeOf(cam: TownCam, size: Size, ground: (x: number, y: number) => number): Eye {
  const rise = riseAt(cam.dist, size), pitch = pitchAt(cam.dist, cam.lean, rise), z = (Math.max(0, ground(cam.x, cam.y)) + Math.min(16, cam.dist * 0.05)) * rise, c = Math.cos(pitch), s = Math.sin(pitch), a = Math.sin(cam.turn), b = Math.cos(cam.turn);
  let ez = z + s * cam.dist;
  const ex = cam.x - a * c * cam.dist, ey = cam.y - b * c * cam.dist;
  ez = Math.max(ez, ground(ex, ey) * rise + 14);
  const dx = cam.x - ex, dy = cam.y - ey, dz = z - ez, l = Math.hypot(dx, dy, dz), f = [dx / l, dy / l, dz / l] as const, r = [b, -a, 0] as const;
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const;
  return { cam, size, ex, ey, ez, f, r, u, k: scaleOf(size), pitch, rise };
}
/** Where a point stands on the screen and how far away; `null`: behind the eye. */
export function project(e: Eye, x: number, y: number, z: number): { readonly x: number; readonly y: number; readonly far: number } | null {
  const dx = x - e.ex, dy = y - e.ey, dz = z * e.rise - e.ez, far = dx * e.f[0] + dy * e.f[1] + dz * e.f[2];
  if (far < 2) return null;
  return { x: e.size.w / 2 + ((dx * e.r[0] + dy * e.r[1]) / far) * e.k, y: e.size.h / 2 - ((dx * e.u[0] + dy * e.u[1] + dz * e.u[2]) / far) * e.k, far };
}
export function rayOf(e: Eye, sx: number, sy: number): readonly [number, number, number] {
  const a = (sx - e.size.w / 2) / e.k, b = (e.size.h / 2 - sy) / e.k, x = e.f[0] + e.r[0] * a + e.u[0] * b, y = e.f[1] + e.r[1] * a + e.u[1] * b, z = e.f[2] + e.u[2] * b, l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
/** The ground under a point of the screen, seen as level at the height one looks at. */
export function groundAt(e: Eye, sx: number, sy: number, level: number): readonly [number, number] {
  const [x, y, z] = rayOf(e, sx, sy), t = Math.min(e.cam.dist * 4, z < -0.02 ? (level * e.rise - e.ez) / z : e.cam.dist * 4);
  return [e.ex + x * t, e.ey + y * t];
}
export interface Bounds { readonly x: number; readonly y: number; readonly r: number }
export const farthest = (b: Bounds, size: Size): number => (b.r + 260) / Math.tan(FOV / 2) / Math.min(1, (size.w / Math.max(1, size.h)) * 1.05);
/** From how far a circle on the ground fills the picture. */
export const roundAt = (r: number, size: Size, narrow: number): number => { const near = (r * 2.6) / narrow; return riseAt(near, size) > 0.5 ? near : (r * 3.4) / narrow; };
export function clampCam(c: TownCam, b: Bounds, size: Size): TownCam {
  const l = Math.hypot(c.x - b.x, c.y - b.y), m = b.r + 120, k = l > m ? m / l : 1;
  return { x: b.x + (c.x - b.x) * k, y: b.y + (c.y - b.y) * k, dist: clamp(c.dist, NEAREST, farthest(b, size)), turn: c.turn, lean: clamp(c.lean, -0.35, 0.45) };
}
/** From one place to the other as on rails: rule W1. */
export function glideAt(a: TownCam, b: TownCam, t: number): TownCam {
  const k = smooth(t), turn = Math.atan2(Math.sin(b.turn - a.turn), Math.cos(b.turn - a.turn));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dist: a.dist * (b.dist / a.dist) ** k, turn: a.turn + turn * k, lean: a.lean + (b.lean - a.lean) * k };
}
