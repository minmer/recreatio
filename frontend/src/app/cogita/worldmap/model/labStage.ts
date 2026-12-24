/**
 * 2026-12-22 (workbench order C.8, ledger L3–L5, L7) — THE STAGE OF A LABORATORY ON THE MAP: a ruin that the learner rebuilds in ten
 * stages. Pure: no React, no store, no texts, no look. The logic gives ONE NUMBER (0–10); how a stage looks is the drawing's business
 * (`map3d/gl/models/ruin.ts` in 3D, `labMark.ts` on the flat map) and can be exchanged without touching anything here.
 * <code>
 *   labStageOf     the share of the finished tasks by their `weight`, in tenths, rounded down; the first finished task gives at least
 *                  stage 1, stage 10 only when everything is done; never below what was already kept (it never decays — also when
 *                  knowledge fades and when a worksheet later gets more tasks)
 *   buildSteps     the stages to build one after the other when several are new (3 → 6: 4, 5, 6)
 *   kept           the highest stage reached, a learner value `~labstage.<laboratory>` (numbers only, like `~rank.`): written only
 *                  when it rises (`labStageWrite`), read back after a reload or on another device
 *   labStagesFor   the whole map from the learner: the laboratories (worksheets) with their tasks, the positions `worksheet:<id>`
 *                  (finished tasks: `visited` and the `ws:d|<task>` lines, as `workspaceState.readWorkspaceState`; `done`: everything)
 *                  and the learner values → the stage of every laboratory and the values to store
 * </code>
 * Every laboratory, in every subject, small or large, follows the same rule: the same share gives the same stage.
 */

import type { FlowPosition } from '../../learn';

/** The highest stage: finished. */
export const LAB_STAGES = 10;

/** The learner value that keeps the highest stage a laboratory reached. */
export const LAB_STAGE_PREFIX = '~labstage.';
export const LAB_STAGE_KEY = (lab: string): string => `${LAB_STAGE_PREFIX}${lab}`;

/** One task of a laboratory: its weight (default 1, never below 0) and whether it is finished. */
export interface LabTaskIn {
  readonly weight?: number;
  readonly done: boolean;
}

/** A stage 0–10 from anything (a kept value may be anything a store returns). */
export const clampStage = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(LAB_STAGES, Math.floor(v))) : 0);

const weightOf = (t: LabTaskIn): number => (typeof t.weight === 'number' && Number.isFinite(t.weight) ? Math.max(0, t.weight) : 1);

/**
 * The stage the tasks give NOW, without what was kept: 0 when nothing is finished, 10 only when everything is, else the finished share
 * by weight in tenths rounded down — at least 1 (the first finished task, even one of weight 0) and at most 9.
 * `allDone`: the worksheet itself says everything solvable is done (`FlowPosition.done`).
 */
export function shareStage(tasks: readonly LabTaskIn[], allDone = false): number {
  const done = tasks.filter((t) => t.done);
  if (allDone || (tasks.length > 0 && done.length === tasks.length)) return LAB_STAGES;
  if (done.length === 0) return 0;
  const total = tasks.reduce((s, t) => s + weightOf(t), 0);
  const got = done.reduce((s, t) => s + weightOf(t), 0);
  /* Every weight 0: each task counts the same. The tiny epsilon keeps 0.3 × 10 at 3 (floating point gives 2.9999…). */
  const share = total > 0 ? got / total : done.length / tasks.length;
  return Math.max(1, Math.min(LAB_STAGES - 1, Math.floor(share * LAB_STAGES + 1e-9)));
}

/** THE STAGE: what the tasks give now, never below `kept` (what has been built stays built). */
export function labStageOf(tasks: readonly LabTaskIn[], kept = 0, allDone = false): number {
  return Math.max(shareStage(tasks, allDone), clampStage(kept));
}

/** The stages to build one after the other, from the one standing to the new one (nothing when it did not rise). */
export function buildSteps(from: number, to: number): readonly number[] {
  const a = clampStage(from), b = clampStage(to);
  const out: number[] = [];
  for (let s = a + 1; s <= b; s += 1) out.push(s);
  return out;
}

/** The kept stage of a laboratory in the learner values (0 when none). */
export const keptStage = (values: Readonly<Record<string, number>> | undefined, lab: string): number => clampStage(values?.[LAB_STAGE_KEY(lab)]);

/** The learner values to store: only the stages that rose above what is kept (never a lower one). */
export function labStageWrite(values: Readonly<Record<string, number>> | undefined, stages: ReadonlyMap<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [lab, stage] of stages) {
    const s = clampStage(stage);
    if (s > keptStage(values, lab)) out[LAB_STAGE_KEY(lab)] = s;
  }
  return out;
}

/** The finished tasks of a worksheet position: `visited` and the `ws:d|<task>` lines (the same as `readWorkspaceState(…).done`). */
export function finishedTasks(position: FlowPosition | undefined): ReadonlySet<string> {
  const done = new Set(position?.visited ?? []);
  for (const line of position?.chapters ?? []) if (line.startsWith('ws:d|')) done.add(line.slice(5));
  return done;
}

/** A laboratory as the map knows it: its id (the worksheet's) and its tasks with their weights. */
export interface LabTasks {
  readonly id: string;
  readonly tasks: readonly { readonly id: string; readonly weight?: number }[];
}

export interface LabStagesIn {
  readonly labs: readonly LabTasks[];
  /** The learner's position of a flow (`progress.positions.get(key)` — the key `worksheet:<id>`). */
  readonly position: (key: string) => FlowPosition | undefined;
  /** The learner values (`progress.values`). */
  readonly values: Readonly<Record<string, number>> | undefined;
}

export interface LabStages {
  /** Laboratory id → its stage 0–10 (already the kept highest). */
  readonly stages: ReadonlyMap<string, number>;
  /** What to store (`learner.keepModelValues(write)`); empty when nothing rose. */
  readonly write: Readonly<Record<string, number>>;
}

/**
 * THE MAP'S STAGES FROM THE LEARNER — what the map passes as `labStages` (MapView → MapStage) and stores with the learner. A
 * laboratory the learner never touched stands at its kept stage (0 when none).
 */
export function labStagesFor(i: LabStagesIn): LabStages {
  const stages = new Map<string, number>();
  for (const lab of i.labs) {
    const pos = i.position(`worksheet:${lab.id}`);
    const done = finishedTasks(pos);
    stages.set(lab.id, labStageOf(lab.tasks.map((t) => ({ weight: t.weight ?? 1, done: done.has(t.id) })), keptStage(i.values, lab.id), pos?.done === true));
  }
  return { stages, write: labStageWrite(i.values, stages) };
}

/** The flat map's three states: ruin (0), being built (1–9), finished (10). */
export type LabLook = 'ruin' | 'building' | 'finished';
export const labLookOf = (stage: number): LabLook => { const s = clampStage(stage); return s === 0 ? 'ruin' : s >= LAB_STAGES ? 'finished' : 'building'; };

/**
 * 2026-12-24 (MAP-USE-ORDER §8.2) — A FINISHED LABORATORY BECOMES A FREE WORKSHOP: at the highest stage it opens the same workbench with
 * its objects and tools, without tasks and without recording evidence (`WorksheetRun` `workshop`); the solved tasks can still be looked
 * at. The one rule, in one place, so that it can be changed later (e.g. a workshop from a lower stage on).
 */
export const isWorkshop = (stage: number): boolean => clampStage(stage) >= LAB_STAGES;
