/**
 * ORBIS STORE — ONE LAYER, OPENED (documentation/orbis/ARCHITECTURE.md section 3): its index entries and its skeleton files. A `Layer` is a
 * snapshot that never changes; a save (`save.ts`) gives a new one. What cannot be read stands in `faults` and nowhere else.
 */

import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import type { Ring } from '../../core/keys';
import { Unreachable } from '../../core/session';
import {
  createLibraryAs, deleteLibrary, libraryNameWith, loadLibraries, newest, openEntry, openLibraries, ORBIS_KIND, orbisRows, putEntries, sealEntry, type OpenLibrary, type SealedEntry
} from '../../library/library';
import {
  CHUNK_KIND, IMPORT_KIND, REGION_KIND, WORLD_KIND, type ChunkEntry, type RegionEntry, type SkeletonFile, type SkeletonRow, type Words, type WorldEntry
} from '../content/content';
import type { LayerId, RegionId } from '../core/types';
import { accessTo, visitorAccess, type Access } from './access';
import { dropLayer, keepLayer, keptLayer } from './copy';
import { faultOf, several, type Fault } from './faults';
import { AT_ONCE, readJson } from './files';
import { readChunk, readImport, readRegion, readWorld, type StoredImport } from './read';
import { readSkeleton } from './readContent';

/** An entry as it is stored, not yet understood: unknown fields are still there. */
export interface RawEntry { readonly id: string; readonly kind: string; readonly version: number; readonly epoch: number; readonly data: Record<string, unknown> }
export interface Stored<X> { readonly id: string; readonly version: number; readonly epoch: number; readonly data: X }

export interface Layer {
  readonly library: LayerId;
  readonly areaId: string;
  readonly name: string;
  readonly access: Access;
  readonly writes: boolean;
  /** Read from this device only: the service could not be reached. Nothing can be saved on it. */
  readonly offline: boolean;
  /** Nothing is hidden from this browser. Saving on a layer that is not whole could lose what it does not see (`Change.despite`). */
  readonly whole: boolean;
  readonly world: Stored<WorldEntry>;
  /** By region id: `<layer>:<n>` for its own, the id of the lower region for additions (`over`). */
  readonly regions: ReadonlyMap<RegionId, Stored<RegionEntry>>;
  /** By entry id, which is what `RegionEntry.own.chunk` names. */
  readonly chunks: ReadonlyMap<string, Stored<ChunkEntry>>;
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
    else { faults.push({ code: 'newer', ...about }); continue; }
    if (known === null) faults.push({ code: 'broken', ...about });
  }
  if (worlds.length > 1) faults.push({ code: 'twoWorlds', library, entry: worlds[1]!.id });
  imports.sort((a, b) => b.data.to - a.data.to || (a.id < b.id ? 1 : -1));
  return { world: worlds[0], regions, chunks, imports, faults };
}

export interface LayerParts {
  readonly access: Access; readonly name: string; readonly offline: boolean; readonly now: string;
  readonly raw: ReadonlyMap<string, RawEntry>; readonly files: ReadonlyMap<string, SkeletonPart>; readonly rowFaults: readonly Fault[];
}
/** `null`: there is no world entry that can be read. */
export function layerFrom(p: LayerParts): Layer | null {
  const { world, faults: said, ...rest } = understood(p.access.library, p.raw);
  if (world === undefined) return null;
  const skeleton = new Map<RegionId, readonly SkeletonRow[]>();
  const faults = [...p.rowFaults, ...said];
  for (const id of rest.chunks.keys()) {
    const part = p.files.get(id);
    if (part === undefined) continue;
    faults.push(...part.faults);
    for (const [region, rows] of Object.entries(part.value?.regions ?? {})) skeleton.set(region, rows);
  }
  return {
    library: p.access.library, areaId: p.access.areaId, name: p.name, access: p.access, writes: p.access.writes && !p.offline, offline: p.offline,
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
  if (access === null) { void dropLayer(library).catch(() => undefined); return { fault: { code: 'noAccess', library } }; }
  /* A copy read by another way may lack what that way does not show. */
  const mine = copy !== null && copy.door === access.door && copy.areaId === access.areaId ? copy : null;
  const rows = new Map<string, SealedEntry>((mine?.rows ?? []).map((r) => [r.entryId, r]));
  let now = mine?.since ?? '';
  if (!offline) {
    try {
      const read = await access.entries(mine?.since ?? null);
      for (const r of read.entries) if (r.deletedAt !== null || r.sealed === null) rows.delete(r.entryId); else rows.set(r.entryId, r);
      now = read.now;
      if (mine === null || read.entries.length > 0) {
        const { door, areaId, nameSealed, nameEpoch } = access;
        void keepLayer(library, { v: 1, door, areaId, nameSealed, nameEpoch, since: now, rows: [...rows.values()] }).catch(() => undefined);
      }
    } catch (e) {
      const fault = faultOf(e, library);
      if (fault.code === 'noAccess') void dropLayer(library).catch(() => undefined);
      if (fault.code !== 'offline' || mine === null) return { fault };
      offline = true;
    }
  }
  const { raw, faults } = await openRows(access, [...rows.values()]);
  const files = options.index === true ? new Map<string, SkeletonPart>() : await skeletonFiles(access, raw);
  const key = await access.key(access.nameEpoch).catch(() => undefined);
  const name = key === undefined ? '' : await libraryNameWith(key, { libraryId: access.library, nameSealed: access.nameSealed });
  const layer = layerFrom({ access, name, offline, now, raw, files, rowFaults: faults });
  if (layer !== null) return { layer };
  /* Without a world entry: say why, the seal first. */
  return { fault: faults.find((f) => f.code === 'locked' || f.code === 'broken') ?? { code: 'noWorld', library } };
}

async function openRows(access: Access, rows: readonly SealedEntry[]): Promise<{ readonly raw: Map<string, RawEntry>; readonly faults: Fault[] }> {
  const keys = new Map<number, Uint8Array>();
  for (const epoch of new Set(rows.map((r) => r.epoch))) { const key = await access.key(epoch).catch(() => undefined); if (key !== undefined) keys.set(epoch, key); }
  const raw = new Map<string, RawEntry>();
  const faults: Fault[] = [];
  const docs = await several(rows, 32, (row) => openEntry(keys, row));
  rows.forEach((row, at) => {
    const doc = docs[at];
    if (doc != null && isObject(doc.data)) raw.set(row.entryId, { id: row.entryId, kind: row.kind, version: row.version, epoch: row.epoch, data: doc.data });
    else faults.push({ code: keys.has(row.epoch) ? 'broken' : 'locked', library: access.library, entry: row.entryId, kind: row.kind });
  });
  return { raw, faults };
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
  const sealed = await sealEntry(key, { v: 1, id, kind: WORLD_KIND, data: data as unknown as Record<string, unknown> });
  await putEntries(row.libraryId, [{ entryId: id, kind: WORLD_KIND, epoch, sealed, version: 0 }]);
}
