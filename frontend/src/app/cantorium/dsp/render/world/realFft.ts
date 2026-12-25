/**
 * 2026-12-25 — THE TRANSFORMS OF THE WORLD VOCODER (tier B): a radix-2 complex FFT whose twiddles lie contiguously per stage,
 * the real FFT of length n through one complex FFT of length n/2, and the minimum-phase spectrum of a log amplitude (the
 * homomorphic method of WORLD's `GetMinimumPhaseSpectrum`, common.cpp; M. Morise, mmorise/World, BSD-3-Clause).
 *
 * The vocoder runs about a dozen transforms per 5 ms frame, so it has its own: measured in Node 24 at 2048 points this layout is
 * several times faster than `dsp/fft.ts`, which reads its twiddles with a computed stride. Pure; runs in workers and Node.
 */

interface Plan {
  readonly n: number;
  readonly rev: Uint32Array;
  /** cos/−sin of every stage from size 4 on, the `size/2` twiddles of a stage one after another. */
  readonly cos: Float64Array;
  readonly sin: Float64Array;
}

const plans = new Map<number, Plan>();

function planOf(n: number): Plan {
  let plan = plans.get(n);
  if (plan !== undefined) return plan;
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`world fft: size ${n} is not a power of two`);
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  let at = 0;
  for (let size = 4; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k += 1) {
      cos[at + k] = Math.cos((2 * Math.PI * k) / size);
      sin[at + k] = -Math.sin((2 * Math.PI * k) / size);
    }
    at += half;
  }
  plan = { n, rev, cos, sin };
  plans.set(n, plan);
  return plan;
}

/** In place, unnormalised forward complex FFT of `re` + i·`im` (length = the plan's size). */
function complexFft(plan: Plan, re: Float64Array, im: Float64Array): void {
  const { n, rev, cos, sin } = plan;
  for (let i = 0; i < n; i += 1) {
    const j = rev[i]!;
    if (j > i) {
      let t = re[i]!; re[i] = re[j]!; re[j] = t;
      t = im[i]!; im[i] = im[j]!; im[j] = t;
    }
  }
  for (let a = 0; a < n; a += 2) {
    const br = re[a + 1]!, bi = im[a + 1]!, ar = re[a]!, ai = im[a]!;
    re[a + 1] = ar - br; im[a + 1] = ai - bi;
    re[a] = ar + br; im[a] = ai + bi;
  }
  let at = 0;
  for (let size = 4; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = cos[at + k]!, wi = sin[at + k]!;
        const a = start + k, b = a + half;
        const br = re[b]!, bi = im[b]!;
        const xr = br * wr - bi * wi, xi = br * wi + bi * wr;
        const ar = re[a]!, ai = im[a]!;
        re[b] = ar - xr; im[b] = ai - xi;
        re[a] = ar + xr; im[a] = ai + xi;
      }
    }
    at += half;
  }
}

/**
 * The real FFT of length n: `forward` gives bins 0..n/2 (unnormalised, like FFTW's r2c), `inverse` takes them back to n samples
 * scaled by 1/n (the true inverse). Scratch is held by the instance: one instance per worker and size (`realFftOf`).
 */
export class RealFft {
  readonly n: number;
  private readonly half: number;
  private readonly plan: Plan;
  private readonly zr: Float64Array;
  private readonly zi: Float64Array;
  private readonly wc: Float64Array;
  private readonly ws: Float64Array;

  constructor(n: number) {
    this.n = n;
    this.half = n >> 1;
    this.plan = planOf(this.half);
    this.zr = new Float64Array(this.half);
    this.zi = new Float64Array(this.half);
    this.wc = new Float64Array(this.half + 1);
    this.ws = new Float64Array(this.half + 1);
    for (let k = 0; k <= this.half; k += 1) {
      this.wc[k] = Math.cos((2 * Math.PI * k) / n);
      this.ws[k] = Math.sin((2 * Math.PI * k) / n);
    }
  }

  /** DFT of `x[0..n)` into `re`, `im` (bins 0..n/2). */
  forward(x: Float64Array, re: Float64Array, im: Float64Array): void {
    const h = this.half, zr = this.zr, zi = this.zi, wc = this.wc, ws = this.ws;
    for (let m = 0; m < h; m += 1) { zr[m] = x[2 * m]!; zi[m] = x[2 * m + 1]!; }
    complexFft(this.plan, zr, zi);
    re[0] = zr[0]! + zi[0]!; im[0] = 0;
    re[h] = zr[0]! - zi[0]!; im[h] = 0;
    for (let k = 1; k < h; k += 1) {
      const ar = zr[k]!, ai = zi[k]!, br = zr[h - k]!, bi = -zi[h - k]!;
      const er = 0.5 * (ar + br), ei = 0.5 * (ai + bi);
      const or = 0.5 * (ai - bi), oi = -0.5 * (ar - br);
      const c = wc[k]!, s = ws[k]!;
      re[k] = er + c * or + s * oi;
      im[k] = ei + c * oi - s * or;
    }
  }

  /** The real signal `out[0..n)` whose DFT has bins `re`, `im` (0..n/2), scaled by 1/n. */
  inverse(re: Float64Array, im: Float64Array, out: Float64Array): void {
    const h = this.half, zr = this.zr, zi = this.zi, wc = this.wc, ws = this.ws;
    for (let k = 0; k < h; k += 1) {
      const xr = re[k]!, xi = im[k]!, yr = re[h - k]!, yi = -im[h - k]!;
      const er = 0.5 * (xr + yr), ei = 0.5 * (xi + yi);
      const dr = 0.5 * (xr - yr), di = 0.5 * (xi - yi);
      const c = wc[k]!, s = ws[k]!;
      const or = dr * c - di * s, oi = dr * s + di * c;
      /* Z = E + j·O, conjugated for the inverse through the forward transform. */
      zr[k] = er - oi;
      zi[k] = -(ei + or);
    }
    complexFft(this.plan, zr, zi);
    const scale = 1 / h;
    for (let m = 0; m < h; m += 1) {
      out[2 * m] = zr[m]! * scale;
      out[2 * m + 1] = -zi[m]! * scale;
    }
  }
}

const reals = new Map<number, RealFft>();

/** The real FFT of size n, shared within a worker. */
export function realFftOf(n: number): RealFft {
  let r = reals.get(n);
  if (r === undefined) { r = new RealFft(n); reals.set(n, r); }
  return r;
}

/**
 * The minimum-phase spectrum H with ln|H| = `logAmp` (bins 0..n/2): the real cepstrum of the log amplitude is folded onto
 * positive quefrencies (c0, 2c1 … 2c(n/2−1), c(n/2)) and transformed back, H = exp(that). Instance scratch, one per size.
 */
export class MinimumPhase {
  readonly n: number;
  private readonly fft: RealFft;
  private readonly buf: Float64Array;
  private readonly cr: Float64Array;
  private readonly ci: Float64Array;

  constructor(n: number) {
    this.n = n;
    this.fft = realFftOf(n);
    this.buf = new Float64Array(n);
    this.cr = new Float64Array(n / 2 + 1);
    this.ci = new Float64Array(n / 2 + 1);
  }

  run(logAmp: Float64Array, re: Float64Array, im: Float64Array): void {
    const n = this.n, h = n >> 1, buf = this.buf, cr = this.cr, ci = this.ci;
    for (let k = 0; k <= h; k += 1) buf[k] = logAmp[k]!;
    for (let k = 1; k < h; k += 1) buf[n - k] = logAmp[k]!;
    /* The log amplitude is real and even: its DFT is n times its cepstrum (real). */
    this.fft.forward(buf, cr, ci);
    const inv = 1 / n;
    buf[0] = cr[0]! * inv;
    for (let k = 1; k < h; k += 1) buf[k] = 2 * cr[k]! * inv;
    buf[h] = cr[h]! * inv;
    buf.fill(0, h + 1, n);
    this.fft.forward(buf, cr, ci);
    for (let k = 0; k <= h; k += 1) {
      const mag = Math.exp(cr[k]!);
      const ph = ci[k]!;
      re[k] = mag * Math.cos(ph);
      im[k] = mag * Math.sin(ph);
    }
  }
}
