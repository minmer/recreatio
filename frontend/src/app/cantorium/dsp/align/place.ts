/**
 * 2026-12-25 — PLACING A NOTE'S TIMES (documentation/CANTORIUM.md §2.2): from a rough frame span (the score search or the
 * segmenter) to the times a `SungNote` carries —
 *
 *   start  the vowel onset, the musical onset: after silence or a consonant, where the pitched vowel begins (a voiced consonant
 *          m, n, l before it is recognised by the spectral change into the vowel, or its softer level, and skipped; after hiss
 *          the vowel begins where it takes over the zero crossings); in legato, where the pitch starts to move from the note
 *          before towards this one (a smooth step fitted to the glide; the glide belongs to the note it lands on);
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
/** A dropout of the tracker inside a legato transition: at most this many frames, zero crossings below this (per second). */
const DROPOUT_MAX = 16;
const DROPOUT_ZCR = 3000;
/** Level rise that tells a murmur (m, n, l) from the vowel after it (dB). */
const MURMUR_DB = 3.5;
/** A vowel's attack reaches back to where its level is this far below the early vowel (dB). */
const ATTACK_DB = 26;
/** A re-articulation: an onset peak stronger than this (0..1) where one note turns into the next. */
const REATTACK = 0.6;
/** Zero crossings per second from which a frame before the vowel is hiss (s, sz, an aspiration), not the voice. */
const HISS_ZCR = 3000;

/** The strongest local peak of the onset function in [from, to] above `min`, or -1. */
function onsetPeak(obs: Obs, from: number, to: number, min: number): number {
  let best = -1, bestOn = min;
  for (let t = Math.max(1, from); t <= Math.min(obs.n - 2, to); t += 1) {
    const o = obs.onset[t]!;
    if (o > bestOn && o >= obs.onset[t - 1]! && o >= obs.onset[t + 1]!) { best = t; bestOn = o; }
  }
  return best;
}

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
 * within [lo, hi). The midpoint crossing with the largest change around it finds the glide; a smooth step fitted around it gives its start. A repeated
 * pitch has no glide: the strongest onset or the deepest level dip near `at` decides.
 */
function legatoBoundary(obs: Obs, prev: Span, cur: Span, at: number, lo: number, hi: number): number {
  /* The two pitches over 400 ms each (two vibrato cycles: their centers, whatever the vibrato's phase at the boundary). */
  let p1 = medianIn(obs.cents, Math.max(prev.a, at - 80), Math.max(prev.a + 1, at - 8));
  let p2 = medianIn(obs.cents, Math.min(cur.b - 1, at + 8), Math.min(cur.b, at + 80));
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
  if (Math.abs(delta) < 100) {
    /* A small step inside a vibrato crosses its midpoint several times: a clear re-attack next to the boundary decides. */
    const best = onsetPeak(obs, Math.max(lo, at - 6), Math.min(hi - 1, at + 6), REATTACK);
    if (best >= 0) return best;
  }
  const mid = (p1 + p2) / 2;
  const dir = Math.sign(delta);
  /* Of the crossings (a vibrato adds some), the real step: the largest change between the 100 ms before and after it. */
  let cross = -1, crossX = 0, step = -Infinity;
  for (let t = Math.max(lo, 1); t < hi - 1; t += 1) {
    const u = pitchAt(obs, t), v = pitchAt(obs, t + 1);
    if (Number.isNaN(u) || Number.isNaN(v)) continue;
    if ((u - mid) * dir <= 0 && (v - mid) * dir > 0) {
      const x = t + (v === u ? 0 : (mid - u) / (v - u));
      const change = (medianIn(obs.cents, t + 2, t + 22) - medianIn(obs.cents, t - 20, t)) * dir;
      const sc = Number.isNaN(change) ? -Infinity : change - 0.5 * Math.abs(x - at);
      if (cross < 0 || sc > step) { cross = t; crossX = x; step = sc; }
    }
  }
  if (cross < 0) return at;
  return Math.max(prev.a + 4, glideStart(obs, p1, delta, crossX, lo, hi));
}

/** Glide lengths tried by `glideStart` (frames, 30–120 ms; a longer one is a vibrato running into the glide). */
const GLIDES = [6, 8, 10, 12, 14, 17, 20, 24];

/**
 * The start of a glide from `p1` by `delta` whose midpoint is near frame `crossX`: the smooth step p1 + Δ·S((t − t0)/L) that fits
 * the pitch around it best (least squares, each frame's error capped at 80 ct so tracker slips do not pull), over glide lengths
 * and midpoints within ±40 ms of the crossing. The whole curve decides, not the slope at one point.
 */
function glideStart(obs: Obs, p1: number, delta: number, crossX: number, lo: number, hi: number): number {
  const from = Math.max(lo, Math.floor(crossX) - 14), to = Math.min(hi, Math.ceil(crossX) + 24);
  const ts: number[] = [], ps: number[] = [];
  for (let t = from; t < to; t += 1) if (obs.pitched[t] === 1) { ts.push(t); ps.push(obs.cents[t]!); }
  if (ts.length < 8) return crossX - 6;
  const CAP = 80 * 80;
  let best = crossX - 6, bestE = Infinity;
  for (const L of GLIDES) {
    for (let c = crossX - 8; c <= crossX + 8; c += 0.5) {
      const t0 = c - L / 2;
      let e = 0;
      for (let i = 0; i < ts.length && e < bestE; i += 1) {
        const x = (ts[i]! - t0) / L;
        const sx = x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
        const d = ps[i]! - (p1 + delta * sx);
        e += Math.min(CAP, d * d);
      }
      if (e < bestE) { bestE = e; best = t0; }
    }
  }
  return best;
}

/** The level smoothed over three frames. */
const levelAt = (obs: Obs, t: number): number => (obs.level[Math.max(0, t - 1)]! + obs.level[t]! + obs.level[Math.min(obs.n - 1, t + 1)]!) / 3;

/**
 * The vowel onset of a note whose pitched material starts at frame `a` after a break (frames), and whether a voiced consonant
 * (m, n, l, w) comes first: a clear onset 20–200 ms into the pitched material at a steady pitch with a louder or brighter vowel
 * after it, else a softer plateau followed by a quick rise of the level.
 */
function vowelOnset(obs: Obs, a: number, b: number): { readonly at: number; readonly murmur: boolean } {
  const until = Math.min(b, a + 50);
  if (until - a < 12) return { at: a, murmur: false };
  /*
   * A clear onset 20–200 ms into the pitched material at a steady pitch, with the vowel louder or brighter after it than the
   * murmur before (more zero crossings: the murmur's energy sits low, under 500 Hz): the murmur turning into the vowel. This is
   * the sharpest cue — the level step can be small when the murmur's formant sits on the fundamental, and the tracker often
   * drops out right there.
   */
  const peak = onsetPeak(obs, a + 4, Math.min(until - 2, a + 40), 0.45);
  if (peak > 0) {
    let murmurFrames = 0;
    for (let t = a; t < peak - 1; t += 1) murmurFrames += obs.pitched[t]!;
    const before = medianIn(obs.cents, a, peak - 1), after = medianIn(obs.cents, peak + 2, Math.min(b, peak + 14));
    const lb = medianIn(obs.level, Math.max(a, peak - 9), peak - 1), la = medianIn(obs.level, peak + 2, Math.min(b, peak + 14));
    const zb = medianIn(obs.zcr, Math.max(a, peak - 9), peak - 1), za = medianIn(obs.zcr, peak + 2, Math.min(b, peak + 14));
    const changes = la - lb >= 1 || za >= 1.3 * zb;
    if (murmurFrames >= 3 && Math.abs(after - before) < 50 && changes) return { at: peak, murmur: true };
  }
  /* Else a softer stretch (its plateau, not its own attack) followed by a quick rise of the level. */
  let top = -Infinity;
  for (let t = a; t < until; t += 1) top = Math.max(top, levelAt(obs, t));
  let r = a;
  while (r < until && levelAt(obs, r) < top - 2) r += 1;
  if (r - a >= 8) {
    const murmurL = medianIn(obs.level, a, r - 4);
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
  return { at: a, murmur: false };
}

/**
 * Where the vowel's attack begins, from its first pitched frame `a`: back over unpitched frames while the level keeps falling
 * (over one or two frames) and stays within ATTACK_DB of the early vowel — the tracker finds a pitch only once the attack has
 * grown; a consonant's plateau or the dip before the vowel stops the walk, unless the frame is already the vowel at nearly its
 * level — weakly voiced, or with as few zero crossings — before the tracker locks on (typical of high voices). After hiss the
 * vowel begins where it takes over the zero crossings (`hissEnd`). Frames, fractional.
 */
function attackStart(obs: Obs, a: number, limit: number): number {
  const top = medianIn(obs.level, a, Math.min(obs.n, a + 12));
  const zv = medianIn(obs.zcr, a, Math.min(obs.n, a + 6));
  let t = a;
  while (t - 1 >= limit && a - t < 12 && obs.pitched[t - 1] !== 1 && obs.level[t - 1]! >= top - ATTACK_DB) {
    const fall1 = obs.level[t]! - obs.level[t - 1]!;
    const fall2 = obs.level[Math.min(obs.n - 1, t + 1)]! - obs.level[t - 1]!;
    /* The vowel before the tracker locks on: at nearly the note's level, weakly voiced or as few zero crossings as the vowel. */
    const body = obs.level[t - 1]! >= top - 6 && (obs.voicing[t - 1]! >= 0.1 || obs.zcr[t - 1]! <= 1.5 * zv + 300);
    if (fall1 < 1 && fall2 < 1.5 && !body) break;
    t -= 1;
  }
  return Math.max(t, hissEnd(obs, t, a, top));
}

/**
 * After hiss (s, sz, an aspiration) the walk back ends in the dip where the hiss fades and the vowel grows, before the vowel
 * begins; the vowel begins where it takes over the zero crossings — halfway from the hiss's rate to the vowel's (frames,
 * fractional). -1 when no audible hiss comes directly before.
 */
function hissEnd(obs: Obs, t: number, a: number, top: number): number {
  const zh = medianIn(obs.zcr, Math.max(0, t - 6), t + 1), lh = medianIn(obs.level, Math.max(0, t - 6), t + 1);
  if (!(zh >= HISS_ZCR) || !(lh >= top - 40)) return -1;
  const zv = medianIn(obs.zcr, a, Math.min(obs.n, a + 6));
  const mid = (zh + zv) / 2;
  for (let u = t + 1; u <= Math.min(obs.n - 1, a + 2); u += 1) {
    const z0 = obs.zcr[u - 1]!, z1 = obs.zcr[u]!;
    if (z1 <= mid && z0 > mid) return u - 1 + (z0 - mid) / (z0 - z1);
  }
  return -1;
}

/**
 * The first frame of the consonant (cluster) before frame `at`, not before `limit`; `at` when there is none. Unvoiced frames
 * (and voiced ones without a pitch: z, w) count, in stretches joined by closures of up to 30 ms; frames classed as breath count
 * only directly before the vowel (an h, or a soft k the classifier took for breath), up to 100 ms. The earliest stretch is
 * dropped when it starts at the previous note's end: that is its release or final consonant.
 */
function consonantStart(obs: Obs, at: number, limit: number): number {
  const starts: number[] = [];
  let inStretch = false, quiet = 0, adjacent = true;
  for (let t = at - 1; t >= limit && at - t <= CONSONANT_MAX; t -= 1) {
    if (obs.pitched[t] === 1) break;
    const c = obs.cls[t];
    const cons = c === UNVOICED || c === VOICED || (c === BREATH && adjacent && at - t <= 20);
    if (cons) {
      if (inStretch) starts[starts.length - 1] = t; else { starts.push(t); inStretch = true; }
      quiet = 0;
      if (c !== BREATH) adjacent = false;
    } else if (c === SILENCE && quiet < 6) { quiet += 1; inStretch = false; adjacent = false; }
    else break;
  }
  if (starts.length === 0) return at;
  if (starts.length > 1 && limit > 0 && starts[starts.length - 1]! <= limit + 3) starts.pop();
  return starts[starts.length - 1]!;
}

/**
 * How two neighbouring spans join: 0 apart; 1 legato (pitched all through); 2 a dropout — the tracker lost the voice for a
 * moment (at most 80 ms, low zero crossings, the level near the notes', no silence or breath): a legato transition or a soft
 * re-articulation, not a consonant.
 */
function joinOf(obs: Obs, p: Span, c: Span): 0 | 1 | 2 {
  const gap = c.a - p.b;
  if (gap > LEGATO_GAP) return 0;
  let all = true;
  for (let t = p.b; t < c.a; t += 1) if (obs.pitched[t] !== 1) { all = false; break; }
  if (all) return 1;
  if (gap > DROPOUT_MAX) return 0;
  const near = Math.min(medianIn(obs.level, Math.max(p.a, p.b - 10), p.b), medianIn(obs.level, c.a, Math.min(c.b, c.a + 10)));
  if (Number.isNaN(near)) return 0;
  for (let t = p.b; t < c.a; t += 1) {
    const cl = obs.cls[t];
    if (cl === SILENCE || cl === BREATH || obs.zcr[t]! > DROPOUT_ZCR || obs.level[t]! < near - 12) return 0;
  }
  return 2;
}

/** The boundary inside a dropout: where the voice was lost when the pitch changes, else the deepest level dip. */
function dropoutBoundary(obs: Obs, p: Span, c: Span): number {
  const p1 = medianIn(obs.cents, Math.max(p.a, p.b - 20), p.b), p2 = medianIn(obs.cents, c.a, Math.min(c.b, c.a + 20));
  if (!Number.isNaN(p1) && !Number.isNaN(p2) && Math.abs(p2 - p1) >= 50) return p.b;
  let at = p.b, low = Infinity;
  for (let t = p.b; t < c.a; t += 1) if (obs.level[t]! < low) { low = obs.level[t]!; at = t; }
  return at;
}

/** Place every span (any order; the result follows the input order). Spans must not overlap. */
export function placeNotes(obs: Obs, spans: readonly Span[]): Placed[] {
  const order = spans.map((_, i) => i).sort((x, y) => spans[x]!.a - spans[y]!.a);
  const hop = obs.hop;
  const k = order.length;
  const legato = new Uint8Array(k);
  /* Legato boundaries first (frames). */
  const bound = new Float64Array(k).fill(NaN);
  for (let j = 1; j < k; j += 1) {
    const p = spans[order[j - 1]!]!, c = spans[order[j]!]!;
    const join = joinOf(obs, p, c);
    if (join === 0) continue;
    legato[j] = 1;
    if (join === 2) { bound[j] = dropoutBoundary(obs, p, c); continue; }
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
      start = v.murmur ? v.at * hop : attack * hop;
      /* Before a murmur (m, n, l) the consonant starts with it, or earlier with an unvoiced one before it. */
      pre = consonantStart(obs, Math.floor(attack), prevEnd) * hop;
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
