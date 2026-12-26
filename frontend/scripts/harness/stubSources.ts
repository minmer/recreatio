/** 2026-12-26 — the other bases out of the tab instead of the account's list (`harness/worldsAddition.tsx`): who cannot read one gets none, like at the service. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';
import type { OpenSource } from '../../src/app/cogita/sources.ts';

export * from '../../src/app/cogita/sources.ts';
export const accountSources = (): OpenSource => async (ref) => (globalThis as never as { __stores: Map<string, MemoryStore> }).__stores.get(ref.id) ?? null;
