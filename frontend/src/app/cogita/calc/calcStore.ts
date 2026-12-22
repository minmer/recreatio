/**
 * 2026-12-22 — THE LEARNER'S STRIP, KEPT (WORKBENCH-ORDER.md §10.6), the same way as the bench (`benchStore.tsx`):
 *
 * <code>
 *   the device     localStorage `cg-calc:<learner>|<scope>` — every change, right away
 *   the learner    a small place of its own in the progress (`learn.ts`): flow `calc:<scope>`, `at` = when it was written,
 *                  `calc` = the strip. Sealed like every other progress; the younger strip counts. It joins the progress some seconds
 *                  after the last change and goes out with it; at once when an answer is checked or the page is left.
 *   only here      shown to others (a class on the projector): this window only
 * </code>
 *
 * One strip per laboratory (`lab:<worksheet>`), else the strip of the session (`session:<base>`, `lesson:<session>`). A strip larger
 * than `CALC_MAX` is made smaller first (`fitStrip`: oldest ways, then oldest lines — nothing linked breaks).
 */

import { CALC_MAX, CALC_PREFIX, type FlowPosition, type Learner } from '../learn';
import { fitStrip, readStrip, type CalcStrip } from './calcModel';

export interface CalcStore {
  read(scope: string): CalcStrip | null;
  /** `now`: it may leave the browser at once (an answer was checked, the page is left). */
  write(scope: string, strip: CalcStrip, now?: boolean): void;
  flush(): void;
}

const DEVICE = 'cg-calc:';

function local(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Only this browser, per learner (`who`: a short key of the account or the seat; '' — nobody). */
export function deviceCalc(who: string): CalcStore {
  const key = (scope: string) => `${DEVICE}${who}|${scope}`;
  return {
    read: (scope) => {
      try { const raw = local()?.getItem(key(scope)); return raw == null ? null : readStrip(JSON.parse(raw)); } catch { return null; }
    },
    write: (scope, strip) => {
      try { local()?.setItem(key(scope), JSON.stringify(fitStrip(strip, CALC_MAX))); } catch { /* full: the progress keeps it */ }
    },
    flush: () => undefined
  };
}

/** Only this window (shown to a class, tried in the editor). */
export function windowCalc(): CalcStore {
  const kept = new Map<string, CalcStrip>();
  return { read: (scope) => kept.get(scope) ?? null, write: (scope, strip) => { kept.set(scope, strip); }, flush: () => undefined };
}

/** The strip in a place of the learner — `null`: none. */
export function calcOfPosition(pos: FlowPosition | undefined): CalcStrip | null {
  if (pos === undefined || pos.calc === undefined) return null;
  const strip = readStrip(pos.calc);
  return strip === null ? null : { ...strip, at: Math.max(strip.at, pos.at) };
}

/** So long (ms) after the last change the strip goes into the learner's progress. */
const QUIET = 8000;

type Keeps = Pick<Learner, 'progress' | 'keepPosition'> & Partial<Pick<Learner, 'sendPositions'>>;

/** The device and the learner's progress: the younger strip counts; what this device wrote and the progress has not goes there. */
export function learnerCalc(learner: Keeps, who: string, quiet = QUIET): CalcStore {
  const device = deviceCalc(who);
  const waits = new Map<string, CalcStrip>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  const keep = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const [scope, strip0] of [...waits]) {
      waits.delete(scope);
      const flow = `${CALC_PREFIX}${scope}`;
      const had = learner.progress.positions.get(flow);
      const strip = fitStrip(strip0, CALC_MAX);
      /* written elsewhere while this one waited: that one counts */
      if ((had?.at ?? 0) >= strip.at || JSON.stringify(had?.calc) === JSON.stringify(strip)) continue;
      const position: FlowPosition = { flow, step: 'calc', visited: [], at: strip.at, calc: strip };
      void learner.keepPosition(position);
      dirty = true;
    }
  };
  const flush = () => {
    keep();
    if (!dirty) return;
    dirty = false;
    void learner.sendPositions?.().catch(() => undefined);
  };
  return {
    read: (scope) => {
      const here = device.read(scope);
      const there = calcOfPosition(learner.progress.positions.get(`${CALC_PREFIX}${scope}`));
      return there !== null && (here === null || there.at > here.at) ? there : here;
    },
    write: (scope, strip0, now = false) => {
      /* what is written now follows what is kept — also when this device's clock is behind */
      const had = learner.progress.positions.get(`${CALC_PREFIX}${scope}`)?.at ?? 0;
      const strip = strip0.at > had ? strip0 : { ...strip0, at: had + 1 };
      device.write(scope, strip);
      waits.set(scope, strip);
      if (now) { flush(); return; }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(keep, quiet);
      (timer as unknown as { unref?: () => void }).unref?.();
    },
    flush
  };
}
