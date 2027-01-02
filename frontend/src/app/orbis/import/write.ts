/**
 * ORBIS IMPORT — FROM THE CHANGED LAYER TO WHAT IS SAVED: places for what is new, the entries, the packs and skeletons that change (all others
 * keep their files), then everything `world/derive.ts` computes for everybody. Its errors come back to the place in the document.
 */

import { newId } from '../../core/ids';
import { newFile, type Change } from '../content/change';
import {
  CHUNK_KIND, CHUNK_TOWERS, PACK_TOWERS, REGION_KIND, WORLD_KIND, type ChunkEntry, type FileRef, type PackFile, type RegionEntry, type SkeletonFile, type SkeletonRow, type WorldEntry
} from '../content/content';
import { towerOf } from '../core/ids';
import type { RegionId, TowerId } from '../core/types';
import { placeNew } from '../place/place';
import { derive, type Derived } from '../world/derive';
import { statesOf } from '../world/firm';
import { filtersOf, mergeRegion, mergeWorld, partsOf } from '../world/stack';
import type { OpenLayer, RegionContent, World } from '../world/world';
import type { Apply } from './apply';
import type { OpenRegion } from './filters';
import type { Region } from './model';
import { same, stable } from './same';

type Pack = RegionEntry['packs'][number];
export interface Written { readonly write: Change['write']; readonly remove: readonly string[]; readonly files: ReadonlyMap<string, string>; readonly derived: Derived; readonly world: World; readonly open: OpenRegion; readonly uses: (region: RegionId) => Iterable<RegionId> }

/** `changedTowers`: towers of which something changed, by id (also gone ones). `reordered`: regions whose towers changed places. */
export async function write(a: Apply, changedTowers: ReadonlySet<TowerId>, reordered: ReadonlySet<RegionId>): Promise<Written> {
  const { filters } = a;
  const { model } = a;
  /* An addition kept under an earlier region of its tower comes to where the tower stands now. */
  const touched = new Set([...changedTowers, ...[...model.wasHome].filter(([t, was]) => (model.home.get(t) ?? was) !== was).map(([t]) => t)]);
  const { L, state } = model;
  const files = new Map<string, string>();
  const changed = new Set<RegionId>([...reordered, ...place(a)]);
  for (const t of touched) for (const r of [model.home.get(t), model.wasHome.get(t)]) if (r !== undefined) changed.add(r);
  for (const id of [...model.fresh.regions, ...model.gone.regions.keys()]) changed.add(id);

  /* -- Packs: a tower stays in its pack; new ones fill up the first with room. ------------------------------ */
  const packs = new Map<RegionId, { readonly refs: Pack[]; readonly made: Map<string, PackFile> }>();
  for (const region of model.regions.values()) {
    const old = region.entry?.data.packs ?? [];
    if (!changed.has(region.id)) { packs.set(region.id, { refs: [...old], made: new Map() }); continue; }
    const here = new Set(region.towers);
    const says = new Map<TowerId, boolean>();
    for (const t of region.towers) says.set(t, model.isOwn(t) || !touched.has(t) || saysSomething(a, t));
    const kept = old.map((p) => ({ ref: p, towers: p.towers.filter((t) => here.has(t) && says.get(t) === true) }));
    const placed = new Set(kept.flatMap((p) => p.towers));
    const late = region.towers.filter((t) => !placed.has(t) && says.get(t) === true && (touched.has(t) || model.contents.has(t)));
    const lists: { ref: Pack | null; towers: TowerId[] }[] = kept;
    for (const t of late) {
      let room = lists.find((p) => p.towers.length < PACK_TOWERS);
      if (room === undefined) lists.push(room = { ref: null, towers: [] });
      room.towers.push(t);
    }
    const made = new Map<string, PackFile>();
    const refs: Pack[] = [];
    for (const [i, p] of lists.entries()) {
      if (p.towers.length === 0) continue;
      if (p.ref !== null && p.towers.length === p.ref.towers.length && !p.towers.some((t) => touched.has(t))) { refs.push(p.ref); continue; }
      const pack: PackFile = { v: 1, towers: await Promise.all(p.towers.map((t) => model.content(t))) };
      const name = `pack ${region.id} ${i + 1}`;
      files.set(name, JSON.stringify(pack));
      const ref: Pack = { ...newFile(name), towers: p.towers };
      made.set(ref.file, pack);
      refs.push(ref);
    }
    packs.set(region.id, { refs, made });
  }

  /* -- The layer as it is to be, and what follows from it ---------------------------------------------------- */
  const top = state.world.layers[state.world.layers.length - 1]!;
  const lower = state.world.layers.slice(0, -1);
  const base = lower[lower.length - 1];
  const data: WorldEntry = { ...a.world, next: model.next, ...(a.world.base === undefined || base === undefined ? {} : { base: { ...a.world.base, state: base.world.state, on: statesOf(lower) } }) };
  const entryOf = (r: Region): RegionEntry => {
    const { refs } = packs.get(r.id)!;
    const had = r.entry?.data;
    return {
      v: 1, ...(r.own === null ? { over: { region: r.id, ...(r.land.length === 0 ? {} : { land: r.land }) } } : { own: r.own }), towers: r.towers.length, packs: refs, ...(had?.reach === undefined ? {} : { reach: had.reach }), uses: had?.uses ?? []
    };
  };
  const rowsOf = (r: Region): SkeletonRow[] => r.towers.flatMap((t) => model.rows.get(t) ?? []);
  const regionOf = new Map<RegionEntry, Region>();
  const layer: OpenLayer = {
    id: L, world: data, chunks: top.chunks, ...(filters.now.size === 0 ? {} : { filters: filters.entries }), ...(a.stories.now.size === 0 ? {} : { stories: a.stories.entries }),
    regions: [...model.regions.values()].map((r) => { const e = entryOf(r); regionOf.set(e, r); return e; }),
    skeleton: Object.fromEntries([...model.regions.values()].map((r) => [r.id, changed.has(r.id) || top.skeleton[r.id] === undefined ? rowsOf(r) : top.skeleton[r.id]!]))
  };
  const world = mergeWorld([...lower, layer]);
  const stale = state.own.regions.size === 0 || state.world.firm < state.world.layers.length;
  const derived = await derive({
    world, before: stale ? null : state.world, changed,
    load: (region, what) => Promise.all(partsOf(world, region).map(async ({ layer: from, entry }) => {
      const mine = from === L ? regionOf.get(entry) : undefined;
      if (what === 'reach') {
        const ref = mine === undefined ? entry.reach : mine.entry?.data.reach;
        return { layer: from, packs: [], ...(ref === undefined ? {} : { reach: await state.file(from, ref, 'reach') }) };
      }
      const made = mine === undefined ? undefined : packs.get(mine.id)!.made;
      return { layer: from, packs: await Promise.all(entry.packs.map((ref) => made?.get(ref.file) ?? state.file(from, ref, 'pack'))) };
    }))
  });

  /** The new contents of a region from all layers. */
  const open = async (region: RegionId): Promise<RegionContent> => mergeRegion(world, region, await Promise.all(partsOf(world, region).map(async ({ layer: from, entry }) => {
    const mine = from === L ? regionOf.get(entry) : undefined, made = mine === undefined ? undefined : packs.get(mine.id)!.made;
    return { layer: from, packs: await Promise.all(entry.packs.map((ref) => made?.get(ref.file) ?? state.file(from, ref, 'pack'))) };
  })));
  if (derived.errors.length === 0) await filters.derive(world, open, touched, stale);

  /* -- What was computed goes into rows and entries ----------------------------------------------------------- */
  const rowed = new Set(changed);
  for (const [id, { height, same: likeBelow }] of derived.heights) {
    const row = model.rows.get(id);
    const at = model.home.get(id) ?? world.towers.get(id)!.region;
    if (row !== undefined && !model.isOwn(id) && likeBelow && row.ways.length === 0 && row.groups.length === 0) model.rows.delete(id);
    else if (row !== undefined) model.rows.set(id, { ...row, height });
    else { model.adding(id, at); model.contents.delete(id); model.rows.set(id, { id, name: '', title: '', ways: [], groups: [], x: 0, y: 0, height, minutes: 0 }); }
    rowed.add(at);
  }
  for (const id of touched) {
    /* Nothing is added any more, and it stands as high as beneath: then the row says nothing. */
    const row = model.isOwn(id) ? undefined : model.rows.get(id);
    if (row !== undefined && row.ways.length === 0 && row.groups.length === 0 && row.height === heightBelow(lower, id)) model.rows.delete(id);
  }
  for (const id of derived.reach.keys()) model.inRegion(id);
  const out: { kind: string; id?: string; data: object }[] = [{ kind: WORLD_KIND, id: state.own.world.id, data }];
  const remove: string[] = [];
  const living = new Map<RegionId, Region>();
  for (const r of model.regions.values()) {
    const refs = packs.get(r.id)?.refs ?? [];
    const packed = new Set(refs.flatMap((p) => p.towers));
    r.towers = r.towers.filter((t) => packed.has(t) || model.rows.has(t));
    const reach = derived.reach.has(r.id) ? derived.reach.get(r.id)! : null;
    const keepsReach = derived.reach.has(r.id) ? reach !== null : r.entry?.data.reach !== undefined;
    if (r.own === null && r.towers.length === 0 && !keepsReach) { if (r.entry !== null) { remove.push(r.entry.id); rowed.add(r.id); } } else living.set(r.id, r);
  }
  for (const r of model.gone.regions.values()) if (r.entry !== null) remove.push(r.entry.id);

  /* -- Skeletons: the chunks in which a row changed ------------------------------------------------------------ */
  const chunkOf = new Map<RegionId, string>();
  for (const [id, c] of state.own.chunks) for (const r of c.data.regions) chunkOf.set(r, id);
  const chunks = new Map([...state.own.chunks].map(([id, c]): [string, { readonly id: string; readonly regions: string[]; towers: number; readonly was: ChunkEntry | null }] =>
    [id, { id, regions: c.data.regions.filter((r) => living.has(r)), towers: c.data.towers, was: c.data }]));
  const write = new Set<string>();
  for (const r of rowed) { const c = chunkOf.get(r); if (c !== undefined && chunks.has(c)) write.add(c); }
  for (const r of living.values()) {
    if (chunkOf.has(r.id) || !r.towers.some((t) => model.rows.has(t))) continue;
    let room = [...chunks.values()].find((c) => c.towers < CHUNK_TOWERS);
    if (room === undefined) chunks.set((room = { id: newId(), regions: [], towers: 0, was: null }).id, room);
    room.regions.push(r.id);
    room.towers += r.towers.length;
    chunkOf.set(r.id, room.id);
    write.add(room.id);
  }
  for (const id of write) {
    const c = chunks.get(id)!;
    if (c.regions.length === 0) { if (c.was !== null) remove.push(id); continue; }
    const skeleton: SkeletonFile = { v: 1, regions: Object.fromEntries(c.regions.map((r) => [r, rowsOf(living.get(r)!)])) };
    if (c.was !== null && same(skeleton.regions, Object.fromEntries(c.was.regions.map((r) => [r, top.skeleton[r] ?? []])))) continue;
    files.set(`skeleton ${id}`, JSON.stringify(skeleton));
    out.push({ kind: CHUNK_KIND, id, data: { v: 1, ...newFile(`skeleton ${id}`), regions: c.regions, towers: Object.values(skeleton.regions).reduce((n, list) => n + list.length, 0) } });
  }

  for (const r of living.values()) {
    if (r.own !== null) r.own = { ...r.own, chunk: chunkOf.get(r.id) ?? r.own.chunk };
    if (!packs.has(r.id)) packs.set(r.id, { refs: [], made: new Map() });
    const { reach: before, ...rest } = entryOf(r);
    let reach: FileRef | undefined = before;
    if (derived.reach.has(r.id)) {
      const file = derived.reach.get(r.id)!;
      reach = file === null ? undefined : newFile(`reach ${r.id}`);
      if (file !== null) files.set(`reach ${r.id}`, file);
    }
    const entry: RegionEntry = { ...rest, ...(reach === undefined ? {} : { reach }), uses: derived.uses.get(r.id) ?? rest.uses };
    if (r.entry === null || stable(entry) !== stable(r.entry.data)) out.push({ kind: REGION_KIND, ...(r.entry === null ? {} : { id: r.entry.id }), data: entry });
  }
  const its = filters.written(), told = a.stories.written();
  for (const [name, text] of told.files) files.set(name, text);
  return {
    write: [...out, ...its.write, ...told.write], remove: [...remove, ...its.remove, ...told.remove], files, derived,
    /* Made anew only if there are any: their lists have changed since. */
    world: filters.now.size === 0 ? world : { ...world, filters: [...world.filters.filter((f) => f.layer !== L), ...filtersOf({ id: L, filters: filters.entries })] },
    open, uses: function* (region) { yield* derived.uses.get(region) ?? []; for (const { entry } of partsOf(world, region)) yield* entry.uses; }
  };
}

/** How high a lower tower stands without this layer: the highest layer beneath that says it. */
function heightBelow(lower: readonly OpenLayer[], id: TowerId): number | undefined {
  for (let i = lower.length - 1; i >= 0; i -= 1) for (const rows of Object.values(lower[i]!.skeleton)) { const row = rows.find((r) => r.id === id); if (row !== undefined) return row.height; }
  return undefined;
}

/** Does this layer still add anything in its pack to a lower tower? */
function saysSomething(a: Apply, id: TowerId): boolean {
  const c = a.model.contents.get(id);
  return c === undefined || c.slides.length + c.entrances.length + c.groups.length + c.questions.length + c.bridges.length + (c.pictures?.length ?? 0) + (c.rests?.length ?? 0) > 0;
}

/** New regions and towers, and those that moved, get their place; everything else keeps the one it has. Back: the regions in which a tower got one. */
function place(a: Apply): RegionId[] {
  const { model } = a;
  const { world, wasHome } = model;
  const movedRegions = new Set([...model.regions.values()].filter((r) => r.own !== null && r.entry?.data.own !== undefined && r.entry.data.own.parent !== r.own.parent).map((r) => r.id));
  for (const id of movedRegions) for (const r of model.regions.values()) if (r.own?.parent === id && !model.fresh.regions.has(r.id)) movedRegions.add(r.id);
  const newRegions = [...model.regions.values()].filter((r) => r.own !== null && (model.fresh.regions.has(r.id) || movedRegions.has(r.id))).sort((x, y) => x.own!.order - y.own!.order || x.own!.n - y.own!.n);
  const towers = [...model.regions.values()].flatMap((r) => r.towers.filter((t) => model.isOwn(t) && (model.fresh.towers.has(t) || wasHome.get(t) !== r.id || movedRegions.has(r.id))).map((t) => ({ id: t, region: r.id })));
  if (newRegions.length === 0 && towers.length === 0) return [];
  const gone = { regions: new Set([...movedRegions, ...model.gone.regions.keys()]), towers: new Set([...model.gone.towers.keys(), ...towers.map((t) => t.id).filter((t) => !model.fresh.towers.has(t))]) };
  /* What is placed anew is not in the world given: `placeNew` would else take the parent it had for one that now lies in none. */
  const still = new Map([...world.regions].filter(([id]) => !gone.regions.has(id)));
  const places = placeNew({ regions: still, top: world.top.filter((id) => still.has(id)), towers: world.towers }, {
    regions: newRegions.map((r) => ({ id: r.id, parent: r.own!.parent })),
    towers: towers.map(({ id, region }) => ({ id, region, needs: [...new Set((model.rows.get(id)?.ways ?? []).flatMap(([, ...needs]) => needs as TowerId[]))] })),
    gone
  });
  const anew = new Set(newRegions.map((r) => r.id));
  for (const [id, land] of places.land) {
    const r = model.inRegion(id);
    if (r.own === null) r.land = [...r.land, ...land]; else r.own = { ...r.own, land: anew.has(id) ? land : [...r.own.land, ...land] };
  }
  for (const [id, p] of places.towers) model.rows.set(id, { ...model.rows.get(id)!, x: p.x, y: p.y });
  return towers.map((t) => t.region);
}

/** What the whole stack says against the change, at the place in the document that caused it. */
export async function stackErrors(a: Apply, { derived, world }: Written): Promise<void> {
  const { report, names, model, places, partial, madeUp } = a;
  /** The place that names a thing, or the tower or region around it; else the first document. */
  const at = (...ids: readonly string[]): { readonly doc: number; readonly path: string } => {
    for (const id of ids) for (const one of [id, towerOf(id), model.home.get(towerOf(id)) ?? '']) { const place = places.get(one); if (place !== undefined) return place; }
    return a.targets[0] ?? { doc: 0, path: '' };
  };
  const ring = async (ids: readonly string[], name: (id: string) => Promise<string> | string): Promise<string> => { const out: string[] = []; for (const id of [...ids, ids[0]!]) out.push(await name(id)); return out.join(' → '); };
  for (const e of derived.errors) {
    if (e.code === 'need-circle') {
      const said = e.towers.find((t) => places.has(t)) ?? e.towers[0]!;
      const from = e.towers.indexOf(said);
      const towers = [...e.towers.slice(from), ...e.towers.slice(0, from)];
      const way = model.rows.get(said)?.ways.find(([, ...needs]) => (needs as string[]).includes(towers[1 % towers.length]!));
      const { doc, path } = way === undefined ? at(said) : places.get(`${said} entrance ${way[0]}`) ?? at(said);
      report.error(doc, path, 'needCircle', { ring: await ring(towers, (t) => names.towerName(t)) });
    } else if (e.code === 'cover-circle') {
      /* The question of a document that closes the circle, else a group of it. */
      const inside = new Set(e.groups);
      let found: { readonly doc: number; readonly path: string } | undefined;
      for (const id of a.towers.keys()) for (const q of (await model.content(id)).questions) {
        if (found === undefined && q.covers.some(([g]) => inside.has(g)) && q.direct.some((g) => inside.has(g))) found = places.get(model.isOwn(id) ? `${id}?${q.n}` : `${id}?${model.L}:${q.n}`);
      }
      const { doc, path } = found ?? at(...e.groups);
      if (e.groups.length > 1 || !report.errors.some((x) => x.code === 'coverOwn')) report.error(doc, path, 'coverCircle', { ring: await ring(e.groups, (g) => names.groupName(g, '')) });
    } else if (e.code === 'no-own-question') {
      const tower = towerOf(e.group);
      const { doc, path } = at(e.group);
      /* A question that could not be read may be the one that is missing here. */
      if (!partial.has(tower) && !madeUp.has(tower) && !report.has(doc, `${places.get(tower)?.path ?? '?'}.questions`)) report.error(doc, path, 'noOwnQuestion', { group: await names.groupName(e.group, tower), tower: names.towerName(tower) });
    } else {
      const { doc, path } = at(e.question);
      report.error(doc, path, 'strayQuestion', { tower: names.towerName(e.tower) });
    }
  }
  /* Whatever else falls away through this change; with other errors it is only their consequence. */
  const known = new Set(model.world.problems.map((p) => `${p.layer} ${p.code} ${p.at} ${p.target}`));
  if (report.errors.length === 0) for (const p of world.problems) {
    if (p.layer !== model.L || known.has(`${p.layer} ${p.code} ${p.at} ${p.target}`) || p.code === 'base-changed') continue;
    const { doc, path } = at(p.at);
    report.error(doc, path, 'stackProblem', { name: names.towerName(p.at), target: names.towerName(p.target) });
  }
}
