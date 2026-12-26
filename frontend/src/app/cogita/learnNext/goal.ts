/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D2) — WHAT A LEARNER HAS CHOSEN FOR THEMSELVES in a base: a region, a tower or a story. Kept as
 * one of the learner's places (`FlowPosition`, sealed like every place, on every device): `flow: 'goal:<base>'`, `step: '<kind>:<id>'`, an
 * empty step: no goal. What it does to the next step stands in `worldmap/model/nextStepInput.ts`. It is not a story: every list of stories
 * asks for places by the stories it knows, so `goal:` appears in none. Check: `scripts/app-next-everywhere-check.mjs`.
 */

import type { FlowPosition } from '../learn';
import type { Goal } from '../worldmap/model/nextStepInput';

export type { Goal, GoalKind } from '../worldmap/model/nextStepInput';

export const GOAL_POSITION = (libraryId: string): string => `goal:${libraryId.toLowerCase()}`;

export function goalOf(libraryId: string, positions: ReadonlyMap<string, Pick<FlowPosition, 'step'>> | undefined): Goal | null {
  const step = positions?.get(GOAL_POSITION(libraryId))?.step ?? '';
  const cut = step.indexOf(':');
  const kind = step.slice(0, Math.max(0, cut));
  const id = step.slice(cut + 1);
  return id !== '' && (kind === 'region' || kind === 'tower' || kind === 'story') ? { kind, id } : null;
}

export const sameGoal = (a: Goal | null, b: Goal | null): boolean => a === b || (a !== null && b !== null && a.kind === b.kind && a.id === b.id);

/** Set the goal, or take it away (null). */
export function keepGoal(learner: { keepPosition(p: FlowPosition): Promise<void> }, libraryId: string, goal: Goal | null): Promise<void> {
  return learner.keepPosition({ flow: GOAL_POSITION(libraryId), step: goal === null ? '' : `${goal.kind}:${goal.id}`, visited: [], at: Date.now() });
}
