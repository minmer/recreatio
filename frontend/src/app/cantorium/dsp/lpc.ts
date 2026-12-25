/**
 * 2026-12-25 — LINEAR PREDICTION AND FORMANTS: Levinson–Durbin on a windowed, pre-emphasised frame, and the formants as the peaks
 * of the LPC envelope (refined with a parabola), the textbook method (Markel & Gray 1976). Used by the render quality gates and the
 * formant checks (`scripts/cantorium/render.mjs`, `world.mjs`). Pure, runs in workers and in Node.
 */

import { fft, nextPow2 } from './fft';
import { resample } from './resample';

/** LPC coefficients a[0..order] (a[0] = 1) of `x[from, from+n)`, Hann-windowed after pre-emphasis; the prediction error in `error`. */
export function lpc(x: Float32Array, from: number, n: number, order: number): { readonly a: Float64Array; readonly error: number } {
  const w = new Float64Array(n);
  let prev = from > 0 ? x[from - 1]! : 0;
  for (let i = 0; i < n; i++) {
    const v = x[from + i] ?? 0;
    w[i] = (v - 0.97 * prev) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    prev = v;
  }
  const r = new Float64Array(order + 1);
  for (let k = 0; k <= order; k++) {
    let s = 0;
    for (let i = k; i < n; i++) s += w[i]! * w[i - k]!;
    r[k] = s;
  }
  r[0] = r[0]! * (1 + 1e-9) + 1e-12;
  const a = new Float64Array(order + 1);
  a[0] = 1;
  let error = r[0]!;
  const tmp = new Float64Array(order + 1);
  for (let i = 1; i <= order; i++) {
    let acc = r[i]!;
    for (let j = 1; j < i; j++) acc += a[j]! * r[i - j]!;
    const k = -acc / error;
    tmp.set(a);
    for (let j = 1; j < i; j++) a[j] = tmp[j]! + k * tmp[i - j]!;
    a[i] = k;
    error *= 1 - k * k;
  }
  return { a, error };
}

/**
 * The first `count` formants (Hz) of a voiced stretch: the signal is resampled to 11 025 Hz, LPC of order 12 on frames of 30 ms,
 * the envelope's peaks above 150 Hz averaged over the frames (median per formant). NaN where a formant was not found.
 */
export function lpcFormants(x: Float32Array, sr: number, from: number, to: number, count = 3): number[] {
  const rate = 11025;
  const part = x.subarray(Math.max(0, Math.floor(from * sr)), Math.min(x.length, Math.ceil(to * sr)));
  const y = sr === rate ? Float32Array.from(part) : resample(part, sr, rate);
  const n = Math.round(0.03 * rate);
  const hop = Math.round(0.01 * rate);
  const order = 12;
  const size = nextPow2(1024);
  const found: number[][] = Array.from({ length: count }, () => []);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let at = 0; at + n <= y.length; at += hop) {
    const { a } = lpc(y, at, n, order);
    re.fill(0); im.fill(0);
    for (let i = 0; i <= order; i++) re[i] = a[i]!;
    fft(re, im, false);
    const half = size / 2;
    const env = new Float64Array(half);
    for (let i = 0; i < half; i++) env[i] = -Math.log(re[i]! * re[i]! + im[i]! * im[i]! + 1e-20);
    const peaks: number[] = [];
    const low = Math.ceil((150 / rate) * size);
    for (let i = Math.max(1, low); i < half - 1 && peaks.length < count; i++) {
      if (env[i]! > env[i - 1]! && env[i]! >= env[i + 1]!) {
        const d = env[i - 1]! - 2 * env[i]! + env[i + 1]!;
        const shift = d === 0 ? 0 : (0.5 * (env[i - 1]! - env[i + 1]!)) / d;
        peaks.push(((i + shift) * rate) / size);
      }
    }
    for (let k = 0; k < peaks.length; k++) found[k]!.push(peaks[k]!);
  }
  return found.map((list) => {
    if (list.length === 0) return NaN;
    const sorted = [...list].sort((p, q) => p - q);
    return sorted[Math.floor(sorted.length / 2)]!;
  });
}
