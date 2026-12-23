/**
 * 2026-12-22 — A PROGRAM RUNS IN THE TIME OF THE SCENE (order §8.1): line after line until a line waits, then the scene's time goes
 * on by one step, and so on — the same on every device, because the clock is the scene's, never the wall's.
 *
 * <code>
 *   host        what the program controls: the parts of a scene (`SceneHost`, a value of a part: `cars.light`) or a small table
 *   step limit  at most `steps` statements in a run; at most `INSTANT` statements without the time going on — a program that
 *               never waits is STOPPED with a reason (`stopped`), it never freezes a screen
 *   trace       every moment the working line or a value changed: the page plays it back and marks the working line
 *   goals       the goal lines (`scene/goal.ts` language, `measure.ts` words: `happened`, `high`, `since` …) judged over the run
 * </code>
 *
 * `runProgram` is the fresh run without a screen: for the lines ticking after every change, for grading and trials. It runs in the
 * worker (`program.worker.ts`, asked by `programClient.ts`) and in Node (the checks). Pure apart from the scene engine it drives.
 */

import { t } from '../../../core/i18n';
import { compile, isExprError, makeRecord, newEnv, toNum, truth, type Env, type Expr, type Val } from '../expr';
import { drawingOf } from '../drawing';
import { Program } from '../liveRun';
import type { Live } from '../liveModel';
import { readShot, type Thing } from '../liveThings';
import { MEASURES, Measures } from '../scene/measure';
import { readLines, readProgramKits, readProgramSpec, shapeOf, wordsIn, type NamedValue, type ProgramLine, type ProgramSpec, type ProgramTarget, type Statement } from './programModel';

/** Statements in one instant before the program counts as one that never waits. */
export const INSTANT = 500;
/** So many trace entries at most (a long run of a fast program is cut, the goals still see all of it). */
const MAX_TRACE = 4000;

/* -- what a program controls ------------------------------------------------------------------------------------------- */

export interface ProgramHost {
  targets(): readonly ProgramTarget[];
  read(id: string): number;
  set(id: string, value: number): boolean;
  /** The scene's own time goes on by `dt` (a scene without a clock: nothing). */
  tick(dt: number): void;
  /** The names a goal or a condition reads: a part as a record (`cars.light`), a table entry as a name. */
  publish(env: Env): void;
  /** Problems of the scene (a broken expression of the drawing), for the author. */
  problems(): readonly string[];
}

const numOf = (s: string | null): number | null => (s !== null && /^-?\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null);

/** The named values of a part's value: written for the part (`cars.light`), else for its kind (`ampel.light`). */
export const namedOf = (spec: Pick<ProgramSpec, 'named'>, id: string, kind: string): readonly NamedValue[] => {
  const prop = id.slice(id.lastIndexOf('.') + 1);
  return spec.named[id] ?? spec.named[`${kind}.${prop}`] ?? [];
};

/** The parts of a scene as the program sees them: its own drawing, or (WB-PROGRAM-13) the scene beside it as the learner built it. */
class SceneHost implements ProgramHost {
  private readonly program: Program;
  private readonly list: ProgramTarget[] = [];
  private running = false;

  /** `live`: the drawing's scene as read (`drawingOf(…).live`, also a copy made in a worker); `shot`: the learner's world to lay on it. */
  constructor(live: Live | null, spec: Pick<ProgramSpec, 'controls' | 'named'>, shot: unknown = null) {
    this.program = new Program(live);
    this.program.settle();
    const built = shot === null ? null : readShot(shot);
    if (built !== null) this.program.workshop?.load(built);
    const world = this.program.world;
    if (world === null) return;
    const only = new Set(spec.controls);
    for (const t of world.ordered() as readonly Thing[]) {
      if (t.ends !== null || t.tray) continue;
      const words = (t.data.text ?? '') || world.spec.things.find((s) => s.id === t.id)?.text || t.kind.spec.label || t.id;
      const props = [...t.kind.props.values()].filter((p) => !p.spec.quiet);
      for (const p of props) {
        const id = `${t.id}.${p.spec.name}`;
        if (only.size > 0 && !only.has(id)) continue;
        this.list.push({
          id, label: props.length === 1 ? words : `${words} · ${p.spec.label || p.spec.name}`, values: namedOf(spec, id, t.kind.spec.name), unit: p.spec.unit,
          min: numOf(p.spec.min), max: numOf(p.spec.max), step: p.spec.step, start: toNum(t.env[p.spec.name] ?? 0)
        });
      }
    }
  }

  targets(): readonly ProgramTarget[] { return this.list; }

  private split(id: string): { t: Thing; prop: string } | null {
    const at = id.lastIndexOf('.');
    const t = at < 0 ? undefined : this.program.world?.get(id.slice(0, at));
    return t === undefined ? null : { t, prop: id.slice(at + 1) };
  }

  read(id: string): number {
    const s = this.split(id);
    return s === null ? 0 : toNum(s.t.env[s.prop] ?? 0);
  }

  set(id: string, value: number): boolean {
    const s = this.split(id);
    if (s === null || this.program.world === null || !Number.isFinite(value)) return false;
    const changed = this.program.world.setProp(s.t, s.prop, value, 'rule');
    if (changed) this.program.settle();
    return true;
  }

  tick(dt: number): void {
    if (this.program.sim === null) return;
    if (!this.running) { this.program.act('run'); this.running = true; }
    this.program.goOn(dt);
  }

  publish(env: Env): void {
    const world = this.program.world;
    if (world === null) return;
    for (const t of world.ordered() as readonly Thing[]) {
      const own: Record<string, Val> = {};
      for (const [k, v] of Object.entries(t.env)) if (typeof v === 'number' || typeof v === 'string') own[k] = v;
      env[t.id] = makeRecord(own);
    }
  }

  problems(): readonly string[] { return this.program.problems.map((p) => `${p.where}: ${p.error}`); }
}

/** Without a scene: the small table of values. */
class TableHost implements ProgramHost {
  private readonly values = new Map<string, number>();
  constructor(private readonly list: readonly ProgramTarget[]) { for (const t of list) this.values.set(t.id, t.start); }
  targets(): readonly ProgramTarget[] { return this.list; }
  read(id: string): number { return this.values.get(id) ?? 0; }
  set(id: string, value: number): boolean {
    const t = this.list.find((x) => x.id === id);
    if (t === undefined || !Number.isFinite(value)) return false;
    let v = value;
    if (t.min !== null) v = Math.max(t.min, v);
    if (t.max !== null) v = Math.min(t.max, v);
    this.values.set(id, v);
    return true;
  }
  tick(): void { /* a table has no time of its own */ }
  publish(env: Env): void { for (const [k, v] of this.values) env[k] = v; }
  problems(): readonly string[] { return []; }
}

/** A scene beside the program as plain data (`DrivenObject.drawing`): the drawing's `live` and the learner's world shot. */
export interface BesideScene { readonly live: unknown; readonly shot: unknown }

/** The host of a program: the scene beside it (WB-PROGRAM-13), its own scene, or its table. */
export function makeHost(spec: Pick<ProgramSpec, 'drawing' | 'table' | 'controls' | 'named'>, beside: BesideScene | null = null): ProgramHost {
  if (beside !== null) return new SceneHost((beside.live ?? null) as Live | null, spec, beside.shot ?? null);
  const d = spec.drawing;
  return d !== null && typeof d === 'object' && (d as { world?: unknown }).world !== undefined ? new SceneHost(drawingOf(d).live, spec) : new TableHost(spec.table);
}

/* -- the run ----------------------------------------------------------------------------------------------------------- */

export interface TraceEntry {
  readonly t: number;
  /** The working line (its index; -1: the program has ended). */
  readonly line: number;
  readonly values: Readonly<Record<string, number>>;
}

export type StopReason =
  /** Statements in one instant without the time going on: the line where it happened, the loop it went round. */
  | { readonly kind: 'noWait'; readonly line: number; readonly loop: number }
  | { readonly kind: 'steps'; readonly line: number; readonly steps: number };

export interface GoalResult {
  readonly id: string;
  /** `null`: the line cannot be read (then `error` says why). */
  readonly holds: boolean | null;
  readonly close: boolean | null;
  readonly error: string | null;
}

export interface RunReport {
  readonly seconds: number;
  readonly steps: number;
  /** The program reached its last line (it does not go round for ever). */
  readonly finished: boolean;
  readonly stopped: StopReason | null;
  readonly trace: readonly TraceEntry[];
  readonly goals: readonly GoalResult[];
  /** The values at the end. */
  readonly end: Readonly<Record<string, number>>;
  /** Lines the run could not do (a statement that is not in the kits, an expression that cannot be read). */
  readonly skipped: readonly number[];
  readonly problems: readonly string[];
}

export interface RunInput {
  readonly spec: ProgramSpec;
  readonly statements: readonly Statement[];
  readonly lines: readonly ProgramLine[];
  /** Override of the run's length (seconds). */
  readonly seconds?: number;
  /** 2026-12-23 (WB-PROGRAM-13) — the scene beside the program on the bench, as the learner built it: the program drives that one. */
  readonly scene?: BesideScene | null;
}

interface Frame { readonly open: number; left: number; readonly loop: boolean }

/** The fresh run: from the beginning, for `seconds` of the scene's time. */
export function runProgram(input: RunInput): RunReport {
  const { spec, lines } = input;
  const statements = new Map(input.statements.map((s) => [s.id, s]));
  const host = makeHost(spec, input.scene ?? null);
  const targets = host.targets();
  const targetIds = new Set(targets.map((t) => t.id));
  const shape = shapeOf(lines, statements);
  const env: Env = newEnv();
  env.t = 0;
  host.publish(env);
  const known = (): Set<string> => new Set(Object.keys(env));
  const measures = new Measures(env);
  const measureOpt = { arity: MEASURES, make: (name: string, args: readonly ((e: Env) => Val)[], nested: boolean) => measures.make(name, args, nested, () => [env]) };
  const problems: string[] = [...host.problems()];
  const skipped = new Set<number>();

  /* Expressions of the statements, compiled once per line: their names are the places (a target place: its value now). */
  const cache = new Map<string, Expr | null>();
  const exprOf = (i: number, source: string, names: readonly string[]): Expr | null => {
    const key = `${i}\u0000${source}`;
    if (cache.has(key)) return cache.get(key)!;
    const all = new Set([...names, ...known()]);
    const made = compile(source, { known: (n) => all.has(n), lists: true });
    const out = isExprError(made) ? null : made;
    if (out === null) skipped.add(i);
    cache.set(key, out);
    return out;
  };
  /** The values of a line's places as names: a target place reads the target now; a condition place is its condition. */
  const namesOf = (line: ProgramLine, st: Statement): Env => {
    const own: Env = Object.assign(Object.create(env) as Env, {});
    for (const p of st.places) {
      const v = line.v[p.name];
      if (v === undefined) continue;
      if (p.choose === 'targets' && typeof v === 'string') own[p.name] = targetIds.has(v) ? host.read(v) : 0;
      else if (p.choose === 'conditions' && typeof v === 'string') {
        const c = spec.conditions.find((x) => x.id === v);
        const e = c === undefined ? null : exprOf(-1, c.when, []);
        own[p.name] = e === null ? 0 : (truth(e.run(env)) ? 1 : 0);
      } else own[p.name] = v;
    }
    return own;
  };
  const value = (i: number, source: string, line: ProgramLine, st: Statement): Val | null => {
    const e = exprOf(i, source, st.places.map((p) => p.name));
    return e === null ? null : e.run(namesOf(line, st));
  };

  /* The goal lines and the conditions, compiled with the words that look back over time. */
  const goals = spec.goal.map((g) => {
    const one = (source: string | null): Expr | string | null => {
      if (source === null) return null;
      const made = compile(source, { known: (n) => known().has(n), lists: true, measure: measureOpt });
      return isExprError(made) ? made.error : made;
    };
    return { id: g.id, when: one(g.when), close: one(g.close) };
  });

  const values = (): Record<string, number> => Object.fromEntries(targets.map((t) => [t.id, host.read(t.id)]));
  const trace: TraceEntry[] = [];
  let last = '';
  const note = (t: number, line: number) => {
    const v = values();
    const key = `${line}|${JSON.stringify(v)}`;
    if (key === last || trace.length >= MAX_TRACE) return;
    last = key;
    trace.push({ t: Math.round(t * 1e6) / 1e6, line, values: v });
  };

  let pc = 0;
  let wake = 0;
  let steps = 0;
  let stopped: StopReason | null = null;
  const frames: Frame[] = [];
  const events = [...spec.events].sort((a, b) => a.at - b.at);
  const seconds = Math.max(spec.dt, Math.min(600, input.seconds ?? spec.seconds));
  const dt = spec.dt;

  /** Close the block at `close` (an `end`, or the end of the program for a block left open). */
  const closeBlock = (): void => {
    const top = frames[frames.length - 1];
    if (top === undefined) { pc += 1; return; }
    top.left -= 1;
    if (top.loop && top.left > 0) { pc = top.open + 1; return; }
    frames.pop();
    pc = top.open >= 0 && shape[top.open]!.match < lines.length ? shape[top.open]!.match + 1 : lines.length;
  };

  /** Run lines until one waits (or the program ends) — at time `t`. */
  const instant = (t: number): void => {
    if (t + 1e-9 < wake) return;
    let here = 0;
    for (;;) {
      if (pc >= lines.length && frames.length === 0) { working = -1; return; }
      here += 1;
      steps += 1;
      const at = Math.min(pc, lines.length - 1);
      if (here > INSTANT) {
        const loop = [...frames].reverse().find((f) => f.loop)?.open ?? at;
        stopped = { kind: 'noWait', line: at, loop };
        working = at;
        return;
      }
      if (steps > spec.steps) { stopped = { kind: 'steps', line: at, steps: spec.steps }; working = at; return; }
      /* Blocks left open close at the end of the program. */
      if (pc >= lines.length) { closeBlock(); continue; }
      const line = lines[pc]!;
      const st = statements.get(line.st);
      const sh = shape[pc]!;
      if (st === undefined || sh.problem === 'lonelyEnd' || sh.problem === 'lonelyOtherwise') { if (st === undefined) skipped.add(pc); pc += 1; continue; }
      let waited = false;
      let moved = false;
      for (const s of st.do) {
        if ('set' in s) {
          const target = line.v[s.set];
          const v = value(pc, s.to, line, st);
          if (typeof target === 'string' && v !== null) host.set(target, toNum(v)); else skipped.add(pc);
        } else if ('wait' in s) {
          const v = value(pc, s.wait, line, st);
          const secs = v === null ? 0 : Math.max(0, toNum(v));
          if (secs > 0) { wake = t + secs; waited = true; }
        } else if ('until' in s) {
          const v = value(pc, s.until, line, st);
          if (v === null || !truth(v)) { working = pc; return; }
        } else if ('repeat' in s) {
          const always = s.repeat.trim() === 'always';
          const n = always ? Infinity : Math.floor(toNum(value(pc, s.repeat, line, st) ?? 0));
          if (!(n >= 1)) { pc = sh.match >= lines.length ? lines.length : sh.match + 1; moved = true; break; }
          frames.push({ open: pc, left: n, loop: true });
        } else if ('if' in s) {
          const v = value(pc, s.if, line, st);
          if (v !== null && truth(v)) frames.push({ open: pc, left: 1, loop: false });
          else if (sh.split >= 0) { frames.push({ open: pc, left: 1, loop: false }); pc = sh.split + 1; moved = true; break; }
          else { pc = sh.match >= lines.length ? lines.length : sh.match + 1; moved = true; break; }
        } else if ('otherwise' in s) {
          /* Coming from the true branch: on to the end of the block (which closes it). */
          const open = sh.match;
          const end = open >= 0 ? shape[open]!.match : lines.length;
          if (end >= lines.length) { frames.pop(); pc = lines.length; } else pc = end;
          moved = true;
          break;
        } else if ('end' in s) {
          closeBlock();
          moved = true;
          break;
        }
      }
      const was = pc;
      if (!moved) pc += 1;
      if (waited) { working = was; return; }
    }
  };

  let t = 0;
  let next = 0;
  let working = lines.length === 0 ? -1 : 0;
  measures.reset();
  const ticks = Math.floor(seconds / dt + 1e-9);
  for (let k = 0; k <= ticks; k += 1) {
    t = Math.round(k * dt * 1e6) / 1e6;
    env.t = t;
    while (next < events.length && events[next]!.at <= t + 1e-9) { for (const [id, v] of Object.entries(events[next]!.set)) host.set(id, v); next += 1; }
    instant(t);
    host.publish(env);
    measures.sample();
    note(t, working);
    if (stopped !== null) break;
    host.tick(dt);
  }
  const ended = Math.min(t, seconds);
  host.publish(env);
  const judge = (e: Expr | string | null): { v: boolean | null; error: string | null } => {
    if (e === null) return { v: null, error: null };
    if (typeof e === 'string') return { v: null, error: e };
    try { return { v: truth(e.run(env)), error: null }; } catch (x) { return { v: null, error: x instanceof Error ? x.message : String(x) }; }
  };
  return {
    seconds: Math.round(ended * 1e6) / 1e6, steps, finished: stopped === null && pc >= lines.length && frames.length === 0,
    stopped, trace, end: values(), skipped: [...skipped].filter((i) => i >= 0).sort((a, b) => a - b), problems,
    goals: goals.map((g) => {
      const w = judge(g.when);
      const c = judge(g.close);
      return { id: g.id, holds: w.v, close: c.v, error: w.error ?? c.error };
    })
  };
}

/** The entry of the trace at a moment of the playback. */
export function traceAt(trace: readonly TraceEntry[], t: number): TraceEntry | null {
  let lo = 0;
  let hi = trace.length - 1;
  if (hi < 0) return null;
  if (t < trace[0]!.t) return trace[0]!;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (trace[mid]!.t <= t + 1e-9) lo = mid; else hi = mid - 1;
  }
  return trace[lo]!;
}

/** The goal lines that hold, of all (`n of m works`). */
export const goalCount = (r: RunReport): { readonly ok: number; readonly of: number } => ({ ok: r.goals.filter((g) => g.holds === true).length, of: r.goals.length });

/**
 * A KIT PROVES ITSELF (order §4.5): the `runs` of a `program` kit (beside the bench's `trials` of tools, `kitTrials.ts`, which cannot wait for a run) — a small table or scene, lines, and what must come out (the values
 * at the end, a goal line that holds or not, a stop). They run when the kit is brought in or changed; `ok: false` names why.
 */
export function kitTrials(kit: unknown, lang: string): { readonly name: string; readonly ok: boolean; readonly why: string }[] {
  const statements = [...readProgramKits([kit], lang).values()];
  const raw = typeof kit === 'object' && kit !== null ? (kit as { runs?: unknown }).runs : undefined;
  return (Array.isArray(raw) ? raw : []).map((one, i) => {
    const o = typeof one === 'object' && one !== null ? one as Record<string, unknown> : {};
    const expect = typeof o.expect === 'object' && o.expect !== null ? o.expect as Record<string, unknown> : {};
    const goals = Array.isArray(expect.goal) ? expect.goal as { when?: unknown; holds?: unknown }[] : [];
    const spec = readProgramSpec({ ...o, goal: goals.map((g, k) => ({ id: `t${k + 1}`, when: g.when })) }, lang);
    const lines = readLines(o.lines);
    const r = runProgram({ spec, statements, lines });
    const why: string[] = [];
    /* 2026-12-23 — a line of a statement the kit does not have is named first (else it only shows as a wrong value at the end) */
    const own = new Set(statements.map((s) => s.id));
    for (const name of new Set(lines.map((l) => l.st).filter((st) => !own.has(st)))) why.push(t('benchKits.trial.unknownStatement', { name }));
    const end = typeof expect.end === 'object' && expect.end !== null ? expect.end as Record<string, unknown> : {};
    for (const [k, v] of Object.entries(end)) if (r.end[k] !== v) why.push(`${k} = ${r.end[k]} ≠ ${String(v)}`);
    goals.forEach((g, k) => { if (typeof g.holds === 'boolean' && r.goals[k]?.holds !== g.holds) why.push(`goal ${String(g.when)}: ${String(r.goals[k]?.holds)}`); });
    const stop = typeof expect.stopped === 'string' ? expect.stopped : null;
    if ((r.stopped?.kind ?? null) !== stop) why.push(`stopped: ${r.stopped?.kind ?? 'no'} ≠ ${stop ?? 'no'}`);
    return { name: wordsIn(o.name, lang) || String(i + 1), ok: why.length === 0, why: why.join('; ') };
  });
}

/** `toNum` re-exported for the view. */
export { toNum };
