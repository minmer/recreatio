/**
 * THE TRASH OF THE SCRIPTORIUM („Kosz", 2026-12-23) — what an import removes (an entry, a merged duplicate) or what undoing an import
 * takes back (an entry the import had created) is not deleted: it becomes a trash entry (kind `trash`, `library/libraryKinds.ts`)
 * with the whole entry — id, kind, key, data and the version it had — and its files.
 *
 * <code>
 *   remove      the entry is deleted in the same save that writes its trash entry; its files stay (`keepFiles`) and now belong
 *               to the trash entry (its field `files`)
 *   restore     the entry comes back under its OWN id (the service keeps a tombstone one version above: `restoreVersion`), so every
 *               reference to it works again; the trash entry goes in the same save, its files stay with the entry
 *   empty       the trash entries are deleted, and with them their files — the only real deletion
 *   30 days     a trash entry older than that is emptied when the trash is opened by someone who writes there
 * </code>
 *
 * Pure: the plans; `TrashView.tsx` and `work/workImport.ts` save them.
 */

import { newId } from '../core/ids';
import type { MediaRef } from '../cogita/schema';
import { isObject } from '../core/jsonKit';
import { kindOf, recordsOf, str, type EntryData, type LibEntry } from '../library/libraryKinds';
import { mediaOf } from '../library/music';

export const TRASH_KIND = 'trash';
export const TRASH_DAYS = 30;

export type TrashReason = 'import' | 'merge' | 'undo';

/** The entry as it was when it went to the trash. */
export interface TrashedEntry {
  readonly id: string;
  readonly kind: string;
  readonly key?: string;
  readonly data: EntryData;
  readonly version: number;
}

export interface TrashItem {
  /** The id of the trash entry itself. */
  readonly trashId: string;
  readonly title: string;
  readonly removedAt: string;
  readonly reason: TrashReason;
  readonly importId?: string;
  readonly mergedInto?: string;
  readonly entry: TrashedEntry;
  readonly files: readonly MediaRef[];
}

/** The files an entry holds in its own fields (recordings, transcripts, pictures, material files) — as the store's `ownFiles`. */
export function filesIn(kind: string, data: EntryData): MediaRef[] {
  const def = kindOf(kind);
  if (def === undefined) return [];
  const out: MediaRef[] = [];
  for (const field of def.fields) {
    const media = field.type === 'items' || field.type === 'object' ? (field.item ?? []).filter((sub) => sub.type === 'media') : [];
    for (const item of media.length === 0 ? [] : recordsOf(data, field)) {
      for (const sub of media) {
        const ref = mediaOf(item[sub.key]);
        if (ref !== null) out.push(ref);
      }
    }
  }
  return out;
}

/** What a save writes for an entry that goes to the trash. */
export function trashInput(entry: TrashedEntry, title: string, files: readonly MediaRef[], how: { readonly reason: TrashReason; readonly at: string; readonly importId?: string; readonly mergedInto?: string; readonly id?: string }):
  { id: string; kind: string; data: EntryData } {
  return {
    id: how.id ?? newId(),
    kind: TRASH_KIND,
    data: {
      of: entry.kind,
      title: title.slice(0, 200),
      removedAt: how.at,
      reason: how.reason,
      ...(how.importId === undefined ? {} : { importId: how.importId }),
      ...(how.mergedInto === undefined ? {} : { mergedInto: how.mergedInto }),
      entry: { id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: entry.data, version: entry.version },
      ...(files.length === 0 ? {} : { files: files.map((file) => ({ file })) })
    }
  };
}

/** The trash entries for what a save removes — each with the entry whole, its version and its files. `trashOf`: removed id → trash id. */
export function trashEntriesFor(look: { get(id: string): (LibEntry & { readonly version?: number }) | undefined; filesOf(id: string): MediaRef[]; title(e: LibEntry): string },
  removed: readonly string[], how: { readonly at: string; readonly importId?: string; readonly reason?: TrashReason; readonly mergedInto?: ReadonlyMap<string, string> }):
  { inputs: { id: string; kind: string; data: EntryData }[]; trashOf: Map<string, string> } {
  const inputs: { id: string; kind: string; data: EntryData }[] = [];
  const trashOf = new Map<string, string>();
  for (const id of removed) {
    const e = look.get(id);
    if (e === undefined) continue;
    const into = how.mergedInto?.get(id);
    const one = trashInput({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.data, version: e.version ?? 0 }, look.title(e), look.filesOf(id),
      { reason: into !== undefined ? 'merge' : how.reason ?? 'import', at: how.at, ...(how.importId === undefined ? {} : { importId: how.importId }), ...(into === undefined ? {} : { mergedInto: into }) });
    inputs.push(one);
    trashOf.set(id, one.id);
  }
  return { inputs, trashOf };
}

/** A trash entry, read. `null`: not one (or unreadable). */
export function readTrash(e: LibEntry): TrashItem | null {
  if (e.kind !== TRASH_KIND) return null;
  const inner = e.data.entry;
  if (!isObject(inner) || typeof inner.id !== 'string' || typeof inner.kind !== 'string' || !isObject(inner.data)) return null;
  const reason = str(e.data, 'reason');
  return {
    trashId: e.id,
    title: str(e.data, 'title'),
    removedAt: str(e.data, 'removedAt'),
    reason: reason === 'merge' || reason === 'undo' ? reason : 'import',
    ...(str(e.data, 'importId') === '' ? {} : { importId: str(e.data, 'importId') }),
    ...(str(e.data, 'mergedInto') === '' ? {} : { mergedInto: str(e.data, 'mergedInto') }),
    entry: {
      id: inner.id, kind: inner.kind, ...(typeof inner.key === 'string' && inner.key !== '' ? { key: inner.key } : {}),
      data: inner.data as EntryData, version: typeof inner.version === 'number' ? inner.version : 0
    },
    files: (Array.isArray(e.data.files) ? e.data.files : []).flatMap((f) => { const ref = isObject(f) ? mediaOf(f.file) : null; return ref === null ? [] : [ref]; })
  };
}

export const trashOf = (all: readonly LibEntry[]): TrashItem[] =>
  all.flatMap((e) => { const one = readTrash(e); return one === null ? [] : [one]; }).sort((a, b) => b.removedAt.localeCompare(a.removedAt));

/** The trash item that holds this entry (by id or key), the newest one. */
export function inTrash(all: readonly LibEntry[], token: string): TrashItem | undefined {
  const t = token.trim().replace(/^@/u, '').toLowerCase();
  return trashOf(all).find((x) => x.entry.id.toLowerCase() === t || (x.entry.key ?? '').toLowerCase() === t);
}

/** Days left in the trash (0: due to be emptied). */
export function daysLeft(item: TrashItem, now: Date): number {
  const at = new Date(item.removedAt).getTime();
  if (Number.isNaN(at)) return TRASH_DAYS;
  return Math.max(0, TRASH_DAYS - Math.floor((now.getTime() - at) / 86_400_000));
}

export const expired = (items: readonly TrashItem[], now: Date): TrashItem[] => items.filter((x) => daysLeft(x, now) === 0);

/**
 * Bringing entries back: the entries under their own ids (with the tombstone's version) and the trash entries to delete in the same
 * save. An id that is taken again (restored before, or an entry made with that id) is not overwritten: `taken`.
 */
export function restorePlan(items: readonly TrashItem[], has: (id: string) => boolean):
  { inputs: { id: string; kind: string; key?: string; data: EntryData; restoreVersion: number }[]; remove: string[]; taken: TrashItem[] } {
  const inputs: { id: string; kind: string; key?: string; data: EntryData; restoreVersion: number }[] = [];
  const remove: string[] = [];
  const taken: TrashItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const id = item.entry.id;
    if (has(id) || seen.has(id.toLowerCase())) { taken.push(item); continue; }
    seen.add(id.toLowerCase());
    inputs.push({ id, kind: item.entry.kind, ...(item.entry.key === undefined ? {} : { key: item.entry.key }), data: item.entry.data, restoreVersion: item.entry.version + 1 });
    remove.push(item.trashId);
  }
  return { inputs, remove, taken };
}
