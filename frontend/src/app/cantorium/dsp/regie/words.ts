/**
 * 2026-12-26 — THE WORDS OF A PLACE (documentation/CANTORIUM.md "Control room"): a phrase's syllables joined to words, and the word a
 * written note belongs to (a melisma note: the word it holds). '' without lyrics.
 * 2026-12-27 — With the time a word is written at (`Word`), as the cards count them; without a text every note is a word of its own. Pure.
 */

import type { TargetNote } from '../types';

export interface Word {
  /** '' when nothing is written under it. */
  readonly text: string;
  /** The written notes it is sung on (none in free singing). */
  readonly notes: readonly number[];
  /** Session s, as written (free singing: as sung). */
  readonly from: number;
  readonly to: number;
  /** The first note's pitch, for a word without a text. */
  readonly midi: number;
}

/** Every word of these notes in order. */
export function wordsOf(targets: readonly TargetNote[]): Word[] {
  const out: { text: string; notes: number[]; from: number; to: number; midi: number }[] = [];
  let open = false;
  const bare = targets.every((t) => (t.lyric?.trim() ?? '') === '');
  for (const t of targets) {
    const text = t.lyric?.trim() ?? '', top = out[out.length - 1];
    if (top !== undefined && !bare && (text === '' || (open && (t.syllabic === 'middle' || t.syllabic === 'end')))) { top.text += text; top.notes.push(t.index); top.to = Math.max(top.to, t.end); }
    else out.push({ text, notes: [t.index], from: t.start, to: t.end, midi: t.midi });
    if (text !== '') open = t.syllabic === 'begin' || t.syllabic === 'middle';
  }
  return out;
}

export const phraseWords = (targets: readonly TargetNote[], phrase: readonly number[]): string => {
  const mine = new Set(phrase);
  return wordsOf(targets).filter((w) => w.text !== '' && w.notes.some((n) => mine.has(n))).map((w) => w.text).join(' ');
};

export const wordAt = (targets: readonly TargetNote[], note: number): string => wordsOf(targets).find((w) => w.notes.includes(note))?.text ?? '';
