/**
 * 2026-12-25 — THE TEMPO MAP AND THE VOICES IN SECONDS (documentation/MUSIC.md, "Tempo map"). A score's times are quarter notes;
 * its tempo is piecewise constant (`TempoPoint`: quarters per minute from `at` on), so seconds ↔ quarters is exact both ways. Beats
 * count in the time signature's beat: the denominator, or a dotted beat in compound meters (6/8 has 2 beats, 9/8 3, 12/8 4). A
 * pickup measure (the first, shorter than its time signature) ends on the last beat. `timedNotes` gives what a singer is expected
 * to sing: ties merged, rests left out, grace notes sounding just before their main note. Pure.
 */

import type { Measure, Score, ScoreNote, ScoreVoice, TempoPoint, TimeSignature, TimedNote } from './score';

const EPS = 1e-9;

interface Table { readonly at: Float64Array; readonly bpm: Float64Array; readonly sec: Float64Array }
const tables = new WeakMap<readonly TempoPoint[], Table>();

/** The tempo map as arrays, with the seconds at every point (cached per map). Before the first point its tempo holds. */
function tableOf(tempo: readonly TempoPoint[]): Table {
  const hit = tables.get(tempo);
  if (hit !== undefined) return hit;
  const pts = tempo.filter((p) => Number.isFinite(p.at) && Number.isFinite(p.bpm) && p.bpm > 0).sort((a, b) => a.at - b.at);
  if (pts.length === 0) pts.push({ at: 0, bpm: 120 });
  const n = pts.length;
  const at = new Float64Array(n);
  const bpm = new Float64Array(n);
  const sec = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    at[i] = pts[i]!.at;
    bpm[i] = pts[i]!.bpm;
    sec[i] = i === 0 ? (at[0]! * 60) / bpm[0]! : sec[i - 1]! + ((at[i]! - at[i - 1]!) * 60) / bpm[i - 1]!;
  }
  const table = { at, bpm, sec };
  tables.set(tempo, table);
  return table;
}

/** The last index with `arr[i] ≤ x` (0 when x is before the first). */
function lastAtOrBefore(arr: Float64Array, x: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid]! <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Seconds at a position in quarter notes on a tempo map (quarter 0 = 0 s). */
function secondsOnMap(tempo: readonly TempoPoint[], quarters: number): number {
  const t = tableOf(tempo);
  const i = lastAtOrBefore(t.at, quarters);
  return t.sec[i]! + ((quarters - t.at[i]!) * 60) / t.bpm[i]!;
}

/** Quarter notes at a time in seconds on a tempo map — the exact inverse of `secondsOnMap`. */
export function quartersOnMap(tempo: readonly TempoPoint[], seconds: number): number {
  const t = tableOf(tempo);
  const i = lastAtOrBefore(t.sec, seconds);
  return t.at[i]! + ((seconds - t.sec[i]!) * t.bpm[i]!) / 60;
}

/** Seconds at a position in quarter notes (the tempo map), and back. */
export function secondsAt(score: Score, quarters: number): number { return secondsOnMap(score.tempo, quarters); }
export function quartersAt(score: Score, seconds: number): number { return quartersOnMap(score.tempo, seconds); }

const tempoAt = (tempo: readonly TempoPoint[], quarters: number): number => { const t = tableOf(tempo); return t.bpm[lastAtOrBefore(t.at, quarters)]!; };

/** The beat of a time signature: its length in quarters and the beats in a bar (compound meters count dotted beats). */
function beatOfSignature(ts: TimeSignature | undefined): { readonly unit: number; readonly perBar: number; readonly bar: number } {
  const beats = ts?.beats ?? 4;
  const beatType = ts?.beatType ?? 4;
  const bar = (beats * 4) / beatType;
  const compound = beatType >= 8 && beats > 3 && beats % 3 === 0;
  return compound ? { unit: (12 / beatType), perBar: beats / 3, bar } : { unit: 4 / beatType, perBar: beats, bar };
}

/** The time signature in force in a measure (by its 1-based index). */
function signatureOf(score: Score, measure: number): TimeSignature | undefined {
  let ts: TimeSignature | undefined;
  for (const t of score.times) { if (t.measure <= measure) ts = t; else break; }
  return ts ?? score.times[0];
}

/** The measure that holds a position (the last one before the end; the first before the start). */
function measureOf(score: Score, quarters: number): Measure | undefined {
  const ms = score.measures;
  if (ms.length === 0) return undefined;
  let lo = 0;
  let hi = ms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ms[mid]!.start <= quarters + EPS) lo = mid;
    else hi = mid - 1;
  }
  return ms[lo];
}

/** How far a pickup's first beat lies before its measure start (0 for full measures). */
const pickupShift = (m: Measure, bar: number): number => (m.index === 1 && m.length < bar - EPS ? bar - m.length : 0);

/** Measure (1-based index), its printed label and the fractional 1-based beat of a position. */
export function beatOf(score: Score, quarters: number): { readonly measure: number; readonly label: string; readonly beat: number } {
  const m = measureOf(score, quarters);
  if (m === undefined) return { measure: 1, label: '1', beat: 1 + quarters };
  const b = beatOfSignature(signatureOf(score, m.index));
  return { measure: m.index, label: m.label, beat: 1 + (quarters - m.start + pickupShift(m, b.bar)) / b.unit };
}

/**
 * The beats from `fromQ` to `toQ` (quarters, end excluded); `accent` on the first beat of a bar. After the last measure the last
 * time signature goes on, so a click can run past the end of the score.
 */
export function beatGrid(score: Score, fromQ: number, toQ: number): { readonly q: number; readonly accent: boolean }[] {
  const out: { q: number; accent: boolean }[] = [];
  const from = Math.max(0, fromQ);
  const push = (start: number, length: number, ts: TimeSignature | undefined, pickup: boolean): void => {
    const b = beatOfSignature(ts);
    const shift = pickup ? b.bar - length : 0;
    const first = Math.max(0, Math.ceil((from - start + shift) / b.unit - EPS));
    for (let k = first; ; k++) {
      const q = start - shift + k * b.unit;
      if (q >= start + length - EPS || q >= toQ - EPS) break;
      if (q < start - EPS) continue;
      out.push({ q, accent: !pickup && k % b.perBar === 0 });
    }
  };
  let end = 0;
  for (const m of score.measures) {
    end = m.start + m.length;
    if (end <= from + EPS) continue;
    if (m.start >= toQ - EPS) return out;
    const ts = signatureOf(score, m.index);
    push(m.start, m.length, ts, pickupShift(m, beatOfSignature(ts).bar) > 0);
  }
  const last = score.times[score.times.length - 1];
  const bar = beatOfSignature(last).bar;
  for (let start = end; start < toQ - EPS; start += bar) if (start + bar > from + EPS) push(start, bar, last, false);
  return out;
}

/**
 * The count-in before `from` (seconds): `bars` whole bars of the time signature and tempo in force at `from`, ending at `from` —
 * its length in seconds and its beats (`t` relative to `from`, negative), the first beat of each bar accented. Start a take on a
 * bar line for a musical count-in.
 */
export function countIn(score: Score, from: number, bars: number): { readonly seconds: number; readonly beats: readonly { readonly t: number; readonly accent: boolean }[] } {
  if (!(bars > 0)) return { seconds: 0, beats: [] };
  const q = quartersAt(score, Math.max(0, from));
  const m = measureOf(score, q);
  const b = beatOfSignature(m === undefined ? score.times[0] : signatureOf(score, m.index));
  const beat = (b.unit * 60) / tempoAt(score.tempo, q);
  const count = Math.round(bars * b.perBar);
  const beats: { t: number; accent: boolean }[] = [];
  for (let k = 0; k < count; k++) beats.push({ t: (k - count) * beat, accent: k % b.perBar === 0 });
  return { seconds: count * beat, beats };
}

/** Every voice of the score: the pitched parts' voices first in score order, then the percussion parts' voices. */
export function voicesOf(score: Score): ScoreVoice[] {
  const out: ScoreVoice[] = [];
  for (const p of score.parts) if (!p.percussion) out.push(...p.voices);
  for (const p of score.parts) if (p.percussion) out.push(...p.voices);
  return out;
}

/** What a grace note may take from its main note: 1/8 of it, at most 60 ms; a run of graces at most half of it. */
const GRACE_SHARE = 1 / 8;
const GRACE_MAX_S = 0.06;

/**
 * The sounding notes of one voice in seconds, ties merged, rests left out. A tied note keeps the id, lyric and dynamic of its
 * first note; melisma notes (no lyric of their own) have neither lyric nor syllabic. Grace notes sound on the beat and take their
 * time from the main note after them (which then starts later; `measure` and `beat` stay where the notes are written); a grace
 * note before a rest or at the end is dropped. A chord counts with its top note. `index` is the position in the returned list.
 */
export function timedNotes(score: Score, partId: string, voice: string): TimedNote[] {
  const v = score.parts.find((p) => p.id === partId)?.voices.find((x) => x.voice === voice);
  if (v === undefined) return [];
  const notes = v.notes;
  const out: TimedNote[] = [];
  let graces: ScoreNote[] = [];
  const emit = (n: ScoreNote, start: number, end: number, mark?: ScoreNote['breakAfter']): void => {
    const b = beatOf(score, n.start);
    const t: { -readonly [K in keyof TimedNote]: TimedNote[K] } = {
      id: n.id, index: out.length, start, end, startQ: quartersAt(score, start), endQ: quartersAt(score, end), midi: n.midi!, measure: b.measure, beat: b.beat
    };
    if (n.lyric !== undefined) { t.lyric = n.lyric.text; t.syllabic = n.lyric.syllabic; }
    if (n.dynamic !== undefined) t.dynamic = n.dynamic;
    if (n.unpitched === true) t.unpitched = true;
    if (mark !== undefined) t.breakAfter = mark;
    out.push(t);
  };
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i]!;
    if (n.midi === null) { graces = []; continue; }
    if (n.grace === true) { graces.push(n); continue; }
    let endQ = n.start + n.duration;
    let tie = n.tieStart;
    let mark = n.breakAfter;
    while (tie) {
      const next = notes[i + 1];
      if (next === undefined || next.grace === true || next.midi !== n.midi || Math.abs(next.start - endQ) > 1e-6) break;
      endQ = next.start + next.duration;
      tie = next.tieStart;
      mark = next.breakAfter;
      i++;
    }
    let start = secondsAt(score, n.start);
    const end = secondsAt(score, endQ);
    if (graces.length > 0) {
      const g = Math.min((end - start) * GRACE_SHARE, GRACE_MAX_S, (end - start) / (2 * graces.length));
      for (const gn of graces) { emit(gn, start, start + g); start += g; }
      graces = [];
    }
    emit(n, start, end, mark);
  }
  return out;
}
