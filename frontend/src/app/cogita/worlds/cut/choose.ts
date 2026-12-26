/**
 * 2026-12-26 — WHAT CAN BE CHOSEN FOR A CUT (documentation/COGITA-WORLDS.md, 4d): the regions of the map and the topics, each with its towers.
 * The choice goes into the plan as TOWERS: a region of the author's hints is known by its number, and that may be another one tomorrow, when a
 * cut that was interrupted goes on. Pure; checked in `scripts/app-worlds-cut-check.mjs`.
 */

import { tagNetwork, tagSourcesOf } from '../../tags';
import type { ReadWorld } from './plan';

/** `central`: a region without a name is called after this tower. */
export interface Choosable { readonly key: string; readonly name: string | null; readonly central?: string; readonly towers: readonly string[]; readonly inside: readonly Choosable[] }
export interface Choosables { readonly towers: readonly string[]; readonly regions: readonly Choosable[]; readonly tags: readonly Choosable[] }

export function choosablesOf({ lib, world, regions }: ReadWorld): Choosables {
  const own = (ids: Iterable<string>): string[] => [...ids].filter((id) => world.places.has(id) && lib.store.own(id) !== undefined);
  const region = (key: string): Choosable[] => {
    const r = regions.nodes.get(key);
    const towers = r === undefined ? [] : own(r.towers);
    return r === undefined || towers.length === 0 ? [] : [{ key, name: r.name, central: r.central, towers, inside: r.children.flatMap(region) }];
  };
  const sources = tagSourcesOf(lib.entities(), lib.look);
  const net = tagNetwork(sources, sources.filter((s) => world.places.has(s.id)).map((s) => ({ id: s.id, tags: s.tags })));
  const tag = (id: string, above: ReadonlySet<string>): Choosable[] => {
    const towers = own(net.below(id));
    return towers.length === 0 || above.has(id) ? [] : [{ key: id, name: net.tags.get(id)?.label ?? null, towers, inside: (net.tags.get(id)?.children ?? []).flatMap((c) => tag(c, new Set([...above, id]))) }];
  };
  return { towers: own(world.order), regions: regions.regions.flatMap((r) => region(r.key)), tags: net.roots.flatMap((id) => tag(id, new Set())) };
}

/** The towers of what is ticked (keys of `Choosable`), in the order of the world. */
export function towersOf(all: Choosables, ticked: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  const walk = (list: readonly Choosable[]): void => { for (const c of list) { if (ticked.has(c.key)) for (const id of c.towers) out.add(id); walk(c.inside); } };
  walk(all.regions);
  walk(all.tags);
  return all.towers.filter((id) => out.has(id));
}
