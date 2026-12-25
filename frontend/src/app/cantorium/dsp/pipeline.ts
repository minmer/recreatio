/**
 * 2026-12-25 — THE FULL ANALYSIS OF ONE TAKE (documentation/CANTORIUM.md §2), run in a worker after each take (and in Node by the
 * checks). The stages, each timed (`TakeAnalysis.timing`, ms) and reported through `progress(stage, fraction)`:
 *
 *   pyin       pitch track and candidates (`pyin.ts`);
 *   features   frame features and classes (`features.ts`), with the pYIN track;
 *   hits       vocal-percussion hits (`vpHits.ts`), for a VP take or unpitched written notes;
 *   align      first alignment: to the score (`align.ts`) or free notes (`freeNotes.ts`) without one;
 *   fuse       the trackers fused (`f0.ts`) with a prior per frame from the aligned notes — the note's target in the octave the
 *              singer sang it (score) or its own median (free) — which repairs octave errors;
 *   realign    the alignment again, on the repaired track;
 *   decompose  every note's curve taken apart (`decompose.ts`);
 *   key        the key and scale (`freeNotes.ts`);
 *   measure    per note measures (`measure.ts`) — in free mode against the snapped targets (`snapTargets`);
 *   suggest    the suggestions (`suggest.ts`), the per-note timing judged against where the take sits as a whole
 *              (`placement.ts`: a take-wide offset is one move of the take, not a correction of every note).
 *
 * TIMES. `x` is the take; its sample 0 sits at session time `offset` (`TakeDoc.at`). Written times (`TargetNote.start/end`) are
 * session times; they are shifted by −offset once, here, and everything in the result — notes, measures, suggestions — is
 * take-relative (seconds from the take's first sample). `suggest` gets the targets in session time together with `offset`, as
 * its input defines; `beatSeconds` is asked at session time.
 * Only the written notes the take covers (±0.5 s) take part: a punch-in take is not "missing" the rest of the voice; a take that
 * covers no written note at all is analysed in free mode.
 *
 * FREE MODE (no targets, not a VP take): each free note `f<n>` has `target = n`; the targets handed to `measureNotes` and (in
 * session time) to `suggest` are `snapTargets(notes, shapes, key, track)` — index n, `midi` = the nearest scale tone of the
 * note's center, the note's own times. The stored analysis keeps `key`, so the same targets can be rebuilt from it at any time.
 *
 * The features are computed once, with the pYIN track (the fusion changes octaves, not voicing). Pure: no DOM, no `window`.
 */

import type { F0Prior, F0Track, Features, SungNote, TakeAnalysis, TargetNote, Thresholds, TrackRole } from './types';
import { ANALYSIS_VERSION, SOLO_THRESHOLDS, STACK_THRESHOLDS } from './types';
import { trackPyin } from './pyin';
import { frameFeatures } from './features';
import { fuseF0 } from './f0';
import { detectHits } from './vpHits';
import type { VpHit } from './vpHits';
import { suggest } from './suggest';
import { decompose } from './decompose';
import { alignToScore } from './align';
import { freeNotes, detectKey, snapTargets } from './freeNotes';
import { measureNotes } from './measure';
import { placementOf } from './placement';
import { crossCheckLyrics, type LyricVowel } from './align/lyricCheck';
import type { VoiceDoc } from '../store/model';

interface AnalyseOptions {
  readonly a4?: number;
  readonly role: TrackRole;
  /** The voice's written notes, session times; none: free mode (or hits only for a VP take). */
  readonly targets?: readonly TargetNote[];
  /** Default: solo thresholds for a lead, an extra or a VP track, stacked ones for harmony, bass and doubles. */
  readonly thresholds?: Thresholds;
  /** Beat length (s) at a session time, for timing in beats. */
  readonly beatSeconds?: (at: number) => number;
  /** Extra pitch tracks (neural models) to fuse with pYIN. */
  readonly extraTracks?: readonly F0Track[];
  readonly progress?: (stage: string, fraction: number) => void;
  /** Session time of the take's first sample (`TakeDoc.at`), seconds. Default 0. */
  readonly offset?: number;
  /** Alignment method: `hmm` (default) or `dtw` (the coarse map alone). */
  readonly method?: 'hmm' | 'dtw';
  /** The singer's voice profile, for `suggest` (a suggestion that matches a known tendency is surer). */
  readonly profile?: VoiceDoc | null;
  /** Lyrics option A (the MMS aligner, `models/`): each syllable's vowel onset, seconds in the take; checked against the alignment
   *  (`align/lyricCheck.ts`). Absent: option B alone. */
  readonly lyricVowels?: readonly LyricVowel[];
}

/** Share of the whole run each stage ends at (for `progress`). */
const STAGE_END: Readonly<Record<string, number>> = {
  pyin: 0.55, features: 0.75, hits: 0.78, align: 0.84, fuse: 0.88, realign: 0.93, decompose: 0.96, key: 0.965, measure: 0.97, suggest: 1
};

const STACKED: readonly TrackRole[] = ['harmony', 'bass', 'double'];

/** Written notes this far outside the take (s) still belong to it (a late or early singer). */
const SPAN_MARGIN = 0.5;

/** The octave-repair prior: per frame of each note, the pitch it means (in the octave it was sung) and how far the singer may be. */
function priorOf(track: F0Track, notes: readonly SungNote[], meant: (note: SungNote) => number, sigma: number): F0Prior {
  const n = track.cents.length;
  const cents = new Float32Array(n).fill(NaN);
  const margin = Math.round(0.03 / track.hop);
  for (const note of notes) {
    const want = meant(note);
    if (!Number.isFinite(want)) continue;
    const a = Math.max(0, Math.round(note.pre / track.hop) - margin), b = Math.min(n, Math.round(note.end / track.hop) + margin);
    /* The octave the singer sang it in: the majority of the note's frames. */
    const v: number[] = [];
    for (let t = Math.round(note.start / track.hop); t < Math.min(n, Math.round(note.end / track.hop)); t += 1) {
      const c = track.cents[t]!;
      if (!Number.isNaN(c) && track.voiced[t]! >= 0.5) v.push(Math.round((c - want) / 1200));
    }
    v.sort((x, y) => x - y);
    const octave = v.length === 0 ? 0 : v[v.length >> 1]!;
    for (let t = a; t < b; t += 1) cents[t] = want + 1200 * octave;
  }
  return (frame: number) => {
    const c = frame >= 0 && frame < n ? cents[frame]! : NaN;
    return Number.isNaN(c) ? null : { cents: c, sigma };
  };
}

/** The median pitch of a note on a track (NaN without pitch). */
function middleOf(track: F0Track, note: SungNote): number {
  const v: number[] = [];
  for (let t = Math.round(note.start / track.hop); t < Math.min(track.cents.length, Math.round(note.end / track.hop)); t += 1) {
    const c = track.cents[t]!;
    if (!Number.isNaN(c) && track.voiced[t]! >= 0.5) v.push(c);
  }
  if (v.length === 0) return NaN;
  v.sort((x, y) => x - y);
  return v[v.length >> 1]!;
}

/** The full analysis of one take: pitch, features, alignment (or free notes), decomposition, measures, suggestions. */
export function analyseTake(x: Float32Array, sr: number, options: AnalyseOptions): TakeAnalysis {
  const t0 = performance.now();
  const timing: Record<string, number> = {};
  let mark = t0;
  const done = (stage: string) => {
    const now = performance.now();
    timing[stage] = now - mark;
    mark = now;
    options.progress?.(stage, STAGE_END[stage] ?? 1);
  };
  const a4 = options.a4 ?? 440;
  const offset = options.offset ?? 0;
  const role = options.role;
  const thresholds = options.thresholds ?? (STACKED.includes(role) ? STACK_THRESHOLDS : SOLO_THRESHOLDS);
  /* Written times → take-relative, once; only the written notes the take covers (±0.5 s) — a punch-in take is not missing the rest. */
  const duration = x.length / sr;
  const local: TargetNote[] = (options.targets ?? [])
    .map((t) => ({ ...t, start: t.start - offset, end: t.end - offset }))
    .filter((t) => t.end > -SPAN_MARGIN && t.start < duration + SPAN_MARGIN);
  const beatLocal = options.beatSeconds === undefined ? undefined : (at: number) => options.beatSeconds!(at + offset);

  const pyin = trackPyin(x, sr, { a4 });
  done('pyin');
  const features: Features = frameFeatures(x, sr, pyin.track);
  done('features');
  const needHits = role === 'vp' || local.some((t) => t.unpitched === true || !Number.isFinite(t.midi));
  const hits: VpHit[] | undefined = needHits ? detectHits(x, sr, features) : undefined;
  done('hits');
  const scored = local.length > 0 || role === 'vp';
  const alignOn = (track: F0Track) => (scored ? alignToScore(track, features, local, { method: options.method ?? 'hmm', ...(hits !== undefined ? { hits } : {}) }) : freeNotes(track, features));
  const first = alignOn(pyin.track);
  done('align');
  const byIndex = new Map(local.map((t) => [t.index, t]));
  const prior = scored
    ? priorOf(pyin.track, first.notes, (note) => {
        const t = note.target === null ? undefined : byIndex.get(note.target);
        return t === undefined || t.unpitched === true ? NaN : t.midi * 100;
      }, 200)
    : priorOf(pyin.track, first.notes, (note) => middleOf(pyin.track, note), 250);
  const f0 = fuseF0([pyin.track, ...(options.extraTracks ?? [])], pyin.candidates, prior);
  done('fuse');
  const placed = alignOn(f0);
  const checked = options.lyricVowels === undefined || options.lyricVowels.length === 0 || !scored ? null : crossCheckLyrics(placed, features, options.lyricVowels);
  const align = checked?.align ?? placed;
  done('realign');
  const shapes = decompose(f0, features, align.notes);
  done('decompose');
  const key = detectKey(align.notes, shapes);
  done('key');
  const targets = scored ? local : snapTargets(align.notes, shapes, key, f0);
  const measures = measureNotes(f0, features, align, targets, shapes, beatLocal);
  const placement = scored ? placementOf(align.notes, measures) : null;
  done('measure');
  /* `suggest` reads the targets in session time and places the take with `offset`. */
  const sessionTargets = offset === 0 ? targets : targets.map((t) => ({ ...t, start: t.start + offset, end: t.end + offset }));
  const suggestions = suggest({
    track: f0, features, align, targets: sessionTargets, shapes, measures, role, thresholds, offset,
    ...(placement?.sure === true ? { lagMs: placement.lagMs } : {}),
    ...(options.profile === undefined ? {} : { profile: options.profile })
  });
  done('suggest');
  timing.total = performance.now() - t0;
  return { v: ANALYSIS_VERSION, sr, duration, f0, features, align, shapes, measures, suggestions, key, timing, offset,
    ...(checked === null ? {} : { lyrics: checked.check }), ...(placement === null ? {} : { placement }) };
}
