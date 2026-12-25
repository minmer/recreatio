/**
 * 2026-12-25 — PITCH MARKS for TD-PSOLA (documentation/CANTORIUM.md §5.2, tier A): one mark per glottal period of a voiced run,
 * every mark at the same place in its period, so the grains cut around them line up.
 *
 * The fundamental is followed by complex demodulation along the analysis f0: the signal times e^{−iθ(t)} (θ the phase the fused
 * f0 predicts), low-passed forward and backward (zero phase), times e^{iθ(t)} again — the analytic fundamental, whose phase is the
 * TRUE phase of the first harmonic, robust to vibrato and small f0 errors, and unable to jump between two similar peaks the way
 * peak picking does. The marks sit where that phase equals the phase of the periods' energy peaks (the glottal closure and the
 * ringing after it), averaged over the run with the peaks' energies as weights: one polarity and one place through the run,
 * centred where the period's energy is. When the fundamental is weak (a high-passed bass), the rectified signal — whose
 * fundamental is the period itself — is followed instead. After Moulines & Charpentier (1990) for PSOLA marks. Pure.
 */

import { F0_MAX, F0_MIN } from '../types';

/** A stretch of voiced material, input samples [from, to). */
export interface VoicedRun {
  readonly from: number;
  readonly to: number;
}

/**
 * Contiguous voiced frames (at least `minFrames`) as sample runs. Frame f covers [frame0 + (f − ½)·spf, frame0 + (f + ½)·spf);
 * `length` clamps the last run.
 */
export function voicedRuns(voiced: Uint8Array, spf: number, frame0: number, length: number, minFrames = 3): VoicedRun[] {
  const runs: VoicedRun[] = [];
  const n = voiced.length;
  let f = 0;
  while (f < n) {
    if (voiced[f] !== 1) { f += 1; continue; }
    let g = f;
    while (g + 1 < n && voiced[g + 1] === 1) g += 1;
    if (g - f + 1 >= minFrames) {
      const from = Math.max(0, Math.round(frame0 + (f - 0.5) * spf));
      const to = Math.min(length, Math.round(frame0 + (g + 0.5) * spf));
      if (to > from) runs.push({ from, to });
    }
    f = g + 1;
  }
  return runs;
}

const BLOCK = 32;
const clampHz = (hz: number): number => (Number.isFinite(hz) ? Math.max(F0_MIN, Math.min(F0_MAX, hz)) : 200);

/** Zero-phase smoothing: a one-pole low-pass forward and backward, twice (4th order, no delay). */
function smoothZeroPhase(z: Float64Array, a: number, settle: number): void {
  const n = z.length;
  const b = 1 - a;
  for (let pass = 0; pass < 2; pass += 1) {
    let y = 0;
    const m = Math.min(n, settle);
    for (let i = 0; i < m; i += 1) y += z[i]!;
    y /= Math.max(1, m);
    for (let i = 0; i < n; i += 1) { y += b * (z[i]! - y); z[i] = y; }
    for (let i = n - 1; i >= 0; i -= 1) { y += b * (z[i]! - y); z[i] = y; }
  }
}

/**
 * The analytic fundamental of `src[at, at + n)` along `hzOf` (Hz at an absolute input sample; `origin` = the input sample of
 * `src[0]`): `re`, `im` per sample. The low-pass sits at a quarter of the lowest f0 of the stretch.
 */
function fundamental(src: Float32Array, at: number, n: number, origin: number, sr: number, hzOf: (sample: number) => number): { re: Float64Array; im: Float64Array } {
  const zr = new Float64Array(n), zi = new Float64Array(n), pr = new Float64Array(n), pi = new Float64Array(n);
  let cr = 1, ci = 0, minHz = Infinity;
  for (let b = 0; b < n; b += BLOCK) {
    const hz = clampHz(hzOf(origin + at + b + BLOCK / 2));
    if (hz < minHz) minHz = hz;
    const w = (2 * Math.PI * hz) / sr;
    const c = Math.cos(w), s = Math.sin(w);
    const end = Math.min(n, b + BLOCK);
    for (let j = b; j < end; j += 1) {
      const v = src[at + j]!;
      zr[j] = v * cr; zi[j] = v * ci; pr[j] = cr; pi[j] = ci;
      const t = cr * c + ci * s;
      ci = ci * c - cr * s;
      cr = t;
    }
    const m = 1 / Math.hypot(cr, ci);
    cr *= m; ci *= m;
  }
  const a = Math.exp((-2 * Math.PI * (minHz / 4)) / sr);
  const settle = Math.round(sr / minHz);
  smoothZeroPhase(zr, a, settle);
  smoothZeroPhase(zi, a, settle);
  for (let j = 0; j < n; j += 1) {
    const r = pr[j]! * zr[j]! + pi[j]! * zi[j]!;
    const i = pr[j]! * zi[j]! - pi[j]! * zr[j]!;
    zr[j] = r; zi[j] = i;
  }
  return { re: zr, im: zi };
}

/** Upward crossings of the phase `phi` (where the analytic fundamental points at angle phi), fractional, absolute samples. */
function crossings(re: Float64Array, im: Float64Array, first: number, phi: number): number[] {
  const c = Math.cos(phi), s = Math.sin(phi);
  const out: number[] = [];
  let prev = im[0]! * c - re[0]! * s;
  for (let j = 1; j < re.length; j += 1) {
    const q = im[j]! * c - re[j]! * s;
    if (prev < 0 && q >= 0 && re[j]! * c + im[j]! * s > 0) out.push(first + j - 1 + prev / (prev - q));
    prev = q;
  }
  return out;
}

/**
 * The pitch marks of a voiced run [from, to) of `x` (absolute input samples; `x[0]` is input sample `origin`), along the f0
 * `hzOf(sample)` in Hz. Ascending, fractional sample positions, one per period; fewer than two: the run cannot be marked.
 */
export function pitchMarks(x: Float32Array, origin: number, from: number, to: number, sr: number, hzOf: (sample: number) => number): Float64Array {
  const lo = Math.max(origin, from), hi = Math.min(origin + x.length, to);
  const n = hi - lo;
  if (n < 2.5 * (sr / clampHz(hzOf((lo + hi) / 2)))) return new Float64Array(0);
  const at = lo - origin;
  let power = 0;
  for (let j = 0; j < n; j += 1) power += x[at + j]! * x[at + j]!;
  power /= n;
  if (power <= 0) return new Float64Array(0);
  let f = fundamental(x, at, n, origin, sr, hzOf);
  let fp = 0;
  for (let j = 0; j < n; j += 1) fp += f.re[j]! * f.re[j]! + f.im[j]! * f.im[j]!;
  /* |c|² is a quarter of the harmonic's squared amplitude: its power is 2|c|². Below −30 dB of the run: follow the rectified signal. */
  if ((2 * fp) / n < power * 1e-3) {
    const rect = new Float32Array(n);
    let mean = 0;
    for (let j = 0; j < n; j += 1) mean += Math.abs(x[at + j]!);
    mean /= n;
    for (let j = 0; j < n; j += 1) rect[j] = Math.abs(x[at + j]!) - mean;
    f = fundamental(rect, 0, n, lo, sr, hzOf);
  }
  const { re, im } = f;
  /* The reference phase: where the periods' energy peaks sit (energy over ±0.25 ms), weighted by their energy. */
  const zero = crossings(re, im, lo, 0);
  const prefix = new Float64Array(n + 1);
  for (let j = 0; j < n; j += 1) prefix[j + 1] = prefix[j]! + x[at + j]! * x[at + j]!;
  const half = Math.max(1, Math.round(sr * 0.00025));
  let wr = 0, wi = 0;
  for (let k = 0; k + 1 < zero.length; k += 1) {
    const a = Math.max(0, Math.ceil(zero[k]!) - lo), b = Math.min(n - 1, Math.floor(zero[k + 1]!) - lo);
    let best = -1, bestE = -1;
    for (let j = a; j <= b; j += 1) {
      const e = prefix[Math.min(n, j + half + 1)]! - prefix[Math.max(0, j - half)]!;
      if (e > bestE) { bestE = e; best = j; }
    }
    if (best < 0) continue;
    const mag = Math.hypot(re[best]!, im[best]!);
    if (mag <= 0) continue;
    wr += (bestE * re[best]!) / mag;
    wi += (bestE * im[best]!) / mag;
  }
  const phi = wr === 0 && wi === 0 ? 0 : Math.atan2(wi, wr);
  const raw = crossings(re, im, lo, phi);
  /* One per period: drop marks closer than 0.55 periods, fill gaps longer than 1.75 periods. */
  const out: number[] = [];
  for (const m of raw) {
    const period = sr / clampHz(hzOf(m));
    if (out.length > 0) {
      let last = out[out.length - 1]!;
      if (m - last < 0.55 * period) continue;
      while (m - last > 1.75 * period) { last += period; out.push(last); }
    }
    out.push(m);
  }
  return Float64Array.from(out);
}
