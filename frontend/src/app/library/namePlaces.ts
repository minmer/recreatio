/**
 * 2026-12-25 — THE PLACES A NAME OF AN IMPORT MAY POINT TO, in the app (`findName.ts`): a store and its neighbours (the Library,
 * Liturgia, other Scriptoria open in this tab), and the knowledge bases a Scriptorium's lens opened (with their lasting name for
 * `@@handle:@name`). Each place answers only for what lies in it — never the first of several.
 */

import { t } from '../core/i18n';
import type { CogitaLibrary } from '../cogita/store';
import type { MissingLink, NamePlace } from './findName';
import { isUuid, openedLibraryNames } from './library';
import type { ImportBase } from './libraryJson';
import type { LibraryStore } from './libraryStore';

/** One store as a place: its own entries by id, key or old key. */
export function storePlace(
  store: { libraryId: string; own(id: string): { id: string } | undefined; ownByKey(key: string): { id: string } | undefined },
  name?: string
): NamePlace {
  return {
    id: store.libraryId,
    name: name ?? openedLibraryNames().get(store.libraryId) ?? store.libraryId,
    find: (token) => (isUuid(token) ? store.own(token)?.id : store.ownByKey(token)?.id)
  };
}

/** A store and its neighbours (the same ones `LibraryStore.byKey` asks), the store itself named „this Scriptorium/Library". */
export function storePlaces(store: LibraryStore, writing: boolean): NamePlace[] {
  return [storePlace(store, t(writing ? 'libraryData.missing.here' : 'libraryData.missing.hereLibrary')), ...store.peers().map((p) => storePlace(p))];
}

/** A knowledge base as a place: an entry (or a flow, a view) by its lasting name or id. */
export function knowledgePlace(lib: Pick<CogitaLibrary, 'libraryId' | 'entity' | 'byImportRef'>, name: string, handle: string): NamePlace {
  return {
    id: lib.libraryId,
    name,
    ...(handle === '' ? {} : { handle }),
    find: (token) => {
      if (isUuid(token)) return lib.entity(token)?.id;
      const wanted = token.toLowerCase();
      return lib.byImportRef(wanted, 'entity')?.id ?? lib.byImportRef(wanted, 'flow')?.id ?? lib.byImportRef(wanted, 'view')?.id;
    }
  };
}

/** The check on the server (and any text report): the links without a target in one line, the not-checked ones in another. */
export function missingCheckLines(missing: readonly MissingLink[]): string[] {
  const line = (m: MissingLink) => t('libraryData.missing.line', { where: m.where, ref: m.ref });
  const real = missing.filter((m) => m.unchecked !== true);
  const unseen = missing.filter((m) => m.unchecked === true);
  return [
    ...(real.length === 0 ? [] : [t('libraryData.missing.check', { list: real.map(line).join('; ') })]),
    ...(unseen.length === 0 ? [] : [t('libraryData.missing.checkUnchecked', { list: unseen.map(line).join('; ') })])
  ];
}

/**
 * A store as the base of an import that knows its places: a name in this store and in a neighbour is said, never guessed
 * (`planLibraryImport`). Everything else is the store's own answer.
 */
export function placedBase(store: LibraryStore, writing = false): ImportBase {
  return {
    get: (id) => store.get(id),
    byKey: (key) => store.byKey(key),
    own: (id) => store.own(id),
    ownByKey: (key) => store.ownByKey(key),
    places: () => storePlaces(store, writing),
    complete: true
  };
}
