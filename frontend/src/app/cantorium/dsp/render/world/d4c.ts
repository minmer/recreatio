/**
 * 2026-12-25 — D4C, the band aperiodicity of WORLD (tier B), the full algorithm including "D4C LoveTrain". Per voiced frame:
 * the group delay from two Blackman-windowed spectra a quarter period before and after (centroids), divided by a smoothed power
 * spectrum, smoothed at f0/2 and with its f0-smoothed trend removed (the static group delay); for each 3 kHz band a Nuttall window
 * over it, the power spectrum of that, and the share of power outside its strongest bins as the band's aperiodicity (dB), raised
 * by (f0 − 100)/50 dB and capped at 0. LoveTrain is the voicing safeguard: when the power of 100–4000 Hz is at most 85 % of
 * 100–7900 Hz the frame is aperiodic. Written from M. Morise, "D4C, a band-aperiodicity estimator for high-quality speech
 * synthesis", Speech Communication 84 (2016) 57–65, following the reference implementation (mmorise/World d4c.cpp, modified BSD
 * licence, copyright Masanori Morise). Pure; workers and Node.
 */

import { BLACKMAN, HANN, type Randn, SAFEGUARD, Smoother, dcCorrection, nuttall, windowedWaveform } from './common';
import { type RealFft, realFftOf } from './realFft';

/** LoveTrain's ratio at or below which a frame counts as aperiodic (WORLD's default threshold). */
export const D4C_THRESHOLD = 0.85;
const FLOOR_F0 = 47;
const LOVE_TRAIN_F0 = 40;
const UPPER = 15000;
const INTERVAL = 3000;

const sizeFor = (sr: number, f0: number, periods: number): number => 2 ** (1 + Math.floor(Math.log((periods * sr) / f0 + 1) / Math.LN2));

/**
 * The sum of the `count` smallest of `a[0..len)` (reorders `a`): Hoare quickselect, the same value as WORLD's sort and cumulative
 * sum read at `count − 1`, in linear time.
 */
function sumOfSmallest(a: Float64Array, len: number, count: number): number {
  let lo = 0, hi = len - 1;
  const k = count;
  while (hi > lo) {
    const mid = (lo + hi) >> 1;
    const x = a[lo]!, y = a[mid]!, z = a[hi]!;
    const pivot = x < y ? (y < z ? y : x < z ? z : x) : (x < z ? x : y < z ? z : y);
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i]! < pivot) i += 1;
      while (a[j]! > pivot) j -= 1;
      if (i <= j) { const t = a[i]!; a[i] = a[j]!; a[j] = t; i += 1; j -= 1; }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else break;
  }
  let sum = 0;
  for (let i = 0; i < count; i += 1) sum += a[i]!;
  return sum;
}

/** One estimator per sample rate (one per worker); it keeps its scratch. */
export class D4C {
  /** Bands with a measured aperiodicity: centres at 3, 6 … kHz up to 15 kHz (5 at 44.1 and 48 kHz). */
  readonly bands: number;
  private readonly sr: number;
  private readonly nd: number;
  private readonly nl: number;
  private readonly fftD: RealFft;
  private readonly fftL: RealFft;
  private readonly wave: Float64Array;
  private readonly win: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly re2: Float64Array;
  private readonly im2: Float64Array;
  private readonly c1: Float64Array;
  private readonly c2: Float64Array;
  private readonly sp: Float64Array;
  private readonly smooth: Float64Array;
  private readonly scratch: Float64Array;
  private readonly window: Float64Array;
  private readonly boundary: number;
  private readonly lt0: number;
  private readonly lt1: number;
  private readonly lt2: number;
  private readonly smoother = new Smoother();

  constructor(sr: number, private readonly rand: Randn) {
    this.sr = sr;
    this.nd = sizeFor(sr, FLOOR_F0, 4);
    this.nl = sizeFor(sr, LOVE_TRAIN_F0, 3);
    this.fftD = realFftOf(this.nd);
    this.fftL = realFftOf(this.nl);
    const big = Math.max(this.nd, this.nl);
    this.wave = new Float64Array(big);
    this.win = new Float64Array(big);
    const bins = big / 2 + 1;
    this.re = new Float64Array(bins);
    this.im = new Float64Array(bins);
    this.re2 = new Float64Array(bins);
    this.im2 = new Float64Array(bins);
    this.c1 = new Float64Array(bins);
    this.c2 = new Float64Array(bins);
    this.sp = new Float64Array(bins);
    this.smooth = new Float64Array(bins);
    this.scratch = new Float64Array(bins + 2);
    this.bands = Math.floor(Math.min(UPPER, sr / 2 - INTERVAL) / INTERVAL);
    const windowLength = Math.floor((INTERVAL * this.nd) / sr) * 2 + 1;
    this.window = nuttall(windowLength);
    this.boundary = Math.round((this.nd * 8) / windowLength);
    this.lt0 = Math.ceil((100 * this.nl) / sr);
    this.lt1 = Math.ceil((4000 * this.nl) / sr);
    this.lt2 = Math.ceil((7900 * this.nl) / sr);
  }

  /** LoveTrain at `t` seconds: the power of 100–4000 Hz over 100–7900 Hz (Blackman, three periods). */
  loveTrain(x: Float32Array, t: number, f0in: number): number {
    const f0 = Math.max(f0in, LOVE_TRAIN_F0);
    const { nl, wave, re, im } = this;
    const len = windowedWaveform(x, this.sr, t, f0, 3, BLACKMAN, false, this.rand, wave, this.win);
    wave.fill(0, len, nl);
    this.fftL.forward(wave, re, im);
    let acc = 0, at1 = 0;
    for (let k = this.lt0 + 1; k <= this.lt2; k += 1) {
      acc += re[k]! * re[k]! + im[k]! * im[k]!;
      if (k === this.lt1) at1 = acc;
    }
    return acc > 0 ? at1 / acc : 0;
  }

  /** WORLD `GetCentroid`: Re{X̄·X'} with X the unit-energy Blackman spectrum (four periods) and X' that of n·x[n]. */
  private centroid(x: Float32Array, t: number, f0: number, out: Float64Array): void {
    const { nd, wave, re, im, re2, im2 } = this;
    const len = windowedWaveform(x, this.sr, t, f0, 4, BLACKMAN, false, this.rand, wave, this.win);
    let power = 0;
    for (let i = 0; i < len; i += 1) power += wave[i]! * wave[i]!;
    const scale = 1 / Math.sqrt(power);
    for (let i = 0; i < len; i += 1) wave[i] = wave[i]! * scale;
    wave.fill(0, len, nd);
    this.fftD.forward(wave, re, im);
    for (let i = 0; i < len; i += 1) wave[i] = wave[i]! * (i + 1);
    this.fftD.forward(wave, re2, im2);
    const half = nd >> 1;
    for (let k = 0; k <= half; k += 1) out[k] = re2[k]! * re[k]! + im[k]! * im2[k]!;
  }

  /** The coarse aperiodicity (dB, ≤ 0) of each band at `t` seconds into `out[0..bands)` (WORLD `D4CGeneralBody`). */
  coarse(x: Float32Array, t: number, f0in: number, out: Float64Array): void {
    const f0 = Math.max(FLOOR_F0, f0in);
    const { nd, sr, wave, re, im, c1, c2, sp, smooth } = this;
    const half = nd >> 1;
    /* Static centroid. */
    this.centroid(x, t - 0.25 / f0, f0, c1);
    this.centroid(x, t + 0.25 / f0, f0, c2);
    for (let k = 0; k <= half; k += 1) c1[k] = c1[k]! + c2[k]!;
    dcCorrection(c1, f0, sr, nd, this.scratch);
    /* Smoothed power spectrum (Hann, four periods). */
    const len = windowedWaveform(x, sr, t, f0, 4, HANN, false, this.rand, wave, this.win);
    wave.fill(0, len, nd);
    this.fftD.forward(wave, re, im);
    for (let k = 0; k <= half; k += 1) sp[k] = re[k]! * re[k]! + im[k]! * im[k]!;
    dcCorrection(sp, f0, sr, nd, this.scratch);
    this.smoother.run(sp, f0, sr, nd, sp);
    /* Static group delay: the ratio, smoothed at f0/2, minus its own f0-smoothing. */
    for (let k = 0; k <= half; k += 1) c1[k] = c1[k]! / sp[k]!;
    this.smoother.run(c1, f0 / 2, sr, nd, c1);
    this.smoother.run(c1, f0, sr, nd, smooth);
    for (let k = 0; k <= half; k += 1) c1[k] = c1[k]! - smooth[k]!;
    /* Coarse aperiodicity per band. */
    const w = this.window, wl = w.length, hw = wl >> 1;
    wave.fill(0, 0, nd);
    const keep = half - this.boundary;
    for (let b = 0; b < this.bands; b += 1) {
      const center = Math.floor((INTERVAL * (b + 1) * nd) / sr);
      for (let j = 0; j < wl; j += 1) wave[j] = c1[center - hw + j]! * w[j]!;
      this.fftD.forward(wave, re, im);
      let total = 0;
      for (let k = 0; k <= half; k += 1) { const v = re[k]! * re[k]! + im[k]! * im[k]!; sp[k] = v; total += v; }
      const rest = sumOfSmallest(sp, half + 1, keep);
      const db = 10 * Math.log10(Math.max(rest, 1e-300) / total);
      out[b] = Math.min(0, db + (f0 - 100) / 50);
    }
  }
}

/**
 * WORLD `GetAperiodicity`: the coarse values (dB) on the axis 0, 3, 6 … kHz, sr/2 (with −60 dB at 0 Hz and 0 dB at sr/2),
 * interpolated linearly onto bins 0..n/2 of size n, as amplitude ratios clamped to WORLD's safe range [0.001, 1 − 1e-12].
 */
export function aperiodicityBins(coarse: Float64Array, bands: number, sr: number, n: number, out: Float64Array): void {
  const half = n >> 1;
  const df = sr / n;
  const nyq = sr / 2;
  for (let k = 0; k <= half; k += 1) {
    const f = k * df;
    const seg = Math.min(bands, Math.floor(f / INTERVAL));
    const x0 = seg * INTERVAL;
    const x1 = seg === bands ? nyq : x0 + INTERVAL;
    const y0 = seg === 0 ? -60 : coarse[seg - 1]!;
    const y1 = seg === bands ? -SAFEGUARD : coarse[seg]!;
    const db = y0 + ((y1 - y0) * (f - x0)) / (x1 - x0);
    const a = Math.exp((db * Math.LN10) / 20);
    out[k] = a < 0.001 ? 0.001 : a > 0.999999999999 ? 0.999999999999 : a;
  }
}
