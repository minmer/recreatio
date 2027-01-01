/** VERSIONS — how things are called on the page. */
import { appLang, localeOf } from '../../core/i18n';
import { entryTitle, str, type LibEntry, type Lookup } from '../libraryKinds';
import { loadedStores, type Entry } from '../libraryStore';
import { workScheme } from '../locations';
import { hitHref, hitTitle } from '../refLabels';
import { entryTextPath } from './address';
import { hasText, partLabel, type Ground } from './load';
import { containerPath } from '../library';
import type { Version, VPlace } from './version';

export const langName = (code: string): string => { if (code === '') return ''; try { return new Intl.DisplayNames([localeOf(appLang())], { type: 'language' }).of(code) ?? code; } catch { return code; } };
export const storeOfEntry = (id: string) => loadedStores().find((s) => s.own(id) !== undefined);

/** The name of an entry, and the page where it lives. */
export function nameOf(e: LibEntry): string {
  const store = storeOfEntry(e.id);
  return store === undefined ? entryTitle(e, { get: () => undefined, byKey: () => undefined }) : hitTitle(e as Entry, store);
}
export const hrefOf = (e: LibEntry): string | null => { const store = storeOfEntry(e.id); return store === undefined ? null : hitHref(e as Entry, store); };

/** The book opened at a place; where only the book is known, its own page. */
export function bookHref(p: Pick<VPlace, 'work' | 'locator'>, ground: Ground): string | null {
  const work = ground.get(p.work), store = storeOfEntry(p.work);
  if (work === undefined || store === undefined) return null;
  return hasText(p.work, ground) ? containerPath(store.libraryId, p.work, 'tekst', ...(p.locator === '' ? [] : [p.locator])) : hrefOf(work);
}

/**
 * A place in words. `counted`: the app counted it itself (a part of an e-book file, a paragraph); it helps to find the words here and is no place
 * anybody could look up in a printed book, so it never goes into a footnote.
 */
export function placeWords(p: Pick<VPlace, 'work' | 'locator' | 'part'>, ground: Ground): { readonly book: string; readonly at: string; readonly counted: boolean } {
  const work = ground.get(p.work), book = work === undefined ? '' : nameOf(work);
  if (p.locator !== '') return { book, at: p.locator, counted: isCounted(work, p.locator) };
  return { book, at: p.part === undefined ? '' : partLabel(p.work, p.part, ground), counted: true };
}
/** A place that only this app has counted: nothing is written, or a number in the outline of a file without pages. */
export const isCounted = (work: LibEntry | undefined, locator: string): boolean => locator.trim() === '' || (work !== undefined && workScheme(work.data) === 'outline' && !/\bs\.\s*\d/.test(locator)); // i18n-ignore

const BEGINS = 9;
export const firstWords = (text: string): string => { const w = text.replace(/\s+/g, ' ').trim().split(' '); return w.length <= BEGINS ? w.join(' ') : `${w.slice(0, BEGINS).join(' ')} …`; };
/** What a version is called in a list: its title, its translator, its book, else its first words. */
export function versionName(v: Version, look: Lookup): string {
  const book = v.places[0] === undefined ? undefined : look.get(v.places[0].work);
  const said = [v.title, v.translator ?? '', book === undefined ? '' : str(book.data, 'title')].filter((x, i, all) => x !== '' && all.indexOf(x) === i).join(' · ');
  return said || (v.text === null ? '' : firstWords(v.text)) || (v.entry === undefined ? '' : nameOf(v.entry));
}
export const textHref = (v: Version): string => entryTextPath(v.entry?.id ?? v.id, v.origin === 'lyrics');
