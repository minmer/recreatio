/**
 * 2026-12-25 — WHAT THE PARTS OF THE WORLD VOCODER SHARE (tier B): WORLD's constants, its random source, MATLAB's rounding, the
 * DC correction and the linear (rectangular-window) smoothing of a power spectrum, the Nuttall window and the f0-adaptive
 * windowed waveform. Written from the published descriptions of WORLD (M. Morise, F. Yokomori, K. Ozawa, "WORLD: a vocoder-
 * based high-quality speech synthesis system for real-time applications", IEICE Trans. Inf. & Syst. E99-D(7), 2016) following
 * the structure of the reference implementation (mmorise/World, common.cpp and matlabfunctions.cpp, modified BSD licence,
 * copyright Masanori Morise). Pure; runs in workers and Node.
 */

/** WORLD's `kMySafeGuardMinimum`: keeps logarithms finite. */
export const SAFEGUARD = 1e-12;
/** WORLD's `kEps`. */
export const EPS = 2.220446049250313e-16;
/** The f0 WORLD analyses unvoiced frames with. */
export const DEFAULT_F0 = 500;

/** MATLAB's `round` (halves away from zero), as WORLD uses it. */
export const mround = (x: number): number => (x >= 0 ? Math.floor(x + 0.5) : -Math.floor(-x + 0.5));

/**
 * WORLD's random source (`randn` in matlabfunctions.cpp): xorshift128, a normal value as the sum of twelve uniforms (Irwin–Hall,
 * mean 0, variance 1). `reset` restarts the sequence, so one call of the vocoder always gives the same output.
 */
export class Randn {
  private x = 123456789;
  private y = 362436069;
  private z = 521288629;
  private w = 88675123;

  reset(): void {
    this.x = 123456789; this.y = 362436069; this.z = 521288629; this.w = 88675123;
  }

  private step(): number {
    const t = (this.x ^ (this.x << 11)) >>> 0;
    this.x = this.y;
    this.y = this.z;
    this.z = this.w;
    this.w = ((this.w ^ (this.w >>> 19)) ^ (t ^ (t >>> 8))) >>> 0;
    return this.w;
  }

  gauss(): number {
    let sum = 0;
    for (let i = 0; i < 12; i += 1) sum += this.step() >>> 4;
    return sum / 268435456 - 6;
  }

  /** A cheap uniform value in [−1, 1) for the infinitesimal safeguards (where WORLD spends a full `randn`). */
  tiny(): number {
    return this.step() / 2147483648 - 1;
  }
}

/**
 * WORLD `DCCorrection`: below f0 the power of the mirrored negative frequencies is folded back, P(f) + P(f0 − f) for f < f0.
 * `p` holds bins 0..n/2 and is changed in place; `scratch` needs about f0·n/sr + 2 values.
 */
export function dcCorrection(p: Float64Array, f0: number, sr: number, n: number, scratch: Float64Array): void {
  const df = sr / n;
  const upper = 2 + Math.floor((f0 * n) / sr);
  const count = upper - 1;
  for (let i = 0; i < count; i += 1) {
    const at = (i * df - f0) / -df;
    const base = Math.floor(at);
    const frac = at - base;
    const y0 = p[base]!;
    const y1 = base < upper ? p[base + 1]! : y0;
    scratch[i] = y0 + (y1 - y0) * frac;
  }
  for (let i = 0; i < count; i += 1) p[i] = p[i]! + scratch[i]!;
}

/**
 * WORLD `LinearSmoothing`: a rectangular window `width` Hz wide over bins 0..n/2, the spectrum mirrored at 0 and at n/2,
 * computed as the difference of a cumulative sum read at ±width/2. In place allowed (`input` may be `output`).
 */
export class Smoother {
  private seg = new Float64Array(0);

  run(input: Float64Array, width: number, sr: number, n: number, output: Float64Array): void {
    const half = n >> 1;
    const df = sr / n;
    const boundary = Math.floor((width * n) / sr) + 1;
    const len = half + boundary * 2 + 1;
    if (this.seg.length < len) this.seg = new Float64Array(len);
    const seg = this.seg;
    let acc = 0;
    for (let i = 0; i < len; i += 1) {
      const v = i < boundary ? input[boundary - i]! : i < half + boundary ? input[i - boundary]! : input[half - (i - (half + boundary))]!;
      acc += v * df;
      seg[i] = acc;
    }
    /* Read the cumulative sum at k·df ∓ width/2; its first value sits at −(boundary − 0.5)·df. */
    const low = boundary - 0.5 - width / (2 * df);
    const high = low + width / df;
    const bl = Math.floor(low), fl = low - bl;
    const bh = Math.floor(high), fh = high - bh;
    const inv = 1 / width;
    for (let k = 0; k <= half; k += 1) {
      const l0 = seg[k + bl]!, h0 = seg[k + bh]!;
      const lo = l0 + (seg[k + bl + 1]! - l0) * fl;
      const hi = h0 + (seg[k + bh + 1]! - h0) * fh;
      output[k] = (hi - lo) * inv;
    }
  }
}

/** WORLD `NuttallWindow` of `len` points. */
export function nuttall(len: number): Float64Array {
  const y = new Float64Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / (len - 1);
    y[i] = 0.355768 - 0.487396 * Math.cos(2 * Math.PI * t) + 0.144232 * Math.cos(4 * Math.PI * t) - 0.012604 * Math.cos(6 * Math.PI * t);
  }
  return y;
}

export const HANN = 0;
export const BLACKMAN = 1;

/**
 * WORLD's f0-adaptive windowed waveform (CheapTrick and D4C `GetWindowedWaveform`): `periods`·sr/f0 samples around `t` seconds
 * (indices clamped to the signal), a Hann or Blackman window scaled to that length, a tiny noise as safeguard, and the
 * window-weighted mean removed. Writes `wave[0..len)` and the window into `win`; returns len (= 2·round(periods·sr/f0/2) + 1).
 * `unitEnergy` scales the window to Σw² = 1 first (CheapTrick does, D4C does not).
 */
export function windowedWaveform(x: Float32Array, sr: number, t: number, f0: number, periods: number, kind: number, unitEnergy: boolean,
  rand: Randn, wave: Float64Array, win: Float64Array): number {
  const hw = mround((periods * sr) / f0 / 2);
  const len = 2 * hw + 1;
  const origin = mround(t * sr + 0.001);
  /* cos(θ·(i − hw)) by rotation: θ = 2π·f0/(periods·sr). */
  const theta = (2 * Math.PI * f0) / (periods * sr);
  const ct = Math.cos(theta), st = Math.sin(theta);
  let c = Math.cos(-theta * hw), s = Math.sin(-theta * hw);
  let energy = 0;
  for (let i = 0; i < len; i += 1) {
    const w = kind === HANN ? 0.5 * c + 0.5 : 0.42 + 0.5 * c + 0.08 * (2 * c * c - 1);
    win[i] = w;
    energy += w * w;
    const nc = c * ct - s * st;
    s = s * ct + c * st;
    c = nc;
  }
  const scale = unitEnergy ? 1 / Math.sqrt(energy) : 1;
  const last = x.length - 1;
  let sumX = 0, sumW = 0;
  for (let i = 0; i < len; i += 1) {
    const w = win[i]! * scale;
    win[i] = w;
    let at = origin + i - hw;
    if (at < 0) at = 0; else if (at > last) at = last;
    const v = x[at]! * w + rand.tiny() * SAFEGUARD;
    wave[i] = v;
    sumX += v;
    sumW += w;
  }
  const mean = sumX / sumW;
  for (let i = 0; i < len; i += 1) wave[i] = wave[i]! - win[i]! * mean;
  return len;
}
