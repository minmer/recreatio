/**
 * 2026-12-25 — SMALL NUMBERS OF THE SUGGESTIONS (documentation/CANTORIUM.md "Suggestions"): median, percentile, clamping and rounding
 * the way reasons show them. Shared by `suggest.ts`, `macros.ts`, `ensemble.ts`, `takes.ts`, `doubles.ts` and `voiceProfile.ts`. Pure.
 */

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

/** Round to a step (0.5 dB, 0.1 ct …); never returns −0. */
export function roundTo(x: number, step: number): number {
  const r = Math.round(x / step) * step;
  const fixed = Number(r.toFixed(6));
  return fixed === 0 ? 0 : fixed;
}

/** The q-quantile (0..1) of finite values, linear between ranks; NaN when there are none. */
export function quantile(values: Iterable<number>, q: number): number {
  const v: number[] = [];
  for (const x of values) if (Number.isFinite(x)) v.push(x);
  if (v.length === 0) return NaN;
  v.sort((a, b) => a - b);
  const pos = clamp(q, 0, 1) * (v.length - 1);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo]! + (v[hi]! - v[lo]!) * (pos - lo);
}

export const median = (values: Iterable<number>): number => quantile(values, 0.5);

/** Mean and standard deviation of finite values (n = how many). */
export function meanStd(values: Iterable<number>): { mean: number; std: number; n: number } {
  let s = 0, s2 = 0, n = 0;
  for (const x of values) if (Number.isFinite(x)) { s += x; s2 += x * x; n += 1; }
  if (n === 0) return { mean: NaN, std: NaN, n: 0 };
  const mean = s / n;
  return { mean, std: Math.sqrt(Math.max(0, s2 / n - mean * mean)), n };
}

/** Power mean of dB values (energy average), dB; −120 for none. */
export function energyMeanDb(db: ArrayLike<number>, from: number, to: number): number {
  let s = 0, c = 0;
  for (let i = Math.max(0, from); i < Math.min(db.length, to); i += 1) {
    const x = db[i]!;
    if (Number.isFinite(x)) { s += 10 ** (x / 10); c += 1; }
  }
  return c > 0 && s > 0 ? 10 * Math.log10(s / c) : -120;
}
