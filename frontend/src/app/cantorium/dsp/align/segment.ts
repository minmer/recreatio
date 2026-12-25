/**
 * 2026-12-25 — NOTE SEGMENTATION OF PITCHED MATERIAL (documentation/CANTORIUM.md §2.2, free mode; after Tony, Mauch et al. 2015):
 * boundaries at voicing breaks, at level dips inside a voiced stretch (voiced consonants m, n, l), and at pitch steps. Vibrato is
 * ignored: the pitch is first put through a running median over one vibrato period (the take's own rate, from the
 * autocorrelation of its long stretches), which gives back the center line of a vibrato and keeps a step sharp; the steps are then
 * found by optimal partitioning (least squares plus a penalty per segment, minimum length 50 ms). Neighbours closer than 45 ct
 * are merged again (20 ct where the voice starts anew between them); a short glide or scoop belongs to the note it lands on, a piece under 80 ms between two notes and between
 * their pitches to the neighbour nearer in pitch. Level dips that repeat with the vibrato (its amplitude modulation) are not consonants, and a voicing dropout of up
 * to 15 ms without hiss (a murmur opening into its vowel) does not end a stretch. Pure.
 */

import type { Obs } from './obs';
import { medianIn, median, runsOf, vibratoPeriod } from './obs';
import { UNVOICED } from '../types';

/** Gaps up to this many frames inside a voiced stretch are bridged (tracker dropouts), unless they are an unvoiced consonant. */
const BRIDGE = 3;
/** A gap frame is an unvoiced consonant (hiss) only above this zero-crossing rate (per second); below it is the voice itself. */
const HISS_ZCR = 3000;
/** Shortest pitched stretch that can be a note (frames). */
const MIN_RUN = 12;
/** Shortest segment of the partitioning (frames). */
const MIN_SEG = 10;
/** Penalty per segment, cents² · frames. */
const BETA = 10000;
/** Pieces shorter than this between notes of one voiced stretch are transitions, not notes (frames, 80 ms). */
const MIN_NOTE = 16;
/** Neighbours closer than this are one note (cents). */
const MERGE_CENTS = 45;
/** ... unless the voice starts anew between them (an onset, a voicing dropout): then only closer than this (cents). */
const MERGE_CENTS_ATTACK = 20;
/** A level dip of this depth inside a voiced stretch splits it (dB). */
const DIP_DB = 5;

/** Pitched frames with short dropouts bridged. */
function bridged(obs: Obs, from: number, to: number): Uint8Array {
  const m = new Uint8Array(obs.n);
  for (let t = from; t < to; t += 1) m[t] = obs.pitched[t]!;
  let last = -1;
  for (let t = from; t < to; t += 1) {
    if (obs.pitched[t] !== 1) continue;
    if (last >= 0 && t - last > 1 && t - last - 1 <= BRIDGE) {
      let unvoiced = false;
      for (let k = last + 1; k < t; k += 1) if (obs.cls[k] === UNVOICED && obs.zcr[k]! >= HISS_ZCR) unvoiced = true;
      if (!unvoiced && Math.abs(obs.cents[t]! - obs.cents[last]!) < 80) for (let k = last + 1; k < t; k += 1) m[k] = 1;
    }
    last = t;
  }
  return m;
}

/** The pitch of a stretch with bridged frames filled linearly. */
function filledCurve(obs: Obs, a: number, b: number): Float64Array {
  const out = new Float64Array(b - a);
  let lastT = -1;
  for (let t = a; t < b; t += 1) {
    const c = obs.cents[t]!;
    if (Number.isNaN(c)) continue;
    if (lastT < 0) for (let k = a; k < t; k += 1) out[k - a] = c;
    else for (let k = lastT + 1; k < t; k += 1) out[k - a] = obs.cents[lastT]! + ((c - obs.cents[lastT]!) * (k - lastT)) / (t - lastT);
    out[t - a] = c;
    lastT = t;
  }
  if (lastT >= 0) for (let k = lastT + 1; k < b; k += 1) out[k - a] = obs.cents[lastT]!;
  return out;
}

/** A centred running median of odd width `w` (sorted window, binary insertion). */
function runningMedian(x: Float64Array, w: number): Float64Array {
  const n = x.length, half = w >> 1, out = new Float64Array(n);
  const win: number[] = [];
  const insert = (v: number) => {
    let lo = 0, hi = win.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (win[mid]! < v) lo = mid + 1; else hi = mid; }
    win.splice(lo, 0, v);
  };
  const remove = (v: number) => {
    let lo = 0, hi = win.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (win[mid]! < v) lo = mid + 1; else hi = mid; }
    win.splice(lo, 1);
  };
  let a = 0, b = 0;
  for (let i = 0; i < n; i += 1) {
    const na = Math.max(0, i - half), nb = Math.min(n, i + half + 1);
    while (b < nb) { insert(x[b]!); b += 1; }
    while (a < na) { remove(x[a]!); a += 1; }
    const m = win.length >> 1;
    out[i] = win.length % 2 === 1 ? win[m]! : (win[m - 1]! + win[m]!) / 2;
  }
  return out;
}

/** Optimal partitioning of `x` (least squares, penalty `beta` per segment, segments ≥ `minLen`): the inner boundaries. */
function partition(x: Float64Array, beta: number, minLen: number): number[] {
  const n = x.length;
  if (n < 2 * minLen) return [];
  const s1 = new Float64Array(n + 1), s2 = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) { s1[i + 1] = s1[i]! + x[i]!; s2[i + 1] = s2[i]! + x[i]! * x[i]!; }
  const F = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1);
  F[0] = -beta;
  const reach = 1000;
  for (let j = minLen; j <= n; j += 1) {
    for (let i = Math.max(0, j - reach); i <= j - minLen; i += 1) {
      if (F[i] === Infinity) continue;
      const len = j - i, sum = s1[j]! - s1[i]!;
      const c = F[i]! + (s2[j]! - s2[i]!) - (sum * sum) / len + beta;
      if (c < F[j]!) { F[j] = c; from[j] = i; }
    }
  }
  const cuts: number[] = [];
  for (let j = n; j > 0 && F[j] !== Infinity; j = from[j]!) if (from[j]! > 0) cuts.push(from[j]!);
  return cuts.reverse();
}

/** The take's vibrato period in frames (median over its long pitched stretches), or 0. */
function takeVibratoPeriod(obs: Obs, runs: readonly [number, number][]): number {
  const periods: number[] = [];
  for (const [a, b] of runs) {
    if ((b - a) * obs.hop < 0.5) continue;
    const curve = filledCurve(obs, a, b);
    const p = vibratoPeriod(curve, 0, curve.length, obs.hop);
    if (p > 0) periods.push(p);
    if (periods.length >= 40) break;
  }
  return periods.length === 0 ? 0 : Math.round(median(periods));
}

/**
 * Whether the level dip at frame `i` repeats one vibrato period earlier or later at the same depth while the pitch swings: the
 * level of a vibrato rises and falls with the pitch (harmonics passing the formants), a consonant does not repeat.
 */
function vibratoDip(obs: Obs, L: Float64Array, a: number, i: number, period: number): boolean {
  if (period <= 0) return false;
  let lo = Infinity, hi = -Infinity;
  for (let k = Math.max(0, i - (period >> 1)); k <= Math.min(L.length - 1, i + (period >> 1)); k += 1) {
    const c = obs.cents[a + k]!;
    if (Number.isNaN(c)) continue;
    lo = Math.min(lo, c); hi = Math.max(hi, c);
  }
  if (!(hi - lo >= 40)) return false;
  for (const at of [i - period, i + period]) {
    if (at - 4 < 0 || at + 4 >= L.length) continue;
    let low = Infinity, pitched = true;
    for (let k = at - 4; k <= at + 4; k += 1) { low = Math.min(low, L[k]!); if (obs.pitched[a + k] !== 1) pitched = false; }
    if (pitched && low <= L[i]! + 2.5) return true;
  }
  return false;
}

/** Split points at level dips (voiced consonants) inside [a, b); dips that come with the vibrato are not consonants. */
function levelDips(obs: Obs, a: number, b: number, period: number): number[] {
  const L = new Float64Array(b - a);
  for (let t = a; t < b; t += 1) {
    let s = 0, c = 0;
    for (let k = Math.max(a, t - 2); k <= Math.min(b - 1, t + 2); k += 1) { s += obs.level[k]!; c += 1; }
    L[t - a] = s / c;
  }
  const out: number[] = [];
  for (let i = 8; i < L.length - 8; i += 1) {
    if (!(L[i]! <= L[i - 1]! && L[i]! < L[i + 1]!)) continue;
    let left = -Infinity, right = -Infinity;
    for (let k = Math.max(0, i - 30); k < i; k += 1) left = Math.max(left, L[k]!);
    for (let k = i + 1; k < Math.min(L.length, i + 31); k += 1) right = Math.max(right, L[k]!);
    if (Math.min(left, right) - L[i]! < DIP_DB || vibratoDip(obs, L, a, i, period)) continue;
    if (out.length === 0 || a + i - out[out.length - 1]! >= MIN_SEG) out.push(a + i);
  }
  return out;
}

/** Whether the voice starts anew near frame `at`: an onset peak or a voicing dropout within 20 ms. */
function attackAt(obs: Obs, at: number): boolean {
  for (let t = Math.max(0, at - 4); t <= Math.min(obs.n - 1, at + 4); t += 1) if (obs.pitched[t] !== 1 || obs.onset[t]! >= 0.4) return true;
  return false;
}

/** Whether the curve over [a, b) runs one way (a glide or a scoop) rather than holding a pitch. */
function isGlide(curve: Float64Array, a: number, b: number): boolean {
  let lo = Infinity, hi = -Infinity;
  for (let i = a; i < b; i += 1) { lo = Math.min(lo, curve[i]!); hi = Math.max(hi, curve[i]!); }
  const span = hi - lo;
  return span >= 60 && Math.abs(curve[b - 1]! - curve[a]!) >= 0.6 * span;
}

/**
 * Note spans [a, b) (frames) of the pitched material in [from, to), in time order. `vibrato` is the take's vibrato period in
 * frames (pass the value of an earlier call to segment parts of a take consistently; omitted, it is measured here).
 */
export function segmentNotes(obs: Obs, from = 0, to = obs.n, vibrato?: number): [number, number][] {
  const mask = bridged(obs, from, to);
  const runs = runsOf(mask, from, to).filter(([a, b]) => b - a >= MIN_RUN);
  const period = vibrato ?? takeVibratoPeriod(obs, runs);
  const width = Math.max(5, period > 0 ? period | 1 : 7);
  const spans: [number, number][] = [];
  for (const [ra, rb] of runs) {
    /* First the dips (consonants), then the steps inside each part. */
    const parts: [number, number][] = [];
    let start = ra;
    for (const d of levelDips(obs, ra, rb, period)) { if (d - start >= MIN_SEG) { parts.push([start, d]); start = d; } }
    if (rb - start >= MIN_SEG || parts.length === 0) parts.push([start, rb]);
    else parts[parts.length - 1] = [parts[parts.length - 1]![0], rb];
    for (const [pa, pb] of parts) {
      const raw = filledCurve(obs, pa, pb);
      const smooth = runningMedian(raw, Math.min(width, (pb - pa) | 1));
      const cuts = partition(smooth, BETA, MIN_SEG);
      const bounds = [0, ...cuts, pb - pa];
      /* Segments with their medians (of the raw pitch). */
      let segs = bounds.slice(1).map((e, k) => ({ a: bounds[k]!, b: e, m: medianIn(raw, bounds[k]!, e) }));
      /* Merge neighbours closer than MERGE_CENTS. */
      let merged = true;
      while (merged && segs.length > 1) {
        merged = false;
        for (let k = 0; k + 1 < segs.length; k += 1) {
          const limit = attackAt(obs, pa + segs[k]!.b) ? MERGE_CENTS_ATTACK : MERGE_CENTS;
          if (Math.abs(segs[k]!.m - segs[k + 1]!.m) < limit) {
            const a = segs[k]!.a, b = segs[k + 1]!.b;
            segs.splice(k, 2, { a, b, m: medianIn(raw, a, b) });
            merged = true;
            break;
          }
        }
      }
      /* A short glide joins the neighbour it moves towards (the one it lands on). */
      merged = true;
      while (merged && segs.length > 1) {
        merged = false;
        for (let k = 0; k < segs.length; k += 1) {
          const sg = segs[k]!;
          if (sg.b - sg.a >= 20 || !isGlide(raw, sg.a, sg.b)) continue;
          const prev = segs[k - 1], next = segs[k + 1];
          const endV = raw[sg.b - 1]!;
          const toNext = next !== undefined && (prev === undefined || Math.abs(endV - next.m) <= Math.abs(endV - prev.m));
          if (toNext) segs.splice(k, 2, { a: sg.a, b: next!.b, m: medianIn(raw, sg.a, next!.b) });
          else segs.splice(k - 1, 2, { a: prev!.a, b: sg.b, m: medianIn(raw, prev!.a, sg.b) });
          merged = true;
          break;
        }
      }
      /*
       * A short piece between two notes whose pitch lies between theirs is the way from one to the other (a transition, a vibrato
       * trough at a legato boundary): it joins the neighbour nearer in pitch. A short note at the end of a stretch stays.
       */
      merged = true;
      while (merged && segs.length > 2) {
        merged = false;
        for (let k = 1; k + 1 < segs.length; k += 1) {
          const sg = segs[k]!, prev = segs[k - 1]!, next = segs[k + 1]!;
          const between = sg.m >= Math.min(prev.m, next.m) - 10 && sg.m <= Math.max(prev.m, next.m) + 10;
          if (sg.b - sg.a >= MIN_NOTE || !between) continue;
          if (Math.abs(sg.m - next.m) <= Math.abs(sg.m - prev.m)) segs.splice(k, 2, { a: sg.a, b: next.b, m: medianIn(raw, sg.a, next.b) });
          else segs.splice(k - 1, 2, { a: prev.a, b: sg.b, m: medianIn(raw, prev.a, sg.b) });
          merged = true;
          break;
        }
      }
      for (const sg of segs) spans.push([pa + sg.a, pa + sg.b]);
    }
  }
  return spans;
}

/** The take's vibrato period in frames, for `segmentNotes` on parts of a take. */
export function vibratoOf(obs: Obs): number {
  const runs = runsOf(bridged(obs, 0, obs.n), 0, obs.n).filter(([a, b]) => b - a >= MIN_RUN);
  return takeVibratoPeriod(obs, runs);
}
