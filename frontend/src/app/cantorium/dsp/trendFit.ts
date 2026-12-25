/**
 * 2026-12-25 — A NOTE'S CURVE WITH ITS VIBRATO FITTED OUT (read by `decompose.ts` for the out-transition and the drift, and by
 * `suggest/body.ts` for the body of a note). A 3 Hz low-pass keeps a part of a wide vibrato, and at a note's end its mirrored
 * padding turns the vibrato's last half cycle into a step; here the curve is fitted at once by weighted least squares:
 *
 *   cents(t) = trend(t) + a(t)·cos θ(t) + b(t)·sin θ(t)
 *
 * The trend is a linear spline (knots every 50 ms, its second differences penalised); a and b are linear splines too. A first fit
 * has a free phasor (θ = ωt, ω from the rate guess; knots every 150 ms, so its band stays away from the trend's). It counts as a
 * vibrato when the caller already knows one or when it lowers the squared residual fivefold; then the second fit locks θ to the
 * rate and phase the first fit's knots show, lets the in-phase amplitude follow a fade-in, keeps the quadrature small and lets the
 * amplitude change only linearly over the last knots — so a fall at the release stays in the trend. Without a vibrato the phasor is
 * held at 0. The second fit also weighs down frames far from the first (Huber), so a tracking error does not bend the trend.
 * Pure — no DOM; runs in the analysis worker and in Node.
 */

/** The trend's knot spacing (s) and the penalty on its second differences (per knot, against squared cents per frame). */
const TREND_S = 0.05;
const PEN_TREND = 1;

interface PhasorShape {
  readonly knotS: number;
  readonly penA: number;
  readonly ridgeA: number;
  readonly penB: number;
  readonly ridgeB: number;
  readonly endPen?: number;
}

interface Phasor extends PhasorShape {
  /** Radians per frame and the phase at frame 0 of the take. */
  readonly w: number;
  readonly psi: number;
}

/** The phasor of the first fit: free phase, knots every 150 ms (its band stays 2–9 Hz, away from the trend's). */
const FREE: PhasorShape = { knotS: 0.15, penA: 3, ridgeA: 0.3, penB: 3, ridgeB: 0.3 };
/** No vibrato: the phasor held at 0. */
const NONE: PhasorShape = { knotS: 0.15, penA: 0, ridgeA: 1e6, penB: 0, ridgeB: 1e6 };
/**
 * The phasor of the second fit: locked to the first fit's rate and phase; the in-phase amplitude follows a fade-in (knots every
 * 100 ms), the quadrature only corrects the phase a little, and over the last knots the amplitude may change only linearly — a fall
 * at the release is not a vibrato that suddenly grows.
 */
const LOCKED: PhasorShape = { knotS: 0.1, penA: 1, ridgeA: 0.1, penB: 3, ridgeB: 10, endPen: 100 };
/** How much the first fit's phasor must lower the squared residual (×) to count as a vibrato when the caller knows none. */
const VIB_GAIN = 5;

/** Solve the symmetric positive definite system M·x = y (dense, overwritten). */
function cholSolve(M: Float64Array, y: Float64Array, n: number): Float64Array | null {
  for (let j = 0; j < n; j += 1) {
    let d = M[j * n + j]!;
    for (let k = 0; k < j; k += 1) d -= M[j * n + k]! * M[j * n + k]!;
    if (!(d > 1e-12)) return null;
    d = Math.sqrt(d);
    M[j * n + j] = d;
    for (let i = j + 1; i < n; i += 1) {
      let s = M[i * n + j]!;
      for (let k = 0; k < j; k += 1) s -= M[i * n + k]! * M[j * n + k]!;
      M[i * n + j] = s / d;
    }
  }
  const z = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let s = y[i]!;
    for (let k = 0; k < i; k += 1) s -= M[i * n + k]! * z[k]!;
    z[i] = s / M[i * n + i]!;
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = z[i]!;
    for (let k = i + 1; k < n; k += 1) s -= M[k * n + i]! * z[k]!;
    z[i] = s / M[i * n + i]!;
  }
  return z;
}

interface Fit {
  readonly trend: Float64Array;
  readonly resid: Float64Array;
  /** The curve without the phasor (trend + residual). */
  readonly clean: Float64Array;
  /** Phasor knots: cos and sin coefficients, knot spacing in frames. */
  readonly ca: Float64Array;
  readonly cb: Float64Array;
  readonly fv: number;
}

/** One weighted fit of `x[0..n)`; `f0` is the absolute frame of x[0] (the phasor's phase runs on take time). */
function fitOnce(x: Float64Array, weight: Float64Array | null, f0: number, hop: number, ph: Phasor): Fit | null {
  const n = x.length;
  const ft = Math.max(2, Math.round(TREND_S / hop)), fv = Math.max(4, Math.round(ph.knotS / hop));
  const kt = Math.ceil((n - 1) / ft) + 1, kv = Math.ceil((n - 1) / fv) + 1;
  const u = kt + 2 * kv;
  const M = new Float64Array(u * u), y = new Float64Array(u);
  const idx = new Int32Array(6), val = new Float64Array(6);
  const basis = (i: number): void => {
    const pt = i / ft, jt = Math.min(kt - 2, Math.floor(pt)), ut = pt - jt;
    const pv = i / fv, jv = Math.min(kv - 2, Math.floor(pv)), uv = pv - jv;
    const c = Math.cos(ph.w * (f0 + i) - ph.psi), s = Math.sin(ph.w * (f0 + i) - ph.psi);
    idx[0] = jt; idx[1] = jt + 1; idx[2] = kt + jv; idx[3] = kt + jv + 1; idx[4] = kt + kv + jv; idx[5] = kt + kv + jv + 1;
    val[0] = 1 - ut; val[1] = ut; val[2] = (1 - uv) * c; val[3] = uv * c; val[4] = (1 - uv) * s; val[5] = uv * s;
  };
  for (let i = 0; i < n; i += 1) {
    const g = weight === null ? 1 : weight[i]!;
    if (g <= 0) continue;
    basis(i);
    for (let p = 0; p < 6; p += 1) {
      const vp = val[p]! * g;
      y[idx[p]!] = y[idx[p]!]! + vp * x[i]!;
      for (let q = 0; q < 6; q += 1) M[idx[p]! * u + idx[q]!] = M[idx[p]! * u + idx[q]!]! + vp * val[q]!;
    }
  }
  /* Penalties: second differences of the trend, first differences of the phasor, a small ridge on the phasor. */
  const add = (r: number, c: number, v: number) => { M[r * u + c] = M[r * u + c]! + v; };
  for (let k = 0; k + 2 < kt; k += 1) {
    const d = [k, k + 1, k + 2], cf = [1, -2, 1];
    for (let p = 0; p < 3; p += 1) for (let q = 0; q < 3; q += 1) add(d[p]!, d[q]!, PEN_TREND * cf[p]! * cf[q]!);
  }
  for (let k = 0; k < kt; k += 1) add(k, k, 1e-6);
  for (const [off, pen, ridge] of [[kt, ph.penA, ph.ridgeA], [kt + kv, ph.penB, ph.ridgeB]] as const) {
    for (let k = 0; k + 1 < kv; k += 1) {
      add(off + k, off + k, pen); add(off + k + 1, off + k + 1, pen);
      add(off + k, off + k + 1, -pen); add(off + k + 1, off + k, -pen);
    }
    for (let k = 0; k < kv; k += 1) add(off + k, off + k, ridge);
    /* Over the last 0.2 s, once the vibrato has had 0.3 s to settle. */
    const endPen = (n - 1) * hop >= 0.5 ? ph.endPen ?? 0 : 0;
    for (let k = Math.max(0, kv - 3); k + 2 < kv; k += 1) {
      const d = [off + k, off + k + 1, off + k + 2], cf = [1, -2, 1];
      for (let p = 0; p < 3; p += 1) for (let q = 0; q < 3; q += 1) add(d[p]!, d[q]!, endPen * cf[p]! * cf[q]!);
    }
  }
  const z = cholSolve(M, y, u);
  if (z === null) return null;
  const trend = new Float64Array(n), resid = new Float64Array(n), clean = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    basis(i);
    let t = 0, all = 0;
    for (let p = 0; p < 6; p += 1) { const v = z[idx[p]!]! * val[p]!; all += v; if (p < 2) t += v; }
    trend[i] = t;
    resid[i] = x[i]! - all;
    clean[i] = x[i]! - (all - t);
  }
  return { trend, resid, clean, ca: z.slice(kt, kt + kv), cb: z.slice(kt + kv, kt + 2 * kv), fv };
}

/** The phasor's extent (median over its established knots) and the rate its rotation says. */
function phasorOf(fit: Fit, hop: number, rate: number): { rate: number; extent: number; knots: number; phase: number; slope: number } {
  const amp = Array.from(fit.ca, (a, k) => Math.hypot(a, fit.cb[k]!));
  const top = Math.max(0, ...amp);
  const held = amp.map((r, k) => ({ r, k })).filter((p) => p.r >= 0.5 * top && top > 0);
  const sorted = held.map((p) => p.r).sort((x, y) => x - y);
  const extent = sorted.length === 0 ? 0 : sorted[Math.floor(sorted.length / 2)]!;
  if (held.length < 2) return { rate, extent, knots: held.length, phase: 0, slope: 0 };
  /* Unwrapped phase over the held knots; its slope (rad/s) is ω − ω_true. */
  let prev = Math.atan2(fit.cb[held[0]!.k]!, fit.ca[held[0]!.k]!), acc = prev;
  const ts: number[] = [], ph: number[] = [];
  for (const { k } of held) {
    const p = Math.atan2(fit.cb[k]!, fit.ca[k]!);
    let d = p - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    acc += d; prev = p;
    ts.push(k * fit.fv * hop); ph.push(acc);
  }
  const mt = ts.reduce((s, v) => s + v, 0) / ts.length, mp = ph.reduce((s, v) => s + v, 0) / ph.length;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < ts.length; i += 1) { sxy += (ts[i]! - mt) * (ph[i]! - mp); sxx += (ts[i]! - mt) ** 2; }
  const slope = sxx > 0 ? sxy / sxx : 0;
  /* The phase at the segment's start: amplitude-weighted circular mean of each knot's phase taken back along the slope. */
  let cs = 0, sn = 0;
  held.forEach((p, i) => { const v = ph[i]! - slope * ts[i]!; cs += p.r * Math.cos(v); sn += p.r * Math.sin(v); });
  return { rate: rate - slope / (2 * Math.PI), extent, knots: held.length, phase: Math.atan2(sn, cs), slope };
}

const isVibrato = (p: { rate: number; extent: number; knots: number }): boolean => p.knots >= 2 && p.extent >= 8 && p.rate >= 3.5 && p.rate <= 9.5;

/** A curve with its vibrato fitted out. */
interface TrendFit {
  /** The slow line (linear spline, knots every 50 ms), cents per frame of the input. */
  readonly trend: Float64Array;
  /** The input without the fitted vibrato (trend + residual). */
  readonly clean: Float64Array;
  /** The vibrato counted: the caller knew one or the free phasor lowered the squared residual fivefold. */
  readonly sure: boolean;
  /** Rate (Hz) and extent (cents, half of peak-to-peak) of the fitted vibrato. */
  readonly vibrato: { readonly rate: number; readonly extent: number } | null;
}

/**
 * Fit `x` (cents per frame; `f0` = take frame of x[0]) as trend + vibrato (see the header). `rateGuess` starts the phasor (clamped to
 * 4–8 Hz), `known` says a vibrato is already known to be there. `null` when the system cannot be solved.
 */
export function fitTrend(x: Float64Array, f0: number, hop: number, rateGuess: number, known: boolean): TrendFit | null {
  const r0 = Math.min(8, Math.max(4, rateGuess));
  const w0 = 2 * Math.PI * r0 * hop;
  const flat = fitOnce(x, null, f0, hop, { w: w0, psi: 0, ...NONE });
  const free = fitOnce(x, null, f0, hop, { w: w0, psi: 0, ...FREE });
  if (flat === null || free === null) return null;
  const rss = (f: Fit) => f.resid.reduce((q, v) => q + v * v, 0);
  const gain = rss(flat) / Math.max(1e-9, rss(free));
  const sure = known || gain >= VIB_GAIN;
  const first = sure ? free : flat;
  const ph0 = phasorOf(first, hop, r0);
  /* With a vibrato, the second fit locks the phasor to it: phase(t) = w1·frame − psi1 (from the first fit's knot phases). */
  const locked = sure && isVibrato(ph0);
  const w1 = locked ? w0 - ph0.slope * hop : w0;
  const second: Phasor = locked ? { w: w1, psi: ph0.phase - ph0.slope * hop * f0, ...LOCKED } : { w: w0, psi: 0, ...NONE };
  /* Huber weights from the first fit's residuals. */
  const abs = Array.from(first.resid, (v) => Math.abs(v)).sort((p, q) => p - q);
  const k = Math.max(4, 2.5 * 1.4826 * (abs[Math.floor(abs.length / 2)] ?? 0));
  const weight = Float64Array.from(first.resid, (v) => (Math.abs(v) <= k ? 1 : k / Math.abs(v)));
  const fit = fitOnce(x, weight, f0, hop, second) ?? first;
  const ph = phasorOf(fit, hop, w1 / (2 * Math.PI * hop));
  return { trend: fit.trend, clean: fit.clean, sure, vibrato: isVibrato(ph) ? { rate: ph.rate, extent: ph.extent } : null };
}
