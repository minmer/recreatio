/* i18n-ignore-file — a test fixture: the page of the typing section of scripts/app-program-check.mjs. */
/**
 * 2026-12-23 — A PYTHON QUESTION ON THE REAL BENCH (package PROGRAM): the real controller (`useBench`), the real frame (`Workbench`),
 * the shipped kits, the real view (`PythonView`); Python is stood in for by a line that answers at once and keeps the code it was
 * given to run.
 *   window.__leave()   unmounts the bench, as leaving the page does
 *   window.__stored    every state the bench gave to be stored (`onState`), in order: the Python object's code, and whether the page
 *                      was being left
 *   window.__ran       the codes the stand-in was given to run
 */
import { useMemo } from 'react';
import { createRoot } from 'react-dom/client';

import { setAppLang } from '../../../src/app/core/i18n';
import { readBenchKits } from '../../../src/app/pages/motion/bench/benchKits';
import type { BenchStateV2 } from '../../../src/app/pages/motion/bench/benchTypes';
import { makePythonObject, type PythonObjectOptions } from '../../../src/app/pages/motion/bench/objects/pythonObject';
import { original } from '../../../src/app/pages/motion/bench/originals';
import { Workbench } from '../../../src/app/pages/motion/bench/ui/Workbench';
import { useBench } from '../../../src/app/pages/motion/bench/useBench';

import '../../../src/app/app.css';
import '../../../src/app/ui/ui.css';
import './python-bench.css';

setAppLang('pl', false);
const w = window as unknown as Record<string, unknown>;
const stored: { code: string; leaving: boolean }[] = [];
const ran: string[] = [];
let leaving = false;
w.__stored = stored;
w.__ran = ran;

const KITS = readBenchKits({ kits: ['bench-program'], lookup: (n: string) => original(n.replace(/^@+/, '').toLowerCase()), lang: 'pl' });
const STARTER = 'def transform(x):\n    return x\n';

/** Python stood in for: every case right, at once; the code it was given kept. */
const line = {
  async ask(message: Record<string, unknown>) {
    const type = String(message.type);
    if (type === 'ready') return { id: '', ok: true as const, result: { ready: true } };
    if (type === 'load') { ran.push(String(message.learner ?? '')); return { id: '', ok: true as const, result: { status: 'ready', questionError: null } }; }
    if (type === 'make') return { id: '', ok: true as const, result: { ok: true, input: '[5]', expected: '[5]' } };
    const input = typeof message.input === 'string' ? message.input : '[5]';
    return { id: '', ok: true as const, result: { ok: true, input, expected: input, got: input, error: null, printed: null } };
  }
} as unknown as PythonObjectOptions['line'];

function Page() {
  const objects = useMemo(() => [makePythonObject({ id: 'py', name: 'Python', line, answer: { task: '', starter: STARTER, createInput: 'c', reference: 'r', cases: 1, tests: [{ input: [1], output: [1] }] } })], []);
  const bench = useBench({
    objects, shown: ['py'], kits: KITS, sign: 'python-typing', memory: '',
    onState: (s: BenchStateV2) => { const o = s.objects.py as { code?: unknown } | null | undefined; stored.push({ code: typeof o?.code === 'string' ? o.code : '', leaving }); }
  });
  w.__bench = bench;
  w.__py = objects[0];
  return (
    <div className="py-host">
      <Workbench bench={bench} />
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(<Page />);
w.__leave = () => { leaving = true; root.unmount(); };
