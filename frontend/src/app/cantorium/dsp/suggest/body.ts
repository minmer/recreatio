/**
 * 2026-12-25 — THE BODY OF A NOTE WITH ITS VIBRATO TAKEN OUT (read by the drift, release and pitch rules of `suggest.ts`, the drift
 * macro and the voice profile). `decompose` splits the curve with filters; on a held note of 0.6 s with a wide vibrato its 3 Hz
 * low-pass keeps a good part of the vibrato, and the end of a note is judged on one frame, where the vibrato alone moves ±50 ct.
 * Here the curve after the into-transition is fitted at once as trend + vibrato (`trendFit.ts`: a linear-spline trend and a phasor
 * locked to the vibrato, so a fall at the release stays in the trend; it counts as a vibrato when `decompose` found one or when the
 * phasor lowers the squared residual fivefold). From the fit:
 *
 *   center    the trend's mean over the body before an end deviation: the pitch a listener hears; without a fitted vibrato its
 *             median, so a vibrato that only begins (half a cycle at the end of a short note) does not pull it;
 *   end       how far the curve without its vibrato has moved at the end (mean of the last 40 ms; negative = falls) and for how long:
 *             from where the trend is past a fifth of that — a sag (slow, over the last third of a held note) and a fall at the
 *             release (the last ~150 ms) differ in it;
 *   range     the trend's range over the body before the end deviation, 40 ms off each side (wandering);
 *   vibrato   rate and extent (half of peak-to-peak) from the phasor, when it holds one.
 *
 * Short notes (< 0.2 s) have no body: `lateCenter` gives the pitch they reach after their glide or scoop instead.
 * `bodiesOf` keeps the bodies of one analysis (the drift macro and the profile read them many times). Pure — no DOM; runs in the
 * analysis worker and in Node.
 */

import { noteComponents } from '../decompose';
import { fitTrend } from '../trendFit';
import type { F0Track, NoteShape, SungNote, TakeAnalysis } from '../types';

export interface NoteBody {
  /** The pitch of the body (vibrato and an end deviation left out), cents. */
  readonly center: number;
  /** Range of the trend over the body, cents. */
  readonly range: number;
  /** Where the curve without its vibrato ends against the body (mean of the last 40 ms), cents; negative = falls. */
  readonly endDev: number;
  /** How long the end deviation takes, seconds (0 when there is none). */
  readonly endLen: number;
  /** Where the end deviation starts, seconds (take time). */
  readonly endFrom: number;
  readonly vibrato: { readonly rate: number; readonly extent: number } | null;
}

/** Notes joined legato lose their last 60 ms to the glide into the next note. */
const LEGATO_GAP = 0.06;
/** Below this the end has not moved. */
const END_MIN = 6;

/** Notes shorter than this have no body. */
export const BODY_MIN_S = 0.2;
/** An end deviation built up over at least this long (from its first fifth) is a sag; a faster one is a fall at the release. */
export const SAG_MIN_S = 0.13;

/** The sag of a body: its end deviation when it is slow, else 0 (cents, negative = sags). */
export function sagOfBody(body: NoteBody): number {
  return body.endLen >= SAG_MIN_S ? body.endDev : 0;
}

/** A frame with a measured pitch (the test `noteComponents` fills gaps by). */
const measured = (track: F0Track, f: number): boolean => !Number.isNaN(track.cents[f]!) && track.voiced[f]! >= 0.35;

/**
 * The body of one note (see the header); null for a note without pitch, shorter than `BODY_MIN_S` or with less than 80 ms after
 * its into-transition.
 * `next` is the following sung note (a legato joint loses its last 60 ms to the glide).
 */
export function noteBody(track: F0Track, note: SungNote, shape: NoteShape | null, next: SungNote | null = null): NoteBody | null {
  if (note.end - note.start < BODY_MIN_S) return null;
  const comp = noteComponents(track, note);
  if (comp === null) return null;
  const hop = track.hop;
  const n = comp.raw.length;
  let a = 0;
  while (a < n && comp.inTransition[a] === 1) a += 1;
  if (a >= n) a = 0;
  /* `decompose` ends the into-transition where the curve first crosses the note's middle; under a vibrato that can be a cycle
     late. Here it ends 10 ms after the curve first comes within 25 ct of the middle 60 % of the note (its median). */
  const middle = Array.from(comp.raw.subarray(Math.floor(n * 0.2), Math.max(Math.floor(n * 0.2) + 1, Math.ceil(n * 0.8)))).sort((p, q) => p - q);
  const mid = middle[Math.floor(middle.length / 2)]!;
  let near = 0;
  while (near < a && Math.abs(comp.raw[near]! - mid) > 25) near += 1;
  a = Math.min(a, near + Math.round(0.01 / hop));
  /* Frames after the last measured pitch are only held by `noteComponents` (the voice has stopped): the end is judged without them. */
  let end = n;
  while (end > a + 1 && !measured(track, comp.from + end - 1)) end -= 1;
  const x = comp.raw.slice(a, end);
  if (x.length < Math.round(0.08 / hop)) return null;
  const fit = fitTrend(x, comp.from + a, hop, shape?.vibrato?.rate ?? 5.5, shape !== null && shape.vibrato !== null);
  if (fit === null) return null;
  const sure = fit.sure;
  const t = fit.trend;

  /* The end: the last frames before the release guard. */
  const legato = next !== null && next.start - note.end < LEGATO_GAP;
  const guard = legato ? Math.round(LEGATO_GAP / hop) : 1;
  const e = Math.max(Math.min(t.length, Math.round(0.04 / hop) * 2), t.length - guard);
  const bodyLen = Math.max(1, Math.floor(e * 0.6));
  const head = Array.from(t.subarray(0, bodyLen)).sort((p, q) => p - q);
  const base = head[Math.floor(head.length / 2)]!;
  const tail = Math.max(1, Math.round(0.04 / hop));
  let s = 0;
  for (let i = Math.max(0, e - tail); i < e; i += 1) s += fit.clean[i]!;
  const endDev = s / Math.min(e, tail) - base;
  let from = e;
  if (Math.abs(endDev) >= END_MIN) {
    from = e - 1;
    while (from > 0 && (t[from - 1]! - base) * Math.sign(endDev) > 0.2 * Math.abs(endDev)) from -= 1;
  }
  const moved = Math.abs(endDev) >= 12;
  const stop = moved && from - Math.round(0.04 / hop) > 0 ? from : e;
  let sum = 0, lo = Infinity, hi = -Infinity;
  const skip = Math.min(Math.floor(stop * 0.1), Math.round(0.04 / hop));
  for (let i = 0; i < stop; i += 1) {
    sum += t[i]!;
    if (i >= skip && i < stop - skip) { lo = Math.min(lo, t[i]!); hi = Math.max(hi, t[i]!); }
  }
  return {
    center: sure ? sum / stop : Array.from(t.subarray(0, stop)).sort((p, q) => p - q)[Math.floor(stop / 2)]!,
    range: Number.isFinite(hi - lo) ? hi - lo : 0,
    endDev,
    endLen: Math.abs(endDev) >= END_MIN ? (e - from) * hop : 0,
    endFrom: (comp.from + a + from) * hop,
    vibrato: fit.vibrato
  };
}

/**
 * The pitch a short note reaches: the median of the second half of its curve (after a glide or scoop from the previous note).
 * NaN for a note without pitch.
 */
export function lateCenter(track: F0Track, note: SungNote): number {
  const comp = noteComponents(track, note);
  if (comp === null) return NaN;
  const n = comp.raw.length;
  const late = Array.from(comp.raw.subarray(Math.floor(n / 2))).sort((p, q) => p - q);
  return late.length === 0 ? NaN : late[Math.floor(late.length / 2)]!;
}

const CACHE = new WeakMap<TakeAnalysis, ReadonlyMap<string, NoteBody>>();

/** The bodies of every pitched note of an analysis, by note id (kept per analysis object). */
export function bodiesOf(analysis: TakeAnalysis): ReadonlyMap<string, NoteBody> {
  const known = CACHE.get(analysis);
  if (known !== undefined) return known;
  const shapes = new Map(analysis.shapes.map((s) => [s.id, s]));
  const notes = [...analysis.align.notes].sort((p, q) => p.start - q.start);
  const out = new Map<string, NoteBody>();
  notes.forEach((n, i) => {
    const shape = shapes.get(n.id) ?? null;
    if (n.hit !== undefined || shape === null || !Number.isFinite(shape.center)) return;
    const b = noteBody(analysis.f0, n, shape, notes[i + 1] ?? null);
    if (b !== null) out.set(n.id, b);
  });
  CACHE.set(analysis, out);
  return out;
}
