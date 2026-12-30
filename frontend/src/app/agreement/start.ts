/**
 * THE DOORKEEPER BEFORE WRITING, started once with the app (`mount.tsx`). It stays small: what counts as writing, the question to the service
 * and the dialog (`gate.ts`) come with the first changing request of somebody who is really there.
 *
 * Nobody is asked when nobody is there to answer: work the app does by itself (`core/lanes.ts`), a page in the background, a page nobody has
 * touched for ten minutes. Such a request goes on as before, and the person is asked the next time they write.
 * The hidden worker of the Android app (`runner.ts`) does not start this at all.
 */
import { carryWriting } from '../core/session';
import type * as Gate from './gate';
import { holding } from './terms';

const THERE_MS = 10 * 60_000;

let touched = 0;
let pressed = 0;
let entered = 0;

/** When somebody last touched the page, pressed something, and pressed Enter (sending with the keyboard). */
export const lastSigns = (): { readonly touched: number; readonly pressed: number; readonly entered: number } => ({ touched, pressed, entered });

let gate: typeof Gate | null = null;

export function startAgreement(): void {
  if (typeof window === 'undefined') return;
  const quiet = { capture: true, passive: true } as const;
  window.addEventListener('pointerdown', () => { touched = pressed = Date.now(); }, quiet);
  window.addEventListener('keydown', (e) => { touched = Date.now(); if (e.key === 'Enter') entered = touched; }, quiet);
  window.addEventListener('input', () => { touched = Date.now(); }, quiet);

  carryWriting((method, path, lane) => {
    const now = holding();
    if (now === null || lane !== 'now' || document.hidden || Date.now() - touched > THERE_MS) return undefined;
    /* At once where it is known already: a request on leaving the page must not wait for anything. */
    if (gate !== null) return gate.beforeWriting(method, path, now);
    return import('./gate').then((g) => { gate = g; return g.beforeWriting(method, path, now); }, () => undefined);
  });
}
