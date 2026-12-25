/**
 * 2026-12-25 — JOINT 2: WHAT POINTS HERE (Common goal, DECISIONS.md A3.2), on top of `refIndex.ts`. Computed in the browser from
 * what this tab has open; never stored. An overview that uses it says what it did not look at (`missing`: stores this account
 * may read that are not open in this tab) and opens them with one button (`openStores`); when nothing is missing it says nothing.
 * <code>
 *   pointsAt(targets)   every entry that points at one of these (ids, or addresses "person:…", "event:…" — joint 1)
 *   openStores(stores)  open them; the hits then come with the next call
 *   textsAbout(targets) only texts of the Scriptorium, each with its deliveries, newest first
 *   warmPointsAt()      build the index ahead, in short slices (2026-12-25)
 * </code>
 */

import { ringHere } from '../core/ringOf';
import { openedLibraryNames, openedLibraryRow, openedLibraryRows, type LibraryKind, libraryKindOf } from './library';
import { loadedStores, storeOf, type Entry, type LibraryStore } from './libraryStore';
import { referenceIndex, warmReferenceIndex } from './refIndex';
import { str } from './libraryKinds';

/** A store this account may read: its id, name and kind. */
export interface Store {
  readonly libraryId: string;
  readonly areaId: string;
  readonly name: string;
  readonly kind: LibraryKind;
}

/** One thing that points at a target. */
export interface Hit {
  /** The pointing entry. */
  readonly thing: Entry;
  readonly store: Store;
  /** The target it points at (as asked). */
  readonly target: string;
  /** The place in the target („J 6,35", „12:40", an occurrence) — or empty. */
  readonly place: string;
  /** The field it stands in. */
  readonly field: string;
  /** Its day (a date of the thing, else the day it changed), `YYYY-MM-DD`. */
  readonly date: string;
}

const storeOfRow = (s: LibraryStore): Store => {
  const row = openedLibraryRow(s.libraryId);
  return { libraryId: s.libraryId, areaId: s.areaId, name: openedLibraryNames().get(s.libraryId) ?? '', kind: row === undefined ? 'books' : libraryKindOf(row) };
};

const dayOf = (e: Entry): string => {
  const own = str(e.data, 'date');
  return /^\d{4}-\d{2}-\d{2}/.test(own) ? own.slice(0, 10) : e.updatedAt.slice(0, 10);
};

const isBooks = (s: LibraryStore): boolean => openedLibraryRow(s.libraryId) === undefined || libraryKindOf(openedLibraryRow(s.libraryId)!) !== 'knowledge';

/**
 * 2026-12-25 — read ahead: the index over the open stores is built in short slices, so the first `pointsAt` / `textsAbout` only
 * looks keys up. Call it when a list that will ask is in sight.
 */
export const warmPointsAt = (): Promise<void> => warmReferenceIndex(loadedStores(), isBooks);

/** Which readable stores are not open in this tab (`kinds`: only these kinds of store). */
export function storesNotOpen(kinds?: readonly LibraryKind[]): Store[] {
  const open = new Set(loadedStores().map((s) => s.libraryId));
  return openedLibraryRows()
    .filter((r) => !open.has(r.libraryId) && (kinds === undefined || kinds.includes(libraryKindOf(r))))
    .map((r) => ({ libraryId: r.libraryId, areaId: r.areaId, name: openedLibraryNames().get(r.libraryId) ?? '', kind: libraryKindOf(r) }));
}

/** Everything that points at one of `targets`, in every store this tab has open; `missing`: what was not looked at. */
export function pointsAt(targets: readonly string[], kinds?: readonly LibraryKind[]): { readonly hits: readonly Hit[]; readonly missing: readonly Store[] } {
  const stores = loadedStores();
  const index = referenceIndex(stores, isBooks);
  const asked = new Set(targets.map((x) => x.toLowerCase()));
  const hits: Hit[] = [];
  /* 2026-12-25 — one row per store and call, not one per hit (the names are read once) */
  const rows = new Map<string, Store>();
  for (const target of asked) {
    for (const h of index.to(target)) {
      let store = rows.get(h.store.libraryId);
      if (store === undefined) { store = storeOfRow(h.store); rows.set(h.store.libraryId, store); }
      if (kinds !== undefined && !kinds.includes(store.kind)) continue;
      if (asked.has(h.from.id.toLowerCase())) continue;
      hits.push({ thing: h.from as Entry, store, target, place: h.ref.locator, field: h.ref.field, date: dayOf(h.from as Entry) });
    }
  }
  hits.sort((a, b) => b.date.localeCompare(a.date));
  return { hits, missing: storesNotOpen(kinds) };
}

/** The one button: open these stores (each loads in the background; the next `pointsAt` sees them). */
export async function openStores(stores: readonly Pick<Store, 'libraryId' | 'areaId'>[]): Promise<void> {
  const ring = ringHere();
  if (ring === null) return;
  await Promise.all(stores.map((s) => storeOf(ring, s).ready().catch(() => undefined)));
}

/** A text of the Scriptorium with its deliveries. */
export interface TextAbout {
  readonly text: Entry;
  readonly store: Store;
  readonly deliveries: readonly Entry[];
  /** The newest day: of its last delivery, else of the text. */
  readonly date: string;
  readonly place: string;
}

/** Only texts (a delivery that points counts for its text), each with its deliveries, newest first. */
export function textsAbout(targets: readonly string[]): { readonly texts: readonly TextAbout[]; readonly missing: readonly Store[] } {
  const { hits, missing } = pointsAt(targets, ['writing']);
  const byText = new Map<string, TextAbout>();
  const stores = new Map(loadedStores().map((s) => [s.libraryId, s]));
  /* 2026-12-25 — the deliveries of a store grouped by text once per call, not filtered again for every text */
  const grouped = new Map<string, Map<string, Entry[]>>();
  const deliveriesOf = (store: LibraryStore | undefined, textId: string): Entry[] => {
    if (store === undefined) return [];
    let byText = grouped.get(store.libraryId);
    if (byText === undefined) {
      byText = new Map();
      for (const d of store.ofKind('delivery')) {
        if (!Array.isArray(d.data.texts)) continue;
        for (const x of new Set(d.data.texts.filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase()))) {
          const list = byText.get(x);
          if (list === undefined) byText.set(x, [d]); else list.push(d);
        }
      }
      grouped.set(store.libraryId, byText);
    }
    return [...(byText.get(textId.toLowerCase()) ?? [])];
  };
  for (const h of hits) {
    const store = stores.get(h.store.libraryId);
    const texts: Entry[] = h.thing.kind === 'text' ? [h.thing]
      : h.thing.kind === 'delivery' ? (Array.isArray(h.thing.data.texts) ? h.thing.data.texts : []).map((id) => (typeof id === 'string' ? store?.own(id) : undefined)).filter((e): e is Entry => e !== undefined && e.kind === 'text')
      : [];
    for (const text of texts) {
      if (byText.has(text.id)) continue;
      const deliveries = deliveriesOf(store, text.id).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
      byText.set(text.id, { text, store: h.store, deliveries, date: deliveries[0] === undefined ? dayOf(text) : dayOf(deliveries[0]), place: h.place });
    }
  }
  return { texts: [...byText.values()].sort((a, b) => b.date.localeCompare(a.date)), missing };
}
