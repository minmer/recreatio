/** 2026-12-31 — for `harness/shareLive.tsx`: the collections somebody signed in can write in, as the window for showing something asks for them. */
export * from '../../src/app/library/library.ts';
const G = globalThis as never as { __stores: Map<string, { libraryId: string; areaId: string }> };
export const openedLibraryRow = (id: string) => (G.__stores.has(id) ? { libraryId: id, areaId: G.__stores.get(id)!.areaId, kind: 'liturgy', writes: true, areaPublic: false } : undefined);
export const openedLibraryWrites = (id: string): boolean => G.__stores.has(id);
export const openedLibraryNames = (): ReadonlyMap<string, string> => new Map([...G.__stores.keys()].map((id) => [id, 'Pieśni znad rzeki']));
