/**
 * WHAT SOMEONE HAS (package 6) — the menu's block with Masses, Bookings, Register, Forms and Pages shows only what
 * this account has, and takes its name from it (COMMON-GOAL §4.6 with the corrections of People & Groups):
 * <code>
 *   masses     a calendar of services (Mass, confession, devotion) that is not archived
 *   bookings   something to book (a resource), or a booking that waits
 *   registry   a group this account reads holds a register (`GET /workspace/registers`)
 *   forms      a form, or new entries
 *   pages      a page this account leads, or one it works on
 * </code>
 * Everything stays reachable by its address and by Ctrl K; the menu only leaves out what would be an empty place.
 * Asked from what the frame loads anyway (kept on the device: `core/copies.ts`), once a minute at most.
 */

import { useEffect, useState } from 'react';

import { isLiturgy } from '../calendar/agenda';
import { loadCalendars, type CalendarRow } from '../calendar/calendar';
import { callFrom, keptFirst, NotKept, type From } from '../core/copies';
import type { Desk } from '../workspace/desk';
import { deskNow, modulesNow } from '../workspace/viewData';

export interface Has {
  readonly masses: boolean;
  readonly bookings: boolean;
  readonly registry: boolean;
  readonly forms: boolean;
  readonly pages: boolean;
}

/** Pure — from what was loaded. */
export function hasOf(input: {
  calendars: readonly Pick<CalendarRow, 'itemKind' | 'archived'>[];
  resources: number;
  bookingsWaiting: number;
  /** How many groups with a register this account reads; -1: not known (a service from before `/workspace/registers`). */
  registers: number;
  modules: readonly { kind: string }[];
  formsNew: number;
  desk: Pick<Desk, 'pages' | 'open'> | null;
}): Has {
  return {
    masses: input.calendars.some((c) => c.archived !== true && isLiturgy(c.itemKind)),
    bookings: input.resources > 0 || input.bookingsWaiting > 0,
    /* Not known: shown, as before package 6 — nothing disappears while the service is older than the site. */
    registry: input.registers !== 0,
    forms: input.formsNew > 0 || input.modules.some((m) => m.kind === 'form'),
    pages: input.desk !== null && (input.desk.pages.some((p) => p.aliasOf === null) || input.desk.open.length > 0)
  };
}

export type ParishName = { readonly key: 'shell.nav.block.parish' | 'shell.nav.block.office' } | { readonly key: 'shell.nav.block.pair'; readonly a: string; readonly b: string } | null;

/**
 * Pure — the block's name from what is in it: services or a register make a parish; three or more other things an
 * office; two are named themselves („Forms and pages"); one stands without a heading.
 */
export function parishName(entries: readonly { place: string; label: string }[]): ParishName {
  if (entries.some((e) => e.place === 'masses' || e.place === 'registry')) return { key: 'shell.nav.block.parish' };
  if (entries.length >= 3) return { key: 'shell.nav.block.office' };
  if (entries.length === 2) return { key: 'shell.nav.block.pair', a: entries[0]!.label, b: entries[1]!.label };
  return null;
}

/* What failed counts as nothing — but a copy this device does not have leaves the early answer out (no menu that jumps). */
const quiet = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch((e: unknown) => { if (e instanceof NotKept) throw e; return fallback; });

async function load(from: From, counts: { bookingsWaiting: number; formsNew: number }): Promise<Has> {
  const [calendars, resources, registers, modules, desk] = await Promise.all([
    quiet(loadCalendars(from).then((r) => r.calendars), []),
    quiet(callFrom<{ resources: readonly unknown[] }>(from, '/workspace/resources').then((r) => r.resources.length), 0),
    quiet(callFrom<{ areas: readonly string[] }>(from, '/workspace/registers').then((r) => r.areas.length), -1),
    quiet(modulesNow(from), []),
    quiet(deskNow(from), null)
  ]);
  return hasOf({ calendars, resources, registers, modules, desk, ...counts });
}

/** What this account has — `undefined` until something (kept or fresh) is known. */
export function useHas(counts: { bookingsWaiting: number; formsNew: number }, stamp: unknown): Has | undefined {
  const [has, setHas] = useState<Has | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void keptFirst((from) => load(from, counts), (found) => { if (live) setHas(found); }).catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts.bookingsWaiting > 0, counts.formsNew > 0, stamp]);
  return has;
}
