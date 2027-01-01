/** VERSIONS — what is open in this tab, as the page of a text needs it: names, who points where, and the index of words, built while one reads. */
import { useEffect, useMemo, useState } from 'react';

import { ids, type LibEntry } from '../libraryKinds';
import { loadedStores, type Entry, type LibraryStore } from '../libraryStore';
import { pointsAt } from '../pointsAt';
import { equalIndex, type EqualIndex } from './equal';
import { groundOf, type Ground } from './load';
import { NO_PLACE, type World } from './page';
import type { History } from './repair';

/** Draws again when something in an open collection changes; `stamp` says what it was drawn from. */
export function useOpenStores(): { readonly stores: readonly LibraryStore[]; readonly stamp: string } {
  const [, tick] = useState(0), stores = loadedStores();
  const which = stores.map((s) => s.libraryId).join('|');
  useEffect(() => {
    let due = false;
    const soon = () => { if (due) return; due = true; setTimeout(() => { due = false; tick((n) => n + 1); }, 60); };
    const offs = loadedStores().map((s) => s.subscribe(soon));
    return () => { for (const off of offs) off(); };
  }, [which]);
  return { stores, stamp: stores.map((s) => `${s.libraryId}:${s.revision}`).join('|') };
}

/** Everything that points at an entry. A text of Liturgia names its work by the work's own name, which the index of references does not read. */
export function pointingAt(id: string, ground: Ground): Entry[] {
  const hits = pointsAt([id]).hits.map((h) => h.thing as Entry).filter((e) => !NO_PLACE.has(e.kind));
  const texts = ground.get(id)?.kind !== 'lit_work' ? [] : loadedStores().filter((s) => s.own(id) !== undefined).flatMap((s) => s.ofKind('lit_text').filter((e) => ids(e.data, '_refs').includes(id)));
  return [...new Map([...hits, ...texts].map((e) => [e.id, e])).values()];
}

/** Versions and quotations first, long own texts last: what is asked for most is there first. */
const rank = (e: LibEntry): number => (e.kind === 'wording' || e.kind === 'quote' ? 0 : e.kind === 'text' || e.kind === 'delivery' ? 2 : 1);

export function useWorld(): { readonly world: World; readonly ground: Ground; readonly stamp: string; /** Everything that is open has been looked through. */ readonly whole: boolean } {
  const { stores, stamp } = useOpenStores();
  const [index, setIndex] = useState<EqualIndex | null>(null), [whole, setWhole] = useState(false);
  useEffect(() => {
    let stop = false;
    const all = stores.flatMap((s) => s.all()).sort((a, b) => rank(a) - rank(b));
    void (async () => {
      /* versions and quotations are few and are asked for most: they answer before the long texts are read */
      const first = all.filter((e) => rank(e) === 0);
      if (first.length < all.length) { const some = await equalIndex(first, undefined, () => stop); if (!stop) setIndex((had) => had ?? some); }
      const made = await equalIndex(all, undefined, () => stop);
      if (!stop) { setIndex(made); setWhole(true); }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ground = useMemo(() => groundOf(undefined), [stamp]);
  const world = useMemo((): World => ({
    look: { get: (id) => ground.get(id), byKey: () => undefined },
    pointing: (id) => pointingAt(id, ground),
    equal: index
  }), [ground, index]);
  return { world, ground, stamp, whole };
}

/** Earlier states of an entry from the service, the newest first; nothing where they cannot be read. */
export const historyHere: History = async function* (entryId) {
  const store = loadedStores().find((s) => s.own(entryId) !== undefined || s.ownsHeavy(entryId));
  if (store === undefined) return;
  const { loadVersions } = await import('../../cogita/versions');
  const { versions } = await loadVersions(store.libraryId, entryId);
  for (const row of [...versions].sort((a, b) => b.version - a.version)) {
    const doc = await store.versionLeft(entryId, row).catch(() => null);
    if (doc !== null) yield doc;
  }
};
