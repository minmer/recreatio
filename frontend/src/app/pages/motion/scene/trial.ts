/**
 * 2026-12-20 — A SCENE RUN WITHOUT A SCREEN (`check_drawing` and `check_import` with "run", the tests): the scene from its
 * beginning for so many seconds of its own time — and what came out of it: values measured over time, every state a part went
 * into (lights, hot, burnt …), what the solver could not do, right and wrong of every element, whether the goal holds. Twice:
 * as the learner finds it, and as the author says it is solved (`solved`, `deeds.ts`) — a goal the untouched scene already
 * reaches is as wrong as one the solution misses. A scene whose steps do something is also gone through step by step.
 *
 * What to measure may be named (`"period(led1.i)"`, `"c1.u"`); without names: the scene's readouts and oscilloscopes, else
 * what flows through and stands across every part, and its states.
 */

import { t } from '../../../core/i18n';
import { toNum, type Val } from '../expr';
import type { Live } from '../liveModel';
import { Program } from '../liveRun';
import type { Thing } from '../liveThings';
import type { SolvedSpec } from './deeds';
import type { MarkCounts, MarkStatus } from './marks';
import { MEASURES } from './measure';
import type { SceneRun } from './run';
import { solvedState } from './solved';

export interface TrialAsk {
  /** So many seconds of the scene's time. */
  readonly seconds: number;
  /** The values over time count only from here on (the swinging in is over). */
  readonly after: number;
  readonly measure: readonly string[];
  readonly goal: string | null;
  readonly solved: SolvedSpec | null;
}

export interface TrialValue {
  readonly name: string;
  readonly label?: string;
  readonly unit?: string;
  readonly now: number | string | null;
  /** Over time — not for an expression that looks back itself (`period(x)`). */
  readonly min?: number;
  readonly max?: number;
  readonly avg?: number;
  /** Only when it swings. */
  readonly period?: number;
}

export interface TrialEvent {
  readonly t: number;
  /** The part — '': the whole scene (a rule of the kit). */
  readonly id: string;
  /** The state's name in the kit, and its word for people. */
  readonly state: string;
  readonly label: string;
  /** It began (true) or it ended (false). */
  readonly on: boolean;
  readonly damage?: true;
}

export interface TrialMark { readonly item: string; readonly id: string; readonly name?: string; readonly status: MarkStatus }

export interface TrialRun {
  /** So far it got (s) — less than asked: at rest, or stopped (then `problems` says why). */
  readonly seconds: number;
  readonly values: readonly TrialValue[];
  readonly events: readonly TrialEvent[];
  /** Events that are not listed (more than `MAX_EVENTS`). */
  readonly moreEvents?: number;
  /** The state of the whole at the end: 'short', 'open' …, or a word of the kit — '' when nothing is to say. */
  readonly state: string;
  readonly marks: readonly TrialMark[];
  readonly counts: MarkCounts;
  /** Does the goal hold at the end (`null`: none)? */
  readonly goal: boolean | null;
  readonly problems: readonly string[];
}

export interface TrialStep { readonly step: number; readonly say: string; readonly values: readonly TrialValue[]; readonly events: readonly TrialEvent[]; readonly state: string }

export interface TrialReport {
  /** As the learner finds it, nothing touched. */
  readonly begin: TrialRun;
  /** With the author's solution (`null`: none was given). */
  readonly solution: TrialRun | null;
  /** Step by step — only when steps of the scene do something. */
  readonly steps?: readonly TrialStep[];
  /** Is the task right: the solution reaches the goal and every element is right, the untouched scene does not? `null`: nothing to reach. */
  readonly reachable: boolean | null;
  readonly problems: readonly string[];
}

const MAX_EVENTS = 60;
const MAX_VALUES = 24;
/** A computation may take so long (ms) — then it stops and says how far it got. */
export const TRIAL_BUDGET = 12_000;

const LOOKS_BACK = new RegExp(`(?:^|[^\\w.])(?:${Object.keys(MEASURES).filter((x) => x !== 'now').join('|')})\\s*\\(`);
const tidy = (v: number): number => (v === 0 || !Number.isFinite(v) ? (Number.isFinite(v) ? 0 : v) : Number(v.toPrecision(5)));

interface Wanted { readonly source: string; readonly label: string; readonly unit: string; readonly swings: boolean }

/** What is measured when nobody says it. */
function ownWishes(program: Program): Wanted[] {
  const scene = program.world?.scene ?? null;
  const out = new Map<string, Wanted>();
  const add = (source: string, label: string, unit: string) => { if (!out.has(source) && out.size < MAX_VALUES) out.set(source, { source, label, unit, swings: !LOOKS_BACK.test(source) }); };
  for (const c of program.controls) if (c.type === 'readout') add(c.value, c.label, c.unit);
  for (const s of scene?.spec.scopes ?? []) for (const x of s.traces) add(x.value, x.label === x.value ? '' : x.label, s.unit);
  if (out.size > 0 || scene === null) return [...out.values()];
  const { unit } = scene.spec;
  for (const p of scene.elements()) {
    if (p.tray) continue;
    const name = scene.textOf(p);
    const branch = p.kind.spec.scene?.model?.branches[0];
    const domain = branch === undefined ? undefined : unit?.domains.find((d) => d.through?.name === branch.through);
    if (branch !== undefined) { add(`${p.id}.${branch.through}`, name, domain?.through?.unit ?? ''); add(`${p.id}.${branch.across}`, name, domain?.across.unit ?? ''); }
    for (const s of p.kind.spec.state) add(`${p.id}.${s.name}`, name, unit?.units[s.name] ?? '');
  }
  return [...out.values()];
}

const asked = (sources: readonly string[]): Wanted[] => sources.slice(0, MAX_VALUES).map((source) => ({ source, label: '', unit: '', swings: !LOOKS_BACK.test(source) }));
const sourcesOf = (wishes: readonly Wanted[]): string[] => wishes.flatMap((w) => (w.swings ? [w.source, `min(${w.source})`, `max(${w.source})`, `avg(${w.source})`, `period(${w.source})`] : [w.source]));

function valuesOf(program: Program, wishes: readonly Wanted[]): TrialValue[] {
  const got = program.measured();
  let i = 0;
  const num = (v: Val | null | undefined): number => tidy(toNum(v ?? 0));
  return wishes.map((w) => {
    const now = got[i];
    const rest = w.swings ? got.slice(i + 1, i + 5) : [];
    i += w.swings ? 5 : 1;
    const period = num(rest[3]);
    return {
      name: w.source, ...(w.label === '' ? {} : { label: w.label }), ...(w.unit === '' ? {} : { unit: w.unit }),
      now: now === null || now === undefined ? null : typeof now === 'number' ? tidy(now) : typeof now === 'boolean' ? (now ? 1 : 0) : String(now),
      ...(w.swings && typeof now === 'number' ? { min: num(rest[0]), max: num(rest[1]), avg: num(rest[2]), ...(period > 0 ? { period } : {}) } : {})
    };
  });
}

/** Writes down every state a part goes into or leaves, and the rules of the kit that fire. */
class Diary {
  readonly events: TrialEvent[] = [];
  more = 0;
  private readonly words = new Map<string, readonly boolean[]>();
  private fired: readonly string[] = [];
  constructor(private readonly program: Program, private readonly scene: SceneRun) { this.look(true); }

  private put(e: TrialEvent): void {
    if (this.events.length < MAX_EVENTS) this.events.push(e); else this.more += 1;
  }

  look(first = false): void {
    const at = Math.round(toNum(this.program.env.t) * 1e4) / 1e4;
    for (const p of this.scene.world.ordered() as readonly Thing[]) {
      const was = this.words.get(p.id);
      if (was === p.words || (was !== undefined && was.every((x, i) => x === p.words[i]))) continue;
      p.kind.words.forEach((w, i) => {
        const on = p.words[i] === true;
        if (on === (was?.[i] ?? false)) return;
        this.put({ t: at, id: p.id, state: w.spec.name, label: w.spec.label, on, ...(w.spec.damage ? { damage: true as const } : {}) });
      });
      this.words.set(p.id, [...p.words]);
    }
    const { fired } = this.scene;
    if (fired !== this.fired) { this.fired = fired; if (!first || fired.length > 0) for (const rule of fired) this.put({ t: at, id: '', state: rule, label: rule, on: true }); }
  }

  /** The events since the last call. */
  take(): TrialEvent[] { return this.events.splice(0); }
}

const marksOf = (scene: SceneRun): { marks: TrialMark[]; counts: MarkCounts } => {
  const { marks } = scene;
  if (!marks.any) return { marks: [], counts: { right: 0, wrong: 0, open: 0, all: 0 } };
  marks.update();
  return { marks: marks.list.map((m) => ({ item: m.item, id: m.id, ...(m.name === '' ? {} : { name: m.name }), status: m.done })), counts: marks.total() };
};

const problemWords = (program: Program): string[] => program.problems.map((p) => `${p.where}: ${p.error}${p.source === '' ? '' : ` („${p.source}”)`}`);

/** One run from the beginning. `replay`: the state it begins with. */
function oneRun(live: Live | null, fixed: Readonly<Record<string, number>>, ask: TrialAsk, wishes: readonly Wanted[], replay: ReturnType<typeof solvedState> | null, budget: number): TrialRun {
  const program = new Program(live, { fixed: { ...fixed, ...(replay?.vars ?? {}) }, ...(replay?.world == null ? {} : { replay: replay.world }), ...(ask.goal === null ? {} : { goal: ask.goal }), measure: sourcesOf(wishes) });
  const scene = program.world?.scene ?? null;
  if (scene === null) return { seconds: 0, values: [], events: [], state: '', marks: [], counts: { right: 0, wrong: 0, open: 0, all: 0 }, goal: null, problems: problemWords(program) };
  const diary = new Diary(program, scene);
  const stop = program.onSample(() => diary.look(), () => undefined);
  const seconds = program.runFor(ask.seconds, ask.after, budget);
  diary.look();
  stop();
  const { marks, counts } = marksOf(scene);
  const problems = problemWords(program);
  if (program.ranOut) problems.push(t('pageMotion.layout.scene.run.budget', { t: tidy(seconds), seconds: ask.seconds }));
  return {
    seconds: tidy(seconds), values: valuesOf(program, wishes), events: diary.events, ...(diary.more > 0 ? { moreEvents: diary.more } : {}),
    state: typeof program.env.state === 'string' ? program.env.state : '', marks, counts, goal: program.goalHolds(), problems: [...new Set(problems)]
  };
}

/** The steps of the scene one after the other, each for as long as its time (else two seconds). */
function stepRuns(live: Live | null, fixed: Readonly<Record<string, number>>, wishes: readonly Wanted[], budget: number): TrialStep[] {
  const program = new Program(live, { fixed, measure: sourcesOf(wishes) });
  const scene = program.world?.scene ?? null;
  if (scene === null || !scene.spec.steps.some((s) => s.deeds !== null)) return [];
  program.settle();
  /* As in the app: a scene whose time runs by itself runs, the others stand until a step starts them. */
  if (program.sim?.auto === true) program.act('run');
  const diary = new Diary(program, scene);
  const stop = program.onSample(() => diary.look(), () => undefined);
  const until = Date.now() + budget;
  const out = scene.spec.steps.map((s, i): TrialStep => {
    program.sceneStep(i);
    diary.look();
    if (Date.now() < until) program.goOn(2);
    diary.look();
    return { step: i + 1, say: s.say.length > 80 ? `${s.say.slice(0, 79)}…` : s.say, values: valuesOf(program, wishes), events: diary.take(), state: typeof program.env.state === 'string' ? program.env.state : '' };
  });
  stop();
  return out;
}

/** RUN IT. `live`: the read drawing; `fixed`: the values of this try. */
export function tryScene(live: Live | null, fixed: Readonly<Record<string, number>>, ask: TrialAsk, budget = TRIAL_BUDGET): TrialReport | null {
  if (live?.world?.scene == null) return null;
  const probe = new Program(live, { fixed });
  const wishes = ask.measure.length > 0 ? asked(ask.measure) : ownWishes(probe);
  const problems: string[] = [];
  const begin = oneRun(live, fixed, ask, wishes, null, budget / 2);
  let solution: TrialRun | null = null;
  if (ask.solved !== null) {
    const made = solvedState(live, fixed, ask.solved);
    for (const x of made.problems) problems.push(t('pageMotion.layout.scene.solvedStep', { step: x.step, what: x.what }));
    /* What is measured may only be there once it is built: the list is made anew for the solution. */
    solution = oneRun(live, fixed, ask, ask.measure.length > 0 ? wishes : ownWishes(made.program), made, budget);
  }
  const judged = ask.goal !== null || begin.counts.all > 0 || (solution?.counts.all ?? 0) > 0;
  const holds = (r: TrialRun): boolean => r.goal !== false && r.counts.right === r.counts.all;
  if (judged && solution !== null) {
    if (solution.goal === false) problems.push(t('pageMotion.layout.scene.run.goalMissed', { goal: ask.goal ?? '' }));
    const bad = solution.marks.filter((m) => m.status !== 'right').map((m) => `${m.id}${m.name === undefined ? '' : `.${m.name}`}`);
    if (bad.length > 0) problems.push(t('pageMotion.layout.scene.run.marksMissed', { ids: bad.slice(0, 8).join(', ') }));
  }
  if (judged && solution !== null && holds(begin)) problems.push(t('pageMotion.layout.scene.run.already'));
  const steps = stepRuns(live, fixed, wishes, budget / 2);
  return {
    begin, solution, ...(steps.length === 0 ? {} : { steps }),
    reachable: !judged || solution === null ? null : holds(solution) && !holds(begin),
    problems: [...new Set([...problems, ...begin.problems, ...(solution?.problems ?? [])])]
  };
}

/** What to run, from loose data: a number of seconds, or `{ seconds, after, measure, goal }`. `null`: nothing to run. */
export function readTrial(value: unknown, own: { readonly goal: string | null; readonly solved: SolvedSpec | null; readonly run: number; readonly after: number }): TrialAsk | null {
  const r = typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : { seconds: value };
  const seconds = typeof r.seconds === 'number' && Number.isFinite(r.seconds) && r.seconds > 0 ? r.seconds : own.run;
  if (!(seconds > 0)) return null;
  const after = typeof r.after === 'number' && Number.isFinite(r.after) ? r.after : own.after;
  const one = typeof r.measure === 'string' ? [r.measure] : Array.isArray(r.measure) ? r.measure : [];
  return {
    seconds: Math.min(120, seconds), after: Math.max(0, Math.min(after, seconds)),
    measure: one.filter((x): x is string => typeof x === 'string' && x.trim() !== '' && x.length <= 400),
    goal: typeof r.goal === 'string' && r.goal.trim() !== '' ? r.goal.trim() : own.goal, solved: own.solved
  };
}
