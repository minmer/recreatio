/**
 * ORBIS — THE TREE IN A SESSION (order 4.6): the tree of the saved goals, one tower in it (ask, explain, once more), and what a repetition
 * on opening it needs. The rules are in `core/tree.ts`.
 */

import { winsBy } from '../core/correctness';
import { walk } from '../core/circle';
import { buildTree, progressOf, Visit, type Progress, type Tree, type TreeWorld } from '../core/tree';
import type { GroupId, RegionId, Tower, TowerId } from '../core/types';
import type { Asked, Desk } from './desk';
import { SessionTrouble } from './desk';
import type { Given, Outcome, SavedGoal, TowerPage, TreeAction, TreeVisit, Turn } from './session';

export class Trees {
  /**
   * Towers with which the learner is through although fewer than 70 percent of all groups are shown, because nobody can ask about the others
   * now. Otherwise the tree would suggest them for ever. Only for this session, and only until questions that were put off are asked again (`later.ts`).
   */
  readonly passed = new Map<TowerId, number>();
  /** Where a part of the world is chosen: towers of the tree that are not won, but nothing has to be done for them. `null`: not looked at yet. */
  through: Set<TowerId> | null = null;

  constructor(private readonly desk: Desk) {}

  readonly world: TreeWorld = {
    tower: (id) => this.desk.find(id),
    towersIn: (region) => (this.desk.world.regions.has(region) ? this.desk.regions(region).flatMap((r: RegionId) => this.desk.world.regions.get(r)!.towers).filter((id) => !this.desk.standing.waiting(id)) : []),
    wanted: (id) => this.desk.standing.sieve.there(id) && !this.desk.standing.waiting(id)
  };

  readonly progress = (tower: Tower): Progress => {
    const { standing } = this.desk;
    /* A tower nobody touched needs no computing. */
    const p = standing.touched(tower.id) ? progressOf(tower, this.desk.levelOf(tower.id), standing.knowing, this.desk.now()) : { done: false, shown: 0, asked: false };
    return (this.passed.get(tower.id) ?? 0) > this.desk.now() ? { ...p, done: true } : p;
  };

  async build(goals: readonly SavedGoal[]): Promise<Tree> {
    const { world } = this;
    const tops = goals.flatMap((g) => (g.kind === 'tower' ? [g.id] : [...world.towersIn(g.id)])).filter((id) => world.tower(id) !== undefined && world.wanted!(id));
    /* Whatever may lie beneath, over all entrances. */
    const all = walk(tops, (id) => this.desk.world.towers.get(id)!.entrances.flatMap((e) => e.needs).filter((n) => this.desk.world.towers.has(n))).order;
    await this.desk.standing.ensureAll(all.filter((id) => this.desk.standing.touched(id)));
    if (this.desk.standing.sieve.scope === null) return buildTree(world, goals, this.progress);
    /* What has grown since it was won is no way any more, only a goal: what lies above it is open. */
    const top = new Set(tops), open = (id: TowerId): boolean => this.desk.opens(id) >= 1;
    const tree = buildTree(world, goals, (tower) => { const p = this.progress(tower); return p.done || top.has(tower.id) || !open(tower.id) ? p : { ...p, done: true }; });
    this.through = new Set([...tree.nodes.values()].filter((n) => n.done && !open(n.tower)).map((n) => n.tower));
    return tree;
  }
}

export class VisitOf implements TreeVisit {
  private readonly visit: Visit;
  private coming: Promise<TreeAction> | null = null;
  private turn: Turn | null = null;
  private giving: { readonly turn: Turn; readonly outcome: Promise<Outcome> } | null = null;
  private readonly rules: Tower;

  /** `asks`: a list of its own; what cannot be shown is taken out of it. */
  constructor(private readonly desk: Desk, private readonly trees: Trees, readonly tower: TowerId, inside: ReadonlySet<TowerId>, private readonly asks: Asked[], private readonly page: () => Promise<TowerPage>) {
    this.rules = desk.tower(tower);
    this.visit = new Visit(this.rules, asks, (id) => id === tower || inside.has(id), (id) => (id === tower ? desk.levelOf(id) : desk.opens(id)), desk.random);
  }

  /** The same step until something happened. */
  step(): Promise<TreeAction> {
    return this.coming ??= this.look().catch((e: unknown) => { this.coming = null; throw e; });
  }
  private async look(): Promise<TreeAction> {
    await this.giving?.outcome.catch(() => undefined);
    const { desk } = this;
    let trouble: SessionTrouble | null = null;
    const away: Asked[] = [];
    try {
      for (;;) {
        await desk.prepare(this.asks);
        const step = this.visit.step(desk.standing.knowing, desk.now());
        if (step.do !== 'ask') {
          /* Not because of what the learner knows, only because the questions cannot be loaded. */
          if (trouble !== null) throw trouble;
          if (step.do === 'explain') return { do: 'explain', page: await this.page() };
          if (!this.trees.progress(this.rules).done) this.trees.passed.set(this.tower, desk.later.next);
          return { do: 'on', tower: this.tower };
        }
        const ask = step.ask as Asked;
        try {
          const turn = await desk.turn(ask, { way: 'tree', at: this.tower });
          if (turn !== null) { this.turn = turn; return { do: 'ask', turn }; }
        } catch (e) {
          if (!(e instanceof SessionTrouble)) throw e;
          if (e.again) { trouble = e; away.push(ask); }
        }
        this.asks.splice(this.asks.indexOf(ask), 1);
      }
    } finally { this.asks.push(...away); }
  }

  answer(turn: Turn, given: Given): Promise<Outcome> {
    if (this.giving?.turn === turn) return this.giving.outcome;
    if (turn !== this.turn) return Promise.reject(new Error('Orbis: this question is not the one that was asked.'));
    const ask = this.asks.find((q) => q.id === turn.question)!;
    const outcome = this.desk.give(turn, given, { way: 'tree', at: this.tower }).then((o) => {
      this.visit.went(ask, (g: GroupId) => winsBy(ask, o.answer, g));
      return o;
    });
    this.giving = { turn, outcome };
    outcome.catch(() => { if (this.giving?.turn === turn) this.giving = null; });
    this.turn = null;
    this.coming = null;
    return outcome;
  }
  skip(turn: Turn, sound = false): void { if (turn === this.turn) { this.desk.later.put(turn.question, sound); this.again(); } }
  unknown(): void { this.visit.unknown(); this.again(); }
  explained(): void { this.visit.explained(); this.again(); }
  private again(): void { this.turn = null; this.coming = null; }
}
