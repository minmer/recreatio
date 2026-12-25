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
 *   de-esser      split-band: detected on the 5–9 kHz band (causal high-pass then low-pass); where it acts, the band is taken out
 *                 with no phase shift (zero-phase low-passes, the one at the band's top minus the one at its foot) and only it
 *                 is turned down,
 *                 y = x − (1 − g)·band, so at g = 1 the signal is exactly the input. A frame counts as sibilant only where the band
 *                 is within 9 dB of the whole signal (vowels never are). Adapted per voice: the threshold sits `thresholdDb`
 *                 above the voice's typical sibilance (the median band level of its sibilant moments), so only the sibilants
 *                 sharper than the singer's own are tamed — and never above the active level − 6 dB.
 *
 * Compressor thresholds (`thresholdDb`) are in dB relative to the active level of the stage's input. Pure, in place.
 */

import type { CompStage } from './types';
import { biquad, lowpassSections, poleOf, runZeroPhase } from './filters';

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
function kneeGain(over: number, ratio: number, knee: number): number {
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

interface DeessOptions {
  readonly lowHz: number;
  readonly highHz: number;
  /** Relative to the voice's typical sibilance (the median band level of its sibilant moments), dB. */
  readonly thresholdDb: number;
  readonly maxDb: number;
}

/** The p-quantile of dB values in linear time: a 0.05 dB histogram from −240 to +40 dB (exact to 0.05 dB). */
function quantileDb(values: Float32Array, p: number): number {
  const LO = -240, STEP = 0.05, BINS = 5600;
  const hist = new Uint32Array(BINS);
  for (let i = 0; i < values.length; i += 1) {
    const b = Math.floor((values[i]! - LO) / STEP);
    const k = b < 0 ? 0 : b >= BINS ? BINS - 1 : b;
    hist[k] = hist[k]! + 1;
  }
  const want = Math.floor(p * (values.length - 1));
  let seen = 0;
  for (let b = 0; b < BINS; b += 1) {
    seen += hist[b]!;
    if (seen > want) return LO + (b + 0.5) * STEP;
  }
  return LO + BINS * STEP;
}

/** The 8th-order cut-offs sit this factor outside the band, so its edges keep 90 % (1/(1 + 1.316^-8) = 0.9). */
const EDGE = 9 ** (1 / 8);

/**
 * The band lowHz–highHz with no phase shift: a zero-phase low-pass (4th-order Butterworth run forwards and backwards) at
 * highHz·EDGE minus one at lowHz/EDGE. Its response is real, 0..1 and ≈ 1 inside the band, so x − (1 − g)·band turns the band
 * down by g — not partly, as a causal band whose phase drifts from the signal's would.
 */
function sibilanceBand(x: Float32Array, sr: number, lowHz: number, highHz: number): Float32Array {
  const n = x.length;
  const band = new Float32Array(n);
  const [l1, l2] = lowpassSections(lowHz / EDGE, sr, 4);
  const hi = highHz * EDGE;
  if (hi < sr * 0.45) {
    const [h1, h2] = lowpassSections(hi, sr, 4);
    runZeroPhase(x, h1!, h2!, band);
  } else band.set(x);
  const low = runZeroPhase(x, l1!, l2!, new Float32Array(n));
  for (let i = 0; i < n; i += 1) band[i] = band[i]! - low[i]!;
  return band;
}

/** The typical sibilance is read where the 5–9 kHz band is within this many dB of the whole signal (a vowel: 20 dB and more below). */
const DOMINANCE = 9;
/** However typical, a sibilant above the voice's active level minus this is always turned down. */
const SIB_CEILING = 6;

/**
 * De-ess in place. The threshold adapts to the voice: `thresholdDb` above the median band level of its sibilant moments (frames
 * where the band dominates and the voice is well above its noise floor), and never above the active level − 6 dB. Ratio 6:1 with
 * a 4 dB knee, at most `maxDb`. Returns the largest reduction (dB, ≥ 0), the share of time it acted (> 1 dB) and the threshold
 * it used (dBFS).
 */
export function deess(x: Float32Array, sr: number, o: DeessOptions): { readonly maxDb: number; readonly activeShare: number; readonly thresholdDb: number } {
  const n = x.length;
  if (n === 0) return { maxDb: 0, activeShare: 0, thresholdDb: Infinity };
  const ref = activeLevelDb([x], sr);
  if (!Number.isFinite(ref)) return { maxDb: 0, activeShare: 0, thresholdDb: Infinity };
  const rate = sr / BLOCK;
  const envAtt = poleOf(0.3, rate), envRel = poleOf(20, rate);
  const gAtt = poleOf(0.5, rate), gRel = poleOf(30, rate);
  const blocks = Math.ceil(n / BLOCK);
  /* Pass 1: the band and full-band envelopes per block. The detector's band is causal (high-pass then low-pass in one sweep,
     never stored): its phase does not matter for a level. */
  const bandDb = new Float32Array(blocks), fullDb = new Float32Array(blocks);
  const hp = biquad('highpass', o.lowHz, sr), lp = biquad('lowpass', Math.min(o.highHz, sr * 0.45), sr);
  const hb0 = hp.b0, hb1 = hp.b1, hb2 = hp.b2, ha1 = hp.a1, ha2 = hp.a2;
  const lb0 = lp.b0, lb1 = lp.b1, lb2 = lp.b2, la1 = lp.a1, la2 = lp.a2;
  let p1 = 0, p2 = 0, q1 = 0, q2 = 0;
  let be = 0, fe = 0;
  for (let b = 0; b < blocks; b += 1) {
    const from = b * BLOCK, to = Math.min(n, from + BLOCK);
    let pb = 0, pf = 0;
    for (let i = from; i < to; i += 1) {
      const xi = x[i]!;
      const u = hb0 * xi + p1;
      p1 = hb1 * xi - ha1 * u + p2;
      p2 = hb2 * xi - ha2 * u;
      const v = lb0 * u + q1;
      q1 = lb1 * u - la1 * v + q2;
      q2 = lb2 * u - la2 * v;
      pb += v * v;
      pf += xi * xi;
    }
    if (p1 < 1e-25 && p1 > -1e-25) p1 = 0;
    if (p2 < 1e-25 && p2 > -1e-25) p2 = 0;
    if (q1 < 1e-25 && q1 > -1e-25) q1 = 0;
    if (q2 < 1e-25 && q2 > -1e-25) q2 = 0;
    pb /= to - from; pf /= to - from;
    be = pb > be ? envAtt * be + (1 - envAtt) * pb : envRel * be + (1 - envRel) * pb;
    fe = pf > fe ? envAtt * fe + (1 - envAtt) * pf : envRel * fe + (1 - envRel) * pf;
    bandDb[b] = 10 * Math.log10(be + 1e-30);
    fullDb[b] = 10 * Math.log10(fe + 1e-30);
  }
  /* The voice's typical sibilance: the median band level where the band dominates, above the noise floor. */
  const noiseFloor = quantileDb(fullDb, 0.1);
  const gate = Math.max(ref - 30, noiseFloor + 10);
  const sib = new Float32Array(blocks);
  let count = 0;
  for (let b = 0; b < blocks; b += 1) if (fullDb[b]! > gate && bandDb[b]! > fullDb[b]! - DOMINANCE) { sib[count] = bandDb[b]!; count += 1; }
  const minBlocks = Math.round(0.03 * rate);
  let T = ref - SIB_CEILING;
  if (count >= minBlocks) T = Math.min(T, quantileDb(sib.subarray(0, count), 0.5) + o.thresholdDb);
  /* Pass 2: the gain of the band. */
  const gains = new Float32Array(blocks + 1);
  let gs = 0, worst = 0, acting = 0;
  for (let b = 0; b < blocks; b += 1) {
    /* How sibilant the moment is: fully where the band is within 10 dB of the whole signal, not at all 16 dB below it. */
    const dom = bandDb[b]! - fullDb[b]!;
    const u = (dom + 16) / 6;
    const w = u >= 1 ? 1 : u <= 0 ? 0 : u * u * (3 - 2 * u);
    const gc = w === 0 ? 0 : Math.max(-o.maxDb, w * kneeGain(bandDb[b]! - T, 6, 4));
    gs = gc < gs ? gAtt * gs + (1 - gAtt) * gc : gRel * gs + (1 - gRel) * gc;
    if (-gs > worst) worst = -gs;
    if (gs < -1) acting += 1;
    /* Store 1 − g: the share of the band taken out (below −120 dB of the band: nothing, so the release's endless tail ends). */
    const take = 1 - 10 ** (gs / 20);
    gains[b + 1] = take < 1e-6 ? 0 : take;
  }
  gains[0] = gains[1]!;
  /* Pass 3: only the stretches where the band is turned down, each with 5 ms on either side (the zero-phase filters' start-up
     has died away there, and nothing is taken out), get the band and lose (1 − g) of it. */
  const pad = Math.ceil((0.005 * sr) / BLOCK);
  for (let b = 0; b < blocks; ) {
    if (gains[b]! === 0 && gains[b + 1]! === 0) { b += 1; continue; }
    let e = b + 1;
    /* The stretch ends where the band has been left alone for more than two pads (closer stretches share one band). */
    for (let quiet = 0; e < blocks && quiet <= 2 * pad; e += 1) quiet = gains[e]! === 0 && gains[e + 1]! === 0 ? quiet + 1 : 0;
    const from = Math.max(0, (b - pad) * BLOCK), to = Math.min(n, (e + pad) * BLOCK);
    const band = sibilanceBand(x.subarray(from, to), sr, o.lowHz, o.highHz);
    for (let k = b; k < e; k += 1) {
      const c0 = gains[k]!, d = (gains[k + 1]! - c0) / BLOCK;
      const start = k * BLOCK, end = Math.min(n, start + BLOCK);
      let c = c0;
      for (let i = start; i < end; i += 1) { c += d; x[i] = x[i]! - c * band[i - from]!; }
    }
    b = e;
  }
  return { maxDb: worst, activeShare: acting / blocks, thresholdDb: T };
}
