/**
 * 2026-12-26 — THE WORDS OF A PLACE (documentation/CANTORIUM.md "Control room"): a phrase's syllables joined to words, and the word a
 * written note belongs to (a melisma note: the word it holds). '' without lyrics. Pure.
 */

import type { TargetNote } from '../types';

/** Every word of these notes in order, with the notes it is sung on. */
function wordsOf(targets: readonly TargetNote[]): { text: string; notes: number[] }[] {
  const out: { text: string; notes: number[] }[] = [];
  let open = false;
  for (const t of targets) {
    const text = t.lyric?.trim() ?? '', top = out[out.length - 1];
    if (text === '') { top?.notes.push(t.index); continue; }
    if (open && top !== undefined && (t.syllabic === 'middle' || t.syllabic === 'end')) { top.text += text; top.notes.push(t.index); } else out.push({ text, notes: [t.index] });
    open = t.syllabic === 'begin' || t.syllabic === 'middle';
  }
  return out;
}

export const phraseWords = (targets: readonly TargetNote[], phrase: readonly number[]): string => {
  const mine = new Set(phrase);
  return wordsOf(targets).filter((w) => w.notes.some((n) => mine.has(n))).map((w) => w.text).join(' ');
};

export const wordAt = (targets: readonly TargetNote[], note: number): string => wordsOf(targets).find((w) => w.notes.includes(note))?.text ?? '';
