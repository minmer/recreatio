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
 * Formants (Hz) of a voiced stretch: the signal is resampled to 11 025 Hz, LPC of order 12 on frames of 30 ms every 10 ms, the
 * frames' log envelopes averaged, and the peaks of that average above 150 Hz (refined with a parabola). Without `near`: the first
 * `count` peaks. With `near` (expected formants, e.g. those of a reference): for each, the peak closest to it on a log scale within a
 * factor of 1.5 — so a peak missing or added between two formants cannot shift every formant after it (which made the first-peaks
 * reading jump by several hundred per cent on harmonic-rich vowels). NaN where none was found.
 */
export function lpcFormants(x: Float32Array, sr: number, from: number, to: number, count = 3, near?: readonly number[]): number[] {
  const { env, frames } = lpcEnvelope(x, sr, from, to);
  if (frames === 0) return Array.from({ length: near?.length ?? count }, () => NaN);
  const rate = ENV_RATE, size = ENV_SIZE, half = size / 2;
  const peaks: number[] = [];
  const low = Math.ceil((150 / rate) * size);
  for (let i = Math.max(1, low); i < half - 1; i++) {
    if (env[i]! > env[i - 1]! && env[i]! >= env[i + 1]!) {
      const d = env[i - 1]! - 2 * env[i]! + env[i + 1]!;
      const shift = d === 0 ? 0 : (0.5 * (env[i - 1]! - env[i + 1]!)) / d;
      peaks.push(((i + shift) * rate) / size);
    }
  }
  if (near === undefined) return Array.from({ length: count }, (_, k) => peaks[k] ?? NaN);
  return near.map((want) => {
    let best = NaN, dist = Math.log(1.5);
    for (const p of peaks) { const d = Math.abs(Math.log(p / want)); if (d < dist) { dist = d; best = p; } }
    return best;
  });
}

const ENV_RATE = 11025;
const ENV_SIZE = 1024;

/** The LPC log envelope (natural log of power, `ENV_SIZE / 2` bins up to 5 512 Hz) averaged over 30 ms frames every 10 ms. */
function lpcEnvelope(x: Float32Array, sr: number, from: number, to: number): { readonly env: Float64Array; readonly frames: number } {
  const rate = ENV_RATE;
  const part = x.subarray(Math.max(0, Math.floor(from * sr)), Math.min(x.length, Math.ceil(to * sr)));
  const y = sr === rate ? Float32Array.from(part) : resample(part, sr, rate);
  const n = Math.round(0.03 * rate), hop = Math.round(0.01 * rate), order = 12;
  const size = nextPow2(ENV_SIZE), half = size / 2;
  const re = new Float64Array(size), im = new Float64Array(size);
  const env = new Float64Array(half);
  let frames = 0;
  for (let at = 0; at + n <= y.length; at += hop) {
    const { a } = lpc(y, at, n, order);
    re.fill(0); im.fill(0);
    for (let i = 0; i <= order; i++) re[i] = a[i]!;
    fft(re, im, false);
    for (let i = 0; i < half; i++) env[i] = env[i]! - Math.log(re[i]! * re[i]! + im[i]! * im[i]! + 1e-20);
    frames += 1;
  }
  if (frames > 0) for (let i = 0; i < half; i++) env[i] = env[i]! / frames;
  return { env, frames };
}

/**
 * How far each formant of `ref` moved in `x` (both `[from, to)` seconds), as a ratio − 1 (0.05 = 5 % higher): the averaged LPC log
 * envelopes compared on a log-frequency axis within ±35 % of each formant, and the stretch of `x`'s envelope (±25 %) that fits
 * `ref`'s best after removing the level difference. No peak picking, so an ambiguous peak between two harmonics cannot jump: the whole
 * shape around the formant decides. Meant for two signals at the same pitch (a render and a fresh rendering at the target pitch), so
 * the harmonic bias of LPC is the same in both. NaN where a band leaves 150–5 400 Hz.
 */
export function formantShift(x: Float32Array, ref: Float32Array, sr: number, from: number, to: number, formants: readonly number[]): number[] {
  const a = lpcEnvelope(x, sr, from, to), b = lpcEnvelope(ref, sr, from, to);
  if (a.frames === 0 || b.frames === 0) return formants.map(() => NaN);
  const bin = ENV_SIZE / ENV_RATE;
  const at = (env: Float64Array, f: number) => {
    const u = f * bin, i = Math.floor(u);
    if (i < 0 || i + 1 >= env.length) return NaN;
    return env[i]! + (env[i + 1]! - env[i]!) * (u - i);
  };
  const points = 96, span = Math.log(1.35), reach = Math.log(1.25), steps = 250;
  return formants.map((F) => {
    if (!(F / 1.35 / 1.25 >= 150 && F * 1.35 * 1.25 <= 5400)) return NaN;
    const want: number[] = [];
    for (let p = 0; p < points; p++) want.push(at(b.env, F * Math.exp(-span + (2 * span * p) / (points - 1))));
    const cost = (s: number) => {
      let mean = 0;
      const d: number[] = [];
      for (let p = 0; p < points; p++) { const v = at(a.env, F * Math.exp(-span + (2 * span * p) / (points - 1) + s)) - want[p]!; d.push(v); mean += v; }
      mean /= points;
      let e = 0;
      for (const v of d) e += (v - mean) * (v - mean);
      return e;
    };
    let best = 0, low = Infinity;
    const costs: number[] = [];
    for (let k = 0; k <= 2 * steps; k++) { const c = cost(-reach + (reach * k) / steps); costs.push(c); if (c < low) { low = c; best = k; } }
    let s = -reach + (reach * best) / steps;
    if (best > 0 && best < 2 * steps) {
      const c0 = costs[best - 1]!, c1 = costs[best]!, c2 = costs[best + 1]!, d = c0 - 2 * c1 + c2;
      if (d > 0) s += ((0.5 * (c0 - c2)) / d) * (reach / steps);
    }
    return Math.exp(s) - 1;
  });
}
