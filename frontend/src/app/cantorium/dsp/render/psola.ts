/**
 * 2026-12-25 — TIER A: TD-PSOLA (documentation/CANTORIUM.md §5.2), the renderer that is always there and fast enough for the
 * instant preview (Moulines & Charpentier 1990, time-domain pitch-synchronous overlap-add; written from the published method).
 *
 * The voiced material is cut into grains around the pitch marks (`marks.ts`): a raised-cosine window from the previous mark to
 * the next (asymmetric, so with nothing changed the windows add up to exactly 1 and the take comes back sample for sample). The
 * grains are laid down again one per OUTPUT period: the next output mark is one input period / pitch ratio further on, and the
 * grain used there is the input grain nearest to where the time map says that moment comes from — so periods are repeated or
 * skipped for time scaling, and pitch and time change in one pass. The signal is never resampled, so the formants stay; a formant
 * shift resamples the grains only (PSOLA formant shift). Windows never reach further than an output period (no smearing when the
 * pitch rises), grains are scaled so the power of the voice stays where it was.
 *
 * Unvoiced material (consonants, breaths, silence) is never pitch-processed: it is copied, moved by the time map in blocks with
 * short crossfades where the shift changes (`olaCopy`). At the edges of a voiced run the two meet in the first and last grain's
 * window. Pure.
 */

import { curveAt } from './curve';
import { pitchMarks, voicedRuns, type VoicedRun } from './marks';
import type { TierRenderer } from './render';
import { mapForward, mapInverse, type TimeMap } from './timemap';

/** What steers the grains, all per frame of the analysis hop (frame f at input sample `frame0 + f·spf`). */
export interface GrainControl {
  readonly sr: number;
  readonly map: TimeMap | null;
  readonly spf: number;
  readonly frame0: number;
  /** Target − original pitch, cents; `null` = unchanged. */
  readonly delta: Float32Array | null;
  /** The exact output pitch in Hz (robot effect), NaN where not held; `null` = none. */
  readonly hardHz: Float32Array | null;
  /** Formant shift, semitones; `null` = none. */
  readonly formant: Float32Array | null;
}

/** Output accumulators of one piece: output samples [from, from + y.length). */
interface Accumulator {
  readonly from: number;
  readonly y: Float64Array;
  readonly edge: Float64Array;
}

/* Half a raised cosine, 1 at 0 and 0 at 1, as a table (exactly complementary: h(r) + h(1 − r) = 1). */
const TABLE = 2048;
const HALF = (() => {
  const t = new Float64Array(TABLE + 2);
  for (let i = 0; i < TABLE; i += 1) t[i] = 0.5 + 0.5 * Math.cos((Math.PI * i) / TABLE);
  return t;
})();
const halfHann = (r: number): number => {
  if (r >= 1) return 0;
  const p = r * TABLE;
  const i = p | 0;
  return HALF[i]! + (HALF[i + 1]! - HALF[i]!) * (p - i);
};

/** The largest pitch change a grain is asked for (ratio 2.2, about 13.6 semitones). */
const MAX_RATIO = 2.2;

/**
 * Lay the grains of one voiced run (its marks, absolute input samples; `x[0]` is input sample `origin`) into the accumulator,
 * following the time map and the pitch, formant and robot curves. Adds the run's edge envelope (rise over the first grain, 1
 * between the first and last mark, fall over the last) to `acc.edge`.
 */
function psolaRun(x: Float32Array, origin: number, marks: Float64Array, ctl: GrainControl, acc: Accumulator): void {
  const K = marks.length;
  if (K < 2) return;
  const { sr, map, spf, frame0, delta, hardHz, formant } = ctl;
  const y = acc.y, o0 = acc.from, oN = o0 + y.length;
  const xEnd = origin + x.length - 1;
  const fwd = (s: number) => (map === null ? s : mapForward(map, s / sr) * sr);
  const inv = (s: number) => (map === null ? s : mapInverse(map, s / sr) * sr);
  const lastMark = marks[K - 1]!, lastPeriod = lastMark - marks[K - 2]!;
  if (fwd(marks[0]!) - lastPeriod > oN || fwd(lastMark) + lastPeriod < o0) return;

  let tau = fwd(marks[0]!);
  let prevTau = NaN;
  let k = 0;
  let firstC = NaN, firstLo = 0, lastC = NaN, lastRo = 0;
  for (let guard = 0; guard < 10_000_000; guard += 1) {
    const u = inv(tau);
    if (u > lastMark + 0.5 * lastPeriod || tau - lastPeriod > oN) break;
    while (k + 1 < K && Math.abs(marks[k + 1]! - u) <= Math.abs(marks[k]! - u)) k += 1;
    const tk = marks[k]!;
    const right = k + 1 < K ? marks[k + 1]! - tk : tk - marks[k - 1]!;
    const left = k > 0 ? tk - marks[k - 1]! : right;
    const pf = (u - frame0) / spf;
    const hz = hardHz === null ? NaN : curveAt(hardHz, pf);
    let pout = Number.isFinite(hz) && hz > 0 ? sr / hz : delta === null ? right : right / 2 ** (curveAt(delta, pf) / 1200);
    pout = Math.max(right / MAX_RATIO, Math.min(right * MAX_RATIO, pout));
    const alpha = formant === null ? 1 : 2 ** (curveAt(formant, pf) / 12);
    const first = Number.isNaN(prevTau);
    let lo = left / alpha;
    if (!first) lo = Math.min(lo, tau - prevTau);
    const ro = Math.min(right / alpha, pout);
    /* Power: the input grain stands for (left + right)/2 of time, the output grain for its own spacing. */
    const ownIn = (left + right) / 2;
    const ownOut = ((first ? left : tau - prevTau) + pout) / 2;
    const s = Math.sqrt((ownOut / ownIn) * ((left + right) / (lo + ro)));
    let center: number;
    if (alpha === 1) {
      const d = Math.round(tau - tk);
      center = tk + d;
      const n0 = Math.max(Math.ceil(tk - lo), origin, o0 - d);
      const n1 = Math.min(Math.floor(tk + ro), xEnd, oN - 1 - d);
      const il = 1 / lo, ir = 1 / ro;
      for (let n = n0; n <= n1; n += 1) {
        const rel = n - tk;
        const w = rel < 0 ? halfHann(-rel * il) : halfHann(rel * ir);
        y[n + d - o0] = y[n + d - o0]! + s * w * x[n - origin]!;
      }
    } else {
      center = tau;
      const m0 = Math.max(Math.ceil(tau - lo), o0), m1 = Math.min(Math.floor(tau + ro), oN - 1);
      const il = 1 / lo, ir = 1 / ro;
      for (let m = m0; m <= m1; m += 1) {
        const rel = m - tau;
        const pos = tk + alpha * rel - origin;
        const i = Math.floor(pos);
        if (i < 0 || i + 1 >= x.length) continue;
        const v = x[i]! + (x[i + 1]! - x[i]!) * (pos - i);
        const w = rel < 0 ? halfHann(-rel * il) : halfHann(rel * ir);
        y[m - o0] = y[m - o0]! + s * w * v;
      }
    }
    if (first) { firstC = center; firstLo = lo; }
    lastC = center; lastRo = ro;
    prevTau = tau;
    tau += pout;
  }
  if (Number.isNaN(firstC)) return;
  const e = acc.edge;
  const a0 = Math.max(o0, Math.ceil(firstC - firstLo)), a1 = Math.min(oN - 1, Math.floor(lastC + lastRo));
  for (let m = a0; m <= a1; m += 1) {
    const w = m < firstC ? halfHann((firstC - m) / firstLo) : m <= lastC ? 1 : halfHann((m - lastC) / lastRo);
    e[m - o0] = e[m - o0]! + w;
  }
}

/** Unvoiced material and silence: `x` read through the time map in 10 ms blocks, each moved whole; 2.5 ms crossfades where the shift changes. */
function olaCopy(x: Float32Array, origin: number, sr: number, map: TimeMap | null, out: Float64Array, outFrom: number): void {
  const len = out.length;
  const read = (s: number) => (s >= origin && s < origin + x.length ? x[s - origin]! : 0);
  if (map === null) {
    for (let i = 0; i < len; i += 1) out[i] = read(outFrom + i);
    return;
  }
  const H = Math.max(16, Math.round(sr * 0.01)), F = Math.max(4, Math.round(sr * 0.0025));
  const blocks = Math.ceil(len / H);
  const off = new Int32Array(blocks);
  for (let b = 0; b < blocks; b += 1) {
    const c = outFrom + b * H + H / 2;
    off[b] = Math.round(mapInverse(map, c / sr) * sr - c);
  }
  for (let b = 0; b < blocks; b += 1) {
    const end = Math.min(len, (b + 1) * H), d = off[b]!;
    for (let i = b * H; i < end; i += 1) out[i] = read(outFrom + i + d);
  }
  for (let b = 1; b < blocks; b += 1) {
    const d0 = off[b - 1]!, d1 = off[b]!;
    if (d0 === d1) continue;
    const z0 = Math.max(0, b * H - (F >> 1)), z1 = Math.min(len, z0 + F);
    for (let i = z0; i < z1; i += 1) {
      const g = ((i - z0 + 0.5) / F) * (Math.PI / 2);
      out[i] = read(outFrom + i + d0) * Math.cos(g) + read(outFrom + i + d1) * Math.sin(g);
    }
  }
}

/**
 * One rendered piece: output samples [outFrom, outFrom + outLen) of `x` (input sample `origin` at `x[0]`) with the voiced runs
 * PSOLA-processed along `ctl` and everything else copied through the time map. `hzOf` gives the f0 (Hz) at an input sample for
 * the marks; each run is marked over its own extent only.
 */
export function renderPiece(x: Float32Array, origin: number, runs: readonly VoicedRun[], hzOf: (sample: number) => number,
  ctl: GrainControl, outFrom: number, outLen: number): Float32Array {
  const yu = new Float64Array(outLen);
  olaCopy(x, origin, ctl.sr, ctl.map, yu, outFrom);
  const yv = new Float64Array(outLen), edge = new Float64Array(outLen);
  const acc: Accumulator = { from: outFrom, y: yv, edge };
  for (const run of runs) {
    const marks = pitchMarks(x, origin, run.from, run.to, ctl.sr, hzOf);
    psolaRun(x, origin, marks, ctl, acc);
  }
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const e = edge[i]!;
    out[i] = e >= 1 ? yv[i]! : yv[i]! + (1 - e) * yu[i]!;
  }
  return out;
}

/**
 * Tier A as a `TierRenderer` on a segment (no time map): voiced where both `cents` and `target` are set; the formant shift for the
 * whole segment. `a4` only places the marks (the change itself is the ratio target − cents).
 */
export const tierA: TierRenderer = (segment, sr, hop, cents, target, formantSemitones, a4 = 440) => {
  const spf = hop * sr;
  const frames = cents.length;
  const voiced = new Uint8Array(frames);
  const delta = new Float32Array(frames);
  const f0 = new Float32Array(frames).fill(NaN);
  for (let f = 0; f < frames; f += 1) {
    const c = cents[f]!, t = target[f]!;
    if (Number.isFinite(c) && Number.isFinite(t)) { voiced[f] = 1; delta[f] = t - c; f0[f] = c; }
  }
  const runs = voicedRuns(voiced, spf, 0, segment.length);
  const hzOf = (s: number) => a4 * 2 ** ((curveAt(f0, s / spf) - 6900) / 1200);
  const formant = formantSemitones !== 0 && Number.isFinite(formantSemitones) ? new Float32Array(frames).fill(formantSemitones) : null;
  return renderPiece(segment, 0, runs, hzOf, { sr, map: null, spf, frame0: 0, delta, hardHz: null, formant }, 0, segment.length);
};
