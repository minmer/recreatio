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

const WON = 1, DUE = 2, WARN = 4, FALLEN = 8, COUNTS = 16, ALONG = 32;
/** Every tower stands in at most one of due, warn and fallen. */
function codeOf(state: TowerState, now: number): number {
  const { level, care } = lookOf(state, now);
  return (level >= 1 ? WON : 0) | (level === -1 ? FALLEN : care === 2 ? WARN : care === 1 ? DUE : 0);
}

type Sum = { -readonly [K in keyof Omit<RegionLook, 'along'>]: RegionLook[K] } & { along?: { towers: number; won: number } };
const none = (): Sum => ({ towers: 0, won: 0, due: 0, warn: 0, fallen: 0 });

/** Not more often than this are the dates of all towers looked through. */
const NOT_BEFORE = 5000;

/** Only a part of the world is chosen (`core/filters.ts`): how a tower is shown and what it counts for. */
export interface Shown {
  /** Every tower that is there. */
  towers(): Iterable<TowerId>;
  state(tower: TowerId): TowerState;
  /** `along`: nobody chose it, a chosen one needs it. `none`: hidden, or it waits; it is in no sum. */
  role(tower: TowerId): 'counts' | 'along' | 'none';
}

export class Looks {
  private readonly sums = new Map<RegionId | null, Sum>();
  private readonly codes = new Map<TowerId, number>();
  /** The next moment at which time alone changes something. */
  next = Infinity;

  /** `shown`: left out, the whole world. */
  constructor(private readonly world: World, private readonly states: Pick<ReadonlyMap<TowerId, TowerState>, 'get' | 'keys'>, private readonly shown: Shown | null = null) {
    const start = (): Sum => (shown === null ? none() : { ...none(), along: { towers: 0, won: 0 } });
    this.sums.set(null, start());
    for (const id of world.regions.keys()) this.sums.set(id, start());
    if (shown === null) for (const region of world.regions.values()) if (region.towers.length > 0) this.up(region.id, (sum) => { sum.towers += region.towers.length; });
  }

  private up(region: RegionId | null, change: (sum: Sum) => void): void {
    for (let at = region; at !== null; at = this.world.regions.get(at)?.parent ?? null) { const sum = this.sums.get(at); if (sum !== undefined) change(sum); }
    change(this.sums.get(null)!);
  }
  private add(region: RegionId | null, more: Sum): void {
    this.up(region, (sum) => {
      sum.towers += more.towers; sum.won += more.won; sum.due += more.due; sum.warn += more.warn; sum.fallen += more.fallen;
      if (more.along !== undefined) { sum.along!.towers += more.along.towers; sum.along!.won += more.along.won; }
    });
  }

  /** Many at once, as when something else is chosen: the way up is gone once for each region and not for each tower. */
  tellAll(towers: Iterable<TowerId>, now: number): void {
    const by = new Map<RegionId | null, Sum>();
    for (const tower of towers) this.changed(tower, now, by);
    for (const [region, more] of by) this.add(region, more);
  }

  of(region: RegionId | null): RegionLook { return this.sums.get(region) ?? none(); }

  /** After its state changed, or because a date has passed. `true`: it looks different now. */
  tell(tower: TowerId, now: number): boolean {
    const by = new Map<RegionId | null, Sum>();
    if (!this.changed(tower, now, by)) return false;
    for (const [region, more] of by) this.add(region, more);
    return true;
  }
  /** Adds to `into` what is other now for the region it stands in. */
  private changed(tower: TowerId, now: number, into: Map<RegionId | null, Sum>): boolean {
    const { shown } = this;
    const role = shown?.role(tower);
    const state = role === 'none' ? UNTOUCHED : shown?.state(tower) ?? this.states.get(tower) ?? UNTOUCHED;
    const code = codeOf(state, now) | (role === 'counts' ? COUNTS : role === 'along' ? ALONG : 0), was = this.codes.get(tower) ?? 0;
    if (state.repeat !== null && state.repeat >= now) this.next = Math.min(this.next, state.repeat);
    if (state.level >= 1 && state.warn !== null && state.warn >= now) this.next = Math.min(this.next, state.warn);
    if (state.level >= 1 && state.fall !== null && state.fall >= now) this.next = Math.min(this.next, state.fall);
    if (code === was) return false;
    if (code === 0) this.codes.delete(tower); else this.codes.set(tower, code);
    const by = (bit: number): number => (code & bit ? 1 : 0) - (was & bit ? 1 : 0);
    const region = this.world.towers.get(tower)?.region ?? null;
    let sum = into.get(region);
    if (sum === undefined) into.set(region, sum = shown === null ? none() : { ...none(), along: { towers: 0, won: 0 } });
    sum.due += by(DUE); sum.warn += by(WARN); sum.fallen += by(FALLEN);
    if (shown === null) { sum.won += by(WON); return true; }
    const wonOf = (c: number, bit: number): number => (c & bit && c & WON ? 1 : 0);
    sum.towers += by(COUNTS); sum.won += wonOf(code, COUNTS) - wonOf(was, COUNTS);
    sum.along!.towers += by(ALONG); sum.along!.won += wonOf(code, ALONG) - wonOf(was, ALONG);
    return true;
  }

  /** `true`: time has changed something. */
  pass(now: number): boolean {
    if (now <= this.next) return false;
    this.next = Infinity;
    let changed = false;
    for (const tower of this.shown?.towers() ?? this.states.keys()) changed = this.tell(tower, now) || changed;
    this.next = Math.max(this.next, now + NOT_BEFORE);
    return changed;
  }
}
