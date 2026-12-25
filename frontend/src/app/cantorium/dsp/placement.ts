/**
 * 2026-12-25 — WHERE A WHOLE TAKE SITS AGAINST THE WRITTEN NOTES (documentation/CANTORIUM.md "Analysis", decision 48). A take placed
 * a little late (or early) as a whole shows the same offset in every note: a latency the device did not report (uncalibrated, the
 * browser's estimate is used — Firefox reports no input latency, and an output through an <audio> element adds its own buffer), or
 * a whole take dragging. Corrected note by note, that would stretch every vowel; it is one move of the take (`TakeDoc.at`).
 *
 *   placementOf      the median vowel onset of the scored notes (confident, not marked for review), its robust spread and whether
 *                    it is sure: at least 6 notes, at least 20 ms off, at least 2/3 of the notes on that side, and the median
 *                    farther from 0 than three of its standard errors (1.2533 · spread / √n);
 *   againstPlacement a note's onset (or end) against the written one with a sure placement taken out — what the timing rules, the
 *                    timing macro, the take scores and the voice profile read, so a take-wide offset is said once, not per note.
 *
 * Pure.
 */

import type { NoteMeasure, SungNote, TakePlacement } from './types';
import { median, roundTo } from './suggest/stats';

const MIN_NOTES = 6;
/** A placement this far off (ms) is worth one move. */
export const PLACEMENT_MIN_MS = 20;
const SAME_SIDE = 2 / 3;
const MIN_CONFIDENCE = 0.5;

/** Where the take sits as a whole; null without scored notes. */
export function placementOf(notes: readonly SungNote[], measures: readonly NoteMeasure[]): TakePlacement | null {
  const byId = new Map(measures.map((m) => [m.id, m]));
  const v: number[] = [];
  for (const n of notes) {
    if (n.target === null || n.review === true || n.confidence < MIN_CONFIDENCE) continue;
    const on = byId.get(n.id)?.onsetMs;
    if (on === null || on === undefined || !Number.isFinite(on)) continue;
    v.push(on);
  }
  if (v.length === 0) return null;
  const lag = median(v);
  const spread = 1.4826 * median(v.map((x) => Math.abs(x - lag)));
  const side = v.filter((x) => Math.sign(x) === Math.sign(lag)).length / v.length;
  const sure = v.length >= MIN_NOTES && Math.abs(lag) >= PLACEMENT_MIN_MS && side >= SAME_SIDE
    && Math.abs(lag) >= (3 * 1.2533 * spread) / Math.sqrt(v.length);
  return { lagMs: roundTo(lag, 0.5), spreadMs: roundTo(spread, 0.5), notes: v.length, sure };
}

/** A note's onset or end offset (ms) with a sure placement taken out; anything else unchanged. */
export function againstPlacement(ms: number | null, placement: TakePlacement | null | undefined): number | null {
  if (ms === null || placement === null || placement === undefined || !placement.sure) return ms;
  return ms - placement.lagMs;
}
