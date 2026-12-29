/**
 * 2026-12-26 — A CUT OR A JOIN THAT IS BEING CARRIED OUT (`run.ts`) goes on when its page is left: what it is doing lies here, beside the page, once
 * per tab. The page (`CutWorld.tsx`) shows it, also when it is opened again in between.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useSyncExternalStore } from 'react';

import type { PlanBase } from './plan';
import type { RunStep } from './run';

export interface Running {
  /** The world in whose settings it was begun. */
  readonly world: string;
  readonly what: 'cut' | 'join';
  readonly state: 'running' | 'done' | 'failed';
  /** `check`: the plan made anew is tried once more. */
  readonly step: RunStep | 'check';
  readonly done: number;
  readonly total: number;
  /** Done: the worlds there are now. */
  readonly worlds: readonly PlanBase[];
  readonly error?: unknown;
}

let now: Running | null = null;
const listeners = new Set<() => void>();
const say = (next: Running | null): void => { now = next; for (const l of listeners) l(); };
const listen = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const useRunning = (world: string): Running | null => { const r = useSyncExternalStore(listen, () => now); return r?.world === world ? r : null; };
/** Read and done with (nothing that still runs). */
export const seenRunning = (): void => { if (now?.state !== 'running') say(null); };

/** `todo` comes back with the worlds there are now. One at a time; a second one is not begun. */
export async function carry(world: string, what: Running['what'], todo: (step: (s: Running['step'], done: number, total: number) => void) => Promise<readonly PlanBase[]>): Promise<void> {
  if (now?.state === 'running') return;
  const begun: Running = { world, what, state: 'running', step: 'check', done: 0, total: 0, worlds: [] };
  say(begun);
  try {
    const worlds = await todo((step, done, total) => say({ ...begun, step, done, total }));
    say({ ...begun, state: 'done', worlds });
  } catch (error) { say({ ...(now ?? begun), state: 'failed', error }); }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  say(null);
});
