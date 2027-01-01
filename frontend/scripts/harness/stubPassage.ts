/** 2026-12-31 — for `harness/passage.tsx`: collections that lie in memory, opened the way a page opens them; who is there and what is switched on. */
import type { MemoryStore } from '../../src/app/cogita/memoryBase';

const G = globalThis as never as { __stores: Map<string, MemoryStore>; __asked: string[]; __signed: boolean };
export const pageLibrary = async (id: string): Promise<MemoryStore | null> => { G.__asked.push(`open ${id}`); await new Promise((r) => { setTimeout(r, 20); }); return G.__stores.get(id) ?? null; };
/** `tab=page`: nothing is open in the tab, the page opened it for itself. */
export const pageStores = (): MemoryStore[] => (new URLSearchParams(location.search).get('tab') === 'page' ? [...G.__stores.values()] : []);
export const peekLibrary = async (): Promise<null> => null;
export const libraryLost = (): boolean => false;
export const findOnPage = async (): Promise<null> => null;
export const usePageLibrary = () => ({ store: null, revision: 0, state: 'closed' as const, retry: null });
export const pageKey = async (): Promise<undefined> => undefined;
/* core/ringOf */
export const ringHere = (): object | null => (G.__signed ? {} : null);
export const keysFor = async (): Promise<never> => { throw new Error('no keys here'); };
export const forgetKeys = (): void => undefined;
/* core/trials */
export const TRIALS = ['orbis-filters', 'sources'] as const;
export const trialOn = (): boolean => G.__signed;
export const useTrial = trialOn;
export const setTrial = (): boolean => false;
