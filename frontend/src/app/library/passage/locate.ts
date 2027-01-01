/**
 * PASSAGES — WHERE AN ADDRESS LEADS IN A TEXT THAT LIES HERE. The place is read first (structure before page), then the words are compared:
 *
 *   here       the words stand at the place (or the address carries none)
 *   moved      they stand somewhere else now, and only there: the words decide
 *   changed    the place is there, the words are not: it says so and shows what stands there now
 *   unsure     the place is gone and the words stand more than once
 *   gone       neither place nor words are to be found
 *
 * Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { parsePlace, partOfVerse } from '../locations';
import { blocksAt } from '../quoteCheck';
import { placeOptions } from '../sourceText';
import { chapterAt, countParagraphs, type Copy } from './chapters';
import { blocksInCopy, chapters, streamIn, type Found } from './hints';
import { findForms } from './stream';
import type { PassageAddress } from './address';

export type Where =
  | { readonly state: 'here' | 'moved'; readonly blocks: readonly number[]; readonly found: Found | null; /** Only a part of a verse was asked for; whole verses are shown. */ readonly wholeVerse: boolean }
  | { readonly state: 'changed'; readonly blocks: readonly number[]; readonly found: Found | null; readonly wholeVerse: boolean }
  | { readonly state: 'unsure' | 'gone' };

/** A passage is no longer than this many words; "the first words … the last words" of a whole book would be none. */
const LONGEST = 4000;

/** The passages in one chapter that begin and end with these words. */
function spansIn(copy: Copy, chapter: ReturnType<typeof chapters>[number], first: readonly string[], last: readonly string[]): Found[] {
  const stream = streamIn(copy, chapter);
  return findForms(stream, first, 50).flatMap((from): Found[] => {
    if (last.length === 0) return [{ chapter, stream, from, to: from + first.length - 1 }];
    const end = findForms(stream, last, 1, from + 1, Math.min(stream.length, from + LONGEST))[0];
    return end === undefined ? [] : [{ chapter, stream, from, to: end + last.length - 1 }];
  });
}
const blocksOf = (f: Found): number[] => [...new Set(f.stream.slice(f.from, f.to + 1).map((t) => t.block))];

/**
 * A place counted by the app ("rozdz. 4, ak. 12", „Burza”, ak. 3), for a text that says no places of its own. The blocks it means; none: it is not there.
 */
export function blocksCounted(copy: Copy, place: string): number[] {
  const list = chapters(copy), named = /^„(.+?)”/u.exec(place.trim());
  const path = parsePlace(named === null ? place : place.trim().slice(named[0].length).replace(/^[\s,]+/, ''), 'outline').spans[0], ak = path?.from[5] ?? null, to = path?.to[5] ?? ak;
  const volume = path?.from[0] ?? path?.from[1] ?? path?.from[2] ?? null, number = path?.from[3] ?? null;
  if (named === null && number === null) return [];
  const found = list.filter((c) => (named !== null ? c.label === named[1] : c.number === number && (volume === null || c.volume === undefined || c.volume === volume)));
  if (found.length !== 1) return [];
  const chapter = found[0]!;
  if (ak === null) return copy.blocks.flatMap((_, i) => (i >= chapter.from && i <= chapter.to ? [i] : []));
  return [...countParagraphs(copy, chapter).numbers].filter(([, n]) => n >= ak && n <= (to ?? ak)).map(([b]) => b).sort((x, y) => x - y);
}

export function locatePassage(copy: Copy, a: Pick<PassageAddress, 'place' | 'first' | 'last'>): Where {
  const own = a.place.trim() === '' ? [] : blocksAt(copy.blocks, a.place, copy.scheme, copy.edition), at = own.length > 0 || a.place.trim() === '' ? own : blocksCounted(copy, a.place);
  const wholeVerse = copy.scheme === 'bible' && partOfVerse(parsePlace(a.place, copy.scheme, placeOptions(copy.edition)));
  if (a.first.length === 0) return at.length === 0 ? { state: 'gone' } : { state: 'here', blocks: at, found: blocksInCopy(copy, at), wholeVerse };

  const list = chapters(copy), wanted = new Set(at);
  const near = new Set(at.map((b) => chapterAt(list, b)).filter((c) => c !== undefined));
  for (const c of near) {
    const here = spansIn(copy, c, a.first, a.last).find((f) => wanted.has(f.stream[f.from]!.block));
    if (here !== undefined) return { state: 'here', blocks: blocksOf(here), found: here, wholeVerse: false };
  }
  const anywhere: Found[] = [];
  for (const c of list) { anywhere.push(...spansIn(copy, c, a.first, a.last)); if (anywhere.length > 1) break; }
  if (anywhere.length === 1) return { state: at.length === 0 && a.place.trim() === '' ? 'here' : 'moved', blocks: blocksOf(anywhere[0]!), found: anywhere[0]!, wholeVerse: false };
  if (at.length > 0) return { state: 'changed', blocks: at, found: blocksInCopy(copy, at), wholeVerse };
  return { state: anywhere.length > 1 ? 'unsure' : 'gone' };
}

