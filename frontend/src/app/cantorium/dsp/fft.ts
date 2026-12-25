/**
 * 2026-12-25 — FFT for the Cantorium: an in-place radix-2 complex transform with cached twiddles and bit reversal per size,
 * the windows, and the cross-correlation every module needs. Pure; runs in workers, worklets and Node.
 */

interface Plan {
  readonly n: number;
  readonly rev: Uint32Array;
  readonly cos: Float64Array;
  readonly sin: Float64Array;
}

const plans = new Map<number, Plan>();

function planOf(n: number): Plan {
  let plan = plans.get(n);
  if (plan !== undefined) return plan;
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`fft: size ${n} is not a power of two`);
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  plan = { n, rev, cos, sin };
  plans.set(n, plan);
  return plan;
}

/** The next power of two ≥ n. */
export const nextPow2 = (n: number): number => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

/** In place: forward (`inverse` false) or inverse (scaled by 1/n) complex FFT of `re` + i·`im`. */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  const { rev, cos, sin } = planOf(n);
  for (let i = 0; i < n; i += 1) {
    const j = rev[i]!;
    if (j > i) {
      let t = re[i]!; re[i] = re[j]!; re[j] = t;
      t = im[i]!; im[i] = im[j]!; im[j] = t;
    }
  }
  const sign = inverse ? -1 : 1;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = cos[k * step]!;
        const wi = sign * sin[k * step]!;
        const a = start + k;
        const b = a + half;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i += 1) { re[i] = re[i]! / n; im[i] = im[i]! / n; }
  }
}

const windows = new Map<string, Float64Array>();

/** A periodic Hann window of length n (cached). */
export function hann(n: number): Float64Array {
  const key = `hann:${n}`;
  let w = windows.get(key);
  if (w === undefined) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i += 1) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    windows.set(key, w);
  }
  return w;
}

/** A Blackman-Harris window of length n (cached; low side lobes for spectral peaks). */
export function blackmanHarris(n: number): Float64Array {
  const key = `bh:${n}`;
  let w = windows.get(key);
  if (w === undefined) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      const x = (2 * Math.PI * i) / n;
      w[i] = 0.35875 - 0.48829 * Math.cos(x) + 0.14128 * Math.cos(2 * x) - 0.01168 * Math.cos(3 * x);
    }
    windows.set(key, w);
  }
  return w;
}

/**
 * The magnitude spectrum (bins 0..n/2) of `x[from .. from+n)`, windowed; samples outside `x` count as 0.
 * `out` (length n/2+1) is reused when given.
 */
export function magnitudeSpectrum(x: ArrayLike<number>, from: number, n: number, window: Float64Array = hann(n), out?: Float64Array): Float64Array {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const at = from + i;
    re[i] = at >= 0 && at < x.length ? x[at]! * window[i]! : 0;
  }
  fft(re, im);
  const mag = out ?? new Float64Array(n / 2 + 1);
  for (let k = 0; k <= n / 2; k += 1) mag[k] = Math.hypot(re[k]!, im[k]!);
  return mag;
}

/**
 * Full cross-correlation of `a` and `b` through the FFT: `r[lag]` = Σ a[i + lag]·b[i] for lags −(b.length−1) … a.length−1,
 * returned with the lag of index 0. Use it to find where `b` sits inside `a`.
 */
export function crossCorrelate(a: ArrayLike<number>, b: ArrayLike<number>): { readonly r: Float64Array; readonly lag0: number } {
  const n = nextPow2(a.length + b.length);
  const ar = new Float64Array(n), ai = new Float64Array(n), br = new Float64Array(n), bi = new Float64Array(n);
  for (let i = 0; i < a.length; i += 1) ar[i] = a[i]!;
  for (let i = 0; i < b.length; i += 1) br[i] = b[i]!;
  fft(ar, ai);
  fft(br, bi);
  for (let k = 0; k < n; k += 1) {
    const re = ar[k]! * br[k]! + ai[k]! * bi[k]!;
    const im = ai[k]! * br[k]! - ar[k]! * bi[k]!;
    ar[k] = re;
    ai[k] = im;
  }
  fft(ar, ai, true);
  const len = a.length + b.length - 1;
  const r = new Float64Array(len);
  const lag0 = b.length - 1;
  for (let lag = -(b.length - 1); lag < a.length; lag += 1) r[lag + lag0] = ar[(lag + n) % n]!;
  return { r, lag0 };
}

/** The index of the largest value, refined by a parabola through it and its neighbours. */
export function peakOf(r: ArrayLike<number>, from = 0, to = r.length): { readonly at: number; readonly value: number } {
  let best = from;
  for (let i = from + 1; i < to; i += 1) if (r[i]! > r[best]!) best = i;
  if (best <= from || best >= to - 1) return { at: best, value: r[best]! };
  const y0 = r[best - 1]!, y1 = r[best]!, y2 = r[best + 1]!;
  const den = y0 - 2 * y1 + y2;
  const shift = den === 0 ? 0 : (0.5 * (y0 - y2)) / den;
  return { at: best + Math.max(-0.5, Math.min(0.5, shift)), value: y1 - 0.25 * (y0 - y2) * shift };
}
