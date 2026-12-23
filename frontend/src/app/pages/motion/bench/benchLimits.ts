/**
 * 2026-12-23 (FRAME, WB-FRAME-27) — HOW MUCH OF A BENCH IS KEPT: a store reads at most this much of a stored state
 * (`cogita/benchStore.tsx`, `readBenchState`), and the bench writes no more than that (`useBench`, `save`) — what is written is what
 * comes back. Pure, no imports: the store and the controller both read it.
 */
export const BENCH_LIMITS = {
  /** Objects of one bench (the ones on it first, then those kept of objects not on it now). */
  objects: 16,
  /** The length of an object's id and of a task's id. */
  id: 120,
  /** Groups in the registry. */
  groups: 64,
  /** Tasks done on the bench. */
  done: 200
} as const;
