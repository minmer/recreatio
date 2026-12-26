/**
 * 2026-12-20 (owner: „I'm a big fan of loading in the background the next thing … stable, extendable and common to the whole
 * structure") — THE NEXT THING, LOADED AHEAD. One small service for the whole app: a view says what will probably be needed next,
 * and it is fetched while nobody waits.
 * <code>
 *   useAhead(() => [{ key: 'file:…', kind: 'media', when: 'next', run: () => fileUrl(…) }], [card.key]);
 * </code>
 * A task is a KEY (the same key runs once, whoever offers it) and a `run` that fills the cache the view itself reads from — the
 * service keeps no results. So a new kind of „next thing" is one more task, never a new mechanism.
 * <code>
 *   when   next   the very next step: starts right after the picture, up to three at once
 *          soon   the steps after it: up to two at once, behind every `next`
 *          idle   what somebody may choose (the conversations, the next days): one at a time, not while the page is hidden, and only
 *                 as much as this device wants (`core/preload.ts`: nothing, unless chosen; `least: 'full'` for the heavy ones)
 *          auto   what the app does by itself (`automatic`): last of all, whatever was chosen
 *   kind   code   a part of the program (`import()`)         held without network (in the browser)
 *          data   something from the service                 held without network
 *          media  pictures, sound, films                     from this device also without network; with a data saver or a very slow
 *                                                            network only what comes `next`
 *          work   computing, no network                      one at a time, in the browser's idle time
 * </code>
 * <b>The order against everything else</b> (2026-12-26, `core/lanes.ts`): `next` belongs to what is open now; `soon`, `idle` and `auto`
 * begin only while no question somebody waits for is on its way — at the latest after `HELD_MS`, so that one hanging answer or an open
 * conversation that asks every few seconds cannot stop them for good.
 *
 * It never disturbs: nothing starts before the browser has painted, a failure is silent (the view asks again when it needs the thing;
 * offered again, the task waits a little longer each time), a view that goes takes back what has not begun. Never anything that
 * writes, marks as read or counts as an answer.
 */

import { useEffect, useRef } from 'react';

import { asLane, busy, onQuiet } from './lanes';
import { native } from './platform';
import { onPreload, preloads } from './preload';
import { onReach, reachable } from './reach';

export type AheadKind = 'code' | 'data' | 'media' | 'work';
export type AheadWhen = 'next' | 'soon' | 'idle' | 'auto';

export interface AheadTask {
  /** What it is, for the whole app: a file, an address, a bundle. Once done it is not done again. */
  readonly key: string;
  readonly kind: AheadKind;
  readonly when: AheadWhen;
  /** `idle`: how much preloading must be chosen on this device for it (default `light`). */
  readonly least?: 'light' | 'full';
  /** Fills the cache the view reads from. Its result is not kept; its failure is silent. */
  readonly run: () => unknown;
}

/** What the service needs to know of the world around it (a check gives its own). */
export interface AheadEnv {
  /** Run this soon, but not now (after the picture). */
  readonly quiet: (run: () => void) => void;
  /** Run this in the browser's idle time. */
  readonly idle: (run: () => void) => void;
  readonly online: () => boolean;
  /** The program is on this device (the app): its parts load without network too. */
  readonly local: boolean;
  /** A data saver is on or the network is very slow. */
  readonly thrifty: () => boolean;
  readonly hidden: () => boolean;
  readonly now: () => number;
  /** Somebody waits for an answer of the service right now (none: never). */
  readonly busy?: () => boolean;
  /** Is this much preloading chosen here (none: yes)? */
  readonly wanted?: (least: 'light' | 'full') => boolean;
}

export interface AheadState { readonly waiting: readonly string[]; readonly running: readonly string[]; readonly done: number }

export interface Ahead {
  /** Offer tasks; the returned function takes back those that have not begun (unless somebody else offered them too). */
  offer(tasks: readonly AheadTask[]): () => void;
  /** Something changed (the network, the page is visible again): look again. */
  wake(): void;
  /** Everything forgotten — another account. */
  reset(): void;
  state(): AheadState;
}

const RANK: Record<AheadWhen, number> = { next: 0, soon: 1, idle: 2, auto: 3 };
/** How many tasks may run at once while the most urgent one waiting is of this sort. */
const LIMIT: Record<AheadWhen, number> = { next: 3, soon: 2, idle: 1, auto: 1 };
/** A task that hangs gives its place back after this long (it may still finish). */
const PLACE_MS = 30000;
/** A failed task, offered again, waits this long (times the failures so far). */
const AGAIN_MS = 20000;
/** Held back this long by what somebody waits for, a task begins all the same. */
const HELD_MS = 30000;
/** While something is held back: look again this often. */
const LOOK_MS = 5000;
/** Keys remembered as done. */
const REMEMBER = 4000;

interface Entry { task: AheadTask; readonly order: number; readonly since: number; holders: number }

export function createAhead(env: AheadEnv): Ahead {
  let order = 0;
  let pumping = false;
  let working = false;
  let era = 0;
  let looking: ReturnType<typeof setTimeout> | undefined;
  const waiting = new Map<string, Entry>();
  const running = new Set<string>();
  const done = new Set<string>();
  const failed = new Map<string, { times: number; until: number }>();

  const late = (e: Entry): boolean => env.now() - e.since >= HELD_MS;
  const allowed = (e: Entry): boolean => {
    const t = e.task;
    if (t.kind === 'work') return !working;
    if (t.when === 'idle' && (env.hidden() || env.wanted?.(t.least ?? 'light') === false)) return false;
    /* A part of the program that is on this device disturbs no question. */
    if (t.when !== 'next' && !(t.kind === 'code' && env.local) && env.busy?.() === true && !late(e)) return false;
    if (t.kind === 'data') return env.online();
    if (t.kind === 'code') return env.local || env.online();
    return t.when === 'next' || !env.thrifty();
  };
  /* What the app does by itself waits for the others — but not for ever. */
  const rank = (e: Entry): number => (e.task.when === 'auto' && late(e) ? RANK.idle : RANK[e.task.when]);
  const best = (): Entry | null => {
    let found: Entry | null = null;
    for (const e of waiting.values()) {
      if (!allowed(e)) continue;
      if (e.task.kind !== 'work' && running.size >= LIMIT[e.task.when]) continue;
      if (found === null || rank(e) < rank(found) || (rank(e) === rank(found) && e.order < found.order)) found = e;
    }
    return found;
  };

  const soon = () => {
    if (pumping || waiting.size === 0) return;
    pumping = true;
    env.quiet(() => { pumping = false; pump(); });
  };
  const finish = (key: string, ok: boolean, mine: number) => {
    if (mine !== era) return;
    if (ok) {
      failed.delete(key);
      done.add(key);
      if (done.size > REMEMBER) done.delete(done.values().next().value as string);
    } else {
      const times = (failed.get(key)?.times ?? 0) + 1;
      failed.set(key, { times, until: env.now() + AGAIN_MS * times });
    }
  };
  const begin = (e: Entry) => {
    const { task } = e;
    const mine = era;
    waiting.delete(task.key);
    const call = (): Promise<unknown> => { try { return Promise.resolve(task.when === 'next' ? task.run() : asLane(task.when === 'auto' ? 'auto' : 'ahead', task.run)); } catch (error) { return Promise.reject(error instanceof Error ? error : new Error(String(error))); } };
    if (task.kind === 'work') {
      working = true;
      env.idle(() => {
        if (mine !== era) return;
        void call().then(() => finish(task.key, true, mine), () => finish(task.key, false, mine)).finally(() => { if (mine === era) { working = false; soon(); } });
      });
      return;
    }
    running.add(task.key);
    let placed = true;
    const leave = () => { if (!placed || mine !== era) return; placed = false; running.delete(task.key); soon(); };
    const timer = setTimeout(leave, PLACE_MS);
    void call().then(() => finish(task.key, true, mine), () => finish(task.key, false, mine)).finally(() => { clearTimeout(timer); leave(); });
  };
  function pump(): void {
    for (let e = best(); e !== null; e = best()) begin(e);
    /* Held back only by what somebody waits for: its end wakes us (`onQuiet`), and if it does not end, this does. */
    clearTimeout(looking);
    if (waiting.size > 0 && env.busy?.() === true) {
      looking = setTimeout(soon, LOOK_MS);
      (looking as unknown as { unref?: () => void }).unref?.();
    }
  }

  return {
    offer(tasks) {
      const held: string[] = [];
      const mine = era;
      for (const task of tasks) {
        if (done.has(task.key) || running.has(task.key)) continue;
        const bad = failed.get(task.key);
        if (bad !== undefined && bad.until > env.now()) continue;
        const had = waiting.get(task.key);
        if (had === undefined) {
          order += 1;
          waiting.set(task.key, { task, order, since: env.now(), holders: 1 });
        } else {
          had.holders += 1;
          /* Wanted sooner than before: it moves up. */
          if (RANK[task.when] < RANK[had.task.when]) had.task = task;
        }
        held.push(task.key);
      }
      soon();
      let given = false;
      return () => {
        if (given || mine !== era) return;
        given = true;
        for (const key of held) {
          const e = waiting.get(key);
          if (e === undefined) continue;
          e.holders -= 1;
          if (e.holders <= 0) waiting.delete(key);
        }
      };
    },
    wake: soon,
    reset() {
      era += 1;
      clearTimeout(looking);
      waiting.clear();
      running.clear();
      done.clear();
      failed.clear();
      working = false;
    },
    state: () => ({ waiting: [...waiting.values()].sort((a, b) => RANK[a.task.when] - RANK[b.task.when] || a.order - b.order).map((e) => e.task.key), running: [...running], done: done.size })
  };
}

/* -- The one of this tab ------------------------------------------------------------------------ */

interface Connection { readonly saveData?: boolean; readonly effectiveType?: string }

/** A data saver is on, or the network is a very slow one. */
export function thrifty(): boolean {
  const c = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { connection?: Connection }).connection;
  return c !== undefined && (c.saveData === true || c.effectiveType === 'slow-2g' || c.effectiveType === '2g');
}

const idle = (run: () => void): void => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => run(), { timeout: 2000 });
  else setTimeout(run, 200);
};
/** After the next picture (a hidden page paints none), then a breath. */
const quiet = (run: () => void): void => {
  if (typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.visibilityState === 'hidden') { setTimeout(run, 0); return; }
  let ran = false;
  const once = () => { if (!ran) { ran = true; run(); } };
  requestAnimationFrame(() => setTimeout(once, 0));
  setTimeout(once, 400);
};

const here = createAhead({
  quiet, idle, online: reachable, local: native, thrifty,
  hidden: () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  now: () => Date.now(), busy, wanted: (least) => preloads(least)
});
onReach(() => here.wake());
onQuiet(() => here.wake());
onPreload(() => here.wake());
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => here.wake());

/** Offer tasks outside a view. */
export const ahead = (tasks: readonly AheadTask[]): (() => void) => here.offer(tasks);
let automatics = 0;
/**
 * WHAT THE APP DOES BY ITSELF, when nobody waits and nothing is left to prepare: a check, a clean-up, a handing-on. Every call is one
 * run (the caller sees to how often); after signing out what has not begun is dropped. Never something a person has just asked for.
 */
export function automatic(name: string, run: () => unknown): void {
  /* Without a network nobody waits for an answer: at once, as far as the copies carry it. */
  if (!reachable()) { void (async () => run())().catch(() => undefined); return; }
  automatics += 1;
  here.offer([{ key: `auto:${name}:${automatics}`, kind: 'data', when: 'auto', run }]);
}
/** Another account: nothing of the last one is remembered. */
export const resetAhead = (): void => here.reset();
export const aheadState = (): AheadState => here.state();

/**
 * What this view will need next. `make` runs after the picture (it may look around a little), again whenever `deps` change; what
 * has not begun by then is taken back.
 */
export function useAhead(make: () => readonly AheadTask[], deps: readonly unknown[]): void {
  const latest = useRef(make);
  latest.current = make;
  useEffect(() => {
    let gone = false;
    let back: () => void = () => undefined;
    quiet(() => {
      if (gone) return;
      let tasks: readonly AheadTask[] = [];
      try { tasks = latest.current(); } catch { /* looking ahead never breaks what is shown */ }
      if (tasks.length > 0) back = here.offer(tasks);
    });
    return () => { gone = true; back(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
