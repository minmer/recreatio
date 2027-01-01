/**
 * MY OWN WORKS — WHAT A YES WRITES: versions beside (`wording`, `textwork`), never a change in a text, an edition or a book. Taking them away again
 * takes the yes away again.
 */
import { libraryKindOf, openedLibraryRow, openedLibraryWrites } from '../library';
import { type LibEntry, type Lookup } from '../libraryKinds';
import type { SaveInput } from '../libraryStore';
import { entryFor, joined, withPlace } from '../versions/save';
import { asWording } from '../versions/version';

/** "The same work": two texts name one work; a book stands as the printed edition of the text. */
export function sameWork(text: LibEntry, other: LibEntry, title: string, look: Lookup, said: readonly LibEntry[] = []): SaveInput[] {
  const own = asWording(text, look);
  if (own === null) return [];
  /* somebody has said something about this text before: that is carried on */
  const had = said[0] === undefined ? null : asWording(said[0], look), a = had === null ? { version: own, input: entryFor(own, false) } : { version: had, input: entryFor(had, true) };
  if (other.kind === 'work') return [withPlace(a.input, { id: '', work: other.id, locator: '', role: 'printed' })];
  const b = asWording(other, look);
  return b === null ? [] : joined(a, { version: b, input: entryFor(b, false) }, title);
}
const areaOf = (libraryId: string): string => openedLibraryRow(libraryId)?.areaId ?? '';
/**
 * Where it can be kept: a Library one may write in that is not public. A public one would tell everybody that there is a private text, and the guard of
 * public things would refuse it anyway. First the Libraries of the groups that also have a Scriptorium: there the readers are the same.
 */
export function shelvesFor<S extends { readonly libraryId: string }>(stores: readonly S[]): S[] {
  const writing = new Set(stores.filter((s) => { const row = openedLibraryRow(s.libraryId); return row !== undefined && libraryKindOf(row) === 'writing'; }).map((s) => areaOf(s.libraryId)));
  const mine = stores.filter((s) => { const row = openedLibraryRow(s.libraryId); return row !== undefined && libraryKindOf(row) === 'books' && row.areaPublic !== true && openedLibraryWrites(s.libraryId); });
  return [...mine.filter((s) => writing.has(areaOf(s.libraryId))), ...mine.filter((s) => !writing.has(areaOf(s.libraryId)))];
}
const INTO = 'app.sources.into';
export const chosenShelf = (): string => { try { return localStorage.getItem(INTO) ?? ''; } catch { return ''; } };
export const chooseShelf = (libraryId: string): void => { try { localStorage.setItem(INTO, libraryId); } catch { /* without storage: the first one each time */ } };
export const privateShelf = <S extends { readonly libraryId: string }>(stores: readonly S[], chosen = chosenShelf()): S | undefined => { const mine = shelvesFor(stores); return mine.find((s) => s.libraryId === chosen) ?? mine[0]; };
/**
 * A Library of another group than the text may have readers who cannot open the text: then what is written carries no title and no words of it, only
 * a pointer that shows them nothing.
 */
export const withoutWords = (saves: readonly SaveInput[], textIn: string, into: string, known: (id: string) => boolean): SaveInput[] =>
  areaOf(textIn) !== '' && areaOf(textIn) === areaOf(into) ? [...saves] : saves.map((s) => { if (s.id !== undefined && known(s.id)) return s; const { title: _, ...data } = s.data; return { ...s, data }; });

/* -- "Not the same": remembered on this device only --------------------------------------------------------------------------------------------- */

const KEPT = 'app.sources.no', MOST = 2000;
export function saidNo(): ReadonlySet<string> { try { const v: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []); } catch { return new Set(); } }
export function sayNo(key: string): void { try { localStorage.setItem(KEPT, JSON.stringify([...saidNo(), key].slice(-MOST))); } catch { /* without storage: only until the page is closed */ } }
export const pairKey = (a: string, b: string): string => [a, b].sort().join('=');
