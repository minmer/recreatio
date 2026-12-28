/** 2026-12-26 — `usePageLibrary` for `harness/sentence.tsx` (and `showcase.tsx`): the public collection as a visitor's page has it; `null`: closed, `undefined`: on its way. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';

export * from '../../src/app/library/libraryOpen.ts';
export const usePageLibrary = (): { store: MemoryStore | null; revision: number; state: 'ready' | 'closed' | 'loading' } => {
  const store = (globalThis as never as { __page?: MemoryStore | null }).__page;
  return { store: store ?? null, revision: store?.revision ?? 0, state: store === null ? 'closed' : store === undefined ? 'loading' : 'ready' };
};
