/**
 * 2026-12-25 — JOINT 9 FOR A PAGE OUTSIDE COGITA (Cogita package 4; DECISIONS.md A3.9), loaded only when „Ucz się" is asked for
 * (`LearnHere.tsx` imports it dynamically): Cogita's world and its model stay out of the Library's chunk until then.
 * <code>
 *   nextTowerOf(baseId, entryIds, me)   the base opened read only, its questions, my learner (`learnHereOpen.ts`), then the rule
 *                                       (`towerStates.ts` nextTowerIn → `nextTower.ts` pickTower) — computed, not stored
 *   learnHereFor(me, entryIds)          the bases of the entries in their order; the first one with a next tower
 * </code>
 * What it costs the first time (later: only what changed since): the list of readable bases (once per tab), the base's store (the
 * copy of this device, then the changes since, opened in the browser), its sources, its questions (kept per store state), the learner
 * (the copy of this device, then what came since), then the world and its model without drawing (≈ the map's build without the island).
 */

import type { Me } from '../../core/me';
import { basesOf, cardsOf, learnerOf, openBase } from './learnHereOpen';
import type { NextTower } from './nextTower';
import { nextTowerIn } from './towerStates';

export async function nextTowerOf(baseId: string, entryIds: readonly string[], me: Me): Promise<NextTower | null> {
  const lib = await openBase(me, baseId);
  if (lib === null) return null;
  const [cards, learner] = await Promise.all([cardsOf(lib), learnerOf(me, baseId)]);
  return nextTowerIn(lib, cards, learner, entryIds, Date.now());
}

export async function learnHereFor(me: Me, entryIds: readonly string[]): Promise<NextTower | null> {
  if (entryIds.length === 0) return null;
  for (const base of await basesOf(entryIds)) {
    const found = await nextTowerOf(base, entryIds, me).catch(() => null);
    if (found !== null) return found;
  }
  return null;
}
