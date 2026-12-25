/**
 * 2026-12-25 — THE NOTE-LEVEL SEARCH OF SCORE ALIGNMENT (documentation/CANTORIUM.md §2.2): a left-to-right Viterbi pass over the
 * states gap₀, note₀, gap₁, note₁ … gap_K on the 5 ms frames. A note state wants voiced frames near its written pitch (octave
 * tolerant, the cost capped so a wrong note at the right time stays that note); a gap wants silence, consonants and breaths, and
 * pays a little more than a capped note for voiced frames (unexplained singing becomes extra material). Entering a note costs a
 * time prior around its expected onset (the DTW map) and earns the onset function; leaving costs a looser prior around its
 * expected end and a duration prior (log ratio of the sung to the expected length, from the entry frame of the best path into
 * the state — the usual explicit-duration approximation of an HSMM); a strong onset inside a note after its first 50 ms costs
 * (it is the next syllable). A note lasts at least a few frames (an entry occupies them at once); a note can be skipped (missing) for a fixed cost; notes may follow each other directly (legato). Each note is
 * searched only within ±1.2 s of its expected place, so the pass is linear in the take's length. Pure.
 */

import type { Obs } from './obs';
import { pitchDistance } from './obs';
import { BREATH, SILENCE, UNVOICED } from '../types';

/** A pitched target as the search sees it: written pitch (cents) and its expected onset and end (take-relative seconds). */
export interface SearchNote {
  readonly cents: number;
  readonly on: number;
  readonly off: number;
}

/** Where each note was found: frames [a, b), or null when it is missing. */
export type Found = readonly ({ readonly a: number; readonly b: number } | null)[];

const SIGMA_PITCH = 70;
const NOTE_CAP = 4;
const GAP_VOICED = 4.5;
const NOTE_UNVOICED = 2.5;
const NOTE_SILENT = 3;
const MISSING = 10;
const SIGMA_ON = 0.1;
const CAP_ON = 8;
const SIGMA_OFF = 0.25;
const CAP_OFF = 3;
/** Duration prior: log-ratio sigmas for a note shorter / longer than expected, and the cap. */
const DUR_SHORT = 0.5;
const DUR_LONG = 0.8;
const CAP_DUR = 20;
const ONSET_BONUS = 1.5;
/** A strong onset inside a note, after its first INSIDE_AFTER frames, is a new syllable: its cost per frame and unit of onset. */
const ONSET_INSIDE = 3;
const INSIDE_AFTER = 10;
const LEGATO = 0.5;
const WINDOW = 1.2;

/** The cost of frame t inside a note at `cents`. */
function noteCost(obs: Obs, t: number, cents: number): number {
  if (obs.pitched[t] === 1) {
    const d = pitchDistance(obs.cents[t]!, cents);
    return Math.min(NOTE_CAP, (d * d) / (2 * SIGMA_PITCH * SIGMA_PITCH));
  }
  const c = obs.cls[t];
  return c === UNVOICED ? NOTE_UNVOICED : c === SILENCE || c === BREATH ? NOTE_SILENT : NOTE_UNVOICED;
}

const gapCost = (obs: Obs, t: number): number => (obs.pitched[t] === 1 ? GAP_VOICED : 0);

/** The strongest onset within ±2 frames. */
function onsetNear(obs: Obs, t: number): number {
  let m = 0;
  for (let k = Math.max(0, t - 2); k <= Math.min(obs.n - 1, t + 2); k += 1) m = Math.max(m, obs.onset[k]!);
  return m;
}

/**
 * The best path through the notes. States: s = 2i is gap i (before note i), s = 2i + 1 is note i. Returns per note its frames or
 * null (missing).
 */
export function searchNotes(obs: Obs, notes: readonly SearchNote[]): Found {
  const K = notes.length;
  const n = obs.n;
  const hop = obs.hop;
  if (K === 0 || n === 0) return notes.map(() => null);
  const S = 2 * K + 1;
  /* Windows per state [start, end) in frames, monotonic in the state index. */
  const nStart = new Int32Array(K), nEnd = new Int32Array(K), minDur = new Int32Array(K), expDur = new Float64Array(K);
  for (let i = 0; i < K; i += 1) {
    const nt = notes[i]!;
    /* Clamped into the take (a note outside it can only be skipped) and kept monotonic. */
    nStart[i] = Math.min(n - 1, Math.max(0, Math.floor((nt.on - WINDOW) / hop)));
    nEnd[i] = Math.min(n, Math.max(nStart[i]! + 1, Math.ceil((nt.off + WINDOW) / hop)));
    if (i > 0) { nStart[i] = Math.max(nStart[i]!, nStart[i - 1]!); nEnd[i] = Math.max(nEnd[i]!, nEnd[i - 1]!); }
    minDur[i] = Math.max(3, Math.min(8, Math.round((0.4 * (nt.off - nt.on)) / hop)));
    expDur[i] = Math.max(4, (nt.off - nt.on) / hop);
  }
  const sStart = new Int32Array(S), sEnd = new Int32Array(S);
  for (let s = 0; s < S; s += 1) {
    const i = s >> 1;
    if (s % 2 === 1) { sStart[s] = nStart[i]!; sEnd[s] = nEnd[i]!; }
    else {
      sStart[s] = i === 0 ? 0 : nStart[i - 1]!;
      sEnd[s] = i === K ? n : nEnd[i]!;
    }
  }
  /* Active state range per frame: [lo, hi]. */
  const lo = new Int32Array(n), hi = new Int32Array(n);
  let p = 0, q = 0;
  for (let t = 0; t < n; t += 1) {
    while (p < S - 1 && sEnd[p]! <= t) p += 1;
    while (q < S - 1 && sStart[q + 1]! <= t) q += 1;
    lo[t] = p; hi[t] = Math.max(p, q);
  }
  const bpOff = new Int32Array(n + 1);
  for (let t = 0; t < n; t += 1) bpOff[t + 1] = bpOff[t]! + (hi[t]! - lo[t]! + 1);
  const bp = new Uint8Array(bpOff[n]!);
  /* Rings of the last frames: the path costs, and for note states the frame the best path entered them. */
  const R = 9;
  const ring = new Float64Array(R * S).fill(Infinity);
  const since = new Int32Array(R * S);
  const active = (s: number, t: number): boolean => t >= 0 && t < n && sStart[s]! <= t && t < sEnd[s]! && s >= lo[t]! && s <= hi[t]!;
  const past = (s: number, t: number): number => (active(s, t) ? ring[(t % R) * S + s]! : Infinity);
  const entry = (i: number, t: number): number => {
    const dt = t * hop - notes[i]!.on;
    return Math.min(CAP_ON, (0.5 * dt * dt) / (SIGMA_ON * SIGMA_ON)) - ONSET_BONUS * onsetNear(obs, t);
  };
  /* Leaving note i at frame t (its end), having entered it at frame `from`. */
  const exit = (i: number, t: number, from: number): number => {
    const dt = t * hop - notes[i]!.off;
    const r = Math.log(Math.max(1, t - from) / expDur[i]!);
    const sd = r < 0 ? DUR_SHORT : DUR_LONG;
    return Math.min(CAP_OFF, (0.5 * dt * dt) / (SIGMA_OFF * SIGMA_OFF)) + Math.min(CAP_DUR, (0.5 * r * r) / (sd * sd));
  };
  for (let t = 0; t < n; t += 1) {
    const row = (t % R) * S;
    const g = gapCost(obs, t);
    for (let s = lo[t]!; s <= hi[t]!; s += 1) {
      if (!(sStart[s]! <= t && t < sEnd[s]!)) continue;
      const i = s >> 1;
      let best = Infinity, from = 0, entered = 0;
      if (s % 2 === 0) {
        /* Gap i: stay, leave note i − 1, or skip note i − 1 (missing) within this frame. */
        if (t === 0 && s === 0) { best = g; from = 3; }
        const stay = past(s, t - 1) + g;
        if (stay < best) { best = stay; from = 0; }
        if (i > 0) {
          const left = past(s - 1, t - 1);
          if (left < Infinity) {
            const v = left + exit(i - 1, t, since[((t - 1) % R) * S + s - 1]!) + g;
            if (v < best) { best = v; from = 1; }
          }
          if (active(s - 2, t)) {
            const skip = ring[row + s - 2]! + MISSING;
            if (skip < best) { best = skip; from = 2; }
          }
        }
      } else {
        /* Note i: stay, enter from gap i (occupying minDur frames at once), or follow note i − 1 directly (legato). */
        const cents = notes[i]!.cents;
        const stay = past(s, t - 1);
        if (stay < Infinity) {
          entered = since[((t - 1) % R) * S + s]!;
          const inside = t - entered > INSIDE_AFTER ? ONSET_INSIDE * Math.max(0, obs.onset[t]! - 0.3) : 0;
          best = stay + noteCost(obs, t, cents) + inside; from = 0;
        }
        const d = minDur[i]!;
        const first = t - d + 1;
        if (first >= 0) {
          let block = 0;
          for (let u = first; u <= t; u += 1) block += noteCost(obs, u, cents);
          const before = first - 1;
          const fromGap = before < 0 ? (s === 1 ? 0 : Infinity) : past(s - 1, before);
          if (fromGap < Infinity) { const v = fromGap + entry(i, first) + block; if (v < best) { best = v; from = 1; entered = first; } }
          if (i > 0 && before >= 0) {
            const prev = past(s - 2, before);
            if (prev < Infinity) {
              const v = prev + exit(i - 1, first, since[(before % R) * S + s - 2]!) * 0.5 + entry(i, first) + LEGATO + block;
              if (v < best) { best = v; from = 2; entered = first; }
            }
          }
        }
      }
      ring[row + s] = best;
      since[row + s] = entered;
      bp[bpOff[t]! + s - lo[t]!] = from;
    }
  }
  /* Backtrack from the best final state. */
  const found: ({ a: number; b: number } | null)[] = notes.map(() => null);
  let t = n - 1;
  let s = S - 1;
  const endG = past(S - 1, n - 1), endN = past(S - 2, n - 1);
  if (endN < endG) s = S - 2;
  if (Math.min(endG, endN) === Infinity) return found;
  let noteEnd = -1;
  while (t >= 0) {
    const from = bp[bpOff[t]! + s - lo[t]!]!;
    if (s % 2 === 1) {
      const i = s >> 1;
      if (noteEnd < 0) noteEnd = t + 1;
      if (from === 0) { t -= 1; continue; }
      const first = t - minDur[i]! + 1;
      found[i] = { a: first, b: noteEnd };
      noteEnd = -1;
      t = first - 1;
      s = from === 1 ? s - 1 : s - 2;
      if (t < 0) break;
      continue;
    }
    if (from === 3) break;
    if (from === 0) { t -= 1; continue; }
    if (from === 1) { s -= 1; t -= 1; continue; }
    s -= 2; /* a skipped note: same frame */
  }
  return found;
}
