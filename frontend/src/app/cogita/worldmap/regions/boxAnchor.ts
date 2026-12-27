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
 *   clear    2026-12-26 (the owner: "the panel should be higher. Not directly on the center, so the center is fully available to see it") —
 *            the radius on the ground (map units) that stays free round the middle of Start, a centre or a tower: its rings and signs. The
 *            box stands above the far rim of that circle (`hangOver`)
 * </code>
 */

import { ABOVE_GAP } from '../../../ui/above';

export type BoxAnchor =
  | { readonly kind: 'home'; readonly clear?: number }
  | { readonly kind: 'tower'; readonly id: string; readonly clear?: number }
  | { readonly kind: 'lab'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'walker'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'lane'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'point'; readonly x: number; readonly y: number; readonly clear?: number };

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
  return !(top < y) ? y : Math.max(top, Math.min(y, roomOver(x, w, h, width)));
}
/** The least `y` a box of `w` × `h` can hang from without leaving the picture at the top or standing between the round buttons. */
function roomOver(x: number, w: number, h: number, width: number): number {
  const left = Math.max(8, Math.min(x - w / 2, width - 8 - w)), beside = left < CORNER_W || left + w > width - CORNER_W;
  return (beside ? CORNER_H : 8) + h + ABOVE_GAP;
}

/** The ground points of the circle that stays free (an anchor's `clear`); nothing without one. */
export const clearRing = (a: BoxAnchor, x: number, y: number): readonly (readonly [number, number])[] =>
  ((a.kind === 'home' || a.kind === 'tower' || a.kind === 'point') && a.clear !== undefined && a.clear > 0 ? ringPoints(x, y, a.clear) : []);

/**
 * 2026-12-26 — THE BOX (or the invitation) CLEAR OF ITS THING: it hangs from `over` — the highest of the thing's top, of the far rim of
 * its rings and of who stands round it — as far as the picture's upper edge allows (`boxOver`). What it lacks to stand clear (px) is
 * written on it (`data-above-lacks`): MapView lets the camera glide down by so much, once, when the box opens — never further than
 * the rings' near rim (`foot`) stays in the picture (`height`), but always so far that the box is whole. From its opening until the
 * camera has made that room (`data-above-stay`) the box waits at the upper edge, whole and still under the finger, and its thing comes out
 * from under it. A thing out of the picture lacks nothing: its box goes along with it.
 */
export function hangOver(el: HTMLElement, x: number, y: number, over: number, foot: number, width: number, height: number): number {
  const w = el.offsetWidth, h = el.offsetHeight, room = roomOver(x, w, h, width);
  const seen = foot > 0 && over < height;
  const lacks = String(seen ? Math.round(Math.max(0, Math.min(room - over, height - 8 - foot), room - y)) : 0);
  if (el.dataset.aboveLacks !== lacks) el.dataset.aboveLacks = lacks;
  const at = boxOver(x, y, over, w, h, width);
  return el.dataset.aboveStay === undefined || !seen ? at : Math.max(at, room);
}
/** What the open box lacks to stand clear of its thing (0: nothing, or its thing has no rings). */
export const lacksOver = (el: HTMLElement): number => { const v = Number(el.dataset.aboveLacks ?? 0); return Number.isFinite(v) ? v : 0; };

/*
 * 2026-12-25 (the owner: "the highlighting of the path or the tower, that is one step, should be more clear … a blinking red"; W8) —
 * THE ONE NEXT STEP ON THE GROUND: a ring at a foot (a tower, the house). 2026-12-27 (the owner: "when I select the path, itself should be
 * shown … red blinking. So not only the tower") — a step along a path: the path from end to end, and the ring at the tower it leads to (the
 * ways on the grass themselves stay as they are). The element is MapView's (an <svg> over the picture, blinking by CSS); the picture that is shown writes the projected outline into its
 * <path>s after every drawn frame — at rest it draws nothing, so the blink costs no frame of the map.
 * `x, y, r`: a circle on the ground (map units); `points`: the path (x, y, …, map units), clear of the circles at its ends (`tracePath`).
 */
export type TraceTarget =
  | { readonly kind: 'ring'; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: 'path'; readonly id: string; readonly points: readonly number[]; readonly x: number; readonly y: number; readonly r: number };

export interface MapTrace {
  readonly target: TraceTarget;
  readonly el: { readonly current: HTMLElement | null };
}

export const traceKey = (tr: MapTrace | null | undefined): string =>
  (tr == null ? '' : `${tr.target.kind === 'path' ? `path:${tr.target.id}:${tr.target.points.length}:${Math.round(tr.target.points[0] ?? 0)}|` : ''}ring:${Math.round(tr.target.x)},${Math.round(tr.target.y)},${Math.round(tr.target.r)}`);

/** How many points a ring is drawn with. */
export const TRACE_RING_STEPS = 28;

/** The ring's ground points (map units), closed. */
export function ringPoints(x: number, y: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= TRACE_RING_STEPS; i += 1) { const a = (i / TRACE_RING_STEPS) * Math.PI * 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return out;
}

/** A path's outline has a point about this often (map units): its bends stay, a long one costs no more than it must. */
const TRACE_STEP = 9;
/** A path as the trace draws it: without what lies inside the circles at its ends (the ring, the towers' feet), thinned. */
export function tracePath(line: readonly number[], ends: readonly { readonly x: number; readonly y: number; readonly r: number }[]): number[] {
  const out: number[] = [];
  let held: readonly [number, number] | null = null;
  for (let i = 0; i + 1 < line.length; i += 2) {
    const x = line[i]!, y = line[i + 1]!;
    if (ends.some((e) => Math.hypot(x - e.x, y - e.y) < e.r)) { if (out.length > 0) break; continue; }
    const n = out.length;
    if (n > 0 && Math.hypot(x - out[n - 2]!, y - out[n - 1]!) < TRACE_STEP) { held = [x, y]; continue; }
    out.push(x, y); held = null;
  }
  if (held !== null && out.length > 0) out.push(held[0], held[1]);
  return out.length >= 4 ? out : [];
}

/** The ground points of a target, piece by piece (`null`: the line ends here, the next piece begins). */
export function tracePoints(a: TraceTarget): readonly (readonly [number, number] | null)[] {
  const ring = ringPoints(a.x, a.y, a.r);
  if (a.kind === 'ring') return ring;
  const out: ([number, number] | null)[] = [];
  for (let i = 0; i + 1 < a.points.length; i += 2) out.push([a.points[i]!, a.points[i + 1]!]);
  return [...out, null, ...ring];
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
