/**
 * TRIALS — things that are finished in the code but still being looked at stand beside the old ones, behind a switch. Each has a name here, is off
 * until somebody switches it on, and is remembered for one account on this device. The switches stand on the account page
 * (`account/Trials.tsx`) and show only to the operator of the service.
 *
 * A SWITCH HIDES AND PROTECTS NOTHING. It only keeps unfinished things out of sight; whoever sets the value by hand sees them too. So nothing that
 * somebody must not see or do may ever rest on it: that is decided by keys and by the service.
 *
 * To add one: a name in `TRIALS`, and its words in `account.trials.<name>` in every language. When the thing is there for everybody, the name goes.
 */

import { useSyncExternalStore } from 'react';

import { isObject } from './jsonKit';
import { whoNow } from './session';

export const TRIALS = ['orbis-filters', 'sources', 'orbis-3d', 'orbis-town', 'recovery'] as const;
export type Trial = (typeof TRIALS)[number];

const slot = (accountId: string): string => `recreatio:trials:${accountId}`;
const listeners = new Set<() => void>();

/** What is on for this account, as it lies on the device. */
function kept(accountId: string): Readonly<Record<string, unknown>> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(slot(accountId)) ?? '{}');
    return isObject(raw) ? raw : {};
  } catch { return {}; }
}

/** Is it on? Without an account (a visitor, a link, a place in a class) never. */
export function trialOn(name: Trial): boolean {
  const who = whoNow();
  return who !== null && kept(who.accountId)[name] === true;
}

/** `false`: this browser keeps nothing, so it stays as it was. */
export function setTrial(name: Trial, on: boolean): boolean {
  const who = whoNow();
  if (who === null) return false;
  const { [name]: _, ...rest } = kept(who.accountId);
  const now = on ? { ...rest, [name]: true } : rest;
  try {
    if (Object.keys(now).length === 0) localStorage.removeItem(slot(who.accountId)); else localStorage.setItem(slot(who.accountId), JSON.stringify(now));
  } catch { return false; }
  for (const one of listeners) one();
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  /* Another tab of the same browser. */
  const other = (e: StorageEvent): void => { if (e.key === null || e.key.startsWith(slot(''))) listener(); };
  window.addEventListener('storage', other);
  return () => { listeners.delete(listener); window.removeEventListener('storage', other); };
}

/** The same for a component: it follows the switch. */
export const useTrial = (name: Trial): boolean => useSyncExternalStore(subscribe, () => trialOn(name), () => false);
