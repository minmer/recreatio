/**
 * 2026-12-25 — pYIN, THE OFFLINE PITCH TRACKER (documentation/CANTORIUM.md §2.1), after Mauch & Dixon 2014 ("pYIN: a fundamental
 * frequency estimator using probabilistic threshold distributions") on de Cheveigné & Kawahara's YIN (2002). Written from the papers.
 *
 *   1. search     two searches per 5 ms frame centred on t = i·hop, each with a window sized for its band (`pitch/yin.ts`):
 *                   high  230 Hz … fmax at ~16 kHz with an 8 ms window (two periods of 250 Hz: high notes are not smeared and their
 *                         dips are sampled finely enough — at 8 kHz a 1200 Hz voice was taken for its sub-harmonic);
 *                   low   fmin … 230 Hz at ~4 kHz with a 25 ms window (one period of 40 Hz);
 *                 the take is decimated by integer factors (`pitch/decimate.ts`; 48 kHz → 16 kHz → 4 kHz). The troughs of both,
 *                 in ascending period, get pYIN's threshold probabilities: up to six candidates per frame;
 *   2. voicing    forward–backward over voiced/unvoiced with the candidate mass as evidence (`pitch/hmm.ts`);
 *   3. path       Viterbi over 20-cent bins inside every voiced run, ±160 ct per hop (follows vibrato and legato leaps, refuses
 *                 octave jumps — the numbers are in `pitch/hmm.ts`); the frame takes the candidate nearest to its bin;
 *   4. refinement the period again at the FULL rate around that candidate with a window of two periods (at least 4 ms, at most
 *                 25 ms), a parabola through the minimum (`refineLag`): sub-cent precision on stable notes, and a span short enough
 *                 not to smooth vibrato (no median filter anywhere). A frame whose refined span is aperiodic (ap > 0.5 — a window
 *                 that straddles an onset or a consonant) is unvoiced;
 *   5. edges      the search window straddles an onset for ~ 10–15 ms after the vowel starts; the frames before a voiced run (and
 *                 after it) join it, up to 40 ms, while their two-period span stays periodic (ap ≤ 0.25) at the run's pitch
 *                 (±50 ct) — voicing then starts within ~ 5 ms of where the voice reaches a fifth of its level.
 *
 * Output at `hop` from t = i·hop: cents on the MIDI scale at `a4`, NaN when unvoiced; `voiced` = the voicing posterior (≥ 0.5
 * exactly where there is a pitch: capped at 0.49 where the refinement vetoed, raised to 0.5 where an edge joined); `conf` = voicing
 * posterior × periodicity of the refined span (exp(−ap / 0.15)), half of that at joined edges, 0 when unvoiced — so a fusion can
 * weight by it.
 * Candidates (cents, probability) per frame for the octave repair in `dsp/f0.ts`; the chosen one carries the refined pitch.
 * Pure; runs in workers and in Node. Accuracy and speed: the `pitch` rows of `scripts/app-cantorium-check.mjs`.
 */

import { decimate } from './pitch/decimate';
import { decodePitch, voicingPosterior, type CandidateTable } from './pitch/hmm';
import { TroughList, YinFrames, appendTroughs, refineLag, troughProbabilities } from './pitch/yin';
import { F0_MAX, F0_MIN, HOP, centsToHz, hzToCents, type F0Candidate, type F0Candidates, type F0Track } from './types';

interface PyinOptions {
  readonly a4?: number;
  readonly hop?: number;
  readonly fmin?: number;
  readonly fmax?: number;
  /** Periods in the refinement window. Default 2. */
  readonly cycles?: number;
}

/** Candidates kept per frame. */
const MAX_CANDIDATES = 6;
/** Bin width of the pitch path, cents. */
const BIN = 20;
/** A refined span this aperiodic is not voiced. */
const AP_VETO = 0.5;
/** A frame at the edge of a voiced run joins it when its span is at most this aperiodic. */
const EDGE_AP = 0.25;
/** Where the two searches meet, Hz. */
const SPLIT = 230;

/** One search band: its signal, its frames, where its spans start. */
interface Search {
  readonly frames: YinFrames;
  readonly rate: number;
  readonly fLo: number;
  readonly fHi: number;
  /** Offset from the frame centre to the span start, samples at `rate`. */
  readonly back: number;
}

function search(x: Float32Array, rate: number, fLo: number, fHi: number, window: number, midHz: number): Search {
  /* Lags cover the band with a margin, so a trough at its edge is still interior. */
  const tauMax = Math.ceil((rate / fLo) * 1.06) + 1;
  const tauMin = Math.max(2, Math.floor((rate / fHi) * 0.94) - 1);
  const w = Math.round(rate * window);
  return { frames: new YinFrames(x, { rate, tauMin, tauMax, w }), rate, fLo, fHi, back: (w + rate / midHz) / 2 };
}

/** pYIN: the pitch track (5 ms hop) with voicing, and the candidates per frame for the octave repair. */
export function trackPyin(x: Float32Array, sr: number, options?: PyinOptions): { readonly track: F0Track; readonly candidates: F0Candidates } {
  const a4 = options?.a4 ?? 440;
  const hop = options?.hop ?? HOP;
  const fmin = options?.fmin ?? F0_MIN;
  const fmax = options?.fmax ?? F0_MAX;
  const cycles = options?.cycles ?? 2;
  const lowHz = fmin * 0.97, highHz = fmax * 1.03;

  /* The two signals: ~16 kHz, and ~4 kHz from it. */
  const f1 = Math.max(1, Math.round(sr / 16000));
  const x1 = f1 === 1 ? x : decimate(x, f1);
  const r1 = sr / f1;
  const f2 = Math.max(1, Math.round(r1 / 4000));
  const x2 = f2 === 1 ? x1 : decimate(x1, f2);
  const r2 = r1 / f2;
  const searches: Search[] = [];
  if (highHz > SPLIT) searches.push(search(x1, r1, Math.max(SPLIT, lowHz), highHz, 0.008, 400));
  if (lowHz < SPLIT) searches.push(search(x2, r2, lowHz, Math.min(SPLIT, highHz), 0.025, 100));
  const frames = Math.floor(x.length / sr / hop) + 1;

  /* 1. Candidates per frame. */
  const stride = MAX_CANDIDATES;
  const count = new Uint8Array(frames);
  const period = new Float32Array(frames * stride);
  const value = new Float32Array(frames * stride);
  const prob = new Float32Array(frames * stride);
  const cents = new Float32Array(frames * stride);
  const evidence = new Float32Array(frames);
  const list = new TroughList();
  for (let i = 0; i < frames; i += 1) {
    list.n = 0;
    const t = i * hop;
    for (const s of searches) if (s.frames.frame(Math.round(t * s.rate - s.back))) appendTroughs(s.frames, s.fLo, s.fHi, list);
    const got = troughProbabilities(list, period, value, prob, i * stride, stride);
    let sum = 0;
    for (let k = 0; k < got; k += 1) {
      const at = i * stride + k;
      cents[at] = hzToCents(1 / period[at]!, a4);
      sum += prob[at]!;
    }
    count[i] = got;
    evidence[i] = Math.min(1, sum);
  }
  const table: CandidateTable = { stride, count, cents, p: prob };

  /* 2. Voicing. */
  const posterior = voicingPosterior(evidence);

  /* 3. The pitch path inside every voiced run. */
  const cents0 = hzToCents(lowHz, a4);
  const bins = Math.ceil((hzToCents(highHz, a4) - cents0) / BIN) + 1;
  const path = new Int32Array(frames).fill(-1);
  for (let i = 0; i < frames;) {
    if (posterior[i]! < 0.5) { i += 1; continue; }
    let j = i;
    while (j < frames && posterior[j]! >= 0.5) j += 1;
    decodePitch(table, i, j, cents0, BIN, bins, path);
    i = j;
  }

  /* 4. Refinement at the full rate. */
  const outCents = new Float32Array(frames).fill(NaN);
  const outConf = new Float32Array(frames);
  const chosen = new Int8Array(frames).fill(-1);
  const minW = Math.round(0.004 * sr), maxW = Math.round(0.025 * sr);
  for (let i = 0; i < frames; i += 1) {
    const b = path[i]!;
    if (b < 0) continue;
    const binCents = cents0 + b * BIN;
    let pick = -1, dist = 2 * BIN;
    for (let k = 0; k < count[i]!; k += 1) {
      const d = Math.abs(cents[i * stride + k]! - binCents);
      if (d <= dist) { dist = d; pick = k; }
    }
    const guide = pick >= 0 ? period[i * stride + pick]! * sr : sr / centsToHz(binCents, a4);
    const refined = refineLag(x, i * hop * sr, guide, cycles, minW, maxW, Math.max(3, Math.ceil(guide * 0.04)));
    const lag = refined === null ? guide : refined.lag;
    const ap = refined === null ? (pick >= 0 ? value[i * stride + pick]! : 1) : refined.ap;
    const hz = sr / lag;
    if (ap > AP_VETO || hz < lowHz || hz > highHz) continue;
    outCents[i] = hzToCents(hz, a4);
    outConf[i] = posterior[i]! * Math.exp(-ap / 0.15);
    chosen[i] = pick;
  }

  /* 5. The edges of every voiced run, again with the short window: the long search window straddles an onset for ~ 10–15 ms
     after the vowel starts, the two-period span does not. Frames are added while the span stays periodic at the run's pitch. */
  const edgeFrames = Math.round(0.04 / hop);
  const extend = (from: number, dir: number): void => {
    let ref = outCents[from]!;
    for (let k = 1, f = from + dir; k <= edgeFrames && f >= 0 && f < frames && Number.isNaN(outCents[f]!); k += 1, f += dir) {
      const guide = sr / centsToHz(ref, a4);
      const refined = refineLag(x, f * hop * sr, guide, cycles, minW, maxW, 2);
      if (refined === null || refined.ap > EDGE_AP) break;
      const c = hzToCents(sr / refined.lag, a4);
      if (Math.abs(c - ref) > 50) break;
      outCents[f] = c;
      posterior[f] = Math.max(posterior[f]!, 0.5);
      outConf[f] = 0.5 * Math.exp(-refined.ap / 0.15);
      ref = c;
    }
  };
  const edges: number[] = [];
  for (let i = 0; i < frames; i += 1) {
    if (Number.isNaN(outCents[i]!)) continue;
    if (i > 0 && Number.isNaN(outCents[i - 1]!)) edges.push(i, -1);
    if (i + 1 < frames && Number.isNaN(outCents[i + 1]!)) edges.push(i, 1);
  }
  for (let e = 0; e < edges.length; e += 2) extend(edges[e]!, edges[e + 1]!);
  /* `voiced` ≥ 0.5 exactly where there is a pitch: a frame the refinement found aperiodic keeps its posterior, capped below. */
  for (let i = 0; i < frames; i += 1) if (Number.isNaN(outCents[i]!) && posterior[i]! >= 0.5) posterior[i] = 0.49;

  const candidateFrames: F0Candidate[][] = new Array<F0Candidate[]>(frames);
  for (let i = 0; i < frames; i += 1) {
    const one: F0Candidate[] = [];
    for (let k = 0; k < count[i]!; k += 1) {
      const at = i * stride + k;
      one.push({ cents: k === chosen[i] ? outCents[i]! : cents[at]!, p: prob[at]! });
    }
    candidateFrames[i] = one;
  }
  return {
    track: { hop, a4, cents: outCents, voiced: posterior, conf: outConf, source: 'pyin' },
    candidates: { hop, frames: candidateFrames }
  };
}
