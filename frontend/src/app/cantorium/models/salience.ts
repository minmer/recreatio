/**
 * 2026-12-25 — THE SALIENCE TRACKERS: FCPE (CN_ChiTu, MIT — the offline candidate of order §2.1), RMVPE (Wei et al. 2023, weights
 * of the RVC project, MIT — the opt-in "most robust" mode) and CREPE tiny (Kim et al. 2018, MIT). All three answer a 360-bin
 * pitch salience every 10 ms of 16 kHz audio; the ONNX exports (Scicom, MIT) hold each model's own front end. Decoding is the one
 * the models ship with: the salience-weighted mean of the 9 bins around the peak; the peak is the confidence, the voicing
 * threshold the one chosen on PTDB-TUG for the lowest F0 frame error. Besides the track, the local maxima of the salience become
 * `F0Candidates` for the octave repair with a score-informed prior (`dsp/f0.ts`). Long takes go in 30 s chunks with 1 s of context
 * on both sides. Pure: runs wherever a `ModelRunner` exists.
 */

import { HOP, hzToCents, type F0Candidate, type F0Candidates, type F0Track } from '../dsp/types';
import { resample } from '../dsp/resample';
import { f32, out32, type ModelRunner } from './runner';
import { candidatesToTrack, frameCount, framesToTrack } from './f0Frames';

export type SalienceModel = 'fcpe' | 'rmvpe' | 'crepe-tiny';

const SR = 16000;
const STEP = 160;
const BINS = 360;

/** Bin centres in cents above 10 Hz. */
const crepeBins = (): Float64Array => Float64Array.from({ length: BINS }, (_, k) => 1997.3794084376191 + 20 * k);
const fcpeBins = (): Float64Array => {
  const lo = 1200 * Math.log2(32.7 / 10), hi = 1200 * Math.log2(1975.5 / 10);
  return Float64Array.from({ length: BINS }, (_, k) => lo + ((hi - lo) * k) / (BINS - 1));
};

interface Spec {
  readonly bins: Float64Array;
  /** Time of frame 0, seconds. */
  readonly t0: number;
  readonly threshold: number;
  /** CREPE takes cut frames, the others the audio. */
  readonly framed: boolean;
}

const SPECS: Readonly<Record<SalienceModel, Spec>> = {
  fcpe: { bins: fcpeBins(), t0: 0.005, threshold: 0.33, framed: false },
  rmvpe: { bins: crepeBins(), t0: 0, threshold: 0.35, framed: false },
  'crepe-tiny': { bins: crepeBins(), t0: 0, threshold: 0.58, framed: true }
};

/** Salience-weighted mean of the bins within 4 of `peak` (cents above 10 Hz). */
function localAverage(sal: Float32Array, row: number, peak: number, bins: Float64Array): number {
  let sw = 0, s = 0;
  for (let k = Math.max(0, peak - 4); k <= Math.min(BINS - 1, peak + 4); k += 1) {
    const w = Math.max(0, sal[row + k]!);
    sw += w;
    s += w * bins[k]!;
  }
  return sw > 0 ? s / sw : bins[peak]!;
}

/** Decode a salience matrix [frames × 360]: pitch (Hz), confidence, and up to 4 candidates per frame (cents on the MIDI scale). */
export function decodeSalience(sal: Float32Array, frames: number, model: SalienceModel, a4 = 440): { readonly hz: Float32Array; readonly conf: Float32Array; readonly candidates: (readonly F0Candidate[])[] } {
  const { bins } = SPECS[model];
  const hz = new Float32Array(frames);
  const conf = new Float32Array(frames);
  const candidates: (readonly F0Candidate[])[] = new Array(frames);
  for (let t = 0; t < frames; t += 1) {
    const row = t * BINS;
    let best = 0;
    for (let k = 1; k < BINS; k += 1) if (sal[row + k]! > sal[row + best]!) best = k;
    conf[t] = sal[row + best]!;
    hz[t] = 10 * 2 ** (localAverage(sal, row, best, bins) / 1200);
    /* Local maxima at least 100 ct apart, strongest first. */
    const peaks: F0Candidate[] = [];
    for (let k = 0; k < BINS; k += 1) {
      const v = sal[row + k]!;
      if (v < 0.05 || (k > 0 && sal[row + k - 1]! > v) || (k < BINS - 1 && sal[row + k + 1]! >= v)) continue;
      peaks.push({ cents: hzToCents(10 * 2 ** (localAverage(sal, row, k, bins) / 1200), a4), p: v });
    }
    peaks.sort((a, b) => b.p - a.p);
    const kept: F0Candidate[] = [];
    for (const c of peaks) if (kept.length < 4 && kept.every((k) => Math.abs(k.cents - c.cents) >= 100)) kept.push(c);
    candidates[t] = kept;
  }
  return { hz, conf, candidates };
}

/** CREPE's framing: the audio zero-padded 512 on each side, 1024-sample frames every 160 samples. */
function crepeFrames(y: Float32Array, from: number, count: number): Float32Array {
  const out = new Float32Array(count * 1024);
  for (let f = 0; f < count; f += 1) {
    const c = (from + f) * STEP - 512;
    for (let i = 0; i < 1024; i += 1) out[f * 1024 + i] = y[c + i] ?? 0;
  }
  return out;
}

/** The salience of 16 kHz audio, frames 0 … ⌊N/160⌋, in 30 s chunks with 1 s of context each side. */
async function salienceOf(run: ModelRunner, y: Float32Array, model: SalienceModel): Promise<{ readonly sal: Float32Array; readonly frames: number }> {
  const frames = Math.floor(y.length / STEP) + 1;
  const sal = new Float32Array(frames * BINS);
  const chunk = 3000, context = 100;
  for (let start = 0; start < frames; start += chunk) {
    const end = Math.min(frames, start + chunk);
    if (SPECS[model].framed) {
      for (let b = start; b < end; b += 1024) {
        const count = Math.min(1024, end - b);
        const out = out32(await run({ frames: f32(crepeFrames(y, b, count), [count, 1024]) }), 'salience');
        sal.set(out.subarray(0, count * BINS), b * BINS);
      }
      continue;
    }
    const from = Math.max(0, start - context);
    const to = Math.min(frames, end + context);
    const audio = y.slice(from * STEP, Math.min(y.length, to * STEP));
    const out = out32(await run({ audio: f32(audio, [1, audio.length]) }), 'salience');
    const got = Math.floor(audio.length / STEP) + 1;
    for (let f = start; f < end; f += 1) {
      const local = Math.min(got - 1, f - from);
      sal.set(out.subarray(local * BINS, local * BINS + BINS), f * BINS);
    }
  }
  return { sal, frames };
}

/** One of the salience trackers over a take at any rate → the track at the 5 ms hop and the candidates for the octave repair. */
export async function trackSalience(model: SalienceModel, run: ModelRunner, x: Float32Array, sr: number, a4 = 440): Promise<{ readonly track: F0Track; readonly candidates: F0Candidates }> {
  const y = sr === SR ? x : resample(x, sr, SR, { zeros: 16 });
  const { sal, frames } = await salienceOf(run, y, model);
  const { hz, conf, candidates } = decodeSalience(sal, frames, model, a4);
  const spec = SPECS[model];
  const count = frameCount(x.length, sr);
  return {
    track: framesToTrack({ t0: spec.t0, step: STEP / SR, hz, conf, threshold: spec.threshold }, count, a4, model, HOP),
    candidates: candidatesToTrack(spec.t0, STEP / SR, candidates, count, HOP)
  };
}
