/**
 * 2026-12-25 — WHAT THE ROLL DRAWS OF A TAKE (documentation/CANTORIUM.md "Editor"): its notes as edited (splits and merges applied,
 * timing edits and the double's warp moved through the time map), the body pitch of each note (its center plus the correction), its
 * target, and the pitch curve with the deviation bin of every frame against the target of the note it lies in. Everything here is
 * in SESSION time (the analysis is take-relative: `+ take.at`). The corrected curve (the preview) is the original plus the worker's
 * `delta`, on the mapped time line. Pure.
 */

import { applySplits } from '../../dsp/editList';
import type { EditList, NoteShape, SungNote, TakeAnalysis, TargetNote, Tier, VpKind } from '../../dsp/types';
import { noteTargets } from '../../analysis/inputs';
import { DEV_BINS, devBin } from './deviation';
import type { DrawnNote } from './view';

/** Outside every note: drawn quietly. */
export const OUTSIDE = DEV_BINS;
/** The stretch a curve colour averages over (s): about one vibrato cycle. */
const SMOOTH = 0.18;

export interface NoteBox extends DrawnNote {
  readonly take: string;
  readonly id: string;
  /** The vowel onset and the stable part (session s, moved like the note). */
  readonly start: number;
  readonly stable: readonly [number, number];
  /** The note's own center before any correction (cents; NaN: no pitch). */
  readonly center: number;
  readonly target: number | null;
  readonly syllable: string | null;
  readonly edited: boolean;
  readonly byHand: boolean;
  readonly review: boolean;
  readonly hit: VpKind | null;
  readonly tier: Tier | null;
}

interface TimeMapLike { readonly src: ArrayLike<number>; readonly dst: ArrayLike<number> }

/** A time through a piecewise linear map (take seconds → rendered seconds); outside the anchors it moves by the nearest end's shift. */
export function mapTime(map: TimeMapLike | null, t: number): number {
  if (map === null || map.src.length === 0) return t;
  const n = map.src.length;
  if (t <= map.src[0]!) return t + (map.dst[0]! - map.src[0]!);
  if (t >= map.src[n - 1]!) return t + (map.dst[n - 1]! - map.src[n - 1]!);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (map.src[mid]! <= t) lo = mid; else hi = mid;
  }
  const a = map.src[lo]!, b = map.src[hi]!;
  const f = b > a ? (t - a) / (b - a) : 0;
  return map.dst[lo]! + f * (map.dst[hi]! - map.dst[lo]!);
}

/** The curve of a take: original cents per frame, the deviation bin per frame, and the corrected cents (null: nothing changed). */
interface CurveModel {
  readonly hop: number;
  readonly cents: Float32Array;
  readonly bins: Int8Array;
  readonly corrected: Float32Array | null;
}

/** What the worker's preview adds to a take's drawing. */
export interface PreviewShape {
  readonly delta: Float32Array;
  readonly map: TimeMapLike | null;
  readonly notes: readonly SungNote[] | null;
  readonly shapes: readonly NoteShape[] | null;
}

export interface TakeModel {
  readonly takeId: string;
  readonly at: number;
  readonly duration: number;
  /** Sorted by start. */
  readonly notes: readonly NoteBox[];
  readonly curve: CurveModel;
  readonly map: TimeMapLike | null;
}

/** A take as a track plays it: all of it, or the session times of a comp segment. */
export interface ClipModel {
  readonly model: TakeModel;
  readonly clip: readonly [number, number] | null;
}

/** The notes of a take as edited (splits and merges applied) — the preview's, when it has them. */
export function notesOf(analysis: TakeAnalysis, edits: EditList, preview: PreviewShape | null): { readonly notes: readonly SungNote[]; readonly shapes: ReadonlyMap<string, NoteShape> } {
  const notes = preview?.notes ?? [...applySplits(analysis.align, edits).notes].sort((a, b) => a.start - b.start);
  const shapes = new Map(analysis.shapes.map((s) => [s.id, s]));
  for (const s of preview?.shapes ?? []) shapes.set(s.id, s);
  return { notes, shapes };
}

const rootOf = (id: string): string => id.split('.')[0]!;

/** The median of the finite cents of a stretch of frames (NaN when none). */
function medianCents(cents: Float32Array, hop: number, from: number, to: number): number {
  const a = Math.max(0, Math.floor(from / hop)), b = Math.min(cents.length, Math.ceil(to / hop));
  const v: number[] = [];
  for (let i = a; i < b; i += 1) if (Number.isFinite(cents[i]!)) v.push(cents[i]!);
  if (v.length === 0) return NaN;
  v.sort((x, y) => x - y);
  return v[v.length >> 1]!;
}

/**
 * THE MODEL OF ONE TAKE: `targets` are the take's targets (session time for a score voice; any time for free targets, which are
 * matched by note id).
 */
export function takeModel(
  takeId: string, at: number, analysis: TakeAnalysis, edits: EditList, targets: readonly TargetNote[], preview: PreviewShape | null
): TakeModel {
  const { notes, shapes } = notesOf(analysis, edits, preview);
  const f0 = analysis.f0, hop = f0.hop;
  const tOf = noteTargets(notes, targets);
  const map = preview?.map ?? null;
  const boxes: NoteBox[] = [];
  for (const n of notes) {
    const e = edits.notes[n.id];
    const shape = shapes.get(n.id) ?? shapes.get(rootOf(n.id));
    const tgt = tOf.get(n.id);
    const target = tgt !== undefined && tgt.unpitched !== true && Number.isFinite(tgt.midi) ? tgt.midi * 100 : null;
    let center = shape?.center ?? NaN;
    if (!Number.isFinite(center)) center = medianCents(f0.cents, hop, n.start, n.end);
    const offset = e?.centerOffsetCents ?? 0;
    const body = Number.isFinite(center) ? center + offset : (target ?? NaN);
    /* Without a preview's map yet, timing edits move the note by their own shifts. */
    const on = (e?.onsetShiftMs ?? 0) / 1000, off = (e?.endShiftMs ?? 0) / 1000;
    const move = (t: number, shift: number) => at + (map === null ? t + shift : mapTime(map, t));
    boxes.push({
      key: `${takeId}:${n.id}`, take: takeId, id: n.id,
      from: move(n.pre, on), to: move(n.end, off), start: move(n.start, on),
      stable: [move(n.stable[0], on), move(n.stable[1], off)],
      cents: body, center, target,
      syllable: n.syllable ?? null,
      edited: e !== undefined && Object.keys(e).some((k) => k !== 'byHand'),
      byHand: e?.byHand === true,
      review: n.review === true,
      hit: n.hit ?? null,
      tier: e?.tier ?? edits.track?.tier ?? null
    });
  }
  boxes.sort((a, b) => a.from - b.from);
  /*
   * Deviation per frame against the target of the note it lies in (take time, before any move): the mean pitch over about one vibrato
   * cycle around the frame, so the colour tells the intonation, not the vibrato's swing.
   */
  const cents = f0.cents;
  const bins = new Int8Array(cents.length).fill(OUTSIDE);
  const half = Math.max(1, Math.round(SMOOTH / 2 / hop));
  for (const n of notes) {
    const tgt = tOf.get(n.id);
    const target = tgt !== undefined && tgt.unpitched !== true && Number.isFinite(tgt.midi) ? tgt.midi * 100 : null;
    const a = Math.max(0, Math.floor(n.pre / hop)), b = Math.min(cents.length, Math.ceil(n.end / hop));
    if (b <= a) continue;
    if (target === null) { bins.fill(OUTSIDE, a, b); continue; }
    const sum = new Float64Array(b - a + 1), count = new Int32Array(b - a + 1);
    for (let k = 0; k < b - a; k += 1) {
      const c = cents[a + k]!, ok = Number.isFinite(c);
      sum[k + 1] = sum[k]! + (ok ? c : 0);
      count[k + 1] = count[k]! + (ok ? 1 : 0);
    }
    for (let k = 0; k < b - a; k += 1) {
      const lo = Math.max(0, k - half), hi = Math.min(b - a, k + half + 1), m = count[hi]! - count[lo]!;
      bins[a + k] = m === 0 ? -1 : devBin((sum[hi]! - sum[lo]!) / m - target);
    }
  }
  for (let i = 0; i < cents.length; i += 1) if (!Number.isFinite(cents[i]!)) bins[i] = -1;
  let corrected: Float32Array | null = null;
  const delta = preview?.delta;
  if (delta !== undefined && delta.length > 0) {
    let any = false;
    const out = new Float32Array(cents.length);
    for (let i = 0; i < cents.length; i += 1) {
      const d = i < delta.length ? delta[i]! : 0;
      out[i] = cents[i]! + (Number.isFinite(d) ? d : 0);
      if (d !== 0 && Number.isFinite(d)) any = true;
    }
    if (any || map !== null) corrected = out;
  }
  return { takeId, at, duration: analysis.duration, notes: boxes, curve: { hop, cents, bins, corrected }, map };
}

/** The pitch range a set of takes and targets needs (cents), with a fifth of room; a default octave around C4 when empty. */
export function pitchRange(takes: readonly TakeModel[], targets: readonly TargetNote[]): { readonly lo: number; readonly hi: number } {
  let lo = Infinity, hi = -Infinity;
  for (const m of takes) for (const n of m.notes) if (Number.isFinite(n.cents)) { lo = Math.min(lo, n.cents); hi = Math.max(hi, n.cents); }
  for (const t of targets) if (Number.isFinite(t.midi) && t.unpitched !== true) { lo = Math.min(lo, t.midi * 100); hi = Math.max(hi, t.midi * 100); }
  if (!Number.isFinite(lo)) return { lo: 5400, hi: 7200 };
  return { lo: Math.floor((lo - 700) / 100) * 100, hi: Math.ceil((hi + 700) / 100) * 100 };
}

