/**
 * ORBIS MAP — THE CAMERA (pure): a flat map, the world point in the middle of the picture and the pixels per world unit.
 * Screen = (world − middle) · s + half of the picture.
 */

export interface Cam { readonly x: number; readonly y: number; readonly s: number }
export interface Size { readonly w: number; readonly h: number }
export interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
/** Pixels of the picture something lies over (a panel); the middle of what is left counts as the middle. */
export interface Inset { readonly right: number; readonly bottom: number }

export const NO_INSET: Inset = { right: 0, bottom: 0 };
/** Nearest: two neighbouring towers (120 units) stand this far apart, about 200 px. */
export const MAX_S = 1.7;
/** A small world is not blown up beyond this when it is first shown. */
export const FIT_MAX_S = 1;

export const toScreen = (c: Cam, size: Size, x: number, y: number): [number, number] => [(x - c.x) * c.s + size.w / 2, (y - c.y) * c.s + size.h / 2];
export const toWorld = (c: Cam, size: Size, sx: number, sy: number): [number, number] => [(sx - size.w / 2) / c.s + c.x, (sy - size.h / 2) / c.s + c.y];
export const viewBox = (c: Cam, size: Size, pad = 0): Box => {
  const [x0, y0] = toWorld(c, size, -pad, -pad);
  const [x1, y1] = toWorld(c, size, size.w + pad, size.h + pad);
  return { x0, y0, x1, y1 };
};

/** The whole box in the free part of the picture. */
export function fit(box: Box, size: Size, inset: Inset = NO_INSET, pad = 16): Cam {
  const w = Math.max(40, size.w - inset.right - 2 * pad);
  const h = Math.max(40, size.h - inset.bottom - 2 * pad);
  const s = Math.min(FIT_MAX_S, w / Math.max(1, box.x1 - box.x0), h / Math.max(1, box.y1 - box.y0));
  return { x: (box.x0 + box.x1) / 2 + inset.right / 2 / s, y: (box.y0 + box.y1) / 2 + inset.bottom / 2 / s, s };
}

export const minS = (world: Box, size: Size): number => Math.min(FIT_MAX_S, fit(world, size).s) * 0.75;

/** Never further out than a little more than the whole world, never nearer than `MAX_S`, the middle always above the world. */
export function clamp(c: Cam, world: Box, size: Size): Cam {
  const low = minS(world, size);
  const s = Number.isFinite(c.s) ? Math.min(MAX_S, Math.max(low, c.s)) : low;
  const within = (v: number, a: number, b: number): number => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : (a + b) / 2);
  /* With a panel beside it the middle of the map may lie a panel further on. */
  return { x: within(c.x, world.x0, world.x1 + size.w / 2 / s), y: within(c.y, world.y0, world.y1 + size.h / 2 / s), s };
}

/** Zoom so that the world point under (sx, sy) stays there. */
export function zoomAt(c: Cam, size: Size, sx: number, sy: number, factor: number, world: Box): Cam {
  const [wx, wy] = toWorld(c, size, sx, sy);
  const s = clamp({ ...c, s: c.s * factor }, world, size).s;
  return clamp({ x: wx - (sx - size.w / 2) / s, y: wy - (sy - size.h / 2) / s, s }, world, size);
}

export const panBy = (c: Cam, dx: number, dy: number, world: Box, size: Size): Cam => clamp({ x: c.x - dx / c.s, y: c.y - dy / c.s, s: c.s }, world, size);

/** The camera that shows the point (x, y) in the middle of the free part at this zoom. */
export const centred = (x: number, y: number, s: number, inset: Inset = NO_INSET): Cam => ({ x: x + inset.right / 2 / s, y: y + inset.bottom / 2 / s, s });

/* -- The glide of rule W1 ("one goes to a thing"): 700 ms nearby, at most 900, slow at both ends ----------- */

export function glideMs(from: Cam, to: Cam, size: Size): number {
  const far = (Math.hypot(to.x - from.x, to.y - from.y) * Math.min(from.s, to.s)) / Math.max(1, Math.max(size.w, size.h));
  const deep = Math.abs(Math.log2(to.s / from.s));
  return Math.round(Math.min(900, 700 + 200 * Math.min(1, far + deep / 6)));
}
/** `k` from 0 to 1. The zoom goes by factors, and what is aimed at does not fly out of the picture on the way. */
export function glideAt(from: Cam, to: Cam, k: number): Cam {
  if (k >= 1) return to;
  const e = k <= 0 ? 0 : k * k * (3 - 2 * k);
  const s = from.s * (to.s / from.s) ** e;
  /* The middle moves in step with the visible width, so the way looks straight on the screen. */
  const t = Math.abs(1 / to.s - 1 / from.s) < 1e-9 ? e : (1 / s - 1 / from.s) / (1 / to.s - 1 / from.s);
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, s };
}
