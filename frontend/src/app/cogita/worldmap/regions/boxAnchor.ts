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
