/**
 * 2026-12-25 — LYRICS OPTION A (order §2.3): CTC forced alignment of the sung syllables with Meta's MMS aligner (wav2vec 2.0, 300 M
 * parameters, trained for forced alignment over 1130 languages on romanised text; weights CC-BY-NC-4.0 — non-commercial, allowed by
 * the owner; the 4-bit ONNX of onnx-community, 241 MB). Option B — the vowel/consonant/silence classifier of `dsp/features.ts` —
 * is the fallback and the cross-check; A is used only when its weights are loaded and NC models are allowed.
 *
 * Polish is romanised with care: ą ę ó ł ś ć ń ź ż lose their marks (ą → a, ł → l …), every letter keeps the index of its syllable,
 * so the alignment maps back to the syllables as written. The model hears 16 kHz audio normalised to zero mean and unit variance
 * and answers 31 log-probabilities every 20 ms (blank, letters, apostrophe). Long takes go in 30 s windows with 2 s of overlap
 * (attention is quadratic). The alignment is the Viterbi path through the CTC trellis (Graves et al. 2006): blank, letter, blank …
 * Each syllable gets its first and last frame and the frame its first vowel starts — the vowel onset the timing tools need.
 * Pure: needs a `ModelRunner`.
 */

import { resample } from '../dsp/resample';
import { f32, out32, type ModelRunner } from './runner';

/** The aligner's letters (its `vocab.json`): 0 = blank. */
const VOCAB: Readonly<Record<string, number>> = {
  a: 4, i: 5, e: 6, n: 7, o: 8, u: 9, t: 10, s: 11, r: 12, m: 13, k: 14, l: 15, d: 16, g: 17, h: 18, y: 19, b: 20, p: 21, w: 22,
  c: 23, v: 24, j: 25, z: 26, f: 27, "'": 28, q: 29, x: 30
};
const CLASSES = 31;
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y']);
const SR = 16000;
const FRAME = 0.02;
const POLISH: Readonly<Record<string, string>> = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' }; // i18n-ignore

interface RomanLetter {
  readonly token: number;
  readonly letter: string;
  /** Index of the syllable it belongs to. */
  readonly syllable: number;
  readonly vowel: boolean;
}

/** The syllables as the aligner's letters, each letter tagged with its syllable (marks dropped, other characters skipped). */
export function romanize(syllables: readonly string[]): RomanLetter[] {
  const out: RomanLetter[] = [];
  syllables.forEach((s, syllable) => {
    for (const raw of s.toLowerCase()) {
      const plain = POLISH[raw] ?? raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      for (const letter of plain) {
        const token = VOCAB[letter];
        if (token !== undefined) out.push({ token, letter, syllable, vowel: VOWELS.has(letter) });
      }
    }
  });
  return out;
}

/** Per frame log-softmax of logits [frames × classes] (in place). */
function logSoftmax(x: Float32Array, frames: number, classes: number): void {
  for (let t = 0; t < frames; t += 1) {
    let m = -Infinity;
    for (let c = 0; c < classes; c += 1) m = Math.max(m, x[t * classes + c]!);
    let s = 0;
    for (let c = 0; c < classes; c += 1) s += Math.exp(x[t * classes + c]! - m);
    const l = m + Math.log(s);
    for (let c = 0; c < classes; c += 1) x[t * classes + c] = x[t * classes + c]! - l;
  }
}

/**
 * The Viterbi path of `tokens` through CTC log-probabilities [frames × classes] (blank = 0): for every token its first and last
 * frame, and the path's mean log-probability. `null` when the tokens do not fit into the frames.
 */
export function ctcAlign(logp: Float32Array, frames: number, classes: number, tokens: readonly number[]): { readonly spans: readonly (readonly [number, number])[]; readonly score: number } | null {
  const L = tokens.length;
  const S = 2 * L + 1;
  if (L === 0 || frames < L) return null;
  const ext = new Int32Array(S);
  for (let i = 0; i < L; i += 1) ext[2 * i + 1] = tokens[i]!;
  let prev = new Float64Array(S).fill(-Infinity);
  let cur = new Float64Array(S);
  const back = new Uint8Array(frames * S);
  prev[0] = logp[ext[0]!]!;
  prev[1] = logp[ext[1]!]!;
  for (let t = 1; t < frames; t += 1) {
    /* Only states that can still reach the end are worth keeping (S − s ≤ 2·(frames − t) + 1), and those reachable from the start. */
    const lo = Math.max(0, S - 2 * (frames - t)), hi = Math.min(S - 1, 2 * t + 1);
    cur.fill(-Infinity);
    for (let s = lo; s <= hi; s += 1) {
      let best = prev[s]!, from = 0;
      if (s >= 1 && prev[s - 1]! > best) { best = prev[s - 1]!; from = 1; }
      if (s >= 2 && ext[s] !== 0 && ext[s] !== ext[s - 2] && prev[s - 2]! > best) { best = prev[s - 2]!; from = 2; }
      if (best === -Infinity) continue;
      cur[s] = best + logp[t * classes + ext[s]!]!;
      back[t * S + s] = from;
    }
    [prev, cur] = [cur, prev];
  }
  let s = prev[S - 1]! >= prev[S - 2]! ? S - 1 : S - 2;
  const score = prev[s]! / frames;
  if (!Number.isFinite(score)) return null;
  const spans: [number, number][] = Array.from({ length: L }, () => [-1, -1]);
  for (let t = frames - 1; t >= 0; t -= 1) {
    if (s % 2 === 1) {
      const span = spans[(s - 1) / 2]!;
      if (span[1] < 0) span[1] = t;
      span[0] = t;
    }
    if (t > 0) s -= back[t * S + s]!;
  }
  return { spans, score };
}

/** CTC log-probabilities of a take: frames every 20 ms, 30 s windows with 2 s of overlap. */
async function emissions(run: ModelRunner, x: Float32Array, sr: number): Promise<{ readonly logp: Float32Array; readonly frames: number }> {
  const y = sr === SR ? Float32Array.from(x) : resample(x, sr, SR, { zeros: 16 });
  let mean = 0;
  for (let i = 0; i < y.length; i += 1) mean += y[i]!;
  mean /= Math.max(1, y.length);
  let v = 0;
  for (let i = 0; i < y.length; i += 1) v += (y[i]! - mean) ** 2;
  const scale = 1 / Math.sqrt(v / Math.max(1, y.length) + 1e-7);
  for (let i = 0; i < y.length; i += 1) y[i] = (y[i]! - mean) * scale;
  const frames = Math.max(1, Math.floor((y.length - 400) / 320) + 1);
  const logp = new Float32Array(frames * CLASSES);
  const win = 1500, overlap = 100;
  for (let start = 0; start < frames; start += win) {
    const end = Math.min(frames, start + win);
    const from = Math.max(0, start - overlap), to = Math.min(frames, end + overlap);
    const audio = y.slice(from * 320, Math.min(y.length, to * 320 + 80));
    const out = out32(await run({ input_values: f32(audio, [1, audio.length]) }), 'logits');
    const got = Math.floor(out.length / CLASSES);
    for (let f = start; f < end; f += 1) {
      const local = Math.min(got - 1, f - from);
      logp.set(out.subarray(local * CLASSES, local * CLASSES + CLASSES), f * CLASSES);
    }
  }
  logSoftmax(logp, frames, CLASSES);
  return { logp, frames };
}

export interface SyllableSpan {
  readonly syllable: number;
  /** Seconds: first frame of its first letter, end of its last letter. */
  readonly start: number;
  readonly end: number;
  /** Seconds: where its first vowel starts (null: no vowel letter). */
  readonly vowel: number | null;
}

/** Align the lyric syllables of a take (in order) with the MMS aligner. `score`: mean log-probability of the path (≈ 0 is sure). */
export async function alignSyllables(run: ModelRunner, x: Float32Array, sr: number, syllables: readonly string[]): Promise<{ readonly spans: readonly SyllableSpan[]; readonly score: number } | null> {
  const letters = romanize(syllables);
  if (letters.length === 0) return null;
  const { logp, frames } = await emissions(run, x, sr);
  const path = ctcAlign(logp, frames, CLASSES, letters.map((l) => l.token));
  if (path === null) return null;
  const spans: SyllableSpan[] = [];
  for (let i = 0; i < letters.length; i += 1) {
    const l = letters[i]!;
    const [a, b] = path.spans[i]!;
    const last = spans[spans.length - 1];
    if (last === undefined || last.syllable !== l.syllable) spans.push({ syllable: l.syllable, start: a * FRAME, end: (b + 1) * FRAME, vowel: l.vowel ? a * FRAME : null });
    else spans[spans.length - 1] = { ...last, end: (b + 1) * FRAME, vowel: last.vowel ?? (l.vowel ? a * FRAME : null) };
  }
  return { spans, score: path.score };
}
