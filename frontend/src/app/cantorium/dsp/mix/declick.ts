/**
 * 2026-12-25 — CLICKS, MOUTH NOISE AND PLOSIVES (documentation/CANTORIUM.md §6.1, item 3):
 *
 *   clicks     the signal above ~7 kHz (a 2nd-order high-pass) is the residual where a click stands out: a 1 ms frame whose peak
 *              is 10× the mean residual of the 20 ms around it, at most 3 ms long and NOT repeated within ±25 ms (a voice's
 *              glottal pulses repeat every period, a click does not). The click is replaced by autoregressive interpolation:
 *              an AR(32) model (Levinson–Durbin) of the 10 ms before predicts forward, one of the 10 ms after predicts
 *              backward, cross-faded over the gap (the method of restoration tools since Vaseghi & Rayner 1990);
 *   plosives   a burst below 100 Hz that jumps 12 dB above the 30 ms before, dominates its frame and is gone within 80 ms
 *              (a sustained low note never qualifies): that stretch is cross-faded to a high-passed copy (4th order, 5 ms ramps)
 *              — a dynamic high-pass. Detected on the raw take (`detectFrom`), applied to the chain's signal.
 *
 * Consonants are left as they are: a "t" or "s" is noise lasting tens of ms, too long to be a click. Pure, in place.
 */

import { biquad, highpassSections, lowpassSections, runBiquad, runSections } from './filters';

export interface DeclickOptions {
  /** 0..1, blend of the repaired signal. */
  readonly mix: number;
  /** Treat plosives too (off for the bass voice and vocal percussion, whose low bursts are music). */
  readonly plosives: boolean;
  /** The high-pass of a plosive's stretch, Hz. */
  readonly plosiveHz: number;
  /** The raw take for the plosive detector (before the chain's high-pass); `x` when absent. */
  readonly detectFrom?: Float32Array;
}

const ORDER = 32;

/** AR coefficients a[1..p] (prediction x̂[n] = Σ a[k]·x[n − k]) of `ctx` by the autocorrelation method; null if degenerate. */
function arFit(ctx: Float64Array, p: number): Float64Array | null {
  const n = ctx.length;
  if (n < 2 * p) return null;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i += 1) w[i] = ctx[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  const r = new Float64Array(p + 1);
  for (let k = 0; k <= p; k += 1) {
    let s = 0;
    for (let i = k; i < n; i += 1) s += w[i]! * w[i - k]!;
    r[k] = s;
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

/** Replace x[a, b) by forward and backward AR prediction, cross-faded; blended by `mix`. */
function interpolate(x: Float32Array, a: number, b: number, mix: number): boolean {
  const gap = b - a;
  const C = Math.max(4 * ORDER, Math.min(1024, 4 * gap));
  const lf = Math.max(0, a - C), rt = Math.min(x.length, b + C);
  if (a - lf < 2 * ORDER || rt - b < 2 * ORDER) return false;
  const left = new Float64Array(a - lf);
  for (let i = 0; i < left.length; i += 1) left[i] = x[lf + i]!;
  const right = new Float64Array(rt - b);
  /* Reversed, so one forward predictor serves both directions. */
  for (let i = 0; i < right.length; i += 1) right[i] = x[rt - 1 - i]!;
  const af = arFit(left, ORDER), ab = arFit(right, ORDER);
  if (af === null || ab === null) return false;
  const fwd = new Float64Array(gap + ORDER), bwd = new Float64Array(gap + ORDER);
  for (let k = 0; k < ORDER; k += 1) { fwd[k] = left[left.length - ORDER + k]!; bwd[k] = right[right.length - ORDER + k]!; }
  for (let i = ORDER; i < gap + ORDER; i += 1) {
    let sf = 0, sb = 0;
    for (let k = 1; k <= ORDER; k += 1) { sf += af[k]! * fwd[i - k]!; sb += ab[k]! * bwd[i - k]!; }
    fwd[i] = sf;
    bwd[i] = sb;
  }
  for (let i = 0; i < gap; i += 1) {
    const c = 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / gap);
    /* bwd runs from b − 1 down to a. */
    const v = (1 - c) * fwd[ORDER + i]! + c * bwd[ORDER + gap - 1 - i]!;
    x[a + i] = x[a + i]! + mix * (v - x[a + i]!);
  }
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
    if (!long && repeats < 2 && interpolate(x, a, b, mix)) repaired += 1;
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
