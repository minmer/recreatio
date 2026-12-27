/**
 * 2026-12-27 — THE COLLECTIONS OF LITURGIA AS A SELECTION READS THEM: a songbook points into several of them, a piece of music at its words. Each is read
 * once and again only when something in it changed (the stores tell every change of a neighbour, which would mean reading all of them each time).
 */
import { openedLibraryKind, openedLibraryNames } from '../library';
import { loadedStores, type Entry, type LibraryStore } from '../libraryStore';
import { effectiveEntities } from './defaults';
import { entitiesOf, indexOf } from './resources';
import type { LitEntity } from './schema';
import type { Room } from '../../scriptorium/songbook/songbook';

const read = new WeakMap<Entry, readonly LitEntity[]>();
const kept = new WeakMap<LibraryStore, { readonly revision: number; readonly own: readonly LitEntity[]; readonly room: Room }>();

export interface OwnRoom { readonly own: readonly LitEntity[]; readonly room: Room }
export function roomOfStore(store: LibraryStore): OwnRoom {
  const had = kept.get(store);
  if (had !== undefined && had.revision === store.revision) return had;
  const own = store.all().flatMap((e) => { let made = read.get(e); if (made === undefined) { made = entitiesOf([e]); read.set(e, made); } return [...made]; });
  if (had !== undefined && had.own.length === own.length && own.every((e, i) => e === had.own[i])) { const same = { ...had, revision: store.revision }; kept.set(store, same); return same; }
  const entities = effectiveEntities(own);
  const made = { revision: store.revision, own, room: { libraryId: store.libraryId, name: openedLibraryNames().get(store.libraryId) ?? '', entities, index: indexOf(entities) } };
  kept.set(store, made);
  return made;
}
/** Every collection of Liturgia open in this tab. */
export const liturgyStores = (): LibraryStore[] => loadedStores().filter((s) => openedLibraryKind(s.libraryId) === 'liturgy');
export const storeById = (libraryId: string): LibraryStore | undefined => loadedStores().find((s) => s.libraryId === libraryId);
export const roomById = (libraryId: string): Room | undefined => { const s = liturgyStores().find((x) => x.libraryId === libraryId); return s === undefined ? undefined : roomOfStore(s).room; };
