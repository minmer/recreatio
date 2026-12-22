/**
 * 2026-12-22 — THE WAY TO THE PROGRAM'S WORKER (`program.worker.ts`): one worker per tab, made at the first run. A run that does not
 * come back in time ends the worker (a new one is made next time). Without a worker (Node, an old browser, a worker that fails)
 * the run is done here — it is bounded by its step limit, so it never hangs.
 */

import { runProgram, type RunInput, type RunReport } from './programRun';

type Answer = { readonly id: number; readonly ok: true; readonly report: RunReport } | { readonly id: number; readonly ok: false; readonly error: string };

/** So long (ms) a run may take in the worker. */
const RUN_MS = 10_000;

let worker: Worker | null = null;
let broken = false;
let sequence = 0;
const waiting = new Map<number, { resolve: (r: RunReport) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout>; input: RunInput }>();

function ensure(): Worker | null {
  if (worker !== null) return worker;
  if (broken || typeof Worker === 'undefined' || typeof window === 'undefined') return null;
  try {
    const made = new Worker(new URL('./program.worker.ts', import.meta.url), { type: 'module' });
    made.addEventListener('message', (event: MessageEvent<Answer>) => {
      const one = waiting.get(event.data.id);
      if (one === undefined) return;
      clearTimeout(one.timer);
      waiting.delete(event.data.id);
      if (event.data.ok) one.resolve(event.data.report); else one.reject(new Error(event.data.error));
    });
    made.addEventListener('error', () => { broken = true; drop(); });
    worker = made;
    return made;
  } catch {
    broken = true;
    return null;
  }
}

/** The worker is gone: whoever waits gets the run done here. */
function drop(): void {
  worker?.terminate();
  worker = null;
  const left = [...waiting.values()];
  waiting.clear();
  for (const one of left) { clearTimeout(one.timer); here(one.input).then(one.resolve, one.reject); }
}

const here = (input: RunInput): Promise<RunReport> => new Promise((resolve, reject) => {
  setTimeout(() => { try { resolve(runProgram(input)); } catch (e) { reject(e instanceof Error ? e : new Error(String(e))); } }, 0);
});

/** A FRESH RUN of a program (in the worker when there is one). */
export function freshRun(input: RunInput): Promise<RunReport> {
  const w = ensure();
  if (w === null) return here(input);
  const id = (sequence += 1);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { worker?.terminate(); worker = null; waiting.delete(id); here(input).then(resolve, reject); }, RUN_MS);
    waiting.set(id, { resolve, reject, timer, input });
    try { w.postMessage({ id, input }); } catch { clearTimeout(timer); waiting.delete(id); here(input).then(resolve, reject); }
  });
}
