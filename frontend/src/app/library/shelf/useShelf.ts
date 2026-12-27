/**
 * THE SHELF, OPENED (2026-12-25, package 6) — every Scriptorium this account reads (its own and the groups' it writes for), the
 * Libraries and Liturgia beside them, synced in the background; the parts of the shelf (`shelfModel.ts`) rebuilt when one of
 * them changes. One calendar of days: the own feasts of an open Liturgia, else the words on the text (`litDayOf`).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Me } from '../../core/me';
import { libraryKindOf, type OpenLibrary } from '../library';
import { storeOf, type LibraryStore } from '../libraryStore';
import type { HomeLook } from '../../scriptorium/sermons/home/HomeBits';
import { litDayOf } from '../../scriptorium/sermons/litDayOf';
import type { DayOf } from '../../scriptorium/sermons/sermonModel';
import { shelfPart, type ShelfPart } from './shelfModel';

export interface Shelf {
  readonly parts: readonly ShelfPart[];
  /** The desk-like look of a part, for the rows and the way (`HomeDroga`). */
  readonly lookOf: (part: ShelfPart) => HomeLook;
  readonly storeOf: (libraryId: string) => LibraryStore | undefined;
  readonly books: readonly LibraryStore[];
  readonly liturgy: readonly OpenLibrary[];
  readonly dayOf: DayOf;
  /** Still opening one of them. */
  readonly opening: boolean;
  /** Anything finished on the shelf — without it the Library looks as it always did. */
  readonly any: boolean;
}

const pad = (n: number): string => String(n).padStart(2, '0');
export const todayIso = (): string => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export function useShelf(me: Me, rows: readonly OpenLibrary[] | null): Shelf {
  const [, setTick] = useState(0);
  const list = useMemo(() => rows ?? [], [rows]);
  const writing = useMemo(() => list.filter((r) => libraryKindOf(r) === 'writing'), [list]);
  const liturgy = useMemo(() => list.filter((r) => libraryKindOf(r) === 'liturgy'), [list]);
  const bookRows = useMemo(() => list.filter((r) => libraryKindOf(r) === 'books'), [list]);
  const stores = useMemo(() => [...writing, ...liturgy, ...bookRows].map((r) => storeOf(me.ring, r)), [writing, liturgy, bookRows, me.ring]);

  useEffect(() => {
    const offs = stores.map((s) => s.subscribe(() => setTick((n) => n + 1)));
    for (const s of stores) void s.sync().then(() => setTick((n) => n + 1), () => undefined);
    return () => offs.forEach((off) => off());
  }, [stores]);

  const sig = stores.map((s) => `${s.libraryId}:${s.revision}:${s.loaded ? 1 : 0}`).join('|');
  const liturgyStores = stores.filter((s) => liturgy.some((r) => r.libraryId === s.libraryId));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feasts = useMemo(() => liturgyStores.flatMap((s) => [...s.all()]), [sig]);
  const dayOf = useCallback<DayOf>((date) => litDayOf(date, feasts), [feasts]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parts = useMemo(() => writing.map((row) => ({ row, store: storeOf(me.ring, row) })).filter((x) => x.store.loaded).map((x) => shelfPart(x.store, x.row, dayOf)), [sig, dayOf]);
  const byId = useMemo(() => new Map(stores.map((s) => [s.libraryId, s])), [stores]);
  const lookOf = useCallback((part: ShelfPart): HomeLook => {
    const row = writing.find((r) => r.libraryId === part.libraryId)!;
    /* Read only: the shelf offers nothing of the workshop (no "add a place of service"). */
    return { library: { ...row, writes: false }, store: byId.get(part.libraryId)!, stations: part.stations, structures: part.structures, byId: part.byId, states: null };
  }, [writing, byId]);
  const storeById = useCallback((id: string) => byId.get(id), [byId]);
  return {
    parts, lookOf, storeOf: storeById, dayOf, liturgy,
    books: stores.filter((s) => bookRows.some((r) => r.libraryId === s.libraryId) && s.loaded),
    opening: stores.some((s) => !s.loaded), any: parts.some((p) => p.finished.length > 0 || p.songbooks.length > 0)
  };
}
