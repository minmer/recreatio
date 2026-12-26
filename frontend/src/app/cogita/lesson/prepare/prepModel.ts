/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F7) — WHAT A TEACHER CHOOSES BEFOREHAND, pure: for whom, which stories in which order, where
 * each begins, which steps are left out, what the pupils' devices show, who sees the votes. It is stored as the `config` of a lesson
 * (`../lessonApi.ts` `savePlan`: a paused session without a code) and started as it is (`work.ts`).
 */

import { stable } from '../../cardBasics';
import type { PupilsShow } from '../../follow/followModel';
import type { SavedPlan } from '../lessonApi';
import { isFlowPart, type LessonFlowPart, type LessonPart, type ShowVotes, type Thresholds } from '../lessonTally';
import type { PreparedLesson } from '../startClassLesson';
import type { Together } from '../together';

export interface Prep {
  readonly title: string;
  /** The area of the class, or of the base (a lesson with a code); '' — not chosen yet. */
  readonly areaId: string;
  readonly parts: readonly LessonPart[];
  /** '<flow>:<step>' (`skipKey`). */
  readonly skipped: readonly string[];
  readonly showVotes: ShowVotes;
  readonly thresholds?: Thresholds;
  readonly together?: Together;
  readonly pupils?: PupilsShow;
}

export const newPrep = (title: string, part: LessonFlowPart | null, areaId: string): Prep => ({ title, areaId, parts: part === null ? [] : [part], skipped: [], showVotes: 'after' });

/** A saved preparation, to go on with. */
export const prepOf = (plan: Pick<SavedPlan, 'areaId' | 'config'>): Prep => ({
  title: plan.config.title, areaId: plan.areaId, parts: plan.config.parts, skipped: plan.config.skipped ?? [], showVotes: plan.config.showVotes, thresholds: plan.config.thresholds,
  ...(plan.config.together === undefined ? {} : { together: plan.config.together }),
  ...(plan.config.pupils === undefined ? {} : { pupils: plan.config.pupils })
});

/** What `savePlan`, `createLesson` and `startClassLesson` take. */
export const lessonOf = (prep: Prep): PreparedLesson => ({
  title: prep.title.trim(), parts: prep.parts, showVotes: prep.showVotes, skipped: prep.skipped,
  ...(prep.thresholds === undefined ? {} : { thresholds: prep.thresholds }),
  ...(prep.together === undefined ? {} : { together: prep.together }),
  ...(prep.pupils === undefined ? {} : { pupils: prep.pupils })
});

/** Is it the same preparation (nothing to save)? */
export const samePrep = (a: Prep, b: Prep): boolean => a.areaId.toLowerCase() === b.areaId.toLowerCase() && stable(lessonOf(a)) === stable(lessonOf(b));

/** Steps left out of a story that is no longer in the lesson are forgotten. */
const tidy = (prep: Prep): Prep => {
  const flows = new Set(prep.parts.flatMap((p) => (isFlowPart(p) ? [p.flow] : [])));
  return { ...prep, skipped: prep.skipped.filter((k) => flows.has(k.slice(0, k.indexOf(':')))) };
};

export const addPart = (prep: Prep, part: LessonPart): Prep => ({ ...prep, parts: [...prep.parts, part] });
export const dropPart = (prep: Prep, at: number): Prep => tidy({ ...prep, parts: prep.parts.filter((_p, i) => i !== at) });
export function movePart(prep: Prep, at: number, by: -1 | 1): Prep {
  const to = at + by;
  if (to < 0 || to >= prep.parts.length) return prep;
  const parts = [...prep.parts];
  [parts[at], parts[to]] = [parts[to]!, parts[at]!];
  return { ...prep, parts };
}

export const leaveOut = (prep: Prep, key: string, out: boolean): Prep => {
  const others = prep.skipped.filter((k) => k !== key);
  return { ...prep, skipped: out ? [...others, key] : others };
};

/** What the pupils' devices show between questions; `null`: by itself — "Look to the front" when a big screen is there (`../../follow/followModel.ts`). */
export function showPupils(prep: Prep, show: PupilsShow | null): Prep {
  const { pupils: _was, ...rest } = prep;
  return show === null ? rest : { ...rest, pupils: show };
}

/** The story `flow` begins with this step (`null`: at its beginning). */
export const beginWith = (prep: Prep, flow: string, step: string | null): Prep => ({
  ...prep,
  parts: prep.parts.map((p) => {
    if (!isFlowPart(p) || p.flow !== flow) return p;
    const { start: _was, ...rest } = p;
    return step === null ? rest : { ...rest, start: { step } };
  })
});

/** Where the story `flow` begins, when it is not its beginning. */
export const beginsAt = (prep: Pick<Prep, 'parts'>, flow: string): string | null => prep.parts.find((p): p is LessonFlowPart => isFlowPart(p) && p.flow === flow)?.start?.step ?? null;

/** The word for the address of a preparation: its first story. */
export const addressOf = (parts: readonly LessonPart[]): string => {
  const first = parts.find(isFlowPart);
  return first === undefined ? 'lekcja' : first.episode ?? first.flow;
};
