/** 2026-12-31 — for `harness/passage.tsx`: the store of a collection is the one in memory; signed in, it is open in the tab. */
import type { LibraryStore } from '../../src/app/library/libraryStore.ts';

export * from '../../src/app/library/libraryStore.ts';
const G = globalThis as never as { __stores: Map<string, LibraryStore>; __signed: boolean };
export const storeOf = (_ring: unknown, row: { libraryId: string }): LibraryStore => G.__stores.get(row.libraryId)!;
export const loadedStores = (): LibraryStore[] => (G.__signed && new URLSearchParams(location.search).get('tab') !== 'page' ? [...G.__stores.values()] : []);
