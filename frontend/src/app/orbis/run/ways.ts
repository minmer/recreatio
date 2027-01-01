/**
 * ORBIS — WHICH ENTRANCE LEADS TO A TOWER AND WHAT IS MISSING FOR IT: one rule, asked of the session by the map, its panel, its words for a screen
 * reader and the page of a tower. The tree of a goal (`core/tree.ts`) is the same rule over many towers.
 */

import { buildTree, type TreeWorld } from '../core/tree';
import type { Entrance, TowerId } from '../core/types';
import type { World } from '../world/world';

export interface Needs { readonly chosen: readonly TowerId[]; readonly others: readonly TowerId[]; readonly missing: readonly TowerId[] }
type Open = (id: TowerId) => boolean;

/** Without a choice: the entrance with the fewest towers missing directly. */
export function fewest(world: World, tower: TowerId, open: Open): Entrance | undefined {
  let best: Entrance | undefined, least = Infinity;
  for (const e of world.towers.get(tower)?.entrances ?? []) {
    const missing = e.needs.filter((t) => world.towers.has(t) && !open(t)).length;
    if (missing < least || (missing === least && e.needs.length < best!.needs.length)) { best = e; least = missing; }
  }
  return best;
}
/** The one with the least missing over everything beneath it, as if this tower were a goal not reached yet. `done`: nothing has to be done for it. */
export function wayTo(tower: TreeWorld['tower'], id: TowerId, done: Open): string | null {
  return buildTree({ tower, towersIn: () => [] }, [{ kind: 'tower', id }], (one) => ({ done: one.id !== id && done(one.id), shown: 0, asked: false })).nodes.get(id)?.entrance ?? null;
}
export function needsBy(world: World, tower: TowerId, way: Entrance | undefined, open: Open): Needs {
  const chosen = (way?.needs ?? []).filter((t) => world.towers.has(t)), mine = new Set(chosen);
  const others = [...new Set((world.towers.get(tower)?.entrances ?? []).flatMap((e) => e.needs))].filter((t) => !mine.has(t) && world.towers.has(t));
  return { chosen, others, missing: chosen.filter((t) => !open(t)) };
}
/** One can begin with it: so many towers its open entrance stands on. `null`: something is missing. */
export function freeOf(world: World, tower: TowerId, open: Open): number | null {
  const its = world.towers.get(tower)?.entrances ?? [];
  const free = its.filter((e) => e.needs.every((t) => !world.towers.has(t) || open(t)));
  return its.length === 0 ? 0 : free.length === 0 ? null : Math.min(...free.map((e) => e.needs.length));
}
