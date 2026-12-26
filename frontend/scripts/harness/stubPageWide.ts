/** 2026-12-26 — `usePageLibrary` for `harness/sentence.tsx`: the public collection as a visitor's page has it. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';

export * from '../../src/app/library/libraryOpen.ts';
export const usePageLibrary = (): { store: MemoryStore; revision: number; state: 'ready' } => {
  const store = (globalThis as never as { __page: MemoryStore }).__page;
  return { store, revision: store.revision, state: 'ready' };
};
