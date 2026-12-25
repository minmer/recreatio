/**
 * 2026-12-25 — THE YIN CORE of the offline pitch tracker (`dsp/pyin.ts`), after de Cheveigné & Kawahara 2002 and the probabilistic
 * thresholds of pYIN (Mauch & Dixon 2014):
 *
 *   difference   d(τ) = Σ_{j<W} (x_j − x_{j+τ})², computed for every lag at once as e(0) + e(τ) − 2·r(τ), the cross term r by one
 *                real FFT of the span and one of the window (`pitch/rfft.ts`), the energies from a running sum;
 *   CMND         d'(τ) = d(τ)·τ / Σ_{k≤τ} d(k), d'(0) = 1;
 *   candidates   every trough of d' (a local minimum) in the frequency band of the search, refined by a parabola. The caller runs
 *                several searches (a band each, at its own rate and window) and hands the troughs over in ascending period;
 *   pYIN         a threshold s is drawn from Beta(2, 18) (mean 0.1); for each s the chosen trough is the first one below s. A trough's
 *                probability is therefore the mass of the thresholds that choose it, F(min(earlier troughs, 1)) − F(own value), with
 *                F the Beta CDF; thresholds below every trough give their mass, times 0.01, to the deepest one ("no trough"). The
 *                sum is the frame's voicing evidence;
 *   refinement   `refineLag`: the chosen period again at the FULL sample rate with a window of about two periods centred on the
 *                frame, a short descent over integer lags from the guide and a parabola through the minimum — sub-cent precision
 *                and a span short enough that vibrato is not smoothed away (two periods at 220 Hz: 14 ms, −1 % of a 7 Hz vibrato).
 *
 * Pure; runs in workers and in Node.
 */

import { realFft, type RealFft } from './rfft';

/** One search: lags at its own rate and its integration window. */
export interface YinSetup {
  readonly rate: number;
  readonly tauMin: number;
  readonly tauMax: number;
  /** Integration window W (samples at `rate`). */
  readonly w: number;
}

/** CDF of Beta(2, 18): 1 − (1 − x)^18 · (1 + 18x). */
const betaCdf = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 18 * (1 + 18 * x));
/** pYIN's weight of the thresholds below every trough (they choose the deepest trough with this factor). */
const NO_TROUGH = 0.01;

/** The difference function of one search, frame by frame, with its buffers made once. */
export class YinFrames {
  readonly setup: YinSetup;
  private readonly x: Float32Array;
  private readonly fft: RealFft;
  private readonly span: number;
  private readonly ar: Float64Array;
  private readonly ai: Float64Array;
  private readonly br: Float64Array;
  private readonly bi: Float64Array;
  private readonly r: Float64Array;
  private readonly cum: Float64Array;
  private readonly seg: Float64Array;
  /** d' of the last frame, lags 0..tauMax+1. */
  readonly dp: Float64Array;

  constructor(x: Float32Array, setup: YinSetup) {
    this.x = x;
    this.setup = setup;
    this.span = setup.w + setup.tauMax + 2;
    let n = 4;
    while (n < this.span) n <<= 1;
    this.fft = realFft(n);
    const bins = (n >> 1) + 1;
    this.ar = new Float64Array(bins); this.ai = new Float64Array(bins);
    this.br = new Float64Array(bins); this.bi = new Float64Array(bins);
    this.r = new Float64Array(n);
    this.cum = new Float64Array(this.span + 1);
    this.seg = new Float64Array(this.span);
    this.dp = new Float64Array(setup.tauMax + 2);
  }

  /**
   * d' for the frame whose span starts at sample `start` (this search's rate) into `dp`. Returns false when the window holds
   * (almost) no energy — such a frame has no pitch.
   */
  frame(start: number): boolean {
    const { w, tauMax } = this.setup;
    const x = this.x, seg = this.seg, cum = this.cum, span = this.span, len = x.length;
    let e = 0;
    cum[0] = 0;
    if (start >= 0 && start + span <= len) {
      for (let j = 0; j < span; j += 1) {
        const v = x[start + j]!;
        seg[j] = v;
        e += v * v;
        cum[j + 1] = e;
      }
    } else {
      for (let j = 0; j < span; j += 1) {
        const at = start + j;
        const v = at >= 0 && at < len ? x[at]! : 0;
        seg[j] = v;
        e += v * v;
        cum[j + 1] = e;
      }
    }
    const e0 = cum[w]!;
    if (e0 < 1e-10 * w) return false;
    this.fft.forward(seg, 0, span, this.ar, this.ai);
    this.fft.forward(seg, 0, w, this.br, this.bi);
    const ar = this.ar, ai = this.ai, br = this.br, bi = this.bi;
    for (let k = 0; k < ar.length; k += 1) {
      /* A · conj(B): the correlation r(τ) = Σ_j win[j]·seg[j + τ]. */
      const re = ar[k]! * br[k]! + ai[k]! * bi[k]!;
      const im = ai[k]! * br[k]! - ar[k]! * bi[k]!;
      ar[k] = re;
      ai[k] = im;
    }
    this.fft.inverse(ar, ai, this.r);
    const r = this.r, dp = this.dp;
    dp[0] = 1;
    let sum = 0;
    for (let tau = 1; tau <= tauMax + 1; tau += 1) {
      const et = cum[tau + w]! - cum[tau]!;
      const d = Math.max(0, e0 + et - 2 * r[tau]!);
      sum += d;
      dp[tau] = sum > 0 ? (d * tau) / sum : 1;
    }
    return true;
  }
}

/** The troughs of one frame across the searches, in ascending period. */
export class TroughList {
  readonly period = new Float64Array(512);
  readonly value = new Float64Array(512);
  n = 0;
}

/**
 * Append the troughs of the current frame of `frames` whose frequency lies in [fLo, fHi) to `list` (period in seconds, d' value,
 * both refined by a parabola). Call the searches from short periods to long.
 */
export function appendTroughs(frames: YinFrames, fLo: number, fHi: number, list: TroughList): void {
  const { rate, tauMin, tauMax } = frames.setup;
  const dp = frames.dp;
  for (let tau = Math.max(2, tauMin); tau <= tauMax && list.n < list.period.length; tau += 1) {
    const v = dp[tau]!;
    if (!(v < dp[tau - 1]! && v <= dp[tau + 1]!)) continue;
    const y0 = dp[tau - 1]!, y2 = dp[tau + 1]!;
    const den = y0 - 2 * v + y2;
    const shift = den > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : 0;
    const hz = rate / (tau + shift);
    if (hz < fLo || hz >= fHi) continue;
    list.period[list.n] = (tau + shift) / rate;
    list.value[list.n] = Math.max(0, v - 0.25 * (y0 - y2) * shift);
    list.n += 1;
  }
}

/* Probabilities of the troughs of one frame (scratch). */
const T_P = new Float64Array(512);

/**
 * pYIN's probabilities over the troughs in `list`; the `max` most probable go (period s, d' value, probability) into the output
 * arrays from `at`, in ascending period. Returns how many; their probabilities sum to the frame's voicing evidence.
 */
export function troughProbabilities(list: TroughList, period: Float32Array, value: Float32Array, p: Float32Array, at: number, max: number): number {
  const n = list.n;
  let deepest = -1;
  /* Earliest troughs first: each wins the thresholds between its value and the lowest earlier trough. */
  let lowest = Infinity;
  for (let k = 0; k < n; k += 1) {
    const val = list.value[k]!;
    T_P[k] = 0;
    if (val < lowest) {
      T_P[k] = betaCdf(Math.min(lowest, 1)) - betaCdf(val);
      lowest = val;
      deepest = k;
    }
  }
  if (deepest >= 0) T_P[deepest] = T_P[deepest]! + NO_TROUGH * betaCdf(list.value[deepest]!);
  let kept = 0;
  for (let k = 0; k < n; k += 1) {
    if (T_P[k]! <= 1e-5) continue;
    if (kept < max) {
      period[at + kept] = list.period[k]!; value[at + kept] = list.value[k]!; p[at + kept] = T_P[k]!;
      kept += 1;
      continue;
    }
    let weakest = 0;
    for (let q = 1; q < kept; q += 1) if (p[at + q]! < p[at + weakest]!) weakest = q;
    if (T_P[k]! <= p[at + weakest]!) continue;
    for (let q = weakest; q < kept - 1; q += 1) { period[at + q] = period[at + q + 1]!; value[at + q] = value[at + q + 1]!; p[at + q] = p[at + q + 1]!; }
    period[at + kept - 1] = list.period[k]!; value[at + kept - 1] = list.value[k]!; p[at + kept - 1] = T_P[k]!;
  }
  return kept;
}

/** The refined lag at the full rate and the frame's aperiodicity (d at the lag over the two windows' energy, 0 = periodic). */
export interface Refined {
  readonly lag: number;
  readonly ap: number;
}

/** Σ_{j<w} (x[s+j] − x[s+j+τ])² (the caller keeps every index inside `x`). */
function diffAt(x: Float32Array, s: number, w: number, tau: number): number {
  let d = 0;
  for (let j = s, end = s + w; j < end; j += 1) {
    const v = x[j]! - x[j + tau]!;
    d += v * v;
  }
  return d;
}

/**
 * The period near `guide` (samples at the full rate) for the frame centred at sample `center`: a window of `cycles` periods
 * (at least `minW`, at most `maxW` samples), integer lags from the guide downhill (at most `reach` steps), a parabola through the
 * minimum. `null` when the span does not fit into the signal.
 */
export function refineLag(x: Float32Array, center: number, guide: number, cycles: number, minW: number, maxW: number, reach: number): Refined | null {
  const t0 = Math.round(guide);
  if (t0 < 3) return null;
  const w = Math.max(minW, Math.min(maxW, Math.round(cycles * guide)));
  const lagHi = t0 + reach + 1;
  let s = Math.round(center - (w + t0) / 2);
  if (s < 0) s = 0;
  if (s + w + lagHi >= x.length) s = x.length - 1 - w - lagHi;
  if (s < 0) return null;
  let lo = t0 - 1;
  let dLo = diffAt(x, s, w, lo);
  let mid = t0;
  let dMid = diffAt(x, s, w, mid);
  let dHi = diffAt(x, s, w, t0 + 1);
  /* Walk downhill while the minimum sits at an edge of the three. */
  for (let step = 0; step < reach; step += 1) {
    if (dLo < dMid && dLo <= dHi) {
      if (lo - 1 < 2) break;
      dHi = dMid; dMid = dLo; mid = lo; lo -= 1;
      dLo = diffAt(x, s, w, lo);
    } else if (dHi < dMid && dHi < dLo) {
      if (mid + 2 > lagHi) break;
      dLo = dMid; dMid = dHi; mid += 1; lo = mid - 1;
      dHi = diffAt(x, s, w, mid + 1);
    } else break;
  }
  const den = dLo - 2 * dMid + dHi;
  const shift = den > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (dLo - dHi)) / den)) : 0;
  const dMin = Math.max(0, dMid - 0.25 * (dLo - dHi) * shift);
  let e = 0;
  for (let j = s, end = s + w; j < end; j += 1) e += x[j]! * x[j]! + x[j + mid]! * x[j + mid]!;
  return { lag: mid + shift, ap: e > 0 ? dMin / e : 1 };
}
