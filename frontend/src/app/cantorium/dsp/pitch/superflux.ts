/**
 * 2026-12-25 — SUPERFLUX ONSET STRENGTH, after Böck & Widmer 2013 ("Maximum filter vibrato suppression for onset detection",
 * DAFx-13), written from the paper: the magnitude spectrum of each frame through a logarithmic filterbank (triangular bands, 24 per
 * octave from 30 Hz to 16 kHz, bands that fall onto the same FFT bin merged, each normalised to unit area), compressed as
 * log10(1 + λ·X) with X in sine-amplitude units and λ = 1000 (so the scale behaves like dB above −60 dBFS); the flux of frame n is
 * Σ_b max(0, L[n, b] − M[n − μ, b]) where M is L passed through a maximum filter over three neighbouring bands and μ = 2 frames
 * (10 ms at the 5 ms hop). The maximum filter makes a partial that wanders by a band (vibrato) count as "already there", which is
 * what cuts the false onsets in vibrato-rich singing. Pure.
 */

/** The filterbank on the bins of one FFT size, and the rolling state of the flux. */
export class SuperFlux {
  /** First bin and weights of each band (flattened). */
  private readonly start: Int32Array;
  private readonly offset: Int32Array;
  private readonly weights: Float64Array;
  readonly bands: number;
  /** Log band values of the last frames (ring of μ + 1 rows), maximum-filtered. */
  private readonly rows: Float64Array[];
  private readonly current: Float64Array;
  private filled = 0;
  private readonly lag: number;
  private readonly lambda: number;

  constructor(n: number, sr: number, lag = 2, lambda = 1000, perOctave = 24, fmin = 30, fmax = 16000) {
    const binHz = sr / n;
    const top = Math.min(fmax, sr * 0.475);
    const centres: number[] = [];
    for (let f = fmin; f <= top; f *= 2 ** (1 / perOctave)) {
      const b = Math.round(f / binHz);
      if (b >= 1 && b < n / 2 && (centres.length === 0 || b > centres[centres.length - 1]!)) centres.push(b);
    }
    const bands = Math.max(0, centres.length - 2);
    this.bands = bands;
    this.start = new Int32Array(bands);
    this.offset = new Int32Array(bands + 1);
    const w: number[] = [];
    for (let j = 0; j < bands; j += 1) {
      const a = centres[j]!, c = centres[j + 1]!, b = centres[j + 2]!;
      this.start[j] = a;
      this.offset[j] = w.length;
      let area = 0;
      const one: number[] = [];
      for (let k = a; k <= b; k += 1) {
        const v = k <= c ? (c === a ? 1 : (k - a) / (c - a)) : (b === c ? 1 : (b - k) / (b - c));
        one.push(Math.max(0, v));
        area += Math.max(0, v);
      }
      for (const v of one) w.push(area > 0 ? v / area : 0);
    }
    this.offset[bands] = w.length;
    this.weights = Float64Array.from(w);
    this.lag = lag;
    this.lambda = lambda;
    this.rows = Array.from({ length: lag + 1 }, () => new Float64Array(bands));
    this.current = new Float64Array(bands);
  }

  /**
   * The SuperFlux of the next frame from its magnitude spectrum `mag` (bins 0..n/2, already scaled to sine amplitude). Frames must
   * come in order; the first μ frames give 0.
   */
  next(mag: Float64Array): number {
    const { bands, start, offset, weights, lambda, current } = this;
    for (let j = 0; j < bands; j += 1) {
      let s = 0;
      const a = start[j]!;
      for (let q = offset[j]!, end = offset[j + 1]!, k = a; q < end; q += 1, k += 1) s += weights[q]! * mag[k]!;
      current[j] = Math.log10(1 + lambda * s);
    }
    /* rows[filled % (μ+1)] gets this frame maximum-filtered; the row μ frames back is the reference. */
    const ring = this.lag + 1;
    const row = this.rows[this.filled % ring]!;
    for (let j = 0; j < bands; j += 1) {
      let m = current[j]!;
      if (j > 0 && current[j - 1]! > m) m = current[j - 1]!;
      if (j + 1 < bands && current[j + 1]! > m) m = current[j + 1]!;
      row[j] = m;
    }
    let flux = 0;
    if (this.filled >= this.lag) {
      const ref = this.rows[(this.filled - this.lag) % ring]!;
      for (let j = 0; j < bands; j += 1) {
        const d = current[j]! - ref[j]!;
        if (d > 0) flux += d;
      }
    }
    this.filled += 1;
    return flux;
  }
}
