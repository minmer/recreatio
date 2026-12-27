/**
 * 2026-12-27 (the owner: "the whole loading process should be done during answering. And it's when the world is rendered … in this moment, it
 * is needed") — THE MAP'S DATA BEFORE THE MAP, STEP BY STEP. Mounted at once, the map reads the world, its lines, its layers and its
 * island in ONE block of several seconds on a tablet: nothing answered to a finger until it was over. Here the same functions run one after
 * another with a painted frame between them, into the caches the map takes them from (`mapCore.ts` inputOnce, worldOnce, linesOnce, shownInputOf;
 * `regions/rgIsland.ts` by its hash) — the map then finds them made. Nothing is shown and nothing is kept here; what fails
 * is left to the map, which says it.
 */

import type { Card } from '../cardBasics';
import { afterPaint } from '../early/afterPaint';
import type { CogitaLibrary } from '../store';
import type { ViewDoc } from '../views';
import { scopeOf } from '../worldScope';
import { inputOnce, linesOnce, shownInputOf, worldOnce } from './mapCore';
import { mapDataOf } from './regions/useMapData';
import { placeKindsOf } from './wmExport';
import type { Lines, World, WorldInput } from './wmTypes';

/** The steps, each short enough to wait for; every one uses what the one before it made. */
export function stepsAhead(lib: CogitaLibrary, view: ViewDoc, cards: readonly Card[]): readonly (() => void)[] {
  let input: WorldInput | undefined, world: World | undefined, shown: WorldInput | undefined, at: World | undefined, lines: Lines | undefined;
  return [
    () => { input = inputOnce(lib, cards, placeKindsOf(view)); },
    () => { world = worldOnce(input!); },
    () => { shown = shownInputOf({ input: input!, world: world! }, view.landscape?.only ?? null, scopeOf(lib)?.inside ?? null); at = shown === input ? world : worldOnce(shown); },
    () => { lines = linesOnce(at!, shown!, 'self'); },
    () => { mapDataOf(lib, at!, lines!, cards, false); }
  ];
}

/** Runs the steps with a painted frame before each; then `ready`. Returns the way to stop. */
export function buildAhead(steps: readonly (() => void)[], ready: () => void): () => void {
  let stop: () => void = () => undefined;
  const go = (k: number) => {
    stop = afterPaint(() => {
      const one = steps[k];
      if (one === undefined) { ready(); return; }
      try { one(); } catch { ready(); return; }
      go(k + 1);
    });
  };
  go(0);
  return () => stop();
}
