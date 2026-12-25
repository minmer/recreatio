/**
 * 2026-12-25 — CLICKS, MOUTH NOISE AND PLOSIVES (documentation/CANTORIUM.md §6.1, item 3):
 *
 *   clicks     the signal above ~7 kHz (a 2nd-order high-pass) is the residual where a click stands out: a 1 ms frame whose peak
 *              is 10× the mean residual of the 20 ms around it, at most 3 ms long and NOT repeated within ±25 ms (a voice's
 *              glottal pulses repeat every period, a click does not). The click is replaced by least-squares autoregressive
 *              interpolation (Janssen, Veldhuis & Vries 1986; Godsill & Rayner, "Digital Audio Restoration", 1998): an AR(32)
 *              model (Levinson–Durbin, order 3 × the gap + 2, 32…160) of the 20 ms on both sides, and the missing samples that minimise
 *              its prediction error;
 *   plosives   a burst below 100 Hz that jumps 12 dB above the 30 ms before, dominates its frame and is gone within 80 ms
 *              (a sustained low note never qualifies): that stretch is cross-faded to a high-passed copy (4th order, 5 ms ramps)
 *              — a dynamic high-pass. Detected on the raw take (`detectFrom`), applied to the chain's signal.
 *
 * Consonants are left as they are: a "t" or "s" is noise lasting tens of ms, too long to be a click. Pure, in place.
 */

import { biquad, highpassSections, lowpassSections, runBiquad, runSections } from './filters';

interface DeclickOptions {
  /** 0..1, blend of the repaired signal. */
  readonly mix: number;
  /** Treat plosives too (off for the bass voice and vocal percussion, whose low bursts are music). */
  readonly plosives: boolean;
  /** The high-pass of a plosive's stretch, Hz. */
  readonly plosiveHz: number;
  /** The raw take for the plosive detector (before the chain's high-pass); `x` when absent. */
  readonly detectFrom?: Float32Array;
}

/** The AR order: at least 32, else 3 × the gap + 2 (Godsill & Rayner's rule for a gap of m samples), at most 160. */
const ORDER = 32, MAX_ORDER = 160;

/** AR coefficients a[1..p] (prediction x̂[n] = Σ a[k]·x[n − k]) from the summed autocorrelations of the Hann-windowed contexts; null if degenerate. */
function arFit(contexts: readonly Float64Array[], p: number): Float64Array | null {
  const r = new Float64Array(p + 1);
  for (const ctx of contexts) {
    const n = ctx.length;
    if (n < 2 * p) return null;
    const w = new Float64Array(n);
    for (let i = 0; i < n; i += 1) w[i] = ctx[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
    for (let k = 0; k <= p; k += 1) {
      let s = 0;
      for (let i = k; i < n; i += 1) s += w[i]! * w[i - k]!;
      r[k] = r[k]! + s;
    }
  }
  if (r[0]! <= 1e-20) return null;
  r[0] = r[0]! * (1 + 1e-6);
  const a = new Float64Array(p + 1);
  const tmp = new Float64Array(p + 1);
  let err = r[0]!;
  for (let i = 1; i <= p; i += 1) {
    let acc = r[i]!;
    for (let j = 1; j < i; j += 1) acc -= a[j]! * r[i - j]!;
    const k = acc / err;
    tmp.set(a);
    a[i] = k;
    for (let j = 1; j < i; j += 1) a[j] = tmp[j]! - k * tmp[i - j]!;
    err *= 1 - k * k;
    if (err <= 0) return null;
  }
  return a;
}

/**
 * Solve S·u = v in place of v for a symmetric positive definite S of half-bandwidth `bw` (row-major m×m; its lower triangle is
 * overwritten by the Cholesky factor, which keeps the band): O(m·bw²).
 */
function choleskyBand(S: Float64Array, v: Float64Array, m: number, bw: number): boolean {
  for (let j = 0; j < m; j += 1) {
    let d = S[j * m + j]!;
    for (let k = Math.max(0, j - bw); k < j; k += 1) d -= S[j * m + k]! * S[j * m + k]!;
    if (d <= 0) return false;
    const l = Math.sqrt(d);
    S[j * m + j] = l;
    const last = Math.min(m - 1, j + bw);
    for (let i = j + 1; i <= last; i += 1) {
      let s = S[i * m + j]!;
      for (let k = Math.max(0, i - bw); k < j; k += 1) s -= S[i * m + k]! * S[j * m + k]!;
      S[i * m + j] = s / l;
    }
  }
  for (let i = 0; i < m; i += 1) {
    let s = v[i]!;
    for (let k = Math.max(0, i - bw); k < i; k += 1) s -= S[i * m + k]! * v[k]!;
    v[i] = s / S[i * m + i]!;
  }
  for (let i = m - 1; i >= 0; i -= 1) {
    let s = v[i]!;
    const last = Math.min(m - 1, i + bw);
    for (let k = i + 1; k <= last; k += 1) s -= S[k * m + i]! * v[k]!;
    v[i] = s / S[i * m + i]!;
  }
  return true;
}

/**
 * Replace x[a, b) by least-squares AR interpolation (Janssen, Veldhuis & Vries 1986): with c = [1, −a1 … −ap] the prediction-error
 * filter of an AR model fitted on both sides of the gap, the missing samples are those that make the prediction error over every
 * row touching the gap smallest — the normal equations (CᵤᵀCᵤ)·xᵤ = −Cᵤᵀ·eₖ, a Toeplitz system solved by Cholesky. Blended by `mix`.
 */
function interpolate(x: Float32Array, a: number, b: number, sr: number, mix: number): boolean {
  const gap = b - a, p = Math.min(MAX_ORDER, Math.max(ORDER, 3 * gap + 2));
  const C = Math.min(4096, Math.max(Math.round(0.02 * sr), 8 * gap, 4 * p));
  const lf = Math.max(0, a - C), rt = Math.min(x.length, b + C);
  if (a - lf < 4 * p || rt - b < 4 * p) return false;
  const left = new Float64Array(a - lf), right = new Float64Array(rt - b);
  for (let i = 0; i < left.length; i += 1) left[i] = x[lf + i]!;
  for (let i = 0; i < right.length; i += 1) right[i] = x[b + i]!;
  const ar = arFit([left, right], p);
  if (ar === null) return false;
  const c = new Float64Array(p + 1);
  c[0] = 1;
  for (let k = 1; k <= p; k += 1) c[k] = -ar[k]!;
  /* rc[d] = Σ c[l]·c[l + d]: the Toeplitz entries of CᵤᵀCᵤ. */
  const rc = new Float64Array(p + 1);
  for (let d = 0; d <= p; d += 1) { let s = 0; for (let l = 0; l + d <= p; l += 1) s += c[l]! * c[l + d]!; rc[d] = s; }
  const S = new Float64Array(gap * gap);
  for (let i = 0; i < gap; i += 1) for (let j = 0; j < gap; j += 1) { const d = Math.abs(i - j); S[i * gap + j] = d <= p ? rc[d]! : 0; }
  for (let i = 0; i < gap; i += 1) S[i * gap + i] = S[i * gap + i]! * (1 + 1e-9);
  /* ek[n]: the known part of the prediction error at rows n = a … b + p − 1. */
  const rows = gap + p;
  const ek = new Float64Array(rows);
  for (let r = 0; r < rows; r += 1) {
    const n = a + r;
    let s = 0;
    for (let j = 0; j <= p; j += 1) { const t = n - j; if (t < a || t >= b) s += c[j]! * x[t]!; }
    ek[r] = s;
  }
  const v = new Float64Array(gap);
  for (let u = 0; u < gap; u += 1) { let s = 0; for (let j = 0; j <= p; j += 1) s += c[j]! * ek[u + j]!; v[u] = -s; }
  if (!choleskyBand(S, v, gap, p)) return false;
  for (let i = 0; i < gap; i += 1) x[a + i] = x[a + i]! + mix * (v[i]! - x[a + i]!);
  return true;
}

/** Find and repair clicks in place; returns how many were repaired. */
function clicks(x: Float32Array, sr: number, mix: number): number {
  const n = x.length;
  const F = Math.max(8, Math.round(sr * 0.001));
  const frames = Math.floor(n / F);
  if (frames < 30) return 0;
  const h = new Float32Array(n);
  runBiquad(x, biquad('highpass', Math.min(7000, sr * 0.3), sr), h);
  const fmax = new Float32Array(frames), csum = new Float64Array(frames + 1);
  for (let f = 0; f < frames; f += 1) {
    let m = 0, s = 0;
    for (let i = f * F; i < (f + 1) * F; i += 1) { const v = Math.abs(h[i]!); s += v; if (v > m) m = v; }
    fmax[f] = m;
    csum[f + 1] = csum[f]! + s / F;
  }
  /** Sum and count of the frame means over [a, b). */
  const sumOf = (a: number, b: number): readonly [number, number] => {
    const lo = Math.max(0, a), hi = Math.min(frames, b);
    return hi > lo ? [csum[hi]! - csum[lo]!, hi - lo] : [0, 0];
  };
  const around = Math.round((0.025 * sr) / F);
  let repaired = 0;
  let f = 0;
  while (f < frames) {
    /* The background: the mean residual of ±10 ms without the ±2 ms around the frame. */
    const [s1, c1] = sumOf(f - 10, f + 11), [s2, c2] = sumOf(f - 2, f + 3);
    const bg = c1 > c2 ? Math.max(0, s1 - s2) / (c1 - c2) : 0;
    const peak = fmax[f]!;
    if (peak < 1e-4 || peak < 10 * Math.max(bg, 1e-7)) { f += 1; continue; }
    /* The event: samples around the frame above a tenth of the peak. */
    const lo = Math.max(0, (f - 1) * F), hi = Math.min(n, (f + 2) * F);
    let a = -1, b = -1;
    for (let i = lo; i < hi; i += 1) if (Math.abs(h[i]!) > 0.1 * peak) { if (a < 0) a = i; b = i + 1; }
    const pad = Math.round(sr * 0.0002);
    a = Math.max(0, a - pad);
    b = Math.min(n, b + pad);
    const long = b - a > sr * 0.003;
    /* Repeated within ±25 ms (beyond ±3 ms): a pulse train, not a click. */
    let repeats = 0;
    const near = Math.ceil(0.003 * sr / F);
    for (let g = Math.max(0, f - around); g < Math.min(frames, f + around + 1); g += 1) {
      if (Math.abs(g - f) <= near) continue;
      if (fmax[g]! >= 0.4 * peak) { repeats += 1; g += near; }
    }
    if (!long && repeats < 2 && interpolate(x, a, b, sr, mix)) repaired += 1;
    f = Math.max(f + 1, Math.ceil(b / F));
  }
  return repaired;
}

/** Find plosive bursts on `detect` and high-pass those stretches of `x` in place; returns how many. */
function plosives(x: Float32Array, detect: Float32Array, sr: number, hz: number, mix: number): number {
  const F = Math.max(8, Math.round(sr * 0.005));
  const frames = Math.floor(Math.min(x.length, detect.length) / F);
  if (frames < 10) return 0;
  const low = new Float32Array(frames * F);
  runSections(detect.subarray(0, frames * F), lowpassSections(100, sr, 4), low);
  const el = new Float64Array(frames), ef = new Float64Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let sl = 0, sf = 0;
    for (let i = f * F; i < (f + 1) * F; i += 1) { sl += low[i]! * low[i]!; sf += detect[i]! * detect[i]!; }
    el[f] = sl / F; ef[f] = sf / F;
  }
  const regions: [number, number][] = [];
  const floor = 10 ** (-50 / 10);
  for (let f = 6; f < frames; f += 1) {
    if (el[f]! < floor || el[f]! < 0.5 * ef[f]!) continue;
    let before = 0;
    for (let g = f - 6; g < f; g += 1) before += el[g]!;
    before /= 6;
    if (el[f]! < 10 ** 1.2 * before) continue;
    /* Follow the burst to its peak and until it falls 15 dB under it, within 80 ms. */
    let peak = el[f]!, g = f + 1, ended = false;
    const cap = f + Math.round(0.08 * sr / F);
    for (; g < Math.min(frames, cap); g += 1) {
      if (el[g]! > peak) peak = el[g]!;
      if (el[g]! < peak * 10 ** -1.5) { ended = true; break; }
    }
    if (!ended) { f = g; continue; }
    regions.push([Math.max(0, f * F - Math.round(0.002 * sr)), Math.min(x.length, g * F + Math.round(0.005 * sr))]);
    f = g;
  }
  const ramp = Math.round(0.005 * sr), settle = Math.round(0.02 * sr);
  const sections = highpassSections(hz, sr, 4);
  for (const [a, b] of regions) {
    const from = Math.max(0, a - ramp - settle), to = Math.min(x.length, b + ramp);
    const hp = runSections(x.subarray(from, to), sections, new Float32Array(to - from));
    for (let i = Math.max(0, a - ramp); i < to; i += 1) {
      const k = i < a ? (i - (a - ramp)) / ramp : i >= b ? 1 - (i - b) / ramp : 1;
      const m = mix * (0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, k))));
      x[i] = x[i]! + m * (hp[i - from]! - x[i]!);
    }
  }
  return regions.length;
}

/** Repair clicks (and plosives when asked) in place. */
export function declick(x: Float32Array, sr: number, o: DeclickOptions): { readonly clicks: number; readonly plosives: number } {
  const mix = Math.max(0, Math.min(1, o.mix));
  if (mix === 0) return { clicks: 0, plosives: 0 };
  const p = o.plosives ? plosives(x, o.detectFrom ?? x, sr, o.plosiveHz, mix) : 0;
  const c = clicks(x, sr, mix);
  return { clicks: c, plosives: p };
}
