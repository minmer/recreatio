/** ORBIS — ONE WALK FOR ALL GRAPHS: names a circle, or gives an order in which everything comes after what it needs. */

export interface Walk<T> {
  /** One circle: each needs the next, the last one the first. `null`: there is none among what can be reached. */
  readonly circle: readonly T[] | null;
  /** Everything reached, needs first. What hangs together stands together. Incomplete when there is a circle. */
  readonly order: readonly T[];
}

/** Depth first, without recursion: a chain may be 100,000 long. `next` is asked once for each node. */
export function walk<T>(starts: Iterable<T>, next: (node: T) => readonly T[]): Walk<T> {
  const state = new Map<T, 'open' | 'done'>();
  const order: T[] = [];
  for (const start of starts) {
    if (state.has(start)) continue;
    state.set(start, 'open');
    const path: { readonly node: T; readonly next: readonly T[]; at: number }[] = [{ node: start, next: next(start), at: 0 }];
    while (path.length > 0) {
      const top = path[path.length - 1];
      if (top.at >= top.next.length) {
        state.set(top.node, 'done');
        order.push(top.node);
        path.pop();
        continue;
      }
      const to = top.next[top.at];
      top.at += 1;
      const seen = state.get(to);
      if (seen === 'done') continue;
      if (seen === 'open') return { circle: path.slice(path.findIndex((p) => p.node === to)).map((p) => p.node), order };
      state.set(to, 'open');
      path.push({ node: to, next: next(to), at: 0 });
    }
  }
  return { circle: null, order };
}
