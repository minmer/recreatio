/**
 * REVIEW LOG — WHAT CAN BE CHECKED IN A COLLECTION, with the fingerprint of its content now: in Orbis the towers and the world itself (its title,
 * regions and their questions), elsewhere the entries. A tower also rests on what it names in the Lexicon and the Bibliotheca: a changed
 * entry there makes the tower due again. Both the log in the app and the part for assistants (`reviewPart.ts`) read this.
 */

import type { OrbisBuilt, OrbisRest } from '../aiAccess/orbisSnapshot';
import type { Ring } from '../core/keys';
import type { LibraryRow } from '../library/library';
import type { Entry, LibraryStore } from '../library/libraryStore';
import type { Words } from '../orbis/content/content';
import type { Target } from './reviewRecord';

export interface TargetSet {
  readonly name: string;
  /** Orbis: the state of the layer. */
  readonly state?: number;
  readonly targets: readonly Target[];
  /** What targets rest on in other collections: as the tower names it, and its fingerprint. */
  readonly others: Readonly<Record<string, { readonly name?: string; readonly print: string }>>;
  /** Collections named by a shelf that could not be read: their entries are not compared. */
  readonly unread: number;
}

/** The service opens at most 64 MB; more than this would not fit into the part an assistant gets. */
export const MAX_TARGETS = 50_000;
/** My notes and studios have no log. */
export const isReviewed = (kind: string): boolean => kind !== 'notes' && kind !== 'studio';

const words = (w: Words | undefined): string => (w === undefined ? '' : typeof w === 'string' ? w : Object.values(w).find((x) => x !== '') ?? '');

async function openOne(ring: Ring, library: string): Promise<{ readonly store: LibraryStore; readonly row: LibraryRow; readonly name: string } | null> {
  const { loadLibraries, openLibraries } = await import('../library/library');
  const { storeOf } = await import('../library/libraryStore');
  const row = (await loadLibraries()).libraries.find((r) => r.libraryId.toLowerCase() === library.toLowerCase());
  if (row === undefined) return null;
  const [open] = await openLibraries(ring, [row]);
  if (open === undefined) return null;
  const store = storeOf(ring, open);
  /* One that was already running may have begun before the state the service named; the second one has not. */
  await store.sync();
  await store.sync();
  return store.loaded ? { store, row: open, name: open.name } : null;
}

const entryPrint = async (e: Pick<Entry, 'kind' | 'data'>): Promise<string> => (await import('../aiAccess/orbisSnapshot')).printOf({ kind: e.kind, data: e.data });

/** The entries behind the references of the towers, opened once per collection. */
async function resolveRests(ring: Ring, rests: ReadonlyMap<string, readonly OrbisRest[]>): Promise<{ readonly byTower: ReadonlyMap<string, readonly string[]>; readonly others: TargetSet['others']; readonly unread: number }> {
  const { nameBook } = await import('../refs/names');
  const open = new Map<string, { readonly store: LibraryStore; readonly find: (name: string) => string | undefined } | null>();
  const others: Record<string, { name?: string; print: string }> = {};
  const byTower = new Map<string, string[]>();
  for (const [tower, list] of rests) {
    const ids = new Set<string>();
    for (const rest of list) {
      const key = rest.library.toLowerCase();
      if (!open.has(key)) {
        const one = await openOne(ring, rest.library).catch(() => null);
        open.set(key, one === null ? null : { store: one.store, find: nameBook(one.store.all()) });
      }
      const id = open.get(key)?.find(rest.entry);
      const entry = id === undefined ? undefined : open.get(key)!.store.get(id);
      if (entry === undefined) continue;
      ids.add(entry.id);
      others[entry.id] ??= { name: rest.on, print: await entryPrint(entry) };
    }
    if (ids.size > 0) byTower.set(tower, [...ids]);
  }
  return { byTower, others, unread: [...open.values()].filter((x) => x === null).length };
}

export async function orbisTargets(ring: Ring, library: string, built: OrbisBuilt): Promise<TargetSet> {
  const { byTower, others, unread } = await resolveRests(ring, built.rests);
  const { doc } = built;
  const title = words((doc.world as { readonly world?: { readonly title?: Words } }).world?.title) || doc.handle;
  const regions = new Map(doc.regions.map((r) => [r.name, words(r.title) || r.name]));
  return {
    name: title, state: doc.state, others, unread,
    targets: [
      { id: library.toLowerCase(), name: doc.handle, title, print: built.worldPrint },
      ...doc.towers.map((t) => ({ id: t.id, name: t.name, title: words(t.title), in: regions.get(t.region) ?? t.region, print: t.print, ...(byTower.has(t.id) ? { rests: byTower.get(t.id)! } : {}) }))
    ].slice(0, MAX_TARGETS)
  };
}

async function entryTargets(ring: Ring, library: string): Promise<TargetSet | null> {
  const one = await openOne(ring, library);
  if (one === null) return null;
  const [{ snapshotDoc }, { libraryKindOf }] = await Promise.all([import('../aiAccess/aiSnapshot'), import('../library/library')]);
  /* The entries an assistant reads (`get_entry`), under the names it reads. */
  const doc = snapshotDoc([{ store: one.store, kind: libraryKindOf(one.row), name: one.name, readers: 'members' }], one.store.libraryId, '', false);
  const targets: Target[] = [];
  for (const e of doc.entries.slice(0, MAX_TARGETS)) {
    const entry = one.store.get(e.id);
    if (entry === undefined) continue;
    const name = e.key ?? e.ref;
    targets.push({ id: entry.id, ...(name === undefined ? {} : { name }), title: e.title, in: e.kindName, print: await entryPrint(entry) });
  }
  return { name: one.name, targets, others: {}, unread: 0 };
}

/** `null`: this collection cannot be read here. `built`: the layer, if somebody has read it already. */
export async function targetsOf(ring: Ring, library: string, kind: string, options: { readonly built?: OrbisBuilt; readonly say?: (done: number, total: number) => void } = {}): Promise<TargetSet | null> {
  if (kind !== 'orbis') return entryTargets(ring, library);
  const built = options.built ?? await (await import('../aiAccess/orbisSnapshot')).openOrbis(ring, library, options.say);
  return orbisTargets(ring, library, built);
}
