/**
 * 2026-12-25 — GENTLE DENOISING BY SPECTRAL GATING (documentation/CANTORIUM.md §6.1, item 2). The noise profile is the mean
 * power per frequency bin of the session's room tone (3 s recorded before the first take), or — without one — of the take's
 * quietest frames. Then, per STFT frame (≈ 21 ms, half overlap, square-root Hann windows on both sides):
 *
 *   1. the power is smoothed over the three neighbouring bins and the frames before and after (offline, so the gate opens a
 *      frame early instead of a frame late — onsets keep their edge);
 *   2. its ratio to the noise gives a soft mask: closed below +5 dB, open above +12 dB, smooth between;
 *   3. the gain is floor + (1 − floor)·mask with floor = −`maxDb` (never more reduction than that: 10–12 dB by default);
 *   4. the gain falls at most `maxDb` per 60 ms (release) and rises at once.
 *
 * Smoothing the power before deciding is what keeps isolated noise bins from popping open (the "musical noise" of a hard
 * gate); with a floor of 12 dB the residual noise is the room itself, quieter, not a texture. `mix` blends toward the input.
 * Two real frames share one complex FFT both ways (`fft4.ts`). Pure.
 */

import { fft4 } from './fft4';

export interface NoiseProfile {
  readonly sr: number;
  /** FFT size; bins 0..size/2. */
  readonly size: number;
  /** Mean power per bin under the analysis window. */
  readonly power: Float64Array;
}

const LO_DB = 5;
const HI_DB = 12;
const RELEASE_MS = 60;
const DB_PER_LN = 10 / Math.LN10;

/** The frame size at a sample rate: about 21 ms, a power of two. */
function sizeAt(sr: number): number {
  return 2 ** Math.round(Math.log2(sr * 0.0213));
}

const windows = new Map<number, Float64Array>();
/** The square-root periodic Hann window: analysis × synthesis = Hann, which sums to 1 at half overlap. */
function sqrtHann(n: number): Float64Array {
  let w = windows.get(n);
  if (w === undefined) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i += 1) w[i] = Math.sin((Math.PI * i) / n);
    windows.set(n, w);
  }
  return w;
}

/** Fill the windowed frame starting at `start` (samples outside `x` are 0) into `out`. */
function frameInto(x: Float32Array, start: number, w: Float64Array, out: Float64Array): void {
  const n = w.length;
  if (start >= 0 && start + n <= x.length) {
    for (let i = 0; i < n; i += 1) out[i] = x[start + i]! * w[i]!;
    return;
  }
  for (let i = 0; i < n; i += 1) {
    const at = start + i;
    out[i] = at >= 0 && at < x.length ? x[at]! * w[i]! : 0;
  }
}

/** Powers of the two real frames packed in the spectrum (re, im) into pa and pb (bins 0..n/2). */
function splitPowers(re: Float64Array, im: Float64Array, pa: Float64Array, pb: Float64Array): void {
  const n = re.length;
  for (let k = 0; k <= n / 2; k += 1) {
    const j = k === 0 ? 0 : n - k;
    const pr = re[k]!, pi = im[k]!, qr = re[j]!, qi = im[j]!;
    const ar = pr + qr, ai = pi - qi, br = pi + qi, bi = pr - qr;
    pa[k] = 0.25 * (ar * ar + ai * ai);
    pb[k] = 0.25 * (br * br + bi * bi);
  }
}

/** The mean power per bin of frames starting at `starts`. */
function meanPower(x: Float32Array, starts: readonly number[], n: number): Float64Array {
  const w = sqrtHann(n);
  const re = new Float64Array(n), im = new Float64Array(n);
  const pa = new Float64Array(n / 2 + 1), pb = new Float64Array(n / 2 + 1);
  const sum = new Float64Array(n / 2 + 1);
  for (let j = 0; j < starts.length; j += 2) {
    frameInto(x, starts[j]!, w, re);
    if (j + 1 < starts.length) frameInto(x, starts[j + 1]!, w, im);
    else im.fill(0);
    fft4(re, im);
    splitPowers(re, im, pa, pb);
    for (let k = 0; k <= n / 2; k += 1) sum[k] = sum[k]! + pa[k]! + (j + 1 < starts.length ? pb[k]! : 0);
  }
  for (let k = 0; k <= n / 2; k += 1) sum[k] = sum[k]! / Math.max(1, starts.length);
  return sum;
}

/** The noise profile of a room tone (at least about 0.2 s; null when shorter). */
export function noiseProfile(roomTone: Float32Array, sr: number): NoiseProfile | null {
  const n = sizeAt(sr), hop = n / 2;
  const starts: number[] = [];
  for (let s = 0; s + n <= roomTone.length; s += hop) starts.push(s);
  if (starts.length < 16) return null;
  return { sr, size: n, power: meanPower(roomTone, starts, n) };
}

/**
 * A noise profile from the take itself: its pauses, the frames within 3 dB of the quietest tenth — when that tenth lies at least
 * 20 dB under the loudest tenth (the take has pauses at all) and there are at least about 0.2 s of them. Null otherwise: a take
 * sung through has no noise to learn from.
 */
export function noiseProfileFromTake(x: Float32Array, sr: number): NoiseProfile | null {
  const n = sizeAt(sr), hop = n / 2;
  const count = Math.floor((x.length - n) / hop) + 1;
  if (count < 32) return null;
  const db = new Float64Array(count);
  for (let j = 0; j < count; j += 1) {
    let acc = 0;
    for (let i = j * hop; i < j * hop + n; i += 1) acc += x[i]! * x[i]!;
    db[j] = 10 * Math.log10(acc / n + 1e-30);
  }
  const sorted = Array.from(db).sort((a, b) => a - b);
  const tenth = sorted[Math.floor(sorted.length * 0.1)]!;
  const loud = sorted[Math.floor(sorted.length * 0.9)]!;
  if (tenth > loud - 20) return null;
  const limit = tenth + 3;
  const starts: number[] = [];
  for (let j = 0; j < count; j += 1) if (db[j]! <= limit && db[j]! > -200) starts.push(j * hop);
  if (starts.length < 16) return null;
  return { sr, size: n, power: meanPower(x, starts, n) };
}

/**
 * Denoise `x` against `profile` with at most `maxDb` of reduction, blended by `mix` (0 = input). Returns a new array; the input
 * is not changed.
 */
export function denoise(x: Float32Array, profile: NoiseProfile, maxDb: number, mix = 1): Float32Array {
  const n = profile.size, hop = n / 2, bins = n / 2 + 1;
  const N = x.length;
  const y = new Float32Array(N);
  if (N === 0) return y;
  const w = sqrtHann(n);
  const frames = Math.ceil(N / hop) + 1;
  const pairs = Math.ceil(frames / 2);
  const floor = 10 ** (-Math.max(0, maxDb) / 20);
  const amount = Math.max(0, Math.min(1, mix));
  const rel = 10 ** (-(Math.max(0, maxDb) * (hop / profile.sr) * 1000) / RELEASE_MS / 20);
  const lo = 10 ** (LO_DB / 10), hi = 10 ** (HI_DB / 10);
  const inv = new Float64Array(bins);
  for (let k = 0; k < bins; k += 1) inv[k] = profile.power[k]! > 1e-30 ? 1 / profile.power[k]! : 0;

  /* Spectra of the current and the previous pair; powers of four frames (ring by frame index); the running gain. */
  let curRe = new Float64Array(n), curIm = new Float64Array(n);
  let prevRe = new Float64Array(n), prevIm = new Float64Array(n);
  const pow = [0, 1, 2, 3].map(() => new Float64Array(bins));
  const gainA = new Float64Array(bins), gainB = new Float64Array(bins);
  const gRun = new Float64Array(bins).fill(1);
  const ps = new Float64Array(bins);
  const outRe = new Float64Array(n), outIm = new Float64Array(n);
  const startOf = (t: number): number => (t - 1) * hop;

  /** The gain of frame t (needs the powers of t − 1, t, t + 1) into `g`, updating the running gain. */
  const gainOf = (t: number, g: Float64Array): void => {
    const pc = pow[t & 3]!;
    const pp = t > 0 ? pow[(t - 1) & 3]! : pc;
    const pn = t + 1 < frames ? pow[(t + 1) & 3]! : pc;
    for (let k = 0; k < bins; k += 1) ps[k] = 0.25 * pp[k]! + 0.5 * pc[k]! + 0.25 * pn[k]!;
    for (let k = 0; k < bins; k += 1) {
      const km = k > 0 ? k - 1 : k, kp = k + 1 < bins ? k + 1 : k;
      const v = (0.25 * ps[km]! + 0.5 * ps[k]! + 0.25 * ps[kp]!) * inv[k]!;
      let m: number;
      if (inv[k] === 0 || v >= hi) m = 1;
      else if (v <= lo) m = 0;
      else {
        const u = (DB_PER_LN * Math.log(v) - LO_DB) / (HI_DB - LO_DB);
        m = u * u * (3 - 2 * u);
      }
      let gk = floor + (1 - floor) * m;
      const held = gRun[k]! * rel;
      if (gk < held) gk = held;
      gRun[k] = gk;
      g[k] = 1 - amount * (1 - gk);
    }
  };

  /** Inverse of the pair whose packed spectrum is (re, im), with the two frames' gains, overlap-added at frame t0. */
  const synth = (re: Float64Array, im: Float64Array, ga: Float64Array, gb: Float64Array, t0: number): void => {
    /* Z[k] = s·P[k] + d·conj(P[n − k]), with s and d of bin min(k, n − k): bins k and n − k are done together. */
    const h = n / 2;
    for (let k = 0; k <= h; k += 1) {
      const j = k === 0 ? 0 : n - k;
      const s = 0.5 * (ga[k]! + gb[k]!), d = 0.5 * (ga[k]! - gb[k]!);
      const pr = re[k]!, pi = im[k]!, qr = re[j]!, qi = im[j]!;
      outRe[k] = s * pr + d * qr;
      outIm[k] = s * pi - d * qi;
      if (j !== k) {
        outRe[j] = s * qr + d * pr;
        outIm[j] = s * qi - d * pi;
      }
    }
    fft4(outRe, outIm, true);
    for (let half = 0; half < 2; half += 1) {
      const t = t0 + half;
      if (t >= frames) break;
      const src = half === 0 ? outRe : outIm;
      const start = startOf(t);
      if (start >= 0 && start + n <= N) {
        for (let i = 0; i < n; i += 1) y[start + i] = y[start + i]! + src[i]! * w[i]!;
        continue;
      }
      for (let i = 0; i < n; i += 1) {
        const at = start + i;
        if (at >= 0 && at < N) y[at] = y[at]! + src[i]! * w[i]!;
      }
    }
  };

  for (let p = 0; p <= pairs; p += 1) {
    if (p < pairs) {
      const ta = 2 * p, tb = 2 * p + 1;
      frameInto(x, startOf(ta), w, curRe);
      if (tb < frames) frameInto(x, startOf(tb), w, curIm);
      else curIm.fill(0);
      fft4(curRe, curIm);
      splitPowers(curRe, curIm, pow[ta & 3]!, pow[tb & 3]!);
    }
    /* Pair p − 1 can now be finished: its second frame's neighbour (frame 2p) is known. */
    if (p > 0) {
      const t0 = 2 * (p - 1);
      gainOf(t0 + 1 < frames ? t0 + 1 : t0, gainB);
      synth(prevRe, prevIm, gainA, gainB, t0);
    }
    if (p < pairs) {
      /* The first frame of this pair has its neighbours (2p − 1 and 2p + 1) now. */
      gainOf(2 * p, gainA);
      const tr = prevRe, ti = prevIm;
      prevRe = curRe; prevIm = curIm;
      curRe = tr; curIm = ti;
    }
  }
  return y;
}
