/**
 * 2027-01-01 — HOW FAR A SAVE INTO ORBIS IS (`orbis/store/save.ts` `SaveStep`), made fit to be read: not more than four times a second, and with
 * the time that is left. The time is an estimate from what the last half minute brought; before there is enough to go by, none is said.
 */

import type { SaveStep, SayStep } from '../orbis/store/save';

/** `start`: reading the world again, or making the new one. `left`: seconds. */
export type Progress = { readonly step: 'start' | 'index' | 'tidy' } | { readonly step: 'files'; readonly done: number; readonly total: number; readonly left?: number };

const EVERY = 250, LOOK_BACK = 30_000, ENOUGH = 5_000;

export function untilSaved(show: (at: Progress) => void, clock: () => number = () => performance.now()): SayStep {
  let shown = -Infinity;
  const seen: { readonly at: number; readonly done: number }[] = [];
  return (at: SaveStep) => {
    if (at.step !== 'files') { show(at); return; }
    const now = clock();
    if (at.done > 0 && at.done < at.total && now - shown < EVERY) return;
    shown = now;
    seen.push({ at: now, done: at.done });
    while (seen.length > 2 && now - seen[1]!.at > LOOK_BACK) seen.shift();
    const first = seen[0]!, time = now - first.at, came = at.done - first.done;
    show({ ...at, ...(time < ENOUGH || came <= 0 || at.done >= at.total ? {} : { left: ((at.total - at.done) * time) / came / 1000 }) });
  };
}

/** Seconds as something one says: whole minutes, or "less than a minute". */
export const howLong = (seconds: number): { readonly unit: 'soon' | 'minutes'; readonly count: number } =>
  (seconds < 60 ? { unit: 'soon', count: 1 } : { unit: 'minutes', count: Math.round(seconds / 60) });
