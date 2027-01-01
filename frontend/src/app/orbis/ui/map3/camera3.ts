/**
 * ORBIS 3D — THE CAMERA (pure). The same camera as the flat map (`map/camera.ts`: the point one looks at and the pixels per world unit there), with a
 * turn and a tilt more. So both maps share one place, and one can change between them without going anywhere.
 *
 * World: x to the east, y to the south, h up. The tilt is measured from straight above and follows the zoom: from afar one looks down on the land, near
 * one stands among the towers. A hand may turn and tilt further; the horizon never comes into the picture, so what is in sight stays finite.
 */

import type { Box, Cam, Inset, Size } from '../map/camera';
import { clamp, FIT_MAX_S, fit, glideAt, glideMs, MAX_S, NO_INSET } from '../map/camera';

export interface Cam3 extends Cam {
  /** Radians, clockwise; 0: north is up. */
  readonly turn: number;
  /** Radians a hand has tilted the view by, on top of what the zoom gives. */
  readonly lean: number;
}
export interface Spot { readonly x: number; readonly y: number; /** Pixels per world unit there. */ readonly s: number }

/** Half of the vertical angle of view. */
export const HALF = (17.5 * Math.PI) / 180;
/** Nearest: one tower fills a good part of the picture. */
export const MAX_S3 = 6;
const TILT_FAR = 0.42, TILT_NEAR = 1.0, TILT_LEAST = 0.05, TILT_MOST = 1.12;

export const soft = (from: number, to: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };

/** From straight above, in radians. A function of the zoom alone (and the hand): nothing jumps. */
export function tiltOf(c: Cam3): number {
  const auto = TILT_FAR + (TILT_NEAR - TILT_FAR) * soft(Math.log2(3), Math.log2(90), Math.log2(120 * c.s));
  return Math.min(TILT_MOST, Math.max(TILT_LEAST, auto + c.lean));
}

/** Everything of a camera that projecting needs, computed once per picture. */
export interface Eye {
  readonly cam: Cam3;
  readonly size: Size;
  readonly focal: number;
  /** From the eye to the point looked at. */
  readonly far: number;
  readonly cosA: number; readonly sinA: number; readonly cosT: number; readonly sinT: number;
}

export function eyeOf(cam: Cam3, size: Size): Eye {
  const focal = Math.max(1, size.h) / 2 / Math.tan(HALF);
  const tilt = tiltOf(cam);
  return { cam, size, focal, far: focal / cam.s, cosA: Math.cos(cam.turn), sinA: Math.sin(cam.turn), cosT: Math.cos(tilt), sinT: Math.sin(tilt) };
}

/** Where the eye is. */
export const standAt = (e: Eye): { readonly x: number; readonly y: number; readonly h: number } =>
  ({ x: e.cam.x - e.sinA * e.sinT * e.far, y: e.cam.y + e.cosA * e.sinT * e.far, h: e.cosT * e.far });

/** A point of the world on the screen; `null` when it is behind the eye or right before it. */
export function project(e: Eye, x: number, y: number, h = 0): Spot | null {
  const dx = x - e.cam.x, dy = y - e.cam.y;
  const right = dx * e.cosA + dy * e.sinA;
  const back = dy * e.cosA - dx * e.sinA;
  const depth = e.far - back * e.sinT - h * e.cosT;
  if (depth < e.far * 0.02) return null;
  const s = e.focal / depth;
  return { x: e.size.w / 2 + right * s, y: e.size.h / 2 - (h * e.sinT - back * e.cosT) * s, s };
}

/** The ground (at height `h`) under a point of the screen. */
export function groundAt(e: Eye, sx: number, sy: number, h = 0): [number, number] {
  const u = (sx - e.size.w / 2) / e.focal;
  const v = (sy - e.size.h / 2) / e.focal;
  /* Never above the horizon: with the largest tilt the upper edge still meets the ground. */
  const down = Math.max(0.02, e.cosT + v * e.sinT);
  const t = (e.far * e.cosT - h) / down;
  const right = u * t;
  const back = e.far * e.sinT + t * (v * e.cosT - e.sinT);
  return [e.cam.x + right * e.cosA - back * e.sinA, e.cam.y + right * e.sinA + back * e.cosA];
}

/** The box around all ground in the picture. */
export function groundBox(e: Eye, pad = 0): Box {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [sx, sy] of [[-pad, -pad], [e.size.w + pad, -pad], [-pad, e.size.h + pad], [e.size.w + pad, e.size.h + pad]] as const) {
    const [x, y] = groundAt(e, sx, sy);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/* -- Moving --------------------------------------------------------------------------------------------------- */

/** As on the flat map, only nearer at the near end. */
export function clamp3(c: Cam3, world: Box, size: Size): Cam3 {
  const near = Number.isFinite(c.s) && c.s > MAX_S;
  const flat = clamp(c, world, size);
  const turn = Number.isFinite(c.turn) ? Math.atan2(Math.sin(c.turn), Math.cos(c.turn)) : 0;
  return { x: flat.x, y: flat.y, s: near ? Math.min(MAX_S3, c.s) : flat.s, turn, lean: Number.isFinite(c.lean) ? Math.min(0.7, Math.max(-0.95, c.lean)) : 0 };
}

/** Move so that the ground at `(wx, wy)` lies under the point (sx, sy) of the screen. */
export function hold(c: Cam3, size: Size, sx: number, sy: number, wx: number, wy: number, world: Box): Cam3 {
  const [gx, gy] = groundAt(eyeOf(c, size), sx, sy);
  return clamp3({ ...c, x: c.x + wx - gx, y: c.y + wy - gy }, world, size);
}

/** Zoom with the ground under (sx, sy) staying there. Near the far edge of a tilted picture the hold is damped, so that it does not fling one away. */
export function zoomAt3(c: Cam3, size: Size, sx: number, sy: number, factor: number, world: Box): Cam3 {
  const at = Math.max(size.h * 0.2, sy);
  const [wx, wy] = groundAt(eyeOf(c, size), sx, at);
  return hold(clamp3({ ...c, s: c.s * factor }, world, size), size, sx, at, wx, wy, world);
}

/** The ground follows the finger from one point to the other. */
export function dragTo(c: Cam3, size: Size, from: readonly [number, number], to: readonly [number, number], world: Box): Cam3 {
  const low = size.h * 0.12;
  const [wx, wy] = groundAt(eyeOf(c, size), from[0], Math.max(low, from[1]));
  return hold(c, size, to[0], Math.max(low, to[1]), wx, wy, world);
}

export const turnBy = (c: Cam3, turn: number, lean: number, world: Box, size: Size): Cam3 => clamp3({ ...c, turn: c.turn + turn, lean: c.lean + lean }, world, size);

/** The whole box in the free part of the picture, whatever the turn and the tilt. */
export function fit3(box: Box, size: Size, inset: Inset = NO_INSET, turn = 0, pad = 24): Cam3 {
  const free = { w: Math.max(60, size.w - inset.right), h: Math.max(60, size.h - inset.bottom) };
  let cam: Cam3 = { ...fit(box, size, inset, pad), turn, lean: 0 };
  cam = { ...cam, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  /* A few rounds: measure what the box covers on the screen, then put it into the middle at the right size. */
  for (let round = 0; round < 14; round += 1) {
    const eye = eyeOf(cam, size);
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const [x, y] of [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]] as const) {
      const p = project(eye, x, y);
      if (p === null) { x0 = -1e6; x1 = 1e6; continue; }
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    const k = Math.min((free.w - 2 * pad) / Math.max(1, x1 - x0), (free.h - 2 * pad) / Math.max(1, y1 - y0));
    const s = Math.min(FIT_MAX_S, cam.s * Math.min(4, Math.max(0.1, k)));
    const [mx, my] = groundAt(eye, (x0 + x1) / 2, (y0 + y1) / 2);
    const next: Cam3 = { ...cam, s };
    const [fx, fy] = groundAt(eyeOf(next, size), free.w / 2, free.h / 2);
    cam = { ...next, x: next.x + mx - fx, y: next.y + my - fy };
  }
  return cam;
}

/** One point in the middle of the free part of the picture. */
export function centred3(x: number, y: number, s: number, size: Size, inset: Inset, turn: number, lean: number): Cam3 {
  const cam: Cam3 = { x, y, s, turn, lean };
  const [fx, fy] = groundAt(eyeOf(cam, size), (size.w - inset.right) / 2, (size.h - inset.bottom) / 2);
  return { ...cam, x: x + x - fx, y: y + y - fy };
}

export const glideMs3 = (from: Cam3, to: Cam3, size: Size): number => glideMs(from, to, size);
/** Rule W1, with the turn going the short way. */
export function glideAt3(from: Cam3, to: Cam3, k: number): Cam3 {
  if (k >= 1) return to;
  const e = k <= 0 ? 0 : k * k * (3 - 2 * k);
  const way = Math.atan2(Math.sin(to.turn - from.turn), Math.cos(to.turn - from.turn));
  return { ...glideAt(from, to, k), turn: from.turn + way * e, lean: from.lean + (to.lean - from.lean) * e };
}
