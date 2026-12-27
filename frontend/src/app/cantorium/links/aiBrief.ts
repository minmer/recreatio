/**
 * 2026-12-25 — THE CANTORIUM FOR AN AI (order §7.3 "MCP"; documentation/MCP.md "Cantorium"): a compact summary of a studio's
 * sessions that an assistant reads through the AI link (`aiAccess/aiAccess.ts` builds it into the studio's sealed snapshot as
 * `studio`; the service reads it with `get_cantorium_sessions`, `backend/Api/Library/AiMcp.Studio.cs`). So it can coach: "bar 23,
 * „to był on” in the bass is 25 ct flat and late".
 *
 * Per session: title, work and number, the score (name, version, its Library link as ids), A4, mode. Per track: name, role, the score
 * voice, the tendencies of the singer's profile (never a person's name), how many takes and which count (the active take, or the comp's takes with the bars they cover). Per
 * note — only notes with something to say: an open suggestion, a correction, a decision, a deviation at or above the track's
 * "leave" thresholds, a low-confidence alignment, a written note not sung — its bar and beat, syllable and the words ending with
 * it, the written (sounding) pitch, the sung deviation in cents (center minus target; negative = flat) and of its onset and end
 * in ms (positive = late), what the edit list corrects and by how much, what remains after it, and the open suggestions (kind,
 * strength, size, confidence, reason key in English). Totals per track, a short list of what is still open, and limits (sessions,
 * notes per track) that say when they cut. A track worked on in the control room has `regie` (`aiRegie.ts`). Numbers are rounded (cents and ms to integers).
 *
 * Never audio, never sealed bytes, never names of other areas (a score's Library work is named by ids; the service resolves it only
 * inside the same access). Pure: the loading lives in `aiStudio.ts`; works in Node for `scripts/cantorium/aibrief.mjs`.
 */

import type { Score, TimedNote } from '../../music/score/score';
import { beatOf, quartersAt, voicesOf } from '../../music/score/tempo';
import { targetsOf } from '../analysis/inputs';
import { rowsOfVoice, sameSung, sungAs, sungOf } from '../store/sung';
import {
  SOLO_THRESHOLDS, STACK_THRESHOLDS,
  type DetectedKey, type EditList, type NoteEdit, type NoteMeasure, type SuggestionKind, type Suggestion, type TakeAnalysis, type Thresholds, type TrackRole, type VpKind
} from '../dsp/types';
import type { Doc, StudioIndex } from '../store/docs';
import type { SessionDoc, TakeDoc, TrackDoc } from '../store/model';
import { regieBrief, type RegieBrief } from './aiRegie';

/** The version of this brief's shape (the service reads `v`). */
const BRIEF_VERSION = 1;

/* -- What is kept of an analysis ------------------------------------------------------------------------------------------------ */

/** A sung note as the brief needs it (no curves): the alignment's note with its shape's center. */
interface DigestNote {
  readonly id: string;
  readonly target: number | null;
  readonly pre: number;
  readonly start: number;
  readonly end: number;
  readonly syllable?: string;
  readonly review?: boolean;
  readonly hit?: VpKind;
  readonly center?: number;
}

/** What the brief reads of one take's analysis — small enough to keep in memory for every take of a studio. */
export interface TakeDigest {
  readonly v: number;
  readonly method: 'hmm' | 'dtw' | 'free';
  readonly notes: readonly DigestNote[];
  readonly missing: readonly number[];
  readonly measures: readonly NoteMeasure[];
  readonly suggestions: readonly Suggestion[];
  readonly key: DetectedKey | null;
}

/** The digest of an analysis: the pitch track, the features and the curves stay behind. */
export function digestOf(a: TakeAnalysis): TakeDigest {
  const center = new Map(a.shapes.map((s) => [s.id, s.center]));
  return {
    v: a.v, method: a.align.method, missing: [...a.align.missing], measures: a.measures, suggestions: a.suggestions, key: a.key,
    notes: a.align.notes.map((n) => {
      const c = center.get(n.id);
      return {
        id: n.id, target: n.target, pre: n.pre, start: n.start, end: n.end,
        ...(n.syllable === undefined ? {} : { syllable: n.syllable }), ...(n.review === true ? { review: true } : {}),
        ...(n.hit === undefined ? {} : { hit: n.hit }), ...(c === undefined || !Number.isFinite(c) ? {} : { center: c })
      };
    })
  };
}

/** Why a take that counts has no analysis in the brief (the Cantorium recomputes it when the session is opened). */
export type NoAnalysis = 'missing' | 'version' | 'unreadable';

/* -- The brief ---------------------------------------------------------------------------------------------------------------- */

interface OpenBrief {
  readonly kind: SuggestionKind;
  readonly strength: 'mild' | 'clear';
  /** |cents|, |ms| or dB — what decided it. */
  readonly size: number;
  readonly conf: number;
  /** The reason as a key word (`pitchFlat`, `onsetLate`, `driftSag` …) and its values. */
  readonly why: string;
  readonly values?: Readonly<Record<string, number | string>>;
}

interface FixBrief {
  readonly ct?: number;
  readonly ms?: number;
  readonly endMs?: number;
  readonly db?: number;
  readonly drift?: number;
  readonly vibRate?: number;
  readonly vibDepth?: number;
  readonly retuneMs?: number;
  readonly glideTime?: number;
  readonly glideDepth?: number;
  readonly formant?: number;
  readonly tier?: string;
  readonly byHand?: true;
}

interface NoteBrief {
  /** The sung note's id in its take (`t<index>` of the score voice, `f<n>` free, `h<n>` a VP hit). */
  readonly id: string;
  /** The lane number (1-based) of its take — only when several takes count. */
  readonly take?: number;
  /** Session time, seconds. */
  readonly at: number;
  readonly bar?: string;
  /** The written note, where the row is sung in another octave than `pitch`. */
  readonly written?: string;
  readonly beat?: number;
  readonly syl?: string;
  readonly words?: string;
  readonly pitch?: string;
  readonly hit?: VpKind;
  readonly ct?: number;
  readonly ms?: number;
  readonly endMs?: number;
  readonly missing?: true;
  readonly review?: true;
  readonly fix?: FixBrief;
  readonly after?: { readonly ct?: number; readonly ms?: number; readonly endMs?: number };
  readonly open?: readonly OpenBrief[];
  readonly accepted?: readonly SuggestionKind[];
  readonly rejected?: readonly SuggestionKind[];
}

interface Spread { readonly n: number; readonly meanAbs: number; readonly median: number; readonly worst: number }

interface TrackBrief {
  readonly id: string;
  readonly name: string;
  readonly role: TrackRole;
  readonly voice?: string;
  /** The tendencies of the track's voice profile (`flatHighSustained`, `lateOnsets` …) — never the singer's name. */
  readonly singer?: { readonly tendencies: readonly { readonly key: string; readonly size: number }[] };
  readonly guide?: string;
  readonly hard?: true;
  readonly takes: number;
  /** How the row is sung: semitones from the written notes (absent: as written), and which singer of the voice (1, 2 …; never a name). */
  readonly transpose?: number;
  readonly singerNo?: number;
  /** `sungElsewhere`: this take was sung as something else than the row (its semitones); it is not compared with the others. */
  readonly counts: readonly { readonly sungElsewhere?: number; readonly lane: number; readonly take: string; readonly recorded: string; readonly from?: string; readonly to?: string; readonly analysis: 'ok' | NoAnalysis }[];
  readonly key?: string;
  /** The "leave" thresholds of this track: deviations below them are not worth a correction. */
  readonly limits: { readonly ct: number; readonly ms: number };
  readonly stats: {
    readonly notes: number;
    readonly missing: number;
    readonly pitch?: Spread & { readonly flat: number; readonly sharp: number };
    readonly onset?: Spread & { readonly late: number; readonly early: number };
    readonly after?: { readonly ct?: number; readonly ms?: number };
  };
  readonly corrected: {
    readonly notes: number;
    readonly pitch?: { readonly notes: number; readonly meanAbs: number };
    readonly timing?: { readonly notes: number; readonly meanAbs: number };
    readonly level?: number;
    readonly drift?: number;
    readonly vibrato?: number;
    readonly formant?: number;
    readonly byHand?: number;
    readonly regions?: number;
    readonly track?: { readonly db?: number; readonly formant?: number; readonly tier?: string };
    readonly aligned?: true;
    readonly splits?: number;
    readonly merges?: number;
  };
  readonly decided: { readonly accepted: number; readonly rejected: number };
  readonly open: { readonly total: number; readonly clear: number; readonly byKind: Readonly<Partial<Record<SuggestionKind, number>>> };
  /** What is still open, the clearest and largest first. */
  readonly todo: readonly { readonly note: string; readonly bar?: string; readonly beat?: number; readonly syl?: string; readonly kind: SuggestionKind; readonly strength: 'mild' | 'clear'; readonly size: number }[];
  /** The control room: the state per phrase, open questions, marks, places to sing again, what was decided (`aiRegie.ts`). */
  readonly regie?: RegieBrief;
  readonly notes: readonly NoteBrief[];
  /** Open suggestions that belong to no note (noise floor, a region between notes). */
  readonly other?: readonly (OpenBrief & { readonly at: number; readonly bar?: string })[];
  /** Notes with something to say that the limit left out. */
  readonly cut?: number;
}

interface SessionBrief {
  readonly id: string;
  readonly title: string;
  readonly work?: string;
  readonly number?: string;
  readonly mode: 'score' | 'free';
  readonly a4: number;
  readonly stacked: boolean;
  readonly pureIntervals?: true;
  readonly updatedAt: string;
  readonly score?: {
    readonly file: string;
    readonly title?: string;
    readonly from: 'import' | 'library';
    readonly version?: string;
    readonly sha?: string;
    readonly library?: { readonly libraryId: string; readonly entryId: string };
    readonly scriptorium?: { readonly libraryId: string; readonly entryId: string };
    readonly measures?: number;
    readonly voices?: readonly string[];
    readonly unreadable?: true;
  };
  readonly published?: number;
  readonly totals: { readonly tracks: number; readonly takes: number; readonly notes: number; readonly listed: number; readonly open: number; readonly corrected: number; readonly accepted: number; readonly rejected: number };
  readonly tracks: readonly TrackBrief[];
}

export interface StudioBrief {
  readonly v: typeof BRIEF_VERSION;
  /** The analysis version the takes were read with. */
  readonly analysis: number;
  readonly sessions: readonly SessionBrief[];
  readonly total: number;
  /** Sessions the limit left out (the oldest). */
  readonly cut?: number;
}

/* -- Which sessions and takes ------------------------------------------------------------------------------------------------- */

export interface BriefOptions {
  /** At most so many sessions, the most recently changed first (default 30). */
  readonly sessions?: number;
  /** At most so many listed notes per track (default 120); the clearest problems stay. */
  readonly notesPerTrack?: number;
  /** At most so many items in a track's `todo` (default 8). */
  readonly todo?: number;
}

const LIMITS = { sessions: 30, notesPerTrack: 120, todo: 8 } as const;

interface CountingTake {
  readonly take: Doc<TakeDoc>;
  readonly lane: number;
  /** A comp segment's span, session seconds. */
  readonly from?: number;
  readonly to?: number;
}

interface PlannedTrack {
  readonly track: Doc<TrackDoc>;
  readonly lanes: readonly Doc<TakeDoc>[];
  readonly counting: readonly CountingTake[];
}

interface BriefPlan {
  readonly index: StudioIndex;
  readonly options: BriefOptions;
  readonly sessions: readonly { readonly session: Doc<SessionDoc>; readonly updatedAt: string; readonly tracks: readonly PlannedTrack[] }[];
  readonly total: number;
  /** Every take that counts — the loader opens their analyses. */
  readonly takes: readonly Doc<TakeDoc>[];
}

/** The takes of a track that count: the comp's segments in order, or the active take (else the newest lane). */
function countingOf(track: Doc<TrackDoc>, lanes: readonly Doc<TakeDoc>[]): CountingTake[] {
  const laneOf = (id: string) => lanes.findIndex((t) => t.id === id);
  const segments = track.doc.comp?.segments ?? [];
  if (segments.length > 0) {
    return segments.flatMap((s) => { const i = laneOf(s.take); return i < 0 ? [] : [{ take: lanes[i]!, lane: i + 1, from: s.from, to: s.to }]; });
  }
  const active = track.doc.active === undefined ? -1 : laneOf(track.doc.active);
  const i = active >= 0 ? active : lanes.length - 1;
  return i < 0 ? [] : [{ take: lanes[i]!, lane: i + 1 }];
}

/** What the brief covers: the most recently changed sessions (a take counts as a change), their tracks and the takes that count. */
export function briefPlan(index: StudioIndex, options: BriefOptions = {}): BriefPlan {
  const all = [...index.sessions.values()].map((session) => {
    const tracks = (index.tracksOf.get(session.id) ?? []).map((track) => {
      const lanes = index.takesOf.get(track.id) ?? [];
      return { track, lanes, counting: countingOf(track, lanes) };
    });
    const stamps = [session.entry.updatedAt, ...tracks.flatMap((t) => [t.track.entry.updatedAt, ...t.lanes.map((l) => l.entry.updatedAt)])];
    return { session, updatedAt: stamps.reduce((a, b) => (a > b ? a : b)), tracks };
  }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  const sessions = all.slice(0, Math.max(1, options.sessions ?? LIMITS.sessions));
  const takes = new Map<string, Doc<TakeDoc>>();
  for (const s of sessions) for (const t of s.tracks) for (const c of t.counting) takes.set(c.take.id, c.take);
  return { index, options, sessions, total: all.length, takes: [...takes.values()] };
}

/** What the loader found: per take its digest (or why none), per session its parsed score (`'unreadable'`: it could not be read). */
interface BriefLoaded {
  readonly analysis: number;
  readonly takes: ReadonlyMap<string, TakeDigest | NoAnalysis>;
  readonly scores: ReadonlyMap<string, Score | 'unreadable'>;
}

/* -- Small helpers -------------------------------------------------------------------------------------------------------------- */

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** A MIDI number as a pitch name with its octave (60 = C4), spelled with flats in a flat key. */
function pitchName(midi: number, flats: boolean): string {
  const m = Math.round(midi);
  return `${(flats ? FLATS : SHARPS)[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

const keyName = (k: DetectedKey): string => `${SHARPS[((k.tonic % 12) + 12) % 12]} ${k.mode}`;

const int = (x: number): number => (Object.is(Math.round(x), -0) ? 0 : Math.round(x));
const dec = (x: number, places: number): number => { const f = 10 ** places; const y = Math.round(x * f) / f; return Object.is(y, -0) ? 0 : y; };
const finite = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x);
const date = (iso: string): string => iso.slice(0, 10);

/** The kinds whose size is in dB (one decimal); the others are cents or ms (integers). */
const DB_KINDS: ReadonlySet<SuggestionKind> = new Set(['level', 'clip', 'plosive', 'sibilance', 'breath', 'noise']);
/** The kinds whose size is in cents; the rest (timing, missing, extra, syllable) in ms. */
const CT_KINDS: ReadonlySet<SuggestionKind> = new Set(['pitch', 'drift', 'release', 'interval']);
/** Sizes in different units are compared through the track's thresholds (ct, ms); a dB size in steps of this many dB. */
const DB_STEP = 3;

const STACKED: readonly TrackRole[] = ['harmony', 'bass', 'double'];
/** The thresholds a track's takes were judged with (as the analysis does: stacked voices stricter when the session stacks). */
const thresholdsFor = (session: SessionDoc, role: TrackRole): Thresholds => (session.settings.stacked && STACKED.includes(role) ? STACK_THRESHOLDS : SOLO_THRESHOLDS);

function spread(values: readonly number[]): Spread | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const worst = values.reduce((w, x) => (Math.abs(x) > Math.abs(w) ? x : w), 0);
  return { n: values.length, meanAbs: dec(values.reduce((s, x) => s + Math.abs(x), 0) / values.length, 1), median: int(median), worst: int(worst) };
}

/** The bar label and beat of a session time (for comp spans and notes without a written note). */
function barAt(score: Score | null, seconds: number): { readonly bar: string; readonly beat: number } | null {
  if (score === null || score.measures.length === 0) return null;
  const b = beatOf(score, quartersAt(score, Math.max(0, seconds)));
  return { bar: b.label, beat: dec(b.beat, 2) };
}

/**
 * THE WORDS OF A VOICE: per written note, the word it belongs to (syllables joined by their `syllabic`), a melisma note the word
 * it holds; `words(i)` gives up to three words ending with note i's word, within its phrase (no rest of 0.3 s or more between).
 */
function lyricWords(targets: readonly TimedNote[]): { readonly words: (i: number) => string | undefined } {
  const wordOf = new Int32Array(targets.length).fill(-1);
  const words: { text: string; start: number; end: number }[] = [];
  let open = -1;
  targets.forEach((t, i) => {
    const text = t.lyric?.trim();
    if (text === undefined || text === '') { if (words.length > 0) { wordOf[i] = words.length - 1; words[words.length - 1]!.end = t.end; } return; }
    if (t.syllabic === 'middle' || t.syllabic === 'end') {
      if (open < 0) { words.push({ text, start: t.start, end: t.end }); open = words.length - 1; }
      else { words[open]!.text += text; words[open]!.end = t.end; }
      wordOf[i] = open;
      if (t.syllabic === 'end') open = -1;
      return;
    }
    words.push({ text, start: t.start, end: t.end });
    wordOf[i] = words.length - 1;
    open = t.syllabic === 'begin' ? words.length - 1 : -1;
  });
  return {
    words: (i) => {
      const w = wordOf[i] ?? -1;
      if (w < 0) return undefined;
      let first = w;
      while (first > 0 && w - first < 2 && words[first]!.start - words[first - 1]!.end < 0.3) first -= 1;
      return words.slice(first, w + 1).map((x) => x.text).join(' ');
    }
  };
}

/** A note's correction as the brief says it — `null` when the edit changes nothing. */
function fixOf(edit: NoteEdit | undefined): FixBrief | null {
  if (edit === undefined) return null;
  const f: { -readonly [K in keyof FixBrief]: FixBrief[K] } = {};
  if (finite(edit.centerOffsetCents) && edit.centerOffsetCents !== 0) f.ct = int(edit.centerOffsetCents);
  if (finite(edit.onsetShiftMs) && edit.onsetShiftMs !== 0) f.ms = int(edit.onsetShiftMs);
  if (finite(edit.endShiftMs) && edit.endShiftMs !== 0) f.endMs = int(edit.endShiftMs);
  if (finite(edit.gainDb) && edit.gainDb !== 0) f.db = dec(edit.gainDb, 1);
  if (finite(edit.driftScale) && edit.driftScale !== 1) f.drift = dec(edit.driftScale, 2);
  if (finite(edit.vibratoRateScale) && edit.vibratoRateScale !== 1) f.vibRate = dec(edit.vibratoRateScale, 2);
  if (finite(edit.vibratoDepthScale) && edit.vibratoDepthScale !== 1) f.vibDepth = dec(edit.vibratoDepthScale, 2);
  if (finite(edit.transition?.retuneMs)) f.retuneMs = int(edit.transition.retuneMs);
  if (finite(edit.transition?.timeScale) && edit.transition.timeScale !== 1) f.glideTime = dec(edit.transition.timeScale, 2);
  if (finite(edit.transition?.depthScale) && edit.transition.depthScale !== 1) f.glideDepth = dec(edit.transition.depthScale, 2);
  if (finite(edit.formantSemitones) && edit.formantSemitones !== 0) f.formant = dec(edit.formantSemitones, 1);
  if (edit.tier !== undefined) f.tier = edit.tier;
  const changes = Object.keys(f).length;
  if (edit.byHand === true && changes > 0) f.byHand = true;
  return changes === 0 ? null : f;
}

/** Whether the edit list already does by hand what a suggestion proposes (then it is not open, even undecided). */
function handled(s: Suggestion, edit: NoteEdit | undefined, regions: ReadonlySet<string>): boolean {
  if (s.region !== undefined && regions.has(s.region.id)) return true;
  if (edit === undefined) return false;
  switch (s.kind) {
    case 'pitch': return edit.centerOffsetCents !== undefined;
    case 'drift': return edit.driftScale !== undefined;
    case 'timing': return s.id.endsWith(':end') ? edit.endShiftMs !== undefined : edit.onsetShiftMs !== undefined;
    case 'vp-timing': return edit.onsetShiftMs !== undefined;
    case 'level': return edit.gainDb !== undefined;
    default: return false;
  }
}

const openOf = (s: Suggestion): OpenBrief => ({
  kind: s.kind, strength: s.strength, size: DB_KINDS.has(s.kind) ? dec(s.size, 1) : int(s.size), conf: dec(s.confidence, 2), why: s.reason.key,
  ...(Object.keys(s.reason.values).length === 0 ? {} : { values: Object.fromEntries(Object.entries(s.reason.values).filter(([k]) => !k.startsWith('$'))) })
});

/* -- One track ---------------------------------------------------------------------------------------------------------------- */

interface Building {
  readonly note: NoteBrief;
  /** How much it needs saying (for the limit): open clear 3, open mild 2, corrected or decided 1, a deviation only 0. */
  readonly weight: number;
  readonly size: number;
}

function trackBrief(plan: BriefPlan, loaded: BriefLoaded, session: Doc<SessionDoc>, planned: PlannedTrack, score: Score | null): TrackBrief {
  const { track, lanes, counting } = planned;
  const index = plan.index;
  const limits = thresholdsFor(session.doc, track.doc.role);
  /* How large a size is against the track's thresholds — so 25 ct and 40 ms can be ordered. */
  const rel = (o: OpenBrief): number => o.size / (DB_KINDS.has(o.kind) ? DB_STEP : CT_KINDS.has(o.kind) ? limits.pitchLeave : limits.timeLeave);
  const row = sungAs(track.doc), targets = targetsOf(score, row);
  const byIndex = new Map(targets.map((t) => [t.index, t]));
  const lyric = lyricWords(targets);
  const measureLabel = new Map((score?.measures ?? []).map((m) => [m.index, m.label]));
  const flatsAt = (q: number): boolean => {
    let fifths = 0;
    for (const k of score?.keys ?? []) if (k.at <= q + 1e-9) fifths = k.fifths;
    return fifths < 0;
  };
  const several = counting.length > 1;

  const built: Building[] = [];
  const other: (OpenBrief & { at: number; bar?: string })[] = [];
  const pitches: number[] = [], onsets: number[] = [], afterCt: number[] = [], afterMs: number[] = [];
  const fixedCt: number[] = [], fixedMs: number[] = [];
  const corrected = { notes: 0, level: 0, drift: 0, vibrato: 0, formant: 0, byHand: 0 };
  let sung = 0, missingCount = 0, accepted = 0, rejected = 0, regions = 0, splits = 0, merges = 0;
  let aligned = false;
  let trackFix: { db?: number; formant?: number; tier?: string } = {};
  const openKinds: Partial<Record<SuggestionKind, number>> = {};
  let openTotal = 0, openClear = 0;
  let key: string | undefined;
  const counts: { sungElsewhere?: number; lane: number; take: string; recorded: string; from?: string; to?: string; analysis: 'ok' | NoAnalysis }[] = [];

  /* Where a written note stands: its bar, beat, syllable, words and pitch. */
  const written = (target: number | null): Partial<NoteBrief> => {
    const t = target === null ? undefined : byIndex.get(target);
    if (t === undefined) return {};
    const words = lyric.words(t.index);
    return {
      bar: measureLabel.get(t.measure) ?? String(t.measure), beat: dec(t.beat, 2),
      ...(t.lyric === undefined || t.lyric.trim() === '' ? {} : { syl: t.lyric.trim() }), ...(words === undefined ? {} : { words }),
      ...(t.unpitched === true || !Number.isFinite(t.midi) ? {} : { pitch: pitchName(t.midi, flatsAt(t.startQ)), ...((row.transpose ?? 0) === 0 ? {} : { written: pitchName(t.midi - row.transpose!, flatsAt(t.startQ)) }) })
    };
  };

  for (const c of counting) {
    const take = c.take.doc;
    const span = c.from === undefined ? {} : { from: barAt(score, c.from)?.bar ?? `${dec(c.from, 1)} s`, to: barAt(score, c.to ?? c.from)?.bar ?? `${dec(c.to ?? c.from, 1)} s` };
    const digest = loaded.takes.get(c.take.id) ?? 'missing';
    const as = sungOf(take, track.doc);
    counts.push({ ...(sameSung(as, row) ? {} : { sungElsewhere: as.transpose ?? 0 }), lane: c.lane, take: c.take.id, recorded: date(take.recordedAt), ...span, analysis: typeof digest === 'string' ? digest : 'ok' });
    /* Track-wide parts of the edit list (the first counting take's, for the track settings). */
    const edits: EditList = take.edits;
    regions += edits.regions.length;
    splits += edits.splits?.length ?? 0;
    merges += edits.merges?.length ?? 0;
    if (edits.warp !== undefined || take.aligned === true) aligned = true;
    if (edits.track !== undefined && Object.keys(trackFix).length === 0) {
      trackFix = {
        ...(finite(edits.track.gainDb) && edits.track.gainDb !== 0 ? { db: dec(edits.track.gainDb, 1) } : {}),
        ...(finite(edits.track.formantSemitones) && edits.track.formantSemitones !== 0 ? { formant: dec(edits.track.formantSemitones, 1) } : {}),
        ...(edits.track.tier === undefined ? {} : { tier: edits.track.tier })
      };
    }
    if (typeof digest === 'string') continue;
    if (digest.method === 'free' && digest.key !== null) key = keyName(digest.key);

    const inSpan = (localTime: number): boolean => c.from === undefined || (take.at + localTime >= c.from && take.at + localTime < (c.to ?? Infinity));
    const acceptedIds = new Set(take.accepted);
    const rejectedIds = new Set(take.rejected);
    const regionIds = new Set(edits.regions.map((r) => r.id));
    const measureOf = new Map(digest.measures.map((m) => [m.id, m]));
    const notes = digest.notes.filter((n) => inSpan(n.start));
    const noteIds = new Set(notes.map((n) => n.id));
    const byNote = new Map<string, Suggestion[]>();
    for (const s of digest.suggestions) {
      const at = s.note ?? (s.kind === 'missing' ? s.id.slice('missing:'.length) : notes.find((n) => s.at >= n.pre - 0.01 && s.at <= n.end + 0.01)?.id ?? null);
      if (at === null) {
        if (!inSpan(s.at) || acceptedIds.has(s.id) || rejectedIds.has(s.id) || handled(s, undefined, regionIds)) continue;
        const where = score === null ? null : barAt(score, take.at + s.at);
        other.push({ ...openOf(s), at: dec(take.at + s.at, 2), ...(where === null ? {} : { bar: where.bar }) });
        openTotal += 1; if (s.strength === 'clear') openClear += 1; openKinds[s.kind] = (openKinds[s.kind] ?? 0) + 1;
        continue;
      }
      const list = byNote.get(at);
      if (list === undefined) byNote.set(at, [s]); else list.push(s);
    }

    const finish = (base: NoteBrief, edit: NoteEdit | undefined, own: readonly Suggestion[]): void => {
      const open: OpenBrief[] = [];
      const yes: SuggestionKind[] = [], no: SuggestionKind[] = [];
      for (const s of own) {
        if (acceptedIds.has(s.id)) { yes.push(s.kind); accepted += 1; }
        else if (rejectedIds.has(s.id)) { no.push(s.kind); rejected += 1; }
        else if (!handled(s, edit, regionIds)) open.push(openOf(s));
      }
      open.sort((a, b) => Number(b.strength === 'clear') - Number(a.strength === 'clear') || rel(b) - rel(a));
      const fix = fixOf(edit);
      if (fix !== null) {
        corrected.notes += 1;
        if (fix.ct !== undefined) fixedCt.push(fix.ct);
        if (fix.ms !== undefined) fixedMs.push(fix.ms);
        if (fix.db !== undefined) corrected.level += 1;
        if (fix.drift !== undefined) corrected.drift += 1;
        if (fix.vibRate !== undefined || fix.vibDepth !== undefined) corrected.vibrato += 1;
        if (fix.formant !== undefined) corrected.formant += 1;
        if (fix.byHand === true) corrected.byHand += 1;
      }
      for (const o of open) { openTotal += 1; if (o.strength === 'clear') openClear += 1; openKinds[o.kind] = (openKinds[o.kind] ?? 0) + 1; }
      const after = fix === null ? null : {
        ...(base.ct !== undefined && fix.ct !== undefined ? { ct: int(base.ct + fix.ct) } : {}),
        ...(base.ms !== undefined && fix.ms !== undefined ? { ms: int(base.ms + fix.ms) } : {}),
        ...(base.endMs !== undefined && fix.endMs !== undefined ? { endMs: int(base.endMs + fix.endMs) } : {})
      };
      if (base.ct !== undefined) afterCt.push(after?.ct ?? base.ct);
      if (base.ms !== undefined) afterMs.push(after?.ms ?? base.ms);
      const deviates = (base.ct !== undefined && Math.abs(base.ct) >= limits.pitchLeave) || (base.ms !== undefined && Math.abs(base.ms) >= limits.timeLeave);
      const says = open.length > 0 || fix !== null || yes.length > 0 || no.length > 0 || deviates || base.review === true || base.missing === true;
      if (!says) return;
      const note: NoteBrief = {
        ...base,
        ...(fix === null ? {} : { fix }), ...(after === null || Object.keys(after).length === 0 ? {} : { after }),
        ...(open.length === 0 ? {} : { open }), ...(yes.length === 0 ? {} : { accepted: yes }), ...(no.length === 0 ? {} : { rejected: no })
      };
      const weight = open.some((o) => o.strength === 'clear') ? 3 : open.length > 0 ? 2 : fix !== null || yes.length > 0 || no.length > 0 || base.missing === true ? 1 : 0;
      built.push({ note, weight, size: Math.max(0, ...open.map(rel), Math.abs(base.ct ?? 0) / limits.pitchLeave, Math.abs(base.ms ?? 0) / limits.timeLeave) });
    };

    for (const n of notes) {
      sung += 1;
      const m = measureOf.get(n.id);
      const ct = finite(m?.pitchError) ? int(m.pitchError) : undefined;
      const ms = finite(m?.onsetMs) ? int(m.onsetMs) : undefined;
      const endMs = finite(m?.endMs) ? int(m.endMs) : undefined;
      if (ct !== undefined) pitches.push(ct);
      if (ms !== undefined) onsets.push(ms);
      const at = take.at + n.start;
      const where: Partial<NoteBrief> = n.target !== null && byIndex.has(n.target) ? written(n.target) : (() => { const b = barAt(score, at); return b === null ? {} : { bar: b.bar, beat: b.beat }; })();
      /* Free mode (or a note outside the written voice): the target is the scale tone it was judged against. */
      const freePitch = where.pitch === undefined && ct !== undefined && n.center !== undefined && n.hit === undefined
        ? { pitch: pitchName((n.center - ct) / 100, false) } : {};
      const base: NoteBrief = {
        id: n.id, ...(several ? { take: c.lane } : {}), at: dec(at, 2), ...where, ...freePitch,
        ...(where.syl === undefined && n.syllable !== undefined && n.syllable.trim() !== '' ? { syl: n.syllable.trim() } : {}),
        ...(n.hit === undefined ? {} : { hit: n.hit }),
        ...(ct === undefined ? {} : { ct }), ...(ms === undefined ? {} : { ms }), ...(endMs === undefined ? {} : { endMs }),
        ...(n.review === true ? { review: true as const } : {})
      };
      finish(base, edits.notes[n.id], byNote.get(n.id) ?? []);
    }
    /* Written notes not sung (only those the take covers; in a comp only inside its segment). */
    for (const i of digest.missing) {
      const t = byIndex.get(i);
      const id = `t${i}`;
      if (t === undefined || noteIds.has(id) || (c.from !== undefined && !(t.start >= c.from && t.start < (c.to ?? Infinity)))) continue;
      missingCount += 1;
      finish({ id, ...(several ? { take: c.lane } : {}), at: dec(t.start, 2), ...written(i), missing: true }, undefined, byNote.get(id) ?? []);
    }
  }

  /* The limit: the clearest problems stay, then the result in time order. */
  const max = Math.max(1, plan.options.notesPerTrack ?? LIMITS.notesPerTrack);
  const kept = built.length <= max ? built : [...built].sort((a, b) => b.weight - a.weight || b.size - a.size).slice(0, max);
  const notes = [...kept].sort((a, b) => a.note.at - b.note.at).map((b) => b.note);
  const todo = built.flatMap((b) => (b.note.open ?? []).map((o) => ({ b, o })))
    .sort((x, y) => Number(y.o.strength === 'clear') - Number(x.o.strength === 'clear') || rel(y.o) - rel(x.o))
    .slice(0, Math.max(0, plan.options.todo ?? LIMITS.todo))
    .map(({ b, o }) => ({
      note: b.note.id, ...(b.note.bar === undefined ? {} : { bar: b.note.bar }), ...(b.note.beat === undefined ? {} : { beat: b.note.beat }),
      ...(b.note.syl === undefined ? {} : { syl: b.note.syl }), kind: o.kind, strength: o.strength, size: o.size
    }));

  const pitch = spread(pitches), onset = spread(onsets);
  const voice = score === null || track.doc.part === undefined ? undefined : voicesOf(score).find((v) => v.partId === track.doc.part!.partId && v.voice === track.doc.part!.voice)?.name;
  const singer = track.doc.voice === undefined ? undefined : index.voices.get(track.doc.voice)?.doc;
  const rows = rowsOfVoice(index, track.id);
  const guide = track.doc.guide === undefined ? undefined : index.tracks.get(track.doc.guide.track)?.doc.name;
  const meanAbs = (v: readonly number[]) => dec(v.reduce((s, x) => s + Math.abs(x), 0) / v.length, 1);
  const regie = regieBrief(index.reviews.get(track.id)?.doc, {
    bar: (s) => barAt(score, s)?.bar ?? `${dec(s, 1)} s`, syllable: (i) => byIndex.get(i)?.lyric, lane: (id) => { const i = lanes.findIndex((l) => l.id === id); return i < 0 ? null : i + 1; }
  });
  const afterSpread = { ...(afterCt.length === 0 || fixedCt.length === 0 ? {} : { ct: meanAbs(afterCt) }), ...(afterMs.length === 0 || fixedMs.length === 0 ? {} : { ms: meanAbs(afterMs) }) };

  return {
    id: track.id, name: track.doc.name, role: track.doc.role,
    ...(voice === undefined ? {} : { voice }), ...((row.transpose ?? 0) === 0 ? {} : { transpose: row.transpose! }),
    ...(rows.length < 2 ? {} : { singerNo: rows.findIndex((x) => x.id === track.id) + 1 }),
    ...(singer === undefined || singer.tendencies.length === 0 ? {} : { singer: { tendencies: singer.tendencies.slice(0, 5).map((x) => ({ key: x.key, size: int(x.size) })) } }),
    ...(guide === undefined ? {} : { guide }), ...(track.doc.hard === true ? { hard: true as const } : {}),
    takes: lanes.length, counts, ...(key === undefined ? {} : { key }),
    limits: { ct: limits.pitchLeave, ms: limits.timeLeave },
    stats: {
      notes: sung, missing: missingCount,
      ...(pitch === null ? {} : { pitch: { ...pitch, flat: pitches.filter((x) => x <= -limits.pitchLeave).length, sharp: pitches.filter((x) => x >= limits.pitchLeave).length } }),
      ...(onset === null ? {} : { onset: { ...onset, late: onsets.filter((x) => x >= limits.timeLeave).length, early: onsets.filter((x) => x <= -limits.timeLeave).length } }),
      ...(Object.keys(afterSpread).length === 0 ? {} : { after: afterSpread })
    },
    corrected: {
      notes: corrected.notes,
      ...(fixedCt.length === 0 ? {} : { pitch: { notes: fixedCt.length, meanAbs: meanAbs(fixedCt) } }),
      ...(fixedMs.length === 0 ? {} : { timing: { notes: fixedMs.length, meanAbs: meanAbs(fixedMs) } }),
      ...(corrected.level === 0 ? {} : { level: corrected.level }), ...(corrected.drift === 0 ? {} : { drift: corrected.drift }),
      ...(corrected.vibrato === 0 ? {} : { vibrato: corrected.vibrato }), ...(corrected.formant === 0 ? {} : { formant: corrected.formant }),
      ...(corrected.byHand === 0 ? {} : { byHand: corrected.byHand }), ...(regions === 0 ? {} : { regions }),
      ...(Object.keys(trackFix).length === 0 ? {} : { track: trackFix }), ...(aligned ? { aligned: true as const } : {}),
      ...(splits === 0 ? {} : { splits }), ...(merges === 0 ? {} : { merges })
    },
    decided: { accepted, rejected },
    ...(regie === null ? {} : { regie }),
    open: { total: openTotal, clear: openClear, byKind: openKinds },
    todo, notes,
    ...(other.length === 0 ? {} : { other: other.slice(0, 20) }),
    ...(built.length > kept.length ? { cut: built.length - kept.length } : {})
  };
}

/* -- The studio --------------------------------------------------------------------------------------------------------------- */

/** THE BRIEF OF A STUDIO from its plan and what the loader opened. Pure. */
export function studioBrief(plan: BriefPlan, loaded: BriefLoaded): StudioBrief {
  const sessions = plan.sessions.map(({ session, updatedAt, tracks }): SessionBrief => {
    const s = session.doc;
    const found = loaded.scores.get(session.id);
    const score = found === undefined || found === 'unreadable' ? null : found;
    const briefs = tracks.map((t) => trackBrief(plan, loaded, session, t, score));
    const src = s.score;
    return {
      id: session.id, title: s.title, ...(s.work === undefined ? {} : { work: s.work }), ...(s.number === undefined ? {} : { number: s.number }),
      mode: s.mode, a4: s.settings.a4, stacked: s.settings.stacked, ...(s.settings.pureIntervals ? { pureIntervals: true as const } : {}), updatedAt,
      ...(src === undefined ? {} : {
        score: {
          file: src.fileName, from: src.from,
          ...(score === null || score.title.trim() === '' ? {} : { title: score.title.trim() }),
          ...(src.library?.version === undefined ? {} : { version: src.library.version }),
          ...(src.sha256 === '' ? {} : { sha: src.sha256.slice(0, 12) }),
          ...(src.library === undefined ? {} : { library: { libraryId: src.library.libraryId, entryId: src.library.entryId } }),
          ...(src.scriptorium === undefined ? {} : { scriptorium: { libraryId: src.scriptorium.libraryId, entryId: src.scriptorium.entryId } }),
          ...(score === null ? {} : { measures: score.measures.length, voices: voicesOf(score).map((v) => v.name) }),
          ...(found === 'unreadable' ? { unreadable: true as const } : {})
        }
      }),
      ...((s.published?.length ?? 0) === 0 ? {} : { published: s.published!.length }),
      totals: {
        tracks: briefs.length, takes: briefs.reduce((n, t) => n + t.takes, 0), notes: briefs.reduce((n, t) => n + t.stats.notes, 0),
        listed: briefs.reduce((n, t) => n + t.notes.length + (t.cut ?? 0), 0), open: briefs.reduce((n, t) => n + t.open.total, 0),
        corrected: briefs.reduce((n, t) => n + t.corrected.notes, 0), accepted: briefs.reduce((n, t) => n + t.decided.accepted, 0),
        rejected: briefs.reduce((n, t) => n + t.decided.rejected, 0)
      },
      tracks: briefs
    };
  });
  return { v: BRIEF_VERSION, analysis: loaded.analysis, sessions, total: plan.total, ...(plan.total > sessions.length ? { cut: plan.total - sessions.length } : {}) };
}

/* -- The snapshot --------------------------------------------------------------------------------------------------------------- */

/** A studio's AI snapshot (read by `AiAccess.ReadSnapshot`, part `studio`): one light entry per session, the brief in `studio`. */
export interface StudioSnapshotDoc {
  readonly v: 2;
  readonly library: string;
  readonly part: 'studio';
  readonly name: string;
  readonly madeAt: string;
  readonly notes: string;
  readonly kinds: readonly never[];
  readonly entries: readonly { readonly id: string; readonly kind: 'session'; readonly title: string; readonly updatedAt: string; readonly data: Readonly<Record<string, unknown>> }[];
  readonly studio: StudioBrief;
}

/**
 * THE SNAPSHOT OF A STUDIO. The sessions are also entries (title, work, number, tracks and their counts), so `search_entries` finds a
 * session by its words and `get_entry` links it; the notes are only in `studio` (`get_cantorium_sessions`).
 */
export function studioSnapshotDoc(libraryId: string, name: string, madeAt: string, brief: StudioBrief): StudioSnapshotDoc {
  return {
    v: 2, library: libraryId, part: 'studio', name, madeAt, notes: '', kinds: [],
    entries: brief.sessions.map((s) => ({
      id: s.id, kind: 'session', title: s.title, updatedAt: s.updatedAt,
      data: {
        title: s.title, ...(s.work === undefined ? {} : { work: s.work }), ...(s.number === undefined ? {} : { number: s.number }), mode: s.mode,
        ...(s.score?.title === undefined ? {} : { score: s.score.title }),
        tracks: s.tracks.map((t) => ({ name: t.name, role: t.role, ...(t.voice === undefined ? {} : { voice: t.voice }), takes: t.takes, open: t.open.total, corrected: t.corrected.notes })),
        open: s.totals.open, corrected: s.totals.corrected
      }
    })),
    studio: brief
  };
}
