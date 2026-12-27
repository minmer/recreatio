/**
 * 2026-12-25 — SCORING TAKES AND THE AUTO-COMP (documentation/CANTORIUM.md §3.6).
 *
 *   scoreTake   every note and every phrase of a take scored 0..100 on pitch (center error), timing (vowel onset against the beat,
 *               with where the take sits as a whole taken out — `placement.ts`),
 *               stability (drift and sag of the held part), noise (the note against the take's noise floor), clipping and missing
 *               notes; the overall score weighs pitch .4, timing .3, stability .15, noise .15, multiplied by the clipping and missing
 *               shares (a clipped or incomplete phrase is not a good phrase however well it is sung). Reasons name the aspects that
 *               cost most (keys under `cantoriumWords.take.reason`).
 *               2026-12-26: a phrase has two values — as sung, and after a gentle correction (pitch, within `REGIE.gentleCents`)
 *               with what that correction costs —, so what cannot be repaired (clipping, noise, timing) counts more than what can.
 *   planComp    the best take per phrase, chosen together over all phrases: from the best complete take (the base), with a price per
 *               change of take (a comp with fewer cuts sounds more like one performance), measured at the cut itself, and for the
 *               tone of the other take (`regie/tone.ts`). Cuts lie between phrases, in silence first, never inside a vowel of either
 *               take; the crossfade is 10 ms in silence, 25 ms elsewhere. Only a missing note makes a second switch inside a phrase.
 *               What the singer chose stays. Says how sure every choice is. `autoComp` is its comp alone, `factsOf` everything the
 *               control room asks about (documentation/CANTORIUM.md "Control room").
 *   phrases     from the score (rests of at least 250 ms) or, in free mode, from the silences of a take; the control room and the
 *               editor hand over their places instead (`regie/places.ts`), and a place may end where nothing can be cut: there the take
 *               never changes, and a stretch from another take reaches on to the next clean cut (`patchPart`).
 * Times of phrases and comps are session time; a take's analysis is take-relative and placed by its `at`. Pure.
 */

import { BREATH, SILENCE, SOLO_THRESHOLDS, UNVOICED, type SungNote, type TakeAnalysis, type TargetNote, type Thresholds } from './types';
import type { Comp, CompSegment } from '../store/model';
import { noiseFloorDb } from './suggest/regions';
import { notePhrases, targetPhrases, PHRASE_REST } from './suggest/phrases';
import { clamp, roundTo } from './suggest/stats';
import { againstPlacement } from './placement';
import { REGIE } from './regie/constants';
import { DEFAULT_WEIGHTS } from './regie/prefs';
import { matchOf, toneDistance, toneOf } from './regie/tone';
import type { CompPlan, CutPoint, Facts, PhraseChoice, Weights } from './regie/types';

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

export interface Aspects {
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

export interface PhraseScore {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly score: number;
  /** After a gentle correction, what that costs (points), and what the choice uses: the better of as sung and corrected minus the cost. */
  readonly repaired: number;
  readonly cost: number;
  readonly value: number;
  readonly aspects: Aspects;
  /** The intonation after the gentle correction, 0..100. */
  readonly fixedPitch: number;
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
  readonly signed: { readonly cents: number; readonly ms: number; readonly sag: number; readonly level: number };
  /** The pitch aspect after a gentle correction, and its cost, points. */
  readonly fixedPitch: number;
  readonly fixCost: number;
}

const bell = (x: number, width: number): number => 100 / (1 + (x / width) ** 2);

const weigh = (a: Aspects, w: Weights): number => (w.pitch * a.pitch + w.timing * a.timing + w.stability * a.stability + w.noise * a.noise) * (a.clipping / 100);

function evalNotes(analysis: TakeAnalysis, th: Thresholds, w: Weights): NoteEval[] {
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
    const score = weigh(aspects, w);
    /* A gentle correction: nothing under the threshold; up to `gentleCents` onto the note; beyond, only that much of the way. */
    const moved = cents <= th.pitchLeave ? 0 : Math.min(cents, REGIE.gentleCents);
    const fixedPitch = moved === 0 ? aspects.pitch : bell(Math.max(0, cents - moved), th.pitchClear * 0.9);
    const fixCost = (REGIE.editCost * w.edit * moved) / REGIE.gentleCents;
    return { id: n.id, target: n.target, score: roundTo(score, 0.1), aspects: round(aspects), note: n, raw: { cents, ms, drift, snr, clips }, fixedPitch, fixCost,
      signed: { cents: Math.sign(m?.pitchError ?? 0) * cents, ms: Math.sign(onset ?? 0) * ms, sag: s?.sag ?? 0, level } };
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
function baseOf(notes: readonly NoteEval[], w: Weights, corrected = false): number {
  if (notes.length === 0) return 0;
  return weigh(meanAspects(corrected ? notes.map((n) => ({ ...n, aspects: { ...n.aspects, pitch: n.fixedPitch } })) : notes), w);
}

/** What the gentle correction of these notes costs, points (weighted by length). */
function costOf(notes: readonly NoteEval[]): number {
  let c = 0, d = 0;
  for (const n of notes) { const len = Math.max(0.05, n.note.end - n.note.start); c += n.fixCost * len; d += len; }
  return d === 0 ? 0 : c / d;
}

function phraseScore(index: number, p: Phrase, notes: readonly NoteEval[], at: number, duration: number, w: Weights): PhraseScore {
  const got = inPhrase(notes, p, at);
  const covered = at <= p.from + 0.02 && at + duration >= p.to - 0.02;
  const expected = Math.max(1, p.targets.length > 0 ? p.targets.length : got.notes.length);
  const share = covered ? (expected - got.missing.length) / expected : 0;
  const aspects: Aspects = round({ ...meanAspects(got.notes), missing: 100 * share });
  const score = baseOf(got.notes, w) * share * share, repaired = baseOf(got.notes, w, true) * share * share, cost = costOf(got.notes);
  const fixedPitch = roundTo(meanAspects(got.notes.map((n) => ({ ...n, aspects: { ...n.aspects, pitch: n.fixedPitch } }))).pitch, 0.1);
  return {
    index, from: p.from, to: p.to, fixedPitch, score: roundTo(score, 0.1), repaired: roundTo(repaired, 0.1), cost: roundTo(cost, 0.1), value: roundTo(Math.max(score, repaired - cost), 0.1), aspects, reasons: reasonsOf(aspects, got.notes, got.missing.length),
    notes: got.notes.map((n) => n.id), missing: got.missing
  };
}

/** Every note and phrase of a take scored (see the header). `at` places the take in the session (default 0). */
export function scoreTake(analysis: TakeAnalysis, targets: readonly TargetNote[], options: { readonly at?: number; readonly phrases?: readonly Phrase[]; readonly thresholds?: Thresholds; readonly weights?: Weights } = {}): TakeScore {
  const at = options.at ?? 0;
  const w0 = options.weights ?? DEFAULT_WEIGHTS;
  const notes = evalNotes(analysis, options.thresholds ?? SOLO_THRESHOLDS, w0);
  const phrases = (options.phrases ?? (targets.length > 0 ? phrasesOf(targets) : phrasesFromNotes(analysis, at))).map((p, i) => phraseScore(i, p, notes, at, analysis.duration, w0));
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

export interface CompTake {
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

const frameOf = (l: Lane, t: number): number => Math.round((t - l.take.at) / l.take.analysis.features.hop);

/** The take's level at a session time (dBFS), −120 outside it. */
function levelAt(l: Lane, t: number): number {
  const f = l.take.analysis.features;
  const i = frameOf(l, t);
  return i >= 0 && i < f.rmsDb.length ? f.rmsDb[i]! : -120;
}
const classAt = (l: Lane, t: number): number => l.take.analysis.features.cls[frameOf(l, t)] ?? SILENCE;

/** Where a session time falls in a take: inside a vowel (its transitions with it), inside a consonant (not at its start), or free. */
function placeOf(l: Lane, t: number): 'vowel' | 'consonant' | 'free' {
  const x = t - l.take.at;
  for (const n of l.notes) {
    if (x > n.note.start && x < n.note.end) return 'vowel';
    if (x > n.note.pre + 0.01 && x <= n.note.start) return 'consonant';
  }
  return 'free';
}

const STOP = /^(p|t|k|b|d|g|q|c(?!h|z|i))/i;
/** Just before a stop consonant (p, t, k, b, d, g): its closure hides a cut. */
const beforeStop = (l: Lane, t: number): boolean => {
  const x = t - l.take.at;
  return l.notes.some((n) => n.note.syllable !== undefined && STOP.test(n.note.syllable) && x >= n.note.pre - 0.04 && x <= n.note.pre + 0.01);
};

/** A breath of the take within `span` seconds before (−) or after (+) a time. */
function breathNear(l: Lane, t: number, span: number): boolean {
  const step = 0.02 * Math.sign(span);
  let run = 0;
  for (let k = 1; k * 0.02 <= Math.abs(span); k += 1) { if (classAt(l, t + k * step) === BREATH) { run += 1; if (run >= 3) return true; } else run = 0; }
  return false;
}

/** The lane with only the notes that can touch [lo, hi] (session time). */
const around = (l: Lane, lo: number, hi: number): Lane => ({ ...l, notes: l.notes.filter((n) => l.take.at + n.note.pre <= hi + 0.1 && l.take.at + n.note.end >= lo - 0.1) });

/**
 * The best cut from lane `a` into lane `b` within [lo, hi] (session time), with its price in points: by its place (silence, the gap
 * before a stop, beside a breath, a noisy consonant, any other), the jump in level and colour between the two takes there, and a breath
 * cut in two or kept twice. Never inside a vowel of either take: a held note is not cut, whatever the scores say. `not`: another place
 * than this one (at least 60 ms away).
 */
function cut(left: Lane, right: Lane, lo: number, hi: number, not?: number): CutPoint | null {
  /* Only the notes around the window: every step asks where it falls, and a take holds hundreds. */
  const a = around(left, lo, hi), b = around(right, lo, hi);
  let best: CutPoint | null = null, bestSort = Infinity;
  const fa = a.take.analysis.features, fb = b.take.analysis.features;
  const P = REGIE.cutPlace;
  for (let t = lo; t <= hi + 1e-9; t += STEP) {
    if (t - 0.015 < b.take.at || t + 0.015 > a.take.at + a.take.analysis.duration) continue;
    if (not !== undefined && Math.abs(t - not) < 0.06) continue;
    const pa = placeOf(a, t), pb = placeOf(b, t);
    if (pa === 'vowel' || pb === 'vowel') continue;
    const la = levelAt(a, t), lb = levelAt(b, t), ca = classAt(a, t), cb = classAt(b, t);
    const quiet = la < a.floor + 10 && lb < b.floor + 10;
    const inside = pa === 'consonant' || pb === 'consonant';
    const place: CutPoint['place'] = inside ? (ca === UNVOICED && cb === UNVOICED ? 'noisy' : 'other')
      : quiet ? 'silence' : beforeStop(a, t) || beforeStop(b, t) ? 'stop' : ca === BREATH || cb === BREATH ? 'breath' : ca === UNVOICED || cb === UNVOICED ? 'noisy' : 'other';
    let cost: number = P[place];
    if (!quiet) {
      const ia = frameOf(a, t), ib = frameOf(b, t);
      const colour = Math.abs(10 * Math.log10(Math.max(1e-6, fa.hf[ia] ?? 0)) - 10 * Math.log10(Math.max(1e-6, fb.hf[ib] ?? 0)));
      cost += Math.min(3, Math.abs(la - lb) / 6) + Math.min(2, colour / 10);
    }
    /* A breath cut in two, one kept twice (the old take's before the cut, the new one's after it). */
    if (ca === BREATH || cb === BREATH) cost += REGIE.breathCost;
    const sort = cost + Math.max(0, Math.max(la, lb) + 90) / 40;
    if (sort >= bestSort - 1e-9) continue;
    if (breathNear(a, t, -0.6) && breathNear(b, t, 0.6)) cost += REGIE.breathCost;
    const total = cost + Math.max(0, Math.max(la, lb) + 90) / 40;
    if (total < bestSort - 1e-9) { bestSort = total; best = { t: roundTo(t, 0.001), fadeMs: quiet ? 10 : 25, cost: roundTo(cost, 0.01), place }; }
  }
  return best;
}

/** Session-time span of a note of a lane. */
const span = (l: Lane, n: NoteEval) => ({ pre: l.take.at + n.note.pre, start: l.take.at + n.note.start, end: l.take.at + n.note.end });

/** A stretch whose segments never change by themselves: chosen by the singer, or kept. */
export interface LockedSpan {
  readonly from: number;
  readonly to: number;
  readonly segments: readonly CompSegment[];
}

export interface CompOptions {
  readonly thresholds?: Thresholds;
  readonly weights?: Weights;
  /** What one more cut must win in score points (default `REGIE.switchCost`, times the singer's preference). */
  readonly switchCost?: number;
  readonly locked?: readonly LockedSpan[];
  /** Phrases that must be sung by this take (an answer, a remedy): the cuts around it are found as always. */
  readonly only?: readonly { readonly from: number; readonly to: number; readonly take: string }[];
}

/** Segments with the stretch [from, to) played by `inner` (segments of the same time line): cut out, put in, joined. Pure. */
export function overlaySpan(segments: readonly CompSegment[], inner: readonly CompSegment[], from: number, to: number): CompSegment[] {
  const out: CompSegment[] = [];
  for (const s of segments) {
    if (s.to <= from || s.from >= to) { out.push(s); continue; }
    if (s.from < from) out.push({ ...s, to: from });
    if (s.to > to) out.push({ ...s, from: to });
  }
  for (const s of inner) {
    const a = Math.max(from, s.from), b = Math.min(to, s.to);
    if (b > a) out.push({ ...s, from: a, to: b });
  }
  out.sort((x, y) => x.from - y.from);
  const joined: CompSegment[] = [];
  for (const s of out) {
    const top = joined[joined.length - 1];
    if (top !== undefined && top.take === s.take && Math.abs(top.to - s.from) < 1e-6) joined[joined.length - 1] = { ...top, to: s.to };
    else joined.push(s);
  }
  return joined;
}

const lanesOf = (takes: readonly CompTake[], th: Thresholds, w: Weights): Lane[] =>
  takes.map((take) => ({ take, notes: evalNotes(take.analysis, th, w), floor: noiseFloorDb(take.analysis.features, take.analysis.align.notes) || -90 }));

/** The take that plays most of [from, to) in these segments. */
export function mainTake(segments: readonly CompSegment[], from: number, to: number): string | null {
  const share = new Map<string, number>();
  for (const s of segments) { const o = Math.min(s.to, to) - Math.max(s.from, from); if (o > 0) share.set(s.take, (share.get(s.take) ?? 0) + o); }
  return [...share].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * THE CHOICE: the best take per phrase over the whole voice (see the header). Starts from the best complete take (the base) and leaves
 * it only where another is clearly better: every change of take costs points (its cut, measured between the two takes; the tone of
 * the other take), every phrase away from the base a little. Takes matched to the wrong place are left out. A phrase the singer chose
 * or keeps (`locked`) stays exactly as it is, and the rest is chosen around it. Says for every phrase the next best take and how far
 * behind it is sung.
 */
export function planComp(takes: readonly CompTake[], phrases: readonly Phrase[], options: CompOptions = {}): CompPlan {
  if (takes.length === 0) return { segments: [], base: null, choices: [] };
  const w = options.weights ?? DEFAULT_WEIGHTS;
  const matched = takes.filter((t) => matchOf(t.analysis).ok);
  const lanes = lanesOf(matched.length > 0 ? matched : takes, options.thresholds ?? SOLO_THRESHOLDS, w);
  const sorted = [...phrases].sort((x, y) => x.from - y.from);
  const scores = sorted.map((p, i) => lanes.map((l) => phraseScore(i, p, l.notes, l.take.at, l.take.analysis.duration, w)));
  if (sorted.length === 0) {
    const l = lanes[0]!;
    return { segments: [{ take: l.take.id, from: l.take.at, to: l.take.at + l.take.analysis.duration, fadeMs: 10 }], base: l.take.id, choices: [] };
  }
  const N = sorted.length, K = lanes.length, NEVER = -1e6;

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
    if (own.notes.length === 0 || own.aspects.missing === 0) return NEVER;
    if (own.missing.length === 0) return own.value;
    const patches = own.missing.map((t) => donorOf(t, k)).filter((x) => x !== null);
    const p = sorted[i]!;
    const notes = [...inPhrase(lanes[k]!.notes, p, lanes[k]!.take.at).notes, ...patches.map((x) => x.note)];
    const expected = Math.max(1, p.targets.length);
    const share = (expected - (own.missing.length - patches.length)) / expected;
    return Math.max(own.value, baseOf(notes, w, true) * share * share - own.cost - 3 * patches.length * w.cut);
  };
  const value = sorted.map((_, i) => lanes.map((_l, k) => worth(i, k)));

  /* The base: the best take among those that hold (nearly) everything. */
  const holds = lanes.map((_, k) => value.filter((v) => v[k]! > NEVER / 2).length);
  const most = Math.max(...holds);
  let base = 0, baseMean = -Infinity;
  lanes.forEach((_, k) => {
    if (holds[k]! < 0.8 * most) return;
    let s = 0, d = 0;
    sorted.forEach((p, i) => { if (value[i]![k]! > NEVER / 2) { const len = Math.max(0.1, p.to - p.from); s += value[i]![k]! * len; d += len; } });
    if (d > 0 && s / d > baseMean + 1e-9) { baseMean = s / d; base = k; }
  });

  /* Locked phrases: only the take that plays them now. */
  const locked = options.locked ?? [];
  const lockAt = (p: Phrase): LockedSpan | undefined => locked.find((x) => x.from < p.to - 0.01 && x.to > p.from + 0.01);
  const lockOf = (p: Phrase): number | null => {
    const wish = options.only?.find((x) => x.from < p.to - 0.01 && x.to > p.from + 0.01);
    if (wish !== undefined) { const k = lanes.findIndex((x) => x.take.id === wish.take); if (k >= 0) return k; }
    const l = lockAt(p);
    if (l === undefined) return null;
    const id = mainTake(l.segments, p.from, p.to);
    const k = lanes.findIndex((x) => x.take.id === id);
    return k >= 0 ? k : null;
  };
  const here = sorted.map((p, i) => {
    const only = lockOf(p);
    return lanes.map((_, k) => (only !== null ? (k === only ? 0 : NEVER) : value[i]![k]! - (k === base ? 0 : REGIE.awayCost)));
  });

  /* What a change of take costs at every border: its best cut, and how different the two takes sound. */
  const tones = lanes.map((l) => toneOf(l.take.analysis));
  const change = (options.switchCost ?? REGIE.switchCost) * w.cut;
  const between = lanes.map((_, j) => lanes.map((_l, k) => (j === k ? 0 : change + REGIE.toneCost * Math.max(0, toneDistance(tones[j]!, tones[k]!) - 0.4))));
  /* Where the lane may change before phrase i: between the phrases, and never inside a locked one. */
  const window = (i: number): [number, number] => {
    const before = i > 0 ? lockAt(sorted[i - 1]!) : undefined, own = lockAt(sorted[i]!);
    return [Math.max((i > 0 ? sorted[i - 1]!.to : sorted[i]!.from - 1.5) - 0.15, before?.to ?? -Infinity), Math.min(sorted[i]!.from + 0.05, own?.from ?? Infinity)];
  };
  const step = sorted.map((_, i) => lanes.map((a, j) => lanes.map((b, k) => {
    if (i === 0 || j === k) return 0;
    const c = cut(a, b, ...window(i));
    /* No clean cut (a place that ends in the middle of a legato): one take sings on. Dearer than any gain, cheaper than silence. */
    return between[j]![k]! + (c === null ? 1e5 : c.cost * w.cut);
  })));

  /* The best path through all phrases. */
  const left: number[][] = [], from: number[][] = [];
  for (let i = 0; i < N; i += 1) {
    left.push([]); from.push([]);
    for (let k = 0; k < K; k += 1) {
      if (i === 0) { left[0]!.push(here[0]![k]!); from[0]!.push(-1); continue; }
      let bv = -Infinity, bk = 0;
      for (let j = 0; j < K; j += 1) { const v = left[i - 1]![j]! - step[i]![j]![k]!; if (v > bv + 1e-9) { bv = v; bk = j; } }
      left[i]!.push(bv + here[i]![k]!); from[i]!.push(bk);
    }
  }
  const pick: number[] = new Array<number>(N).fill(0);
  let last = 0;
  for (let k = 1; k < K; k += 1) if (left[N - 1]![k]! > left[N - 1]![last]!) last = k;
  for (let i = N - 1; i >= 0; i -= 1) { pick[i] = last; last = from[i]![last]!; }
  const choices: PhraseChoice[] = sorted.map((p, i) => {
    /* How sure: by how much this take is sung better here than the next best one, not what the cuts around it cost (a take kept only
       to save a cut is an unsure choice, however firm the path). */
    let rival = -1;
    for (let k = 0; k < K; k += 1) if (k !== pick[i] && value[i]![k]! > NEVER / 2 && (rival < 0 || value[i]![k]! > value[i]![rival]!)) rival = k;
    const id = lanes[pick[i]!]!.take.id;
    if (lockOf(p) !== null || rival < 0) return { take: id, rival: rival < 0 ? null : lanes[rival]!.take.id, margin: 100, confidence: 1 };
    const margin = roundTo(Math.max(0, value[i]![pick[i]!]! - value[i]![rival]!), 0.1);
    return { take: id, rival: lanes[rival]!.take.id, margin, confidence: roundTo(margin / (margin + REGIE.marginHalf), 0.01) };
  });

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
  for (let i = 0; i < N; i += 1) {
    const p = sorted[i]!, k = pick[i]!, own = scores[i]![k]!, lane = lanes[k]!;
    if (!switchTo(k, ...window(i))) {
      /* The take before has nothing here: a plain cut where the place begins, rather than silence. */
      const t = Math.max(curFrom + 0.03, p.from - 0.02);
      segments.push({ take: lanes[curLane]!.take.id, from: curFrom, to: t, fadeMs: curFade });
      curLane = k; curFrom = t; curFade = 25;
    }
    if (lockAt(p) !== undefined) continue;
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
  /* A locked stretch keeps its segments to the sample. */
  let done = segments.filter((s) => s.to > s.from);
  for (const l of locked) done = overlaySpan(done, l.segments, l.from, l.to);
  return { segments: done, base: lanes[base]!.take.id, choices };
}

/** The best take per phrase as a comp (`planComp`). `phrases` are session-time phrases (`phrasesOf`, `phrasesFromNotes`). */
export function autoComp(takes: readonly CompTake[], phrases: readonly Phrase[], options: CompOptions = {}): Comp {
  return { segments: planComp(takes, phrases, options).segments, auto: true };
}

/** The best cut from take `a` into take `b` in a session-time window (`cut`), and with `not` the next best place. */
export function cutBetween(a: CompTake, b: CompTake, lo: number, hi: number, not?: number): CutPoint | null {
  const [x, y] = lanesOf([a, b], SOLO_THRESHOLDS, DEFAULT_WEIGHTS);
  return cut(x!, y!, lo, hi, not);
}

export interface Patched { readonly segments: CompSegment[]; readonly cost: number; readonly from: number; readonly to: number }

/**
 * A STRETCH FROM ANOTHER TAKE: [from, to) (a place, a word, a note) played by `donor`, with a clean cut before it and one back after it,
 * never inside a vowel. The nearest clean place on each side counts, beside the stretch first and then farther out (a legato has none
 * in between), over every take that plays there now; at the very beginning and end of the voice none is needed. The answer says from
 * where to where the donor plays. Null when there is no clean place within the limits [lo, hi].
 */
export function patchPart(takes: readonly CompTake[], segments: readonly CompSegment[], donor: string, from: number, to: number, lo: number, hi: number): Patched | null {
  const lanes = new Map(lanesOf(takes, SOLO_THRESHOLDS, DEFAULT_WEIGHTS).map((l) => [l.take.id, l])), d = lanes.get(donor);
  const now = mainTake(segments, from, to), begin = segments[0]?.from ?? 0, stop = segments[segments.length - 1]?.to ?? 0;
  if (d === undefined || now === null || now === donor) return null;
  /* Where the singing begins and ends in the takes that play: a donor that holds that end needs no cut there. */
  const last = d.take.at + d.take.analysis.duration, all = segments.flatMap((s) => { const l = lanes.get(s.take); return l === undefined ? [] : l.notes.map((n) => span(l, n)).filter((n) => n.end > s.from && n.pre < s.to); });
  const firstSung = Math.min(from, ...all.map((n) => n.pre)), lastSung = Math.max(to, ...all.map((n) => n.end));
  /** The best clean cut in [a, b]: into the donor, or back out of it; where the donor plays already there is nothing to cut. */
  const within = (a: number, b: number, into: boolean): CutPoint | null => {
    let best: CutPoint | null = null;
    for (const s of segments) {
      const p = Math.max(a, s.from + 0.03), q = Math.min(b, s.to - 0.01);
      if (q <= p) continue;
      if (s.take === donor) { const t = into ? Math.min(b, s.to) : Math.max(a, s.from); if (into ? t < from : t > to) return { t, fadeMs: s.fadeMs, cost: 0, place: 'silence' }; continue; }
      const l = lanes.get(s.take), c = l === undefined ? null : into ? cut(l, d, p, q) : cut(d, l, p, q);
      if (c !== null && c.cost < REGIE.cutPlace.other && (best === null || c.cost < best.cost)) best = c;
    }
    return best;
  };
  const search = (into: boolean): CutPoint | null => {
    for (const reach of [0.4, 1, 2, 4, 8, 16, 32, 1e4]) {
      const a = into ? Math.max(lo, from - reach) : to - 0.05, b = into ? from + 0.05 : Math.min(hi, to + reach);
      const c = b > a ? within(a, b, into) : null;
      if (c !== null) return c;
      if (into && a <= begin) return d.take.at <= firstSung ? { t: Math.max(begin, d.take.at), fadeMs: 10, cost: 0, place: 'silence' } : null;
      if (!into && b >= stop) return last >= lastSung ? { t: Math.min(stop, last), fadeMs: 10, cost: 0, place: 'silence' } : null;
      if (into ? a <= lo : b >= hi) return null;
    }
    return null;
  };
  const into = search(true), back = search(false);
  if (into === null || back === null || back.t - into.t < 0.05) return null;
  const out = overlaySpan(segments, [{ take: donor, from: into.t, to: back.t, fadeMs: into.fadeMs }], into.t, back.t);
  return { segments: out.map((s) => (Math.abs(s.from - back.t) < 1e-6 ? { ...s, fadeMs: back.fadeMs } : s)), cost: into.cost + back.cost, from: into.t, to: back.t };
}

/** The cut nearest to `at` moved to its next best place within [lo, hi]; null when there is none that is clean. */
export function recut(takes: readonly CompTake[], segments: readonly CompSegment[], at: number, lo: number, hi: number): { readonly segments: CompSegment[]; readonly cost: number; readonly was: number; readonly to: number } | null {
  let i = -1;
  segments.forEach((s, k) => { if (k > 0 && (i < 0 || Math.abs(s.from - at) < Math.abs(segments[i]!.from - at))) i = k; });
  const after = segments[i], before = segments[i - 1];
  if (after === undefined || before === undefined) return null;
  const a = takes.find((t) => t.id === before.take), b = takes.find((t) => t.id === after.take);
  if (a === undefined || b === undefined || a.id === b.id) return null;
  const c = cutBetween(a, b, Math.max(lo, before.from + 0.05), Math.min(hi, after.to - 0.05), after.from);
  if (c === null || c.cost >= REGIE.cutPlace.other) return null;
  return { segments: segments.map((s, k) => (k === i - 1 ? { ...s, to: c.t } : k === i ? { ...s, from: c.t, fadeMs: c.fadeMs } : s)), cost: c.cost,
    /* What the cut that is there now costs (no clean place right there: as much as an unclean one). */
    was: cutBetween(a, b, after.from - 0.02, after.from + 0.02)?.cost ?? REGIE.cutPlace.other, to: c.t
  };
}

/** Where a phrase of a take really lies: from its first consonant to the end of its last note (what a lock keeps to the sample). */
export function soundingSpan(notes: readonly { readonly start: number; readonly end: number }[], from: number, to: number): [number, number] {
  const mine = notes.filter((n) => n.end > from - 0.3 && n.start < to + 0.3);
  return [Math.min(from, ...mine.map((n) => n.start)) - 0.12, Math.max(to, ...mine.map((n) => n.end)) + 0.02];
}

/** Is there a clean place for a cut just before this note, as this take sings it? */
function joinsAt(l: Lane, n: NoteEval): boolean {
  const before = l.notes.reduce((m, x) => (x.note.start < n.note.start - 1e-6 ? Math.max(m, x.note.end) : m), -Infinity), at = l.take.at;
  if (!Number.isFinite(before)) return true;
  const c = cut(l, l, at + Math.max(before - 0.05, n.note.pre - 0.4), at + n.note.start);
  return c !== null && c.cost < REGIE.cutPlace.other;
}

/** Every phrase of every take with what a choice, a question or a retake needs to know (`dsp/regie/types.ts` `Facts`), and the choice. */
export function factsOf(takes: readonly CompTake[], phrases: readonly Phrase[], options: CompOptions = {}): Facts {
  const w = options.weights ?? DEFAULT_WEIGHTS;
  const lanes = lanesOf(takes, options.thresholds ?? SOLO_THRESHOLDS, w);
  const sorted = [...phrases].sort((x, y) => x.from - y.from);
  return {
    phrases: sorted.map((p, i) => ({
      from: p.from, to: p.to, targets: p.targets,
      takes: lanes.map((l) => {
        const s = phraseScore(i, p, l.notes, l.take.at, l.take.analysis.duration, w);
        const notes = inPhrase(l.notes, p, l.take.at).notes.map((n) => {
          const at = span(l, n);
          return {
            id: n.id, target: n.target, start: roundTo(at.start, 0.001), end: roundTo(at.end, 0.001), pre: roundTo(at.pre, 0.001), joins: joinsAt(l, n), score: n.score, aspects: n.aspects,
            cents: roundTo(n.signed.cents, 0.1), ms: roundTo(n.signed.ms, 0.5), sag: roundTo(n.signed.sag, 0.5), drift: roundTo(n.raw.drift, 0.5),
            snr: roundTo(n.raw.snr, 0.5), clips: n.raw.clips, levelDb: roundTo(n.signed.level, 0.1), sure: n.note.review !== true && n.note.confidence >= REGIE.unsureBelow
          };
        });
        return { take: l.take.id, sung: notes.length, missing: s.missing, score: s.score, repaired: s.repaired, cost: s.cost, value: s.value, aspects: s.aspects, fixedPitch: s.fixedPitch, notes };
      })
    })),
    takes: takes.map((t) => ({ id: t.id, at: t.at, duration: t.analysis.duration, tone: toneOf(t.analysis) ?? { level: -120, room: -120, high: 0, low: 0, sibilance: 0 }, match: matchOf(t.analysis) })),
    plan: planComp(takes, sorted, options)
  };
}
