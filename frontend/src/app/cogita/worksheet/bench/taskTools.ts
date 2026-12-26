/**
 * 2026-12-26 (night order, part 2 point 15) — WHAT AN OPEN TASK NEEDS OF THE TOOLBOX, read from what it asks to be fulfilled
 * (`sheetCheck.ts` `taskParts`): its goal lines name groups, links or neither; its question answered with the hands lies on a text, a scene
 * or a program. `null` where the task does not say it plainly: then every tool stays in the box (`toolsNeeded.ts`).
 */

import type { ToolNeed } from '../../../pages/motion/bench/toolsNeeded';
import type { WsTaskPlan } from '../../workspace/workspacePlan';
import { taskObjects, type SheetObject, type SheetSort } from './benchSheet';
import type { SheetPart } from './sheetCheck';

/** The functions of a goal line that read groups and marks, and those that read links (`verdict.ts`, `textRun.ts`, `sceneObject.ts`). */
const READS_MARKS = /\b(made|found|nearly|missing|members|memberCount|inGroup|groups|groupOf|ordered|places|segments|noteOf)\s*\(/;
const READS_LINKS = /\b(linked|links|stones)\s*\(/;
/** The calculator's lines: it has its own button, no tool of the box. */
const READS_CALC = /\b(lines|appears|wrongStep)\s*\(/;

/** What the goal lines ask for (`null`: a line says nothing about marks, links or the calculator). */
export function needsOfLines(lines: readonly { readonly when: string; readonly about: string | null; readonly close: string | null }[]): ReadonlySet<ToolNeed> | null {
  const out = new Set<ToolNeed>();
  for (const l of lines) {
    const said = [l.when, l.about ?? '', l.close ?? ''].join('\n');
    const marks = READS_MARKS.test(said);
    const links = READS_LINKS.test(said);
    if (marks) out.add('mark');
    /* a link is drawn from mark to mark: who links also marks */
    if (links) { out.add('link'); out.add('mark'); }
    if (!marks && !links && !READS_CALC.test(said)) return null;
  }
  return out;
}

/**
 * WHAT ONE TASK NEEDS. A text: what its lines read. A scene or a program is built (and wired), and marked when a line reads groups. A task
 * that only asks, reads or writes needs nothing of the box; work laid out without a goal is not known.
 */
export function toolsOfTask(p: WsTaskPlan, parts: readonly SheetPart[], objects: readonly SheetObject[]): ReadonlySet<ToolNeed> | null {
  const laid = taskObjects(p, objects).flatMap((id): SheetSort[] => { const o = objects.find((x) => x.id === id); return o === undefined ? [] : [o.sort]; });
  if (parts.length === 0) return (p.task?.lay ?? []).length > 0 ? null : new Set();
  const built = laid.some((s) => s !== 'text');
  const out = new Set<ToolNeed>(built ? ['build', 'link'] : []);
  for (const part of parts) {
    const lines = needsOfLines(part.lines);
    if (lines !== null) { for (const n of lines) out.add(n); if (part.lines.length > 0 || part.code) continue; }
    if (!built) return null;
  }
  return out;
}
