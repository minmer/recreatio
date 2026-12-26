/**
 * 2026-12-24 (SCREEN §5, §6) — WHAT THE TASK CIRCLE AND THE TASK PANEL SHOW: a small model the one who lays the tasks on the bench fills
 * in (package WORKSHEET, a lab question alone). The bench draws it and never asks what a task is. There is NO present task: every open
 * task counts at the same time, several can stand at "can be done now".
 */

import type { ReactNode } from 'react';

import type { Verdict } from '../benchTypes';
import type { Stray } from '../verdict';

export interface TaskLineGoal {
  readonly id: string;
  readonly label: string;
  /** null: not judged yet (Check judges it, or it is measured while one works). */
  readonly verdict: Verdict | null;
  /** Changed since the last check: the line is grey, never an old ✓. */
  readonly grey?: boolean;
  readonly bonus?: boolean;
  /** 2026-12-26 — "Right place, group missing / wrong group": said under the line, why it is not met although something is there. */
  readonly stray?: Stray;
}

/** What can be done with one task from its unfolded row — only what applies is given. */
export interface TaskActions {
  /** Close the panel, lay the task's objects, take the fitting tool, pulse the next place once. */
  readonly show?: () => void;
  /** Judge it now (closes the panel, one sentence in the message line). */
  readonly check?: () => void;
  /** Open its question (in the one box). */
  readonly answer?: () => void;
  /** A task of its own (`fresh`, `alone`): a bench of its own, the shared one stays untouched. */
  readonly empty?: () => void;
  /** Help for this task (in the box). */
  readonly help?: () => void;
  /** 2026-12-26 — done: do it again on an empty bench (what it builds on lies there ready). */
  readonly again?: () => void;
}

export interface PanelTask {
  readonly id: string;
  /** Short, for the list ("Who acts here?"). */
  readonly title: string;
  /** What is to be done, in words. */
  readonly text: string;
  readonly state: 'done' | 'open' | 'locked';
  /** Started: so many of its counted lines hold now (shown as "1 of 2"). */
  readonly progress?: { readonly ok: number; readonly all: number } | null;
  /** Locked: what is missing ("first: Who acts here?"). */
  readonly why?: string;
  /** The tasks this one needs (for the tree and "what comes before"). */
  readonly needs?: readonly string[];
  /** What must be fulfilled, and what is already. */
  readonly goals?: readonly TaskLineGoal[];
  /** A short word of its kind (work, questions, write). */
  readonly kind?: string;
  /** A done task: what came out of it ('' none). */
  readonly result?: string;
  /** 2026-12-26 — a done task: its level, 1 done · 2 without help · 3 without help and without mistakes (the best counted try). */
  readonly level?: number;
  /** What doing it again gives now ("counts for a higher level", "practice until …"). */
  readonly again?: string;
  /** It is done, and just being done again (`state` is then `open`): it counts as done. */
  readonly repeat?: boolean;
  /** Done alone on a bench of its own. */
  readonly alone?: boolean;
  /** Extra words under the task (its texts with the findings filled in, from the one who fills the model). */
  readonly more?: ReactNode;
  readonly actions?: TaskActions;
}

/** A thing to look up (the brief, a resource, a method, the notebook, the deliverable): opened in the panel's third view. */
export interface TaskMaterial {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly render: () => ReactNode;
}

export interface TaskPanelModel {
  readonly tasks: readonly PanelTask[];
  /** The brief in one paragraph, on top of the list (the first opening shows it). */
  readonly brief?: string | null;
  readonly materials: readonly TaskMaterial[];
  /** "Leave the laboratory" (the stage's Back, now in the panel's last rows); null: nowhere to leave to. */
  readonly leave?: (() => void) | null;
  /** On a bench of one task of its own: its title and the way back to the shared bench (`again`: the task is done again there; `workshop`: from a free workshop). */
  readonly own?: { readonly title: string; readonly back: () => void; readonly again?: boolean; readonly workshop?: boolean } | null;
  /** 2026-12-26 — every task is done: the level of the whole laboratory (its weakest task). */
  readonly lab?: number;
}

/** How many tasks are done (the circle's words). */
export const doneCount = (m: TaskPanelModel): number => m.tasks.filter((x) => x.state === 'done' || x.repeat === true).length;

/**
 * THE TREE as layers (SCREEN §5): a task stands one layer below the deepest of the tasks it needs (on the list), so a task with two
 * prerequisites gets a line from each. Inside a layer the order follows the mean place of what it needs (one pass, then the list's
 * order) — few crossings, and nothing moves while one works. A circle (a task that needs itself through others) is cut where it closes.
 */
export function taskLayers(tasks: readonly Pick<PanelTask, 'id' | 'needs'>[]): {
  readonly nodes: readonly { readonly id: string; readonly layer: number; readonly at: number }[];
  readonly edges: readonly { readonly from: string; readonly to: string }[];
  readonly layers: number;
  readonly widest: number;
} {
  const ids = new Set(tasks.map((x) => x.id));
  const needs = new Map(tasks.map((x) => [x.id, [...new Set((x.needs ?? []).filter((n) => ids.has(n) && n !== x.id))]] as const));
  const layer = new Map<string, number>();
  const busy = new Set<string>();
  const depth = (id: string): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    if (busy.has(id)) return 0;
    busy.add(id);
    const d = Math.max(-1, ...(needs.get(id) ?? []).map(depth)) + 1;
    busy.delete(id);
    layer.set(id, d);
    return d;
  };
  for (const x of tasks) depth(x.id);
  const count = Math.max(0, ...layer.values()) + 1;
  const rows: string[][] = Array.from({ length: count }, () => []);
  for (const x of tasks) rows[layer.get(x.id) ?? 0]!.push(x.id);
  const at = new Map<string, number>();
  rows.forEach((row, li) => {
    const order = tasks.map((x) => x.id);
    const mean = (id: string): number => {
      const ps = (needs.get(id) ?? []).map((p) => at.get(p)).filter((v): v is number => v !== undefined);
      return ps.length === 0 ? Number.POSITIVE_INFINITY : ps.reduce((s, v) => s + v, 0) / ps.length;
    };
    const sorted = li === 0 ? row : [...row].sort((a, b) => { const d = mean(a) - mean(b); return Number.isFinite(d) && d !== 0 ? d : order.indexOf(a) - order.indexOf(b); });
    sorted.forEach((id, i) => at.set(id, i));
    rows[li] = sorted;
  });
  const edges: { from: string; to: string }[] = [];
  for (const x of tasks) for (const n of needs.get(x.id) ?? []) if ((layer.get(n) ?? 0) < (layer.get(x.id) ?? 0)) edges.push({ from: n, to: x.id });
  return {
    nodes: tasks.map((x) => ({ id: x.id, layer: layer.get(x.id) ?? 0, at: at.get(x.id) ?? 0 })),
    edges, layers: count, widest: Math.max(1, ...rows.map((r) => r.length))
  };
}

/** The tasks that come after one (that need it). */
export const tasksAfter = (tasks: readonly Pick<PanelTask, 'id' | 'needs'>[], id: string): string[] => tasks.filter((x) => (x.needs ?? []).includes(id)).map((x) => x.id);

/**
 * A sentence as far as it fits, cut at a word: the longest beginning of whole words that `fits` (with "…"), without a comma, colon or
 * dash hanging before the "…". The whole text when it fits; the whole text again when not even the first word fits. Words part only at
 * plain spaces: a no-break space keeps its words together.
 */
export function wordCut(text: string, fits: (shown: string) => boolean): string {
  if (fits(text)) return text;
  const words = text.split(/[ \t\r\n]+/).filter((w) => w !== '');
  const cutAt = (k: number): string | null => {
    const head = words.slice(0, k).join(' ').replace(/[\s,;:.!?…–—-]+$/u, '');
    return head === '' ? null : `${head}…`;
  };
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
