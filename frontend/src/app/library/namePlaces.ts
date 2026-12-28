/**
 * 2026-12-25 — THE PLACES A NAME OF AN IMPORT MAY POINT TO, in the app (`findName.ts`): a store and its neighbours (the Library,
 * Liturgia, other Scriptoria open in this tab), and the knowledge bases a Scriptorium's lens opened (with their lasting name for
 * `@@handle:@name`). Each place answers only for what lies in it — never the first of several.
 */

import type { LibEntry } from './libraryKinds';
import { isRevisionDraft } from './finished';
import { t } from '../core/i18n';
import type { CogitaLibrary } from '../cogita/store';
import type { MissingLink, NamePlace } from './findName';
import { isUuid, openedLibraryNames } from './library';
import type { ImportBase } from './libraryJson';
import type { LibraryStore } from './libraryStore';

type Hit = { readonly id: string; readonly kind?: string; readonly data?: Readonly<Record<string, unknown>> };

/** One store as a place: its own entries by id, key or old key. */
export function storePlace(
  store: { libraryId: string; own(id: string): Hit | undefined; ownByKey(key: string): Hit | undefined },
  name?: string
): NamePlace {
  return {
    id: store.libraryId,
    name: name ?? openedLibraryNames().get(store.libraryId) ?? store.libraryId,
    /* 2026-12-25 — a draft of a new version is never the target of a link (`finished.ts`): its original is. */
    find: (token) => {
      const hit = isUuid(token) ? store.own(token) : store.ownByKey(token);
      return hit === undefined || (hit.kind !== undefined && hit.data !== undefined && isRevisionDraft({ kind: hit.kind, data: hit.data })) ? undefined : hit.id;
    }
  };
}

/** A store and its neighbours (the same ones `LibraryStore.byKey` asks), the store itself named „this Scriptorium/Library". */
export function storePlaces(store: LibraryStore, writing: boolean): NamePlace[] {
  return [storePlace(store, t(writing ? 'libraryData.missing.here' : 'libraryData.missing.hereLibrary')), ...store.peers().map((p) => storePlace(p))];
}

/** A knowledge base as a place: an entry (or a flow, a view, a board) by its lasting name or id. */
export function knowledgePlace(lib: Pick<CogitaLibrary, 'libraryId' | 'entity' | 'byImportRef' | 'docs'>, name: string, handle: string): NamePlace {
  return {
    id: lib.libraryId,
    name,
    ...(handle === '' ? {} : { handle }),
    find: (token) => {
      if (isUuid(token)) return lib.entity(token)?.id ?? lib.docs('board').find((d) => d.id === token)?.id;
      const wanted = token.toLowerCase();
      return lib.byImportRef(wanted, 'entity')?.id ?? lib.byImportRef(wanted, 'flow')?.id ?? lib.byImportRef(wanted, 'view')?.id ?? lib.byImportRef(wanted, 'board')?.id;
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
export function placedBase(store: LibraryStore, writing = false): ImportBase & { all(): readonly LibEntry[] } {
  return {
    /* 2026-12-25 — the whole store, for the preview (where things stand, look-alikes: `importStand.ts`) */
    all: () => store.all(),
    get: (id) => store.get(id),
    byKey: (key) => store.byKey(key),
    own: (id) => store.own(id),
    ownByKey: (key) => store.ownByKey(key),
    places: () => storePlaces(store, writing),
    complete: true
  };
}
