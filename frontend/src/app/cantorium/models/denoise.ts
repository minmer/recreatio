/**
 * 2026-12-25 — DENOISE WITH DEEPFILTERNET3 (H. Schröter et al., Interspeech 2023; code and weights MIT OR Apache-2.0, v0.5.6 — the
 * model path of order §6.1 step 2; the Cantorium's own spectral gating, `dsp/mix/denoise.ts`, is the fallback). The official ONNX
 * export holds the three networks (encoder, ERB decoder, deep-filter decoder); everything around them is written here after the
 * reference implementation (libDF and `df/enhance.py`, MIT OR Apache-2.0):
 *
 *   - STFT at 48 kHz, 960-point frames every 480 samples, the Vorbis window, analysis scaled by 1/960 (libDF's `wnorm`), overlap-add
 *     synthesis with the same window — perfect reconstruction with 480 samples of delay;
 *   - features: 32 ERB bands (mean power → dB → exponential mean normalisation, alpha 0.99, state from −60 to −90 dB, ÷ 40) and the
 *     first 96 bins as a complex spectrum divided by the square root of an exponential mean of their magnitude (state 0.001 →
 *     0.0001); both moved two frames earlier (the model's convolution look-ahead);
 *   - the ERB mask on every bin, then deep filtering of order 5 with 2 frames look-ahead on the first 96 bins (from the noisy
 *     spectrum), the ERB-masked bins above;
 *   - an attenuation limit (default 12 dB — order §6.1: "never more than about 10–12 dB by default"): noisy·lim + enhanced·(1 − lim).
 *
 * Long takes go in chunks of 10 s with 1 s of warm-up before and 0.1 s after (the recurrent layers start from zero in each chunk;
 * the normalisation runs over the whole take). Pure: three `ModelRunner`s (the ORT worker; Node in the checks).
 */

import { fftMixed } from './fftMixed';
import { resample } from '../dsp/resample';
import { f32, out32, type ModelRunner } from './runner';

const SR = 48000;
const N = 960;
const H = 480;
const BINS = N / 2 + 1;
const ERB = 32;
const DF = 96;
const ORDER = 5;
const DF_AHEAD = 2;
const CONV_AHEAD = 2;
const ALPHA = 0.99;

/** The three networks of the export. */
export interface DfnRunners {
  readonly enc: ModelRunner;
  readonly erbDec: ModelRunner;
  readonly dfDec: ModelRunner;
}

export interface DenoiseOptions {
  /** Most the noise is lowered, dB (0 or ≥ 100: no limit). */
  readonly attenLimDb?: number;
  /** Frames per model run (100 per second). */
  readonly chunkFrames?: number;
}

const freq2erb = (f: number): number => 9.265 * Math.log1p(f / (24.7 * 9.265));
const erb2freq = (n: number): number => 24.7 * 9.265 * (Math.exp(n / 9.265) - 1);

/** libDF's `erb_fb`: bins per ERB band (at least 2), summing to 481. */
export function erbWidths(): number[] {
  const width = SR / N;
  const lo = freq2erb(0), hi = freq2erb(SR / 2);
  const step = (hi - lo) / ERB;
  const out: number[] = [];
  let prev = 0, over = 0;
  for (let i = 1; i <= ERB; i += 1) {
    const fb = Math.round(erb2freq(lo + i * step) / width);
    let n = fb - prev - over;
    if (n < 2) { over = 2 - n; n = 2; } else over = 0;
    out.push(n);
    prev = fb;
  }
  out[ERB - 1] = out[ERB - 1]! + 1;
  const extra = out.reduce((a, b) => a + b, 0) - BINS;
  if (extra > 0) out[ERB - 1] = out[ERB - 1]! - extra;
  return out;
}

/** The Vorbis window sin(π/2 · sin²(π(n + ½)/N)). */
function vorbis(): Float64Array {
  return Float64Array.from({ length: N }, (_, i) => { const s = Math.sin((Math.PI * (i + 0.5)) / N); return Math.sin(0.5 * Math.PI * s * s); });
}

/** STFT of the whole signal (libDF's streaming analysis): frames ⌈len / 480⌉, re/im [frames × 481]. */
function analysis(x: Float32Array, win: Float64Array): { readonly re: Float32Array; readonly im: Float32Array; readonly frames: number } {
  const frames = Math.ceil(x.length / H);
  const re = new Float32Array(frames * BINS), im = new Float32Array(frames * BINS);
  const br = new Float64Array(N), bi = new Float64Array(N);
  for (let t = 0; t < frames; t += 1) {
    /* The window's first half on the previous hop, the second on this one. */
    for (let i = 0; i < N; i += 1) { const s = (t - 1) * H + i; br[i] = (s >= 0 && s < x.length ? x[s]! : 0) * win[i]!; bi[i] = 0; }
    fftMixed(br, bi);
    for (let k = 0; k < BINS; k += 1) { re[t * BINS + k] = br[k]! / N; im[t * BINS + k] = bi[k]! / N; }
  }
  return { re, im, frames };
}

/** Overlap-add synthesis: output sample s of frame t lies at (t − 1)·480 + s; returns `len` samples from the start. */
function synthesis(re: Float32Array, im: Float32Array, frames: number, win: Float64Array, len: number): Float32Array {
  const out = new Float32Array(len);
  const br = new Float64Array(N), bi = new Float64Array(N);
  for (let t = 0; t < frames; t += 1) {
    for (let k = 0; k < BINS; k += 1) { br[k] = re[t * BINS + k]!; bi[k] = im[t * BINS + k]!; }
    for (let k = 1; k < N / 2; k += 1) { br[N - k] = br[k]!; bi[N - k] = -bi[k]!; }
    bi[0] = 0; bi[N / 2] = 0;
    fftMixed(br, bi, true);
    for (let i = 0; i < N; i += 1) {
      const s = (t - 1) * H + i;
      if (s >= 0 && s < len) out[s] = out[s]! + br[i]! * N * win[i]!;
    }
  }
  return out;
}

/** The model's input features over the whole spectrum, already shifted by the convolution look-ahead. */
function features(re: Float32Array, im: Float32Array, frames: number, widths: readonly number[]): { readonly erb: Float32Array; readonly spec: Float32Array } {
  const erb = new Float32Array(frames * ERB);
  const spec = new Float32Array(2 * frames * DF);
  const mean = Float64Array.from({ length: ERB }, (_, i) => -60 + (-30 * i) / (ERB - 1));
  const unit = Float64Array.from({ length: DF }, (_, i) => 0.001 + (-0.0009 * i) / (DF - 1));
  for (let t = 0; t < frames; t += 1) {
    const dst = t - CONV_AHEAD;
    let k = 0;
    for (let b = 0; b < ERB; b += 1) {
      let p = 0;
      for (let j = 0; j < widths[b]!; j += 1, k += 1) { const r = re[t * BINS + k]!, i = im[t * BINS + k]!; p += r * r + i * i; }
      const db = 10 * Math.log10(p / widths[b]! + 1e-10);
      mean[b] = db * (1 - ALPHA) + mean[b]! * ALPHA;
      if (dst >= 0) erb[dst * ERB + b] = (db - mean[b]!) / 40;
    }
    for (let f = 0; f < DF; f += 1) {
      const r = re[t * BINS + f]!, i = im[t * BINS + f]!;
      unit[f] = Math.hypot(r, i) * (1 - ALPHA) + unit[f]! * ALPHA;
      const s = Math.sqrt(unit[f]!);
      if (dst >= 0) { spec[dst * DF + f] = r / s; spec[(frames + dst) * DF + f] = i / s; }
    }
  }
  return { erb, spec };
}

/** The mask and the deep-filter coefficients for frames [from, to) of the shifted features. */
async function runModel(m: DfnRunners, erb: Float32Array, spec: Float32Array, frames: number, from: number, to: number): Promise<{ readonly mask: Float32Array; readonly coefs: Float32Array }> {
  const n = to - from;
  const fe = erb.slice(from * ERB, to * ERB);
  const fs = new Float32Array(2 * n * DF);
  fs.set(spec.subarray(from * DF, to * DF), 0);
  fs.set(spec.subarray((frames + from) * DF, (frames + to) * DF), n * DF);
  const enc = await m.enc({ feat_erb: f32(fe, [1, 1, n, ERB]), feat_spec: f32(fs, [1, 2, n, DF]) });
  const take = (name: string) => { const o = enc[name]; if (o === undefined) throw new Error(`deepfilternet3: no ${name}`); return o; };
  const dec = await m.erbDec({ emb: take('emb'), e3: take('e3'), e2: take('e2'), e1: take('e1'), e0: take('e0') });
  const df = await m.dfDec({ emb: take('emb'), c0: take('c0') });
  return { mask: out32(dec, 'm'), coefs: out32(df, 'coefs') };
}

/** Denoise a take (any rate; the model works at 48 kHz). The result has the input's length and timing. */
export async function denoiseDfn(m: DfnRunners, x: Float32Array, sr: number, options: DenoiseOptions = {}): Promise<Float32Array> {
  const y = sr === SR ? x : resample(x, sr, SR);
  const win = vorbis();
  const widths = erbWidths();
  /* One frame of zeros after the end, so the last samples come out of the overlap-add (as `enhance(pad=True)`). */
  const padded = new Float32Array(y.length + N);
  padded.set(y);
  const { re, im, frames } = analysis(padded, win);
  const { erb, spec } = features(re, im, frames, widths);
  const outRe = new Float32Array(re.length), outIm = new Float32Array(im.length);
  const atten = options.attenLimDb ?? 12;
  const lim = atten <= 0 || atten >= 100 ? 0 : 10 ** (-Math.abs(atten) / 20);
  const chunk = options.chunkFrames ?? 1000;
  const warm = 100, tail = 10;
  const bandOf = new Uint8Array(BINS);
  for (let b = 0, k = 0; b < ERB; b += 1) for (let j = 0; j < widths[b]!; j += 1, k += 1) bandOf[k] = b;
  for (let start = 0; start < frames; start += chunk) {
    const end = Math.min(frames, start + chunk);
    const from = Math.max(0, start - warm), to = Math.min(frames, end + tail);
    const { mask, coefs } = await runModel(m, erb, spec, frames, from, to);
    for (let t = start; t < end; t += 1) {
      const lt = t - from;
      for (let k = 0; k < BINS; k += 1) {
        const at = t * BINS + k;
        let yr: number, yi: number;
        if (k < DF) {
          yr = 0; yi = 0;
          for (let o = 0; o < ORDER; o += 1) {
            const src = t + o - (ORDER - 1 - DF_AHEAD);
            if (src < 0 || src >= frames) continue;
            const xr = re[src * BINS + k]!, xi = im[src * BINS + k]!;
            const c = ((lt * DF + k) * ORDER + o) * 2;
            const cr = coefs[c]!, ci = coefs[c + 1]!;
            yr += xr * cr - xi * ci;
            yi += xr * ci + xi * cr;
          }
        } else {
          const g = mask[lt * ERB + bandOf[k]!]!;
          yr = re[at]! * g; yi = im[at]! * g;
        }
        outRe[at] = re[at]! * lim + yr * (1 - lim);
        outIm[at] = im[at]! * lim + yi * (1 - lim);
      }
    }
  }
  /* Frames are placed where they were taken, so the streaming loop's delay of n_fft − hop = 480 samples is already undone. */
  const out = synthesis(outRe, outIm, frames, win, y.length);
  if (sr === SR) return out;
  const back = new Float32Array(x.length);
  back.set(resample(out, SR, sr).subarray(0, x.length));
  return back;
}
