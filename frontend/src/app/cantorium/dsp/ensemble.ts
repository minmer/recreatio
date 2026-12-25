/**
 * 2026-12-25 — ENSEMBLE INTONATION BETWEEN STACKED VOICES (documentation/CANTORIUM.md §3.5): the vertical check on held chords across
 * the recorded tracks of a session.
 *
 *   chords     where the stable parts of notes of at least two voices overlap for ≥ 300 ms with no voice changing its note — a moving
 *              line never makes a chord (its short notes have no long stable part), and vocal percussion takes no part;
 *   equal      (default) each voice's deviation from its written note is compared with the chord's own: the median deviation of the
 *              voices (with two voices, the lower one's). A voice off against the chord by more than the stacked thresholds is
 *              flagged, even when it is close enough to its own target — that is what beats between voices make audible. The edit
 *              moves it onto the chord;
 *   pure       (`pureIntervals`, off by default) the voices above the chord's root are moved to just intervals against the root as
 *              sung: major third −13.7 ct, minor third +15.6, fifth +2.0, minor seventh −31.2 over a major third (7/4; over a
 *              minor third 9/5, +17.6) … The root and the bass voice stay.
 *
 * Suggestions are of kind `interval`, one per note (the longest chord it sounds in decides), with times relative to each take.
 * Pure.
 */

import type { Suggestion, TakeAnalysis, Thresholds, TrackRole } from './types';
import { clamp, median, roundTo } from './suggest/stats';

export interface EnsembleVoice {
  readonly track: string;
  readonly analysis: TakeAnalysis;
  readonly role: TrackRole;
  /** Session time (s) of the take's first sample. */
  readonly offset: number;
}

export interface EnsembleOptions {
  readonly pureIntervals: boolean;
  readonly thresholds: Thresholds;
  /** The least overlap of the stable parts that makes a held chord, seconds (default 0.3). */
  readonly minChordS?: number;
}

/** One voice's note in a held chord: its center and its deviation from the written pitch (cents), its written pitch class. */
export interface ChordVoice {
  readonly track: string;
  readonly role: TrackRole;
  readonly note: string;
  readonly center: number;
  readonly dev: number;
  readonly pc: number;
  readonly confidence: number;
  readonly offset: number;
}

export interface HeldChord {
  /** Session time, seconds. */
  readonly from: number;
  readonly to: number;
  readonly voices: readonly ChordVoice[];
  /** The root's pitch class (0 = C) and the voice that sings it (the lowest one), if any. */
  readonly root: number;
  readonly rootTrack: string | null;
}

interface Held extends ChordVoice { readonly a: number; readonly b: number }

const TEMPLATES: readonly (readonly number[])[] = [
  [0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 3, 7, 10], [0, 4, 7, 11], [0, 3, 6], [0, 3, 6, 10], [0, 4, 8], [0, 5, 7], [0, 2, 7], [0, 7], [0, 4], [0, 3]
];

/** The root of a set of pitch classes: the candidate whose best template matches most and leaves least out; ties go to the bass. */
function rootOf(pcs: readonly number[], bass: number): number {
  const set = [...new Set(pcs)];
  let best = bass, bestScore = -Infinity;
  for (const r of set) {
    let s = -Infinity;
    for (const t of TEMPLATES) {
      const tones = new Set(t.map((x) => (x + r) % 12));
      const matched = set.filter((p) => tones.has(p)).length;
      s = Math.max(s, matched - (set.length - matched));
    }
    if (r === bass) s += 0.5;
    if (s > bestScore) { bestScore = s; best = r; }
  }
  return best;
}

/** Notes with a stable part long enough to hold a chord, per voice. */
function heldNotes(v: EnsembleVoice, minS: number): Held[] {
  if (v.role === 'vp') return [];
  const shapes = new Map(v.analysis.shapes.map((s) => [s.id, s]));
  const measures = new Map(v.analysis.measures.map((m) => [m.id, m]));
  const out: Held[] = [];
  for (const n of v.analysis.align.notes) {
    const s = shapes.get(n.id);
    if (s === undefined || !Number.isFinite(s.center) || n.hit !== undefined) continue;
    const a = v.offset + n.stable[0], b = v.offset + n.stable[1];
    if (b - a < minS) continue;
    const err = measures.get(n.id)?.pitchError ?? null;
    const written = err !== null && Number.isFinite(err) ? s.center - err : Math.round(s.center / 100) * 100;
    out.push({ track: v.track, role: v.role, note: n.id, center: s.center, dev: s.center - written, pc: ((Math.round(written / 100) % 12) + 12) % 12, confidence: n.confidence, offset: v.offset, a, b });
  }
  return out;
}

/** The held chords of a session: maximal spans in which the same notes of at least two voices are all in their stable parts. */
export function heldChords(voices: readonly EnsembleVoice[], minS = 0.3): HeldChord[] {
  const held = voices.flatMap((v) => heldNotes(v, minS));
  const bounds = [...new Set(held.flatMap((h) => [h.a, h.b]))].sort((x, y) => x - y);
  const spans: { from: number; to: number; notes: Held[] }[] = [];
  for (let k = 0; k + 1 < bounds.length; k += 1) {
    const from = bounds[k]!, to = bounds[k + 1]!;
    const byTrack = new Map<string, Held>();
    for (const h of held) if (h.a <= from && h.b >= to && !byTrack.has(h.track)) byTrack.set(h.track, h);
    const notes = [...byTrack.values()];
    const last = spans[spans.length - 1];
    const same = last !== undefined && last.to === from && last.notes.length === notes.length && last.notes.every((x) => notes.includes(x));
    if (same) last.to = to; else spans.push({ from, to, notes });
  }
  const out: HeldChord[] = [];
  for (const s of spans) {
    if (s.notes.length < 2 || s.to - s.from < minS) continue;
    const sorted = [...s.notes].sort((x, y) => x.center - y.center);
    const bassPc = sorted[0]!.pc;
    const root = rootOf(sorted.map((x) => x.pc), bassPc);
    const rootVoice = sorted.find((x) => x.pc === root);
    out.push({ from: s.from, to: s.to, voices: sorted.map(({ a: _a, b: _b, ...v }) => v), root, rootTrack: rootVoice?.track ?? null });
  }
  return out;
}

const NAMES = ['unison', 'minorSecond', 'majorSecond', 'minorThird', 'majorThird', 'fourth', 'tritone', 'fifth', 'minorSixth', 'majorSixth', 'minorSeventh', 'majorSeventh'] as const;
const just = (ratio: number, semis: number): number => 1200 * Math.log2(ratio) - 100 * semis;
const PURE: readonly number[] = [0, just(16 / 15, 1), just(9 / 8, 2), just(6 / 5, 3), just(5 / 4, 4), just(4 / 3, 5), just(45 / 32, 6), just(3 / 2, 7), just(8 / 5, 8), just(5 / 3, 9), just(16 / 9, 10), just(15 / 8, 11)];

/** The just offset of an interval above the root (cents against equal temperament), the seventh by the chord's third. */
function pureOffset(interval: number, chordPcs: ReadonlySet<number>, root: number): number {
  if (interval === 10) {
    if (chordPcs.has((root + 4) % 12)) return just(7 / 4, 10);
    if (chordPcs.has((root + 3) % 12)) return just(9 / 5, 10);
  }
  return PURE[interval]!;
}

const signed = (x: number): string => `${x > 0 ? '+' : x < 0 ? '\u2212' : ''}${Math.abs(Math.round(x))}`;

/** The interval suggestions of every track (each track's list may be empty). */
export function ensembleSuggestions(voices: readonly EnsembleVoice[], options: EnsembleOptions): Map<string, Suggestion[]> {
  const { pitchLeave: leave, pitchClear: clear } = options.thresholds;
  const chords = heldChords(voices, options.minChordS ?? 0.3);
  /* Per note, the chord that decides: the longest, weighted by how many others sound with it. */
  const best = new Map<string, { chord: HeldChord; weight: number }>();
  for (const c of chords) {
    const w = (c.to - c.from) * (c.voices.length - 1);
    for (const v of c.voices) {
      const key = `${v.track}\u0000${v.note}`;
      if ((best.get(key)?.weight ?? -1) < w) best.set(key, { chord: c, weight: w });
    }
  }
  const out = new Map<string, Suggestion[]>(voices.map((v) => [v.track, []]));
  for (const [key, { chord }] of best) {
    const [track, note] = key.split('\u0000') as [string, string];
    const v = chord.voices.find((x) => x.track === track && x.note === note)!;
    const lowest = chord.voices[0]!;
    const bass = chord.voices.find((x) => x.role === 'bass') ?? lowest;
    const at = chord.from - v.offset;
    let s: Suggestion | null = null;
    if (options.pureIntervals) {
      const root = chord.voices.find((x) => x.track === chord.rootTrack);
      if (root === undefined || v === root || v === bass) continue;
      const interval = (((v.pc - chord.root) % 12) + 12) % 12;
      const pcs = new Set(chord.voices.map((x) => x.pc));
      const edit = root.dev + pureOffset(interval, pcs, chord.root) - v.dev;
      const a = Math.abs(edit);
      if (a < (interval === 0 ? leave : 1)) continue;
      s = {
        id: `interval:${note}`, note, kind: 'interval', strength: a >= clear ? 'clear' : 'mild', confidence: roundTo(clamp(0.6 * Math.min(v.confidence, root.confidence), 0.05, 0.99), 0.01),
        reason: interval === 0
          ? { key: edit < 0 ? 'intervalSharp' : 'intervalFlat', values: { cents: Math.round(a) } }
          : { key: `pure.${NAMES[interval]}`, values: { shift: signed(edit) } },
        edit: { centerOffsetCents: roundTo(edit, 0.1) }, at, size: roundTo(a, 0.1)
      };
    } else {
      const reference = chord.voices.length >= 3 ? median(chord.voices.map((x) => x.dev)) : bass.dev;
      if (chord.voices.length < 3 && v === bass) continue;
      const off = v.dev - reference;
      const a = Math.abs(off);
      if (a < leave) continue;
      const p = (0.5 + 0.4 * clamp((a - leave) / Math.max(1, clear - leave), 0, 1)) * Math.min(1, v.confidence);
      s = {
        id: `interval:${note}`, note, kind: 'interval', strength: a >= clear ? 'clear' : 'mild', confidence: roundTo(clamp(p, 0.05, 0.99), 0.01),
        reason: { key: off > 0 ? 'intervalSharp' : 'intervalFlat', values: { cents: Math.round(a) } },
        edit: { centerOffsetCents: roundTo(-off, 0.1) }, at, size: roundTo(a, 0.1)
      };
    }
    out.get(track)?.push(s);
  }
  for (const list of out.values()) list.sort((x, y) => x.at - y.at);
  return out;
}
