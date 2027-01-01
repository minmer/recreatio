/**
 * PROPOSALS — OPENING WHAT IS READ. A collection this tab has open already is used as it is. Any other is opened BESIDE the tab (`asideStore`): such a
 * store refuses every writing, makes no copy for the assistant and no index of a world, and is forgotten with the page. So opening this page sends
 * nothing to the service but questions.
 */
import type { AreaRow } from '../../areas/area';
import type { Ring } from '../../core/keys';
import { libraryKindOf, type OpenLibrary } from '../library';
import { readByAll } from '../../refs/publicOnly';
import { baseEntryTitle } from '../refLabels';
import { entryTitle, type LibEntry, type Lookup } from '../libraryKinds';
import { asideStore, wholeStore } from '../libraryStore';
import { loadGuard } from '../rights/service';
import { declared } from '../voices/consent';
import type { Collection, Reach, ReadStore, Shelf, Thing } from './model';

/** Whom a collection reaches, as far as this browser knows. */
export const reachOf = (row: Pick<OpenLibrary, 'areaPublic' | 'areaId'>, areas: readonly AreaRow[]): Reach =>
  (row.areaPublic === true ? 'everybody' : areas.find((a) => a.areaId === row.areaId)?.personal === true ? 'me' : 'others');
export const leadsIt = (row: Pick<OpenLibrary, 'areaId' | 'writes'>, areas: readonly AreaRow[]): boolean => row.writes && areas.find((a) => a.areaId === row.areaId)?.myLevel === 'admin';

/** What the service says of a collection: who reads it at all, what it holds back, which voices may be heard. Without an answer it counts as open. */
async function asked(row: OpenLibrary, reach: Reach): Promise<Pick<Collection, 'reach' | 'held' | 'agreed'>> {
  if (reach === 'me' || !row.writes || !['books', 'liturgy'].includes(libraryKindOf(row))) return { reach };
  const [guard, agreed] = await Promise.all([loadGuard(row.libraryId).catch(() => ({ known: false as const })), declared(row.libraryId).catch(() => undefined)]);
  const alone = guard.known && reach === 'others' && !Object.values(guard.readers).some(Boolean);
  return {
    reach: alone ? 'me' : reach, ...(agreed === undefined ? {} : { agreed }),
    ...(guard.known && guard.keeps ? { held: new Set(guard.things.filter((x) => x.reach === 0).map((x) => (x.entryId ?? x.fileId ?? '').toLowerCase())) } : {})
  };
}

/** One view over all of them. Pure, so the checks build theirs the same way. */
export function shelfOf(collections: readonly Collection[], closed: readonly string[] = []): Shelf {
  const at = new Map<string, Thing>(), home = new Map<string, Collection>(), things: Thing[] = [];
  for (const c of collections) for (const e of c.store.all() as readonly Thing[]) {
    const id = e.id.toLowerCase();
    if (at.has(id)) continue;
    at.set(id, e); home.set(id, c); things.push(e);
  }
  const look: Lookup = {
    get: (id) => at.get(id.toLowerCase()),
    byKey: (key) => { for (const c of collections) { const e = c.store.ownByKey(key); if (e !== undefined) return e; } return undefined; },
    texts: (work) => collections.flatMap((c) => c.store.ownTexts(work))
  };
  return {
    collections, things, look, closed,
    get: (id) => at.get(id.toLowerCase()), homeOf: (id) => home.get(id.toLowerCase()),
    title: (e: LibEntry) => (home.get(e.id.toLowerCase())?.kind === 'knowledge' ? baseEntryTitle(e, look) : entryTitle(e, look))
  };
}

/** Opens them one after the other: many large ones at once would stop a phone. */
export async function openShelf(ring: Ring, rows: readonly OpenLibrary[], areas: readonly AreaRow[], stopped: () => boolean, step: (done: number, of: number) => void): Promise<Shelf> {
  const open: Collection[] = [], closed: string[] = [];
  for (const [i, row] of rows.entries()) {
    step(i, rows.length);
    if (stopped()) { closed.push(row.name); continue; }
    let store: ReadStore | null = wholeStore(row.libraryId) ?? null;
    if (store === null) { const beside = asideStore(ring, row); store = await beside.ready().then(() => beside, () => null); }
    if (store === null) closed.push(row.name);
    else open.push({ id: row.libraryId, name: row.name, kind: libraryKindOf(row), forAll: readByAll(row) === true, ...await asked(row, reachOf(row, areas)), leads: leadsIt(row, areas), store });
  }
  step(rows.length, rows.length);
  return shelfOf(open, closed);
}
