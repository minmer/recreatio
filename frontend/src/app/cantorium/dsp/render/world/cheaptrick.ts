/**
 * 2026-12-25 — CHEAPTRICK, the spectral envelope of WORLD (tier B). Per frame: a Hann window of three periods of f0 (unit
 * energy, mean removed), the power spectrum with the DC correction, a rectangular smoothing 2·f0/3 wide on the linear power,
 * then on the cepstrum the pitch-synchronous lifter sin(π·f0·q)/(π·f0·q) times the recovery lifter (1 − 2q1) + 2q1·cos(2π·f0·q)
 * (q1 = −0.15). Frames at or below the floor are analysed with WORLD's default 500 Hz. Written from M. Morise, "CheapTrick, a
 * spectral envelope estimator for high-quality speech synthesis", Speech Communication 67 (2015) 1–7, following the reference
 * implementation (mmorise/World cheaptrick.cpp, modified BSD licence, copyright Masanori Morise). Pure; workers and Node.
 */

import { DEFAULT_F0, EPS, HANN, type Randn, Smoother, dcCorrection, windowedWaveform } from './common';
import { type RealFft, realFftOf } from './realFft';

/** WORLD's default lowest f0 for CheapTrick (`kFloorF0`). */
export const CHEAPTRICK_F0_FLOOR = 71;
const Q1 = -0.15;

/** WORLD `GetFFTSizeForCheapTrick`: the smallest power of two holding three periods of `f0Floor`, doubled (2048 at 48 kHz). */
export function cheapTrickFftSize(sr: number, f0Floor = CHEAPTRICK_F0_FLOOR): number {
  return 2 ** (1 + Math.floor(Math.log((3 * sr) / f0Floor + 1) / Math.LN2));
}

/** One analyser per sample rate and size; it keeps its scratch (one per worker). */
export class CheapTrick {
  readonly n: number;
  private readonly sr: number;
  /** f0 at or below this is analysed as `DEFAULT_F0` (WORLD `GetF0FloorForCheapTrick`). */
  private readonly floor: number;
  private readonly fft: RealFft;
  private readonly wave: Float64Array;
  private readonly win: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly scratch: Float64Array;
  private readonly smoother = new Smoother();

  constructor(sr: number, n: number, private readonly rand: Randn) {
    this.sr = sr;
    this.n = n;
    this.floor = (3 * sr) / (n - 3);
    this.fft = realFftOf(n);
    this.wave = new Float64Array(n);
    this.win = new Float64Array(n);
    this.re = new Float64Array(n / 2 + 1);
    this.im = new Float64Array(n / 2 + 1);
    this.scratch = new Float64Array(n / 2 + 2);
  }

  /** The power envelope of `x` at `t` seconds for `f0in` Hz: bins 0..n/2 into `out`. */
  frame(x: Float32Array, t: number, f0in: number, out: Float64Array): void {
    const { n, sr, wave, re, im } = this;
    const half = n >> 1;
    const f0 = f0in <= this.floor ? DEFAULT_F0 : f0in;
    const len = windowedWaveform(x, sr, t, f0, 3, HANN, true, this.rand, wave, this.win);
    wave.fill(0, len, n);
    this.fft.forward(wave, re, im);
    const p = out;
    for (let k = 0; k <= half; k += 1) p[k] = re[k]! * re[k]! + im[k]! * im[k]!;
    dcCorrection(p, f0, sr, n, this.scratch);
    this.smoother.run(p, (f0 * 2) / 3, sr, n, p);
    /* Infinitesimal noise against zeros, then the log spectrum, mirrored (real and even). */
    for (let k = 0; k <= half; k += 1) wave[k] = Math.log(p[k]! + Math.abs(this.rand.tiny()) * EPS);
    for (let k = 1; k < half; k += 1) wave[n - k] = wave[k]!;
    this.fft.forward(wave, re, im);
    /* Lifters on the cepstrum (quefrency k/sr): sin(k·θ)/(k·θ) and (1 − 2q1) + 2q1·cos(2k·θ), θ = π·f0/sr, by rotation. */
    const theta = (Math.PI * f0) / sr;
    const ct = Math.cos(theta), st = Math.sin(theta);
    let c = 1, s = 0;
    re[0] = re[0]! * (1 - 2 * Q1 + 2 * Q1);
    im[0] = 0;
    for (let k = 1; k <= half; k += 1) {
      const nc = c * ct - s * st;
      s = s * ct + c * st;
      c = nc;
      const smoothing = s / (k * theta);
      const compensation = 1 - 2 * Q1 + 2 * Q1 * (2 * c * c - 1);
      re[k] = re[k]! * smoothing * compensation;
      im[k] = 0;
    }
    this.fft.inverse(re, im, wave);
    for (let k = 0; k <= half; k += 1) out[k] = Math.exp(wave[k]!);
  }
}
