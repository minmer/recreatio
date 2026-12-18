/**
 * 2026-12-18 (r8, Part 1) — THE CAMERA FITS THE FREE PART OF THE STAGE. The map's controls float on the stage (a top bar, a bottom
 * sheet or a card at the right edge); the focused region or tower must never lie under them. `Inset` is how far each edge is covered
 * (CSS px of the stage); `fitCamIn` is `fitCam` for the free rectangle: the box is scaled to fit it and its middle lands on the
 * middle of the free part, not of the whole picture. Pure — Map3D calls it from `flyTo`, the 2D map has `wmCamera.fitViewIn`.
 */

import { AIM_H, FOV, fitCam, groundUnder, matricesOf, projectGround, DIST_MIN, type Cam3, type Viewport } from './m3Camera';
import type { Box } from './m3Types';

export interface Inset { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }
export const NO_INSET: Inset = { top: 0, right: 0, bottom: 0, left: 0 };
/** A mutable holder the stage writes and the renderers read (no render needed for a flight to use the newest inset). */
export interface InsetRef { current: Inset }

const DEG = Math.PI / 180;

/** The free rectangle of a viewport under an inset (never smaller than 40 px a side). */
export function freeRect(vp: Viewport, inset: Inset): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const w = Math.max(40, vp.w - inset.left - inset.right), h = Math.max(40, vp.h - inset.top - inset.bottom);
  return { x: inset.left, y: inset.top, w, h };
}

/** The same inset on both sides sums to nothing: no need for the iteration. */
const none = (i: Inset): boolean => i.top <= 0.5 && i.right <= 0.5 && i.bottom <= 0.5 && i.left <= 0.5;

/** `fitCam` for the free rectangle: as large as fits it, centred on it. */
export function fitCamIn(box: Box, vp: Viewport, inset: Inset, yaw: number, tilt: number, up = 40, pad = 16): Cam3 {
  if (none(inset)) return fitCam(box, vp, yaw, tilt, up, pad);
  const free = freeRect(vp, inset);
  const fx = free.x + free.w / 2, fy = free.y + free.h / 2;
  const span = Math.max(box[2] - box[0], box[3] - box[1], 1);
  let c: Cam3 = { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, dist: span / (2 * Math.tan((FOV * DEG) / 2)) + up, yaw, tilt };
  const corners: [number, number, number][] = [];
  for (const x of [box[0], box[2]]) for (const y of [box[1], box[3]]) for (const h of [AIM_H, AIM_H + up]) corners.push([x, y, h]);
  for (let round = 0; round < 7; round += 1) {
    const m = matricesOf(c, vp, span);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y, h] of corners) { const p = projectGround(m, vp, x, y, h); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const k = Math.max((x1 - x0) / Math.max(1, free.w - 2 * pad), (y1 - y0) / Math.max(1, free.h - 2 * pad));
    /* Recentre: the ground under the middle of the projected box moves under the middle of the FREE part. */
    const g0 = groundUnder(m, vp, (x0 + x1) / 2, (y0 + y1) / 2), g1 = groundUnder(m, vp, fx, fy);
    const dx = g0 === null || g1 === null ? 0 : g0[0] - g1[0], dy = g0 === null || g1 === null ? 0 : g0[1] - g1[1];
    c = { ...c, x: c.x + dx, y: c.y + dy, dist: Math.max(DIST_MIN * 0.5, c.dist * (0.15 + 0.85 * k)) };
  }
  return c;
}
