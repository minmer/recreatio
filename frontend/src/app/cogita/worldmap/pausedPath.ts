/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D3; owner: "the paths between towers should have the possibility to return to the moment
 * where something was paused") — A PATH LEFT IN THE MIDDLE, in one place: the button of the path on the map asks it, and the next step.
 * Pure. Check: `scripts/app-next-everywhere-check.mjs`.
 * <code>
 *   pathPausedAt    the kept place of the path's story lies in this section, past its first step, and the section is not travelled yet
 *   lastPausedPath  of all paused paths whose tower is not won: the one whose place was kept last
 * </code>
 */

import { positionFor, type FlowPosition } from '../learn';
import { outerStep } from './wmLines';
import { travelledIn } from './wmState';
import type { Lines, Section } from './wmTypes';

export function pathPausedAt(section: Pick<Section, 'start' | 'steps'>, step: string | undefined, travelled: boolean): boolean {
  if (travelled || step === undefined || step === '') return false;
  const first = section.start?.step ?? section.steps[0];
  return first !== undefined && step !== outerStep(first) && section.steps.some((x) => outerStep(x) === step);
}

export function lastPausedPath(i: {
  readonly lines: Lines;
  readonly flows: readonly { readonly id: string; readonly ref?: string }[];
  readonly positions: ReadonlyMap<string, FlowPosition> | undefined;
  readonly won: (tower: string) => boolean;
}): string | null {
  const { lines, positions } = i;
  if (positions === undefined || positions.size === 0) return null;
  const refs = new Map(i.flows.map((f) => [f.id, f] as const));
  const places = new Map<string, FlowPosition | undefined>();
  const placeOf = (flow: string): FlowPosition | undefined => {
    if (!places.has(flow)) places.set(flow, positionFor(positions, refs.get(flow) ?? { id: flow }));
    return places.get(flow);
  };
  let travelled: ReadonlyMap<string, boolean> | null = null;
  let best: string | null = null;
  let at = -Infinity;
  for (const s of lines.sections.values()) {
    const place = placeOf(s.line);
    if (place === undefined || place.at <= at || !pathPausedAt(s, place.step, false) || i.won(s.to)) continue;
    travelled ??= travelledIn(lines, (flow) => { const p = placeOf(flow); return p === undefined ? undefined : { visited: new Set(p.visited), done: p.done === true }; });
    if (travelled.get(s.id) === true) continue;
    best = s.id;
    at = place.at;
  }
  return best;
}
