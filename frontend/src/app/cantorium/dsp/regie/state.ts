/**
 * 2026-12-26 — WHERE A VOICE STANDS (documentation/CANTORIUM.md "Control room"): per phrase the take that plays it, who chose it (the
 * Cantorium, or the singer — by an answer, a remedy, a lock, or by hand in the editor), one of five states for the map, what stays
 * untouched when the Cantorium chooses again, and the one next step with the minutes that are left. Pure.
 */

import type { CompSegment, PhraseState, ReviewDoc, ReviewLock } from '../../store/model';
import { mainTake, soundingSpan, type LockedSpan } from '../takes';
import { REGIE } from './constants';
import { sharedFault } from './retakes';
import type { Facts, PhraseChoice, PhraseFact } from './types';

export interface Place {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  /** The take that plays the phrase now, and what is known of it. */
  readonly take: string | null;
  readonly fact: PhraseFact | null;
  readonly choice: PhraseChoice | null;
  readonly lock: ReviewLock | null;
  /** Changed in the editor since the control room last put the voice together. */
  readonly byHand: boolean;
  readonly state: PhraseState;
  /** The best value of any take, and how many takes are good here. */
  readonly best: number;
  readonly good: number;
  /** Notes no take holds. */
  readonly nowhere: readonly number[];
}

const over = (a: { readonly from: number; readonly to: number }, b: { readonly from: number; readonly to: number }): boolean => a.from < b.to - 0.01 && a.to > b.from + 0.01;

/** The segments inside [from, to), cut to it. */
export const sliceOf = (segments: readonly CompSegment[], from: number, to: number): CompSegment[] =>
  segments.filter((s) => s.to > from + 1e-6 && s.from < to - 1e-6).map((s) => ({ ...s, from: Math.max(s.from, from), to: Math.min(s.to, to) }));

const sameSlice = (a: readonly CompSegment[], b: readonly CompSegment[]): boolean =>
  a.length === b.length && a.every((s, i) => s.take === b[i]!.take && Math.abs(s.from - b[i]!.from) < 0.005 && Math.abs(s.to - b[i]!.to) < 0.005);

/** Where a phrase sounds in the take that plays it. */
export function spanOf(facts: Facts, index: number, take: string | null): [number, number] {
  const p = facts.phrases[index]!;
  return soundingSpan(p.takes.find((t) => t.take === take)?.notes ?? [], p.from, p.to);
}

/** Was this phrase chosen by hand in the editor? Without a comp of the control room: any comp not made automatically was. */
function handMade(comp: { readonly segments: readonly CompSegment[]; readonly auto?: boolean } | undefined, applied: readonly CompSegment[] | undefined, from: number, to: number): boolean {
  if (comp === undefined) return false;
  if (applied === undefined) return comp.auto !== true;
  return !sameSlice(sliceOf(comp.segments, from, to), sliceOf(applied, from, to));
}

export function placesOf(input: {
  readonly facts: Facts;
  readonly comp: { readonly segments: readonly CompSegment[]; readonly auto?: boolean } | undefined;
  /** What plays: the comp's segments, or the one take that plays. */
  readonly segments: readonly CompSegment[];
  readonly review: ReviewDoc;
  /** Phrases with an open question. */
  readonly asked?: ReadonlySet<number>;
}): Place[] {
  const { facts, segments, review } = input;
  const locks = Object.values(review.locks), retakes = Object.values(review.retakes);
  return facts.phrases.map((p, index) => {
    const take = mainTake(segments, p.from, p.to);
    const fact = p.takes.find((t) => t.take === take) ?? null;
    const lock = locks.filter((l) => over(l, p)).sort((a, b) => (a.made < b.made ? 1 : -1))[0] ?? null;
    const byHand = lock === null && handMade(input.comp, review.applied, p.from, p.to);
    const sung = p.takes.filter((t) => t.sung > 0);
    const best = sung.reduce((m, t) => Math.max(m, t.value), 0);
    const nowhere = p.targets.filter((n) => sung.every((t) => t.missing.includes(n)));
    const mine = retakes.filter((r) => over(r, p));
    const wanted = mine.some((r) => r.state === 'open');
    const dropped = mine.some((r) => r.state !== 'open');
    const weak = sung.length > 0 && (best < REGIE.weak || nowhere.length > 0 || (best < REGIE.good && sharedFault(sung, p.targets)));
    const state: PhraseState = sung.length === 0 ? 'missing'
      : wanted || (weak && !dropped && lock === null && !byHand) ? 'again'
        : input.asked?.has(index) === true ? 'question'
          : lock !== null || byHand ? 'mine' : 'good';
    return { index, from: p.from, to: p.to, take, fact, choice: facts.plan.choices[index] ?? null, lock, byHand, state, best, good: sung.filter((t) => t.value >= REGIE.good && t.missing.length === 0).length, nowhere };
  });
}

/** What no automatic step may change: the locked phrases and those chosen by hand, exactly as they sound now. */
export function lockedSpans(facts: Facts, places: readonly Place[], segments: readonly CompSegment[], all = false): LockedSpan[] {
  const out: LockedSpan[] = [];
  for (const p of places) {
    if (p.take === null || (!all && p.lock === null && !p.byHand)) continue;
    let [from, to] = spanOf(facts, p.index, p.take);
    /* Never into the phrase beside it. */
    const before = places[p.index - 1], after = places[p.index + 1];
    if (before !== undefined) from = Math.max(from, Math.min(p.from, spanOf(facts, before.index, before.take)[1]));
    if (after !== undefined) to = Math.min(to, Math.max(p.to, spanOf(facts, after.index, after.take)[0]));
    out.push({ from, to, segments: sliceOf(segments, from, to) });
  }
  return out;
}

export interface Section {
  readonly places: readonly Place[];
  /** Good takes of its phrases (the middle one), and whether more would help. */
  readonly good: number;
  readonly enough: boolean;
  /** Places weak in every take: more takes of the whole do not help there. */
  readonly weak: number;
}

/** The voice in sections: a new one after a rest of a bar or more, and after eight phrases. */
export function sectionsOf(places: readonly Place[], barS: number): Section[] {
  const out: Place[][] = [];
  for (const p of places) {
    const top = out[out.length - 1], last = top?.[top.length - 1];
    if (top === undefined || last === undefined || top.length >= 8 || p.from - last.to >= Math.max(2, barS)) out.push([p]); else top.push(p);
  }
  return out.map((list) => {
    const good = [...list].map((p) => p.good).sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)]!;
    return { places: list, good, enough: good >= REGIE.enough[0], weak: list.filter((p) => p.state === 'again').length };
  });
}

export type StepKind = 'record' | 'build' | 'marks' | 'listen' | 'questions' | 'retakes' | 'mix';

export interface NextStep {
  readonly kind: StepKind;
  readonly count: number;
}

/** The one next step: nothing sung → record; not put together → build; open marks; listen once; questions; sing again; done. */
export function nextStep(o: { readonly places: readonly Place[]; readonly built: boolean; readonly marks: number; readonly questions: number; readonly retakes: number; readonly heard: boolean }): NextStep {
  if (o.places.length === 0 || o.places.every((p) => p.state === 'missing')) return { kind: 'record', count: 0 };
  if (!o.built) return { kind: 'build', count: 0 };
  if (o.marks > 0) return { kind: 'marks', count: o.marks };
  if (!o.heard) return { kind: 'listen', count: 0 };
  if (o.questions > 0) return { kind: 'questions', count: o.questions };
  if (o.retakes > 0) return { kind: 'retakes', count: o.retakes };
  return { kind: 'mix', count: 0 };
}

/** Seconds per card before the singer's own pace is known. */
const PACE = { question: 20, mark: 25, retake: 75 } as const;
export type PaceKind = keyof typeof PACE;
export const paceOf = (review: ReviewDoc, kind: PaceKind): number => {
  const own = review.pace?.[kind];
  return own === undefined ? PACE[kind] : (PACE[kind] * 3 + own.s * own.n) / (3 + own.n);
};

/** The pace after one more card of `seconds` (a card left lying for minutes counts at most four times its usual time). */
export function pacedWith(review: ReviewDoc, kind: PaceKind, seconds: number): NonNullable<ReviewDoc['pace']> {
  const was = review.pace?.[kind] ?? { s: 0, n: 0 }, s = Math.min(Math.max(1, seconds), PACE[kind] * 4), n = Math.min(50, was.n + 1);
  return { ...review.pace, [kind]: { s: Math.round((was.s * (n - 1) + s) * 10 / n) / 10, n } };
}

/** The minutes that are left, at the singer's own pace. */
export function minutesLeft(review: ReviewDoc, o: { readonly listenS: number; readonly marks: number; readonly questions: number; readonly retakes: number }): number {
  return Math.ceil((o.listenS + o.marks * paceOf(review, 'mark') + o.questions * paceOf(review, 'question') + o.retakes * paceOf(review, 'retake')) / 60);
}
