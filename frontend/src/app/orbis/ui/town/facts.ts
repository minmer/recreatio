/** ORBIS TOWN — WHAT THE WORLD KNOWS OF A TOWER, as far as its house shows it (pure). `out`: how far from the market it stands, 0 to 1. */

import type { MapIndex } from '../map/model';
import type { HouseFacts } from './houses';

export function factsOf(index: MapIndex, id: string, out: number): HouseFacts {
  const { world } = index, t = world.towers.get(id)!, needs = new Set(t.entrances.flatMap((e) => e.needs)), abroad = new Set([...needs].map((n) => world.towers.get(n)?.region).filter((r) => r !== undefined && r !== t.region));
  return { id, needs: t.entrances.some((e) => e.needs.length === 0) ? 0 : needs.size, abroad: abroad.size, above: (world.above.get(id) ?? []).length, groups: t.groups.length, height: t.height, minutes: t.minutes, out };
}
