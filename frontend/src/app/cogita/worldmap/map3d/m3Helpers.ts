/**
 * Owner 2026-12-20 — THE HELPERS OF A CHOSEN TOWER ARE THE SAME MEN ALL THE TIME. Each belongs to a home tower. A tower is chosen:
 * the men needed there walk from home, link by link along the dependencies, round the tower to their own post (`m3Wall.ts`: fixed in
 * the world, towards their home) and build their section of the wall. Another tower is chosen: first the wall comes down, then who is
 * needed there goes on from where he is (back to the tower where the two ways part, then up the new way); who is not needed walks
 * home the way he came and is gone there. Pure: the renderer draws, the check reads the same positions.
 * <code>
 *   journey   on `from` (home → his post there) back from `d0` to `dc`, then on `to` from `dc` to `end` (dc: the last common tower;
 *             going home: dc = end = 0); one pace (`walkMs`), the first 80 units take up what differs from the place he was seen at
 *   wall      after the journey it goes up (BUILD_MS); `old`: the one he leaves, coming down (FALL_MS) before he goes
 * </code>
 */

import { walkMs, walkShare } from './m3Anim';
import { BUILD_MS, FALL_MS, turnTo, type WallSection } from './m3Wall';
import { lengthOf, wayPoint } from './m3Walkers';
import type { M3Figure } from './m3Types';

/** A way from home to a post: the towers' polyline, then round the tower at `round`, then in to the post. */
interface Way { readonly path: readonly number[]; readonly post: M3Figure['post']; /** Where he leaves the line, the turn round the tower, the whole length. */ readonly leave: number; readonly arc: number; readonly a0: number; readonly r0: number; readonly len: number }

export interface HelperWalk {
  readonly fig: M3Figure;
  /** Since when he is on the map, and since when on this journey (with his wait before it). */
  readonly born: number; readonly t0: number; readonly wait: number; readonly ms: number;
  readonly from: Way; readonly d0: number; readonly dc: number; readonly to: Way; readonly end: number;
  /** What the place he was seen at differs from the journey's first point. */
  readonly off: readonly [number, number];
  readonly old: { readonly wall: WallSection; readonly built: number } | null;
  readonly home: boolean;
}
export interface HelperNow { readonly fig: M3Figure; readonly x: number; readonly y: number; readonly yaw: number; readonly here: number; readonly moving: boolean; readonly home: boolean; readonly born: number; readonly walls: readonly { readonly wall: WallSection; readonly built: number; readonly height: number }[] }

const TURN = 40, TAKE = 80;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function wayOf(f: M3Figure): Way {
  const L = lengthOf(f.path), leave = Math.max(0, L - f.post.round), p = wayPoint(f.path, leave, L), w = f.post.wall;
  const a0 = Math.atan2(p[1] - w.y, p[0] - w.x), r0 = Math.hypot(p[0] - w.x, p[1] - w.y), a1 = Math.atan2(f.post.y - w.y, f.post.x - w.x);
  const arc = turnTo(a0, a1), rp = Math.hypot(f.post.x - w.x, f.post.y - w.y);
  return { path: f.path, post: f.post, leave, arc, a0, r0, len: leave + Math.max(20, Math.abs(arc) * f.post.round + Math.abs(r0 - rp)) };
}

/** The point `d` units along a way. */
function spot(w: Way, d: number): readonly [number, number] {
  if (d <= w.leave) return wayPoint(w.path, Math.max(0, d), lengthOf(w.path));
  const c = w.post.wall, rp = Math.hypot(w.post.x - c.x, w.post.y - c.y), T = w.len - w.leave, u = clamp01((d - w.leave) / T);
  /* Round first (at `round`, clear of walls and men), the last part in to the wall. */
  const inK = clamp01((w.post.round - rp) / T + 0.1), v = u < 1 - inK ? u / (1 - inK) : 1, k = u < 1 - inK ? 0 : (u - 1 + inK) / inK;
  const rr = w.r0 + (w.post.round - w.r0) * clamp01(v * 2), r = rr + (rp - rr) * k, a = w.a0 + w.arc * v;
  return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r];
}

const travel = (w: HelperWalk): number => w.d0 - w.dc + Math.abs(w.end - w.dc);
const timeAt = (w: HelperWalk, now: number): number => walkShare(now - w.t0 - w.wait, w.ms);

function place(w: HelperWalk, k: number): readonly [number, number] {
  const T = travel(w), s = k * T, z = s - (w.d0 - w.dc), e = Math.abs(z);
  let x: number, y: number;
  if (w.home || z <= -TURN) [x, y] = spot(w.from, w.d0 - s);
  else if (z >= TURN || w.d0 === w.dc) [x, y] = spot(w.to, w.dc + Math.max(0, z));
  else {
    const a = spot(w.from, w.dc + e), b = spot(w.to, w.dc + e), m = (z + TURN) / (2 * TURN);
    x = a[0] + (b[0] - a[0]) * m; y = a[1] + (b[1] - a[1]) * m;
  }
  const f = T < TAKE ? 1 - k : Math.max(0, 1 - s / TAKE);
  return [x + w.off[0] * f, y + w.off[1] * f];
}

const arrived = (w: HelperWalk): number => w.t0 + w.wait + w.ms;
const builtAt = (w: HelperWalk, now: number): number => (w.home ? 0 : clamp01((now - arrived(w)) / BUILD_MS));
/** Something about him still moves: he walks, builds, or his old wall comes down. */
export const helperMoving = (w: HelperWalk, now: number): boolean => now < arrived(w) + (w.home ? 0 : BUILD_MS);

export function helperAt(w: HelperWalk, now: number): HelperNow {
  const k = timeAt(w, now), T = travel(w), walking = now >= w.t0 + w.wait && now < arrived(w) && T > 1, built = builtAt(w, now);
  const [x, y] = place(w, k), a = place(w, Math.min(1, k + 6 / Math.max(6, T)));
  /* He comes out of his home tower and goes into it again: growing and shrinking over a few steps. */
  const here = w.home ? clamp01((T * (1 - k)) / 25) : w.born === w.t0 ? clamp01((T * k) / 25) : 1;
  const c = (walking || w.old === null ? w.to.post.wall : w.old.wall), walls: { wall: WallSection; built: number; height: number }[] = [];
  const fall = w.old === null ? 0 : 1 - clamp01((now - w.t0) / FALL_MS);
  if (w.old !== null && fall > 0) walls.push({ wall: w.old.wall, built: w.old.built, height: fall });
  if (built > 0) walls.push({ wall: w.to.post.wall, built, height: 1 });
  return { fig: w.fig, x, y, yaw: walking ? Math.atan2(a[0] - x, a[1] - y) : Math.atan2(c.x - x, c.y - y), here, moving: walking || (built > 0 && built < 1), home: w.home, born: w.born, walls };
}

/** Where he is on a way from home: that way and how far along it. */
function stand(w: HelperWalk, now: number): { readonly way: Way; readonly d: number } {
  const s = timeAt(w, now) * travel(w), z = s - (w.d0 - w.dc);
  return w.home || z < 0 ? { way: w.from, d: w.d0 - s } : { way: w.to, d: w.dc + z };
}

/** How far two ways from the same home are the same (units, up to their last common tower); −1: not the same home. */
export function commonWay(a: readonly number[], b: readonly number[]): number {
  let n = 0;
  while (n + 1 < a.length && n + 1 < b.length && a[n] === b[n] && a[n + 1] === b[n + 1]) n += 2;
  return n === 0 ? -1 : lengthOf(a.slice(0, n));
}

/** The men after another choice: `figs` are needed now (empty: none); `still`: without motion they stand there at once, the wall built. */
export function helpersFor(was: readonly HelperWalk[], figs: readonly M3Figure[], now: number, still: boolean): HelperWalk[] {
  const fresh = (f: M3Figure): HelperWalk => {
    const w = wayOf(f), t0 = still ? -1e9 : now;
    return { fig: f, born: t0, t0, wait: f.delay, ms: walkMs(w.len), from: w, d0: 0, dc: 0, to: w, end: w.len, off: [0, 0], old: null, home: false };
  };
  if (still) return figs.map(fresh);
  const left = [...was];
  const next = (w: HelperWalk, fig: M3Figure, to: Way | null): HelperWalk => {
    const at = stand(w, now), p = helperAt(w, now), built = builtAt(w, now);
    const dc = to === null ? 0 : Math.min(at.d, commonWay(at.way.path, to.path), at.way.leave, to.leave);
    const raw: HelperWalk = { fig, born: w.born === now ? now - 1 : w.born, t0: now, wait: built > 0 ? FALL_MS : 0, ms: 1, from: at.way, d0: at.d, dc, to: to ?? at.way, end: to === null ? 0 : to.len, off: [0, 0], old: built > 0 ? { wall: w.to.post.wall, built } : null, home: to === null };
    const q = place(raw, 0);
    return { ...raw, off: [p.x - q[0], p.y - q[1]], ms: walkMs(travel(raw)) };
  };
  const out = figs.map((f) => {
    const i = left.findIndex((w) => w.fig.home === f.home && commonWay(w.fig.path, f.path) >= 0);
    if (i < 0) return fresh(f);
    const w = left.splice(i, 1)[0]!;
    /* The same post (only something else changed): he stays and his wall stands. */
    if (!w.home && w.fig.post.x === f.post.x && w.fig.post.y === f.post.y && w.fig.path.join() === f.path.join()) return { ...w, fig: f, to: { ...w.to, post: f.post } };
    return next(w, f, wayOf(f));
  });
  for (const w of left) {
    if (w.home) { if (helperMoving(w, now)) out.push(w); continue; }
    if (stand(w, now).d >= 1) out.push(next(w, w.fig, null));
  }
  return out;
}
