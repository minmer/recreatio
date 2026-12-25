/**
 * 2026-12-25 — TIME MAPS of the Cantorium's renderer (documentation/CANTORIUM.md §5.3, §3.6, §6.2): ONE monotonic, piecewise-
 * linear map from the take's time line onto the rendered one, made from a double's warp (`EditList.warp`) and the per-note timing
 * edits on top of it (`NoteEdit.onsetShiftMs` / `endShiftMs`).
 *
 * The rules of a note's timing edit, as anchors that move:
 *   - the vowel onset moves; the consonant before it (`pre` … `start`) and the into-transition move with it and keep their length;
 *   - the end moves (by default it stays); the release (`stable[1]` … `end`) moves with it;
 *   - the vowel's stable part absorbs the stretch; a gap before the note (silence, breath) stretches or shrinks;
 *   - at a legato joint (no gap) the boundary — the previous note's release and this note's onset — moves as one, and the previous
 *     note's stable part absorbs it; the neighbours' onsets stay where they are;
 *   - a hit of vocal percussion (`hit` set) moves whole (its end follows the onset unless `endShiftMs` says otherwise); only its
 *     decaying tail and the silences around it stretch.
 * The renderer applies the map: voiced parts by PSOLA time scaling (periods repeated or skipped), unvoiced parts and silences by
 * plain shifting with crossfades (`psola.ts`). Pure.
 */

import type { EditList, SungNote, TimeWarp } from '../types';

/** Anchors in seconds: `src` strictly ascending (the take), `dst` ascending (where they land). Linear between, slope 1 outside. */
export interface TimeMap {
  readonly src: Float64Array;
  readonly dst: Float64Array;
}

/** A stretchable segment may shrink to this share of its length, never less (keeps the map strictly monotonic). */
const MIN_SLOPE = 0.25;
/** Shifts beyond half a second are clamped (a timing edit is a correction, not a move across bars). */
const MAX_SHIFT = 0.5;
/** Two notes closer than this are joined (legato): their boundary moves as one. */
const JOINT_GAP = 0.02;
/** The attack of a percussion hit that moves rigidly. */
const HIT_ATTACK = 0.06;

const shiftOf = (ms: number | undefined): number =>
  ms === undefined || !Number.isFinite(ms) ? 0 : Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, ms / 1000));

/** The map's value at `t` (seconds in the take). */
export function mapForward(map: TimeMap, t: number): number {
  return lookup(map.src, map.dst, t);
}

/** Where in the take a moment of the rendered time line comes from (the inverse; `dst` is strictly ascending). */
export function mapInverse(map: TimeMap, tau: number): number {
  return lookup(map.dst, map.src, tau);
}

function lookup(xs: Float64Array, ys: Float64Array, v: number): number {
  const n = xs.length;
  if (v <= xs[0]!) return ys[0]! + (v - xs[0]!);
  if (v >= xs[n - 1]!) return ys[n - 1]! + (v - xs[n - 1]!);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! <= v) lo = mid; else hi = mid;
  }
  const span = xs[hi]! - xs[lo]!;
  return span <= 0 ? ys[lo]! : ys[lo]! + ((ys[hi]! - ys[lo]!) * (v - xs[lo]!)) / span;
}

/** A warp that moves nothing (or is malformed) is no warp. */
export function warpIsIdentity(w: TimeWarp | undefined): boolean {
  if (w === undefined || w.source.length === 0 || w.source.length !== w.target.length) return true;
  for (let i = 0; i < w.source.length; i += 1) if (Math.abs(w.source[i]! - w.target[i]!) > 1e-9) return false;
  return true;
}

interface Anchor { t: number; d: number }

/** The displacement anchors of the note timing edits (input time → shift, seconds); empty when no note moves. */
function noteAnchors(notes: readonly SungNote[], edits: EditList, duration: number): Anchor[] {
  const n = notes.length;
  const onset = new Float64Array(n), end = new Float64Array(n);
  let any = false;
  for (let i = 0; i < n; i += 1) {
    const note = notes[i]!;
    const e = edits.notes[note.id];
    onset[i] = shiftOf(e?.onsetShiftMs);
    end[i] = e?.endShiftMs !== undefined ? shiftOf(e.endShiftMs) : note.hit !== undefined ? onset[i]! : 0;
    if (onset[i] !== 0 || end[i] !== 0) any = true;
  }
  if (!any) return [];
  /* Legato joints: the boundary moves as one — by this note's onset shift if it has one, else by the previous note's end shift. */
  for (let i = 1; i < n; i += 1) {
    if (notes[i]!.pre - notes[i - 1]!.end >= JOINT_GAP) continue;
    const b = onset[i] !== 0 ? onset[i]! : end[i - 1]!;
    onset[i] = b;
    end[i - 1] = b;
    if (notes[i]!.hit !== undefined && edits.notes[notes[i]!.id]?.endShiftMs === undefined) end[i] = b;
  }
  const out: Anchor[] = [{ t: 0, d: 0 }];
  for (let i = 0; i < n; i += 1) {
    const note = notes[i]!;
    const P = Math.max(0, note.pre), S = Math.max(P, note.start), E = Math.max(S, note.end);
    const dO = onset[i]!, dE = end[i]!;
    if (note.hit !== undefined) {
      const A = Math.min(E, S + HIT_ATTACK);
      out.push({ t: P, d: dO }, { t: S, d: dO }, { t: A, d: dO }, { t: E, d: dE });
      continue;
    }
    let A = Math.min(E, Math.max(S, note.stable[0]));
    let B = Math.min(E, Math.max(A, note.stable[1]));
    if (B - A < 0.02) {
      const mid = (A + B) / 2;
      A = Math.max(S, mid - 0.01);
      B = Math.min(E, mid + 0.01);
    }
    if (B - A < 1e-4) {
      out.push({ t: P, d: dO }, { t: E, d: dO });
      continue;
    }
    out.push({ t: P, d: dO }, { t: S, d: dO }, { t: A, d: dO }, { t: B, d: dE }, { t: E, d: dE });
  }
  out.push({ t: Math.max(duration, out[out.length - 1]!.t), d: 0 });
  out.sort((p, q) => p.t - q.t);
  /* Equal times: one anchor (the later note's value wins, it is the one that moved there). */
  const merged: Anchor[] = [];
  for (const a of out) {
    const last = merged[merged.length - 1];
    if (last !== undefined && a.t - last.t < 1e-6) last.d = a.d; else merged.push({ t: a.t, d: a.d });
  }
  return merged;
}

/** δ(t) between the anchors, linearly. */
function displacementAt(anchors: readonly Anchor[], t: number): number {
  if (anchors.length === 0) return 0;
  if (t <= anchors[0]!.t) return anchors[0]!.d;
  for (let i = 1; i < anchors.length; i += 1) {
    const b = anchors[i]!;
    if (t <= b.t) {
      const a = anchors[i - 1]!;
      return b.t - a.t <= 0 ? b.d : a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t);
    }
  }
  return anchors[anchors.length - 1]!.d;
}

/**
 * The time map of an edit list, or `null` when nothing moves in time. `notes` sorted by start; `duration` of the take, seconds.
 * M(t) = W(t) + δ(t): the warp, then the note edits on top; every segment keeps at least a quarter of its length.
 */
export function buildTimeMap(notes: readonly SungNote[], edits: EditList, duration: number): TimeMap | null {
  const warp = warpIsIdentity(edits.warp) ? null : edits.warp!;
  const anchors = noteAnchors(notes, edits, duration);
  if (warp === null && anchors.length === 0) return null;
  const times: number[] = anchors.map((a) => a.t);
  if (warp !== null) for (const s of warp.source) times.push(s);
  if (times.length === 0) times.push(0);
  times.sort((a, b) => a - b);
  const src: number[] = [];
  for (const t of times) if (src.length === 0 || t - src[src.length - 1]! > 1e-6) src.push(t);
  const wsrc = warp === null ? null : Float64Array.from(warp.source);
  const wdst = warp === null ? null : Float64Array.from(warp.target);
  const dst = new Float64Array(src.length);
  for (let i = 0; i < src.length; i += 1) {
    const t = src[i]!;
    dst[i] = (wsrc === null ? t : lookup(wsrc, wdst!, t)) + displacementAt(anchors, t);
  }
  for (let i = 1; i < src.length; i += 1) {
    const least = dst[i - 1]! + MIN_SLOPE * (src[i]! - src[i - 1]!);
    if (dst[i]! < least) dst[i] = least;
  }
  return { src: Float64Array.from(src), dst };
}

/** The stretches of the take (seconds, clamped to [0, duration]) where the map is not the identity — what must be rendered. */
export function changedRanges(map: TimeMap, duration: number, tol = 1e-5): (readonly [number, number])[] {
  const { src, dst } = map;
  const n = src.length;
  const off = (i: number) => Math.abs(dst[i]! - src[i]!) > tol;
  const ranges: [number, number][] = [];
  const add = (a: number, b: number) => {
    const lo = Math.max(0, a), hi = Math.min(duration, b);
    if (hi <= lo) return;
    const last = ranges[ranges.length - 1];
    if (last !== undefined && lo <= last[1] + 1e-6) last[1] = Math.max(last[1], hi); else ranges.push([lo, hi]);
  };
  if (off(0)) add(0, src[0]!);
  for (let i = 0; i + 1 < n; i += 1) if (off(i) || off(i + 1)) add(src[i]!, src[i + 1]!);
  if (off(n - 1)) add(src[n - 1]!, duration);
  return ranges;
}
