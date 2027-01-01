/** FORMS — a collection of Liturgia as a form reads it: its things by name, and the entry each text is kept in. */
import type { LibEntry } from '../libraryKinds';
import type { LitEntity } from '../liturgy/schema';
import { entitiesOf } from '../liturgy/resources';
import type { Ground } from '../versions/load';
import type { Shelf } from './hour';

/** `entries`: the collection. Where two entries carry one name, the later one that can be read holds, as in the present breviary. */
export function shelfOf(entries: readonly LibEntry[], index: ReadonlyMap<string, LitEntity>): Shelf {
  const by = new Map<string, LibEntry[]>();
  for (const e of entries) {
    if (e.kind !== 'lit_text' || typeof e.data.id !== 'string') continue;
    const had = by.get(e.data.id);
    if (had === undefined) by.set(e.data.id, [e]); else had.push(e);
  }
  return {
    index,
    entryOf: (id) => { const own = by.get(id) ?? []; return own.length < 2 ? own[0]?.id : own.filter((e) => entitiesOf([e]).length > 0).pop()?.id; }
  };
}
/** The words of a collection, read from its own entries. */
export const groundOfEntries = (get: (id: string) => LibEntry | undefined): Ground => ({ get, texts: () => [], part: () => Promise.resolve(null) });
