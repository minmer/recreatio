/**
 * Owner 2026-12-20 — THE HELPERS OF A CHOSEN TOWER ARE THE SAME MEN ALL THE TIME. Each belongs to a home tower. A tower is chosen:
 * the men needed there walk from home, link by link along the dependencies. Another tower is chosen: who is needed there goes on from
 * where he is (back to the tower where the two ways part, then up the new way); who is not needed walks home the way he came and is
 * gone there. Pure: the renderer draws, the check reads the same positions.
 * <code>
 *   journey   on `from` (home → where he was going) back from `d0` to `dc`, then on `to` from `dc` to `end` (dc: the last common tower;
 *             going home: dc = end = 0); one pace (`walkMs`), the first 80 units take up what differs from the place he was seen at
 * </code>
 */

import { footSlot, walkMs, walkShare } from './m3Anim';
import { lengthOf, wayPoint } from './m3Walkers';
import type { M3Figure } from './m3Types';

export interface HelperWalk {
  readonly fig: M3Figure;
  /** Since when he is on the map, and since when on this journey (with his wait before it). */
  readonly born: number; readonly t0: number; readonly wait: number; readonly ms: number;
  readonly from: readonly number[]; readonly fromSlot: number; readonly d0: number; readonly dc: number;
  readonly to: readonly number[]; readonly slot: number; readonly end: number;
  /** What the place he was seen at differs from the journey's first point. */
  readonly off: readonly [number, number];
  readonly home: boolean;
}
export interface HelperNow { readonly fig: M3Figure; readonly x: number; readonly y: number; readonly yaw: number; readonly here: number; readonly moving: boolean; readonly home: boolean; readonly born: number }

const TURN = 40, TAKE = 80, SLOT = 70;

/** The point `d` units along a way; its last units turn to the man's place at the tower's foot. */
function spot(path: readonly number[], d: number, slot: number, r: number, yaw: number): readonly [number, number] {
  const L = lengthOf(path), s = footSlot(slot, path[path.length - 2]!, path[path.length - 1]!, r, yaw);
  if (L < 1) return s;
  const p = wayPoint(path, d, L), k = Math.max(0, Math.min(1, 1 - (L - d) / Math.min(SLOT, L * 0.5)));
  return [p[0] + (s[0] - p[0]) * k, p[1] + (s[1] - p[1]) * k];
}

const travel = (w: HelperWalk): number => w.d0 - w.dc + Math.abs(w.end - w.dc);
const doneAt = (w: HelperWalk, now: number): number => walkShare(now - w.t0 - w.wait, w.ms) * travel(w);

function place(w: HelperWalk, s: number, r: number, yaw: number): readonly [number, number] {
  const z = s - (w.d0 - w.dc), e = Math.abs(z);
  const on = (p: readonly number[], d: number, slot: number) => spot(p, Math.min(lengthOf(p), d), slot, r, yaw);
  let x: number, y: number;
  if (w.home || z <= -TURN) [x, y] = on(w.from, w.d0 - s, w.fromSlot);
  else if (z >= TURN || w.d0 === w.dc) [x, y] = on(w.to, w.dc + e, w.slot);
  else {
    const a = on(w.from, w.dc + e, w.fromSlot), b = on(w.to, w.dc + e, w.slot), k = (z + TURN) / (2 * TURN);
    x = a[0] + (b[0] - a[0]) * k; y = a[1] + (b[1] - a[1]) * k;
  }
  const f = Math.max(0, 1 - s / TAKE);
  return [x + w.off[0] * f, y + w.off[1] * f];
}

export const helperMoving = (w: HelperWalk, now: number): boolean => now - w.t0 - w.wait < w.ms;

export function helperAt(w: HelperWalk, now: number, r: number, yaw: number): HelperNow {
  const s = doneAt(w, now), T = travel(w), moving = helperMoving(w, now) && now - w.t0 >= w.wait;
  const [x, y] = place(w, s, r, yaw), a = place(w, Math.min(T, s + 6), r, yaw);
  const n = w.to.length, gone = T - s;
  /* He comes out of his home tower and goes into it again: growing and shrinking over a few steps. */
  const first = w.born === w.t0 && !w.home ? s / 25 : 1;
  const here = Math.max(0, Math.min(1, w.home ? Math.min(1, gone / 25) : T < 1 ? 1 : first));
  return { fig: w.fig, x, y, yaw: moving && T > 0 ? Math.atan2(a[0] - x, a[1] - y) : Math.atan2(w.to[n - 2]! - x, w.to[n - 1]! - y), here, moving, home: w.home, born: w.born };
}

/** Where he is on a way from home: that way, how far along it, and his place at its end. */
function stand(w: HelperWalk, now: number): { readonly path: readonly number[]; readonly d: number; readonly slot: number } {
  const s = doneAt(w, now), z = s - (w.d0 - w.dc);
  return w.home || z < 0 ? { path: w.from, d: w.d0 - s, slot: w.fromSlot } : { path: w.to, d: w.dc + z, slot: w.slot };
}

/** How far two ways from the same home are the same (units, up to their last common tower); −1: not the same home. */
export function commonWay(a: readonly number[], b: readonly number[]): number {
  let n = 0;
  while (n + 1 < a.length && n + 1 < b.length && a[n] === b[n] && a[n + 1] === b[n + 1]) n += 2;
  return n === 0 ? -1 : lengthOf(a.slice(0, n));
}

/** The men after another choice: `figs` are needed now (empty: none); `still`: without motion they stand there at once. */
export function helpersFor(was: readonly HelperWalk[], figs: readonly M3Figure[], now: number, r: number, yaw: number, still: boolean): HelperWalk[] {
  const fresh = (f: M3Figure, slot: number): HelperWalk => {
    const L = lengthOf(f.path), t0 = still ? -1e9 : now;
    return { fig: f, born: t0, t0, wait: f.delay, ms: walkMs(L), from: f.path, fromSlot: slot, d0: 0, dc: 0, to: f.path, slot, end: L, off: [0, 0], home: false };
  };
  if (still) return figs.map(fresh);
  const left = [...was];
  const seen = (w: HelperWalk, next: Omit<HelperWalk, 'off' | 'ms'>): HelperWalk => {
    const p = helperAt(w, now, r, yaw), raw: HelperWalk = { ...next, off: [0, 0], ms: 1 }, q = place(raw, 0, r, yaw);
    return { ...raw, off: [p.x - q[0], p.y - q[1]], ms: walkMs(travel(raw)) };
  };
  const out = figs.map((f, slot) => {
    const i = left.findIndex((w) => w.fig.home === f.home && commonWay(w.fig.path, f.path) >= 0);
    if (i < 0) return fresh(f, slot);
    const w = left.splice(i, 1)[0]!, at = stand(w, now), dc = Math.min(at.d, commonWay(at.path, f.path));
    return seen(w, { fig: f, born: w.born, t0: now, wait: 0, from: at.path, fromSlot: at.slot, d0: at.d, dc, to: f.path, slot, end: lengthOf(f.path), home: false });
  });
  for (const w of left) {
    if (w.home) { if (helperMoving(w, now)) out.push(w); continue; }
    const at = stand(w, now);
    if (at.d >= 1) out.push(seen(w, { fig: w.fig, born: w.born, t0: now, wait: 0, from: at.path, fromSlot: at.slot, d0: at.d, dc: 0, to: at.path, slot: at.slot, end: 0, home: true }));
  }
  return out;
}
