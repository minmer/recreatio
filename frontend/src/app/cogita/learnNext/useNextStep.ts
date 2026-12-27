/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1) — THE NEXT STEP FOR A PAGE. Nothing of it runs before the page has painted: then, in
 * pauses of the browser, the world of the base is read (once per state of the base; the map finds it ready when it opens), and the step.
 * A new answer, a new place, another goal compute it again (some milliseconds: only what changed); until then the old one stays.
 * <code>
 *   ready: false   not computed yet (or the learner's progress is still loading)
 *   next           the base's model and step (\`nextOfBase.ts\`); null: a base of facts
 *   words          the sentence, the button, the address
 * </code>
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { step } from '../../core/steps';
import type { Me } from '../../core/me';
import type { Card } from '../cardBasics';
import type { Learner } from '../learn';
import type { StoredAssignment } from '../lesson/assignments';
import { useTeachChoice } from '../lesson/teachChoice';
import type { CogitaLibrary } from '../store';
import { useProgress } from '../useProgress';
import type { LandscapeOnly } from '../views';
import type { BaseNext } from './nextOfBase';
import type { NextWords } from './nextWords';

type Loader = typeof import('./nextLoad');
let loader: Promise<Loader> | null = null;
export const loadNext = (): Promise<Loader> => (loader ??= import('./nextLoad').catch((e: unknown) => { loader = null; throw e; }));

/** After the page has painted, in a pause of the browser; the way back stops it. */
export function afterPaint(run: () => void): () => void {
  let timer = 0;
  let idle = 0;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { readonly timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  const frame = w.requestAnimationFrame(() => {
    if (typeof w.requestIdleCallback === 'function') idle = w.requestIdleCallback(run, { timeout: 700 }); else timer = w.setTimeout(run, 0);
  });
  return () => { w.cancelAnimationFrame(frame); w.clearTimeout(timer); if (idle !== 0) w.cancelIdleCallback?.(idle); };
}

/* The class tasks of a person in a base, asked once per window (the map asks again when it opens). */
const TASKS = new Map<string, Promise<readonly StoredAssignment[]>>();
function useTasks(lib: CogitaLibrary, me: Me | null, learner: Learner | null): readonly StoredAssignment[] {
  const [tasks, setTasks] = useState<readonly StoredAssignment[]>([]);
  const holder = learner?.holder ?? null;
  const sig = holder === null || holder.kind === 'local' ? '' : holder.kind === 'role' ? `r:${holder.roleId}` : `s:${holder.seatId}`;
  useEffect(() => {
    if (sig === '') return undefined;
    let alive = true;
    const stop = afterPaint(() => {
      const key = `${lib.libraryId}:${sig}`;
      const asked = TASKS.get(key) ?? import('../lesson/assignments').then((m) => m.loadAssignments(lib, me, holder));
      TASKS.set(key, asked);
      asked.then((list) => { if (alive && list.length > 0) setTasks(list); }, () => TASKS.delete(key));
    });
    return () => { alive = false; stop(); };
  }, [lib.libraryId, sig, me]); // eslint-disable-line react-hooks/exhaustive-deps -- the holder by its signature
  return tasks;
}

export interface NextIn {
  readonly lib: CogitaLibrary;
  readonly me: Me | null;
  readonly href: (...tail: readonly string[]) => string;
  readonly baseName: string;
  readonly learner: Learner | null;
  /** The learner's progress is still loading (or not looked for yet): wait. */
  readonly waits?: boolean;
  /** The base's questions when the page has them (absent: read here). */
  readonly cards?: readonly Card[] | null;
  readonly only?: LandscapeOnly | null;
}

/** `free`: where "Choose something else" leads — the world; in a base of facts its stories, its flows or the reviews. */
export interface NextNow { readonly ready: boolean; readonly next: BaseNext | null; readonly words: NextWords | null; readonly failed: boolean; readonly free: string | null }

const WAITING: NextNow = { ready: false, next: null, words: null, failed: false, free: null };

export function useNextStep(i: NextIn): NextNow {
  const t = useT();
  const { lib, learner, href, baseName } = i;
  const progress = useProgress(learner);
  /* What the other worlds say of this learner comes later than the progress (`worlds/beside.ts`): the towers that need them change with it. */
  const beside = learner?.beside ?? null;
  const teaching = useTeachChoice(lib.libraryId) === 'lead';
  const tasks = useTasks(lib, i.me, learner);
  const [own, setOwn] = useState<readonly Card[] | null>(() => lib.cardsReady('learn') ?? null);
  const given = i.cards !== undefined;
  const rev = lib.revision;
  useEffect(() => {
    if (given) return undefined;
    const here = lib.cardsReady('learn');
    if (here !== undefined) { setOwn(here); return undefined; }
    let alive = true;
    const stop = afterPaint(() => { void lib.cards('learn').then((r) => { if (alive) setOwn(r.cards); }, () => undefined); });
    return () => { alive = false; stop(); };
  }, [lib, rev, given]);
  const cards = given ? i.cards ?? null : own;
  const waits = i.waits === true;
  const onlyKey = JSON.stringify(i.only ?? null);
  const [got, setGot] = useState<{ readonly of: CogitaLibrary; readonly next: BaseNext | null; readonly facts: ReturnType<Loader['factsStepOf']> | null; readonly free: string; readonly m: Loader | null } | null>(null);

  useEffect(() => {
    if (waits || cards === null) return undefined;
    let alive = true;
    let stop = afterPaint(() => {
      void loadNext().then((m) => {
        if (!alive) return;
        const world = step('base-world', () => m.baseWorldOf(lib, cards, { only: i.only ?? null, mode: teaching ? 'lesson' : 'self' }));
        stop = afterPaint(() => {
          if (!alive) return;
          const now = Date.now();
          const next = world === null ? null : step('next', () => m.nextOfBase(lib, cards, learner, {
            now, teaching, fadingDay: m.fadingDayOf(lib), only: i.only ?? null,
            tasks: tasks.length === 0 ? null : ({ conquered, cardsOf, due }) => m.openTaskTowers(tasks, {
              conquered, due, flowDone: (f) => learner?.progress.positions.get(f)?.done === true,
              answeredSince: (id, at) => cardsOf(id).some((k) => (learner?.marks(k) ?? []).some((x) => x.at >= at))
            }, now)
          }));
          setGot({ of: lib, next, facts: next === null ? m.factsStepOf(lib, cards, learner, now, teaching) : null, free: next === null ? m.factsElse(lib, teaching) : 'swiat', m });
        });
      }).catch(() => { if (alive) setGot({ of: lib, next: null, facts: null, free: 'swiat', m: null }); });
    });
    return () => { alive = false; stop(); };
  }, [lib, rev, cards, learner, progress, beside, waits, teaching, tasks, onlyKey]); // eslint-disable-line react-hooks/exhaustive-deps -- `only` by content

  return useMemo<NextNow>(() => {
    if (got === null || got.of !== lib) return WAITING;
    const { next, facts, m } = got;
    const free = href(got.free);
    if (m === null) return { ready: true, next: null, words: null, failed: true, free };
    const words = next !== null ? m.nextWords(next, { baseName, t, href }) : facts === null ? null : m.factsWords(facts, { t, href });
    return { ready: true, next, words, failed: false, free };
  }, [got, lib, baseName, t, href]);
}
