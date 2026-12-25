/**
 * 2026-12-25 — pYIN, THE OFFLINE PITCH TRACKER (documentation/CANTORIUM.md §2.1), after Mauch & Dixon 2014 ("pYIN: a fundamental
 * frequency estimator using probabilistic threshold distributions") on de Cheveigné & Kawahara's YIN (2002). Written from the papers.
 *
 *   1. search     the take decimated to ~8 kHz (`pitch/decimate.ts`; 48 kHz → 8 kHz), one frame per hop (5 ms) centred on t = i·hop,
 *                 a 25 ms integration window (one period of 40 Hz); the cumulative-mean-normalised difference by FFT and the
 *                 probabilistic thresholds give up to six candidates per frame with probabilities (`pitch/yin.ts`);
 *   2. voicing    forward–backward over voiced/unvoiced with the candidate mass as evidence (`pitch/hmm.ts`);
 *   3. path       Viterbi over 20-cent bins inside every voiced run, ±160 ct per hop (follows vibrato and legato leaps, refuses
 *                 octave jumps — the numbers are in `pitch/hmm.ts`); the frame takes the candidate nearest to its bin;
 *   4. refinement the period again at the FULL rate around that candidate with a window of two periods (at least 4 ms, at most
 *                 25 ms), a parabola through the minimum (`refineLag`): sub-cent precision on stable notes, and a span short enough
 *                 not to smooth vibrato (no median filter anywhere). A frame whose refined span is aperiodic (ap > 0.5 — a window
 *                 that straddles an onset or a consonant) is unvoiced.
 *
 * Output at `hop` from t = i·hop: cents on the MIDI scale at `a4`, NaN when unvoiced; `voiced` = the voicing posterior; `conf` =
 * voicing posterior × periodicity of the refined span (exp(−ap / 0.15)), 0 when unvoiced — so a fusion can weight by it.
 * Candidates (cents, probability) per frame for the octave repair in `dsp/f0.ts`; the chosen one carries the refined pitch.
 * Pure; runs in workers and in Node. Speed: see the `pitch` rows of `scripts/app-cantorium-check.mjs`.
 */

import { decimate } from './pitch/decimate';
import { decodePitch, voicingPosterior, type CandidateTable } from './pitch/hmm';
import { YinFrames, refineLag, troughCandidates } from './pitch/yin';
import { F0_MAX, F0_MIN, HOP, centsToHz, hzToCents, type F0Candidate, type F0Candidates, type F0Track } from './types';

export interface PyinOptions {
  readonly a4?: number;
  readonly hop?: number;
  readonly fmin?: number;
  readonly fmax?: number;
  /** Rate of the candidate search, Hz (the take is decimated by an integer factor to about this). Default 8000. */
  readonly rate?: number;
  /** Periods in the refinement window. Default 2. */
  readonly cycles?: number;
}

/** Candidates kept per frame. */
const MAX_CANDIDATES = 6;
/** Bin width of the pitch path, cents. */
const BIN = 20;
/** A refined span this aperiodic is not voiced. */
const AP_VETO = 0.5;

/** pYIN: the pitch track (5 ms hop) with voicing, and the candidates per frame for the octave repair. */
export function trackPyin(x: Float32Array, sr: number, options?: PyinOptions): { readonly track: F0Track; readonly candidates: F0Candidates } {
  const a4 = options?.a4 ?? 440;
  const hop = options?.hop ?? HOP;
  const fmin = options?.fmin ?? F0_MIN;
  const fmax = options?.fmax ?? F0_MAX;
  const cycles = options?.cycles ?? 2;
  const factor = Math.max(1, Math.round(sr / (options?.rate ?? 8000)));
  const rate = sr / factor;
  const xd = factor === 1 ? x : decimate(x, factor);
  const tauMax = Math.ceil(rate / fmin) + 1;
  const tauMin = Math.max(2, Math.floor(rate / fmax) - 1);
  const w = Math.max(tauMax - 1, Math.round(rate * 0.025));
  const yin = new YinFrames(xd, { rate, tauMin, tauMax, w });
  const frames = Math.floor(x.length / sr / hop) + 1;

  /* 1. Candidates per frame. */
  const stride = MAX_CANDIDATES;
  const count = new Uint8Array(frames);
  const lag = new Float32Array(frames * stride);
  const value = new Float32Array(frames * stride);
  const prob = new Float32Array(frames * stride);
  const cents = new Float32Array(frames * stride);
  const evidence = new Float32Array(frames);
  const lowHz = fmin * 0.97, highHz = fmax * 1.03;
  const tauMid = rate / 150;
  for (let i = 0; i < frames; i += 1) {
    const c = i * hop * rate;
    if (!yin.frame(Math.round(c - (w + tauMid) / 2))) continue;
    const got = troughCandidates(yin, lag, value, prob, i * stride, stride);
    let kept = 0, sum = 0;
    for (let k = 0; k < got; k += 1) {
      const at = i * stride + k;
      const hz = rate / lag[at]!;
      if (hz < lowHz || hz > highHz) continue;
      const to = i * stride + kept;
      lag[to] = lag[at]!; value[to] = value[at]!; prob[to] = prob[at]!;
      cents[to] = hzToCents(hz, a4);
      sum += prob[at]!;
      kept += 1;
    }
    count[i] = kept;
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
    const guide = pick >= 0 ? lag[i * stride + pick]! * factor : sr / centsToHz(binCents, a4);
    const refined = refineLag(x, i * hop * sr, guide, cycles, minW, maxW, Math.max(3, Math.ceil(guide * 0.04)));
    const period = refined === null ? guide : refined.lag;
    const ap = refined === null ? (pick >= 0 ? value[i * stride + pick]! : 1) : refined.ap;
    const hz = sr / period;
    if (ap > AP_VETO || hz < lowHz || hz > highHz) continue;
    outCents[i] = hzToCents(hz, a4);
    outConf[i] = posterior[i]! * Math.exp(-ap / 0.15);
    chosen[i] = pick;
  }

  const candidateFrames: F0Candidate[][] = new Array<F0Candidate[]>(frames);
  for (let i = 0; i < frames; i += 1) {
    const list: F0Candidate[] = [];
    for (let k = 0; k < count[i]!; k += 1) {
      const at = i * stride + k;
      list.push({ cents: k === chosen[i] ? outCents[i]! : cents[at]!, p: prob[at]! });
    }
    candidateFrames[i] = list;
  }
  return {
    track: { hop, a4, cents: outCents, voiced: posterior, conf: outConf, source: 'pyin' },
    candidates: { hop, frames: candidateFrames }
  };
}
