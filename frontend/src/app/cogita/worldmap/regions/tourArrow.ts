/**
 * 2026-12-22 (owner's order, part A) — THE MAP TOUR NEVER OPENS BY ITSELF. It always stands in the house (the Start panel), for
 * everybody. Only a NEW person gets a hint: at the first opening an arrow points to the house ("Here is the guide to the map").
 *
 * <code>
 *   new        nothing of this person in this world: no answer, run, position or value (points are values) — in the account, under
 *              the link or on the device (the copies on the device are part of the learner's progress) — and the device never saw
 *              the tour of this world (`tourSeen`, the old mark)
 *   gone       the first touch of the house, or the first thing begun: kept per world on the device (`cg-wm-arrow:<scope>`, with a
 *              cookie, like the tour's mark) and it never comes back
 *   quiet      while a class is led or followed, a path of a lesson runs, something else has the map, or it is still loading
 * </code>
 * Pure; `app-wm-tour-arrow-check` runs it.
 */

import { PICTURE_FLOW } from '../../worlds/types';
import { tourSeenStore } from './tourSeen';

/** What the arrow needs to know of the learner's progress (`learn.ts` `Progress`). */
export interface LeftBehind {
  readonly answers: { readonly size: number };
  /** 2026-12-26 — the picture of the towers (`~picture`, worked out in the quiet) is nothing this person left here. */
  readonly positions: { readonly size: number; has?(flow: string): boolean };
  readonly runs: { readonly size: number };
  readonly values: Readonly<Record<string, number>>;
}

/** Has this person left anything in this world? `undefined`: the progress is not there yet — then nothing is said (no arrow). */
export function leftSomething(progress: LeftBehind | undefined): boolean | null {
  if (progress === undefined) return null;
  return progress.answers.size > 0 || progress.positions.size > (progress.positions.has?.(PICTURE_FLOW) === true ? 1 : 0) || progress.runs.size > 0 || Object.keys(progress.values).length > 0;
}

export interface ArrowFacts {
  /** `null`: nobody is signed in and no link holds a learner — only the device speaks. */
  readonly left: boolean | null;
  /** A learner exists (an account or a link) whose progress is still loading. */
  readonly loading: boolean;
  readonly hasLearner: boolean;
  /** The device saw the tour of this world before (the old mark), or the arrow went already. */
  readonly tourSeen: boolean;
  readonly arrowGone: boolean;
  /** A class is led or followed, a lesson path runs, something is running, the map is picked from, or it is not drawn yet. */
  readonly busy: boolean;
}

/** Does the arrow to the house stand now? */
export function arrowWanted(f: ArrowFacts): boolean {
  if (f.busy || f.tourSeen || f.arrowGone) return false;
  if (f.hasLearner) return !f.loading && f.left === false;
  return true;
}

/** The memory that the arrow went: per world on the device (storage + cookie + this page), like the tour's mark. */
export const ARROW_GONE_PREFIX = 'cg-wm-arrow:';
const browser = tourSeenStore(
  () => (typeof localStorage === 'undefined' ? null : localStorage),
  () => (typeof document === 'undefined' ? null : { get: () => document.cookie, set: (c: string) => { document.cookie = c; } }),
  ARROW_GONE_PREFIX
);
export const arrowGone = (scope: string): boolean => browser.seen(scope);
export const keepArrowGone = (scope: string): void => browser.keep(scope);
