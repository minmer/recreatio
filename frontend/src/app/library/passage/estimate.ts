/**
 * PASSAGES — "ABOUT PAGE 51" in a printed copy nobody has described. Known is how far into its chapter the passage begins; a reader types the first
 * and the last page of that chapter. What nobody knows is how far down the first page the chapter begins and how far the last one is filled: every
 * likely pair of the two is tried, and the page most of them give is said. A page somebody has really found (`Hit`) leaves only the pairs that fit
 * it, so the next ones in the same copy become better; how far down a chapter begins is a habit of the book and holds for its other chapters too.
 *
 * An estimate helps to find. It never goes into a footnote (`library/cite/`).
 *
 * Pure. Check, with a novel set in several imagined editions: `scripts/app-passage-check.mjs`.
 */
export interface Hit { readonly chapter: string; readonly first: number; readonly last: number; readonly percent: number; readonly page: number }
export interface Guess { readonly page: number; /** How many of a hundred likely settings give this page. */ readonly sure: number }

const DOWN = Array.from({ length: 13 }, (_, i) => i * 0.05), FILLED = Array.from({ length: 19 }, (_, i) => 0.1 + i * 0.05);
/* Dialogue and long paragraphs do not fill the pages evenly: about so much of a page. */
const UNEVEN = 0.3;
const bell = (x: number): number => 1 / (1 + Math.exp(-1.7 * x));
const at = (percent: number, first: number, last: number, down: number, filled: number): number => {
  const from = first + down, to = Math.max(last + filled, from + 0.05);
  return from + (percent / 100) * (to - from);
};
/** How likely the page is, if the words lie at `x` (pages and parts of pages). */
const likely = (x: number, page: number, first: number, last: number): number =>
  (page >= last ? 1 : bell((page + 1 - x) / UNEVEN)) - (page <= first ? 0 : bell((page - x) / UNEVEN));

export function guessPage(ask: { readonly chapter: string; readonly first: number; readonly last: number; readonly percent: number }, hits: readonly Hit[] = []): Guess | null {
  const { first, last, percent } = ask;
  if (!Number.isInteger(first) || !Number.isInteger(last) || last < first || !(percent >= 0 && percent <= 100)) return null;
  if (first === last) return { page: first, sure: 100 };
  const others = new Map<string, Hit[]>(), here: Hit[] = [];
  for (const h of hits) {
    if (h.last <= h.first) continue;
    if (h.chapter === ask.chapter) { if (h.first === first && h.last === last) here.push(h); } else others.set(h.chapter, [...(others.get(h.chapter) ?? []), h]);
  }
  /* what the other chapters say about where chapters begin on their page */
  const habit = DOWN.map((down) => [...others.values()].reduce((p, list) => p * (0.02 + FILLED.reduce((sum, filled) => sum + list.reduce((q, h) => q * likely(at(h.percent, h.first, h.last, down, filled), h.page, h.first, h.last), 1), 0) / FILLED.length), 1));
  const votes = new Map<number, number>();
  let all = 0;
  DOWN.forEach((down, i) => {
    for (const filled of FILLED) {
      const w = habit[i]! * here.reduce((q, h) => q * (0.001 + likely(at(h.percent, first, last, down, filled), h.page, first, last)), 1), x = at(percent, first, last, down, filled);
      for (let page = Math.max(first, Math.floor(x) - 1); page <= Math.min(last, Math.floor(x) + 1); page += 1) { const v = w * likely(x, page, first, last); votes.set(page, (votes.get(page) ?? 0) + v); all += v; }
    }
  });
  const best = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (best === undefined || all === 0) return { page: Math.min(last, Math.floor(at(percent, first, last, 0.3, 0.5))), sure: 0 };
  /* the same page found before: it is that one */
  const same = here.find((h) => Math.abs(h.percent - percent) < 0.05);
  return same !== undefined ? { page: same.page, sure: 100 } : { page: best[0], sure: Math.round((best[1] / all) * 100) };
}

/** The same for a recording of the book: the time at which the chapter begins and ends, in seconds. */
export const guessTime = (percent: number, from: number, to: number): number | null => (to <= from || !(percent >= 0 && percent <= 100) ? null : Math.round(from + (percent / 100) * (to - from)));
