/**
 * 2026-12-25 — INTEGER DECIMATION for the pitch search: a linear-phase low-pass (Kaiser-windowed sinc, cut a little below the new
 * Nyquist) evaluated only at the kept samples, so output sample k sits exactly at input sample k·factor — the pitch track keeps its
 * timing. Cheaper than the general `dsp/resample.ts` (no table interpolation, few zero crossings): the coarse pitch search needs
 * clean harmonics up to ~3.4 kHz, not a mastering-grade stop band. Pure.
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

const kernels = new Map<string, Float64Array>();

/**
 * The low-pass taps for decimation by `factor` (length 2·zeros·factor + 1, unit DC gain): cut at `cut` × the new Nyquist.
 * Used by the offline decimator here and the streaming one in `dsp/live.ts`.
 */
export function decimationKernel(factor: number, zeros = 4, cut = 0.86, beta = 5.5): Float64Array {
  const key = `${factor}:${zeros}:${cut}:${beta}`;
  let h = kernels.get(key);
  if (h !== undefined) return h;
  const half = zeros * factor;
  h = new Float64Array(2 * half + 1);
  const fc = (0.5 * cut) / factor;
  const i0b = besselI0(beta);
  let sum = 0;
  for (let i = -half; i <= half; i += 1) {
    const x = 2 * fc * i;
    const sinc = i === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const r = i / half;
    const w = besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0b;
    h[i + half] = sinc * w;
    sum += sinc * w;
  }
  for (let i = 0; i < h.length; i += 1) h[i] = h[i]! / sum;
  kernels.set(key, h);
  return h;
}

/** `x` decimated by an integer `factor` (1 = a copy); output sample k = filtered x at input sample k·factor. */
export function decimate(x: Float32Array, factor: number): Float32Array {
  if (factor <= 1) return x.slice();
  const h = decimationKernel(factor);
  const half = (h.length - 1) >> 1;
  const len = Math.floor((x.length - 1) / factor) + 1;
  const out = new Float32Array(len);
  const n = x.length;
  for (let k = 0; k < len; k += 1) {
    const c = k * factor;
    const lo = c - half;
    let acc = 0;
    if (lo >= 0 && c + half < n) {
      for (let i = 0; i < h.length; i += 1) acc += h[i]! * x[lo + i]!;
    } else {
      for (let i = 0; i < h.length; i += 1) {
        const at = lo + i;
        if (at >= 0 && at < n) acc += h[i]! * x[at]!;
      }
    }
    out[k] = acc;
  }
  return out;
}
