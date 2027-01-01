/** ORBIS — WHAT THE LEARNER'S STORE HAS TOLD SO FAR, by question and by tower, with a sign for exactly this set: whether kept values fit. */

import type { Answer, QuestionId, TowerId, Win } from '../core/types';

const bits = (id: string): number => Number.parseInt(id.slice(-8), 16) | 0;
const word = (count: number, sign: number): string => `${count}.${(sign >>> 0).toString(36)}`;
/** How many are in a sign. */
export const countOf = (sign: string | undefined): number => Number.parseInt(sign ?? '0', 10) || 0;

export class Heard {
  /** Ids of answers and wins. */
  readonly ids = new Set<string>();
  readonly wins = new Map<TowerId, Win[]>();
  /** Wins over a part of a tower (`Win.of`). */
  readonly parts = new Map<TowerId, Win[]>();
  /** The time of the last answer: no new one lies before it. */
  last = 0;
  private readonly said = new Map<QuestionId, { readonly answers: Answer[]; sign: number }>();
  private winSign = 0;
  private winCount = 0;

  answers(question: QuestionId): readonly Answer[] { return this.said.get(question)?.answers ?? []; }
  has(question: QuestionId): boolean { return this.said.has(question); }

  answer(a: Answer, now: number): void {
    this.ids.add(a.id);
    let said = this.said.get(a.question);
    if (said === undefined) this.said.set(a.question, said = { answers: [], sign: 0 });
    said.answers.push(a);
    said.sign ^= bits(a.id);
    this.last = Math.max(this.last, Math.min(a.at, now));
  }
  win(id: string, w: Win): void {
    const wins = w.of === undefined ? this.wins : this.parts;
    this.ids.add(id);
    const list = wins.get(w.tower);
    if (list === undefined) wins.set(w.tower, [w]); else list.push(w);
    this.winSign ^= bits(id);
    this.winCount += 1;
  }

  /** '': no answers. */
  signOf(question: QuestionId): string { const said = this.said.get(question); return said === undefined ? '' : word(said.answers.length, said.sign); }
  get winMark(): string { return word(this.winCount, this.winSign); }
}
