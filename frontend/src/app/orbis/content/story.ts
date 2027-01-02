/**
 * ORBIS — WALKING A STORY (`StoryFile`). Pure. What is kept of a learner is only the way: which step was left by which exit. Values, visited
 * steps and results follow from it, so a story that was changed can be gone on with as far as the way still fits.
 *
 *   exits   show, line, set: `next` · question: `right` `wrong` `partial` · choice: the name of the option · condition: `yes` `no`
 *   `condition` and `set` are never seen: they are passed at once, and the exit they took is kept too, because what somebody knows may change
 */

import type { StoryFile, StoryOption, StoryStep, StoryValue, StoryWhen } from './content';

/** What is asked of the learner's progress. */
export interface StoryFacts {
  /** 0 to 1. */
  readonly known: (group: string) => number;
  readonly won: (tower: string) => boolean;
}
export type Exit = readonly [step: string, exit: string];
export interface Walk {
  /** The step one stands on; `null`: the story is over. */
  readonly at: string | null;
  readonly way: readonly Exit[];
  readonly values: Readonly<Record<string, StoryValue>>;
}
/** A circle of steps nobody sees ends here. */
const GUARD = 500;

const steps = new WeakMap<StoryFile, ReadonlyMap<string, StoryStep>>();
export function stepOf(file: StoryFile, name: string | null): StoryStep | undefined {
  let by = steps.get(file);
  if (by === undefined) steps.set(file, by = new Map(file.steps.map((s) => [s.name, s])));
  return name === null ? undefined : by.get(name);
}
export const SEEN = new Set(['show', 'line', 'question', 'choice']);
export const ANSWERED = ['right', 'wrong', 'partial'] as const;
/** Every exit of a step with where it leads. */
export function exitsOf(step: StoryStep): readonly (readonly [exit: string, to: string | null])[] {
  const next = step.next ?? null;
  switch (step.type) {
    case 'end': return [];
    case 'question': return [['right', step.right === undefined ? next : step.right], ['wrong', step.wrong === undefined ? next : step.wrong], ...(step.partial === undefined ? [] : [['partial', step.partial] as const])];
    case 'choice': return (step.options ?? []).map((o) => [o.name, o.to]);
    case 'condition': return [['yes', step.yes === undefined ? next : step.yes], ['no', step.no === undefined ? next : step.no]];
    default: return [['next', next]];
  }
}
/** `undefined`: the step has no such exit. Half right goes the way of wrong where the author gives it none of its own. */
function leadsTo(step: StoryStep, exit: string): string | null | undefined {
  const by = new Map(exitsOf(step));
  return by.has(exit) ? by.get(exit)! : exit === 'partial' ? by.get('wrong') : undefined;
}

export function holds(when: StoryWhen, walk: Walk, facts: StoryFacts): boolean {
  const between = (n: number, c: { readonly atLeast?: number; readonly atMost?: number }): boolean => n >= (c.atLeast ?? -Infinity) && n <= (c.atMost ?? Infinity);
  if ('value' in when) {
    const now = walk.values[when.value] ?? (typeof when.is === 'string' ? '' : typeof when.is === 'boolean' ? false : 0);
    return when.is !== undefined ? now === when.is : typeof now === 'number' && between(now, when);
  }
  if ('step' in when) return [...walk.way].reverse().find(([s]) => s === when.step)?.[1] === when.is;
  if ('visited' in when) return (walk.at === when.visited || walk.way.some(([s]) => s === when.visited)) === (when.is ?? true);
  if ('group' in when) return between(facts.known(when.group), when);
  if ('tower' in when) return facts.won(when.tower) === (when.won ?? true);
  return 'any' in when ? when.any.some((w) => holds(w, walk, facts)) : !when.not.some((w) => holds(w, walk, facts));
}
const all = (when: readonly StoryWhen[] | undefined, walk: Walk, facts: StoryFacts): boolean => (when ?? []).every((w) => holds(w, walk, facts));

function changed(values: Walk['values'], by: Pick<StoryOption, 'set' | 'add'> | undefined): Walk['values'] {
  if (by?.set === undefined && by?.add === undefined) return values;
  const out: Record<string, StoryValue> = { ...values, ...by.set };
  for (const [name, n] of Object.entries(by.add ?? {})) out[name] = (typeof out[name] === 'number' ? out[name] : 0) + n;
  return out;
}

/** Leave the step one stands on; nothing else is passed. `null`: it cannot be left like this. */
function leave(file: StoryFile, walk: Walk, exit: string): Walk | null {
  const step = stepOf(file, walk.at), to = step === undefined ? undefined : leadsTo(step, exit);
  if (step === undefined || to === undefined) return null;
  const by = step.type === 'choice' ? step.options?.find((o) => o.name === exit) : step.type === 'set' ? step : undefined;
  return { at: stepOf(file, to) === undefined ? null : to, way: [...walk.way, [step.name, exit]], values: changed(walk.values, by) };
}
/** On to the next step somebody sees. */
function settle(file: StoryFile, walk: Walk, facts: StoryFacts): Walk {
  let now = walk;
  for (let n = 0; n < GUARD; n += 1) {
    const step = stepOf(file, now.at);
    if (step === undefined || step.type === 'end') return now.at === null ? now : { ...now, at: null };
    if (SEEN.has(step.type)) return now;
    now = leave(file, now, step.type === 'condition' ? (all(step.when, now, facts) ? 'yes' : 'no') : 'next')!;
  }
  return { ...now, at: null };
}

export const begin = (file: StoryFile, facts: StoryFacts): Walk => settle(file, { at: file.start, way: [], values: {} }, facts);
export function go(file: StoryFile, walk: Walk, exit: string, facts: StoryFacts): Walk {
  const next = leave(file, walk, exit);
  return next === null ? walk : settle(file, next, facts);
}
/** The same way again. Where the story has become another one, one stands at the last place that still fits. */
export function again(file: StoryFile, way: readonly Exit[], facts: StoryFacts): Walk {
  let now: Walk = { at: file.start, way: [], values: {} };
  for (const [step, exit] of way) {
    const next = now.at === step ? leave(file, now, exit) : null;
    if (next === null) break;
    now = next;
  }
  return settle(file, now, facts);
}

export interface OpenOption { readonly option: StoryOption; /** Taken before, and only once to be taken. */ readonly done: boolean }
/** What can be chosen now. If every way was taken already, all are open again: nobody is caught. */
export function optionsOf(step: StoryStep, walk: Walk, facts: StoryFacts): OpenOption[] {
  const open = (step.options ?? []).filter((o) => all(o.when, walk, facts));
  const here = open.length > 0 ? open : step.options ?? [];
  const taken = new Set(step.once === true ? walk.way.filter(([s]) => s === step.name).map(([, exit]) => exit) : []);
  const free = here.some((o) => !taken.has(o.name));
  return here.map((option) => ({ option, done: free && taken.has(option.name) }));
}
/** The music at a step: the last one the way set. */
export function musicAt(file: StoryFile, walk: Walk): string | null {
  const own = stepOf(file, walk.at)?.music;
  if (own !== undefined) return own;
  for (let i = walk.way.length - 1; i >= 0; i -= 1) { const m = stepOf(file, walk.way[i]![0])?.music; if (m !== undefined) return m; }
  return null;
}

/* -- The story as a net ------------------------------------------------------------------------------------ */

/** Everything that can come after a step, itself only through a circle. */
export function after(file: StoryFile, from: string): Set<string> {
  const out = new Set<string>(), todo = [from];
  while (todo.length > 0) {
    const step = stepOf(file, todo.pop()!);
    for (const [, to] of step === undefined ? [] : exitsOf(step)) if (to !== null && !out.has(to) && stepOf(file, to) !== undefined) { out.add(to); todo.push(to); }
  }
  return out;
}
/** Steps nobody can come to, and steps from which the story never ends. */
export function troubles(file: StoryFile): { readonly unreachable: string[]; readonly endless: string[] } {
  const reached = after(file, file.start).add(file.start);
  const back = new Map<string, string[]>(), ends: string[] = [];
  for (const s of file.steps) {
    const exits = exitsOf(s);
    if (exits.length === 0 || exits.some(([, to]) => to === null)) ends.push(s.name);
    for (const [, to] of exits) if (to !== null) back.set(to, [...(back.get(to) ?? []), s.name]);
  }
  const ending = new Set(ends);
  for (const todo = [...ends]; todo.length > 0;) for (const from of back.get(todo.pop()!) ?? []) if (!ending.has(from)) { ending.add(from); todo.push(from); }
  const names = file.steps.map((s) => s.name);
  return { unreachable: names.filter((n) => !reached.has(n)), endless: names.filter((n) => reached.has(n) && !ending.has(n)) };
}
/** Steps to the end by the shortest way, for every step: how far somebody is. */
export function toEnd(file: StoryFile): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (let again = true, n = 0; again && n <= file.steps.length; n += 1) {
    again = false;
    for (const s of file.steps) {
      const exits = exitsOf(s), own = SEEN.has(s.type) ? 1 : 0;
      const best = exits.length === 0 ? 0 : Math.min(...exits.map(([, to]) => (to === null ? 0 : out.get(to) ?? Infinity))) + own;
      if (best < (out.get(s.name) ?? Infinity)) { out.set(s.name, best); again = true; }
    }
  }
  return out;
}
/** Steps that surely or possibly come next, the seen ones: what to load ahead. */
export function soon(file: StoryFile, name: string): string[] {
  const out: string[] = [], had = new Set<string>();
  for (const todo = [name]; todo.length > 0;) {
    const step = stepOf(file, todo.pop()!);
    for (const [, to] of step === undefined ? [] : exitsOf(step)) {
      const next = stepOf(file, to);
      if (next === undefined || had.has(next.name)) continue;
      had.add(next.name);
      if (SEEN.has(next.type)) out.push(next.name); else todo.push(next.name);
    }
  }
  return out;
}
