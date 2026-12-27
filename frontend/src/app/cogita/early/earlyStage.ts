/**
 * 2026-12-26 — WHAT THE QUESTION FOR WAITING AND THE LOADING LAYERS TELL EACH OTHER, one small state per load (`worldScreenLoadId`):
 * <code>
 *   the layers    (`worldmap/WorldLoading.tsx`) say that something loads and which line stands there; the one over the map also lends its
 *                 card as the place of the question (`slot`) — the map lies on the stage, above everything in the page
 *   the screens   say `ready`: the world's entrance stands, or the map is loaded and only waits
 *   the question  (`EarlyQuestion.tsx`) says `held`: a question is on the screen — nothing it covers opens before it is answered or left
 *   first         2026-12-27 (the owner: the question "when the world is rendered … in this moment, it is needed") — the map's build keeps the
 *                 device busy for seconds, and a question that comes 0.3 s after it began came after it was over. So the screen asks
 *                 (`mapBegins`) for the question FIRST and builds once it says that it stands (`first` false again) or that there is none;
 *                 never where the last load of this map on this device was quick (`QUICK_MS`)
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
  /** A question component stands around this load (it answers `first`). */
  readonly there: boolean;
  /** The map waits to be built until the question stands. */
  readonly first: boolean;
}

const OFF: EarlyStage = { state: 'off', line: '', fraction: null, slot: null, held: false, there: false, first: false };
const stages = new Map<string, EarlyStage>();
const listeners = new Set<() => void>();

export const stageOf = (id: string): EarlyStage => stages.get(id) ?? OFF;
export function setStage(id: string, next: Partial<EarlyStage>): void {
  const was = stageOf(id);
  if ((Object.keys(next) as (keyof EarlyStage)[]).every((k) => was[k] === next[k])) return;
  stages.set(id, { ...was, ...next });
  if (next.state === 'ready') mapStands(id);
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
export const earlyReady = (id: string): void => { BEGAN.delete(id); setStage(id, { state: 'ready' }); };

/* -- 2026-12-27 — how long a map took the last time on this device ------------------------------------------------------------- */

/** A map that stood within this time needs no question. */
export const QUICK_MS = 1_500;
/** Never measured here: a base with so many questions is taken for a slow one. */
const MANY = 800;
const BEGAN = new Map<string, number>();
const tookKey = (id: string) => `cg-map-ms:${id}`;
/** The map is about to be built. Whether a question should stand before that. */
export function mapBegins(id: string, cards: number): boolean {
  BEGAN.set(id, Date.now());
  let took = NaN;
  try { took = Number(localStorage.getItem(tookKey(id)) ?? 'NaN'); } catch { /* nothing kept */ }
  return Number.isFinite(took) ? took >= QUICK_MS : cards >= MANY;
}
function mapStands(id: string): void {
  const at = BEGAN.get(id);
  if (at === undefined) return;
  BEGAN.delete(id);
  try { localStorage.setItem(tookKey(id), String(Date.now() - at)); } catch { /* nothing kept */ }
}
/** Once the question stands before the map (or there is none, or `most` ms are over). Returns the way to stop. */
export function whenAsked(id: string, most: number, go: () => void): () => void {
  let over = false;
  const end = () => { if (over) return false; over = true; listeners.delete(look); window.clearTimeout(tm); return true; };
  const look = () => { if (!stageOf(id).first && end()) go(); };
  const tm = window.setTimeout(() => { if (end()) { setStage(id, { first: false }); go(); } }, most);
  listeners.add(look);
  look();
  return () => { end(); };
}
