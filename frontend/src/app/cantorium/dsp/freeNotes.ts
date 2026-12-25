/**
 * 2026-12-25 — FREE MODE: NOTES, KEY AND SCALE WITHOUT A SCORE (documentation/CANTORIUM.md §0.2, §2.2).
 *
 *   freeNotes    segments the take into notes like Tony (Mauch et al. 2015): boundaries at voicing breaks, voiced consonants and
 *                pitch steps, never inside a vibrato; glides and scoops belong to the note they land on (`align/segment.ts`),
 *                times placed as in score alignment (`align/place.ts`). Ids `f<n>`; `target` = n, the note's index into the
 *                snapped targets below.
 *   detectKey    Krumhansl–Kessler key profiles (Krumhansl 1990) correlated with the duration-weighted pitch classes of the note
 *                centers; `scale` = the 7 pitch classes (major, or natural minor).
 *   snapTargets  what each free note is taken to mean: the nearest tone of the scale to its center (chromatic without a key), as
 *                `TargetNote`s with `index` = note index and the note's own times — so measures and suggestions treat a free take
 *                exactly like a scored one, with pitch only (no written timing).
 *
 * Pure.
 */

import type { Alignment, DetectedKey, F0Track, Features, NoteShape, SungNote, TargetNote } from './types';
import { observe, medianIn } from './align/obs';
import { segmentNotes } from './align/segment';
import { placeNotes, stableOf } from './align/place';

/** Krumhansl–Kessler probe-tone profiles, C major and C minor. */
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10];

/** The notes of a take without a score. */
export function freeNotes(track: F0Track, features: Features): Alignment {
  const obs = observe(track, features);
  const spans = segmentNotes(obs).map(([a, b]) => ({ a, b, cents: medianIn(obs.cents, a, b) }));
  const placed = placeNotes(obs, spans);
  const notes: SungNote[] = placed.map((p, n) => {
    const id = `f${n}`;
    const a = Math.round(p.start / obs.hop), b = Math.max(a + 1, Math.min(obs.n, Math.round(p.end / obs.hop)));
    /* Confidence: how much of the note is pitched and how steady it is around its median (vibrato allowed). */
    let pitched = 0, near = 0;
    const m = spans[n]!.cents;
    for (let t = a; t < b; t += 1) {
      if (obs.pitched[t] !== 1) continue;
      pitched += 1;
      if (Math.abs(obs.cents[t]! - m) <= 120) near += 1;
    }
    const confidence = Math.max(0, Math.min(1, 0.5 * (pitched / (b - a)) + 0.5 * (pitched > 0 ? near / pitched : 0)));
    return { id, target: n, pre: p.pre, start: p.start, end: p.end, stable: stableOf(track, id, p.pre, p.start, p.end), confidence, ...(confidence < 0.6 ? { review: true } : {}) };
  });
  const confidence = notes.length === 0 ? 0 : notes.reduce((s, nt) => s + nt.confidence, 0) / notes.length;
  return { notes, missing: [], confidence, method: 'free' };
}

function pearson(x: readonly number[], y: readonly number[]): number {
  const n = x.length;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i += 1) { mx += x[i]!; my += y[i]!; }
  mx /= n; my /= n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i += 1) { const a = x[i]! - mx, b = y[i]! - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/** The key of a take from its notes (centers from `shapes`, weighted by the notes' lengths); null without pitched notes. */
export function detectKey(notes: readonly SungNote[], shapes: readonly NoteShape[]): DetectedKey | null {
  const center = new Map(shapes.map((s) => [s.id, s.center]));
  const hist = new Array<number>(12).fill(0);
  let total = 0;
  for (const nt of notes) {
    const c = center.get(nt.id);
    if (c === undefined || !Number.isFinite(c)) continue;
    const w = Math.max(0, nt.end - nt.start);
    const pc = ((Math.round(c / 100) % 12) + 12) % 12;
    hist[pc] = hist[pc]! + w;
    total += w;
  }
  if (total <= 0) return null;
  const scores: { tonic: number; mode: 'major' | 'minor'; r: number }[] = [];
  for (let tonic = 0; tonic < 12; tonic += 1) {
    const rot = (p: readonly number[]) => hist.map((_, pc) => p[(pc - tonic + 12) % 12]!);
    scores.push({ tonic, mode: 'major', r: pearson(hist, rot(KK_MAJOR)) });
    scores.push({ tonic, mode: 'minor', r: pearson(hist, rot(KK_MINOR)) });
  }
  scores.sort((a, b) => b.r - a.r);
  const best = scores[0]!, second = scores[1]!;
  const confidence = Math.max(0, Math.min(1, 0.5 * Math.max(0, best.r) + 2.5 * (best.r - second.r)));
  const steps = best.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS;
  return { tonic: best.tonic, mode: best.mode, confidence, scale: steps.map((s) => (best.tonic + s) % 12) };
}

/** The nearest MIDI note to `cents` whose pitch class is in `scale` (any note when the scale is empty). */
function nearestScaleTone(cents: number, scale: readonly number[]): number {
  const m = cents / 100;
  if (scale.length === 0) return Math.round(m);
  let best = Math.round(m), bestD = Infinity;
  for (let k = Math.floor(m) - 2; k <= Math.ceil(m) + 2; k += 1) {
    if (!scale.includes(((k % 12) + 12) % 12)) continue;
    const d = Math.abs(k - m);
    if (d < bestD) { bestD = d; best = k; }
  }
  return best;
}

/**
 * The targets of a free take: per note the nearest scale tone of its center (`shapes`; the note's middle pitch from the track
 * when a shape has no center), with the note's own times. `key` null: the nearest semitone.
 */
export function snapTargets(notes: readonly SungNote[], shapes: readonly NoteShape[], key: DetectedKey | null, track?: F0Track): TargetNote[] {
  const center = new Map(shapes.map((s) => [s.id, s.center]));
  return notes.map((nt, index) => {
    let c = center.get(nt.id) ?? NaN;
    if (!Number.isFinite(c) && track !== undefined) c = medianIn(track.cents, Math.round(nt.start / track.hop), Math.round(nt.end / track.hop));
    /* NaN: nothing to snap to (a note without any pitch) — measures give no pitch error for it. */
    const midi = Number.isFinite(c) ? nearestScaleTone(c, key?.scale ?? []) : NaN;
    return { id: nt.id, index, start: nt.start, end: nt.end, startQ: 0, endQ: 0, midi, measure: 0, beat: 0 };
  });
}
