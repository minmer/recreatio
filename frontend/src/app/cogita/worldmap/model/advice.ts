/**
 * 2026-12-18 — TRAINING AND SITUATIONS (spec Part B4, B5). Pure, derived only from the model state, so they never contradict the map.
 * <code>
 *   training    the towers just above the learner's rank that lead to the next rank: core towers the next rank needs first, then
 *               attackable towers (lowest first), until the effort the next rank misses is covered; a chosen tower whose foundation
 *               is not conquered brings that foundation along. Ordered for the explanation paths: foundation first (depth, then the
 *               world's order). Each tower with its own paths (`pathsOf`)
 *               2026-12-26 — a region written as a SET (`regions/rgForm.ts`): its base first, then the order of its list; a base outside
 *               the region that is not won yet comes before everything, with what it stands on (`learnOrder`, `baseMissing`)
 *   situations  at most three per visit, one per kind, in this order: wobble ("Rang wackelt" — a held rank about to drop),
 *               defence (towers that warn: "Sole: 2 wieże blakną"), ready (attackable towers: "3 gotowe do ataku"), story (the
 *               next part of a story whose required towers are all conquered). Each is the strongest of its kind among the parts
 *               of the region in focus (ties: the parts' order). Every number is read from the same state the map draws
 * </code>
 */

import type { RankReading, RankView } from './ranks';
import { attackableIn, hasTower, type ModelState, type ModelWorld } from './world';

/* -- Training ------------------------------------------------------------------------------------------------------------------ */

export interface Training {
  readonly region: string;
  /** The rank it leads to (null: rank 4, nothing left to train for). */
  readonly to: number | null;
  /** In the order to learn them. */
  readonly towers: readonly string[];
  /** The effort these towers bring, and what the next rank misses. */
  readonly effort: number;
  readonly missing: number;
  /** Per tower its explanation paths (flow ids). */
  readonly paths: ReadonlyMap<string, readonly string[]>;
}

/** Flow ids whose sections lead to a tower (the inverse of `ModelWorld.pathTargets`). */
export function pathsOf(world: ModelWorld): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>();
  for (const [flow, ts] of world.pathTargets) for (const t of ts) { const l = out.get(t) ?? []; l.push(flow); out.set(t, l); }
  for (const l of out.values()) l.sort();
  return out;
}

/** The order the towers of a region are learned in: foundation first (depth, then the world's order); a region written as a set: as its list says. */
function learnOrder(world: ModelWorld, region: string): (a: string, b: string) => number {
  const at = new Map((world.regions.get(region)?.set?.order ?? []).map((id, i) => [id, i] as const));
  const order = new Map(world.order.map((id, i) => [id, i] as const));
  return (a, b) => (at.get(a) ?? at.size) - (at.get(b) ?? at.size) || world.towers.get(a)!.depth - world.towers.get(b)!.depth || (order.get(a) ?? 0) - (order.get(b) ?? 0);
}

/** What a region written as a set still lacks outside itself: its base and what that stands on, as far as it is not won — foundation first. */
export function baseMissing(world: ModelWorld, state: ModelState, region: string): string[] {
  const r = world.regions.get(region);
  const inside = new Set(r?.towers ?? []);
  const wanted = new Set<string>();
  const stack = (r?.set?.base ?? []).filter((id) => !inside.has(id));
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (wanted.has(id) || state.towers.get(id)?.conquered === true) continue;
    wanted.add(id);
    stack.push(...world.towers.get(id)?.needs ?? []);
  }
  return [...wanted].sort(learnOrder(world, world.root));
}

export function trainingOf(world: ModelWorld, state: ModelState, reading: RankReading, paths: ReadonlyMap<string, readonly string[]> = pathsOf(world)): Training {
  const region = reading.region;
  const r = world.regions.get(region);
  const next = reading.next;
  if (r === undefined || next === null) return { region, to: null, towers: [], effort: 0, missing: 0, paths: new Map() };
  const conquered = (id: string) => state.towers.get(id)?.conquered === true;
  const byLearning = learnOrder(world, region);
  const inRegion = new Set(r.towers);
  const chosen = new Set<string>();
  let effort = 0;
  /* A tower with its unconquered foundation inside the region (foundation first). */
  const take = (id: string) => {
    const stack = [id];
    while (stack.length > 0) {
      const t = stack.pop()!;
      if (chosen.has(t) || conquered(t) || !inRegion.has(t)) continue;
      chosen.add(t);
      effort += world.towers.get(t)!.effort;
      for (const n of world.towers.get(t)!.needs) stack.push(n);
    }
  };
  for (const id of [...next.coreToStart, ...next.coreToConquer]) take(id);
  const ready = attackableIn(world, state, region).sort(byLearning);
  for (const id of ready) { if (effort >= next.effort - 1e-9) break; take(id); }
  /* Not enough ready towers: the lowest open ones (with their foundation). */
  if (effort < next.effort - 1e-9) {
    for (const id of r.towers.slice().sort(byLearning)) {
      if (effort >= next.effort - 1e-9) break;
      take(id);
    }
  }
  const towers = [...chosen].sort(byLearning);
  return { region, to: next.rank, towers, effort, missing: next.effort, paths: new Map(towers.map((t) => [t, paths.get(t) ?? []] as const)) };
}

/** The whole region (owner 2026-12-25: "learn a whole region" leaves every tower known): every unconquered tower of the region and
 *  its sub-regions (`ModelRegion.towers` holds both) that has questions, foundation first (`learnOrder`; before them the base of a set, when it lies
 *  outside and is not known). No rank: `to` is null. */
export function wholeOf(world: ModelWorld, state: ModelState, region: string, paths: ReadonlyMap<string, readonly string[]> = pathsOf(world)): Training {
  const r = world.regions.get(region);
  if (r === undefined) return { region, to: null, towers: [], effort: 0, missing: 0, paths: new Map() };
  const own = [...new Set(r.towers)].filter((id) => state.towers.get(id)?.conquered !== true).sort(learnOrder(world, region));
  const towers = [...(own.length === 0 ? [] : baseMissing(world, state, region)), ...own].filter((id) => (world.towers.get(id)?.groups.length ?? 0) > 0);
  const effort = towers.reduce((s, t) => s + world.towers.get(t)!.effort, 0);
  return { region, to: null, towers, effort, missing: effort, paths: new Map(towers.map((t) => [t, paths.get(t) ?? []] as const)) };
}

/* -- Situations ---------------------------------------------------------------------------------------------------------------- */

export type Situation =
  | { readonly kind: 'wobble'; readonly region: string; readonly rank: number; readonly computed: number; readonly dropsAt: number }
  | { readonly kind: 'defence'; readonly region: string; readonly towers: readonly string[] }
  | { readonly kind: 'ready'; readonly region: string; readonly towers: readonly string[] }
  | { readonly kind: 'story'; readonly story: string; readonly part?: string };

/** A story the learner could continue (from the layers: `StoryLayer`, with the learner's position). */
export interface StoryOffer {
  readonly story: string;
  /** The next part (segment) to play. */
  readonly part?: string;
  /** Towers it requires before (`required` role): offered only when all are conquered. */
  readonly needs: readonly string[];
  /** Finished stories are never offered. */
  readonly done?: boolean;
}

export interface SituationInput {
  readonly world: ModelWorld;
  readonly state: ModelState;
  /** The region in focus (null: the whole world). Situations are about its parts. */
  readonly at: string | null;
  /** The shown rank of a region (`rankStep`), when the UI has it. */
  readonly rank?: (region: string) => RankView | null;
  readonly stories?: readonly StoryOffer[];
  readonly max?: number;
}

/** The parts of the focus whose situations are offered: its sub-regions, or the focus itself when it has none. */
export function situationScope(world: ModelWorld, at: string | null): string[] {
  const focus = at ?? world.root;
  const r = world.regions.get(focus);
  if (r === undefined) return [];
  return r.children.length > 0 ? r.children.slice() : [focus];
}

/**
 * The towers of a region that WARN now (won, and they will fall when nothing is repeated — `towers.ts` warns). 2026-12-26: a fallen
 * tower is no longer among them: it is not the learner's any more, he wins it back like any other.
 */
export const fadingIn = (world: ModelWorld, state: ModelState, region: string): string[] =>
  (world.regions.get(region)?.towers ?? []).filter((id) => state.towers.get(id)?.warns === true);

export function situationsOf(input: SituationInput): Situation[] {
  const { world, state } = input;
  const scope = situationScope(world, input.at);
  const out: Situation[] = [];
  const best = <T>(items: readonly T[], score: (x: T) => number): T | null => {
    let b: T | null = null, bs = 0;
    for (const x of items) { const s = score(x); if (s > bs) { b = x; bs = s; } }
    return b;
  };
  /* Wobble: the region whose held rank drops soonest. */
  if (input.rank !== undefined) {
    const wob = scope.map((k) => ({ k, v: input.rank!(k) })).filter((x): x is { k: string; v: RankView } => x.v !== null && x.v.wobbling && x.v.dropsAt !== null)
      .sort((a, b) => a.v.dropsAt! - b.v.dropsAt! || scope.indexOf(a.k) - scope.indexOf(b.k));
    const w = wob[0];
    if (w !== undefined) out.push({ kind: 'wobble', region: w.k, rank: w.v.rank, computed: w.v.computed, dropsAt: w.v.dropsAt! });
  }
  const fading = scope.map((k) => ({ k, towers: fadingIn(world, state, k) }));
  const d = best(fading, (x) => x.towers.length);
  if (d !== null) out.push({ kind: 'defence', region: d.k, towers: d.towers });
  const ready = scope.map((k) => ({ k, towers: attackableIn(world, state, k) }));
  const r = best(ready, (x) => x.towers.length);
  if (r !== null) out.push({ kind: 'ready', region: r.k, towers: r.towers });
  const story = (input.stories ?? []).find((s) => s.done !== true && s.needs.every((n) => hasTower(state, n)));
  if (story !== undefined) out.push({ kind: 'story', story: story.story, ...(story.part === undefined ? {} : { part: story.part }) });
  return out.slice(0, Math.max(0, Math.min(3, input.max ?? 3)));
}
