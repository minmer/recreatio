/** FETCHING — "ALWAYS SHOW FETCHED TEXTS ON THIS DEVICE": one note on this device, on or not. The only thing this part ever writes down; never a text, never a place. */
import { useSyncExternalStore } from 'react';

const NOTE = 'recreatio:fetch-show';
let here: boolean | null = null;
const listeners = new Set<() => void>();

export function showsAlways(): boolean {
  if (here === null) { try { here = localStorage.getItem(NOTE) === '1'; } catch { here = false; } }
  return here;
}
export function setShowsAlways(on: boolean): void {
  here = on;
  try { if (on) localStorage.setItem(NOTE, '1'); else localStorage.removeItem(NOTE); } catch { /* then it holds until the page closes */ }
  for (const l of listeners) l();
}
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useShowsAlways = (): boolean => useSyncExternalStore(subscribe, showsAlways, () => false);
