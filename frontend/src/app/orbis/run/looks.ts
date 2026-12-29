/**
 * ORBIS — HOW A TOWER LOOKS ON THE MAP NOW, and the sums per region with everything beneath it. A changed tower changes only the sums on
 * its way up; what time alone changes is found when the next date has come.
 */

import { levelNow } from '../core/wins';
import type { RegionId, TowerId, TowerState } from '../core/types';
import type { World } from '../world/world';
import type { RegionLook, TowerLook } from './session';

export const UNTOUCHED: TowerState = { level: 0, repeat: null, warn: null, fall: null };

/**
 * `care` 2 only where something can be lost: the tower stands and all its groups are below 30 percent. A fallen tower and one that was
 * never won are due (1) as soon as a group that has been asked is below 100 percent.
 */
export function lookOf(state: TowerState, now: number): TowerLook {
  const level = levelNow(state, now);
  if (level >= 1 && state.warn !== null && now > state.warn) return { level, care: 2 };
  return { level, care: state.repeat !== null && now > state.repeat ? 1 : 0 };
}

const WON = 1, DUE = 2, WARN = 4, FALLEN = 8;
/** Every tower stands in at most one of due, warn and fallen. */
function codeOf(state: TowerState, now: number): number {
  const { level, care } = lookOf(state, now);
  return (level >= 1 ? WON : 0) | (level === -1 ? FALLEN : care === 2 ? WARN : care === 1 ? DUE : 0);
}

type Sum = { -readonly [K in keyof RegionLook]: RegionLook[K] };
const none = (): Sum => ({ towers: 0, won: 0, due: 0, warn: 0, fallen: 0 });

/** Not more often than this are the dates of all towers looked through. */
const NOT_BEFORE = 5000;

export class Looks {
  private readonly sums = new Map<RegionId | null, Sum>();
  private readonly codes = new Map<TowerId, number>();
  /** The next moment at which time alone changes something. */
  next = Infinity;

  constructor(private readonly world: World, private readonly states: ReadonlyMap<TowerId, TowerState>) {
    this.sums.set(null, none());
    for (const id of world.regions.keys()) this.sums.set(id, none());
    for (const region of world.regions.values()) if (region.towers.length > 0) this.up(region.id, (sum) => { sum.towers += region.towers.length; });
  }

  private up(region: RegionId | null, change: (sum: Sum) => void): void {
    for (let at = region; at !== null; at = this.world.regions.get(at)?.parent ?? null) { const sum = this.sums.get(at); if (sum !== undefined) change(sum); }
    change(this.sums.get(null)!);
  }

  of(region: RegionId | null): RegionLook { return this.sums.get(region) ?? none(); }

  /** After its state changed, or because a date has passed. `true`: it looks different now. */
  tell(tower: TowerId, now: number): boolean {
    const state = this.states.get(tower) ?? UNTOUCHED;
    const code = codeOf(state, now), was = this.codes.get(tower) ?? 0;
    if (state.repeat !== null && state.repeat >= now) this.next = Math.min(this.next, state.repeat);
    if (state.level >= 1 && state.warn !== null && state.warn >= now) this.next = Math.min(this.next, state.warn);
    if (state.level >= 1 && state.fall !== null && state.fall >= now) this.next = Math.min(this.next, state.fall);
    if (code === was) return false;
    if (code === 0) this.codes.delete(tower); else this.codes.set(tower, code);
    const by = (bit: number): number => (code & bit ? 1 : 0) - (was & bit ? 1 : 0);
    const [won, due, warn, fallen] = [by(WON), by(DUE), by(WARN), by(FALLEN)];
    this.up(this.world.towers.get(tower)?.region ?? null, (sum) => { sum.won += won; sum.due += due; sum.warn += warn; sum.fallen += fallen; });
    return true;
  }

  /** `true`: time has changed something. */
  pass(now: number): boolean {
    if (now <= this.next) return false;
    this.next = Infinity;
    let changed = false;
    for (const tower of this.states.keys()) changed = this.tell(tower, now) || changed;
    this.next = Math.max(this.next, now + NOT_BEFORE);
    return changed;
  }
}
