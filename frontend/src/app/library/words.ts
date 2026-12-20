/**
 * 2026-12-21 — WORDS WITH STABLE NUMBERS: a text block's words, counted from 1, the same in the Library, in the reader, in a
 * text lab and on the service (`AiAccess.Words.cs` does exactly this — the vectors in `app-text-lab-check` and
 * `TextWordChecks.cs` are the same). A word is a run of letters and digits, with an apostrophe or a hyphen inside it
 * („Jezus'a", „biało-czerwony"); what the text marks up is no word: a page mark `[s. 46]`, a footnote `[^3]`, an uncertain
 * reading `[?]`, a gap `[…]`, a reference `{{ref …}}` and a formula `$…$`.
 *
 * <b>Tokenised once, stored with the text</b> (`sourcepart.words`, written by `partData`): the offsets of every word of every
 * block, tokenizer version {@link WORDS_VERSION}. A later tokenizer never renumbers a stored text; a block that is corrected
 * (C54) is counted anew — its own numbers may change, the other blocks keep theirs.
 */

export const WORDS_VERSION = 1;

/* Markup that is not a word — replaced by spaces of the same length, so the offsets stay those of the text. */
const MARKUP = /\[[^\]\n]{0,40}\]|\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\{\{[^}\n]*\}\}/g;
/* letters and digits, with their combining marks (a text not in NFC keeps its words whole). Letters outside the BMP
   (Gothic, mathematical letters) are words here but not on the service, whose expressions see UTF-16 units — known, rare */
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\-‐][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
const ONE_WORD = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\-‐][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*$/u;
const INSIDE = /[\p{L}\p{N}\p{M}]/u;

/** The words of a text as offsets: `[start, end)` in UTF-16 units of the text as it stands. */
export function wordSpans(text: string): [number, number][] {
  const masked = text.replace(MARKUP, (m) => ' '.repeat(m.length));
  const out: [number, number][] = [];
  for (const m of masked.matchAll(WORD)) out.push([m.index!, m.index! + m[0].length]);
  return out;
}

/** The words of a text, in order (word n = `[n - 1]`). */
export const wordsOf = (text: string): string[] => wordSpans(text).map(([a, b]) => text.slice(a, b));

/** The form a word is compared by (the same form twice, a word shared across a link): lower case, one way of writing. */
export const wordForm = (word: string): string => word.normalize('NFC').toLowerCase().replace(/[’]/g, "'").replace(/‐/g, '-');

/** Stored offsets, flat (`[s0, e0, s1, e1, …]`) — the compact form kept in a part. */
export const flatSpans = (spans: readonly (readonly [number, number])[]): number[] => spans.flatMap(([a, b]) => [a, b]);

/** Stored offsets read back — `null` when they do not fit the text, each a whole word (then the text is counted anew). */
export function readFlatSpans(flat: unknown, text: string): [number, number][] | null {
  if (!Array.isArray(flat) || flat.length % 2 !== 0) return null;
  const out: [number, number][] = [];
  let last = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const a = flat[i]; const b = flat[i + 1];
    if (typeof a !== 'number' || typeof b !== 'number' || !Number.isInteger(a) || !Number.isInteger(b) || a < last || b <= a || b > text.length) return null;
    if (!ONE_WORD.test(text.slice(a, b)) || INSIDE.test(text.charAt(a - 1)) || INSIDE.test(text.charAt(b))) return null;
    out.push([a, b]);
    last = b;
  }
  return out;
}

/** What a part stores: per block its word offsets (`null`: a block without running text). */
export interface StoredWords {
  readonly v: number;
  readonly b: readonly (readonly number[] | null)[];
}

/**
 * THE WORDS OF A PART TO STORE: per block (by the text the reader shows, `textOf`) — a block that stands as it stood
 * (`before`, the same text) keeps its numbers.
 */
export function partWords(texts: readonly (string | null)[], before?: { readonly texts: readonly (string | null)[]; readonly words: unknown } | null): StoredWords {
  const old = readStoredWords(before?.words);
  const kept = new Map<string, readonly number[]>();
  if (old !== null && before !== null && before !== undefined) before.texts.forEach((txt, i) => { const w = old.b[i]; if (txt !== null && w != null && !kept.has(txt)) kept.set(txt, w); });
  return { v: WORDS_VERSION, b: texts.map((txt) => (txt === null ? null : kept.get(txt) ?? flatSpans(wordSpans(txt)))) };
}

export function readStoredWords(v: unknown): StoredWords | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as { v?: unknown; b?: unknown };
  /* written by a later tokenizer than this one: not read (counted anew) */
  if (typeof r.v !== 'number' || r.v > WORDS_VERSION || !Array.isArray(r.b)) return null;
  return { v: r.v, b: r.b.map((x) => (Array.isArray(x) && x.every((n) => typeof n === 'number') ? x as number[] : null)) };
}

/** The words of block `i` of a part: stored when they fit, else counted now. */
export function blockWords(text: string, stored: StoredWords | null, i: number): string[] {
  const spans = (stored === null ? null : readFlatSpans(stored.b[i], text)) ?? wordSpans(text);
  return spans.map(([a, b]) => text.slice(a, b));
}
