/**
 * 2026-12-26 — WHAT THE QUESTION FOR WAITING AND THE LOADING LAYERS TELL EACH OTHER, one small state per load (`worldScreenLoadId`):
 * <code>
 *   the layers    (`worldmap/WorldLoading.tsx`) say that something loads and which line stands there; the one over the map also lends its
 *                 card as the place of the question (`slot`) — the map lies on the stage, above everything in the page
 *   the screens   say `ready`: the world's entrance stands, or the map is loaded and only waits
 *   the question  (`EarlyQuestion.tsx`) says `held`: a question is on the screen — nothing it covers opens before it is answered or left
 * </code>
 * Without a question component for this load nothing is ever held: a map on a page or in a class loads as before.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';

export interface EarlyStage {
  readonly state: 'off' | 'loading' | 'ready' | 'failed';
  readonly line: string;
  readonly fraction: number | null;
  readonly slot: HTMLElement | null;
  readonly held: boolean;
}

const OFF: EarlyStage = { state: 'off', line: '', fraction: null, slot: null, held: false };
const stages = new Map<string, EarlyStage>();
const listeners = new Set<() => void>();

export const stageOf = (id: string): EarlyStage => stages.get(id) ?? OFF;
export function setStage(id: string, next: Partial<EarlyStage>): void {
  const was = stageOf(id);
  if ((Object.keys(next) as (keyof EarlyStage)[]).every((k) => was[k] === next[k])) return;
  stages.set(id, { ...was, ...next });
  for (const one of [...listeners]) one();
}
export const dropStage = (id: string): void => { if (stages.delete(id)) for (const one of [...listeners]) one(); };

const listen = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function useEarlyStage(id: string): EarlyStage {
  return useSyncExternalStore(listen, useCallback(() => stageOf(id), [id]));
}
export function useEarlyHeld(id: string): boolean {
  return useSyncExternalStore(listen, useCallback(() => stageOf(id).held, [id]));
}
/** A page that loads without a layer of its own (the address names no page yet). */
export function EarlyLoads({ id }: { readonly id: string }): null {
  useEffect(() => { setStage(id, { state: 'loading', line: '', fraction: null }); }, [id]);
  return null;
}
/** What a loaded screen says. */
export const earlyReady = (id: string): void => setStage(id, { state: 'ready' });
