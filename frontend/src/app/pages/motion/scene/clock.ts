/**
 * 2026-12-20 — HOW LONG THE SCENES OF ONE CHECK MAY COMPUTE TOGETHER. An import with forty circuits runs every one of them to say
 * whether its solution works — in the browser that would hold the page, in the service (an interpreter, some fifty times slower) the
 * check would run out of time and say nothing at all. So a check sets a limit; a run that does not fit stops, and the check says
 * which scenes it could not try. Without a limit (the app, a learner's answer) nothing is cut.
 */

let left = Infinity;
let cut = 0;

/** What is left for running scenes (ms). */
export const runsLeft = (): number => left;
/** How many runs were stopped or not begun so far — compared before and after. */
export const runsCut = (): number => cut;

/** The limit for everything from here on (the service: one check, one engine). */
export function limitRuns(ms: number): void { left = ms; }

/** `work` may use at most so many ms (and never more than is left anyway). */
export function withinRuns<T>(ms: number, work: () => T): T {
  const before = left;
  left = Math.min(before, ms);
  const begun = left;
  try { return work(); } finally { left = before === Infinity ? Infinity : before - (begun - left); }
}

export function spendRun(ms: number, stopped: boolean): void {
  left -= ms;
  if (stopped) cut += 1;
}
