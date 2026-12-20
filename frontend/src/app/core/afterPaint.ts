/**
 * 2026-12-20 — FIRST SHOW IT, THEN DO THE WORK. Whoever taps wants to see the result at once; what the app has to note down and
 * recompute because of it (the learner's progress, rewards, the map) can wait for the next picture. `afterPaint(work)` runs `work` right
 * after the browser has painted what was just set, and never later than `LATEST` ms.
 * <code>
 *   const later = afterPaint(() => account(...));
 *   later.flush();      // the next tap needs it: now (does nothing when it already ran)
 * </code>
 * Nothing is lost: a page that goes to the background, is left or cannot paint runs the work at once.
 */

export interface AfterPaint {
  /** The work has not run yet. */
  readonly waiting: boolean;
  /** Run it now, if it has not run yet. */
  flush(): void;
}

/** The work waits at most this long for the picture (a busy or throttled browser). */
const LATEST = 250;

const open = new Set<() => void>();
let listening = false;

/** A page that is hidden or left paints nothing any more: everything that waits runs now. */
function listen(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  const all = () => { for (const run of [...open]) run(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') all(); });
  window.addEventListener('pagehide', all);
}

export function afterPaint(work: () => void): AfterPaint {
  let waiting = true;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    if (!waiting) return;
    waiting = false;
    open.delete(run);
    if (frame !== 0) cancelAnimationFrame(frame);
    clearTimeout(timer);
    clearTimeout(latest);
    work();
  };
  const handle: AfterPaint = { get waiting() { return waiting; }, flush: run };
  if (typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.visibilityState === 'hidden') { run(); return handle; }
  listen();
  open.add(run);
  /* The callback of a frame runs BEFORE its picture; a timer set in it runs after. */
  frame = requestAnimationFrame(() => { frame = 0; timer = setTimeout(run, 0); });
  latest = setTimeout(run, LATEST);
  return handle;
}
