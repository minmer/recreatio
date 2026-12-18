/**
 * 2026-12-18 — THE CAMERA OF A SCENE (pure): a step says where to look (`focus`: one element or several) and how close
 * (`zoom`); the drawing flies there — the SVG's viewBox eased from where it is to where it goes (Prezi-like), cut with
 * reduced motion. In a presentation the camera follows the scroll position between two steps.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Smooth start and end (cubic in-out). */
export function ease(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
}

export function lerpBox(a: Box, b: Box, t: number): Box {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t };
}

/**
 * WHERE THE CAMERA LOOKS: the whole drawing (`all`) at zoom 1; one element — centred, `zoom` times closer; several — their
 * common box with air around it. The box keeps the drawing's aspect (nothing is stretched) and stays inside the drawing
 * (no empty border) — it never zooms out beyond the whole drawing.
 */
export function focusBox(targets: readonly Box[], all: Box, zoom: number): Box {
  if (targets.length === 0) return all;
  const x0 = Math.min(...targets.map((t) => t.x));
  const y0 = Math.min(...targets.map((t) => t.y));
  const x1 = Math.max(...targets.map((t) => t.x + t.w));
  const y1 = Math.max(...targets.map((t) => t.y + t.h));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const aspect = all.w / all.h;
  let w = all.w / Math.max(1, zoom);
  /* the targets with air must fit */
  const needW = Math.max((x1 - x0) * 1.3, ((y1 - y0) * 1.3) * aspect);
  if (targets.length > 1 || needW > w) w = Math.max(w, needW);
  w = Math.min(all.w, w);
  const h = w / aspect;
  const x = Math.max(all.x, Math.min(all.x + all.w - w, cx - w / 2));
  const y = Math.max(all.y, Math.min(all.y + all.h - h, cy - h / 2));
  return { x, y, w, h };
}

export const sameBox = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.w - b.w) < 0.01 && Math.abs(a.h - b.h) < 0.01;

/** How long a flight takes (ms): longer for a longer way, between 450 and 1100 ms. */
export function flightMs(a: Box, b: Box): number {
  const d = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) / Math.max(a.w, b.w);
  const z = Math.abs(Math.log(a.w / b.w));
  return Math.round(Math.max(450, Math.min(1100, 450 + 380 * d + 260 * z)));
}

/**
 * THE LAST CAMERA OF A SCENE (by a key of its elements): a show step of a flow that shows the same graphic again starts
 * where the previous slide looked and flies on — the drawing is new, the camera is not.
 */
const memory = new Map<string, { box: Box; at: number }>();

export function rememberCamera(key: string, box: Box): void {
  memory.set(key, { box, at: Date.now() });
  if (memory.size > 20) memory.delete(memory.keys().next().value as string);
}

export function lastCamera(key: string, within = 15000): Box | null {
  const m = memory.get(key);
  return m === undefined || Date.now() - m.at > within ? null : m.box;
}
