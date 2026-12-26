/**
 * 2026-12-26 (owner) — HOW MUCH IS LOADED BEFORE IT IS OPENED, chosen on this device (Account → Storage on this device):
 * <code>
 *   off     nothing (for everyone, until chosen otherwise)
 *   light   a little of what will probably be opened next: the last messages of every conversation, the next days, the last group
 *   full    all of it: every conversation with its pages, the open one to its beginning, the forms of the groups
 * </code>
 * Per device, not per account: a telephone on mobile data and the computer at home want different things. `core/ahead.ts` obeys it for
 * every task that waits for a choice (`idle`); the next step of what already runs (the next question's picture) is not a choice.
 */

import { useSyncExternalStore } from 'react';

export type PreloadMode = 'off' | 'light' | 'full';
export const PRELOAD_MODES: readonly PreloadMode[] = ['off', 'light', 'full'];
const RANK: Record<PreloadMode, number> = { off: 0, light: 1, full: 2 };

const SLOT = 'rc.preload';
const listeners = new Set<() => void>();
let now: PreloadMode | null = null;

export const readPreload = (text: string | null): PreloadMode => PRELOAD_MODES.find((one) => one === text) ?? 'off';

export function preloadMode(): PreloadMode {
  if (now === null) {
    try { now = readPreload(typeof localStorage === 'undefined' ? null : localStorage.getItem(SLOT)); } catch { now = 'off'; }
  }
  return now;
}

/** Is at least this much wanted here? */
export const preloads = (least: 'light' | 'full', mode: PreloadMode = preloadMode()): boolean => RANK[mode] >= RANK[least];

export function setPreloadMode(mode: PreloadMode): void {
  now = mode;
  try { if (mode === 'off') localStorage.removeItem(SLOT); else localStorage.setItem(SLOT, mode); } catch { /* then until the app closes */ }
  for (const one of [...listeners]) one();
}

export function onPreload(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const usePreloadMode = (): PreloadMode => useSyncExternalStore(onPreload, preloadMode, () => 'off');
