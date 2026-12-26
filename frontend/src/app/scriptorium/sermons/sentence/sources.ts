/**
 * WHAT „A SENTENCE" IS LOOKED FOR IN (2026-12-26) — the same things the search by words goes through: the sermons of the public room, the items
 * of the shelf. For a visitor only the room; my own circles that are not public are a list of their own, opened only when I am signed in.
 */

import { loadLibraries, openLibraries, type OpenLibrary } from '../../../library/library';
import type { LibEntry } from '../../../library/libraryKinds';
import { storeOf, type LibraryStore } from '../../../library/libraryStore';
import { ringHere } from '../../../core/ringOf';
import { publicationsIn } from '../publish';
import { roomOf, type Room } from '../room';
import { sermonsIn, type Sermon, type SermonLook } from '../sermonModel';
import { sermonPath } from '../modes';
import { withMoment } from '../page/pageModel';
import { archiveItems, type ArchiveItem } from '../home/homeModel';
import { isBlock } from '../blocks';
import { isRevisionDraft } from '../../../library/finished';
import type { Find, SentenceSource } from './sentence';
import type { SentenceGroup } from './SentenceCheck';

export const fromSermon = (s: Sermon, libraryId?: string): SentenceSource =>
  ({ id: s.id, title: s.title, date: s.date, occasion: s.occasion, text: s.text, deliveries: s.deliveries, ...(libraryId === undefined ? {} : { libraryId }) });

export const fromItem = (i: ArchiveItem, libraryId?: string): SentenceSource => (i.sermon !== null ? fromSermon(i.sermon, libraryId)
  : { id: i.id, title: i.title, date: i.date, occasion: '', text: i.entry, deliveries: [], ...(libraryId === undefined ? {} : { libraryId }) });

type Readable = SermonLook & { readonly libraryId: string; all(): readonly LibEntry[] };

/** The public room of a collection, as every visitor has it. */
export const publicRoom = (store: Readable): Room =>
  roomOf([...publicationsIn([{ libraryId: store.libraryId, all: () => store.all() }]).values()], store, store.all());

export interface MyCircle { readonly library: OpenLibrary; readonly store: LibraryStore }

/** The address of a find in the workspace: the sermon with that delivery at that second. */
export const findHref = (libraryId: string, f: Find): string =>
  withMoment(sermonPath(libraryId, f.source.id, f.delivery === null ? 'artykul' : 'transkrypt', null, f.delivery?.id ?? null), f.delivery === null ? null : f.at);

/** One circle of mine as a list of its own. */
export function circleGroup(library: Pick<OpenLibrary, 'libraryId' | 'name'>, store: LibraryStore): SentenceGroup {
  const texts = store.all().filter((e) => e.kind === 'text' && !isBlock(e) && !isRevisionDraft(e));
  return {
    key: library.libraryId, name: library.name, sources: archiveItems(sermonsIn(store), texts, store).map((i) => fromItem(i, library.libraryId)),
    look: () => store, openFile: () => (ref) => store.openFile(ref), href: (f) => findHref(library.libraryId, f)
  };
}

/** The Scriptoria this account reads that are not public — nothing, and no request, without an account. */
export async function myCircles(besides: string): Promise<MyCircle[]> {
  const ring = ringHere();
  if (ring === null) return [];
  const rows = (await loadLibraries('kept').catch(() => loadLibraries())).libraries.filter((l) => l.kind === 'writing' && l.areaPublic !== true && l.libraryId.toLowerCase() !== besides.toLowerCase());
  const open = await openLibraries(ring, rows);
  const out: MyCircle[] = [];
  for (const library of open) {
    const store = storeOf(ring, library);
    await store.sync().catch(() => undefined);
    if (store.loaded) out.push({ library, store });
  }
  return out;
}
