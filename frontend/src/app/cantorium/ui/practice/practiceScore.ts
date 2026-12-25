/**
 * 2026-12-25 — THE SCORE OF A PRACTICE PHRASE (documentation/CANTORIUM.md "Live help while singing", order §8 "Ćwiczenie"): the
 * voice's notes cut into phrases (a rest or a gap of at least 0.35 s ends one), and after each phrase how every note was met by
 * the live pitch line — the median deviation over the note's middle (its first 15 % and last 10 % are left out: onsets and
 * releases glide), folded into one octave (singing the line an octave lower counts), on pitch within ±25 cents, close within ±50,
 * otherwise off; a note sung on less than a third of its middle counts as not sung. Nothing of it is stored. Pure.
 */

import type { TimedNote } from '../../../music/score/score';
import type { LivePoint, NoteMark } from '../record/Karaoke';

const PHRASE_GAP_S = 0.35;
export const HIT_CENTS = 25;
export const NEAR_CENTS = 50;
const MIN_VOICED = 1 / 3;

export interface Phrase {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly notes: readonly TimedNote[];
}

export interface NoteScore {
  readonly id: string;
  /** Median deviation, cents (null: not sung). */
  readonly cents: number | null;
  readonly mark: NoteMark;
}

export interface PhraseResult {
  readonly phrase: Phrase;
  readonly notes: readonly NoteScore[];
  readonly hit: number;
  readonly near: number;
  readonly miss: number;
  /** Mean deviation of the sung notes (signed, cents; null: none sung). */
  readonly meanCents: number | null;
}

/** The phrases of a voice. Pure. */
export function phrasesOf(notes: readonly TimedNote[], gapS = PHRASE_GAP_S): Phrase[] {
  const sung = notes.filter((n) => n.unpitched !== true);
  const out: Phrase[] = [];
  let now: TimedNote[] = [];
  const close = () => {
    if (now.length > 0) out.push({ index: out.length, from: now[0]!.start, to: now[now.length - 1]!.end, notes: now });
    now = [];
  };
  for (const n of sung) {
    const last = now[now.length - 1];
    if (last !== undefined && n.start - last.end >= gapS) close();
    now.push(n);
  }
  close();
  return out;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Fold a deviation into −600 … 600 cents (the nearest octave). Pure. */
export const foldOctave = (cents: number): number => cents - 1200 * Math.round(cents / 1200);

/** How the live line met one note. Pure. */
export function scoreNote(note: TimedNote, points: readonly LivePoint[]): NoteScore {
  const len = note.end - note.start;
  const a = note.start + len * 0.15, b = note.end - len * 0.1;
  let all = 0;
  const dev: number[] = [];
  for (const p of points) {
    if (p.s < a || p.s > b) continue;
    all += 1;
    if (Number.isFinite(p.cents)) dev.push(foldOctave(p.cents - note.midi * 100));
  }
  /* The share of the frames that came (dropped frames are not the singer's fault) that carry a pitch. */
  if (dev.length === 0 || dev.length / Math.max(1, all) < MIN_VOICED) return { id: note.id, cents: null, mark: 'miss' };
  const c = median(dev);
  const off = Math.abs(c);
  return { id: note.id, cents: Math.round(c), mark: off <= HIT_CENTS ? 'hit' : off <= NEAR_CENTS ? 'near' : 'miss' };
}

/** The result of a phrase. Pure. */
export function phraseResult(phrase: Phrase, points: readonly LivePoint[]): PhraseResult {
  const notes = phrase.notes.map((n) => scoreNote(n, points));
  const sung = notes.filter((n) => n.cents !== null);
  return {
    phrase, notes,
    hit: notes.filter((n) => n.mark === 'hit').length, near: notes.filter((n) => n.mark === 'near').length, miss: notes.filter((n) => n.mark === 'miss').length,
    meanCents: sung.length === 0 ? null : Math.round(sung.reduce((s, n) => s + n.cents!, 0) / sung.length)
  };
}
