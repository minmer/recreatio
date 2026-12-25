/**
 * 2026-12-25 — RENDER TIER C: PC-NSF-HiFiGAN (OpenVPI / DiffSinger Community, weights CC BY-NC-SA 4.0 — non-commercial, allowed by
 * the owner; order §5.2). A neural source-filter vocoder trained on ~79 h of singing that takes a mel spectrogram and an f0 curve
 * and was trained so that a NEW f0 with the ORIGINAL mel shifts the pitch while the formants stay. So: the original segment is
 * resampled to the model's 44.1 kHz, its mel is computed exactly as the model was trained (DiffSinger's `get_mel_torch`: reflect
 * pad (n_fft − hop)/2, uncentred STFT n_fft 2048 / periodic Hann 2048 / hop 512, magnitude, 128 Slaney mels 40–16 000 Hz,
 * ln(max(1e-5, ·))), the target pitch is sampled at each mel frame's centre (unvoiced frames get the pitch interpolated from their
 * voiced neighbours, as DiffSinger feeds it), the vocoder's 44.1 kHz output is resampled back, and only voiced frames are taken
 * from it — unvoiced frames keep the original (10 ms ramps). A formant shift uses DiffSinger's key-shift mel: the magnitude
 * spectrum read at f / 2^(s/12) before the mel bank. Long segments go in chunks of 256 frames with 16 frames of context.
 * Pure: needs a `ModelRunner` (the ORT worker on WebGPU; WASM works but is slower than real time).
 */

import { centsToHz } from '../dsp/types';
import { fft, hann } from '../dsp/fft';
import { resample } from '../dsp/resample';
import type { AsyncTierRenderer } from '../dsp/render/render';
import { f32, out32, type ModelRunner } from './runner';

const SR = 44100;
const N_FFT = 2048;
const HOP = 512;
const MELS = 128;
const FMIN = 40;
const FMAX = 16000;

/* Slaney's mel scale (librosa `htk=False`). */
const LOG_STEP = Math.log(6.4) / 27;
const hzToMel = (f: number): number => (f < 1000 ? (3 * f) / 200 : 15 + Math.log(f / 1000) / LOG_STEP);
const melToHz = (m: number): number => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp((m - 15) * LOG_STEP));

/** librosa's `filters.mel(sr, n_fft, n_mels, fmin, fmax)` (Slaney scale, Slaney norm): [mels × (n_fft/2 + 1)] row-major. */
export function slaneyMelBank(sr: number, nFft: number, mels: number, fmin: number, fmax: number): Float32Array {
  const bins = nFft / 2 + 1;
  const bank = new Float32Array(mels * bins);
  const lo = hzToMel(fmin), hi = hzToMel(fmax);
  const pts = Float64Array.from({ length: mels + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (mels + 1)));
  for (let m = 0; m < mels; m += 1) {
    const a = pts[m]!, b = pts[m + 1]!, c = pts[m + 2]!;
    const norm = 2 / (c - a);
    for (let k = 0; k < bins; k += 1) {
      const f = (k * sr) / nFft;
      const w = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b)));
      bank[m * bins + k] = w * norm;
    }
  }
  return bank;
}

let bankCache: Float32Array | null = null;

/**
 * The model's mel of 44.1 kHz audio: [frames × 128] row-major, frames = ⌊len / 512⌋; frame i covers the output samples
 * [512·i, 512·(i+1)). `keyshift` (semitones) moves the spectral envelope (DiffSinger's key shift).
 */
export function nsfMel(y: Float32Array, keyshift = 0): { readonly mel: Float32Array; readonly frames: number } {
  const bank = (bankCache ??= slaneyMelBank(SR, N_FFT, MELS, FMIN, FMAX));
  const bins = N_FFT / 2 + 1;
  const pad = (N_FFT - HOP) / 2;
  const frames = Math.max(1, Math.floor(y.length / HOP));
  const at = (i: number): number => {
    /* Reflect padding (torch `mode='reflect'`: the edge sample is not repeated). */
    let j = i;
    const n = y.length;
    if (n === 1) return y[0]!;
    while (j < 0 || j >= n) j = j < 0 ? -j : 2 * (n - 1) - j;
    return y[j]!;
  };
  const win = hann(N_FFT);
  const re = new Float64Array(N_FFT), im = new Float64Array(N_FFT);
  const mag = new Float64Array(bins), warped = new Float64Array(bins);
  const factor = 2 ** (keyshift / 12);
  const mel = new Float32Array(frames * MELS);
  for (let t = 0; t < frames; t += 1) {
    const start = t * HOP - pad;
    for (let i = 0; i < N_FFT; i += 1) { re[i] = at(start + i) * win[i]!; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < bins; k += 1) mag[k] = Math.hypot(re[k]!, im[k]!);
    let spec = mag;
    if (keyshift !== 0) {
      for (let k = 0; k < bins; k += 1) {
        const p = k / factor;
        const i = Math.floor(p);
        warped[k] = i + 1 < bins ? mag[i]! + (mag[i + 1]! - mag[i]!) * (p - i) : 0;
      }
      spec = warped;
    }
    for (let m = 0; m < MELS; m += 1) {
      let s = 0;
      const row = m * bins;
      for (let k = 0; k < bins; k += 1) { const w = bank[row + k]!; if (w !== 0) s += w * spec[k]!; }
      mel[t * MELS + m] = Math.log(Math.max(1e-5, s));
    }
  }
  return { mel, frames };
}

/** Pitch per mel frame (Hz) from a curve in cents at `hop` (NaN = unvoiced); unvoiced frames interpolated from voiced ones. */
function f0PerFrame(curve: Float32Array, hop: number, frames: number, a4: number): Float32Array | null {
  const f0 = new Float32Array(frames).fill(NaN);
  let voiced = 0;
  for (let i = 0; i < frames; i += 1) {
    const p = (i * HOP + HOP / 2) / SR / hop;
    const j = Math.floor(p), w = p - j;
    const a = curve[Math.min(curve.length - 1, j)] ?? NaN, b = curve[Math.min(curve.length - 1, j + 1)] ?? NaN;
    const c = Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * w : w < 0.5 ? a : b;
    if (Number.isFinite(c)) { f0[i] = centsToHz(c, a4); voiced += 1; }
  }
  if (voiced === 0) return null;
  let last = -1;
  for (let i = 0; i < frames; i += 1) {
    if (!Number.isFinite(f0[i]!)) continue;
    if (last < 0) for (let k = 0; k < i; k += 1) f0[k] = f0[i]!;
    else for (let k = last + 1; k < i; k += 1) f0[k] = f0[last]! + ((f0[i]! - f0[last]!) * (k - last)) / (i - last);
    last = i;
  }
  for (let k = last + 1; k < frames; k += 1) f0[k] = f0[last]!;
  return f0;
}

/** Run the vocoder over all frames in chunks with context; output 512 samples per frame. */
async function vocode(run: ModelRunner, mel: Float32Array, f0: Float32Array, frames: number): Promise<Float32Array> {
  const out = new Float32Array(frames * HOP);
  const chunk = 256, context = 16;
  for (let start = 0; start < frames; start += chunk) {
    const end = Math.min(frames, start + chunk);
    const from = Math.max(0, start - context), to = Math.min(frames, end + context);
    const n = to - from;
    const res = await run({
      mel: f32(mel.slice(from * MELS, to * MELS), [1, n, MELS]),
      f0: f32(f0.slice(from, to), [1, n])
    });
    const wav = out32(res, 'waveform');
    out.set(wav.subarray((start - from) * HOP, (end - from) * HOP), start * HOP);
  }
  return out;
}

export interface NsfOptions {
  /** The session's A4 (cents → Hz). */
  readonly a4?: number;
}

/**
 * One segment through PC-NSF-HiFiGAN: `segment` at `sr`, `cents` the original pitch and `target` the wanted pitch per `hop`
 * (frame j at j·hop from the segment's start, NaN = unvoiced). Returns the segment's length at `sr`.
 */
export async function renderNsf(run: ModelRunner, segment: Float32Array, sr: number, hop: number, cents: Float32Array, target: Float32Array, formantSemitones: number, options: NsfOptions = {}): Promise<Float32Array> {
  const a4 = options.a4 ?? 440;
  const y = sr === SR ? Float32Array.from(segment) : resample(segment, sr, SR);
  const { mel, frames } = nsfMel(y, formantSemitones);
  const f0 = f0PerFrame(target, hop, frames, a4);
  if (f0 === null) return Float32Array.from(segment);
  const wav = await vocode(run, mel, f0, frames);
  const back = sr === SR ? wav : resample(wav, SR, sr);
  /* Voiced frames from the vocoder, the rest from the original, 10 ms raised-cosine ramps. */
  const out = new Float32Array(segment.length);
  const ramp = Math.max(1, Math.round(0.01 * sr));
  const hopS = hop * sr;
  const voicedAt = (s: number): boolean => {
    const j = Math.round(s / hopS);
    return Number.isFinite(target[j] ?? NaN) && Number.isFinite(cents[j] ?? NaN);
  };
  const mask = new Float32Array(segment.length);
  for (let s = 0; s < segment.length; s += 1) mask[s] = s < back.length && voicedAt(s) ? 1 : 0;
  /* Smooth the mask: a moving average of length `ramp` twice (≈ raised cosine). */
  const smooth = (src: Float32Array): Float32Array => {
    const dst = new Float32Array(src.length);
    let acc = 0;
    const half = ramp >> 1;
    for (let s = -half; s < src.length + half; s += 1) {
      acc += src[s + half] ?? 0;
      acc -= src[s - half - 1] ?? 0;
      if (s >= 0 && s < src.length) dst[s] = acc / (2 * half + 1);
    }
    return dst;
  };
  const w = smooth(smooth(mask));
  for (let s = 0; s < segment.length; s += 1) {
    const v = s < back.length ? back[s]! : 0;
    out[s] = w[s]! * v + (1 - w[s]!) * segment[s]!;
  }
  return out;
}

/** Tier C as the render frame's `AsyncTierRenderer` (`dsp/render/render.ts`), bound to one session; the A4 the frame passes wins over `options.a4`. */
export function nsfHifiganTier(run: ModelRunner, options: NsfOptions = {}): AsyncTierRenderer {
  return (segment, sr, hop, cents, target, formantSemitones, a4) => renderNsf(run, segment, sr, hop, cents, target, formantSemitones, a4 === undefined ? options : { ...options, a4 });
}
