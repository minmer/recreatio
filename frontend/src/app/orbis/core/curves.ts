/**
 * ORBIS — KNOWNESS AS CURVES (order 4.3).
 *
 * The calculation of an answer is today's (`cogita/knowness.ts`: `step`, the adjustable spacing, 0.4 after a mistake).
 * New is what is made of it: today's √(10 / (1 + 9·t/interval)) starts at 316 percent; here everything above 100 counts as
 * 100. That is a curve which is flat until the interval is over and then falls: with
 *
 *   start = at − interval/9     scale = √(10·interval/9)
 *
 * `scale / √(now − start)` is exactly today's value, 1 at `at + interval`, and `min(height, …)` cuts it off.
 * A partly right answer is cut off FIRST and then multiplied by its correctness, so it never stands above it.
 */

import { CORRECT_FROM, stateOf, type CardState, type Mark, type Spacing } from '../../cogita/knowness';
import { EPS, GONE, SECURE, WARN, type Curve, type Dates } from './types';

export const FLAT_ZERO: Curve = { height: 0, scale: 0, start: 0 };

/** The latest moment a JavaScript date can hold. */
const END = 8.64e15;

export function curveOf(state: CardState | null): Curve {
  if (state === null || !(state.q > 0)) return FLAT_ZERO;
  const height = state.q >= CORRECT_FROM - EPS ? 1 : state.q;
  return { height, scale: height * Math.sqrt((10 * state.interval) / 9), start: state.at - state.interval / 9 };
}

/** As the earlier worlds show it: a partly right answer, too, starts above 100 percent there, and only what is above is cut off. */
export const curveAsBefore = (at: number, interval: number, q: number): Curve =>
  (q > 0 ? { height: 1, scale: q * Math.sqrt((10 * Math.max(1, interval)) / 9), start: at - Math.max(1, interval) / 9 } : FLAT_ZERO);

export const curveOfMarks = (marks: readonly Mark[], spacing?: Spacing): Curve => curveOf(stateOf(marks, spacing));

export function valueAt(curve: Curve, now: number): number {
  if (curve.height <= 0) return 0;
  const since = now - curve.start;
  return since <= 0 ? curve.height : Math.min(curve.height, curve.scale / Math.sqrt(since));
}

/** One summand of a group: its own knowledge with share 1, or a covering question with its share. */
export interface Term { readonly share: number; readonly curve: Curve }

/** The knowness of a group: at most 100 percent of the sum. Rounding errors of the shares are evened out. */
export function sumAt(terms: readonly Term[], now: number): number {
  let sum = 0;
  for (const t of terms) sum += t.share * valueAt(t.curve, now);
  return sum >= SECURE - EPS ? 1 : sum;
}

/** The last moment from `now` on at which the sum still reaches `level`; `null`: it does not reach it now. */
function lastAbove(terms: readonly Term[], level: number, now: number): number | null {
  if (sumAt(terms, now) < level - EPS) return null;
  /* Every summand only falls, so the sum does. It never lies above pull/√(t − latest start); a hair below `level`, so that
     the tolerance of `sumAt` cannot reach beyond the end of the search. */
  let pull = 0;
  let latest = -Infinity;
  for (const t of terms) {
    if (t.curve.height <= 0 || t.share <= 0) continue;
    pull += t.share * t.curve.scale;
    latest = Math.max(latest, t.curve.start);
  }
  let low = now;
  let high = Math.min(END, Math.max(now, latest + (pull / (level - 2 * EPS)) ** 2) + 1);
  if (sumAt(terms, high) >= level - EPS) return high; /* only at the end of time */
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (mid <= low) break;
    if (sumAt(terms, mid) >= level - EPS) low = mid; else high = mid;
  }
  return low;
}

/** The best of the curves that count beside a sum. */
export const bestOf = (past: readonly Curve[], now: number): number => past.reduce((best, c) => Math.max(best, valueAt(c, now)), 0);

/** Exact to the millisecond, from the complete list of summands. `past`: curves beside the sum, of which the best counts. */
export function datesOf(terms: readonly Term[], now: number, past: readonly Curve[] = []): Dates {
  const last = (level: number): number | null => past.reduce<number | null>((best, curve) => {
    const one = lastAbove([{ share: 1, curve }], level, now);
    return one === null || (best !== null && best >= one) ? best : one;
  }, lastAbove(terms, level, now));
  return { due: last(SECURE), warn: last(WARN), gone: last(GONE) };
}

/* -- Three numbers for many covers ------------------------------------------------------------------------ */

/** One curve for several summands, fitted where they have fallen to 80 and to 20 percent of what they are now. */
export function fit(terms: readonly Term[], now: number): Curve {
  let height = 0;
  for (const t of terms) height += t.share * valueAt(t.curve, now);
  if (height <= EPS) return FLAT_ZERO;
  /* `sumAt` caps at 1; for the fit the sum is scaled so that it never gets there. */
  const scaled = terms.map((t) => ({ share: t.share / (2 * height), curve: t.curve }));
  const high = lastAbove(scaled, 0.4, now) ?? now;
  const low = lastAbove(scaled, 0.1, now) ?? now;
  const start = (16 * high - low) / 15;
  return { height, scale: 0.8 * height * Math.sqrt(Math.max(1, high - start)), start };
}

const endOf = (t: Term): number => t.curve.start + (t.curve.scale / Math.max(EPS, t.curve.height)) ** 2;

/**
 * The covers as two curves, the quick and the slow ones. The border between them is tried at up to `TRIES` places; the one
 * that stays closest to the exact sum is kept. Only for the display and for choosing the next question.
 */
const TRIES = 10;
const PROBES = 14;
export function split(covers: readonly Term[], now: number): { readonly quick: Curve; readonly slow: Curve } {
  const live = covers.filter((t) => t.share * valueAt(t.curve, now) > EPS).sort((a, b) => endOf(a) - endOf(b));
  if (live.length === 0) return { quick: FLAT_ZERO, slow: FLAT_ZERO };
  if (live.length === 1) return { quick: FLAT_ZERO, slow: fit(live, now) };
  const longest = Math.max(60_000, endOf(live[live.length - 1]) - now);
  /* From a hundredth of the longest hold to thirty times of it, evenly on a logarithmic scale. */
  const probes = Array.from({ length: PROBES }, (_, i) => now + longest * 0.01 * 3000 ** (i / (PROBES - 1)));
  const exact = probes.map((at) => live.reduce((sum, t) => sum + t.share * valueAt(t.curve, at), 0));
  let best = { quick: FLAT_ZERO, slow: fit(live, now) };
  let least = Infinity;
  const tries = Math.min(TRIES, live.length - 1);
  for (let i = 1; i <= tries; i += 1) {
    const cut = Math.max(1, Math.round((i * live.length) / (tries + 1)));
    const quick = fit(live.slice(0, cut), now);
    const slow = fit(live.slice(cut), now);
    let off = 0;
    for (let p = 0; p < probes.length; p += 1) off = Math.max(off, Math.abs(Math.min(1, valueAt(quick, probes[p]) + valueAt(slow, probes[p])) - Math.min(1, exact[p])));
    if (off < least) { least = off; best = { quick, slow }; }
  }
  return best;
}
