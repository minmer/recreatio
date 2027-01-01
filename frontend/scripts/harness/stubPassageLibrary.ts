/** 2026-12-31 — for `harness/passage.tsx`: the collections somebody signed in can write in: one for everybody, one of their own. */
export * from '../../src/app/library/library.ts';
const G = globalThis as never as { __stores: Map<string, { libraryId: string; areaId: string }>; __signed: boolean };
const rows = () => (G.__signed ? [...G.__stores.values()].map((s, i) => ({ libraryId: s.libraryId, areaId: s.areaId, kind: 'books', writes: true, areaPublic: i === 0, areaRuleAt: i === 0 ? '2026-01-01' : null, name: i === 0 ? 'Otwarta' : 'Moja' })) : []); // i18n-ignore
/** `fresh=1`: this device holds no list yet, only the service has one. */
export const loadLibraries = (from?: string) => (from === 'kept' && new URLSearchParams(location.search).get('fresh') === '1' ? Promise.reject(new Error('not kept')) : Promise.resolve({ libraries: rows() }));
export const openLibraries = (_ring: unknown, list: unknown) => Promise.resolve(list);
export const openedLibraryRow = (id: string) => rows().find((r) => r.libraryId === id);
