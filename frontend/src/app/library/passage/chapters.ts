/**
 * PASSAGES — IN WHICH CHAPTER, IN WHICH PARAGRAPH. A chapter comes from what the text says of itself: the places at its blocks, else its headings,
 * else the label somebody gave the part. The key of a part is never used and never shown (it is the name of a file). Paragraphs are counted by the
 * app the way a reader counts them, and it says so: a line of the editor above the chapter, a note standing among the paragraphs, a caption and the
 * second half of a paragraph cut by a page are not counted.
 *
 * Pure. Check: `scripts/app-passage-check.mjs`.
 */
import { formatPlace, parsePlace, roman, type Path, type PlaceOptions, type SchemeId } from '../locations';
import { plainOfText, textOptions, type Edition, type SourceBlock } from '../sourceText';

/** One part of a text, opened. */
export interface OpenedPart { readonly key: string; readonly label: string; readonly blocks: readonly SourceBlock[] }
/** All opened parts as one row of blocks. */
export interface Copy { readonly scheme: SchemeId; readonly edition: Edition; readonly parts: readonly OpenedPart[]; readonly blocks: readonly SourceBlock[]; readonly partOf: readonly number[] }
export function copyOf(parts: readonly OpenedPart[], scheme: SchemeId, edition: Edition = {}): Copy {
  return { scheme, edition, parts, blocks: parts.flatMap((p) => p.blocks), partOf: parts.flatMap((p, i) => p.blocks.map(() => i)) };
}

export interface Chapter {
  /** Its heading as printed; empty: it has none. */
  readonly label: string;
  readonly number?: number;
  /** The volume or part of the book above it. */
  readonly volume?: number;
  /** As the places at the blocks name it ("cz. 2, rozdz. 3"), without the number of a file. */
  readonly place?: string;
  /** First and last block, counted through the whole copy. */
  readonly from: number;
  readonly to: number;
}

/* -- Names and numbers ----------------------------------------------------------------------------------------------------------------- */

const CHAPTER = /^\s*(?:rozdział|rozdz\.?|chapter|chap\.?|kapitel|kap\.?|caput|cap\.?)(?=[\s.:]|$)/iu;
const VOLUME = /^\s*(?:tom|t\.|volume|vol\.?|band|bd\.?|część|cz\.|part|teil|księga|ks\.|book|buch)\s+(\S+)/iu;
/** A number in digits or Roman letters, alone or before a title: "V", "5.", "Rozdział V. O promach". */
export function numberIn(heading: string): number | undefined {
  const rest = heading.replace(CHAPTER, '').trim();
  const m = /^(\d{1,3}|[IVXLC]{1,7}|[ivxlc]{1,7})(?=[\s.:)–—-]|$)/u.exec(rest);
  if (m === null) return undefined;
  /* "I" at the beginning of a sentence is a word: only the capital form with a stop behind it, or alone, is a number */
  if (/^[ivxlc]+$/iu.test(m[1]!) && !CHAPTER.test(heading) && rest !== m[1] && !/^\s*[.:)–—-]/.test(rest.slice(m[1]!.length))) return undefined;
  /* "C. d." is no chapter 100 */
  if (/^[lc]$/iu.test(m[1]!) && !CHAPTER.test(heading)) return undefined;
  const n = /^\d/.test(m[1]!) ? Number(m[1]) : roman(m[1]!);
  return n > 0 ? n : undefined;
}
const volumeIn = (heading: string): number | undefined => {
  const m = VOLUME.exec(heading);
  if (m === null) return undefined;
  const word = m[1]!.replace(/[.,:]+$/u, ''), n = /^\d+$/.test(word) ? Number(word) : roman(word);
  return n > 0 ? n : undefined;
};
const short = (text: string): string => { const s = plainOfText(text).replace(/[.\s]+$/u, ''); return s.length > 90 ? `${s.slice(0, 89)}…` : s; };

/** The places of a text as it prints them: a psalm keeps the number it has in this Bible. */
const asPrinted = (edition: Edition): PlaceOptions => { const { psalms: _, ...rest } = textOptions(edition); return rest; };

/* -- Where chapters begin -------------------------------------------------------------------------------------------------------------- */

const CHAPTER_LEVEL = 3;
const pathOf = (copy: Copy, b: SourceBlock): Path | undefined => (b.loc === undefined || b.loc.trim() === '' ? undefined : parsePlace(b.loc, copy.scheme, asPrinted(copy.edition)).spans[0]?.from);

/** Chapters by the places at the blocks (`t. 1, rozdz. 5` · `J 6`); `null`: the places say none. */
function byPlaces(copy: Copy): Chapter[] | null {
  if (copy.scheme !== 'outline' && copy.scheme !== 'pages' && copy.scheme !== 'bible') return null;
  const depth = copy.scheme === 'bible' ? 2 : CHAPTER_LEVEL + 1;
  const starts: { at: number; path: Path }[] = [];
  let now = '';
  copy.blocks.forEach((b, at) => {
    const p = pathOf(copy, b);
    if (p === undefined || typeof p[depth - 1] !== 'number') return;
    const path = p.slice(0, depth), key = path.join('.');
    if (key !== now) { now = key; starts.push({ at, path }); }
  });
  if (starts.length === 0) return null;
  /* "cz. 20" of an electronic book can be the number of a file: every one holds one chapter and the chapters count on through all of them */
  const files = copy.scheme !== 'bible' && starts.length > 2 && new Set(starts.map((s) => s.path[1])).size === starts.length && starts.every((s) => typeof s.path[1] === 'number')
    && new Set(starts.map((s) => s.path[3])).size === starts.length;
  return starts.map(({ at, path }, i): Chapter => {
    /* the heading stands at the place, or directly before it */
    const near = copy.blocks[at]!.type === 'heading' ? at : at > 0 && copy.blocks[at - 1]!.type === 'heading' && copy.partOf[at - 1] === copy.partOf[at] ? at - 1 : -1;
    const from = near >= 0 ? near : at, volume = copy.scheme === 'bible' ? undefined : path[0] ?? (files ? undefined : path[1]) ?? path[2] ?? undefined;
    const label = copy.scheme === 'bible' ? formatPlace({ scheme: 'bible', spans: [{ from: path, to: path }], pages: [], rest: '' }) : near >= 0 ? short(copy.blocks[near]!.text ?? '') : '';
    const next = starts[i + 1];
    const until = next === undefined ? copy.blocks.length - 1 : next.at - 1;
    const place = formatPlace({ scheme: copy.scheme === 'bible' ? 'bible' : 'outline', spans: [{ from: files ? path.map((n, k) => (k === 1 ? null : n)) : path, to: files ? path.map((n, k) => (k === 1 ? null : n)) : path }], pages: [], rest: '' });
    return { label, number: path[depth - 1]!, place, ...(typeof volume === 'number' ? { volume } : {}), from, to: next !== undefined && copy.blocks[until]!.type === 'heading' && until > from ? until - 1 : until };
  });
}

/** Chapters by headings: the level at which most of them are called a chapter or carry a number, else the highest that comes more than once. */
function byHeadings(copy: Copy): Chapter[] | null {
  const heads = copy.blocks.flatMap((b, at) => (b.type === 'heading' && (b.text ?? '').trim() !== '' ? [{ at, level: b.level ?? 1, text: b.text! }] : []));
  if (heads.length === 0) return null;
  const count = (list: typeof heads) => { const n = new Map<number, number>(); for (const h of list) n.set(h.level, (n.get(h.level) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0]); };
  const named = count(heads.filter((h) => CHAPTER.test(h.text))), numbered = count(heads.filter((h) => numberIn(h.text) !== undefined));
  const often = count(heads).filter(([, n]) => n > 1).sort((a, b) => a[0] - b[0]);
  const level = named[0]?.[0] ?? numbered[0]?.[0] ?? often[0]?.[0] ?? heads[0]!.level;
  const starts = heads.filter((h) => h.level === level);
  const above = heads.filter((h) => h.level <= level);
  return starts.map((h): Chapter => {
    const next = above.find((x) => x.at > h.at), number = numberIn(h.text);
    /* the volume: the nearest heading above that is called one, or the label of the part */
    const over = [...heads].reverse().find((x) => x.at < h.at && volumeIn(x.text) !== undefined);
    const volume = volumeIn(copy.parts[copy.partOf[h.at]!]!.label) ?? (over === undefined ? undefined : volumeIn(over.text));
    return { label: short(h.text), ...(number === undefined ? {} : { number }), ...(volume === undefined ? {} : { volume }), from: h.at, to: next === undefined ? copy.blocks.length - 1 : next.at - 1 };
  });
}

const underVolume = (label: string): string => label.replace(VOLUME, '').replace(/^[\s,.;:–—-]+/u, '');
/** Parts whose label is a name for people ("Rozdział 5", not the key again). */
function byLabels(copy: Copy): Chapter[] | null {
  if (!copy.parts.every((p) => p.label.trim() !== '' && p.label !== p.key) || copy.parts.length < 2 || !copy.parts.some((p) => CHAPTER.test(underVolume(p.label)) || numberIn(p.label) !== undefined)) return null;
  let at = 0;
  return copy.parts.map((p): Chapter => {
    const from = at, number = numberIn(underVolume(p.label)), volume = volumeIn(p.label);
    at += p.blocks.length;
    return { label: short(p.label), ...(number === undefined ? {} : { number }), ...(volume === undefined ? {} : { volume }), from, to: at - 1 };
  });
}

export function chaptersOf(copy: Copy): Chapter[] {
  if (copy.blocks.length === 0) return [];
  return byPlaces(copy) ?? byLabels(copy) ?? byHeadings(copy) ?? [{ label: '', from: 0, to: copy.blocks.length - 1 }];
}
/** The chapter in which a block stands; what stands before the first one belongs to none. */
export const chapterAt = (chapters: readonly Chapter[], block: number): Chapter | undefined => chapters.find((c) => c.from <= block && block <= c.to);

/* -- Paragraphs as a reader counts them ------------------------------------------------------------------------------------------------- */

/* "Odc. 4: „Głos Przewoźnika”, nr 12, 3 V 1902" */
const EDITORIAL = /^\s*[[(]?\s*(?:odc(?:\.|inek)|folge|forts(?:\.|etzung)|episode|instal(?:l)?ment|przyp\.|red\.)\s*[\d:.]/iu;
const DATED = (s: string): boolean => s.length <= 160 && /\b(?:nr|no\.|nr\.|num\.)\s*\d+/iu.test(s) && /\b1[5-9]\d\d\b|\b20\d\d\b/u.test(s);
/* "[1]", "[^41] …", "5\t …", "7) …", "* …" */
const NOTE_LINE = /^\s*(?:\[\^?(?:\d{1,4}|\*{1,3})\]|\d{1,3}\t|\*{1,3}\s+\S)/u;
const CAPTION = /^\s*[[(]?\s*(?:rysunek|rys\.|ryc\.|il\.|ilustracja|fot\.|tabela|tab\.|figure|fig\.|abb\.|abbildung|grafika)\s*(?:epub\s*)?\d/iu;
export const isNoteLine = (b: SourceBlock): boolean => b.type === 'note' || (b.type === 'paragraph' && NOTE_LINE.test(b.text ?? ''));
const isEditorial = (b: SourceBlock, first: boolean): boolean => b.type === 'paragraph' && first && (EDITORIAL.test(b.text ?? '') || DATED(plainOfText(b.text ?? '')));
const isCaption = (b: SourceBlock): boolean => b.type === 'paragraph' && (b.text ?? '').length < 400 && CAPTION.test(b.text ?? '');
const ENDS = /[.!?…:;”"»’)\]*–—]\s*$/u;

export interface Counted {
  /** The blocks that are words of the book itself, without notes, captions and the lines of the editor. */
  readonly running: readonly number[];
  /** The number of the paragraph in which a block stands. */
  readonly numbers: ReadonlyMap<number, number>;
}
export function countParagraphs(copy: Copy, chapter: Chapter): Counted {
  const running: number[] = [], numbers = new Map<number, number>();
  let n = 0, first = true, before: { at: number; text: string } | null = null, over = false;
  for (let i = chapter.from; i <= chapter.to; i += 1) {
    const b = copy.blocks[i]!;
    if (b.type === 'page') { over = true; continue; }
    if (b.type !== 'paragraph' && b.type !== 'quote' && b.type !== 'list') continue;
    const text = plainOfText(b.text ?? '');
    if (isNoteLine(b) || isCaption(b)) continue;
    if (isEditorial(b, first)) continue;
    if (b.type === 'paragraph') first = false;
    running.push(i);
    if (b.type !== 'paragraph') { if (n > 0) numbers.set(i, n); continue; }
    /* the second half of a paragraph that a page (or the part of one page) has cut in two */
    const cut = before !== null && /^\s*\p{Ll}/u.test(text) && !ENDS.test(before.text) && (over || copy.partOf[i] !== copy.partOf[before.at] || before.at === i - 1);
    if (!cut) n += 1;
    numbers.set(i, n);
    before = { at: i, text };
    over = false;
  }
  return { running, numbers };
}
