/**
 * 2026-12-22 — WHAT THE TASK LINE AND THE TASK LIST SHOW (order §5 row 3, §9.1; ledger S4, S5): a small model the one who lays the
 * tasks on the bench fills in (package WORKSHEET). The bench draws it and never asks what a task is.
 */

import type { Verdict } from '../benchTypes';

export interface TaskLineGoal {
  readonly id: string;
  readonly label: string;
  /** null: not judged yet (Check judges it, or it is measured while one works). */
  readonly verdict: Verdict | null;
  /** Changed since the last check: the line is grey, never an old ✓. */
  readonly grey?: boolean;
  readonly bonus?: boolean;
}

export interface TaskLineTask {
  readonly id: string;
  /** Short, for the list ("Who acts here?"). */
  readonly title: string;
  /** The task in words (one or two lines in the task line). */
  readonly text: string;
  readonly state: 'done' | 'open' | 'locked';
  /** Locked: what is missing ("first: Who acts here?"). */
  readonly why?: string;
  /** For the tree: the tasks this one needs. */
  readonly needs?: readonly string[];
  /** What must be fulfilled, and what is already. */
  readonly goals?: readonly TaskLineGoal[];
  /** A short word of its kind (work, questions, write) — written by the one who fills the model. */
  readonly kind?: string;
  /** The last task, alone on an empty bench. */
  readonly alone?: boolean;
}

export interface TaskLineModel {
  readonly tasks: readonly TaskLineTask[];
  /** The task on the bench now. */
  readonly current: string | null;
  /** "2 of 3 works" where something is measured; `plus`: bonus found (never in the denominator). */
  readonly works?: { readonly ok: number; readonly all: number; readonly plus?: number } | null;
  /** The brief: on top of the task list (shown once at the first opening by the one who fills the model). */
  readonly brief?: string | null;
  /** The deliverable: the last entry of the task list. */
  readonly result?: { readonly label: string; readonly open: () => void } | null;
  /** Help of the present task (its steps are the caller's). */
  readonly help?: (() => void) | null;
  /** The present task is done: Next instead of Help. */
  readonly next?: (() => void) | null;
  /** "I have done this": Check of the present task. */
  readonly check?: (() => void) | null;
  /** Open a task (done ones can be opened again; locked ones say why). */
  readonly open: (id: string) => void;
}

/** The tasks as a tree: roots are the tasks that need nothing on the list; a task stands under the LAST of the tasks it needs. */
export function taskTree(tasks: readonly TaskLineTask[]): { readonly task: TaskLineTask; readonly depth: number }[] {
  const ids = new Set(tasks.map((x) => x.id));
  const parentOf = new Map<string, string | null>();
  for (const x of tasks) {
    const needs = (x.needs ?? []).filter((n) => ids.has(n) && n !== x.id);
    parentOf.set(x.id, needs.length === 0 ? null : needs[needs.length - 1]!);
  }
  const out: { task: TaskLineTask; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const x of tasks) {
      if (seen.has(x.id) || parentOf.get(x.id) !== parent) continue;
      seen.add(x.id);
      out.push({ task: x, depth });
      if (depth < 8) walk(x.id, depth + 1);
    }
  };
  walk(null, 0);
  /* what a circle left out stands at the end, flat */
  for (const x of tasks) if (!seen.has(x.id)) out.push({ task: x, depth: 0 });
  return out;
}

/**
 * The task as far as it fits, cut at a word: the longest beginning of whole words that `fits` (with "…"), without a comma, colon or dash
 * hanging before the "…" — never "wszystki…" or "wszystkich,…". The whole text when it fits; the whole text again when not even the first
 * word fits (then the line's own clamp cuts it). Words part only at plain spaces: a no-break space keeps its words together.
 */
export function wordCut(text: string, fits: (shown: string) => boolean): string {
  if (fits(text)) return text;
  const words = text.split(/[ \t\r\n]+/).filter((w) => w !== '');
  const cutAt = (k: number): string | null => {
    const head = words.slice(0, k).join(' ').replace(/[\s,;:.!?…–—-]+$/u, '');
    return head === '' ? null : `${head}…`;
  };
  /* binary search for the most words that fit: `lo` fits (0 = none), everything above `hi` does not */
  let lo = 0;
  let hi = words.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const shown = cutAt(mid);
    if (shown !== null && fits(shown)) lo = mid;
    else hi = mid - 1;
  }
  return lo === 0 ? text : (cutAt(lo) ?? text);
}
