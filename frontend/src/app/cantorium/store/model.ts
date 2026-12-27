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
import type { Learned, PrefKey } from '../dsp/regie/types';

/** The entry kinds of a studio. */
export const SESSION = 'session';
export const TRACK = 'track';
export const TAKE = 'take';
export const MIX = 'mix';
export const VOICE = 'voice';
/** The saved undo/redo history of a take, one per take (`store/history.ts`). */
export const HISTORY = 'history';
/** 2026-12-26 — What the control room keeps about a track, one per track (`store/review.ts`). */
export const REVIEW = 'review';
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
/** Where a session's score came from and which version it is (`store/score.ts`). */
export interface ScoreSource {
  /** `import`: a MusicXML file brought into the session; `library`: a file of a Library `score` work (also reached from a Scriptorium entry). */
  readonly from: 'import' | 'library';
  /** The sealed MusicXML (or .mxl): in this studio, or — sheet music of a wider circle — where it stands there (`file.library`), without a copy. */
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
  /** 2026-12-27 — Versions of the score some takes were sung with, before the session got another one. */
  readonly earlier?: readonly ScoreSource[];
  readonly settings: SessionSettings;
  /** 2026-12-27 — Borders of places the singer corrected, once for all voices (`dsp/regie/places.ts`): quarters, set or taken away. */
  readonly borders?: readonly { readonly at: number; readonly on: boolean }[];
  /** Track ids in their order on screen. */
  readonly tracks: readonly string[];
  /** The 3 s of room tone recorded before the first take (noise profile and noise-floor warning). */
  readonly roomTone?: { readonly file: MediaRef; readonly noiseDb: number; readonly at: string };
  /** 2026-12-27 — The stretch of all finished voices, session s (`store/finished.ts`): they begin together and are equally long. */
  readonly span?: { readonly from: number; readonly to: number };
  /** Where its voices and mixes went. */
  readonly published?: readonly PublishedIn[];
}

/** THE SONG OF A SESSION IN ONE LIBRARY (`store/publish.ts`): a recording there, or — where a wider circle holds the recording — this circle's addition to it. */
export interface PublishedIn {
  readonly libraryId: string;
  readonly entryId: string;
  readonly at: string;
  /** The entry is an addition: the recording it adds to. */
  readonly of?: string;
  /** This session made the recording. */
  readonly made?: true;
  /** Track → its line there. Absent: published before voices had lines of their own. */
  readonly lines?: Readonly<Record<string, string>>;
  /** The line of the ready mix. */
  readonly mix?: string;
}

/** What a row or a take is sung as: the written voice, the singer's profile, and semitones from the written notes (`store/sung.ts`). */
export interface SungAs {
  readonly part?: { readonly partId: string; readonly voice: string };
  readonly voice?: string;
  readonly transpose?: number;
}

/** A FINISHED VOICE: the row as one file over the span of the song (`store/finished.ts`). */
export interface FinishedVoice {
  /** FLAC, 24-bit, mono, 48 kHz. */
  readonly file: MediaRef;
  readonly at: string;
  /** Its stretch, session s, and its length in samples. */
  readonly from: number;
  readonly to: number;
  readonly samples: number;
  /** What it was made of (`voicePrint`). */
  readonly print: string;
  readonly sung: SungAs;
  /** Everybody heard in it (a cut may bring in a take of somebody else); absent: only the singer of `sung`. */
  readonly singers?: readonly string[];
  /** Its loudness, LUFS. */
  readonly lufs?: number;
}

/** A track: a voice of the score, or an extra voice (a double, a harmony not in the score, the VP) — one written voice, one singer, one octave. */
export interface TrackDoc {
  readonly v: 1;
  readonly session: string;
  readonly name: string;
  readonly role: TrackRole;
  /** The score voice it sings (`ScoreVoice.partId` + `voice`). */
  readonly part?: { readonly partId: string; readonly voice: string };
  /** WHO SINGS: the singer's voice profile. */
  readonly voice?: string;
  /** WHERE: semitones from the written notes (−12: an octave lower; absent: as written). */
  readonly transpose?: number;
  /** For doubles and harmonies: the track (or take) it is aligned to. */
  readonly guide?: { readonly track: string; readonly take?: string; readonly tightness: number; readonly endings: boolean; readonly consonants: boolean };
  /** Take lanes in order; the comp picks segments from them. */
  readonly takes: readonly string[];
  readonly comp?: Comp;
  /** Without a comp: the take that plays. */
  readonly active?: string;
  readonly finished?: FinishedVoice;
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
  readonly analysis?: { readonly file: MediaRef; readonly v: number; /** Octaves the whole take lies from what was chosen. */ readonly octave?: number };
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
  /** WHAT IT WAS SUNG AS: taken over from its row when it was recorded, and its own from then on (absent: an older take — as its row says). */
  readonly sung?: SungAs;
  /** SHA-256 of the version of the score it was sung with, when the session has another one now (`SessionDoc.earlier`). */
  readonly score?: string;
}

/** The mix of a session: per-track chains and the bus. */
export interface MixDoc {
  readonly v: 1;
  readonly session: string;
  /** Track, or a finished voice of the base (`voices`) → its chain. */
  readonly tracks: Readonly<Record<string, TrackChain>>;
  readonly bus: BusChain;
  /** 2026-12-27 — Finished voices of the base in this mix: they stay where they are, the mix only points at them. */
  readonly voices?: Readonly<Record<string, MixVoice>>;
}

/** A FINISHED VOICE OF THE BASE in a mix (key `base:<its line>`): the file it was mixed with. A newer one is offered, never taken by itself. */
export interface MixVoice {
  readonly file: MediaRef;
  /** The written voice, for the time it is gone. */
  readonly name: string;
  /** Session time of the file's first sample. */
  readonly at: number;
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
  /** A child's voice: outside the area it never has a name. */
  readonly child?: boolean;
  /** 2026-12-27 — May this voice lie in a public area, and under which name (asked once per singer; no answer: it stays inside). */
  readonly consent?: { readonly yes: boolean; readonly name: 'full' | 'first' | 'none'; readonly at: string };
  /** The studio's own singer: learns for every track that names no profile (`store/review.ts` `learningVoice`). */
  readonly singer?: boolean;
  /** 2026-12-26 — What the control room learned from the singer's answers. */
  readonly learned?: Learned;
}

/* -- The control room's document of a track ---------------------------------------------------------------------------------- */

/** What the singer heard at a mark. */
export const CHIPS = ['high', 'low', 'early', 'late', 'tone', 'word', 'noise', 'artefact', 'loud', 'soft'] as const;
export type Chip = (typeof CHIPS)[number];

/** A press of the listening pass: when, the phrase, and the note it was about. */
export interface ReviewMark {
  readonly kind: 'wrong' | 'beautiful';
  /** Session time heard at the press. */
  readonly at: number;
  readonly made: string;
  /** The phrase, session s. */
  readonly from: number;
  readonly to: number;
  readonly take?: string;
  readonly note?: string;
  readonly chips?: readonly Chip[];
  /** `fixed`: a remedy was taken · `left`: stays as it is · `again`: on the retake list. */
  readonly state: 'open' | 'fixed' | 'left' | 'again';
}

/** One of the two versions of a question: a take, its corrections (0: as sung … 1: as proposed; absent: as it is), another cut. */
export interface VersionRef {
  readonly take: string;
  readonly strength?: number;
  readonly cut?: number;
}

export type QuestionKind = 'take' | 'edit' | 'strength' | 'cut';

/** An answer: the place, the two versions, how they differ (1 − 2), the choice and what else was heard. */
export interface ReviewAnswer {
  readonly from: number;
  readonly to: number;
  readonly kind: QuestionKind;
  readonly a: VersionRef;
  readonly b: VersionRef;
  readonly diff: Readonly<Record<PrefKey, number>>;
  readonly choice: 'a' | 'b' | 'same' | 'neither';
  readonly context: 'alone' | 'choir';
  readonly made: string;
}

/** A phrase no automatic step touches: chosen by the singer, or kept because it is beautiful. */
export interface ReviewLock {
  readonly from: number;
  readonly to: number;
  readonly by: 'chosen' | 'kept';
  readonly made: string;
}

/** A place to sing again: what and how (words under `cantoriumRegie.retake.reason`). */
export interface ReviewRetake {
  readonly from: number;
  readonly to: number;
  /** `me`: asked for by the singer; `analysis`: weak in every take. */
  readonly by: 'me' | 'analysis';
  readonly state: 'open' | 'done' | 'dropped';
  readonly reason: { readonly key: string; readonly note?: number; readonly values?: Readonly<Record<string, number>> };
  readonly rounds: number;
  readonly made: string;
}

export interface ReviewLists {
  readonly marks: Readonly<Record<string, ReviewMark>>;
  readonly answers: Readonly<Record<string, ReviewAnswer>>;
  readonly locks: Readonly<Record<string, ReviewLock>>;
  readonly retakes: Readonly<Record<string, ReviewRetake>>;
}

/** What a step of the control room changed, as it was before (null: it was not there), and a print of what the step left behind. */
export interface ReviewStep {
  readonly id: string;
  readonly label: string;
  readonly made: string;
  readonly lists?: { readonly [K in keyof ReviewLists]?: Readonly<Record<string, ReviewLists[K][string] | null>> };
  readonly comp?: { readonly was: Comp | null; readonly applied: readonly CompSegment[] | null; readonly left: string };
  /** Per take: its edits before, a print of those the step left; and where it sat before and after a move. */
  readonly takes?: Readonly<Record<string, { readonly was?: EditList; readonly left?: string; readonly at?: readonly [number, number] }>>;
  readonly learned?: readonly string[];
  readonly skipped?: readonly string[];
  readonly heard?: string | null;
  readonly known?: readonly string[] | null;
}

export type PhraseState = 'good' | 'mine' | 'question' | 'again' | 'missing';

/** Where the voice stands, kept for the assistant (`links/aiBrief.ts`), which has no analyses to work it out from. */
export interface ReviewSummary {
  readonly at: string;
  readonly phrases: readonly { readonly from: number; readonly to: number; readonly words: string; readonly state: PhraseState; readonly take: number | null; readonly score: number | null }[];
  readonly questions: readonly { readonly from: number; readonly kind: QuestionKind; readonly a: number; readonly b: number }[];
  readonly minutes: number;
}

export interface ReviewDoc extends ReviewLists {
  readonly v: 1;
  readonly session: string;
  readonly track: string;
  /** The comp as the control room last wrote it: a phrase that plays something else now was chosen by hand in the editor. */
  readonly applied?: readonly CompSegment[];
  /** Questions the Cantorium was told to decide itself. */
  readonly skipped?: readonly string[];
  /** When the voice was last listened through. */
  readonly heard?: string;
  /** The takes that were there when the voice was last put together (a take recorded since is not judged yet). */
  readonly known?: readonly string[];
  /** The singer's own pace: mean seconds per question, mark and retake, and from how many. */
  readonly pace?: Readonly<Partial<Record<'question' | 'mark' | 'retake', { readonly s: number; readonly n: number }>>>;
  readonly undo: readonly ReviewStep[];
  readonly summary?: ReviewSummary;
}
