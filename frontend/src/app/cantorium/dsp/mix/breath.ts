/**
 * 2026-12-25 — BREATHS LOWERED, NEVER REMOVED (documentation/CANTORIUM.md §0.4 and §6.1, item 4): each breath the analysis found
 * (`TrackContext.breaths`, or the BREATH frames of the take's features) is turned down by a fixed amount with 20 ms ramps that
 * lie inside the breath, so the consonant before and the vowel after are not touched at all. Pure, in place.
 */

import type { Features } from '../types';
import { BREATH } from '../types';

/** The breaths of a take from its frame classes: runs of BREATH frames of at least 60 ms, gaps under 20 ms bridged. */
export function breathsOf(features: Features): [number, number][] {
  const out: [number, number][] = [];
  const cls = features.cls, hop = features.hop;
  let start = -1, lastOn = -1;
  const bridge = Math.round(0.02 / hop);
  for (let f = 0; f <= cls.length; f += 1) {
    const on = f < cls.length && cls[f] === BREATH;
    if (on) {
      if (start < 0) start = f;
      else if (f - lastOn > bridge + 1) {
        if ((lastOn + 1 - start) * hop >= 0.06) out.push([start * hop, (lastOn + 1) * hop]);
        start = f;
      }
      lastOn = f;
    } else if (start >= 0 && (f === cls.length || f - lastOn > bridge)) {
      if ((lastOn + 1 - start) * hop >= 0.06) out.push([start * hop, (lastOn + 1) * hop]);
      start = -1;
    }
  }
  return out;
}

/**
 * Lower every breath of `x` by |`db`| dB (the sign is ignored: a breath is only ever lowered), with `rampMs` ramps inside the
 * breath (shorter breaths: half their length each). Returns how many breaths were lowered.
 */
export function lowerBreaths(x: Float32Array, sr: number, breaths: readonly (readonly [number, number])[], db: number, rampMs = 20): number {
  const g = 10 ** (-Math.min(40, Math.abs(db)) / 20);
  if (g === 1) return 0;
  let count = 0;
  for (const [a, b] of breaths) {
    const from = Math.max(0, Math.round(a * sr));
    const to = Math.min(x.length, Math.round(b * sr));
    if (to - from < 2) continue;
    const ramp = Math.max(1, Math.min(Math.round((rampMs * sr) / 1000), Math.floor((to - from) / 2)));
    for (let i = from; i < to; i += 1) {
      const k = Math.min(i - from, to - 1 - i);
      /* Raised-cosine ramp from 1 to g over `ramp` samples at both ends. */
      const t = k >= ramp ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * k) / ramp);
      x[i] = x[i]! * (1 + (g - 1) * t);
    }
    count += 1;
  }
  return count;
}
