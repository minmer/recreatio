/**
 * ORBIS — WHAT IS CHOSEN, IN A SESSION (`core/filters.ts`): the filters of the world, made only when somebody needs them, and which groups of a tower
 * count now. Nothing is chosen: `scope` is `null`, and everything runs as in a world without filters.
 */

import { Filters, waitsNot, type AskedOf, type Scope, type Steps } from '../core/filters';
import { towerOf } from '../core/ids';
import type { Question, GroupId, QuestionId, TowerId } from '../core/types';
import { nothingOn, signOfChoice, type DocChoice } from '../store/choice';
import type { World } from '../world/world';
import type { Asked } from './desk';

export class Sieve {
  scope: Scope | null = null;
  /** What is on, in one word; '': the whole world. */
  sign = '';
  private made: Filters | null;
  private readonly shown = new Map<TowerId, readonly GroupId[]>();

  /** `counting`: the groups of a tower that can be asked about, whatever is chosen. */
  constructor(private readonly world: World, private readonly counting: (tower: TowerId) => readonly GroupId[] | undefined, made: Filters | null = null) { this.made = made; }

  get filters(): Filters { return this.made ??= new Filters(this.world, this.world.filters); }
  /** Gets everything ready for `choose`, so that it takes no time. */
  *ready(choice: DocChoice | null): Steps<void> {
    if (choice === null || nothingOn(choice)) return;
    yield* this.making();
    yield* this.filters.choosing(choice);
  }
  *making(): Steps<void> { if (this.made === null) { const made = yield* Filters.of(this.world, this.world.filters); this.made ??= made; } }

  /** `true`: something else is on now. */
  choose(choice: DocChoice | null): boolean {
    const sign = signOfChoice(choice);
    if (sign === this.sign) return false;
    this.sign = sign;
    this.scope = choice === null || nothingOn(choice) ? null : this.filters.choose(choice);
    this.shown.clear();
    return true;
  }
  /** Other groups of it can be asked about than before. */
  forget(tower: TowerId): void { this.shown.delete(tower); }
  /** Its questions are at hand (`Scope.learn`). `true`: other groups are there than thought. */
  learn(tower: TowerId, questions: Iterable<AskedOf>): boolean {
    if (this.scope?.learn(tower, questions) !== true) return false;
    this.forget(tower);
    return true;
  }

  there(tower: TowerId): boolean { return this.scope === null || this.scope.there(tower); }
  /** Is this group shown? */
  on(group: GroupId): boolean { return this.scope === null || this.scope.on(group); }
  /** The groups that count of a tower that is there; of a hidden one none. */
  groupsOf(tower: TowerId): readonly GroupId[] {
    const all = this.counting(tower) ?? [];
    if (this.scope === null) return all;
    let its = this.shown.get(tower);
    if (its === undefined) {
      const there = this.scope.groupsOf(tower);
      this.shown.set(tower, its = all.every((g) => there.includes(g)) ? all : all.filter((g) => there.includes(g)));
    }
    return its;
  }
  /** It is there, but not with everything that can be asked about. */
  inPart(tower: TowerId): boolean { return this.scope !== null && this.scope.there(tower) && this.groupsOf(tower).length < (this.counting(tower)?.length ?? 0); }

  /**
   * Of all questions of some towers those that may be asked now. `open`: this tower was opened although it is hidden, so it is asked whole.
   * `known`: a group of which something is known; `met`: the question was asked before.
   */
  questions(asks: readonly Asked[], content: ReadonlyMap<QuestionId, Pick<Question, 'covers'>>, known: (group: GroupId) => boolean, met: (question: QuestionId) => boolean, open?: TowerId): Asked[] {
    const { scope } = this;
    if (scope === null) return [...asks];
    const free = open === undefined || scope.there(open) ? undefined : open;
    const on = asks.filter((q) => scope.asks(q) || towerOf(q.id) === free);
    const needs = function* (q: Asked): Iterable<GroupId> { yield* q.direct; for (const c of content.get(q.id)?.covers ?? []) yield c.group; };
    return waitsNot(on, needs, (g) => scope.on(g) || towerOf(g) === free || known(g), met).map((q) => this.narrow(q));
  }
  /** What a question proves in hidden groups counts, but decides nothing and is not told. */
  narrow(ask: Asked): Asked { return this.scope === null || ask.reach.every((c) => this.on(c.group)) ? ask : { ...ask, reach: ask.reach.filter((c) => this.on(c.group)) }; }
}
