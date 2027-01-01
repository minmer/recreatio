/**
 * VERSIONS — THE THING AT AN ADDRESS: a kept version, an old thing that carries words, or words nobody has kept yet (a passage of a book, some
 * words of an own text). `kept` says which: only what is kept can be divided or get a second place; anything else is kept first.
 */
import { ids, str, type LibEntry, type Lookup } from '../libraryKinds';
import { wordSpans } from '../words';
import type { Address } from './address';
import { takeWords } from './carrier';
import { readPlace, readVersion, wordsOf, type Ground } from './load';
import { narrowed } from './make';
import { keyOf, revOf } from './revision';
import { asWording, passageVersion, type Version } from './version';
import { missing, type Words } from './types';

export interface Opened { readonly version: Version; readonly words: Words; readonly kept: boolean; /** The entry some words were taken from. */ readonly parent?: LibEntry }

export async function openAddress(at: Address, ground: Ground): Promise<Opened | null> {
  const look: Lookup = { get: (id) => ground.get(id), byKey: () => undefined };
  if ('work' in at) {
    const book = ground.get(at.work), got = book === undefined ? null : await readPlace(at.work, at.locator, ground, at.words, at.part);
    if (got === null || got.words.state !== 'same') return null;
    return { version: passageVersion(got.carrier, got.words.text, got.words.divisions, str(book!.data, 'language')), words: got.words, kept: false };
  }
  const entry = ground.get(at.entry), whole = entry === undefined ? null : asWording(entry, look, at.lyrics === true ? 'lyrics' : undefined);
  if (entry === undefined || whole === null) return null;
  const words = await readVersion(whole, ground);
  const read = words.state === 'same' ? { ...whole, text: words.text, rev: words.rev, key: keyOf(words.text), divisions: words.divisions } : whole;
  if (at.words === undefined || words.state !== 'same' || whole.carrier === null) return { version: read, words, kept: true };
  /* the marked words, counted through everything the thing says */
  const cut = takeWords([{ raw: words.text, spans: wordSpans(words.text), marked: false, before: '\n\n' }], at.words);
  if (cut === null) return { version: { ...read, text: null }, words: missing('words'), kept: true };
  const first = narrowed({ ...whole.carrier, rev: words.rev }, at.words, cut.text), said = await wordsOf(first, ground);
  /* the paragraphs of an own text are joined a little differently than its pieces: what was read back counts */
  const carrier = said.state === 'changed' ? { ...first, rev: revOf(said.now), key: keyOf(said.now) } : first, now = said.state === 'changed' ? await wordsOf(carrier, ground) : said;
  if (now.state !== 'same') return { version: { ...read, text: null }, words: now, kept: true };
  const part: Version = {
    id: `${entry.id}/${at.words.join('-')}`, origin: 'passage', carrier, title: '', lang: read.lang, of: [], text: now.text, rev: now.rev, key: keyOf(now.text), divisions: now.divisions,
    /* a sentence of a quotation stands where the quotation stands; which words it is there nobody has counted */
    places: read.places.map(({ rev: _, words: __, asPrinted: ___, breaks: ____, ...p }) => p)
  };
  return { version: part, words: now, kept: false, parent: entry };
}
/** The language of a thing nobody has given one: that of the book it stands in. */
export const langOf = (v: Version, ground: Ground): string => v.lang || v.places.map((p) => str(ground.get(p.work)?.data ?? {}, 'language')).find((l) => l !== '') || '';
export const booksOf = (v: Version, ground: Ground): LibEntry[] => [...new Set(v.places.flatMap((p) => { const w = ground.get(p.work); return w === undefined ? [] : [p.work, ...ids(w.data, 'editionOf')]; }))].flatMap((id) => ground.get(id) ?? []);
