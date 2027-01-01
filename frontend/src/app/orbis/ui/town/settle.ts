/**
 * ORBIS TOWN — AFTER AN IMPORT the new houses get their place at once, where the world keeps its places: what comes later can then move none of them.
 * If it does not work, nothing is lost: the view works places out for them, and the town's own panel offers to keep them.
 */

import type { Layer } from '../../store/layer';
import { layersOf, type Stack } from '../../store/openStack';
import { TownStore } from '../../store/town';
import { mergeWorld } from '../../world/stack';
import { mapIndex } from '../map/model';
import { townWorldOf } from './cities';
import { factsOf } from './facts';
import { kindOf } from './houses';
import { complete, keptFrom, pack, unpack, type KeptTown } from './kept';
import type { MapIndex } from '../map/model';
import type { TownPlan } from './plan';
import { planAll } from './planner';

export const kindIn = (index: MapIndex) => (id: string, plan: TownPlan) => kindOf(factsOf(index, id, plan.plots[plan.at.get(id)!]!.far / Math.max(1, ...plan.plots.map((p) => p.far))));

/** The layer as it is afterwards. */
export async function settleNew(stack: Stack): Promise<Layer> {
  const store = new TownStore(stack), { head } = store; if (!store.mine || head === null) return store.layer;
  const raw = await store.read(head), kept: KeptTown | null = raw === null ? null : unpack(head, raw); if (kept === null) return store.layer;
  const index = mapIndex(mergeWorld(layersOf(stack))), town = townWorldOf(index, kept.level, kept); if (complete(index.world, kept, town)) return store.layer;
  const plans = await planAll(town, kept, kept.variant); if (plans === null) return store.layer;
  await store.keep({ ...pack(keptFrom(town, plans, kept.variant, kindIn(index))), grown: true });
  return store.layer;
}
