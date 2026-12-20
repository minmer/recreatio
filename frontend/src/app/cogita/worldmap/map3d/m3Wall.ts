/**
 * Owner 2026-12-20 ("so that it's visible why they came to this tower") — THE WALL the helpers build round the chosen tower. What it says:
 * <code>
 *   a section   one tower this one rests on that is not conquered yet: as long as it stands, the way in is closed there
 *   its place   turned towards that tower (the side its man comes from), fixed in the world: turning the map moves neither him nor it
 *   a gap       a tower below that IS conquered: there the way in is open
 *   inner ring  what is needed directly · outer ring: what those need in turn (a double wall: there is more below)
 *   its height  two courses: not begun · one course: begun, half the work is done
 *   its width   thicker when one man stands for several towers (very large foundations)
 * </code>
 * Nothing is needed or all of it is conquered: no wall. Pure (the renderer draws `bricksOf`, the check reads the same).
 */

import type { HelperState } from './m3Types';

export interface WallSection {
  /** The tower's middle, the ring's radius, the section from `a0` to `a1` (radians, east = 0, towards the north). */
  readonly x: number; readonly y: number; readonly R: number; readonly a0: number; readonly a1: number;
  readonly courses: 1 | 2; readonly thick: number; readonly ring: 0 | 1;
}
export interface WallPost { readonly wall: WallSection; /** Where its man stands: outside, at its middle. */ readonly x: number; readonly y: number; /** He walks round the tower at this radius. */ readonly round: number }
export interface WallMan { readonly x: number; readonly y: number; readonly near: boolean; readonly state: HelperState }
export interface WallGap { readonly x: number; readonly y: number; readonly near: boolean }

/** The rings' distances from the tower's edge, the man's from his wall, the least length of a section (a man is ~13 wide). */
export const WALL_R = [12, 34] as const;
export const WALL_MAN = 11, WALL_LEAST = 14;
export const COURSE_H = 7, BRICK = 8, WALL_THICK = 4;
/** How long a section takes to build and to come down again (ms). */
export const BUILD_MS = 1600, FALL_MS = 600;

const TAU = 2 * Math.PI;
export const turnTo = (from: number, to: number): number => { const d = (((to - from) % TAU) + TAU + Math.PI) % TAU - Math.PI; return d; };

/** A post per man (the order given) round a tower of radius `r`; `done`: the conquered towers below (gaps); `per`: towers per man. */
export function wallOf(tower: { readonly x: number; readonly y: number; readonly r: number }, men: readonly WallMan[], done: readonly WallGap[], per = 1): WallPost[] {
  const room = WALL_R.map((d) => Math.floor((TAU * (tower.r + d)) / WALL_LEAST));
  const inner = men.map((m, i) => ({ m, i })).filter((x) => x.m.near), over = inner.splice(room[0]!);
  const outer = [...over, ...men.map((m, i) => ({ m, i })).filter((x) => !x.m.near)];
  const out: WallPost[] = new Array<WallPost>(men.length);
  const round = tower.r + WALL_R[outer.length > 0 ? 1 : 0] + WALL_MAN + 6;
  const thick = WALL_THICK + Math.min(4, (per - 1) * 1.5);
  ([[inner, true, 0], [outer, false, 1]] as const).forEach(([list, near, ring]) => {
    if (list.length === 0) return;
    const gaps = done.filter((g) => g.near === near), share = Math.min(gaps.length, Math.max(0, room[ring]! - list.length), Math.ceil(gaps.length / per));
    const seats: { readonly a: number; readonly i: number; readonly m: WallMan | null }[] = [
      ...list.map(({ m, i }) => ({ a: Math.atan2(m.y - tower.y, m.x - tower.x), i, m })),
      ...Array.from({ length: share }, (_, k) => { const g = gaps[Math.floor((k * gaps.length) / share)]!; return { a: Math.atan2(g.y - tower.y, g.x - tower.x), i: -1, m: null }; })
    ].sort((p, q) => p.a - q.a || p.i - q.i);
    /* Even sections in the order of the directions, the whole ring turned so that they point home as well as they can. */
    const n = seats.length, step = TAU / n;
    let sx = 0, sy = 0;
    seats.forEach((s, k) => { sx += Math.cos(s.a - k * step); sy += Math.sin(s.a - k * step); });
    const turn = Math.hypot(sx, sy) < 1e-6 ? seats[0]!.a : Math.atan2(sy, sx), R = tower.r + WALL_R[ring];
    seats.forEach((s, k) => {
      if (s.m === null) return;
      const a = turn + k * step;
      out[s.i] = { wall: { x: tower.x, y: tower.y, R, a0: a - step / 2, a1: a + step / 2, courses: s.m.state === 'hollow' ? 2 : 1, thick, ring }, x: tower.x + Math.cos(a) * (R + WALL_MAN), y: tower.y + Math.sin(a) * (R + WALL_MAN), round };
    });
  });
  return out;
}

/** One brick: its middle, its length along the wall, its course (0 the lower), the way it faces and how much of it stands (0 … 1). */
export interface Brick { readonly x: number; readonly y: number; readonly len: number; readonly course: number; readonly yaw: number; readonly up: number }

/** The bricks of a section at `built` (0 … 1): laid one after another from the man's place to both sides, course by course. */
export function bricksOf(w: WallSection, built: number): Brick[] {
  const out: Brick[] = [];
  if (built <= 0) return out;
  const arc = (w.a1 - w.a0) * w.R - 1.2, n = Math.max(1, Math.round(arc / BRICK)), len = arc / n, total = n * w.courses, mid = (w.a0 + w.a1) / 2;
  for (let c = 0; c < w.courses; c += 1) {
    const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Math.abs(p - (n - 1) / 2) - Math.abs(q - (n - 1) / 2) || p - q);
    order.forEach((i, k) => {
      const up = Math.max(0, Math.min(1, built * (total + 1) - (c * n + k)));
      if (up <= 0) return;
      const a = mid + ((i - (n - 1) / 2) * len) / w.R;
      out.push({ x: w.x + Math.cos(a) * w.R, y: w.y + Math.sin(a) * w.R, len: len - 0.7, course: c, yaw: Math.atan2(Math.cos(a), Math.sin(a)), up: Math.min(1, up) });
    });
  }
  return out;
}
