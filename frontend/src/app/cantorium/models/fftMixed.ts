/**
 * 2026-12-25 — A COMPLEX FFT OF ANY LENGTH WHOSE FACTORS ARE 2, 3, 4 AND 5 (mixed-radix Cooley–Tukey, decimation in time,
 * recursive, twiddles cached per size). `dsp/fft.ts` is radix-2 only; DeepFilterNet works on 960-point frames (960 = 4·4·4·3·5),
 * so `denoise.ts` needs this one. Same calling convention as `dsp/fft.ts` `fft`: in place, the inverse scaled by 1/n. Pure.
 */

interface MixedPlan {
  readonly n: number;
  readonly factors: readonly number[];
  readonly cos: Float64Array;
  readonly sin: Float64Array;
  readonly re: Float64Array;
  readonly im: Float64Array;
}

const plans = new Map<number, MixedPlan>();
/* Butterfly scratch (radix ≤ 5), shared: a level uses it only after its sub-transforms are done. */
const tr = new Float64Array(5), ti = new Float64Array(5), inScratch = new Float64Array(10);

function planOf(n: number): MixedPlan {
  let plan = plans.get(n);
  if (plan !== undefined) return plan;
  const factors: number[] = [];
  let left = n;
  for (const p of [4, 2, 3, 5]) while (left % p === 0 && left > 1) { factors.push(p); left /= p; }
  if (left !== 1) throw new Error(`fftMixed: ${n} has a factor other than 2, 3, 5`);
  const cos = new Float64Array(n), sin = new Float64Array(n);
  for (let i = 0; i < n; i += 1) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = -Math.sin((2 * Math.PI * i) / n); }
  plan = { n, factors, cos, sin, re: new Float64Array(n), im: new Float64Array(n) };
  plans.set(n, plan);
  return plan;
}

/**
 * out[outAt + k·1 …] = DFT of in[inAt + j·stride], j < len — the sub-transform of one level. `tw` = n/len (the twiddle step in
 * the size-n table), `sign` −1 for the inverse.
 */
function step(p: MixedPlan, inRe: Float64Array, inIm: Float64Array, inAt: number, stride: number, len: number, outAt: number, level: number, sign: number): void {
  const { re, im, cos, sin, n } = p;
  if (len === 1) { re[outAt] = inRe[inAt]!; im[outAt] = inIm[inAt]!; return; }
  const radix = p.factors[level]!;
  const m = len / radix;
  for (let q = 0; q < radix; q += 1) step(p, inRe, inIm, inAt + q * stride, stride * radix, m, outAt + q * m, level + 1, sign);
  const tw = n / len;
  /* Butterflies: X[k + r·m] = Σ_q W_len^{q(k + r·m)} · Y_q[k]. */
  for (let k = 0; k < m; k += 1) {
    for (let q = 0; q < radix; q += 1) {
      const at = outAt + q * m + k;
      const w = ((q * k * tw) % n);
      const c = cos[w]!, s = sign * sin[w]!;
      tr[q] = re[at]! * c - im[at]! * s;
      ti[q] = re[at]! * s + im[at]! * c;
    }
    for (let r = 0; r < radix; r += 1) {
      let sr = 0, si = 0;
      for (let q = 0; q < radix; q += 1) {
        const w = ((q * r * m * tw) % n);
        const c = cos[w]!, s = sign * sin[w]!;
        sr += tr[q]! * c - ti[q]! * s;
        si += tr[q]! * s + ti[q]! * c;
      }
      inScratch[r * 2] = sr;
      inScratch[r * 2 + 1] = si;
    }
    for (let r = 0; r < radix; r += 1) { re[outAt + r * m + k] = inScratch[r * 2]!; im[outAt + r * m + k] = inScratch[r * 2 + 1]!; }
  }
}


/** In place: forward (`inverse` false) or inverse (scaled by 1/n) complex FFT of `re` + i·`im`, any n = 2^a·3^b·5^c. */
export function fftMixed(re: Float64Array, im: Float64Array, inverse = false): void {
  const p = planOf(re.length);
  step(p, re, im, 0, 1, p.n, 0, 0, inverse ? -1 : 1);
  if (inverse) for (let i = 0; i < p.n; i += 1) { re[i] = p.re[i]! / p.n; im[i] = p.im[i]! / p.n; }
  else { re.set(p.re); im.set(p.im); }
}
