/**
 * 2026-12-25 — PHRASES OF A VOICE (documentation/CANTORIUM.md "Suggestions", "Takes and comping"): runs of notes between rests. From the
 * score, a rest of at least `minRest` seconds between two target notes ends a phrase (the timed notes carry no breath marks); in free
 * mode, a gap of at least `minGap` between sung notes. Also the order of dynamics marks, so a louder note under a louder mark is
 * explained. Pure.
 */

import type { SungNote, TargetNote } from '../types';

/** The rest (s) between two notes that ends a phrase — the same as the measures of agent "align" (§3.1). */
export const PHRASE_REST = 0.25;

/** Target notes grouped into phrases: positions in `targets` (sorted by start), one array per phrase. */
export function targetPhrases(targets: readonly TargetNote[], minRest = PHRASE_REST): number[][] {
  const order = targets.map((_, i) => i).sort((a, b) => targets[a]!.start - targets[b]!.start);
  const out: number[][] = [];
  let cur: number[] = [];
  let lastEnd = -Infinity;
  for (const i of order) {
    const n = targets[i]!;
    if (cur.length > 0 && n.start - lastEnd >= minRest) { out.push(cur); cur = []; }
    cur.push(i);
    lastEnd = Math.max(lastEnd, n.end);
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/** Sung notes grouped into phrases by the gaps between them: positions in `notes`, one array per phrase. */
export function notePhrases(notes: readonly SungNote[], minGap = PHRASE_REST): number[][] {
  const order = notes.map((_, i) => i).sort((a, b) => notes[a]!.start - notes[b]!.start);
  const out: number[][] = [];
  let cur: number[] = [];
  let lastEnd = -Infinity;
  for (const i of order) {
    const n = notes[i]!;
    if (cur.length > 0 && n.pre - lastEnd >= minGap) { out.push(cur); cur = []; }
    cur.push(i);
    lastEnd = Math.max(lastEnd, n.end);
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

const DYNAMICS = ['pppp', 'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'ffff'];

/** A dynamics mark as a number (p = 3, mf = 5, f = 6 …); accents like sfz count as f; `null` when unknown or absent. */
export function dynamicRank(mark: string | undefined): number | null {
  if (mark === undefined) return null;
  const m = mark.trim().toLowerCase();
  const i = DYNAMICS.indexOf(m);
  if (i >= 0) return i;
  if (/^(sf|sfz|sffz|fz|rf|rfz|sfp)$/.test(m)) return 6;
  if (m === 'fp') return 6;
  return null;
}

/** The most common rank among some marks (ties: the lower), `null` if none is known. */
export function prevailingRank(marks: readonly (string | undefined)[]): number | null {
  const count = new Map<number, number>();
  for (const m of marks) {
    const r = dynamicRank(m);
    if (r !== null) count.set(r, (count.get(r) ?? 0) + 1);
  }
  let best: number | null = null, bestN = 0;
  for (const [r, n] of count) if (n > bestN || (n === bestN && best !== null && r < best)) { best = r; bestN = n; }
  return best;
}
