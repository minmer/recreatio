/**
 * ORBIS — WHICH TOWERS NEED EACH OTHER IN A CIRCLE. Unlike `core/graph.ts`, which names one circle and stops, this finds every
 * knot at once (Tarjan, without recursion), so that a world with a circle can still be shown.
 */

import type { Entrance, TowerId } from '../core/types';

export interface Rings {
  /** Every tower in a knot → one circle through that knot; towers of the same knot hold the same list. */
  readonly of: ReadonlyMap<TowerId, readonly TowerId[]>;
}

/** Needs that are not among the nodes lead nowhere. `null`: no circle. */
export function rings(nodes: ReadonlyMap<TowerId, readonly Entrance[]>): Rings | null {
  const ids = [...nodes.keys()];
  const index = new Map<TowerId, number>();
  ids.forEach((id, i) => index.set(id, i));
  const n = ids.length;
  const first = new Int32Array(n + 1);
  const to: number[] = [];
  let self = false;
  ids.forEach((id, i) => {
    for (const e of nodes.get(id)!) for (const need of e.needs) { const at = index.get(need); if (at !== undefined) { to.push(at); if (at === i) self = true; } }
    first[i + 1] = to.length;
  });
  const order = new Int32Array(n);
  const low = new Int32Array(n);
  const at = first.slice(0, n);
  const knot = new Int32Array(n).fill(-1);
  const stack: number[] = [];
  const path: number[] = [];
  let count = 0;
  const knots: number[][] = [];
  for (let s = 0; s < n; s += 1) {
    if (order[s] !== 0) continue;
    path.push(s);
    while (path.length > 0) {
      const i = path[path.length - 1]!;
      if (order[i] === 0) { count += 1; order[i] = count; low[i] = count; stack.push(i); }
      if (at[i]! < first[i + 1]!) {
        const j = to[at[i]!]!;
        at[i] += 1;
        if (order[j] === 0) path.push(j); else if (knot[j] < 0) low[i] = Math.min(low[i]!, order[j]!);
        continue;
      }
      path.pop();
      const up = path[path.length - 1];
      if (up !== undefined) low[up] = Math.min(low[up]!, low[i]!);
      if (low[i] !== order[i]) continue;
      const members: number[] = [];
      for (;;) { const j = stack.pop()!; knot[j] = knots.length; members.push(j); if (j === i) break; }
      knots.push(members);
    }
  }
  if (knots.length === n && !self) return null;
  const of = new Map<TowerId, readonly TowerId[]>();
  knots.forEach((members, k) => {
    const start = members[0]!;
    if (members.length === 1 && !to.slice(first[start], first[start + 1]).includes(start)) return;
    /* From any member there is always a need inside the knot: follow it until something comes twice. */
    const way: number[] = [];
    const seen = new Map<number, number>();
    for (let i = start; ; ) {
      const had = seen.get(i);
      if (had !== undefined) { const ring = way.slice(had).map((j) => ids[j]!); for (const m of members) of.set(ids[m]!, ring); return; }
      seen.set(i, way.length);
      way.push(i);
      let next = -1;
      for (let e = first[i]!; e < first[i + 1]! && next < 0; e += 1) if (knot[to[e]!] === k) next = to[e]!;
      i = next;
    }
  });
  return { of };
}
