/**
 * Feedback 2026-12-19 (phone, point 9) — STORY WALKERS: one small person per story (four spheres like the tower walkers, a little
 * taller, in the story's colour) walks slowly to and fro along the story's way between the towers it refers to. Pure (the renderer
 * draws, Map3D picks, the check tests the same positions):
 * <code>
 *   walkersOf(routes, isTower, box, tier)   the stories' ways from their first tower to their last (the harbour or sign they start
 *                                  from left out; hub to hub between regions as the route runs) at every level and whatever is chosen
 *                                  (owner 2026-12-20), the most towers inside the view's box first, at most WALKER_MAX[tier]
 *   walkerAt(w, now, motion)       where it is: ping-pong along its points at WALKER_SPEED units/s (each walker its own phase); with
 *                                  reduced motion it stands at its first tower (step −1: standing)
 * </code>
 */

import type { Box, M3Motion, M3Tier, Rgb } from './m3Types';

export interface M3Walker {
  readonly key: string;
  /** The story's id (what a tap opens). */
  readonly id: string;
  readonly colour: Rgb;
  /** World points x, y, … through the story's towers in order. */
  readonly points: readonly number[];
}

/** World units per second (a tower spacing of ~120 in about 17 s). */
export const WALKER_SPEED = 7;
/*
  Owner 2026-12-20 ("clearly bigger, an arrow when one is near, easier to click"): a story walker is at least WALKER_H high in the
  world and never smaller than WALKER_PX on the screen (from afar it grows in the world, at most WALKER_H_MAX: no giants over the
  island). It goes BESIDE its way (WALKER_SIDE > a tower's radius), so it passes the towers instead of walking through them.
*/
export const WALKER_H = 26, WALKER_H_MAX = 140;
export const WALKER_PX: Readonly<Record<M3Tier, number>> = { phone: 44, desktop: 38 };
/** A walker's height (world units) where one screen pixel is `unitsPerPx` world units. */
export const walkerHeight = (unitsPerPx: number, tier: M3Tier): number => Math.max(WALKER_H, Math.min(WALKER_H_MAX, WALKER_PX[tier] * unitsPerPx));
export const WALKER_SIDE = 44;
/** The pointer's reach round the walker's body (px), and how near it must come for the arrow (touch has no hover: always shown). */
export const WALKER_REACH = { touch: 24, mouse: 12 } as const;
export const ARROW_NEAR = 130;
/** The distance (px) of a screen point from a walker's body, the line from its feet to its head. */
export function walkerPxDistance(foot: { readonly x: number; readonly y: number }, head: { readonly x: number; readonly y: number }, x: number, y: number): number {
  const dx = head.x - foot.x, dy = head.y - foot.y, l2 = dx * dx + dy * dy;
  const u = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - foot.x) * dx + (y - foot.y) * dy) / l2));
  return Math.hypot(x - foot.x - u * dx, y - foot.y - u * dy);
}
/** How strongly the arrow shows (0 … 1) at this distance of the pointer (null: no mouse on the map). */
export const arrowAt = (d: number | null, touch: boolean): number => (touch ? 1 : d === null ? 0 : Math.max(0, Math.min(1, (ARROW_NEAR - d) / 40)));
/** 2026-12-20 (owner): the story man is grey; with the mouse near (`near` 0 … 1, as the arrow) he blinks orange — without motion he is orange. */
export const WALKER_GREY = [132, 136, 142] as const;
export const WALKER_ORANGE = [255, 128, 22] as const;
export const WALKER_BLINK_MS = 760;
export function walkerColour(near: number, now: number, motion: M3Motion): Rgb {
  const k = near * (motion === 'full' ? 0.5 - 0.5 * Math.cos((now / WALKER_BLINK_MS) * 2 * Math.PI) : 1);
  return [0, 1, 2].map((i) => Math.round(WALKER_GREY[i]! + (WALKER_ORANGE[i]! - WALKER_GREY[i]!) * k)) as unknown as Rgb;
}
/** One step of the feet (world units walked per step cycle). */
export const WALKER_STRIDE = 14;
export const WALKER_MAX: Readonly<Record<M3Tier, number>> = { phone: 5, desktop: 8 };

const inBox = (b: Box, x: number, y: number): boolean => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

/** The walkers of a view (see above). `routes`: the layer's story routes (first point: where the story starts, then its towers). */
export function walkersOf(routes: readonly { readonly id: string; readonly kind: string; readonly colour: Rgb; readonly points: readonly number[] }[], isTower: (x: number, y: number) => boolean, box: Box | null, tier: M3Tier): M3Walker[] {
  const cands: { w: M3Walker; inside: number }[] = [];
  for (const r of routes) {
    if (r.kind !== 'story') continue;
    let first = -1, last = -1;
    for (let i = 0; i + 1 < r.points.length; i += 2) if (isTower(r.points[i]!, r.points[i + 1]!)) { if (first < 0) first = i; last = i; }
    if (first < 0 || last <= first) continue;
    const pts = r.points.slice(first, last + 2);
    let inside = 0;
    for (let i = 0; i + 1 < pts.length; i += 2) if (isTower(pts[i]!, pts[i + 1]!) && (box === null || inBox(box, pts[i]!, pts[i + 1]!))) inside += 1;
    cands.push({ w: { key: `walker:${r.id}`, id: r.id, colour: r.colour, points: pts }, inside });
  }
  cands.sort((a, b) => b.inside - a.inside || (a.w.id < b.w.id ? -1 : 1));
  return cands.slice(0, WALKER_MAX[tier]).map((c) => c.w);
}

/** The walkers a device draws (the phone fewer). */
export const walkersShown = (all: readonly M3Walker[] | undefined, tier: M3Tier): readonly M3Walker[] => (all ?? []).slice(0, WALKER_MAX[tier]);

/** A stable phase (0 … 1) per key: the walkers do not move in step. */
function phaseOf(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10007) / 10007;
}

/** The polyline's length. */
export function lengthOf(p: readonly number[]): number {
  let L = 0;
  for (let i = 2; i + 1 < p.length; i += 2) L += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return L;
}

/** A point `d` units along the polyline, and the direction there. */
function along(p: readonly number[], d: number): { x: number; y: number; dx: number; dy: number } {
  let rest = Math.max(0, d);
  for (let i = 2; i + 1 < p.length; i += 2) {
    const ax = p[i - 2]!, ay = p[i - 1]!, bx = p[i]!, by = p[i + 1]!, s = Math.hypot(bx - ax, by - ay);
    if (rest <= s || i + 2 >= p.length) { const k = s < 1e-9 ? 0 : Math.min(1, rest / s); return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, dx: bx - ax, dy: by - ay }; }
    rest -= s;
  }
  return { x: p[0]!, y: p[1]!, dx: 0, dy: 1 };
}

/** Beside the way: to its right (seen from start to end), the direction averaged a little so it rounds the corners. */
function beside(p: readonly number[], d: number, L: number): readonly [number, number] {
  let nx = 0, ny = 0;
  for (const o of [-24, -12, 0, 12, 24]) { const a = along(p, Math.max(0, Math.min(L, d + o))), l = Math.hypot(a.dx, a.dy) || 1; nx += a.dy / l; ny -= a.dx / l; }
  const l = Math.hypot(nx, ny);
  if (l < 1e-6) { const a = along(p, d), k = Math.hypot(a.dx, a.dy) || 1; return [(a.dy / k) * WALKER_SIDE, (-a.dx / k) * WALKER_SIDE]; }
  return [(nx / l) * WALKER_SIDE, (ny / l) * WALKER_SIDE];
}

/** Round every tower and hub of the way: at least WALKER_SIDE from its middle (twice: two may stand close). */
function clearOf(p: readonly number[], x: number, y: number): readonly [number, number] {
  for (let n = 0; n < 3; n += 1) for (let i = 0; i + 1 < p.length; i += 2) {
    const dx = x - p[i]!, dy = y - p[i + 1]!, d = Math.hypot(dx, dy);
    if (d < WALKER_SIDE && d > 1e-6) { x = p[i]! + (dx / d) * WALKER_SIDE; y = p[i + 1]! + (dy / d) * WALKER_SIDE; }
  }
  return [x, y];
}

/** Where a walker is now: ground point, facing (yaw, clockwise from north), the feet's step phase (−1: standing). */
export function walkerAt(w: M3Walker, now: number, motion: M3Motion): { readonly x: number; readonly y: number; readonly yaw: number; readonly step: number } {
  const L = lengthOf(w.points);
  if (motion !== 'full' || L < 1) { const b = beside(w.points, 0, L); return { x: w.points[0]! + b[0], y: w.points[1]! + b[1], yaw: 0, step: -1 }; }
  const s = ((now / 1000) * WALKER_SPEED + phaseOf(w.key) * 2 * L) % (2 * L);
  const back = s > L, d = back ? 2 * L - s : s;
  const a = along(w.points, d);
  const dx = back ? -a.dx : a.dx, dy = back ? -a.dy : a.dy;
  const b = beside(w.points, d, L);
  const [x, y] = clearOf(w.points, a.x + b[0], a.y + b[1]);
  return { x, y, yaw: Math.atan2(dx, dy), step: (s / WALKER_STRIDE) % 1 };
}

/** The open card of a story walker: whose it is and the element the map moves. */
export interface WalkerCardAt { readonly id: string; readonly el: { readonly current: HTMLElement | null } }

/** Px between the head and the card: the arrow (24 px high, 7 px over the head, 3 px of bob) stays visible under it. */
export const WALKER_CARD_GAP = 38;

/** Left and top of the card: centred over the head, under the feet when there is no room above, always inside the free part. */
export function cardOverWalker(foot: { readonly x: number; readonly y: number }, head: { readonly x: number; readonly y: number }, w: number, h: number,
  v: { readonly w: number; readonly h: number }, ins: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }): readonly [number, number] {
  const keep = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
  const top = ins.top + 4, low = v.h - ins.bottom - 4 - h, above = head.y - WALKER_CARD_GAP - h;
  const y = above < top && foot.y + 10 <= low && foot.y >= top ? foot.y + 10 : above;
  return [keep(head.x - w / 2, ins.left + 4, Math.max(ins.left + 4, v.w - ins.right - 4 - w)), keep(y, top, Math.max(top, low))];
}
