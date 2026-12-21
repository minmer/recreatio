/**
 * 2026-12-21 — THE LEARNER'S BENCH, KEPT: what one built, connected or coloured in a lab stays for the whole worksheet — in this browser at
 * once, and with the learner's own progress, so it is there on another device too.
 *
 * <code>
 *   the device     localStorage `sc-bench:<learner>|<scope>|<bench>` — every change, right away
 *   the learner    a small place of its own (`learn.ts`, positions): `bench:<scope>|<bench>`, `at` = when it was built, `bench` = the state.
 *                  Sealed like every other progress; the younger one counts. It leaves this browser some seconds after the last change,
 *                  when the question is answered and when the scene is left.
 *   only here      a worksheet that is shown (a class, the editor's preview) keeps its bench in this window: a teacher who leads never
 *                  sees or changes what they built themselves
 * </code>
 *
 * A state is only taken over by the bench it belongs to (`sign`); a very large one stays on the device (`BENCH_MAX`).
 */

import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import { readShot, type WorldShot } from '../pages/motion/liveThings';
import { readBenchShot, writeBenchShot } from '../pages/motion/scene/benchContext';
import { BENCH_MAX, BENCH_PREFIX, type FlowPosition, type Learner } from './learn';

/** What was built on a bench, and when. */
export interface BenchState {
  readonly sign: string;
  readonly shot: WorldShot;
  readonly at: number;
}

export interface BenchStore {
  read(scope: string, bench: string, sign: string): BenchState | null;
  /** `null`: forget it. `now`: it may leave the browser at once (answered, left). */
  write(scope: string, bench: string, sign: string, shot: WorldShot | null, now?: boolean): void;
  /** What waits goes out. */
  flush(): void;
}

const place = (scope: string, bench: string): string => `${scope}|${bench}`;

/** Only this browser: per learner (`who`: a short key of the account or the seat; '' — nobody). */
export function deviceBench(who: string): BenchStore {
  return {
    read: (scope, bench, sign) => readBenchShot(`${who}|${place(scope, bench)}`, sign),
    write: (scope, bench, sign, shot) => writeBenchShot(`${who}|${place(scope, bench)}`, sign, shot),
    flush: () => undefined
  };
}

/** Only this window (shown to a class, tried in the editor). */
export function windowBench(): BenchStore {
  const kept = new Map<string, BenchState>();
  return {
    read: (scope, bench, sign) => { const b = kept.get(place(scope, bench)); return b === undefined || b.sign !== sign ? null : b; },
    write: (scope, bench, sign, shot) => { if (shot === null) kept.delete(place(scope, bench)); else kept.set(place(scope, bench), { sign, shot, at: Date.now() }); },
    flush: () => undefined
  };
}

/** The bench in a place of the learner — `null`: none, or of another bench. */
export function benchOfPosition(pos: FlowPosition | undefined, sign?: string): BenchState | null {
  const raw = pos?.bench;
  if (pos === undefined || raw === undefined || typeof raw.sign !== 'string' || (sign !== undefined && raw.sign !== sign)) return null;
  const shot = readShot(raw.shot);
  return shot === null ? null : { sign: raw.sign, shot, at: pos.at };
}

/** So long (ms) after the last change it goes into the learner's progress. */
const QUIET = 8000;

type Keeps = Pick<Learner, 'progress' | 'keepPosition'>;

/** The device and the learner's progress: the younger state counts; what this device has and the progress has not goes there. */
export function learnerBench(learner: Keeps, who: string, quiet = QUIET): BenchStore {
  const device = deviceBench(who);
  const waits = new Map<string, { readonly sign: string; readonly shot: WorldShot | null; readonly at: number }>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const [key, w] of [...waits]) {
      waits.delete(key);
      const flow = `${BENCH_PREFIX}${key}`;
      const had = learner.progress.positions.get(flow);
      const bench = { sign: w.sign, shot: w.shot };
      const text = JSON.stringify(bench);
      /* built elsewhere while this one waited: that one counts */
      if (text.length > BENCH_MAX || JSON.stringify(had?.bench) === text || (had?.at ?? 0) >= w.at) continue;
      void learner.keepPosition({ flow, step: 'bench', visited: [], at: w.at, bench });
    }
  };
  return {
    read: (scope, bench, sign) => {
      const here = device.read(scope, bench, sign);
      const pos = learner.progress.positions.get(`${BENCH_PREFIX}${place(scope, bench)}`);
      const there = benchOfPosition(pos, sign);
      /* emptied elsewhere after this device last built */
      if (there === null && here !== null && pos?.bench?.sign === sign && pos.at > here.at) return null;
      return there !== null && (here === null || there.at > here.at) ? there : here;
    },
    write: (scope, bench, sign, shot, now = false) => {
      device.write(scope, bench, sign, shot);
      /* what is built now follows what is kept — also when this device's clock is behind */
      waits.set(place(scope, bench), { sign, shot, at: Math.max(Date.now(), (learner.progress.positions.get(`${BENCH_PREFIX}${place(scope, bench)}`)?.at ?? 0) + 1) });
      if (now) { flush(); return; }
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, quiet);
      (timer as unknown as { unref?: () => void }).unref?.();
    },
    flush
  };
}

/** Who keeps the bench of the questions inside — without one: this device. */
export const BenchStoreContext = createContext<BenchStore | null>(null);
export const useBenchStore = (who: string): BenchStore => {
  const given = useContext(BenchStoreContext);
  return useMemo(() => given ?? deviceBench(who), [given, who]);
};

/** The benches inside belong to this learner; without one: to this device — or, shown to others (`shown`), only to this window. What waits goes out when one leaves. */
export function BenchKeeper({ learner, who, shown = false, children }: { learner: Learner | null; who: string; shown?: boolean; children: ReactNode }) {
  const store = useMemo(() => (shown ? windowBench() : learner === null ? deviceBench(who) : learnerBench(learner, who)), [learner, who, shown]);
  useEffect(() => {
    const out = () => store.flush();
    window.addEventListener('pagehide', out);
    return () => { window.removeEventListener('pagehide', out); out(); };
  }, [store]);
  return <BenchStoreContext.Provider value={store}>{children}</BenchStoreContext.Provider>;
}
