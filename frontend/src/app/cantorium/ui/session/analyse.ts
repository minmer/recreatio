/**
 * 2026-12-25 — THE ANALYSIS AFTER A TAKE (documentation/CANTORIUM.md "Analysis", order §0.5 "full analysis runs after each take, in a
 * worker"): the record mode hands every saved take to the analysis client of the editor (`analysis/client.ts` `analyseTake(store,
 * takeId)`, which decodes the take in its worker, runs `dsp/pipeline.ts` and keeps the sealed cache). The client is loaded lazily the
 * first time (its workers stay out of the recording screen's bundle); one take is handed over once. The lanes show the state
 * (`useAnalysisState`): queued, running, done, failed — or `unavailable` when the client cannot be loaded on this page (then the
 * editor computes the analysis when the take is first opened).
 *
 *   analyseInBackground(store, takeId)   queue a saved take (no-op when it is queued, running or done here);
 *   useAnalysisState(takeId)             'queued' | 'running' | 'done' | 'failed' | 'unavailable' | null (not started in this tab).
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LibraryStore } from '../../../library/libraryStore';
import type { Judgement } from '../../analysis/verdict';

type AnalysisState = 'queued' | 'running' | 'done' | 'failed' | 'unavailable';

const states = new Map<string, AnalysisState>();
const listeners = new Set<() => void>();

function setState(takeId: string, state: AnalysisState): void {
  states.set(takeId, state);
  for (const fn of [...listeners]) fn();
}

/** Analyse a saved take in the background (once per take; the client runs one take after another). */
export function analyseInBackground(store: LibraryStore, takeId: string): void {
  const now = states.get(takeId);
  if (now === 'queued' || now === 'running' || now === 'done') return;
  setState(takeId, 'queued');
  void (async () => {
    let client: typeof import('../../analysis/client');
    try {
      client = await import('../../analysis/client');
    } catch {
      setState(takeId, 'unavailable');
      return;
    }
    try {
      await client.analyseTake(store, takeId, { onProgress: () => { if (states.get(takeId) === 'queued') setState(takeId, 'running'); } });
      setState(takeId, 'done');
    } catch {
      setState(takeId, 'failed');
    }
  })();
}

/** A recording that was kept: what was measured before goes into the studio with it. */
export function keepAnalysis(store: LibraryStore, takeId: string): void {
  void import('../../analysis/client').then((c) => c.keepAnalysis(store, takeId)).then(() => setState(takeId, 'done'), () => undefined);
}

/** A discarded recording: nothing measured of it stays in this tab. */
export async function forgetAnalysis(takeId: string): Promise<void> {
  if (!states.delete(takeId)) return;
  await import('../../analysis/client').then((c) => c.forgetTake(takeId)).catch(() => undefined);
}

/** What a new recording is against what plays now (`sung`: what it was sung as, in one word — told otherwise, it is judged again; null: still being listened to, or it cannot be said). */
export function useVerdict(store: LibraryStore, trackId: string, id: string, sung: string): Judgement | null {
  const [verdict, setVerdict] = useState<Judgement | null>(null);
  useEffect(() => {
    let alive = true;
    setVerdict(null);
    import('../../analysis/verdict').then((m) => m.verdictOfDraft(store, trackId, id)).then((v) => { if (alive) setVerdict(v); }, () => undefined);
    return () => { alive = false; };
  }, [store, trackId, id, sung]);
  return verdict;
}

const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** The background analysis of a take as this tab knows it (null: none was started here). */
export function useAnalysisState(takeId: string): AnalysisState | null {
  return useSyncExternalStore(subscribe, () => states.get(takeId) ?? null, () => null);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  states.clear();
});
