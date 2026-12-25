/**
 * 2026-12-25 — THE SYNTHESIS OF THE WORLD VOCODER (tier B) for one voiced run: pulses where the phase of the target f0
 * (interpolated per sample) completes a cycle, each placed at its fractional time by a linear-phase delay; per pulse the
 * minimum-phase response of the periodic part of the envelope, env·(1 − ap²), scaled by √(pulse interval), plus a noise of one
 * pulse interval through the minimum-phase response of the aperiodic part, env·ap²; WORLD's DC remover on the periodic response;
 * overlap-add. Written from M. Morise et al., "WORLD: a vocoder-based high-quality speech synthesis system for real-time
 * applications" (IEICE 2016), following the reference implementation (mmorise/World synthesis.cpp, modified BSD licence,
 * copyright Masanori Morise).
 *
 * Deliberate differences, measured in `scripts/cantorium/world.mjs`: the minimum-phase spectra are made once per frame (from the
 * log amplitude, where WORLD makes them per pulse from the power interpolated between frames) and interpolated between frames as
 * complex values — the per-pulse cost no longer depends on the cepstrum; the pulse sits at its exact crossing time (WORLD's
 * lands one sample later); the last pulse of a run gets its own period as noise length (WORLD gives it none); the DC remover is
 * applied in the frequency domain, so one inverse transform makes both parts. Pure; workers and Node.
 */

import type { Randn } from './common';
import { type RealFft, realFftOf } from './realFft';

/** A voiced run, analysed: frames a..b (segment frames), the target f0 and the two responses per frame. */
export interface VoicedRun {
  readonly a: number;
  readonly b: number;
  /** Target f0 (Hz) per frame a..b. */
  readonly f0: Float64Array;
  /** Per frame (a..b) × bins (0..n/2): the periodic response H_p and the aperiodic one H_a, real and imaginary parts. */
  readonly hpr: Float32Array;
  readonly hpi: Float32Array;
  readonly har: Float32Array;
  readonly hai: Float32Array;
}

/** One synthesizer per sample rate and size (one per worker); it keeps its scratch. */
export class Synthesizer {
  readonly n: number;
  private readonly sr: number;
  private readonly fft: RealFft;
  private readonly remRe: Float64Array;
  private readonly remIm: Float64Array;
  private readonly pr: Float64Array;
  private readonly pi: Float64Array;
  private readonly nr: Float64Array;
  private readonly ni: Float64Array;
  private readonly buf: Float64Array;
  private pulseAt = new Int32Array(64);
  private pulseFrac = new Float64Array(64);

  constructor(sr: number, n: number, private readonly rand: Randn) {
    this.sr = sr;
    this.n = n;
    this.fft = realFftOf(n);
    const bins = n / 2 + 1;
    this.pr = new Float64Array(bins);
    this.pi = new Float64Array(bins);
    this.nr = new Float64Array(bins);
    this.ni = new Float64Array(bins);
    this.buf = new Float64Array(n);
    /* WORLD `GetDCRemover`: a raised cosine over the whole response, summing to 1, centred at time −½ sample. */
    const shifted = new Float64Array(n);
    let dc = 0;
    for (let i = 0; i < n / 2; i += 1) {
      const v = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (1 + n));
      shifted[i] = v;
      shifted[n - i - 1] = v;
      dc += 2 * v;
    }
    const unshifted = new Float64Array(n);
    for (let j = 0; j < n; j += 1) unshifted[(j + n / 2) % n] = shifted[j]! / dc;
    this.remRe = new Float64Array(bins);
    this.remIm = new Float64Array(bins);
    this.fft.forward(unshifted, this.remRe, this.remIm);
  }

  /**
   * The pulse times of a run from sample `from` (its phase `phase0`, in cycles) to `until`: `pulseAt` the sample before the
   * crossing, `pulseFrac` the fraction of a sample after it. Returns the count.
   */
  private pulses(run: VoicedRun, hop: number, from: number, until: number, phase0: number): number {
    const sr = this.sr, f0 = run.f0, a = run.a, b = run.b;
    let count = 0;
    let c = phase0;
    for (let s = from; s < until; s += 1) {
      let p = s / hop;
      if (p < a) p = a; else if (p > b) p = b;
      const lo = Math.floor(p);
      const hi = lo < b ? lo + 1 : lo;
      const f = f0[lo - a]! + (f0[hi - a]! - f0[lo - a]!) * (p - lo);
      const step = f / sr;
      const prev = c;
      c += step;
      if (c >= 1) {
        c -= 1;
        if (count === this.pulseAt.length) {
          const at = new Int32Array(count * 2); at.set(this.pulseAt); this.pulseAt = at;
          const fr = new Float64Array(count * 2); fr.set(this.pulseFrac); this.pulseFrac = fr;
        }
        this.pulseAt[count] = s - 1;
        this.pulseFrac[count] = (1 - prev) / step;
        count += 1;
      }
    }
    return count;
  }

  /**
   * Overlap-add the run's pulses with times in [from, until) into `out`, whose index 0 is sample `outFrom` (contributions
   * outside `out` are dropped). `hop` is the frame hop in samples. Returns the number of pulses.
   */
  run(run: VoicedRun, hop: number, from: number, until: number, phase0: number, out: Float64Array, outFrom: number): number {
    const n = this.n, h = n >> 1, bins = h + 1, sr = this.sr;
    const count = this.pulses(run, hop, from, until, phase0);
    const { pr, pi, nr, ni, buf, remRe, remIm } = this;
    const { hpr, hpi, har, hai, a, b } = run;
    for (let j = 0; j < count; j += 1) {
      const at = this.pulseAt[j]!;
      const frac = this.pulseFrac[j]!;
      let q = (at + frac) / hop;
      if (q < a) q = a; else if (q > b) q = b;
      const lo = Math.floor(q);
      const hi = lo < b ? lo + 1 : lo;
      const w = q - lo, v = 1 - w;
      const oLo = (lo - a) * bins, oHi = (hi - a) * bins;
      const f = run.f0[lo - a]! * v + run.f0[hi - a]! * w;
      const interval = Math.min(n, j + 1 < count ? this.pulseAt[j + 1]! - at : Math.max(1, Math.round(sr / f)));
      /* The periodic response at this time, delayed by `frac` samples: × e^{−j2πk·frac/n} by rotation. */
      const theta = (2 * Math.PI * frac) / n;
      const ct = Math.cos(theta), st = Math.sin(theta);
      let c = 1, s = 0;
      for (let k = 0; k < bins; k += 1) {
        const xr = hpr[oLo + k]! * v + hpr[oHi + k]! * w;
        const xi = hpi[oLo + k]! * v + hpi[oHi + k]! * w;
        pr[k] = xr * c + xi * s;
        pi[k] = xi * c - xr * s;
        const nc = c * ct - s * st;
        s = s * ct + c * st;
        c = nc;
      }
      /* DC remover: subtract H(0)·REM so the periodic response sums to zero. */
      const dc = pr[0]!;
      for (let k = 0; k < bins; k += 1) { pr[k] = pr[k]! - dc * remRe[k]!; pi[k] = pi[k]! - dc * remIm[k]!; }
      /* Noise of one pulse interval, mean removed. */
      let mean = 0;
      for (let i = 0; i < interval; i += 1) { const g = this.rand.gauss(); buf[i] = g; mean += g; }
      mean /= interval;
      for (let i = 0; i < interval; i += 1) buf[i] = buf[i]! - mean;
      buf.fill(0, Math.min(interval, n), n);
      this.fft.forward(buf, nr, ni);
      const gain = Math.sqrt(interval);
      for (let k = 0; k < bins; k += 1) {
        const ar = har[oLo + k]! * v + har[oHi + k]! * w;
        const ai = hai[oLo + k]! * v + hai[oHi + k]! * w;
        const zr = nr[k]!, zi = ni[k]!;
        pr[k] = gain * pr[k]! + ar * zr - ai * zi;
        pi[k] = gain * pi[k]! + ar * zi + ai * zr;
      }
      pi[0] = 0;
      pi[h] = 0;
      this.fft.inverse(pr, pi, buf);
      /* Time 0 of the response is buf[0]; its second half is negative time. */
      const base = at - outFrom;
      const len = out.length;
      let i0 = Math.max(0, -base), i1 = Math.min(h, len - base);
      for (let i = i0; i < i1; i += 1) out[base + i] = out[base + i]! + buf[i]!;
      i0 = Math.max(h, n - base);
      i1 = Math.min(n, len - base + n);
      for (let i = i0; i < i1; i += 1) out[base + i - n] = out[base + i - n]! + buf[i]!;
    }
    return count;
  }
}
