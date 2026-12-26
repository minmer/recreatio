/**
 * 2026-12-23 (WORKSHEET S5, S6, S8, S10, S12; WORKBENCH-ORDER.md §7, §9.1, §9.2) — WHAT A TASK ON THE BENCH ASKS AND WHEN IT IS DONE.
 * Pure: the component judges the bench with these parts and writes what came out into the learner's place.
 *
 * <code>
 *   parts       what must be fulfilled: the task's own goal lines (`goal`, `check`, `targets`), and every question of it answered with
 *               the hands (a lab scene, a text lab, a code question) — read again with the WORLD's constraints (`withSceneKits`)
 *   lines       a part's goal lines: line by line (an extended task), else its old `&&` parts — the checklist of the task line
 *   records     a Check leaves a record per part (`goalEvent`): the own goal under the task's id, a question under its ref
 *   done        every part done (done stays done: `keptRecord`), the questions in the panel answered by the task's rule (`pass` of
 *               a gate, else `complete`), a text written where the task asks for one
 * </code>
 */

import type { Card } from '../../cardBasics';
import { withSceneKits, type InteractiveSpec, type SceneKits } from '../../interactive';
import { readSceneTask, type SceneTaskSpec } from '../../sceneTask';
import type { GoalLine, Verdict } from '../../../pages/motion/bench/benchTypes';
import { readGoalLines } from '../../../pages/motion/scene/goal';
import { shownLines, type Judgement, type ReadTarget } from '../../../pages/motion/bench/verdict';
import type { TaskLineGoal } from '../../../pages/motion/bench/ui/taskModel';
import type { Workspace, WsTask } from '../../workspace/workspace';
import type { PlannedItem, WsTaskPlan } from '../../workspace/workspacePlan';
import type { WorkspaceState } from '../../workspace/workspaceState';
import { goalRecord } from '../../workspace/workspaceEvidence';
import { gatePassed, runView, type ItemLog } from '../run/taskRunModel';
import { handsOf, taskQuestions } from './benchSheet';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * 2026-12-24 (SCREEN-ORDER §10.4) — TARGETS AS A LIST WITH IDS, from either way they are written: an object keyed by id (as the guide
 * writes them: {"deeds": {…}}) or a list of targets with "id". A target without an id in a list keeps its place (`readTargets` names it).
 */
export function targetList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (!isObj(v)) return [];
  return Object.entries(v).map(([id, x]) => (isObj(x) ? { ...x, id } : x));
}

/** One thing a task asks to be fulfilled. */
export interface SheetPart {
  /** `own`, or the key of the question's item. */
  readonly id: string;
  /** Under which name its Check is recorded (`goalKey`): the task's id for its own goal, the question's ref for a question. */
  readonly record: string;
  /** The item of the plan (a question answered with the hands) — `null`: the task's own goal. */
  readonly item: Extract<PlannedItem, { kind: 'question' }> | null;
  readonly lines: readonly GoalLine[];
  readonly targets: readonly ReadTarget[];
  /** The question's card as the bench grades it (with the world's constraints) — `null`: the own goal. */
  readonly card: Card | null;
  readonly code: boolean;
}

/** The goal lines of a scene task: line by line (an extended task), else the parts of its goal (old tasks: each `must`, one point). */
export function linesOfTask(task: SceneTaskSpec | null | undefined): GoalLine[] {
  if (task == null) return [];
  if (task.extended) return [...task.lines];
  return readGoalLines(task.goalParts.map((p) => ({ when: p.when, ...(p.label === '' ? {} : { label: p.label }) })));
}

/** The task's own goal (`goal`, `check`, the task's and the worksheet's `targets`) — `null`: it has none. */
export function ownPart(ws: Workspace, task: WsTask, kits: SceneKits): SheetPart | null {
  if (task.goal === undefined && task.check === undefined) return null;
  const targets = [...targetList(task.targets), ...targetList(ws.targets)];
  const spec = readSceneTask({
    kind: 'build', ...(task.goal === undefined ? {} : { goal: task.goal }), ...(task.check === undefined ? {} : { check: task.check }), ...(targets.length === 0 ? {} : { targets })
  }, kits.checks, kits.defaults);
  const lines = spec === null ? [] : spec.extended ? [...spec.lines] : readGoalLines(task.goal);
  if (lines.length === 0) return null;
  return { id: 'own', record: task.id, item: null, lines, targets: spec?.targets ?? [], card: null, code: false };
}

/** A question answered with the hands, read again with the world's constraints (its entity's data: `sceneTask`, `goal`). */
export function cardPart(item: Extract<PlannedItem, { kind: 'question' }>, data: Readonly<Raw> | null, kits: SceneKits): SheetPart | null {
  const card = item.card;
  if (card == null) return null;
  if (card.answer.form === 'code') return { id: item.key, record: item.question, item, lines: [], targets: [], card, code: true };
  if (card.answer.form !== 'interactive') return null;
  const graded = gradedCard(card, data, kits);
  const spec = graded.answer as InteractiveSpec;
  return { id: item.key, record: item.question, item, lines: linesOfTask(spec.sceneTask), targets: spec.sceneTask?.targets ?? [], card: graded, code: false };
}

/** A lab question's card as its world grades it (the world's constraints and the bench's defaults); the card itself when nothing changes. */
export function gradedCard(card: Card, data: Readonly<Raw> | null, kits: SceneKits): Card {
  if (card.answer.form !== 'interactive' || data === null) return card;
  const spec = withSceneKits(card.answer, data, kits);
  return spec === card.answer ? card : { ...card, answer: spec };
}

/**
 * EVERYTHING A TASK ASKS TO BE FULFILLED ON THE BENCH: its own goal, then its questions answered with the hands, in order. `dataOf`:
 * the stored data of an entity by its id (the card's entity — a worksheet may name its questions as `@name`).
 */
export function taskParts(ws: Workspace, p: WsTaskPlan, kits: SceneKits, dataOf: (entity: string) => Readonly<Raw> | null): SheetPart[] {
  const out: SheetPart[] = [];
  const own = p.task === null ? null : ownPart(ws, p.task, kits);
  if (own !== null) out.push(own);
  for (const item of taskQuestions(p).hands) {
    if (handsOf(item) === null) continue;
    const part = cardPart(item, dataOf(item.card?.entity ?? item.question), kits);
    if (part !== null) out.push(part);
  }
  return out;
}

/* -- the checklist ------------------------------------------------------------------------------------------------------------------ */

/** What a part shows in the checklist: its lines (live ones from now, the rest from the last Check), or one row for a whole question. */
export function partGoals(part: SheetPart, now: Judgement | null, checked: Judgement | null, stateNow: string | null, words: { readonly whole: string; readonly line: (n: number) => string }, outcome: Verdict | null): TaskLineGoal[] {
  if (part.lines.length === 0) return [{ id: part.id, label: words.whole, verdict: outcome }];
  const shown = shownLines(part.lines, now, checked, stateNow).lines;
  return shown.filter((s) => s.line.level !== 'never' || s.verdict === 'wrong').map((s, i) => ({
    id: `${part.id}|${s.line.id}`,
    label: s.line.label !== '' ? s.line.label : part.lines.length === 1 && words.whole !== '' ? words.whole : words.line(i + 1),
    verdict: s.verdict, ...(s.stale ? { grey: true } : {}), ...(s.line.level === 'bonus' ? { bonus: true } : {}),
    ...(s.stray === null ? {} : { stray: s.stray })
  }));
}

/** "2 of 3 works": the `must` and `should` lines right now (bonus apart), over the parts with lines. */
export function worksOf(goals: readonly TaskLineGoal[]): { readonly ok: number; readonly all: number; readonly plus: number } {
  const counted = goals.filter((g) => g.bonus !== true);
  return { ok: counted.filter((g) => g.verdict === 'right' && g.grey !== true).length, all: counted.length, plus: goals.filter((g) => g.bonus === true && g.verdict === 'right').length };
}

/* -- when a task is done ------------------------------------------------------------------------------------------------------------- */

/** Has this part been done at a Check (its record done; a question: its best answer right)? Done stays done. */
export function partDone(part: SheetPart, task: string, state: WorkspaceState): boolean {
  if (part.item === null) return goalRecord(state, part.record)?.done === true;
  const m = state.marks.get(`${task}|${part.item.key}`);
  return m !== undefined && m.best !== 'wrong';
}

/**
 * IS THE TASK DONE NOW? Every part done; the questions of the panel answered by the task's rule (a gate: `pass` right over all its
 * rounds; else as `complete` says); a text written where the task asks for one. A task with nothing of that is done when it is read
 * (`false` here: the learner says so).
 */
export function taskFinished(p: WsTaskPlan, parts: readonly SheetPart[], state: WorkspaceState, log: ReadonlyMap<string, ItemLog>, written: boolean): boolean {
  const task = p.task;
  if (task === null) return false;
  const asked = taskQuestions(p).asked;
  const wantsText = task.write === true;
  if (parts.length === 0 && asked.length === 0 && !wantsText) return false;
  if (!parts.every((x) => partDone(x, p.id, state))) return false;
  if (asked.length > 0) {
    const ok = task.pass === undefined ? runView(asked, log, { complete: p.complete }).complete : gatePassed(asked, log, task.pass);
    if (!ok) return false;
  }
  return !wantsText || written;
}

/**
 * 2026-12-23 (Z6, WB-0-20; WORKBENCH-ORDER.md stories 2.1, 2.2 and C.6) — DONE WITHOUT CHECK. "The LEDs begin to blink, and the line
 * ticks itself … I did not press Check": a task whose every line is measured (`live`, §7.3) needs no Check — what §9.1 leaves to Check
 * is a judgement, and such a task has none. Not so a task that asks questions in the panel, wants a text written, runs code, or has a
 * single line that judges (a text, a calculation): it waits for Check.
 */
export function doneWithoutCheck(p: WsTaskPlan, parts: readonly SheetPart[]): boolean {
  if (p.task === null || p.task.write === true || parts.length === 0 || taskQuestions(p).asked.length > 0) return false;
  /* 2026-12-24 (SCREEN-ORDER §6) — every task the bench can judge in full is done the moment it all holds, not only the measured ones:
   *  marks and links in a text, a calculation too. What waits for the learner: a question in the panel, a text to write, code. */
  return parts.every((x) => !x.code && x.lines.length > 0);
}

/**
 * Does everything hold now: every part judged and done, every line right, a `never` line not wrong — a bonus too, so that finishing by
 * itself never cuts the learner short of it (while one is open, Check stays his).
 */
export function allHoldNow(parts: readonly SheetPart[], now: ReadonlyMap<string, Judgement>): boolean {
  return parts.length > 0 && parts.every((x) => {
    const j = now.get(x.id);
    return j !== undefined && j.done && j.lines.every((l) => (l.level === 'never' ? l.verdict !== 'wrong' : l.verdict === 'right'));
  });
}

/** The key of the text a writing task keeps (`textEvent`). */
export const writeKey = (task: string): string => `task:${task}`;

/** The learner's own notes on the bench (taken with the bench's step `take`, written in the notebook). */
export const NOTE_KEY = '~note';

/** The notes as kept: one per line, the newest last. */
export function notesOf(state: WorkspaceState): string[] {
  const t = state.texts.get(NOTE_KEY)?.text ?? '';
  return t === '' ? [] : t.split('\n').filter((x) => x.trim() !== '');
}

/** A note added (at most `max` characters in all: the oldest go first). */
export function withNote(notes: readonly string[], note: string, max: number): string {
  const clean = note.replace(/\s+/g, ' ').trim();
  const all = clean === '' ? [...notes] : [...notes, clean];
  while (all.join('\n').length > max && all.length > 1) all.shift();
  return all.join('\n').slice(-max);
}

/** The numbers in a note (shown as values the calculator takes). */
export function numbersIn(text: string): { readonly text: string; readonly value: number | null }[] {
  const out: { text: string; value: number | null }[] = [];
  const re = /-?\d+(?:[.,]\d+)?/g;
  let at = 0;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), value: null });
    const v = Number(m[0].replace(',', '.'));
    out.push({ text: m[0], value: Number.isFinite(v) ? v : null });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), value: null });
  return out;
}

/** The world's checks of a bench as the cards read them. */
export const sceneKitsOf = (kits: { readonly checks: ReadonlyMap<string, Readonly<Raw>>; readonly defaults: SceneKits['defaults'] }): SceneKits => ({ checks: kits.checks, ...(kits.defaults === undefined ? {} : { defaults: kits.defaults }) });

/** A value of a JSON field read as an object, or nothing. */
export const objectOf = (v: unknown): Raw | null => (isObj(v) ? v : null);
