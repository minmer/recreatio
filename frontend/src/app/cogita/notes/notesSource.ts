/**
 * WHERE MY NOTES ABOUT PEOPLE LIE (Cogita package 3, over joint 4 "the store" of Library & Scriptorium): the collection
 * `notes` of my personal area („Tylko ja"), opened with `openNotes()` — never in `loadedStores()`, so no search, link,
 * list, snapshot or map of the app meets it. Cogita reads it as a base of its own (`CogitaLibrary`), with kinds, entries
 * and fields, and nothing of learning.
 *
 * Decision 8 (joint 5): only an account with keys of its own may have such a collection (`hasOwnKeys`). Until then
 * `allowed()` says no, nothing is opened, nothing is made, and the two places of the person window stay away.
 *
 * The collection is made at the first write (`createNotes`), never on reading. A check or a harness puts a stand-in in
 * its place (`setNotesSource`); the account's way is the default.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { loadAreas } from '../../areas/area';
import { ensurePrivateArea } from '../../calendar/agenda';
import { t } from '../../core/i18n';
import { loadMe } from '../../core/me';
import { hasOwnKeys } from '../../core/ownKeys';
import { whoNow, WorkspaceError } from '../../core/session';
import type { Ring } from '../../core/keys';
import { createNotes, loadLibraries } from '../../library/library';
import { openNotes, type LibraryStore } from '../../library/libraryStore';
import { clearOldNoteText, oldNoteTexts } from '../../people/notes';
import type { OldNoteText } from '../../people/notesDoc';
import type { PersonRef } from '../../people/refs';
import { areasNow, ringNow } from '../../people/sheetData';
import { CogitaLibrary } from '../store';
import { findTargets, hrefOf, namesOf, type Target } from './notesFind';

export interface OpenedNotes {
  readonly store: LibraryStore;
  /** Is it still the collection of this tab (signing out drops it: `forgetLibraries`)? */
  live(): boolean;
}

export interface NotesSource {
  /** May this account keep notes about people at all (decision 8: only with keys of its own)? */
  allowed(): boolean;
  /** The collection if it exists, synced — `null`: there is none yet. Throws when it cannot be reached. */
  open(): Promise<OpenedNotes | null>;
  /** Make it (the first write), or open it if it exists after all. */
  make(): Promise<OpenedNotes>;
  /** What People & Groups already holds as my private note (`people/notes.ts`, joint 4 window half). */
  oldTexts(): Promise<OldNoteText[]>;
  /** `true` when that old note is gone (it still said `text`). */
  clearOld(ref: PersonRef, text: string): Promise<boolean>;
  /** What a connection may lead to, for what was typed (`notesFind.ts`). */
  find(query: string): Promise<Target[]>;
  /** What addresses are called, so far as this browser may know (never stored for a person). */
  names(addresses: readonly string[]): Promise<Map<string, string>>;
  /** Where a tap on a thing leads (`null`: nowhere from here). */
  href(address: string): string | null;
}

async function openedIn(ring: Ring, areaId: string, fresh: boolean): Promise<OpenedNotes | null> {
  let store = fresh ? null : openNotes(ring, areaId);
  if (store === null) {
    await loadLibraries();
    store = openNotes(ring, areaId);
  }
  if (store === null) return null;
  await store.sync();
  const s = store;
  return { store: s, live: () => openNotes(ring, areaId) === s };
}

/** The account's way: the personal area, its notes collection. */
const ACCOUNT: NotesSource = {
  allowed: () => hasOwnKeys(whoNow()),
  async open() {
    const ring = await ringNow();
    if (ring === null) return null;
    const personal = (await areasNow()).find((a) => a.personal === true);
    return personal === undefined ? null : openedIn(ring, personal.areaId, false);
  },
  async make() {
    const who = whoNow();
    if (who === null || !hasOwnKeys(who)) throw new WorkspaceError(t('libraryData.notes.noOwnKeys'));
    const ring = await ringNow();
    if (ring === null) throw new WorkspaceError(t('cogitaNotes.failed'));
    const { areas } = await loadAreas();
    let areaId = areas.find((a) => a.personal === true)?.areaId ?? null;
    if (areaId === null) {
      const me = await loadMe(who);
      if (me === null) throw new WorkspaceError(t('cogitaNotes.failed'));
      areaId = await ensurePrivateArea(ring, me.person, areas);
    }
    const had = await openedIn(ring, areaId, true);
    if (had !== null) return had;
    await createNotes(ring, areaId);
    const made = await openedIn(ring, areaId, true);
    if (made === null) throw new WorkspaceError(t('cogitaNotes.failed'));
    return made;
  },
  oldTexts: () => oldNoteTexts(),
  clearOld: (ref, text) => clearOldNoteText(ref, text),
  find: (query) => findTargets(query),
  names: (addresses) => namesOf(addresses),
  href: (address) => hrefOf(address)
};

let source: NotesSource = ACCOUNT;

interface Held {
  readonly opened: OpenedNotes;
  readonly lib: CogitaLibrary;
  readonly off: () => void;
}

/** What this tab opened, for whom (an account id; '' for a stand-in). `at` resolves to `null` while there is no collection. */
let held: { readonly who: string; readonly at: Promise<Held | null> } | null = null;
let current: Held | null = null;
let tick = 0;
const listeners = new Set<() => void>();

const told = (): void => {
  tick += 1;
  for (const listener of listeners) listener();
};

const whoKey = (): string => whoNow()?.accountId ?? '';

function hold(opened: OpenedNotes): Held {
  const lib = new CogitaLibrary(opened.store, true);
  const h: Held = { opened, lib, off: opened.store.subscribe(told) };
  current = h;
  return h;
}

function drop(): void {
  current?.off();
  current = null;
  held = null;
}

/** May there be notes about people here at all? */
export const notesAllowed = (): boolean => source.allowed();

/**
 * My notes as a Cogita base — opened once per tab and account; `null`: not allowed, or no collection yet. Throws when the
 * collection cannot be reached (then the next call tries again).
 */
export async function notesLib(): Promise<CogitaLibrary | null> {
  if (!source.allowed()) {
    if (held !== null) { drop(); told(); }
    return null;
  }
  const who = whoKey();
  if (held === null || held.who !== who) {
    if (held !== null) drop();
    const at = source.open().then((o) => (o === null ? null : hold(o)));
    held = { who, at };
    at.then(() => told(), () => { if (held?.at === at) held = null; });
  }
  const h = await held.at;
  if (h !== null && !h.opened.live()) {
    drop();
    told();
    return notesLib();
  }
  return h?.lib ?? null;
}

/** The same, made at the first write. */
export async function notesLibMade(): Promise<CogitaLibrary> {
  const had = await notesLib();
  if (had !== null) return had;
  if (!source.allowed()) throw new WorkspaceError(t('libraryData.notes.noOwnKeys'));
  const h = hold(await source.make());
  held = { who: whoKey(), at: Promise.resolve(h) };
  told();
  return h.lib;
}

/** What is open right now (for drawing) — `null` while nothing is. */
export const notesLibNow = (): CogitaLibrary | null => (current !== null && current.opened.live() ? current.lib : null);

/** Every change of my notes (and their first opening) counts up. */
export const notesTick = (): number => tick;

export function subscribeNotesLib(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const oldNotesNow = (): Promise<OldNoteText[]> => (source.allowed() ? source.oldTexts() : Promise.resolve([]));
export const clearOldNote = (ref: PersonRef, text: string): Promise<boolean> => source.clearOld(ref, text);
export const findTargetsNow = (query: string): Promise<Target[]> => source.find(query);
export const namesNow = (addresses: readonly string[]): Promise<Map<string, string>> => source.names(addresses);
export const hrefNow = (address: string): string | null => source.href(address);
export type { Target } from './notesFind';

/** For a check or a harness: another source (`null`: the account's again). Whatever was open is let go. */
export function setNotesSource(next: NotesSource | null): void {
  drop();
  source = next ?? ACCOUNT;
  told();
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  drop(); told(); /* held, current */
});
