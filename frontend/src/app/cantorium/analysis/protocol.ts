/**
 * 2026-12-25 — WHAT THE PAGE AND THE CANTORIUM'S TWO WORKERS SAY TO EACH OTHER (documentation/CANTORIUM.md "Analysis", "Rendering
 * tiers"). Two workers, each its own file:
 *
 *   analysis.worker.ts   decodes a take's FLAC, draws its waveform peaks, runs the full analysis (`dsp/pipeline.ts`) with progress,
 *                        and every computation across analyses of a session: take scores, the auto-comp, ensemble intonation,
 *                        aligning a double. It keeps the analyses it made or was handed (`hold`) by take id.
 *   render.worker.ts     applies an edit list to a take (`dsp/render/render.ts`): the instant preview (tier A, only the changed
 *                        stretches travel back), the final render (tiers B and C), the corrected pitch curve and the time map the
 *                        editor draws. Tier C runs on the page (`models/ortClient.ts`, its own worker): the render worker asks the
 *                        page for every tier-C segment (`tierCall`) and the page answers (`tierAnswer`).
 *
 * Only plain data and typed arrays cross (structured clone; big arrays are transferred). Pure types.
 */

import type { Comp, CompSegment, VoiceDoc } from '../store/model';
import type { AlignedDouble, DoubleOptions } from '../dsp/doubles';
import type { EnsembleOptions } from '../dsp/ensemble';
import type { GateResult, TierFallback } from '../dsp/render/render';
import type { CompOptions, Phrase, TakeScore } from '../dsp/takes';
import type { Facts, Tone } from '../dsp/regie/types';
import type { LyricVowel } from '../dsp/align/lyricCheck';
import type { EditList, F0Track, NoteShape, SungNote, Suggestion, TakeAnalysis, TargetNote, Thresholds, Tier, TrackRole } from '../dsp/types';
import type { Peaks } from './peaks';

/* -- the analysis worker ------------------------------------------------------------------------------------------------------- */

/** What the analysis of one take is run with (functions cannot cross: the beats come as their session times). */
export interface AnalyseParams {
  readonly role: TrackRole;
  readonly a4: number;
  /** The voice's written notes, SESSION time; empty: free mode (or hits only for a VP take). */
  readonly targets: readonly TargetNote[];
  /** Session times of the score's beats (ascending), for timing in beats; empty: none. */
  readonly beats: Float64Array;
  /** Session time of the take's first sample (`TakeDoc.at`). */
  readonly offset: number;
  /** Absent: the pipeline's default by role. */
  readonly thresholds?: Thresholds;
  /** The singer's voice profile (the track's `voice`), for the suggestions; absent: none. */
  readonly profile?: VoiceDoc;
}

/** One take placed in the session, by the key its analysis is held under (the take id). */
export interface HeldTake { readonly key: string; readonly at: number }

export type AnalysisJob =
  /** Decode a take (FLAC bytes); keep the samples for `analyse`; answer with the samples and the waveform peaks. */
  | { readonly op: 'open'; readonly key: string; readonly bytes: Uint8Array; readonly samples: number }
  /** Analyse the opened take (`open` first); progress comes as `stage` replies. The analysis is then held under `key`. */
  | { readonly op: 'analyse'; readonly key: string; readonly params: AnalyseParams; readonly extra?: readonly F0Track[]; readonly lyrics?: readonly LyricVowel[] }
  /** Keep an analysis read from the cache (replaces one held under the same key). */
  | { readonly op: 'hold'; readonly key: string; readonly analysis: TakeAnalysis }
  /** Forget takes (their samples and analyses). */
  | { readonly op: 'drop'; readonly keys: readonly string[] }
  /** The free-mode targets of a held analysis (snapped to its key's scale; take-relative). */
  | { readonly op: 'freeTargets'; readonly key: string }
  /** Every take of a track scored per phrase (the voice's places, `regie/places.ts`; session time). */
  | { readonly op: 'scores'; readonly takes: readonly HeldTake[]; readonly targets: readonly TargetNote[]; readonly phrases: readonly Phrase[]; readonly thresholds?: Thresholds }
  /** The auto-comp over these takes and phrases (session time). */
  | { readonly op: 'comp'; readonly takes: readonly (HeldTake & { readonly id: string })[]; readonly phrases: readonly Phrase[]; readonly thresholds?: Thresholds }
  /** The control room: every phrase of every take as facts, with the choice. */
  | { readonly op: 'regie'; readonly takes: readonly HeldTake[]; readonly phrases: readonly Phrase[]; readonly options: CompOptions }
  /** A stretch of the comp from another take, cut cleanly (`patchPart`), within [lo, hi]. */
  | { readonly op: 'patch'; readonly takes: readonly HeldTake[]; readonly segments: readonly CompSegment[]; readonly donor: string; readonly from: number; readonly to: number; readonly lo: number; readonly hi: number }
  /** Another place for the cut near `at` of these segments (the next best one). */
  | { readonly op: 'recut'; readonly takes: readonly HeldTake[]; readonly segments: readonly CompSegment[]; readonly at: number; readonly lo: number; readonly hi: number }
  /** Where a take matched to the wrong place belongs: the shift in s (0: nowhere better). */
  | { readonly op: 'rematch'; readonly take: HeldTake; readonly targets: readonly TargetNote[] }
  /** How a stretch of a take sounds (session s), for the comparison with an earlier session. */
  | { readonly op: 'tone'; readonly take: HeldTake; readonly from: number; readonly to: number }
  /** Interval suggestions between the stacked voices of a session. */
  | { readonly op: 'ensemble'; readonly voices: readonly (HeldTake & { readonly track: string; readonly role: TrackRole })[]; readonly options: EnsembleOptions }
  /** A double aligned to its guide. */
  | { readonly op: 'double'; readonly guide: HeldTake; readonly double: HeldTake; readonly options: DoubleOptions };

export type AnalysisRequest = AnalysisJob & { readonly id: number };

export interface OpenedTake {
  readonly sr: number;
  /** The take's (first) channel, as stored. */
  readonly audio: Float32Array;
  readonly peaks: Peaks;
}

export interface AnalysisReply {
  readonly id: number;
  /** Progress of `analyse`: the stage that just ended and the share of the whole run. */
  readonly stage?: string;
  readonly fraction?: number;
  readonly opened?: OpenedTake;
  readonly analysis?: TakeAnalysis;
  readonly targets?: readonly TargetNote[];
  readonly scores?: { readonly phrases: readonly Phrase[]; readonly takes: readonly TakeScore[] };
  readonly comp?: Comp;
  readonly ensemble?: readonly (readonly [string, readonly Suggestion[]])[];
  readonly double?: AlignedDouble;
  readonly facts?: Facts;
  readonly patch?: { readonly segments: readonly CompSegment[]; readonly cost: number; readonly was?: number; readonly from?: number; readonly to?: number } | null;
  readonly shift?: number;
  readonly tone?: Tone | null;
  /** Keys the worker does not hold (it was restarted, or never got them): `hold` them and ask again. */
  readonly missing?: readonly string[];
  /** Not opened: `open` first. */
  readonly notOpen?: boolean;
  readonly error?: string;
  readonly done?: boolean;
}

/* -- the render worker --------------------------------------------------------------------------------------------------------- */

/** A stretch of the corrected take that differs from the original (the rest is the original, sample for sample). */
export interface Patch { readonly from: number; readonly data: Float32Array }

export interface PreviewResult {
  /** The edit list rendered (its key: `editsKey(edits, 'A')`). */
  readonly key: string;
  /** Same length as the take: the changed stretches only. Else (a time edit changed the length) `full`. */
  readonly patches: readonly Patch[] | null;
  /** The patches lie over the LAST preview of this take (only the notes changed since were rendered); else over the original. */
  readonly incremental: boolean;
  readonly full: Float32Array | null;
  readonly length: number;
  /** The pitch change per analysis frame (cents; `pitchCurves`), on the take's time line. */
  readonly delta: Float32Array;
  /** The time map's anchors (take time → rendered time), or null without time edits. */
  readonly map: { readonly src: Float64Array; readonly dst: Float64Array } | null;
  /** With splits or merges: the edited notes and their shapes. */
  readonly notes: readonly SungNote[] | null;
  readonly shapes: readonly NoteShape[] | null;
  readonly spans: readonly { readonly from: number; readonly to: number; readonly note: string | null; readonly tier: Tier }[];
  readonly gates: readonly GateResult[];
  /** Level of the corrected take against the original over the whole take, dB (matched-loudness A/B). */
  readonly levelDb: number;
  readonly ms: number;
}

export interface FinalResult {
  readonly key: string;
  readonly audio: Float32Array;
  readonly spans: PreviewResult['spans'];
  readonly gates: readonly GateResult[];
  readonly fallbacks: readonly TierFallback[];
  /** Notes whose tier was not available here (C wanted, not allowed or not installed; or C failed): rendered with the next lower. */
  readonly lowered: readonly { readonly note: string; readonly want: Tier; readonly got: Tier }[];
  readonly levelDb: number;
  readonly ms: number;
}

export type RenderJob =
  | { readonly op: 'load'; readonly take: string; readonly audio: Float32Array; readonly sr: number; readonly analysis: TakeAnalysis }
  | { readonly op: 'drop'; readonly take: string }
  | { readonly op: 'preview'; readonly take: string; readonly edits: EditList; readonly targets?: Readonly<Record<string, number>>; readonly fresh?: boolean }
  /** `tierC`: the page may run tier C (allowed and installed); without it notes asking for C get B. */
  | { readonly op: 'final'; readonly take: string; readonly edits: EditList; readonly tierC: boolean; readonly targets?: Readonly<Record<string, number>> }
  /** Only this stretch of the corrected take (take s), in final quality: the notes in it, not the whole take. */
  | { readonly op: 'part'; readonly take: string; readonly edits: EditList; readonly tierC: boolean; readonly from: number; readonly to: number; readonly targets?: Readonly<Record<string, number>> }
  | { readonly op: 'tierAnswer'; readonly call: number; readonly audio?: Float32Array; readonly error?: string };

export type RenderRequest = RenderJob & { readonly id: number };

/** A tier-C segment the render worker asks the page to vocode (the arguments of `AsyncTierRenderer`). */
interface TierCall {
  readonly call: number;
  readonly segment: Float32Array;
  readonly sr: number;
  readonly hop: number;
  readonly cents: Float32Array;
  readonly target: Float32Array;
  readonly formantSemitones: number;
  readonly a4: number;
}

export interface RenderReply {
  readonly id: number;
  readonly preview?: PreviewResult;
  readonly final?: FinalResult;
  readonly part?: Float32Array;
  /** The take is not loaded in this worker (restarted): `load` it and ask again. */
  readonly notLoaded?: boolean;
  readonly error?: string;
  readonly done?: boolean;
  readonly tierCall?: TierCall;
}
