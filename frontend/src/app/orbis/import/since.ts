/**
 * ORBIS IMPORT — WHAT CHANGED SINCE THE STATE A DOCUMENT NAMES, read from the last imports: each keeps the entries as they stood before it. It
 * reaches back as far as imports are kept (`UNDO_KEPT`); what is older, or cannot be read any more, is said to be unknown.
 */

import { CHUNK_KIND, FILTER_KIND, REGION_KIND, STORY_KIND, WORLD_KIND, type ChunkEntry, type RegionEntry, type SkeletonRow, type TowerContent, type WorldEntry } from '../content/content';
import { layerOf } from '../core/ids';
import type { RegionId, TowerId } from '../core/types';
import { storedFilter } from '../store/readFilter';
import type { PlanState } from './state';
import { same } from './same';

export interface Since {
  readonly from: number;
  readonly now: number;
  /** Regions and towers that are new, other than then, or gone; by name. */
  readonly regions: ReadonlyMap<RegionId, string>;
  readonly towers: ReadonlyMap<TowerId, string>;
  /** By the id of their entry. */
  readonly filters: ReadonlyMap<string, string>;
  readonly stories: ReadonlyMap<string, string>;
  readonly world: boolean;
  /** Everything is in it. */
  readonly complete: boolean;
}
interface Then { readonly world: WorldEntry | null; readonly regions: ReadonlyMap<RegionId, RegionEntry>; readonly rows: ReadonlyMap<TowerId, SkeletonRow> }

export async function changedSince(state: PlanState, from: number): Promise<Since> {
  const { own, world } = state;
  const L = world.id;
  const now = own.world.data.state;
  const nothing: Since = { from, now, regions: new Map(), towers: new Map(), filters: new Map(), stories: new Map(), world: false, complete: false };
  /* The newest first; the oldest one after that state has the last word on how an entry stood. */
  const later = own.imports.filter((i) => i.data.to > from).sort((a, b) => b.data.to - a.data.to);
  const oldest = later[later.length - 1];
  if (oldest === undefined) return nothing;
  try {
    const before = new Map<string, unknown>();
    for (const { data } of later) {
      const list = data.rest === undefined ? data.before : (await state.file(L, data.rest, 'before')).before;
      for (const b of list) before.set(b.id, b.data === null ? null : { kind: b.kind, data: b.data });
    }
    const then = await stood(state, before);
    const regions = new Map<RegionId, string>();
    const towers = new Map<TowerId, string>();
    const names = new Map<TowerId, string>([...world.towers].map(([id, t]) => [id, t.name]));
    for (const [id, r] of then.rows) if (r.name !== '' && !names.has(id)) names.set(id, r.name);
    const top = world.layers[world.layers.length - 1]!;
    const rows = new Map(Object.values(top.skeleton).flatMap((list) => list.map((r) => [r.id, r] as const)));
    for (const id of new Set([...then.regions.keys(), ...own.regions.keys()])) {
      const old = then.regions.get(id);
      const present = own.regions.get(id)?.data;
      const plain = (r: RegionEntry | undefined): unknown => (r?.own === undefined ? null : { ...r.own, land: 0, chunk: 0 });
      if (!same(plain(old), plain(present))) regions.set(id, present?.own?.name ?? old?.own?.name ?? world.regions.get(id)?.name ?? id);
      const hashes = new Set((present?.packs ?? []).map((p) => p.hash));
      const had = new Set((old?.packs ?? []).map((p) => p.hash));
      const open = async (r: RegionEntry | undefined, not: ReadonlySet<string>): Promise<Map<TowerId, TowerContent>> =>
        new Map((await Promise.all((r?.packs ?? []).filter((p) => !not.has(p.hash)).map((p) => state.file(L, p, 'pack')))).flatMap((p) => p.towers.map((t) => [t.id, t] as const)));
      const [a, b] = [await open(old, hashes), await open(present, had)];
      for (const t of new Set([...a.keys(), ...b.keys()])) if (!same(a.get(t), b.get(t))) towers.set(t, names.get(t) ?? t);
    }
    const said = (r: SkeletonRow | undefined): unknown => (r === undefined ? null : [r.name, r.title, r.minutes, r.ways, r.groups]);
    for (const id of new Set([...then.rows.keys(), ...rows.keys()])) if (layerOf(id) === L && !same(said(then.rows.get(id)), said(rows.get(id)))) towers.set(id, names.get(id) ?? id);
    const plain = (w: WorldEntry | null): unknown => (w === null ? null : [w.title, w.language, w.audience, w.viewpoint, w.spacing ?? null, w.cityLevel ?? null, w.shelves]);
    const filters = new Map<string, string>(), stories = new Map<string, string>();
    for (const [id, one] of before) {
      const { kind, data } = (one ?? {}) as { readonly kind?: string; readonly data?: Record<string, unknown> };
      const told = own.stories.get(id)?.data;
      if (kind === STORY_KIND ? !same(told ?? null, bare(data)) : told !== undefined) stories.set(id, told?.name ?? String(data?.name ?? id));
      const present = own.filters.get(id)?.data;
      if (kind === FILTER_KIND ? !same(present === undefined ? null : storedFilter(present, L), bare(data)) : present !== undefined) filters.set(id, present?.name ?? String(data?.name ?? id));
    }
    return { from, now, regions, towers, filters, stories, world: then.world !== null && !same(plain(then.world), plain(own.world.data)), complete: oldest.data.from <= from };
  } catch { return nothing; }
}

/** Without what the store writes into every entry. */
const bare = (data: Record<string, unknown> | undefined): unknown => { const { of: _, stamp: __, ...rest } = data ?? {}; return rest; };

/** The index as it stood: the entries of now, with those that were other put back. */
async function stood(state: PlanState, before: ReadonlyMap<string, unknown>): Promise<Then> {
  const { own, world } = state;
  const regions = new Map<RegionId, RegionEntry>();
  const chunks: ChunkEntry[] = [];
  const rows = new Map<TowerId, SkeletonRow>();
  let was: WorldEntry | null = null;
  const put = (data: RegionEntry): void => { regions.set(data.own === undefined ? data.over!.region : `${world.id}:${data.own.n}`, data); };
  for (const r of own.regions.values()) if (!before.has(r.id)) put(r.data);
  const top = world.layers[world.layers.length - 1]!;
  for (const [id, c] of own.chunks) if (!before.has(id)) for (const r of c.data.regions) for (const row of top.skeleton[r] ?? []) rows.set(row.id, row);
  for (const one of before.values()) {
    if (one === null) continue;
    const { kind, data } = one as { readonly kind: string; readonly data: unknown };
    if (kind === REGION_KIND) put(data as RegionEntry); else if (kind === CHUNK_KIND) chunks.push(data as ChunkEntry); else if (kind === WORLD_KIND) was = data as WorldEntry;
  }
  for (const c of chunks) for (const list of Object.values((await state.file(world.id, c, 'skeleton')).regions)) for (const row of list) rows.set(row.id, row);
  return { world: was, regions, rows };
}
