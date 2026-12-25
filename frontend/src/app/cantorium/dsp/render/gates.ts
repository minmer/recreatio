/**
 * 2026-12-25 — QUALITY GATES after every render (documentation/CANTORIUM.md §5.4): what the renderer measures on each edited note
 * it rendered, against the original at the same place of the time map —
 *
 *   splice     the mismatch of piece and original over each crossfade, dB (energy of the difference against the original):
 *              a level or phase jump shows here; fails above −20 dB unless the fade is quiet (< −60 dBFS);
 *   level      the RMS of the rendered stable part against the original's, dB; |Δ| > 1 dB fails (the intended gains are
 *              applied after the render, so they are not in it);
 *   phasiness  the energy between the harmonics that the render ADDED, dB: per frame of six periods (harmonics up to 4 kHz and
 *              below the smear of the pitch's sweep) the inter-harmonic over harmonic power per bin — with six-period frames that is
 *              the in-band noise-to-harmonics ratio − 6 dB — median over the middle of the stable part, render minus original;
 *              −60 when nothing was added. Limit −30 dB: clean ±50…±200 ct renders of tier A reach −34.4 dB, rough noise 15 dB
 *              below the voice reads −26 dB or more (`scripts/cantorium/render.mjs`);
 *   formant    how far the render's formants moved from where they should be, % (> 5 % fails): per frame the warp of the
 *              original's harmonic envelope (dB, linear between its harmonics, scaled by the wanted formant shift) that best
 *              explains the render's harmonic levels — weighted least squares over the harmonics below 4 kHz within 30 dB of the
 *              loudest, harmonics near the envelope's peaks (the formants) counted fully, others at 0.3 — median over frames.
 *              Comparing at the render's own harmonics is what keeps the reading fair at high voices, where an LPC peak sits on the
 *              harmonic next to a formant. It also flags renders whose envelope no warp explains (TD-PSOLA at 330 Hz on "i"/"u":
 *              the strong first harmonic leaks into the second); the check script shows the flagged notes are those whose
 *              harmonic envelope is really furthest from a fresh voice at the target pitch.
 *
 * A failure marks the note; in final quality the renderer tries the next tier (`render.ts`). No resampling, a few small FFTs per
 * note. Pure.
 */

import { fft, nextPow2 } from '../fft';
import { centsToHz, type SungNote } from '../types';
import type { GateResult } from './render';
import { measureFade } from './splice';
import { mapForward, mapInverse, type TimeMap } from './timemap';

/** The limits of the gates: splice dB, level |dB|, phasiness dB (added inter-harmonic energy), formant %. */
export const GATE_LIMITS = { splice: -20, level: 1, phasiness: -30, formant: 5 } as const;

/** What the gates of one piece look at. */
export interface GateInput {
  /** The take. */
  readonly x: Float32Array;
  readonly sr: number;
  /** The rendered piece (before the gains) and the output sample of its first sample. */
  readonly piece: Float32Array;
  readonly pieceFrom: number;
  readonly map: TimeMap | null;
  /** Original pitch and wanted pitch (cents) at an input time, seconds. */
  readonly originalAt: (t: number) => number;
  readonly targetAt: (t: number) => number;
  /** The wanted formant shift (semitones) at an input time; none when absent. */
  readonly formantAt?: (t: number) => number;
  readonly a4: number;
}

interface Spectrum { readonly power: Float64Array; readonly N: number }

const db = (power: number): number => (power > 0 ? 10 * Math.log10(power) : -120);
const round = (v: number, digits = 2): number => (Number.isFinite(v) ? Number(v.toFixed(digits)) : v);
const median = (list: number[]): number => {
  if (list.length === 0) return NaN;
  list.sort((p, q) => p - q);
  return list[Math.floor(list.length / 2)]!;
};

/** Mean square of `sig` over [a, b) seconds, where `sig[0]` is at `origin` seconds; NaN when the stretch is not inside. */
function meanSquare(sig: Float32Array, sr: number, origin: number, a: number, b: number): number {
  const i0 = Math.round((a - origin) * sr), i1 = Math.round((b - origin) * sr);
  if (i0 < 0 || i1 > sig.length || i1 - i0 < 16) return NaN;
  let s = 0;
  for (let i = i0; i < i1; i += 1) s += sig[i]! * sig[i]!;
  return s / (i1 - i0);
}

/** The power spectrum of a Hann frame of six periods (30–90 ms) centred at `centre` seconds of `sig` (`sig[0]` at `origin`). */
function frameSpectrum(sig: Float32Array, sr: number, origin: number, centre: number, f0: number): Spectrum | null {
  const L = Math.round(Math.max(0.03, Math.min(0.09, 6 / f0)) * sr);
  const at = Math.round((centre - origin) * sr) - (L >> 1);
  if (at < 0 || at + L > sig.length) return null;
  const N = nextPow2(2 * L);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < L; i += 1) re[i] = sig[at + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (L - 1)));
  fft(re, im);
  const power = new Float64Array(N / 2);
  for (let k = 0; k < N / 2; k += 1) power[k] = re[k]! * re[k]! + im[k]! * im[k]!;
  return { power, N };
}

/** The peak power within ±0.2 harmonic of multiple `h` of `f0`. */
function peakAt(s: Spectrum, B: number, h: number): number {
  let peak = 0;
  for (let k = Math.max(1, Math.round((h - 0.2) * B)); k <= Math.round((h + 0.2) * B) && k < s.power.length; k += 1) peak = Math.max(peak, s.power[k]!);
  return peak;
}

/** The harmonic levels (dB) of `f0` below `fmax`. */
function harmonicLevels(s: Spectrum, sr: number, f0: number, fmax: number): Float64Array {
  const B = (f0 * s.N) / sr;
  const out = new Float64Array(Math.max(1, Math.floor(Math.min(fmax, 0.5 * sr) / f0)));
  for (let h = 1; h <= out.length; h += 1) out[h - 1] = db(peakAt(s, B, h));
  return out;
}

/** Inter-harmonic over harmonic power (per bin) over the first `hmax` harmonics. */
function interRatio(s: Spectrum, sr: number, f0: number, hmax: number): number {
  const B = (f0 * s.N) / sr;
  let harm = 0, inter = 0, ni = 0;
  for (let h = 1; h <= hmax; h += 1) {
    harm += peakAt(s, B, h);
    for (let k = Math.ceil((h + 0.35) * B); k <= Math.floor((h + 0.65) * B) && k < s.power.length; k += 1) { inter += s.power[k]!; ni += 1; }
  }
  return harm > 0 && ni > 0 ? inter / ni / (harm / hmax) : NaN;
}

/** The original's harmonic envelope (dB, linear between harmonics, clamped at the ends) at frequency `f`. */
function envelopeAt(levels: Float64Array, f0: number, f: number): number {
  const u = f / f0 - 1;
  if (u <= 0) return levels[0]!;
  const i = Math.floor(u);
  if (i + 1 >= levels.length) return levels[levels.length - 1]!;
  return levels[i]! + (levels[i + 1]! - levels[i]!) * (u - i);
}

/**
 * The frequency factor of the warp of the original's harmonic envelope (`levels`, dB at multiples of `fo`) that best explains the
 * render's harmonic levels (dB at multiples of `ft`), relative to the wanted formant factor `alpha`: 1 = formants where wanted.
 * Weighted least squares with the level offset removed, grid ±25 % in steps of 0.17 %.
 */
function envelopeShift(levels: Float64Array, fo: number, render: Float64Array, ft: number, alpha: number, weight: Float64Array): number {
  let best = 1, bestErr = Infinity;
  for (let s = -129; s <= 129; s += 1) {
    const w = alpha * 2 ** (s / 400);
    let sw = 0, sd = 0, sdd = 0;
    for (let h = 0; h < render.length; h += 1) {
      const wt = weight[h]!;
      if (wt === 0) continue;
      const d = render[h]! - envelopeAt(levels, fo, ((h + 1) * ft) / w);
      sw += wt; sd += wt * d; sdd += wt * d * d;
    }
    const err = sw > 0 ? sdd / sw - (sd / sw) ** 2 : Infinity;
    if (err < bestErr) { bestErr = err; best = w / alpha; }
  }
  return best;
}

/** The level, phasiness and formant gates of one rendered note. */
export function noteGates(g: GateInput, note: SungNote): GateResult[] {
  const { x, sr, piece, map } = g;
  const origin = g.pieceFrom / sr;
  const out: GateResult[] = [];
  let a = note.stable[0], b = note.stable[1];
  if (b - a < 0.04) { a = note.start; b = note.end; }
  if (b - a < 0.02) return out;
  const M = (t: number) => (map === null ? t : mapForward(map, t));
  /* Level. */
  const msIn = meanSquare(x, sr, 0, a, b), msOut = meanSquare(piece, sr, origin, M(a), M(b));
  if (Number.isFinite(msIn) && Number.isFinite(msOut) && msIn > 1e-12) {
    const v = db(msOut) - db(msIn);
    out.push({ note: note.id, gate: 'level', value: round(v), ok: Math.abs(v) <= GATE_LIMITS.level });
  }
  /* Phasiness and formants over the middle of the stable part, at most 150 ms, frame by frame at the same input times. */
  const c = (a + b) / 2;
  const ma = Math.max(a, c - 0.075), mb = Math.min(b, c + 0.075);
  if (mb - ma < 0.03) return out;
  const inverse = (t: number) => (map === null ? t : mapInverse(map, t));
  const rIn: number[] = [], rOut: number[] = [], shifts: number[] = [];
  for (let t = ma; t <= mb + 1e-9; t += 0.02) {
    const co = g.originalAt(t), ct = g.targetAt(t);
    if (!Number.isFinite(co) || !Number.isFinite(ct)) continue;
    const fo = centsToHz(co, g.a4), ft = centsToHz(ct, g.a4);
    const so = frameSpectrum(x, sr, 0, t, fo), st = frameSpectrum(piece, sr, origin, M(t), ft);
    if (so === null || st === null) continue;
    /* Phasiness: harmonics below 4 kHz and below the smear of the pitch's sweep over the frame (the larger of the two). */
    const half = Math.max(0.03, Math.min(0.09, 6 / Math.min(fo, ft))) / 2;
    const sweepOf = (at: (u: number) => number, u0: number, u1: number) => Math.abs(2 ** ((at(u1) - at(u0)) / 1200) - 1);
    const sweep = Math.max(sweepOf(g.originalAt, t - half, t + half), sweepOf((u) => g.targetAt(inverse(u)), M(t) - half, M(t) + half));
    const hmax = Math.max(3, Math.min(Math.floor(Math.min(4000, 0.45 * sr) / Math.max(fo, ft)), sweep > 0 && Number.isFinite(sweep) ? Math.floor(0.2 / sweep) : 99));
    const ri = interRatio(so, sr, fo, hmax), ro = interRatio(st, sr, ft, hmax);
    if (Number.isFinite(ri) && Number.isFinite(ro)) { rIn.push(ri); rOut.push(ro); }
    /* Formants: the warp of the original's envelope that explains the render's harmonics (up to 4 kHz, top 30 dB). */
    const levels = harmonicLevels(so, sr, fo, 5400), lr = harmonicLevels(st, sr, ft, 4000);
    let top = -Infinity, otop = -Infinity;
    for (const v of lr) top = Math.max(top, v);
    for (const v of levels) otop = Math.max(otop, v);
    const peaks: number[] = [];
    for (let h = 0; h < levels.length; h += 1) {
      const v = levels[h]!;
      if (v > otop - 30 && (h === 0 || v >= levels[h - 1]!) && (h + 1 === levels.length || v >= levels[h + 1]!)) peaks.push((h + 1) * fo);
    }
    const weight = new Float64Array(lr.length);
    for (let h = 0; h < lr.length; h += 1) {
      const f = (h + 1) * ft;
      /* Only where every warp of the grid reads the original between its harmonics, never below the first. */
      weight[h] = lr[h]! < top - 30 || f < 1.25 * fo ? 0 : peaks.some((F) => Math.abs(f / F - 1) <= 0.25) ? 1 : 0.3;
    }
    shifts.push(envelopeShift(levels, fo, lr, ft, 2 ** ((g.formantAt?.(t) ?? 0) / 12), weight));
  }
  if (rIn.length > 0) {
    const added = median(rOut) - median(rIn);
    const v = added > 1e-6 ? 10 * Math.log10(added) : -60;
    out.push({ note: note.id, gate: 'phasiness', value: round(v), ok: v <= GATE_LIMITS.phasiness });
  }
  if (shifts.length > 0) {
    const v = Math.abs(median(shifts) - 1) * 100;
    out.push({ note: note.id, gate: 'formant', value: round(v), ok: v <= GATE_LIMITS.formant });
  }
  return out;
}

/** The splice gates of a piece's two fades (the original is the take itself there: the map is the identity at a span's edges). */
export function spliceGates(g: GateInput, fadeIn: number, fadeOut: number, firstNote: string, lastNote: string): GateResult[] {
  const out: GateResult[] = [];
  const check = (at: number, len: number, note: string) => {
    if (len <= 0) return;
    const m = measureFade(g.x, g.piece, g.pieceFrom, at, len);
    const v = Math.max(-120, m.mismatchDb);
    out.push({ note, gate: 'splice', value: round(v, 1), ok: v <= GATE_LIMITS.splice || m.levelDb < -60 });
  };
  check(g.pieceFrom, fadeIn, firstNote);
  check(g.pieceFrom + g.piece.length - fadeOut, fadeOut, lastNote);
  return out;
}
