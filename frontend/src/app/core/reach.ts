/**
 * 2026-12-20 — IS THE SERVICE THERE? One answer for the whole app, from what really happened: every question to the service
 * (`session.ts` `call`) notes whether it got an answer. The browser's own `navigator.onLine` only knows about the cable — a dead
 * service, a train tunnel with "one bar", a captive portal all look online to it.
 * <code>
 *   reachable()      the last question got an answer (or nobody has asked yet)
 *   useOffline()     for views: no answer, or the device itself says it has no network
 * </code>
 */

import { useSyncExternalStore } from 'react';

let there = true;
const listeners = new Set<() => void>();

/** Called by `call` — and by nobody else. */
export function noteReach(ok: boolean): void {
  if (there === ok) return;
  there = ok;
  for (const one of [...listeners]) one();
}

export const reachable = (): boolean => there;

export function onReach(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const offline = (): boolean => !there || (typeof navigator !== 'undefined' && navigator.onLine === false);

function subscribe(listener: () => void): () => void {
  const off = onReach(listener);
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => { off(); window.removeEventListener('online', listener); window.removeEventListener('offline', listener); };
}

/** No network right now: what this device keeps is used. */
export const useOffline = (): boolean => useSyncExternalStore(subscribe, offline, () => false);
/** The same, outside a view. */
export const isOffline = offline;
