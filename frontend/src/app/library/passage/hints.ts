/**
 * PASSAGES — THE HINTS by which somebody finds a passage in a copy the app does not know: chapter, paragraph, the first words, the last ones, a few
 * around, how far into the chapter, the page of this edition. They are computed from the copy in the Library; what a person has written over them
 * stays (`hand`). A hint is a number or a handful of words, never the text (`hintWords.ts` holds that for whatever is stored).
 *
 * Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { chapterAt, chaptersOf, countParagraphs, type Chapter, type Copy } from './chapters';
import { MOST, type Hints } from './hintWords';
import { findForms, formsIn, printed, streamOf, type Tok } from './stream';

export { settleHints, type Hints } from './hintWords';

/** Which words of the copy are meant: first and last word (both inside), counted through the running words of the chapter. */
export interface Found { readonly chapter: Chapter; readonly stream: readonly Tok[]; readonly from: number; readonly to: number }

const cache = new WeakMap<Copy, { chapters?: Chapter[]; all?: Tok[]; count?: Map<string, number[]>; streams: Map<Chapter, Tok[]> }>();
const kept = (copy: Copy) => { let c = cache.get(copy); if (c === undefined) { c = { streams: new Map() }; cache.set(copy, c); } return c; };
export const chapters = (copy: Copy): Chapter[] => (kept(copy).chapters ??= chaptersOf(copy));
export function streamIn(copy: Copy, chapter: Chapter): Tok[] {
  const { streams } = kept(copy);
  let got = streams.get(chapter);
  if (got === undefined) { got = streamOf(copy.blocks.slice(0, chapter.to + 1), countParagraphs(copy, chapter).running); streams.set(chapter, got); }
  return got;
}
/** Every running word of the copy, notes too: a search finds them there as well. */
const allWords = (copy: Copy): Tok[] => (kept(copy).all ??= streamOf(copy.blocks));
function placesOfForm(copy: Copy): Map<string, number[]> {
  const c = kept(copy);
  if (c.count === undefined) {
    c.count = new Map();
    allWords(copy).forEach((t, i) => { const had = c.count!.get(t.form); if (had === undefined) c.count!.set(t.form, [i]); else had.push(i); });
  }
  return c.count;
}
/** How often words stand in the copy, one after the other (counted up to two). */
function often(copy: Copy, forms: readonly string[]): number {
  const all = allWords(copy), at = placesOfForm(copy);
  let rare = 0;
  forms.forEach((f, i) => { if ((at.get(f)?.length ?? 0) < (at.get(forms[rare]!)?.length ?? 0)) rare = i; });
  let n = 0;
  for (const i of at.get(forms[rare]!) ?? []) {
    const from = i - rare;
    if (from >= 0 && forms.every((f, k) => all[from + k]?.form === f)) { n += 1; if (n === 2) break; }
  }
  return n;
}

/** The words a person marked, found in the copy; `near`: the block where they began. */
export function findInCopy(copy: Copy, words: string, near?: number): Found | null {
  const forms = formsIn(words);
  if (forms.length === 0) return null;
  const list = chapters(copy), mine = near === undefined ? undefined : chapterAt(list, near);
  for (const chapter of [...(mine === undefined ? [] : [mine]), ...list.filter((c) => c !== mine)]) {
    const stream = streamIn(copy, chapter);
    const hits = findForms(stream, forms, 50), at = near === undefined ? hits[0] : hits.find((h) => stream[h]!.block === near) ?? hits.find((h) => stream[h]!.block > near) ?? hits[0];
    if (at !== undefined) return { chapter, stream, from: at, to: at + forms.length - 1 };
  }
  return null;
}
/** Whole blocks of the copy (a place without words). */
export function blocksInCopy(copy: Copy, blocks: readonly number[]): Found | null {
  if (blocks.length === 0) return null;
  const chapter = chapterAt(chapters(copy), blocks[0]!);
  if (chapter === undefined) return null;
  const stream = streamIn(copy, chapter), wanted = new Set(blocks);
  const from = stream.findIndex((t) => wanted.has(t.block));
  if (from < 0) return null;
  let to = from;
  stream.forEach((t, i) => { if (wanted.has(t.block)) to = i; });
  return { chapter, stream, from, to };
}

const LEAST = 4;
/** No word that stands differently elsewhere, nothing between them that is no word. `plain`: only blanks between them. */
const offered = (stream: readonly Tok[], a: number, b: number, plain: boolean): boolean => {
  for (let i = a; i <= b; i += 1) {
    const t = stream[i]!;
    if (t.bad || (i > a && (t.cut || (plain && t.block !== stream[i - 1]!.block) || (plain && t.pre.trim() !== '')))) return false;
  }
  return true;
};
const formsOf = (stream: readonly Tok[], a: number, b: number): string[] => stream.slice(a, b + 1).map((t) => t.form);
/** Words that say something: "że się to nie" alone is offered to nobody. */
const telling = (forms: readonly string[]): boolean => forms.filter((f) => f.length > 3).length >= 2;

/** Four to six words from `from` on that stand once in the copy; else the first ones, which do not. */
function phrase(copy: Copy, f: Found, plain: boolean, reach: number): { readonly a: number; readonly b: number; readonly once: boolean } | null {
  let kept: { a: number; b: number } | null = null;
  for (let a = f.from; a < f.from + reach && a <= f.to; a += 1) {
    for (let n = LEAST; n <= MOST; n += 1) {
      const b = a + n - 1;
      if (b > Math.max(f.to, f.from + LEAST - 1) || b >= f.stream.length || !offered(f.stream, a, b, plain)) continue;
      const forms = formsOf(f.stream, a, b);
      if (telling(forms) && often(copy, forms) === 1) return { a, b, once: true };
      if (kept === null || (a === kept.a && b > kept.b)) kept = { a, b };
    }
  }
  return kept === null ? null : { ...kept, once: false };
}

const round = (x: number): number => Math.round(x * 10) / 10;

export function hintsFor(copy: Copy, f: Found): Hints {
  const { stream, from, to, chapter } = f;
  const start = stream[from]!, end = stream[to]!, count = countParagraphs(copy, chapter).numbers.get(start.block);
  /* the first words where they can be offered as they are; else the first ones that can */
  const head = phrase(copy, f, false, 12), typed = phrase(copy, f, true, 40);
  let tail: { a: number; b: number } | null = null;
  for (let b = to; b > to - 12 && tail === null; b -= 1) for (let n = LEAST; n <= MOST && tail === null; n += 1) {
    const a = b - n + 1;
    if (a > (head?.b ?? from) && offered(stream, a, b, false) && telling(formsOf(stream, a, b))) tail = { a, b };
  }
  /* rare words close by, longer ones first; not those that are given already */
  const at = placesOfForm(copy), given = new Set([...(head === null ? [] : formsOf(stream, head.a, head.b)), ...(tail === null ? [] : formsOf(stream, tail.a, tail.b))]);
  const near: { t: Tok; w: number }[] = [];
  for (let i = Math.max(0, from - 120); i < Math.min(stream.length, to + 120); i += 1) {
    const t = stream[i]!;
    if (t.bad || t.form.length < 6 || /\d/.test(t.form) || given.has(t.form)) continue;
    const n = at.get(t.form)?.length ?? 1;
    if (n <= 3) near.push({ t, w: n * 4 - Math.min(t.form.length, 12) / 4 + (i < from || i > to ? 1 : 0) });
  }
  const around = [...new Map(near.sort((a, b) => a.w - b.w).map((x) => [x.t.form, x.t.said])).values()].slice(0, 3);
  const pages = stream.flatMap((t) => (t.page === undefined ? [] : [t.page]));
  const has = chapter.label !== '' || chapter.number !== undefined;
  return {
    ...(has ? { chapter: { ...(chapter.label === '' ? {} : { label: chapter.label }), ...(chapter.number === undefined ? {} : { number: chapter.number }), ...(chapter.volume === undefined ? {} : { volume: chapter.volume }) } } : {}),
    ...(count === undefined ? {} : { paragraph: count }),
    ...(head === null ? {} : { first: printed(stream, head.a, head.b) }),
    ...(tail === null ? {} : { last: printed(stream, tail.a, tail.b) }),
    ...(typed === null ? {} : { search: printed(stream, typed.a, typed.b), once: typed.once }),
    ...(around.length === 0 ? {} : { around }),
    ...(stream.length < 2 ? {} : { percent: round((from / stream.length) * 100), percentTo: round(((to + 1) / stream.length) * 100) }),
    ...(start.page === undefined ? {} : { page: start.page, ...(end.page === undefined || end.page === start.page ? {} : { pageTo: end.page }), ...(pages.length === 0 ? {} : { chapterPages: [Math.min(...pages), Math.max(...pages)] as const }) })
  };
}
