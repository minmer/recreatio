/**
 * 2026-12-25 — SCORING TAKES AND THE AUTO-COMP (documentation/CANTORIUM.md §3.6).
 *
 *   scoreTake   every note and every phrase of a take scored 0..100 on pitch (center error), timing (vowel onset against the beat,
 *               with where the take sits as a whole taken out — `placement.ts`),
 *               stability (drift and sag of the held part), noise (the note against the take's noise floor), clipping and missing
 *               notes; the overall score weighs pitch .4, timing .3, stability .15, noise .15, multiplied by the clipping and missing
 *               shares (a clipped or incomplete phrase is not a good phrase however well it is sung). Reasons name the aspects that
 *               cost most (keys under `cantoriumWords.take.reason`).
 *   autoComp    the best take per phrase, chosen together over all phrases with a small cost per switch (a comp with fewer cuts
 *               sounds more like one performance). Cuts lie between phrases, in silence (or at the very start of a consonant), never
 *               inside a vowel of either take; the crossfade is 10 ms in silence, 25 ms in a consonant or breath. Only a missing note
 *               makes a second switch inside a phrase: the note is taken from a take that sang it.
 *   phrases     from the score (rests of at least 250 ms) or, in free mode, from the silences of a take.
 * Times of phrases and comps are session time; a take's analysis is take-relative and placed by its `at`. Pure.
 */

import { SOLO_THRESHOLDS, type SungNote, type TakeAnalysis, type TargetNote, type Thresholds } from './types';
import type { Comp, CompSegment } from '../store/model';
import { noiseFloorDb } from './suggest/regions';
import { notePhrases, targetPhrases, PHRASE_REST } from './suggest/phrases';
import { clamp, roundTo } from './suggest/stats';
import { againstPlacement } from './placement';

/** A phrase in session time, with the target notes it holds (empty in free mode). */
export interface Phrase {
  readonly from: number;
  readonly to: number;
  readonly targets: readonly number[];
}

export function phrasesOf(targets: readonly TargetNote[], minRest = PHRASE_REST): Phrase[] {
  return targetPhrases(targets, minRest).map((p) => ({
    from: Math.min(...p.map((i) => targets[i]!.start)),
    to: Math.max(...p.map((i) => targets[i]!.end)),
    targets: p.map((i) => targets[i]!.index)
  }));
}

/** Free mode: the phrases of a take from the gaps between its notes. */
export function phrasesFromNotes(analysis: TakeAnalysis, at: number, minGap = PHRASE_REST): Phrase[] {
  const notes = analysis.align.notes;
  return notePhrases(notes, minGap).map((p) => ({
    from: at + Math.min(...p.map((i) => notes[i]!.pre)),
    to: at + Math.max(...p.map((i) => notes[i]!.end)),
    targets: []
  }));
}

interface Aspects {
  readonly pitch: number;
  readonly timing: number;
  readonly stability: number;
  readonly noise: number;
  readonly clipping: number;
  readonly missing: number;
}

export interface NoteScore {
  readonly id: string;
  readonly target: number | null;
  readonly score: number;
  readonly aspects: Aspects;
}

interface ScoreReason {
  readonly key: string;
  readonly values: Readonly<Record<string, number>>;
}

interface PhraseScore {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly score: number;
  readonly aspects: Aspects;
  readonly reasons: readonly ScoreReason[];
  readonly notes: readonly string[];
  /** Target notes of the phrase this take did not sing. */
  readonly missing: readonly number[];
}

export interface TakeScore {
  readonly score: number;
  readonly aspects: Aspects;
  readonly notes: readonly NoteScore[];
  readonly phrases: readonly PhraseScore[];
  readonly reasons: readonly ScoreReason[];
}

interface NoteEval extends NoteScore {
  readonly note: SungNote;
  /** What the reasons quote: |cents|, |ms|, drift cents, SNR dB, clipped frames. */
  readonly raw: { readonly cents: number; readonly ms: number; readonly drift: number; readonly snr: number; readonly clips: number };
}

const bell = (x: number, width: number): number => 100 / (1 + (x / width) ** 2);

function evalNotes(analysis: TakeAnalysis, th: Thresholds): NoteEval[] {
  const shapes = new Map(analysis.shapes.map((s) => [s.id, s]));
  const measures = new Map(analysis.measures.map((m) => [m.id, m]));
  const f = analysis.features, hop = f.hop;
  const floor = noiseFloorDb(f, analysis.align.notes);
  return analysis.align.notes.map((n) => {
    const s = shapes.get(n.id), m = measures.get(n.id);
    const cents = m?.pitchError !== null && m?.pitchError !== undefined && Number.isFinite(m.pitchError) ? Math.abs(m.pitchError) : 0;
    /* Against where the take sits as a whole: a take placed late by the device is not sung late. */
    const onset = againstPlacement(m?.onsetMs ?? null, analysis.placement);
    const ms = onset !== null && Number.isFinite(onset) ? Math.abs(onset) : 0;
    const drift = s === undefined ? 0 : Math.max(s.driftRange, 1.25 * Math.abs(s.sag));
    const level = s?.levelDb ?? -120;
    const snr = Number.isFinite(floor) && level > -100 ? level - floor : 60;
    let clips = 0;
    for (let i = Math.max(0, Math.floor(n.pre / hop)); i < Math.min(f.peakDb.length, Math.ceil(n.end / hop)); i += 1) if (f.peakDb[i]! >= -0.1) clips += 1;
    const aspects: Aspects = {
      pitch: bell(Math.max(0, cents - th.pitchLeave / 4), th.pitchClear * 0.9),
      timing: bell(Math.max(0, ms - th.timeLeave / 2), th.timeClear),
      stability: bell(Math.max(0, drift - 8), 25),
      noise: 100 * clamp((snr - 15) / 30, 0, 1),
      clipping: Math.max(0, 100 - 25 * clips),
      missing: 100
    };
    const score = (0.4 * aspects.pitch + 0.3 * aspects.timing + 0.15 * aspects.stability + 0.15 * aspects.noise) * (aspects.clipping / 100);
    return { id: n.id, target: n.target, score: roundTo(score, 0.1), aspects: round(aspects), note: n, raw: { cents, ms, drift, snr, clips } };
  });
}

const round = (a: Aspects): Aspects => ({
  pitch: roundTo(a.pitch, 0.1), timing: roundTo(a.timing, 0.1), stability: roundTo(a.stability, 0.1), noise: roundTo(a.noise, 0.1),
  clipping: roundTo(a.clipping, 0.1), missing: roundTo(a.missing, 0.1)
});

/** Duration-weighted mean of the note aspects. */
function meanAspects(notes: readonly NoteEval[]): Aspects {
  let w = 0;
  const s = { pitch: 0, timing: 0, stability: 0, noise: 0, clipping: 0, missing: 0 };
  for (const n of notes) {
    const d = Math.max(0.05, n.note.end - n.note.start);
    w += d;
    for (const k of Object.keys(s) as (keyof Aspects)[]) s[k] += n.aspects[k] * d;
  }
  if (w === 0) return { pitch: 0, timing: 0, stability: 0, noise: 0, clipping: 0, missing: 0 };
  for (const k of Object.keys(s) as (keyof Aspects)[]) s[k] /= w;
  return s;
}

function reasonsOf(aspects: Aspects, notes: readonly NoteEval[], missing: number): ScoreReason[] {
  const avg = (pick: (n: NoteEval) => number): number => (notes.length === 0 ? 0 : notes.reduce((x, n) => x + pick(n), 0) / notes.length);
  const all: { key: keyof Aspects; v: number; values: Record<string, number> }[] = [
    { key: 'pitch', v: aspects.pitch, values: { cents: Math.round(avg((n) => n.raw.cents)) } },
    { key: 'timing', v: aspects.timing, values: { ms: Math.round(avg((n) => n.raw.ms)) } },
    { key: 'stability', v: aspects.stability, values: { cents: Math.round(avg((n) => n.raw.drift)) } },
    { key: 'noise', v: aspects.noise, values: { db: Math.round(avg((n) => n.raw.snr)) } },
    { key: 'clipping', v: aspects.clipping, values: { count: notes.filter((n) => n.raw.clips > 0).length } },
    { key: 'missing', v: aspects.missing, values: { count: missing } }
  ];
  return all.filter((a) => a.v < 75).sort((a, b) => a.v - b.v).slice(0, 2).map((a) => ({ key: a.key, values: a.values }));
}

/** The notes of a take inside a phrase (by target, or by time in free mode) and the phrase's targets it did not sing. */
function inPhrase(notes: readonly NoteEval[], p: Phrase, at: number): { notes: NoteEval[]; missing: number[] } {
  if (p.targets.length > 0) {
    const set = new Set(p.targets);
    const sung = notes.filter((n) => n.target !== null && set.has(n.target));
    const got = new Set(sung.map((n) => n.target));
    return { notes: sung, missing: p.targets.filter((t) => !got.has(t)) };
  }
  return { notes: notes.filter((n) => at + n.note.start >= p.from - 0.05 && at + n.note.start < p.to), missing: [] };
}

/** The score of a set of notes before the missing share: the weighted aspects, times the clipping share. */
function baseOf(notes: readonly NoteEval[]): number {
  if (notes.length === 0) return 0;
  const mean = meanAspects(notes);
  return (0.4 * mean.pitch + 0.3 * mean.timing + 0.15 * mean.stability + 0.15 * mean.noise) * (mean.clipping / 100);
}

function phraseScore(index: number, p: Phrase, notes: readonly NoteEval[], at: number, duration: number): PhraseScore {
  const got = inPhrase(notes, p, at);
  const covered = at <= p.from + 0.02 && at + duration >= p.to - 0.02;
  const expected = Math.max(1, p.targets.length > 0 ? p.targets.length : got.notes.length);
  const share = covered ? (expected - got.missing.length) / expected : 0;
  const aspects: Aspects = round({ ...meanAspects(got.notes), missing: 100 * share });
  return {
    index, from: p.from, to: p.to, score: roundTo(baseOf(got.notes) * share * share, 0.1), aspects, reasons: reasonsOf(aspects, got.notes, got.missing.length),
    notes: got.notes.map((n) => n.id), missing: got.missing
  };
}

/** Every note and phrase of a take scored (see the header). `at` places the take in the session (default 0). */
export function scoreTake(analysis: TakeAnalysis, targets: readonly TargetNote[], options: { readonly at?: number; readonly phrases?: readonly Phrase[]; readonly thresholds?: Thresholds } = {}): TakeScore {
  const at = options.at ?? 0;
  const notes = evalNotes(analysis, options.thresholds ?? SOLO_THRESHOLDS);
  const phrases = (options.phrases ?? (targets.length > 0 ? phrasesOf(targets) : phrasesFromNotes(analysis, at))).map((p, i) => phraseScore(i, p, notes, at, analysis.duration));
  let w = 0, s = 0;
  for (const p of phrases) { const d = Math.max(0.1, p.to - p.from); w += d; s += p.score * d; }
  const missing = phrases.reduce((x, p) => x + p.missing.length, 0);
  const expected = phrases.reduce((x, p) => x + Math.max(p.notes.length + p.missing.length, 0), 0);
  const aspects = round({ ...meanAspects(notes), missing: expected === 0 ? 100 : (100 * (expected - missing)) / expected });
  return {
    score: w === 0 ? 0 : roundTo(s / w, 0.1), aspects, phrases, reasons: reasonsOf(aspects, notes, missing),
    notes: notes.map(({ id, target, score, aspects: a }) => ({ id, target, score, aspects: a }))
  };
}

/* -- The auto-comp ----------------------------------------------------------------------------------------------------- */

interface CompTake {
  readonly id: string;
  readonly analysis: TakeAnalysis;
  /** Session time (s) of the take's first sample. */
  readonly at: number;
}

interface Lane {
  readonly take: CompTake;
  readonly notes: readonly NoteEval[];
  readonly floor: number;
}

const STEP = 0.005;

/** The take's level at a session time (dBFS), −120 outside it. */
function levelAt(l: Lane, t: number): number {
  const f = l.take.analysis.features;
  const i = Math.round((t - l.take.at) / f.hop);
  return i >= 0 && i < f.rmsDb.length ? f.rmsDb[i]! : -120;
}

/** Where a session time falls in a take: inside a vowel, inside a consonant (not at its start), or free. */
function placeOf(l: Lane, t: number): 'vowel' | 'consonant' | 'free' {
  const x = t - l.take.at;
  for (const n of l.notes) {
    if (x > n.note.start && x < n.note.end) return 'vowel';
    if (x > n.note.pre + 0.01 && x <= n.note.start) return 'consonant';
  }
  return 'free';
}

/** The best cut from lane `a` into lane `b` within [lo, hi] (session time): never inside a vowel of either, quietest first. */
function cut(a: Lane, b: Lane, lo: number, hi: number): { t: number; fadeMs: number } | null {
  let best: { t: number; cost: number; fadeMs: number } | null = null;
  for (let t = lo; t <= hi + 1e-9; t += STEP) {
    if (t - 0.015 < b.take.at || t + 0.015 > a.take.at + a.take.analysis.duration) continue;
    const pa = placeOf(a, t), pb = placeOf(b, t);
    if (pa === 'vowel' || pb === 'vowel') continue;
    const la = levelAt(a, t), lb = levelAt(b, t);
    const quiet = la < a.floor + 10 && lb < b.floor + 10;
    const cost = Math.max(la, lb) + (pa === 'consonant' || pb === 'consonant' ? 20 : 0);
    if (best === null || cost < best.cost - 1e-9) best = { t, cost, fadeMs: quiet ? 10 : 25 };
  }
  return best === null ? null : { t: roundTo(best.t, 0.001), fadeMs: best.fadeMs };
}

/** Session-time span of a note of a lane. */
const span = (l: Lane, n: NoteEval) => ({ pre: l.take.at + n.note.pre, start: l.take.at + n.note.start, end: l.take.at + n.note.end });

/**
 * The best take per phrase as a comp (see the header). `phrases` are session-time phrases (`phrasesOf`, `phrasesFromNotes`);
 * `switchCost` is what one more cut must win in score points (default 5).
 */
export function autoComp(takes: readonly CompTake[], phrases: readonly Phrase[], options: { readonly thresholds?: Thresholds; readonly switchCost?: number } = {}): Comp {
  if (takes.length === 0) return { segments: [], auto: true };
  const th = options.thresholds ?? SOLO_THRESHOLDS;
  const lanes: Lane[] = takes.map((take) => ({ take, notes: evalNotes(take.analysis, th), floor: noiseFloorDb(take.analysis.features, take.analysis.align.notes) || -90 }));
  const sorted = [...phrases].sort((x, y) => x.from - y.from);
  const scores = sorted.map((p, i) => lanes.map((l) => phraseScore(i, p, l.notes, l.take.at, l.take.analysis.duration)));
  if (sorted.length === 0) {
    const l = lanes[0]!;
    return { segments: [{ take: l.take.id, from: l.take.at, to: l.take.at + l.take.analysis.duration, fadeMs: 10 }], auto: true };
  }

  /* The note another take sang best for a target this one missed (the patch it would get). */
  const donorOf = (target: number, k: number): { lane: number; note: NoteEval } | null => {
    let best: { lane: number; note: NoteEval } | null = null;
    for (let j = 0; j < lanes.length; j += 1) {
      if (j === k) continue;
      const n = lanes[j]!.notes.find((x) => x.target === target);
      if (n !== undefined && (best === null || n.score > best.note.score)) best = { lane: j, note: n };
    }
    return best;
  };
  /* A take with a missing note is judged as it would sound patched (two more cuts cost a little). */
  const worth = (i: number, k: number): number => {
    const own = scores[i]![k]!;
    if (own.notes.length === 0 || own.aspects.missing === 0) return -1e6;
    if (own.missing.length === 0) return own.score;
    const patches = own.missing.map((t) => donorOf(t, k)).filter((x) => x !== null);
    const p = sorted[i]!;
    const notes = [...inPhrase(lanes[k]!.notes, p, lanes[k]!.take.at).notes, ...patches.map((x) => x.note)];
    const expected = Math.max(1, p.targets.length);
    const share = (expected - (own.missing.length - patches.length)) / expected;
    return Math.max(own.score, baseOf(notes) * share * share - 3 * patches.length);
  };

  /* Viterbi over phrases: the sum of phrase scores minus the cost of every switch. */
  const cost = options.switchCost ?? 5;
  const K = lanes.length;
  const value: number[][] = [], from: number[][] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    value.push([]); from.push([]);
    for (let k = 0; k < K; k += 1) {
      const here = worth(i, k);
      if (i === 0) { value[i]!.push(here); from[i]!.push(-1); continue; }
      let bv = -Infinity, bk = 0;
      for (let j = 0; j < K; j += 1) {
        const v = value[i - 1]![j]! - (j === k ? 0 : cost);
        if (v > bv) { bv = v; bk = j; }
      }
      value[i]!.push(bv + here); from[i]!.push(bk);
    }
  }
  const pick: number[] = new Array<number>(sorted.length).fill(0);
  let last = 0;
  for (let k = 1; k < K; k += 1) if (value[sorted.length - 1]![k]! > value[sorted.length - 1]![last]!) last = k;
  for (let i = sorted.length - 1; i >= 0; i -= 1) { pick[i] = last; last = from[i]![last]!; }

  /* Cuts: where the lane changes between phrases, and around every patch for a note the chosen take did not sing. */
  const segments: CompSegment[] = [];
  let curLane = pick[0]!;
  let curFrom = lanes[curLane]!.take.at;
  let curFade = 10;
  const switchTo = (lane: number, lo: number, hi: number): boolean => {
    if (lane === curLane) return true;
    const c = cut(lanes[curLane]!, lanes[lane]!, Math.max(lo, curFrom + 0.03), hi);
    if (c === null) return false;
    segments.push({ take: lanes[curLane]!.take.id, from: curFrom, to: c.t, fadeMs: curFade });
    curLane = lane; curFrom = c.t; curFade = c.fadeMs;
    return true;
  };
  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i]!, k = pick[i]!, own = scores[i]![k]!, lane = lanes[k]!;
    const prevTo = i > 0 ? sorted[i - 1]!.to : p.from - 1.5;
    switchTo(k, prevTo - 0.15, p.from + 0.05);
    for (const target of [...own.missing].sort((x, y) => x - y)) {
      /* The take that sang this note best, and the chosen take's neighbours around it. */
      const got = donorOf(target, k);
      if (got === null) continue;
      const donor = got.lane;
      const d = span(lanes[donor]!, got.note);
      const near = lane.notes.filter((x) => x.target !== null && p.targets.includes(x.target)).map((x) => ({ t: x.target!, s: span(lane, x) }));
      const before = near.filter((x) => x.t < target).sort((x, y) => y.s.end - x.s.end)[0];
      const after = near.filter((x) => x.t > target).sort((x, y) => x.s.pre - y.s.pre)[0];
      if (!switchTo(donor, before?.s.end ?? d.pre - 0.3, d.pre)) continue;
      /* If no cut back fits inside the phrase, the donor plays on to the next switch. */
      switchTo(k, d.end, after?.s.pre ?? d.end + 0.3);
    }
  }
  const lastLane = lanes[curLane]!;
  segments.push({ take: lastLane.take.id, from: curFrom, to: lastLane.take.at + lastLane.take.analysis.duration, fadeMs: curFade });
  return { segments: segments.filter((s) => s.to > s.from), auto: true };
}
