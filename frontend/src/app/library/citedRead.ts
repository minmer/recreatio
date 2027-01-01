/**
 * 2026-12-31 (0171, DECISIONS.md R37) — A SOURCE THAT A PLACE FOR LEARNING READS ONLY WHERE A WORLD CITES IT. The service does not give it the collection, only
 * single entries by their id (`cited: true` in its row). Which ids those are, stands in what the place reads already: a citation is kept as the id of its entry.
 * What the cited entries name themselves (the author of a book, the book of a quotation) is asked for in the same way, a few steps far.
 */

import type { EntrySource } from './library';
import type { LibraryStore } from './libraryStore';

const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
interface Readable { readonly id: string; readonly data: unknown }
type Got = Awaited<ReturnType<EntrySource>>;

/** The ids these entries name and that are none of them. */
export function namedIn(entries: Iterable<Readable>): Set<string> {
  const own = new Set<string>(), named = new Set<string>();
  for (const one of entries) {
    own.add(one.id.toLowerCase());
    for (const id of JSON.stringify(one.data ?? null).match(UUIDS) ?? []) named.add(id.toLowerCase());
  }
  for (const id of own) named.delete(id);
  return named;
}

/** `load`: single entries by id. `from`: what is read already (the world and its other sources). Called again it asks only for what is named since. */
export function citedSource(load: (ids: readonly string[]) => Promise<Got>, from: () => Iterable<Readable>): EntrySource {
  const asked = new Set<string>();
  return async (since, ids) => {
    if (ids !== undefined) return load(ids);
    const next = [...namedIn(from())].filter((id) => !asked.has(id));
    if (next.length === 0) return { now: since ?? new Date().toISOString(), entries: [] };
    const got = await load(next);
    /* Only now: what could not be asked for is asked for the next time. */
    for (const id of next) asked.add(id);
    return got;
  };
}

/** What the cited entries name themselves; so many steps at most. */
const STEPS = 3;
export async function followCited(store: Pick<LibraryStore, 'sync' | 'all'>): Promise<void> {
  for (let i = 0; i < STEPS; i += 1) {
    const had = store.all().length;
    await store.sync();
    if (store.all().length === had) return;
  }
}
