/** PASSAGES — the hints, and what of them may be kept: never more than a handful of words, because this may stand where everybody reads. Pure. */
export interface Hints {
  readonly chapter?: { readonly label?: string; readonly number?: number; readonly volume?: number };
  /** Counted by the app inside the chapter. */
  readonly paragraph?: number;
  /** The first four to six words as printed, and the last ones. */
  readonly first?: string;
  readonly last?: string;
  /** What to type into the search of a reading device: words with nothing between them but blanks. */
  readonly search?: string;
  /** Do these words stand only once in the whole book? */
  readonly once?: boolean;
  readonly around?: readonly string[];
  /** How far into the chapter the passage begins, 0 to 100, one decimal. */
  readonly percent?: number;
  readonly percentTo?: number;
  /** The printed page of this copy, where it has pages; with the first and last page of the chapter. */
  readonly page?: number;
  readonly pageTo?: number;
  readonly chapterPages?: readonly [number, number];
}

export const MOST = 6;
/** Letters too: words that stand without blanks between them would otherwise count as one. For six words, for one, for the name of a chapter or an edition. */
export const MOST_LETTERS = { words: 90, word: 40, name: 120 } as const;
export const cutLetters = (text: string, most: number): string => { const all = [...text.trim()]; return all.length <= most ? text.trim() : all.slice(0, most).join('').trim(); };
const cutTo = (text: string, words: number): string => {
  const m = [...text.matchAll(/\S+/gu)];
  return cutLetters(m.length <= words ? text : text.slice(0, m[words - 1]!.index + m[words - 1]![0].length), words === 1 ? MOST_LETTERS.word : MOST_LETTERS.words);
};
/** Never more than a handful of words, whatever came in: this may stand where everybody reads. */
export function settleHints(h: Hints): Hints {
  const out: { -readonly [K in keyof Hints]: Hints[K] } = { ...h };
  for (const k of ['first', 'last', 'search'] as const) if (out[k] !== undefined) { const v = cutTo(out[k]!, MOST); if (v === '') delete out[k]; else out[k] = v; }
  if (out.chapter?.label !== undefined) out.chapter = { ...out.chapter, label: cutLetters(out.chapter.label, MOST_LETTERS.name) };
  if (out.around !== undefined) { out.around = out.around.map((w) => cutTo(w, 1)).filter((w) => w !== '').slice(0, 3); if (out.around.length === 0) delete out.around; }
  return out;
}
