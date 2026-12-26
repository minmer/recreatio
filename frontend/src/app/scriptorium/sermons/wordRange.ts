/**
 * WORDS IN WHAT IS DRAWN (2026-12-26) — the DOM range of a run of words inside an element, whatever the case, accents, punctuation and
 * markup between them; and a quiet background behind such ranges without touching the DOM (CSS Custom Highlight API). A browser without the
 * API shows no background; nothing depends on it.
 */

import { fold } from './transcript';

/** The words `quote` inside `root` (the first place), or `null`. Text inside `skip` does not count. */
export function rangeOfWords(root: Element, quote: string, skip = 'sup, button'): Range | null {
  const want = fold(quote).split(' ').filter((w) => w !== '');
  if (want.length === 0) return null;
  const words: { word: string; node: Text; from: number; to: number }[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
    const node = n as Text;
    if ((node.parentElement?.closest(skip) ?? null) !== null) continue;
    for (const m of node.data.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) for (const word of fold(m[0]).split(' ')) if (word !== '') words.push({ word, node, from: m.index, to: m.index + m[0].length });
  }
  for (let i = 0; i + want.length <= words.length; i += 1) {
    if (!want.every((w, k) => words[i + k]!.word === w)) continue;
    const range = root.ownerDocument.createRange();
    range.setStart(words[i]!.node, words[i]!.from);
    range.setEnd(words[i + want.length - 1]!.node, words[i + want.length - 1]!.to);
    return range;
  }
  return null;
}

/** Whether two ranges share something. */
export const touches = (a: Range, b: Range): boolean =>
  a.compareBoundaryPoints(Range.END_TO_START, b) < 0 && a.compareBoundaryPoints(Range.START_TO_END, b) > 0;

const owners = new Map<string, Map<object, readonly Range[]>>();

/** Puts a background behind ranges under `name` (`::highlight(name)` in the CSS); returns how to take it away. */
export function highlight(name: string, ranges: readonly Range[]): () => void {
  const g = globalThis as unknown as { CSS?: { highlights?: { set(n: string, v: unknown): void; delete(n: string): void } }; Highlight?: new (...r: Range[]) => unknown };
  const reg = g.CSS?.highlights;
  const Make = g.Highlight;
  if (reg === undefined || typeof Make !== 'function' || ranges.length === 0) return () => undefined;
  const key = {};
  const mine = owners.get(name) ?? new Map<object, readonly Range[]>();
  owners.set(name, mine);
  const draw = () => { const all = [...mine.values()].flat(); if (all.length === 0) reg.delete(name); else reg.set(name, new Make(...all)); };
  mine.set(key, ranges);
  draw();
  return () => { mine.delete(key); draw(); };
}
