/**
 * 2026-12-25 — MY SUNG PERFORMANCE AS MIDI (order §7.3): the notes of every track as they sound in the mix — the played takes (the
 * comp's segments or the active take), each sung note where it now is (its vowel onset and end moved by the edit list's timing
 * edits) and at its CORRECTED center (the perceived center plus the edit's `centerOffsetCents`) as a pitch bend before the note
 * (`music/score/midi.ts` `encodeMidi`: ±2 semitones, one note at a time per track). Velocity follows the note's level (−42 dBFS
 * → 30 … −6 dBFS → 120). Vocal percussion becomes channel 10 with the General MIDI drums (kick 36, snare 38, hat 42, other 39). The
 * tempo map is the score's when the session has one. Cents are re-tuned to A4 = 440 Hz, which MIDI assumes. Pure.
 */

import { encodeMidi } from '../../../music/score/midi';
import type { TempoPoint } from '../../../music/score/score';
import type { TakeAnalysis, TrackRole, VpKind } from '../../dsp/types';
import type { TakeDoc } from '../../store/model';

interface MidiTake {
  readonly doc: TakeDoc;
  readonly analysis: TakeAnalysis;
  /** The comp window it plays in (session seconds); absent: all of it. */
  readonly from?: number;
  readonly to?: number;
}

export interface MidiTrackIn {
  readonly name: string;
  readonly role: TrackRole;
  readonly takes: readonly MidiTake[];
}

const DRUM: Readonly<Record<VpKind, number>> = { kick: 36, snare: 38, hat: 42, other: 39 };

const velocityOf = (levelDb: number): number => Math.max(1, Math.min(127, Math.round(30 + ((levelDb + 42) / 36) * 90)));

/** The notes of one track (session seconds; MIDI keys with a fractional part for the cents). */
function midiNotesOf(track: MidiTrackIn, a4 = 440): { readonly start: number; readonly end: number; readonly midi: number; readonly velocity: number }[] {
  const retune = 1200 * Math.log2(a4 / 440);
  const out: { start: number; end: number; midi: number; velocity: number }[] = [];
  for (const tk of track.takes) {
    const shapes = new Map(tk.analysis.shapes.map((s) => [s.id, s]));
    for (const n of tk.analysis.align.notes) {
      const e = tk.doc.edits.notes[n.id];
      const start = tk.doc.at + n.start + (e?.onsetShiftMs ?? 0) / 1000;
      const end = tk.doc.at + n.end + (e?.endShiftMs ?? 0) / 1000;
      const sessionStart = tk.doc.at + n.start;
      if ((tk.from !== undefined && sessionStart < tk.from) || (tk.to !== undefined && sessionStart >= tk.to) || !(end > start)) continue;
      const shape = shapes.get(n.id);
      const velocity = velocityOf((shape?.levelDb ?? -18) + (e?.gainDb ?? 0));
      if (n.hit !== undefined || track.role === 'vp') {
        out.push({ start, end: Math.min(end, start + 0.12), midi: DRUM[n.hit ?? 'other'], velocity });
        continue;
      }
      if (shape === undefined || !Number.isFinite(shape.center)) continue;
      out.push({ start, end, midi: (shape.center + (e?.centerOffsetCents ?? 0) + retune) / 100, velocity });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** THE MIDI FILE of the tracks (format 1, one track each, the tempo map first). */
export function sessionMidi(tracks: readonly MidiTrackIn[], tempo: readonly TempoPoint[] | null, a4 = 440): Uint8Array {
  return encodeMidi(tracks.map((t) => ({ name: t.name, notes: midiNotesOf(t, a4), ...(t.role === 'vp' ? { percussion: true } : {}) })), tempo);
}
