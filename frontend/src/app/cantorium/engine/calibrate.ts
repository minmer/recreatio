/**
 * 2026-12-25 — LATENCY, DRIFT AND BLEED, THE ARITHMETIC (documentation/CANTORIUM.md "Recording engine", order §1.3/§1.6): the
 * calibration plays a maximal-length sequence through the output and records it through a loopback cable (or the headphone held
 * to the microphone); the measured delay between the frame it was scheduled at and the frame it came back at is the round trip —
 * five runs, median and spread (`dsp/latency.ts` does the correlation). A 60 s test of seeded noise measures the clock drift
 * between two devices. After every take, the headphone mix that was played is correlated with the take: above 5 % a warning,
 * above 15 % a clear one, and the adaptive bleed removal is offered. Also the device profile built from the results. Pure.
 */

import { bleedCorrelation, estimateDrift, estimateLatency, summarizeRuns, type LatencyRun } from '../dsp/latency';
import type { DeviceProfile } from '../store/model';
import { mixDown, type MixSource } from './headphoneMix';
import { SPREAD_WARN_MS } from './ready';

export const CALIBRATION_RUNS = 5;
/** 2^14 − 1 = 16 383 samples, about a third of a second at 48 kHz. */
export const MLS_ORDER = 14;
/** How long to keep recording after the signal ends (the largest round trip expected), s. */
export const MAX_LATENCY_S = 0.5;
export const DRIFT_TEST_S = 60;
/** Runs needed for a calibration to count. */
export const MIN_RUNS = 3;

export const BLEED_MILD = 0.05;
export const BLEED_CLEAR = 0.15;

/** Align a capture to the frame a signal was scheduled at: the part of `captured` from that frame on (zero-padded if it began later). */
function fromFrame(captured: Float32Array, capturedStart: number, playedStart: number): Float32Array {
  const offset = playedStart - capturedStart;
  if (offset >= 0) return captured.subarray(Math.min(offset, captured.length));
  const out = new Float32Array(captured.length - offset);
  out.set(captured, -offset);
  return out;
}

/**
 * One run: `played` was scheduled at context frame `playedStart`; `captured` is the recording whose first sample is context
 * frame `capturedStart`. The delay found is the round trip.
 */
export function latencyFromCapture(played: Float32Array, captured: Float32Array, capturedStart: number, playedStart: number, sr: number): LatencyRun {
  return estimateLatency(played, fromFrame(captured, capturedStart, playedStart), sr);
}

/** The clock drift from the 60 s test (same frame bookkeeping). */
export function driftFromCapture(played: Float32Array, captured: Float32Array, capturedStart: number, playedStart: number, sr: number): { readonly ppm: number; readonly confidence: number } {
  return estimateDrift(played, fromFrame(captured, capturedStart, playedStart), sr);
}

/** The drift test signal: seeded white noise at −12 dBFS (not periodic, so the correlation has one answer). */
export function driftSignal(sr: number, seconds = DRIFT_TEST_S, seed = 0x2545f491): Float32Array {
  const out = new Float32Array(Math.round(sr * seconds));
  let s = seed >>> 0;
  const g = 0.25 * Math.sqrt(3);
  for (let i = 0; i < out.length; i += 1) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    out[i] = ((s / 4294967296) * 2 - 1) * g;
  }
  /* 10 ms fades. */
  const f = Math.min(out.length >> 1, Math.round(sr * 0.01));
  for (let i = 0; i < f; i += 1) { const w = i / f; out[i] = out[i]! * w; out[out.length - 1 - i] = out[out.length - 1 - i]! * w; }
  return out;
}

export type CalibrationVerdict = 'good' | 'unsteady' | 'unclear';

export interface CalibrationResult {
  readonly latencyMs: number;
  readonly samples: number;
  readonly spreadMs: number;
  readonly used: number;
  readonly runs: readonly LatencyRun[];
  readonly verdict: CalibrationVerdict;
  /** i18n key (`cantoriumEngine.calibration.*`) and values. */
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
}

/** The runs summarised: good with at least three clear runs within 1 ms; unsteady when they spread more; unclear without three. */
export function summarizeCalibration(runs: readonly LatencyRun[]): CalibrationResult {
  const s = summarizeRuns(runs);
  const verdict: CalibrationVerdict = s.used < MIN_RUNS ? 'unclear' : s.spreadMs > SPREAD_WARN_MS ? 'unsteady' : 'good';
  return {
    latencyMs: s.ms, samples: s.samples, spreadMs: s.spreadMs, used: s.used, runs, verdict, key: `cantoriumEngine.calibration.${verdict}`,
    values: { ms: Math.round(s.ms * 10) / 10, spread: Math.round(s.spreadMs * 100) / 100, used: s.used, runs: runs.length }
  };
}

export interface ProfileDevices {
  readonly inputId: string;
  readonly inputLabel: string;
  readonly outputId: string;
  readonly outputLabel: string;
  readonly channel: number;
  readonly sampleRate: number;
  readonly bufferSize: number;
}

export function makeProfile(d: ProfileDevices, result: CalibrationResult, driftPpm = 0, now = new Date()): DeviceProfile {
  return {
    inputId: d.inputId, inputLabel: d.inputLabel, outputId: d.outputId, outputLabel: d.outputLabel, channel: d.channel, sampleRate: d.sampleRate,
    bufferSize: d.bufferSize, latencyMs: result.latencyMs, spreadMs: result.spreadMs, driftPpm, measuredAt: now.toISOString()
  };
}

/* -- bleed -------------------------------------------------------------------------------------------------------------------- */

export type BleedLevel = 'none' | 'mild' | 'clear';

export interface BleedResult {
  readonly correlation: number;
  readonly lagSamples: number;
  readonly level: BleedLevel;
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
}

/** What the headphones played during a take, aligned sample by sample with it (`takeAt`: the take's session time, latency off). */
export const playedDuring = (sources: readonly MixSource[], sr: number, takeAt: number, length: number): Float32Array =>
  mixDown(sources, sr, takeAt, length, true)[0]!;

/** The bleed check after a take. */
export function bleedCheck(take: Float32Array, played: Float32Array, sr: number): BleedResult {
  let energy = 0;
  for (let i = 0; i < played.length; i += 1) energy += played[i]! * played[i]!;
  const silent = energy < 1e-9;
  const b = silent ? { correlation: 0, lagSamples: 0 } : bleedCorrelation(take, played, sr);
  const level: BleedLevel = b.correlation >= BLEED_CLEAR ? 'clear' : b.correlation >= BLEED_MILD ? 'mild' : 'none';
  return {
    correlation: b.correlation, lagSamples: b.lagSamples, level, key: `cantoriumEngine.bleed.${level}`,
    values: { percent: Math.round(b.correlation * 1000) / 10, ms: Math.round((b.lagSamples / sr) * 10000) / 10 }
  };
}
