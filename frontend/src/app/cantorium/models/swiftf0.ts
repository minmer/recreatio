/**
 * 2026-12-25 — SWIFTF0 (L. Nieradzik, MIT code and weights, github.com/lars76/swift-f0 v0.3.0) AS AN F0 TRACKER OF THE CANTORIUM:
 * the live candidate of order §2.1 (14 386 parameters, 135 KB). The ONNX graph holds its own spectrogram: 16 kHz mono in, a pitch
 * (Hz) and a voicing confidence (≥ 0.5 = voiced) out for every 256 samples, frame k centred at sample 256·k. Long takes go in 30 s
 * windows with 11 frames of context before and 10 after (the receptive field), exactly as the reference package does, so the
 * result equals one pass over the whole take. Frames whose audio peaks below −60 dBFS get confidence 0 (the model answers digital
 * silence with random pitches). The result is an `F0Track` at the Cantorium's 5 ms hop (`f0Frames.ts`). Pure: runs wherever a
 * `ModelRunner` exists (the ORT worker, Node).
 */

import { HOP, type F0Track } from '../dsp/types';
import { resample } from '../dsp/resample';
import { f32, out32, type ModelRunner } from './runner';
import { frameCount, framesToTrack } from './f0Frames';

const SR = 16000;
const STEP = 256;
export const SWIFT_FMIN = 46.875;
export const SWIFT_FMAX = 2093.75;
const WINDOW = 1875;
const LEFT = 11;
const AHEAD = 10;
const SILENCE_PEAK = 1e-3;

export interface SwiftOptions {
  readonly a4?: number;
  /** Search band, Hz (clipped to the model's 46.875–2093.75 Hz). */
  readonly fmin?: number;
  readonly fmax?: number;
}

/** The model's frames of 16 kHz audio: pitch (Hz) and confidence per 256 samples. */
export async function swiftFrames(run: ModelRunner, y: Float32Array, fmin = SWIFT_FMIN, fmax = SWIFT_FMAX): Promise<{ readonly hz: Float32Array; readonly conf: Float32Array }> {
  const n = Math.max(1, Math.floor(y.length / STEP));
  const hz = new Float32Array(n);
  const conf = new Float32Array(n);
  /* Quiet takes are lifted (the model does not normalise level; below −35 dBFS peak it loses confidence). */
  let peak = 0;
  for (let i = 0; i < y.length; i += 1) peak = Math.max(peak, Math.abs(y[i]!));
  const gain = peak > 0 && peak < 0.0178 ? Math.min(100, 0.25 / peak) : 1;
  const lo = Math.max(SWIFT_FMIN, fmin), hi = Math.min(SWIFT_FMAX, fmax);
  for (let start = 0; start < n; start += WINDOW) {
    const end = Math.min(start + WINDOW, n);
    const left = Math.max(0, start - LEFT);
    const part = end < n ? y.subarray(left * STEP, Math.min(y.length, (end + AHEAD) * STEP)) : y.subarray(left * STEP);
    const audio = new Float32Array(part.length);
    for (let i = 0; i < part.length; i += 1) audio[i] = part[i]! * gain;
    const out = await run({
      audio: f32(audio, [1, audio.length]),
      fmin: f32(Float32Array.of(lo), []),
      fmax: f32(Float32Array.of(hi), [])
    });
    const p = out32(out, 'pitch'), c = out32(out, 'confidence');
    for (let k = start; k < end; k += 1) {
      hz[k] = p[k - left] ?? 0;
      conf[k] = c[k - left] ?? 0;
    }
  }
  for (let k = 0; k < n; k += 1) {
    let m = 0;
    const to = Math.min(y.length, (k + 1) * STEP);
    for (let i = k * STEP; i < to; i += 1) m = Math.max(m, Math.abs(y[i]!));
    if (m < SILENCE_PEAK) conf[k] = 0;
  }
  return { hz, conf };
}

/** SwiftF0 over a take at any rate → an `F0Track` at the 5 ms hop. */
export async function trackSwiftF0(run: ModelRunner, x: Float32Array, sr: number, options: SwiftOptions = {}): Promise<F0Track> {
  const y = sr === SR ? x : resample(x, sr, SR, { zeros: 16 });
  const { hz, conf } = await swiftFrames(run, y, options.fmin, options.fmax);
  return framesToTrack({ t0: 0, step: STEP / SR, hz, conf, threshold: 0.5 }, frameCount(x.length, sr), options.a4 ?? 440, 'swiftf0', HOP);
}
