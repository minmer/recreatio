/**
 * 2026-12-25 — LATENCY, CLOCK DRIFT AND BLEED for the Cantorium (order §1.3, §1.6): pure DSP for the calibration wizard and the
 * check after each take.
 *
 * - Test signals: a maximal-length sequence (Fibonacci LFSR on primitive trinomials/pentanomials, Xilinx XAPP052 table) and an
 *   exponential sine sweep (Farina 2000) with 10 ms raised-cosine fades.
 * - Latency: the full cross-correlation through the FFT; the peak (either polarity) refined below one sample by maximising the
 *   band-limited interpolation of the correlation (a Kaiser-windowed sinc over ±32 lags, a coarse then a fine grid and a parabola);
 *   clarity = |peak| / the largest |correlation| more than 2 ms away.
 * - Drift: 1 s windows every 5 s, each found near where the previous ones predict, a least-squares line through their lags; the
 *   slope is the drift. Correction resamples with `resample.ts`.
 * - Bleed: the normalised cross-correlation of take and headphone mix within ±50 ms, from evenly spread blocks, both whitened
 *   by the mix's prediction-error filter. Removal: the least-squares (Wiener–Hopf) filter over the whole take, solved by
 *   Levinson's recursion, optionally followed forward by a frequency-domain NLMS (constrained overlap-save FLMS with per-bin
 *   power normalisation, Ferrara 1980 / Shynk 1992); subtracted only if it explains clearly more than an unrelated signal would
 *   (otherwise the take comes back unchanged).
 */
import { crossCorrelate, fft } from './fft';
import { resample } from './resample';

/** Tap sets of maximal-length LFSRs (stage numbers 1..n, output at stage n). */
const TAPS: Readonly<Record<number, readonly number[]>> = {
  2: [2, 1], 3: [3, 2], 4: [4, 3], 5: [5, 3], 6: [6, 5], 7: [7, 6], 8: [8, 6, 5, 4], 9: [9, 5], 10: [10, 7], 11: [11, 9],
  12: [12, 6, 4, 1], 13: [13, 4, 3, 1], 14: [14, 5, 3, 1], 15: [15, 14], 16: [16, 15, 13, 4], 17: [17, 14], 18: [18, 11],
  19: [19, 6, 2, 1], 20: [20, 17], 21: [21, 19], 22: [22, 21], 23: [23, 18], 24: [24, 23, 22, 17]
};

/** A ±1 maximal-length sequence of length 2^order − 1 (order 2..24). */
export function mls(order: number): Float32Array {
  const taps = TAPS[order];
  if (taps === undefined) throw new Error('latency-mls-order');
  const len = 2 ** order - 1;
  const out = new Float32Array(len);
  const mask = len;
  const shifts = taps.map((t) => t - 1);
  let state = 1;
  for (let i = 0; i < len; i += 1) {
    out[i] = (state >> (order - 1)) & 1 ? -1 : 1;
    let fb = 0;
    for (const s of shifts) fb ^= (state >> s) & 1;
    state = ((state << 1) | fb) & mask;
  }
  return out;
}

/** An exponential sine sweep from f0 to f1 Hz with 10 ms raised-cosine fades. */
export function sweep(sr: number, seconds: number, f0: number, f1: number): Float32Array {
  const n = Math.max(1, Math.round(sr * seconds));
  const hi = Math.min(f1, sr * 0.49);
  const lo = Math.max(1, Math.min(f0, hi * 0.999));
  const big = seconds / Math.log(hi / lo);
  const out = new Float32Array(n);
  const fade = Math.min(Math.round(0.01 * sr), Math.floor(n / 2));
  for (let i = 0; i < n; i += 1) {
    const t = i / sr;
    let v = Math.sin(2 * Math.PI * lo * big * (Math.exp(t / big) - 1));
    const e = Math.min(i, n - 1 - i);
    if (e < fade) v *= 0.5 - 0.5 * Math.cos((Math.PI * e) / fade);
    out[i] = v;
  }
  return out;
}

/** One measured run: the delay of `recorded` behind `played` in samples (fractional) and how clear the peak was (ratio ≥ 1). */
/** A run counts when its peak stands this many times above the largest correlation elsewhere (`clarity`). */
export const CLEAR_RUN = 3;

export interface LatencyRun { readonly samples: number; readonly ms: number; readonly clarity: number }

function besselI0(x: number): number {
  let sum = 1, term = 1;
  for (let k = 1; k < 50; k += 1) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

const REACH = 32;
const KAISER_BETA = 9;
const I0B = besselI0(KAISER_BETA);

/** The band-limited interpolation of `r` at fractional index `t` (Kaiser-windowed sinc over ±REACH samples). */
function interpolate(r: Float64Array, t: number): number {
  const lo = Math.max(0, Math.ceil(t - REACH));
  const hi = Math.min(r.length - 1, Math.floor(t + REACH));
  let acc = 0;
  for (let k = lo; k <= hi; k += 1) {
    const d = t - k;
    const sinc = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
    const q = d / REACH;
    acc += r[k]! * sinc * (besselI0(KAISER_BETA * Math.sqrt(Math.max(0, 1 - q * q))) / I0B);
  }
  return acc;
}

/** The fractional index of the extremum of `r` near integer index `k0` (sign = the peak's polarity). */
function refinePeak(r: Float64Array, k0: number, sign: number): number {
  let best = k0, bestV = -Infinity;
  /* A coarse grid over ±1 sample, then a fine one around its best point, then a parabola through the fine neighbours. */
  for (const [span, step] of [[1, 1 / 16], [1 / 16, 1 / 512]] as const) {
    const center = best;
    for (let t = center - span; t <= center + span + 1e-12; t += step) {
      const v = sign * interpolate(r, t);
      if (v > bestV) { bestV = v; best = t; }
    }
  }
  const h = 1 / 512;
  const y0 = sign * interpolate(r, best - h), y1 = bestV, y2 = sign * interpolate(r, best + h);
  const den = y0 - 2 * y1 + y2;
  return den < 0 ? best + (h * 0.5 * (y0 - y2)) / den : best;
}

/**
 * The delay of the played signal inside the recording (cross-correlation, sub-sample peak). Lags from −2 ms (a recording that
 * starts late by a hair) to the end of the recording are searched.
 */
export function estimateLatency(played: Float32Array, recorded: Float32Array, sr: number): LatencyRun {
  const { r, lag0 } = crossCorrelate(recorded, played);
  const from = Math.max(0, lag0 - Math.round(0.002 * sr));
  let k0 = from, peak = 0;
  for (let k = from; k < r.length; k += 1) {
    const v = Math.abs(r[k]!);
    if (v > peak) { peak = v; k0 = k; }
  }
  if (peak === 0) return { samples: NaN, ms: NaN, clarity: 0 };
  const guard = Math.round(0.002 * sr);
  let second = 0;
  for (let k = from; k < r.length; k += 1) {
    if (Math.abs(k - k0) <= guard) continue;
    const v = Math.abs(r[k]!);
    if (v > second) second = v;
  }
  const at = refinePeak(r, k0, Math.sign(r[k0]!)) - lag0;
  return { samples: at, ms: (at / sr) * 1000, clarity: second > 0 ? Math.min(1e6, peak / second) : 1e6 };
}

/** Median and spread (max − min of the middle three, ms) of several runs; runs with clarity below 3 are dropped. */
export function summarizeRuns(runs: readonly LatencyRun[]): { readonly ms: number; readonly samples: number; readonly spreadMs: number; readonly used: number } {
  const used = runs.filter((r) => r.clarity >= CLEAR_RUN && Number.isFinite(r.samples)).slice().sort((a, b) => a.samples - b.samples);
  const n = used.length;
  if (n === 0) return { ms: NaN, samples: NaN, spreadMs: NaN, used: 0 };
  const mid = (pick: (r: LatencyRun) => number) => (n % 2 === 1 ? pick(used[(n - 1) / 2]!) : (pick(used[n / 2 - 1]!) + pick(used[n / 2]!)) / 2);
  const centre = n < 3 ? used : used.slice(Math.max(0, Math.floor((n - 1) / 2) - 1), Math.max(0, Math.floor((n - 1) / 2) - 1) + 3);
  const spreadMs = centre[centre.length - 1]!.ms - centre[0]!.ms;
  return { ms: mid((r) => r.ms), samples: mid((r) => r.samples), spreadMs, used: n };
}

/** Clock drift between output and input from a long recording of a played test signal: ppm (positive: the input runs fast). */
export function estimateDrift(played: Float32Array, recorded: Float32Array, sr: number): { readonly ppm: number; readonly confidence: number } {
  const win = Math.min(sr, Math.floor(played.length / 4));
  if (win < 256) return { ppm: 0, confidence: 0 };
  const span = played.length - win;
  const step = Math.max(win, Math.min(5 * sr, Math.floor(span / 4)));
  /* The first window: anywhere within the first second after it. */
  const first = estimateLatency(played.subarray(0, win), recorded.subarray(0, Math.min(recorded.length, 2 * win + sr)), sr);
  if (!(first.clarity >= CLEAR_RUN)) return { ppm: 0, confidence: 0 };
  const search = Math.round(0.02 * sr);
  const xs: number[] = [], ys: number[] = [];
  let total = 0;
  let slope = 0;
  for (let m = 0; m <= span; m += step) {
    total += 1;
    const predicted = first.samples + slope * m;
    const at = Math.round(m + predicted) - search;
    const lo = Math.max(0, at), hi = Math.min(recorded.length, at + win + 2 * search);
    if (hi - lo < win) continue;
    const run = estimateLatency(played.subarray(m, m + win), recorded.subarray(lo, hi), sr);
    if (!(run.clarity >= CLEAR_RUN)) continue;
    xs.push(m + win / 2);
    ys.push(lo + run.samples - m);
    if (xs.length >= 2) slope = fitLine(xs, ys).b;
  }
  if (xs.length < 2) return { ppm: 0, confidence: 0 };
  const { b, rms } = fitLine(xs, ys);
  return { ppm: b * 1e6, confidence: (xs.length / total) * Math.exp(-rms / 0.5) };
}

/** Least squares y = a + b·x and the residual RMS. */
function fitLine(xs: readonly number[], ys: readonly number[]): { readonly a: number; readonly b: number; readonly rms: number } {
  const n = xs.length;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i += 1) { sx += xs[i]!; sy += ys[i]!; }
  const mx = sx / n, my = sy / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i += 1) { const dx = xs[i]! - mx; sxx += dx * dx; sxy += dx * (ys[i]! - my); }
  const b = sxx > 0 ? sxy / sxx : 0;
  const a = my - b * mx;
  let se = 0;
  for (let i = 0; i < n; i += 1) { const e = ys[i]! - a - b * xs[i]!; se += e * e; }
  return { a, b, rms: Math.sqrt(se / n) };
}

/** Stretch a recording to undo a measured drift (high-quality resampling by 1 / (1 + ppm·1e-6)). */
export function correctDrift(x: Float32Array, ppm: number): Float32Array {
  if (ppm === 0 || !Number.isFinite(ppm)) return x.slice();
  return resample(x, 1e6 + ppm, 1e6);
}

/** Blocks of `size` spread evenly over `length` samples, at most `max` of them (their start indices). */
function spreadBlocks(length: number, size: number, max: number): number[] {
  const count = Math.floor(length / size);
  if (count <= 0) return length > 0 ? [0] : [];
  const take = Math.min(count, max);
  return Array.from({ length: take }, (_, i) => Math.floor((i * count) / take) * size);
}

const WHITEN_ORDER = 32;

/** A whitening (prediction-error) filter of the played mix from the blocks used: a[j] multiplies x[i−1−j]. */
function whitener(played: Float32Array, starts: readonly number[], size: number): Float64Array {
  const r = new Float64Array(WHITEN_ORDER + 1);
  for (const s of starts) {
    const to = Math.min(played.length, s + size);
    for (let lag = 0; lag <= WHITEN_ORDER; lag += 1) {
      let acc = 0;
      for (let i = s + lag; i < to; i += 1) acc += played[i]! * played[i - lag]!;
      r[lag] = r[lag]! + acc;
    }
  }
  if (!(r[0]! > 0)) return new Float64Array(0);
  r[0] = r[0]! * (1 + 1e-6);
  let a = new Float64Array(0);
  let err = r[0]!;
  for (let i = 1; i <= WHITEN_ORDER; i += 1) {
    let acc = r[i]!;
    for (let j = 0; j < i - 1; j += 1) acc -= a[j]! * r[i - 1 - j]!;
    const k = acc / err;
    if (!Number.isFinite(k) || Math.abs(k) >= 1) break;
    const next = new Float64Array(i);
    for (let j = 0; j < i - 1; j += 1) next[j] = a[j]! - k * a[i - 2 - j]!;
    next[i - 1] = k;
    a = next;
    err *= 1 - k * k;
  }
  return a;
}

/** `x[from .. from+len)` through the whitening filter (zero outside `x`). */
function whitened(x: Float32Array, a: Float64Array, from: number, len: number): Float32Array {
  const order = a.length;
  const padded = new Float64Array(len + order);
  for (let i = 0; i < padded.length; i += 1) { const at = from - order + i; padded[i] = at >= 0 && at < x.length ? x[at]! : 0; }
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i + order;
    let v = padded[t]!;
    for (let j = 0; j < order; j += 1) v -= a[j]! * padded[t - 1 - j]!;
    out[i] = v;
  }
  return out;
}

/**
 * How much of what was played (the headphone mix) leaked into the take: normalised correlation 0..1 at the best lag (±50 ms).
 * Both signals pass the same whitening filter (the played mix's prediction error) first, so a singer who sings the guide's
 * notes does not look like bleed: only a fixed acoustic path keeps its correlation.
 */
export function bleedCorrelation(take: Float32Array, played: Float32Array, sr: number): { readonly correlation: number; readonly lagSamples: number } {
  const reach = Math.round(0.05 * sr);
  const size = 30000;
  const sum = new Float64Array(2 * reach + 1);
  let ePlayed = 0, eTake = 0;
  const starts = spreadBlocks(Math.min(take.length, played.length), size, 64);
  const a = whitener(played, starts, size);
  for (const s of starts) {
    const n = Math.min(size, played.length - s, take.length - s);
    if (n <= 0) continue;
    const blk = whitened(played, a, s, n);
    const seg = whitened(take, a, s - reach, n + 2 * reach);
    const { r, lag0 } = crossCorrelate(seg, blk);
    for (let l = 0; l <= 2 * reach; l += 1) sum[l] = sum[l]! + r[l + lag0]!;
    for (let i = 0; i < n; i += 1) { ePlayed += blk[i]! * blk[i]!; eTake += seg[reach + i]! * seg[reach + i]!; }
  }
  const norm = Math.sqrt(ePlayed * eTake);
  if (!(norm > 0)) return { correlation: 0, lagSamples: 0 };
  let best = reach, bestV = 0;
  for (let l = 0; l <= 2 * reach; l += 1) { const v = Math.abs(sum[l]!); if (v > bestV) { bestV = v; best = l; } }
  return { correlation: Math.min(1, bestV / norm), lagSamples: best - reach };
}

/**
 * Cross-correlations over the whole take for the least-squares filter: `r[l]` = Σ ref[i]·ref[i−l] and `p[l]` = Σ take[i]·ref[i−l]
 * for l = 0..len−1, blockwise through the FFT (one transform carries take and reference as real and imaginary part, one inverse
 * carries both products back).
 */
function correlations(ref: Float32Array, take: Float32Array, len: number): { readonly r: Float64Array; readonly p: Float64Array } {
  const N = 1 << 15;
  const hop = N - len;
  const n = take.length;
  const xr = new Float64Array(N), xi = new Float64Array(N);
  const fr = new Float64Array(N), fi = new Float64Array(N);
  const gr = new Float64Array(N), gi = new Float64Array(N);
  const r = new Float64Array(len), p = new Float64Array(len);
  for (let s = 0; s < n; s += hop) {
    for (let i = 0; i < N; i += 1) {
      const at = s - len + i;
      xr[i] = at >= 0 && at < n ? ref[at]! : 0;
      xi[i] = 0;
      const in2 = i < hop && s + i < n;
      fr[i] = in2 ? take[s + i]! : 0;
      fi[i] = in2 ? ref[s + i]! : 0;
    }
    fft(xr, xi);
    fft(fr, fi);
    for (let k = 0; k < N; k += 1) {
      const m = (N - k) & (N - 1);
      /* Y = spectrum of the take block, Z = of the reference block (both real). */
      const yr = 0.5 * (fr[k]! + fr[m]!), yi = 0.5 * (fi[k]! - fi[m]!);
      const zr = 0.5 * (fi[k]! + fi[m]!), zi = -0.5 * (fr[k]! - fr[m]!);
      /* conj(Y)·X and conj(Z)·X, packed as A + i·B. */
      const ar = yr * xr[k]! + yi * xi[k]!, ai = yr * xi[k]! - yi * xr[k]!;
      const br = zr * xr[k]! + zi * xi[k]!, bi = zr * xi[k]! - zi * xr[k]!;
      gr[k] = ar - bi;
      gi[k] = ai + br;
    }
    fft(gr, gi, true);
    for (let l = 0; l < len; l += 1) { p[l] = p[l]! + gr[len - l]!; r[l] = r[l]! + gi[len - l]!; }
  }
  return { r, p };
}

/** Solve the symmetric Toeplitz system T·x = b (first row `t`, t[0] ≠ 0) by Levinson's recursion (Golub & Van Loan 4.7.2). */
function solveToeplitz(t0: Float64Array, b0: Float64Array): Float64Array {
  const n = t0.length;
  const d = t0[0]!;
  const t = Float64Array.from(t0, (v) => v / d);
  const b = Float64Array.from(b0, (v) => v / d);
  const x = new Float64Array(n), y = new Float64Array(n), tmp = new Float64Array(n);
  x[0] = b[0]!;
  if (n === 1) return x;
  y[0] = -t[1]!;
  let alpha = -t[1]!, beta = 1;
  for (let k = 1; k < n; k += 1) {
    beta *= 1 - alpha * alpha;
    if (!(beta > 0)) break;
    let acc = b[k]!;
    for (let j = 0; j < k; j += 1) acc -= t[j + 1]! * x[k - 1 - j]!;
    const mu = acc / beta;
    for (let j = 0; j < k; j += 1) tmp[j] = x[j]! + mu * y[k - 1 - j]!;
    for (let j = 0; j < k; j += 1) x[j] = tmp[j]!;
    x[k] = mu;
    if (k < n - 1) {
      let ac = -t[k + 1]!;
      for (let j = 0; j < k; j += 1) ac -= t[j + 1]! * y[k - 1 - j]!;
      alpha = ac / beta;
      for (let j = 0; j < k; j += 1) tmp[j] = y[j]! + alpha * y[k - 1 - j]!;
      for (let j = 0; j < k; j += 1) y[j] = tmp[j]!;
      y[k] = alpha;
    }
  }
  return x;
}

/** One overlap-save frame: `re/im` ← FFT of x[from − L .. from + L) (zero outside). */
function frameOf(x: Float32Array, from: number, len: number, re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < 2 * len; i += 1) {
    const at = from - len + i;
    re[i] = at >= 0 && at < x.length ? x[at]! : 0;
    im[i] = 0;
  }
  fft(re, im);
}

/**
 * Remove the bleed with an NLMS adaptive filter (the played mix as reference). Returns a new array; the take is untouched.
 * The filter (`taps`, a power of two, default 512) is the least-squares solution over the whole take — the point a converged NLMS
 * reaches, without its weight noise. With `mu` > 0 a frequency-domain NLMS with that normalised step then runs forward from it to
 * follow a changing leak; measured on a leak swinging ±3 dB this did not pay (the voice drives the steps), so the default is 0.
 * The residual of a fitted filter is about (taps / samples) of the voice's energy: a 60 s take with 512 taps removes a leak at
 * −17 dB under the voice by about 22 dB, one at −23 dB by about 16 dB (CANTORIUM.md, codec rows).
 */
export function removeBleed(take: Float32Array, played: Float32Array, sr: number, options?: { readonly taps?: number; readonly mu?: number }): Float32Array {
  const len = 2 ** Math.round(Math.log2(Math.max(64, Math.min(4096, options?.taps ?? 512))));
  const mu = options?.mu ?? 0;
  const n = take.length;
  if (n < 4 * len) return take.slice();
  /* The reference is the played mix shifted so the leak's main path sits a little after the start of the filter. */
  const lag = bleedCorrelation(take, played, sr).lagSamples;
  const offset = lag - Math.round(len / 8);
  const ref = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { const at = i - offset; ref[i] = at >= 0 && at < played.length ? played[at]! : 0; }

  /* Least squares (Wiener–Hopf) over the whole take, lightly loaded so silent bands of the mix do not amplify the voice. */
  const { r, p } = correlations(ref, take, len);
  if (!(r[0]! > 0)) return take.slice();
  r[0] = r[0]! * (1 + 1e-3);
  const h = solveToeplitz(r, p);

  /* The forward pass: overlap-save frames of 2·len, the weights following the leak by a normalised frequency-domain step. */
  const N = 2 * len;
  const wr = new Float64Array(N), wi = new Float64Array(N);
  for (let i = 0; i < len; i += 1) wr[i] = h[i]!;
  fft(wr, wi);
  const xr = new Float64Array(N), xi = new Float64Array(N);
  const er = new Float64Array(N), ei = new Float64Array(N);
  const yr = new Float64Array(N), yi = new Float64Array(N);
  const power = new Float64Array(N), errPower = new Float64Array(N);
  const meanPower = (r[0]! / n) * N;
  power.fill(meanPower);
  const floor = 0.01 * meanPower;
  const out = new Float32Array(n);
  let eTake = 0, eOut = 0;
  for (let from = 0; from < n; from += len) {
    frameOf(ref, from, len, xr, xi);
    for (let k = 0; k < N; k += 1) {
      yr[k] = xr[k]! * wr[k]! - xi[k]! * wi[k]!;
      yi[k] = xr[k]! * wi[k]! + xi[k]! * wr[k]!;
    }
    fft(yr, yi, true);
    const count = Math.min(len, n - from);
    for (let i = 0; i < len; i += 1) {
      er[i] = 0; ei[i] = 0; ei[len + i] = 0;
      if (i < count) {
        const d = take[from + i]!;
        const e = d - yr[len + i]!;
        out[from + i] = e;
        er[len + i] = e;
        eTake += d * d;
        eOut += e * e;
      } else {
        er[len + i] = 0;
      }
    }
    if (mu === 0) continue;
    fft(er, ei);
    /* Gradient conj(X)·E / P, constrained to the first half in time (a linear, not circular, correlation). */
    for (let k = 0; k < N; k += 1) {
      const px = xr[k]! * xr[k]! + xi[k]! * xi[k]!;
      power[k] = 0.9 * power[k]! + 0.1 * px;
      errPower[k] = 0.9 * errPower[k]! + 0.1 * (er[k]! * er[k]! + ei[k]! * ei[k]!);
      /*
       * Never below this frame's own power (a click after silence must not take a step far beyond 1), and smaller where the
       * error — mostly the voice — outweighs the reference: there a step would only learn the voice.
       */
      const g = 1 / (Math.max(power[k]!, px) + 2 * errPower[k]! + floor);
      yr[k] = (xr[k]! * er[k]! + xi[k]! * ei[k]!) * g;
      yi[k] = (xr[k]! * ei[k]! - xi[k]! * er[k]!) * g;
    }
    fft(yr, yi, true);
    for (let i = len; i < N; i += 1) { yr[i] = 0; yi[i] = 0; }
    fft(yr, yi);
    for (let k = 0; k < N; k += 1) { wr[k] = wr[k]! + mu * yr[k]!; wi[k] = wi[k]! + mu * yi[k]!; }
  }
  /*
   * Keep the subtraction only if it explains clearly more than chance: a filter of `len` taps fitted to an unrelated signal over
   * `n` samples removes about len/n of the take's energy.
   */
  const removed = (eTake - eOut) / Math.max(eTake, 1e-30);
  return removed > Math.max(1e-4, (3 * len) / n) ? out : take.slice();
}
