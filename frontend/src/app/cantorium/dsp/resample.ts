/**
 * 2026-12-25 — RESAMPLING for the Cantorium: a windowed-sinc (Kaiser) interpolator for any ratio — 48 kHz ↔ 44.1 kHz around the
 * neural vocoder, 48 kHz → 16 kHz for the pitch models, and the small ratios that correct clock drift between two devices.
 * Pure. Quality: about −100 dB stop band with the default 32 zero crossings.
 */

function besselI0(x: number): number {
  let sum = 1, term = 1;
  for (let k = 1; k < 50; k += 1) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

const tables = new Map<string, Float64Array>();

/** The kernel sampled `oversample` times per zero crossing (one side, linear interpolation between). */
function kernel(zeros: number, beta: number, oversample: number): Float64Array {
  const key = `${zeros}:${beta}:${oversample}`;
  let table = tables.get(key);
  if (table !== undefined) return table;
  const len = zeros * oversample + 2;
  table = new Float64Array(len);
  const i0b = besselI0(beta);
  for (let i = 0; i < len; i += 1) {
    const x = i / oversample;
    if (x > zeros) { table[i] = 0; continue; }
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const r = x / zeros;
    table[i] = sinc * besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0b;
  }
  tables.set(key, table);
  return table;
}

export interface ResampleOptions {
  /** Zero crossings on each side (quality). */
  readonly zeros?: number;
  /** Kaiser beta. */
  readonly beta?: number;
}

/**
 * `x` at `from` Hz → `to` Hz. The output has round(len·to/from) samples; sample k of the output is at time k/to, so a take keeps
 * its timing. For a pure ratio (drift correction) pass the two rates as measured (for example 48000 and 48000·1.00002).
 */
export function resample(x: Float32Array, from: number, to: number, options: ResampleOptions = {}): Float32Array {
  if (from === to) return x.slice();
  const zeros = options.zeros ?? 32;
  const beta = options.beta ?? 10;
  const over = 512;
  const table = kernel(zeros, beta, over);
  const ratio = to / from;
  const cutoff = Math.min(1, ratio);
  const outLen = Math.round(x.length * ratio);
  const out = new Float32Array(outLen);
  const reach = zeros / cutoff;
  const step = 1 / ratio;
  for (let k = 0; k < outLen; k += 1) {
    const t = k * step;
    const lo = Math.max(0, Math.ceil(t - reach));
    const hi = Math.min(x.length - 1, Math.floor(t + reach));
    let acc = 0;
    for (let i = lo; i <= hi; i += 1) {
      const d = Math.abs(t - i) * cutoff * over;
      const j = Math.floor(d);
      if (j >= table.length - 1) continue;
      const f = d - j;
      acc += x[i]! * (table[j]! + (table[j + 1]! - table[j]!) * f);
    }
    out[k] = acc * cutoff;
  }
  return out;
}

/**
 * Read `x` at fractional positions (`at[k]` in samples) with the same kernel — for time maps and drift: output sample k is
 * x(at[k]). No anti-aliasing beyond the kernel: positions must advance by about one sample per output sample.
 */
export function readAt(x: Float32Array, at: ArrayLike<number>, zeros = 16): Float32Array {
  const over = 512;
  const table = kernel(zeros, 8, over);
  const out = new Float32Array(at.length);
  for (let k = 0; k < at.length; k += 1) {
    const t = at[k]!;
    const lo = Math.max(0, Math.ceil(t - zeros));
    const hi = Math.min(x.length - 1, Math.floor(t + zeros));
    let acc = 0;
    for (let i = lo; i <= hi; i += 1) {
      const d = Math.abs(t - i) * over;
      const j = Math.floor(d);
      if (j >= table.length - 1) continue;
      acc += x[i]! * (table[j]! + (table[j + 1]! - table[j]!) * (d - j));
    }
    out[k] = acc;
  }
  return out;
}
