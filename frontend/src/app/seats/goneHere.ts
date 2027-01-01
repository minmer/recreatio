/**
 * 2026-12-31 (0171, DECISIONS.md R36) — PLACES SOMEBODY TOOK THIS ACCOUNT AWAY FROM, and to which it can still come back: read with the places of the account
 * (`accountSeats.ts`), so that the page of such a place can say so (`ComeBack.tsx`) without asking anything itself. Only in this tab, only while signed in.
 */

import { useEffect, useState } from 'react';

import type { GoneSeat } from './seat';
import { announceSeats, SEATS_EVENT } from './seatKeep';

export type Returnable = GoneSeat & { readonly until: string };
export const returnable = (one: GoneSeat): one is Returnable => one.until != null;

let gone: readonly Returnable[] = [];

export function setGone(next: readonly GoneSeat[]): void {
  const now = next.filter(returnable);
  if (now.length === 0 && gone.length === 0) return;
  gone = now;
  announceSeats();
}

/** Those that belong to this page; one whose page nobody knows is named everywhere rather than nowhere. */
export const goneAt = (path: string): readonly Returnable[] => gone.filter((one) => path === '' || one.under == null || one.under === path);

export function useGoneAt(path: string): readonly Returnable[] {
  const [here, setHere] = useState(() => goneAt(path));
  useEffect(() => {
    const look = () => setHere(goneAt(path));
    look();
    window.addEventListener(SEATS_EVENT, look);
    return () => window.removeEventListener(SEATS_EVENT, look);
  }, [path]);
  return here;
}
