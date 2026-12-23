/**
 * 2026-12-21 (A1) — what a scene finds of the workbench it stands on (`SceneBench.tsx`): where its box of parts and its inspector go,
 * whether the screen is a phone's, where the learner's own graphs are remembered — and how it tells the bench its program. Kept
 * apart from the bench itself (no runtime imports): a question asks „am I on a bench already?" without loading it.
 *
 * 2026-12-23 (WORKSHEET) — `SceneBench.tsx` and `worksheet/run/LabBench.tsx` are gone: a lab question and a worksheet stand on the
 * workbench (`pages/motion/bench`, `LabQuestionBench.tsx`, `WorksheetBench.tsx`). Nobody provides `SceneBenchContext` any more, so
 * `useBench()` here is `null` everywhere; what LiveDrawing and TextLab still read of it (and the memory of own graphs, the old shots)
 * stays until their owners drop it.
 */

import { createContext, useContext, type ReactNode } from 'react';

import type { Program } from '../liveRun';
import type { GoalPart } from './goal';
import type { Listeners } from './tools';
import type { WorldShot } from '../liveThings';

/** The scene on a bench: its program and how one hears of new values. */
export interface BenchLive {
  readonly program: Program;
  readonly listeners: Listeners;
  /** Does it have a box of parts (else the handle „Parts" is not needed)? */
  readonly box: boolean;
  /** Does it build structures (a text's tower or list)? They stand in the tab „Goal". */
  readonly build?: boolean;
}

/** The task's goal, line by line, and its graded run (for „measuring…"). */
export interface BenchGoal {
  readonly parts: readonly GoalPart[];
  readonly run: number;
  readonly after: number;
  /** What the question asks: on a phone it stands in the tab „Goal" (the scene fills the place above the sheet). */
  readonly ask?: ReactNode;
}

/** How the bench stands: side by side (tablet, desktop), a phone upright (the object above a sheet), a phone on its side. */
export type BenchLayout = 'wide' | 'phone' | 'land';

export interface BenchApi {
  /** Where the box of parts goes, where the inspector goes (`null`: not there yet). */
  readonly left: HTMLElement | null;
  readonly inspect: HTMLElement | null;
  /** On a phone: the tab „Steps" — the scene's own panel (messages, its steps, the scopes) goes there. */
  readonly steps: HTMLElement | null;
  /** On a phone: the row under the object where the thumb bar stands. */
  readonly thumb: HTMLElement | null;
  /** Under the goal: what the learner builds from the object (a text's tower, `text/TextStructure.tsx`). */
  readonly build: HTMLElement | null;
  readonly phone: boolean;
  readonly layout: BenchLayout;
  /** The learner starts to act in the scene (drags, connects, pinches): on a phone the sheet drops to its peek. */
  readonly acting: () => void;
  /** „Check" of the thumb bar: what the question does with its own button. */
  readonly setCheck: (check: (() => void) | null) => void;
  /** The question is answered: a phone shows the scene smaller and the verdict under it. */
  readonly setDone: (done: boolean) => void;
  /** What „Check" does now (`null`: no check here). */
  readonly check: (() => void) | null;
  /** Where the learner's bench state is kept: the worksheet (its id) or '' — one question alone. */
  readonly scope: string;
  /** The task says `"fresh": true`: its scene starts as written, not from the learner's own bench. */
  readonly fresh: boolean;
  /** Where the learner's own graphs are remembered (per learner and question; '' — nowhere). */
  readonly memory: string;
  readonly report: (live: BenchLive | null) => void;
  readonly setGoal: (goal: BenchGoal | null) => void;
  /** Something was chosen in the scene: on a phone the sheet opens. */
  readonly chose: () => void;
}

export const SceneBenchContext = createContext<BenchApi | null>(null);
export const useBench = (): BenchApi | null => useContext(SceneBenchContext);

/** The learner's own graphs of one question on this device — view state, never content. */
export interface MineSaved {
  readonly thing: string;
  readonly key: string;
  readonly label: string;
  readonly unit: string;
}

const slot = (memory: string): string => `sc-mine:${memory}`;

export function readMine(memory: string): MineSaved[] {
  if (memory === '') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(slot(memory)) ?? '[]') as unknown;
    return Array.isArray(raw)
      ? raw.filter((x): x is MineSaved => typeof x === 'object' && x !== null && typeof (x as MineSaved).thing === 'string' && typeof (x as MineSaved).key === 'string').slice(0, 18)
      : [];
  } catch { return []; }
}

export function writeMine(memory: string, list: readonly MineSaved[]): void {
  if (memory === '') return;
  try {
    if (list.length === 0) localStorage.removeItem(slot(memory));
    else localStorage.setItem(slot(memory), JSON.stringify(list));
  } catch { /* only for now */ }
}

/*
 * 2026-12-21 — THE LEARNER'S BENCH STAYS (§1): what was built is kept per learner and bench (here on this device, with the learner's progress in `cogita/benchStore.tsx`), and the next task on
 * the same bench starts from it. A bench is named by the scene (`"world": {"bench": "migacz"}`), else it is the scene as written
 * (the same parts with the same names): opening the same question again finds one's own work.
 */
const benchSlot = (key: string): string => `sc-bench:${key}`;

export interface BenchShot {
  /** What the world was before the learner touched it — a state is only taken over by the same bench. */
  readonly sign: string;
  readonly shot: WorldShot;
  /** When it was built (ms) — another device may have a younger one (`cogita/benchStore.tsx`). */
  readonly at: number;
}

export function readBenchShot(key: string, sign: string): BenchShot | null {
  if (key === '') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(benchSlot(key)) ?? 'null') as BenchShot | null;
    return raw !== null && typeof raw === 'object' && raw.sign === sign && typeof raw.shot === 'object' && raw.shot !== null ? { sign, shot: raw.shot, at: typeof raw.at === 'number' ? raw.at : 0 } : null;
  } catch { return null; }
}

export function writeBenchShot(key: string, sign: string, shot: WorldShot | null): void {
  if (key === '') return;
  try {
    if (shot === null) localStorage.removeItem(benchSlot(key));
    else localStorage.setItem(benchSlot(key), JSON.stringify({ sign, shot, at: Date.now() } satisfies BenchShot));
  } catch { /* only for now */ }
}
