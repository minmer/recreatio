/** 2026-12-21 — small words of the text lab's screen (`TextLab.tsx`): colours a kit may name, a verse's number, what a layer found. */

import { verseOf, wordAt } from './textModel';
import type { TextRun } from './textRun';

/** The colours a kit may name; anything else takes one of the fixed series colours by its order. */
const COLORS: readonly string[] = ['accent', 'warn', 'danger', 'info', 'ok', 'muted'];
export const toneOf = (color: string, i: number): string => (COLORS.includes(color) ? color : /^[1-6]$/.test(color) ? `v${color}` : `v${(Math.max(0, i) % 6) + 1}`);

/** What stands between two words, without the marks that are no text (page marks, footnotes, references). */
export const between = (s: string): string => s.replace(/\[\^?[^\]\n]{0,40}\]|\{\{[^}\n]*\}\}/g, '');

/** The place of a verse as it stands beside it: only its last number („Łk 4,16" → 16). */
export const shortLoc = (loc: string): string => loc.match(/(\d+\p{L}?)$/u)?.[1] ?? loc;

/** The words a layer found, verse by verse, each word once („Iz 61,1: opatrywał, rany; Iz 61,2: dzień") — '': none. */
export function foundWords(run: TextRun, layer: string): string {
  const by = new Map<string, string[]>();
  for (const h of run.layerWords(layer)) {
    const text = run.text(h.t)!;
    const loc = text.verses[verseOf(text, h.w)]!.loc;
    const word = wordAt(text, h.w);
    const list = by.get(loc) ?? [];
    if (!list.includes(word)) list.push(word);
    by.set(loc, list);
  }
  return [...by].map(([loc, words]) => `${loc}: ${words.join(', ')}`).join('; ');
}
