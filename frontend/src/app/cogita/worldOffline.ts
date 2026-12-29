/**
 * 2026-12-20 (owner: „I can load the whole map from the internet, and the only thing that is done is to check whether there are new
 * things, whether there are new progresses that are saved … I use the offline version for speed and for the possibility to use it even
 * if there's no internet") — A WHOLE WORLD ON THIS DEVICE.
 *
 * Most of it is here anyway: the base and its sources (`library/libraryStore.ts`), the learner's progress (`learnerCopy.ts`), the keys,
 * the areas and the classes (`core/copies.ts`) lie sealed on the device once they were opened, and every view opens from them first. This
 * file adds what only a wish can justify — everything, for as long as it is wished for:
 * <code>
 *   entries    the base (or the chosen part of a large world) and every source it draws on, checked for news
 *   progress   the own answers, places and points; what still waited here goes out
 *   files      the pictures and sounds of the world, PINNED (`core/keptFiles.ts`): they are never tidied away
 *   films      long films piece by piece (`media/mediaOffline.ts`) — only if wanted, they are large
 *   sign-in    the app opens without a network after the password (`core/away.ts`, with its price)
 * </code>
 * `keepWorld` does the same thing every time and fetches only what is missing: the first time everything, later the news. It runs on in
 * the background when its window is closed (`worldWork`), and `refreshWorlds` repeats it by itself — at the start and whenever somebody
 * comes back after a while.
 *
 * Not here, because it is not ours: the streets of a map (OpenFreeMap) and Python (its own server). Whoever opens the app without a
 * network sees those questions, but without the map or the run.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useSyncExternalStore } from 'react';

import { areaKeyAt } from '../chat/chat';
import { dropAwayIfEmpty, keepAway, worldPrefix, worldSlot } from '../core/away';
import { openCopies } from '../core/copies';
import { t } from '../core/i18n';
import { idbDelete, idbGet, idbKeys, idbPut } from '../core/idb';
import { unpinFiles } from '../core/keptFiles';
import type { PhaseStatus } from '../core/loading';
import type { Me } from '../core/me';
import { isOffline } from '../core/reach';
import { keepsKey, WorkspaceError, type Who } from '../core/session';
import { loadLibraries, openLibraries, type LibraryRow } from '../library/library';
import { storeOf, type LibraryStore } from '../library/libraryStore';
import { classFor } from './worlds/leadOn';
import { keepSealedFile, loadFiles } from './files';
import { holderOfMe, targetFor } from './holders';
import { intakeOf, Learner } from './learn';
import { along } from './worlds/cut/along';
import { readMediaDoc, type MediaDoc } from './layers/layers';
import { dropMedia, keepOffline } from './media/mediaOffline';
import { mediaAccessOf, rememberMediaAccess } from './media/mediaStore';
import { accountSources, loadSources } from './sources';
import { CogitaLibrary } from './store';
import { scopeHere } from './worldScope';

type Base = Pick<LibraryRow, 'libraryId' | 'areaId' | 'writes'>;

/* -- What is kept ------------------------------------------------------------------------------------------------------------------ */

/** A world this device keeps — numbers only, nothing anyone could read (`core/idb.ts`). */
export interface KeptWorld {
  readonly v: 1;
  readonly libraryId: string;
  /** When it was first kept, and when it was last checked completely (ms). */
  readonly savedAt: number;
  readonly checkedAt: number;
  readonly entries: number;
  /** Pictures and sounds here, how many the service no longer has, and their size. */
  readonly files: number;
  readonly missing: number;
  readonly bytes: number;
  /** Films too. */
  readonly films: boolean;
}

const pinOf = (libraryId: string): string => `world:${libraryId.toLowerCase()}`;

export async function keptWorld(accountId: string, libraryId: string): Promise<KeptWorld | null> {
  const note = await idbGet<KeptWorld>('offline', worldSlot(accountId, libraryId));
  return note !== null && note.v === 1 ? note : null;
}

export async function keptWorlds(accountId: string): Promise<KeptWorld[]> {
  const out: KeptWorld[] = [];
  for (const slot of await idbKeys('offline', worldPrefix(accountId))) {
    const note = await idbGet<KeptWorld>('offline', slot);
    if (note !== null && note.v === 1) out.push(note);
  }
  return out.sort((a, b) => b.checkedAt - a.checkedAt);
}

/* -- What is being fetched --------------------------------------------------------------------------------------------------------- */

export type WorldPart = 'entries' | 'progress' | 'files' | 'films';
export const WORLD_PARTS: readonly WorldPart[] = ['entries', 'progress', 'files', 'films'];
interface PartState { readonly status: PhaseStatus; readonly done: number; readonly total: number | null }
/** `failed`: what went wrong, in words; it is over then. */
export interface WorldWork { readonly parts: Readonly<Record<WorldPart, PartState>>; readonly failed: string | null }

const WAIT: PartState = { status: 'wait', done: 0, total: null };
const works = new Map<string, { work: WorldWork; readonly done: Promise<KeptWorld> }>();
const listeners = new Set<() => void>();
const say = (): void => { for (const one of [...listeners]) one(); };

/** What is being fetched for this world right now (`null`: nothing). */
export const worldWork = (libraryId: string): WorldWork | null => works.get(libraryId.toLowerCase())?.work ?? null;
export function onWorldWork(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useWorldWork = (libraryId: string): WorldWork | null => useSyncExternalStore(onWorldWork, () => worldWork(libraryId), () => null);

/* -- What belongs to a world ------------------------------------------------------------------------------------------------------- */

/** Which files this world shows: pictures, sounds and documents as whole files, and media that are stored in pieces. */
export interface WorldFiles {
  readonly files: readonly { readonly file: string; readonly library: string }[];
  readonly sounds: readonly MediaDoc[];
  readonly films: readonly MediaDoc[];
}

const UUID = /^@?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIA = new Set(['image', 'audio', 'video', 'document']);

/** Every file reference anywhere in the data of an entry; `ids`: every entry it names. */
function refsIn(value: unknown, owner: string, files: Map<string, string>, ids: Set<string>): void {
  if (typeof value === 'string') { if (UUID.test(value)) ids.add(value.toLowerCase()); return; }
  if (Array.isArray(value)) { for (const one of value) refsIn(one, owner, files, ids); return; }
  if (typeof value !== 'object' || value === null) return;
  const one = value as Record<string, unknown>;
  if (typeof one.file === 'string' && typeof one.type === 'string' && MEDIA.has(one.type) && one.pieced !== true) {
    files.set(one.file, typeof one.library === 'string' ? one.library : owner);
    return;
  }
  for (const part of Object.values(one)) refsIn(part, owner, files, ids);
}

/** Of the world itself and the bases it reuses: everything. Of a library or a Skryptorium behind it: only what the world refers to. */
export function worldFiles(stores: readonly { readonly store: LibraryStore; readonly whole: boolean }[]): WorldFiles {
  const files = new Map<string, string>();
  const named = new Set<string>();
  const media = new Map<string, MediaDoc>();
  for (const { store } of stores.filter((s) => s.whole)) {
    for (const e of store.all()) {
      refsIn(e.data, store.libraryId, files, named);
      if (e.kind !== 'media') continue;
      const doc = readMediaDoc(e.id, e.data);
      if (doc.file !== undefined) media.set(e.id, doc.file.library === undefined ? { ...doc, file: { ...doc.file, library: store.libraryId } } : doc);
    }
  }
  for (const { store } of stores.filter((s) => !s.whole)) {
    for (const e of store.all()) if (named.has(e.id.toLowerCase())) refsIn(e.data, store.libraryId, files, new Set());
  }
  const isFilm = (m: MediaDoc): boolean => m.file?.type === 'video' || m.mime.startsWith('video/');
  return {
    files: [...files].map(([file, library]) => ({ file, library })),
    sounds: [...media.values()].filter((m) => !isFilm(m)), films: [...media.values()].filter(isFilm)
  };
}

interface Opened { readonly lib: CogitaLibrary; readonly stores: readonly { readonly store: LibraryStore; readonly whole: boolean }[] }

/** The world with its sources, as this tab has them. `null`: which part of it belongs here is not known on this device (yet). */
async function openWorld(me: Me, base: Base): Promise<Opened | null> {
  const store = storeOf(me.ring, base);
  if (!store.loaded && !store.partial) {
    const here = await scopeHere(store, base.libraryId, base.writes).catch(() => null);
    if (here === null) return null;
    if (here.scope !== null) store.setScope(here.scope);
  }
  await store.ready();
  const lib = new CogitaLibrary(store, false);
  const { loaded } = await loadSources(lib, accountSources(me));
  lib.setSources(loaded);
  if (mediaAccessOf(lib) === undefined) {
    rememberMediaAccess(lib, { keyOf: (epoch) => areaKeyAt(me.ring, base.areaId, epoch), keyIn: (areaId, epoch) => areaKeyAt(me.ring, areaId, epoch), keeps: true });
  }
  return { lib, stores: [{ store, whole: true }, ...loaded.map((s) => ({ store: s.store, whole: s.kind === 'knowledge' }))] };
}

/** How large the world's files are, before anyone fetches them — `null`: the service did not say. */
export async function worldSize(me: Me, base: Base): Promise<{ readonly files: number; readonly bytes: number | null; readonly films: number; readonly filmBytes: number | null }> {
  const world = await openWorld(me, base);
  if (world === null) return { files: 0, bytes: null, films: 0, filmBytes: null };
  const { files, sounds, films } = worldFiles(world.stores);
  const sizes = new Map<string, number>();
  let told = true;
  await Promise.all([...new Set(files.map((f) => f.library))].map((library) => loadFiles(library).then((r) => { for (const f of r.files) sizes.set(f.fileId, f.size); }, () => { told = false; })));
  const sum = (docs: readonly MediaDoc[]): number | null => docs.reduce<number | null>((n, m) => (n === null || m.size === null ? null : n + m.size), 0);
  const whole = files.reduce((n, f) => n + (sizes.get(f.file) ?? 0), 0);
  const sound = sum(sounds);
  return { files: files.length + sounds.length, bytes: told && sound !== null ? whole + sound : null, films: films.length, filmBytes: sum(films) };
}

/* -- Keeping it -------------------------------------------------------------------------------------------------------------------- */

/** So many files at once. */
const TOGETHER = 3;

async function each<T>(list: readonly T[], run: (one: T) => Promise<void>): Promise<void> {
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(TOGETHER, list.length) }, async () => {
    while (at < list.length) { const one = list[at]!; at += 1; await run(one); }
  }));
}

/**
 * KEEP THIS WORLD, or bring it up to date: both are the same walk, and what is here already is not fetched again. Throws a
 * `WorkspaceError` (no network, no room, a key that may not stay here). A second call while the first runs joins it.
 */
export function keepWorld(who: Who, me: Me, base: Base, want: { readonly films: boolean }): Promise<KeptWorld> {
  const at = base.libraryId.toLowerCase();
  const had = works.get(at);
  if (had !== undefined && had.work.failed === null) return had.done;
  let resolve!: (note: KeptWorld) => void;
  let reject!: (e: unknown) => void;
  const done = new Promise<KeptWorld>((ok, no) => { resolve = ok; reject = no; });
  done.catch(() => undefined);
  const entry = { work: { parts: { entries: WAIT, progress: WAIT, files: WAIT, films: want.films ? WAIT : { ...WAIT, status: 'skip' } }, failed: null } as WorldWork, done };
  works.set(at, entry);
  const set = (part: WorldPart, state: Partial<PartState>): void => {
    entry.work = { ...entry.work, parts: { ...entry.work.parts, [part]: { ...entry.work.parts[part], ...state } } };
    say();
  };
  say();
  void walk(who, me, base, want, set).then((note) => {
    works.delete(at);
    say();
    resolve(note);
  }, (e: unknown) => {
    const parts = { ...entry.work.parts };
    for (const part of WORLD_PARTS) if (parts[part].status === 'now') parts[part] = { ...parts[part], status: 'failed' };
    entry.work = { parts, failed: e instanceof WorkspaceError ? e.message : t('device.world.failed') };
    say();
    reject(e);
  });
  return done;
}

/** The failed attempt is put away (its message was read). */
export function forgetWork(libraryId: string): void {
  const at = libraryId.toLowerCase();
  if (works.get(at)?.work.failed != null) { works.delete(at); say(); }
}

async function walk(who: Who, me: Me, base: Base, want: { readonly films: boolean }, set: (part: WorldPart, state: Partial<PartState>) => void): Promise<KeptWorld> {
  if (!keepsKey(who) || !await openCopies(who)) throw new WorkspaceError(t('device.world.strict'));
  void (navigator.storage?.persist?.() ?? Promise.resolve(false)).catch(() => false);
  const had = await keptWorld(who.accountId, base.libraryId);

  set('entries', { status: 'now' });
  const world = await openWorld(me, base);
  if (world === null) throw new WorkspaceError(t('device.world.openFirst'));
  const { lib, stores } = world;
  for (const { store } of stores) {
    await store.sync();
    if (had === null || !await store.hasCopy()) await store.writeCopy();
  }
  const entries = stores.reduce((n, s) => n + s.store.all().length, 0);
  set('entries', { status: 'done', done: entries });

  set('progress', { status: 'now' });
  const holder = holderOfMe(me);
  /* Where the answers go is asked while there is a network: without one the copy says it (the class, its intake, the own area). */
  await targetFor(lib, holder, base.writes ? null : await classFor(lib));
  for (const doc of lib.docs('revision')) if (typeof doc.data.storageAreaId === 'string' && doc.data.storageAreaId !== '') await intakeOf(doc.data.storageAreaId);
  const learner = new Learner(base.libraryId, holder, null);
  await along(learner, lib);
  if (!await learner.keepHere()) throw new WorkspaceError(isOffline() ? t('device.world.noNetwork') : t('device.world.failed'));
  set('progress', { status: 'done', done: learner.progress.answers.size });

  const pin = pinOf(base.libraryId);
  const { files, sounds, films } = worldFiles(stores);
  let done = 0, missing = 0, bytes = 0;
  const total = files.length + sounds.length;
  set('files', { status: 'now', total });
  await each(files, async ({ file, library }) => {
    const size = await keepSealedFile(library, file, pin).catch(() => { throw new WorkspaceError(t('device.world.noNetwork')); });
    if (size === 'full') throw new WorkspaceError(t('device.world.noRoom'));
    if (size === 'missing') missing += 1; else bytes += size;
    done += 1;
    set('files', { done });
  });
  const keepMedia = async (docs: readonly MediaDoc[], step: () => void): Promise<void> => {
    for (const doc of docs) {
      const here = await keepOffline(lib, [doc]).then(() => true, (e: unknown) => {
        if (isOffline()) throw new WorkspaceError(t('device.world.noNetwork'));
        if (e instanceof DOMException && e.name === 'QuotaExceededError') throw new WorkspaceError(t('device.world.noRoom'));
        return false;
      });
      if (here) bytes += doc.size ?? 0; else missing += 1;
      step();
    }
  };
  await keepMedia(sounds, () => { done += 1; set('files', { done }); });
  set('files', { status: 'done', done: total - missing });
  if (want.films) {
    let seen = 0;
    set('films', { status: 'now', total: films.length });
    await keepMedia(films, () => { seen += 1; set('films', { done: seen }); });
    set('films', { status: 'done', done: films.length });
  } else if (had?.films === true) {
    await dropMedia(lib, notWished(lib, films)).catch(() => undefined);
  }

  await unpinFiles(pin, new Set(files.map((f) => f.file)));
  const now = Date.now();
  const note: KeptWorld = {
    v: 1, libraryId: base.libraryId, savedAt: had?.savedAt ?? now, checkedAt: now, entries,
    files: total + (want.films ? films.length : 0) - missing, missing, bytes, films: want.films
  };
  if (!await idbPut('offline', worldSlot(who.accountId, base.libraryId), note)) throw new WorkspaceError(t('device.world.noRoom'));
  await keepAway(who).catch(() => undefined);
  return note;
}

/** Media the author did not ask to be kept offline anyway (`settings.offline`, `mediaOffline.ts`). */
function notWished(lib: CogitaLibrary, docs: readonly MediaDoc[]): MediaDoc[] {
  const wished = new Set(lib.settings().offline);
  return docs.filter((m) => !wished.has(m.id));
}

/** Keep it no longer: its files become temporary ones, its films go. The copies every opened world has stay. */
export async function dropWorld(who: Who, me: Me | null, base: Base): Promise<void> {
  await idbDelete('offline', worldSlot(who.accountId, base.libraryId));
  await unpinFiles(pinOf(base.libraryId));
  if (me !== null) {
    const world = await openWorld(me, base).catch(() => null);
    if (world !== null) {
      const { sounds, films } = worldFiles(world.stores);
      await dropMedia(world.lib, notWished(world.lib, [...sounds, ...films])).catch(() => undefined);
    }
  }
  await dropAwayIfEmpty(who.accountId);
  say();
}

/* -- By itself --------------------------------------------------------------------------------------------------------------------- */

/** A world is looked at again after this long. */
export const AGAIN_MS = 30 * 60_000;

/** Bring the kept worlds up to date, one after the other; what no longer belongs to this account goes. Silent. */
export async function refreshWorlds(who: Who, me: Me, now = Date.now()): Promise<number> {
  const due = (await keptWorlds(who.accountId)).filter((one) => now - one.checkedAt > AGAIN_MS);
  if (due.length === 0) return 0;
  const { libraries } = await loadLibraries();
  if (isOffline()) return 0;
  const rows = new Map((await openLibraries(me.ring, libraries)).map((one) => [one.libraryId.toLowerCase(), one] as const));
  let fresh = 0;
  for (const one of due) {
    const base = rows.get(one.libraryId.toLowerCase());
    if (base === undefined) { await dropWorld(who, null, { libraryId: one.libraryId, areaId: '', writes: false }); continue; }
    await keepWorld(who, me, base, { films: one.films }).then(() => { fresh += 1; }, () => forgetWork(one.libraryId));
    if (isOffline()) break;
  }
  return fresh;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  works.clear();
});
