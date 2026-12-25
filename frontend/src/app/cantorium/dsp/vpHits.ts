/**
 * 2026-12-25 — THE HITS OF A VOCAL-PERCUSSION TAKE (documentation/CANTORIUM.md §6.2): where each hit starts, how long its body is,
 * and what it sounds like — for the VP track's timing correction by grid percentage (no pitch correction), the transient shaper
 * and the kick enhancement.
 *
 *   onsets    peaks of `features.onset` (SuperFlux + level rise) picked as Böck et al. do: the maximum within ±30 ms, at least
 *             0.08 above the mean of the 100 ms before and 70 ms after, at least 0.12, the level above the floor, and at least
 *             40 ms after the previous hit;
 *   timing    refined on the samples: a 0.5 ms peak envelope around the frame; the hit's peak within −15…+25 ms; the onset is the first
 *             0.5 ms block on the rising edge above floor + 25 % of (peak − floor), the floor being the envelope's minimum in the
 *             30 ms before the peak;
 *   body      until the envelope (2 ms) falls 20 dB under the peak, or the next hit (at most 400 ms);
 *   kind      from the energy the hit ADDS in its first ~ 40 ms (the spectrum after the onset minus the one before it, so a hat on a
 *             ringing kick is still a hat): kick — ≥ 45 % below 150 Hz; hat — ≥ 60 % above 6 kHz and a body of ≤ 150 ms; snare —
 *             broad noise (≥ 30 % above 1 kHz) with a body (≥ 10 % in 150–300 Hz), or ≥ 60 % above 1 kHz; else other.
 *
 * Pure; runs in workers and in Node.
 */

import { realFft } from './pitch/rfft';
import type { Features, VpKind } from './types';

export interface VpHit {
  /** Onset (s), end of the hit's body (s), what it sounds like, and its strength (peak dBFS). */
  readonly at: number;
  readonly end: number;
  readonly kind: VpKind;
  readonly strength: number;
}

/** Onset frames of `onset` by adaptive peak picking. */
function pickOnsets(f: Features): number[] {
  const o = f.onset, n = o.length, hop = f.hop;
  const fr = (s: number) => Math.max(1, Math.round(s / hop));
  const preMax = fr(0.03), postMax = fr(0.03), preAvg = fr(0.1), postAvg = fr(0.07), gap = fr(0.04);
  const levels = Array.from(f.rmsDb).filter((v) => v > -119).sort((a, b) => a - b);
  const floor = levels.length > 0 ? levels[Math.floor(0.1 * (levels.length - 1))]! : -120;
  const out: number[] = [];
  /* A running sum for the moving average. */
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) cum[i + 1] = cum[i]! + o[i]!;
  let last = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const v = o[i]!;
    if (v < 0.12) continue;
    let isMax = true;
    for (let k = Math.max(0, i - preMax); k <= Math.min(n - 1, i + postMax) && isMax; k += 1) if (o[k]! > v || (o[k] === v && k < i)) isMax = false;
    if (!isMax) continue;
    const a = Math.max(0, i - preAvg), b = Math.min(n, i + postAvg + 1);
    if (v < (cum[b]! - cum[a]!) / (b - a) + 0.08) continue;
    let loud = -120;
    for (let k = i; k <= Math.min(n - 1, i + fr(0.02)); k += 1) loud = Math.max(loud, f.rmsDb[k]!);
    if (loud < floor + 10) continue;
    if (i - last < gap) continue;
    out.push(i);
    last = i;
  }
  return out;
}

/** The hits of a vocal-percussion take: onsets (SuperFlux) and a kick/snare/hat classification from band energies. */
export function detectHits(x: Float32Array, sr: number, features: Features): VpHit[] {
  const frames = pickOnsets(features);
  if (frames.length === 0) return [];
  /* The 0.5 ms peak envelope of the whole take. */
  const eb = Math.max(1, Math.round(0.0005 * sr));
  const blocks = Math.ceil(x.length / eb);
  const env = new Float32Array(blocks);
  for (let b = 0; b < blocks; b += 1) {
    let p = 0;
    for (let s = b * eb, end = Math.min(x.length, s + eb); s < end; s += 1) { const v = Math.abs(x[s]!); if (v > p) p = v; }
    env[b] = p;
  }
  const toBlock = (t: number) => Math.max(0, Math.min(blocks - 1, Math.round((t * sr) / eb)));
  const onsets: { at: number; peak: number; peakAt: number }[] = [];
  for (const i of frames) {
    const t = i * features.hop;
    /* The peak of the hit: the largest envelope in [t − 15 ms, t + 25 ms]. */
    const a = toBlock(t - 0.015), b = toBlock(t + 0.025);
    let pk = a;
    for (let k = a; k <= b; k += 1) if (env[k]! > env[pk]!) pk = k;
    const f0 = Math.max(0, pk - Math.round(0.03 * sr / eb));
    let floor = env[pk]!;
    for (let k = f0; k <= pk; k += 1) floor = Math.min(floor, env[k]!);
    const theta = floor + 0.25 * (env[pk]! - floor);
    let k = pk;
    while (k > f0 && env[k - 1]! >= theta) k -= 1;
    const at = (k * eb) / sr;
    if (onsets.length > 0 && at - onsets[onsets.length - 1]!.at < 0.03) continue;
    onsets.push({ at, peak: env[pk]!, peakAt: pk });
  }
  /* The spectrum before and after each onset: what the hit adds. */
  let n = 4;
  while (n < 0.04 * sr) n <<= 1;
  const fft = realFft(n);
  const half = n >> 1;
  const re = new Float64Array(half + 1), im = new Float64Array(half + 1);
  const pre = new Float64Array(half + 1), post = new Float64Array(half + 1);
  const window = new Float64Array(n);
  const taper = Math.round(0.1 * n);
  for (let i = 0; i < n; i += 1) {
    const r = i < taper ? i / taper : i >= n - taper ? (n - 1 - i) / taper : 1;
    window[i] = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, r));
  }
  const binHz = sr / n;
  const power = (from: number, into: Float64Array) => {
    fft.forward(x, from, n, re, im, window);
    for (let k = 0; k <= half; k += 1) into[k] = re[k]! * re[k]! + im[k]! * im[k]!;
  };
  const hits: VpHit[] = [];
  for (let h = 0; h < onsets.length; h += 1) {
    const o = onsets[h]!;
    const from = Math.round(o.at * sr) - Math.round(0.001 * sr);
    power(from, post);
    power(from - n, pre);
    let low = 0, body = 0, noise = 0, high = 0, total = 0;
    for (let k = 1; k <= half; k += 1) {
      const f = k * binHz;
      const d = Math.max(0, post[k]! - pre[k]!);
      if (f < 20) continue;
      total += d;
      if (f < 150) low += d;
      else if (f < 300) body += d;
      if (f >= 1000) noise += d;
      if (f >= 6000) high += d;
    }
    /* The body: until the 2 ms envelope falls 20 dB under the peak, or the next hit. */
    const next = h + 1 < onsets.length ? onsets[h + 1]!.at : Infinity;
    const limit = Math.min(next, o.at + 0.4, x.length / sr);
    const fall = o.peak * 0.1;
    let end = limit;
    for (let k = o.peakAt; k * eb / sr < limit; k += 4) {
      let m = 0;
      for (let q = k; q < Math.min(blocks, k + 4); q += 1) m = Math.max(m, env[q]!);
      if (m < fall) { end = (k * eb) / sr; break; }
    }
    const share = (v: number) => (total > 0 ? v / total : 0);
    const sl = share(low), sb = share(body), sn = share(noise), sh = share(high);
    const length = Math.max(o.at + 0.005, end) - o.at;
    let kind: VpKind = 'other';
    if (sl >= 0.45) kind = 'kick';
    else if (sh >= 0.6) kind = length <= 0.15 ? 'hat' : 'other';
    else if ((sn >= 0.3 && sb >= 0.1) || sn >= 0.6) kind = 'snare';
    hits.push({ at: o.at, end: Math.max(o.at + 0.005, end), kind, strength: o.peak > 0 ? 20 * Math.log10(o.peak) : -120 });
  }
  return hits;
}
