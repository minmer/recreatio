/**
 * THE PICTURES OF A SOURCE TEXT — one entry of the kind `figures` beside the text, never inside it.
 *
 * <code>
 *   text     the source text (`sourcetext`) the pictures belong to
 *   items    { id, part, n, mark, label?, name?, file?, w?, h?, more?, tex?, credit?, ground? }: the picture of a figure
 *   names    { name, file?, w?, h?, tex? }: what stands for a file name wherever the text writes it inside a sentence or a table ("⟦… p_77.jpg⟧").
 *            One line for all its places; `tex`: a formula that is read instead of the picture, also at a figure that names this file.
 * </code>
 *
 * WHY BESIDE IT: an imported text is what the book says and stays untouched — nothing has to be imported again to get its pictures, and an app that
 * does not know this kind cannot drop them by saving the text.
 *
 * HOW A PICTURE FINDS ITS PLACE (`placeFigures`): by what its figure says (`mark`: a fingerprint of label, caption and description), then by the
 * label, then by the file name that stands in the figure. Never by the number alone: when a text is corrected and the figures move up by one, a
 * picture found by its number would stand under a foreign caption, and nobody would see it. A picture that finds no place is `loose`: kept, listed,
 * shown nowhere.
 *
 * THE NUMBER OF A FIGURE is the one that is printed in the book. A converter that numbered the pictures itself ("Ilustracja 6.4 (red.)", "Grafika EPUB
 * 0024") wrote its own number into the label, and it may be the printed number of quite another figure. So the printed one counts, which then stands in a
 * paragraph of its own beside the figure (`printedAt`); a label a converter made up names nothing for a reader. "Rys. 1" may stand in every chapter:
 * it means the one of the part one reads.
 *
 * An item without `file` only remembers which file belongs here (an import that named one but came without the pictures).
 */

import type { MediaRef } from '../../cogita/schema';
import { isObject } from '../../core/jsonKit';
import { FIGURES_KIND, ids, itemsOf, str, type EntryData, type LibEntry } from '../libraryKinds';
import { mediaOf } from '../music';
import { plainOfText, type SourceBlock } from '../sourceText';
import { hash64 } from '../textEdit';
import { keyText, labelKey, labelMatches, type LabelKey } from '../textLabels';

export { FIGURES_KIND };

export interface FigureItem {
  readonly id: string;
  /** The part of the text (its id). */
  readonly part: string;
  /** Which figure of the part, counted from 1. */
  readonly n: number;
  readonly mark: string;
  readonly label?: string;
  /** The file name it came with. */
  readonly name?: string;
  readonly file?: MediaRef;
  readonly w?: number;
  readonly h?: number;
  /** Further pictures of the same figure (a figure in two files). */
  readonly more?: readonly MorePicture[];
  /** A formula that is read instead of the picture. */
  readonly tex?: string;
  /** Whose picture it is, as it is to be named. */
  readonly credit?: string;
  /** `none`: the picture brings its own ground; else it lies on a light one, also in the dark. */
  readonly ground?: 'none';
}

export interface MorePicture { readonly name: string; readonly file: MediaRef; readonly w?: number; readonly h?: number }

/** What stands for a file name inside sentences. `name` as `baseOf` writes it. */
export interface NamedPicture { readonly name: string; readonly file?: MediaRef; readonly w?: number; readonly h?: number; readonly tex?: string }

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

export function readFigures(data: EntryData | undefined): FigureItem[] {
  if (data === undefined) return [];
  return itemsOf(data, 'items').flatMap((one): FigureItem[] => {
    const id = str(one, 'id');
    const part = str(one, 'part');
    const n = num(one.n);
    if (id === '' || part === '' || n === undefined) return [];
    const file = mediaOf(one.file);
    const w = num(one.w), h = num(one.h);
    const more = (Array.isArray(one.more) ? one.more : []).filter(isObject).flatMap((x): MorePicture[] => {
      const f = mediaOf(x.file), mw = num(x.w), mh = num(x.h);
      return f === null ? [] : [{ name: str(x, 'name'), file: f as MediaRef, ...(mw === undefined ? {} : { w: mw }), ...(mh === undefined ? {} : { h: mh }) }];
    });
    return [{
      id, part, n, mark: str(one, 'mark'),
      ...(str(one, 'label') === '' ? {} : { label: str(one, 'label') }), ...(str(one, 'name') === '' ? {} : { name: str(one, 'name') }),
      ...(file === null ? {} : { file: file as MediaRef }), ...(w === undefined ? {} : { w }), ...(h === undefined ? {} : { h }),
      ...(more.length === 0 ? {} : { more }), ...(str(one, 'tex') === '' ? {} : { tex: str(one, 'tex') }),
      ...(str(one, 'credit') === '' ? {} : { credit: str(one, 'credit') }), ...(one.ground === 'none' ? { ground: 'none' as const } : {})
    }];
  });
}

export function readNames(data: EntryData | undefined): NamedPicture[] {
  if (data === undefined) return [];
  return itemsOf(data, 'names').flatMap((one): NamedPicture[] => {
    const name = str(one, 'name'), file = mediaOf(one.file), w = num(one.w), h = num(one.h), tex = str(one, 'tex');
    return name === '' ? [] : [{ name, ...(file === null ? {} : { file: file as MediaRef }), ...(w === undefined ? {} : { w }), ...(h === undefined ? {} : { h }), ...(tex === '' ? {} : { tex }) }];
  });
}

/** The entry with these items (and names, when they are given). What a newer app wrote beside them stays: also what it wrote into an item. */
export function figuresData(textId: string, items: readonly FigureItem[], before?: EntryData, names?: readonly NamedPicture[]): EntryData {
  const was = new Map((before === undefined ? [] : itemsOf(before, 'items')).map((x) => [str(x, 'id'), x]));
  const KNOWN = new Set(['id', 'part', 'n', 'mark', 'label', 'name', 'file', 'w', 'h', 'more', 'tex', 'credit', 'ground']);
  const rest = (id: string) => Object.fromEntries(Object.entries(was.get(id) ?? {}).filter(([k]) => !KNOWN.has(k)));
  return { ...(before ?? {}), text: textId, items: items.map((x) => ({ ...rest(x.id), ...x })), ...(names === undefined || (names.length === 0 && before?.names === undefined) ? {} : { names: [...names] }) };
}

/** The entries of a text's pictures: one — or two, when two devices made the first at the same moment. The first is the one that is written. */
export const figuresOf = (entries: readonly LibEntry[], textId: string): LibEntry[] =>
  entries.filter((e) => e.kind === FIGURES_KIND && ids(e.data, 'text')[0] === textId).sort((a, b) => (a.id < b.id ? -1 : 1));

export function itemsOfText(entries: readonly LibEntry[], textId: string): FigureItem[] {
  const out = new Map<string, FigureItem>();
  for (const e of figuresOf(entries, textId)) for (const x of readFigures(e.data)) if (!out.has(x.id)) out.set(x.id, x);
  return [...out.values()];
}

export function namesOfText(entries: readonly LibEntry[], textId: string): NamedPicture[] {
  const out = new Map<string, NamedPicture>();
  for (const e of figuresOf(entries, textId)) for (const x of readNames(e.data)) if (!out.has(x.name)) out.set(x.name, x);
  return [...out.values()];
}

/** A remembered name (an item without a file) counts like a name that stands in the figure. */
export const withNames = (places: readonly FigurePlace[], has: (p: FigurePlace) => FigureItem | undefined): FigurePlace[] =>
  places.map((p) => { const x = has(p); return x === undefined || x.file !== undefined || x.name === undefined || p.names.includes(x.name) ? p : { ...p, names: [x.name, ...p.names] }; });

/* -- The figures of a text --------------------------------------------------------------------- */

const IMAGE_NAME = /[^\s"'<>()[\]{}|⟦⟧]+\.(?:png|jpe?g|jpe|gif|svg|webp|avif|bmp|tiff?|emf|wmf|eps)(?![\p{L}\p{N}])/giu;

/** The file names of pictures that stand in a text ("images/f6-4.png"), as written. */
export const namesIn = (text: string): string[] => [...new Set([...text.matchAll(IMAGE_NAME)].map((m) => m[0]))];

/** A figure of a part, as a place for a picture. */
export interface FigurePlace {
  readonly part: string;
  /** The block it is, in its part. */
  readonly index: number;
  readonly n: number;
  readonly mark: string;
  /** The printed number of the figure ("Rysunek 6.4"); without one its label, as it stands in the text. */
  readonly label?: string;
  /** The label of its block, when it is not `label`. */
  readonly own?: string;
  /** `null`: it has no number a sentence could mean (none at all, or one a converter made up). */
  readonly key: LabelKey | null;
  /** The caption as one reads it, without file names. */
  readonly caption: string;
  /** File names that stand in it. */
  readonly names: readonly string[];
}

const folded = (text: string): string => plainOfText(text).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** A figure without label and caption ("image", "image") says nothing that is its own: the words before and after it speak for it. */
function markOf(blocks: readonly SourceBlock[], i: number): string {
  const b = blocks[i]!;
  const own = [b.label ?? '', b.text ?? '', b.alt ?? ''].map(folded);
  if (b.label !== undefined || b.text !== undefined) return hash64(own.join('\u0000'));
  const near = (step: 1 | -1): string => {
    for (let k = i + step; k >= 0 && k < blocks.length; k += step) { const x = blocks[k]!; if (x.type !== 'figure' && x.type !== 'page' && x.text !== undefined) return step === 1 ? folded(x.text).slice(0, 80) : folded(x.text).slice(-80); }
    return '';
  };
  return hash64([...own, near(-1), near(1)].join('\u0000'));
}

/** A label that a converter wrote, not the book: with an editor's sign, after the e-book, after its own numbering of files. */
const MADE = /\((?:red|edyt|ed)\.?\)|\be-?(?:pub|book)|(?:^|[\s_-])bild-\d|^img[\s_-]?\d/iu;
export const isMade = (label: string): boolean => MADE.test(label);
/** The number a label gives its figure, when it is one of the book. */
export const keyOfLabel = (label: string | undefined): LabelKey | null => (label === undefined || isMade(label) ? null : labelKey(label, 'figure'));

const PRINTED = /^\s*((?:rysunek|rycina|rys|ryc|ilustracja|il|figure|fig|abbildung|abb)\.?)\s*(\d+(?:[.\-–]\d+)*(?:\p{Ll}(?!\p{L}))?)(\s*[.:–—-]\s*|\s+|$)([\s\S]*)$/iu;
/** "Rysunek 6.4" or "Rys. 3. A lens." as the beginning of a caption; not "Rysunek 6.4 shows …", which is a sentence about a figure. */
export function printedIn(text: string | undefined): { readonly label: string; readonly caption: string } | null {
  const m = PRINTED.exec(text ?? '');
  if (m === null || isMade(text!.slice(0, 80))) return null;
  const rest = m[4]!.trim();
  if (/^\p{Ll}/u.test(rest) && m[3]!.trim() === '') return null;
  return { label: `${m[1]} ${m[2]}`, caption: rest };
}

/** The printed number beside the figure `i`: in the paragraph after it, or — when nothing of the kind follows — in the one before, unless that one belongs to the figure before. */
function printedAt(blocks: readonly SourceBlock[], i: number): { readonly label: string; readonly caption: string } | null {
  const next = (from: number, step: 1 | -1): number => { let k = from + step; while (blocks[k]?.type === 'page') k += step; return k; };
  const read = (k: number) => { const b = blocks[k]; return b === undefined || (b.type !== 'paragraph' && b.type !== 'heading') || b.in !== blocks[i]!.in ? null : printedIn(b.text); };
  const after = next(i, 1), a = read(after);
  if (a !== null) {
    if (a.caption !== '') return a;
    const more = blocks[next(after, 1)];
    return { label: a.label, caption: more?.type === 'paragraph' && printedIn(more.text) === null ? more.text ?? '' : '' };
  }
  const before = next(i, -1), b = read(before);
  return b === null || blocks[next(before, -1)]?.type === 'figure' ? null : b;
}

export function placesOf(part: string, blocks: readonly SourceBlock[]): FigurePlace[] {
  const out: FigurePlace[] = [];
  blocks.forEach((b, index) => {
    if (b.type !== 'figure') return;
    const inside = said(b.text).text;
    const printed = printedAt(blocks, index) ?? printedIn(inside);
    const label = printed?.label ?? b.label;
    const seen = new Set<string>();
    out.push({
      part, index, n: out.length + 1, mark: markOf(blocks, index), ...(label === undefined ? {} : { label }), ...(b.label === undefined || b.label === label ? {} : { own: b.label }),
      key: keyOfLabel(label), caption: (inside === '' || printed !== null ? said(printed?.caption).text || inside : inside).slice(0, 400),
      names: namesIn(`${b.label ?? ''} ${b.text ?? ''} ${b.alt ?? ''}`).filter((x) => !seen.has(baseOf(x)) && seen.add(baseOf(x)) !== undefined)
    });
  });
  return out;
}

/* -- Pictures inside sentences ------------------------------------------------------------------ */

const TOKEN = /⟦[^⟦⟧]{1,300}⟧|\[[^[\]]{1,300}\]/gu;

export type InText = { readonly t: 'text'; readonly v: string } | { readonly t: 'picture'; readonly v: string; readonly names: readonly string[] };

/** A line with the pictures a converter left in it: "by the formula ⟦OBRAZEK EPUB: p_77.jpg⟧ where t …". */
export function picturesInText(text: string): InText[] {
  if (!text.includes('⟦') && !text.includes('[')) return [{ t: 'text', v: text }];
  const out: InText[] = [];
  let from = 0;
  for (const m of text.matchAll(TOKEN)) {
    const names = [...new Set(namesIn(m[0]).map(baseOf))];
    if (names.length === 0) continue;
    if (m.index > from) out.push({ t: 'text', v: text.slice(from, m.index) });
    out.push({ t: 'picture', v: m[0], names });
    from = m.index + m[0].length;
  }
  if (out.length === 0 || from < text.length) out.push({ t: 'text', v: text.slice(from) });
  return out;
}

/** A file name that stands in sentences of a part: where first, and at how many places. */
export interface NameInText { readonly name: string; readonly index: number; readonly count: number }

export function namesInText(blocks: readonly SourceBlock[]): NameInText[] {
  const out = new Map<string, { name: string; index: number; count: number }>();
  blocks.forEach((b, index) => {
    if (b.type === 'figure' || b.type === 'code') return;
    for (const text of [b.title, b.text, ...(b.items ?? []), ...(b.columns ?? []), ...(b.rows ?? []).flat()]) {
      for (const p of text === undefined ? [] : picturesInText(text)) if (p.t === 'picture') for (const name of p.names) {
        const one = out.get(name);
        if (one === undefined) out.set(name, { name, index, count: 1 }); else one.count += 1;
      }
    }
  });
  return [...out.values()];
}

export interface Placed {
  /** By the block of the figure. */
  readonly at: ReadonlyMap<number, FigureItem>;
  /** Items of this part that found no place in it. */
  readonly loose: readonly FigureItem[];
}

/** `parts`: the ids of all parts there are; an item of a part that is gone may still find its place here. */
export function placeFigures(places: readonly FigurePlace[], items: readonly FigureItem[], part: string, parts: ReadonlySet<string>): Placed {
  const at = new Map<number, FigureItem>();
  const mine = items.filter((x) => x.part === part);
  const left = new Set(mine);
  const strangers = new Set(items.filter((x) => !parts.has(x.part)));
  const free = () => places.filter((p) => !at.has(p.index));
  const put = (p: FigurePlace, x: FigureItem, from: Set<FigureItem>) => { at.set(p.index, x); from.delete(x); };
  /* An item of a part that is gone (imported anew under another name): only where the very same words stand once. A label alone may repeat in every chapter. */
  for (const x of strangers) {
    const same = places.filter((p) => p.mark === x.mark);
    if (same.length === 1 && !at.has(same[0]!.index) && (same[0]!.label !== undefined || same[0]!.caption !== '')) at.set(same[0]!.index, x);
  }
  {
    const from = left;
    /* The same words. Figures that say the same are told apart by their order, and only when as many are still there. */
    const byMark = new Map<string, FigurePlace[]>();
    for (const p of free()) byMark.set(p.mark, [...(byMark.get(p.mark) ?? []), p]);
    for (const [mark, same] of byMark) {
      const those = [...from].filter((x) => x.mark === mark).sort((a, b) => a.n - b.n);
      if (same.length === those.length) same.forEach((p, i) => put(p, those[i]!, from));
    }
    /* The number: only when it stands once on both sides. */
    for (const p of free()) {
      if (p.key === null || places.filter((y) => y.key !== null && labelMatches(p.key!, y.key)).length !== 1) continue;
      const those = [...from].filter((x) => { const k = keyOfLabel(x.label); return k !== null && labelMatches(p.key!, k); });
      if (those.length === 1) put(p, those[0]!, from);
    }
    for (const p of free()) {
      const one = [...from].find((x) => x.name !== undefined && p.names.some((name) => baseOf(name) === baseOf(x.name!)));
      if (one !== undefined) put(p, one, from);
    }
  }
  return { at, loose: [...left] };
}

/** `images/F6-4.PNG` → `f6-4.png`; an address in an e-book may be written with %20. */
export function baseOf(name: string): string {
  let plain = name;
  try { plain = decodeURIComponent(name); } catch { /* not an address: as it is */ }
  return (plain.replace(/\\/g, '/').split('/').pop() ?? plain).trim().toLowerCase();
}

export const keyOfPlace = (p: FigurePlace): string | null => (p.key === null ? null : keyText(p.key));

/* -- What a reader is shown of the words ------------------------------------------------------- */

/** Words with which a converter speaks about itself. A description of the picture is not one of them. */
const NOTE = /\b(?:e-?pub|e-?book\p{L}*|identyfikator redakcyjny|(?:w )?osobny[mc]h? archiwum|zachowan[ayeo]* (?:w )?osobn|oryginaln\p{L}+ (?:grafik|ilustracj|element|plik)|grafik\p{L}+ (?:źródłow|z e-?)|plik wskazan|calibre|pandoc|docling|ocr|convert(?:er|ed)|extract(?:ed|ion)|placeholder|not (?:included|available|extracted|exported)|omitted|missing (?:image|figure|picture)|(?:image|figure|picture) (?:missing|file)|plik(?:u|iem)? (?:obraz|graficzn)|obraz(?:ek|ka|u)? (?:pomini|niedost|nie )|nie (?:wyodr|do[lł][aą]czon|wyeksport)|bilddatei|nicht (?:enthalten|extrahiert)|konverter|konwert)/iu;
const BRACKETS = /[[({<⟦][^[\](){}<>⟦⟧]*[\])}>⟧]/g;
const SEP = /^[\s:;,.–—|/-]+|[\s:;,–—|/-]+$/g;

/** `text`: what everybody reads; `note`: what only whoever may edit sees (file names, remarks of a converter). */
export function said(text: string | undefined): { readonly text: string; readonly note: string } {
  if (text === undefined || text.trim() === '') return { text: '', note: '' };
  const has = (s: string) => namesIn(s).length > 0 || NOTE.test(s);
  if (!has(text)) return { text, note: '' };
  /* A remark in brackets goes alone; a file name goes alone; a whole sentence of a converter goes as a whole. */
  let left = text.replace(BRACKETS, (m) => (has(m) ? ' ' : m)).replace(IMAGE_NAME, ' ');
  left = left.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter((s) => !NOTE.test(s)).join(' ');
  left = left.replace(/\s{2,}/g, ' ').replace(SEP, '').trim();
  /* What remains of "Image: x.png" is no description. */
  if (/^(?:image|img|figure|fig|picture|photo|obraz(?:ek)?|rysunek|rys|plik|file|bild|abbildung|abb)?[\s.:_\d-]*$/iu.test(left)) left = '';
  return { text: left, note: text };
}

/* -- "rys. 6.4" in a sentence ------------------------------------------------------------------ */

const MENTION = /(?<![\p{L}\p{N}])((?:rysunk|rysunek|rycin|rys|ryc|figur|fig|ilustracj|abbildung|abb)\p{L}*\.?)(?:\s|\u00a0)*(\d+(?:[.\-–]\d+)*)(\p{Ll})?(?![\p{L}\p{N}])/giu;

export type Mention = { readonly t: 'text'; readonly v: string } | { readonly t: 'figure'; readonly v: string; readonly label: string };

/** A sentence with the figures it names, computed while reading (nothing is stored). `known`: does this text have the label? Else it stays plain. */
export function mentions(text: string, known: (label: string) => boolean): Mention[] {
  if (!/\d/.test(text)) return [{ t: 'text', v: text }];
  const out: Mention[] = [];
  let from = 0;
  /* "Rysunek 6.4. A ball." stands at the figure itself and is no way to it. */
  const caption = printedIn(text) !== null;
  for (const m of text.matchAll(MENTION)) {
    const plain = `${m[1]} ${m[2]}`;
    /* "6.4a" is a piece of the figure 6.4, unless the book has a figure of its own with that name. */
    const label = m[3] !== undefined && known(`${plain}${m[3]}`) ? `${plain}${m[3]}` : known(plain) ? plain : null;
    if (label === null || (caption && text.slice(0, m.index).trim() === '')) continue;
    if (m.index > from) out.push({ t: 'text', v: text.slice(from, m.index) });
    out.push({ t: 'figure', v: m[0], label });
    from = m.index + m[0].length;
  }
  if (out.length === 0) return [{ t: 'text', v: text }];
  if (from < text.length) out.push({ t: 'text', v: text.slice(from) });
  return out;
}

/**
 * Which figure a sentence of the part `part` means with "rys. 6.4": the one of this part with that printed number, else the only one of the whole
 * text that has a picture. "Rys. 1" of another chapter is not meant; when two could be, none is.
 */
export function figureMeant(label: string, places: readonly FigurePlace[], items: readonly FigureItem[], part: string, parts: ReadonlySet<string>): { readonly place: FigurePlace } | { readonly item: FigureItem } | null {
  const want = keyOfLabel(label);
  if (want === null) return null;
  const here = places.filter((p) => p.key !== null && labelMatches(want, p.key));
  if (here.length > 0) return here.length === 1 ? { place: here[0]! } : null;
  const there = items.filter((x) => { const k = x.part === part || x.file === undefined || !parts.has(x.part) ? null : keyOfLabel(x.label); return k !== null && labelMatches(want, k); });
  return there.length === 1 ? { item: there[0]! } : null;
}

/** A file that two items share goes only when the last of them does. */
export const nobodyElse = (items: readonly FigureItem[], names: readonly NamedPicture[], file: string): boolean =>
  !items.some((x) => x.file?.file === file || (x.more ?? []).some((y) => y.file.file === file)) && !names.some((x) => x.file?.file === file);

export const isFigureDoc = (v: unknown): v is Record<string, unknown> => isObject(v) && v.type === 'figure';
