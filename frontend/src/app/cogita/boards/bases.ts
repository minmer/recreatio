/**
 * THE BASE IN WHICH THE BOARDS OF A TEXT LIE (2026-12-28) — found by the ids the text names, opened the way this reader may read it
 * (`library/libraryOpen.ts`: a member, a link, a visitor of a public area), with the sources that base names. Several bases are read as one:
 * the first with the others as its sources. A base that this reader may not read is simply
 * not there; the page then shows the sermon as it was before there were boards.
 */

import { useEffect, useMemo, useState } from 'react';

import { ringHere } from '../../core/ringOf';
import { isUuid, libraryKindOf, libraryWhere, loadLibraries, openedLibraryKind, openedLibraryRows, openLibraries } from '../../library/library';
import { pageLibrary } from '../../library/libraryOpen';
import { onLibrariesForgotten, loadedStores, storeOf, type LibraryStore } from '../../library/libraryStore';
import { givenIn, saidAll, type SaidAll, type SaidGiven } from '../../scriptorium/sermons/passages/said';
import type { PassageMoves } from '../../scriptorium/sermons/passages/passages';
import { drawnFrom } from '../sources';
import { CogitaLibrary, type Source } from '../store';
import { PROPOSAL, seenOf } from './proposal';
import { boardWorld, type BoardWorld } from './boardWorld';

export interface BoardBase { readonly lib: CogitaLibrary; readonly world: BoardWorld; readonly moves: PassageMoves }

const asSource = (store: LibraryStore, name = ''): Source => ({ store, kind: 'knowledge', name });
const holds = (store: LibraryStore, id: string): boolean => store.own(id) !== undefined || seenOf(store).byId.has(id);

/** The knowledge bases that hold these entries, and what they draw from. */
export async function basesOf(ids: readonly string[]): Promise<LibraryStore[]> {
  const found = new Map<string, LibraryStore>();
  let left = [...new Set(ids)].filter(isUuid);
  const take = (store: LibraryStore) => { found.set(store.libraryId, store); left = left.filter((id) => !holds(store, id)); };
  for (const s of loadedStores()) if (openedLibraryKind(s.libraryId) === 'knowledge' && left.some((id) => holds(s, id))) take(s);
  if (left.length > 0) {
    const where = await libraryWhere(left.slice(0, 200)).catch(() => ({ found: [] }));
    for (const id of new Set(where.found.map((x) => x.libraryId))) {
      if (found.has(id)) continue;
      const store = await pageLibrary(id);
      if (store !== null) take(store);
    }
  }
  const queue = [...found.values()].flatMap((s) => drawnFrom(s));
  while (queue.length > 0 && found.size < 12) {
    const ref = queue.shift()!;
    if (ref.kind !== 'knowledge' || found.has(ref.id)) continue;
    const store = loadedStores().find((s) => s.libraryId === ref.id) ?? await pageLibrary(ref.id);
    if (store === null) continue;
    found.set(store.libraryId, store);
    queue.push(...drawnFrom(store));
  }
  return [...found.values()];
}

const isOpen = (s: LibraryStore): boolean => openedLibraryRows().some((r) => r.libraryId === s.libraryId && r.areaPublic === true);
/** "Show as a visitor": what only waits for the author's yes is not there (the service leaves it out for visitors as well). */
const asVisitorReads = (s: LibraryStore): LibraryStore => { const all = () => s.all().filter((e) => e.kind !== PROPOSAL); return Object.create(s, { all: { value: all } }) as LibraryStore; };

/** Who reads: `mine` with what waits for my yes; `visitor` ("Show as a visitor") only what lies in the open; `room`: a public page, the same for everybody, also for a member. */
export type BaseReader = 'mine' | 'visitor' | 'room';

/** `undefined`: being looked for; `null`: nothing of it can be read here. */
export function useBoardBase(ids: readonly string[], reader: BaseReader = 'mine'): BoardBase | null | undefined {
  const key = [...new Set(ids)].sort().join(',') + (reader === 'mine' ? '' : `|${reader}`);
  const none = ids.length === 0;
  const [opened, setOpened] = useState<{ readonly key: string; readonly lib: CogitaLibrary | null } | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (none) return undefined;
    let alive = true;
    const offs: (() => void)[] = [];
    void basesOf(key.split('|')[0]!.split(',')).catch(() => []).then((all) => {
      if (!alive) return;
      const stores = reader === 'mine' ? all : (reader === 'visitor' ? all.filter(isOpen) : all).map(asVisitorReads);
      const lib = stores.length === 0 ? null : new CogitaLibrary(stores[0]!, false);
      lib?.setSources(stores.slice(1).map((s) => asSource(s)));
      for (const s of stores) offs.push(s.subscribe(() => setTick((n) => n + 1)));
      setOpened({ key, lib });
    });
    return () => { alive = false; offs.forEach((off) => off()); };
  }, [key, none, reader]);
  const lib = none ? null : opened === null || opened.key !== key ? undefined : opened.lib;
  const revision = lib == null ? 0 : lib.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (lib == null ? lib : { lib, world: boardWorld(lib), moves: lib.moves() }), [lib, revision]);
}

/** The base an entry of it lies in. */
export const homeIn = (lib: CogitaLibrary, id: string): string | undefined => (lib.isOwn(id) ? lib.libraryId : lib.origin(id)?.libraryId);

/** Every Scriptorium this account reads, for "where was this said" — as they come; the ones that are open at once. */
export function useWritings(): readonly LibraryStore[] {
  const [stores, setStores] = useState<readonly LibraryStore[]>(() => loadedStores().filter((s) => openedLibraryKind(s.libraryId) === 'writing'));
  const [, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const offs = new Map<string, () => void>();
    const add = (store: LibraryStore) => {
      if (!alive || offs.has(store.libraryId)) return;
      offs.set(store.libraryId, store.subscribe(() => setTick((n) => n + 1)));
      setStores((was) => (was.includes(store) ? was : [...was, store]));
    };
    for (const s of loadedStores()) if (openedLibraryKind(s.libraryId) === 'writing') add(s);
    const ring = ringHere();
    if (ring !== null) {
      void (async () => {
        for (const from of ['kept', 'service'] as const) {
          const rows = await loadLibraries(from).then((r) => openLibraries(ring, r.libraries)).catch(() => []);
          await Promise.all(rows.filter((row) => libraryKindOf(row) === 'writing').map(async (row) => { const s = storeOf(ring, row); if (offs.has(s.libraryId)) return; await s.ready().catch(() => undefined); if (s.loaded) add(s); }));
        }
      })().catch(() => undefined);
    }
    const gone = onLibrariesForgotten(() => setStores([]));
    return () => { alive = false; gone(); offs.forEach((off) => off()); };
  }, []);
  return stores;
}

/** Where everything was said, over these stores; `given` instead: the sermons of a public room. */
export function useSaid(stores: readonly LibraryStore[], world: BoardWorld | null, moves: PassageMoves | null, given?: readonly SaidGiven[]): SaidAll | null {
  const sig = stores.map((s) => `${s.libraryId}:${s.revision}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (world === null || moves === null ? null : saidAll(given ?? givenIn(stores), world.board, moves)), [sig, given, world, moves]);
}

/** The store an entry lies in. */
export const storeHolding = (stores: readonly LibraryStore[], id: string): LibraryStore | undefined => stores.find((s) => s.own(id) !== undefined);
