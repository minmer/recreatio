/**
 * 2026-12-25 — VOCAL PERCUSSION TOOLS (documentation/CANTORIUM.md §6.2): pitch is never touched on a VP track; these shape it.
 *
 *   transient shaper  four envelope followers on |x|: a fast and a slow attack (their difference in dB is the attack phase),
 *                     a short and a long release (their difference is the decay). The gain is `attack` × half the first plus
 *                     `sustain` × half the second, at most ±12 dB — level-independent, so soft and hard hits change alike;
 *   kick enhancement  a low sine thump on every kick hit: it starts at 2.5 × `hz` and falls to `hz` within ~30 ms (the pitch
 *                     drop of a drum skin), rises in 1.5 ms and dies with 140 ms; its peak is `db` relative to the hit's own peak.
 *                     The hits come from the analysis (`dsp/vpHits.ts`); without them a small detector finds kicks as bursts
 *                     below 150 Hz that jump 10 dB and carry a third of the energy (snares and hats never do).
 *
 * Grid timing correction of the hits is an edit list matter (the renderer moves them), not part of the chain. Pure, in place.
 */

import type { VpHit } from '../vpHits';
import { lowpassSections, poleOf, runSections } from './filters';

const BLOCK = 16;

/** Shape the transients of `x` in place; `attack` and `sustain` −1..1. Returns the largest boost and cut (dB). */
export function shapeTransients(x: Float32Array, sr: number, attack: number, sustain: number): { readonly boostDb: number; readonly cutDb: number } {
  const n = x.length;
  if (n === 0 || (attack === 0 && sustain === 0)) return { boostDb: 0, cutDb: 0 };
  const fa = 1 - poleOf(0.3, sr), sa = 1 - poleOf(15, sr);
  const rFast = 1 - poleOf(40, sr), rShort = 1 - poleOf(25, sr), rLong = 1 - poleOf(250, sr);
  let eFast = 0, eSlow = 0, eShort = 0, eLong = 0;
  const blocks = Math.ceil(n / BLOCK);
  const gains = new Float32Array(blocks + 1);
  let boost = 0, cut = 0;
  for (let b = 0; b < blocks; b += 1) {
    const end = Math.min(n, (b + 1) * BLOCK);
    for (let i = b * BLOCK; i < end; i += 1) {
      const a = Math.abs(x[i]!);
      eFast += (a - eFast) * (a > eFast ? fa : rFast);
      eSlow += (a - eSlow) * (a > eSlow ? sa : rFast);
      eShort += (a - eShort) * (a > eShort ? fa : rShort);
      eLong += (a - eLong) * (a > eLong ? fa : rLong);
    }
    const dA = Math.max(0, 20 * Math.log10((eFast + 1e-9) / (eSlow + 1e-9)));
    const dS = Math.max(0, 20 * Math.log10((eLong + 1e-9) / (eShort + 1e-9)));
    const g = Math.max(-12, Math.min(12, 0.5 * (attack * dA + sustain * dS)));
    if (g > boost) boost = g;
    if (-g > cut) cut = -g;
    gains[b + 1] = 10 ** (g / 20);
  }
  gains[0] = gains[1]!;
  for (let b = 0, i = 0; i < n; b += 1) {
    const g0 = gains[b]!, d = (gains[b + 1]! - g0) / BLOCK;
    const end = Math.min(n, i + BLOCK);
    let g = g0;
    for (; i < end; i += 1) { g += d; x[i] = x[i]! * g; }
  }
  return { boostDb: boost, cutDb: cut };
}

/** Kicks found in `x` itself: bursts below 150 Hz (2 ms frames) jumping 10 dB over the 20 ms before, 80 ms apart at least. */
function findKicks(x: Float32Array, sr: number): VpHit[] {
  const F = Math.max(8, Math.round(sr * 0.002));
  const frames = Math.floor(x.length / F);
  if (frames < 12) return [];
  const low = runSections(x.subarray(0, frames * F), lowpassSections(150, sr, 4), new Float32Array(frames * F));
  const el = new Float64Array(frames), ef = new Float64Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let sl = 0, sf = 0;
    for (let i = f * F; i < (f + 1) * F; i += 1) { sl += low[i]! * low[i]!; sf += x[i]! * x[i]!; }
    el[f] = sl / F; ef[f] = sf / F;
  }
  const hits: VpHit[] = [];
  const floor = 10 ** (-45 / 10);
  const gap = Math.round(0.08 * sr / F);
  for (let f = 10; f < frames; f += 1) {
    let before = 0;
    for (let g = f - 10; g < f; g += 1) before += el[g]!;
    before /= 10;
    if (el[f]! < floor * 0.1 || el[f]! < 10 * before) continue;
    /* The burst peaks within 10 ms of its start and carries a third of the energy there. */
    let peak = 0, sumL = 0, sumF = 0;
    for (let g = f; g < Math.min(frames, f + 5); g += 1) { if (el[g]! > peak) peak = el[g]!; sumL += el[g]!; sumF += ef[g]!; }
    if (peak < floor || sumL < 0.33 * sumF) continue;
    let p = 0;
    const to = Math.min(x.length, f * F + Math.round(0.03 * sr));
    for (let i = f * F; i < to; i += 1) p = Math.max(p, Math.abs(x[i]!));
    hits.push({ at: (f * F) / sr, end: (f * F) / sr + 0.15, kind: 'kick', strength: 20 * Math.log10(p + 1e-12) });
    f += gap;
  }
  return hits;
}

/**
 * Add a sine thump to every kick in place (`hits` from the analysis; found here when absent). `db` is the thump's peak against the
 * hit's, `hz` its final pitch. Returns how many thumps were added.
 */
export function enhanceKicks(x: Float32Array, sr: number, hits: readonly VpHit[] | undefined, db: number, hz: number): number {
  const kicks = (hits ?? findKicks(x, sr)).filter((h) => h.kind === 'kick');
  const len = Math.round(0.4 * sr);
  const att = 1 / (0.0015 * sr), dec = 1 / (0.14 * sr), drop = 1 / (0.03 * sr);
  for (const h of kicks) {
    const from = Math.round(h.at * sr);
    const amp = 10 ** ((h.strength + db) / 20);
    let phase = 0;
    for (let i = 0; i < len && from + i < x.length; i += 1) {
      if (from + i < 0) continue;
      const f = hz * (1 + 1.5 * Math.exp(-i * drop));
      phase += (2 * Math.PI * f) / sr;
      const env = (1 - Math.exp(-i * att)) * Math.exp(-i * dec);
      x[from + i] = x[from + i]! + amp * env * Math.sin(phase);
    }
  }
  return kicks.length;
}
