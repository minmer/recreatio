/**
 * 2026-12-25 — THE STUDIO OF AN AREA (documentation/CANTORIUM.md "Data model"): a collection of kind `studio` (`STUDIO_KIND`, 0160),
 * one per area, in the same sealed store as the Library, the Scriptorium and Cogita — the same keys, epochs and visibility by area.
 * Here it is found (the list of the account names it: `studioRows()` after `loadLibraries()`), made when an area has none yet, and
 * opened as a `LibraryStore` (`storeOf`). A studio's store has no neighbours: nothing it holds is resolved, searched or cited
 * through another part's store, and it resolves nothing through theirs (`setPeers(() => [])`). Browser glue around pure choices.
 */

import { createLibrary, loadLibraries, openedLibraryKind, openLibraries, STUDIO_KIND, studioRows, type LibraryRow, type OpenLibrary } from '../../library/library';
import { loadedStores, storeOf, type LibraryStore } from '../../library/libraryStore';
import type { Ring } from '../../core/keys';
import { StudioError } from './docs';

/** The studio among listed rows for an area (one per area; should a second appear, the oldest counts). Pure. */
export function pickStudio(rows: readonly LibraryRow[], areaId: string): LibraryRow | null {
  const mine = rows.filter((r) => r.kind === STUDIO_KIND && r.areaId.toLowerCase() === areaId.toLowerCase());
  mine.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  return mine[0] ?? null;
}

/** The studio's store, isolated from the other parts' stores. */
export function studioStore(ring: Ring, row: Pick<LibraryRow, 'libraryId' | 'areaId'>): LibraryStore {
  const store = storeOf(ring, row);
  store.setPeers(() => []);
  return store;
}

export interface OpenStudio {
  readonly library: OpenLibrary;
  readonly store: LibraryStore;
}

/**
 * THE STUDIO OF THIS AREA, OPENED AND SYNCED. Without one: made when `create` says so (who may make collections in the area decides
 * the service — a refusal comes as its `WorkspaceError`), otherwise `null`. `name` is the sealed name of a new studio.
 */
export async function openStudio(ring: Ring, areaId: string, options: { readonly create?: boolean; readonly name?: string } = {}): Promise<OpenStudio | null> {
  await loadLibraries();
  let row = pickStudio(studioRows(), areaId);
  if (row === null) {
    if (options.create !== true) return null;
    await createLibrary(ring, areaId, options.name ?? '', STUDIO_KIND);
    await loadLibraries();
    row = pickStudio(studioRows(), areaId);
    if (row === null) throw new StudioError('noStudio', { area: areaId });
  }
  const [library] = await openLibraries(ring, [row]);
  const store = studioStore(ring, row);
  await store.sync();
  return { library: library!, store };
}

/** Every studio this account may read, as the last list named them, opened (names unsealed). */
export async function readableStudios(ring: Ring): Promise<OpenLibrary[]> {
  await loadLibraries();
  return openLibraries(ring, studioRows());
}

/** The studios open in this tab (for "recordings in the Cantorium" on a score's page, `store/refs.ts`). */
export const openStudioStores = (): LibraryStore[] => loadedStores().filter((s) => openedLibraryKind(s.libraryId) === STUDIO_KIND);
