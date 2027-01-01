/**
 * FETCHING — FROM A PLACE TO THE PAGES IT STANDS ON. Which pages of a website hold exactly this passage, and which verses are to be found there; and the
 * links, which are always there. Where the counting of the edition differs from the usual one, or where nobody can be sure, there is only the link: a
 * passage of another place would be worse than none.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`.
 */
import { bibleBooks, hasOneChapter, parseBible, type BibleSpan } from '../bible';
import { parsePlace, type PlaceOptions } from '../locations';
import { fold } from '../../shell/search';
import { fillAddress, type Template, type WorkPages } from './template';

/** Verses of one chapter: from, to (`null`: its beginning, its end). */
export interface Wanted { readonly from: number | null; readonly to: number | null }
export interface PagePlan {
  /** The address that is read; none: the page cannot be read, only opened. */
  readonly url: string | null;
  readonly link: string;
  /** What fills the holes of the rules that recognise the page. */
  readonly values: Readonly<Record<string, string>>;
  readonly chapter: number;
  readonly wants: readonly Wanted[];
  /** The place as the website counts it, when it counts otherwise. */
  readonly there?: string;
}
export type NoFetch = 'place' | 'book' | 'unsure' | 'counting' | 'long' | 'never';
export interface Plan {
  readonly pages: readonly PagePlan[];
  /** Why the passage itself is not fetched; the links hold all the same. */
  readonly no?: NoFetch;
  /** Only a part of a verse was asked for: the whole verse is shown, and it is said. */
  readonly wholeVerse: boolean;
  readonly links: readonly { readonly url: string; readonly says: string }[];
}

/** More pages than this for one passage is no passage any more. */
export const MOST_PAGES = 4;

export interface Asked { readonly spans: readonly BibleSpan[]; /** Something of the place was not understood. */ readonly rest: boolean }
/** A place of Scripture as a person writes it, in the usual (Hebrew) counting of the psalms. `options`: how the work counts that is cited. */
export function askedPlace(place: string, options: PlaceOptions = {}): Asked {
  const read = parsePlace(place, 'bible', options), books = bibleBooks();
  const spans = read.spans.flatMap((s): BibleSpan[] => {
    const book = books[(s.from[0] ?? 0) - 1];
    if (book === undefined || s.to[0] !== s.from[0]) return [];
    return [{ book: book.id, from: { c: s.from[1] ?? 1, v: s.from[2] ?? null }, to: { c: s.to[1] ?? 150, v: s.to[2] ?? null }, ...(s.marks === undefined ? {} : { marks: s.marks }) }];
  });
  return { spans, rest: read.rest.trim() !== '' || read.pages.length > 0 || spans.length !== read.spans.length };
}

/** Psalms that are divided in another way in the older counting: no verse of the one is safely a verse of the other. */
const DIVIDED: ReadonlySet<number> = new Set([9, 10, 114, 115, 116, 147]);
/** The number of a psalm in the counting of the Vulgate; `null`: it is divided there. */
export const vulgatePsalm = (c: number): number | null => (c < 1 || c > 150 || DIVIDED.has(c) ? null : c <= 8 || c >= 148 ? c : c - 1);

const touches = (a: BibleSpan, b: BibleSpan): boolean => {
  const n = (x: BibleSpan['from'], end: boolean) => x.c * 1000 + (x.v ?? (end ? 999 : 0));
  return a.book === b.book && n(a.from, false) <= n(b.to, true) && n(b.from, false) <= n(a.to, true);
};
const versesText = (w: Wanted): string => (w.from === null ? '' : w.to === null ? `${w.from}nn` : w.to === w.from ? String(w.from) : `${w.from}-${w.to}`);

/** `trying`: the check asks for a spelling that nobody has tried yet. */
export function planOf(template: Template, asked: Asked, trying = false): Plan {
  const { site, blank } = template, wholeVerse = asked.spans.some((s) => (s.marks?.a ?? '') !== '' || (s.marks?.b ?? '') !== '');
  const home = template.home === undefined ? undefined : fillAddress(template.home, {}, site, blank) ?? undefined;
  const homeLink = home === undefined ? [] : [{ url: home, says: '' }];
  if (asked.spans.length === 0) return { pages: [], no: 'place', wholeVerse, links: homeLink };
  let no: NoFetch | undefined = asked.rest ? 'place' : undefined;
  const never = template.not.flatMap((x) => parseBible(x)), pages: PagePlan[] = [];
  for (const s of asked.spans) {
    const book = template.books[s.book];
    if (book === undefined) { no ??= 'book'; continue; }
    if (!trying && template.unsure.includes(s.book)) { no ??= 'unsure'; continue; }
    if (never.some((x) => touches(x, s))) no ??= 'counting';
    const last = hasOneChapter(s.book) ? 1 : s.to.c;
    if (last - s.from.c >= MOST_PAGES) no ??= 'long';
    for (let c = s.from.c; c <= last && c < s.from.c + MOST_PAGES; c += 1) {
      const there = s.book === 'Ps' && template.psalms === 'vulgate' ? vulgatePsalm(c) : c;
      if (there === null) { no ??= 'counting'; continue; }
      const want: Wanted = { from: c === s.from.c ? s.from.v : null, to: c === s.to.c ? s.to.v : null };
      const values = { book, c: String(there), page: template.single && hasOneChapter(s.book) ? book : `${book} ${there}`, v: String(want.from ?? ''), verses: versesText(want) };
      /* a link that names verses has none for a whole chapter: then without them */
      const link = fillAddress(template.link, values, site, blank) ?? fillAddress(template.link.replace(/[,:/.-]?\{verses\}/, ''), values, site, blank);
      if (link === null) { no ??= 'book'; continue; }
      const url = template.read === undefined ? null : fillAddress(template.read.url, values, site, blank), had = pages.findIndex((p) => p.chapter === there && p.values.book === book);
      if (had >= 0 && (url !== null || pages[had]!.link === link)) pages[had] = { ...pages[had]!, wants: [...pages[had]!.wants, want] };
      else pages.push({ url, link, values, chapter: there, wants: [want], ...(there === c ? {} : { there: `Ps ${there}` }) });
    }
  }
  if (pages.length > MOST_PAGES) no ??= 'long';
  if (template.read === undefined || pages.some((p) => p.url === null)) no ??= 'never';
  const links = pages.slice(0, 6).map((p) => ({ url: p.link, says: `${p.values.book} ${p.chapter}` }));
  return { pages, ...(no === undefined ? {} : { no }), wholeVerse, links: links.length > 0 ? links : homeLink };
}

/* -- Free books: a passage by its first and last words ------------------------------------------------------------------------------------- */

const same = (a: string, b: string): boolean => fold(a).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === fold(b).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Is this work among those of the website? Title and, where the website says one, the surname of the author. */
export const workThere = (template: Template, title: string, author: string): WorkPages | undefined =>
  template.works.find((w) => same(w.title, title) && (w.author === '' || fold(author).split(/[^\p{L}\p{N}]+/u).includes(fold(w.author))));

/** `chapter`: the place of the chapter as the template writes it ("t. 1, rozdz. 4"). */
export function planWork(template: Template, work: WorkPages, chapter: string): Plan {
  const { site, blank } = template, author = work.author, values = { title: work.title, ...(author === '' ? {} : { author }) };
  const start = fillAddress(work.home ?? template.home ?? template.link, values, site, blank), links = start === null ? [] : [{ url: start, says: '' }];
  const wanted = parsePlace(chapter, 'outline').spans[0], key = (s: { from: readonly (number | null)[] } | undefined) => (s === undefined ? '' : JSON.stringify(s.from.slice(0, 5)));
  const hit = wanted === undefined ? undefined : work.pages.find((p) => key(parsePlace(p.place, 'outline').spans[0]) === key(wanted));
  if (hit === undefined) return { pages: [], no: 'place', wholeVerse: false, links };
  const filled = { ...values, page: hit.page }, link = fillAddress(template.link, filled, site, blank), url = template.read === undefined ? null : fillAddress(template.read.url, filled, site, blank);
  if (link === null) return { pages: [], no: 'place', wholeVerse: false, links };
  return { pages: [{ url, link, values: filled, chapter: 0, wants: [] }], ...(url === null ? { no: 'never' as const } : {}), wholeVerse: false, links: [{ url: link, says: hit.place }] };
}
