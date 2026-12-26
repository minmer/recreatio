/**
 * 2026-12-24 (order "information above the thing", §3) — WHAT A BOX HANGS ABOVE. MapView says which thing its one open box is about;
 * the picture that is shown (the 3D map every frame, the simple map after every draw) finds that thing's top on the screen and hangs the
 * box there with `ui/above.ts` — never clamped: the box leaves the picture with its thing.
 * <code>
 *   home     Start (the box of the whole world)
 *   tower    the top of a tower
 *   lab      the roof of a laboratory
 *   walker   the head of a person who tells a story (3D: while walking); the simple map: above her sign (lock or bubble), else the
 *            story's place `x, y`
 *   lane     the middle of a path (a lane section); `x, y` when the picture has no such lane
 *   point    a ground point (map units): a region's centre (its hub), a story's or a lesson's sign, a route's middle
 * </code>
 */

import { ABOVE_GAP } from '../../../ui/above';

export type BoxAnchor =
  | { readonly kind: 'home' }
  | { readonly kind: 'tower'; readonly id: string }
  | { readonly kind: 'lab'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'walker'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'lane'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'point'; readonly x: number; readonly y: number };

/** The open box and its anchor (the element is MapView's; the picture only moves it). */
export interface MapBoxAt {
  readonly anchor: BoxAnchor;
  readonly el: { readonly current: HTMLElement | null };
}

/** The anchor as a stable key (a new anchor → the pictures place the box at once). */
export const anchorKey = (a: BoxAnchor | null): string => (a === null ? '' : a.kind === 'home' ? 'home' : a.kind === 'point' ? `p:${Math.round(a.x)},${Math.round(a.y)}` : `${a.kind}:${a.id}`);

/** The anchor in the box's offset parent: the picture's point (its own px) shifted by where the picture stands in that parent. */
export function inParent(el: HTMLElement, picture: HTMLElement, x: number, y: number, scale = 1): { readonly x: number; readonly y: number } {
  const parent = el.offsetParent ?? el.parentElement;
  if (parent === null) return { x: x * scale, y: y * scale };
  const a = picture.getBoundingClientRect(), b = parent.getBoundingClientRect();
  return { x: a.left - b.left + x * scale, y: a.top - b.top + y * scale };
}

/**
 * 2026-12-26 — THE BOX OVER WHO STANDS ROUND ITS THING (the guardians gathered at a chosen centre): it hangs from `top` (their dots) instead of
 * from the thing's own `y` — but it never climbs out of the picture for them, nor, on a narrow one, between the round buttons in the
 * picture's upper corners: then it hangs just under the edge or the buttons (or stays where it was, if that is higher) and covers whom it must. `w`, `h`: the box; `width`: the picture (px).
 */
const CORNER_W = 66, CORNER_H = 62;
export function boxOver(x: number, y: number, top: number, w: number, h: number, width: number): number {
  if (!(top < y)) return y;
  const left = Math.max(8, Math.min(x - w / 2, width - 8 - w)), beside = left < CORNER_W || left + w > width - CORNER_W;
  return Math.max(top, Math.min(y, (beside ? CORNER_H : 8) + h + ABOVE_GAP));
}

/*
 * 2026-12-25 (the owner: "the highlighting of the path or the tower, that is one step, should be more clear … a blinking red"; W8) —
 * THE ONE NEXT STEP, TRACED ON THE GROUND: a path section (its line along the ground) or a ring at a foot (a tower, the house). The
 * element is MapView's (an <svg> over the picture, blinking by CSS); the picture that is shown writes the projected outline into its
 * <path>s after every drawn frame — at rest it draws nothing, so the blink costs no frame of the map.
 * <code>
 *   lane   a path section by its id; `ends` (map units) when the picture has no such lane: a straight line between its two ends
 *   ring   a circle on the ground round `x, y` of radius `r` (map units)
 * </code>
 */
export type TraceTarget =
  | { readonly kind: 'lane'; readonly id: string; readonly ends: readonly [number, number, number, number] }
  | { readonly kind: 'ring'; readonly x: number; readonly y: number; readonly r: number };

export interface MapTrace {
  readonly target: TraceTarget;
  readonly el: { readonly current: HTMLElement | null };
}

export const traceKey = (tr: MapTrace | null | undefined): string =>
  (tr == null ? '' : tr.target.kind === 'lane' ? `lane:${tr.target.id}` : `ring:${Math.round(tr.target.x)},${Math.round(tr.target.y)},${Math.round(tr.target.r)}`);

/** How many points a ring is drawn with. */
export const TRACE_RING_STEPS = 28;

/** The ring's ground points (map units), closed. */
export function ringPoints(x: number, y: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= TRACE_RING_STEPS; i += 1) { const a = (i / TRACE_RING_STEPS) * Math.PI * 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return out;
}

/**
 * Writes the outline into every <path> of the trace's element: `pts` in the picture's own px (null: behind the camera — the line
 * breaks there). Nothing on screen: the element says so (`data-rg-blink-shown=""`).
 */
export function writeTrace(el: HTMLElement, picture: HTMLElement, pts: readonly ({ readonly x: number; readonly y: number } | null)[], scale = 1): void {
  /* in the element itself (its <svg> fills it) */
  const pr = picture.getBoundingClientRect(), er = el.getBoundingClientRect();
  const o = { x: pr.left - er.left, y: pr.top - er.top };
  const parts: string[] = [];
  let pen = false, n = 0;
  for (const q of pts) {
    if (q === null) { pen = false; continue; }
    parts.push(`${pen ? 'L' : 'M'}${(o.x + q.x * scale).toFixed(1)} ${(o.y + q.y * scale).toFixed(1)}`);
    pen = true; n += 1;
  }
  const d = n >= 2 ? parts.join('') : '';
  for (const pe of el.querySelectorAll('path')) { if (pe.getAttribute('d') !== d) pe.setAttribute('d', d); }
  el.dataset.rgBlinkShown = d === '' ? '' : '1';
}
