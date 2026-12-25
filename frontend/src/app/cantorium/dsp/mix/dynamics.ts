/**
 * 2026-12-25 — DYNAMICS of the mix chain (documentation/CANTORIUM.md §6.1, items 5, 6 and 8):
 *
 *   active level  the median RMS of a signal's sung 50 ms frames (above −70 dBFS and within 40 dB of the loudest): the reference
 *                 every threshold here is relative to, so a stage works the same however hot the take was recorded;
 *   leveling      a slow rider before compression: the 400 ms RMS of the sung frames against the track's median, corrected by
 *                 `amount`, at most ±`maxDb`, smoothed forward and backward (no lag); pauses keep the gain of the phrase next to
 *                 them, so silence is never pulled up;
 *   compressor    feed-forward with an RMS detector (5 ms), a soft knee and attack/release smoothing of the gain in dB
 *                 (Giannoulis, Massberg & Reiss, "Digital Dynamic Range Compressor Design — A Tutorial and Analysis", JAES 2012);
 *                 the gain is computed every 16 samples and interpolated; several channels share one detector (linked);
 *   de-esser      split-band: the 5–9 kHz band is taken out (high-pass then low-pass) and only it is turned down,
 *                 y = x − (1 − g)·band, so at g = 1 the signal is exactly the input. A frame counts as sibilant only where the band
 *                 is within 9 dB of the whole signal (vowels never are); its threshold is relative to the voice's active level.
 *
 * Thresholds (`thresholdDb`) are in dB relative to the active level of the stage's input. Pure, in place.
 */

import type { CompStage } from './types';
import { biquad, poleOf, runBiquad } from './filters';

const BLOCK = 16;

/** The median RMS level (dBFS) of the active `frameMs` frames of the channels; −∞ for silence. */
export function activeLevelDb(channels: readonly Float32Array[], sr: number, frameMs = 50): number {
  const len = Math.max(1, Math.round((sr * frameMs) / 1000));
  const n = channels.reduce((m, c) => Math.max(m, c.length), 0);
  const count = Math.floor(n / len);
  if (count === 0) return -Infinity;
  const db = new Float64Array(count);
  let loudest = -Infinity;
  for (let f = 0; f < count; f += 1) {
    let acc = 0;
    for (const x of channels) {
      const end = Math.min(x.length, (f + 1) * len);
      for (let i = f * len; i < end; i += 1) acc += x[i]! * x[i]!;
    }
    const v = 10 * Math.log10(acc / (len * channels.length) + 1e-30);
    db[f] = v;
    if (v > loudest) loudest = v;
  }
  const gate = Math.max(-70, loudest - 40);
  const kept: number[] = [];
  for (let f = 0; f < count; f += 1) if (db[f]! > gate) kept.push(db[f]!);
  if (kept.length === 0) return -Infinity;
  kept.sort((a, b) => a - b);
  return kept[Math.floor(kept.length / 2)]!;
}

/** The static curve of a compressor with a soft knee: gain change in dB (≤ 0) for a level `over` dB above the threshold. */
export function kneeGain(over: number, ratio: number, knee: number): number {
  const slope = 1 - 1 / Math.max(1, ratio);
  if (knee > 0 && 2 * Math.abs(over) <= knee) return (-slope * (over + knee / 2) ** 2) / (2 * knee);
  return over <= 0 ? 0 : -slope * over;
}

/**
 * Compress the channels in place (linked: one detector over all of them). `refDb` is the level the threshold is relative to
 * (`activeLevelDb` of the input; pass 0 for an absolute dBFS threshold). Returns the largest and the mean gain reduction (dB, ≥ 0).
 */
export function compress(channels: readonly Float32Array[], stage: CompStage, sr: number, refDb: number): { readonly maxDb: number; readonly meanDb: number } {
  const n = channels.reduce((m, c) => Math.max(m, c.length), 0);
  if (n === 0 || !Number.isFinite(refDb)) return { maxDb: 0, meanDb: 0 };
  const rate = sr / BLOCK;
  const aDet = poleOf(5, rate);
  const aAtt = poleOf(stage.attackMs, rate);
  const aRel = poleOf(stage.releaseMs, rate);
  const T = refDb + stage.thresholdDb;
  const blocks = Math.ceil(n / BLOCK);
  const gains = new Float32Array(blocks + 1);
  let det = 10 ** (T / 10) * 1e-3;
  let gs = 0;
  let worst = 0, sum = 0;
  const share = 1 / channels.length;
  for (let b = 0; b < blocks; b += 1) {
    const from = b * BLOCK, to = Math.min(n, from + BLOCK);
    let acc = 0;
    for (const x of channels) {
      const end = Math.min(to, x.length);
      for (let i = from; i < end; i += 1) acc += x[i]! * x[i]!;
    }
    const ms = (acc * share) / (to - from);
    det = aDet * det + (1 - aDet) * ms;
    const level = 10 * Math.log10(det + 1e-30);
    const gc = kneeGain(level - T, stage.ratio, stage.kneeDb);
    gs = gc < gs ? aAtt * gs + (1 - aAtt) * gc : aRel * gs + (1 - aRel) * gc;
    if (-gs > worst) worst = -gs;
    sum += -gs;
    gains[b + 1] = 10 ** ((gs + stage.makeupDb) / 20);
  }
  gains[0] = gains[1]!;
  for (const x of channels) applyBlockGains(x, gains);
  return { maxDb: worst, meanDb: sum / blocks };
}

/** Multiply `x` by a gain given every BLOCK samples (gains[b] at the start of block b, gains[b + 1] at its end), interpolated. */
function applyBlockGains(x: Float32Array, gains: Float32Array): void {
  const n = x.length;
  const step = 1 / BLOCK;
  for (let b = 0, i = 0; i < n; b += 1) {
    const g0 = gains[b]!, d = (gains[b + 1]! - g0) * step;
    const end = Math.min(n, i + BLOCK);
    let g = g0;
    for (; i < end; i += 1) { g += d; x[i] = x[i]! * g; }
  }
}

/**
 * The leveling rider, in place: ±`maxDb` at most, `amount` 0..1 of the deviation from the track's median phrase level corrected.
 * Returns the range of gains used (dB).
 */
export function level(x: Float32Array, sr: number, maxDb: number, amount: number): { readonly minDb: number; readonly maxDb: number } {
  const len = Math.max(1, Math.round(sr * 0.01));
  const frames = Math.ceil(x.length / len);
  if (frames === 0 || amount <= 0 || maxDb <= 0) return { minDb: 0, maxDb: 0 };
  const p = new Float64Array(frames);
  let loudest = -Infinity;
  for (let f = 0; f < frames; f += 1) {
    let acc = 0;
    const end = Math.min(x.length, (f + 1) * len);
    for (let i = f * len; i < end; i += 1) acc += x[i]! * x[i]!;
    p[f] = acc / (end - f * len);
    const db = 10 * Math.log10(p[f]! + 1e-30);
    if (db > loudest) loudest = db;
  }
  const gate = 10 ** (Math.max(-65, loudest - 40) / 10);
  /* Windowed mean power over the active frames of ±200 ms. */
  const cs = new Float64Array(frames + 1), cc = new Float64Array(frames + 1);
  for (let f = 0; f < frames; f += 1) {
    const on = p[f]! > gate;
    cs[f + 1] = cs[f]! + (on ? p[f]! : 0);
    cc[f + 1] = cc[f]! + (on ? 1 : 0);
  }
  const half = 20;
  const local = new Float64Array(frames).fill(NaN);
  const kept: number[] = [];
  for (let f = 0; f < frames; f += 1) {
    if (p[f]! <= gate) continue;
    const a = Math.max(0, f - half), b = Math.min(frames, f + half + 1);
    const count = cc[b]! - cc[a]!;
    if (count < 5) continue;
    local[f] = 10 * Math.log10((cs[b]! - cs[a]!) / count);
    kept.push(local[f]!);
  }
  if (kept.length === 0) return { minDb: 0, maxDb: 0 };
  kept.sort((u, v) => u - v);
  const target = kept[Math.floor(kept.length / 2)]!;
  const g = new Float64Array(frames);
  let last = NaN;
  for (let f = 0; f < frames; f += 1) {
    if (!Number.isNaN(local[f]!)) last = Math.max(-maxDb, Math.min(maxDb, amount * (target - local[f]!)));
    g[f] = last;
  }
  /* Frames before the first phrase take its gain. */
  let first = NaN;
  for (let f = frames - 1; f >= 0; f -= 1) {
    if (!Number.isNaN(g[f]!)) first = g[f]!;
    else g[f] = first;
  }
  /* Zero-phase smoothing (80 ms forward and backward). */
  const a = poleOf(80, 100);
  for (let f = 1; f < frames; f += 1) g[f] = a * g[f - 1]! + (1 - a) * g[f]!;
  for (let f = frames - 2; f >= 0; f -= 1) g[f] = a * g[f + 1]! + (1 - a) * g[f]!;
  let lo = Infinity, hi = -Infinity;
  for (let f = 0; f < frames; f += 1) { lo = Math.min(lo, g[f]!); hi = Math.max(hi, g[f]!); }
  /* Gains at frame centers, linear between them. */
  const lin = new Float64Array(frames);
  for (let f = 0; f < frames; f += 1) lin[f] = 10 ** (g[f]! / 20);
  for (let i = 0; i < x.length; i += 1) {
    const pos = (i - len / 2) / len;
    const f0 = Math.max(0, Math.min(frames - 1, Math.floor(pos)));
    const f1 = Math.min(frames - 1, f0 + 1);
    const t = Math.max(0, Math.min(1, pos - f0));
    x[i] = x[i]! * (lin[f0]! + (lin[f1]! - lin[f0]!) * t);
  }
  return { minDb: lo, maxDb: hi };
}

export interface DeessOptions {
  readonly lowHz: number;
  readonly highHz: number;
  /** Relative to the voice's active level, dB. */
  readonly thresholdDb: number;
  readonly maxDb: number;
}

/** De-ess in place. Returns the largest reduction (dB, ≥ 0) and the share of time it acted (> 1 dB). */
export function deess(x: Float32Array, sr: number, o: DeessOptions): { readonly maxDb: number; readonly activeShare: number } {
  const n = x.length;
  if (n === 0) return { maxDb: 0, activeShare: 0 };
  const ref = activeLevelDb([x], sr);
  if (!Number.isFinite(ref)) return { maxDb: 0, activeShare: 0 };
  const band = new Float32Array(n);
  runBiquad(x, biquad('highpass', o.lowHz, sr), band);
  runBiquad(band, biquad('lowpass', Math.min(o.highHz, sr * 0.45), sr));
  const rate = sr / BLOCK;
  const envAtt = poleOf(0.3, rate), envRel = poleOf(20, rate);
  const gAtt = poleOf(0.5, rate), gRel = poleOf(30, rate);
  const T = ref + o.thresholdDb;
  const DOMINANCE = 9;
  const blocks = Math.ceil(n / BLOCK);
  const gains = new Float32Array(blocks + 1);
  let be = 0, fe = 0, gs = 0, worst = 0, acting = 0;
  for (let b = 0; b < blocks; b += 1) {
    const from = b * BLOCK, to = Math.min(n, from + BLOCK);
    let pb = 0, pf = 0;
    for (let i = from; i < to; i += 1) { pb += band[i]! * band[i]!; pf += x[i]! * x[i]!; }
    pb /= to - from; pf /= to - from;
    be = pb > be ? envAtt * be + (1 - envAtt) * pb : envRel * be + (1 - envRel) * pb;
    fe = pf > fe ? envAtt * fe + (1 - envAtt) * pf : envRel * fe + (1 - envRel) * pf;
    const bandDb = 10 * Math.log10(be + 1e-30), fullDb = 10 * Math.log10(fe + 1e-30);
    const thr = Math.max(T, fullDb - DOMINANCE);
    const gc = Math.max(-o.maxDb, kneeGain(bandDb - thr, 6, 4));
    gs = gc < gs ? gAtt * gs + (1 - gAtt) * gc : gRel * gs + (1 - gRel) * gc;
    if (-gs > worst) worst = -gs;
    if (gs < -1) acting += 1;
    /* Store 1 − g: the share of the band taken out. */
    gains[b + 1] = 1 - 10 ** (gs / 20);
  }
  gains[0] = gains[1]!;
  for (let b = 0, i = 0; i < n; b += 1) {
    const c0 = gains[b]!, d = (gains[b + 1]! - c0) / BLOCK;
    const end = Math.min(n, i + BLOCK);
    let c = c0;
    for (; i < end; i += 1) { c += d; x[i] = x[i]! - c * band[i]!; }
  }
  return { maxDb: worst, activeShare: acting / blocks };
}
