/**
 * 2026-12-22 — A PYTHON QUESTION ON THE BENCH (order §8.1, last point): the question's code as an object with a text editor (the
 * editor of `CodeAnswer.tsx`), its cases as the GOAL LINES — every visible example one line „transform(x) → y", the hidden cases one
 * line together. The runner stays as it is (`cogita/python.ts`, `runCode`): `run` and `check` hand it the code, the lines tick from
 * its results. Lines of code can be grouped and noted like words (`{ "line": <n> }`, from 1).
 *
 * 2026-12-23 — TYPING GOES THROUGH THE BENCH: what the learner types stands in the editor at once (`type`, `text`), and becomes the
 * object's code — its stored state — by `commit`: the view does it through the bench (`onDirect`: ONE entry of undo, saved by the
 * bench) after a pause in typing, when the field is left, a tap lands elsewhere, the page is hidden and the view goes
 * (`program/typing.ts`). A run runs what stands in the editor; the steps never commit (a tool undone as a whole would take the typing
 * with it), and loading the same state again keeps what is being typed.
 */

import { t as tr } from '../../../../core/i18n';
import type { CodeTest } from '../../../../cogita/cardBasics';
import { compactJson, hasHidden, runCode, type CodeCase } from '../../../../cogita/python';
import type { Address, BenchMember, BenchObject, BenchView, ObjectViewProps, Step, StepName } from '../benchTypes';
import type { ComponentType } from 'react';
import type { Val } from '../../expr';
import type { ProgramGoal } from '../../program/programModel';
import { PythonView } from '../../program/PythonView';
import { cornered } from './cornered';

const CorneredPythonView = cornered(PythonView);

/** The code question as `cardBasics` has it (`form: "code"`). */
export interface PythonAnswer {
  readonly task: string;
  readonly starter: string;
  readonly createInput: string;
  readonly reference: string;
  readonly cases: number;
  readonly tests?: readonly CodeTest[];
}

export interface PythonRun {
  readonly passed: number;
  readonly total: number;
  readonly status: string;
  readonly error: string | null;
  readonly results: readonly CodeCase[];
}

export interface PythonObjectOptions {
  readonly id: string;
  readonly name: string;
  readonly answer: PythonAnswer;
  /** The way to Python (the checks give a stand-in; default: the worker of this tab). */
  readonly line?: Parameters<typeof runCode>[2];
  readonly seed?: number;
  readonly View?: ComponentType<ObjectViewProps>;
}

export interface PythonBenchObject extends BenchObject {
  readonly answer: PythonAnswer;
  /** The object's code (what is stored and what runs). */
  code(): string;
  /** What the editor shows: the code typed since the last commit, else the object's code. */
  text(): string;
  /** The learner types: it stands in the editor at once, the object's code it becomes only by `commit`. */
  type(code: string): void;
  /** Is something typed that is not yet the object's code? */
  pending(): boolean;
  /** What was typed becomes the object's code (true: the code changed). On a bench only through `onDirect` (`program/typing.ts`). */
  commit(): boolean;
  /** The cases as goal lines (the same language as the bench's goals: `case("example-1")`, `hidden()`). */
  goalLines(): readonly ProgramGoal[];
  /** The last run (`null`: not run since the code changed) and whether one is going on. */
  last(): PythonRun | null;
  running(): boolean;
  /** Run the cases now (what `run` and `check` do). */
  runNow(): Promise<PythonRun>;
}

interface PyState { readonly v: 1; readonly code: string; readonly marks: readonly { readonly group: string; readonly line: number }[]; readonly notes: Readonly<Record<string, string>> }

const STEPS: ReadonlySet<StepName> = new Set<StepName>(['write', 'mark', 'remove', 'run', 'check', 'find']);
const lineNo = (a: Address): number | null => (typeof a.at.line === 'number' && Number.isInteger(a.at.line) && a.at.line >= 1 ? a.at.line : null);

export function makePythonObject(options: PythonObjectOptions): PythonBenchObject {
  const { id, answer } = options;
  const tests = answer.tests ?? [];
  let state: PyState = { v: 1, code: answer.starter, marks: [], notes: {} };
  /* typed since the last commit (null: nothing) — shown in the editor and run, stored only once it is committed */
  let typed: string | null = null;
  let last: PythonRun | null = null;
  /* the code the last run ran: its results stand while the editor shows that code */
  let ran: string | null = null;
  let going: Promise<PythonRun> | null = null;
  const listeners = new Set<() => void>();
  const notify = (): void => { for (const l of [...listeners]) l(); };
  const text = (): string => typed ?? state.code;
  const lines = (): string[] => text().split('\n');
  const type = (code: string): void => {
    if (code === text()) return;
    typed = code === state.code ? null : code;
    if (code !== ran) last = null;
    notify();
  };
  const commit = (): boolean => {
    if (typed === null) return false;
    const next = typed;
    typed = null;
    if (next === state.code) return false;
    state = { ...state, code: next };
    if (next !== ran) last = null;
    notify();
    return true;
  };

  const goalLines = (): ProgramGoal[] => [
    ...tests.map((x, i): ProgramGoal => ({ id: `example-${i + 1}`, label: tr('program.python.case', { n: i + 1, input: compactJson(x.input, 60), expected: compactJson(x.output, 60) }), when: `case("example-${i + 1}")`, close: null })),
    ...(hasHidden(answer) ? [{ id: 'hidden', label: tr('program.python.hidden', { n: Math.max(1, Math.round(answer.cases || 5)) }), when: 'hidden()', close: null }] : [])
  ];

  const runNow = (): Promise<PythonRun> => {
    if (going !== null) return going;
    /* what stands in the editor runs (typed or not yet committed: a run never waits for a pause in typing) */
    const code = text();
    going = runCode({ createInput: answer.createInput, reference: answer.reference, learner: code, cases: answer.cases, seed: options.seed ?? 7, tests }, undefined, options.line)
      .then((r) => {
        const out: PythonRun = { passed: r.passed, total: r.total, status: r.status, error: r.error, results: r.results };
        if (text() === code) { last = out; ran = code; }
        return out;
      })
      .finally(() => { going = null; notify(); });
    notify();
    return going;
  };

  const caseOk = (name: string): boolean => {
    const m = /^(example|hidden)-(\d+)$/.exec(name);
    if (m === null) return false;
    return last?.results.some((r) => r.kind === m[1] && r.n === Number(m[2]) && r.ok) === true;
  };

  const words = (n: number): string => (lines()[n - 1] ?? '').trim();

  const perform = (step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean => {
    const at = (key: string): number[] => {
      const v = names[key];
      return Array.isArray(v) ? (v as readonly Address[]).filter((a) => a.object === id).map(lineNo).filter((x): x is number => x !== null && x <= lines().length) : [];
    };
    const scalar = (key: string): string | number | null => { const v = names[key]; return typeof v === 'string' || typeof v === 'number' ? v : v === undefined ? key : null; };
    if ('write' in step) {
      const text = scalar(step.text);
      if (text === null) return false;
      const where = at(step.write);
      if (where.length === 0) { state = { ...state, code: String(text) }; typed = null; last = null; notify(); return true; }
      const notes = { ...state.notes };
      for (const n of where) { if (String(text).trim() === '') delete notes[n]; else notes[n] = String(text).slice(0, 400); }
      state = { ...state, notes };
      notify();
      return true;
    }
    if ('mark' in step) {
      const group = scalar(step.in);
      const where = at(step.mark);
      if (typeof group !== 'string' || where.length === 0) return false;
      state = { ...state, marks: [...state.marks, ...where.filter((n) => !state.marks.some((m) => m.group === group && m.line === n)).map((line) => ({ group, line }))] };
      notify();
      return true;
    }
    if ('remove' in step) {
      const v = names[step.remove];
      if (!Array.isArray(v)) return false;
      const gone = (v as readonly Address[]).filter((a) => a.object === id && typeof a.at.group === 'string');
      state = { ...state, marks: state.marks.filter((m) => !gone.some((a) => a.at.group === m.group && lineNo(a) === m.line)) };
      notify();
      return gone.length > 0;
    }
    if ('run' in step && (step.run === 'pause' || step.run === 'reset')) return true;
    if ('run' in step || 'check' in step) { void runNow(); return true; }
    if ('find' in step) return true;
    return false;
  };

  const object: PythonBenchObject = {
    id, name: options.name, answer, steps: STEPS, runs: true,
    /* 2026-12-24 (SCREEN §3) — its lines begin below the bench's top-left circle and scroll clear of the lower ones */
    View: options.View ?? CorneredPythonView,
    perform,
    kindsAt: (a) => (lineNo(a) !== null ? (typeof a.at.group === 'string' ? ['mark'] : ['line', 'code']) : typeof a.at.case === 'string' ? ['case'] : []),
    options: () => [],
    properties: (a) => { const n = lineNo(a); return n === null ? [] : [{ label: tr('program.line.number', { n }), value: words(n) }, ...(state.notes[n] === undefined ? [] : [{ label: tr('program.line.note'), value: state.notes[n]! }])]; },
    find: (q) => { const s = q.trim().toLocaleLowerCase(); return s === '' ? [] : lines().flatMap((l, i) => (l.toLocaleLowerCase().includes(s) ? [{ object: id, at: { line: i + 1 } }] : [])); },
    reveal: () => undefined,
    stock: () => [],
    linkKinds: () => [],
    layers: () => [],
    members: (): readonly BenchMember[] => state.marks.map((m) => ({ group: m.group, at: { object: id, at: { line: m.line } } })),
    words: (a) => { const n = lineNo(a); return n === null ? '' : tr('program.python.line', { n, words: words(n) }); },
    env(view: Pick<BenchView, 'groups' | 'members'>) {
      void view;
      const hidden = last?.results.filter((r) => r.kind === 'hidden') ?? [];
      const fn = (run: (args: readonly Val[]) => Val, min = 0, max = 0) => ({ min, max, run, live: true });
      return {
        names: { passed: last?.passed ?? 0, total: last?.total ?? 0 },
        functions: new Map<string, unknown>([
          ['case', fn((args) => (caseOk(String(args[0])) ? 1 : 0), 1, 1)],
          ['hidden', fn(() => (hidden.length > 0 && hidden.every((r) => r.ok) ? 1 : 0))]
        ])
      };
    },
    snapshot: () => JSON.parse(JSON.stringify(state)) as PyState,
    load(raw) {
      const o = typeof raw === 'object' && raw !== null ? raw as Partial<PyState> : {};
      const next: PyState = { v: 1, code: typeof o.code === 'string' ? o.code : answer.starter, marks: Array.isArray(o.marks) ? o.marks.filter((m) => typeof m?.group === 'string' && typeof m.line === 'number') : [], notes: typeof o.notes === 'object' && o.notes !== null ? { ...o.notes } : {} };
      /* the same state again (the bench undoes a failed tool as a whole): what is being typed stays */
      if (JSON.stringify(next) === JSON.stringify(state)) return;
      state = next;
      typed = null;
      last = null;
      ran = null;
      notify();
    },
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    dispose() { listeners.clear(); },
    code: () => state.code,
    text,
    type,
    pending: () => typed !== null,
    commit,
    goalLines,
    last: () => last,
    running: () => going !== null,
    runNow
  };
  return object;
}
