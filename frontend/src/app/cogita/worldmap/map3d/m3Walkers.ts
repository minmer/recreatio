/**
 * Feedback 2026-12-19 (phone, point 9) — STORY WALKERS: one small person per story (four spheres like the tower walkers, a little
 * taller, in the story's colour) walks slowly to and fro along the story's way between the towers it refers to. Pure (the renderer
 * draws, Map3D picks, the check tests the same positions):
 * <code>
 *   walkersOf(routes, isTower, box, tier)   the stories' ways from their first tower to their last (the harbour or sign they start
 *                                  from left out; hub to hub between regions as the route runs) with at least two towers inside the
 *                                  view's box (null: the whole island), the most towers inside first, at most WALKER_MAX[tier]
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
/** A story walker is this much taller than a tower walker. */
export const WALKER_SCALE = 1.35;
/** A story walker's height (world units: the figures' 7, `gl/models/figure.FIGURE_H`, × WALKER_SCALE). */
export const WALKER_H = 7 * WALKER_SCALE;
/** One step of the feet (world units walked per step cycle). */
export const WALKER_STRIDE = 7;
export const WALKER_MAX: Readonly<Record<M3Tier, number>> = { phone: 4, desktop: 6 };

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
    if (inside < 2) continue;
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

/** Where a walker is now: ground point, facing (yaw, clockwise from north), the feet's step phase (−1: standing). */
export function walkerAt(w: M3Walker, now: number, motion: M3Motion): { readonly x: number; readonly y: number; readonly yaw: number; readonly step: number } {
  const L = lengthOf(w.points);
  if (motion !== 'full' || L < 1) return { x: w.points[0]!, y: w.points[1]!, yaw: 0, step: -1 };
  const s = ((now / 1000) * WALKER_SPEED + phaseOf(w.key) * 2 * L) % (2 * L);
  const back = s > L, d = back ? 2 * L - s : s;
  const a = along(w.points, d);
  const dx = back ? -a.dx : a.dx, dy = back ? -a.dy : a.dy;
  return { x: a.x, y: a.y, yaw: Math.atan2(dx, dy), step: (s / WALKER_STRIDE) % 1 };
}
