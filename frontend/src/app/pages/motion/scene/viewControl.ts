/**
 * THE VIEW OF A DRAWING (2026-12-27, pure) — zoom, pan and pinch as sums over boxes, taken out of `LiveDrawing.tsx` so that every surface
 * of the engine (the live drawing, the scheme) handles them alike. `all`: what may be seen at most; the view keeps its shape.
 */

import type { Box } from './camera';

/** A view held inside `all`, at most `max` times closer. */
export function clampBox(all: Box, b: Box, max: number): Box {
  const w = Math.max(all.w / max, Math.min(all.w, b.w));
  const h = w * (all.h / all.w);
  return { x: Math.max(all.x, Math.min(all.x + all.w - w, b.x)), y: Math.max(all.y, Math.min(all.y + all.h - h, b.y)), w, h };
}

/** `factor` times closer around a point of the drawing: what is there stays there. */
export function zoomBox(all: Box, view: Box, factor: number, p: readonly [number, number], max: number): Box {
  const w = view.w / factor;
  const k = w / view.w;
  return clampBox(all, { x: p[0] - (p[0] - view.x) * k, y: p[1] - (p[1] - view.y) * k, w, h: view.h * k }, max);
}

/** Moved by so much of the screen, at `scale` px per unit. */
export const panBox = (all: Box, view: Box, dx: number, dy: number, scale: number, max: number): Box => clampBox(all, { ...view, x: view.x - dx / scale, y: view.y - dy / scale }, max);

/** How a stage of `w` × `h` px maps a view: px per unit, and the empty edge at the left and on top. */
export function mapBox(view: Box, w: number, h: number, top = false): { readonly s: number; readonly ox: number; readonly oy: number } {
  const s = Math.min(w / view.w, h / view.h) || 1;
  return { s, ox: (w - view.w * s) / 2, oy: top ? 0 : (h - view.h * s) / 2 };
}

/** Two fingers: the point `p` that lay between them when they came down stays between them (`mid`, px in the stage). */
export function pinchBox(all: Box, start: Box, k: number, p: readonly [number, number], mid: readonly [number, number], stage: { readonly w: number; readonly h: number }, max: number, top = false): Box {
  const w = Math.max(all.w / max, Math.min(all.w, start.w / k));
  const m = mapBox(start, stage.w, stage.h, top);
  const s = m.s * (start.w / w);
  return clampBox(all, { x: p[0] - (mid[0] - m.ox) / s, y: p[1] - (mid[1] - m.oy) / s, w, h: w * (all.h / all.w) }, max);
}
