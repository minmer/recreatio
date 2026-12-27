/**
 * 2026-12-25 — THE CANTORIUM'S SHARED SHAPES (documentation/CANTORIUM.md): what analysis finds in a take, what an edit list says,
 * what a suggestion proposes. Every module of `dsp/` reads and writes these; the store keeps them sealed. Pure types and constants.
 *
 * Pitch is in CENTS on the MIDI scale: 6900 = A4 at the session's `a4` (default 440 Hz), 6000 = C4. Time is in SECONDS from the
 * first sample of the take; frame i of a track sits at `i * hop`.
 */

import type { TimedNote } from '../../music/score/score';

/** The analysis hop: 5 ms. */
export const HOP = 0.005;
/** The lowest and highest pitch the trackers look for (bass voice and VP lows, falsetto). */
export const F0_MIN = 40;
export const F0_MAX = 1250;

export const hzToCents = (hz: number, a4 = 440): number => 6900 + 1200 * Math.log2(hz / a4);
export const centsToHz = (cents: number, a4 = 440): number => a4 * 2 ** ((cents - 6900) / 1200);

/** A pitch track. `cents` is NaN where there is no estimate; `voiced` is the voicing probability, `conf` the tracker's confidence. */
export interface F0Track {
  readonly hop: number;
  readonly a4: number;
  readonly cents: Float32Array;
  readonly voiced: Float32Array;
  readonly conf: Float32Array;
  /** Which tracker(s) made it (`pyin`, `swiftf0`, `fcpe`, `rmvpe`, `fused`). */
  readonly source: string;
}

/** Pitch candidates per frame (pYIN keeps several), for the octave repair with a score-informed prior. */
export interface F0Candidates {
  readonly hop: number;
  readonly frames: readonly (readonly F0Candidate[])[];
}
export interface F0Candidate {
  readonly cents: number;
  readonly p: number;
}

/** What the score expects at a frame: a pitch and how far from it the singer may be (cents). `null`: nothing expected. */
export type F0Prior = (frame: number) => { readonly cents: number; readonly sigma: number } | null;

/** Frame classes: silence, voiced (vowel or voiced consonant), unvoiced consonant, breath. */
export const SILENCE = 0;
export const VOICED = 1;
export const UNVOICED = 2;
export const BREATH = 3;
/** Frame features at the analysis hop (`dsp/features.ts`). */
export interface Features {
  readonly hop: number;
  /** RMS level in dBFS. */
  readonly rmsDb: Float32Array;
  /** Sample peak per frame, dBFS. */
  readonly peakDb: Float32Array;
  /** Spectral flatness 0..1. */
  readonly flatness: Float32Array;
  /** Zero crossings per second. */
  readonly zcr: Float32Array;
  /** Share of energy above 4 kHz, 0..1. */
  readonly hf: Float32Array;
  /** Energy 5–9 kHz against the frame, dB (sibilance). */
  readonly sibDb: Float32Array;
  /** Energy below 120 Hz against the frame, dB (plosive bursts). */
  readonly lowDb: Float32Array;
  /** SuperFlux onset strength (`dsp/onsets.ts`), not normalised. */
  readonly flux: Float32Array;
  /** Combined onset function 0..1 (flux, energy rise, pitch change). */
  readonly onset: Float32Array;
  /** One of SILENCE, VOICED, UNVOICED, BREATH. */
  readonly cls: Uint8Array;
}

/** What the score expects of one voice — the timed notes of the voice in the session's tempo map. */
export type TargetNote = TimedNote;

/**
 * A sung note as analysis found it. `start` is the MUSICAL onset — the onset of its first vowel; a consonant before the vowel
 * starts at `pre` (≤ start). `stable` is the part between the transitions.
 */
export interface SungNote {
  /**
   * Stable id within a take: `t<index>` for a note of the score (index of the target note), `f<n>` in free mode, `x<n>` extra,
   * `h<n>` a hit of vocal percussion (a VP track's "notes" are its hits; `target` then points at an unpitched score note or is null).
   */
  readonly id: string;
  readonly target: number | null;
  readonly pre: number;
  readonly start: number;
  readonly end: number;
  readonly stable: readonly [number, number];
  readonly confidence: number;
  readonly syllable?: string;
  /** Low confidence: the editor marks it for review. */
  readonly review?: boolean;
  /** Vocal percussion: what the hit sounds like (`dsp/vpHits.ts`). */
  readonly hit?: VpKind;
}

export type VpKind = 'kick' | 'snare' | 'hat' | 'other';

export interface Alignment {
  readonly notes: readonly SungNote[];
  /** Target notes that were not sung (indices). */
  readonly missing: readonly number[];
  readonly confidence: number;
  readonly method: 'hmm' | 'dtw' | 'free';
  /** The whole take lies this many octaves from the written notes (−1: an octave lower). Absent: as written, or it cannot be said. */
  readonly octave?: number;
}

type TransitionKind = 'none' | 'preparation' | 'overshoot' | 'scoop' | 'fall' | 'glide';

export interface Transition {
  readonly kind: TransitionKind;
  readonly start: number;
  readonly end: number;
  /** Depth in cents (signed: below the center is negative). */
  readonly depth: number;
}

export interface Vibrato {
  /** Hz. */
  readonly rate: number;
  /** Cents, half of peak-to-peak. */
  readonly extent: number;
  /** 0..1: how regular the cycles are. */
  readonly regularity: number;
  /** When it starts, seconds from the note's start. */
  readonly onset: number;
}

/** The pitch curve of one note taken apart (`dsp/decompose.ts`). */
export interface NoteShape {
  readonly id: string;
  /** The perceived pitch, cents. */
  readonly center: number;
  /** Range of the slow wandering (< 3 Hz) inside the stable part, cents. */
  readonly driftRange: number;
  /** End-of-note sag: the drift at the end minus the center, cents (negative = falls). */
  readonly sag: number;
  readonly vibrato: Vibrato | null;
  /** RMS of the fine fluctuation (> 10 Hz), cents — left alone. */
  readonly fineRms: number;
  readonly into: Transition;
  readonly out: Transition;
  /** Mean level of the voiced part, dBFS. */
  readonly levelDb: number;
}

export type TrackRole = 'lead' | 'harmony' | 'bass' | 'vp' | 'double' | 'extra';

export type Tier = 'A' | 'B' | 'C';

/**
 * One note's correction — every field optional, absent = unchanged. Applied only when rendering; the take never changes.
 *
 * - `centerOffsetCents` is added to the whole note; it ramps in over `transition.retuneMs` after the note's start and out before
 *   the next, so preparation and overshoot stay (the offset is added, the curve is never replaced).
 * - `driftScale` multiplies the slow component (< 3 Hz, around the center); 0 holds the note straight, 1 leaves it.
 * - `vibratoRateScale`, `vibratoDepthScale` scale the 4–8 Hz modulation.
 * - `transition.timeScale` / `depthScale` change scoops and glides at the note's start.
 * - `onsetShiftMs` moves the vowel onset (positive = later); the consonant before it moves with it and keeps its length.
 *   `endShiftMs` moves the end. Only voiced vowel material is stretched.
 */
export interface NoteEdit {
  readonly centerOffsetCents?: number;
  readonly driftScale?: number;
  readonly vibratoRateScale?: number;
  readonly vibratoDepthScale?: number;
  readonly transition?: { readonly retuneMs?: number; readonly timeScale?: number; readonly depthScale?: number };
  readonly onsetShiftMs?: number;
  readonly endShiftMs?: number;
  readonly formantSemitones?: number;
  readonly gainDb?: number;
  /** The renderer to use for this note (otherwise chosen by size). */
  readonly tier?: Tier;
  /** Changed by hand in the editor (macros leave such notes alone unless asked). */
  readonly byHand?: boolean;
}

/** A correction of a stretch of time (sibilance, breath, level, formant). */
export interface RegionEdit {
  readonly id: string;
  readonly from: number;
  readonly to: number;
  readonly gainDb?: number;
  readonly sibilanceDb?: number;
  readonly breathDb?: number;
  readonly formantSemitones?: number;
}

/**
 * A note split or merged by hand: the note list of the analysis is changed only through these (`dsp/editList.ts`), so a new
 * analysis of the same take keeps them.
 */
interface NoteSplit {
  readonly note: string;
  readonly at: number;
}

/**
 * A monotonic time map of a take onto another time line (a double onto its guide): sparse anchor pairs, ascending in both,
 * linear between them (`dsp/doubles.ts` makes it from a dense DTW path; the renderer applies it, stretching only voiced vowels).
 */
export interface TimeWarp {
  /** Seconds in the take. */
  readonly source: readonly number[];
  /** Where they go, seconds. */
  readonly target: readonly number[];
}

export interface EditList {
  readonly v: 1;
  readonly notes: Readonly<Record<string, NoteEdit>>;
  /** A double aligned to its guide; note timing edits apply on top of it. */
  readonly warp?: TimeWarp;
  readonly regions: readonly RegionEdit[];
  readonly track?: { readonly gainDb?: number; readonly formantSemitones?: number; readonly tier?: Tier; readonly hard?: boolean };
  readonly splits?: readonly NoteSplit[];
  /** Pairs of note ids merged into the first. */
  readonly merges?: readonly (readonly [string, string])[];
}

export const EMPTY_EDITS: EditList = { v: 1, notes: {}, regions: [] };

/** What is measured per note (`dsp/suggest.ts`). Times in ms, pitch in cents; `null`: cannot be said. */
export interface NoteMeasure {
  readonly id: string;
  readonly pitchError: number | null;
  readonly driftRange: number;
  readonly sag: number;
  /** Vowel onset against the beat position, ms (positive = late) and in beats. */
  readonly onsetMs: number | null;
  readonly onsetBeats: number | null;
  /** End against the written end, ms (positive = late). */
  readonly endMs: number | null;
  /** Level against the phrase median, dB. */
  readonly levelDb: number;
}

export type SuggestionKind =
  | 'pitch' | 'drift' | 'timing' | 'release' | 'level'
  | 'clip' | 'plosive' | 'sibilance' | 'breath' | 'noise' | 'missing' | 'extra' | 'syllable' | 'interval' | 'vp-timing';

/**
 * A proposed correction with its reason in plain words: `reason.key` is an i18n key under `cantoriumWords.reason`, `values` its
 * placeholders (cents, ms …). `edit` is what accepting it writes into the note's `NoteEdit` (`regions` for a region).
 */
export interface Suggestion {
  readonly id: string;
  readonly note: string | null;
  readonly kind: SuggestionKind;
  readonly strength: 'mild' | 'clear';
  readonly confidence: number;
  readonly reason: { readonly key: string; readonly values: Readonly<Record<string, number | string>> };
  readonly edit: NoteEdit | null;
  readonly region?: RegionEdit;
  /** Seconds, where it is. */
  readonly at: number;
  /** The size that decided it (|cents|, |ms|, dB). */
  readonly size: number;
}

/** The thresholds of 3.2 (documentation/CANTORIUM.md), all adjustable. */
export interface Thresholds {
  readonly pitchLeave: number;
  readonly pitchClear: number;
  readonly timeLeave: number;
  readonly timeClear: number;
}
export const SOLO_THRESHOLDS: Thresholds = { pitchLeave: 8, pitchClear: 20, timeLeave: 10, timeClear: 30 };
export const STACK_THRESHOLDS: Thresholds = { pitchLeave: 5, pitchClear: 12, timeLeave: 7, timeClear: 20 };

export interface DetectedKey {
  /** 0 = C … 11 = B. */
  readonly tonic: number;
  readonly mode: 'major' | 'minor';
  readonly confidence: number;
  /** The scale's pitch classes (snap targets in free mode). */
  readonly scale: readonly number[];
}

/** The version of the stored analysis (bumped when its shape or its algorithm changes): here, so the main thread can read the cache without loading the pipeline.
 *  2: the take's placement (`placement`, `offset`), the timing rules judged against it.
 *  3: a take sung an octave away as a whole is aligned and judged in its own octave (`Alignment.octave`). */
export const ANALYSIS_VERSION = 3;

/**
 * Where a take sits as a whole against the written notes (`dsp/placement.ts`): the median vowel onset of its scored notes, ms
 * (positive = late). `sure`: enough notes, far enough off, nearly all on the same side — the take is late (or early) as a whole,
 * not note by note: a latency the device did not report, or a whole take dragging. Then the per-note timing rules read each note
 * against `lagMs`, and the editor offers to move the take instead.
 */
export interface TakePlacement {
  readonly lagMs: number;
  /** Robust spread of the note onsets around it (1.4826 · MAD), ms. */
  readonly spreadMs: number;
  /** Scored notes it was measured on. */
  readonly notes: number;
  readonly sure: boolean;
}

/** Everything analysis says about one take — versioned by algorithm (`ANALYSIS_VERSION`), so it can always be recomputed. */
export interface TakeAnalysis {
  readonly v: number;
  readonly sr: number;
  readonly duration: number;
  readonly f0: F0Track;
  readonly features: Features;
  readonly align: Alignment;
  readonly shapes: readonly NoteShape[];
  readonly measures: readonly NoteMeasure[];
  readonly suggestions: readonly Suggestion[];
  readonly key: DetectedKey | null;
  /** How long each stage took, ms. */
  readonly timing: Readonly<Record<string, number>>;
  /** Lyrics option A checked against option B (`align/lyricCheck.ts`): absent when option A did not run. */
  readonly lyrics?: LyricCheck;
  /** The session time of the take's first sample it was analysed at (`TakeDoc.at`): a take moved since is analysed again. */
  readonly offset?: number;
  /** What the notes were measured against: the written voice and the octave (`store/sung.ts` `againstOf`; absent: as written). */
  readonly against?: string;
  /** Where the take sits as a whole (only with written notes). */
  readonly placement?: TakePlacement;
}

/** How lyrics option A (the MMS aligner) and option B (the frame classes) met in one take: notes where they agreed, notes A moved,
 *  notes left for review. */
export interface LyricCheck {
  readonly agreed: number;
  readonly moved: number;
  readonly disputed: number;
}
