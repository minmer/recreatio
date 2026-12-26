/**
 * 2026-12-26 (night order, part 2 point 15) — ONLY THE TOOLS THE OPEN TASKS NEED NOW. Before, a tool stayed once it had appeared; the box
 * grew with every task. Now a tool stands in the box while a task that is open here needs it, and goes with the last one. Pure.
 *
 * <code>
 *   what a task needs   told by the one who lays the tasks (`BenchTasks.use`): it marks, it links, it builds — `null`: not known, then
 *                       every tool stays (in doubt nothing is taken away)
 *   what a tool is for  read from its own steps (`needsOf`), never from its name or its category: a kit of any world is read alike
 *   "from"              a category or a group with `from` is there while an open task stands at that task or after it
 *   always there        what only looks, notes or asks: find, a layer, laying beside, a note, the notebook, Check, the calculator
 *   in the hand         a tool held, or one a step under way still waits for, is never taken away
 *   no open task        (a free workshop, everything done): every tool, as far as the tasks had come
 * </code>
 * What was made with a tool stays as it is, and can still be changed: the options of a chosen thing are not the box's.
 */

import type { ToolSpec } from './benchTypes';
import { sameHeld, type Held } from './hand';

/** What a task asks the hands to do: mark (groups), link two things, build (lay, set, move, run). */
export type ToolNeed = 'mark' | 'link' | 'build';

/** The tasks as the box reads them. */
export interface TasksNow {
  readonly order: readonly string[];
  readonly open: readonly string[];
  readonly done: readonly string[];
  /** What each open task needs; a task that is not in it, or `null`: not known. Absent: nothing is known, every tool stays. */
  readonly use?: ReadonlyMap<string, ReadonlySet<ToolNeed> | null>;
}

/**
 * WHAT A TOOL IS FOR, from its steps. `null`: it only looks, notes or asks — it is always there. An empty set: it takes away what was made
 * (needed as soon as anything is made).
 */
export function needsOf(tool: Pick<ToolSpec, 'do' | 'on'>): ReadonlySet<ToolNeed> | null {
  const out = new Set<ToolNeed>();
  let removes = false;
  let finds = false;
  let shows = false;
  for (const s of tool.do) {
    if ('mark' in s) out.add('mark');
    else if ('connect' in s) out.add('link');
    else if ('insert' in s || 'set' in s || 'move' in s || 'renew' in s || 'run' in s) out.add('build');
    else if ('remove' in s) removes = true;
    else if ('find' in s) finds = true;
    else if ('show' in s && (s.show === 'only' || s.show === 'all')) shows = true;
  }
  /* a tool that changes a mark or a link (split, join) belongs to those who mark or link */
  if (out.has('build')) { if (tool.on.includes('mark')) out.add('mark'); if (tool.on.includes('link')) out.add('link'); }
  if (out.size > 0 || removes) return out;
  /* "Only this one", "Show all": views of the groups */
  return shows && !finds ? new Set<ToolNeed>(['mark']) : null;
}

export interface ToolsNow {
  /** Is a category or a group with this `from` there? */
  readonly has: (from: string | undefined) => boolean;
  /** Does an open task need the tool? */
  readonly needs: (tool: Pick<ToolSpec, 'do' | 'on'>) => boolean;
  /** Is it held, or awaited by a step under way? */
  readonly holds: (held: Held) => boolean;
}

export function toolsNow(tasks: TasksNow, inHand: readonly (Held | null)[] = []): ToolsNow {
  const at = (id: string): number => tasks.order.indexOf(id);
  const open = tasks.open;
  const come = Math.max(-1, ...(open.length > 0 ? open : tasks.done).map(at));
  const wanted = new Set<ToolNeed>();
  let all = open.length === 0 || tasks.use === undefined;
  for (const id of open) {
    const use = tasks.use?.get(id) ?? null;
    if (use === null) all = true; else for (const n of use) wanted.add(n);
  }
  return {
    has: (from) => from === undefined || from === '' || at(from) < 0 || at(from) <= come,
    needs: (tool) => {
      if (all) return true;
      const n = needsOf(tool);
      if (n === null) return true;
      return n.size === 0 ? wanted.size > 0 : [...n].some((x) => wanted.has(x));
    },
    holds: (held) => inHand.some((h) => h !== null && (sameHeld(h, held) || (h.tool === held.tool && h.bound === null && held.bound === null)))
  };
}
