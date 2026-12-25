/**
 * 2026-12-25 — WHAT THE RECORD BUTTON ASKS FOR (documentation/CANTORIUM.md "Recording engine", order §1.5): the take request built
 * from the screen's choices — from the playhead, or the loop region for punch and cycle; the session's count-in and pre-roll (the
 * pre-roll on whole beats, never before the music's start); a reference tone before the count-in; the passes of a cycle — and the
 * small arithmetic around a take: the session time of a moment of the take (latency off), a device profile when nothing was
 * calibrated, the take numbers of a track's lanes, the auto-stop choices. The engine plans and plays it (`engine/transport.ts`
 * `planTake`, `engine/takeRun.ts`). Pure.
 */

import type { Score } from '../../../music/score/score';
import { countInSeconds, preRollOnBeat } from '../../engine/headphoneMix';
import { sessionAt, type TakePlan, type TakeRequest } from '../../engine/transport';
import type { DeviceProfile, SessionSettings } from '../../store/model';
import type { LoopRegion } from '../session/transport';

/** The reference tone before the count-in, seconds. */
const REFERENCE_S = 1.2;
/** Auto-stop after this many seconds of silence (0: off). */
export const SILENCE_CHOICES: readonly number[] = [0, 2, 4, 8];
/** Passes a cycle may be limited to (0: until stopped). */
export const PASS_CHOICES: readonly number[] = [0, 2, 3, 4, 6, 8];

interface RecordChoices {
  /** The playhead (session seconds). */
  readonly from: number;
  readonly loop: LoopRegion | null;
  readonly punch: boolean;
  readonly cycle: boolean;
  /** Cycle passes (0: until stopped). */
  readonly passes: number;
  readonly reference: boolean;
}

/** The take request of the record button. Punch and cycle need the loop region (without one they are off). Pure. */
export function requestFor(score: Score, end: number, settings: Pick<SessionSettings, 'preRollS' | 'countInBars'>, c: RecordChoices): TakeRequest {
  const region = (c.punch || c.cycle) && c.loop !== null ? c.loop : null;
  const from = Math.max(0, region?.from ?? c.from);
  const preRollS = Math.min(preRollOnBeat(score, from, Math.max(0, settings.preRollS)), from);
  const countInS = settings.countInBars > 0 ? countInSeconds(score, from - preRollS, settings.countInBars) : 0;
  return {
    from, to: region?.to ?? null, end, preRollS, countInS, referenceS: c.reference ? REFERENCE_S : 0,
    punch: c.punch && region !== null, cycle: c.cycle && region !== null && !c.punch,
    ...(c.cycle && c.passes > 0 ? { passes: c.passes } : {})
  };
}

/**
 * The session time of the moment `x` seconds into a take (what was being played when that sample was sung): `startAt` the take's
 * first sample in context time, `t0` the plan's start, latency off. Pure.
 */
export const sessionTimeOfTake = (plan: TakePlan, t0: number, startAt: number, latencyMs: number, x: number): number =>
  sessionAt(plan, startAt - t0 + x - latencyMs / 1000).session;

/** Devices recorded without a calibration: the browser's latency hint, no spread, no drift, no date. Pure. */
export function uncalibratedProfile(
  d: { readonly inputId: string | null; readonly inputLabel?: string; readonly outputId: string | null; readonly outputLabel?: string; readonly channel: number },
  sampleRate: number, latencyMs: number, bufferSize = 128
): DeviceProfile {
  return {
    inputId: d.inputId ?? 'default', inputLabel: d.inputLabel ?? '', outputId: d.outputId ?? 'default', outputLabel: d.outputLabel ?? '', channel: d.channel,
    sampleRate, bufferSize, latencyMs: Math.max(0, latencyMs), spreadMs: 0, driftPpm: 0, measuredAt: ''
  };
}

/** A profile measured by the calibration (an uncalibrated one has no date). Pure. */
export const isCalibrated = (p: DeviceProfile): boolean => p.measuredAt !== '';

/** Take numbers by id: the order of recording on the track, 1 for the first. Pure. */
export function takeNumbers(takes: readonly { readonly id: string; readonly doc: { readonly recordedAt: string } }[]): ReadonlyMap<string, number> {
  const sorted = [...takes].sort((a, b) => (a.doc.recordedAt < b.doc.recordedAt ? -1 : a.doc.recordedAt > b.doc.recordedAt ? 1 : 0));
  return new Map(sorted.map((t, i) => [t.id, i + 1]));
}
