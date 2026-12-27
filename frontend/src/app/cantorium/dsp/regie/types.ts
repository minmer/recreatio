/**
 * 2026-12-26 — THE CONTROL ROOM'S SHAPES (documentation/CANTORIUM.md "Control room"): what the analysis worker says about every phrase
 * of every take (`Facts`), the preference weights learned from the singer (`Preference`, kept in the voice profile), and the
 * documents of the `review` entry of a track (`ReviewDoc` in `store/model.ts` holds them). Pure types.
 */

import type { CompSegment } from '../../store/model';
import type { Aspects } from '../takes';

/** What a preference is about, in this order everywhere: more of it is better for the first four, worse for cuts and edits. */
export const PREF_KEYS = ['pitch', 'timing', 'stability', 'tone', 'cuts', 'edits'] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

/** What was learned: the shift of every weight from its default (0: none), and from how many answers. */
export interface Preference {
  readonly shift: Readonly<Record<PrefKey, number>>;
  readonly answers: number;
}

/** One answer as the profile keeps it: how version 1 differs from version 2, and what was said (1, 0, or 0.5: no difference). */
export interface Comparison {
  readonly id: string;
  readonly diff: Readonly<Record<PrefKey, number>>;
  readonly won: 1 | 0 | 0.5;
}

/** What the profile keeps: the answers (the preference is fitted from them, `prefs.ts`) and the singer's own time between a fault and
 *  the key, from confirmed marks, s. */
export interface Learned {
  readonly comparisons: readonly Comparison[];
  readonly reactions: readonly { readonly id: string; readonly s: number }[];
}

/** The weights a choice is made with (`prefs.ts` makes them from the defaults and a preference). */
export interface Weights {
  readonly pitch: number;
  readonly timing: number;
  readonly stability: number;
  readonly noise: number;
  /** Factors on the cost of a cut and of a correction. */
  readonly cut: number;
  readonly edit: number;
}

export interface NoteFact {
  readonly id: string;
  readonly target: number | null;
  /** Session seconds. */
  readonly start: number;
  readonly end: number;
  /** Where its consonant begins (≤ start), and whether another take can be joined cleanly just before it. */
  readonly pre: number;
  readonly joins: boolean;
  readonly score: number;
  readonly aspects: Aspects;
  /** Signed: cents (negative flat), ms (negative early), the end against the center in cents, dB over the room, clipped frames. */
  readonly cents: number;
  readonly ms: number;
  readonly sag: number;
  readonly drift: number;
  readonly snr: number;
  readonly clips: number;
  readonly levelDb: number;
  /** The alignment is sure about this note. */
  readonly sure: boolean;
}

export interface PhraseFact {
  readonly take: string;
  /** Notes sung ("0": nothing of the phrase is in this take). */
  readonly sung: number;
  readonly missing: readonly number[];
  /** As sung, after gentle correction, and what that correction costs; `value` is what the choice uses. */
  readonly score: number;
  readonly repaired: number;
  readonly cost: number;
  readonly value: number;
  readonly aspects: Aspects;
  readonly fixedPitch: number;
  readonly notes: readonly NoteFact[];
}

/** How a take sounds overall (or in a stretch): level and room of the voice, and where its energy lies, dB. */
export interface Tone {
  readonly level: number;
  readonly room: number;
  readonly high: number;
  readonly low: number;
  readonly sibilance: number;
}

export interface TakeMatch {
  readonly ok: boolean;
  readonly far: number;
  readonly unsure: number;
  readonly notes: number;
}

/** What was chosen for a phrase: the take, the next best, by how many points, and how sure that is (0..1). */
export interface PhraseChoice {
  readonly take: string;
  readonly rival: string | null;
  readonly margin: number;
  readonly confidence: number;
}

export interface CutPoint {
  readonly t: number;
  readonly fadeMs: number;
  readonly cost: number;
  readonly place: 'silence' | 'stop' | 'breath' | 'noisy' | 'other';
}

export interface CompPlan {
  readonly segments: readonly CompSegment[];
  readonly base: string | null;
  readonly choices: readonly PhraseChoice[];
}

/** Everything the page needs to know about a track's takes, phrase by phrase. */
export interface Facts {
  readonly phrases: readonly { readonly from: number; readonly to: number; readonly targets: readonly number[]; readonly takes: readonly PhraseFact[] }[];
  readonly takes: readonly { readonly id: string; readonly at: number; readonly duration: number; readonly tone: Tone; readonly match: TakeMatch }[];
  readonly plan: CompPlan;
}
