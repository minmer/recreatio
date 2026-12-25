/**
 * 2026-12-25 — THE DELAY SEND (documentation/CANTORIUM.md §6.1, item 10): a tempo-free echo in milliseconds with feedback, and a
 * high-pass and a low-pass (one pole each) inside the loop, so every repeat is thinner and darker than the one before, as tape
 * and analog echoes are. Returns the wet signal only (mono, returned to the centre of the bus). Pure.
 */

export interface DelayOptions {
  readonly ms: number;
  /** 0..0.95: the level of each repeat against the one before (before the filters). */
  readonly feedback: number;
  readonly highpassHz: number;
  readonly lowpassHz: number;
}

/** How long the echoes take to fall 60 dB, seconds (for the bus's tail). */
export function delayTail(o: DelayOptions): number {
  const fb = Math.max(0, Math.min(0.95, o.feedback));
  const repeats = fb <= 0.001 ? 1 : Math.min(60, Math.ceil(60 / (-20 * Math.log10(fb))));
  return (repeats * o.ms) / 1000;
}

/**
 * The echoes of `x`, `length` samples long (≥ x.length, so the last echoes ring out): out[n] = F(w[n − D]),
 * w[n] = x[n] + feedback·out[n], F = high-pass then low-pass.
 */
export function delayLine(x: Float32Array, sr: number, o: DelayOptions, length = x.length): Float32Array {
  const out = new Float32Array(length);
  const D = Math.max(1, Math.round((o.ms * sr) / 1000));
  const fb = Math.max(0, Math.min(0.95, o.feedback));
  const ah = Math.exp((-2 * Math.PI * Math.max(1, o.highpassHz)) / sr);
  const al = Math.exp((-2 * Math.PI * Math.min(o.lowpassHz, sr * 0.45)) / sr);
  /* The loop's buffer of w, D long. */
  const ring = new Float64Array(D);
  let hpX = 0, hpY = 0, lpY = 0;
  for (let n = 0; n < length; n += 1) {
    const idx = n % D;
    const delayed = ring[idx]!;
    /* One-pole high-pass: y = a·(y + x − x[−1]). */
    hpY = ah * (hpY + delayed - hpX);
    hpX = delayed;
    lpY = (1 - al) * hpY + al * lpY;
    if (lpY < 1e-25 && lpY > -1e-25) lpY = 0;
    if (hpY < 1e-25 && hpY > -1e-25) hpY = 0;
    out[n] = lpY;
    ring[idx] = (n < x.length ? x[n]! : 0) + fb * lpY;
  }
  return out;
}
