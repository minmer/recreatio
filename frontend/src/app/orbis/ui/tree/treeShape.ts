/** ORBIS — the tree as a drawing needs it (no React): which towers show with finished branches folded, in which row, and what next. */

import type { Tree, TreeNode } from '../../core/tree';
import type { TowerId } from '../../core/types';

export interface Shape {
  /** Rows from the goals downwards; a tower stands once, below everything that builds on it. */
  readonly rows: readonly (readonly TowerId[])[];
  /** `[above, below]`. */
  readonly lines: readonly (readonly [TowerId, TowerId])[];
  /** Finished towers whose branch is folded away, with how many towers it holds. */
  readonly folded: ReadonlyMap<TowerId, number>;
}

function beneath(nodes: Tree['nodes'], from: TowerId): number {
  const seen = new Set<TowerId>();
  const todo = [from];
  while (todo.length > 0) for (const n of nodes.get(todo.pop()!)?.needs ?? []) if (nodes.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
  return seen.size;
}

export function shapeOf(tree: Tree, opened: ReadonlySet<TowerId>): Shape {
  const nodes = tree.nodes;
  const shown = new Set<TowerId>();
  const todo = [...nodes.values()].filter((n) => n.above.length === 0 || n.goal).map((n) => n.tower);
  const folded = new Map<TowerId, number>();
  while (todo.length > 0) {
    const id = todo.pop()!;
    if (shown.has(id)) continue;
    shown.add(id);
    const node = nodes.get(id)!;
    if (node.state === 'done' && !opened.has(id)) continue;
    for (const n of node.needs) if (nodes.has(n)) todo.push(n);
  }
  for (const id of shown) {
    const node = nodes.get(id)!;
    if (node.state === 'done' && !opened.has(id) && node.needs.some((n) => nodes.has(n) && !shown.has(n))) folded.set(id, beneath(nodes, id));
  }
  const open = (id: TowerId) => nodes.get(id)!.state !== 'done' || opened.has(id);
  const lines: [TowerId, TowerId][] = [];
  for (const id of shown) if (open(id)) for (const n of nodes.get(id)!.needs) if (shown.has(n)) lines.push([id, n]);
  const aboves = new Map<TowerId, TowerId[]>();
  for (const [a, b] of lines) { const list = aboves.get(b); if (list === undefined) aboves.set(b, [a]); else list.push(a); }

  const depth = new Map<TowerId, number>();
  const at = (id: TowerId): number => {
    let d = depth.get(id);
    if (d === undefined) depth.set(id, (d = Math.max(0, ...(aboves.get(id) ?? []).map((a) => at(a) + 1))));
    return d;
  };
  const rows: TowerId[][] = [];
  for (const id of shown) (rows[at(id)] ??= []).push(id);
  /* Under what builds on it: each row ordered by the places of those above, so branches stay together and lines cross little. */
  const place = new Map<TowerId, number>();
  for (const row of rows) {
    const key = (id: TowerId) => { const up = (aboves.get(id) ?? []).map((a) => place.get(a) ?? 0); return up.length === 0 ? 0.5 : up.reduce((s, x) => s + x, 0) / up.length; };
    row.sort((a, b) => key(a) - key(b) || a.localeCompare(b));
    row.forEach((id, i) => place.set(id, (i + 0.5) / row.length));
  }
  return { rows, lines, folded };
}

/** The suggested next tower: in the branch of the last one if something there can be done now, else the first of the order. */
export function nextOf(tree: Tree, last?: TowerId): TowerId | null {
  const now = (id: TowerId) => tree.nodes.get(id)?.state === 'now';
  const seen = new Set<TowerId>();
  const todo = [...(last === undefined ? [] : tree.nodes.get(last)?.above ?? [])];
  while (todo.length > 0) {
    const id = todo.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    if (now(id)) return id;
    const node: TreeNode | undefined = tree.nodes.get(id);
    const under = node?.needs.find(now);
    if (under !== undefined) return under;
    todo.push(...(node?.above ?? []));
  }
  return tree.order.find(now) ?? tree.order[0] ?? null;
}
