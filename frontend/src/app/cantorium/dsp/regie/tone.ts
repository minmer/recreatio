/**
 * 2026-12-26 — HOW A TAKE SOUNDS OVERALL, AND WHETHER IT FITS (documentation/CANTORIUM.md "Control room"): the alignment check of a take
 * (matched to the wrong place, or hardly at all: then it is not scored) and its tone — level, distance to the room noise, where the
 * energy lies — measured on the voiced frames the analysis already holds, so nothing is analysed again. `toneDistance` is 0 for the
 * same session and about 1 where the ear notices another microphone distance or another room. Pure.
 */

import { VOICED, type TakeAnalysis } from '../types';
import { againstPlacement } from '../placement';
import { noiseFloorDb } from '../suggest/regions';
import { median, roundTo } from '../suggest/stats';
import { REGIE } from './constants';
import type { TakeMatch, Tone } from './types';

/** Is this take matched to the right place? Far and unsure notes, against where the take sits as a whole. */
export function matchOf(analysis: TakeAnalysis): TakeMatch {
  const measures = new Map(analysis.measures.map((m) => [m.id, m]));
  let far = 0, unsure = 0, notes = 0;
  for (const n of analysis.align.notes) {
    if (n.target === null) continue;
    notes += 1;
    const on = againstPlacement(measures.get(n.id)?.onsetMs ?? null, analysis.placement);
    if (on !== null && Math.abs(on) > REGIE.farMs) far += 1;
    else if (n.review === true || n.confidence < REGIE.unsureBelow) unsure += 1;
  }
  return { far, unsure, notes, ok: notes < REGIE.mismatchNotes || (far + unsure) / notes < REGIE.mismatchShare };
}

/** The tone of a take, or of the take-time stretch [from, to). Null without enough voice in it. */
export function toneOf(analysis: TakeAnalysis, from = 0, to = Infinity): Tone | null {
  if (from !== 0 || to !== Infinity) return measureTone(analysis, from, to);
  let whole = tones.get(analysis);
  if (whole === undefined) { whole = measureTone(analysis, 0, Infinity); tones.set(analysis, whole); }
  return whole;
}

/** The tone of whole takes, measured once per analysis. */
const tones = new WeakMap<TakeAnalysis, Tone | null>();

function measureTone(analysis: TakeAnalysis, from: number, to: number): Tone | null {
  const f = analysis.features;
  const a = Math.max(0, Math.floor(from / f.hop)), b = Math.min(f.rmsDb.length, Math.ceil(Math.min(to, analysis.duration) / f.hop));
  const level: number[] = [], high: number[] = [], low: number[] = [], sib: number[] = [];
  for (let i = a; i < b; i += 1) {
    if (f.cls[i] !== VOICED || f.rmsDb[i]! < -70) continue;
    level.push(f.rmsDb[i]!);
    high.push(10 * Math.log10(Math.max(1e-6, f.hf[i]!)));
    low.push(f.lowDb[i]!);
    sib.push(f.sibDb[i]!);
  }
  if (level.length < 20) return null;
  const floor = noiseFloorDb(f, analysis.align.notes);
  const l = median(level);
  return { level: roundTo(l, 0.1), room: roundTo(Number.isFinite(floor) ? floor : -90, 0.1), high: roundTo(median(high), 0.1), low: roundTo(median(low), 0.1), sibilance: roundTo(median(sib), 0.1) };
}

/** Differences one hears as "another recording", dB. */
const SCALE = { level: 7, room: 12, high: 7, low: 10, sibilance: 9 } as const;

/** How far two tones are apart: 0 the same, about 1 noticeably another place or distance. */
export function toneDistance(a: Tone | null, b: Tone | null): number {
  if (a === null || b === null) return 0;
  let s = 0;
  for (const k of Object.keys(SCALE) as (keyof typeof SCALE)[]) {
    /* A room under −65 dBFS is quiet: its exact level is not heard. */
    const x = k === 'room' ? Math.max(-65, a[k]) : a[k], y = k === 'room' ? Math.max(-65, b[k]) : b[k];
    s += ((x - y) / SCALE[k]) ** 2;
  }
  return Math.sqrt(s / 2);
}

/**
 * Where a take belongs when it was matched to the wrong place: the shift (s, onto `TakeDoc.at`) at which its sung pitch lies on the
 * written notes, octaves folded; 0 when no other place fits clearly better. `targets` in session time, `at` where the take sits now.
 */
export function rematchShift(analysis: Pick<TakeAnalysis, 'duration' | 'f0'>, targets: readonly { readonly start: number; readonly end: number; readonly midi: number }[], at: number, maxS = 60): number {
  if (targets.length === 0) return 0;
  const STEP = 0.05;
  const end = Math.max(...targets.map((n) => n.end));
  const written = new Float32Array(Math.ceil(end / STEP) + 1).fill(NaN);
  for (const n of targets) for (let i = Math.round(n.start / STEP); i < Math.round(n.end / STEP) && i < written.length; i += 1) written[i] = n.midi * 100;
  const sung: [number, number][] = [];
  for (let t = 0; t < analysis.duration; t += STEP) {
    const k = Math.round(t / analysis.f0.hop), c = analysis.f0.cents[k];
    if (c !== undefined && Number.isFinite(c) && analysis.f0.voiced[k]! >= 0.5) sung.push([Math.round((at + t) / STEP), c]);
  }
  if (sung.length < 20) return 0;
  const fit = (lag: number): number => {
    let hit = 0;
    for (const [i, c] of sung) {
      const w = written[i + lag];
      if (w === undefined || Number.isNaN(w)) continue;
      const d = ((((c - w) % 1200) + 1800) % 1200) - 600;
      if (Math.abs(d) < 80) hit += 1;
    }
    return hit / sung.length;
  };
  const now = fit(0), max = Math.round(maxS / STEP);
  let best = 0, score = now;
  for (let lag = -max; lag <= max; lag += 1) {
    const v = fit(lag) - Math.abs(lag) * 1e-5;
    if (v > score) { score = v; best = lag; }
  }
  return score > now + 0.15 ? roundTo(best * STEP, 0.001) : 0;
}
