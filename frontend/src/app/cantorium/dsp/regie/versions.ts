/**
 * 2026-12-26 — TWO VERSIONS AS SOUND (documentation/CANTORIUM.md "Control room"): a stretch of the voice put together from segments of
 * takes with the comp's equal-power crossfades, and two such stretches brought to the same loudness (BS.1770; the louder one is
 * turned down), so that neither wins by being louder. Both begin at the same session time, so switching keeps the place. Pure.
 */

import { integratedLufs } from '../mix/loudness';
import type { CompSegment } from '../../store/model';

export interface TakeSamples {
  readonly audio: Float32Array;
  readonly sr: number;
  /** Session time of the first sample. */
  readonly at: number;
}

const HALF = Math.PI / 2;

/** The voice between `from` and `to` (session s) at rate `sr`; takes at another rate are read in between their samples. */
export function assembled(segments: readonly CompSegment[], samples: (take: string) => TakeSamples | null, from: number, to: number, sr: number): Float32Array {
  const out = new Float32Array(Math.max(0, Math.round((to - from) * sr)));
  segments.forEach((s, i) => {
    const take = samples(s.take);
    if (take === null) return;
    const next = segments[i + 1];
    const fin = i === 0 ? 0 : s.fadeMs / 1000, fout = next === undefined ? 0 : next.fadeMs / 1000;
    const lo = Math.max(from, s.from - fin / 2), hi = Math.min(to, s.to + fout / 2);
    const a = Math.max(0, Math.ceil((lo - from) * sr)), b = Math.min(out.length, Math.ceil((hi - from) * sr));
    for (let k = a; k < b; k += 1) {
      const t = from + k / sr, x = (t - take.at) * take.sr, j = Math.floor(x + 1e-6);
      if (j < 0 || j >= take.audio.length) continue;
      const frac = Math.max(0, x - j);
      const v = frac < 1e-4 ? take.audio[j]! : take.audio[j]! * (1 - frac) + (take.audio[j + 1] ?? 0) * frac;
      let g = 1;
      if (fin > 0 && t < s.from + fin / 2) g *= Math.sin(HALF * Math.max(0, (t - (s.from - fin / 2)) / fin));
      if (fout > 0 && t > s.to - fout / 2) g *= Math.cos(HALF * Math.min(1, (t - (s.to - fout / 2)) / fout));
      out[k]! += v * g;
    }
  });
  return out;
}

const rmsDb = (x: Float32Array): number => { let e = 0; for (const v of x) e += v * v; return 10 * Math.log10(e / Math.max(1, x.length) + 1e-12); };

/** The loudness of a stretch, LUFS; the plain level where it is too short or too quiet for the gated measure. */
export function loudnessOf(x: Float32Array, sr: number): number {
  const l = integratedLufs([x], sr);
  return Number.isFinite(l) && l > -70 ? l : rmsDb(x);
}

/** Both at the loudness of the quieter one. */
export function matched(a: Float32Array, b: Float32Array, sr: number): { readonly a: Float32Array; readonly b: Float32Array; readonly gains: readonly [number, number] } {
  const la = loudnessOf(a, sr), lb = loudnessOf(b, sr), to = Math.min(la, lb);
  const ga = Math.max(-24, to - la), gb = Math.max(-24, to - lb);
  const scaled = (x: Float32Array, db: number): Float32Array => { if (db === 0) return x; const g = 10 ** (db / 20); return x.map((v) => v * g); };
  return { a: scaled(a, ga), b: scaled(b, gb), gains: [ga, gb] };
}

/** One bar before and after a phrase, in s: what is played around it. */
export const around = (from: number, to: number, barS: number, end = Infinity): [number, number] => {
  const m = Math.min(3, Math.max(0.8, barS));
  return [Math.max(0, from - m), Math.min(end, to + m)];
};
