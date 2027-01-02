/**
 * ORBIS STORE — SAVING A LAYER, ALL OR NOTHING (documentation/orbis/ARCHITECTURE.md section 3):
 *
 *   1  the new content files go up, each under a new id; nobody names them yet
 *   2  ALL entries in one request, one transaction, with the version check of today; the world entry is always among them, so two devices
 *      can never save past each other
 *   3  files that nobody names any more go
 *
 * Refused in 1 or 2: the new files go again and nothing has changed. Interrupted anywhere: the layer stands as before or as after, and what is
 * left over is at most files nobody names; `sweep` removes them after a day.
 */

import { t } from '../../core/i18n';
import { newId } from '../../core/ids';
import { isObject } from '../../core/jsonKit';
import { Unreachable, WorkspaceError } from '../../core/session';
import { loadFiles, putFileBytes } from '../../cogita/files';
import { putEntries, sealEntry, type PutEntryRow } from '../../library/library';
import { NEW_FILE as NEW, newFile, type Change } from '../content/change';
import { CHUNK_KIND, IMPORT_KIND, UNDO_KEPT, WORLD_KIND, type FileRef, type TownHead, type Words, type WorldEntry } from '../content/content';
import type { Fault } from './faults';
import { faultText, several } from './faults';
import { AT_ONCE, hashOf, readFile, readJson, removeFiles, understand, writeFile } from './files';
import { layerFrom, openLayer, skeletonFiles, type Layer, type RawEntry, type SkeletonPart } from './layer';
import { readBefore, refsIn, type Before, type StoredImport } from './read';
import { readSkeleton } from './readContent';

/** Entries of before up to this size (characters) stand in the import entry itself, larger ones in a file beside it. */
const BEFORE_INLINE = 128 * 1024;

export { newFile, type Change };

export type SaveProblem =
  /** Somebody else saved meanwhile. Nothing was written: open again, plan again. */
  | 'stale'
  /** The service shows an older state than this device has seen. */
  | 'olderState'
  | 'readOnly' | 'notWhole' | 'offline' | 'full' | 'refused'
  /** The last request got no answer: it may be saved. Open again to see. */
  | 'unsure'
  | 'nothingToTakeBack'
  /** Something newer lies on the last import. */
  | 'newerOnTop';
export type Saved =
  /** `left`: files that could not be removed now (`sweep` finds them). */
  | { readonly ok: true; readonly layer: Layer; readonly left: readonly string[] }
  | { readonly ok: false; readonly why: SaveProblem; readonly message: string };

const no = (why: SaveProblem, detail = ''): Saved => ({ ok: false, why, message: detail !== '' && why === 'refused' ? detail : t(`orbisStore.save.${why}`) });

function whyNot(e: unknown): Saved {
  if (e instanceof Unreachable) return no('offline');
  if (!(e instanceof WorkspaceError)) throw e;
  if (e.verdict === 'stale' || e.verdict === 'conflict') return no('stale');
  return e.verdict === 'full' ? { ok: false, why: 'full', message: e.message } : no('refused', e.message);
}

/** The data with real files instead of `newFile(…)`; `used` gets every name. */
function withFiles(data: unknown, refs: ReadonlyMap<string, FileRef> | null, used: Set<string>): unknown {
  if (Array.isArray(data)) return data.map((one) => withFiles(one, refs, used));
  if (!isObject(data)) return data;
  const out = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, withFiles(v, refs, used)]));
  if (typeof data.file !== 'string' || !data.file.startsWith(NEW)) return out;
  const name = data.file.slice(NEW.length);
  used.add(name);
  const ref = refs?.get(name);
  if (refs !== null && ref === undefined) throw new Error(`Orbis: no text for the file "${name}".`);
  return ref === undefined ? out : { ...out, ...ref };
}

interface Row { readonly id: string; readonly kind: string; readonly version: number; readonly data: Record<string, unknown> }
interface Plan {
  readonly write: readonly Row[];
  readonly remove: readonly string[];
  readonly files: ReadonlyMap<string, string>;
  readonly media?: ReadonlyMap<string, Blob>;
  readonly keep: readonly string[];
}

/** Every file somebody still needs: named by the index, or by an import that can be taken back. */
function needed(raw: Iterable<RawEntry>): Set<string> {
  const out = new Set<string>();
  for (const one of raw) {
    for (const id of refsIn(one.data).keys()) out.add(id);
    if (one.kind === IMPORT_KIND && Array.isArray(one.data.files)) for (const id of one.data.files) if (typeof id === 'string') out.add(id);
  }
  return out;
}

/** How far a save is: the files that are stored already, then the one request that changes the world, then what is no longer needed. */
export type SaveStep = { readonly step: 'files'; readonly done: number; readonly total: number } | { readonly step: 'index' | 'tidy' };
export type SayStep = (at: SaveStep) => void;

/** Steps 1 to 3. */
async function store(layer: Layer, plan: Plan, say: SayStep = () => undefined): Promise<Saved> {
  const { access, library } = layer;
  let newest: Awaited<ReturnType<typeof access.newest>>;
  try { newest = await access.newest(); } catch (e) { return whyNot(e); }

  /* 1. The files. One whose content is stored already is named again instead of written. */
  const gone = new Set(plan.remove);
  const have = new Map<string, FileRef>();
  for (const one of layer.raw.values()) if (!gone.has(one.id)) for (const ref of refsIn(one.data).values()) have.set(ref.hash, ref);
  const names = new Set<string>();
  for (const row of plan.write) withFiles(row.data, null, names);
  for (const name of names) if (!plan.files.has(name)) throw new Error(`Orbis: no text for the file "${name}".`);
  const refs = new Map<string, FileRef>();
  const texts = new Map<string, string>();
  const sent: string[] = [];
  const failed: unknown[] = [];
  let stored = 0;
  const media = [...plan.media ?? []], total = names.size + media.length;
  const one = (): void => { stored += 1; say({ step: 'files', done: stored, total }); };
  say({ step: 'files', done: 0, total });
  /* Sounds and pictures as they are, under the ids the change names already; the entries come last as always. */
  await several(media, AT_ONCE, async ([id, blob]) => {
    if (failed.length > 0) return;
    sent.push(id);
    try { await putFileBytes(library, newest, id, new Uint8Array(await blob.arrayBuffer())); one(); } catch (e) { failed.push(e); }
  });
  await several([...names], AT_ONCE, async (name) => {
    const text = plan.files.get(name)!;
    const hash = await hashOf(text);
    const had = have.get(hash);
    if (had !== undefined) { refs.set(name, had); one(); return; }
    if (failed.length > 0) return;
    const id = newId();
    /* Noted before it goes: without an answer it may have arrived. */
    sent.push(id);
    try { refs.set(name, await writeFile(library, newest, text, hash, id)); texts.set(id, text); one(); } catch (e) { failed.push(e); }
  });
  if (failed.length > 0) { await removeFiles(library, sent); return whyNot(failed[0]); }

  /* 2. The entries, all of them in one request. */
  say({ step: 'index' });
  const raw = new Map(layer.raw);
  for (const id of plan.remove) raw.delete(id);
  const rows: PutEntryRow[] = [];
  for (const row of plan.write) {
    /* Whose it is stands inside the seal (`layer.ts`, `openRows`). */
    const data = { ...withFiles(row.data, refs, new Set()) as Record<string, unknown>, of: library.toLowerCase() };
    rows.push({ entryId: row.id, kind: row.kind, epoch: newest.epoch, version: row.version, sealed: await sealEntry(newest.key, { v: 1, id: row.id, kind: row.kind, data }) });
    raw.set(row.id, { id: row.id, kind: row.kind, epoch: newest.epoch, version: row.version + 1, data });
  }
  try {
    const done = await putEntries(library, rows, plan.remove.map((id) => ({ entryId: id, version: layer.raw.get(id)!.version })));
    for (const said of done.entries) { const one = raw.get(said.entryId); if (one !== undefined) raw.set(one.id, { ...one, version: said.version }); }
  } catch (e) {
    /* Nobody knows: then nothing is removed, the entries may name the new files. */
    if (e instanceof WorkspaceError && e.verdict === 'unsure') { if (!await arrived(layer, rows)) return no('unsure'); }
    else { await removeFiles(library, sent); return whyNot(e); }
  }

  access.wrote?.();

  /* 3. What nobody names any more. */
  say({ step: 'tidy' });
  const still = needed(raw.values());
  for (const id of plan.keep) still.add(id);
  const left = layer.whole ? await removeFiles(library, [...needed(layer.raw.values())].filter((id) => !still.has(id))) : [];

  const known = new Map<string, SkeletonPart>(layer.files);
  for (const one of raw.values()) {
    const text = one.kind === CHUNK_KIND && typeof one.data.file === 'string' ? texts.get(one.data.file) : undefined;
    if (text === undefined) continue;
    const got = understand(library, one.data.file as string, text, readSkeleton);
    known.set(one.id, 'fault' in got ? { file: one.data.file as string, value: null, faults: [got.fault] } : { file: one.data.file as string, value: got.value, faults: got.faults });
  }
  const files = await skeletonFiles(access, raw, known);
  return { ok: true, layer: layerFrom({ access, name: layer.name, offline: false, now: layer.now, raw, files, rowFaults: layer.rowFaults })!, left };
}

/** After a request without an answer: is it there? The seal of the world entry says it, no other save has the same. */
async function arrived(layer: Layer, rows: readonly PutEntryRow[]): Promise<boolean> {
  const world = rows.find((r) => r.kind === WORLD_KIND)!;
  for (const wait of [0, 1500]) {
    await new Promise((done) => setTimeout(done, wait));
    const said = await layer.access.entries(null, [world.entryId]).catch(() => null);
    if (said?.entries.some((e) => e.entryId === world.entryId && e.sealed === world.sealed) === true) return true;
  }
  return false;
}

const refusal = (layer: Layer, despite: boolean): Saved | null =>
  (layer.offline ? no('offline') : layer.older ? no('olderState') : !layer.writes ? no('readOnly') : !layer.whole && !despite ? no('notWhole') : null);

/** The world as the next state: counted up, and no number is ever given out twice. */
function nextWorld(layer: Layer, data: object | undefined): Row {
  const now = layer.world.data, { floor } = layer;
  const given = (data ?? layer.raw.get(layer.world.id)!.data) as Partial<WorldEntry> & Record<string, unknown>;
  const never = (which: keyof WorldEntry['next']): number => Math.max(now.next[which], given.next?.[which] ?? 0, floor?.next[which] ?? 0);
  const next: WorldEntry['next'] = { tower: never('tower'), region: never('region'), inner: never('inner') };
  /* After a restored backup: above everything the state that was given up had, and above what the service reached meanwhile: who saved or
     learned there is no less up to date (`older.ts`). */
  const lost = Math.max(now.lost ?? -1, given.lost ?? -1, floor?.state ?? -1);
  const restored = Math.max(now.restored ?? -1, given.restored ?? -1, floor === undefined ? -1 : Math.max(floor.state, now.state));
  /* The places of the houses are no content: an import, or taking one back, leaves them as they are (`town.ts`). */
  const { town: _was, ...rest } = given, { town } = layer.raw.get(layer.world.id)!.data;
  const saved = { ...rest, ...(town === undefined ? {} : { town }), v: 1, state: Math.max(now.state, floor?.state ?? 0) + 1, next, stamp: newId(), ...(restored < 0 ? {} : { restored }), ...(lost < 0 ? {} : { lost }) };
  return { id: layer.world.id, kind: WORLD_KIND, version: layer.world.version, data: saved };
}

/** SAVE A CHANGE. Never throws for what the service, the network or somebody else did. */
export async function commit(layer: Layer, change: Change, say?: SayStep): Promise<Saved> {
  const refused = refusal(layer, change.despite === true);
  if (refused !== null) return refused;
  const world = nextWorld(layer, change.write.find((w) => w.kind === WORLD_KIND)?.data);
  const rows = change.write.filter((w) => w.kind !== WORLD_KIND).map((w): Row => {
    const id = w.id ?? newId();
    return { id, kind: w.kind, version: layer.raw.get(id)?.version ?? 0, data: w.data as Record<string, unknown> };
  });
  const remove = [...new Set(change.remove ?? [])];
  const ids = new Set([...rows.map((r) => r.id), ...remove]);
  if (ids.size !== rows.length + remove.length || ids.has(layer.world.id)) throw new Error('Orbis: one entry stands twice in a change.');
  if (remove.some((id) => !layer.raw.has(id))) return no('stale');

  const before = [world, ...rows, ...remove.map((id) => ({ id, kind: '' }))].map(({ id, kind }): Before => {
    const had = layer.raw.get(id);
    return had === undefined ? { id, kind, data: null } : { id, kind: had.kind, data: had.data, version: had.version };
  });
  /* What only the state of before needs: named there, and by nothing that stays or comes. */
  const stays = refsIn([...layer.raw.values()].filter((e) => e.kind !== IMPORT_KIND && !ids.has(e.id) && e.id !== world.id).map((e) => e.data));
  refsIn([world, ...rows].map((r) => r.data), stays);
  const files = [...refsIn(before.map((b) => b.data)).keys()].filter((id) => !stays.has(id));

  const texts = new Map(change.files ?? []);
  const json = JSON.stringify({ v: 1, before });
  const large = json.length > BEFORE_INLINE;
  if (large) texts.set(' before', json);
  const undo: StoredImport = {
    v: 1, at: new Date().toISOString(), what: change.what, from: layer.world.data.state, to: world.data.state as number,
    before: large ? [] : before, files, ...(large ? { rest: newFile(' before') } : {})
  };
  const old = layer.imports.slice(UNDO_KEPT - 1).map((i) => i.id);
  return store(layer, { write: [world, ...rows, { id: newId(), kind: IMPORT_KIND, version: 0, data: undo as unknown as Record<string, unknown> }], remove: [...remove, ...old], files: texts, ...(change.media === undefined ? {} : { media: change.media }), keep: change.keep ?? [] }, say);
}

/**
 * THE OWNER RENAMES THE WORLD BY HAND — the only way a world that has a name gets another one. It is no import: the state stays, nothing is
 * noted under the imports, so taking the last import back still takes back that import, and the name stays.
 */
export async function renameWorld(layer: Layer, title: Words): Promise<Saved> {
  const refused = refusal(layer, false);
  if (refused !== null) return refused;
  const data = { ...layer.raw.get(layer.world.id)!.data, title, stamp: newId() };
  return store(layer, { write: [{ id: layer.world.id, kind: WORLD_KIND, version: layer.world.version, data }], remove: [], files: new Map(), keep: [] });
}

/**
 * THE PLACES OF THE HOUSES in the town view are kept, laid anew or put back. As with the name: no import, the state stays, no answer is concerned.
 * `grown`: only new houses got a place; the way back to an earlier arrangement stays what it was.
 */
export async function keepTown(layer: Layer, next: { readonly head: Omit<TownHead, 'parts' | 'at'>; readonly parts: readonly string[]; readonly grown: boolean } | 'back'): Promise<Saved> {
  const refused = refusal(layer, false);
  if (refused !== null) return refused;
  const had = layer.world.data.town, files = new Map<string, string>();
  const plain = (h: TownHead): TownHead => ({ level: h.level, variant: h.variant, scale: h.scale, seat: h.seat, at: h.at, parts: h.parts });
  let town: NonNullable<WorldEntry['town']>;
  if (next === 'back') {
    if (had?.was === undefined) return no('nothingToTakeBack');
    town = { ...had.was, was: plain(had) };
  } else {
    next.parts.forEach((text, i) => files.set(`town ${i}`, text));
    const was = next.grown ? had?.was : had === undefined ? undefined : plain(had);
    town = { ...next.head, at: new Date().toISOString(), parts: next.parts.map((_, i) => newFile(`town ${i}`)), ...(was === undefined ? {} : { was }) };
  }
  const data = { ...layer.raw.get(layer.world.id)!.data, town, stamp: newId() };
  return store(layer, { write: [{ id: layer.world.id, kind: WORLD_KIND, version: layer.world.version, data }], remove: [], files, keep: [] });
}

/**
 * TAKE THE LAST SAVE BACK: the entries stand as before it. Refused when something newer lies on it, here or (by the version check) from another
 * device. `state` counts on and numbers given out meanwhile are not given again. Afterwards the save before it can be taken back too.
 */
export async function takeBack(layer: Layer): Promise<Saved> {
  const refused = refusal(layer, false);
  if (refused !== null) return refused;
  const [last, previous] = layer.imports;
  if (last === undefined) return no('nothingToTakeBack');
  if (last.data.to !== layer.world.data.state) return no('newerOnTop');
  let before: readonly Before[] = last.data.before;
  if (last.data.rest !== undefined) {
    const got = await readJson(layer.access, last.data.rest, (d, miss) => (isObject(d) ? readBefore(d.before, miss) : null), last.epoch);
    if ('fault' in got) return got.fault.code === 'offline' ? no('offline') : no('refused', faultText(got.fault));
    before = got.value;
  }
  /* The name stays as it is now: taking an import back is never a renaming. */
  const was = before.find((b) => b.kind === WORLD_KIND && b.data !== null)?.data as object | undefined;
  const world = nextWorld(layer, was === undefined ? undefined : { ...was, title: layer.world.data.title });
  /* One that was removed has a version of its own at the service: the one it had, and one more for the removal. */
  const rows = before.filter((b) => b.kind !== WORLD_KIND && isObject(b.data))
    .map((b): Row => ({ id: b.id, kind: b.kind, version: layer.raw.get(b.id)?.version ?? (b.version === undefined ? 0 : b.version + 1), data: b.data as Record<string, unknown> }));
  /* The state of the save before is back, under a new number: it is the last one again. */
  if (previous !== undefined && previous.data.to === last.data.from) {
    rows.push({ id: previous.id, kind: IMPORT_KIND, version: previous.version, data: { ...layer.raw.get(previous.id)!.data, to: world.data.state } });
  }
  const remove = before.filter((b) => b.data === null && layer.raw.has(b.id)).map((b) => b.id);
  return store(layer, { write: [world, ...rows], remove: [...remove, last.id], files: new Map(), keep: [] });
}

/* -- Orphans ---------------------------------------------------------------------------------------------------- */

/** A file younger than this may belong to a save that is still going on. */
export const ORPHAN_AGE = 24 * 60 * 60 * 1000;

export interface Swept {
  readonly removed: number;
  /** Why nothing was removed: not everything that could name a file could be read. */
  readonly held: Fault | null;
}

/**
 * REMOVE WHAT INTERRUPTED SAVES LEFT: files older than a day (by the clock of the service) whose id stands nowhere, neither in an entry nor
 * in a content file (a slide names its picture). One thing that cannot be read, and nothing is removed.
 */
export async function sweep(layer: Layer): Promise<Swept> {
  const held = (fault: Fault): Swept => ({ removed: 0, held: fault });
  if (!layer.writes) return held({ code: 'noAccess', library: layer.library });
  /* The state of now, by the same way: a file that another device named a moment ago is no orphan. */
  const { library } = layer;
  let listed: Awaited<ReturnType<typeof loadFiles>>;
  try { listed = await loadFiles(library); } catch (e) { return held({ code: e instanceof Unreachable ? 'offline' : 'refused', library }); }
  const opened = await openLayer(null, library, { index: true, access: layer.access });
  if ('fault' in opened) return held(opened.fault);
  const now = opened.layer;
  const hidden = now.offline ? { code: 'offline' as const, library } : now.faults.find((f) => f.code !== 'part');
  if (hidden !== undefined) return held(hidden);

  const old = Date.parse(now.now) - ORPHAN_AGE;
  const names = JSON.stringify([...now.raw.values()].map((e) => e.data)).toLowerCase();
  const orphans = new Set(listed.files.filter((f) => Date.parse(f.createdAt) < old).map((f) => f.fileId.toLowerCase()).filter((id) => !names.includes(id)));
  if (orphans.size === 0) return { removed: 0, held: null };
  /* Only the texts: a sound or a picture names nothing. */
  const refs = refsIn([...now.raw.values()].map((e) => e.data), undefined, true);
  /* The entries of before a large import name content files too. */
  for (const { data, epoch } of now.imports) {
    if (data.rest === undefined) continue;
    const got = await readFile(now.access, data.rest, epoch);
    if ('fault' in got) return held(got.fault);
    refsIn(JSON.parse(got.text), refs, true);
  }
  const holes: Fault[] = [];
  await several([...refs.values()], AT_ONCE, async (ref) => {
    if (holes.length > 0 || orphans.size === 0) return;
    const got = await readFile(now.access, ref);
    if ('fault' in got) { holes.push(got.fault); return; }
    const text = got.text.toLowerCase();
    for (const id of orphans) if (text.includes(id)) orphans.delete(id);
  });
  if (holes.length > 0) return held(holes[0]!);
  const left = await removeFiles(library, [...orphans]);
  return { removed: orphans.size - left.length, held: null };
}
