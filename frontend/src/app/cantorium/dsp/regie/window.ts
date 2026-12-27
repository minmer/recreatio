/**
 * 2026-12-27 — THE PIECE A CARD PLAYS (documentation/CANTORIUM.md "Places"): the word a card is about, with one word before and one after
 * it, from the beginning of a word to the end of a word; at most `REGIE.loopMaxS` with its pause, at least `REGIE.loopMinS`. Nothing
 * comes before it but that one word, so a piece that is too short grows only behind it. The singer makes it narrower (the word alone) or
 * wider (the whole line). Times are those the take really sings, with its consonants. Also which words the singer is asked to sing
 * again, and where a word can be joined. Pure.
 */

import { REGIE } from './constants';
import type { NoteFact } from './types';
import type { Word } from './words';

export const WIDTHS = ['word', 'near', 'line'] as const;
export type Width = (typeof WIDTHS)[number];

export interface Piece {
  /** Session s. */
  readonly from: number;
  readonly to: number;
  /** Words of the voice, by position: first and last played, and the one it is about. */
  readonly first: number;
  readonly last: number;
  readonly focus: number;
}

/** A word this far (s) from the next belongs to another breath: it is no neighbour. */
const APART_S = 1;
/** Kept of the silence around a word, s. */
const EDGE = 0.04;

/** A note as a take sings it. */
export type Sung = Pick<NoteFact, 'target' | 'pre' | 'start' | 'end'>;

const inWord = (w: Word, n: Sung): boolean => (n.target !== null && w.notes.length > 0 ? w.notes.includes(n.target) : (n.start + n.end) / 2 >= w.from - 0.02 && (n.start + n.end) / 2 < w.to + 0.02);

/** From the first consonant of word `a` to the end of word `b` as this take sings them (as written where it does not). */
export function sungSpan(words: readonly Word[], sung: readonly Sung[], a: number, b: number): [number, number] {
  const first = words[a]!, last = words[b]!;
  const mineA = sung.filter((n) => inWord(first, n)), mineB = sung.filter((n) => inWord(last, n));
  const from = mineA.length > 0 ? Math.min(...mineA.map((n) => n.pre)) : first.from, to = mineB.length > 0 ? Math.max(...mineB.map((n) => n.end)) : last.to;
  /* Up to, never into, the word beside it. */
  const before = a > 0 ? sung.filter((n) => inWord(words[a - 1]!, n)) : [], after = b + 1 < words.length ? sung.filter((n) => inWord(words[b + 1]!, n)) : [];
  const lo = before.length > 0 ? Math.max(...before.map((n) => n.end)) : -Infinity, hi = after.length > 0 ? Math.min(...after.map((n) => n.pre)) : Infinity;
  return [Math.max(0, Math.min(from, Math.max(lo, from - EDGE))), Math.max(to, Math.min(hi, to + EDGE))];
}

/** The word that holds a written note, or the one sounding at `at`. */
export function wordIndex(words: readonly Word[], note: number | null | undefined, at: number): number {
  if (note !== null && note !== undefined) { const i = words.findIndex((w) => w.notes.includes(note)); if (i >= 0) return i; }
  let best = 0;
  words.forEach((w, i) => { const gap = (x: Word): number => Math.max(x.from - at, at - x.to, 0); if (gap(w) < gap(words[best]!)) best = i; });
  return best;
}

/** The words of a stretch: positions of the first and the last whose middle lies in it (none: the nearest one). */
export function wordsIn(words: readonly Word[], from: number, to: number): [number, number] {
  const inside = words.flatMap((w, i) => ((w.from + w.to) / 2 >= from - 0.01 && (w.from + w.to) / 2 <= to + 0.01 ? [i] : []));
  if (inside.length === 0) { const i = wordIndex(words, null, (from + to) / 2); return [i, i]; }
  return [inside[0]!, inside[inside.length - 1]!];
}

/** THE PIECE (see the header). `line`: the place the word stands in. */
export function pieceOf(words: readonly Word[], sung: readonly Sung[], focus: number, width: Width, line: { readonly from: number; readonly to: number }): Piece {
  const [lineA, lineB] = wordsIn(words, line.from, line.to);
  const at = (a: number, b: number): Piece => { const [from, to] = sungSpan(words, sung, a, b); return { from, to, first: a, last: b, focus }; };
  if (width === 'line') return at(Math.min(lineA, focus), Math.max(lineB, focus));
  if (width === 'word') return at(focus, focus);
  const near = (i: number, j: number): boolean => words[i] !== undefined && words[j] !== undefined && words[j]!.from - words[i]!.to < APART_S;
  let a = near(focus - 1, focus) ? focus - 1 : focus, b = near(focus, focus + 1) ? focus + 1 : focus;
  const most = REGIE.loopMaxS - REGIE.loopPauseS;
  const len = (x: number, y: number): number => { const p = at(x, y); return p.to - p.from; };
  /* Too long: the longer neighbour goes first. */
  while (len(a, b) > most && b > a) {
    if (a === focus) b -= 1; else if (b === focus) a += 1; else if (len(a, a) > len(b, b)) a += 1; else b -= 1;
  }
  while (len(a, b) < REGIE.loopMinS && near(b, b + 1) && len(a, b + 1) <= most) b += 1;
  return at(a, b);
}

/** The note two versions differ in most, by a measure of difference. */
export function mostApart(a: readonly NoteFact[], b: readonly NoteFact[]): NoteFact | null {
  const other = new Map(b.filter((n) => n.target !== null).map((n) => [n.target, n]));
  let best: { n: NoteFact; by: number } | null = null;
  for (const n of a) {
    const m = n.target === null ? undefined : other.get(n.target);
    const by = m === undefined ? 5 : Math.abs(n.cents - m.cents) / 10 + Math.abs(n.ms - m.ms) / 25 + Math.abs(n.sag - m.sag) / 15 + Math.abs(n.drift - m.drift) / 20;
    if (best === null || by > best.by) best = { n, by };
  }
  return best?.n ?? null;
}

/** Can a take be joined just before word `i`? (`NoteFact.joins`: a cut finds a clean place there.) */
export function joinsBefore(words: readonly Word[], sung: readonly NoteFact[], i: number): boolean {
  if (i <= 0 || i >= words.length) return true;
  const first = sung.filter((n) => inWord(words[i]!, n)).sort((x, y) => x.start - y.start)[0];
  return first === undefined || first.joins;
}

/** The words to sing again, made wider until both ends can be joined, at most to the ends of `limit`. */
export function joinable(words: readonly Word[], sung: readonly NoteFact[], range: readonly [number, number], limit: readonly [number, number]): [number, number] {
  let [a, b] = range;
  while (a > limit[0] && !joinsBefore(words, sung, a)) a -= 1;
  while (b < limit[1] && !joinsBefore(words, sung, b + 1)) b += 1;
  return [a, b];
}
