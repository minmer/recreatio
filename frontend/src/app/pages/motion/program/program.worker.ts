/**
 * 2026-12-22 — THE WORKER OF A PROGRAM (`programClient.ts` asks): the fresh run of a program with its scene, away from the page — a
 * program that goes round without waiting is stopped by its step limit here, the page never stands still. `workerWindow` first (see
 * `scene/solver.worker.ts`).
 */
import '../scene/workerWindow';
import { runProgram, type RunInput } from './programRun';

self.addEventListener('message', (event: MessageEvent<{ readonly id: number; readonly input: RunInput }>) => {
  const { id, input } = event.data;
  try {
    self.postMessage({ id, ok: true, report: runProgram(input) });
  } catch (e) {
    self.postMessage({ id, ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});
export {};
