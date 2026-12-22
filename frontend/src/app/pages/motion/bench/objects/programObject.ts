/**
 * 2026-12-22 — A PROGRAM AS AN OBJECT OF THE BENCH (order §6.8, §8.1): lines from a `program` kit, controlling the parts of a scene or a
 * small table. The bench knows nothing of it — it hands over steps of the alphabet and addresses `{ "line": "<id>" }`:
 *
 * <code>
 *   insert   a statement of the stock (`choose: "stock"`) after the chosen line (an opening one brings its `end` along)
 *   set      a value of a place of a line: `{ "set": { "a.s": "s" } }`
 *   move     a line up or down (`to`: -1 / 1, "up" / "down", or a line it goes before)
 *   remove   lines (a line address with `group`: only that mark)
 *   mark     lines into a group of the bench · write  a note on a line · connect  two lines (a link of a kind)
 *   run      start / pause / step / reset — the playback of the last fresh run, the working line marked
 *   find     lines whose words contain the query
 * </code>
 *
 * After every change the program runs FRESH (in the worker, `programClient.ts`) and the goal lines are judged over that run
 * (`judge`), so lines tick themselves; the page plays the run back in the scene's time.
 */

import { appLang, t as tr } from '../../../../core/i18n';
import type { Address, BenchMember, BenchObject, BenchView, ObjectViewProps, Step, StepName } from '../benchTypes';
import type { ComponentType } from 'react';
import { makeRecord, type Val } from '../../expr';
import {
  lineText, newLine, piecesOf, readProgramKits, readProgramSpec, readProgramState, shapeOf, statementsFrom, MAX_LINES,
  type LineShape, type ProgramCondition, type ProgramGoal, type ProgramLine, type ProgramSpec, type ProgramState, type ProgramTarget, type Statement
} from '../../program/programModel';
import { makeHost, traceAt, type RunInput, type RunReport, type TraceEntry } from '../../program/programRun';
import { freshRun } from '../../program/programClient';
import { ProgramView } from '../../program/ProgramView';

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
  const targets = makeHost(spec).targets();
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

  const stopTicker = (): void => { if (ticker !== null) { clearInterval(ticker); ticker = null; } };
  const tick = (): void => {
    const now = Date.now();
    const before = traceAt(last?.trace ?? [], clock);
    clock += (now - tickAt) / 1000;
    tickAt = now;
    const end = last?.seconds ?? 0;
    if (clock >= end) { clock = end; playing = false; stopTicker(); notify(); return; }
    if (traceAt(last?.trace ?? [], clock) !== before) notify();
  };
  const play = (): void => {
    if (last === null) return;
    if (clock >= last.seconds) clock = 0;
    playing = true;
    tickAt = Date.now();
    if (ticker === null && typeof setInterval !== 'undefined') ticker = setInterval(tick, 50);
  };

  /** Run fresh after a quiet moment; a newer state makes an older answer void. */
  const schedule = (): void => {
    asked += 1;
    const mine = asked;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const input: RunInput = { spec: { ...spec, goal: goalLines }, statements: [...statements.values()], lines: state.lines };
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

  /** A value put into a place: a target change resets a named value that the new target does not have. */
  const setPlace = (line: ProgramLine, place: string, value: number | string): ProgramLine => {
    const st = statements.get(line.st);
    const p = st?.places.find((x) => x.name === place);
    if (st === undefined || p === undefined) return line;
    let v: number | string = value;
    if (p.number && typeof v === 'string') { const n = Number(v.replace(',', '.')); if (!Number.isFinite(n)) return line; v = n; }
    if (typeof v === 'number') { if (p.min !== null) v = Math.max(p.min, v); if (p.max !== null) v = Math.min(p.max, v); }
    const next: Record<string, number | string> = { ...line.v, [place]: v };
    if (p.choose === 'targets') {
      for (const q of st.places) {
        if (q.choose !== 'values' || q.of !== place) continue;
        const target = targets.find((x) => x.id === v);
        if (target !== undefined && target.values.length > 0 && !target.values.some((x) => x.value === next[q.name])) next[q.name] = target.values[0]!.value;
      }
    }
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
      let any = false;
      let lines = [...state.lines];
      for (const [key, source] of Object.entries(step.set)) {
        const dot = key.indexOf('.');
        const who = dot < 0 ? 'a' : key.slice(0, dot);
        const place = dot < 0 ? key : key.slice(dot + 1);
        const value = scalar(names, source);
        if (value === null) continue;
        const ids = new Set(linesIn(names, who));
        lines = lines.map((l) => { if (!ids.has(l.id)) return l; const n = setPlace(l, place, value); if (n !== l) any = true; return n; });
      }
      if (any) changed({ ...state, lines });
      return any;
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
      else if (step.run === 'reset') { playing = false; stopTicker(); clock = 0; }
      else {
        playing = false;
        stopTicker();
        const next = (last?.trace ?? []).find((e) => e.t > clock + 1e-9);
        clock = next?.t ?? last?.seconds ?? 0;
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
    id, name: options.name, steps: STEPS, runs: true, spec, statements, targets, conditions: spec.conditions,
    View: options.View ?? ProgramView,
    perform,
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
    dispose() { stopTicker(); if (timer !== null) clearTimeout(timer); listeners.clear(); },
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
