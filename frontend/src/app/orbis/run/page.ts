/** ORBIS — A TOWER AS ITS PAGE SHOWS IT (order 4.1, 4.6), and the quiet questions of its explanation. */

import { t } from '../../core/i18n';
import { isIndependent } from '../core/covers';
import { towerOf } from '../core/ids';
import { buildTree, type Progress } from '../core/tree';
import type { QuestionId, Tower, TowerId } from '../core/types';
import type { WorldTowerContent } from '../world/world';
import type { Desk } from './desk';
import { SessionTrouble, troubleOf } from './desk';
import type { TowerPage } from './session';

/** Unique in the world: numbers repeat between the layers. */
export const bridgeId = (tower: TowerId, layer: string, n: number): string => `${tower}/${layer}:${n}`;

/**
 * One question for each group that has more than one of its own, the last in the author's order. A group with a single question gets none
 * here: right after the explanation the same question would ask for nothing.
 */
export function practiceOf(tower: WorldTowerContent, silent: readonly string[] = []): QuestionId[] {
  const out: QuestionId[] = [];
  for (const g of tower.groups) {
    if (silent.includes(g.id)) continue;
    const own = tower.questions.filter((q) => q.direct.some((d) => d === g.id) && isIndependent({ direct: q.direct }) && towerOf(q.direct[0]!) === tower.id);
    const free = own.filter((q) => !out.includes(q.id));
    if (own.length > 1 && free.length > 0) out.push(free[free.length - 1]!.id);
  }
  return out;
}

/** `progress`: what counts as done beneath it: in the tree 70 percent shown, else level 1. */
export async function pageOf(desk: Desk, id: TowerId, seen: Readonly<Record<string, number>>, progress: (tower: Tower) => Progress): Promise<TowerPage> {
  desk.tower(id);
  const loaded = await desk.shelf.about(id);
  /* Only now: loading says which groups do not count. */
  const tower = desk.tower(id);
  const content = loaded.content.towers.get(id);
  const trouble = troubleOf(loaded.faults.filter((f) => f.code !== 'part'));
  if (content === undefined) throw trouble ?? new SessionTrouble(t('orbisRun.empty'), false);

  /* As if this tower were a goal not reached yet: then the tree says which way has the least missing, over everything beneath. */
  const open: Progress = { done: false, shown: 0, asked: false };
  const tree = buildTree({ tower: (one) => desk.find(one), towersIn: () => [] }, [{ kind: 'tower', id }], (one) => (one.id === id ? open : progress(one)));
  const way = tree.nodes.get(id)?.entrance;
  const entrance = content.entrances.find((e) => e.id === way) ?? content.entrances[0];
  if (entrance === undefined) throw trouble ?? new SessionTrouble(t('orbisRun.empty'), false);

  const bridges = content.bridges.map((b) => { const bridge = bridgeId(id, b.layer, b.n); return { ...b, id: bridge, seen: seen[bridge] !== undefined, slides: b.slides.map((s) => ({ ...s, layer: b.layer })) }; });
  return {
    tower: id, entrance,
    missing: entrance.needs.filter((n) => desk.levelOf(n) < 1),
    slides: [...entrance.slides.map((s) => ({ ...s, layer: entrance.layer })), ...content.slides],
    groups: content.groups.filter((g) => tower.groups.includes(g.id)).map((g) => ({ ...g, state: desk.standing.groupState(g.id) })),
    bridges: [...bridges.filter((b) => !b.seen), ...bridges.filter((b) => b.seen)],
    practice: practiceOf(content, loaded.content.silent)
  };
}
