/**
 * ORBIS — WHAT A REPETITION IS MADE OF, without loading the world (order 4.5, 4.6). Which towers are due is known from the values kept on
 * this device. The regions with the most of them come first, up to a portion; a further repetition brings the next one. Its questions are
 * the ones answered before (their facts are here), and all questions of the first few regions, so that new ones come too.
 */

import { needsEar } from '../content/content';
import { mayAsk, repetition, type Inside, type Sequence } from '../core/choose';
import { dueInTree, treeRepetition, type Tree, type TreeWorld } from '../core/tree';
import type { GroupId, RegionId, TowerId } from '../core/types';
import { askOf, type Asked, type Desk } from './desk';
import { SMALL } from './shelf';
import { partsOf } from '../world/stack';

/** So many towers in one repetition: far more than anybody asks in a sitting, and quick to play through. */
export const PORTION = 150;
/** So many regions are loaded for new questions. */
const REGIONS = 6;

export interface Plan {
  readonly towers: readonly TowerId[];
  readonly asks: Asked[];
  readonly make: (asks: readonly Asked[], asked: { readonly times: ReadonlyMap<string, number>; readonly last?: string }) => Sequence;
}

/** All questions with which these towers can be brought back now; what the learner put off is not asked and not counted. */
async function questionsFor(desk: Desk, towers: readonly TowerId[], inside: Inside): Promise<Asked[]> {
  const found = new Map<string, Asked>();
  const { sieve } = desk.standing;
  for (const [id, f] of desk.standing.askedOn(towers)) if (sieve.scope === null || sieve.scope.asks({ id, direct: f.direct })) found.set(id, sieve.narrow(askOf(id, f)));
  const most = new Map<RegionId, number>();
  for (const t of towers) { const r = desk.shelf.regionOf(t); most.set(r, (most.get(r) ?? 0) + 1); }
  const regions = [...most].sort((a, b) => b[1] - a[1]).map(([r]) => r)
    .filter((r) => partsOf(desk.world, r).reduce((n, { entry }) => n + entry.packs.length, 0) <= SMALL).slice(0, REGIONS);
  const loads = towers.length === 1 ? [desk.shelf.about(towers[0]!)] : regions.map((r) => desk.shelf.region(r));
  /* Without a network the questions answered before have to do. */
  for (const loaded of await Promise.all(loads)) {
    if (desk.later.state?.sound === true) for (const tower of loaded.content.towers.values()) for (const q of tower.questions) if (needsEar(q)) desk.later.has(q.id, true);
    for (const q of await desk.offered(loaded)) found.set(q.id, q);
  }
  const asks = [...found.values()].filter((q) => !desk.later.has(q.id) && mayAsk(q, inside, desk.opens));
  await desk.prepare(asks, towers);
  return asks;
}

/** `null`: nothing is due that has been asked about before. */
export async function repeatPlan(desk: Desk, at: TowerId | RegionId | null, isTower: boolean): Promise<Plan | null> {
  const { standing, world } = desk;
  const regions = at === null || isTower ? null : new Set(desk.regions(at));
  if (isTower) desk.tower(at!);
  const inside: Inside = at === null ? () => true : isTower ? (id) => id === at : (id) => regions!.has(world.towers.get(id)?.region ?? '');
  const now = desk.now();
  const due = new Map<RegionId, { readonly towers: TowerId[]; weight: number }>();
  for (const [id, state] of standing.shown()) {
    if (state.repeat === null || state.repeat >= now || !inside(id) || standing.waiting(id)) continue;
    const region = world.towers.get(id)?.region;
    if (region === undefined) continue;
    let one = due.get(region);
    if (one === undefined) due.set(region, one = { towers: [], weight: 0 });
    one.towers.push(id);
    /* A tower that may be lost counts double. */
    one.weight += state.level >= 1 && state.warn !== null && state.warn < now ? 2 : 1;
  }
  const all = [...due.values()].sort((a, b) => b.weight - a.weight).flatMap((r) => r.towers);
  for (let from = 0; from < all.length; from += PORTION) {
    const towers = all.slice(from, from + PORTION);
    await standing.ensureAll(towers);
    const groups: GroupId[] = towers.flatMap((t) => (standing.shownOf(t) ?? []).filter((g) => standing.knowing.asked(g) !== null && !standing.knowing.secure(g, now)));
    if (groups.length === 0) continue;
    const asks = await questionsFor(desk, towers, inside);
    const make: Plan['make'] = (its, asked) => repetition(groups, its, desk.heightOf, standing.knowing, desk.now(), asked);
    if (make(asks, { times: new Map() }).next() !== null) return { towers, asks, make };
  }
  return null;
}

export async function treePlan(desk: Desk, tree: Tree, world: TreeWorld): Promise<Plan | null> {
  const { standing } = desk;
  const due = dueInTree(tree, world, standing.knowing, desk.now()).slice(0, PORTION);
  if (due.length === 0) return null;
  const asks = await questionsFor(desk, due, (id) => tree.nodes.has(id));
  const make: Plan['make'] = (its, asked) => treeRepetition(due, world, its, desk.heightOf, standing.knowing, desk.now(), asked);
  return make(asks, { times: new Map() }).next() === null ? null : { towers: due, asks, make };
}

