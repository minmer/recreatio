/**
 * 2026-12-26 — ADDITIONS IN AN IMPORT (order „Before the archive comes in"): what a file brings into an addition is joined with what
 * stands there, by the rules of the entries themselves (`openPoints.ts`, `sermons/proposals.ts`), so that a second import of the same
 * file changes nothing and undoes no answer.
 *
 * <code>
 *   pinAdditions      an addition without an id is this collection's addition to the same thing (one per thing)
 *   questions         added, never answered, reopened or removed by a file
 *   corrections       a new one is proposed (`proposed: "yes"`) and stands on the desk until I take or refuse it
 *   other lists       known items stay as they are (with their stored file), new ones are added, what the file leaves out stays
 *   already outside   an item I let out into the wider entry is not brought back (a context note also when I changed its words)
 *   fields, fill      key by key: named ones replace, others stay
 * </code>
 *
 * Pure — `scripts/app-set-import-check.mjs`.
 */

import { acceptedNote, bareItem, mergeItems } from '../scriptorium/sermons/proposals';
import { mergePoints } from '../scriptorium/openPoints';
import { ADDITION_KIND, ownAddition } from './additions';
import { str, type EntryData, type LibEntry } from './libraryKinds';

type Item = Record<string, unknown>;
const record = (v: unknown): Item => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Item : {});
const listOf = (v: unknown): Item[] => (Array.isArray(v) ? v.filter((x): x is Item => typeof x === 'object' && x !== null && !Array.isArray(x)) : []);
const samePath = (a: unknown, b: unknown): boolean => typeof a === 'string' && typeof b === 'string' && a.trim() !== '' && a.trim().toLowerCase() === b.trim().toLowerCase();

interface Holder { readonly libraryId: string; all(): readonly LibEntry[]; get(id: string): LibEntry | undefined; byKey(key: string): LibEntry | undefined }

/** An addition without an id is matched to this collection's addition of the same thing: a second import changes it in place. */
export function pinAdditions(doc: unknown, store: Holder): unknown {
  const list = Array.isArray((doc as { entries?: unknown } | null)?.entries) ? (doc as { entries: unknown[] }).entries : null;
  if (list === null || !list.some((e) => record(e).kind === ADDITION_KIND)) return doc;
  let pinned = false;
  const entries = list.map((raw) => {
    const e = record(raw);
    const data = record(e.data);
    if (e.kind !== ADDITION_KIND || typeof e.id === 'string' || typeof data.of !== 'string') return raw;
    const of = data.of.startsWith('@') ? store.byKey(data.of.slice(1))?.id : store.get(data.of)?.id;
    const had = of === undefined ? undefined : ownAddition(store, of);
    if (had === undefined) return raw;
    pinned = true;
    return { ...e, id: had.id };
  });
  return pinned ? { ...(doc as object), entries } : doc;
}

/** The file an item had keeps, when the document only names its path in the package again. */
function keepFile(before: readonly Item[], item: Item): Item {
  if (item.file !== undefined) return item;
  const twin = before.find((b) => (typeof item.id === 'string' && item.id !== '' && b.id === item.id) || samePath(b.package, item.package));
  return twin?.file === undefined || (item.package !== undefined && !samePath(twin.package, item.package)) ? item : { ...twin, ...item, file: twin.file };
}

/** One list of an addition: what stood there, what the file brings, what the thing itself already carries. */
export function joinList(list: string, before: readonly Item[], incoming: readonly Item[], outside: readonly Item[] = []): Item[] {
  if (list === 'questions') return mergePoints(before, incoming);
  const out = new Set(outside.map(bareItem));
  const coming = incoming.map((i) => keepFile(before, i)).filter((i) => !out.has(bareItem(i)) && !outside.some((o) => acceptedNote(o, i)));
  const merged = mergeItems(before, coming);
  if (list === 'corrections' || list === 'passages' || list === 'boards' || list === 'issues') return merged;
  /* Only a correction (2026-12-27: and a passage, a board, an issue) waits for my yes here; elsewhere the mark stands when the file (or the stored item) carries it. */
  const marked = new Set([...before, ...coming].filter((i) => i.proposed === 'yes').map(bareItem));
  return merged.map((i) => { if (i.proposed !== 'yes' || marked.has(bareItem(i))) return i; const { proposed: _p, ...rest } = i; return rest; });
}

interface Draft { readonly id: string; readonly kind: string; readonly existing: boolean; readonly data: EntryData }

/** Every planned addition joined with the stored one, in place. */
export function mergeAdditions(drafts: readonly Draft[], stored: (id: string) => LibEntry | undefined): void {
  for (const draft of drafts) {
    if (draft.kind !== ADDITION_KIND) continue;
    const data = draft.data as Item;
    const before = draft.existing ? stored(draft.id)?.data ?? {} : {};
    const thing = stored(str(data, 'of'));
    const was = record(before.items);
    const now = record(data.items);
    const items: Item = {};
    for (const list of [...Object.keys(was), ...Object.keys(now).filter((k) => !(k in was))]) {
      const joined = Array.isArray(now[list]) || Array.isArray(was[list]) ? joinList(list, listOf(was[list]), data.items === before.items ? [] : listOf(now[list]), listOf(thing?.data[list])) : [];
      if (joined.length > 0) items[list] = joined;
    }
    if (Object.keys(items).length > 0) data.items = items; else delete data.items;
    for (const part of ['fields', 'fill'] as const) {
      const joined = { ...record(before[part]), ...record(data[part]) };
      if (Object.keys(joined).length > 0) data[part] = joined; else delete data[part];
    }
    /* In the order it is stored, so that an unchanged one compares unchanged. */
    const order = Object.keys(before);
    const copy = { ...data };
    for (const k of Object.keys(data)) delete data[k];
    for (const k of [...order.filter((x) => x in copy), ...Object.keys(copy).filter((x) => !order.includes(x))]) data[k] = copy[k];
  }
}
