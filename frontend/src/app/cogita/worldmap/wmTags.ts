/**
 * 2026-11-22 (Änderungspaket C2) — DIE TAGS AUF DER WELTKARTE: das Netz (`tags.ts`) aus den Einträgen der Welt. Ein Turm trägt die
 * Tags seines Eintrags und die seines Blocks (`"part": "up"`). Einmal je Welt gerechnet. Die Karte zeigt sie als die Linse „Etap"
 * (`regions/rgLenses.ts`); einen gemerkten Ausschnitt gibt es nicht mehr.
 */

import { EMPTY_TAGS, tagNetwork, type TagNetwork, type TagSource } from '../tags';
import type { World } from './wmTypes';

const MEMO = new WeakMap<World, TagNetwork>();

export function worldTags(world: World): TagNetwork {
  const had = MEMO.get(world);
  if (had !== undefined) return had;
  const sources: TagSource[] = [];
  let any = false;
  for (const e of world.entries.values()) {
    const tags = e.refs.filter((r) => r.tag === 'up').map((r) => r.to);
    if (tags.length > 0) any = true;
    sources.push({ id: e.id, label: e.label, tags, kinds: e.kinds });
  }
  if (!any) { MEMO.set(world, EMPTY_TAGS); return EMPTY_TAGS; }
  const own = (id: string) => world.entries.get(id)?.refs.filter((r) => r.tag === 'up').map((r) => r.to) ?? [];
  const towers = [...world.places.values()].map((p) => ({ id: p.id, tags: [...own(p.id), ...(p.block === undefined ? [] : own(p.block))] }));
  const net = tagNetwork(sources, towers);
  MEMO.set(world, net);
  return net;
}
