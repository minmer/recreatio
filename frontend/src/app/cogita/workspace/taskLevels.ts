/**
 * 2026-12-26 (night order, part 2 point 16) — HELP ALWAYS, AND A SECOND TRY: THREE LEVELS PER TASK. Pure: no React, no store, no words.
 *
 * <code>
 *   1 done · 2 without help · 3 without help and without mistakes
 *   help       a hint, the place, a search word, the solution: what the learner ASKED for. A method or a tower looked up is knowledge, not help
 *   a mistake  a wrong Check (or a wrong answer) — never trying things out; a try in which not one answer was right is done, no more
 *   a try      the first time a task is done; later a repeat on an empty bench. The best counted try stays, nothing takes a level away
 *   counted    the first try always; a repeat only when it BEGINS 24 hours after the last counted one. Before that it is practice: always
 *              possible, never counted, and said so
 *   laboratory the level of its weakest task (nothing before every task is done)
 * </code>
 *
 * WHERE IT IS KEPT: in the learner's place of the worksheet (`worksheet:<id>`), as lines of `chapters` beside those of
 * `workspaceState.ts` — sealed like them, only growing, united over devices (`mergePosition`):
 * <code>
 *   ws:l|<task>|<ms>|<1|2|3>     a counted try and its level: written by the one who finished it, so that a line from another device can
 *                                never take a level away (the best of all lines counts)
 *   ws:e|<task>|<ms>|<w|h|a>     during a try: a wrong Check · a hint opened in a repeat · another step of help
 * </code>
 * A program of before 2026-12-26 passes over these lines (`readWorkspaceState`, `itemLog`, `finishedTasks` read only what they know), and
 * a task it finished has no `ws:l`: its level is then what is known of it (`knownLevel`), at least "done".
 */

import type { FlowPosition } from '../learn';
import type { WsTask } from './workspace';
import type { WorkspacePlan } from './workspacePlan';

export type TaskLevel = 1 | 2 | 3;
export const TASK_LEVELS: readonly TaskLevel[] = [1, 2, 3];

/** A repeat counts for a higher level when it begins so long after the last counted try. */
export const AGAIN_AFTER_MS = 24 * 60 * 60 * 1000;

/** What happens during a try: a wrong Check, a hint opened (in a repeat), another step of help. */
export type TryNote = 'wrong' | 'hint' | 'help';
const NOTE_CODE: Readonly<Record<TryNote, string>> = { wrong: 'w', hint: 'h', help: 'a' };

export const tryEvent = (task: string, at: number, note: TryNote): string => `ws:e|${task}|${Math.round(at)}|${NOTE_CODE[note]}`;
export const levelEvent = (task: string, at: number, level: TaskLevel): string => `ws:l|${task}|${Math.round(at)}|${level}`;

type Lines = Pick<FlowPosition, 'chapters'> | undefined;

/* -- one try ------------------------------------------------------------------------------------------------------------------------ */

export interface TryEvidence {
  readonly help: boolean;
  readonly mistake: boolean;
  /** Questions were answered and not one answer was right (a worksheet goes on after a wrong answer: the card has shown the right one). */
  readonly missed: boolean;
}

/** The level a try gives. */
export const levelOfTry = (e: TryEvidence): TaskLevel => (e.help || e.missed ? 1 : e.mistake ? 2 : 3);

/**
 * WHAT HAPPENED IN A TRY that began at `since` (0: the first one, everything there is). In the first try the lines of before count too: a
 * hint opened (`ws:h`), a question answered with help at once (its first `ws:m` is `a`). In a repeat only the lines with a time of that
 * repeat: an answer marked `a` there says no more than that it is not the first one.
 */
export function tryEvidence(position: Lines, task: string, since = 0): TryEvidence {
  let help = false;
  let mistake = false;
  let wrong = 0;
  let right = 0;
  const firsts = new Map<string, { at: number; mark: string }>();
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('ws:')) continue;
    const p = line.split('|');
    if (p[1] !== task) continue;
    if (p[0] === 'ws:e' && p.length >= 4) {
      const at = Number(p[2]);
      if (!Number.isFinite(at) || at < since) continue;
      if (p[3] === NOTE_CODE.wrong) mistake = true; else help = true;
    } else if (p[0] === 'ws:h' && p.length >= 3) {
      if (since === 0 && Number(p[2]) > 0) help = true;
    } else if (p[0] === 'ws:m' && p.length >= 5) {
      const at = Number(p[3]);
      if (!Number.isFinite(at) || at < since) continue;
      if (p[4] === 'w') wrong += 1; else right += 1;
      if (since > 0 && p[4] === 'w') mistake = true;
      const had = firsts.get(p[2]!);
      if (had === undefined || at < had.at) firsts.set(p[2]!, { at, mark: p[4]! });
    }
  }
  if (since === 0) for (const f of firsts.values()) { if (f.mark === 'w') mistake = true; else if (f.mark === 'a') help = true; }
  return { help, mistake, missed: wrong > 0 && right === 0 };
}

/** How many hints were opened in the repeat that began at `since` (each stands there again only when it is asked for again). */
export function hintsSince(position: Lines, task: string, since: number): number {
  let n = 0;
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('ws:e|')) continue;
    const p = line.split('|');
    if (p[1] === task && p[3] === NOTE_CODE.hint && Number(p[2]) >= since) n += 1;
  }
  return n;
}

/** Is this note of a try already there (one wrong Check says as much as ten)? */
export function hasNote(position: Lines, task: string, since: number, note: TryNote): boolean {
  return (position?.chapters ?? []).some((line) => { const p = line.split('|'); return p[0] === 'ws:e' && p[1] === task && p[3] === NOTE_CODE[note] && Number(p[2]) >= since; });
}

/* -- a task ------------------------------------------------------------------------------------------------------------------------- */

export interface TaskStanding {
  /** The best counted try — 0: not done yet. */
  readonly level: 0 | TaskLevel;
  /** When the last counted try was (0: not known, a repeat counts at once). */
  readonly last: number;
  /** Is there a line of its own (else the level is what is known from before)? */
  readonly kept: boolean;
}

export const NOT_DONE: TaskStanding = { level: 0, last: 0, kept: false };

/** What a task is as far as its level needs it: its name and whether the bench judges its work (`benchJudged`). */
export interface LevelTask {
  readonly id: string;
  readonly judged?: boolean;
}

/**
 * Is work of this task judged by Check on the bench? Before 2026-12-26 a wrong Check there left no line, so an old task of this kind can
 * be known to be done without help, never to be done without mistakes.
 */
export function benchJudged(task: Pick<WsTask, 'goal' | 'check' | 'lay' | 'content'>, position: Lines): boolean {
  if (task.goal !== undefined || task.check !== undefined || task.lay !== undefined) return true;
  const asked = (task.content ?? []).flatMap((c) => (c.kind === 'question' ? [`ws:x|~goal:${c.question}|`] : []));
  return asked.length > 0 && (position?.chapters ?? []).some((line) => asked.some((a) => line.startsWith(a)));
}

/** The level of a task done before levels were kept: what is known of it, never less than "done". */
export function knownLevel(position: Lines, task: LevelTask): TaskLevel {
  const l = levelOfTry(tryEvidence(position, task.id));
  return l === 3 && task.judged === true ? 2 : l;
}

/** When the task was last worked at, as far as its lines say (0: they do not). */
function lastSeen(position: Lines, task: string): number {
  let at = 0;
  for (const line of position?.chapters ?? []) {
    const p = line.split('|');
    if (p[1] !== task) continue;
    const t = p[0] === 'ws:m' ? Number(p[3]) : p[0] === 'ws:e' ? Number(p[2]) : NaN;
    if (Number.isFinite(t)) at = Math.max(at, t);
  }
  return at;
}

/** WHERE A TASK STANDS: the best of its counted tries, and when the last one was. `done`: the task is done. */
export function taskStanding(position: Lines, task: LevelTask, done: boolean): TaskStanding {
  if (!done) return NOT_DONE;
  let level: 0 | TaskLevel = 0;
  let last = 0;
  for (const line of position?.chapters ?? []) {
    if (!line.startsWith('ws:l|')) continue;
    const p = line.split('|');
    const n = Number(p[3]);
    const at = Number(p[2]);
    if (p[1] !== task.id || !(TASK_LEVELS as readonly number[]).includes(n) || !Number.isFinite(at)) continue;
    level = Math.max(level, n) as TaskLevel;
    last = Math.max(last, at);
  }
  if (level !== 0) return { level, last, kept: true };
  return { level: knownLevel(position, task), last: lastSeen(position, task.id), kept: false };
}

/** From when on a repeat counts again (0: at once). */
export const countsFrom = (s: Pick<TaskStanding, 'last'>): number => (s.last <= 0 ? 0 : s.last + AGAIN_AFTER_MS);

/** Does a repeat that begins at `begin` count for a higher level? */
export const countsAt = (s: Pick<TaskStanding, 'last'>, begin: number): boolean => begin >= countsFrom(s);

/* -- a repeat ------------------------------------------------------------------------------------------------------------------------ */

/**
 * WHAT IS WRITTEN WHEN A REPEAT BEGINS: a level known only from before gets its line now, so that nothing done later (another hint, a
 * wrong answer in a repeat) can make it look worse.
 */
export function repeatBegins(position: Lines, task: LevelTask): string[] {
  const s = taskStanding(position, task, true);
  return s.kept || s.level === 0 ? [] : [levelEvent(task.id, s.last, s.level)];
}

export interface RepeatEnd {
  /** What this try gives. */
  readonly level: TaskLevel;
  /** Did it count (else it was practice)? */
  readonly counted: boolean;
  /** The best there is now. */
  readonly best: TaskLevel;
  readonly before: TaskLevel;
  /** The lines to write. */
  readonly events: readonly string[];
}

/** WHAT A REPEAT THAT BEGAN AT `since` GIVES when it is finished at `now` (`position`: with its last lines). */
export function repeatEnds(position: Lines, task: LevelTask, since: number, now: number): RepeatEnd {
  const s = taskStanding(position, task, true);
  const before = s.level as TaskLevel;
  const level = levelOfTry(tryEvidence(position, task.id, since));
  const counted = countsAt(s, since);
  return { level, counted, before, best: counted ? (Math.max(before, level) as TaskLevel) : before, events: counted ? [levelEvent(task.id, now, level)] : [] };
}

/* -- the laboratory ----------------------------------------------------------------------------------------------------------------- */

/** THE LEVEL OF THE LABORATORY: its weakest task — 0 as long as one is not done (or there is none). */
export function labLevel(levels: Iterable<number>): 0 | TaskLevel {
  let low = 4;
  for (const l of levels) low = Math.min(low, l);
  return low === 4 || low <= 0 ? 0 : (low as TaskLevel);
}

/** Where every task of a plan stands, and the laboratory (the tasks that can be solved). */
export function planStandings(plan: Pick<WorkspacePlan, 'tasks'>, position: Lines, done: ReadonlySet<string>): { readonly tasks: ReadonlyMap<string, TaskStanding>; readonly lab: 0 | TaskLevel } {
  const tasks = new Map(plan.tasks.flatMap((p) => (p.task === null ? [] : [[p.id, taskStanding(position, { id: p.id, judged: benchJudged(p.task, position) }, done.has(p.id))] as const])));
  return { tasks, lab: labLevel(plan.tasks.filter((p) => p.answerable).map((p) => tasks.get(p.id)?.level ?? 0)) };
}

/**
 * The same for the map, which knows the tasks of a laboratory but not its plan: a laboratory that is finished (`position.done`) has the
 * level of the weakest task that was done — one nobody can solve is never a reason against it.
 */
export function labLevelFrom(position: FlowPosition | undefined, tasks: readonly Pick<WsTask, 'id' | 'goal' | 'check' | 'lay' | 'content'>[], done: ReadonlySet<string>): 0 | TaskLevel {
  const mine = tasks.filter((k) => done.has(k.id));
  if (mine.length === 0 || (mine.length < tasks.length && position?.done !== true)) return 0;
  return labLevel(mine.map((k) => taskStanding(position, { id: k.id, judged: benchJudged(k, position) }, true).level));
}
