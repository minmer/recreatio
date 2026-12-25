/**
 * 2026-12-25 — THE FLAC ENCODER'S ANALYSIS (RFC 9639 §9.2): for one channel of one block it finds the cheapest subframe —
 * CONSTANT, VERBATIM, FIXED (orders 0–4) or LPC (orders up to 12: a Tukey(0.5)-windowed autocorrelation, Levinson–Durbin,
 * coefficients quantised with error feedback) — together with its residual partitioning (Rice or Rice2 parameters per
 * partition, escape codes where raw bits are smaller). Rice costs are estimated from partition sums (a fraction of a bit per
 * partition off), so the choice is near-optimal and the size never far above VERBATIM.
 * Written from the RFC and the published descriptions of linear prediction (Makhoul 1975); pure.
 */

/** The Rice coding of one residual: method (0: 4-bit parameters, 1: 5-bit), partition order, per partition the parameter or −1 for escape. */
export interface RicePlan {
  readonly method: 0 | 1;
  readonly order: number;
  readonly params: Int8Array;
  /** Raw bits per residual of escaped partitions (0..31), else 0. */
  readonly raw: Int8Array;
  /** Estimated size in bits. */
  readonly bits: number;
}

/** A chosen subframe: its kind, predictor and the residual (zigzag-folded, aligned with the samples from `order` on). */
export interface SubframePlan {
  readonly kind: 'constant' | 'verbatim' | 'fixed' | 'lpc';
  readonly order: number;
  readonly wasted: number;
  readonly coefs: Int32Array;
  readonly precision: number;
  readonly shift: number;
  readonly rice: RicePlan | null;
  /** The samples (after removing wasted bits) and the folded residual. */
  readonly samples: Int32Array;
  readonly folded: Uint32Array;
  readonly bits: number;
}

const MAX_LPC = 12;
const MAX_PARTITION = 8;

/** Reusable buffers for one block size: the shifted samples and two residual buffers (the best so far, a trial). */
export class Analyzer {
  private readonly shifted: Int32Array;
  private readonly folds: readonly [Uint32Array, Uint32Array];
  private readonly win: Float64Array;
  private readonly windowed: Float64Array;
  private winLen = -1;

  constructor(blockSize: number) {
    this.shifted = new Int32Array(blockSize);
    this.folds = [new Uint32Array(blockSize), new Uint32Array(blockSize)];
    this.win = new Float64Array(blockSize);
    this.windowed = new Float64Array(blockSize);
  }

  private window(n: number): Float64Array {
    if (this.winLen !== n) {
      /* Tukey(0.5): cosine tapers over a quarter at each end. */
      const taper = Math.max(1, Math.floor(n * 0.25));
      for (let i = 0; i < n; i += 1) {
        const e = Math.min(i, n - 1 - i);
        this.win[i] = e >= taper ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * (e + 0.5)) / taper);
      }
      this.winLen = n;
    }
    return this.win;
  }

  /**
   * The cheapest subframe for `x[0..n)` at `bps` bits. The returned plan's buffers belong to the analyzer and stay valid until
   * the next call: write it first.
   */
  plan(x: Int32Array, n: number, bps: number, precision: number): SubframePlan {
    const [fold, trial] = this.folds;
    /* Wasted bits: trailing zeros common to every sample. */
    let or = 0;
    for (let i = 0; i < n; i += 1) or |= x[i]!;
    if (or === 0) return simple('constant', x, 0, 8 + bps, fold);
    let wasted = 0;
    while (((or >> wasted) & 1) === 0) wasted += 1;
    const s = this.shifted;
    let constant = true;
    const first = x[0]! >> wasted;
    for (let i = 0; i < n; i += 1) {
      const v = x[i]! >> wasted;
      s[i] = v;
      if (v !== first) constant = false;
    }
    const b = bps - wasted;
    if (constant) return simple('constant', s, wasted, 8 + wasted + b, fold);
    let best: SubframePlan = simple('verbatim', s, wasted, 8 + wasted + n * b, fold);
    if (n <= 4) return best;

    /* FIXED: the order with the smallest sum of absolute residuals, then its exact cost. */
    const fixedOrder = bestFixedOrder(s, n);
    const fixedRice = fixedResidual(s, n, fixedOrder, trial);
    if (fixedRice !== null) {
      const bits = 8 + wasted + fixedOrder * b + fixedRice.bits;
      if (bits < best.bits) {
        best = { kind: 'fixed', order: fixedOrder, wasted, coefs: new Int32Array(0), precision: 0, shift: 0, rice: fixedRice, samples: s, folded: trial, bits };
      }
    }

    /* LPC: Levinson–Durbin on the windowed autocorrelation, the best estimated order and the highest order tried exactly. */
    const maxOrder = Math.min(MAX_LPC, n - 1);
    if (maxOrder >= 1 && n >= 16) {
      const w = this.window(n);
      const y = this.windowed;
      for (let i = 0; i < n; i += 1) y[i] = s[i]! * w[i]!;
      const r = autocorrelation(y, n, maxOrder);
      if (r[0]! > 0) {
        r[0] = r[0]! * (1 + 1e-9);
        const sets = levinson(r, maxOrder);
        let estOrder = 0, estBits = Infinity;
        for (let o = 1; o <= sets.length; o += 1) {
          const err = Math.max(sets[o - 1]!.err, 1e-9) / n;
          const est = (n - o) * Math.max(0, 0.5 * Math.log2(err) + 1.2) + o * (precision + b);
          if (est < estBits) { estBits = est; estOrder = o; }
        }
        /* The highest order too when the estimate is close to it (its windowed error understates long predictors). */
        const top = sets.length;
        const tryOrders = estOrder >= top - 2 || estOrder < 1 ? [top] : [estOrder];
        for (const o of tryOrders) {
          if (o < 1) continue;
          const q = quantize(sets[o - 1]!.a, precision);
          if (q === null) continue;
          const target = best.folded === fold ? trial : fold;
          const rice = lpcResidual(s, n, q.coefs, q.shift, target);
          if (rice === null) continue;
          const bits = 8 + wasted + o * b + 4 + 5 + o * precision + rice.bits;
          if (bits < best.bits) {
            best = { kind: 'lpc', order: o, wasted, coefs: q.coefs, precision, shift: q.shift, rice, samples: s, folded: target, bits };
          }
        }
      }
    }
    return best;
  }
}

function simple(kind: 'constant' | 'verbatim', s: Int32Array, wasted: number, bits: number, folded: Uint32Array): SubframePlan {
  return { kind, order: 0, wasted, coefs: new Int32Array(0), precision: 0, shift: 0, rice: null, samples: s, folded, bits };
}

/** The FIXED order (0–4) with the smallest sum of absolute residuals. */
function bestFixedOrder(s: Int32Array, n: number): number {
  let e0 = 0, e1 = 0, e2 = 0, e3 = 0, e4 = 0;
  let p1 = s[3]! - s[2]!, p2 = p1 - (s[2]! - s[1]!), p3 = p2 - ((s[2]! - s[1]!) - (s[1]! - s[0]!));
  for (let i = 4; i < n; i += 1) {
    const v = s[i]!;
    const d1 = v - s[i - 1]!;
    const d2 = d1 - p1;
    const d3 = d2 - p2;
    const d4 = d3 - p3;
    e0 += Math.abs(v); e1 += Math.abs(d1); e2 += Math.abs(d2); e3 += Math.abs(d3); e4 += Math.abs(d4);
    p1 = d1; p2 = d2; p3 = d3;
  }
  let order = 0, min = e0;
  if (e1 < min) { min = e1; order = 1; }
  if (e2 < min) { min = e2; order = 2; }
  if (e3 < min) { min = e3; order = 3; }
  if (e4 < min) { order = 4; }
  return order;
}

const fold1 = (r: number): number => (r >= 0 ? 2 * r : -2 * r - 1);

/** The folded FIXED residual of `order` into `out[order..n)` and its Rice plan (null when a residual leaves 32 bits). */
function fixedResidual(s: Int32Array, n: number, order: number, out: Uint32Array): RicePlan | null {
  let lo = 0, hi = 0;
  const put = (i: number, r: number) => { if (r < lo) lo = r; if (r > hi) hi = r; out[i] = r >= 0 ? 2 * r : -2 * r - 1; };
  if (order === 0) for (let i = 0; i < n; i += 1) put(i, s[i]!);
  else if (order === 1) for (let i = 1; i < n; i += 1) put(i, s[i]! - s[i - 1]!);
  else if (order === 2) for (let i = 2; i < n; i += 1) put(i, s[i]! - 2 * s[i - 1]! + s[i - 2]!);
  else if (order === 3) for (let i = 3; i < n; i += 1) put(i, s[i]! - 3 * s[i - 1]! + 3 * s[i - 2]! - s[i - 3]!);
  else for (let i = 4; i < n; i += 1) put(i, s[i]! - 4 * s[i - 1]! + 6 * s[i - 2]! - 4 * s[i - 3]! + s[i - 4]!);
  if (hi >= 2147483648 || lo < -2147483648) return null;
  return ricePlan(out, n, order);
}

/** The folded LPC residual into `out[order..n)` and its Rice plan (null when a residual leaves 32 bits). */
function lpcResidual(s: Int32Array, n: number, coefs: Int32Array, shift: number, out: Uint32Array): RicePlan | null {
  const order = coefs.length;
  const inv = 2 ** -shift;
  let lo = 0, hi = 0;
  const head = Math.min(n, MAX_LPC);
  for (let i = order; i < head; i += 1) {
    let sum = 0;
    for (let j = 0; j < order; j += 1) sum += coefs[j]! * s[i - 1 - j]!;
    const r = s[i]! - Math.floor(sum * inv);
    if (r < lo) lo = r; if (r > hi) hi = r;
    out[i] = r >= 0 ? 2 * r : -2 * r - 1;
  }
  /* From sample 12 on: twelve taps in registers (unused ones are zero). */
  const c = new Float64Array(MAX_LPC);
  c.set(coefs);
  const c0 = c[0]!, c1 = c[1]!, c2 = c[2]!, c3 = c[3]!, c4 = c[4]!, c5 = c[5]!, c6 = c[6]!, c7 = c[7]!, c8 = c[8]!, c9 = c[9]!, c10 = c[10]!, c11 = c[11]!;
  const start = Math.max(order, head);
  if (start < n) {
    let p1 = s[start - 1]!, p2 = s[start - 2]!, p3 = s[start - 3]!, p4 = s[start - 4]!, p5 = s[start - 5]!, p6 = s[start - 6]!;
    let p7 = s[start - 7]!, p8 = s[start - 8]!, p9 = s[start - 9]!, p10 = s[start - 10]!, p11 = s[start - 11]!, p12 = s[start - 12]!;
    for (let i = start; i < n; i += 1) {
      const sum = c0 * p1 + c1 * p2 + c2 * p3 + c3 * p4 + c4 * p5 + c5 * p6 + c6 * p7 + c7 * p8 + c8 * p9 + c9 * p10 + c10 * p11 + c11 * p12;
      const v = s[i]!;
      const r = v - Math.floor(sum * inv);
      if (r < lo) lo = r; if (r > hi) hi = r;
      out[i] = r >= 0 ? 2 * r : -2 * r - 1;
      p12 = p11; p11 = p10; p10 = p9; p9 = p8; p8 = p7; p7 = p6; p6 = p5; p5 = p4; p4 = p3; p3 = p2; p2 = p1; p1 = v;
    }
  }
  if (hi >= 2147483648 || lo < -2147483648) return null;
  return ricePlan(out, n, order);
}

/** Autocorrelation lags 0..max (≤ 12) in one pass, the last twelve samples held in registers. */
function autocorrelation(y: Float64Array, n: number, max: number): Float64Array {
  let r0 = 0, r1 = 0, r2 = 0, r3 = 0, r4 = 0, r5 = 0, r6 = 0, r7 = 0, r8 = 0, r9 = 0, r10 = 0, r11 = 0, r12 = 0;
  let p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0, p7 = 0, p8 = 0, p9 = 0, p10 = 0, p11 = 0, p12 = 0;
  for (let i = 0; i < n; i += 1) {
    const v = y[i]!;
    r0 += v * v; r1 += v * p1; r2 += v * p2; r3 += v * p3; r4 += v * p4; r5 += v * p5; r6 += v * p6;
    r7 += v * p7; r8 += v * p8; r9 += v * p9; r10 += v * p10; r11 += v * p11; r12 += v * p12;
    p12 = p11; p11 = p10; p10 = p9; p9 = p8; p8 = p7; p7 = p6; p6 = p5; p5 = p4; p4 = p3; p3 = p2; p2 = p1; p1 = v;
  }
  return Float64Array.of(r0, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12).subarray(0, max + 1);
}

/** Predictor sets of every order 1..max: `a[j]` multiplies x[i−1−j]; `err` is the remaining (windowed) energy. */
function levinson(r: Float64Array, max: number): { readonly a: Float64Array; readonly err: number }[] {
  const sets: { a: Float64Array; err: number }[] = [];
  let a = new Float64Array(0);
  let err = r[0]!;
  for (let i = 1; i <= max; i += 1) {
    let acc = r[i]!;
    for (let j = 0; j < i - 1; j += 1) acc -= a[j]! * r[i - 1 - j]!;
    const k = acc / err;
    if (!Number.isFinite(k) || Math.abs(k) >= 1) break;
    const next = new Float64Array(i);
    for (let j = 0; j < i - 1; j += 1) next[j] = a[j]! - k * a[i - 2 - j]!;
    next[i - 1] = k;
    a = next;
    err *= 1 - k * k;
    sets.push({ a, err });
    if (err <= 0) break;
  }
  return sets;
}

/** Quantise predictor coefficients to `precision` bits with a non-negative shift (0..15), carrying the rounding error forward. */
function quantize(a: Float64Array, precision: number): { readonly coefs: Int32Array; readonly shift: number } | null {
  let cmax = 0;
  for (let j = 0; j < a.length; j += 1) cmax = Math.max(cmax, Math.abs(a[j]!));
  if (cmax <= 0) return null;
  let shift = precision - 2 - Math.floor(Math.log2(cmax));
  if (shift > 15) shift = 15;
  if (shift < 0) return null;
  const lim = 2 ** (precision - 1);
  const coefs = new Int32Array(a.length);
  let carry = 0;
  for (let j = 0; j < a.length; j += 1) {
    const v = a[j]! * 2 ** shift + carry;
    let q = Math.round(v);
    if (q > lim - 1) q = lim - 1;
    if (q < -lim) q = -lim;
    carry = v - q;
    coefs[j] = q;
  }
  return { coefs, shift };
}

/** Bits a signed value range needs as raw two's complement, from the largest folded value. */
const rawBitsOf = (umax: number): number => {
  if (umax === 0) return 0;
  const maxAbs = Math.ceil(umax / 2) + 1;
  return Math.ceil(Math.log2(maxAbs)) + 1;
};

const POW = Float64Array.from({ length: 32 }, (_, k) => 2 ** k);

/** The estimated Rice cost of a partition with folded sum `sum` over `count` values at parameter `k`. */
const riceEstimate = (sum: number, count: number, k: number): number =>
  count * (k + 1) + (k === 0 ? sum : Math.max(0, (sum - count * (POW[k]! - 1) * 0.5) / POW[k]!));

/* Scratch for the partition search: sums and maxima of every order, order p at offset 2^p − 1. */
const SUMS = new Float64Array(2 << MAX_PARTITION);
const MAXS = new Float64Array(2 << MAX_PARTITION);

/** The estimated cost of the last `bestParam` (a second result without an allocation). */
let lastCost = 0;

/** The best parameter for a partition by the estimate; its cost is left in `lastCost`. */
function bestParam(sum: number, c: number): number {
  let k = c > 0 && sum > c ? Math.min(30, Math.floor(Math.log2((sum / c) * 0.69 + 1))) : 0;
  let cost = riceEstimate(sum, c, k);
  if (k > 0) { const ck = riceEstimate(sum, c, k - 1); if (ck < cost) { cost = ck; k -= 1; } }
  if (k < 30) { const ck = riceEstimate(sum, c, k + 1); if (ck < cost) { cost = ck; k += 1; } }
  lastCost = cost;
  return k;
}

/**
 * The partitioning with the smallest estimated cost (Σ⌊u/2^k⌋ estimated from the partition sums, which is within a fraction of
 * a bit per partition). The first partition of a subframe holds `(n >> order) − predictorOrder` residuals; the others
 * `n >> order`.
 */
function ricePlan(u: Uint32Array, n: number, predOrder: number): RicePlan {
  let maxP = 0;
  while (maxP < MAX_PARTITION && (n & ((1 << (maxP + 1)) - 1)) === 0 && n >> (maxP + 1) > predOrder) maxP += 1;
  const parts = 1 << maxP;
  const size = n >> maxP;
  const sums = SUMS, maxs = MAXS;
  const base = parts - 1;
  for (let p = 0; p < parts; p += 1) {
    let s = 0, m = 0;
    const from = p === 0 ? predOrder : p * size;
    const to = (p + 1) * size;
    for (let i = from; i < to; i += 1) { const v = u[i]!; s += v; if (v > m) m = v; }
    sums[base + p] = s;
    maxs[base + p] = m;
  }
  for (let order = maxP - 1; order >= 0; order -= 1) {
    const at = (1 << order) - 1, up = (2 << order) - 1;
    for (let p = 0; p < 1 << order; p += 1) {
      sums[at + p] = sums[up + 2 * p]! + sums[up + 2 * p + 1]!;
      maxs[at + p] = Math.max(maxs[up + 2 * p]!, maxs[up + 2 * p + 1]!);
    }
  }
  let bestOrder = 0, bestBits = Infinity;
  for (let order = maxP; order >= 0; order -= 1) {
    const count = 1 << order;
    const psize = n >> order;
    const at = count - 1;
    let bits = 6 + count * 4, wide = false;
    for (let p = 0; p < count; p += 1) {
      const c = p === 0 ? psize - predOrder : psize;
      const k = bestParam(sums[at + p]!, c);
      let cost = lastCost;
      const rb = rawBitsOf(maxs[at + p]!);
      if (5 + c * rb < cost && rb <= 31) cost = 5 + c * rb;
      else if (k > 14) wide = true;
      bits += cost;
    }
    if (wide) bits += count;
    if (bits < bestBits) { bestBits = bits; bestOrder = order; }
  }
  const count = 1 << bestOrder;
  const psize = n >> bestOrder;
  const at = count - 1;
  const params = new Int8Array(count), raw = new Int8Array(count);
  let wide = false;
  for (let p = 0; p < count; p += 1) {
    const c = p === 0 ? psize - predOrder : psize;
    const k = bestParam(sums[at + p]!, c);
    const rb = rawBitsOf(maxs[at + p]!);
    if (5 + c * rb < lastCost && rb <= 31) { params[p] = -1; raw[p] = rb; }
    else { params[p] = k; if (k > 14) wide = true; }
  }
  return { method: wide ? 1 : 0, order: bestOrder, params, raw, bits: Math.ceil(bestBits) };
}
