/**
 * ORBIS — THE TREE: REACHING GOALS (order 4.6). Several goals in one tree, every tower once, ask first and then explain.
 *
 * A tower is DONE for the tree when it is won (level 1 or more, also through covers) or when 70 percent of its groups are
 * shown. Shown is a group that stands at 100 percent, or whose last own answer was right and which is still known (10
 * percent); answers on the tower's own learning path do not show anything. All of this follows from the answers, so the
 * tree needs nothing stored but its goals.
 */

import { another, mayAsk, Sequence, type Asked, type Inside, type LevelOf } from './choose';
import { walk } from './circle';
import { heights } from './graph';
import { towerOf } from './ids';
import type { Knowing } from './knowing';
import { Outlook, type Ask } from './outlook';
import { atLeast, GONE, EPS, LEVEL_1, type Entrance, type GroupId, type Level, type QuestionId, type Random, type RegionId, type Tower, type TowerId } from './types';

/* -- What is shown ---------------------------------------------------------------------------------------- */

export function isShown(knowing: Knowing, group: GroupId, now: number): boolean {
  const tower = towerOf(group);
  return knowing.stands(group, now, tower) || (knowing.went(group, tower) === true && knowing.value(group, now, tower) >= GONE - EPS);
}

export interface Progress { readonly done: boolean; readonly shown: number; readonly asked: boolean }

export function progressOf(tower: Pick<Tower, 'groups'>, level: Level, knowing: Knowing, now: number): Progress {
  const shown = tower.groups.filter((g) => isShown(knowing, g, now)).length;
  return {
    done: level >= 1 || (tower.groups.length > 0 && shown >= atLeast(LEVEL_1, tower.groups.length)),
    shown,
    asked: tower.groups.some((g) => knowing.asked(g) !== null)
  };
}

/* -- The tree --------------------------------------------------------------------------------------------- */

export interface Goal { readonly kind: 'tower' | 'region'; readonly id: TowerId | RegionId }

export interface TreeWorld {
  tower(id: TowerId): Tower | undefined;
  /** With all subregions. */
  towersIn(region: RegionId): Iterable<TowerId>;
  /** Is this tower one to reach for now? Where only a part of the world is chosen, a hidden goal rests. Left out: every one. */
  wanted?(tower: TowerId): boolean;
}

/**
 * `done` · `now`: everything beneath is done · `later`: something beneath is missing, and it has been asked about already ·
 * `unchecked`: something beneath is missing and nothing has been asked here yet — the learner may well know it.
 */
export type NodeState = 'done' | 'now' | 'later' | 'unchecked';

export interface TreeNode extends Progress {
  readonly tower: TowerId;
  readonly state: NodeState;
  readonly goal: boolean;
  readonly groups: number;
  /** Of several entrances the one with the least missing. */
  readonly entrance: string | null;
  /** The towers of that entrance: the lines downwards. Beneath a done tower only those that are done themselves. */
  readonly needs: readonly TowerId[];
  /** The lines upwards. */
  readonly above: readonly TowerId[];
  /** How many different towers beneath it are still missing. */
  readonly missing: number;
}

export interface GoalState { readonly goal: Goal; readonly done: number; readonly towers: number; readonly missing: number }

export interface Tree {
  readonly nodes: ReadonlyMap<TowerId, TreeNode>;
  /** What is missing, in the suggested order: needs first, one branch after the other. */
  readonly order: readonly TowerId[];
  /** "Mechanics, 12 of 40"; `missing` counts everything the goal still takes, also outside the region. */
  readonly goals: readonly GoalState[];
}

export function buildTree(world: TreeWorld, goals: readonly Goal[], progress: (tower: Tower) => Progress): Tree {
  const known = new Map<TowerId, Progress>();
  const at = (id: TowerId): Progress => {
    let p = known.get(id);
    if (p === undefined) known.set(id, (p = progress(world.tower(id)!)));
    return p;
  };
  const there = (ids: Iterable<TowerId>): TowerId[] => [...new Set(ids)].filter((id) => world.tower(id) !== undefined);
  const tops = goals.map((goal) => there(goal.kind === 'tower' ? [goal.id] : world.towersIn(goal.id)).filter((id) => world.wanted?.(id) ?? true));
  const top = new Set(tops.flat());

  /* Beneath what is missing: the smallest set of missing towers, over all entrances, as for the height. */
  const open = walk([...top].filter((id) => !at(id).done), (id) => there(world.tower(id)!.entrances.flatMap((e) => e.needs)).filter((n) => !at(n).done)).order;
  const least = heights(open.map((id) => ({ id, entrances: world.tower(id)!.entrances.map((e): Entrance => ({ id: e.id, needs: e.needs.filter((n) => world.tower(n) !== undefined && !at(n).done) })) }))).of;

  const way = (id: TowerId): { readonly entrance: string | null; readonly needs: readonly TowerId[] } => {
    const entrances = world.tower(id)!.entrances;
    if (!at(id).done) {
      const e = entrances.find((x) => x.id === least.get(id)?.entrance) ?? entrances[0];
      return { entrance: e?.id ?? null, needs: there(e?.needs ?? []) };
    }
    /* Won, perhaps from above: what is open beneath it is not missing any more, so it does not appear. */
    let best: { entrance: string; needs: TowerId[]; open: number } | null = null;
    for (const e of entrances) {
      const needs = there(e.needs);
      const done = needs.filter((n) => at(n).done);
      if (best === null || needs.length - done.length < best.open) best = { entrance: e.id, needs: done, open: needs.length - done.length };
    }
    return { entrance: best?.entrance ?? null, needs: best?.needs ?? [] };
  };
  const ways = new Map<TowerId, ReturnType<typeof way>>();
  const order = walk(top, (id) => { const w = way(id); ways.set(id, w); return w.needs; }).order;

  const above = new Map<TowerId, TowerId[]>();
  for (const id of order) for (const n of ways.get(id)!.needs) { const list = above.get(n); if (list === undefined) above.set(n, [id]); else list.push(id); }
  const nodes = new Map<TowerId, TreeNode>();
  for (const id of order) {
    const p = at(id);
    const w = ways.get(id)!;
    const state: NodeState = p.done ? 'done' : w.needs.every((n) => at(n).done) ? 'now' : p.asked ? 'later' : 'unchecked';
    nodes.set(id, { ...p, ...w, tower: id, state, goal: top.has(id), groups: world.tower(id)!.groups.length, above: above.get(id) ?? [], missing: least.get(id)?.height ?? 0 });
  }
  const beneath = (ids: readonly TowerId[]): number =>
    walk(ids.filter((id) => !at(id).done), (id) => ways.get(id)!.needs.filter((n) => !at(n).done)).order.length;
  return {
    nodes,
    order: order.filter((id) => !at(id).done),
    goals: goals.map((goal, i) => ({ goal, towers: tops[i].length, done: tops[i].filter((id) => at(id).done).length, missing: beneath(tops[i]) }))
  };
}

/**
 * The next tower. From the last one upwards: whatever is missing beneath the nearest tower above it comes first, so the
 * learner stays within one branch; where that is finished, one storey higher. `null`: every goal is reached.
 */
export function suggest(tree: Tree, last?: TowerId): TowerId | null {
  const start = last === undefined ? undefined : tree.nodes.get(last);
  if (start?.state === 'now') return start.tower;
  const seen = new Set<TowerId>(start === undefined ? [] : [start.tower]);
  for (const id of seen) {
    const node = tree.nodes.get(id)!;
    if (node.state !== 'done') {
      const beneath = walk([id], (n) => tree.nodes.get(n)!.needs).order.find((n) => tree.nodes.get(n)!.state === 'now');
      if (beneath !== undefined) return beneath;
    }
    for (const up of node.above) seen.add(up);
  }
  return tree.order.find((id) => tree.nodes.get(id)!.state === 'now') ?? null;
}

/* -- One tower -------------------------------------------------------------------------------------------- */

export type TreeStep =
  | { readonly do: 'ask'; readonly ask: Ask; readonly group: GroupId }
  | { readonly do: 'explain' }
  | { readonly do: 'on' };

/**
 * One tower in the tree. Ask what is not shown yet, each group once; go on as soon as 70 percent are shown; explain as soon
 * as that can no longer be reached; then once more, only what is missing, if possible with another question. The answers
 * are told to `Knowing` by the caller (`way: 'tree'`), the visit remembers only what went wrong since the explanation.
 */
export class Visit {
  private readonly missed = new Set<GroupId>();
  private explain = false;

  /** `inside`: the towers of the tree. */
  constructor(private readonly tower: Tower, private readonly questions: readonly Ask[], private readonly inside: Inside, private readonly levelOf: LevelOf, private readonly random: Random) {}

  step(knowing: Knowing, now: number): TreeStep {
    const allowed = this.questions.filter((q) => mayAsk(q, this.inside, this.levelOf));
    /* A group nobody can ask about now must not hold anybody up. */
    const groups = this.tower.groups.filter((g) => isShown(knowing, g, now) || allowed.some((q) => q.direct.includes(g)));
    const missing = groups.filter((g) => !isShown(knowing, g, now));
    const need = atLeast(LEVEL_1, groups.length);
    if (this.levelOf(this.tower.id) >= 1 || groups.length - missing.length >= need) return { do: 'on' };
    const left = missing.filter((g) => !this.missed.has(g));
    if (this.explain || groups.length - missing.length + left.length < need) return { do: 'explain' };

    /* Another question than ever before, wherever that was. */
    const times = new Map<QuestionId, number>(allowed.map((q) => [q.id, knowing.answers(q.id).length]));
    const group = left[Math.floor(this.random.next() * left.length)];
    /* Rather a question that asks nothing here which is shown already. */
    const clean = allowed.filter((q) => q.direct.includes(group) && q.direct.every((g) => towerOf(g) !== this.tower.id || left.includes(g)));
    const ask = (clean.some((q) => times.get(q.id) === 0) ? another(group, clean, times, this.random) : null) ?? another(group, allowed, times, this.random)!;
    return { do: 'ask', ask, group };
  }

  /** `right`: for each group of this tower that the question tests directly. */
  went(ask: Ask, right: (group: GroupId) => boolean): void {
    for (const g of ask.direct) if (towerOf(g) === this.tower.id && !right(g)) this.missed.add(g);
  }

  /** "I don't know this yet." */
  unknown(): void { this.explain = true; }

  /** The explanation has been read: once more. */
  explained(): void { this.explain = false; this.missed.clear(); }
}

/* -- Repeating in the tree -------------------------------------------------------------------------------- */

/** The done towers of the tree of which fewer than 70 percent of the groups stand at 100 percent. */
export function dueInTree(tree: Tree, world: TreeWorld, knowing: Knowing, now: number): TowerId[] {
  const out: TowerId[] = [];
  for (const node of tree.nodes.values()) {
    const groups = world.tower(node.tower)!.groups;
    if (node.done && groups.filter((g) => knowing.secure(g, now)).length < atLeast(LEVEL_1, groups.length)) out.push(node.tower);
  }
  return out;
}

/**
 * On opening the tree, also after a detour: brings every due tower back to 70 percent of its groups at 100 percent, no
 * further. First the questions that bring many groups to 100 at once, then as many single ones as are needed. Its length
 * is said before (`lengthOf`).
 */
export function treeRepetition(due: Iterable<TowerId>, world: TreeWorld, allowed: readonly Ask[], heightOf: (tower: TowerId) => number, knowing: Knowing, now: number, asked?: Asked): Sequence {
  const view = new Outlook(knowing, now);
  const towers = new Set(due);
  const lacking = (id: TowerId): number => {
    const groups = world.tower(id)!.groups;
    return atLeast(LEVEL_1, groups.length) - groups.filter((g) => view.secure(g)).length;
  };
  return new Sequence(allowed, heightOf, {
    effect: (ask) => {
      const brings = new Map<TowerId, number>();
      view.gains(ask, (g, gain, secure) => {
        const tower = towerOf(g);
        if (secure && gain > 0 && towers.has(tower)) brings.set(tower, (brings.get(tower) ?? 0) + 1);
      });
      let sum = 0;
      for (const [tower, n] of brings) sum += Math.max(0, Math.min(n, lacking(tower)));
      return sum;
    },
    around: (groups) => new Set(groups.flatMap((g) => (towers.has(towerOf(g)) ? [...world.tower(towerOf(g))!.groups] : []).concat(g)))
  }, view, asked);
}

/** After about half an hour, only between two towers, and only if something is due. */
export const OFFER_AFTER = 30 * 60_000;
export const offersRepetition = (since: number, now: number, betweenTowers: boolean, due: number): boolean =>
  betweenTowers && due > 0 && now - since >= OFFER_AFTER;
