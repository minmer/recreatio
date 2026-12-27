/**
 * 2026-12-25 — WHAT A TAKE IS ANALYSED AND RENDERED AGAINST (documentation/CANTORIUM.md "Analysis"): the track's voice of the score
 * in seconds (`timedNotes`: SESSION time — the score's time line, ties merged, sounding pitch), the score's beats as session times
 * (the worker turns them back into the beat length the pipeline asks for), the thresholds the session chose, and the score's pitch
 * per sung note for the robot effect. Free mode (no score, or the voice not covered) gives no targets: the pipeline finds the notes
 * and snaps them to the key it detects. Pure: page, workers and Node.
 */

import type { Score, TimedNote } from '../../music/score/score';
import { beatGrid, quartersAt, secondsAt, timedNotes } from '../../music/score/tempo';
import { SOLO_THRESHOLDS, type SungNote, type TargetNote, type Thresholds } from '../dsp/types';
import type { Border } from '../dsp/regie/places';
import type { SessionDoc, SungAs } from '../store/model';

/** The written notes a row or a take sings (session time), in the octave it is sung in; none in free mode, without a voice, or for a
 *  voice the score lacks. */
export function targetsOf(score: Score | null, sung: SungAs): TimedNote[] {
  if (score === null || sung.part === undefined) return [];
  const notes = timedNotes(score, sung.part.partId, sung.part.voice), by = sung.transpose ?? 0;
  return by === 0 ? notes : notes.map((n) => (n.unpitched === true ? n : { ...n, midi: n.midi + by }));
}

/** The borders the singer corrected, in session seconds (free singing: at the session's own tempo). */
export function bordersOf(session: Pick<SessionDoc, 'borders' | 'settings'>, score: Score | null): Border[] {
  const bpm = session.settings.free?.bpm ?? 90;
  return (session.borders ?? []).map((b) => ({ at: score === null ? (b.at * 60) / bpm : secondsAt(score, b.at), on: b.on }));
}

/** A session time in quarters, as a border is kept. */
export const quartersOf = (session: Pick<SessionDoc, 'settings'>, score: Score | null, at: number): number =>
  Math.round((score === null ? (at * (session.settings.free?.bpm ?? 90)) / 60 : quartersAt(score, at)) * 1e4) / 1e4;

/** The score's beats as session times (a bar past its end, so a late take still has beats). */
export function beatsOf(score: Score | null): Float64Array {
  if (score === null) return new Float64Array(0);
  const grid = beatGrid(score, 0, score.length + 8);
  const out = new Float64Array(grid.length);
  for (let i = 0; i < grid.length; i += 1) out[i] = secondsAt(score, grid[i]!.q);
  return out;
}

/** The beat length (s) at a session time, from the beats' times; `undefined` without beats. */
export function beatSecondsOf(beats: Float64Array): ((at: number) => number) | undefined {
  const n = beats.length;
  if (n < 2) return undefined;
  return (at: number) => {
    if (at <= beats[0]!) return beats[1]! - beats[0]!;
    if (at >= beats[n - 1]!) return beats[n - 1]! - beats[n - 2]!;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (beats[mid]! <= at) lo = mid; else hi = mid;
    }
    return beats[hi]! - beats[lo]!;
  };
}

/** The thresholds a take is judged with: the pipeline's by role when the session stacks voices (default), else the solo ones. */
export const thresholdsOf = (session: Pick<SessionDoc, 'settings'>): Thresholds | undefined => (session.settings.stacked ? undefined : SOLO_THRESHOLDS);

/**
 * The target of every sung note: a note of the score (`t<index>`, or a piece of it after a split) its written note (by `target`); a
 * free note its snapped target (`snapTargets` gives them the note's own id; a piece `f3.1` takes the target of `f3`).
 */
export function noteTargets(notes: readonly SungNote[], targets: readonly TargetNote[]): Map<string, TargetNote> {
  const byIndex = new Map(targets.map((t) => [t.index, t]));
  const byId = new Map(targets.map((t) => [t.id, t]));
  const out = new Map<string, TargetNote>();
  for (const n of notes) {
    const t = n.target !== null ? byIndex.get(n.target) : (byId.get(n.id) ?? byId.get(n.id.split('.')[0]!));
    if (t !== undefined) out.set(n.id, t);
  }
  return out;
}

/** The score's pitch (cents) per sung note id, for the robot effect (`RenderJob.targets`; see `noteTargets`). */
export function pitchTargets(notes: readonly SungNote[], targets: readonly TargetNote[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, t] of noteTargets(notes, targets)) if (t.unpitched !== true && Number.isFinite(t.midi)) out[id] = t.midi * 100;
  return out;
}
