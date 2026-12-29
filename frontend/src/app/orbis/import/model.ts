/**
 * ORBIS IMPORT — THE OPENED LAYER WHILE IT IS BEING CHANGED: its regions, towers and their content as they were (`was…`) and as they are to
 * become. Content is opened only when somebody asks for it. Nothing here judges; `write.ts` makes entries and files of it.
 */

import type { Circle, FileRef, RegionEntry, SkeletonRow, TowerContent } from '../content/content';
import { layerOf } from '../core/ids';
import type { LayerId, RegionId, TowerId } from '../core/types';
import type { World } from '../world/world';
import type { PlanState } from './state';

export type OwnRegion = NonNullable<RegionEntry['own']>;
export interface Region {
  readonly id: RegionId;
  /** As stored; `null`: new. */
  readonly entry: { readonly id: string; readonly data: RegionEntry } | null;
  /** `null`: a region of a lower layer. */
  own: OwnRegion | null;
  /** Land this layer added to a lower region. */
  land: readonly Circle[];
  /** What this layer has here, in order: its own towers and additions to lower ones. */
  towers: readonly TowerId[];
}

export const emptyContent = (id: TowerId): TowerContent => ({ id, slides: [], entrances: [], groups: [], questions: [], bridges: [] });

export class Model {
  readonly L: LayerId;
  readonly regions = new Map<RegionId, Region>();
  readonly gone = { regions: new Map<RegionId, Region>(), towers: new Map<TowerId, RegionId>() };
  readonly fresh = { regions: new Set<RegionId>(), towers: new Set<TowerId>() };
  /** Where this layer keeps what it says about a tower. */
  readonly home = new Map<TowerId, RegionId>();
  readonly wasHome: ReadonlyMap<TowerId, RegionId>;
  readonly rows = new Map<TowerId, SkeletonRow>();
  readonly wasRows: ReadonlyMap<TowerId, SkeletonRow>;
  /** Only what was set anew. */
  readonly contents = new Map<TowerId, TowerContent>();
  private readonly packOf = new Map<TowerId, FileRef>();
  private number: number;
  private inner: number;

  constructor(readonly state: PlanState) {
    const { world, own } = state;
    this.L = world.id;
    const top = world.layers[world.layers.length - 1]!;
    for (const [id, entry] of own.regions) {
      const rows = top.skeleton[id] ?? [];
      const packed = entry.data.packs.flatMap((p) => p.towers.map((t) => { this.packOf.set(t, p); return t; }));
      const towers = rows.map((r) => r.id);
      for (const row of rows) this.rows.set(row.id, row);
      const has = new Set(towers);
      for (const t of packed) if (!has.has(t)) towers.push(t);
      for (const t of towers) this.home.set(t, id);
      this.regions.set(id, { id, entry, own: entry.data.own ?? null, land: entry.data.over?.land ?? [], towers });
    }
    this.wasRows = new Map(this.rows);
    this.wasHome = new Map(this.home);
    const { next } = own.world.data;
    /* One counter for both, so that no tower ever has the id of a region: places and references tell them apart by id alone. */
    this.number = Math.max(next.tower, next.region, 1);
    this.inner = Math.max(next.inner, 1);
  }

  get world(): World { return this.state.world; }
  get next(): { readonly tower: number; readonly region: number; readonly inner: number } { return { tower: this.number, region: this.number, inner: this.inner }; }
  newInner(): number { return this.inner++; }
  isOwn(id: TowerId | RegionId): boolean { return layerOf(id) === this.L; }

  /* -- Regions ------------------------------------------------------------------------------------------- */

  newRegion(own: Omit<OwnRegion, 'n' | 'land' | 'chunk'>): Region {
    const n = this.number++;
    const region: Region = { id: `${this.L}:${n}`, entry: null, own: { n, ...own, land: [], chunk: '' }, land: [], towers: [] };
    this.regions.set(region.id, region);
    this.fresh.regions.add(region.id);
    return region;
  }
  /** What this layer has in a region; for a lower one it is begun when it is needed. */
  inRegion(id: RegionId): Region {
    let region = this.regions.get(id);
    if (region === undefined) this.regions.set(id, region = { id, entry: null, own: null, land: [], towers: [] });
    return region;
  }
  dropRegion(id: RegionId): void {
    const region = this.regions.get(id);
    if (region === undefined) return;
    this.regions.delete(id);
    this.gone.regions.set(id, region);
  }

  /* -- Towers -------------------------------------------------------------------------------------------- */

  newTower(region: RegionId, row: Omit<SkeletonRow, 'id'>): TowerId {
    const id = `${this.L}:${this.number++}`;
    this.rows.set(id, { id, ...row });
    this.contents.set(id, emptyContent(id));
    this.fresh.towers.add(id);
    this.place(id, region);
    return id;
  }
  /** This layer begins to say something about a lower tower, or goes on where the tower stands now. */
  adding(id: TowerId, region: RegionId): void {
    if (!this.home.has(id)) this.contents.set(id, emptyContent(id));
    if (this.home.get(id) !== region) this.place(id, region);
  }
  place(id: TowerId, region: RegionId): void {
    const had = this.home.get(id);
    if (had === region) return;
    if (had !== undefined) { const from = this.regions.get(had); if (from !== undefined) from.towers = from.towers.filter((t) => t !== id); }
    const to = this.inRegion(region);
    to.towers = [...to.towers, id];
    this.home.set(id, region);
  }
  dropTower(id: TowerId): void {
    const at = this.home.get(id);
    if (at === undefined) return;
    const region = this.regions.get(at);
    if (region !== undefined) region.towers = region.towers.filter((t) => t !== id);
    this.home.delete(id);
    this.rows.delete(id);
    this.contents.delete(id);
    this.gone.towers.set(id, at);
  }

  /** What this layer said about a tower before; `null`: nothing. */
  async wasContent(id: TowerId): Promise<TowerContent | null> {
    const ref = this.packOf.get(id);
    if (ref === undefined) return null;
    return (await this.state.file(this.L, ref, 'pack')).towers.find((t) => t.id === id) ?? null;
  }
  async content(id: TowerId): Promise<TowerContent> { return this.contents.get(id) ?? await this.wasContent(id) ?? emptyContent(id); }
}
