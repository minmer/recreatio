/**
 * Owner 2026-12-20 ("so that it's visible why they came to this tower") — THE WALL the helpers build round the chosen tower. What it says:
 * <code>
 *   a man       one tower this one rests on that is not conquered yet; he stands on the side he comes from, fixed in the world: turning
 *               the map moves neither him nor the wall. A conquered tower sends nobody (and leaves no gap).
 *   a ring      always a closed circle, shared evenly by its men: one man builds all of it, three a third each; a stone post stands
 *               where two parts meet. What is needed directly stands in the innermost ring, then what those need, outwards.
 *   its height  how many build it: 1–2 one course, 3–4 two, 5 or more three
 *   how many    up to RING_MEN (6, 8, 10) in a ring; more men begin the next ring
 *   pale stone  that tower is begun already; plain stone: not begun
 *   its width   thicker when one man stands for several towers (very large foundations)
 * </code>
 * Round a selected region's centre the same wall: its men come from every tower of the region not conquered yet. Where a neighbouring
 * tower or centre stands in the wall's way the wall runs up to it and on behind it, and nobody stands inside it.
 * The more is conquered below, the lower the wall; all of it: no wall. Pure (the renderer draws `bricksOf`, the check reads the same).
 */

import type { HelperState } from './m3Types';

export type Bar = readonly [number, number, number];
export interface WallSection {
  /** The tower's middle, the ring's radius, the section from `a0` to `a1` (radians, east = 0, towards the north). */
  readonly x: number; readonly y: number; readonly R: number; readonly a0: number; readonly a1: number;
  readonly courses: 1 | 2 | 3; readonly thick: number; readonly ring: number; /** Begun: pale stone. */ readonly begun: boolean; /** A post at its end (more than one man builds the ring). */ readonly post: boolean;
  /** What stands in the wall's way (x, y, radius): no bricks there. */ readonly bars: readonly Bar[];
}
export interface WallPost { readonly wall: WallSection; /** Where its man stands: outside, at its middle. */ readonly x: number; readonly y: number; /** He walks round the tower at this radius. */ readonly round: number }
export interface WallMan { readonly x: number; readonly y: number; readonly near: boolean; readonly state: HelperState }

/** How many men build each ring (with rgEffort.HELPERS_MAX there are never more than all of them hold), the rings' distances from the
 *  tower's edge (the outermost man still stands clear of the nearest neighbour tower), the man's distance from his wall. */
export const RING_MEN = [6, 8, 10] as const;
export const WALL_R = [10, 29, 48] as const;
export const WALL_MAN = 9.5;
/** From a centre's ring to the edge its wall is measured from (the small houses stand on that ring). */
export const HUB_WALL = 4;
export const COURSE_H = 7, BRICK = 8, WALL_THICK = 4;
export const coursesOf = (men: number): 1 | 2 | 3 => (men >= 5 ? 3 : men >= 3 ? 2 : 1);
/** How long a section takes to build and to come down again (ms). */
export const BUILD_MS = 1600, FALL_MS = 600;

const TAU = 2 * Math.PI;
export const turnTo = (from: number, to: number): number => { const d = (((to - from) % TAU) + TAU + Math.PI) % TAU - Math.PI; return d; };

/** What of `things` reaches into the rings round a tower (or centre) of radius `r` at `at`. */
export const wallBars = (at: readonly [number, number], r: number, things: readonly Bar[]): Bar[] =>
  things.filter((t) => Math.hypot(t[0] - at[0], t[1] - at[1]) < r + WALL_R[WALL_R.length - 1]! + WALL_MAN + 10 + t[2]);

/** A place per man (the order given) round a tower of radius `r`; `per`: towers per man. */
export function wallOf(tower: { readonly x: number; readonly y: number; readonly r: number }, men: readonly WallMan[], per = 1, bars: readonly Bar[] = []): WallPost[] {
  const line = men.map((m, i) => ({ m, i, a: Math.atan2(m.y - tower.y, m.x - tower.x) })).sort((p, q) => Number(q.m.near) - Number(p.m.near) || p.i - q.i);
  const rings: (typeof line)[] = [];
  for (const [g, n] of RING_MEN.entries()) { const list = line.splice(0, g === RING_MEN.length - 1 ? line.length : n); if (list.length > 0) rings.push(list); }
  const out: WallPost[] = new Array<WallPost>(men.length);
  const round = tower.r + WALL_R[Math.max(0, rings.length - 1)]! + WALL_MAN + 6;
  const thick = WALL_THICK + Math.min(3, (per - 1) * 1.5);
  rings.forEach((list, ring) => {
    const seats = [...list].sort((p, q) => p.a - q.a || p.i - q.i);
    /* Even parts in the order of the directions, the whole ring turned so that they point home as well as they can. */
    const n = seats.length, step = TAU / n;
    let sx = 0, sy = 0;
    seats.forEach((s, k) => { sx += Math.cos(s.a - k * step); sy += Math.sin(s.a - k * step); });
    const turn = Math.hypot(sx, sy) < 1e-6 ? seats[0]!.a : Math.atan2(sy, sx), R = tower.r + WALL_R[ring]!;
    seats.forEach((s, k) => {
      const a = turn + k * step;
      /* His place: the middle of his part, or the nearest free place in it (beside a tower that stands there). */
      const free = (b: number) => bars.every((t) => Math.hypot(tower.x + Math.cos(b) * (R + WALL_MAN) - t[0], tower.y + Math.sin(b) * (R + WALL_MAN) - t[1]) > t[2] + 7);
      let m = a;
      for (let q = 0; q <= 24 && !free(m); q += 1) m = q === 24 ? a : a + (q % 2 === 0 ? 1 : -1) * (Math.floor(q / 2) + 1) * (step / 26);
      out[s.i] = {
        wall: { x: tower.x, y: tower.y, R, a0: a - step / 2, a1: a + step / 2, courses: coursesOf(n), thick, ring, begun: s.m.state === 'half', post: n > 1, bars },
        x: tower.x + Math.cos(m) * (R + WALL_MAN), y: tower.y + Math.sin(m) * (R + WALL_MAN), round
      };
    });
  });
  return out;
}

/** One brick: its middle, its length along the wall, its course (0 the lowest), the way it faces and how much of it stands (0 … 1); `post`:
 *  the post at a section's end, `course` then says how many courses high it is. */
export interface Brick { readonly x: number; readonly y: number; readonly len: number; readonly course: number; readonly yaw: number; readonly up: number; readonly post?: true }

/** The bricks of a section at `built` (0 … 1): laid one after another from the man's place to both sides, course by course (each course
 *  half a brick further, so the joints never stand above each other — all round the ring), the post last. */
export function bricksOf(w: WallSection, built: number): Brick[] {
  const out: Brick[] = [];
  if (built <= 0) return out;
  const arc = (w.a1 - w.a0) * w.R, n = Math.max(1, Math.round(arc / BRICK)), len = arc / n, total = n * w.courses + (w.post ? 1 : 0), mid = (w.a0 + w.a1) / 2;
  const put = (a: number, nth: number, b: { readonly len: number; readonly course: number; readonly post?: true }): void => {
    const up = Math.max(0, Math.min(1, built * (total + 1) - nth)), x = w.x + Math.cos(a) * w.R, y = w.y + Math.sin(a) * w.R;
    if (up > 0 && w.bars.every((t) => Math.hypot(x - t[0], y - t[1]) > t[2])) out.push({ x, y, yaw: Math.atan2(Math.cos(a), Math.sin(a)), up, ...b });
  };
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Math.abs(p - (n - 1) / 2) - Math.abs(q - (n - 1) / 2) || p - q);
  for (let c = 0; c < w.courses; c += 1) order.forEach((i, k) => put(mid + ((i - (n - 1) / 2 + (c % 2) * 0.5) * len) / w.R, c * n + k, { len: len - 0.7, course: c }));
  if (w.post) put(w.a1, n * w.courses, { len: 5.5, course: w.courses, post: true });
  return out;
}
