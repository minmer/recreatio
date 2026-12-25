/**
 * 2026-12-25 — QUALITY GATES after every render (documentation/CANTORIUM.md §5.4): what the renderer measures on each edited note
 * it rendered, against the original at the same place of the time map —
 *
 *   splice     the mismatch of piece and original over each crossfade, dB (energy of the difference against the original):
 *              a level or phase jump shows here; fails above −20 dB unless the fade is quiet (< −60 dBFS);
 *   level      the RMS of the rendered stable part against the original's, dB; |Δ| > 1 dB fails (the intended gains are
 *              applied after the render, so they are not in it);
 *   phasiness  how much the energy between the harmonics rose, dB: the harmonic-to-inter-harmonic ratio over the stable part
 *              (frames of six periods, harmonics up to 4 kHz and below the vibrato's smear), original minus render; fails above
 *              the limit calibrated on clean ±200 ct shifts (`scripts/cantorium/render.mjs`);
 *   formant    the LPC formants F1–F3 (`dsp/lpc.ts`) of the middle of the stable part, before and after, the largest relative
 *              change in %; > 5 % fails.
 *
 * A failure marks the note; in final quality the renderer tries the next tier (`render.ts`). Pure.
 */

import { fft, hann, nextPow2 } from '../fft';
import { lpcFormants } from '../lpc';
import { centsToHz, type SungNote } from '../types';
import type { GateResult } from './render';
import { measureFade } from './splice';
import { mapForward, type TimeMap } from './timemap';

/** The limits of the gates: splice dB, level |dB|, phasiness dB, formant %. */
export const GATE_LIMITS = { splice: -20, level: 1, phasiness: 4, formant: 5 } as const;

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
  readonly a4: number;
}

const db = (power: number): number => (power > 0 ? 10 * Math.log10(power) : -120);
const round = (v: number, digits = 2): number => (Number.isFinite(v) ? Number(v.toFixed(digits)) : v);

/** Mean square of `sig` over [a, b) seconds, where `sig[0]` is at `origin` seconds; NaN when the stretch is not inside. */
function meanSquare(sig: Float32Array, sr: number, origin: number, a: number, b: number): number {
  const i0 = Math.round((a - origin) * sr), i1 = Math.round((b - origin) * sr);
  if (i0 < 0 || i1 > sig.length || i1 - i0 < 16) return NaN;
  let s = 0;
  for (let i = i0; i < i1; i += 1) s += sig[i]! * sig[i]!;
  return s / (i1 - i0);
}

/**
 * Harmonics against the energy between them over [from, to) seconds of `sig` (`origin` seconds at `sig[0]`), dB, median over
 * frames of six periods (30–90 ms). `centsAt(t)` is the pitch at a time of `sig`'s time line (seconds, same as `from`).
 */
function harmonicity(sig: Float32Array, sr: number, origin: number, from: number, to: number, centsAt: (t: number) => number, a4: number): number {
  const mid = centsAt((from + to) / 2);
  if (!Number.isFinite(mid)) return NaN;
  const L = Math.round(Math.max(0.03, Math.min(0.09, 6 / centsToHz(mid, a4))) * sr);
  const N = nextPow2(L);
  const w = hann(L);
  const re = new Float64Array(N), im = new Float64Array(N);
  const values: number[] = [];
  const i0 = Math.round((from - origin) * sr), i1 = Math.round((to - origin) * sr);
  for (let at = Math.max(0, i0); at + L <= Math.min(sig.length, i1); at += L >> 1) {
    const t0 = origin + at / sr, t1 = t0 + L / sr;
    const c0 = centsAt(t0), c1 = centsAt(t1), cm = centsAt((t0 + t1) / 2);
    if (!Number.isFinite(c0) || !Number.isFinite(c1) || !Number.isFinite(cm)) continue;
    const f0 = centsToHz(cm, a4);
    const sweep = Math.abs(2 ** ((c1 - c0) / 1200) - 1);
    const hmax = Math.max(3, Math.min(Math.floor(Math.min(4000, 0.45 * sr) / f0), sweep > 0 ? Math.floor(0.2 / sweep) : 99));
    re.fill(0); im.fill(0);
    for (let i = 0; i < L; i += 1) re[i] = sig[at + i]! * w[i]!;
    fft(re, im);
    const B = (f0 * N) / sr;
    let harm = 0, inter = 0, ni = 0;
    for (let h = 1; h <= hmax; h += 1) {
      let peak = 0;
      for (let k = Math.max(1, Math.round((h - 0.2) * B)); k <= Math.round((h + 0.2) * B) && k < N / 2; k += 1) peak = Math.max(peak, re[k]! * re[k]! + im[k]! * im[k]!);
      harm += peak;
      for (let k = Math.ceil((h + 0.35) * B); k <= Math.floor((h + 0.65) * B) && k < N / 2; k += 1) { inter += re[k]! * re[k]! + im[k]! * im[k]!; ni += 1; }
    }
    if (harm > 0 && ni > 0) values.push(10 * Math.log10(harm / hmax / Math.max(1e-30, inter / ni)));
  }
  if (values.length === 0) return NaN;
  values.sort((p, q) => p - q);
  return values[Math.floor(values.length / 2)]!;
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
  /* The middle of the stable part, at most 150 ms, for phasiness and formants. */
  const c = (a + b) / 2;
  const ma = Math.max(a, c - 0.075), mb = Math.min(b, c + 0.075);
  if (mb - ma >= 0.06) {
    const inverse = (t: number) => (map === null ? t : inverseOf(map, t));
    const hIn = harmonicity(x, sr, 0, ma, mb, g.originalAt, g.a4);
    const hOut = harmonicity(piece, sr, origin, M(ma), M(mb), (t) => g.targetAt(inverse(t)), g.a4);
    if (Number.isFinite(hIn) && Number.isFinite(hOut)) {
      const v = hIn - hOut;
      out.push({ note: note.id, gate: 'phasiness', value: round(v), ok: v <= GATE_LIMITS.phasiness });
    }
    const fIn = lpcFormants(x, sr, ma, mb);
    const fOut = lpcFormants(piece, sr, M(ma) - origin, M(mb) - origin);
    let worst = 0, any = false;
    for (let k = 0; k < 3; k += 1) {
      const p = fIn[k]!, q = fOut[k]!;
      if (!Number.isFinite(p) || !Number.isFinite(q) || p <= 0) continue;
      worst = Math.max(worst, Math.abs(q / p - 1));
      any = true;
    }
    if (any) out.push({ note: note.id, gate: 'formant', value: round(worst * 100), ok: worst * 100 <= GATE_LIMITS.formant });
  }
  return out;
}

/** Inverse of the map at a rendered time, seconds (a binary search over its anchors). */
function inverseOf(map: TimeMap, tau: number): number {
  const { src, dst } = map;
  const n = src.length;
  if (tau <= dst[0]!) return src[0]! + (tau - dst[0]!);
  if (tau >= dst[n - 1]!) return src[n - 1]! + (tau - dst[n - 1]!);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (dst[m]! <= tau) lo = m; else hi = m;
  }
  return src[lo]! + ((src[hi]! - src[lo]!) * (tau - dst[lo]!)) / Math.max(1e-12, dst[hi]! - dst[lo]!);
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
