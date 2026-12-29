/**
 * ORBIS — PLACES FOR NEW THINGS (order 4.1): the author gives none, so the import asks here once and stores the answer. What has a
 * place keeps it. The same world and the same new things always give the same places.
 *
 * Works in the world as the author of this layer sees it, that is with everything beneath. A region of a lower layer that has no
 * more room gets its further circle too, but as an addition of this layer (`RegionEntry.over.land`), so nothing is written below.
 *
 * Height is a hint only: within a region the towers on the ground stand towards its outer side (on a continent: the coast), what
 * builds on them further in and near what it needs.
 */

import { walk } from '../core/circle';
import type { RegionId, TowerId } from '../core/types';
import type { World } from '../world/world';
import { Ground, moved, type Gone } from './ground';
import { layout, type Laid, type NewRegion } from './layout';
import { chance, direction, middleOf, more, type Circle, type Point } from './shapes';

export interface NewThings {
  /** In the author's order. A region that moved into another one is new as well (then it stands in `gone` too), with all its subregions and towers. */
  readonly regions: readonly { readonly id: RegionId; readonly parent: RegionId | null }[];
  readonly towers: readonly { readonly id: TowerId; readonly region: RegionId; /** Across all entrances. */ readonly needs: readonly TowerId[] }[];
  /** What of `world` no longer counts: deleted, or moved and therefore among the new things. */
  readonly gone?: Gone;
}
export interface Places {
  /** Circles to add: all of a new region, further ones of one that was there (of this layer or of one beneath). */
  readonly land: ReadonlyMap<RegionId, readonly Circle[]>;
  readonly towers: ReadonlyMap<TowerId, Point>;
}

export function placeNew(world: Pick<World, 'regions' | 'top' | 'towers'>, things: NewThings): Places {
  const ground = new Ground({ regions: world.regions, top: world.top, towers: world.towers, gone: things.gone });
  const land = new Map<RegionId, Circle[]>();

  /* 1. Regions: each new part of the tree as a whole. */
  const known = new Map(things.regions.map((r) => [r.id, r]));
  const kids = new Map<RegionId, RegionId[]>();
  const roots: RegionId[] = [];
  for (const r of known.values()) {
    if (r.parent === null || !known.has(r.parent)) roots.push(r.id);
    else { const list = kids.get(r.parent); if (list === undefined) kids.set(r.parent, [r.id]); else list.push(r.id); }
  }
  const count = new Map<RegionId, number>();
  for (const t of things.towers) count.set(t.region, (count.get(t.region) ?? 0) + 1);
  const tree = (id: RegionId): NewRegion => ({ id, towers: count.get(id) ?? 0, regions: (kids.get(id) ?? []).map(tree) });
  const put = (laid: Laid, parent: RegionId | null, by: Point): void => {
    const mine = moved(laid.land, by);
    land.set(laid.id, mine);
    ground.found(laid.id, parent, mine);
    for (const kid of laid.regions) put(kid.laid, laid.id, { x: by.x + kid.by.x, y: by.y + kid.by.y });
  };
  for (const root of roots) {
    const { parent } = known.get(root)!;
    const laid = layout(tree(root));
    /* Beside its siblings: around the middle of what lies there already. */
    const beside = (parent === null ? world.top : world.regions.get(parent)?.regions ?? []).filter((r) => things.gone?.regions?.has(r) !== true).flatMap((r) => world.regions.get(r)?.land ?? []);
    const fresh = roots.filter((r) => known.get(r)!.parent === parent).flatMap((r) => land.get(r) ?? []);
    const wish = beside.length + fresh.length > 0 ? middleOf([...beside, ...fresh]) : parent === null ? { x: 0, y: 0 } : middleOf(ground.landOf(parent));
    put(laid, parent, ground.spotFor(parent, laid.land, wish, chance(root)));
  }

  /* 2. Towers, what they need first. */
  const parentOf = (id: RegionId): RegionId | null => known.get(id)?.parent ?? world.regions.get(id)?.parent ?? null;
  const mine = new Map(things.towers.map((t) => [t.id, t]));
  const order = walk(mine.keys(), (id) => mine.get(id)!.needs.filter((n) => mine.has(n))).order.slice();
  if (order.length < mine.size) { const seen = new Set(order); for (const id of mine.keys()) if (!seen.has(id)) order.push(id); }
  const places = new Map<TowerId, Point>();
  const where = (id: TowerId): Point | undefined => places.get(id) ?? (things.gone?.towers?.has(id) === true ? undefined : world.towers.get(id));
  const regionOf = (id: TowerId): RegionId | undefined => mine.get(id)?.region ?? world.towers.get(id)?.region;
  /** How many steps a tower stands above the ground within its region. */
  const steps = new Map<TowerId, number>();
  const deepest = new Map<RegionId, number>();
  for (const id of order) {
    const t = mine.get(id)!;
    let most = 0;
    for (const n of t.needs) if (regionOf(n) === t.region) most = Math.max(most, (steps.get(n) ?? 0) + 1);
    steps.set(id, most);
    deepest.set(t.region, Math.max(deepest.get(t.region) ?? 0, most));
  }
  /* New land was measured for its towers already. */
  for (const [region, n] of count) if (!known.has(region)) ground.prepare(region, n);
  const frames = new Map<RegionId, { readonly middle: Circle; readonly out: Point }>();
  const frameOf = (region: RegionId): { readonly middle: Circle; readonly out: Point } => {
    const had = frames.get(region);
    if (had !== undefined) return had;
    const middle = middleOf(ground.landOf(region));
    const parent = parentOf(region);
    const from = parent === null ? null : middleOf(ground.landOf(parent));
    const far = from === null ? 0 : Math.sqrt((middle.x - from.x) ** 2 + (middle.y - from.y) ** 2);
    const frame = { middle, out: from === null || far < middle.r * 0.2 ? direction(chance(region)) : { x: (middle.x - from.x) / far, y: (middle.y - from.y) / far } };
    frames.set(region, frame);
    return frame;
  };
  for (const id of order) {
    const t = mine.get(id)!;
    const { middle, out } = frameOf(t.region);
    const seed = chance(id);
    const along = middle.r * (0.7 - (1.3 * steps.get(id)!) / Math.max(1, deepest.get(t.region)!));
    const aside = middle.r * 0.75 * (more(seed, 91) * 2 - 1);
    let x = middle.x + out.x * along - out.y * aside;
    let y = middle.y + out.y * along + out.x * aside;
    const near = [...new Set(t.needs)].filter((n) => regionOf(n) === t.region).flatMap((n) => where(n) ?? []);
    if (near.length > 0) {
      x = 0.3 * x + (0.7 * near.reduce((s, p) => s + p.x, 0)) / near.length;
      y = 0.3 * y + (0.7 * near.reduce((s, p) => s + p.y, 0)) / near.length;
    }
    places.set(id, ground.settle(t.region, { x, y }, seed));
  }

  /* 3. What was grown, and back from where a region of this layer is only shown (`WorldRegion.aside`) to where it is stored. */
  for (const [region, circles] of ground.added) land.set(region, [...(land.get(region) ?? []), ...circles]);
  const shown = (region: RegionId | null | undefined): Point | undefined => {
    for (let at = region; at != null; at = parentOf(at)) { const by = world.regions.get(at)?.aside; if (by !== undefined && things.gone?.regions?.has(at) !== true) return by; }
    return undefined;
  };
  for (const [region, circles] of land) { const by = shown(region); if (by !== undefined) land.set(region, moved(circles, { x: -by.x, y: -by.y })); }
  for (const [id, p] of places) { const by = shown(mine.get(id)!.region); if (by !== undefined) places.set(id, { x: p.x - by.x, y: p.y - by.y }); }
  return { land, towers: places };
}
