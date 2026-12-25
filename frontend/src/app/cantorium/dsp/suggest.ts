/**
 * 2026-12-25 — THE SUGGESTIONS FOR ONE TAKE (documentation/CANTORIUM.md §3.1–3.3; order §0.3 "suggest, never force", §0.4 "natural
 * first"). Conservative: nothing is proposed that a listener would not hear as wrong, every suggestion says what and how much
 * (`reason.key` under `cantoriumWords.reason` with rounded values), how sure it is, and the edit that accepting it writes.
 *
 *   pitch     |center error| < pitchLeave → nothing; < pitchClear → mild; above → clear. The edit is a whole-note
 *             `centerOffsetCents = −error`: vibrato, scoops, overshoot and preparation stay. The error is the measure's, moved to the
 *             pitch of the note's body (`suggest/body.ts`: vibrato fitted out, a sag or fall at the end left out); a short note
 *             (< 0.2 s) is judged on the pitch it reaches after its glide. Notes marked for review, short notes (< 120 ms) and notes
 *             without a stable part get a pitch suggestion only when it is clear.
 *   drift     a held note (≥ 600 ms) wandering over more than 25 ct, or whose end sags (or rises) more than 20 ct slowly (built up
 *             over ≥ 130 ms) → `driftScale` 0.6 … 0.4 (never 0 by suggestion; the vibrato is a different component and stays).
 *   release   an accidental fall at a note's end that is not legato (≥ 30 ct below the body over 100–180 ms, while the note is
 *             still loud) → a fade of the fall's tail (region gain −9 dB; mild, clear from 60 ct); a deep fall at a phrase end
 *             (> 80 ct) is a style and is left alone (and so is a sag that deep there).
 *   timing    the vowel onset against the beat (timeLeave / timeClear) → `onsetShiftMs = −error`; at phrase ends the release against
 *             the written end, with the clear threshold as its leave threshold → `endShiftMs`. Vocal percussion: `vp-timing`.
 *             Both against where the take sits as a whole (`lagMs`, a sure `placement.ts` placement): a take-wide offset is one
 *             move of the take (the editor offers it), not a stretch of every note.
 *   level     a note more than 6 dB off its phrase's median, unless the score's dynamics explain it → `gainDb` = half the difference.
 *   problems  clipping, plosives, sibilance, breaths, noise (`suggest/regions.ts`), missing and extra notes, syllables
 *             (`suggest/lyrics.ts`).
 *
 * Thresholds come from the caller (`SOLO_THRESHOLDS`, or `STACK_THRESHOLDS` when the voice is stacked) — never guessed here. Ids are
 * stable for the same analysis (`<kind>:<note>`; regions `<kind>:<ms>`). Times are take-relative; `offset` places the take in the
 * session, whose time the targets use. Pure — runs in the analysis worker and in Node.
 */

import type { Alignment, F0Track, Features, NoteMeasure, NoteShape, SungNote, Suggestion, TargetNote, Thresholds, TrackRole } from './types';
import type { VoiceDoc } from '../store/model';
import { featureSuggestions } from './suggest/regions';
import { syllableSuggestions } from './suggest/lyrics';
import { dynamicRank, notePhrases, prevailingRank, targetPhrases } from './suggest/phrases';
import { clamp, median, roundTo } from './suggest/stats';
import { BODY_MIN_S, SAG_MIN_S, lateCenter, noteBody, sagOfBody, type NoteBody } from './suggest/body';
import { tendenciesOf } from './voiceProfile';

interface SuggestInput {
  readonly track: F0Track;
  readonly features: Features;
  readonly align: Alignment;
  readonly targets: readonly TargetNote[];
  readonly shapes: readonly NoteShape[];
  readonly measures: readonly NoteMeasure[];
  readonly role: TrackRole;
  readonly thresholds: Thresholds;
  /** Session time (s) of the take's first sample; the targets are in session time. Default 0. */
  readonly offset?: number;
  /** The singer's voice profile: a suggestion that matches a known tendency is surer. */
  readonly profile?: VoiceDoc | null;
  /** Where the take sits as a whole, ms (positive = late; a sure placement, `placement.ts`): timing is judged against it. Default 0. */
  readonly lagMs?: number;
}

/** One note with everything the rules read. */
interface Ctx {
  readonly note: SungNote;
  readonly shape: NoteShape | null;
  readonly m: NoteMeasure;
  readonly target: TargetNote | null;
  readonly dur: number;
  readonly phraseEnd: boolean;
  /** The prevailing dynamics mark of the phrase (rank), for the level rule. */
  readonly phraseRank: number | null;
  readonly unsure: boolean;
  readonly pitched: boolean;
  /** The body (`suggest/body.ts`) of a pitched note of at least 0.2 s. */
  readonly body: NoteBody | null;
  /** A shorter note: the pitch it reaches (NaN otherwise). */
  readonly late: number;
  /** The next note starts within 60 ms: the end glides into it. */
  readonly legatoOut: boolean;
}

/** A fall at the release counts from this depth (cents below the body) and this length (from its first fifth: a fall of ≥ 100 ms). */
const FALL_MIN = 30;
const FALL_MIN_S = 0.075;
/** Deeper than this at a phrase end, a fall is a style. */
const STYLE_FALL = 80;

const PITCH_TENDENCIES = new Set(['flatHighSustained', 'sharpHighSustained', 'flatLow', 'sharpLow', 'sharpLoud', 'flatSoft']);
const TIMING_TENDENCIES = new Set(['lateOnsets', 'earlyOnsets']);
const DRIFT_TENDENCIES = new Set(['sagEnds']);

/** The notes with their measures — given by the analysis, or derived here from the shapes and targets when one is missing; onsets
 *  and ends against the take's placement (`lagMs`). */
function contexts(input: SuggestInput): Ctx[] {
  const offset = input.offset ?? 0;
  const lag = input.lagMs ?? 0;
  const notes = input.align.notes;
  const shapes = new Map(input.shapes.map((s) => [s.id, s]));
  const measures = new Map(input.measures.map((m) => [m.id, m]));
  const targets = new Map(input.targets.map((t, i) => [t.index ?? i, t]));
  const targetOf = (n: SungNote): TargetNote | null => (n.target === null ? null : targets.get(n.target) ?? null);

  /* Phrases: from the score when the notes have targets, else from the gaps between the notes. */
  const phraseOf = new Map<string, number>();
  const lastOf = new Set<string>();
  const ranks: (number | null)[] = [];
  const byTarget = new Map<number, SungNote[]>();
  for (const n of notes) if (n.target !== null) byTarget.set(n.target, [...(byTarget.get(n.target) ?? []), n]);
  if (input.targets.length > 0) {
    targetPhrases(input.targets).forEach((phrase, p) => {
      ranks.push(prevailingRank(phrase.map((i) => input.targets[i]!.dynamic)));
      const sung = phrase.flatMap((i) => byTarget.get(input.targets[i]!.index ?? i) ?? []).sort((a, b) => a.start - b.start);
      for (const n of sung) phraseOf.set(n.id, p);
      const last = sung[sung.length - 1];
      if (last !== undefined) lastOf.add(last.id);
    });
  }
  const loose = notes.filter((n) => !phraseOf.has(n.id));
  const base = ranks.length;
  notePhrases(loose).forEach((phrase, p) => {
    ranks.push(null);
    for (const i of phrase) phraseOf.set(loose[i]!.id, base + p);
    lastOf.add(loose[phrase[phrase.length - 1]!]!.id);
  });

  /* Level against the phrase median, for notes whose measure is missing. */
  const phraseLevels = new Map<number, number[]>();
  for (const n of notes) {
    const lv = shapes.get(n.id)?.levelDb;
    if (lv !== undefined && lv > -100) phraseLevels.set(phraseOf.get(n.id)!, [...(phraseLevels.get(phraseOf.get(n.id)!) ?? []), lv]);
  }
  const phraseMedian = new Map([...phraseLevels].map(([p, v]) => [p, median(v)]));

  const pitchedTrack = input.role !== 'vp';
  const order = [...notes].sort((a, b) => a.start - b.start);
  const nextOf = new Map(order.map((n, i) => [n.id, order[i + 1] ?? null]));
  return notes.map((note) => {
    const shape = shapes.get(note.id) ?? null;
    const target = targetOf(note);
    let m = measures.get(note.id) ?? null;
    if (m === null) {
      const center = shape?.center ?? NaN;
      const pitched = target !== null && target.unpitched !== true && Number.isFinite(center);
      const lv = shape?.levelDb ?? -120;
      const med = phraseMedian.get(phraseOf.get(note.id)!) ?? lv;
      m = {
        id: note.id,
        pitchError: pitched ? center - target.midi * 100 : null,
        driftRange: shape?.driftRange ?? 0,
        sag: shape?.sag ?? 0,
        onsetMs: target === null ? null : (note.start - (target.start - offset)) * 1000,
        onsetBeats: null,
        endMs: target === null ? null : (note.end - (target.end - offset)) * 1000,
        levelDb: lv > -100 ? lv - med : 0
      };
    }
    if (lag !== 0) m = { ...m, onsetMs: m.onsetMs === null ? null : m.onsetMs - lag, endMs: m.endMs === null ? null : m.endMs - lag };
    const pitched = pitchedTrack && note.hit === undefined && target?.unpitched !== true && shape !== null && Number.isFinite(shape.center);
    const next = nextOf.get(note.id) ?? null;
    const dur = note.end - note.start;
    return {
      note, shape, m, target, dur,
      phraseEnd: lastOf.has(note.id),
      phraseRank: ranks[phraseOf.get(note.id) ?? -1] ?? null,
      unsure: note.review === true || note.confidence < 0.5,
      pitched,
      body: pitched && dur >= BODY_MIN_S ? noteBody(input.track, note, shape, next) : null,
      late: pitched && dur < BODY_MIN_S ? lateCenter(input.track, note) : NaN,
      legatoOut: next !== null && next.start - note.end < 0.06
    };
  });
}

/** The slow end deviation of a held note (negative = sags): the body's when it has one, else the measure's. */
function sagOf(c: Ctx): number {
  return c.body !== null ? sagOfBody(c.body) : c.m.sag;
}

/** The pitch error of the note's body (or of where a short note arrives), from the measure moved by the better center. */
function errorOf(c: Ctx): number | null {
  const e = c.m.pitchError;
  if (e === null || !Number.isFinite(e)) return null;
  if (c.shape === null || !Number.isFinite(c.shape.center)) return e;
  const own = c.body !== null ? c.body.center : c.late;
  return Number.isFinite(own) ? e + (own - c.shape.center) : e;
}

/** How much surer a suggestion is because the singer's profile knows this tendency. */
function boost(profile: VoiceDoc | null | undefined, c: Ctx, keys: ReadonlySet<string>): number {
  if (profile === null || profile === undefined || c.shape === null) return 1;
  const found = tendenciesOf(profile, { center: c.shape.center, dur: c.dur, pitchError: c.m.pitchError, onsetMs: c.m.onsetMs, levelDb: c.m.levelDb, sag: sagOf(c), into: c.shape.into });
  return found.some((k) => keys.has(k)) ? 1.15 : 1;
}

const conf = (x: number): number => roundTo(clamp(x, 0.05, 0.99), 0.01);

function pitchRule(input: SuggestInput, c: Ctx, free: boolean): Suggestion | null {
  if (!c.pitched) return null;
  const e = errorOf(c);
  if (e === null) return null;
  const { pitchLeave: leave, pitchClear: clear } = input.thresholds;
  const a = Math.abs(e);
  if (a < leave) return null;
  /* Free mode snaps to the nearest scale tone: far from it, the intended note is not known. */
  if (free && a > 45) return null;
  const strength = a >= clear ? 'clear' : 'mild';
  const short = c.dur < 0.12;
  const noStable = c.note.stable[1] - c.note.stable[0] < 0.05;
  if ((c.unsure || short || noStable) && strength !== 'clear') return null;
  let p = strength === 'clear' ? 0.8 + 0.15 * clamp((a - clear) / clear, 0, 1) : 0.5 + 0.3 * clamp((a - leave) / Math.max(1, clear - leave), 0, 1);
  p *= clamp(c.note.confidence, 0, 1);
  if (c.unsure) p *= 0.6;
  if (short || noStable) p *= 0.8;
  if (free) p *= 0.85;
  if (c.shape?.vibrato !== null && c.shape?.vibrato !== undefined && c.shape.vibrato.regularity < 0.5) p *= 0.9;
  p *= boost(input.profile, c, PITCH_TENDENCIES);
  const sagged = sagOf(c);
  const sag = c.shape !== null && c.dur >= 0.6 && sagged < -20;
  const key = `pitch${e < 0 ? 'Flat' : 'Sharp'}${c.unsure ? 'Unsure' : sag ? 'Sag' : ''}`;
  const values: Record<string, number> = { cents: Math.round(a) };
  if (sag && !c.unsure) values.sag = Math.round(Math.abs(sagged));
  return {
    id: `pitch:${c.note.id}`, note: c.note.id, kind: 'pitch', strength, confidence: conf(p), reason: { key, values },
    edit: { centerOffsetCents: roundTo(-e, 0.1) }, at: c.note.start, size: roundTo(a, 0.1)
  };
}

function driftRule(input: SuggestInput, c: Ctx): Suggestion | null {
  if (!c.pitched || c.shape === null || c.dur < 0.6) return null;
  const range = c.body?.range ?? c.m.driftRange, sag = sagOf(c);
  if (c.phraseEnd && sag < -STYLE_FALL) return null;
  const sagBad = Math.abs(sag) > 20, wander = range > 25;
  if (!sagBad && !wander) return null;
  const excess = Math.max(range - 25, Math.abs(sag) - 20, 0);
  const strength = range > 40 || Math.abs(sag) > 35 ? 'clear' : 'mild';
  if (c.unsure && strength !== 'clear') return null;
  const scale = roundTo(0.6 - 0.2 * clamp(excess / 30, 0, 1), 0.05);
  let p = (0.6 + 0.3 * clamp(excess / 30, 0, 1)) * clamp(c.note.confidence, 0, 1);
  if (c.unsure) p *= 0.6;
  p *= boost(input.profile, c, DRIFT_TENDENCIES);
  const reason: Suggestion['reason'] = sagBad
    ? { key: sag < 0 ? 'driftSag' : 'driftRise', values: { sag: Math.round(Math.abs(sag)) } }
    : { key: 'driftWander', values: { range: Math.round(range) } };
  return {
    id: `drift:${c.note.id}`, note: c.note.id, kind: 'drift', strength, confidence: conf(p), reason,
    edit: { driftScale: scale }, at: c.note.start, size: roundTo(sagBad ? Math.abs(sag) : range, 0.1)
  };
}

function releaseRule(input: SuggestInput, c: Ctx): Suggestion | null {
  if (!c.pitched || c.shape === null || c.unsure || c.legatoOut) return null;
  let depth: number, len: number, start: number;
  if (c.body !== null) {
    /* A slow deviation is the drift rule's. */
    if (c.body.endLen < FALL_MIN_S || c.body.endLen >= SAG_MIN_S) return null;
    depth = -c.body.endDev; len = c.body.endLen; start = c.body.endFrom;
  } else {
    if (c.shape.out.kind !== 'fall') return null;
    depth = -c.shape.out.depth; len = c.shape.out.end - c.shape.out.start; start = c.shape.out.start;
    if (len < 0.08) return null;
  }
  if (depth < FALL_MIN || (c.phraseEnd && depth > STYLE_FALL)) return null;
  /* Only while the note still sounds: a fall inside the fade-out is not heard. */
  const f = input.features, hop = f.hop;
  let s = 0, k = 0;
  for (let i = Math.floor(start / hop); i < Math.ceil((start + len / 2) / hop) && i < f.rmsDb.length; i += 1) { s += 10 ** (f.rmsDb[i]! / 10); k += 1; }
  const fallDb = k > 0 && s > 0 ? 10 * Math.log10(s / k) : -120;
  if (fallDb < c.shape.levelDb - 12) return null;
  const from = start + 0.35 * len;
  return {
    id: `release:${c.note.id}`, note: c.note.id, kind: 'release', strength: depth >= 2 * FALL_MIN ? 'clear' : 'mild',
    confidence: conf((depth >= 2 * FALL_MIN ? 0.6 : 0.5) * c.note.confidence),
    reason: { key: 'releaseFall', values: { cents: Math.round(depth), ms: Math.round(len * 1000) } }, edit: null,
    region: { id: `release:${c.note.id}`, from, to: c.note.end + 0.03, gainDb: -9 }, at: from, size: Math.round(depth)
  };
}

function timingRules(input: SuggestInput, c: Ctx): Suggestion[] {
  const out: Suggestion[] = [];
  const { timeLeave: leave, timeClear: clear } = input.thresholds;
  const vp = input.role === 'vp' || c.note.hit !== undefined;
  const on = c.m.onsetMs;
  if (on !== null && Number.isFinite(on) && Math.abs(on) >= leave) {
    const a = Math.abs(on);
    const strength = a >= clear ? 'clear' : 'mild';
    if (!c.unsure || strength === 'clear') {
      let p = (strength === 'clear' ? 0.8 + 0.15 * clamp((a - clear) / clear, 0, 1) : 0.5 + 0.3 * clamp((a - leave) / Math.max(1, clear - leave), 0, 1)) * clamp(c.note.confidence, 0, 1);
      if (c.unsure) p *= 0.6;
      p *= boost(input.profile, c, TIMING_TENDENCIES);
      const key = vp ? (on > 0 ? 'hitLate' : 'hitEarly') : on > 0 ? 'onsetLate' : 'onsetEarly';
      out.push({
        id: `${vp ? 'vp-timing' : 'timing'}:${c.note.id}`, note: c.note.id, kind: vp ? 'vp-timing' : 'timing', strength, confidence: conf(p),
        reason: { key, values: { ms: Math.round(a) } }, edit: { onsetShiftMs: roundTo(-on, 0.5) }, at: c.note.start, size: roundTo(a, 0.1)
      });
    }
  }
  /* Releases at phrase ends: the end is measured less sharply than an onset, so its leave threshold is the clear one. */
  const end = c.m.endMs;
  if (!vp && c.phraseEnd && end !== null && Number.isFinite(end) && Math.abs(end) >= clear && !c.unsure) {
    const a = Math.abs(end);
    const strength = a >= 2 * clear ? 'clear' : 'mild';
    out.push({
      id: `timing:${c.note.id}:end`, note: c.note.id, kind: 'timing', strength,
      confidence: conf((strength === 'clear' ? 0.75 : 0.5) * clamp(c.note.confidence, 0, 1)),
      reason: { key: end > 0 ? 'endLate' : 'endEarly', values: { ms: Math.round(a) } }, edit: { endShiftMs: roundTo(-end, 0.5) },
      at: c.note.end, size: roundTo(a, 0.1)
    });
  }
  return out;
}

function levelRule(c: Ctx): Suggestion | null {
  if (!c.pitched || c.dur < 0.15 || c.unsure) return null;
  const lv = c.m.levelDb;
  if (!Number.isFinite(lv) || Math.abs(lv) < 6) return null;
  /* A louder (softer) mark on this note than the phrase's prevailing one explains the difference. */
  const own = dynamicRank(c.target?.dynamic);
  if (own !== null && c.phraseRank !== null && own !== c.phraseRank && Math.sign(own - c.phraseRank) === Math.sign(lv)) return null;
  const a = Math.abs(lv);
  return {
    id: `level:${c.note.id}`, note: c.note.id, kind: 'level', strength: a >= 10 ? 'clear' : 'mild',
    confidence: conf((0.55 + 0.3 * clamp((a - 6) / 6, 0, 1)) * clamp(c.note.confidence, 0, 1)),
    reason: { key: lv > 0 ? 'levelLoud' : 'levelSoft', values: { db: roundTo(a, 0.5) } }, edit: { gainDb: roundTo(-lv / 2, 0.5) },
    at: c.note.start, size: roundTo(a, 0.1)
  };
}

/** Target notes that were not sung, and sung material the score does not have. */
function scoreRules(input: SuggestInput): Suggestion[] {
  const out: Suggestion[] = [];
  const offset = input.offset ?? 0;
  const targets = new Map(input.targets.map((t, i) => [t.index ?? i, t]));
  for (const i of input.align.missing) {
    const t = targets.get(i);
    if (t === undefined) continue;
    const syllable = t.lyric?.trim();
    out.push({
      id: `missing:t${i}`, note: null, kind: 'missing', strength: 'clear', confidence: conf(0.6 + 0.35 * input.align.confidence),
      reason: syllable ? { key: 'missingSyllable', values: { bar: t.measure, syllable } } : { key: 'missing', values: { bar: t.measure } },
      edit: null, at: t.start - offset, size: Math.round((t.end - t.start) * 1000)
    });
  }
  for (const n of input.align.notes) {
    if (n.target !== null || !n.id.startsWith('x')) continue;
    const len = Math.round((n.end - n.pre) * 1000);
    out.push({
      id: `extra:${n.id}`, note: n.id, kind: 'extra', strength: len >= 150 ? 'clear' : 'mild', confidence: conf(0.8 * n.confidence),
      reason: { key: 'extra', values: { ms: len } }, edit: null, at: n.pre, size: len
    });
  }
  return out;
}

/** The suggestions for one take (order §3.1–3.2): conservative, each with its reason, confidence and the edit it would write. */
export function suggest(input: SuggestInput): Suggestion[] {
  const ctxs = contexts(input);
  const free = input.align.method === 'free';
  const out: Suggestion[] = [];
  for (const c of ctxs) {
    const one = [pitchRule(input, c, free), driftRule(input, c), releaseRule(input, c), levelRule(c)];
    for (const s of one) if (s !== null) out.push(s);
    out.push(...timingRules(input, c));
  }
  out.push(...scoreRules(input));
  const levels = input.shapes.map((s) => s.levelDb).filter((x) => x > -100);
  out.push(...featureSuggestions(input.features, input.align.notes, levels.length > 0 ? median(levels) : NaN, input.role !== 'vp'));
  if (input.role !== 'vp') out.push(...syllableSuggestions(input.features, input.align.notes, new Map(input.targets.map((t, i) => [t.index ?? i, t]))));
  return out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
