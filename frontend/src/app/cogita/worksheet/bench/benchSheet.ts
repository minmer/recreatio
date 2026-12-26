/**
 * 2026-12-23 (WORKSHEET F1, F5, S4–S8, S12–S14, Z1; WORKBENCH-ORDER.md §5, §9) — A WORKSHEET LAID ON ONE BENCH: which objects lie on
 * it, which task lays out which of them, which questions of a task are answered with the hands (on the bench) and which in the panel
 * that rises from the task line, how a task stands (done / open / locked and why), what its goal lines are, and where the learner's
 * bench is kept. Pure: the component (`WorksheetBench.tsx`) makes the objects and draws.
 *
 * <code>
 *   objects     the worksheet's own (`bench.objects`: { name, sort, … }, a lab's written out), then one per bench of its lab questions
 *               (questions on the same bench — the same sign — share ONE object, as they shared the learner's state before), then one
 *               per code question (Python on the bench)
 *   lay         a task lays out what it names (`lay`), else the objects of its lab questions; the first one is shown first
 *   sign        the bench's sign: its objects and what they are made of — a stored bench is taken over only by the same sign
 *   old shots   where InteractiveAnswer kept a scene before the workbench (`benchName`, `benchOf().sign`): read once as that object's
 *               state when the worksheet has no bench of its own yet (Z1)
 * </code>
 */

import type { Card } from '../../cardBasics';
import { benchName, benchOf, benchTask, shortKey } from '../../benchSign';
import type { InteractiveSpec } from '../../interactive';
import { tasksOf, taskKind, type TaskKind, type Workspace, type WsTask } from '../../workspace/workspace';
import type { PlannedItem, WorkspacePlan, WsTaskPlan } from '../../workspace/workspacePlan';
import type { Availability } from '../../workspace/workspaceGraph';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export type SheetSort = 'scene' | 'text' | 'program' | 'python';
export const SHEET_SORTS: readonly SheetSort[] = ['scene', 'text', 'program', 'python'];

/** One object of the bench, before it is made. */
export interface SheetObject {
  /** Its id on the bench: the name in `bench.objects`, else `o1`, `o2` … (lab questions), `py1` … (code questions). */
  readonly id: string;
  readonly sort: SheetSort;
  /** What its header says ('' : the component names it). */
  readonly name: string;
  /** What it is made of: a drawing (scene, text), a program, a code question's answer. */
  readonly raw: unknown;
  /** What its state belongs to (part of the bench's sign). */
  readonly sign: string;
  /** Before the workbench, InteractiveAnswer kept this scene under `bench` with `sign` (Z1). */
  readonly old?: { readonly bench: string; readonly sign: string };
  /** The questions answered with the hands on this object (their refs). */
  readonly questions: readonly string[];
  /** A drawn task: the values that stand. */
  readonly fixed?: Readonly<Record<string, number>>;
}

type QuestionItem = Extract<PlannedItem, { kind: 'question' }>;

/** A question of the plan answered with the hands: a lab scene (built, connected, a goal watched) or a code question. */
export function handsOf(item: PlannedItem): { readonly sort: 'lab'; readonly spec: InteractiveSpec; readonly card: Card } | { readonly sort: 'code'; readonly card: Card } | null {
  if (item.kind !== 'question' || item.card == null) return null;
  const a = item.card.answer;
  if (a.form === 'interactive' && benchTask(a)) return { sort: 'lab', spec: a, card: item.card };
  if (a.form === 'code') return { sort: 'code', card: item.card };
  return null;
}

/** Does a drawing show texts (a text lab)? */
export function isTextDrawing(raw: unknown): boolean {
  return isObj(raw) && isObj(raw.world) && Array.isArray(raw.world.texts) && raw.world.texts.length > 0;
}

const parsed = (s: string): unknown => { try { return JSON.parse(s) as unknown; } catch { return null; } };

/**
 * The drawing an object of shared lab questions is made of: the first one's, without what one question alone offered (`offer` — on
 * the bench every tool of the kits is there) and without its narration (`steps`).
 */
function benchDrawing(raw: unknown): unknown {
  if (!isObj(raw) || !isObj(raw.world)) return raw;
  const { offer: _offer, steps: _steps, ...world } = raw.world;
  return { ...raw, world };
}

/** The sort of a written object (`{ "sort": "text" }`), or of a drawing as it stands. */
function sortOf(entry: Raw, raw: unknown): SheetSort | null {
  const s = text(entry.sort);
  if ((SHEET_SORTS as readonly string[]).includes(s)) return s as SheetSort;
  if (s !== '') return null;
  return isTextDrawing(raw) ? 'text' : 'scene';
}

/** What a written object is made of: its `drawing` (an object or its JSON text), its `program`, or the entry itself. */
function rawOf(entry: Raw): unknown {
  if (isObj(entry.drawing)) return entry.drawing;
  if (typeof entry.drawing === 'string') return parsed(entry.drawing) ?? entry;
  if (isObj(entry.program)) return entry.program;
  return entry;
}

/** EVERY OBJECT OF THE BENCH of a worksheet (its own, its lab questions' benches, its code questions). */
export function sheetObjects(ws: Workspace, plan: WorkspacePlan): SheetObject[] {
  const out: SheetObject[] = [];
  const taken = new Set<string>();
  const own = isObj(ws.bench) && Array.isArray(ws.bench.objects) ? ws.bench.objects : [];
  for (const e of own) {
    if (!isObj(e)) continue;
    const id = text(e.name) || text(e.id);
    if (id === '' || taken.has(id)) continue;
    const raw = rawOf(e);
    const sort = sortOf(e, raw);
    if (sort === null) continue;
    taken.add(id);
    out.push({ id, sort, name: text(e.label) || text(e.title), raw, sign: `own:${id}:${shortKey(JSON.stringify(raw) ?? '')}`, questions: [] });
  }
  /* the lab questions, in the order of the tasks; the same bench (sign) is one object */
  const bySign = new Map<string, number>();
  let n = 0;
  let py = 0;
  for (const p of plan.tasks) {
    for (const item of p.items) {
      const h = handsOf(item);
      if (h === null || item.kind !== 'question') continue;
      if (out.some((o) => o.questions.includes(item.question))) continue;
      if (h.sort === 'code') {
        py += 1;
        let id = `py${py}`;
        while (taken.has(id)) id = `${id}_`;
        taken.add(id);
        out.push({ id, sort: 'python', name: '', raw: h.card.answer, sign: `py:${item.question}`, questions: [item.question] });
        continue;
      }
      const where = benchOf(h.spec.drawing);
      const at = where.sign === '' ? undefined : bySign.get(where.sign);
      if (at !== undefined) { const o = out[at]!; out[at] = { ...o, questions: [...o.questions, item.question] }; continue; }
      const raw = benchDrawing(parsed(h.spec.drawing));
      if (raw === null) continue;
      n += 1;
      let id = `o${n}`;
      while (taken.has(id)) id = `${id}_`;
      taken.add(id);
      const bench = benchName(h.spec.drawing);
      out.push({
        id, sort: isTextDrawing(raw) ? 'text' : 'scene', name: where.name, raw, sign: where.sign === '' ? `q:${item.question}` : where.sign,
        ...(bench === '' ? {} : { old: { bench, sign: where.sign } }), questions: [item.question],
        ...(Object.keys(h.spec.fixed).length === 0 ? {} : { fixed: h.spec.fixed })
      });
      if (where.sign !== '') bySign.set(where.sign, out.length - 1);
    }
  }
  return out;
}

/**
 * W10 — THE ONE OBJECT A LAB QUESTION ALONE OPENS AS (a review, a story, a contest): its scene or text as the question writes it (what
 * it offers stays: one question alone narrows the tools), or its code. The same sign and old place as on a worksheet (Z1). `null`: not
 * a question for the bench (a scene to set without a task stays a card).
 */
export function questionObject(card: Card): SheetObject | null {
  const a = card.answer;
  if (a.form === 'code') return { id: 'py1', sort: 'python', name: '', raw: a, sign: `py:${card.question}`, questions: [card.question] };
  if (a.form !== 'interactive' || !benchTask(a)) return null;
  const raw = parsed(a.drawing);
  if (raw === null) return null;
  const where = benchOf(a.drawing);
  const bench = benchName(a.drawing);
  return {
    id: 'o1', sort: isTextDrawing(raw) ? 'text' : 'scene', name: where.name, raw, sign: where.sign === '' ? `q:${card.question}` : where.sign,
    ...(bench === '' ? {} : { old: { bench, sign: where.sign } }), questions: [card.question], ...(Object.keys(a.fixed).length === 0 ? {} : { fixed: a.fixed })
  };
}

/** THE SIGN OF THE BENCH: its objects and what they are made of. */
export const sheetSign = (objects: readonly SheetObject[]): string => `wb:${shortKey(JSON.stringify(objects.map((o) => [o.id, o.sort, o.sign])))}`;

/** Where the bench of a worksheet is kept (beside the old benches of its questions, under the same scope). */
export const SHEET_BENCH = '~bench';

/** Does this worksheet stand on a bench? It writes one, or a task works on it (goal lines, constraints, objects), or a question is answered with the hands. */
export function usesBench(ws: Workspace, plan: WorkspacePlan): boolean {
  if (ws.bench !== undefined) return true;
  if (tasksOf(ws).some((k) => k.goal !== undefined || k.check !== undefined || (k.lay?.length ?? 0) > 0)) return true;
  return plan.tasks.some((p) => p.items.some((c) => handsOf(c) !== null));
}

/* -- the tasks ------------------------------------------------------------------------------------------------------------------- */

/** The questions of a task: those answered with the hands (on the bench) and the others (in the panel that rises). */
export function taskQuestions(p: WsTaskPlan): { readonly hands: readonly QuestionItem[]; readonly asked: readonly QuestionItem[] } {
  const qs = p.items.filter((c): c is QuestionItem => c.kind === 'question' && c.card != null);
  return { hands: qs.filter((c) => handsOf(c) !== null), asked: qs.filter((c) => handsOf(c) === null) };
}

/** The kind of a task (§9.2): as written, else from what it holds. */
export const sheetTaskKind = (ws: Workspace, p: WsTaskPlan, objects: readonly SheetObject[]): TaskKind =>
  taskKind(ws, p.task!, (ref) => objects.some((o) => o.questions.includes(ref)));

/** The objects a task lays out (the first shown first): what it names, else the objects of its questions answered with the hands. */
export function taskObjects(p: WsTaskPlan, objects: readonly SheetObject[]): string[] {
  const named = (p.task?.lay ?? []).filter((n) => objects.some((o) => o.id === n));
  if (named.length > 0) return named;
  const { hands } = taskQuestions(p);
  return [...new Set(hands.flatMap((c) => objects.filter((o) => o.questions.includes(c.question)).map((o) => o.id)))];
}

/** The task's own words: its text, else its title, else the prompt of its first question. */
export function taskWords(p: WsTaskPlan): string {
  const w = p.task;
  if (w === null) return '';
  if (w.text !== '') return w.text;
  if (w.title !== '') return w.title;
  const first = p.items.find((c): c is QuestionItem => c.kind === 'question' && c.card != null);
  return first?.card == null ? '' : first.card.prompt.map((x) => x.text).join(' ').trim();
}

/** A text of markup as one line for the task line (formulas and marks left as they are written, without the signs of emphasis).
 *  2026-12-24 (SCREEN-ORDER §10.5): a `{{finding:…}}` not put in before (`taskText`, TaskTexts.tsx) is „…”, never code. */
export const plainLine = (s: string): string => s.replace(/\{\{finding:[^}]*\}\}/g, '…').replace(/\[\[([^\]|]*)\|[^\]]*\]\]/g, '$1').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim();

/** How a task stands on the bench. */
export function taskState(id: string, done: ReadonlySet<string>, avail: ReadonlyMap<string, Availability>, ignoreLocks: boolean): 'done' | 'open' | 'locked' {
  if (done.has(id)) return 'done';
  if (!ignoreLocks && avail.get(id)?.state === 'locked') return 'locked';
  return 'open';
}

/**
 * THE TASK ON THE BENCH FIRST: the one asked for (when it is not locked), else the first open one after the last done, else the first
 * open one, else the first one.
 */
export function firstTask(tasks: readonly { readonly id: string; readonly state: 'done' | 'open' | 'locked' }[], wanted: string | null): string | null {
  if (wanted !== null && tasks.some((x) => x.id === wanted && x.state !== 'locked')) return wanted;
  let lastDone = -1;
  tasks.forEach((x, i) => { if (x.state === 'done') lastDone = i; });
  return tasks.find((x, i) => i > lastDone && x.state === 'open')?.id ?? tasks.find((x) => x.state === 'open')?.id ?? tasks[0]?.id ?? null;
}

/** The task after this one: the next open one in the order, else the first open one (`null`: none left). */
export function nextOpen(tasks: readonly { readonly id: string; readonly state: 'done' | 'open' | 'locked' }[], after: string): string | null {
  const at = tasks.findIndex((x) => x.id === after);
  const open = tasks.filter((x) => x.state === 'open' && x.id !== after);
  return open.find((x) => tasks.indexOf(x) > at)?.id ?? open[0]?.id ?? null;
}

/* -- help (§9.4) ------------------------------------------------------------------------------------------------------------------- */

export type HelpStep = 'place' | 'find' | 'hint' | 'show';
export const HELP_STEPS: readonly HelpStep[] = ['place', 'find', 'hint', 'show'];

/**
 * THE STEPS OF HELP OF A TASK, in the bench's order (`defaults.help`); a step that has nothing to offer here is left out (no Find tool, no
 * hint/method/tower/way, no solution). 2026-12-26 — every task has them: `alone` no longer takes help away (what was asked for shows in the
 * level of the task, `taskLevels.ts`).
 */
export function helpSteps(order: readonly string[], _task: WsTask, has: { readonly find: boolean; readonly hint: boolean; readonly show: boolean }): HelpStep[] {
  const steps = order.filter((s): s is HelpStep => (HELP_STEPS as readonly string[]).includes(s));
  const known = steps.length === 0 ? [...HELP_STEPS] : steps;
  return known.filter((s) => s === 'place' || (s === 'find' && has.find) || (s === 'hint' && has.hint) || (s === 'show' && has.show));
}

/** The word Find opens with: the task's own (`"help": { "find": … }`), else none. */
export const findWord = (task: WsTask): string => text(task.help?.find);

/**
 * Where a goal line points, read from its expression: the texts and verse references it names (`segments(lk, 'Łk 4,16-20')`), the
 * parts of a scene (`led1.i`). The first one found — `null`: nothing to point at.
 */
export function pointOfLine(when: string, texts: ReadonlySet<string>, parts: ReadonlySet<string>): { readonly text: string; readonly loc: string } | { readonly part: string } | null {
  const call = /\b([A-Za-z_]\w*)\s*\(\s*([A-Za-z_]\w*)\s*,\s*'([^']+)'/g;
  for (let m = call.exec(when); m !== null; m = call.exec(when)) if (texts.has(m[2]!)) return { text: m[2]!, loc: m[3]! };
  const name = /\b([A-Za-z_]\w*)\b/g;
  for (let m = name.exec(when); m !== null; m = name.exec(when)) {
    if (texts.has(m[1]!)) return { text: m[1]!, loc: '' };
    if (parts.has(m[1]!)) return { part: m[1]! };
  }
  return null;
}

/**
 * WHAT AN OBJECT SHOWS, in the author's words, for its header: the labels of a text drawing's texts, else the drawing's `alt` ('' : none
 * — then the bench names it by its first task or its question).
 */
export function drawingName(raw: unknown): string {
  if (!isObj(raw)) return '';
  const texts = isObj(raw.world) && Array.isArray(raw.world.texts) ? raw.world.texts.flatMap((x) => (isObj(x) && text(x.label) !== '' ? [text(x.label)] : [])) : [];
  return texts.length > 0 ? texts.join(' · ') : text(raw.alt);
}

/** The ids of the texts and parts a drawing has. */
export function namesOfDrawing(raw: unknown): { readonly texts: string[]; readonly parts: string[] } {
  if (!isObj(raw) || !isObj(raw.world)) return { texts: [], parts: [] };
  const texts = (Array.isArray(raw.world.texts) ? raw.world.texts : []).flatMap((x) => (isObj(x) && text(x.id) !== '' ? [text(x.id)] : []));
  const parts = (Array.isArray(raw.world.things) ? raw.world.things : []).flatMap((x) => (isObj(x) && text(x.id) !== '' ? [text(x.id)] : []));
  return { texts, parts };
}

/* -- what the learner recommended before (S14) -------------------------------------------------------------------------------------- */

/** The worksheets recommended before this one, found (`look`: a lasting name or id → the worksheet's id and name). */
export function requiredSheets(ws: Workspace, look: (ref: string) => { readonly id: string; readonly name: string } | null): { readonly ref: string; readonly id: string | null; readonly name: string }[] {
  return (ws.requires ?? []).map((ref) => {
    const hit = look(ref);
    return { ref, id: hit?.id ?? null, name: hit?.name ?? ref };
  });
}
