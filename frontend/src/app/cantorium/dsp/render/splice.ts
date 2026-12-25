/**
 * 2026-12-25 — SPLICING a rendered piece into the untouched take (documentation/CANTORIUM.md §5.3): short crossfades at both ends
 * of the piece. Where the piece and the original agree (they nearly always do: the renderer reproduces the take exactly outside
 * the change, and the fades sit in quiet or unvoiced frames) an equal-gain fade keeps the level; where they differ (uncorrelated
 * material) an equal-power fade does — the shape is blended by the measured correlation of the two over the fade. Also the
 * mismatch at a fade, for the splice gate. Pure.
 */

/** The mismatch of `piece` against `out` over a fade zone: energy of the difference against the original, dB (−∞ = identical). */
export interface FadeMeasure {
  readonly mismatchDb: number;
  /** Mean level of the original over the zone, dBFS. */
  readonly levelDb: number;
}

const db = (power: number): number => (power > 0 ? 10 * Math.log10(power) : -Infinity);

/** Measure a fade zone: output samples [at, at + len) of `out` against `piece` (whose sample 0 is output sample `from`). */
export function measureFade(out: Float32Array, piece: Float32Array, from: number, at: number, len: number): FadeMeasure & { readonly rho: number } {
  let ee = 0, oo = 0, pp = 0, po = 0, n = 0;
  for (let i = Math.max(at, from, 0); i < Math.min(at + len, from + piece.length, out.length); i += 1) {
    const o = out[i]!, p = piece[i - from]!;
    ee += (p - o) * (p - o); oo += o * o; pp += p * p; po += p * o; n += 1;
  }
  const rho = oo > 0 && pp > 0 ? po / Math.sqrt(oo * pp) : 1;
  return { mismatchDb: oo > 0 ? db(ee / oo) : ee > 0 ? 0 : -Infinity, levelDb: n > 0 ? db(oo / n) : -Infinity, rho };
}

/**
 * Write `piece` (output samples [from, from + piece.length)) into `out`, fading in over the first `fadeIn` samples and out over
 * the last `fadeOut`. Returns the measures of the two fades (before blending).
 */
export function spliceInto(out: Float32Array, piece: Float32Array, from: number, fadeIn: number, fadeOut: number): { readonly left: FadeMeasure; readonly right: FadeMeasure } {
  const len = piece.length;
  const left = measureFade(out, piece, from, from, fadeIn);
  const right = measureFade(out, piece, from, from + len - fadeOut, fadeOut);
  const blend = (i: number, t: number, rho: number) => {
    const at = from + i;
    if (at < 0 || at >= out.length) return;
    const r = Math.max(0, Math.min(1, rho));
    const gp = r * t + (1 - r) * Math.sin((Math.PI / 2) * t);
    const go = r * (1 - t) + (1 - r) * Math.cos((Math.PI / 2) * t);
    out[at] = piece[i]! * gp + out[at]! * go;
  };
  for (let i = 0; i < Math.min(fadeIn, len); i += 1) blend(i, (i + 0.5) / fadeIn, left.rho);
  for (let i = fadeIn; i < len - fadeOut; i += 1) {
    const at = from + i;
    if (at >= 0 && at < out.length) out[at] = piece[i]!;
  }
  for (let i = Math.max(fadeIn, len - fadeOut); i < len; i += 1) blend(i, (len - i - 0.5) / fadeOut, right.rho);
  return { left, right };
}
