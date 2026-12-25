/**
 * 2026-12-25 — THE LIVE PITCH TRACKER for the karaoke line while recording (documentation/CANTORIUM.md §8). It runs in the consumer
 * of the capture worklet (the writer worker or the main thread) and must never cost recording safety: cheap, incremental, no
 * allocation per call beyond the returned array, and when it falls behind it drops analysis, never audio.
 *
 *   input     blocks of any size are pushed; a streaming decimator (`pitch/decimate.ts` kernel, 48 kHz → 12 kHz) fills a ring of
 *             the last ~ 64 ms at the low rate, and a ring of the last ~ 64 ms at the full rate is kept for the refinement;
 *   frames    every 10 ms of input (sample-exact: frame k ends at input sample (k+1)·round(0.01·sr)) YIN (de Cheveigné & Kawahara
 *             2002) on the low-rate ring: d(τ) over a 25 ms window for 40–1250 Hz, cumulative-mean normalised, the first dip under
 *             0.15 (else the deepest under 0.35; a dip near the last frame's period is preferred, against octave flicker), then the
 *             period again at the full rate (two periods, 4–25 ms, parabola) — the same refinement as the offline tracker;
 *   output    { t, cents, conf } per frame: t = seconds since the tracker started at the centre of the refined span, cents on the
 *             MIDI scale at `a4` (NaN when unvoiced or under −60 dBFS), conf = 1 − d'/0.35 (0 when unvoiced);
 *   overload  a push that spans several frames computes only the latest two of them (the others are skipped, not queued).
 *
 * Pure (no DOM); runs in a worker, a worklet's consumer or Node.
 */

import { decimationKernel } from './pitch/decimate';
import { hzToCents } from './types';

export interface LiveFrame {
  readonly t: number;
  readonly cents: number;
  readonly conf: number;
}

const NONE: readonly LiveFrame[] = Object.freeze([]);
/** Frames computed per push at most (the rest of a long push is skipped). */
const MAX_PER_PUSH = 2;

/** A ring that keeps the last `keep` samples contiguous: written at the end, slid back when full (amortised O(1) per sample). */
class Window {
  readonly buf: Float32Array;
  /** Index in `buf` of the next sample to write; the last `keep` samples end here. */
  end = 0;
  /** Absolute index (in its own rate) of buf[0]. */
  base = 0;
  constructor(readonly keep: number) {
    this.buf = new Float32Array(keep * 4);
  }
  write(v: number): void {
    if (this.end === this.buf.length) {
      const from = this.end - this.keep;
      this.buf.copyWithin(0, from, this.end);
      this.base += from;
      this.end = this.keep;
    }
    this.buf[this.end] = v;
    this.end += 1;
  }
  /** Absolute index of the next sample to write. */
  get next(): number {
    return this.base + this.end;
  }
  /** Move the write position to absolute index `at` (a gap is filled with zeros). */
  skipTo(at: number): void {
    if (at <= this.next) return;
    const gap = at - this.next;
    if (gap >= this.keep) {
      this.buf.fill(0);
      this.base = at - this.keep;
      this.end = this.keep;
      return;
    }
    for (let i = 0; i < gap; i += 1) this.write(0);
  }
}

/** A light streaming pitch tracker for the live view while recording: push blocks, read frames (time s, cents or NaN, confidence). */
export class LiveTracker {
  private readonly factor: number;
  private readonly rate: number;
  private readonly kernel: Float64Array;
  private readonly half: number;
  /** Full-rate history (also the decimator's input) and the low-rate ring. */
  private readonly full: Window;
  private readonly low: Window;
  private readonly step: number;
  private readonly tauMin: number;
  private readonly tauMax: number;
  private readonly w: number;
  private readonly dp: Float64Array;
  /** Input samples seen so far. */
  private seen = 0;
  /** Next low-rate sample to compute. */
  private nextLow = 0;
  /** Next frame index. */
  private frame = 0;
  private lastTau = 0;
  /** The last refinement (kept in fields, so a frame allocates nothing but its result). */
  private refLag = 0;
  private refT = 0;

  constructor(readonly sr: number, readonly a4 = 440) {
    this.factor = Math.max(1, Math.round(sr / 12000));
    this.rate = sr / this.factor;
    this.kernel = decimationKernel(this.factor);
    this.half = (this.kernel.length - 1) >> 1;
    this.tauMax = Math.ceil(this.rate / 40) + 1;
    this.tauMin = Math.max(2, Math.floor(this.rate / 1250) - 1);
    this.w = Math.round(this.rate * 0.025);
    const lowKeep = this.w + this.tauMax + 2;
    this.low = new Window(Math.ceil(lowKeep * 1.25));
    this.full = new Window(Math.max(Math.ceil(0.064 * sr), (lowKeep + 4) * this.factor + this.kernel.length));
    this.step = Math.round(0.01 * sr);
    this.dp = new Float64Array(this.tauMax + 2);
  }

  push(block: Float32Array): readonly LiveFrame[] {
    const total = this.seen + block.length;
    /* Only the tail that the rings can hold matters. */
    const keepFrom = Math.max(0, block.length - this.full.keep);
    if (keepFrom > 0) this.full.skipTo(this.seen + keepFrom);
    for (let i = keepFrom; i < block.length; i += 1) this.full.write(block[i]!);
    this.seen = total;
    /* Low-rate samples whose filter input has arrived; the oldest are skipped when they would not survive in the ring. */
    const lastLow = Math.floor((this.seen - 1 - this.half) / this.factor);
    const firstNeeded = Math.max(this.nextLow, lastLow - this.low.keep + 1, Math.ceil((this.full.base - 0 + this.half) / this.factor));
    if (firstNeeded > this.nextLow) { this.low.skipTo(firstNeeded); this.nextLow = firstNeeded; }
    const h = this.kernel, buf = this.full.buf;
    for (let k = this.nextLow; k <= lastLow; k += 1) {
      const c = k * this.factor - this.full.base;
      let acc = 0;
      for (let i = 0, at = c - this.half; i < h.length; i += 1, at += 1) acc += h[i]! * buf[at]!;
      this.low.write(acc);
    }
    if (lastLow >= this.nextLow) this.nextLow = lastLow + 1;

    /* Frames due: frame k ends at input sample (k + 1)·step. */
    const due = Math.floor(this.seen / this.step) - this.frame;
    if (due <= 0) return NONE;
    if (due > MAX_PER_PUSH) this.frame += due - MAX_PER_PUSH;
    const out: LiveFrame[] = [];
    while ((this.frame + 1) * this.step <= this.seen) {
      const end = (this.frame + 1) * this.step;
      const f = this.analyse(end);
      if (f !== null) out.push(f);
      this.frame += 1;
    }
    return out;
  }

  /** One frame whose data ends at input sample `end` (absolute), or null when the rings no longer hold it. */
  private analyse(end: number): LiveFrame | null {
    const { w, tauMin, tauMax, dp } = this;
    const lowEnd = Math.floor((end - 1 - this.half) / this.factor) + 1;
    const span = w + tauMax + 1;
    const s = lowEnd - span - this.low.base;
    if (s < 0 || lowEnd > this.low.next) return null;
    const x = this.low.buf;
    let e0 = 0;
    for (let j = s; j < s + w; j += 1) e0 += x[j]! * x[j]!;
    const tFallback = (end - span * this.factor / 2) / this.sr;
    if (e0 / w < 1e-6) { this.lastTau = 0; return { t: tFallback, cents: NaN, conf: 0 }; }
    /* d(τ) with a running energy of the lagged window, then d'. */
    let et = e0;
    let sum = 0;
    dp[0] = 1;
    for (let tau = 1; tau <= tauMax + 1; tau += 1) {
      et += x[s + tau + w - 1]! * x[s + tau + w - 1]! - x[s + tau - 1]! * x[s + tau - 1]!;
      let r = 0;
      for (let j = s; j < s + w; j += 1) r += x[j]! * x[j + tau]!;
      const d = Math.max(0, e0 + et - 2 * r);
      sum += d;
      dp[tau] = sum > 0 ? (d * tau) / sum : 1;
    }
    /* The first dip under 0.15, followed down; else the deepest; a dip near the last period first. */
    let pick = -1;
    if (this.lastTau > 0) {
      const lo = Math.max(tauMin, Math.floor(this.lastTau * 0.92)), hi = Math.min(tauMax, Math.ceil(this.lastTau * 1.08));
      let b = -1;
      for (let tau = lo; tau <= hi; tau += 1) if (b < 0 || dp[tau]! < dp[b]!) b = tau;
      if (b > lo && b < hi && dp[b]! < 0.25) pick = b;
    }
    if (pick < 0) {
      for (let tau = tauMin; tau <= tauMax; tau += 1) {
        if (dp[tau]! < 0.15) {
          while (tau + 1 <= tauMax && dp[tau + 1]! < dp[tau]!) tau += 1;
          pick = tau;
          break;
        }
      }
    }
    if (pick < 0) {
      let b = tauMin;
      for (let tau = tauMin + 1; tau <= tauMax; tau += 1) if (dp[tau]! < dp[b]!) b = tau;
      if (dp[b]! < 0.35) pick = b;
    }
    if (pick < 0 || pick <= tauMin) { this.lastTau = 0; return { t: tFallback, cents: NaN, conf: 0 }; }
    const y0 = dp[pick - 1]!, y1 = dp[pick]!, y2 = dp[pick + 1]!;
    const den = y0 - 2 * y1 + y2;
    const lag = pick + (den > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : 0);
    const level = 10 * Math.log10(e0 / w + 1e-20);
    this.lastTau = lag;
    const conf = Math.max(0, Math.min(1, 1 - y1 / 0.35));
    if (level < -60) return { t: tFallback, cents: NaN, conf: 0 };
    this.refine(end, lag * this.factor);
    return { t: this.refT, cents: hzToCents(this.sr / this.refLag, this.a4), conf };
  }

  /** Σ_{j<w} (x[s+j] − x[s+j+τ])² on the full-rate ring. */
  private diff(s: number, w: number, tau: number): number {
    const x = this.full.buf;
    let d = 0;
    for (let j = s; j < s + w; j += 1) { const v = x[j]! - x[j + tau]!; d += v * v; }
    return d;
  }

  /** The period at the full rate near `guide`, the span ending at input sample `end`, into `refLag` and `refT` (no allocation). */
  private refine(end: number, guide: number): void {
    const sr = this.sr;
    const t0 = Math.round(guide);
    const w = Math.max(Math.round(0.004 * sr), Math.min(Math.round(0.025 * sr), Math.round(2 * guide)));
    const reach = Math.max(2, Math.ceil(guide * 0.03));
    const start = end - w - t0 - reach - 1;
    const s = start - this.full.base;
    if (s < 0 || t0 < 3) { this.refLag = guide; this.refT = (end - (w + guide) / 2) / sr; return; }
    let mid = t0, dLo = this.diff(s, w, t0 - 1), dMid = this.diff(s, w, t0), dHi = this.diff(s, w, t0 + 1);
    for (let k = 0; k < reach; k += 1) {
      if (dLo < dMid && dLo <= dHi && mid - 2 >= 2) { dHi = dMid; dMid = dLo; mid -= 1; dLo = this.diff(s, w, mid - 1); }
      else if (dHi < dMid && dHi < dLo && mid + 2 <= t0 + reach) { dLo = dMid; dMid = dHi; mid += 1; dHi = this.diff(s, w, mid + 1); }
      else break;
    }
    const den = dLo - 2 * dMid + dHi;
    const shift = den > 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (dLo - dHi)) / den)) : 0;
    this.refLag = mid + shift;
    /* The centre of the span the found lag compares: [start, start + w + lag). */
    this.refT = (start + (w + this.refLag) / 2) / sr;
  }
}
