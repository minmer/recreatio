/**
 * THE SWITCH FOR ORBIS — a part that is being built. Per device (`localStorage['recreatio.orbis'] === 'on'`), off by
 * default, nothing synced; the operator turns it on under Account → This device. It hides, it does not protect: the code
 * is public either way.
 */

import { useSyncExternalStore } from 'react';

const KEY = 'recreatio.orbis';
const EVENT = 'recreatio:orbis';

export function orbisOn(): boolean {
  try { return globalThis.localStorage?.getItem(KEY) === 'on'; } catch { return false; }
}

export function setOrbisOn(on: boolean): void {
  try {
    if (on) globalThis.localStorage?.setItem(KEY, 'on');
    else globalThis.localStorage?.removeItem(KEY);
  } catch { /* A locked storage keeps the switch off. */ }
  globalThis.dispatchEvent?.(new Event(EVENT));
}

/** This tab's switch and the one of another tab (`storage`). */
function subscribe(changed: () => void): () => void {
  window.addEventListener(EVENT, changed);
  window.addEventListener('storage', changed);
  return () => {
    window.removeEventListener(EVENT, changed);
    window.removeEventListener('storage', changed);
  };
}

export const useOrbisOn = (): boolean => useSyncExternalStore(subscribe, orbisOn, () => false);
