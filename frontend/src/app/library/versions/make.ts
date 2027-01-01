/**
 * VERSIONS — A SMALL TEXT MADE BY MARKING WORDS. It points at the marked words and copies nothing. Only when a person leaves something out,
 * changes a word or translates does it hold words of its own; then the place says which words stand there (`rev`).
 *
 * `locateWords` finds what was marked among the words of the book (what a browser gives back is a string and where it began, no numbers);
 * `carrierFor` writes the address and reads it back before anybody keeps it. Pure; the ground is handed over.
 */
import { selectionLocator, type Edition, type SourceBlock } from '../sourceText';
import type { SchemeId } from '../locations';
import { wordForm, type StoredWords } from '../words';
import { countWords, piecesAt, piecesOfBlocks, takeWords, type Piece } from './carrier';
import { wordsOf, type Ground } from './load';
import { formsOf, keyOf, markOf, revOf, tidy } from './revision';
import type { Carrier, WordRange } from './types';

const formsIn = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => p.spans.map(([a, b]) => wordForm(p.raw.slice(a, b))));

/** Which words were marked: `near` is how many words stand before it. Half words at the edges count as whole. `null`: they do not stand here. */
export function locateWords(pieces: readonly Piece[], marked: string, near: number): WordRange | null {
  const all = formsIn(pieces), want = formsOf(marked), n = want.length;
  if (n === 0) return null;
  const fits = (i: number, k: number): boolean => {
    const here = all[i + k]!, w = want[k]!;
    if (here === w) return true;
    if (n === 1) return here.includes(w);
    return k === 0 ? here.endsWith(w) : k === n - 1 ? here.startsWith(w) : false;
  };
  for (let d = 0; d <= all.length; d += 1) for (const i of d === 0 ? [near] : [near - d, near + d]) {
    if (i < 0 || i + n > all.length) continue;
    let k = 0;
    while (k < n && fits(i, k)) k += 1;
    if (k === n) return [i + 1, i + n];
  }
  return null;
}

/** What was marked in the reader: the blocks, the words as they were shown, and how many words of the first block stand before them. */
export interface Marked { readonly first: number; readonly last: number; readonly text: string; readonly before: number }
export interface PartHere { readonly work: string; readonly key: string; readonly blocks: readonly SourceBlock[]; readonly words: StoredWords | null; readonly scheme: SchemeId; readonly edition: Edition }

/** The address of marked words in a book; `null`: they are no running text (a note, a picture). */
export async function carrierFor(marked: Marked, here: PartHere, ground: Ground): Promise<{ readonly carrier: Extract<Carrier, { in: 'source' }>; readonly text: string } | null> {
  const [first, last] = marked.first <= marked.last ? [marked.first, marked.last] : [marked.last, marked.first];
  const between = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const own = piecesOfBlocks(here.blocks, between, here.scheme, here.edition, here.words), found = locateWords(own, marked.text, marked.before);
  if (found === null) return null;
  const text = takeWords(own, found)!.text;
  const at = (pieces: readonly Piece[]): WordRange | null => {
    /* the marked words among all words of the place: how many stand before the first marked block */
    const i = pieces.findIndex((p) => p.block === own[0]!.block);
    if (i < 0) return null;
    const before = countWords(pieces.slice(0, i)), range: WordRange = [before + found[0], before + found[1]], got = takeWords(pieces, range);
    return got !== null && revOf(got.text) === revOf(text) ? range : null;
  };
  const locator = selectionLocator(here.blocks, first, last, here.scheme, here.edition).trim();
  const tries: Extract<Carrier, { in: 'source' }>[] = [];
  const inPlace = locator === '' ? null : at(piecesAt([here], locator));
  if (inPlace !== null) {
    const words = { in: 'source' as const, work: here.work, locator, words: inPlace, ...markOf(text) };
    tries.push(words, { ...words, part: here.key });
  }
  const inPart = at(piecesAt([here], ''));
  if (inPart !== null) tries.push({ in: 'source', work: here.work, locator: '', part: here.key, words: inPart, ...markOf(text) });
  for (const carrier of tries) {
    const back = await wordsOf(carrier, ground);
    if (back.state === 'same' && back.moved === undefined && back.signs === undefined && back.text === text) return { carrier, text };
  }
  return null;
}

/** Some words of a version that is shown: the address of the version, narrowed. `counts`: its words are counted from 1. */
export function narrowed(carrier: Carrier, range: WordRange, text: string): Carrier {
  const mark = markOf(text), shift = (had: WordRange | undefined): WordRange => (had === undefined ? range : [had[0] + range[0] - 1, had[0] + range[1] - 1]);
  switch (carrier.in) {
    case 'source': return { ...carrier, words: shift(carrier.words), ...mark };
    case 'text': { const { from: _, to: __, ...rest } = carrier; return { ...rest, words: shift(carrier.words), ...mark }; }
    /* some units and then some words of them: the words of the whole version are counted, so the version itself is named */
    default: return { ...carrier, words: shift(carrier.words), ...mark };
  }
}

/** What a person wrote over the marked words: still the same, only other signs, an omission, or other words. */
export type Written = 'same' | 'signs' | 'left-out' | 'other';
export function writtenOver(there: string, written: string): Written {
  const own = tidy(written);
  if (own === tidy(there)) return 'same';
  if (keyOf(own) === keyOf(there)) return 'signs';
  const have = formsOf(there), want = formsOf(own);
  let i = 0;
  for (const w of have) if (i < want.length && want[i] === w) i += 1;
  return i === want.length && want.length > 0 ? 'left-out' : 'other';
}
