/**
 * PASSAGES — THE LASTING ADDRESS: `#/passage/<id>/<place>[/<first words>...<last words>][?in=<collection>]`.
 *
 *   id       the work, my text, a delivery, a quotation or a stored passage; the public description of the work where there is one
 *   place    as a person writes it (`J 6,35` · `t. 1, rozdz. 5` · `s. 45`), a blank as `_`
 *   words    how the passage begins and ends, in small letters without accents, joined by hyphens: they decide when the place has moved
 *   in       only for a collection everybody reads: where an entry that was joined with another one is looked for
 *
 * It never comes to mean something else. A place in the structure of the book stands before a page; a page is only ever a page of the edition the id
 * names (`addressOf` leaves it out when the id is that of another edition).
 *
 * Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { formatPlace, greekPlace, isStructural, parsePlace, workOptions, workScheme } from '../locations';
import { ids, str, type LibEntry } from '../libraryKinds';
import { formsIn } from './stream';

export interface PassageAddress {
  readonly id: string;
  readonly place: string;
  readonly first: readonly string[];
  readonly last: readonly string[];
  readonly in?: string;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Letters stay readable (`Łk_10,30`); only what would cut the address is written as a code. */
const word = (text: string): string => text.trim().replace(/\s+/g, ' ').replace(/[%#?&/\\"<>]/g, encodeURIComponent).replace(/–/g, '-').replace(/ /g, '_');

export function passagePath(a: PassageAddress): string {
  const words = a.first.length === 0 ? '' : a.last.length === 0 ? a.first.join('-') : `${a.first.join('-')}...${a.last.join('-')}`;
  /* without a place the words still need their slot */
  const place = a.place.trim() === '' ? (words === '' ? '' : '-') : word(a.place);
  return `#/passage/${[a.id.toLowerCase(), place, words].filter((x, i) => i === 0 || x !== '').join('/')}${a.in === undefined ? '' : `?in=${a.in}`}`;
}

/** An address as it came in (already taken apart at its strokes); `null`: it is none. */
export function readPassagePath(slug: string | null, tail: readonly string[], inside: string | null = null): PassageAddress | null {
  if (slug === null || !ID.test(slug)) return null;
  const place = (tail[0] ?? '').replace(/_/g, ' ').trim(), [first = '', last = ''] = (tail[1] ?? '').split(/\.{3}|…/u);
  return { id: slug.toLowerCase(), place: place === '-' ? '' : place.slice(0, 200), first: formsIn(first).slice(0, 12), last: formsIn(last).slice(0, 12), ...(inside !== null && ID.test(inside) ? { in: inside.toLowerCase() } : {}) };
}

/* -- Making one ------------------------------------------------------------------------------------------------------------------------- */

/** Two entries that describe one and the same edition: a page of the one is a page of the other. */
export function sameEdition(a: LibEntry, b: LibEntry): boolean {
  if (a.id === b.id) return true;
  const isbn = (e: LibEntry): string[] => str(e.data, 'isbn').split(/[,;]/).map((x) => x.replace(/[^0-9Xx]/g, '')).filter((x) => x.length >= 10);
  const x = isbn(a), y = isbn(b);
  if (x.length > 0 && y.length > 0) return x.some((i) => y.includes(i));
  const same = (k: string) => str(a.data, k).trim().toLowerCase() !== '' && str(a.data, k).trim().toLowerCase() === str(b.data, k).trim().toLowerCase();
  return same('year') && same('publisher') && str(a.data, 'edition').trim() === str(b.data, 'edition').trim();
}

/** The public description of a work: it itself, the work it is an edition of, or another edition of that one. `null`: there is none. */
export function publicDescription(work: LibEntry, isPublic: (id: string) => boolean, others: readonly LibEntry[] = []): LibEntry | null {
  if (isPublic(work.id)) return work;
  const root = ids(work.data, 'editionOf')[0];
  const near = others.filter((o) => o.kind === 'work' && o.id !== work.id && isPublic(o.id) && (o.id === root || ids(o.data, 'editionOf')[0] === work.id || (root !== undefined && ids(o.data, 'editionOf')[0] === root)));
  return near.find((o) => sameEdition(o, work)) ?? near.find((o) => o.id === root) ?? near[0] ?? null;
}

export interface MadeAddress {
  readonly address: PassageAddress;
  /** The id is that of an entry only some may read: nothing public may carry this address. */
  readonly narrow: boolean;
  /** A page was left out, because it belongs to another edition than the id. */
  readonly pageLeft: boolean;
}
export function addressOf(ask: {
  readonly work: LibEntry;
  /** As typed or as the reader of the text counted it. */
  readonly locator: string;
  readonly first?: string;
  readonly last?: string;
  readonly isPublic: (id: string) => boolean;
  /** Works that may be its public description. */
  readonly others?: readonly LibEntry[];
  readonly libraryOf?: (id: string) => string | undefined;
}): MadeAddress {
  const to = publicDescription(ask.work, ask.isPublic, ask.others) ?? ask.work, narrow = !ask.isPublic(to.id);
  const place = parsePlace(ask.locator, workScheme(ask.work.data), workOptions(ask.work.data)), pages = place.pages.length > 0, pageStays = pages && !isStructural(place) && sameEdition(ask.work, to);
  /* what no rule reads stays as it was typed, unless it is a page of another edition */
  /* the page of the address asks the work it names how it counts its psalms; where that one has no such number, the words lead there */
  const own = isStructural(place) && workOptions(to.data).psalms === 'greek' ? greekPlace(place) : place;
  const said = own === null ? '' : isStructural(place) ? formatPlace({ ...own, pages: [], rest: '' }) : pages && !pageStays ? '' : place.spans.length === 0 && !pages ? ask.locator.trim() : formatPlace(place, ask.locator);
  const home = narrow ? undefined : ask.libraryOf?.(to.id);
  const first = formsIn(ask.first ?? '').slice(0, 6), last = formsIn(ask.last ?? '').slice(-6);
  return { address: { id: to.id, place: said, first, last: last.join(' ') === first.join(' ') ? [] : last, ...(home === undefined ? {} : { in: home }) }, narrow, pageLeft: pages && !isStructural(place) && !pageStays };
}

export { passageIdsIn } from './idsIn';
