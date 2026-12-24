/**
 * 2026-12-24 (SCREEN-ORDER §10.5) — THE WORDS OF A TASK ON THE BENCH, with the checked values put in (pure; drawn by `TaskTexts.tsx`):
 *
 * <code>
 *   taskText(p, whole, state)   the task's words as one line (its text, else its title, else its first question's prompt), every
 *                               `{{finding:<id>}}` replaced by the checked value (none yet: „…"), as the run views do (`withFindings`)
 *   taskTextItems(p, done)      the text items of the task's `content` shown with its question: what explains, and its conclusion once done
 * </code>
 */

import type { ContentItem } from '../../workspace/workspace';
import type { WorkspacePlan, WsTaskPlan } from '../../workspace/workspacePlan';
import { withFindings, type WorkspaceState } from '../../workspace/workspaceState';
import { plainLine, taskWords } from './benchSheet';

export type TaskTextItem = Extract<ContentItem, { kind: 'text' }>;

/** The task's words as one line, with the checked values put in (`{{finding:…}}` never shows as code). */
export function taskText(p: WsTaskPlan, whole: WorkspacePlan, state: WorkspaceState): string {
  return plainLine(withFindings(taskWords(p), whole, state, '…'));
}

/** The text items of a task the bench shows with its question: what explains, and (`done`) its conclusion. */
export function taskTextItems(p: WsTaskPlan, done = false): TaskTextItem[] {
  return p.items.filter((c): c is TaskTextItem => c.kind === 'text' && (c.text !== '' || c.image !== undefined) && (c.role === 'explain' || (done && c.role === 'conclusion')));
}
