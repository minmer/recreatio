/**
 * 2026-12-19 — "DO PRZECZYTANIA" AFTER A RUN (attack, training, conquest, revision; the self-check keeps its own summary): the slides
 * that explain what this run got wrong or only with a hint — pure (no React, no library), checked in `scripts/app-reading-list-check.mjs`.
 * <code>
 *   answers   the run's own records (`AnswerRecord` fits: key, at, correctness, hints; `lead` = a copied answer, skipped). A
 *             fully right answer without hints is right; right only after hints (correctness at the hint cap) is "hint";
 *             everything else is "wrong". Per unit (a variant group is one unit, `unitOf`): wrong beats hint.
 *   again     answers marked `again` (the re-answers from the list): the last one of a unit decides — fully right removes it,
 *             otherwise it stays with the new reason. Reading itself writes nothing.
 *   slides    per missed question, the first level that gives a slide: its own `explain` → the help of its group / step
 *             (`groupHelp`) → the tower's slide for its topic (`towerSlide`) → the deterministic last fallback: the question
 *             itself with its right answer (item kind "answer"). Each slide once (with all questions it explains), in story
 *             order (`storyAt`: story, then place in it); slides no story shows follow in the order of the mistakes; the
 *             "answer" items come last, in the order of the mistakes.
 *   variant   "answer again" asks the least-known variant of the unit, the ones asked in this run after all others (`pickVariant`).
 * </code>
 */

import { HINT_COST, type Card } from './cardBasics';
import { ownLast, pickVariant, unitOf, type OwnLast } from './variants';
import type { Mark } from './knowness';

/** Fully right (as `wmFinish.RIGHT`). */
export const READ_RIGHT = 0.999;

/** One answer of the run (or a re-answer from the list: `again`). */
export interface ReadAnswer {
  readonly key: string;
  readonly at: number;
  readonly correctness: number;
  readonly hints?: number;
  /** A copied answer (`answerEvidence`) — not one the learner gave to this question. */
  readonly lead?: string;
  readonly again?: boolean;
}

export type ReadWhy = 'wrong' | 'hint';

/** What the list needs of a card (`Card` fits). */
export type ReadingCard = Pick<Card, 'key' | 'group' | 'explain' | 'about'>;

/** Where the slides come from — `readingSourceOf(lib)` in `toReadLib.ts`, a fixture in the check. */
export interface ReadingSource {
  /** Is this entry a slide (an entry with a "blocks" field, not a question)? */
  isSlide(id: string): boolean;
  /** The help slides of the card's group / step (onWrong.show, the help of a variant of the group), in their order. */
  groupHelp(card: ReadingCard): readonly string[];
  /** The tower's slide for a topic (the first slide of the story whose unit it is), or `null`. */
  towerSlide(topic: string): string | null;
  /** Where a slide stands in the stories: the story's place in the order, then the slide's place in it; `null`: no story shows it. */
  storyAt(slide: string): readonly [number, number] | null;
}

/** Why one answer is on the list (`null`: fully right without hints). */
export function answerWhy(a: Pick<ReadAnswer, 'correctness' | 'hints'>): ReadWhy | null {
  const h = Math.max(0, Math.floor(a.hints ?? 0));
  if (h === 0) return a.correctness >= READ_RIGHT ? null : 'wrong';
  const cap = Math.max(0, 1 - HINT_COST * h);
  return cap <= 0 || a.correctness >= cap - 1e-6 ? 'hint' : 'wrong';
}

/** A missed unit: the variant that was missed last (`key`), every variant asked in the run (`asked`), and why. */
export interface MissedUnit {
  readonly unit: string;
  readonly key: string;
  readonly asked: readonly string[];
  readonly why: ReadWhy;
}

/** The units this run missed (in the order of their first mistake), after the re-answers. */
export function missedUnits(answers: readonly ReadAnswer[], cards: readonly ReadingCard[]): MissedUnit[] {
  const byKey = new Map(cards.map((c) => [c.key, c] as const));
  const order: string[] = [];
  const state = new Map<string, { key: string; asked: string[]; why: ReadWhy | null; again: { at: number; why: ReadWhy | null; key: string } | null }>();
  const list = answers.filter((a) => a.lead === undefined && byKey.has(a.key)).map((a, i) => ({ a, i }))
    .sort((x, y) => x.a.at - y.a.at || x.i - y.i).map((x) => x.a);
  for (const a of list) {
    const unit = unitOf(byKey.get(a.key)!);
    let s = state.get(unit);
    if (s === undefined) { s = { key: a.key, asked: [], why: null, again: null }; state.set(unit, s); }
    const why = answerWhy(a);
    if (a.again === true) { s.again = { at: a.at, why, key: a.key }; continue; }
    if (!s.asked.includes(a.key)) s.asked.push(a.key);
    if (why === null) continue;
    if (s.why === null) order.push(unit);
    if (s.why !== 'wrong') s.why = why;
    s.key = a.key;
  }
  const out: MissedUnit[] = [];
  for (const unit of order) {
    const s = state.get(unit)!;
    if (s.why === null) continue;
    if (s.again !== null) {
      if (s.again.why === null) continue;
      out.push({ unit, key: s.again.key, asked: s.asked, why: s.again.why });
      continue;
    }
    out.push({ unit, key: s.key, asked: s.asked, why: s.why });
  }
  return out;
}

export type ReadFrom = 'explain' | 'group' | 'tower';

export type ReadingItem =
  | { readonly kind: 'slide'; readonly id: string; readonly from: ReadFrom; readonly keys: readonly string[]; readonly why: ReadWhy }
  /** The last fallback: no slide explains it — the question with its right answer. */
  | { readonly kind: 'answer'; readonly key: string; readonly why: ReadWhy };

export interface ReadingList {
  readonly items: readonly ReadingItem[];
  readonly missed: readonly MissedUnit[];
}

const uniq = (ids: readonly string[]): string[] => [...new Set(ids.filter((x) => x !== ''))];

/** The slides for one missed card, from the first level that has any (`null`: none — the "answer" fallback). */
export function slidesFor(card: ReadingCard, src: ReadingSource): { readonly from: ReadFrom; readonly slides: readonly string[] } | null {
  const own = uniq(card.explain.filter((id) => src.isSlide(id)));
  if (own.length > 0) return { from: 'explain', slides: own };
  const help = uniq(src.groupHelp(card).filter((id) => src.isSlide(id)));
  if (help.length > 0) return { from: 'group', slides: help };
  for (const topic of card.about ?? []) {
    const s = src.towerSlide(topic);
    if (s !== null && src.isSlide(s)) return { from: 'tower', slides: [s] };
  }
  return null;
}

/** THE LIST: each slide once, in story order; the "answer" items last. Empty when nothing was missed. */
export function readingList(answers: readonly ReadAnswer[], cards: readonly ReadingCard[], src: ReadingSource): ReadingList {
  const missed = missedUnits(answers, cards);
  const byKey = new Map(cards.map((c) => [c.key, c] as const));
  const slides = new Map<string, { id: string; from: ReadFrom; keys: string[]; why: ReadWhy; seen: number }>();
  const answersOnly: ReadingItem[] = [];
  for (const m of missed) {
    const card = byKey.get(m.key)!;
    const got = slidesFor(card, src);
    if (got === null) { answersOnly.push({ kind: 'answer', key: m.key, why: m.why }); continue; }
    for (const id of got.slides) {
      const had = slides.get(id);
      if (had === undefined) slides.set(id, { id, from: got.from, keys: [m.key], why: m.why, seen: slides.size });
      else {
        if (!had.keys.includes(m.key)) had.keys.push(m.key);
        if (m.why === 'wrong') had.why = 'wrong';
      }
    }
  }
  const ranked = [...slides.values()].map((s) => ({ s, at: src.storyAt(s.id) }));
  ranked.sort((x, y) => {
    if (x.at !== null && y.at !== null) return x.at[0] - y.at[0] || x.at[1] - y.at[1] || x.s.seen - y.s.seen;
    if (x.at !== null) return -1;
    if (y.at !== null) return 1;
    return x.s.seen - y.s.seen;
  });
  const items: ReadingItem[] = [
    ...ranked.map(({ s }): ReadingItem => ({ kind: 'slide', id: s.id, from: s.from, keys: s.keys, why: s.why })),
    ...answersOnly
  ];
  return { items, missed };
}

/**
 * "ANSWER THOSE QUESTIONS AGAIN": one card per missed unit — another variant of its group when there is one (the variants asked
 * in this run come after all others; among the rest the least known by their own answers, `pickVariant`). `tie` breaks ties.
 */
export function againKeys(missed: readonly MissedUnit[], cards: readonly ReadingCard[], marks: (key: string) => readonly Mark[], tie: (key: string) => number = () => 0): string[] {
  const members = new Map<string, string[]>();
  for (const c of cards) {
    const u = unitOf(c);
    const l = members.get(u);
    if (l === undefined) members.set(u, [c.key]); else if (!l.includes(c.key)) l.push(c.key);
  }
  const own = (key: string): OwnLast | null => ownLast(marks(key));
  return missed.map((m) => {
    const list = members.get(m.unit) ?? [m.key];
    return list.length < 2 ? m.key : pickVariant(list, own, tie, new Set(m.asked)) ?? m.key;
  });
}
