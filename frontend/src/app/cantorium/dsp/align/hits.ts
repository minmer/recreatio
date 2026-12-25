/**
 * 2026-12-25 — VOCAL PERCUSSION AGAINST ITS SCORE (documentation/CANTORIUM.md §2.2): a VP take's "notes" are its hits
 * (`vpHits.ts`); unpitched score notes are matched to them by time alone. A global offset first (the median difference of each
 * hit to its nearest written note), then a monotonic matching by dynamic programming (a hit to a note, an extra hit, a missing
 * note), then once more with a local offset (running median of the matched differences), so a drifting tempo is followed.
 * Without score percussion every hit is a note of its own (`h<n>`). Pure.
 */

import type { SungNote, TargetNote } from '../types';
import type { VpHit } from '../vpHits';
import { median } from './obs';

const SIGMA = 0.05;
const MATCH_CAP = 4;
const EXTRA = 2;
const MISS = 2;

/** What the matching found: per hit the target (index into `targets`) or −1. */
function matchOnce(hits: readonly VpHit[], on: readonly number[]): Int32Array {
  const H = hits.length, K = on.length;
  const W = K + 1;
  const D = new Float64Array((H + 1) * W).fill(Infinity);
  const B = new Uint8Array((H + 1) * W);
  D[0] = 0;
  for (let i = 0; i <= H; i += 1) {
    for (let k = 0; k <= K; k += 1) {
      if (i === 0 && k === 0) continue;
      let best = Infinity, from = 0;
      if (i > 0 && k > 0) {
        const dt = (hits[i - 1]!.at - on[k - 1]!) / SIGMA;
        const v = D[(i - 1) * W + k - 1]! + Math.min(MATCH_CAP, 0.5 * dt * dt);
        if (v < best) { best = v; from = 1; }
      }
      if (i > 0) { const v = D[(i - 1) * W + k]! + EXTRA; if (v < best) { best = v; from = 2; } }
      if (k > 0) { const v = D[i * W + k - 1]! + MISS; if (v < best) { best = v; from = 3; } }
      D[i * W + k] = best;
      B[i * W + k] = from;
    }
  }
  const of = new Int32Array(H).fill(-1);
  let i = H, k = K;
  while (i > 0 || k > 0) {
    const from = B[i * W + k]!;
    if (from === 1) {
      /* A match costing the cap is no match: the hit is extra and the note missing. */
      const dt = (hits[i - 1]!.at - on[k - 1]!) / SIGMA;
      if (0.5 * dt * dt < MATCH_CAP) of[i - 1] = k - 1;
      i -= 1; k -= 1;
    } else if (from === 2) i -= 1;
    else k -= 1;
  }
  return of;
}

/**
 * The hits as sung notes. `targets` are the unpitched score notes with their index in the voice (`TargetNote.index`), times
 * take-relative; empty: no score percussion. Extra hits come with the id `x` (numbered by the caller in time order).
 */
export function alignHits(hits: readonly VpHit[], targets: readonly TargetNote[]): { readonly notes: SungNote[]; readonly missing: number[] } {
  const sorted = [...hits].sort((a, b) => a.at - b.at);
  if (targets.length === 0) {
    return {
      notes: sorted.map((h, n) => ({ id: `h${n}`, target: null, pre: h.at, start: h.at, end: Math.max(h.end, h.at + 0.005), stable: [h.at, Math.max(h.end, h.at + 0.005)] as const, confidence: 1, hit: h.kind })),
      missing: []
    };
  }
  /* Global offset: the median difference of each hit to its nearest written note within ±0.5 s. */
  const diffs: number[] = [];
  for (const h of sorted) {
    let best = Infinity;
    for (const t of targets) if (Math.abs(h.at - t.start) < Math.abs(best)) best = h.at - t.start;
    if (Math.abs(best) <= 0.5) diffs.push(best);
  }
  const global = diffs.length === 0 ? 0 : median(diffs);
  let on = targets.map((t) => t.start + global);
  let of = matchOnce(sorted, on);
  /* Local offsets from the first matching, a running median over nine matches. */
  const pairs: { k: number; d: number }[] = [];
  for (let i = 0; i < sorted.length; i += 1) if (of[i]! >= 0) pairs.push({ k: of[i]!, d: sorted[i]!.at - targets[of[i]!]!.start });
  if (pairs.length >= 3) {
    const local = targets.map((_, k) => {
      let j = 0;
      while (j + 1 < pairs.length && pairs[j + 1]!.k <= k) j += 1;
      const near = pairs.slice(Math.max(0, j - 4), j + 5).map((p) => p.d);
      return median(near);
    });
    on = targets.map((t, k) => t.start + local[k]!);
    of = matchOnce(sorted, on);
  }
  const used = new Uint8Array(targets.length);
  const notes: SungNote[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const h = sorted[i]!;
    const end = Math.max(h.end, h.at + 0.005);
    const k = of[i]!;
    if (k >= 0) {
      used[k] = 1;
      const t = targets[k]!;
      const dt = (h.at - on[k]!) / 0.06;
      notes.push({ id: `t${t.index}`, target: t.index, pre: h.at, start: h.at, end, stable: [h.at, end], confidence: Math.exp(-0.5 * dt * dt), ...(t.lyric !== undefined ? { syllable: t.lyric } : {}), hit: h.kind });
    } else notes.push({ id: 'x', target: null, pre: h.at, start: h.at, end, stable: [h.at, end], confidence: 0.5, review: true, hit: h.kind });
  }
  const missing: number[] = [];
  for (let k = 0; k < targets.length; k += 1) if (used[k] === 0) missing.push(targets[k]!.index);
  return { notes, missing };
}
