/**
 * 2026-12-25 — THE CANTORIUM'S DATA (documentation/CANTORIUM.md "Data model"): the entries of a collection of kind `studio`, one per
 * area, in the same sealed store as the Library, the Scriptorium and Cogita. Each entry is one sealed document; audio lies in the
 * collection's files (FLAC, pieced and sealed). Renders are a cache: previews live in memory, a finished (final-quality) render
 * of a take is kept as a sealed file named in `TakeDoc.renders` and may be thrown away and rebuilt at any time. The collection kind
 * `STUDIO_KIND` lives in `library/library.ts` with the other kinds. Pure types and constants.
 */

import type { MediaRef } from '../../cogita/schema';
import type { EditList, Tier, TrackRole } from '../dsp/types';
import type { TrackChain, BusChain } from '../dsp/mix/types';

/** The entry kinds of a studio. */
export const SESSION = 'session';
export const TRACK = 'track';
export const TAKE = 'take';
export const MIX = 'mix';
export const VOICE = 'voice';
/** The saved undo/redo history of a take, one per take (`store/history.ts`). */
export const HISTORY = 'history';
/** 2026-12-25 — A copy of one file of the model registry (a model's or ONNX Runtime's), so every device of the account loads it from here. */
export const MODEL = 'model';

/**
 * A model file kept in the studio (`models/account.ts`): the registry's name and checks, and the sealed file in pieces. Found by its
 * SHA-256; one copy of a file per studio. The service sees ciphertext and sizes only.
 */
export interface ModelFileDoc {
  readonly v: 1;
  /** The model's id (`models/registry.ts`), or `runtime` for a file of ONNX Runtime. */
  readonly model: string;
  /** The file's name in the registry (`fcpe/fcpe.onnx`, `ort/ort.wasm.min.mjs`). */
  readonly name: string;
  readonly bytes: number;
  /** Lower-case hex, as in the registry. */
  readonly sha256: string;
  /** `REGISTRY_VERSION` when it was uploaded. */
  readonly registry: string;
  readonly uploadedAt: string;
  /** The sealed file (in pieces) and the epoch it is sealed under. */
  readonly file: MediaRef;
  readonly epoch: number;
}
/** Where a session's score came from. The sealed copy (`file`) is what the session uses; the link says which version it was. */
export interface ScoreSource {
  /** `import`: a MusicXML file brought into the session; `library`: a file of a Library `score` work (also reached from a Scriptorium entry). */
  readonly from: 'import' | 'library';
  /** The sealed MusicXML (or .mxl) in this studio — always present when the session has a score. */
  readonly file: MediaRef;
  readonly fileName: string;
  readonly library?: { readonly libraryId: string; readonly entryId: string; readonly fileId: string; readonly version?: string };
  /** The Scriptorium entry the score was picked from (a text whose material is this music). */
  readonly scriptorium?: { readonly libraryId: string; readonly entryId: string };
  /** SHA-256 of the file's bytes (hex) — the version the session recorded against. */
  readonly sha256: string;
}

export interface SessionSettings {
  /** Reference A4 in Hz. */
  readonly a4: number;
  /** Equal temperament (default) or pure intervals on held chords as suggestions. */
  readonly pureIntervals: boolean;
  /** Stricter thresholds between stacked voices. */
  readonly stacked: boolean;
  readonly countInBars: number;
  readonly preRollS: number;
  readonly click: { readonly on: boolean; readonly levelDb: number; readonly sound: 'wood' | 'beep' | 'soft' };
  /** Tempo factor for practice (1 = as written). Recording always uses 1. */
  readonly tempoScale?: number;
  /** Free mode: the tempo and meter of the time line (`ui/session/sessionScore.ts`; absent: 90 bpm in 4/4). */
  readonly free?: { readonly bpm: number; readonly beats: number; readonly beatType: 2 | 4 | 8 };
}

export const DEFAULT_SETTINGS: SessionSettings = {
  a4: 440, pureIntervals: false, stacked: true, countInBars: 1, preRollS: 1,
  click: { on: true, levelDb: -18, sound: 'wood' }
};

/** A session: a piece (or free singing) with its tracks. */
export interface SessionDoc {
  readonly v: 1;
  readonly title: string;
  /** The work and its number, for grouping (a musical and „Nr 1”). */
  readonly work?: string;
  readonly number?: string;
  readonly mode: 'score' | 'free';
  readonly score?: ScoreSource;
  readonly settings: SessionSettings;
  /** Track ids in their order on screen. */
  readonly tracks: readonly string[];
  /** The 3 s of room tone recorded before the first take (noise profile and noise-floor warning). */
  readonly roomTone?: { readonly file: MediaRef; readonly noiseDb: number; readonly at: string };
  /** Where a finished mix went (a Library `recording`). */
  readonly published?: readonly { readonly libraryId: string; readonly entryId: string; readonly at: string }[];
}

/** A track: a voice of the score, or an extra voice (a double, a harmony not in the score, the VP). */
export interface TrackDoc {
  readonly v: 1;
  readonly session: string;
  readonly name: string;
  readonly role: TrackRole;
  /** The score voice it sings (`ScoreVoice.partId` + `voice`). */
  readonly part?: { readonly partId: string; readonly voice: string };
  /** The singer's voice profile. */
  readonly voice?: string;
  /** For doubles and harmonies: the track (or take) it is aligned to. */
  readonly guide?: { readonly track: string; readonly take?: string; readonly tightness: number; readonly endings: boolean; readonly consonants: boolean };
  /** Take lanes in order; the comp picks segments from them. */
  readonly takes: readonly string[];
  readonly comp?: Comp;
  /** Without a comp: the take that plays. */
  readonly active?: string;
  /** The voice colour as a slot word, `v1` … `v8` (`ui/voices.ts`). */
  readonly color?: string;
  readonly tier?: Tier;
  /** Hard "robot" tuning as an effect, chosen on purpose. */
  readonly hard?: boolean;
}

/** Segments of takes that make the track (`dsp/comp.ts`). */
export interface Comp {
  readonly segments: readonly CompSegment[];
  readonly auto?: boolean;
}
export interface CompSegment {
  readonly take: string;
  /** Session time, seconds. */
  readonly from: number;
  readonly to: number;
  /** Equal-power crossfade into this segment, ms. */
  readonly fadeMs: number;
}

/** The device profile a take was recorded with (also kept on the device, `engine/devices.ts`). */
export interface DeviceProfile {
  readonly inputId: string;
  readonly inputLabel: string;
  readonly outputId: string;
  readonly outputLabel: string;
  readonly channel: number;
  readonly sampleRate: number;
  readonly bufferSize: number;
  /** Measured round trip, ms (median of 5), and the spread of the runs. */
  readonly latencyMs: number;
  readonly spreadMs: number;
  /** Measured clock drift between input and output, parts per million (0: same clock or not measured). */
  readonly driftPpm: number;
  readonly measuredAt: string;
}

/** A take: the raw FLAC (never changed), where it sits, how it was made, and its edits. */
export interface TakeDoc {
  readonly v: 1;
  readonly session: string;
  readonly track: string;
  readonly file: MediaRef;
  readonly sampleRate: number;
  readonly samples: number;
  readonly bits: 16 | 24;
  /** Session time (s) of the take's first sample, latency already compensated. */
  readonly at: number;
  /** Latency taken off when placing it, ms; drift corrected (ppm). */
  readonly latencyMs: number;
  readonly driftPpm: number;
  readonly device: DeviceProfile;
  readonly peakDb: number;
  readonly clipped: boolean;
  readonly recordedAt: string;
  /** The analysis cache (`store/analysisCache.ts`): a gzip file in this studio, of algorithm version `analysisV`. */
  readonly analysis?: { readonly file: MediaRef; readonly v: number };
  readonly edits: EditList;
  /** Finished renders (the cache, sealed): key = `renderKey(edits, tier)` (`store/renders.ts`), newest first; at most a few kept. */
  readonly renders?: readonly { readonly key: string; readonly file: MediaRef; readonly at: string }[];
  /** Suggestions accepted or rejected (ids of the analysis version above). */
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
  /** The bleed check after recording: correlation with what was played (0..1). */
  readonly bleed?: { readonly correlation: number; readonly removed: boolean };
  /** For a double: aligned to its guide (the warp itself is `edits.warp`). */
  readonly aligned?: boolean;
  readonly note?: string;
}

/** The mix of a session: per-track chains and the bus. */
export interface MixDoc {
  readonly v: 1;
  readonly session: string;
  readonly tracks: Readonly<Record<string, TrackChain>>;
  readonly bus: BusChain;
}

/** A singer's voice profile — learned from the takes, improves the suggestions. */
export interface VoiceDoc {
  readonly v: 1;
  readonly name: string;
  /** Lowest and highest sung pitch (cents) seen in kept takes. */
  readonly range?: readonly [number, number];
  readonly vibrato?: { readonly rate: number; readonly extent: number; readonly rateSpread: number; readonly extentSpread: number };
  /** Tendencies with their average size: `flatHighSustained`, `lateOnsets` … (keys under `cantoriumWords.tendency`). */
  readonly tendencies: readonly { readonly key: string; readonly size: number; readonly notes: number }[];
  /** Preferred macro strengths 0..1. */
  readonly strengths: { readonly center: number; readonly drift: number; readonly timing: number; readonly leveling: number };
  readonly takes: number;
}
