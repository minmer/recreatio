/**
 * 2026-12-26 — WHAT IS WRITTEN DOWN OF A CUT (documentation/COGITA-WORLDS.md, 4d): the `importlog` entry in the old base. Small, because the
 * card in the settings reads it (`CutSetting.tsx`) without the plan and everything that carries it out (`run.ts`).
 */

import { isObject } from '../../../core/jsonKit';
import type { CogitaLibrary } from '../../store';
import type { CutChoice, NewIds, PlanBase } from './plan';

export type StoredState = 'planned' | 'moved' | 'done';

/** What the record in the old base says. */
export interface CutRecord {
  readonly id: string;
  readonly what: 'cut' | 'join';
  readonly state: StoredState;
  readonly at: string;
  readonly newIds: NewIds;
  /** When the youngest entry was written that the plan knew (the clock of the service): whatever is younger came in between (`late.ts`). */
  readonly seen?: string;
  /** Cutting: what was chosen, the old and the new world, the common base. */
  readonly choice?: CutChoice;
  readonly here?: PlanBase;
  readonly there?: PlanBase;
  readonly common?: PlanBase;
  /** Joining: the one that holds everything, and the other. */
  readonly into?: PlanBase;
  readonly gone?: PlanBase;
}

const base = (v: unknown): PlanBase | undefined => (isObject(v) && typeof v.id === 'string' ? { id: v.id, name: typeof v.name === 'string' ? v.name : '' } : undefined);
/** The cuts and joins this base has a record of, the youngest last. */
export function recordsOf(lib: Pick<CogitaLibrary, 'store'>): CutRecord[] {
  return lib.store.all().filter((e) => e.kind === 'importlog' && (e.data.what === 'cut' || e.data.what === 'join') && isObject(e.data.newIds)).map((e): CutRecord => {
    const { what, state, at, newIds, seen, choice, here, there, common, into, gone } = e.data;
    const some = { here: base(here), there: base(there), common: base(common), into: base(into), gone: base(gone) };
    return {
      id: e.id, what: what as CutRecord['what'], state: state === 'moved' || state === 'done' ? state : 'planned', at: typeof at === 'string' ? at : '', newIds: newIds as unknown as NewIds,
      ...(typeof seen === 'string' ? { seen } : {}), ...(isObject(choice) ? { choice: choice as unknown as CutChoice } : {}), ...Object.fromEntries(Object.entries(some).filter(([, v]) => v !== undefined))
    };
  }).sort((a, b) => (a.at < b.at ? -1 : 1));
}
/** One that was begun and is not at its end (of two, the older one first). */
export const unfinished = (lib: Pick<CogitaLibrary, 'store'>): CutRecord | null => recordsOf(lib).find((r) => r.state !== 'done') ?? null;
