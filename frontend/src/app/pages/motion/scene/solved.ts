/**
 * HOW THE AUTHOR'S SOLUTION IS BUILT (the words: `deeds.ts`). The result is a state like any answer (`WorldShot`): it is run,
 * graded and shown beside the learner's.
 */

import type { Live } from '../liveModel';
import { Program } from '../liveRun';
import type { WorldShot } from '../liveThings';
import { applyDeeds, type SolvedProblem, type SolvedSpec } from './deeds';

export { readSolved, type SolvedProblem, type SolvedSpec } from './deeds';

export interface SolvedState {
  readonly world: WorldShot | null;
  /** Values of the drawing the solution sets. */
  readonly vars: Readonly<Record<string, number>>;
  readonly problems: readonly SolvedProblem[];
  /** The drawing with the solution built in (its actions not yet done). */
  readonly program: Program;
}

/** THE SOLUTION AS A STATE — from the drawing as it begins, with what is fixed for this try. */
export function solvedState(live: Live | null, fixed: Readonly<Record<string, number>>, solved: SolvedSpec): SolvedState {
  const p = new Program(live, { fixed });
  if (p.world === null) return { world: null, vars: {}, problems: [], program: p };
  p.settle();
  const { vars, problems } = applyDeeds(p, solved, false);
  p.settle();
  const shot = p.worldSnapshot();
  return { world: shot === null ? null : solved.act.length === 0 ? shot : { ...shot, acts: solved.act }, vars, problems, program: p };
}
