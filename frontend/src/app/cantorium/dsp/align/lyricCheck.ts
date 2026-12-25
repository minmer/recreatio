/**
 * 2026-12-25 — LYRICS OPTION A AGAINST OPTION B (documentation/CANTORIUM.md "Analysis", order §2.3 "Build both. A is used when its
 * weights are loaded and NC models are allowed. B is the fallback and the cross-check."). Option A is the MMS forced aligner
 * (`models/mms.ts`, 20 ms frames): where each lyric syllable's vowel starts. Option B is what the alignment already placed from the
 * frame classes (voiced, unvoiced, silence, breath; 5 ms frames): the vowel onset of each sung note.
 *
 *   agree     |A − B| ≤ 40 ms (two of A's frames): B stays — it is the finer of the two;
 *   moved     they differ, B does not stand on a clear onset (a run of ≥ 20 ms without voice, then ≥ 40 ms of voice) but there is
 *             one within 30 ms of A's vowel, inside the note's room (after the previous note, before the end of its stable part):
 *             the note starts there — A says where, B's frames say exactly where;
 *   disputed  anything else: the note keeps B's onset and is marked for review, its confidence halved — the suggestions on it are
 *             then unsure (`dsp/suggest.ts`).
 *
 * Pure — no DOM; runs in the analysis worker and in Node.
 */

import { VOICED, type Alignment, type Features, type LyricCheck, type SungNote } from '../types';

/** One syllable's vowel as option A found it: the written note (its index) and the vowel onset, seconds in the take. */
export interface LyricVowel {
  readonly target: number;
  readonly at: number;
}

const AGREE_S = 0.04;
const SEARCH_S = 0.03;
const BEFORE_FRAMES = 4;
const AFTER_FRAMES = 8;
/** A moved onset leaves at least this much of the note's stable part (s). */
const KEEP_S = 0.06;

/** Whether frame `f` is a clear vowel onset: no voice in the frames before it, voice from it on. */
function clearAt(cls: Uint8Array, f: number): boolean {
  if (f - BEFORE_FRAMES < 0 || f + AFTER_FRAMES > cls.length) return false;
  for (let k = f - BEFORE_FRAMES; k < f; k += 1) if (cls[k] === VOICED) return false;
  for (let k = f; k < f + AFTER_FRAMES; k += 1) if (cls[k] !== VOICED) return false;
  return true;
}

/** The clear onset nearest `at` within `reach` (seconds), or null. */
function clearNear(features: Features, at: number, reach: number): number | null {
  const hop = features.hop;
  const c = Math.round(at / hop);
  const r = Math.round(reach / hop);
  for (let d = 0; d <= r; d += 1) {
    if (clearAt(features.cls, c - d)) return (c - d) * hop;
    if (d > 0 && clearAt(features.cls, c + d)) return (c + d) * hop;
  }
  return null;
}

/** Where the sound without voice before a vowel onset starts (the note's `pre`), not before `floor`. */
function preOf(features: Features, onset: number, floor: number): number {
  const hop = features.hop;
  let f = Math.round(onset / hop) - 1;
  const stop = Math.max(0, Math.ceil(floor / hop));
  while (f > stop && features.cls[f - 1] !== VOICED) f -= 1;
  return Math.max(floor, Math.min(onset, f * hop));
}

/** The alignment with option A's vowels checked against it (see the header); notes without a vowel of A stay as they are. */
export function crossCheckLyrics(align: Alignment, features: Features, vowels: readonly LyricVowel[]): { readonly align: Alignment; readonly check: LyricCheck } {
  const byTarget = new Map(vowels.map((v) => [v.target, v.at]));
  const order = align.notes.map((_, i) => i).sort((a, b) => align.notes[a]!.start - align.notes[b]!.start);
  const out: SungNote[] = [...align.notes];
  let agreed = 0, moved = 0, disputed = 0;
  order.forEach((i, k) => {
    const note = align.notes[i]!;
    const at = note.target === null || note.hit !== undefined ? undefined : byTarget.get(note.target);
    if (at === undefined || !Number.isFinite(at)) return;
    if (Math.abs(at - note.start) <= AGREE_S) { agreed += 1; return; }
    const prev = k > 0 ? out[order[k - 1]!]! : null;
    const floor = prev === null ? 0 : prev.end;
    const ceiling = Math.max(note.start, note.stable[1]) - KEEP_S;
    const onClear = clearNear(features, note.start, features.hop) !== null;
    const there = onClear ? null : clearNear(features, at, SEARCH_S);
    if (there !== null && there > floor && there < ceiling) {
      const pre = Math.min(there, preOf(features, there, floor));
      out[i] = { ...note, pre, start: there, stable: [Math.max(note.stable[0], there), note.stable[1]] };
      moved += 1;
      return;
    }
    out[i] = { ...note, review: true, confidence: note.confidence * 0.5 };
    disputed += 1;
  });
  return { align: { ...align, notes: out }, check: { agreed, moved, disputed } };
}
