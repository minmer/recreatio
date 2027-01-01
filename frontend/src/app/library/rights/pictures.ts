/**
 * PICTURES IN A PUBLIC COLLECTION: only one that keeps rights, and only a picture with a record of its own that says everybody may have it. That a text is
 * free says nothing about the photograph on page 12. The service asks the same for each file and does not take one without its mark (0172).
 */

import type { LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { picturesIn } from '../figures/mayHold';
import { FIGURES_KIND, ids } from '../libraryKinds';
import { pictureGoes } from './goesOut';
import { RIGHTS_KIND } from './kind';
import type { Known } from './known';
import { reachOf } from './marks';
import { readRights, rightsId } from './rights';
import { recordOf, type Choice } from './run';
import { knownHere } from './onSave';
import { loadGuard } from './service';

/** Does the service hold the marks of this collection? Without an answer: no. */
export const guarded = async (libraryId: string): Promise<boolean> => { const said = await loadGuard(libraryId).catch(() => ({ known: false as const })); return said.known && said.keeps; };

/** Which pictures of this entry may stand in a public collection. Asked right before they are written. */
export async function allowedHere(store: LibraryStore, figures: string): Promise<(file: string) => boolean> {
  if (!await guarded(store.libraryId)) return () => false;
  const known = knownHere(store);
  return (file) => pictureGoes(known, figures, file, 'public');
}

/** The right somebody states for the pictures they bring into a public collection. */
export interface PictureRight {
  /** How far each file goes, told with its upload. */
  readonly reach: number;
  /** One record for each picture, before the entry names it: whoever only adds the entry finds them, and a run that breaks off leaves records about nothing. */
  readonly record: (figures: string, files: readonly string[]) => Promise<void>;
}
/** `null`: with this answer a picture may not go to everybody. */
export function rightFor(store: Pick<LibraryStore, 'saveAll'>, choice: Choice, now = new Date()): PictureRight | null {
  const day = now.toISOString().slice(0, 10), said = readRights(recordOf('x', 'y', choice, day, '', true), now);
  if (said === null || reachOf(said) !== 4) return null;
  return {
    reach: 4,
    record: async (figures, files) => {
      const rows = [...new Set(files)].map((file) => ({ id: rightsId(figures, file), kind: RIGHTS_KIND, data: recordOf(figures, file, choice, day, '', true) }));
      if (rows.length > 0) await store.saveAll(rows, undefined, [], undefined, { reach: rows.map((r) => ({ entryId: r.id, reach: 1, until: null, assistant: false })) });
    }
  };
}

/* -- On the page "Rights" -------------------------------------------------------------------------------------------------------- */

export interface PictureRow { readonly figures: string; readonly file: string; readonly name: string }
/** The pictures of a text, each once, with what the reader calls them. */
export function picturesOf(text: string, entries: Iterable<LibEntry>): PictureRow[] {
  const out = new Map<string, PictureRow>();
  for (const e of entries) {
    if (e.kind !== FIGURES_KIND || ids(e.data, 'text')[0] !== text) continue;
    const named = new Map<string, string>();
    for (const list of [e.data.items, e.data.names]) for (const one of Array.isArray(list) ? list as Record<string, unknown>[] : [])
      for (const f of picturesIn(one)) named.set(f.file, [one.label, one.name].find((x): x is string => typeof x === 'string' && x !== '') ?? f.name ?? '');
    for (const f of picturesIn(e.data)) out.set(f.file, { figures: e.id, file: f.file, name: named.get(f.file) ?? '' });
  }
  return [...out.values()];
}
/** How many of them have a record that lets them out to everybody. */
export const picturesOut = (rows: readonly PictureRow[], known: Known): number => rows.filter((r) => pictureGoes(known, r.figures, r.file, 'public')).length;
