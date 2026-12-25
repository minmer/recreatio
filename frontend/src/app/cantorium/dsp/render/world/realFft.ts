/**
 * 2026-12-25 — THE TRANSFORMS OF THE WORLD VOCODER (tier B): a radix-2² complex FFT (two stages per pass, twiddles contiguous per
 * pass), the real FFT of length n through one complex FFT of length n/2, and the minimum-phase spectrum of a log amplitude (the
 * homomorphic method of WORLD's `GetMinimumPhaseSpectrum`, common.cpp; M. Morise, mmorise/World, BSD-3-Clause).
 *
 * The vocoder runs about a dozen transforms per 5 ms frame, so it has its own: measured in Node 24 at 2048 points this layout is
 * several times faster than `dsp/fft.ts`, which reads its twiddles with a computed stride. Pure; runs in workers and Node.
 */

/** One pass over the data: two radix-2 stages fused (`fused`, blocks of 4q) or one (blocks of 2q). */
interface Pass {
  readonly fused: boolean;
  readonly q: number;
  /** Fused: per k, W_{4q}^{2k} then W_{4q}^k (re, im each); single: W_{2q}^k. */
  readonly tw: Float64Array;
}

interface Plan {
  readonly n: number;
  readonly rev: Uint32Array;
  readonly passes: readonly Pass[];
}

const plans = new Map<number, Plan>();

function planOf(n: number): Plan {
  let plan = plans.get(n);
  if (plan !== undefined) return plan;
  if (n < 4 || (n & (n - 1)) !== 0) throw new Error(`world fft: size ${n} is not a power of two ≥ 4`);
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  /* Sizes 2 and 4 are done twiddle-free in the first pass; then pairs of stages while two remain. */
  const passes: Pass[] = [];
  for (let m = 4; m < n;) {
    if (m * 4 <= n) {
      const q = m, tw = new Float64Array(q * 4);
      for (let k = 0; k < q; k += 1) {
        const a = (-2 * Math.PI * k) / (4 * q);
        tw[4 * k] = Math.cos(2 * a); tw[4 * k + 1] = Math.sin(2 * a);
        tw[4 * k + 2] = Math.cos(a); tw[4 * k + 3] = Math.sin(a);
      }
      passes.push({ fused: true, q, tw });
      m *= 4;
    } else {
      const q = m, tw = new Float64Array(q * 2);
      for (let k = 0; k < q; k += 1) {
        const a = (-2 * Math.PI * k) / (2 * q);
        tw[2 * k] = Math.cos(a); tw[2 * k + 1] = Math.sin(a);
      }
      passes.push({ fused: false, q, tw });
      m *= 2;
    }
  }
  plan = { n, rev, passes };
  plans.set(n, plan);
  return plan;
}

/**
 * In place, unnormalised forward complex FFT of `re` + i·`im` (length = the plan's size): bit reversal, then decimation in
 * time with two radix-2 stages per pass (a radix-2² butterfly: four points, the second twiddle times −j) — half the passes
 * over memory, about 1.5–1.9× faster in V8 than one stage per pass.
 */
function complexFft(plan: Plan, re: Float64Array, im: Float64Array): void {
  const { n, rev, passes } = plan;
  for (let i = 0; i < n; i += 1) {
    const j = rev[i]!;
    if (j > i) {
      let t = re[i]!; re[i] = re[j]!; re[j] = t;
      t = im[i]!; im[i] = im[j]!; im[j] = t;
    }
  }
  for (let a = 0; a < n; a += 4) {
    const x0r = re[a]!, x0i = im[a]!, x1r = re[a + 1]!, x1i = im[a + 1]!;
    const x2r = re[a + 2]!, x2i = im[a + 2]!, x3r = re[a + 3]!, x3i = im[a + 3]!;
    const a0r = x0r + x1r, a0i = x0i + x1i, a1r = x0r - x1r, a1i = x0i - x1i;
    const a2r = x2r + x3r, a2i = x2i + x3i, a3r = x2r - x3r, a3i = x2i - x3i;
    re[a] = a0r + a2r; im[a] = a0i + a2i;
    re[a + 2] = a0r - a2r; im[a + 2] = a0i - a2i;
    re[a + 1] = a1r + a3i; im[a + 1] = a1i - a3r;
    re[a + 3] = a1r - a3i; im[a + 3] = a1i + a3r;
  }
  for (const pass of passes) {
    const q = pass.q, tw = pass.tw;
    if (pass.fused) {
      const block = 4 * q;
      for (let s = 0; s < n; s += block) {
        for (let k = 0; k < q; k += 1) {
          const w2r = tw[4 * k]!, w2i = tw[4 * k + 1]!, wr = tw[4 * k + 2]!, wi = tw[4 * k + 3]!;
          const i0 = s + k, i1 = i0 + q, i2 = i1 + q, i3 = i2 + q;
          const x0r = re[i0]!, x0i = im[i0]!;
          let br = re[i1]!, bi = im[i1]!;
          const t1r = br * w2r - bi * w2i, t1i = br * w2i + bi * w2r;
          const a0r = x0r + t1r, a0i = x0i + t1i, a1r = x0r - t1r, a1i = x0i - t1i;
          const x2r = re[i2]!, x2i = im[i2]!;
          br = re[i3]!; bi = im[i3]!;
          const t3r = br * w2r - bi * w2i, t3i = br * w2i + bi * w2r;
          const a2r = x2r + t3r, a2i = x2i + t3i, a3r = x2r - t3r, a3i = x2i - t3i;
          const ur = a2r * wr - a2i * wi, ui = a2r * wi + a2i * wr;
          const vr = a3r * wr - a3i * wi, vi = a3r * wi + a3i * wr;
          re[i0] = a0r + ur; im[i0] = a0i + ui;
          re[i2] = a0r - ur; im[i2] = a0i - ui;
          re[i1] = a1r + vi; im[i1] = a1i - vr;
          re[i3] = a1r - vi; im[i3] = a1i + vr;
        }
      }
    } else {
      const block = 2 * q;
      for (let s = 0; s < n; s += block) {
        for (let k = 0; k < q; k += 1) {
          const wr = tw[2 * k]!, wi = tw[2 * k + 1]!;
          const a = s + k, b = a + q;
          const br = re[b]!, bi = im[b]!;
          const xr = br * wr - bi * wi, xi = br * wi + bi * wr;
          const ar = re[a]!, ai = im[a]!;
          re[b] = ar - xr; im[b] = ai - xi;
          re[a] = ar + xr; im[a] = ai + xi;
        }
      }
    }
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
