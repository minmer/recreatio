/**
 * 2026-12-22 — A PROGRAM AS AN OBJECT OF THE BENCH (order §6.8, §8.1): lines from a `program` kit, controlling the parts of a scene or a
 * small table. The bench knows nothing of it — it hands over steps of the alphabet and addresses `{ "line": "<id>" }`:
 *
 * <code>
 *   insert   a statement of the stock (`choose: "stock"`) after the chosen line (an opening one brings its `end` along)
 *   set      a value of a place of a line: `{ "set": { "a.s": "s" } }` (a choice, a number, an id, or an expression: `"a.s + 0.5"`)
 *   move     a line up or down (`to`: -1 / 1, "up" / "down", or a line it goes before)
 *   remove   lines (a line address with `group`: only that mark)
 *   mark     lines into a group of the bench · write  a note on a line · connect  two lines (a link of a kind)
 *   run      start / pause / step / reset — the playback of the last fresh run, the working line marked
 *   find     lines whose words contain the query
 *
 * A value place of a line is asked by the bench (`onAsk`: its one ask row, the kits' runner, one entry of undo); `valuesAt` gives a
 * line's values to a tool's expressions (`value: "a.s"`), `running` says whether the playback goes on (run/pause in the header).
 *
 * A program with neither a scene nor a table of its own DRIVES a scene lying beside it on the bench (WB-PROGRAM-13, `beside`,
 * `BenchObject.driven`): its parts are the targets, its fresh run starts from the scene as the learner built it (again after every
 * change of the program or of the scene), and the playback is shown on the scene's own parts — never as the learner's work.
 * </code>
 *
 * After every change the program runs FRESH (in the worker, `programClient.ts`) and the goal lines are judged over that run
 * (`judge`), so lines tick themselves; the page plays the run back in the scene's time.
 */

import { appLang, t as tr } from '../../../../core/i18n';
import type { Address, Ask, BenchMember, BenchObject, BenchView, DrivenObject, DrivenValue, ObjectViewProps, Step, StepName, ToolSpec } from '../benchTypes';
import type { ComponentType } from 'react';
import { compile, isExprError, makeRecord, newEnv, type Val } from '../../expr';
import {
  choicesOf, lineText, newLine, numberLimits, piecesOf, readProgramKits, readProgramSpec, readProgramState, shapeOf, statementsFrom, MAX_LINES,
  type LineShape, type ProgramCondition, type ProgramGoal, type ProgramLine, type ProgramSpec, type ProgramState, type ProgramTarget, type Statement
} from '../../program/programModel';
import { makeHost, namedOf, traceAt, type RunInput, type RunReport, type TraceEntry } from '../../program/programRun';
import { freshRun } from '../../program/programClient';
import { ProgramView } from '../../program/ProgramView';
import { cornered } from './cornered';

const CorneredProgramView = cornered(ProgramView);

export interface ProgramObjectOptions {
  readonly id: string;
  readonly name: string;
  /** The author's `"program"` (scene or table, goal lines, start lines, events, length of a run). */
  readonly spec: unknown;
  /** The statements: `BenchKitSet.statements` (lasting name → raw record), or raw `program` kit documents. */
  readonly statements: ReadonlyMap<string, Readonly<Record<string, unknown>>> | readonly unknown[];
  readonly lang?: string;
  /** How a fresh run is made (the worker by default; the checks run it here). */
  readonly run?: (input: RunInput) => Promise<RunReport>;
  /** Quiet time (ms) after a change before the fresh run. */
  readonly delay?: number;
  /** Another view (default: `ProgramView`). */
  readonly View?: ComponentType<ObjectViewProps>;
}

export interface Playback {
  readonly playing: boolean;
  readonly clock: number;
  readonly entry: TraceEntry | null;
}

export interface ProgramBenchObject extends BenchObject {
  readonly spec: ProgramSpec;
  readonly statements: ReadonlyMap<string, Statement>;
  readonly targets: readonly ProgramTarget[];
  readonly conditions: readonly ProgramCondition[];
  state(): ProgramState;
  shape(): readonly LineShape[];
  /** The last fresh run (`null`: none yet) and whether a newer one is coming. */
  report(): RunReport | null;
  pending(): boolean;
  /** The run of the state as it is now (waits for it). */
  settled(): Promise<RunReport>;
  playback(): Playback;
  /** Does the playback go on now (it stops by itself at the end of the run)? */
  running(): boolean;
  /** The choice of one value place of a line as a tool the bench asks (`onAsk`): chips, or a number starting at `a.<place>`. */
  placeTool(line: string, place: string): ToolSpec | null;
  /** The goal lines judged by the fresh run (the task's, else the spec's). */
  goals(): readonly ProgramGoal[];
  setGoals(goals: readonly ProgramGoal[]): void;
  /** The words of a line (`n` from 1). */
  lineWords(line: ProgramLine): string;
  /** The line last inserted or revealed (the view scrolls to it). */
  focus(): string | null;
  /** What the last Find step found. */
  found(): readonly Address[];
  /** The view's own history (the bench keeps its own through `snapshot`). */
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
}

const ADDR = (object: string, line: string): Address => ({ object, at: { line } });
const lineOf = (a: Address): string | null => (typeof a.at.line === 'string' ? a.at.line : null);
const STEPS: ReadonlySet<StepName> = new Set<StepName>(['insert', 'set', 'move', 'remove', 'mark', 'write', 'connect', 'run', 'find']);
const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000)).replace('.', appLang() === 'en' ? '.' : ',');

export function makeProgramObject(options: ProgramObjectOptions): ProgramBenchObject {
  const lang = options.lang ?? appLang();
  const spec = readProgramSpec(options.spec, lang);
  const statements: Map<string, Statement> = Array.isArray(options.statements)
    ? readProgramKits(options.statements as readonly unknown[], lang)
    : statementsFrom(options.statements as ReadonlyMap<string, Readonly<Record<string, unknown>>>, lang);
  const lineOptions = (Array.isArray((options.spec as { options?: unknown } | null)?.options) ? (options.spec as { options: unknown[] }).options : []).filter((x): x is string => typeof x === 'string');
  /* its own targets (its scene or its table); a program with neither drives the scene beside it (WB-PROGRAM-13) */
  const own = makeHost(spec).targets();
  const ownDrawing = spec.drawing;
  const drives = !(ownDrawing !== null && typeof ownDrawing === 'object' && (ownDrawing as { world?: unknown }).world !== undefined) && spec.table.length === 0;
  let targets: readonly ProgramTarget[] = own;
  const run = options.run ?? freshRun;
  const delay = options.delay ?? 250;
  const id = options.id;

  let state: ProgramState = readProgramState({ lines: spec.lines });
  let goalLines: readonly ProgramGoal[] = spec.goal;
  let last: RunReport | null = null;
  let asked = 0;
  let got = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waiters: ((r: RunReport) => void)[] = [];
  let focused: string | null = null;
  let found: readonly Address[] = [];
  let playing = false;
  let clock = 0;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let tickAt = 0;
  const past: ProgramState[] = [];
  const ahead: ProgramState[] = [];
  const listeners = new Set<() => void>();
  const notify = (): void => { for (const l of [...listeners]) l(); };

  /* -- the scene beside it that it drives (WB-PROGRAM-13) -- */
  let driven: { readonly object: BenchObject; readonly api: DrivenObject; readonly off: () => void; sign: string } | null = null;
  let showing = false;
  /** What the learner built in the scene (its snapshot never holds what the playback shows): a change of it runs the program afresh. */
  const signOf = (api: DrivenObject): string => { try { return JSON.stringify(api.drawing().shot ?? null); } catch { return ''; } };
  const targetsOf = (api: DrivenObject): ProgramTarget[] => {
    const only = new Set(spec.controls);
    let parts: readonly DrivenValue[] = [];
    try { parts = api.parts(); } catch { parts = []; }
    return parts.filter((p) => only.size === 0 || only.has(p.id))
      .map((p) => ({ id: p.id, label: p.label, values: namedOf(spec, p.id, p.kind), unit: p.unit, min: p.min, max: p.max, step: p.step, start: p.value }));
  };
  /** The playback's moment shown on the scene's parts; `unshow`: the scene shows its own state again. */
  const showNow = (): void => {
    if (driven === null) return;
    const entry = traceAt(last?.trace ?? [], clock);
    if (entry === null) return;
    showing = true;
    try { driven.api.show(entry.values); } catch { /* the scene is gone */ }
  };
  const unshow = (): void => {
    if (driven === null || !showing) return;
    showing = false;
    try { driven.api.show(null); } catch { /* the scene is gone */ }
  };

  const stopTicker = (): void => { if (ticker !== null) { clearInterval(ticker); ticker = null; } };
  const tick = (): void => {
    const now = Date.now();
    const before = traceAt(last?.trace ?? [], clock);
    clock += (now - tickAt) / 1000;
    tickAt = now;
    const end = last?.seconds ?? 0;
    /* the end of the playback stays on the scene (as on the lines) until it starts again, is reset, or something changes */
    if (clock >= end) { clock = end; playing = false; stopTicker(); showNow(); notify(); return; }
    if (traceAt(last?.trace ?? [], clock) !== before) { showNow(); notify(); }
  };
  const play = (): void => {
    if (last === null) return;
    if (clock >= last.seconds) clock = 0;
    playing = true;
    tickAt = Date.now();
    showNow();
    if (ticker === null && typeof setInterval !== 'undefined') ticker = setInterval(tick, 50);
  };

  /** Run fresh after a quiet moment; a newer state makes an older answer void. */
  const schedule = (): void => {
    asked += 1;
    const mine = asked;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      /* the scene beside as it stands at this moment (plain data: the worker makes its own copy of it) */
      let scene: RunInput['scene'] = null;
      if (driven !== null) { try { scene = driven.api.drawing(); } catch { scene = null; } }
      const input: RunInput = { spec: { ...spec, goal: goalLines }, statements: [...statements.values()], lines: state.lines, scene };
      run(input).then((r) => {
        if (mine !== asked) return;
        last = r;
        got = mine;
        if (clock > r.seconds) clock = r.seconds;
        const w = waiters;
        waiters = [];
        for (const f of w) f(r);
        notify();
      }, () => { if (mine === asked) { got = mine; notify(); } });
    }, delay);
  };

  const changed = (next: ProgramState, keep = true): void => {
    if (keep) { past.push(state); if (past.length > 100) past.shift(); ahead.length = 0; }
    state = next;
    playing = false;
    stopTicker();
    clock = 0;
    unshow();
    schedule();
    notify();
  };

  /** The learner changed the scene beside (not what the playback shows): its parts again, the playback from the start, a fresh run. */
  const sceneChanged = (): void => {
    if (driven === null) return;
    const now = signOf(driven.api);
    if (now === driven.sign) return;
    driven.sign = now;
    targets = targetsOf(driven.api);
    playing = false;
    stopTicker();
    clock = 0;
    unshow();
    schedule();
    notify();
  };
  /** Drive this scene (`null`: none — its own targets again). */
  const drive = (next: { readonly object: BenchObject; readonly api: DrivenObject } | null): void => {
    if (driven !== null && next !== null && driven.object === next.object) { sceneChanged(); return; }
    if (driven === null && next === null) return;
    if (driven !== null) { unshow(); driven.off(); driven = null; }
    if (next !== null) driven = { ...next, off: next.object.subscribe(sceneChanged), sign: signOf(next.api) };
    targets = driven === null ? own : targetsOf(driven.api);
    playing = false;
    stopTicker();
    clock = 0;
    schedule();
    notify();
  };

  const newId = (): string => {
    const used = new Set(state.lines.map((l) => l.id));
    let n = state.lines.length + 1;
    while (used.has(`l${n}`)) n += 1;
    return `l${n}`;
  };

  const linesIn = (names: Readonly<Record<string, readonly Address[] | number | string>>, key: string): string[] => {
    const v = names[key];
    if (!Array.isArray(v)) return [];
    return (v as readonly Address[]).filter((a) => a.object === id).map(lineOf).filter((x): x is string => x !== null && state.lines.some((l) => l.id === x));
  };
  const scalar = (names: Readonly<Record<string, readonly Address[] | number | string>>, key: string): number | string | null => {
    const v = names[key];
    if (typeof v === 'number' || typeof v === 'string') return v;
    if (v === undefined) {
      const n = Number(key);
      return Number.isFinite(n) && key.trim() !== '' ? n : key;
    }
    return null;
  };

  /** The values of a line as a tool's expressions read them (`a.s`, `a.target`): the values of its places. */
  const valuesOf = (line: ProgramLine): Record<string, number | string> => {
    const out: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(line.v)) if (typeof v === 'number' || typeof v === 'string') out[k] = v;
    return out;
  };

  /**
   * A value of a `set` (an expression of the alphabet, `benchTypes.ts`): a name of the tool (a choice) → its value; a number; a bare
   * word that names nothing (an id: `cars.light`, a condition) → itself; else the expression over the choices and `a` (the line's
   * values: `"a.s + 0.5"`). `null`: no value (a list of places).
   */
  const valueOf = (names: Readonly<Record<string, readonly Address[] | number | string>>, source: string, line: ProgramLine): number | string | null => {
    const named = names[source];
    if (typeof named === 'number' || typeof named === 'string') return named;
    if (named !== undefined) return null;
    const s = source.trim();
    if (s === '') return null;
    const n = Number(s);
    if (Number.isFinite(n)) return n;
    const head = /^[A-Za-z_]\w*/.exec(s)?.[0] ?? '';
    if (/^[A-Za-z_][\w.]*$/.test(s) && head !== 'a' && names[head] === undefined) return s;
    const e = compile(s, { lists: true, known: () => true });
    if (isExprError(e)) return s;
    const env = newEnv();
    for (const [k, v] of Object.entries(names)) {
      if (typeof v === 'number') env[k] = v;
      /* a choice comes as text ("2.5"): a number stays a number */
      else if (typeof v === 'string') env[k] = v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v;
    }
    env.a = makeRecord(valuesOf(line));
    try {
      const r = e.run(env);
      if (typeof r === 'number') return Number.isFinite(r) ? r : null;
      if (typeof r === 'string') return r === '' ? null : r;
    } catch { /* no value */ }
    return null;
  };

  /**
   * A value put into a place: a number (also a choice written as text, "2,5") in the place's limits, a target, a condition or an entry
   * of a written list that exists; a target change resets a named value that the new target does not have. `null`: not a value of
   * this place.
   */
  const setPlace = (line: ProgramLine, place: string, value: number | string): ProgramLine | null => {
    const st = statements.get(line.st);
    const p = st?.places.find((x) => x.name === place);
    if (st === undefined || p === undefined) return null;
    let v: number | string = value;
    if ((p.number || p.choose === 'values') && typeof v === 'string') { const n = Number(v.trim().replace(',', '.')); if (v.trim() === '' || !Number.isFinite(n)) return null; v = n; }
    if (p.choose === 'targets' && !targets.some((x) => x.id === v)) return null;
    if (p.choose === 'conditions' && !spec.conditions.some((x) => x.id === v)) return null;
    if (Array.isArray(p.choose) && !(p.choose as readonly { id: string }[]).some((x) => x.id === String(v))) return null;
    if (typeof v === 'number') {
      const lim = numberLimits(p, line, targets);
      if (lim.min !== null) v = Math.max(lim.min, v);
      if (lim.max !== null) v = Math.min(lim.max, v);
    }
    const next: Record<string, number | string> = { ...line.v, [place]: v };
    if (p.choose === 'targets') {
      for (const q of st.places) {
        if (q.choose !== 'values' || q.of !== place) continue;
        const target = targets.find((x) => x.id === v);
        if (target !== undefined && target.values.length > 0 && !target.values.some((x) => x.value === next[q.name])) next[q.name] = target.values[0]!.value;
      }
    }
    if (Object.keys(next).length === Object.keys(line.v).length && Object.entries(next).every(([k, x]) => line.v[k] === x)) return line;
    return { ...line, v: next };
  };

  const perform = (step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean => {
    if ('insert' in step) {
      const which = scalar(names, step.insert);
      const st = typeof which === 'string' ? statements.get(which) ?? [...statements.values()].find((s) => s.own === which) : undefined;
      if (st === undefined || state.lines.length >= MAX_LINES) return false;
      const after = linesIn(names, step.at ?? 'a').slice(-1)[0];
      const at = after === undefined ? state.lines.length : state.lines.findIndex((l) => l.id === after) + 1;
      const made = newLine(st, newId(), targets, spec.conditions);
      const add: ProgramLine[] = [made];
      if (st.opens) {
        const end = [...statements.values()].find((s) => s.kit === st.kit && s.closes && s.places.length === 0);
        if (end !== undefined) add.push({ ...newLine(end, '', targets, spec.conditions), id: `${made.id}e` });
      }
      const lines = [...state.lines];
      lines.splice(at, 0, ...add);
      focused = made.id;
      changed({ ...state, lines });
      return true;
    }
    if ('set' in step) {
      /* `ok`: a value went into a place (also the value it had: an answer that changes nothing is no failure); `any`: something changed */
      let ok = false;
      let any = false;
      let lines = [...state.lines];
      for (const [key, source] of Object.entries(step.set)) {
        const dot = key.indexOf('.');
        const who = dot < 0 ? 'a' : key.slice(0, dot);
        const place = dot < 0 ? key : key.slice(dot + 1);
        const ids = new Set(linesIn(names, who));
        lines = lines.map((l) => {
          if (!ids.has(l.id)) return l;
          const value = valueOf(names, source, l);
          const n = value === null ? null : setPlace(l, place, value);
          if (n === null) return l;
          ok = true;
          if (n !== l) any = true;
          return n;
        });
      }
      if (any) changed({ ...state, lines });
      return ok;
    }
    if ('move' in step) {
      const ids = linesIn(names, step.move);
      if (ids.length === 0) return false;
      const to = names[step.to];
      const lines = [...state.lines];
      const moving = lines.filter((l) => ids.includes(l.id));
      let rest = lines.filter((l) => !ids.includes(l.id));
      const first = lines.findIndex((l) => l.id === ids[0]);
      let at: number;
      if (Array.isArray(to)) {
        const before = (to as readonly Address[]).map(lineOf).find((x) => x !== null && !ids.includes(x));
        at = before === undefined ? rest.length : rest.findIndex((l) => l.id === before);
      } else {
        const v = scalar(names, step.to);
        const by = v === 'up' ? -1 : v === 'down' ? 1 : typeof v === 'number' ? Math.round(v) : Number(v);
        if (!Number.isFinite(by) || by === 0) return false;
        at = Math.max(0, Math.min(rest.length, first + by));
      }
      if (at < 0) return false;
      rest = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
      if (rest.every((l, i) => l.id === lines[i]!.id)) return false;
      focused = moving[0]!.id;
      changed({ ...state, lines: rest });
      return true;
    }
    if ('remove' in step) {
      const v = names[step.remove];
      if (!Array.isArray(v)) return false;
      const addrs = (v as readonly Address[]).filter((a) => a.object === id);
      const marks = addrs.filter((a) => typeof a.at.group === 'string');
      const gone = new Set(addrs.filter((a) => typeof a.at.group !== 'string').map(lineOf).filter((x): x is string => x !== null));
      if (gone.size === 0 && marks.length === 0) return false;
      changed({
        v: 1,
        lines: state.lines.filter((l) => !gone.has(l.id)),
        marks: state.marks.filter((m) => !gone.has(m.line) && !marks.some((a) => a.at.group === m.group && lineOf(a) === m.line)),
        links: state.links.filter((k) => !gone.has(k.a) && !gone.has(k.b))
      });
      return true;
    }
    if ('mark' in step) {
      const ids = linesIn(names, step.mark);
      const group = scalar(names, step.in);
      if (ids.length === 0 || typeof group !== 'string' || group === '') return false;
      const fields: Record<string, string> = {};
      for (const [k, src] of Object.entries(step.fields ?? {})) { const v = scalar(names, src); if (v !== null) fields[k] = String(v); }
      const add = ids.filter((l) => !state.marks.some((m) => m.group === group && m.line === l)).map((line) => ({ group, line, ...(Object.keys(fields).length === 0 ? {} : { fields }) }));
      if (add.length === 0) return true;
      changed({ ...state, marks: [...state.marks, ...add] });
      return true;
    }
    if ('write' in step) {
      const ids = new Set(linesIn(names, step.write));
      const text = scalar(names, step.text);
      if (ids.size === 0 || text === null) return false;
      const note = String(text).trim().slice(0, 400);
      changed({ ...state, lines: state.lines.map((l) => (ids.has(l.id) ? (note === '' ? { id: l.id, st: l.st, v: l.v } : { ...l, note }) : l)) });
      return true;
    }
    if ('connect' in step) {
      const a = linesIn(names, step.connect[0])[0];
      const b = linesIn(names, step.connect[1])[0];
      if (a === undefined || b === undefined || a === b) return false;
      const kind = step.as === undefined ? '' : String(scalar(names, step.as) ?? '');
      if (state.links.some((k) => ((k.a === a && k.b === b) || (k.a === b && k.b === a)) && k.kind === kind)) return true;
      let n = state.links.length + 1;
      while (state.links.some((k) => k.id === `k${n}`)) n += 1;
      changed({ ...state, links: [...state.links, { id: `k${n}`, a, b, kind }] });
      return true;
    }
    if ('run' in step) {
      if (step.run === 'start') play();
      else if (step.run === 'pause') { playing = false; stopTicker(); }
      else if (step.run === 'reset') { playing = false; stopTicker(); clock = 0; unshow(); }
      else {
        playing = false;
        stopTicker();
        const next = (last?.trace ?? []).find((e) => e.t > clock + 1e-9);
        clock = next?.t ?? last?.seconds ?? 0;
        showNow();
      }
      notify();
      return true;
    }
    if ('find' in step) {
      found = object.find(String(scalar(names, step.find) ?? ''));
      notify();
      return true;
    }
    return false;
  };

  const words = (l: ProgramLine): string => {
    const st = statements.get(l.st);
    return st === undefined ? tr('program.line.unknown', { name: l.st }) : lineText(piecesOf(l, st, targets, spec.conditions, fmt));
  };

  const object: ProgramBenchObject = {
    id, name: options.name, steps: STEPS, runs: true, spec, statements, conditions: spec.conditions,
    /* the targets of now: its own, or the parts of the scene it drives */
    get targets() { return targets; },
    /* 2026-12-24 (SCREEN §3) — its lines begin below the bench's top-left circle and scroll clear of the lower ones */
    View: options.View ?? CorneredProgramView,
    perform,
    valuesAt(at) {
      const l = lineOf(at);
      const line = l === null || at.object !== id || typeof at.at.group === 'string' ? undefined : state.lines.find((x) => x.id === l);
      return line === undefined ? {} : valuesOf(line);
    },
    running: () => playing,
    placeTool(lineId, placeName) {
      const line = state.lines.find((x) => x.id === lineId);
      const st = line === undefined ? undefined : statements.get(line.st);
      const p = st?.places.find((x) => x.name === placeName);
      if (line === undefined || st === undefined || p === undefined) return null;
      const choices = choicesOf(p, line, targets, spec.conditions);
      const lim = numberLimits(p, line, targets);
      const now = line.v[p.name];
      /* the first value: the line's own, read by the kits' runner through `valuesAt` (`a.s`) */
      const first = /^[A-Za-z_]\w*$/.test(p.name) ? `a.${p.name}` : typeof now === 'number' ? now : (lim.min ?? 0);
      const ask: Ask = choices !== null
        ? { name: 'v', label: p.label, choose: choices.map((c) => ({ id: String(c.id), label: c.label })) }
        : {
          name: 'v', label: p.label, number: true, value: first,
          ...(lim.unit === '' ? {} : { unit: lim.unit }), ...(lim.min === null ? {} : { min: lim.min }), ...(lim.max === null ? {} : { max: lim.max }), ...(lim.step === null ? {} : { step: lim.step })
        };
      return {
        id: `place:${p.name}`, label: p.label, icon: st.icon || 'edit', on: ['line'], with: null, when: null, why: '',
        ask: [ask], do: [{ set: { [`a.${p.name}`]: 'v' } }], keep: false, say: '', kit: st.kit
      };
    },
    kindsAt(at) {
      const l = lineOf(at);
      const line = l === null ? undefined : state.lines.find((x) => x.id === l);
      if (line === undefined) return [];
      if (typeof at.at.group === 'string') return ['mark'];
      const st = statements.get(line.st);
      return st === undefined ? ['line'] : ['line', st.own, st.id];
    },
    options(at) {
      const l = lineOf(at);
      const line = l === null ? undefined : state.lines.find((x) => x.id === l);
      if (line === undefined) return [];
      const own = statements.get(line.st)?.options ?? [];
      return [...own, ...lineOptions.filter((x) => !own.includes(x))];
    },
    properties(at) {
      const l = lineOf(at);
      const index = state.lines.findIndex((x) => x.id === l);
      const line = state.lines[index];
      if (line === undefined) return [];
      const st = statements.get(line.st);
      const out = [{ label: tr('program.line.number', { n: index + 1 }), value: words(line) }];
      if (st !== undefined) for (const x of piecesOf(line, st, targets, spec.conditions, fmt)) if ('place' in x) out.push({ label: x.place.label, value: x.shown });
      if (line.note !== undefined) out.push({ label: tr('program.line.note'), value: line.note });
      return out;
    },
    find(query) {
      const q = query.trim().toLocaleLowerCase();
      if (q === '') return [];
      /* 2026-12-22 (KITS, WB-KITS-1) — "1" finds every line, as the contract says (the import check tries the tools on them) */
      if (q === '1') return state.lines.map((l) => ADDR(id, l.id));
      return state.lines.filter((l) => words(l).toLocaleLowerCase().includes(q) || (l.note ?? '').toLocaleLowerCase().includes(q)).map((l) => ADDR(id, l.id));
    },
    reveal(at) { const l = lineOf(at); if (l !== null) { focused = l; notify(); } },
    stock() { return [...statements.values()].map((s) => ({ id: s.id, label: s.label, icon: s.icon, left: null })); },
    linkKinds() { return spec.linkKinds; },
    layers() { return []; },
    members(): readonly BenchMember[] {
      return state.marks.map((m) => ({ group: m.group, at: ADDR(id, m.line), ...(m.fields === undefined ? {} : { fields: m.fields }) }));
    },
    words(at) {
      const l = lineOf(at);
      const index = state.lines.findIndex((x) => x.id === l);
      return index < 0 ? '' : tr('program.line.words', { n: index + 1, words: words(state.lines[index]!) });
    },
    env(view: Pick<BenchView, 'groups' | 'members'>) {
      const names: Record<string, unknown> = { lines: state.lines.length, seconds: last?.seconds ?? 0, stopped: last?.stopped === null || last === null ? 0 : 1, finished: last?.finished === true ? 1 : 0 };
      for (const tg of targets) {
        const v = last?.end[tg.id] ?? tg.start;
        const dot = tg.id.lastIndexOf('.');
        if (dot < 0) names[tg.id] = v;
        else names[tg.id.slice(0, dot)] = makeRecord({ ...((names[tg.id.slice(0, dot)] as { fields?: Record<string, Val> } | undefined)?.fields ?? {}), [tg.id.slice(dot + 1)]: v });
      }
      const fn = (run: (args: readonly Val[]) => Val, min = 1, max = 1) => ({ min, max, run, live: true });
      const functions = new Map<string, unknown>([
        ['uses', fn((args) => state.lines.filter((l) => { const st = statements.get(l.st); return st !== undefined && (st.own === String(args[0]) || st.id === String(args[0])); }).length)],
        ['grouped', fn((args) => { const g = view.groups.find((x) => x.id === String(args[0]) || x.name === String(args[0])); return g === undefined ? 0 : state.marks.filter((m) => m.group === g.id).length; })],
        ['holds', fn((args) => (last?.goals.find((g) => g.id === String(args[0]))?.holds === true ? 1 : 0))]
      ]);
      return { names, functions };
    },
    snapshot() { return JSON.parse(JSON.stringify(state)) as ProgramState; },
    load(raw) { changed(raw === null || raw === undefined ? readProgramState({ lines: spec.lines }) : readProgramState(raw), false); },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    beside(others) {
      if (!drives) return;
      const may = (o: BenchObject): DrivenObject | null => { try { return o.driven?.() ?? null; } catch { return null; } };
      const pick = others.find((o) => o.id !== id && (spec.drive === null || o.id === spec.drive || o.name === spec.drive) && may(o) !== null);
      const api = pick === undefined ? null : may(pick);
      drive(pick === undefined || api === null ? null : { object: pick, api });
    },
    dispose() { stopTicker(); if (timer !== null) clearTimeout(timer); if (driven !== null) { unshow(); driven.off(); driven = null; } listeners.clear(); },
    state: () => state,
    shape: () => shapeOf(state.lines, statements),
    report: () => last,
    pending: () => got !== asked,
    settled: () => (got === asked && last !== null ? Promise.resolve(last) : new Promise((resolve) => { waiters.push(resolve); })),
    playback: () => ({ playing, clock, entry: traceAt(last?.trace ?? [], clock) }),
    goals: () => goalLines,
    setGoals(next) { goalLines = next; schedule(); notify(); },
    lineWords: words,
    focus: () => focused,
    found: () => found,
    undo() { const prev = past.pop(); if (prev === undefined) return false; ahead.push(state); changed(prev, false); return true; },
    redo() { const next = ahead.pop(); if (next === undefined) return false; past.push(state); changed(next, false); return true; },
    canUndo: () => past.length > 0,
    canRedo: () => ahead.length > 0
  };
  schedule();
  return object;
}
