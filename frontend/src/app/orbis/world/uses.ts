/**
 * ORBIS — WHO REFERS TO WHAT, ACROSS LAYERS. `RegionEntry.uses` names, for each region of a layer, the other regions it refers to
 * (`usesOf`); from it one sees without opening any content which packs may build on something (`buildsOn`, order section 5:
 * "Deleting or changing in the base").
 */

import type { PackFile, RegionEntry } from '../content/content';
import { layerOf, towerOf } from '../core/ids';
import type { GroupId, LayerId, RegionId, TowerId } from '../core/types';
import type { OpenLayer, World } from './world';

/** What a layer's part of a region refers to: `needs` of its entrances, then everything in its packs. Without the region itself. */
export function usesOf(world: Pick<World, 'towers'>, region: RegionId, needs: Iterable<TowerId>, packs: readonly PackFile[]): RegionId[] {
  const out = new Set<RegionId>();
  const put = (tower: TowerId): void => { const at = world.towers.get(tower)?.region; if (at !== undefined && at !== region) out.add(at); };
  for (const n of needs) put(n);
  for (const pack of packs) for (const t of pack.towers) {
    for (const e of t.entrances) e.needs.forEach(put);
    for (const b of t.bridges) put(b.to);
    for (const q of t.questions) { for (const g of q.direct) put(towerOf(g)); for (const [g] of q.covers) put(towerOf(g)); }
  }
  return [...out].sort();
}

/** One place in another layer that builds on a target. `at`: the tower, region or question there. */
export interface Building {
  readonly layer: LayerId;
  /** The region entry it was found in. */
  readonly region: RegionId;
  /**
   * What would happen without the target. Falls away with all that hangs on it: `region`, `tower` (in the target region), `addition` (to the
   * target tower), `entrance`, `question` (directly on the target), `bridge`. Only falls out of a question's list: `cover`.
   */
  readonly kind: 'region' | 'tower' | 'addition' | 'entrance' | 'question' | 'bridge' | 'cover';
  readonly at: string;
  readonly target: string;
}
/** Region and tower ids look alike, so they come apart. */
export interface Targets { readonly regions?: Iterable<RegionId>; readonly towers?: Iterable<TowerId>; readonly groups?: Iterable<GroupId> }
/** The packs of one region entry of one layer. */
export type LoadPacks = (layer: LayerId, entry: RegionEntry) => Promise<readonly PackFile[]>;

/**
 * Where in other layers something builds on these towers, groups or regions. A region stands for all its towers and subregions.
 *
 * `layers`: every Orbis layer the author can read, in any order, the one being edited among them with its skeleton; for the others the
 * index entries are enough. Packs are opened only where `uses` points to a region of the targets. Of a layer that has not looked
 * since something below it changed (it notes another state of a layer on the way down, `firm.ts`) all packs are opened, because its index may name an
 * earlier region of a tower.
 */
export async function buildsOn(layers: readonly OpenLayer[], targets: Targets, load: LoadPacks): Promise<Building[]> {
  const byId = new Map(layers.map((l) => [l.id, l]));
  const regions = new Set(targets.regions ?? []);
  const towers = new Set(targets.towers ?? []);
  const groups = new Set(targets.groups ?? []);
  /* A region with all in it. */
  const regionOf = new Map<TowerId, RegionId>();
  const kids = new Map<RegionId, RegionId[]>();
  for (const l of layers) {
    for (const e of l.regions) if (e.own?.parent != null) kids.set(e.own.parent, [...(kids.get(e.own.parent) ?? []), `${l.id}:${e.own.n}`]);
    for (const [region, rows] of Object.entries(l.skeleton)) for (const row of rows) if (layerOf(row.id) === l.id) regionOf.set(row.id, region);
  }
  const owners = new Set([...regions, ...towers, ...groups].map((t) => layerOf(towerOf(t))));
  for (const id of regions) for (const kid of kids.get(id) ?? []) if (owners.has(layerOf(kid))) regions.add(kid);
  for (const [tower, region] of regionOf) if (regions.has(region) && owners.has(layerOf(tower))) towers.add(tower);
  const near = new Set(regions);
  let blind = false;
  for (const t of [...towers, ...[...groups].map(towerOf)]) { const at = regionOf.get(t); if (at === undefined) blind = true; else near.add(at); }

  /** Does the layer lie on the owner of a target, and has everybody on the way looked at the present state? */
  const stands = (layer: OpenLayer): 'no' | 'fresh' | 'old' => {
    let old = false;
    const seen = new Set<LayerId>([layer.id]);
    for (let at = layer; ;) {
      const { base } = at.world;
      if (base === undefined) return 'no';
      const below = byId.get(base.library);
      if (below === undefined) return owners.has(base.library) ? 'old' : old ? 'old' : 'no';
      if (seen.has(below.id)) return 'no';
      seen.add(below.id);
      if (layer.world.base!.on?.[below.id.toLowerCase()] !== below.world.state) old = true;
      if (owners.has(below.id)) return old ? 'old' : 'fresh';
      at = below;
    }
  };

  const found: Building[] = [];
  for (const layer of layers) {
    const how = stands(layer);
    if (how === 'no') continue;
    const foreign = (id: string): boolean => layerOf(towerOf(id)) !== layer.id;
    for (const entry of layer.regions) {
      const here = entry.own === undefined ? entry.over!.region : `${layer.id}:${entry.own.n}`;
      const say = (kind: Building['kind'], at: string, target: string): void => { found.push({ layer: layer.id, region: here, kind, at, target }); };
      if (entry.own?.parent != null && foreign(entry.own.parent) && regions.has(entry.own.parent)) say('region', here, entry.own.parent);
      for (const t of new Set(entry.packs.flatMap((p) => p.towers))) {
        if (foreign(t)) { if (towers.has(t)) say('addition', t, t); } else if (foreign(here) && regions.has(here)) say('tower', t, here);
      }
      if (how === 'fresh' && !blind && !near.has(here) && !entry.uses.some((u) => near.has(u))) continue;
      if (entry.packs.length === 0) continue;
      for (const pack of await load(layer.id, entry)) for (const t of pack.towers) {
        /* An addition to a target goes as a whole and is named already. */
        if (towers.has(t.id)) continue;
        const hit = (group: GroupId): string | null => (!foreign(group) ? null : groups.has(group) ? group : towers.has(towerOf(group)) ? towerOf(group) : null);
        for (const e of t.entrances) for (const n of new Set(e.needs)) if (foreign(n) && towers.has(n)) say('entrance', t.id, n);
        for (const b of t.bridges) if (foreign(b.to) && towers.has(b.to)) say('bridge', t.id, b.to);
        for (const q of t.questions) {
          const id = layerOf(t.id) === layer.id ? `${t.id}?${q.n}` : `${t.id}?${layer.id}:${q.n}`;
          const direct = new Set(q.direct.flatMap((g) => hit(g) ?? []));
          for (const one of direct) say('question', id, one);
          for (const one of new Set(q.covers.flatMap(([g]) => hit(g) ?? []))) if (!direct.has(one)) say('cover', id, one);
        }
      }
    }
  }
  return found;
}
