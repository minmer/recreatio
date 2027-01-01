/** ORBIS STORE — WHAT A VISIT LEFT IN THIS TAB, and taking it along once somebody has said that it was them (`ui/VisitQuestion.tsx`, DECISIONS D92). */

import type { Holder } from '../../cogita/learn';
import { endVisit } from '../../core/visit';
import { adoptHere, learnedHere } from './learner';
import { adoptDocs, goalsHere } from './learnerDoc';
import { VISIT } from './place';

/** How many answers, in how many worlds (a win comes with its answers and is not counted beside them); `goals`: goals were chosen. The place on the map alone is nothing to ask about. */
export async function visitLeft(): Promise<{ readonly answers: number; readonly worlds: number; readonly goals: boolean }> {
  const here = (await learnedHere(VISIT)).filter((one) => one.answers + one.wins + one.carried > 0);
  return { answers: here.reduce((n, one) => n + one.answers + one.carried, 0), worlds: here.length, goals: await goalsHere(VISIT) };
}

/** TAKE IT ALONG. The tab is emptied only when all of it lies sealed for this learner; `false`: it is still here. */
export async function takeVisit(holder: Exclude<Holder, { kind: 'local' }>): Promise<boolean> {
  if (holder.kind === 'seat') await holder.made?.();
  await adoptHere(holder, VISIT);
  if ((await learnedHere(VISIT)).length > 0) return false;
  await adoptDocs(holder, VISIT);
  endVisit();
  return true;
}
