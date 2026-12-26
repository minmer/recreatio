/**
 * 2026-12-26 (night order, part 2 point 16) — A TASK DONE AGAIN: how the learner's place looks to a repeat. Pure.
 *
 * A repeat begins at a moment (`since`). For its task everything is new — not done, no answer, no hint, no goal reached; for all other
 * tasks nothing changes (what was found in them stays). So the bench and the run read `againPosition(…)` as they read the learner's place
 * and need no second rule; what is written goes into the learner's real place, which only grows.
 */

import type { FlowPosition } from '../../learn';
import { hintsSince, tryEvidence, levelOfTry, type TaskLevel } from '../../workspace/taskLevels';
import { goalKey } from '../../workspace/workspaceEvidence';
import { hintEvent, readWorkspaceState } from '../../workspace/workspaceState';

export interface AgainRun {
  readonly task: string;
  readonly since: number;
}

/** A repeat under way as a fold keeps it (`openParts.ts`, group `again`): it goes on after a reload. */
export const againText = (r: AgainRun): string => `${Math.round(r.since)}|${r.task}`;
export function readAgain(text: string | null | undefined): AgainRun | null {
  const m = /^(\d{10,16})\|(.+)$/.exec(text ?? '');
  return m === null ? null : { since: Number(m[1]), task: m[2]! };
}

/**
 * THE LEARNER'S PLACE AS THE REPEAT SEES IT. `records`: the names under which the Checks of this task are kept (`goalEvent`), `texts`: its
 * own texts (`writeKey`).
 */
export function againPosition(position: FlowPosition | undefined, run: AgainRun, records: readonly string[] = [], texts: readonly string[] = []): FlowPosition | undefined {
  if (position === undefined) return undefined;
  const { task, since } = run;
  const own = new Set([...records.map(goalKey), ...texts]);
  const chapters = (position.chapters ?? []).filter((line) => {
    const p = line.split('|');
    switch (p[0]) {
      case 'ws:d': return p.slice(1).join('|') !== task;
      case 'ws:h': return p[1] !== task;
      case 'ws:m': return p[1] !== task || Number(p[3]) >= since;
      case 'ws:x': return !own.has(p[1] ?? '') || Number(p[2]) >= since;
      default: return true;
    }
  });
  const hints = hintsSince(position, task, since);
  return { ...position, visited: position.visited.filter((x) => x !== task), chapters: hints === 0 ? chapters : [...chapters, hintEvent(task, hints)] };
}

/** What the try that began at `since` gave, after it ended (`counted`: it has a line of its own) — read back from the learner's place. */
export function againResult(position: FlowPosition | undefined, run: AgainRun): { readonly level: TaskLevel; readonly counted: boolean } {
  const counted = (position?.chapters ?? []).some((line) => { const p = line.split('|'); return p[0] === 'ws:l' && p[1] === run.task && Number(p[2]) >= run.since; });
  return { level: levelOfTry(tryEvidence(position, run.task, run.since)), counted };
}

/** Is a run that began at `since` a repeat (the task was done before) — and not another round of a gate not passed yet? */
export const isRepeat = (position: FlowPosition | undefined, task: string, since: number): boolean => since > 0 && readWorkspaceState(position).done.has(task);
