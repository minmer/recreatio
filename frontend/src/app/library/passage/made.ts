/** PASSAGES — the address of a passage from inside the app: what is public is what the open collections say of themselves. */
import { orbisRows, openedLibraryRow } from '../library';
import type { LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { readByAll } from '../../refs/publicOnly';
import { addressOf, type MadeAddress } from './address';

export const homeOf = (id: string): string | undefined => loadedStores().find((s) => s.own(id) !== undefined)?.libraryId;
export const publicLibrary = (libraryId: string | undefined): boolean => libraryId !== undefined && readByAll(openedLibraryRow(libraryId) ?? orbisRows().find((r) => r.libraryId === libraryId)) === true;

export const addressHere = (work: LibEntry, locator: string, first: string, last: string): MadeAddress =>
  addressOf({ work, locator, first, last, isPublic: (id) => publicLibrary(homeOf(id)), others: loadedStores().flatMap((s) => s.ofKind('work')), libraryOf: homeOf });
