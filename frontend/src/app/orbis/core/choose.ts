/**
 * ORBIS — WHICH QUESTION COMES NEXT (order 4.5): who may be asked, a tower, the arena of a region, a repetition.
 * The tree has rules of its own (`tree.ts`).
 */

import { towerOf } from './ids';
import type { Knowing } from './knowing';
import { Outlook, type Ask } from './outlook';
import { EPS, type GroupId, type Level, type QuestionId, type Random, type Tower, type TowerId } from './types';
import type { Round } from './wins';

export type LevelOf = (tower: TowerId) => Level;
/** Chosen: the towers of the region, or of the tree. */
export type Inside = (tower: TowerId) => boolean;
/** The question and what a right answer to it would bring in total — the learner can see it grow. */
export interface Choice { readonly ask: Ask; readonly influence: number }

/** One rule for all ways: every tower in which it stands directly is chosen or won. Covers never lock. */
export const mayAsk = (ask: { readonly direct: readonly GroupId[] }, inside: Inside, levelOf: LevelOf): boolean =>
  ask.direct.every((g) => { const t = towerOf(g); return inside(t) || levelOf(t) >= 1; });

export function shuffled<T>(list: readonly T[], random: Random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const byGroup = (questions: readonly Ask[]): Map<GroupId, Ask[]> => {
  const on = new Map<GroupId, Ask[]>();
  for (const q of questions) for (const g of new Set(q.direct)) { const list = on.get(g); if (list === undefined) on.set(g, [q]); else list.push(q); }
  return on;
};

/* -- A tower ---------------------------------------------------------------------------------------------- */

/**
 * Every group once, at random, one to one: each group gets a question of its own as far as there are enough (a matching,
 * so that no group stays without one because another took the only question it has), and rather one that tests this group
 * alone. Where two groups have only one question between them, it stands once with both. A group without an allowed
 * question is left out.
 */
export function towerOrder(groups: readonly GroupId[], allowed: readonly Ask[], random: Random): readonly { readonly ask: Ask; readonly groups: readonly GroupId[] }[] {
  const here = new Set(groups);
  const breadth = (q: Ask): number => q.direct.filter((g) => here.has(g)).length;
  const on = byGroup(shuffled(allowed, random).sort((a, b) => breadth(a) - breadth(b)));
  const holder = new Map<Ask, GroupId>();
  const place = (group: GroupId, tried: Set<Ask>): boolean => {
    for (const q of on.get(group) ?? []) {
      if (tried.has(q)) continue;
      tried.add(q);
      const other = holder.get(q);
      if (other === undefined || place(other, tried)) { holder.set(q, group); return true; }
    }
    return false;
  };
  const order = shuffled(groups, random);
  const shared = new Map<Ask, GroupId[]>();
  const left = order.filter((g) => !place(g, new Set()));
  for (const [q, g] of holder) shared.set(q, [g]);
  for (const g of left) shared.get((on.get(g) ?? []).find((q) => shared.has(q))!)?.push(g);
  const first = new Map(order.map((g, i) => [g, i]));
  return [...shared].map(([ask, its]) => ({ ask, groups: its })).sort((a, b) => first.get(a.groups[0])! - first.get(b.groups[0])!);
}

/** A question for one group once more, after a mistake or an explanation: another one if possible, then the one asked least. */
export function another(group: GroupId, allowed: readonly Ask[], asked: ReadonlyMap<QuestionId, number>, random: Random): Ask | null {
  let best: Ask | null = null;
  for (const q of shuffled(allowed, random)) {
    if (!q.direct.includes(group)) continue;
    if (best === null || (asked.get(q.id) ?? 0) < (asked.get(best.id) ?? 0)) best = q;
  }
  return best;
}

/* -- The arena of a region -------------------------------------------------------------------------------- */

/**
 * From the deepest question not yet shown quickly upwards, with growing influence. In detail:
 *
 *  - A group is shown when it was right in this round (or stood at 100 percent at the start), and also while it stands at
 *    100 percent now: what a question from above has covered completely is not asked again.
 *  - A climb begins at the deepest question on a group not yet shown, among equals with the one of least influence. After
 *    a right answer it goes up by 1, 2, 4 … storeys (of those that have questions) and takes there the question with the
 *    greatest influence, always greater than the last one. Where nothing above brings more, or after a wrong answer,
 *    the next climb begins at the bottom again.
 *  - A group answered wrong comes again only when no group with fewer mistakes is left, with a question asked least.
 *  - At the end come the groups that were only covered, in towers still not won: they may have sunk at different times.
 *
 * So every group is shown in the end: each right answer shows at least one more.
 */
export class Arena {
  private readonly asked = new Map<QuestionId, number>();
  private at = -1;
  private influence = 0;
  private stride = 1;
  private climbing = false;

  constructor(
    private readonly round: Round,
    private readonly questions: readonly Ask[],
    private readonly heightOf: (tower: TowerId) => number,
    private readonly inside: Inside,
    private readonly levelOf: LevelOf
  ) {}

  /** `null`: everything is shown, or what is left has no question that may be asked. */
  next(knowing: Knowing, now: number): Choice | null {
    const view = new Outlook(knowing, now);
    const allowed = this.questions.filter((q) => mayAsk(q, this.inside, this.levelOf));
    const open = [...this.round.ids()].filter((g) => !this.round.right(g));
    const pool = this.candidates(allowed, open.filter((g) => !view.secure(g)));
    const from = pool.length > 0 ? pool : this.candidates(allowed, open.filter((g) => this.levelOf(towerOf(g)) < 1));
    if (from.length === 0) return null;
    const all = from.map((ask) => ({ ask, influence: view.influence(ask), height: Math.max(...ask.direct.map((g) => this.heightOf(towerOf(g)))) }));

    const above = this.climbing ? all.filter((c) => c.height > this.at && c.influence > this.influence + EPS) : [];
    const climbs = above.length > 0;
    let pick: (typeof all)[number];
    if (climbs) {
      const storeys = [...new Set(above.map((c) => c.height))].sort((a, b) => a - b);
      const storey = storeys[Math.min(this.stride, storeys.length) - 1];
      pick = above.filter((c) => c.height === storey).reduce((a, b) => (b.influence > a.influence ? b : a));
      this.stride *= 2;
    } else {
      pick = all.reduce((a, b) => (b.height < a.height || (b.height === a.height && b.influence < a.influence) ? b : a));
      this.stride = 1;
    }
    this.at = pick.height;
    this.influence = pick.influence;
    this.asked.set(pick.ask.id, (this.asked.get(pick.ask.id) ?? 0) + 1);
    return { ask: pick.ask, influence: pick.influence };
  }

  /** How the last one went; the round and the knowing have been told by the caller. */
  went(right: boolean): void { this.climbing = right; }

  private candidates(allowed: readonly Ask[], groups: readonly GroupId[]): Ask[] {
    const want = new Set(groups);
    const fits = allowed.filter((q) => q.direct.some((g) => want.has(g)));
    const misses = (q: Ask): number => Math.min(...q.direct.filter((g) => want.has(g)).map((g) => this.round.misses(g)));
    const fewest = fits.reduce((n, q) => Math.min(n, misses(q)), Infinity);
    const next = fits.filter((q) => misses(q) === fewest);
    const least = next.reduce((n, q) => Math.min(n, this.asked.get(q.id) ?? 0), Infinity);
    return next.filter((q) => (this.asked.get(q.id) ?? 0) === least);
  }
}

/* -- The largest effect first ----------------------------------------------------------------------------- */

/** What a sequence aims at. `effect` 0: the question does not help. */
export interface Aim {
  effect(ask: Ask, view: Outlook): number;
  /** An effect only ever shrinks by right answers: then it is enough to compute anew the one that seems the largest. */
  readonly shrinks?: boolean;
  /** Groups on which the effect of a question may hang when these ones changed (themselves included). */
  around?(groups: readonly GroupId[]): Iterable<GroupId>;
}

export interface Asked {
  readonly times: ReadonlyMap<QuestionId, number>;
  /** Never the same question twice in a row, if there is another. */
  readonly last?: QuestionId;
}
const NOTHING: Asked = { times: new Map() };

/**
 * Always the question with the largest effect, the higher one if equal ("from the top down"). One that has been asked
 * already in this sequence counts for a half, a third …, so that another one is preferred.
 */
export class Sequence {
  private readonly touching = new Map<GroupId, number[]>();
  /** In billionths, so that rounding errors do not decide. */
  private readonly effects: number[];
  private readonly heights: number[];
  /** Questions whose effect may have become smaller. */
  private readonly dirty = new Set<number>();
  /** The largest on top; an entry whose effect is no longer the present one is skipped. */
  private readonly heap: { readonly question: number; readonly effect: number }[] = [];
  private readonly last: number;

  constructor(private readonly questions: readonly Ask[], heightOf: (tower: TowerId) => number, private readonly aim: Aim, private readonly view: Outlook, private readonly asked: Asked = NOTHING) {
    questions.forEach((q, i) => {
      for (const g of [...q.direct, ...q.reach.map((c) => c.group)]) { const list = this.touching.get(g); if (list === undefined) this.touching.set(g, [i]); else list.push(i); }
    });
    this.heights = questions.map((q) => Math.max(...q.direct.map((g) => heightOf(towerOf(g)))));
    this.last = questions.findIndex((q) => q.id === asked.last);
    this.effects = questions.map(() => 0);
    for (let i = 0; i < questions.length; i += 1) this.measure(i);
  }

  private measure(i: number): void {
    const q = this.questions[i];
    const effect = Math.round(this.aim.effect(q, this.view) / (1 + (this.asked.times.get(q.id) ?? 0)) / EPS);
    if (effect === this.effects[i]) return;
    this.effects[i] = effect;
    if (effect > 0 && i !== this.last) this.push({ question: i, effect });
  }

  private before(a: number, b: number): boolean {
    const x = this.heap[a];
    const y = this.heap[b];
    return (x.effect - y.effect || this.heights[x.question] - this.heights[y.question] || y.question - x.question) > 0;
  }

  private swap(a: number, b: number): void { [this.heap[a], this.heap[b]] = [this.heap[b], this.heap[a]]; }

  private push(entry: { readonly question: number; readonly effect: number }): void {
    this.heap.push(entry);
    for (let i = this.heap.length - 1; i > 0;) {
      const up = (i - 1) >> 1;
      if (!this.before(i, up)) return;
      this.swap(i, up);
      i = up;
    }
  }

  private pop(): void {
    this.swap(0, this.heap.length - 1);
    this.heap.pop();
    for (let i = 0; ;) {
      let top = i;
      for (const down of [2 * i + 1, 2 * i + 2]) if (down < this.heap.length && this.before(down, top)) top = down;
      if (top === i) return;
      this.swap(i, top);
      i = top;
    }
  }

  /** The next question; the same one until `through` has gone on. */
  next(): Choice | null {
    while (this.heap.length > 0) {
      const { question, effect } = this.heap[0];
      if (effect !== this.effects[question]) { this.pop(); continue; }
      if (!this.dirty.delete(question)) return this.choice(question);
      this.measure(question);
    }
    if (this.last >= 0 && this.dirty.delete(this.last)) this.measure(this.last);
    return this.last >= 0 && this.effects[this.last] > 0 ? this.choice(this.last) : null;
  }

  private choice(i: number): Choice { return { ask: this.questions[i], influence: this.view.influence(this.questions[i]) }; }

  /** Plays it through with nothing but right answers: its length is what is announced before a repetition. */
  through(): readonly Choice[] {
    const out: Choice[] = [];
    for (let pick = this.next(); pick !== null; pick = this.next()) {
      out.push(pick);
      const changed = this.view.right(pick.ask);
      const again = new Set<number>();
      for (const g of this.aim.around?.(changed) ?? changed) for (const i of this.touching.get(g) ?? []) again.add(i);
      for (const i of again) if (this.aim.shrinks === true) this.dirty.add(i); else this.measure(i);
    }
    return out;
  }
}

/* -- A repetition ----------------------------------------------------------------------------------------- */

/**
 * From the start page, a centre or a tower: brings the groups of `groups` back to 100 percent that the learner has been
 * asked about before and that stand below. The effect counts only what these groups gain. A question that would also ask
 * about a group never asked before is left out, unless a due group has no other question; then the one with the fewest.
 */
export function repetition(groups: Iterable<GroupId>, allowed: readonly Ask[], heightOf: (tower: TowerId) => number, knowing: Knowing, now: number, asked?: Asked): Sequence {
  const view = new Outlook(knowing, now);
  const due = new Set([...groups].filter((g) => knowing.asked(g) !== null && !view.secure(g)));
  const fresh = (q: Ask): number => q.direct.filter((g) => knowing.asked(g) === null).length;
  const chosen = new Set(allowed.filter((q) => fresh(q) === 0));
  const on = byGroup(allowed);
  for (const g of due) {
    const its = on.get(g) ?? [];
    if (its.length > 0 && !its.some((q) => chosen.has(q))) chosen.add(its.reduce((a, b) => (fresh(b) < fresh(a) ? b : a)));
  }
  const effect = (ask: Ask): number => {
    let sum = 0;
    view.gains(ask, (g, gain) => { if (due.has(g)) sum += gain; });
    return sum;
  };
  return new Sequence([...chosen].filter((q) => effect(q) > EPS), heightOf, { effect, shrinks: true }, view, asked);
}

/** How many questions a repetition has if everything is answered right (order 4.6). */
export const lengthOf = (sequence: Sequence): number => sequence.through().length;

/** The groups of several towers. */
export const groupsOf = (towers: Iterable<Pick<Tower, 'groups'>>): GroupId[] => [...towers].flatMap((t) => [...t.groups]);
