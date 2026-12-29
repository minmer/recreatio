/**
 * THE ONE IMPORT PAGE — A DOCUMENT ON ITS WAY. Somebody pasted it once; the import field of the part it belongs to takes it when it
 * opens (`ui/JsonPanel.tsx`, the import page of the Lexicon), so nobody pastes twice. Held in the memory of this tab only: it may
 * hold names of people, so it is never written down, and a reload forgets it.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useSyncExternalStore } from 'react';

import type { ImportId } from './formats';

export interface Held { readonly text: string; readonly value: unknown; readonly format: string; readonly id: ImportId }

let held: Held | null = null;
const heard = new Set<() => void>();
const tell = (): void => { for (const one of [...heard]) one(); };

export function holdDocument(next: Held): void { held = next; tell(); }
/** Taken by a field, or dropped. */
export function letGo(which: Held | null = held): void { if (which !== null && held === which) { held = null; tell(); } }
export const heldNow = (): Held | null => held;
const subscribe = (changed: () => void): (() => void) => { heard.add(changed); return () => { heard.delete(changed); }; };
export const useHeld = (): Held | null => useSyncExternalStore(subscribe, heldNow, () => null);

/** Does the description of an import field name the format of this document? A field takes only what it describes. */
export function describes(description: string, format: string): boolean {
  if (format === '') return false;
  const word = format.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${word}(?![a-z0-9-])`, 'i').test(description);
}

/** The address of the common import page. */
export const IMPORT_ADDRESS = '#/workspace/import';

/** How many documents still wait on the import page: while there are some, the frame offers the way back. */
let left = 0;
export const setLeft = (n: number): void => { if (n !== left) { left = n; tell(); } };
export const useLeft = (): number => useSyncExternalStore(subscribe, () => left, () => 0);

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null; left = 0; tell();
});
