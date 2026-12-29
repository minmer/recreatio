/** ORBIS — MANY LISTS OF COVERS IN LITTLE ROOM: what the groups of a region hand on. 100,000 towers have millions of such pairs, and as objects they would not fit. */

import type { Cover, GroupId, Reach } from '../core/types';

export class PackedLists {
  private readonly at = new Map<GroupId, number>();
  private readonly ends: Uint32Array;
  private readonly groups: GroupId[] = [];
  private readonly shares: Float64Array;

  constructor(lists: Iterable<readonly [GroupId, Reach]>) {
    const ends: number[] = [], shares: number[] = [];
    for (const [id, list] of lists) {
      this.at.set(id, ends.length);
      for (const c of list) { this.groups.push(c.group); shares.push(c.share); }
      ends.push(shares.length);
    }
    this.ends = Uint32Array.from(ends);
    this.shares = Float64Array.from(shares);
  }

  get(id: GroupId): Reach | undefined {
    const i = this.at.get(id);
    if (i === undefined) return undefined;
    const out: Cover[] = [];
    for (let k = i === 0 ? 0 : this.ends[i - 1]!; k < this.ends[i]!; k += 1) out.push({ group: this.groups[k]!, share: this.shares[k]! });
    return out;
  }
  * [Symbol.iterator](): IterableIterator<[GroupId, Reach]> { for (const id of this.at.keys()) yield [id, this.get(id)!]; }
}
