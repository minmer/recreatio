/**
 * 2026-12-25 — PLACING A NOTE'S TIMES (documentation/CANTORIUM.md §2.2): from a rough frame span (the score search or the
 * segmenter) to the times a `SungNote` carries —
 *
 *   start  the vowel onset, the musical onset: after silence or a consonant, where the pitched vowel begins (a voiced consonant
 *          m, n, l before it is recognised by its softer level and skipped); in legato, where the pitch starts to move from the
 *          note before towards this one (its glide belongs to the note it lands on);
 *   pre    the start of the consonant before the vowel (unvoiced frames, clusters with short closures included), else `start`;
 *   end    the last pitched frame of the note, or the next note's start in legato;
 *   stable the part between the transitions, as `decompose.ts` finds them.
 *
 * Shared by score alignment (`align.ts`) and free mode (`freeNotes.ts`). Pure.
 */

import type { F0Track, SungNote } from '../types';
import { BREATH, SILENCE, UNVOICED, VOICED } from '../types';
import { noteComponents } from '../decompose';
import type { Obs } from './obs';
import { medianIn } from './obs';

/** A rough span: frames [a, b) and the pitch it means (cents; NaN = take it from the curve). */
export interface Span {
  readonly a: number;
  readonly b: number;
  readonly cents: number;
}

/** A placed note: times in seconds, the frames it covers, and whether it follows the note before without a break. */
export interface Placed {
  readonly pre: number;
  readonly start: number;
  readonly end: number;
  readonly legatoIn: boolean;
}

/** Legato: the frames between two spans are all pitched and at most this many. */
const LEGATO_GAP = 30;
/** How far a span may grow over neighbouring pitched frames (frames). */
const GROW = 30;
/** Longest consonant (cluster) before a vowel (frames). */
const CONSONANT_MAX = 60;
/** Level rise that tells a murmur (m, n, l) from the vowel after it (dB). */
const MURMUR_DB = 3.5;
/** A vowel's attack reaches back to where its level is this far below the early vowel (dB). */
const ATTACK_DB = 26;
/** Shift of a detected attack start to the vowel onset (s), calibrated on synthetic takes with the real features. */
const ONSET_SHIFT = 0;

/** The pitch smoothed over three frames (median of the pitched ones), NaN where none. */
function pitchAt(obs: Obs, t: number): number {
  const v: number[] = [];
  for (let k = Math.max(0, t - 1); k <= Math.min(obs.n - 1, t + 1); k += 1) if (obs.pitched[k] === 1) v.push(obs.cents[k]!);
  if (v.length === 0) return NaN;
  v.sort((x, y) => x - y);
  return v[v.length >> 1]!;
}

/**
 * Where the pitch starts to move from the note before to this one (frames, fractional), searched around the rough boundary `at`
 * within [lo, hi). The midpoint crossing is robust; the glide's length follows from its slope there (a smooth step of height Δ
 * has slope 1.5·Δ/length in its middle), and the onset is half a glide before the midpoint. A repeated pitch has no glide: the
 * strongest onset or the deepest level dip near `at` decides.
 */
function legatoBoundary(obs: Obs, prev: Span, cur: Span, at: number, lo: number, hi: number): number {
  let p1 = medianIn(obs.cents, Math.max(prev.a, at - 40), Math.max(prev.a + 1, at - 8));
  let p2 = medianIn(obs.cents, Math.min(cur.b - 1, at + 8), Math.min(cur.b, at + 40));
  if (Number.isNaN(p1)) p1 = prev.cents;
  if (Number.isNaN(p2)) p2 = cur.cents;
  if (Number.isNaN(p1) || Number.isNaN(p2)) return at;
  const delta = p2 - p1;
  if (Math.abs(delta) < 50) {
    let best = at, bestOn = 0.3;
    for (let t = Math.max(lo, at - 12); t <= Math.min(hi - 1, at + 12); t += 1) if (obs.onset[t]! > bestOn) { bestOn = obs.onset[t]!; best = t; }
    if (best !== at) return best;
    let dip = at, dipL = Infinity;
    for (let t = Math.max(lo, at - 12); t <= Math.min(hi - 1, at + 12); t += 1) if (obs.level[t]! < dipL) { dipL = obs.level[t]!; dip = t; }
    const around = medianIn(obs.level, Math.max(lo, at - 20), Math.min(hi, at + 20));
    return around - dipL >= 3 ? dip : at;
  }
  const mid = (p1 + p2) / 2;
  const dir = Math.sign(delta);
  let cross = -1, crossX = 0;
  for (let t = Math.max(lo, 1); t < hi - 1; t += 1) {
    const u = pitchAt(obs, t), v = pitchAt(obs, t + 1);
    if (Number.isNaN(u) || Number.isNaN(v)) continue;
    if ((u - mid) * dir <= 0 && (v - mid) * dir > 0) {
      const x = t + (v === u ? 0 : (mid - u) / (v - u));
      if (cross < 0 || Math.abs(x - at) < Math.abs(crossX - at)) { cross = t; crossX = x; }
    }
  }
  if (cross < 0) return at;
  const a = Math.max(lo, cross - 2), b = Math.min(hi - 1, cross + 3);
  const pa = pitchAt(obs, a), pb = pitchAt(obs, b);
  const slope = Number.isNaN(pa) || Number.isNaN(pb) || b === a ? 0 : Math.abs(pb - pa) / ((b - a) * obs.hop);
  const glide = slope > 0 ? Math.max(0.02, Math.min(0.25, (1.5 * Math.abs(delta)) / slope)) : 0.06;
  return Math.max(prev.a + 4, crossX - glide / 2 / obs.hop);
}

/** The level smoothed over three frames. */
const levelAt = (obs: Obs, t: number): number => (obs.level[Math.max(0, t - 1)]! + obs.level[t]! + obs.level[Math.min(obs.n - 1, t + 1)]!) / 3;

/**
 * The vowel onset of a note whose pitched material starts at frame `a` after a break (frames), and whether a voiced consonant
 * (m, n, l, w) comes first: a softer stretch followed by a quick rise of the level, or a clear onset 40–200 ms into the pitched
 * material with the level rising across it.
 */
function vowelOnset(obs: Obs, a: number, b: number): { readonly at: number; readonly murmur: boolean } {
  const until = Math.min(b, a + 50);
  if (until - a < 12) return { at: a, murmur: false };
  let top = -Infinity;
  for (let t = a; t < until; t += 1) top = Math.max(top, levelAt(obs, t));
  let r = a;
  while (r < until && levelAt(obs, r) < top - 2) r += 1;
  if (r - a >= 8) {
    let s = 0, c = 0;
    for (let t = a; t < r - 4; t += 1) { s += levelAt(obs, t); c += 1; }
    const murmurL = c > 0 ? s / c : top;
    if (murmurL <= top - MURMUR_DB) {
      /* The rise must be quick (a vowel after a consonant), not a slow swell. */
      const thr = (murmurL + top) / 2;
      let k = a;
      while (k < r && levelAt(obs, k) < thr) k += 1;
      let lowFrom = k;
      while (lowFrom > a && levelAt(obs, lowFrom) > murmurL + 1) lowFrom -= 1;
      if (r - lowFrom <= 10) return { at: k, murmur: true };
    }
  }
  let best = -1, bestOn = 0.45;
  for (let t = a + 8; t < Math.min(until - 1, a + 40); t += 1) {
    const o = obs.onset[t]!;
    if (o > bestOn && o >= obs.onset[t - 1]! && o >= obs.onset[t + 1]!) { best = t; bestOn = o; }
  }
  if (best > 0) {
    const before = medianIn(obs.level, a, best - 2), after = medianIn(obs.level, best + 2, Math.min(until, best + 12));
    if (after - before >= 2) return { at: best, murmur: true };
  }
  return { at: a, murmur: false };
}

/**
 * Where the vowel's attack begins, from its first pitched frame `a`: back over unpitched frames while the level keeps falling
 * (≥ 1 dB a frame) and stays within ATTACK_DB of the early vowel — the tracker only finds a pitch once the attack has grown.
 */
function attackStart(obs: Obs, a: number, limit: number): number {
  const top = medianIn(obs.level, a, Math.min(obs.n, a + 12));
  let t = a;
  while (t - 1 >= limit && a - t < 8 && obs.pitched[t - 1] !== 1 && obs.level[t - 1]! >= top - ATTACK_DB && obs.level[t - 1]! <= obs.level[t]! - 1) t -= 1;
  return t;
}

/**
 * The first frame of the consonant (cluster) before frame `at`, not before `limit`; `at` when there is none. Unvoiced frames
 * (and voiced ones without a pitch: z, w) count, with closures of up to 30 ms inside a cluster; frames classed as breath count
 * only directly before the vowel (an h, or a soft k the classifier took for breath), up to 100 ms.
 */
function consonantStart(obs: Obs, at: number, limit: number): number {
  let first = at, quiet = 0, adjacent = true;
  for (let t = at - 1; t >= limit && at - t <= CONSONANT_MAX; t -= 1) {
    if (obs.pitched[t] === 1) break;
    const c = obs.cls[t];
    if (c === UNVOICED || c === VOICED) { first = t; quiet = 0; adjacent = false; }
    else if (c === BREATH && adjacent && at - t <= 20) first = t;
    else if (c === SILENCE && quiet < 6) { quiet += 1; adjacent = false; }
    else break;
  }
  return first;
}

/** Place every span (any order; the result follows the input order). Spans must not overlap. */
export function placeNotes(obs: Obs, spans: readonly Span[]): Placed[] {
  const order = spans.map((_, i) => i).sort((x, y) => spans[x]!.a - spans[y]!.a);
  const hop = obs.hop;
  const k = order.length;
  const legato = new Uint8Array(k);
  for (let j = 1; j < k; j += 1) {
    const p = spans[order[j - 1]!]!, c = spans[order[j]!]!;
    if (c.a - p.b > LEGATO_GAP) continue;
    let all = true;
    for (let t = p.b; t < c.a; t += 1) if (obs.pitched[t] !== 1) { all = false; break; }
    if (all) legato[j] = 1;
  }
  /* Legato boundaries first (frames). */
  const bound = new Float64Array(k).fill(NaN);
  for (let j = 1; j < k; j += 1) {
    if (legato[j] !== 1) continue;
    const p = spans[order[j - 1]!]!, c = spans[order[j]!]!;
    const at = Math.round((p.b + c.a) / 2);
    const lo = Math.max(p.a + 2, p.b - 24), hi = Math.min(c.b - 2, c.a + 24);
    bound[j] = hi > lo ? legatoBoundary(obs, p, c, at, lo, hi) : at;
  }
  const out: Placed[] = new Array<Placed>(spans.length);
  for (let j = 0; j < k; j += 1) {
    const sp = spans[order[j]!]!;
    const prevEnd = j > 0 ? spans[order[j - 1]!]!.b : 0;
    const nextA = j + 1 < k ? spans[order[j + 1]!]!.a : obs.n;
    let start: number, pre: number;
    if (legato[j] === 1) {
      start = bound[j]! * hop;
      pre = start;
    } else {
      let a = sp.a;
      while (a > prevEnd && sp.a - a < GROW && obs.pitched[a - 1] === 1) a -= 1;
      const v = vowelOnset(obs, a, sp.b);
      const attack = attackStart(obs, a, prevEnd);
      start = v.murmur ? v.at * hop : attack * hop + ONSET_SHIFT;
      /* Before a murmur (m, n, l) the consonant starts with it, or earlier with an unvoiced one before it. */
      pre = consonantStart(obs, attack, prevEnd) * hop;
    }
    let end: number;
    if (j + 1 < k && legato[j + 1] === 1) end = bound[j + 1]! * hop;
    else {
      let b = sp.b;
      while (b < nextA && b - sp.b < GROW && obs.pitched[b] === 1) b += 1;
      end = b * hop;
    }
    if (end <= start) end = start + hop;
    out[order[j]!] = { pre: Math.min(pre, start), start, end, legatoIn: legato[j] === 1 };
  }
  return out;
}

/** The stable part of a placed note: between the transitions `noteComponents` finds; the whole note when it has no pitch. */
export function stableOf(track: F0Track, id: string, pre: number, start: number, end: number): readonly [number, number] {
  const probe: SungNote = { id, target: null, pre, start, end, stable: [start, end], confidence: 1 };
  const comp = noteComponents(track, probe);
  if (comp === null) return [start, end];
  const n = comp.inTransition.length;
  let a = 0;
  while (a < n && comp.inTransition[a] === 1) a += 1;
  let b = n;
  while (b > a && comp.inTransition[b - 1] === 1) b -= 1;
  if (b <= a) return [start, end];
  return [Math.max(start, (comp.from + a) * track.hop), Math.min(end, (comp.from + b) * track.hop)];
}
