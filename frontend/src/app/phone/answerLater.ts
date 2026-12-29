/**
 * „ODPOWIEDZIEĆ PÓŹNIEJ" (2026-12-26) — ein Gespräch, dem man noch schreiben will: es steht oben in der
 * Liste, bis man das Zeichen wegnimmt. Es verschwindet nie von selbst — auch nicht nach einer Antwort
 * („jutro dam znać" ist noch keine); danach fragt nur ein Hinweis.
 *
 * Gemerkt auf diesem Telefon unter der Kennung des Gesprächs: darin steht keine Rufnummer (wie bei den
 * Entwürfen, `smsDrafts.ts`), und es geht nichts hinaus.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useSyncExternalStore } from 'react';

const STORE = 'sms.answer';
const EMPTY: Readonly<Record<string, number>> = {};

let marks: Readonly<Record<string, number>> | null = null;
const listeners = new Set<() => void>();

function now(): Readonly<Record<string, number>> {
  if (marks !== null) return marks;
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) ?? '{}') as unknown;
    marks = stored !== null && typeof stored === 'object' && !Array.isArray(stored)
      ? Object.fromEntries(Object.entries(stored).filter((e): e is [string, number] => typeof e[1] === 'number'))
      : EMPTY;
  } catch {
    marks = EMPTY;
  }
  return marks;
}

export const toAnswer = (threadId: string): boolean => now()[threadId] !== undefined;

export function setToAnswer(threadId: string, on: boolean): void {
  const next: Record<string, number> = { ...now() };
  if (on) next[threadId] = Date.now(); else delete next[threadId];
  marks = next;
  try {
    if (Object.keys(next).length === 0) localStorage.removeItem(STORE); else localStorage.setItem(STORE, JSON.stringify(next));
  } catch {
    // voll oder gesperrt: dann nur, bis die App schliesst
  }
  for (const l of listeners) l();
}

/** {Gespräch: seit wann} */
export const useToAnswer = (): Readonly<Record<string, number>> =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, now);

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  marks = null; for (const l of listeners) l();
});
