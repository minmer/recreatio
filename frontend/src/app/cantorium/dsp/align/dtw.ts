/**
 * 2026-12-25 — THE COARSE TIME MAP OF A TAKE ONTO ITS SCORE (documentation/CANTORIUM.md §2.2, "DTW hints"): dynamic time warping
 * between what was sung (per cell: share of pitched frames, their median pitch) and what the voice's notes say (per cell: the
 * written pitch or a rest), both downsampled to equal cells on the take's time line. Two resolutions: 100 ms cells in a ±12 s band
 * around the diagonal, then 20 ms cells in a ±0.6 s band around the first path. The step pattern is Sakoe & Chiba's symmetric P = 1
 * (local slope between 1/2 and 2: the time axis warps, within limits). The cost is pitch-class aware (octave errors cost little)
 * and has a voicing term. The result is a smooth map written time → expected sung time, which centres the note-level search.
 * Pure (Sakoe & Chiba 1978; Müller, "Fundamentals of Music Processing", ch. 3).
 */

import type { TargetNote } from '../types';
import type { Obs } from './obs';
import { median, pitchDistance } from './obs';

/** The cells of one resolution: share of pitched frames and their median pitch (NaN when none) of the take; the written pitch. */
interface Cells {
  readonly len: number;
  readonly voiced: Float32Array;
  readonly pitch: Float32Array;
  readonly written: Float32Array;
}

function cellsOf(obs: Obs, targets: readonly TargetNote[], cell: number): Cells {
  const len = Math.max(2, Math.ceil((obs.n * obs.hop) / cell));
  const voiced = new Float32Array(len), pitch = new Float32Array(len).fill(NaN), written = new Float32Array(len).fill(NaN);
  const per = cell / obs.hop;
  const buf: number[] = [];
  for (let c = 0; c < len; c += 1) {
    const a = Math.floor(c * per), b = Math.min(obs.n, Math.floor((c + 1) * per));
    buf.length = 0;
    for (let t = a; t < b; t += 1) if (obs.pitched[t] === 1) buf.push(obs.cents[t]!);
    voiced[c] = b > a ? buf.length / (b - a) : 0;
    if (buf.length > 0) pitch[c] = median(buf);
  }
  /* The written line: the note sounding at a cell's middle (targets sorted by start). */
  let k = 0;
  for (let c = 0; c < len; c += 1) {
    const mid = (c + 0.5) * cell;
    while (k < targets.length && targets[k]!.end <= mid) k += 1;
    const tn = targets[k];
    if (tn !== undefined && tn.start <= mid && mid < tn.end) written[c] = tn.midi * 100;
  }
  return { len, voiced, pitch, written };
}

/** Local cost of take cell i against score cell j: 0 … 3. */
function cost(a: Cells, i: number, j: number): number {
  const w = a.written[j]!, v = a.voiced[i]!;
  if (Number.isNaN(w)) return 1.5 * v;
  const p = a.pitch[i]!;
  if (Number.isNaN(p)) return 1.2;
  return v * (Math.min(pitchDistance(p, w), 300) / 100) + (1 - v) * 1.2;
}

/** The optimal path, as mean positions: per take cell the score cell, per score cell the take cell. */
interface Path {
  readonly byTake: Float64Array;
  readonly byScore: Float64Array;
}

/**
 * Banded DTW with the symmetric P = 1 pattern: rows are take cells, columns score cells, each row i allowed in [lo[i], hi[i]]
 * (the band always contains the diagonal, so a path exists).
 */
function banded(a: Cells, lo: Int32Array, hi: Int32Array): Path {
  const len = a.len;
  const off = new Int32Array(len + 1);
  for (let i = 0; i < len; i += 1) off[i + 1] = off[i]! + Math.max(0, hi[i]! - lo[i]! + 1);
  const D = new Float64Array(off[len]!).fill(Infinity);
  const B = new Uint8Array(off[len]!);
  const at = (i: number, j: number): number => (i < 0 || j < lo[i]! || j > hi[i]! ? Infinity : D[off[i]! + j - lo[i]!]!);
  for (let i = 0; i < len; i += 1) {
    for (let j = lo[i]!; j <= hi[i]!; j += 1) {
      const here = cost(a, i, j);
      let best = Infinity, step = 0;
      if (i === 0 && j === 0) { best = here; step = 3; }
      else {
        const d1 = at(i - 1, j - 1) + 2 * here;
        if (d1 < best) { best = d1; step = 0; }
        if (i >= 2 && j >= 1) {
          const d2 = at(i - 2, j - 1);
          if (d2 < Infinity) { const v = d2 + 2 * cost(a, i - 1, j) + here; if (v < best) { best = v; step = 1; } }
        }
        if (i >= 1 && j >= 2) {
          const d3 = at(i - 1, j - 2);
          if (d3 < Infinity) { const v = d3 + 2 * cost(a, i, j - 1) + here; if (v < best) { best = v; step = 2; } }
        }
      }
      D[off[i]! + j - lo[i]!] = best;
      B[off[i]! + j - lo[i]!] = step;
    }
  }
  const tSum = new Float64Array(len), tCnt = new Float64Array(len), sSum = new Float64Array(len), sCnt = new Float64Array(len);
  const put = (r: number, col: number) => { tSum[r] = tSum[r]! + col; tCnt[r] = tCnt[r]! + 1; sSum[col] = sSum[col]! + r; sCnt[col] = sCnt[col]! + 1; };
  let i = len - 1, j = len - 1;
  if (at(i, j) < Infinity) {
    for (;;) {
      put(i, j);
      const step = B[off[i]! + j - lo[i]!]!;
      if (step === 3) break;
      if (step === 0) { i -= 1; j -= 1; }
      else if (step === 1) { put(i - 1, j); i -= 2; j -= 1; }
      else { put(i, j - 1); i -= 1; j -= 2; }
      if (i < 0 || j < 0) break;
    }
  }
  const byTake = new Float64Array(len), byScore = new Float64Array(len);
  for (let k = 0; k < len; k += 1) {
    byTake[k] = tCnt[k]! > 0 ? tSum[k]! / tCnt[k]! : k;
    byScore[k] = sCnt[k]! > 0 ? sSum[k]! / sCnt[k]! : k;
  }
  return { byTake, byScore };
}

/** A band of ±`half` cells around `center[i]` and the diagonal. */
function bandAround(center: ArrayLike<number>, len: number, half: number): { lo: Int32Array; hi: Int32Array } {
  const lo = new Int32Array(len), hi = new Int32Array(len);
  for (let i = 0; i < len; i += 1) {
    const c = Math.round(center[i]!);
    lo[i] = Math.max(0, Math.min(i, c) - half);
    hi[i] = Math.min(len - 1, Math.max(i, c) + half);
  }
  return { lo, hi };
}

/** A centred running median of ±`w` cells, then a centred running mean of ±`m` cells. */
function smoothCurve(x: Float64Array, w: number, m: number): Float64Array {
  const n = x.length, med = new Float64Array(n), buf: number[] = [];
  for (let i = 0; i < n; i += 1) {
    buf.length = 0;
    for (let k = Math.max(0, i - w); k <= Math.min(n - 1, i + w); k += 1) buf.push(x[k]!);
    med[i] = median(buf);
  }
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) pre[i + 1] = pre[i]! + med[i]!;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(0, i - m), b = Math.min(n, i + m + 1);
    out[i] = (pre[b]! - pre[a]!) / (b - a);
  }
  return out;
}

/** The map written time → expected sung time (take-relative seconds), from the DTW path. */
export type TimeMap = (written: number) => number;

/**
 * The coarse time map of a take onto its pitched target notes (take-relative times, sorted by start). With no target, or a take
 * shorter than a second, the identity.
 */
export function coarseTimeMap(obs: Obs, targets: readonly TargetNote[]): TimeMap {
  if (targets.length === 0 || obs.n * obs.hop < 1) return (t) => t;
  /* Level 1: 100 ms cells, ±12 s around the diagonal. */
  const c1 = cellsOf(obs, targets, 0.1);
  const diag = new Float64Array(c1.len);
  for (let i = 0; i < c1.len; i += 1) diag[i] = i;
  const b1 = bandAround(diag, c1.len, 120);
  const path1 = banded(c1, b1.lo, b1.hi).byTake;
  /* Level 2: 20 ms cells, ±0.6 s around the first path (5 fine cells per coarse cell). */
  const c2 = cellsOf(obs, targets, 0.02);
  const center = new Float64Array(c2.len);
  for (let i = 0; i < c2.len; i += 1) {
    const f = i / 5;
    const k = Math.min(c1.len - 1, Math.floor(f));
    const k2 = Math.min(c1.len - 1, k + 1);
    center[i] = (path1[k]! + (path1[k2]! - path1[k]!) * (f - k)) * 5;
  }
  const b2 = bandAround(center, c2.len, 30);
  const byScore = banded(c2, b2.lo, b2.hi).byScore;
  /* Offsets per written cell: expected sung time − written time, smoothed (±0.5 s median, ±0.24 s mean). */
  const offs = new Float64Array(c2.len);
  for (let j = 0; j < c2.len; j += 1) offs[j] = (byScore[j]! - j) * 0.02;
  const smooth = smoothCurve(offs, 25, 12);
  return (written: number) => {
    const f = written / 0.02;
    const k = Math.max(0, Math.min(c2.len - 1, Math.floor(f)));
    const k2 = Math.min(c2.len - 1, k + 1);
    return written + smooth[k]! + (smooth[k2]! - smooth[k]!) * Math.max(0, Math.min(1, f - k));
  };
}
