/**
 * 2026-12-25 — WHAT ALIGNMENT AND NOTE SEGMENTATION READ (documentation/CANTORIUM.md §2.2): the pitch track and the frame features
 * brought to one length — pitched frames and their pitch, the frame classes, the level, the onset function — and the small helpers
 * both `align.ts` and `freeNotes.ts` need: an octave-tolerant pitch distance, medians, the vibrato period of a stretch. Pure.
 */

import type { F0Track, Features } from '../types';
import { VOICED } from '../types';

export interface Obs {
  readonly n: number;
  readonly hop: number;
  /** 1 where the frame is voiced and has a pitch. */
  readonly pitched: Uint8Array;
  /** Pitch in cents where pitched, NaN elsewhere. */
  readonly cents: Float32Array;
  readonly cls: Uint8Array;
  /** RMS level, dBFS. */
  readonly level: Float32Array;
  /** Onset function 0..1. */
  readonly onset: Float32Array;
}

/** A frame counts as pitched from this voicing probability on. */
const VOICED_FROM = 0.5;

/** The observations of a take on the common length of the track and the features. */
export function observe(track: F0Track, features: Features): Obs {
  const n = Math.min(track.cents.length, features.cls.length);
  const pitched = new Uint8Array(n);
  const cents = new Float32Array(n).fill(NaN);
  for (let t = 0; t < n; t += 1) {
    const c = track.cents[t]!;
    if (!Number.isNaN(c) && track.voiced[t]! >= VOICED_FROM) { pitched[t] = 1; cents[t] = c; }
  }
  /* A frame the classifier calls voiced but the tracker left without a pitch stays unpitched; the class is kept as it is. */
  const cls = features.cls.slice(0, n);
  for (let t = 0; t < n; t += 1) if (pitched[t] === 1 && cls[t] !== VOICED) cls[t] = VOICED;
  return { n, hop: track.hop, pitched, cents, cls, level: features.rmsDb.slice(0, n), onset: features.onset.slice(0, n) };
}

/**
 * Distance in cents between a sung pitch and a target, tolerant of octave errors of the tracker: an octave (or two) off counts as
 * the folded distance plus `octavePenalty` per octave.
 */
export function pitchDistance(cents: number, target: number, octavePenalty = 100): number {
  const d = cents - target;
  const k = Math.round(d / 1200);
  if (k === 0) return Math.abs(d);
  return Math.min(Math.abs(d), Math.abs(d - 1200 * k) + octavePenalty * Math.abs(k));
}

/** The median of the finite values of `x` in [from, to); NaN when there are none. */
export function medianIn(x: ArrayLike<number>, from: number, to: number): number {
  const v: number[] = [];
  for (let i = Math.max(0, from); i < Math.min(x.length, to); i += 1) if (!Number.isNaN(x[i]!)) v.push(x[i]!);
  if (v.length === 0) return NaN;
  v.sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 === 1 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** The median of a list (NaN when empty). */
export function median(values: readonly number[]): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  if (v.length === 0) return NaN;
  const m = v.length >> 1;
  return v.length % 2 === 1 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** The q-quantile (0..1) of a list (NaN when empty). */
export function quantile(values: readonly number[], q: number): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b);
  if (v.length === 0) return NaN;
  return v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))]!;
}

/**
 * The vibrato period of a pitched stretch in frames, from the autocorrelation of its pitch minus a running mean (lags of 1/8.5 …
 * 1/3.8 s); 0 when there is no regular vibrato (correlation below 0.4 or extent below 10 ct).
 */
export function vibratoPeriod(cents: ArrayLike<number>, from: number, to: number, hop: number): number {
  const n = to - from;
  const fps = 1 / hop;
  if (n < fps * 0.5) return 0;
  const w = Math.max(3, Math.round(fps * 0.25));
  const d = new Float64Array(n);
  let s = 0;
  /* Detrend with a centred running mean of 250 ms (prefix sums). */
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) pre[i + 1] = pre[i]! + cents[from + i]!;
  let e0 = 0;
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(0, i - (w >> 1)), b = Math.min(n, i + (w >> 1) + 1);
    d[i] = cents[from + i]! - (pre[b]! - pre[a]!) / (b - a);
    e0 += d[i]! * d[i]!;
    s += 1;
  }
  if (s === 0 || Math.sqrt(e0 / s) * Math.SQRT2 < 10) return 0;
  const lo = Math.max(2, Math.floor(fps / 8.5)), hi = Math.min(n - 2, Math.ceil(fps / 3.8));
  let best = 0, bestLag = 0;
  let prev = -Infinity, cur = -Infinity;
  for (let lag = lo - 1; lag <= hi + 1; lag += 1) {
    let num = 0, ea = 0, eb = 0;
    for (let i = 0; i + lag < n; i += 1) { num += d[i]! * d[i + lag]!; ea += d[i]! * d[i]!; eb += d[i + lag]! * d[i + lag]!; }
    const r = ea > 0 && eb > 0 ? num / Math.sqrt(ea * eb) : 0;
    /* A local maximum at lag − 1. */
    if (lag - 1 >= lo && cur > prev && cur >= r && cur > best) { best = cur; bestLag = lag - 1; }
    prev = cur; cur = r;
  }
  return best >= 0.4 ? bestLag : 0;
}

/** Contiguous runs of `mask[t] === 1` in [from, to) as [start, end) pairs. */
export function runsOf(mask: Uint8Array, from = 0, to = mask.length): [number, number][] {
  const out: [number, number][] = [];
  let a = -1;
  for (let t = from; t < to; t += 1) {
    if (mask[t] === 1) { if (a < 0) a = t; } else if (a >= 0) { out.push([a, t]); a = -1; }
  }
  if (a >= 0) out.push([a, to]);
  return out;
}
