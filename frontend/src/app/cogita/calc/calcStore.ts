/**
 * 2026-12-22 — THE LEARNER'S STRIP, KEPT (WORKBENCH-ORDER.md §10.6), the same way as the bench (`benchStore.tsx`):
 *
 * <code>
 *   the device     localStorage `cg-calc:<learner>|<scope>` — every change, right away
 *   the learner    a small place of its own in the progress (`learn.ts`): flow `calc:<scope>`, `at` = when it was written,
 *                  `calc` = the strip. Sealed like every other progress; the younger strip counts. It joins the progress some seconds
 *                  after the last change and goes out with it; at once when an answer is checked or the page is left.
 *   shown          shown to others (a class on the projector, a preview): on this device too, but apart from the person's own strips
 *                  (`cg-calc:<who>~shown|<scope>`) — a demonstration never becomes the teacher's own strip, and it survives a reload
 *                  and the next part of a lesson (2026-12-23, WB-CALC-19)
 * </code>
 *
 * One strip per laboratory (`lab:<worksheet>`), else the strip of the session (`session:<base>`, `lesson:<session>`). A strip larger
 * than `CALC_MAX` is made smaller first (`fitStrip`: oldest ways, then oldest lines — nothing linked breaks). A strip of a later
 * format (`stripIsNewer`) is never written over (WB-CALC-22). A store tells the hub when something kept changed elsewhere (`watch`:
 * the learner's progress came, another tab wrote), so that a strip read from a stale copy is read again (WB-CALC-20).
 */

import { CALC_MAX, CALC_PREFIX, type FlowPosition, type Learner } from '../learn';
import { fitStrip, readStrip, stripIsNewer, type CalcStrip } from './calcModel';

export interface CalcStore {
  read(scope: string): CalcStrip | null;
  /** `now`: it may leave the browser at once (an answer was checked, the page is left). Never over a strip of a later format. */
  write(scope: string, strip: CalcStrip, now?: boolean): void;
  flush(): void;
  /** 2026-12-23 — a strip of a later format is kept for `scope` (a newer app wrote it): it cannot be read here and is never written over. */
  newer?(scope: string): boolean;
  /** 2026-12-23 — `fn` is told when what is kept may have changed elsewhere; returns how to stop. */
  watch?(fn: () => void): () => void;
}

const DEVICE = 'cg-calc:';
/** The device's place for strips shown to others (after the learner's short key). */
const SHOWN = '~shown';

function local(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

function rawOf(key: string): unknown {
  try { const raw = local()?.getItem(key); return raw == null ? null : JSON.parse(raw) as unknown; } catch { return null; }
}

/** Only this browser, per learner (`who`: a short key of the account or the seat; '' — nobody). */
export function deviceCalc(who: string): Required<CalcStore> {
  const key = (scope: string) => `${DEVICE}${who}|${scope}`;
  return {
    read: (scope) => readStrip(rawOf(key(scope))),
    write: (scope, strip) => {
      if (stripIsNewer(rawOf(key(scope)))) return;
      try { local()?.setItem(key(scope), JSON.stringify(fitStrip(strip, CALC_MAX))); } catch { /* full: the progress keeps it */ }
    },
    flush: () => undefined,
    newer: (scope) => stripIsNewer(rawOf(key(scope))),
    watch: (fn) => {
      if (typeof window === 'undefined') return () => undefined;
      const mine = `${DEVICE}${who}|`;
      const heard = (e: StorageEvent) => { if (e.key === null || e.key.startsWith(mine)) fn(); };
      window.addEventListener('storage', heard);
      return () => window.removeEventListener('storage', heard);
    }
  };
}

/** Shown to others (a class, a preview), without a learner: this device, apart from the person's own strips. */
export function shownCalc(who: string): Required<CalcStore> {
  return deviceCalc(`${who}${SHOWN}`);
}

/** The strip in a place of the learner — `null`: none (or one of a later format). */
export function calcOfPosition(pos: FlowPosition | undefined): CalcStrip | null {
  if (pos === undefined || pos.calc === undefined) return null;
  const strip = readStrip(pos.calc);
  return strip === null ? null : { ...strip, at: Math.max(strip.at, pos.at) };
}

/** So long (ms) after the last change the strip goes into the learner's progress. */
const QUIET = 8000;

type Keeps = Pick<Learner, 'progress' | 'keepPosition'> & Partial<Pick<Learner, 'sendPositions' | 'subscribe'>>;

/** The device and the learner's progress: the younger strip counts; what this device wrote and the progress has not goes there. */
export function learnerCalc(learner: Keeps, who: string, quiet = QUIET): CalcStore {
  const device = deviceCalc(who);
  const waits = new Map<string, CalcStrip>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  const placeOf = (scope: string) => learner.progress.positions.get(`${CALC_PREFIX}${scope}`);
  const keep = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const [scope, strip0] of [...waits]) {
      waits.delete(scope);
      const flow = `${CALC_PREFIX}${scope}`;
      const had = learner.progress.positions.get(flow);
      const strip = fitStrip(strip0, CALC_MAX);
      /* written elsewhere while this one waited: that one counts; one of a later format is never written over */
      if ((had?.at ?? 0) >= strip.at || stripIsNewer(had?.calc) || JSON.stringify(had?.calc) === JSON.stringify(strip)) continue;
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
      const there = calcOfPosition(placeOf(scope));
      return there !== null && (here === null || there.at > here.at) ? there : here;
    },
    write: (scope, strip0, now = false) => {
      if (stripIsNewer(placeOf(scope)?.calc)) return;
      /* what is written now follows what is kept — also when this device's clock is behind */
      const had = placeOf(scope)?.at ?? 0;
      const strip = strip0.at > had ? strip0 : { ...strip0, at: had + 1 };
      device.write(scope, strip);
      waits.set(scope, strip);
      if (now) { flush(); return; }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(keep, quiet);
      (timer as unknown as { unref?: () => void }).unref?.();
    },
    flush,
    newer: (scope) => device.newer(scope) || stripIsNewer(placeOf(scope)?.calc),
    watch: (fn) => {
      const offLearner = learner.subscribe?.(fn);
      const offDevice = device.watch(fn);
      return () => { offLearner?.(); offDevice(); };
    }
  };
}
