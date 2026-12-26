/**
 * 2026-12-26 — TWO VERSIONS, ONE QUESTION (documentation/CANTORIUM.md "Control room"): where the choice is unsure AND the answer can
 * change the result AND the two versions differ audibly, the Cantorium asks. One kind of difference per question: take against take
 * (both as sung), as sung against corrected, a light against the full correction, this cut against another. Ordered by the expected
 * gain — how unsure × how exposed the place is —, at most `REGIE.sitting` at a time. With several takes the winner meets the
 * next one, at most `REGIE.rounds` per place; after "neither" the next pair, then the place is to be sung again. Pure.
 */

import type { QuestionKind, ReviewAnswer, ReviewDoc, VersionRef } from '../../store/model';
import type { EditList, Thresholds, TrackRole } from '../types';
import { REGIE } from './constants';
import { gentleEdits, sizeOf } from './edits';
import { chanceOf, differenceOf, type VersionMake } from './prefs';
import type { Place } from './state';
import type { Facts, PhraseFact, PrefKey, Preference } from './types';

export interface Question {
  readonly id: string;
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly kind: QuestionKind;
  readonly a: VersionRef;
  readonly b: VersionRef;
  readonly diff: Readonly<Record<PrefKey, number>>;
  /** The chance that a is chosen, as far as the Cantorium knows the singer. */
  readonly chance: number;
  readonly gain: number;
}

/** Another place for a cut in the voice, found before the questions are made. */
export interface OtherCut {
  readonly at: number;
  readonly to: number;
  readonly cost: number;
}

const refKey = (r: VersionRef): string => `${r.take}${r.strength === undefined ? '' : `*${r.strength}`}${r.cut === undefined ? '' : `/${r.cut.toFixed(2)}`}`;
/** The name of a question: its place and its two versions, whichever comes first. */
export const questionId = (kind: QuestionKind, from: number, a: VersionRef, b: VersionRef): string => `${kind}@${from.toFixed(2)}:${[refKey(a), refKey(b)].sort().join('|')}`;

const ROLE: Readonly<Record<TrackRole, number>> = { lead: 1, harmony: 0.75, bass: 0.75, vp: 0.6, double: 0.45, extra: 0.6 };
/** How exposed a phrase is: the voice's part, its length, its held notes. */
function exposure(f: PhraseFact, role: TrackRole): number {
  const held = f.notes.filter((n) => n.end - n.start >= 0.8).length / Math.max(1, f.notes.length);
  const len = f.notes.reduce((s, n) => s + n.end - n.start, 0);
  return ROLE[role] * (0.6 + 0.25 * Math.min(1, len / 5) + 0.15 * held);
}

/** How clearly two takes of a phrase differ, in just noticeable differences of the clearest trait. */
export function apart(a: PhraseFact, b: PhraseFact): number {
  const other = new Map(b.notes.map((n) => [n.target ?? n.id, n]));
  const pairs = a.notes.flatMap((n) => { const m = other.get(n.target ?? n.id); return m === undefined ? [] : [[n, m] as const]; });
  if (pairs.length === 0) return a.sung === b.sung ? 0 : 9;
  const worst = (f: (x: PhraseFact['notes'][number]) => number, jnd: number): number => {
    const d = pairs.map(([x, y]) => Math.abs(f(x) - f(y)) / jnd).sort((p, q) => q - p);
    return (d[0]! + (d[1] ?? d[0]!)) / 2;
  };
  return Math.max(worst((n) => n.cents, 10), worst((n) => n.ms, 25), worst((n) => n.sag, 15), worst((n) => n.drift, 20), worst((n) => n.levelDb, 3), a.missing.length === b.missing.length ? 0 : 9);
}

const makeOf = (f: PhraseFact, pitch: number, cuts: number, edits: number): VersionMake => ({ pitch, timing: f.aspects.timing, stability: f.aspects.stability, noise: Math.min(f.aspects.noise, f.aspects.clipping), cuts, edits });

/** The answers about one phrase, oldest first. */
const answersAt = (review: ReviewDoc, from: number, to: number): ReviewAnswer[] =>
  Object.values(review.answers).filter((x) => x.from < to - 0.01 && x.to > from + 0.01).sort((a, b) => (a.made < b.made ? -1 : 1));

export interface NextPair {
  readonly a: string;
  readonly b: string;
}

/** The next two takes to compare at a place after its answers; null: enough; 'again': nothing left to offer. */
export function nextPair(takes: readonly PhraseFact[], now: string, answers: readonly ReviewAnswer[]): NextPair | 'again' | null {
  const mine = answers.filter((x) => x.kind === 'take'), last = mine[mine.length - 1];
  const usable = takes.filter((t) => t.sung > 0).sort((x, y) => y.value - x.value);
  const met = new Set(mine.flatMap((x) => [x.a.take, x.b.take]));
  const fresh = usable.filter((t) => !met.has(t.take));
  if (last === undefined) return null;
  if (last.choice === 'neither') {
    if (mine.length >= REGIE.rounds || fresh.length === 0) return 'again';
    return fresh.length >= 2 ? { a: fresh[0]!.take, b: fresh[1]!.take } : { a: fresh[0]!.take, b: now };
  }
  if (mine.length >= REGIE.rounds) return null;
  const winner = usable.find((t) => t.take === now), next = fresh[0];
  if (winner === undefined || next === undefined || next.value < winner.value - REGIE.marginHalf || apart(winner, next) < REGIE.audible) return null;
  return { a: now, b: next.take };
}

export function questionsOf(input: {
  readonly facts: Facts;
  readonly places: readonly Place[];
  readonly review: ReviewDoc;
  readonly pref: Preference;
  readonly role: TrackRole;
  readonly thresholds: Pick<Thresholds, 'pitchLeave'>;
  readonly editsOf: (take: string) => EditList;
  /** Cuts that are heard, with another place for them. */
  readonly cuts?: readonly OtherCut[];
}): Question[] {
  const { facts, places, review, pref, role } = input;
  const skipped = new Set(review.skipped ?? []), out: Question[] = [];
  const add = (p: Place, kind: QuestionKind, a: VersionRef, b: VersionRef, x: VersionMake, y: VersionMake, unsure: number | null, f: PhraseFact): boolean => {
    const id = questionId(kind, p.from, a, b);
    if (skipped.has(id) || review.answers[id] !== undefined) return false;
    const diff = differenceOf(x, y), chance = chanceOf(diff, pref);
    const open = Math.max(unsure ?? 0, 1 - Math.abs(2 * chance - 1));
    out.push({ id, index: p.index, from: p.from, to: p.to, kind, a, b, diff, chance, gain: open * exposure(f, role) });
    return true;
  };
  for (const p of places) {
    if (p.fact === null || p.take === null || p.state === 'missing') continue;
    const phrase = facts.phrases[p.index]!, now = p.fact;
    if (p.state === 'again' || p.byHand || p.lock?.by === 'kept') continue;
    const said = answersAt(review, p.from, p.to);
    /* Take against take. */
    const pair = nextPair(phrase.takes, p.take, said);
    if (pair === 'again') continue;
    let rival: string | null = null, unsure: number | null = null, mine = now;
    if (pair !== null) {
      rival = pair.b; unsure = 0.8;
      mine = phrase.takes.find((t) => t.take === pair.a) ?? now;
    } else if (p.lock === null && p.choice !== null && !said.some((x) => x.kind === 'take')) {
      const other = p.choice.take !== p.take ? p.choice.take : p.choice.rival;
      if (other !== null && (p.choice.take !== p.take || p.choice.confidence < REGIE.sure)) { rival = other; unsure = 1 - p.choice.confidence; }
    }
    const theirs = rival === null ? undefined : phrase.takes.find((t) => t.take === rival);
    /* A phrase weak in every take is not asked about: it is sung again. A rival that is worse beyond repair cannot win. */
    if (theirs !== undefined && p.best >= REGIE.weak && theirs.value >= Math.min(REGIE.weak, mine.value - REGIE.marginHalf) && apart(mine, theirs) >= REGIE.audible
      && add(p, 'take', { take: mine.take }, { take: theirs.take }, makeOf(mine, mine.aspects.pitch, 0, 0), makeOf(theirs, theirs.aspects.pitch, 0, 0), unsure, mine)) continue;
    /* As sung against corrected, then light against full. */
    const edits = input.editsOf(p.take), ids = now.notes.map((n) => n.id), size = sizeOf(edits, ids);
    const last = said.filter((x) => x.kind === 'edit').pop();
    if (last === undefined) {
      const full = size > 0 ? size : gentleEdits(edits, now.notes, 1, input.thresholds).size;
      const chance = chanceOf(differenceOf(makeOf(now, now.fixedPitch, 0, full), makeOf(now, now.aspects.pitch, 0, 0)), pref);
      if (full >= 8 && (p.lock === null || (size > 0 && said.length > 0)) && chance > 0.2 && chance < 0.8
        && add(p, 'edit', { take: p.take, strength: 1 }, { take: p.take, strength: 0 }, makeOf(now, now.fixedPitch, 0, full), makeOf(now, now.aspects.pitch, 0, 0), null, now)) continue;
    } else if (size >= 15 && !said.some((x) => x.kind === 'strength') && ((last.choice === 'a' && last.a.strength === 1) || (last.choice === 'b' && last.b.strength === 1))) {
      const half = (now.fixedPitch + now.aspects.pitch) / 2;
      if (add(p, 'strength', { take: p.take, strength: 1 }, { take: p.take, strength: 0.5 }, makeOf(now, now.fixedPitch, 0, size), makeOf(now, half, 0, size / 2), 0.5, now)) continue;
    }
    /* This cut against another. */
    const cut = input.cuts?.find((c) => c.at > p.from - 0.6 && c.at < p.to);
    if (cut !== undefined && p.lock === null) add(p, 'cut', { take: p.take, cut: cut.at }, { take: p.take, cut: cut.to }, makeOf(now, now.aspects.pitch, 0, 0), makeOf(now, now.aspects.pitch, 0, 0), 0.5, now);
  }
  /* A correction is much the same question everywhere: a few answers say what this singer likes. */
  const amount = (kind: QuestionKind): boolean => kind === 'edit' || kind === 'strength';
  let left = REGIE.editQuestions - Object.values(review.answers).filter((x) => amount(x.kind)).length;
  return out.sort((a, b) => b.gain - a.gain).filter((q) => !amount(q.kind) || (left -= 1) >= 0);
}

/** The versions as they are played: a random one first (`flip`: b is called 1). */
export const flipped = (random: () => number = Math.random): boolean => random() < 0.5;

/** "No difference" takes the more natural one: fewer corrections, then fewer cuts, then the one that plays now (a). */
export function moreNatural(q: Pick<Question, 'kind' | 'a' | 'b'>, now: string | null): 'a' | 'b' {
  const sa = q.a.strength ?? 0, sb = q.b.strength ?? 0;
  if (sa !== sb) return sa < sb ? 'a' : 'b';
  return q.b.take === now && q.a.take !== now ? 'b' : 'a';
}
