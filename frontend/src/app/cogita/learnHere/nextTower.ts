/**
 * 2026-12-25 — JOINT 9, THE RULE (Common goal, Cogita package 4; DECISIONS.md A3.9): of the given towers, in their order, the first
 * one I have not conquered — by what the map already knows (the world model's `TowerState`, the same as the map's colours and box).
 * When all are conquered: the one that has faded most. Never a list: one next step. Pure — `scripts/app-learn-here-check.mjs`.
 * <code>
 *   given      entry ids (a question of the Library names its towers in `about`); what is no tower of the shown world is left out,
 *              a tower named twice counts once
 *   open       the first that is not conquered now (also one conquered once whose level has fallen since: it is not conquered now)
 *   faded      all conquered: the lowest `guardianTone` (the map's own measure, green → red: the share of its holding time left);
 *              the same tone: the one whose level drops first; still the same: the first in the given order
 *   null       none of them is a tower of this world
 * </code>
 */

import { guardianTone, type TowerState } from '../worldmap/model';

export interface PickedTower {
  readonly id: string;
  /** Conquered now, of `all`. */
  readonly done: number;
  /** How many of the given ids are towers of this world. */
  readonly all: number;
  /** `open`: not conquered yet; `faded`: all conquered, this one has faded most. */
  readonly why: 'open' | 'faded';
}

/** Joint 9 as the app uses it (`learnHereLoad.ts` `nextTowerOf`). */
export interface NextTower extends PickedTower {
  /** The lasting tower address (`towerAddress.ts`), without the way back. */
  readonly address: string;
  readonly title: string;
  readonly base: string;
}

/** How much of it is still held, 0 … 1 (1: nothing expires; a tower with no tone counts as fully held). */
const heldShare = (t: TowerState, now: number): number => guardianTone(t, now) ?? 1;

export function pickTower(given: readonly string[], stateOf: (id: string) => TowerState | undefined, now: number): PickedTower | null {
  const seen = new Set<string>();
  const towers: TowerState[] = [];
  for (const id of given) {
    const st = stateOf(id);
    if (st === undefined || seen.has(st.id)) continue;
    seen.add(st.id);
    towers.push(st);
  }
  if (towers.length === 0) return null;
  const done = towers.filter((t) => t.conquered).length;
  const open = towers.find((t) => !t.conquered);
  if (open !== undefined) return { id: open.id, done, all: towers.length, why: 'open' };
  let best = towers[0]!;
  for (const t of towers.slice(1)) {
    const a = heldShare(t, now), b = heldShare(best, now);
    if (a < b - 1e-9 || (Math.abs(a - b) <= 1e-9 && (t.validUntil ?? Infinity) < (best.validUntil ?? Infinity))) best = t;
  }
  return { id: best.id, done, all: towers.length, why: 'faded' };
}
