/**
 * 2026-12-25 — SUGGESTIONS FROM THE FRAME FEATURES (documentation/CANTORIUM.md §3.1 "Problems"): what is wrong in a stretch of time
 * rather than in a note's pitch or timing.
 *
 *   clip       sample peaks at or above −0.1 dBFS — no edit can repair it: a warning (record again, lower the gain);
 *   plosive    a low-band burst (< 120 Hz) at a consonant onset → region gain −6 dB over 30 ms (the high-pass is the mix chain's job);
 *   sibilance  an unvoiced run whose 5–9 kHz level is more than 6 dB above the take's median sibilant → region `sibilanceDb`;
 *   breath     a run of BREATH frames between notes → region `breathDb`, −6 … −12 dB by its loudness (−8 for a usual one) — lowered,
 *              never removed (§0.4);
 *   noise      the floor of the frames between notes above −55 dBFS → a warning without an edit.
 *
 * Every region stays out of the vowels around it. Reason keys are under `cantoriumWords.reason`. Pure.
 */

import { BREATH, UNVOICED, VOICED, type Features, type RegionEdit, type SungNote, type Suggestion } from '../types';
import { clamp, energyMeanDb, quantile, roundTo, median } from './stats';

const ms = (t: number): number => Math.round(t * 1000);

/** Runs of frames whose class is `cls`, bridging gaps of up to `bridge` frames: [first, last] inclusive. */
function runsOf(features: Features, cls: number, bridge: number): [number, number][] {
  const out: [number, number][] = [];
  const n = features.cls.length;
  let i = 0;
  while (i < n) {
    if (features.cls[i] !== cls) { i += 1; continue; }
    let j = i, gap = 0, k = i + 1;
    for (; k < n; k += 1) {
      if (features.cls[k] === cls) { j = k; gap = 0; } else if ((gap += 1) > bridge) break;
    }
    out.push([i, j]);
    i = j + 1;
  }
  return out;
}

/** The note whose span (widened by `before`/`after` seconds) contains t, else null. */
function noteAt(notes: readonly SungNote[], t: number, before: number, after: number): SungNote | null {
  for (const n of notes) if (t >= n.pre - before && t <= n.end + after) return n;
  return null;
}

function clips(features: Features, notes: readonly SungNote[]): Suggestion[] {
  const hop = features.hop, out: Suggestion[] = [];
  const n = features.peakDb.length;
  let i = 0;
  while (i < n) {
    if (!(features.peakDb[i]! >= -0.1)) { i += 1; continue; }
    let j = i, peak = features.peakDb[i]!;
    for (let k = i + 1; k < n && k - j <= 4; k += 1) if (features.peakDb[k]! >= -0.1) { j = k; peak = Math.max(peak, features.peakDb[k]!); }
    const t0 = i * hop, dur = (j - i + 1) * hop;
    const note = noteAt(notes, t0, 0.05, 0.05);
    out.push({
      id: `clip:${ms(t0)}`, note: note?.id ?? null, kind: 'clip', strength: 'clear', confidence: 0.95,
      reason: { key: 'clip', values: { ms: Math.max(1, ms(dur)), db: roundTo(peak, 0.1) } },
      edit: null, at: t0, size: ms(dur)
    });
    i = j + 1;
  }
  return out;
}

/** The noise floor: a low quantile of the frames outside every note (and not breath); NaN if there are too few. */
export function noiseFloorDb(features: Features, notes: readonly SungNote[]): number {
  /* Asked many times for the same take (every score, every choice): sorted once. */
  const known = floors.get(features);
  if (known !== undefined && known.notes === notes) return known.db;
  const db = measureFloor(features, notes);
  floors.set(features, { notes, db });
  return db;
}

const floors = new WeakMap<Features, { readonly notes: readonly SungNote[]; readonly db: number }>();

function measureFloor(features: Features, notes: readonly SungNote[]): number {
  const hop = features.hop, n = features.rmsDb.length;
  const inNote = new Uint8Array(n);
  for (const note of notes) {
    const a = Math.max(0, Math.floor((note.pre - 0.05) / hop)), b = Math.min(n, Math.ceil((note.end + 0.12) / hop));
    for (let i = a; i < b; i += 1) inNote[i] = 1;
  }
  const free: number[] = [];
  for (let i = 0; i < n; i += 1) if (inNote[i] === 0 && features.cls[i] !== BREATH && features.cls[i] !== VOICED) free.push(features.rmsDb[i]!);
  if (free.length < 40) return NaN;
  return quantile(free, 0.2);
}

function noise(features: Features, notes: readonly SungNote[]): Suggestion[] {
  const floor = noiseFloorDb(features, notes);
  if (!(floor > -55)) return [];
  return [{
    id: 'noise:take', note: null, kind: 'noise', strength: floor > -45 ? 'clear' : 'mild', confidence: 0.8,
    reason: { key: 'noise', values: { db: Math.round(floor) } }, edit: null, at: 0, size: roundTo(floor + 55, 0.5)
  }];
}

/** Breath runs between notes, lowered by their loudness against the voice. */
function breaths(features: Features, notes: readonly SungNote[], voiceDb: number): Suggestion[] {
  const hop = features.hop, out: Suggestion[] = [];
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  for (const [i0, i1] of runsOf(features, BREATH, 2)) {
    let t0 = i0 * hop, t1 = (i1 + 1) * hop;
    const mid = (t0 + t1) / 2;
    /* Not inside a vowel: the breath is what lies between the previous note's end and the next note's consonant. */
    if (sorted.some((n) => mid > n.start && mid < n.end)) continue;
    const prev = sorted.filter((n) => n.end <= mid).pop();
    const next = sorted.find((n) => n.pre >= mid);
    t0 = Math.max(t0 - 0.01, prev?.end ?? 0);
    t1 = Math.min(t1 + 0.01, next?.pre ?? Infinity);
    if (t1 - t0 < 0.08) continue;
    const rel = energyMeanDb(features.rmsDb, i0, i1 + 1) - voiceDb;
    if (rel < -42) continue;
    const cut = roundTo(clamp(-6 - (rel + 30) / 3, -12, -6), 0.5);
    const region: RegionEdit = { id: `breath:${ms(t0)}`, from: t0, to: t1, breathDb: cut };
    out.push({
      id: region.id, note: null, kind: 'breath', strength: rel > -18 ? 'clear' : 'mild', confidence: 0.8,
      reason: { key: 'breath', values: { db: Math.max(0, Math.round(-rel)), cut: Math.abs(cut) } },
      edit: null, region, at: t0, size: Math.abs(cut)
    });
  }
  return out;
}

/** Unvoiced runs whose sibilant level stands out from the take's median sibilant. */
function sibilance(features: Features, notes: readonly SungNote[]): Suggestion[] {
  const hop = features.hop;
  const runs: { i0: number; i1: number; level: number }[] = [];
  for (const [i0, i1] of runsOf(features, UNVOICED, 1)) {
    if ((i1 - i0 + 1) * hop < 0.02) continue;
    let level = -Infinity, sib = -Infinity;
    for (let i = i0; i <= i1; i += 1) {
      const band = features.rmsDb[i]! + features.sibDb[i]!;
      if (band > level) { level = band; sib = features.sibDb[i]!; }
    }
    if (sib >= -6 && Number.isFinite(level)) runs.push({ i0, i1, level });
  }
  if (runs.length < 3) return [];
  const med = median(runs.map((r) => r.level));
  const out: Suggestion[] = [];
  for (const r of runs) {
    const excess = r.level - med;
    if (excess <= 6) continue;
    const t0 = r.i0 * hop - 0.005, t1 = (r.i1 + 1) * hop + 0.005;
    const cut = -clamp(roundTo(excess - 2, 0.5), 3, 12);
    const region: RegionEdit = { id: `sibilance:${ms(Math.max(0, t0))}`, from: Math.max(0, t0), to: t1, sibilanceDb: cut };
    out.push({
      id: region.id, note: noteAt(notes, t0, 0.02, 0.25)?.id ?? null, kind: 'sibilance', strength: excess > 10 ? 'clear' : 'mild',
      confidence: 0.75, reason: { key: 'sibilance', values: { db: roundTo(excess, 0.5) } }, edit: null, region, at: region.from,
      size: roundTo(excess, 0.5)
    });
  }
  return out;
}

/** A low-band burst in the consonant before a vowel. */
function plosives(features: Features, notes: readonly SungNote[], voiceDb: number): Suggestion[] {
  const hop = features.hop, n = features.rmsDb.length, out: Suggestion[] = [];
  for (const note of notes) {
    if (note.start - note.pre < 0.01) continue;
    const a = Math.max(0, Math.floor((note.pre - 0.01) / hop)), b = Math.min(n, Math.ceil(Math.min(note.start, note.pre + 0.05) / hop));
    let best = -Infinity, at = -1;
    for (let i = a; i < b; i += 1) {
      if (features.cls[i] === VOICED || features.lowDb[i]! < -6) continue;
      const low = features.rmsDb[i]! + features.lowDb[i]!;
      if (low > best) { best = low; at = i; }
    }
    if (at < 0 || best <= voiceDb - 18) continue;
    const from = Math.max(0, at * hop - 0.005), to = Math.min(note.start, from + 0.03);
    if (to - from < 0.01) continue;
    const region: RegionEdit = { id: `plosive:${note.id}`, from, to, gainDb: -6 };
    out.push({
      id: region.id, note: note.id, kind: 'plosive', strength: best > voiceDb - 10 ? 'clear' : 'mild', confidence: 0.7,
      reason: { key: 'plosive', values: { cut: 6, ms: 30 } }, edit: null, region, at: from, size: roundTo(best - voiceDb + 18, 0.5)
    });
  }
  return out;
}

/**
 * The feature suggestions of one take. `voiceDb` is the voice's typical level (median of the notes, dBFS); `pitched` is false for
 * vocal percussion, whose bursts, hisses and breaths are the sound itself (only clipping and noise are checked there).
 */
export function featureSuggestions(features: Features, notes: readonly SungNote[], voiceDb: number, pitched: boolean): Suggestion[] {
  const out = [...clips(features, notes), ...noise(features, notes)];
  if (pitched && Number.isFinite(voiceDb)) out.push(...breaths(features, notes, voiceDb), ...sibilance(features, notes), ...plosives(features, notes, voiceDb));
  return out;
}
