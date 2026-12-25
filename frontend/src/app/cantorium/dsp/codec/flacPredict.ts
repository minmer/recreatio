/**
 * 2026-12-25 — THE FLAC ENCODER'S ANALYSIS (RFC 9639 §9.2): for one channel of one block it finds the cheapest subframe —
 * CONSTANT, VERBATIM, FIXED (orders 0–4) or LPC (orders up to 12: a Tukey(0.5)-windowed autocorrelation, Levinson–Durbin,
 * coefficients quantised with error feedback) — together with its residual partitioning (Rice or Rice2 parameters per
 * partition, escape codes where raw bits are smaller). Costs are exact in bits, so VERBATIM is a true upper bound.
 * Written from the RFC and the published descriptions of linear prediction (Makhoul 1975); pure.
 */

/** The Rice coding of one residual: method (0: 4-bit parameters, 1: 5-bit), partition order, per partition the parameter or −1 for escape. */
export interface RicePlan {
  readonly method: 0 | 1;
  readonly order: number;
  readonly params: Int8Array;
  /** Raw bits per residual of escaped partitions (0..31), else 0. */
  readonly raw: Int8Array;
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
      const r = new Float64Array(maxOrder + 1);
      for (let lag = 0; lag <= maxOrder; lag += 1) {
        let acc = 0;
        for (let i = lag; i < n; i += 1) acc += y[i]! * y[i - lag]!;
        r[lag] = acc;
      }
      if (r[0]! > 0) {
        r[0] = r[0]! * (1 + 1e-9);
        const sets = levinson(r, maxOrder);
        let estOrder = 0, estBits = Infinity;
        for (let o = 1; o <= sets.length; o += 1) {
          const err = Math.max(sets[o - 1]!.err, 1e-9) / n;
          const est = (n - o) * Math.max(0, 0.5 * Math.log2(err) + 1.2) + o * (precision + b);
          if (est < estBits) { estBits = est; estOrder = o; }
        }
        const tryOrders = estOrder === sets.length ? [estOrder] : [estOrder, sets.length];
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
  for (let i = order; i < n; i += 1) {
    let r: number;
    switch (order) {
      case 0: r = s[i]!; break;
      case 1: r = s[i]! - s[i - 1]!; break;
      case 2: r = s[i]! - 2 * s[i - 1]! + s[i - 2]!; break;
      case 3: r = s[i]! - 3 * s[i - 1]! + 3 * s[i - 2]! - s[i - 3]!; break;
      default: r = s[i]! - 4 * s[i - 1]! + 6 * s[i - 2]! - 4 * s[i - 3]! + s[i - 4]!;
    }
    if (r >= 2147483648 || r < -2147483648) return null;
    out[i] = fold1(r);
  }
  return ricePlan(out, n, order);
}

/** The folded LPC residual into `out[order..n)` and its Rice plan (null when a residual leaves 32 bits). */
function lpcResidual(s: Int32Array, n: number, coefs: Int32Array, shift: number, out: Uint32Array): RicePlan | null {
  const order = coefs.length;
  const inv = 2 ** -shift;
  for (let i = order; i < n; i += 1) {
    let sum = 0;
    for (let j = 0; j < order; j += 1) sum += coefs[j]! * s[i - 1 - j]!;
    const r = s[i]! - Math.floor(sum * inv);
    if (r >= 2147483648 || r < -2147483648) return null;
    out[i] = fold1(r);
  }
  return ricePlan(out, n, order);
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

/** The estimated Rice cost of a partition with folded sum `sum` over `count` values at parameter `k`. */
const riceEstimate = (sum: number, count: number, k: number): number =>
  count * (k + 1) + (k === 0 ? sum : Math.max(0, (sum - count * (2 ** k - 1) * 0.5) / 2 ** k));

/**
 * The partitioning with the smallest estimated cost, then its exact cost in one pass. The first partition of a subframe holds
 * `(n >> order) − predictorOrder` residuals; the others `n >> order`.
 */
function ricePlan(u: Uint32Array, n: number, predOrder: number): RicePlan {
  let maxP = 0;
  while (maxP < MAX_PARTITION && (n & ((1 << (maxP + 1)) - 1)) === 0 && n >> (maxP + 1) > predOrder) maxP += 1;
  const parts = 1 << maxP;
  const size = n >> maxP;
  let sums = new Float64Array(parts);
  let maxs = new Float64Array(parts);
  for (let p = 0; p < parts; p += 1) {
    let s = 0, m = 0;
    const from = p === 0 ? predOrder : p * size;
    const to = (p + 1) * size;
    for (let i = from; i < to; i += 1) { const v = u[i]!; s += v; if (v > m) m = v; }
    sums[p] = s;
    maxs[p] = m;
  }
  let bestOrder = 0, bestBits = Infinity;
  let bestParams: Int8Array = new Int8Array(1), bestRaw: Int8Array = new Int8Array(1), bestMethod: 0 | 1 = 0;
  for (let order = maxP; order >= 0; order -= 1) {
    const count = 1 << order;
    const psize = n >> order;
    const params = new Int8Array(count), raw = new Int8Array(count);
    let bits = 6, wide = false;
    for (let p = 0; p < count; p += 1) {
      const c = p === 0 ? psize - predOrder : psize;
      const sum = sums[p]!;
      let k = c > 0 && sum > c ? Math.max(0, Math.min(30, Math.floor(Math.log2((sum / c) * 0.69 + 1)))) : 0;
      let cost = riceEstimate(sum, c, k);
      for (const kk of [k - 1, k + 1]) {
        if (kk < 0 || kk > 30) continue;
        const ck = riceEstimate(sum, c, kk);
        if (ck < cost) { cost = ck; k = kk; }
      }
      const rb = rawBitsOf(maxs[p]!);
      const escCost = 5 + c * rb;
      if (escCost < cost && rb <= 31) { params[p] = -1; raw[p] = rb; cost = escCost; }
      else { params[p] = k; if (k > 14) wide = true; }
      bits += cost;
    }
    bits += count * 4;
    if (wide) bits += count;
    if (bits < bestBits) { bestBits = bits; bestOrder = order; bestParams = params; bestRaw = raw; bestMethod = wide ? 1 : 0; }
    if (order > 0) {
      const ns = new Float64Array(count >> 1), nm = new Float64Array(count >> 1);
      for (let p = 0; p < count >> 1; p += 1) { ns[p] = sums[2 * p]! + sums[2 * p + 1]!; nm[p] = Math.max(maxs[2 * p]!, maxs[2 * p + 1]!); }
      sums = ns;
      maxs = nm;
    }
  }
  /* The exact cost of the chosen plan. */
  const count = 1 << bestOrder;
  const psize = n >> bestOrder;
  const paramBits = bestMethod === 1 ? 5 : 4;
  let bits = 2 + 4;
  for (let p = 0; p < count; p += 1) {
    const from = p === 0 ? predOrder : p * psize;
    const to = (p + 1) * psize;
    const k = bestParams[p]!;
    bits += paramBits;
    if (k < 0) { bits += 5 + (to - from) * bestRaw[p]!; continue; }
    let q = 0;
    if (k === 0) for (let i = from; i < to; i += 1) q += u[i]!;
    else { const div = 2 ** k; for (let i = from; i < to; i += 1) q += Math.floor(u[i]! / div); }
    bits += q + (to - from) * (k + 1);
  }
  return { method: bestMethod, order: bestOrder, params: bestParams, raw: bestRaw, bits };
}
