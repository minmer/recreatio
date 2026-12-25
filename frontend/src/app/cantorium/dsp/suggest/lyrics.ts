/**
 * 2026-12-25 — DOES THE SUNG SYLLABLE MATCH THE LYRIC? (documentation/CANTORIUM.md §3.1 "a wrong syllable"). Without phonemes the
 * studio compares only what is clear from the frame classes: a syllable that starts with an unvoiced fricative (s, sz, ś, f, ch, cz, ć,
 * sh, sch) must show unvoiced frames right before its vowel (a run of at least 20 ms: one frame at a joint is not a fricative); a
 * syllable that starts with a vowel must not have a long unvoiced consonant glued to it. Anything less certain (plosives, voiced
 * consonants, ambiguous letters like c or h) is not judged. Pure.
 */

import { UNVOICED, type Features, type SungNote, type Suggestion, type TargetNote } from '../types';

const FRICATIVE = /^(sch|sz|sh|ch|cz|ś|ć|s|f)/;
const VOWEL = /^[aeiouyąęóéáíúàèìòùäöü]/;

/** The letters of a lyric, lower case, without punctuation and quotes. */
const letters = (s: string): string => s.toLowerCase().replace(/[^\p{L}]/gu, '');

/** Unvoiced frames touching the vowel onset: the run that ends within 30 ms before `start`, in frames. */
function unvoicedBefore(features: Features, start: number, reach: number): number {
  const hop = features.hop;
  let i = Math.min(features.cls.length - 1, Math.round(start / hop) - 1);
  const stop = Math.max(0, Math.round((start - reach) / hop));
  let gap = 0;
  while (i >= stop && features.cls[i] !== UNVOICED && gap < 6) { i -= 1; gap += 1; }
  let run = 0;
  while (i >= stop && features.cls[i] === UNVOICED) { run += 1; i -= 1; }
  return run;
}

/** The longest run of unvoiced frames in [from, to), seconds. */
function longestUnvoiced(features: Features, from: number, to: number): number {
  const hop = features.hop;
  let best = 0, run = 0;
  for (let i = Math.max(0, Math.floor(from / hop)); i < Math.min(features.cls.length, Math.ceil(to / hop)); i += 1) {
    run = features.cls[i] === UNVOICED ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best * hop;
}

/** A fricative is heard from this long an unvoiced run. */
const FRICATIVE_MIN_S = 0.02;

/** Syllable suggestions for the notes of one take (only clear cases). */
export function syllableSuggestions(features: Features, notes: readonly SungNote[], targets: ReadonlyMap<number, TargetNote>): Suggestion[] {
  const out: Suggestion[] = [];
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  for (let k = 0; k < sorted.length; k += 1) {
    const note = sorted[k]!;
    if (note.review === true || note.confidence < 0.6 || note.hit !== undefined) continue;
    const target = note.target === null ? undefined : targets.get(note.target);
    const raw = note.syllable ?? target?.lyric;
    if (raw === undefined) continue;
    const syl = letters(raw);
    if (syl.length === 0) continue;
    const hop = features.hop;
    if (FRICATIVE.test(syl)) {
      if (longestUnvoiced(features, note.start - 0.2, note.start + 0.02) >= FRICATIVE_MIN_S) continue;
      out.push({
        id: `syllable:${note.id}`, note: note.id, kind: 'syllable', strength: 'clear', confidence: 0.7,
        reason: { key: 'syllableNoConsonant', values: { syllable: raw.trim() } }, edit: null, at: note.pre, size: 0
      });
      continue;
    }
    if (!VOWEL.test(syl)) continue;
    const run = unvoicedBefore(features, note.start, 0.3);
    if (run * hop < 0.06) continue;
    /* The run may be the previous word's final consonant: only judge after a syllable that ends in a vowel, or after a long rest. */
    const prev = k > 0 ? sorted[k - 1]! : null;
    const prevSyl = prev === null ? '' : letters(prev.syllable ?? (prev.target === null ? '' : targets.get(prev.target)?.lyric ?? ''));
    const afterVowel = prevSyl.length > 0 && /[aeiouyąęóéáíúàèìòùäöü]$/.test(prevSyl);
    if (prev !== null && !afterVowel && note.pre - prev.end < 0.4) continue;
    out.push({
      id: `syllable:${note.id}`, note: note.id, kind: 'syllable', strength: 'clear', confidence: 0.6,
      reason: { key: 'syllableExtraConsonant', values: { syllable: raw.trim(), ms: Math.round(run * hop * 1000) } }, edit: null,
      at: note.start - run * hop, size: Math.round(run * hop * 1000)
    });
  }
  return out;
}
