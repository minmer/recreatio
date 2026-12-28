/**
 * 2026-12-28 — ENTRIES FROM BEFORE THE LINES (documentation/CANTORIUM.md "Places"): until `places.ts` divided a voice into lines, one
 * without rests was a single phrase, and its marks, locks and places to sing again were kept with the span of the whole song. Read
 * against the lines of today, one of them would touch every line. Here such a WIDE entry (it holds the middle of more than one
 * phrase) gets the span of the phrase it is about, found by its note. What names no note stays as it is. Pure.
 */

import type { ReviewDoc, ReviewLock, ReviewMark, ReviewRetake } from '../../store/model';
import type { Facts } from './types';

/** The entries to correct, by their ids. */
export interface Fitted {
  readonly marks: Readonly<Record<string, ReviewMark>>;
  readonly locks: Readonly<Record<string, ReviewLock>>;
  readonly retakes: Readonly<Record<string, ReviewRetake>>;
}

interface Span { readonly from: number; readonly to: number }

const byMade = (a: readonly [string, { readonly made: string }], b: readonly [string, { readonly made: string }]): number =>
  (a[1].made < b[1].made ? -1 : a[1].made > b[1].made ? 1 : 0);

/** The corrected entries; null when all fit (or nothing says where the wide ones belong). */
export function fittedTo(facts: Pick<Facts, 'phrases'>, review: Pick<ReviewDoc, 'marks' | 'locks' | 'retakes'>): Fitted | null {
  const wide = (x: Span): boolean => facts.phrases.filter((p) => { const mid = (p.from + p.to) / 2; return mid > x.from && mid < x.to; }).length > 1;
  const cut = <T extends Span>(x: T, p: Span): T => ({ ...x, from: p.from, to: p.to });
  const ofMark = (m: ReviewMark): Span | undefined =>
    (m.note === undefined ? undefined : facts.phrases.find((p) => p.takes.some((t) => t.take === m.take && t.notes.some((n) => n.id === m.note))));

  const marks: Record<string, ReviewMark> = {}, locks: Record<string, ReviewLock> = {}, retakes: Record<string, ReviewRetake> = {};
  const wideMarks = Object.entries(review.marks).filter(([, m]) => wide(m));
  for (const [id, m] of wideMarks) { const p = ofMark(m); if (p !== undefined) marks[id] = cut(m, p); }
  for (const [id, r] of Object.entries(review.retakes)) {
    const note = r.reason.note, p = note === undefined || !wide(r) ? undefined : facts.phrases.find((x) => x.targets.includes(note));
    if (p !== undefined) retakes[id] = cut(r, p);
  }

  /* A lock names no note. The step that settled a mark wrote one with the mark's span: with as many of the one as of the other they
     belong together. Which lock goes to which mark does not matter, they say the same. */
  const spans = new Map<string, [string, ReviewLock][]>();
  for (const e of Object.entries(review.locks)) {
    if (e[1].by !== 'chosen' || !wide(e[1])) continue;
    const key = `${e[1].from}|${e[1].to}`;
    spans.set(key, [...(spans.get(key) ?? []), e]);
  }
  for (const [key, held] of spans) {
    const settled = wideMarks.filter(([, m]) => m.kind === 'wrong' && (m.state === 'fixed' || m.state === 'left') && `${m.from}|${m.to}` === key).sort(byMade);
    if (settled.length !== held.length) continue;
    held.sort(byMade).forEach(([id, l], i) => { const p = ofMark(settled[i]![1]); if (p !== undefined) locks[id] = cut(l, p); });
  }

  return [marks, locks, retakes].every((x) => Object.keys(x).length === 0) ? null : { marks, locks, retakes };
}

/** The review with these entries in place of the old ones, under the same ids. */
export const withFitted = (review: ReviewDoc, fitted: Fitted | null): ReviewDoc => (fitted === null ? review : {
  ...review, marks: { ...review.marks, ...fitted.marks }, locks: { ...review.locks, ...fitted.locks }, retakes: { ...review.retakes, ...fitted.retakes }
});
