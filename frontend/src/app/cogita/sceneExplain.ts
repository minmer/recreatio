/**
 * 2026-12-18 (Part C4.8) — THE SCENE IN THE EXPLANATION after an answer. Pure (the picture is `SceneExplain.tsx`).
 * The same scene as in the question: the solution state replays; when the learner built, connected, ordered or labelled
 * something, their version stands beside the correct one and what differs is highlighted (`marks`):
 * <code>
 *   point, error   the part the learner tapped (mine) and the right part (solution)
 *   label          the parts whose card is wrong (both sides)
 *   order          the elements that stand in another place than in the right order (both sides)
 *   connect, build `diffShots(mine, solution)`: connections only on one side, other values, another card or word (both sides)
 * </code>
 * Side by side only where there is something to compare: a wrong answer, or a correct answer that differs from the author's
 * (an alternative circuit). A correct answer equal to the solution shows the solution once.
 */

import type { Drawing } from '../pages/motion/drawing';
import { Program } from '../pages/motion/liveRun';
import type { WorldShot } from '../pages/motion/liveThings';
import { diffShots } from '../pages/motion/scene/task';
import { readTextState, sameReading } from '../pages/motion/text/textRun';
import type { InteractiveSpec } from './interactive';
import { answerWorld, checkInteractive } from './interactive';
import { applySceneGiven, gradeBuild, gradeSceneTask, readSceneGiven, runsScene, solutionGiven, type SceneGiven } from './sceneTask';

export interface ExplainSide {
  readonly world: WorldShot | null;
  /** Values of the drawing on this side (`null`: as in the question). */
  readonly vars: Readonly<Record<string, number>> | null;
  readonly scene: SceneGiven;
  /** Ids to highlight (`LiveDrawing` `marks`). */
  readonly marks: readonly string[];
}

export interface SceneExplanation {
  readonly correct: boolean;
  /** The learner's version (always). */
  readonly mine: ExplainSide;
  /** The author's solution — `null`: it cannot be built (a goal only). */
  readonly right: ExplainSide | null;
  /** Two pictures (mine | right) — else one. */
  readonly sideBySide: boolean;
  /** The ids that differ (both sides marked with them). */
  readonly differences: readonly string[];
  /** 2026-12-21 — a text lab: the two readings lie over the same words (one possible reading beside one's own, never a key). */
  readonly text: boolean;
}

export function explainScene(spec: InteractiveSpec, given: unknown, drawing: Drawing): SceneExplanation | null {
  const task = spec.sceneTask;
  if (task === undefined) return null;
  const mineWorld = answerWorld(given);
  const mineScene = readSceneGiven(given);
  const values = (typeof given === 'object' && given !== null && typeof (given as { vars?: unknown }).vars === 'object'
    ? { ...((given as { vars: Record<string, number> }).vars), ...spec.fixed } : { ...spec.fixed }) as Record<string, number>;
  const learner = new Program(drawing.live, { fixed: values, replay: mineWorld });
  applySceneGiven(learner, mineScene);
  const grade = runsScene(task) && task.kind === 'build' ? gradeBuild(task, drawing.live, values, mineWorld, mineScene).grade : gradeSceneTask(task, learner, new Program(drawing.live, { fixed: spec.fixed }), mineScene);
  /* Right or wrong is the question's own grading (state + the goal through the kernel); `grade` says what to mark. */
  const correct = checkInteractive(spec, given).correct;
  const sol = solutionGiven(task, drawing.live, spec.fixed);
  /* What the learner's built state is, as a shot: their snapshot (it keeps ends, values and order). */
  const mineShot = learner.worldSnapshot();
  let differences: string[] = [];
  let mineMarks: readonly string[] = grade.wrong;
  let rightMarks: readonly string[] = grade.wrong;
  if (task.kind === 'point' || task.kind === 'error') {
    mineMarks = mineScene.tapped === null ? [] : [mineScene.tapped];
    rightMarks = task.answer;
    differences = correct ? [] : [...new Set([...mineMarks, ...rightMarks])];
  } else if ((task.kind === 'connect' || task.kind === 'build') && mineShot !== null && sol?.world != null) {
    differences = [...new Set([...diffShots(mineShot, sol.world), ...(correct ? [] : grade.wrong)])];
    mineMarks = differences;
    rightMarks = differences;
  } else {
    differences = [...grade.wrong];
  }
  const mineText = readTextState(mineShot?.text);
  const rightText = readTextState(sol?.world?.text);
  const readings = mineText !== null && rightText !== null && !sameReading(mineText, rightText);
  const sideBySide = sol !== null && (!correct || readings || ((task.kind === 'connect' || task.kind === 'build') && differences.length > 0));
  return {
    correct,
    mine: { world: mineWorld, scene: mineScene, vars: values, marks: mineMarks },
    right: sol === null ? null : { world: sol.world, scene: sol.scene, vars: { ...spec.fixed, ...(sol.vars ?? {}) }, marks: rightMarks },
    sideBySide,
    differences,
    text: learner.text !== null
  };
}
