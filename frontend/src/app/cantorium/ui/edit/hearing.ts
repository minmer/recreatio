/**
 * 2026-12-26 — WHAT IS REALLY HEARD (documentation/CANTORIUM.md "Editor", decision 49): of a take the player may play its original
 * (because A is on, because nothing is corrected, or because the corrected version is not computed yet), the quick version of the
 * corrections (tier A, at once) or their final quality (tiers B/C, computed in the background). This names the case, for the line
 * beside Play and for the overview; and which open suggestions lie in what a track really plays. Pure.
 */

import type { Suggestion, Tier } from '../../dsp/types';
import type { PlayPiece } from './player';

/** The sound of a take as it is ready now. */
export interface TakeSound {
  /** Nothing is corrected: the original is all there is. */
  readonly untouched: boolean;
  /** The corrected version: being computed, the quick one, the final one, or failed (the original plays). */
  readonly state: 'loading' | 'quick' | 'final' | 'failed';
  readonly tier: Tier | null;
  /** The final quality is on its way (it takes over by itself). */
  readonly coming: boolean;
}

export const UNTOUCHED: TakeSound = { untouched: true, state: 'final', tier: null, coming: false };

export type Heard = 'original' | 'untouched' | 'loading' | 'quick' | 'quickOnly' | 'final' | 'failed';

/** What is heard of a take: `bypass` = A (the original) is chosen. */
export function heardOf(s: TakeSound, bypass: boolean): Heard {
  if (s.untouched) return 'untouched';
  if (bypass) return 'original';
  if (s.state === 'quick') return s.coming ? 'quick' : 'quickOnly';
  return s.state;
}

/** The piece that sounds at session time `t` (in a crossfade: the one after its middle). */
export const pieceAt = (pieces: readonly PlayPiece[], t: number): PlayPiece | null => pieces.find((p) => t >= p.from && t < p.to) ?? null;

/** The takes a list of pieces plays, each once, in order. */
export const takesIn = (pieces: readonly PlayPiece[]): string[] => [...new Set(pieces.map((p) => p.take))];

/** The open suggestions of a take where it is heard: `clear` = clearly off and surely measured, `small` = surely measured but mild,
 *  `look` = for the ear: hard to measure, the tuning of a chord (a taste), or nothing a correction can repair (a missing note). */
export interface OpenHints {
  readonly clear: readonly Suggestion[];
  readonly small: readonly Suggestion[];
  readonly look: readonly Suggestion[];
}

const EDGE = 0.05;

export function openHints(suggestions: readonly Suggestion[], at: number, take: string, pieces: readonly PlayPiece[], marks: { readonly accepted: readonly string[]; readonly rejected: readonly string[] }): OpenHints {
  const done = new Set([...marks.accepted, ...marks.rejected]);
  const mine = pieces.filter((p) => p.take === take);
  const clear: Suggestion[] = [], small: Suggestion[] = [], look: Suggestion[] = [];
  for (const s of suggestions) {
    if (done.has(s.id)) continue;
    const t = at + s.at;
    if (!mine.some((p) => t >= p.from - EDGE && t <= p.to + EDGE)) continue;
    const sure = s.kind !== 'interval' && s.confidence >= 0.5 && !s.reason.key.endsWith('Unsure');
    if (!sure || (s.edit === null && s.region === undefined)) look.push(s);
    else if (s.strength === 'clear') clear.push(s);
    else small.push(s);
  }
  return { clear, small, look };
}
