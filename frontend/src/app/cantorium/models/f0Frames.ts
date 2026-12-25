/**
 * 2026-12-25 — A NEURAL TRACKER'S FRAMES ONTO THE CANTORIUM'S HOP: the models answer every 10 ms (FCPE, RMVPE, CREPE) or 16 ms
 * (SwiftF0) at their own frame times; the Cantorium's `F0Track` has a 5 ms hop starting at 0 (`dsp/types.ts`). Pitch is
 * interpolated in cents between two voiced model frames only — never through an unvoiced frame (order §2.1: "unvoiced frames
 * stay unvoiced"). `voiced` is the model's confidence calibrated so its own voicing threshold maps to 0.5; `conf` is the raw
 * confidence. Pure.
 */

import { HOP, hzToCents, type F0Candidate, type F0Candidates, type F0Track } from '../dsp/types';

export interface ModelFrames {
  /** Time of frame 0, seconds. */
  readonly t0: number;
  /** Frame step, seconds. */
  readonly step: number;
  /** Pitch per frame, Hz (≤ 0 or NaN: none). */
  readonly hz: ArrayLike<number>;
  /** Confidence per frame. */
  readonly conf: ArrayLike<number>;
  /** Confidence at which the model calls a frame voiced. */
  readonly threshold: number;
}

/** The confidence as a voicing probability: the threshold → 0.5, 1 → 1, 0 → 0, linear on both sides. */
export const calibrate = (c: number, threshold: number): number =>
  !(c > 0) ? 0 : c >= threshold ? Math.min(1, 0.5 + (0.5 * (c - threshold)) / Math.max(1e-9, 1 - threshold)) : (0.5 * c) / threshold;

/** Frames of a model → an `F0Track` with `count` frames at `hop`. */
export function framesToTrack(f: ModelFrames, count: number, a4: number, source: string, hop = HOP): F0Track {
  const cents = new Float32Array(count).fill(NaN);
  const voiced = new Float32Array(count);
  const conf = new Float32Array(count);
  const n = f.hz.length;
  const ok = (i: number): boolean => i >= 0 && i < n && f.conf[i]! >= f.threshold && f.hz[i]! > 0;
  const cv = (i: number): number => hzToCents(f.hz[i]!, a4);
  for (let j = 0; j < count; j += 1) {
    const p = (j * hop - f.t0) / f.step;
    const i0 = Math.floor(p);
    const w = p - i0;
    const a = Math.max(0, Math.min(n - 1, i0));
    const b = Math.max(0, Math.min(n - 1, i0 + 1));
    const ca = f.conf[a]!, cb = f.conf[b]!;
    const c = ca + (cb - ca) * Math.max(0, Math.min(1, w));
    conf[j] = c;
    voiced[j] = calibrate(c, f.threshold);
    const near = w < 0.5 ? a : b;
    if (ok(a) && ok(b)) cents[j] = cv(a) + (cv(b) - cv(a)) * Math.max(0, Math.min(1, w));
    else if (ok(near)) cents[j] = cv(near);
  }
  return { hop, a4, cents, voiced, conf, source };
}

/** Candidates per model frame (cents on the MIDI scale) → per track frame, from the nearest model frame. */
export function candidatesToTrack(t0: number, step: number, frames: readonly (readonly F0Candidate[])[], count: number, hop = HOP): F0Candidates {
  const out: (readonly F0Candidate[])[] = new Array(count);
  for (let j = 0; j < count; j += 1) {
    const i = Math.round((j * hop - t0) / step);
    out[j] = frames[Math.max(0, Math.min(frames.length - 1, i))] ?? [];
  }
  return { hop, frames: out };
}

/** How many track frames a take of `samples` at `sr` has (frame 0 at 0, the last one at or before the end). */
export const frameCount = (samples: number, sr: number, hop = HOP): number => Math.floor(samples / sr / hop + 1e-9) + 1;
