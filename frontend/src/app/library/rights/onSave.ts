/**
 * A WHOLE TEXT OR A FILE COMES IN, WHERE SOMEBODY ALREADY SAID SOMETHING ABOUT RIGHTS — how far it goes, told in the same save.
 *
 * A new chapter of a book that is free comes in free; a new chapter of a protected one stays with whoever writes here. Nobody said anything: no mark, and a
 * library that keeps rights holds it back.
 *
 * What is here already gets its mark said again with its new words, for a mark speaks about words and the service takes one back that is not repeated. Never
 * further than before this save: a WORDING that now names a stricter source is held back at once, or words of a protected book could be laid over a free
 * sentence that everybody already reads; one that names a freer source stays as it was, opening it is a step of the page "Rights".
 *
 * A service that does not know the marks gets none (`features`), so an older one goes on working.
 */

import type { LibEntry } from '../libraryKinds';
import { voiceFilesOf } from '../voices/lines';
import type { LibraryStore, SaveInput } from '../libraryStore';
import { knownFrom, type Known } from './known';
import { markOf, reachOf, type Mark, type MarkRow } from './marks';
import { FULL_KINDS } from './kind';
import type { Rights } from './rights';
import { rightsServed } from './service';

type New = SaveInput & { readonly id: string };
const asEntry = (x: New): LibEntry => ({ id: x.id, kind: x.kind, data: x.data, ...(x.key === undefined ? {} : { key: x.key }) }) as LibEntry;

export const knownHere = (store: LibraryStore, coming: readonly New[] = [], agreed?: ReadonlySet<string>): Known =>
  knownFrom({ entries: [...store.peers().flatMap((s) => s.all()), ...store.all(), ...coming.map(asEntry)], ...(agreed === undefined ? {} : { agreed }) });

export async function marksOfNew(store: LibraryStore, fresh: readonly New[], all: readonly New[]): Promise<readonly MarkRow[]> {
  if (!await rightsServed()) return [];
  const known = knownHere(store, all);
  return fresh.flatMap((x) => {
    const rights = known.of(x.id);
    if (rights === null) return [];
    /* The table of contents goes as far as before; only its word for the assistant counts. */
    return [{ entryId: x.id, ...markFor(x.kind, rights), ...(FULL_KINDS.has(x.kind) ? {} : { reach: null, until: null }) }];
  });
}
/** A chapter says nothing about the assistant: that stands at its text. */
const markFor = (kind: string, rights: Rights): Mark => ({ ...markOf(rights), ...(kind === 'sourcepart' ? { assistant: null } : {}) });

/** Whole texts that are here already and get other words. */
export async function marksOfKept(store: LibraryStore, kept: readonly New[], all: readonly New[]): Promise<readonly MarkRow[]> {
  if (kept.length === 0 || !await rightsServed()) return [];
  const before = knownHere(store), after = knownHere(store, all);
  return kept.flatMap((x): MarkRow[] => {
    const now = after.of(x.id), old = before.of(x.id);
    if (now === null) return [];
    if (x.kind === 'wording' && reachOf(now) < 4 && (old === null || reachOf(now) < reachOf(old))) return [{ entryId: x.id, reach: 0, until: null, assistant: false }];
    return [{ entryId: x.id, ...markFor(x.kind, now), again: true }];
  });
}

export async function reachOfFile(store: LibraryStore, entry: Pick<LibEntry, 'id' | 'kind' | 'data'>, file: string, voice?: boolean): Promise<number | undefined> {
  if (!await rightsServed()) return undefined;
  const rights = knownHere(store).file(entry.id, file, voice ?? voiceFilesOf(entry.kind, entry.data).includes(file.toLowerCase()));
  return rights === null ? undefined : reachOf(rights);
}
