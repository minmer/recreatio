/**
 * 2026-12-25 — THE VOWEL / CONSONANT / BREATH / SILENCE CLASSIFIER (documentation/CANTORIUM.md §2.3, lyrics option B): light,
 * permissive, from the frame features alone. The rules, in order:
 *
 *   levels     the noise floor is the 10th percentile of the frame RMS (digital silence left out), but at most 30 dB under the
 *              voiced level (the median RMS of the voiced frames), so a take without pauses still has a floor; a frame more than
 *              5 dB above it is "sounding";
 *   VOICED     sounding and periodic: the pitch track gives it a pitch (without a track: flatness < 0.1, under 2500 zero
 *              crossings per second, less than 30 % of its energy above 4 kHz);
 *   SILENCE    not sounding;
 *   the rest   sounding but not voiced is noise. It is cut into runs of one spectral kind — "sibilant" (≥ 70 % of the energy
 *              above 4 kHz) and other noise — and each run decides:
 *                UNVOICED  a sibilant run; a run of ≤ 250 ms that touches a voiced frame (within 10 ms: the consonant before a
 *                          vowel, the final one after it); of a longer run that touches a vowel, the 150 ms next to it (a breath
 *                          straight into a consonant);
 *                BREATH    the rest of a run when it lasts ≥ 100 ms at least 12 dB under the voiced level, or ≥ 150 ms — a breath
 *                          is long, soft and between the vowels, while its spectrum overlaps the plosives' (zero crossings and the
 *                          share above 4 kHz did not separate them on the synthetic breaths);
 *                UNVOICED  what is left (short noise).
 *
 * Measured on `synthVoice` with consonants, finals and breaths (`scripts/cantorium/pitch.mjs`). Pure.
 */

import { BREATH, SILENCE, UNVOICED, VOICED } from '../types';

/** The frame features the classifier reads. */
interface ClassInput {
  readonly rmsDb: Float32Array;
  readonly flatness: Float32Array;
  readonly zcr: Float32Array;
  readonly hf: Float32Array;
  /** Per frame: has a pitch (1) or not (0); null = no pitch track. */
  readonly periodic: Uint8Array | null;
  readonly hop: number;
}

const percentile = (values: number[], q: number): number => {
  if (values.length === 0) return NaN;
  values.sort((a, b) => a - b);
  return values[Math.min(values.length - 1, Math.max(0, Math.floor(q * (values.length - 1))))]!;
};

/** One of SILENCE, VOICED, UNVOICED, BREATH per frame. */
export function classifyFrames(f: ClassInput): Uint8Array {
  const n = f.rmsDb.length;
  const cls = new Uint8Array(n);
  const voicedNow = (i: number): boolean =>
    f.periodic !== null ? f.periodic[i] === 1 : f.flatness[i]! < 0.1 && f.zcr[i]! < 2500 && f.hf[i]! < 0.3;
  const all: number[] = [];
  const voicedLevels: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const l = f.rmsDb[i]!;
    if (l > -119) all.push(l);
    if (voicedNow(i) && l > -119) voicedLevels.push(l);
  }
  const voiceLevel = voicedLevels.length > 0 ? percentile(voicedLevels, 0.5) : percentile([...all], 0.9);
  let floor = all.length > 0 ? percentile(all, 0.1) : -120;
  if (Number.isFinite(voiceLevel)) floor = Math.min(floor, voiceLevel - 30);
  const sounding = floor + 5;

  for (let i = 0; i < n; i += 1) {
    if (f.rmsDb[i]! <= sounding) cls[i] = SILENCE;
    else if (voicedNow(i)) cls[i] = VOICED;
    else cls[i] = 255;
  }
  const touch = Math.max(1, Math.round(0.01 / f.hop));
  const near = Math.round(0.15 / f.hop);
  const sibilant = (i: number): boolean => f.hf[i]! >= 0.7;
  const voicedIn = (a: number, b: number): boolean => {
    for (let k = Math.max(0, a); k < Math.min(n, b); k += 1) if (cls[k] === VOICED) return true;
    return false;
  };
  const mark = (a: number, b: number, c: number) => { for (let k = a; k < b; k += 1) cls[k] = c; };
  for (let i = 0; i < n;) {
    if (cls[i] !== 255) { i += 1; continue; }
    const kind = sibilant(i);
    let j = i;
    while (j < n && cls[j] === 255 && sibilant(j) === kind) j += 1;
    const before = voicedIn(i - touch, i), after = voicedIn(j, j + touch);
    if (kind || ((before || after) && (j - i) * f.hop <= 0.25)) { mark(i, j, UNVOICED); i = j; continue; }
    let a = i, b = j;
    if (after) { b = Math.max(a, j - near); mark(b, j, UNVOICED); }
    if (before) { const e = Math.min(b, i + near); mark(i, e, UNVOICED); a = e; }
    if (b > a) {
      let e = 0;
      for (let k = a; k < b; k += 1) e += 10 ** (f.rmsDb[k]! / 10);
      const level = 10 * Math.log10(e / (b - a));
      const dur = (b - a) * f.hop;
      mark(a, b, (dur >= 0.1 && level <= voiceLevel - 12) || dur >= 0.15 ? BREATH : UNVOICED);
    }
    i = j;
  }
  return cls;
}
