/**
 * 2026-12-25 — THE TRUE-PEAK LOOK-AHEAD LIMITER of the mix bus (documentation/CANTORIUM.md §6.1, item 11). Offline, so the
 * look-ahead costs no latency:
 *
 *   1. the gain each sample needs, r[n] = ceiling / peak, where the peak is the largest of the channels' samples and of the
 *      4× oversampled points next to them (`loudness.ts` interpolator; only near samples that could reach the ceiling);
 *   2. the minimum of r over the look-ahead window ahead of each sample, then two box filters of half the window: the gain is
 *      down before the peak arrives and never above r anywhere (each box value is a minimum over a window that holds n);
 *   3. a release: the gain falls at once and rises with a one-pole of `releaseMs`;
 *   4. a check of the result's true peak; points the smoothing let past (rare, < 0.05 dB) are limited again.
 *
 * Signals already below the ceiling come out unchanged, bit for bit. Pure.
 */

import { TRUE_PEAK_BOUND, TRUE_PEAK_REACH, interSamplePeak, truePeak } from './loudness';

export interface LimitOptions {
  readonly lookaheadMs?: number;
  readonly releaseMs?: number;
}

/** Fill r (initialised to 1) with ceiling / peak wherever a sample or a point between samples is above the ceiling. */
function requirement(channels: readonly Float32Array[], n: number, c: number, r: Float32Array): boolean {
  let any = false;
  const flag = c / TRUE_PEAK_BOUND;
  for (const x of channels) {
    let nextFree = 0;
    for (let i = 0; i < x.length; i += 1) {
      const a = Math.abs(x[i]!);
      if (a > c) {
        const need = c / a;
        if (need < r[i]!) r[i] = need;
        any = true;
      }
      if (a <= flag) continue;
      /* Intervals (m, m + 1) whose interpolation reads sample i. */
      const from = Math.max(nextFree, i - TRUE_PEAK_REACH);
      const to = Math.min(n - 2, i + TRUE_PEAK_REACH - 1);
      for (let m = from; m <= to; m += 1) {
        const v = interSamplePeak(x, m);
        if (v > c) {
          const need = c / v;
          if (need < r[m]!) r[m] = need;
          if (need < r[m + 1]!) r[m + 1] = need;
          any = true;
        }
      }
      nextFree = Math.max(nextFree, to + 1);
    }
  }
  return any;
}

/** m[i] = min(r[i .. i + w − 1]) (van Herk / Gil-Werman: three comparisons per sample); r beyond the end counts as 1. */
function forwardMin(r: Float32Array, w: number, out: Float32Array): void {
  const n = r.length;
  const pre = new Float32Array(n + w);
  const suf = new Float32Array(n + w);
  const at = (i: number): number => (i < n ? r[i]! : 1);
  for (let b = 0; b < n + w; b += w) {
    const end = Math.min(n + w, b + w);
    let m = 1;
    for (let i = b; i < end; i += 1) { const v = at(i); if (v < m) m = v; pre[i] = m; }
    m = 1;
    for (let i = end - 1; i >= b; i -= 1) { const v = at(i); if (v < m) m = v; suf[i] = m; }
  }
  for (let i = 0; i < n; i += 1) {
    const a = suf[i]!, b = pre[i + w - 1]!;
    out[i] = a < b ? a : b;
  }
}

/** A causal moving average of length `len` (the first values average over what exists, padded with 1). */
function boxAverage(x: Float32Array, len: number, out: Float32Array): void {
  let acc = len; // len × 1 before the start
  for (let i = 0; i < x.length; i += 1) {
    acc += x[i]! - (i - len >= 0 ? x[i - len]! : 1);
    out[i] = acc / len;
  }
}

/**
 * Limit the channels in place so that their true peak stays at or below `ceilingDb` dBTP. Returns the largest gain reduction
 * (dB, ≥ 0) and how many passes it needed.
 */
export function limit(channels: readonly Float32Array[], sr: number, ceilingDb: number, options: LimitOptions = {}): { readonly reductionDb: number; readonly passes: number } {
  const n = channels.reduce((m, c) => Math.max(m, c.length), 0);
  if (n === 0) return { reductionDb: 0, passes: 0 };
  const target = 10 ** (ceilingDb / 20);
  const w = Math.max(4, 2 * Math.round(((options.lookaheadMs ?? 1.5) * sr) / 2000));
  const rel = Math.exp(-1000 / ((options.releaseMs ?? 80) * sr));
  let worst = 1;
  let passes = 0;
  const r = new Float32Array(n);
  const m = new Float32Array(n);
  /* A small margin: the smoothing makes the gain vary within the interpolator's reach. */
  for (let pass = 0; pass < 4; pass += 1) {
    const c = target * 10 ** (-(0.02 + 0.03 * pass) / 20);
    r.fill(1);
    if (!requirement(channels, n, c, r)) break;
    passes += 1;
    forwardMin(r, w, m);
    boxAverage(m, w / 2, r);
    boxAverage(r, w / 2, m);
    let g = 1;
    for (let i = 0; i < n; i += 1) {
      const want = m[i]!;
      g = want < g ? want : want - (want - g) * rel;
      m[i] = g;
      if (g < worst) worst = g;
    }
    for (const x of channels) for (let i = 0; i < x.length; i += 1) x[i] = x[i]! * m[i]!;
    if (truePeak(channels) <= target) break;
  }
  return { reductionDb: -20 * Math.log10(worst), passes };
}
