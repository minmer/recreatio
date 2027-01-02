/**
 * ORBIS — THE RUNS (order 4.5): a tower, the arena of a region, a repetition. Which question comes next is said by `core/choose.ts`; here it
 * is joined with loading, showing and storing. A run asks until nothing is left or the learner goes; it needs no network for what is
 * loaded, and a question that cannot be shown is left out.
 */

import { t } from '../../core/i18n';
import { another, Arena, mayAsk, towerOrder, type Choice, type Inside, type Sequence } from '../core/choose';
import { isRight } from '../core/correctness';
import { towerOf } from '../core/ids';
import { Outlook } from '../core/outlook';
import type { GroupId, Place, QuestionId, RegionId, Tower, TowerId } from '../core/types';
import { Round } from '../core/wins';
import type { Asked, Desk } from './desk';
import { SessionTrouble } from './desk';
import type { Given, Outcome, Run, Turn } from './session';

/** A group (in a tower) or a question (in a repetition) that went wrong so often is not asked again in this run: it needs its explanation. */
export const TRIES = 3;

export interface Picked { readonly ask: Asked; readonly influence?: number }

export abstract class Asking implements Run {
  abstract readonly kind: Run['kind'];
  abstract readonly at: Run['at'];
  asked = 0;
  protected readonly round?: Round;
  private turn: Turn | null = null;
  private coming: Promise<Turn | null> | null = null;
  private giving: { readonly turn: Turn; readonly outcome: Promise<Outcome> } | null = null;
  /** Could not be loaded just now. */
  private missed: Asked[] = [];

  constructor(protected readonly desk: Desk, protected readonly place: Place) {}

  private era = -1;
  /** Everything it computes with is told; again after `Knowing` began anew. */
  protected async sure(asks: Iterable<Asked>, towers: Iterable<TowerId> = []): Promise<void> {
    if (this.era === this.desk.standing.era) return;
    await this.desk.prepare(asks, towers);
    this.era = this.desk.standing.era;
  }

  abstract get left(): number;
  protected abstract pick(): Promise<Picked | null>;
  /** It cannot be shown: never again in this run. */
  protected abstract drop(ask: Asked): void;
  /** Loaded again after all. */
  protected abstract back(asks: readonly Asked[]): void;
  protected abstract told(question: QuestionId, right: boolean): void;
  abstract standing(): ReturnType<Run['standing']>;

  /** The same turn until it is answered. */
  next(): Promise<Turn | null> {
    return this.coming ??= this.find().catch((e: unknown) => { this.coming = null; throw e; });
  }
  private async find(): Promise<Turn | null> {
    await this.giving?.outcome.catch(() => undefined);
    if (this.missed.length > 0) { this.back(this.missed); this.missed = []; }
    let trouble: SessionTrouble | null = null;
    for (;;) {
      const picked = await this.pick();
      if (picked === null) {
        /* Not the end: only what is left cannot be loaded. */
        if (trouble !== null) throw trouble;
        return null;
      }
      try {
        const turn = await this.desk.turn(picked.ask, this.place, picked.influence);
        if (turn !== null) return this.turn = turn;
      } catch (e) {
        if (!(e instanceof SessionTrouble)) throw e;
        if (e.again) { trouble = e; this.missed.push(picked.ask); }
      }
      this.drop(picked.ask);
    }
  }

  /** Put off for three hours: no answer, and the run goes on with another one. `find` leaves it out, as it does what cannot be shown. */
  skip(turn: Turn, sound = false): void {
    if (turn !== this.turn) return;
    this.desk.later.put(turn.question, sound);
    this.turn = null;
    this.coming = null;
  }

  /** The same turn told twice (a double click) counts once. */
  answer(turn: Turn, given: Given): Promise<Outcome> {
    if (this.giving?.turn === turn) return this.giving.outcome;
    if (turn !== this.turn) return Promise.reject(new Error('Orbis: this question is not the one that was asked.'));
    const outcome = this.desk.give(turn, given, this.place, this.round).then((o) => {
      this.asked += 1;
      this.told(turn.question, isRight(given.right));
      return o;
    });
    this.giving = { turn, outcome };
    outcome.catch(() => { if (this.giving?.turn === turn) this.giving = null; });
    this.turn = null;
    this.coming = null;
    return outcome;
  }

  protected stands(towers: Iterable<Tower>, right: (tower: Tower) => number): ReturnType<Run['standing']> {
    return [...towers].map((t) => this.desk.find(t.id) ?? t).map((t) => ({ tower: t.id, right: right(t), of: t.groups.length, level: this.desk.levelOf(t.id) }));
  }
}

/* -- A tower ------------------------------------------------------------------------------------------------- */

export class TowerRun extends Asking {
  readonly kind = 'tower';
  readonly at: TowerId;
  protected override readonly round: Round;
  private readonly times = new Map<QuestionId, number>();
  private order: { readonly ask: Asked; readonly groups: readonly GroupId[] }[];

  constructor(desk: Desk, private readonly tower: Tower, private readonly asks: Asked[]) {
    super(desk, { way: 'tower', at: tower.id });
    this.at = tower.id;
    this.round = new Round([desk.whole(tower.id)], desk.standing.knowing, desk.now());
    this.order = towerOrder(tower.groups, asks, desk.random) as typeof this.order;
  }

  /** Missed, and to be corrected. */
  private open(): GroupId[] {
    const { round } = this;
    const open = this.tower.groups.filter((g) => !round.right(g) && round.misses(g) > 0 && round.misses(g) < TRIES && this.asks.some((q) => q.direct.includes(g)));
    return open.sort((a, b) => round.misses(a) - round.misses(b));
  }
  get left(): number { return this.order.length + this.open().filter((g) => !this.order.some((o) => o.ask.direct.includes(g))).length; }

  protected async pick(): Promise<Picked | null> {
    await this.sure(this.asks);
    const first = this.order[0];
    if (first !== undefined) return first;
    const [group] = this.open();
    const ask = group === undefined ? null : another(group, this.asks, this.times, this.desk.random) as Asked | null;
    return ask === null ? null : { ask };
  }
  protected drop(ask: Asked): void {
    const at = this.asks.indexOf(ask);
    if (at >= 0) this.asks.splice(at, 1);
    const gone = this.order.filter((o) => o.ask === ask).flatMap((o) => o.groups);
    this.order = this.order.filter((o) => o.ask !== ask);
    /* Its groups by another question, if there is one. */
    for (const g of gone) {
      const other = another(g, this.asks, this.times, this.desk.random) as Asked | null, there = this.order.findIndex((o) => o.ask === other);
      if (other === null) continue;
      /* One that comes anyway stands for this group too: if it falls away as well, the group gets the next one. */
      if (there < 0) this.order.push({ ask: other, groups: [g] }); else this.order[there] = { ask: other, groups: [...new Set([...this.order[there]!.groups, g])] };
    }
  }
  protected back(asks: readonly Asked[]): void {
    this.asks.push(...asks);
    for (const ask of asks) { const groups = ask.direct.filter((g) => this.tower.groups.includes(g) && !this.round.right(g) && this.round.misses(g) === 0); if (groups.length > 0) this.order.push({ ask, groups }); }
  }
  protected told(question: QuestionId): void {
    this.times.set(question, (this.times.get(question) ?? 0) + 1);
    this.order = this.order.filter((o) => o.ask.id !== question);
  }
  standing() { return this.stands([this.tower], (t) => this.round.went(t, true).right); }
}

/* -- The arena of a region -------------------------------------------------------------------------------------- */

/** So many questions are at hand at the same time; in a larger region the deepest ones first, the others as soon as these are used up. */
const ARENA_MANY = 6000;
/** With so many it begins; more come while the learner answers. */
const ARENA_BEGIN = 400;
/** Up to so many towers `standing` names all, beyond that only those this round has touched. */
const ARENA_ALL = 400;

export class ArenaRun extends Asking {
  readonly kind = 'arena';
  readonly at: RegionId;
  protected override readonly round: Round;
  private readonly asks: Asked[] = [];
  private readonly arena: Arena;
  private readonly byId: ReadonlyMap<TowerId, Tower>;
  private readonly seen = new Set<TowerId>();
  private estimate = Infinity;
  private last: Turn['groups'] = [];
  /** Regions whose questions are not at hand yet, the deepest last. */
  private readonly ahead: RegionId[];
  private loading: Promise<void> | null = null;
  private trouble: SessionTrouble | null = null;

  /** `towers`: ensured already. */
  constructor(desk: Desk, region: RegionId, towers: readonly Tower[], private readonly load: (region: RegionId) => Promise<Asked[]>) {
    super(desk, { way: 'arena', at: region });
    this.at = region;
    this.byId = new Map(towers.map((t) => [t.id, t]));
    const { sieve } = desk.standing;
    this.round = sieve.scope === null ? new Round(towers, desk.standing.knowing, desk.now()) : new Round(towers.map((t) => desk.whole(t.id)), desk.standing.knowing, desk.now(), (g) => sieve.on(g));
    this.arena = new Arena(this.round, this.asks, desk.heightOf, this.inside, (t) => (this.inside(t) ? desk.levelOf(t) : desk.opens(t)));
    const depth = new Map<RegionId, number>();
    for (const t of towers) depth.set(t.region, Math.min(depth.get(t.region) ?? Infinity, desk.heightOf(t.id)));
    this.ahead = [...depth.keys()].sort((a, b) => depth.get(b)! - depth.get(a)!);
  }
  readonly inside: Inside = (tower) => this.byId.has(tower);

  /** Loads on until so many questions are at hand. */
  fill(many = ARENA_BEGIN): Promise<void> {
    return this.loading ??= (async () => {
      const failed: RegionId[] = [];
      while (this.ahead.length > 0 && this.asks.length < many) {
        const region = this.ahead.pop()!;
        try { this.asks.push(...await this.load(region)); } catch (e) {
          if (!(e instanceof SessionTrouble)) throw e;
          failed.push(region);
          this.trouble = e;
        }
      }
      this.ahead.unshift(...failed);
      if (failed.length === 0) this.trouble = null;
    })().finally(() => { this.loading = null; });
  }

  /** Ready for the first question; a trouble only if there is not a single one. */
  async begin(): Promise<void> {
    await this.fill();
    if (this.asks.length > 0) return;
    if (this.trouble !== null) throw this.trouble;
    throw new SessionTrouble(t('orbisRun.noQuestions'), false);
  }

  private open(): GroupId[] {
    const { knowing } = this.desk.standing, now = this.desk.now();
    const out: GroupId[] = [];
    for (const g of this.round.ids()) if (!this.round.right(g) && !knowing.secure(g, now)) out.push(g);
    return out;
  }
  /** Groups still open, divided by how many a right answer brings here on average. It never rises. */
  get left(): number {
    if (this.asks.length === 0) return 0;
    const open = this.open().length;
    const each = Math.max(1, this.asks.reduce((n, q) => n + q.direct.length + q.reach.reduce((s, c) => s + (this.inside(towerOf(c.group)) ? c.share : 0), 0), 0) / this.asks.length);
    return this.estimate = Math.min(this.estimate, Math.ceil(open / each));
  }

  protected async pick(): Promise<Picked | null> {
    for (;;) {
      await this.sure(this.asks, this.byId.keys());
      const had = this.asks.length;
      const choice = this.arena.next(this.desk.standing.knowing, this.desk.now());
      if (choice !== null) {
        if (this.ahead.length > 0 && had < ARENA_MANY && this.trouble === null) void this.fill(ARENA_MANY).catch(() => undefined);
        return this.picked(choice);
      }
      if (this.loading !== null) { await this.loading; if (this.asks.length > had) continue; }
      if (this.ahead.length === 0) { this.estimate = 0; return null; }
      await this.fill(had + ARENA_BEGIN);
      if (this.asks.length === had && this.trouble !== null) { const { trouble } = this; this.trouble = null; throw trouble; }
    }
  }
  private picked(choice: Choice): Picked {
    return { ask: choice.ask as Asked, influence: choice.influence };
  }
  protected drop(ask: Asked): void { const at = this.asks.indexOf(ask); if (at >= 0) this.asks.splice(at, 1); }
  protected back(asks: readonly Asked[]): void { this.asks.push(...asks); }
  override answer(turn: Turn, given: Given): Promise<Outcome> { this.last = turn.groups; return super.answer(turn, given); }
  protected told(_: QuestionId, right: boolean): void {
    this.arena.went(right);
    for (const g of this.last) if (this.byId.has(g.tower)) this.seen.add(g.tower);
  }
  standing() {
    const towers = this.byId.size <= ARENA_ALL ? this.byId.values() : [...this.seen].map((id) => this.byId.get(id)!);
    return this.stands(towers, (t) => this.round.went(t, true).right);
  }
}

/* -- A repetition -------------------------------------------------------------------------------------------------- */

export class RepeatRun extends Asking {
  private readonly times = new Map<QuestionId, number>();
  private readonly wrong = new Map<QuestionId, number>();
  private readonly gone = new Set<Asked>();
  private last: QuestionId | undefined;
  /** The way on if everything is right; `null`: to be looked for anew. */
  private way: Choice[] | null = null;
  private readonly seen: ReadonlySet<TowerId>;

  /** `make`: the sequence as of now, from these questions. `towers`: those it is about. */
  constructor(
    desk: Desk, readonly kind: 'repeat' | 'tree-repeat', readonly at: TowerId | RegionId | null, towers: Iterable<TowerId>, private readonly asks: Asked[],
    private readonly make: (asks: readonly Asked[], asked: { readonly times: ReadonlyMap<QuestionId, number>; readonly last?: QuestionId }) => Sequence
  ) {
    super(desk, { way: 'repeat' });
    this.seen = new Set(towers);
  }

  private ahead(): Choice[] {
    if (this.way !== null) return this.way;
    const asks = this.asks.filter((q) => !this.gone.has(q) && (this.wrong.get(q.id) ?? 0) < TRIES);
    return this.way = [...this.make(asks, { times: this.times, ...(this.last === undefined ? {} : { last: this.last }) }).through()];
  }
  get left(): number { return this.ahead().length; }
  protected async pick(): Promise<Picked | null> {
    await this.sure(this.asks, this.seen);
    const first = this.ahead()[0];
    if (first === undefined) return null;
    const ask = first.ask as Asked;
    return { ask, influence: new Outlook(this.desk.standing.knowing, this.desk.now()).influence(ask) };
  }
  protected drop(ask: Asked): void { this.gone.add(ask); this.way = null; }
  protected back(asks: readonly Asked[]): void { for (const a of asks) this.gone.delete(a); this.way = null; }
  protected told(question: QuestionId, right: boolean): void {
    this.times.set(question, (this.times.get(question) ?? 0) + 1);
    this.last = question;
    if (right && this.way?.[0]?.ask.id === question) { this.way.shift(); return; }
    if (!right) this.wrong.set(question, (this.wrong.get(question) ?? 0) + 1);
    this.way = null;
  }
  standing() {
    const { knowing } = this.desk.standing, now = this.desk.now();
    return this.stands([...this.seen].flatMap((id) => this.desk.find(id) ?? []), (t) => t.groups.filter((g) => knowing.secure(g, now)).length);
  }
}

/** The questions of a tower that may be asked in it now. */
export const askable = (desk: Desk, asks: readonly Asked[], tower: Tower, inside: Inside): Asked[] =>
  asks.filter((q) => q.direct.some((g) => tower.groups.includes(g)) && mayAsk(q, inside, desk.opens));
