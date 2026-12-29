/**
 * ORBIS — HEIGHT AND CIRCLES IN THE PREREQUISITES (order 4.1).
 *
 * Height = how many different towers are needed beforehand. With several entrances the exact minimum cannot be found
 * quickly, so from the bottom up each tower takes the entrance with the smallest set (the author's first one if equal);
 * shared towers count once.
 *
 * A set is a row of bits in the walking order, from its first to its last tower only: what belongs together stands side by
 * side there. Each goes back as soon as the last tower on it is done, and the next one is written over it.
 */

import type { Tower, TowerId } from './types';

export type Skeleton = Pick<Tower, 'id' | 'entrances'>;

export interface Standing {
  readonly height: number;
  /** The entrance with the smallest set; `null`: the tower has none and stands on the ground. */
  readonly entrance: string | null;
}

export interface Heights {
  /** Towers of which each needs the next and the last one the first, across all entrances. Then `of` is empty. */
  readonly circle: readonly TowerId[] | null;
  readonly of: ReadonlyMap<TowerId, Standing>;
  /** Computed anew and now different from before (everything, if there was no before). */
  readonly changed: readonly TowerId[];
}

export interface Before {
  readonly of: ReadonlyMap<TowerId, Standing>;
  /** Towers whose entrances changed, new and deleted ones. What stands on them follows by itself. */
  readonly changed: ReadonlySet<TowerId>;
}

/** Bits for the ranks from 32 × `from` on, in `length` words (the row itself may be longer). `size`: how many are set. */
interface TowerSet { readonly from: number; readonly length: number; readonly words: Uint32Array; size: number }

/** Rows of 1, 2, 4 … words to be used again: new ones for every tower would cost more than all the counting. */
class Rows {
  private readonly free: Uint32Array[][] = Array.from({ length: 32 }, () => []);

  /** Empty, for the ranks up to `rank`. */
  take(from: number, rank: number): TowerSet {
    const length = (rank >>> 5) - from + 1;
    const kind = 32 - Math.clz32(length - 1);
    return { from, length, words: this.free[kind].pop() ?? new Uint32Array(2 ** kind), size: 0 };
  }

  give(set: TowerSet): void {
    set.words.fill(0, 0, set.length);
    this.free[Math.log2(set.words.length)].push(set.words);
  }
}

function put(set: TowerSet, rank: number): void {
  set.words[(rank >>> 5) - set.from] |= 1 << (rank & 31);
  set.size += 1;
}

function unite(into: TowerSet, sets: readonly TowerSet[]): void {
  const words = into.words;
  into.words.set(sets[0].words.subarray(0, sets[0].length), sets[0].from - into.from);
  into.size = sets[0].size;
  if (sets.length === 1) return;
  for (let n = 1; n < sets.length; n += 1) {
    const { words: its, length, from } = sets[n];
    for (let i = 0, k = from - into.from; i < length; i += 1, k += 1) words[k] |= its[i];
  }
  let all = 0;
  for (let i = 0; i < into.length; i += 1) {
    let n = words[i] | 0;
    n = (n - ((n >>> 1) & 0x55555555)) | 0;
    n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
    all += Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
  }
  into.size = all;
}

/** All towers of the world, always: the circle has to be looked for everywhere. A need that does not exist is left out. */
export function heights(towers: readonly Skeleton[], before?: Before): Heights {
  const count = towers.length;
  const index = new Map<TowerId, number>();
  for (let i = 0; i < count; i += 1) index.set(towers[i].id, i);

  /* The needs of all entrances in one row: tower i has the entrances firstWay[i]… , entrance w the needs firstNeed[w]… */
  const firstWay = new Int32Array(count + 1);
  const firstNeed: number[] = [0];
  const needs: number[] = [];
  const stale = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    if (before === undefined || before.changed.has(towers[i].id) || !before.of.has(towers[i].id)) stale[i] = 1;
    for (const way of towers[i].entrances) {
      for (const need of way.needs) {
        const at = index.get(need);
        if (at !== undefined) needs.push(at);
        if (before?.changed.has(need) === true) stale[i] = 1;
      }
      firstNeed.push(needs.length);
    }
    firstWay[i + 1] = firstNeed.length - 1;
  }

  /* Depth first over plain numbers (`circle.ts` would be right too, but costs an object for every tower). */
  const from = (i: number): number => firstNeed[firstWay[i]];
  const until = (i: number): number => firstNeed[firstWay[i + 1]];
  const seen = new Uint8Array(count);
  const at = new Int32Array(count);
  const order: number[] = [];
  const rank = new Int32Array(count);
  const path: number[] = [];
  for (let s = 0; s < count; s += 1) {
    if (seen[s] !== 0) continue;
    path.push(s);
    seen[s] = 1;
    at[s] = from(s);
    while (path.length > 0) {
      const i = path[path.length - 1];
      if (at[i] >= until(i)) {
        seen[i] = 2;
        rank[i] = order.length;
        order.push(i);
        path.pop();
        continue;
      }
      const to = needs[at[i]];
      at[i] += 1;
      if (seen[to] === 1) return { circle: path.slice(path.indexOf(to)).map((p) => towers[p].id), of: new Map(), changed: [] };
      if (seen[to] === 0) { seen[to] = 1; at[to] = from(to); path.push(to); }
    }
  }

  const waiting = new Int32Array(count);
  for (const i of order) {
    for (let k = from(i); k < until(i) && stale[i] === 0; k += 1) if (stale[needs[k]] === 1) stale[i] = 1;
    if (stale[i] === 1) for (let k = from(i); k < until(i); k += 1) waiting[needs[k]] += 1;
  }

  /** Each tower with everything beneath it. */
  const whole: (TowerSet | null)[] = new Array<TowerSet | null>(count).fill(null);
  const chosen = new Int32Array(count).fill(-1);
  const rows = new Rows();
  const visited = new Int32Array(count).fill(-1);
  /** The set of a tower that did not change: followed down along the entrances chosen before. */
  const collect = (start: number): TowerSet => {
    const found = [start];
    visited[start] = start;
    let first = rank[start] >>> 5;
    for (const i of found) {
      first = Math.min(first, rank[i] >>> 5);
      if (chosen[i] < 0) continue;
      const w = firstWay[i] + chosen[i];
      for (let k = firstNeed[w]; k < firstNeed[w + 1]; k += 1) if (visited[needs[k]] !== start) { visited[needs[k]] = start; found.push(needs[k]); }
    }
    const set = rows.take(first, rank[start]);
    for (const i of found) put(set, rank[i]);
    return set;
  };

  const of = new Map<TowerId, Standing>();
  const changed: TowerId[] = [];
  for (const i of order) {
    const id = towers[i].id;
    const old = before?.of.get(id);
    if (stale[i] === 0 && old !== undefined) {
      of.set(id, old);
      chosen[i] = towers[i].entrances.findIndex((e) => e.id === old.entrance);
      continue;
    }
    let best: TowerSet | null = null;
    let least = Infinity;
    for (let w = firstWay[i]; w < firstWay[i + 1]; w += 1) {
      const sets: TowerSet[] = [];
      for (let k = firstNeed[w]; k < firstNeed[w + 1]; k += 1) sets.push((whole[needs[k]] ??= collect(needs[k])));
      /* Everything beneath it comes before it in the order: there is room for the tower itself. */
      const set = rows.take(sets.reduce((from, x) => Math.min(from, x.from), rank[i] >>> 5), rank[i]);
      if (sets.length > 0) unite(set, sets);
      if (set.size < least) {
        if (best !== null) rows.give(best);
        least = set.size;
        best = set;
        chosen[i] = w - firstWay[i];
      } else rows.give(set);
    }
    const now: Standing = { height: chosen[i] < 0 ? 0 : least, entrance: chosen[i] < 0 ? null : towers[i].entrances[chosen[i]].id };
    of.set(id, now);
    if (old === undefined || old.height !== now.height || old.entrance !== now.entrance) changed.push(id);
    best ??= rows.take(rank[i] >>> 5, rank[i]);
    put(best, rank[i]);
    if (waiting[i] > 0) whole[i] = best; else rows.give(best);
    for (let k = from(i); k < until(i); k += 1) {
      const need = needs[k];
      waiting[need] -= 1;
      const done = whole[need];
      if (waiting[need] === 0 && done !== null) { rows.give(done); whole[need] = null; }
    }
  }
  return { circle: null, of, changed };
}
