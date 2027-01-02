/**
 * ORBIS STORE — WHAT IS GONE when somebody goes on with the older state of the service (`older.ts`, DECISIONS D84): how many towers and
 * questions only this device still has, and the newer copy as documents of the import, so that they can come back.
 */

import type { FileRef, PackFile, RegionEntry, Words } from '../content/content';
import { questionId } from '../core/ids';
import type { QuestionId, RegionId, TowerId } from '../core/types';
import { exportedRegions, exportFilters, exportStories, exportRegion, exportWorld, type OrbisDocument } from '../import/export';
import { areaKeyAt } from '../../chat/chat';
import type { Ring } from '../../core/keys';
import { libraryNameWith, type LibraryRow } from '../../library/library';
import { accessTo, memberAccess } from './access';
import { keptLayer, keptLayers, stillMine } from './copy';
import { several } from './faults';
import { AT_ONCE, readJson } from './files';
import { mergeWorld } from '../world/stack';
import { layerFrom, serviceState, skeletonFiles, type Layer } from './layer';
import { Contents, layersOf, stackOn, type Stack } from './openStack';
import { planState } from './planState';
import { readPack } from './readContent';
import { openRows } from './rows';

export interface Lost {
  /** In the newer state, not in the service's. */
  readonly towers: number;
  readonly questions: number;
  /** Regions that say something else there: what was changed in them is gone too. */
  readonly regions: number;
  /** Something could not be compared: these are the least, it may be more. */
  readonly atLeast: boolean;
}

const packsOf = (layer: Layer): Map<string, { readonly ref: FileRef; readonly epoch: number }> =>
  new Map([...layer.regions.values()].flatMap((r) => r.data.packs.map((ref) => [ref.hash, { ref, epoch: r.epoch }] as const)));
const towersIn = (layer: Layer): Set<TowerId> => new Set([...layer.skeleton.values()].flat().map((row) => row.id));
const said = (entry: RegionEntry | undefined): string => (entry === undefined ? '' : JSON.stringify([entry.own, entry.over, entry.packs.map((p) => p.hash)]));

/** `null`: the newer state cannot be read here at all. */
export async function whatIsLost(layer: Layer): Promise<Lost | null> {
  const { newer } = layer;
  if (newer === undefined) return null;
  const service = await serviceState(layer);
  if (service === null) return null;
  const has = towersIn(service);
  let atLeast = [...newer.faults, ...service.faults].some((f) => f.code !== 'olderState' && f.code !== 'part');

  /* Only the files that are not the same in both. */
  const [mine, theirs] = [packsOf(newer), packsOf(service)];
  const questions = async (from: ReturnType<typeof packsOf>, other: ReturnType<typeof packsOf>): Promise<Set<QuestionId>> => {
    const out = new Set<QuestionId>();
    await several([...from].filter(([hash]) => !other.has(hash)), AT_ONCE, async ([, { ref, epoch }]) => {
      const got = await readJson<PackFile>(layer.access, ref, readPack, epoch);
      if ('fault' in got) { atLeast = true; return; }
      for (const tower of got.value.towers) for (const q of tower.questions) out.add(questionId(tower.id, q.n, layer.library));
    });
    return out;
  };
  const [now, then] = [await questions(mine, theirs), await questions(theirs, mine)];
  return {
    towers: [...towersIn(newer)].filter((id) => !has.has(id)).length, questions: [...now].filter((id) => !then.has(id)).length,
    regions: [...newer.regions].filter(([id, r]) => said(r.data) !== said(service.regions.get(id)?.data)).length, atLeast
  };
}

/**
 * A WORLD THE SERVICE DOES NOT HAVE, although its area is open to this account: deleted, or made after the backup from which the service was
 * restored. What this device has of it, to be taken out (`newerCopy`). `null`: nothing, or the service has it, or cannot say now.
 */
export async function onlyHere(ring: Ring | null, library: string): Promise<{ readonly stack: Stack; readonly layer: Layer } | null> {
  const copy = ring === null ? null : await keptLayer(library);
  if (ring === null || copy === null || copy.door !== 'member') return null;
  if (await accessTo(ring, library).catch(() => 'later') !== null || !await stillMine(ring, copy.areaId)) return null;
  const access = memberAccess(ring, { libraryId: library.toLowerCase(), areaId: copy.areaId, nameSealed: copy.nameSealed, epoch: copy.nameEpoch, writes: false } as LibraryRow);
  const { raw, faults } = await openRows(access, copy.rows);
  const layer = layerFrom({ access, name: '', offline: true, now: copy.since, raw, files: await skeletonFiles(access, raw), rowFaults: faults });
  if (layer === null) return null;
  const mine: Layer = { ...layer, newer: layer };
  return { stack: await stackOn(ring, mine), layer: mine };
}

/** The same as a list, with their names: `listed` the service has, `areas` this account may write in. */
export async function leftHere(ring: Ring, listed: readonly string[], areas: readonly string[]): Promise<{ readonly library: string; readonly name: string }[]> {
  const out: { library: string; name: string }[] = [];
  for (const library of await keptLayers()) {
    if (listed.some((id) => id.toLowerCase() === library)) continue;
    const copy = await keptLayer(library);
    if (copy === null || copy.door !== 'member' || !areas.includes(copy.areaId)) continue;
    const key = await areaKeyAt(ring, copy.areaId, copy.nameEpoch).catch(() => undefined);
    if (key !== undefined) out.push({ library, name: await libraryNameWith(key, { libraryId: library, nameSealed: copy.nameSealed }) });
  }
  return out;
}

export interface NewerCopy {
  /** The world first, then its regions: pasted into the import they are read as one. */
  readonly documents: readonly OrbisDocument[];
  /** Regions whose content this device does not have whole. */
  readonly missing: readonly { readonly id: RegionId; readonly title: Words }[];
}

/** THE NEWER COPY AS JSON, with whatever of it is on this device. `null`: not even its index. */
export async function newerCopy(stack: Stack, layer: Layer): Promise<NewerCopy | null> {
  const { newer } = layer;
  if (newer === undefined) return null;
  const at = stack.layers.findIndex((l) => l.library === layer.library);
  const mine: Stack = { layers: [...stack.layers.slice(0, at), newer], top: newer, cut: stack.cut, faults: [] };
  const world = mergeWorld(layersOf(mine));
  const contents = new Contents(mine, undefined, world);
  const state = planState(mine, contents, undefined, world);
  const documents: OrbisDocument[] = [exportWorld(state)];
  const missing: { id: RegionId; title: Words }[] = [];
  const holes = new Set([...newer.chunks].filter(([id]) => (newer.files.get(id)?.value ?? null) === null).flatMap(([, c]) => c.data.regions));
  for (const id of new Set([...exportedRegions(state), ...holes])) {
    try {
      if (holes.has(id)) throw new Error('its index is not here');
      documents.push(await exportRegion(state, id));
    } catch { missing.push({ id, title: world.regions.get(id)?.title ?? id }); }
  }
  const filters = await exportFilters(state);
  if (filters !== null) documents.push(filters);
  /* Their sounds may be missing on this device; the words are what cannot be had again. */
  const stories = await exportStories(state).catch(() => null);
  if (stories !== null) documents.push(stories);
  return { documents, missing };
}
