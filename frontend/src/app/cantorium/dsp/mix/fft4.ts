/**
 * 2026-12-25 — A FASTER FFT for the mix chain's long transforms (the reverb's convolution and the denoiser's STFT): an in-place
 * radix-4 decimation-in-time complex FFT over the radix-2 bit-reversed order (one radix-2 stage first when log2 n is odd), with
 * contiguous per-stage twiddle tables cached per size. Half the memory passes of a radix-2 transform and a quarter fewer complex
 * multiplications; the same conventions as `dsp/fft.ts` (forward e^(−2πi·kn/N); the inverse scaled by 1/n unless asked not to).
 * Pure; runs in workers and Node.
 */

interface Plan {
  readonly n: number;
  readonly rev: Uint32Array;
  /** log2 n is odd: a radix-2 stage on pairs comes first. */
  readonly odd: boolean;
  /** Per radix-4 stage with quarter size q ≥ 2: the offset of its twiddles (w¹, w², w³ per k, re/im interleaved). */
  readonly offsets: readonly number[];
  readonly tw: Float64Array;
}

const plans = new Map<number, Plan>();

function planOf(n: number): Plan {
  let plan = plans.get(n);
  if (plan !== undefined) return plan;
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error(`fft4: size ${n} is not a power of two`);
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let r = 0;
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const odd = bits % 2 === 1;
  const offsets: number[] = [];
  let total = 0;
  for (let q = odd ? 2 : 1; 4 * q <= n; q *= 4) {
    offsets.push(total);
    total += 6 * q;
  }
  const tw = new Float64Array(Math.max(1, total));
  let s = 0;
  for (let q = odd ? 2 : 1; 4 * q <= n; q *= 4) {
    const off = offsets[s]!;
    const size = 4 * q;
    for (let k = 0; k < q; k += 1) {
      const a = (-2 * Math.PI * k) / size;
      tw[off + 6 * k] = Math.cos(a);
      tw[off + 6 * k + 1] = Math.sin(a);
      tw[off + 6 * k + 2] = Math.cos(2 * a);
      tw[off + 6 * k + 3] = Math.sin(2 * a);
      tw[off + 6 * k + 4] = Math.cos(3 * a);
      tw[off + 6 * k + 5] = Math.sin(3 * a);
    }
    s += 1;
  }
  plan = { n, rev, odd, offsets, tw };
  plans.set(n, plan);
  return plan;
}

function bitReverse(re: Float64Array, im: Float64Array, plan: Plan): void {
  const n = plan.n;
  const rev = plan.rev;
  for (let i = 0; i < n; i += 1) {
    const j = rev[i]!;
    if (j > i) {
      let t = re[i]!; re[i] = re[j]!; re[j] = t;
      t = im[i]!; im[i] = im[j]!; im[j] = t;
    }
  }
}

/** The DIT stages: bit-reversed input → natural-order spectrum. */
function forward(re: Float64Array, im: Float64Array, plan: Plan): void {
  const n = plan.n;
  let q: number;
  if (plan.odd) {
    for (let i = 0; i < n; i += 2) {
      const ar = re[i]!, ai = im[i]!, br = re[i + 1]!, bi = im[i + 1]!;
      re[i] = ar + br; im[i] = ai + bi;
      re[i + 1] = ar - br; im[i + 1] = ai - bi;
    }
    q = 2;
  } else {
    /* The first radix-4 stage (q = 1) needs no twiddles. Order after bit reversal: X0, X2, X1, X3. */
    for (let i = 0; i < n; i += 4) {
      const x0r = re[i]!, x0i = im[i]!, x2r = re[i + 1]!, x2i = im[i + 1]!;
      const x1r = re[i + 2]!, x1i = im[i + 2]!, x3r = re[i + 3]!, x3i = im[i + 3]!;
      const t0r = x0r + x2r, t0i = x0i + x2i, t1r = x0r - x2r, t1i = x0i - x2i;
      const t2r = x1r + x3r, t2i = x1i + x3i, t3r = x1r - x3r, t3i = x1i - x3i;
      re[i] = t0r + t2r; im[i] = t0i + t2i;
      re[i + 2] = t0r - t2r; im[i + 2] = t0i - t2i;
      re[i + 1] = t1r + t3i; im[i + 1] = t1i - t3r;
      re[i + 3] = t1r - t3i; im[i + 3] = t1i + t3r;
    }
    q = 4;
  }
  const tw = plan.tw;
  let stage = 0;
  for (; 4 * q <= n; q *= 4) {
    /* Stage indices count from the first stage that has twiddles: with odd sizes that is q = 2 (offset 0). */
    const off = plan.offsets[plan.odd ? stage : stage + 1]!;
    stage += 1;
    const size = 4 * q;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < q; k += 1) {
        const t = off + 6 * k;
        const w1r = tw[t]!, w1i = tw[t + 1]!, w2r = tw[t + 2]!, w2i = tw[t + 3]!, w3r = tw[t + 4]!, w3i = tw[t + 5]!;
        const i0 = start + k, i1 = i0 + q, i2 = i1 + q, i3 = i2 + q;
        const ar = re[i0]!, ai = im[i0]!;
        /* X1 sits at i2, X2 at i1 (bit-reversed order). */
        const pr = re[i2]!, pi = im[i2]!;
        const br = pr * w1r - pi * w1i, bi = pr * w1i + pi * w1r;
        const qr = re[i1]!, qi = im[i1]!;
        const cr = qr * w2r - qi * w2i, ci = qr * w2i + qi * w2r;
        const sr = re[i3]!, si = im[i3]!;
        const dr = sr * w3r - si * w3i, di = sr * w3i + si * w3r;
        const t0r = ar + cr, t0i = ai + ci, t1r = ar - cr, t1i = ai - ci;
        const t2r = br + dr, t2i = bi + di, t3r = br - dr, t3i = bi - di;
        re[i0] = t0r + t2r; im[i0] = t0i + t2i;
        re[i2] = t0r - t2r; im[i2] = t0i - t2i;
        re[i1] = t1r + t3i; im[i1] = t1i - t3r;
        re[i3] = t1r - t3i; im[i3] = t1i + t3r;
      }
    }
  }
}

/**
 * The transposed (decimation-in-frequency) stages: natural-order input → the spectrum in bit-reversed order. The transpose of
 * `forward` stage by stage, largest stage first (the DFT matrix is symmetric, so this is the DFT followed by the bit reversal).
 */
function forwardDif(re: Float64Array, im: Float64Array, plan: Plan): void {
  const n = plan.n;
  const tw = plan.tw;
  const stages = plan.offsets.length;
  let q = n / 4;
  for (let s = stages - 1; s >= 0 && q >= 2; s -= 1, q /= 4) {
    const off = plan.offsets[s]!;
    const size = 4 * q;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < q; k += 1) {
        const t = off + 6 * k;
        const w1r = tw[t]!, w1i = tw[t + 1]!, w2r = tw[t + 2]!, w2i = tw[t + 3]!, w3r = tw[t + 4]!, w3i = tw[t + 5]!;
        const i0 = start + k, i1 = i0 + q, i2 = i1 + q, i3 = i2 + q;
        const y0r = re[i0]!, y0i = im[i0]!, y1r = re[i1]!, y1i = im[i1]!, y2r = re[i2]!, y2i = im[i2]!, y3r = re[i3]!, y3i = im[i3]!;
        const t0r = y0r + y2r, t0i = y0i + y2i, t1r = y0r - y2r, t1i = y0i - y2i;
        const t2r = y1r + y3r, t2i = y1i + y3i, t3r = y1r - y3r, t3i = y1i - y3i;
        re[i0] = t0r + t2r; im[i0] = t0i + t2i;
        const z2r = t0r - t2r, z2i = t0i - t2i;
        const z1r = t1r + t3i, z1i = t1i - t3r;
        const z3r = t1r - t3i, z3i = t1i + t3r;
        re[i1] = z2r * w2r - z2i * w2i; im[i1] = z2r * w2i + z2i * w2r;
        re[i2] = z1r * w1r - z1i * w1i; im[i2] = z1r * w1i + z1i * w1r;
        re[i3] = z3r * w3r - z3i * w3i; im[i3] = z3r * w3i + z3i * w3r;
      }
    }
  }
  if (plan.odd) {
    for (let i = 0; i < n; i += 2) {
      const ar = re[i]!, ai = im[i]!, br = re[i + 1]!, bi = im[i + 1]!;
      re[i] = ar + br; im[i] = ai + bi;
      re[i + 1] = ar - br; im[i + 1] = ai - bi;
    }
  } else {
    for (let i = 0; i < n; i += 4) {
      const y0r = re[i]!, y0i = im[i]!, y1r = re[i + 1]!, y1i = im[i + 1]!, y2r = re[i + 2]!, y2i = im[i + 2]!, y3r = re[i + 3]!, y3i = im[i + 3]!;
      const t0r = y0r + y2r, t0i = y0i + y2i, t1r = y0r - y2r, t1i = y0i - y2i;
      const t2r = y1r + y3r, t2i = y1i + y3i, t3r = y1r - y3r, t3i = y1i - y3i;
      re[i] = t0r + t2r; im[i] = t0i + t2i;
      re[i + 1] = t0r - t2r; im[i + 1] = t0i - t2i;
      re[i + 2] = t1r + t3i; im[i + 2] = t1i - t3r;
      re[i + 3] = t1r - t3i; im[i + 3] = t1i + t3r;
    }
  }
}

/**
 * In place: the forward (`inverse` false) or inverse complex FFT of `re` + i·`im` (length a power of two), natural order in and
 * out. The inverse is scaled by 1/n unless `scale` is false (callers that fold the scale into a multiplication save a pass).
 */
export function fft4(re: Float64Array, im: Float64Array, inverse = false, scale = true): void {
  const plan = planOf(re.length);
  const n = plan.n;
  if (inverse) for (let i = 0; i < n; i += 1) im[i] = -im[i]!;
  bitReverse(re, im, plan);
  forward(re, im, plan);
  if (!inverse) return;
  const s = scale ? 1 / n : 1;
  for (let i = 0; i < n; i += 1) { re[i] = re[i]! * s; im[i] = -im[i]! * s; }
}

/**
 * The forward FFT without the bit reversal: natural-order input, the spectrum in bit-reversed order. For convolution, where the
 * spectra are only multiplied pointwise and `ifftScrambled` takes them back: no permutation pass at either end.
 */
export function fftScrambled(re: Float64Array, im: Float64Array): void {
  forwardDif(re, im, planOf(re.length));
}

/** The inverse of `fftScrambled`: a bit-reversed spectrum in, the natural-order signal out (scaled by 1/n unless `scale` is false). */
export function ifftScrambled(re: Float64Array, im: Float64Array, scale = true): void {
  const plan = planOf(re.length);
  const n = plan.n;
  for (let i = 0; i < n; i += 1) im[i] = -im[i]!;
  forward(re, im, plan);
  const s = scale ? 1 / n : 1;
  for (let i = 0; i < n; i += 1) { re[i] = re[i]! * s; im[i] = -im[i]! * s; }
}
