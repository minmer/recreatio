/**
 * 2026-12-25 — A REAL-INPUT FFT for the pitch and feature passes, which run one transform per 5 ms frame over a whole take and
 * so are the hottest loops of the analysis. A real signal of length n goes through one complex FFT of length n/2 (even samples as
 * the real part, odd samples as the imaginary part) and a split step — half the work of `dsp/fft.ts` on the same frame — with the
 * butterflies ordered twiddle-outer so the first stages do not pay a loop per pair. Plans (bit reversal, twiddles, scratch) are
 * made once per size and reused; no allocation per call. Pure; runs in workers and in Node.
 */

export class RealFft {
  /** Real length (a power of two ≥ 4); spectra have n/2 + 1 bins. */
  readonly n: number;
  private readonly h: number;
  private readonly rev: Uint32Array;
  /** Twiddles of the n/2-point complex transform: cos, −sin of 2πk/(n/2). */
  private readonly tc: Float64Array;
  private readonly ts: Float64Array;
  /** Twiddles of the split step: cos, sin of 2πk/n. */
  private readonly sc: Float64Array;
  private readonly ss: Float64Array;
  private readonly zr: Float64Array;
  private readonly zi: Float64Array;

  constructor(n: number) {
    if (n < 4 || (n & (n - 1)) !== 0) throw new Error(`rfft: size ${n} is not a power of two ≥ 4`);
    this.n = n;
    const h = n >> 1;
    this.h = h;
    const bits = Math.round(Math.log2(h));
    this.rev = new Uint32Array(h);
    for (let i = 0; i < h; i += 1) {
      let r = 0;
      for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.tc = new Float64Array(Math.max(1, h >> 1));
    this.ts = new Float64Array(Math.max(1, h >> 1));
    for (let k = 0; k < h >> 1; k += 1) {
      this.tc[k] = Math.cos((2 * Math.PI * k) / h);
      this.ts[k] = -Math.sin((2 * Math.PI * k) / h);
    }
    this.sc = new Float64Array(h + 1);
    this.ss = new Float64Array(h + 1);
    for (let k = 0; k <= h; k += 1) {
      this.sc[k] = Math.cos((2 * Math.PI * k) / n);
      this.ss[k] = Math.sin((2 * Math.PI * k) / n);
    }
    this.zr = new Float64Array(h);
    this.zi = new Float64Array(h);
  }

  /** In place forward complex FFT of length n/2 on the scratch arrays. */
  private complex(re: Float64Array, im: Float64Array): void {
    const h = this.h;
    const rev = this.rev;
    for (let i = 0; i < h; i += 1) {
      const j = rev[i]!;
      if (j > i) {
        let t = re[i]!; re[i] = re[j]!; re[j] = t;
        t = im[i]!; im[i] = im[j]!; im[j] = t;
      }
    }
    /* Stage of size 2: twiddle 1. */
    for (let a = 0; a < h; a += 2) {
      const b = a + 1;
      const xr = re[b]!, xi = im[b]!;
      re[b] = re[a]! - xr; im[b] = im[a]! - xi;
      re[a] = re[a]! + xr; im[a] = im[a]! + xi;
    }
    const tc = this.tc, ts = this.ts;
    for (let size = 4; size <= h; size <<= 1) {
      const half = size >> 1;
      const step = h / size;
      for (let k = 0; k < half; k += 1) {
        const wr = tc[k * step]!, wi = ts[k * step]!;
        for (let a = k; a < h; a += size) {
          const b = a + half;
          const br = re[b]!, bi = im[b]!;
          const xr = br * wr - bi * wi;
          const xi = br * wi + bi * wr;
          re[b] = re[a]! - xr; im[b] = im[a]! - xi;
          re[a] = re[a]! + xr; im[a] = im[a]! + xi;
        }
      }
    }
  }

  /**
   * The spectrum of `x[from .. from + len)` (len ≤ n, zero padded to n; samples outside `x` count as 0), multiplied by `window`
   * when given (length ≥ len). Writes bins 0..n/2 into `re`/`im` (length ≥ n/2 + 1). Unscaled, as the textbook DFT.
   */
  forward(x: ArrayLike<number>, from: number, len: number, re: Float64Array, im: Float64Array, window?: Float64Array): void {
    const h = this.h, zr = this.zr, zi = this.zi;
    const last = x.length;
    if (window === undefined && from >= 0 && from + len <= last) {
      /* The common case: the whole span inside `x`, no window. */
      const pairs = len >> 1;
      for (let m = 0; m < pairs; m += 1) { zr[m] = x[from + 2 * m]!; zi[m] = x[from + 2 * m + 1]!; }
      let m = pairs;
      if ((len & 1) === 1) { zr[m] = x[from + len - 1]!; zi[m] = 0; m += 1; }
      for (; m < h; m += 1) { zr[m] = 0; zi[m] = 0; }
    } else for (let m = 0; m < h; m += 1) {
      const i0 = 2 * m, i1 = i0 + 1;
      const a0 = from + i0, a1 = from + i1;
      let v0 = i0 < len && a0 >= 0 && a0 < last ? x[a0]! : 0;
      let v1 = i1 < len && a1 >= 0 && a1 < last ? x[a1]! : 0;
      if (window !== undefined) {
        if (i0 < len) v0 *= window[i0]!;
        if (i1 < len) v1 *= window[i1]!;
      }
      zr[m] = v0;
      zi[m] = v1;
    }
    this.complex(zr, zi);
    const sc = this.sc, ss = this.ss;
    for (let k = 0; k <= h; k += 1) {
      const ka = k === h ? 0 : k;
      const kb = k === 0 ? 0 : h - k;
      const ar = zr[ka]!, ai = zi[ka]!, br = zr[kb]!, bi = zi[kb]!;
      const er = 0.5 * (ar + br), ei = 0.5 * (ai - bi);
      const or = 0.5 * (ai + bi), oi = 0.5 * (br - ar);
      const c = sc[k]!, s = ss[k]!;
      re[k] = er + c * or + s * oi;
      im[k] = ei + c * oi - s * or;
    }
  }

  /** The real signal (length n, scaled by 1/n) of a Hermitian spectrum given as bins 0..n/2. `re`/`im` are left unchanged. */
  inverse(re: Float64Array, im: Float64Array, out: Float64Array): void {
    const h = this.h, zr = this.zr, zi = this.zi, sc = this.sc, ss = this.ss;
    for (let k = 0; k < h; k += 1) {
      const kb = h - k;
      const ar = re[k]!, ai = im[k]!, br = re[kb]!, bi = -im[kb]!;
      /* E = (X[k] + conj X[h−k]) / 2; O = (X[k] − conj X[h−k]) · W^−k / 2; Z = E + i·O. */
      const er = 0.5 * (ar + br), ei = 0.5 * (ai + bi);
      const dr = 0.5 * (ar - br), di = 0.5 * (ai - bi);
      const c = sc[k]!, s = ss[k]!;
      const or = dr * c - di * s, oi = dr * s + di * c;
      /* conj(Z) for the inverse through the forward transform. */
      zr[k] = er - oi;
      zi[k] = -(ei + or);
    }
    this.complex(zr, zi);
    const scale = 1 / h;
    for (let m = 0; m < h; m += 1) {
      out[2 * m] = zr[m]! * scale;
      out[2 * m + 1] = -zi[m]! * scale;
    }
  }
}

const plans = new Map<number, RealFft>();

/** The cached plan for size n. A plan holds scratch memory: use it from one thread (each worker has its own module). */
export function realFft(n: number): RealFft {
  let plan = plans.get(n);
  if (plan === undefined) {
    plan = new RealFft(n);
    plans.set(n, plan);
  }
  return plan;
}
