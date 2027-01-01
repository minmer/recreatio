/**
 * MY OWN WORKS — FINISHED IS A STATE, NOT A COPY. A finished text of the Scriptorium stands on the shelf under its own id and address, with what has
 * become of it:
 *   written     the text itself
 *   spoken      a delivery: its day and place, a recording, what was said
 *   published   the public edition (`publication`): it names the text it was made from (`source`), so this is known for certain
 *
 * Everything is put together from what this person may open. Where only the edition can be read, nothing here says that there is a text behind it.
 * Other editions of the same work that nobody has written down are only proposed (`likely`); a person says yes (`confirm.ts`).
 * Pure; nothing is stored or moved.
 */
import { isFinished, isRevisionDraft } from '../finished';
import { ids, itemsOf, PUBLICATION_KIND, str, type EntryData, type LibEntry, type Lookup } from '../libraryKinds';
import { readCarrier } from '../versions/types';
import { ownPieces, readPlaces, TEXTWORK_KIND, wordFieldsOf, WORDING_KIND, publishedText } from '../versions/version';
import { formsOf, looseForm } from '../versions/revision';
import { takeWords } from '../versions/carrier';

export type Step = 'written' | 'spoken' | 'published';
export interface Held { readonly entry: LibEntry; readonly libraryId: string }
export interface Edition extends Held {
  readonly step: Step;
  /** The day it was held or published; '' where nobody said. */
  readonly date: string;
  readonly where: string;
  readonly recorded: boolean;
  /** There are words to read. */
  readonly words: boolean;
}
/** One open collection. */
export interface OwnShelf { readonly libraryId: string; all(): readonly LibEntry[] }
export interface OwnIndex {
  readonly home: ReadonlyMap<string, Held>;
  readonly said: ReadonlyMap<string, readonly Held[]>;
  readonly published: ReadonlyMap<string, readonly Held[]>;
}

const put = (map: Map<string, Held[]>, key: string, one: Held): void => { const list = map.get(key); if (list === undefined) map.set(key, [one]); else list.push(one); };
export function ownIndex(shelves: readonly OwnShelf[]): OwnIndex {
  const home = new Map<string, Held>(), said = new Map<string, Held[]>(), published = new Map<string, Held[]>();
  for (const { libraryId, all } of shelves.map((s) => ({ libraryId: s.libraryId, all: s.all() }))) for (const entry of all) {
    const held = { entry, libraryId };
    if (entry.kind === 'text' || entry.kind === 'project') home.set(entry.id, held);
    else if (entry.kind === 'delivery') for (const id of ids(entry.data, 'texts')) put(said, id, held);
    else if (entry.kind === PUBLICATION_KIND && str(entry.data, 'source') !== '') put(published, str(entry.data, 'source'), held);
  }
  return { home, said, published };
}

const recorded = (data: EntryData): boolean => itemsOf(data, 'recordings').length > 0 || str(data, 'audio') !== '' || str(data, 'video') !== '';
const edition = (step: Step, held: Held, date: string, where = ''): Edition => ({ ...held, step, date, where, recorded: step === 'spoken' && recorded(held.entry.data), words: wordFieldsOf(held.entry).length > 0 });
const written = (held: Held): Edition => edition('written', held, str(held.entry.data, 'date'));
const spoken = (held: Held): Edition => edition('spoken', held, str(held.entry.data, 'date'), str(held.entry.data, 'place') || str(held.entry.data, 'occasion'));
const out = (held: Held): Edition => edition('published', held, str(held.entry.data, 'publishedAt').slice(0, 10));
const byDate = (a: Edition, b: Edition): number => a.date.localeCompare(b.date);

/** Everything that has become of one text or book; `[]`: this person may not open it. */
export function editionsOf(id: string, index: OwnIndex): Edition[] {
  const own = index.home.get(id);
  if (own === undefined) return [];
  return [written(own), ...(index.said.get(id) ?? []).map(spoken).sort(byDate), ...(index.published.get(id) ?? []).map(out).sort(byDate)];
}
/** The text a thing belongs to: itself, the text that was held, the text an edition was made from. '' where it is not to be opened. */
export function workOf(entry: LibEntry, index: OwnIndex): string {
  const id = entry.kind === 'delivery' ? ids(entry.data, 'texts').find((x) => index.home.has(x)) ?? '' : entry.kind === PUBLICATION_KIND ? str(entry.data, 'source') : entry.id;
  return index.home.has(id) ? id : '';
}

export type OwnSort = 'text' | 'block' | 'project';
export interface OwnWork extends Held { readonly sort: OwnSort; readonly title: string; readonly date: string; readonly editions: readonly Edition[] }
/** The finished works, the newest first. Somebody else's text that is only kept, a draft of a new version and an entrance of the archive are none. */
export function ownWorks(index: OwnIndex): OwnWork[] {
  const delivered = new Set(index.said.keys()), none = { get: () => undefined };
  const works: OwnWork[] = [];
  for (const held of index.home.values()) {
    const { entry } = held, { data } = entry;
    if (isRevisionDraft(entry) || !isFinished(entry, none, delivered) || str(data, 'origin') === 'quoted' || str(data, 'projectType') === 'index') continue;
    const editions = editionsOf(entry.id, index), days = editions.map((e) => e.date).filter((d) => d !== '');
    works.push({ ...held, sort: entry.kind === 'project' ? 'project' : str(data, 'use') === 'block' ? 'block' : 'text', title: str(data, 'title').trim(), date: days.sort()[days.length - 1] ?? '', editions });
  }
  return works.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

/* -- What a person has written down --------------------------------------------------------------------------------------------------------- */

export interface Reach { readonly look: Lookup; pointing(id: string): readonly LibEntry[] }
/** The text a version speaks about as a whole; '' for a version of some words, or of a book. */
const wholeOf = (w: LibEntry): string => { const c = readCarrier(w.data.from); return c?.in === 'text' && c.words === undefined && c.from === undefined ? c.entry : ''; };
export interface Said { readonly texts: readonly LibEntry[]; readonly books: readonly LibEntry[]; readonly by: readonly LibEntry[] }
/** Other texts and books somebody has called the same work. */
export function saidSame(id: string, reach: Reach): Said {
  const by = reach.pointing(id).filter((e) => e.kind === WORDING_KIND && wholeOf(e) === id);
  const beside = [...new Set(by.flatMap((w) => ids(w.data, 'of')))].filter((x) => reach.look.get(x)?.kind === TEXTWORK_KIND).flatMap((x) => reach.pointing(x)).map(wholeOf);
  const books = by.flatMap((w) => readPlaces(w.data)).filter((p) => p.locator === '' && p.words === undefined && p.part === undefined).map((p) => p.work);
  const known = (list: readonly string[]): LibEntry[] => [...new Set(list)].filter((x) => x !== '' && x !== id).flatMap((x) => reach.look.get(x) ?? []);
  return { texts: known(beside), books: known(books), by };
}
/** Passages of a text that somebody has connected with a source. */
export const connectedFrom = (id: string, reach: Reach): LibEntry[] => reach.pointing(id).filter((e) => {
  const c = e.kind === WORDING_KIND ? readCarrier(e.data.from) : null;
  return c?.in === 'text' && c.entry === id && c.words !== undefined && readPlaces(e.data).length > 0;
});

/* -- What could be the same work ------------------------------------------------------------------------------------------------------------- */

export interface Likely extends Held { /** Mostly the same words, the same title on the same day, or a book with the same title. */ readonly why: 'words' | 'day' | 'book' }
const RUN = 4, ENOUGH = 0.5, FEW = 30;
const runs = new WeakMap<object, ReadonlySet<string>>();
/** The runs of four words of a text: two texts that share half of them are hardly two works. */
function runsOf(entry: LibEntry): ReadonlySet<string> {
  const had = runs.get(entry.data);
  if (had !== undefined) return had;
  const field = wordFieldsOf(entry)[0], words = field === undefined ? [] : formsOf(takeWords(ownPieces(entry.data, field))?.text ?? '').map(looseForm);
  const made = new Set(words.slice(RUN - 1).map((_, i) => words.slice(i, i + RUN).join(' ')));
  runs.set(entry.data, made);
  return made;
}
export function sharedWords(a: LibEntry, b: LibEntry): number {
  const x = runsOf(a), y = runsOf(b), [few, many] = x.size <= y.size ? [x, y] : [y, x];
  if (few.size < FEW) return 0;
  let n = 0;
  for (const r of few) if (many.has(r)) n += 1;
  return n / few.size;
}
const named = (e: LibEntry): string => formsOf(str(e.data, 'title')).map(looseForm).join(' ');

/** Texts and books that may be this work under another id. Compared are only those with its title or its day; a title of one short word says nothing. */
export function likely(entry: LibEntry, index: OwnIndex, books: readonly Held[], not: ReadonlySet<string> = new Set()): Likely[] {
  const title = named(entry), says = title.length >= 6, day = str(entry.data, 'date'), found: Likely[] = [];
  if (entry.kind === 'text') for (const held of index.home.values()) {
    const e = held.entry;
    if (e.id === entry.id || e.kind !== 'text' || not.has(e.id) || isRevisionDraft(e) || isRevisionDraft(entry) || str(e.data, 'origin') === 'quoted') continue;
    const sameTitle = says && named(e) === title, sameDay = day !== '' && str(e.data, 'date') === day;
    if (!sameTitle && !sameDay) continue;
    if (sharedWords(entry, e) >= ENOUGH) found.push({ ...held, why: 'words' });
    else if (sameTitle && sameDay) found.push({ ...held, why: 'day' });
  }
  if (says) for (const held of books) if (held.entry.kind === 'work' && !not.has(held.entry.id) && named(held.entry) === title) found.push({ ...held, why: 'book' });
  return found;
}
/** What an edition is called. */
export const editionTitle = (entry: LibEntry): string => (entry.kind === PUBLICATION_KIND ? str(entry.data, 'title') || str(publishedText(entry.data) ?? {}, 'title') : str(entry.data, 'title')).trim();

/** The text, the days it was held and what was published of it: what is known to be one work is not proposed again as something alike. */
export function lineOf(entry: LibEntry | undefined, pointing: Reach['pointing']): string[] {
  if (entry === undefined) return [];
  const roots = entry.kind === 'delivery' ? ids(entry.data, 'texts') : entry.kind === PUBLICATION_KIND ? [str(entry.data, 'source')] : entry.kind === 'text' ? [entry.id] : [];
  return roots.filter((id) => id !== '').flatMap((id) => [id, ...pointing(id).filter((e) => (e.kind === 'delivery' && ids(e.data, 'texts').includes(id)) || (e.kind === PUBLICATION_KIND && str(e.data, 'source') === id)).map((e) => e.id)]);
}
