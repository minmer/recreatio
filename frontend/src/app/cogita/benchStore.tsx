/**
 * 2026-12-21 — THE LEARNER'S BENCH, KEPT: what one built, connected or coloured in a lab stays for the whole worksheet — in this browser at
 * once, and with the learner's own progress, so it is there on another device too.
 *
 * <code>
 *   the device     localStorage `sc-bench:<learner>|<scope>|<bench>` — every change, right away
 *   the learner    a small place of its own (`learn.ts`, positions): `bench:<scope>|<bench>`, `at` = when it was built, `bench` = the state.
 *                  Sealed like every other progress; the younger one counts. It joins the progress some seconds after the last change
 *                  and goes to the service with it (within about a minute); at once when the question is answered or the scene is left.
 *   only here      a worksheet that is shown (a class, the editor's preview) keeps its bench in this window: a teacher who leads never
 *                  sees or changes what they built themselves
 * </code>
 *
 * A state is only taken over by the bench it belongs to (`sign`); a very large one stays on the device (`BENCH_MAX`).
 *
 * 2026-12-22 (workbench order, package FRAME) — VERSION 2 (`BenchStateV2`, `bench/benchTypes.ts`): one bench per worksheet with several
 * objects, `{ v: 2, sign, at, objects: { <id>: snapshot }, groups, done }` — the registry of the learner's groups beside the objects' own
 * snapshots, the tasks done on it. The same places as before (the device at once, sealed with the progress, `BENCH_MAX`); in the
 * progress it stands where the old shot stood (`bench: { sign, shot: <the state> }`). An old `{ sign, shot }` is READ as one object
 * (`readState(…, oldObject)`): nothing is migrated and nothing the learner built is lost. The old `read`/`write` stay for the benches of
 * today until they are switched; they never take a state of version 2 for theirs.
 *
 * The calculator's strips (package CALC) are kept by the same learner in the same places: `BenchKeeper` holds a `CalcKeeper` with the
 * same learner, the same `who` and the same `shown`, so that every place that keeps benches keeps the calculations of its laboratories.
 *
 * 2026-12-23 (FRAME, WB-FRAME-28) — VERSION 2 HAS PLACES OF ITS OWN: the device `sc-bench2:<who>|<scope>|<bench>`, the progress
 * `bench:v2|<scope>|<bench>`. A reader of today's version (a cached tab, an Android shell not yet updated, `InteractiveAnswer`) never
 * finds a state of version 2 — so it can never start from nothing and write over it. Version 1 is read only where version 2 has nothing
 * at all (not even an emptied bench): then the old shot is the one object `oldObject`. Every state carries the stamp it is kept with
 * (`max(now, the progress's stamp + 1)`), and a state read from the progress counts with `max(its own, the progress's)` (WB-FRAME-27).
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { BENCH_LIMITS } from '../pages/motion/bench/benchLimits';
import type { BenchGroup, BenchStateV2 } from '../pages/motion/bench/benchTypes';
import { readShot, type WorldShot } from '../pages/motion/liveThings';
import { CalcKeeper } from './calc/calcHost';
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
  /** Version 2: the whole bench (an old state is read as the one object `oldObject`). */
  readState(scope: string, bench: string, sign: string, oldObject: string): BenchStateV2 | null;
  /** Version 2: `null` forgets it. */
  writeState(scope: string, bench: string, sign: string, state: BenchStateV2 | null, now?: boolean): void;
  /** What waits goes out. */
  flush(): void;
  /** 2026-12-23 (WB-FRAME-27) — told when what is kept may have changed (the learner's progress, another tab); a state is read again. */
  subscribe?(listener: () => void): () => void;
}

const place = (scope: string, bench: string): string => `${scope}|${bench}`;
/** The place of a bench of version 2 in the learner's progress (version 1: `bench:<scope>|<bench>`). */
const placeV2 = (scope: string, bench: string): string => `${BENCH_PREFIX}v2|${place(scope, bench)}`;
/** The place of a bench of version 1 in the learner's progress. */
const placeV1 = (scope: string, bench: string): string => `${BENCH_PREFIX}${place(scope, bench)}`;

/* -- version 2: reading (nothing trusted), and the old state as one object ----------------------------------------------------------- */

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

function readGroups(raw: unknown): BenchGroup[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, BENCH_LIMITS.groups).flatMap((g): BenchGroup[] => {
    if (typeof g !== 'object' || g === null) return [];
    const r = g as Record<string, unknown>;
    const id = str(r.id, 64); const kind = str(r.kind, 200); const name = str(r.name, 120); const color = str(r.color, 64); const letter = str(r.letter, 4);
    if (id === null || kind === null || name === null || color === null || letter === null) return [];
    return [{ id, kind, name, color, letter, ...(r.prepared === true ? { prepared: true } : {}) }];
  });
}

/**
 * A stored bench of version 2 — or an old `{ sign, shot }` read as the one object `oldObject` (no groups). `null`: none, of another bench,
 * or not readable.
 */
export function readBenchState(raw: unknown, sign: string, oldObject: string, at = 0): BenchStateV2 | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.v === 2) {
    if (r.sign !== sign || typeof r.objects !== 'object' || r.objects === null || Array.isArray(r.objects)) return null;
    const objects: Record<string, unknown> = {};
    for (const [id, shot] of Object.entries(r.objects as Record<string, unknown>).slice(0, BENCH_LIMITS.objects)) if (id.length <= BENCH_LIMITS.id) objects[id] = shot;
    const done = Array.isArray(r.done) ? r.done.filter((x): x is string => typeof x === 'string' && x.length <= BENCH_LIMITS.id).slice(0, BENCH_LIMITS.done) : [];
    return { v: 2, sign, at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : at, objects, groups: readGroups(r.groups), ...(done.length === 0 ? {} : { done }) };
  }
  if (r.sign !== sign) return null;
  const shot = readShot(r.shot);
  return shot === null ? null : { v: 2, sign, at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : at, objects: { [oldObject]: shot }, groups: [] };
}

/**
 * The bench in a place of the learner (version 2, or an old shot as one object) — `null`: none, or of another bench. It counts with the
 * stamp it was kept with: the younger of its own and the place's (a writer whose clock is behind still ranks by when it was kept).
 */
export function benchStateOfPosition(pos: FlowPosition | undefined, sign: string, oldObject: string): BenchStateV2 | null {
  const raw = pos?.bench;
  if (pos === undefined || raw === undefined || raw.sign !== sign || raw.shot === null || raw.shot === undefined) return null;
  const shot = raw.shot as { v?: unknown };
  const s = typeof shot === 'object' && shot.v === 2 ? readBenchState(shot, sign, oldObject, pos.at) : readBenchState({ sign, shot: raw.shot }, sign, oldObject, pos.at);
  return s === null ? null : { ...s, at: Math.max(s.at, pos.at) };
}

/** An emptied bench (forgotten): stands where it was, so that nothing older comes back in its place. */
const emptied = (sign: string, at: number): BenchStateV2 => ({ v: 2, sign, at, objects: {}, groups: [] });

/** When the progress says this bench was emptied (`shot: null`), and when. */
function emptiedAt(pos: FlowPosition | undefined, sign: string): number | null {
  return pos !== undefined && pos.bench !== undefined && pos.bench.sign === sign && pos.bench.shot === null ? pos.at : null;
}

/** The younger of two (`null`: none) — the device's one when both are as young. */
const younger = (here: BenchStateV2 | null, there: BenchStateV2 | null): BenchStateV2 | null =>
  there !== null && (here === null || there.at > here.at) ? there : here;

const slotV1 = (key: string): string => `sc-bench:${key}`;
const slotV2 = (key: string): string => `sc-bench2:${key}`;

function readSlot(slotKey: string, sign: string, oldObject: string): BenchStateV2 | null {
  try { return readBenchState(JSON.parse(localStorage.getItem(slotKey) ?? 'null'), sign, oldObject); } catch { return null; }
}

/** Version 2 on this device; else (only then) what version 1 left there, as one object. */
function readDevice(key: string, sign: string, oldObject: string): { readonly v2: BenchStateV2 | null; readonly v1: BenchStateV2 | null } {
  if (key === '') return { v2: null, v1: null };
  return { v2: readSlot(slotV2(key), sign, oldObject), v1: readSlot(slotV1(key), sign, oldObject) };
}

function writeDevice(key: string, sign: string, state: BenchStateV2 | null, at: number): void {
  if (key === '') return;
  try { localStorage.setItem(slotV2(key), JSON.stringify(state ?? emptied(sign, at))); } catch { /* only for now */ }
}

/**
 * A state of version 2 — and what a reader of version 1 built on this bench AFTER it (a cached tab, an old shell): that shot is the one
 * object `oldObject`, the younger by its stamp (nothing it built is hidden; nothing else of the bench is touched). Where version 2 has
 * nothing, what version 1 kept is the bench. An emptying by version 1 never empties version 2.
 */
function withLaterV1(v2: BenchStateV2 | null, v1: BenchStateV2 | null, oldObject: string): BenchStateV2 | null {
  if (v2 === null) return v1;
  if (v1 === null || oldObject === '' || v1.at <= v2.at) return v2;
  const shot = v1.objects[oldObject];
  return shot === undefined || shot === null ? v2 : { ...v2, at: v1.at, objects: { ...v2.objects, [oldObject]: shot } };
}

/** Another tab of this browser changed a bench of version 2. */
function hearDevice(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => undefined;
  const heard = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('sc-bench2:')) listener(); };
  window.addEventListener('storage', heard);
  return () => window.removeEventListener('storage', heard);
}

/* -- the places ------------------------------------------------------------------------------------------------------------------------ */

/** Only this browser: per learner (`who`: a short key of the account or the seat; '' — nobody). */
export function deviceBench(who: string): BenchStore {
  return {
    read: (scope, bench, sign) => readBenchShot(`${who}|${place(scope, bench)}`, sign),
    write: (scope, bench, sign, shot) => writeBenchShot(`${who}|${place(scope, bench)}`, sign, shot),
    /* version 2 — or, only where it has nothing for this bench, what version 1 kept; a younger old shot as its one object */
    readState: (scope, bench, sign, oldObject) => { const d = readDevice(`${who}|${place(scope, bench)}`, sign, oldObject); return withLaterV1(d.v2, d.v1, oldObject); },
    writeState: (scope, bench, sign, state) => writeDevice(`${who}|${place(scope, bench)}`, sign, state, state?.at ?? Date.now()),
    flush: () => undefined,
    subscribe: hearDevice
  };
}

/** Only this window (shown to a class, tried in the editor). */
export function windowBench(): BenchStore {
  const kept = new Map<string, BenchState>();
  const states = new Map<string, BenchStateV2>();
  return {
    read: (scope, bench, sign) => { const b = kept.get(place(scope, bench)); return b === undefined || b.sign !== sign ? null : b; },
    write: (scope, bench, sign, shot) => { if (shot === null) kept.delete(place(scope, bench)); else kept.set(place(scope, bench), { sign, shot, at: Date.now() }); },
    readState: (scope, bench, sign, oldObject) => {
      const s = states.get(place(scope, bench));
      if (s !== undefined) return s.sign === sign ? s : null;
      const b = kept.get(place(scope, bench));
      return b === undefined ? null : readBenchState(b, sign, oldObject, b.at);
    },
    writeState: (scope, bench, _sign, state) => { if (state === null) { states.delete(place(scope, bench)); kept.delete(place(scope, bench)); } else states.set(place(scope, bench), state); },
    flush: () => undefined
  };
}

/** The bench in a place of the learner — `null`: none, or of another bench. */
export function benchOfPosition(pos: FlowPosition | undefined, sign?: string): BenchState | null {
  const raw = pos?.bench;
  if (pos === undefined || raw === undefined || typeof raw.sign !== 'string' || (sign !== undefined && raw.sign !== sign)) return null;
  /* a state of version 2 is not a shot of today's bench */
  if (typeof raw.shot === 'object' && raw.shot !== null && (raw.shot as { v?: unknown }).v === 2) return null;
  const shot = readShot(raw.shot);
  return shot === null ? null : { sign: raw.sign, shot, at: pos.at };
}

/** So long (ms) after the last change it goes into the learner's progress. */
const QUIET = 8000;

type Keeps = Pick<Learner, 'progress' | 'keepPosition'> & Partial<Pick<Learner, 'sendPositions' | 'subscribe'>>;

/** The device and the learner's progress: the younger state counts; what this device has and the progress has not goes there. */
export function learnerBench(learner: Keeps, who: string, quiet = QUIET): BenchStore {
  const device = deviceBench(who);
  /* by the place in the progress (`bench:<scope>|<bench>`: an old shot; `bench:v2|<scope>|<bench>`: a whole state of version 2) */
  const waits = new Map<string, { readonly sign: string; readonly shot: unknown; readonly at: number }>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  /* kept with the progress, not yet asked to go out */
  let dirty = false;
  const keep = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    for (const [flow, w] of [...waits]) {
      waits.delete(flow);
      const had = learner.progress.positions.get(flow);
      const bench = { sign: w.sign, shot: w.shot };
      const text = JSON.stringify(bench);
      /* built elsewhere while this one waited: that one counts */
      if (text.length > BENCH_MAX || JSON.stringify(had?.bench) === text || (had?.at ?? 0) >= w.at) continue;
      void learner.keepPosition({ flow, step: 'bench', visited: [], at: w.at, bench });
      dirty = true;
    }
  };
  /* who opens another device next finds it there; what does not go now waits in this browser (`learn.ts`, pending) */
  const flush = () => {
    keep();
    if (!dirty) return;
    dirty = false;
    void learner.sendPositions?.().catch(() => undefined);
  };
  /* what is built now follows what is kept — also when this device's clock is behind (`also`: a stamp this device already gave) */
  const stampFor = (flow: string, also = 0): number => Math.max(Date.now(), (learner.progress.positions.get(flow)?.at ?? 0) + 1, also + 1);
  const wait = (flow: string, sign: string, shot: unknown, at: number, now: boolean) => {
    waits.set(flow, { sign, shot, at });
    if (now) { flush(); return; }
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(keep, quiet);
    (timer as unknown as { unref?: () => void }).unref?.();
  };
  return {
    read: (scope, bench, sign) => {
      const here = device.read(scope, bench, sign);
      const pos = learner.progress.positions.get(placeV1(scope, bench));
      const there = benchOfPosition(pos, sign);
      /* emptied elsewhere after this device last built */
      if (there === null && here !== null && pos?.bench?.sign === sign && pos.at > here.at) return null;
      return there !== null && (here === null || there.at > here.at) ? there : here;
    },
    write: (scope, bench, sign, shot, now = false) => {
      device.write(scope, bench, sign, shot);
      const flow = placeV1(scope, bench);
      wait(flow, sign, shot, stampFor(flow), now);
    },
    readState: (scope, bench, sign, oldObject) => {
      const d = readDevice(`${who}|${place(scope, bench)}`, sign, oldObject);
      /* what version 1 kept: on this device or in the progress, the younger; emptied after it: none */
      const pos1 = learner.progress.positions.get(placeV1(scope, bench));
      const best1 = younger(d.v1, benchStateOfPosition(pos1, sign, oldObject));
      const gone1 = emptiedAt(pos1, sign);
      const v1 = gone1 !== null && best1 !== null && gone1 > best1.at ? null : best1;
      const pos = learner.progress.positions.get(placeV2(scope, bench));
      const there = benchStateOfPosition(pos, sign, oldObject);
      const gone = emptiedAt(pos, sign);
      /* version 2 has nothing for this bench: what version 1 kept, as one object (as before) */
      if (d.v2 === null && there === null && gone === null) return v1;
      const best = younger(d.v2, there);
      /* emptied elsewhere after this device last built */
      return withLaterV1(gone !== null && (best === null || gone > best.at) ? emptied(sign, gone) : best, v1, oldObject);
    },
    writeState: (scope, bench, sign, state, now = false) => {
      const flow = placeV2(scope, bench);
      const key = `${who}|${place(scope, bench)}`;
      const at = stampFor(flow, key === '' ? 0 : readSlot(slotV2(key), sign, '')?.at ?? 0);
      const stamped = state === null ? null : { ...state, sign, at };
      writeDevice(key, sign, stamped, at);
      wait(flow, sign, stamped, at, now);
    },
    flush,
    subscribe: (listener) => {
      const offs = [hearDevice(listener), learner.subscribe?.(listener) ?? (() => undefined)];
      return () => { for (const off of offs) off(); };
    }
  };
}

/** Who keeps the bench of the questions inside — without one: this device. */
export const BenchStoreContext = createContext<BenchStore | null>(null);
export const useBenchStore = (who: string): BenchStore => {
  const given = useContext(BenchStoreContext);
  return useMemo(() => given ?? deviceBench(who), [given, who]);
};

/** So long (ms) one builds on before a change is written. */
const PAUSE = 400;

/**
 * Keeps what is built on a bench: a moment after the last change — and what still waits when one leaves, closes the page or turns to
 * another app is written at once. `drop`: what waits is not written (the answer writes its own state).
 */
export function useKeptBench(write: (shot: WorldShot, now: boolean) => void): { readonly keep: (shot: WorldShot) => void; readonly drop: () => void } {
  const waits = useRef<{ readonly timer: number; readonly out: (now: boolean) => void } | null>(null);
  const drop = useCallback(() => { if (waits.current !== null) window.clearTimeout(waits.current.timer); waits.current = null; }, []);
  const keep = useCallback((shot: WorldShot) => {
    drop();
    /* to the bench it was built on, also when another one is shown by then */
    const out = (now: boolean) => { drop(); write(shot, now); };
    waits.current = { timer: window.setTimeout(() => out(false), PAUSE), out };
  }, [drop, write]);
  useEffect(() => {
    const leave = () => waits.current?.out(true);
    const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hidden); leave(); };
  }, []);
  return useMemo(() => ({ keep, drop }), [keep, drop]);
}

/**
 * 2026-12-22 — the same for a bench of version 2 (`useBench`'s `onState`): a moment after the last change, and at once when one leaves.
 * `store`, `scope`, `bench`, `sign`: where it is kept.
 */
export function useKeptBenchState(store: BenchStore, scope: string, bench: string, sign: string): (state: BenchStateV2) => void {
  const waits = useRef<{ readonly timer: number; readonly out: (now: boolean) => void } | null>(null);
  const where = useRef({ store, scope, bench, sign });
  where.current = { store, scope, bench, sign };
  useEffect(() => {
    const leave = () => waits.current?.out(true);
    const hidden = () => { if (document.visibilityState === 'hidden') leave(); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', leave); document.removeEventListener('visibilitychange', hidden); leave(); };
  }, []);
  return useCallback((state: BenchStateV2) => {
    if (waits.current !== null) window.clearTimeout(waits.current.timer);
    const w = where.current;
    const out = (now: boolean) => {
      if (waits.current !== null) window.clearTimeout(waits.current.timer);
      waits.current = null;
      w.store.writeState(w.scope, w.bench, w.sign, state, now);
    };
    waits.current = { timer: window.setTimeout(() => out(false), PAUSE), out };
  }, []);
}

/**
 * 2026-12-23 (WB-FRAME-27) — THE STORED STATE OF A BENCH, READ AGAIN whenever what is kept may have changed: the learner's progress (a
 * younger state from another device arrives a while after the page opened) or another tab. Hand it to `useBench` as `state`: the bench
 * lays a younger one on when nothing was changed there since, else keeps the younger of the two with the other one step of undo away.
 */
export function useStoredBenchState(store: BenchStore, scope: string, bench: string, sign: string, oldObject: string): BenchStateV2 | null {
  const read = useCallback(() => store.readState(scope, bench, sign, oldObject), [store, scope, bench, sign, oldObject]);
  const [state, setState] = useState<BenchStateV2 | null>(read);
  useEffect(() => {
    /* the same one again (its sign and stamp): no news */
    const same = (a: BenchStateV2 | null, b: BenchStateV2 | null) => a === b || (a !== null && b !== null && a.sign === b.sign && a.at === b.at);
    const again = () => setState((was) => { const now = read(); return same(was, now) ? was : now; });
    again();
    return store.subscribe?.(again);
  }, [store, read]);
  return state;
}

/** The benches inside belong to this learner; without one: to this device — or, shown to others (`shown`), only to this window. What waits goes out when one leaves. */
export function BenchKeeper({ learner, who, shown = false, children }: { learner: Learner | null; who: string; shown?: boolean; children: ReactNode }) {
  const store = useMemo(() => (shown ? windowBench() : learner === null ? deviceBench(who) : learnerBench(learner, who)), [learner, who, shown]);
  useEffect(() => {
    const out = () => store.flush();
    /* a phone that is put away often closes the page without another word */
    const hidden = () => { if (document.visibilityState === 'hidden') out(); };
    window.addEventListener('pagehide', out);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('pagehide', out); document.removeEventListener('visibilitychange', hidden); out(); };
  }, [store]);
  return <BenchStoreContext.Provider value={store}><CalcKeeper learner={learner} who={who} shown={shown}>{children}</CalcKeeper></BenchStoreContext.Provider>;
}
