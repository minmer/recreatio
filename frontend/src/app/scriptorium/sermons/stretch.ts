/**
 * THE STRETCH OF A POINT IN A RECORDING (2026-12-23) — the anchor everywhere is the plan point id: a delivery's coverage says when
 * a point starts (`at`); it lasts until the next point that starts later (whatever the plan order), the last one until the end of
 * the recording (`duration`) or open. Cut finely by the transcript's times (`[m:ss]` paragraphs, from VTT cues): the end snaps to
 * the start of the paragraph that begins nearest after it. Pure.
 */

import { str, type EntryData } from '../../library/libraryKinds';
import { coverageOf, secondsOf } from '../sermon';
import { segmentsOf } from './transcript';

export interface Stretch {
  readonly point: string;
  readonly state: string;
  /** Seconds. */
  readonly from: number;
  /** Seconds; `null`: to the end. */
  readonly to: number | null;
  /** Place in the spoken order, from 1. */
  readonly n: number;
}

/** Every point said (or said briefly) with a time, in spoken order. */
export function stretchesOf(delivery: EntryData): Stretch[] {
  const starts: { point: string; state: string; from: number }[] = [];
  for (const c of coverageOf(delivery)) {
    const from = c.state === 'skipped' ? null : secondsOf(c.at);
    if (from !== null) starts.push({ point: c.point, state: c.state, from });
  }
  starts.sort((a, b) => a.from - b.from);
  const end = secondsOf(str(delivery, 'duration'));
  const cuts = segmentsOf(str(delivery, 'transcript')).map((s) => s.at).filter((at): at is number => at !== null).sort((a, b) => a - b);
  const snap = (t: number): number => cuts.find((c) => c >= t - 1 && c <= t + 4) ?? t;
  return starts.map((s, i) => {
    const next = starts.slice(i + 1).find((o) => o.from > s.from);
    return { point: s.point, state: s.state, from: s.from, to: next === undefined ? end : snap(next.from), n: i + 1 };
  });
}

/** The stretch of one point, or `null` (skipped, or no time). */
export const stretchOf = (delivery: EntryData, point: string): Stretch | null => stretchesOf(delivery).find((s) => s.point === point) ?? null;

/** The point being spoken at a time of the recording. */
export function pointAt(stretches: readonly Stretch[], seconds: number): Stretch | null {
  let found: Stretch | null = null;
  for (const s of stretches) if (s.from <= seconds + 0.25 && (s.to === null || seconds < s.to)) found = s;
  return found;
}
