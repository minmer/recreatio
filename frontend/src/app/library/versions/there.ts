/**
 * VERSIONS — WHAT REALLY STANDS AT A PLACE. A version says "these words stand there"; where the book is here, that is looked up, not believed.
 *   same     exactly these words · signs    only other signs or line breaks · differs   other words: they are shown
 *   none     the words are not to be found there · unread   the text of this book is not here
 */
import { textsOfWork } from '../sourceText';
import { countWords, findWords, piecesAt, takeWords } from './carrier';
import { openParts, partsAt, type Ground } from './load';
import { bestRange } from './repair';
import { formsOf, looseForm, revOf } from './revision';
import type { VPlace } from './version';
import type { WordRange } from './types';

export type There = { readonly state: 'same' | 'signs' | 'differs'; readonly now: string; readonly rev: string; readonly words: WordRange } | { readonly state: 'none' | 'unread' };

export async function whatStands(text: string, place: VPlace, ground: Ground): Promise<There> {
  const old = formsOf(text), rev = revOf(text);
  /* accents and a note number glued to a word are no other words */
  const loose = (forms: readonly string[]): string => forms.map(looseForm).join(' '), mine = new Set(old.map(looseForm));
  let found: There = { state: 'unread' };
  for (const { manifest } of textsOfWork(ground.texts, place.work)) {
    const parts = partsAt(manifest, place.locator, place.part), opened = parts.length === 0 || (place.locator === '' && place.part === undefined && manifest.parts.length > 1) ? null : await openParts(ground, manifest, parts);
    if (opened === null) continue;
    const pieces = piecesAt(opened, place.locator), exact = findWords(pieces, old.length, rev, place.words?.[0] ?? 1);
    if (exact !== null) return { state: 'same', now: text, rev, words: exact };
    const range = countWords(pieces) === 0 ? null : bestRange(old, pieces, place.words), got = range === null ? null : takeWords(pieces, range);
    if (got === null || range === null) { found = { state: 'none' }; continue; }
    const now = { now: got.text, rev: revOf(got.text), words: range };
    if (loose(formsOf(got.text)) === loose(old)) return { state: 'signs', ...now };
    const shared = formsOf(got.text).filter((w) => mine.has(looseForm(w))).length;
    if (shared * 2 >= old.length) found = { state: 'differs', ...now }; else if (found.state === 'unread') found = { state: 'none' };
  }
  return found;
}
