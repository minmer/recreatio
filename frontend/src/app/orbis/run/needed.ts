/** ORBIS — READING THE FACTS OF ANSWERED QUESTIONS that are not known yet (`asked.ts`): region by region, those in sight first, in slices. */

import { towerOf } from '../core/ids';
import type { QuestionId, RegionId, TowerId } from '../core/types';
import type { World } from '../world/world';
import { Piece } from './pieces';
import type { Loaded, Shelf } from './shelf';

/** Regions read at the same time in the background. */
const AT_ONCE = 3;

export interface Reading {
  readonly world: World;
  readonly shelf: Shelf;
  readonly need: ReadonlySet<QuestionId>;
  readonly inSight: (tower: TowerId) => boolean;
  readonly closed: () => boolean;
  /** Its region is not in this world any more. */
  readonly gone: (question: QuestionId) => void;
  readonly loaded: (loaded: Loaded) => void;
  /** Files that could not be read; what they concern waits. */
  readonly failed: (faults: Loaded['faults']) => void;
}

export async function readNeeded(r: Reading): Promise<void> {
  const failed = new Set<RegionId>();
  while (r.need.size > 0 && !r.closed()) {
    const regions = new Map<RegionId, TowerId>();
    const piece = new Piece();
    for (const id of [...r.need]) {
      const tower = towerOf(id), region = r.world.towers.get(tower)?.region;
      if (region === undefined) { r.gone(id); continue; }
      if (!failed.has(region) && (!regions.has(region) || r.inSight(tower))) regions.set(region, tower);
    }
    if (regions.size === 0) break;
    while (regions.size > 0 && !r.closed()) {
      const now = [...regions].filter(([, t]) => r.inSight(t)).slice(0, AT_ONCE);
      for (const one of regions) { if (now.length >= AT_ONCE) break; if (!now.includes(one)) now.push(one); }
      await Promise.all(now.map(async ([region]) => {
        regions.delete(region);
        const loaded = await r.shelf.region(region);
        const bad = loaded.faults.filter((f) => f.code !== 'part');
        if (bad.length > 0) { failed.add(region); r.failed(bad); }
        else r.loaded(loaded); /* also when it came from the shelf */
      }));
      await piece.rest();
    }
  }
}
