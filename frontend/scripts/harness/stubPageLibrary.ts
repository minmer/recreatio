/** 2026-12-26 — opening a base as a page reads it, for `harness/worldsCut.tsx` (page=led): out of the tab, counted. `__shut`: this reader may not. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';

export * from '../../src/app/library/libraryOpen.ts';
const G = globalThis as never as { __stores: Map<string, MemoryStore>; __opened: string[]; __shut?: string };
export const pageLibrary = async (id: string): Promise<MemoryStore | null> => {
  (G.__opened ??= []).push(id);
  await new Promise((r) => { setTimeout(r, 40); });
  return G.__shut === id ? null : G.__stores.get(id) ?? null;
};
