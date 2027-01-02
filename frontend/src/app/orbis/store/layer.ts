/**
 * ORBIS STORE — ONE LAYER, OPENED (documentation/orbis/ARCHITECTURE.md section 3): its index entries and its skeleton files. A `Layer` is a
 * snapshot that never changes; a save (`save.ts`) gives a new one. What cannot be read stands in `faults` and nowhere else.
 */

import { newId } from '../../core/ids';
import type { Ring } from '../../core/keys';
import { Unreachable } from '../../core/session';
import {
  createLibraryAs, deleteLibrary, libraryNameWith, loadLibraries, newest, openLibraries, ORBIS_KIND, orbisRows, putEntries, sealEntry, type OpenLibrary, type SealedEntry
} from '../../library/library';
import {
  CHUNK_KIND, FILTER_KIND, IMPORT_KIND, ORIGIN_KIND, REGION_KIND, STORY_KIND, WORLD_KIND, type ChunkEntry, type FilterEntry, type RegionEntry, type SkeletonFile, type SkeletonRow, type StoryEntry, type Words, type WorldEntry
} from '../content/content';
import type { LayerId, RegionId } from '../core/types';
import { accessTo, visitorAccess, type Access } from './access';
import { keepLayer, keptLayer, letGo } from './copy';
import { faultOf, several, type Fault } from './faults';
import { AT_ONCE, readJson } from './files';
import { askByName, fallenBehind, higher, settled, type Behind, type Floor } from './older';
import { readChunk, readImport, readRegion, readWorld, type StoredImport } from './read';
import { readSkeleton } from './readContent';
import { readFilter } from './readFilter';
import { readStory } from './readStory';
import { openRows, type RawEntry } from './rows';

export type { RawEntry };

export interface Stored<X> { readonly id: string; readonly version: number; readonly epoch: number; readonly data: X }

export interface Layer {
  readonly library: LayerId;
  readonly areaId: string;
  readonly name: string;
  readonly access: Access;
  readonly writes: boolean;
  /** Read from this device only: the service could not be reached. Nothing can be saved on it. */
  readonly offline: boolean;
  /** The service shows an older state than this device has seen (`olderState`, `older.ts`): only to learn with until somebody decides. */
  readonly older: boolean;
  readonly behind?: Behind;
  /** Then: the newer state as far as this device has it. It is this layer itself, if nothing of it is missing. */
  readonly newer?: Layer;
  /** Numbers of a state that was given up; the next save lies above them. */
  readonly floor?: Floor;
  /** Nothing is hidden from this browser. Saving on a layer that is not whole could lose what it does not see (`Change.despite`). */
  readonly whole: boolean;
  readonly world: Stored<WorldEntry>;
  /** By region id: `<layer>:<n>` for its own, the id of the lower region for additions (`over`). */
  readonly regions: ReadonlyMap<RegionId, Stored<RegionEntry>>;
  /** By entry id, which is what `RegionEntry.own.chunk` names. */
  readonly chunks: ReadonlyMap<string, Stored<ChunkEntry>>;
  /** By entry id, which is the id of the filter; the oldest first, which is the author's order. */
  readonly filters: ReadonlyMap<string, Stored<FilterEntry>>;
  /** By entry id, which is the id of the story; the oldest first. */
  readonly stories: ReadonlyMap<string, Stored<StoryEntry>>;
  /** The newest first. Empty for visitors. */
  readonly imports: readonly Stored<StoredImport>[];
  /** The towers of its own regions, by region id. */
  readonly skeleton: ReadonlyMap<RegionId, readonly SkeletonRow[]>;
  readonly faults: readonly Fault[];
  /** The time of the service when it was read. */
  readonly now: string;
  /** For the store: the entries as stored, the skeleton files by chunk, the faults of reading rows. */
  readonly raw: ReadonlyMap<string, RawEntry>;
  readonly files: ReadonlyMap<string, SkeletonPart>;
  readonly rowFaults: readonly Fault[];
}
export interface SkeletonPart { readonly file: string; readonly value: SkeletonFile | null; readonly faults: readonly Fault[] }
export type LayerOpened = { readonly layer: Layer } | { readonly fault: Fault };

/** The parts of a layer from its raw entries — the only place that understands them. */
function understood(library: string, raw: ReadonlyMap<string, RawEntry>) {
  const faults: Fault[] = [];
  const worlds: Stored<WorldEntry>[] = [];
  const regions = new Map<RegionId, Stored<RegionEntry>>();
  const chunks = new Map<string, Stored<ChunkEntry>>();
  const filters = new Map<string, Stored<FilterEntry>>();
  const stories = new Map<string, Stored<StoryEntry>>();
  const imports: Stored<StoredImport>[] = [];
  /* In the order of their ids (their age), so that every device leaves out the same one of two. */
  for (const one of [...raw.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const about = { library, entry: one.id, kind: one.kind };
    const miss = (detail: string): void => { faults.push({ code: 'part', ...about, detail }); };
    const as = <X>(data: X): Stored<X> => ({ id: one.id, version: one.version, epoch: one.epoch, data });
    if (typeof one.data.v === 'number' && one.data.v > 1) { faults.push({ code: 'newer', ...about }); continue; }
    let known: unknown;
    if (one.kind === WORLD_KIND) { const d = known = readWorld(one.data, miss); if (d !== null) worlds.push(as(d)); }
    else if (one.kind === REGION_KIND) {
      const d = known = readRegion(one.data, miss);
      if (d !== null) {
        const id = d.own === undefined ? d.over!.region : `${library}:${d.own.n}`;
        if (regions.has(id)) faults.push({ code: 'twice', ...about, detail: id }); else regions.set(id, as(d));
      }
    } else if (one.kind === CHUNK_KIND) { const d = known = readChunk(one.data); if (d !== null) chunks.set(one.id, as(d)); }
    else if (one.kind === IMPORT_KIND) { const d = known = readImport(one.data, miss); if (d !== null) imports.push(as(d)); }
    else if (one.kind === FILTER_KIND) { const d = known = readFilter(one.data, library, miss); if (d !== null) filters.set(one.id, as(d)); }
    else if (one.kind === STORY_KIND) { const d = known = readStory(one.data, miss); if (d !== null) stories.set(one.id, as(d)); }
    else if (one.kind === ORIGIN_KIND) known = one.data;
    else { faults.push({ code: 'newer', ...about }); continue; }
    if (known === null) faults.push({ code: 'broken', ...about });
  }
  if (worlds.length > 1) faults.push({ code: 'twoWorlds', library, entry: worlds[1]!.id });
  imports.sort((a, b) => b.data.to - a.data.to || (a.id < b.id ? 1 : -1));
  return { world: worlds[0], regions, chunks, filters, stories, imports, faults };
}

export interface LayerParts {
  readonly access: Access; readonly name: string; readonly offline: boolean; readonly behind?: Behind; readonly floor?: Floor; readonly now: string;
  readonly raw: ReadonlyMap<string, RawEntry>; readonly files: ReadonlyMap<string, SkeletonPart>; readonly rowFaults: readonly Fault[];
}
/** `null`: there is no world entry that can be read. */
export function layerFrom(p: LayerParts): Layer | null {
  const { world: read, faults: said, ...rest } = understood(p.access.library, p.raw);
  if (read === undefined) return null;
  const floor = p.floor === undefined || settled(p.floor, read.data) ? undefined : p.floor;
  /* An import takes its numbers from here: it must not begin below those given out in a state that was given up. */
  const world = floor === undefined ? read : { ...read, data: { ...read.data, next: higher(floor, read.data)!.next } };
  const skeleton = new Map<RegionId, readonly SkeletonRow[]>();
  const faults = [...p.rowFaults, ...said];
  for (const id of rest.chunks.keys()) {
    const part = p.files.get(id);
    if (part === undefined) continue;
    faults.push(...part.faults);
    for (const [region, rows] of Object.entries(part.value?.regions ?? {})) skeleton.set(region, rows);
  }
  return {
    library: p.access.library, areaId: p.access.areaId, name: p.name, access: p.access, writes: p.access.writes && !p.offline && p.behind === undefined, offline: p.offline, older: p.behind !== undefined,
    ...(p.behind === undefined ? {} : { behind: p.behind }), ...(floor === undefined ? {} : { floor }),
    whole: faults.every((f) => f.code === 'part'), world, ...rest, skeleton, faults, now: p.now, raw: p.raw, files: p.files, rowFaults: p.rowFaults
  };
}

/** The skeleton files these entries name; what `had` holds already is not loaded again. */
export async function skeletonFiles(access: Access, raw: ReadonlyMap<string, RawEntry>, had: ReadonlyMap<string, SkeletonPart> = new Map()): Promise<Map<string, SkeletonPart>> {
  const chunks = [...raw.values()].filter((e) => e.kind === CHUNK_KIND);
  const parts = await several(chunks, AT_ONCE, async (entry): Promise<[string, SkeletonPart] | null> => {
    const ref = readChunk(entry.data);
    if (ref === null) return null;
    const before = had.get(entry.id);
    if (before !== undefined && before.file === ref.file && before.value !== null) return [entry.id, before];
    const got = await readJson(access, ref, readSkeleton, entry.epoch);
    return [entry.id, 'fault' in got ? { file: ref.file, value: null, faults: [{ ...got.fault, entry: entry.id }] } : { file: ref.file, value: got.value, faults: got.faults }];
  });
  return new Map(parts.filter((p): p is [string, SkeletonPart] => p !== null));
}

export interface OpenOptions {
  /** Only the index entries, no skeleton files: to look what a layer refers to. */
  readonly index?: boolean;
  /** The way is known already. */
  readonly access?: Access;
}

/** OPEN A LAYER by whatever way this browser has. `ring`: the keys of the account — `null`: nobody is signed in. */
export async function openLayer(ring: Ring | null, id: LayerId, options: OpenOptions = {}): Promise<LayerOpened> {
  const library = id.toLowerCase();
  const copy = await keptLayer(library);
  let access: Access | null;
  let offline = false;
  try { access = options.access ?? await accessTo(ring, library, copy?.since ?? null); } catch (e) {
    if (!(e instanceof Unreachable) || copy === null || (copy.door !== 'visitor')) return { fault: faultOf(e, library) };
    access = visitorAccess(library, copy);
    offline = true;
  }
  if (access === null) { await letGo(ring, library, copy); return { fault: { code: 'noAccess', library } }; }
  /* A copy read by another way may lack what that way does not show. */
  const mine = copy !== null && copy.door === access.door && copy.areaId === access.areaId ? copy : null;
  const rows = new Map<string, SealedEntry>((mine?.rows ?? []).map((r) => [r.entryId, r]));
  let now = mine?.since ?? '';
  let behind: Behind | null = null;
  let floor = copy?.floor;
  if (!offline) {
    try {
      const ours = copy !== null && copy.areaId === access.areaId ? copy : null;
      const [read, named] = await Promise.all([access.entries(mine?.since ?? null), askByName(access, ours, mine !== null)]);
      behind = ours === null ? null : await fallenBehind(access, ours, read, named);
      if (behind === null) for (const r of read.entries) if (r.deletedAt !== null || r.sealed === null) rows.delete(r.entryId); else rows.set(r.entryId, r);
      else { rows.clear(); for (const r of behind.rows) rows.set(r.entryId, r); }
      now = behind?.now ?? read.now;
      if (behind?.settled === true) { behind = null; floor = undefined; }
      /* As long as nobody has decided, the newer copy stays: it is the only thing that still knows which numbers were given out. */
      if (behind !== null && copy!.newer !== true) void keepLayer(library, { ...copy!, newer: true }).catch(() => undefined);
      if (behind === null && (mine === null || read.entries.length > 0 || floor !== copy?.floor || mine.newer === true)) {
        const { door, areaId, nameSealed, nameEpoch } = access;
        void keepLayer(library, { v: 1, door, areaId, nameSealed, nameEpoch, since: now, rows: [...rows.values()], ...(floor === undefined ? {} : { floor }) }).catch(() => undefined);
      }
    } catch (e) {
      const fault = faultOf(e, library);
      if (fault.code === 'noAccess') await letGo(ring, library, copy);
      if (fault.code !== 'offline' || mine === null) return { fault };
      offline = true;
    }
  }
  const key = await access.key(access.nameEpoch).catch(() => undefined);
  const name = key === undefined ? '' : await libraryNameWith(key, { libraryId: access.library, nameSealed: access.nameSealed });
  const way = access, from = async (list: readonly SealedEntry[]): Promise<{ readonly layer: Layer | null; readonly faults: readonly Fault[] }> => {
    const { raw, faults } = await openRows(way, list);
    const files = options.index === true ? new Map<string, SkeletonPart>() : await skeletonFiles(way, raw);
    const rowFaults: Fault[] = behind === null ? faults : [{ code: 'olderState', library }, ...faults];
    return { layer: layerFrom({ access: way, name, offline, now, raw, files, rowFaults, ...(behind === null ? {} : { behind }), ...(floor === undefined ? {} : { floor }) }), faults };
  };
  let newer: Layer | null = null;
  if (behind !== null) {
    /* Learning goes on with what this device has, if nothing of it is missing. */
    newer = (await from(copy!.rows)).layer;
    if (newer !== null && newer.faults.every((f) => f.code === 'olderState' || f.code === 'part')) return { layer: { ...newer, newer } };
  }
  const { layer, faults } = await from([...rows.values()]);
  if (layer !== null) return { layer: newer === null ? layer : { ...layer, newer } };
  /* Without a world entry: say why, the seal first. */
  return { fault: faults.find((f) => f.code === 'locked' || f.code === 'broken') ?? { code: 'noWorld', library } };
}

/** What the service has, of a layer that shows the newer copy (`older`). */
export async function serviceState(layer: Layer): Promise<Layer | null> {
  const { raw, faults } = await openRows(layer.access, layer.behind?.rows ?? []);
  return layerFrom({ access: layer.access, name: layer.name, offline: false, now: layer.now, raw, files: await skeletonFiles(layer.access, raw, layer.files), rowFaults: faults });
}

/** The layers this account may read, with their names. */
export async function myLayers(ring: Ring): Promise<OpenLibrary[]> {
  await loadLibraries();
  return openLibraries(ring, orbisRows());
}

/* -- A new layer ------------------------------------------------------------------------------------------------ */

export type NewWorld = Pick<WorldEntry, 'handle' | 'title' | 'language' | 'audience' | 'viewpoint'> & Partial<Pick<WorldEntry, 'base' | 'shelves'>>;

const plainWords = (words: Words, language: string): string => (typeof words === 'string' ? words : words[language] ?? Object.values(words)[0] ?? '');

/**
 * MAKE A LAYER in an area: the collection, then its world entry. When the second is refused, the empty collection goes again. An interruption
 * between the two leaves a collection without a world (`noWorld`): `startWorld` finishes it. Throws what the service says.
 */
export async function createLayer(ring: Ring, areaId: string, world: NewWorld): Promise<LayerId> {
  const library = newId();
  await createLibraryAs(ring, areaId, library, plainWords(world.title, world.language).trim() || 'Orbis', ORBIS_KIND);
  try { await startWorld(ring, { libraryId: library, areaId }, world); } catch (e) {
    /* Without an answer nobody knows whether the entry is there: then nothing is deleted. */
    if ((e as { verdict?: unknown }).verdict !== 'unsure' && !(e instanceof Unreachable)) await deleteLibrary(library).catch(() => undefined);
    throw e;
  }
  return library;
}

export async function startWorld(ring: Ring, row: { readonly libraryId: string; readonly areaId: string }, world: NewWorld): Promise<void> {
  const data: WorldEntry = {
    v: 1, handle: world.handle, title: world.title, language: world.language, audience: world.audience, viewpoint: world.viewpoint,
    ...(world.base === undefined ? {} : { base: world.base }), shelves: world.shelves ?? [], state: 0, next: { tower: 1, region: 1, inner: 1 }
  };
  const { epoch, key } = await newest(ring, row.areaId);
  const id = newId();
  const sealed = await sealEntry(key, { v: 1, id, kind: WORLD_KIND, data: { ...data, of: row.libraryId.toLowerCase() } });
  await putEntries(row.libraryId, [{ entryId: id, kind: WORLD_KIND, epoch, sealed, version: 0 }]);
}
