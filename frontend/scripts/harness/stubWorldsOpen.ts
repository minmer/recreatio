/** 2026-12-26 — opening another world, for `harness/worldsCut.tsx`: out of the tab. */
import type { CogitaLibrary } from '../../src/app/cogita/store';

export * from '../../src/app/cogita/worlds.ts';
export const openWorld = async (_me: unknown, id: string): Promise<CogitaLibrary | null> => (globalThis as never as { __libs: Map<string, CogitaLibrary> }).__libs.get(id) ?? null;
