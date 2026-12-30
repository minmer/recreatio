/**
 * ORBIS — WHAT A RIGHT ANSWER WOULD BRING (order 4.5): the influence of a question, at one moment.
 *
 * Influence = the knowness a right answer still brings to all groups it touches, each up to 100 percent. A direct group
 * then stands at 100; a covered one gets the share of what the question itself gains. `right` goes on as if the answer had
 * been given, so whole sequences can be played through without touching the real state.
 */

import type { Facts, Knowing } from './knowing';
import { EPS, SECURE, type GroupId, type QuestionId } from './types';

/** A question as choosing sees it. `reach` is the finished list. */
export interface Ask extends Pick<Facts, 'direct' | 'reach'> { readonly id: QuestionId }

export class Outlook {
  /** The sums before the cut at 100 percent, and what a question gives: read once, then played on. */
  private readonly sums = new Map<GroupId, number>();
  /** What an earlier world gave a group without an answer: nothing is added to it, the better one counts. */
  private readonly pasts = new Map<GroupId, number>();
  private readonly given = new Map<QuestionId, number>();

  constructor(private readonly knowing: Knowing, private readonly now: number) {}

  private sum(group: GroupId): number {
    let sum = this.sums.get(group);
    if (sum === undefined) this.sums.set(group, (sum = this.knowing.raw(group, this.now)));
    return sum;
  }

  private past(group: GroupId): number {
    let past = this.pasts.get(group);
    if (past === undefined) this.pasts.set(group, (past = this.knowing.past(group, this.now)));
    return past;
  }
  private stand(group: GroupId): number { return Math.max(this.sum(group), this.past(group)); }

  private gives(question: QuestionId): number { return this.given.get(question) ?? this.knowing.contribution(question, this.now); }

  secure(group: GroupId): boolean { return this.stand(group) >= SECURE - EPS; }

  /** For each group it touches: what a right answer brings, and whether the group then stands at 100 percent. */
  gains(ask: Ask, each: (group: GroupId, gain: number, secure: boolean) => void): void {
    for (const g of ask.direct) each(g, this.secure(g) ? 0 : SECURE - this.stand(g), true);
    const more = 1 - this.gives(ask.id);
    for (const c of ask.reach) {
      const stand = this.stand(c.group);
      const after = Math.max(stand, this.sum(c.group) + c.share * more);
      each(c.group, stand >= SECURE - EPS ? 0 : Math.min(SECURE, after) - stand, after >= SECURE - EPS);
    }
  }

  influence(ask: Ask): number {
    let all = 0;
    this.gains(ask, (_, gain) => { all += gain; });
    return all;
  }

  /** As if it had just been answered right. Gives the groups that stand differently now. */
  right(ask: Ask): readonly GroupId[] {
    const more = 1 - this.gives(ask.id);
    for (const g of ask.direct) this.sums.set(g, Math.max(SECURE, this.sum(g)));
    for (const c of ask.reach) this.sums.set(c.group, this.sum(c.group) + c.share * more);
    this.given.set(ask.id, 1);
    return [...ask.direct, ...ask.reach.map((c) => c.group)];
  }
}
