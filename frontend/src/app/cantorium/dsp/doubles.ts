/**
 * 2026-12-25 — ALIGNING A DOUBLE (OR A HARMONY) TO ITS GUIDE (documentation/CANTORIUM.md §3.6, like VocAlign), giving the
 * `EditList.warp` of the double and optional pitch pulls.
 *
 *   1. Features every 10 ms for both takes: onset strength, the voicing class (voiced / unvoiced / quiet), the level against the
 *      take's loud level, and the pitch relative to the take's local mean (a melodic contour — octave-free, so a double an octave
 *      off or a parallel harmony still matches) with its movement.
 *   2. DTW in a band (±250 ms around the takes' placement) with a small cost for non-diagonal steps, open at both ends.
 *   3. The dense path matches the double's notes to the guide's (same score note when both name it, else the nearest onset).
 *      Anchors: every matched vowel onset goes onto the guide's; with `consonants` the consonant start goes onto the guide's
 *      (else it keeps its distance to the vowel); with `endings` the note end goes onto the guide's (else the note keeps its
 *      length). In long stretches without notes, the smoothed path is simplified to anchors with at most 2 ms error
 *      (Ramer–Douglas–Peucker).
 *   4. `tightness` scales every anchor's move: 0 = the identity, 1 = onsets on the guide's onsets.
 *   5. Pitch pulls (unison or octave doubles only): the double's note center moves towards the guide's by tightness × 70 % —
 *      some natural difference is kept; that is what makes a double sound double.
 * Times of the warp are the double's take time (where its material goes, on its own time line). Pure.
 */

import { SILENCE, BREATH, UNVOICED, VOICED, type NoteEdit, type SungNote, type TakeAnalysis, type TimeWarp } from './types';
import { clamp, quantile, roundTo } from './suggest/stats';

export interface DoubleSide {
  readonly analysis: TakeAnalysis;
  /** Session time (s) of the take's first sample. */
  readonly at: number;
}

export interface DoubleOptions {
  /** 0 = no change … 1 = onsets on the guide's. */
  readonly tightness: number;
  readonly endings: boolean;
  readonly consonants: boolean;
  /** Pull note centers towards the guide's (default true). */
  readonly pitch?: boolean;
  /** Half-width of the DTW band, ms (default 250). */
  readonly maxShiftMs?: number;
}

export interface AlignedDouble {
  readonly warp: TimeWarp;
  readonly pitch: Record<string, NoteEdit>;
}

const FRAME = 0.01;
const DIMS = 7;

/** Feature vectors every 10 ms (see the header), row-major `frames × DIMS`. */
function featuresOf(a: TakeAnalysis): { v: Float32Array; frames: number } {
  const f = a.features, hop = f.hop, per = Math.max(1, Math.round(FRAME / hop));
  const frames = Math.floor(f.rmsDb.length / per);
  const v = new Float32Array(frames * DIMS);
  const loud = quantile(f.rmsDb, 0.95);
  /* The pitch contour: cents minus a 1 s running mean of the voiced frames. */
  const cents = new Float64Array(frames).fill(NaN);
  for (let i = 0; i < frames; i += 1) {
    const k = Math.min(a.f0.cents.length - 1, Math.round(((i + 0.5) * FRAME) / a.f0.hop));
    const c = k >= 0 ? a.f0.cents[k]! : NaN;
    if (Number.isFinite(c) && a.f0.voiced[k]! >= 0.35) cents[i] = c;
  }
  const half = 50;
  let s = 0, c = 0;
  const mean = new Float64Array(frames);
  for (let i = 0; i < Math.min(frames, half); i += 1) if (Number.isFinite(cents[i]!)) { s += cents[i]!; c += 1; }
  for (let i = 0; i < frames; i += 1) {
    const add = i + half, drop = i - half - 1;
    if (add < frames && Number.isFinite(cents[add]!)) { s += cents[add]!; c += 1; }
    if (drop >= 0 && Number.isFinite(cents[drop]!)) { s -= cents[drop]!; c -= 1; }
    mean[i] = c > 0 ? s / c : NaN;
  }
  for (let i = 0; i < frames; i += 1) {
    let onset = 0, level = -120;
    const counts = [0, 0, 0, 0];
    for (let h = i * per; h < (i + 1) * per; h += 1) {
      onset = Math.max(onset, f.onset[h] ?? 0);
      level = Math.max(level, f.rmsDb[h] ?? -120);
      counts[f.cls[h] ?? SILENCE] = (counts[f.cls[h] ?? SILENCE] ?? 0) + 1;
    }
    const o = i * DIMS;
    v[o] = 2 * clamp(onset, 0, 1);
    v[o + 1] = counts[VOICED]! / per;
    v[o + 2] = counts[UNVOICED]! / per + 0.5 * (counts[BREATH]! / per);
    v[o + 3] = (counts[SILENCE]! + 0.5 * counts[BREATH]!) / per;
    v[o + 4] = clamp((level - loud) / 12, -3, 0.5);
    const rel = Number.isFinite(cents[i]!) && Number.isFinite(mean[i]!) ? clamp((cents[i]! - mean[i]!) / 200, -1.5, 1.5) : 0;
    v[o + 5] = 0.6 * rel;
    const prev = i >= 2 ? cents[i - 2]! : NaN;
    v[o + 6] = Number.isFinite(cents[i]!) && Number.isFinite(prev) ? 0.7 * clamp((cents[i]! - prev) / 50, -1, 1) : 0;
  }
  return { v, frames };
}

/** DTW in a band; returns, for every double frame, the matched guide frame (fractional: the mean of a horizontal run). */
function dtw(d: { v: Float32Array; frames: number }, g: { v: Float32Array; frames: number }, shift: number, w: number): Float64Array {
  const N = d.frames, M = g.frames, B = 2 * w + 1;
  const D = new Float32Array(N * B).fill(Infinity);
  const step = new Int8Array(N * B);
  const pen = 0.15;
  const cost = (i: number, j: number): number => {
    let s = 0;
    const a = i * DIMS, b = j * DIMS;
    for (let k = 0; k < DIMS; k += 1) { const x = d.v[a + k]! - g.v[b + k]!; s += x * x; }
    return Math.sqrt(s);
  };
  for (let i = 0; i < N; i += 1) {
    const j0 = i + shift - w;
    for (let b = 0; b < B; b += 1) {
      const j = j0 + b;
      if (j < 0 || j >= M) continue;
      const c = cost(i, j);
      if (i === 0) { D[b] = c; step[b] = 0; continue; }
      const row = (i - 1) * B;
      const diag = D[row + b]!;
      const vert = b + 1 < B ? D[row + b + 1]! + pen : Infinity;
      const horz = b > 0 ? D[i * B + b - 1]! + pen : Infinity;
      let best = diag, s = 0;
      if (vert < best) { best = vert; s = 1; }
      if (horz < best) { best = horz; s = 2; }
      D[i * B + b] = best + c;
      step[i * B + b] = s;
    }
  }
  /* Open end: the best cell of the last row. */
  let b = 0;
  for (let k = 1; k < B; k += 1) if (D[(N - 1) * B + k]! < D[(N - 1) * B + b]!) b = k;
  const sum = new Float64Array(N), cnt = new Float64Array(N);
  let i = N - 1;
  while (i >= 0) {
    const j = i + shift - w + b;
    sum[i] = sum[i]! + j; cnt[i] = cnt[i]! + 1;
    const s = step[i * B + b]!;
    if (i === 0) break;
    if (s === 0) i -= 1;
    else if (s === 1) { i -= 1; b += 1; }
    else b -= 1;
    if (b < 0 || b >= B) break;
  }
  const out = new Float64Array(N);
  let lastJ = shift;
  for (let k = 0; k < N; k += 1) { if (cnt[k]! > 0) lastJ = sum[k]! / cnt[k]!; out[k] = lastJ; }
  return out;
}

/** Ramer–Douglas–Peucker on a polyline (x ascending), tolerance in y. */
function simplify(xs: readonly number[], ys: readonly number[], tol: number): number[] {
  const keep = new Uint8Array(xs.length);
  if (xs.length === 0) return [];
  keep[0] = 1; keep[xs.length - 1] = 1;
  const stack: [number, number][] = [[0, xs.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    let worst = -1, at = -1;
    for (let k = a + 1; k < b; k += 1) {
      const t = (xs[k]! - xs[a]!) / (xs[b]! - xs[a]! || 1);
      const e = Math.abs(ys[k]! - (ys[a]! + t * (ys[b]! - ys[a]!)));
      if (e > worst) { worst = e; at = k; }
    }
    if (worst > tol && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out: number[] = [];
  for (let k = 0; k < xs.length; k += 1) if (keep[k] === 1) out.push(k);
  return out;
}

interface Anchor { readonly s: number; readonly t: number; readonly rank: number }

/** Match the double's notes to the guide's along the path: the same score note when both name it, else the nearest onset. */
function matchNotes(dn: readonly SungNote[], gn: readonly SungNote[], map: (s: number) => number): [SungNote, SungNote][] {
  const out: [SungNote, SungNote][] = [];
  const guide = [...gn].sort((a, b) => a.start - b.start);
  let from = 0;
  for (const n of [...dn].sort((a, b) => a.start - b.start)) {
    const want = map(n.start);
    let best = -1, bestE = Infinity;
    for (let k = from; k < guide.length; k += 1) {
      const g = guide[k]!;
      const e = Math.abs(g.start - want) - (n.target !== null && g.target === n.target ? 0.05 : 0);
      if (e < bestE) { bestE = e; best = k; }
      if (g.start - want > 0.3) break;
    }
    if (best >= 0 && bestE < 0.1) { out.push([n, guide[best]!]); from = best + 1; }
  }
  return out;
}

/** Align `double` to `guide` (see the header). */
export function alignDouble(guide: DoubleSide, double: DoubleSide, options: DoubleOptions): AlignedDouble {
  const dur = double.analysis.duration;
  const tight = clamp(options.tightness, 0, 1);
  if (tight === 0) return { warp: { source: [0, dur], target: [0, dur] }, pitch: {} };
  const fd = featuresOf(double.analysis), fg = featuresOf(guide.analysis);
  const offset = guide.at - double.at;
  const shift = Math.round((double.at - guide.at) / FRAME);
  const w = Math.max(3, Math.round((options.maxShiftMs ?? 250) / 1000 / FRAME));
  const path = dtw(fd, fg, shift, w);
  /* The dense map in the double's own time: smoothed over 50 ms, kept monotonic. */
  const N = fd.frames;
  const dense = new Float64Array(N);
  for (let i = 0; i < N; i += 1) {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - 2); k <= Math.min(N - 1, i + 2); k += 1) { s += path[k]!; c += 1; }
    dense[i] = (s / c) * FRAME + offset;
  }
  for (let i = 1; i < N; i += 1) dense[i] = clamp(dense[i]!, dense[i - 1]! + 0.25 * FRAME, dense[i - 1]! + 4 * FRAME);
  const map = (s: number): number => {
    if (N === 0) return s;
    const x = s / FRAME, i = Math.floor(x);
    if (i < 0) return dense[0]! + (s - 0);
    if (i >= N - 1) return dense[N - 1]! + (s - (N - 1) * FRAME);
    return dense[i]! + (dense[i + 1]! - dense[i]!) * (x - i);
  };

  const pairs = matchNotes(double.analysis.align.notes, guide.analysis.align.notes, (s) => map(s) - offset);
  const anchors: Anchor[] = [];
  for (const [n, g] of pairs) {
    const on = g.start + offset;
    anchors.push({ s: n.start, t: on, rank: 0 });
    if (n.start - n.pre >= 0.01) anchors.push({ s: n.pre, t: options.consonants && g.start - g.pre >= 0.01 ? g.pre + offset : on - (n.start - n.pre), rank: 1 });
    anchors.push({ s: n.end, t: options.endings ? g.end + offset : on + (n.end - n.start), rank: 2 });
  }
  anchors.sort((a, b) => a.s - b.s || a.rank - b.rank);
  /* Strictly increasing in both: an anchor that would fold time back loses against a stronger one. */
  const kept: Anchor[] = [];
  for (const a of anchors) {
    const last = kept[kept.length - 1];
    if (last === undefined || (a.s > last.s + 1e-4 && a.t > last.t + 1e-4)) { kept.push(a); continue; }
    if (a.rank < last.rank) {
      kept.pop();
      const before = kept[kept.length - 1];
      if (before === undefined || (a.s > before.s + 1e-4 && a.t > before.t + 1e-4)) kept.push(a);
    }
  }
  /* Long stretches without notes follow the path (offset to meet the anchors on both sides), simplified to ≤ 2 ms. */
  const points: Anchor[] = [...kept];
  const edges = [{ s: 0, t: NaN }, ...kept, { s: dur, t: NaN }];
  for (let k = 0; k + 1 < edges.length; k += 1) {
    const a = edges[k]!, b = edges[k + 1]!;
    if (b.s - a.s < 0.3) continue;
    const ra = Number.isFinite(a.t) ? a.t - map(a.s) : Number.isFinite(b.t) ? b.t - map(b.s) : 0;
    const rb = Number.isFinite(b.t) ? b.t - map(b.s) : ra;
    const xs: number[] = [], ys: number[] = [];
    for (let s = a.s; s <= b.s + 1e-9; s += FRAME) {
      const u = (s - a.s) / (b.s - a.s);
      xs.push(s); ys.push(map(s) + ra + (rb - ra) * u);
    }
    for (const i of simplify(xs, ys, 0.002)) {
      const s = xs[i]!;
      if (s <= a.s + 1e-4 || s >= b.s - 1e-4) continue;
      points.push({ s, t: ys[i]!, rank: 3 });
    }
  }
  /* The ends of the take keep the displacement of the nearest point. */
  points.sort((a, b) => a.s - b.s);
  const firstP = points[0], lastP = points[points.length - 1];
  const d0 = firstP === undefined ? map(0) : firstP.t - firstP.s, d1 = lastP === undefined ? map(dur) - dur : lastP.t - lastP.s;
  if (firstP === undefined || firstP.s > 1e-4) points.unshift({ s: 0, t: d0, rank: 4 });
  if (lastP === undefined || lastP.s < dur - 1e-4) points.push({ s: dur, t: dur + d1, rank: 4 });

  const source: number[] = [], target: number[] = [];
  for (const p of points) {
    const t = p.s + tight * (p.t - p.s);
    if (source.length > 0 && (p.s <= source[source.length - 1]! + 1e-4 || t <= target[target.length - 1]! + 1e-4)) continue;
    source.push(roundTo(p.s, 0.0001)); target.push(roundTo(t, 0.0001));
  }

  const pitch: Record<string, NoteEdit> = {};
  if (options.pitch !== false) {
    const gs = new Map(guide.analysis.shapes.map((s) => [s.id, s.center]));
    const ds = new Map(double.analysis.shapes.map((s) => [s.id, s.center]));
    for (const [n, g] of pairs) {
      const a = ds.get(n.id), b = gs.get(g.id);
      if (a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      const d = b - a - 1200 * Math.round((b - a) / 1200);
      if (Math.abs(d) >= 100) continue;
      const off = roundTo(tight * 0.7 * d, 0.1);
      if (Math.abs(off) >= 0.5) pitch[n.id] = { centerOffsetCents: off };
    }
  }
  return { warp: { source, target }, pitch };
}
