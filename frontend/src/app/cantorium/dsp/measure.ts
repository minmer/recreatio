/**
 * 2026-12-25 — WHAT IS MEASURED PER NOTE (documentation/CANTORIUM.md §3.1), the ground of every suggestion:
 *
 *   pitchError  the note's perceived pitch (`NoteShape.center`, `decompose.ts`) minus its target, cents, folded into the octave the
 *               singer sang (an octave below on purpose is not an error of 1200 ct); null without a pitched target;
 *   driftRange, sag  from the shape;
 *   onsetMs     the vowel onset against the written start, ms (positive = late), and in beats with `beatSeconds`;
 *   endMs       the end against the written end, ms (positive = late);
 *   levelDb     the note's level against the median of its phrase (phrases split at rests or breaths of 250 ms or more).
 *
 * All times are take-relative: `targets` too (the caller has shifted them by the take's offset), and `beatSeconds(at)` is asked
 * at a take-relative time. In free mode (`align.method === 'free'`) targets come from `snapTargets` and have no written timing:
 * onset and end are null. Pure.
 */

import type { Alignment, F0Track, Features, NoteMeasure, NoteShape, TargetNote } from './types';

/** A rest or breath at least this long starts a new phrase (s). */
const PHRASE_GAP = 0.25;

/** Mean level (energy mean, dBFS) of frames [start, end) of the features; −120 without frames. */
function levelOf(features: Features, start: number, end: number): number {
  const a = Math.max(0, Math.round(start / features.hop)), b = Math.min(features.rmsDb.length, Math.max(a + 1, Math.round(end / features.hop)));
  let s = 0, c = 0;
  for (let t = a; t < b; t += 1) { s += 10 ** (features.rmsDb[t]! / 10); c += 1; }
  return c > 0 && s > 0 ? 10 * Math.log10(s / c) : -120;
}

/** The median pitch of the track over [from, to) seconds (NaN without pitch). */
function centerFromTrack(track: F0Track, from: number, to: number): number {
  const v: number[] = [];
  for (let t = Math.max(0, Math.round(from / track.hop)); t < Math.min(track.cents.length, Math.round(to / track.hop)); t += 1) {
    const c = track.cents[t]!;
    if (!Number.isNaN(c) && track.voiced[t]! >= 0.5) v.push(c);
  }
  return medianOf(v);
}

const medianOf = (v: number[]): number => {
  if (v.length === 0) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * The measures of every note of an alignment, in the order of `align.notes`. A note without a shape in `shapes` takes its center
 * from `track` (the median over its stable part).
 */
export function measureNotes(
  track: F0Track,
  features: Features,
  align: Alignment,
  targets: readonly TargetNote[],
  shapes: readonly NoteShape[],
  beatSeconds?: (at: number) => number
): NoteMeasure[] {
  const shapeOf = new Map(shapes.map((s) => [s.id, s]));
  const byIndex = new Map(targets.map((t) => [t.index, t]));
  const timed = align.method !== 'free';
  /* Phrases: in time order, split where the next note's consonant starts 250 ms or more after a note's end. */
  const order = align.notes.map((_, i) => i).sort((x, y) => align.notes[x]!.start - align.notes[y]!.start);
  const level = align.notes.map((n) => levelOf(features, n.start, n.end));
  const phraseOf = new Int32Array(align.notes.length);
  let phrase = 0;
  for (let j = 0; j < order.length; j += 1) {
    if (j > 0) {
      const prev = align.notes[order[j - 1]!]!, cur = align.notes[order[j]!]!;
      if (cur.pre - prev.end >= PHRASE_GAP) phrase += 1;
    }
    phraseOf[order[j]!] = phrase;
  }
  const phraseMedian = new Map<number, number>();
  for (let p = 0; p <= phrase; p += 1) {
    const v: number[] = [];
    for (let i = 0; i < align.notes.length; i += 1) if (phraseOf[i] === p && level[i]! > -120) v.push(level[i]!);
    phraseMedian.set(p, medianOf(v));
  }
  return align.notes.map((note, i) => {
    const shape = shapeOf.get(note.id);
    const target = note.target === null ? undefined : byIndex.get(note.target);
    let pitchError: number | null = null;
    const center = shape !== undefined ? shape.center : centerFromTrack(track, note.stable[0], note.stable[1]);
    if (target !== undefined && target.unpitched !== true && Number.isFinite(target.midi) && Number.isFinite(center)) {
      const d = center - target.midi * 100;
      pitchError = d - 1200 * Math.round(d / 1200);
    }
    let onsetMs: number | null = null, onsetBeats: number | null = null, endMs: number | null = null;
    if (timed && target !== undefined) {
      onsetMs = (note.start - target.start) * 1000;
      endMs = (note.end - target.end) * 1000;
      if (beatSeconds !== undefined) {
        const beat = beatSeconds(target.start);
        onsetBeats = beat > 0 ? onsetMs / 1000 / beat : null;
      }
    }
    const med = phraseMedian.get(phraseOf[i]!) ?? NaN;
    return {
      id: note.id,
      pitchError,
      driftRange: shape?.driftRange ?? 0,
      sag: shape?.sag ?? 0,
      onsetMs,
      onsetBeats,
      endMs,
      levelDb: Number.isFinite(med) && level[i]! > -120 ? level[i]! - med : 0
    };
  });
}
