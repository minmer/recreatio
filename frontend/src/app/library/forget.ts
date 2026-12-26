/**
 * FORGET (2026-12-25, package 5 of the common goal) — an entry leaves a collection for good: with all its versions, its
 * files, out of the import logs and out of the trash. This file only PLANS it, without a service: which entries go
 * (the entry, the trash entries that hold it, import logs that become empty), which files go (none that another
 * remaining entry still names), and which import logs are written again without the lines that name it.
 *
 * The store sends the plan in one call (`LibraryStore.forget`, `POST /workspace/library/{id}/forget`); the service deletes
 * in one transaction and keeps only a mark with the day, so the other devices delete their sealed copy at the next sync.
 * Links in other entries to a forgotten entry stay as they are: they say that their target is missing (package 2).
 */

import type { EntryData, LibEntry } from './libraryKinds';
import type { MediaRef } from '../cogita/schema';
import { readTrash, TRASH_KIND } from '../scriptorium/trash';

export const IMPORTLOG_KIND = 'importlog';

export interface ForgetPlan {
  /** Every entry that goes: the asked ones, the trash entries holding them, import logs left empty. */
  readonly entries: readonly string[];
  /** Files of this collection that go (no remaining entry names them). */
  readonly files: readonly MediaRef[];
  /** Import logs written again without the lines naming a forgotten entry. */
  readonly rewrite: readonly { readonly id: string; readonly kind: string; readonly key?: string; readonly data: EntryData }[];
}

type Look = LibEntry & { readonly key?: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const lower = (id: string) => id.toLowerCase();

/** What forgetting `ids` means in a collection holding `all`. `filesOf`: the files an entry owns in this collection. */
export function planForget(all: readonly Look[], ids: readonly string[], filesOf: (e: Look) => readonly MediaRef[], libraryId: string): ForgetPlan {
  const byId = new Map(all.map((e) => [lower(e.id), e]));
  const asked = new Set(ids.map(lower));
  const gone = new Set([...asked].filter((id) => byId.has(id)));
  const extraFiles: MediaRef[] = [];
  /* The trash entries that hold a forgotten entry go with it, and their files (an entry only in the trash can be asked for by its own id). */
  for (const e of all) {
    if (e.kind !== TRASH_KIND) continue;
    const item = readTrash(e);
    if (item === null) continue;
    if (asked.has(lower(item.entry.id)) || gone.has(lower(e.id))) {
      gone.add(lower(e.id));
      extraFiles.push(...item.files);
    }
  }
  /* Import logs: lines and undo steps that name a forgotten entry (or its trash entry) go; a log left empty goes whole. */
  const rewrite: { id: string; kind: string; key?: string; data: EntryData }[] = [];
  for (const e of all) {
    if (e.kind !== IMPORTLOG_KIND || gone.has(lower(e.id))) continue;
    const names = (x: unknown): boolean => isObject(x) && ((typeof x.id === 'string' && gone.has(lower(x.id))) || (typeof x.trash === 'string' && gone.has(lower(x.trash))));
    const changes = Array.isArray(e.data.changes) ? e.data.changes : [];
    const undo = Array.isArray(e.data.undo) ? e.data.undo : [];
    const keptChanges = changes.filter((c) => !names(c));
    const keptUndo = undo.filter((u) => !names(u));
    /* 2026-12-26 — the record of a set import (`collectionSetUndo.ts`): what it created and the words of before, without the forgotten one. */
    if (isObject(e.data.undo) && Array.isArray(e.data.undo.parts)) {
      const goes = (x: unknown): boolean => (typeof x === 'string' ? gone.has(lower(x)) : names(x));
      const parts = e.data.undo.parts.map((p) => (!isObject(p) ? p : { ...p, created: (Array.isArray(p.created) ? p.created : []).filter((x) => !goes(x)), before: (Array.isArray(p.before) ? p.before : []).filter((x) => !goes(x)) }));
      if (JSON.stringify(parts) !== JSON.stringify(e.data.undo.parts)) rewrite.push({ id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: { ...e.data, undo: { ...e.data.undo, parts } } });
      continue;
    }
    if (keptChanges.length === changes.length && keptUndo.length === undo.length) continue;
    if (keptChanges.length === 0 && keptUndo.length === 0) { gone.add(lower(e.id)); continue; }
    rewrite.push({
      id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }),
      data: { ...e.data, ...(Array.isArray(e.data.changes) ? { changes: keptChanges } : {}), ...(Array.isArray(e.data.undo) ? { undo: keptUndo } : {}) } as EntryData
    });
  }
  /* Files: of this collection only, and none that a remaining entry (or a rewritten log) still names. */
  const own = (ref: MediaRef) => (ref.library ?? libraryId).toLowerCase() === libraryId.toLowerCase();
  const kept = new Set<string>();
  for (const e of all) {
    if (gone.has(lower(e.id))) continue;
    for (const ref of filesOf(e)) kept.add(lower(ref.file));
    const item = e.kind === TRASH_KIND ? readTrash(e) : null;
    for (const ref of item?.files ?? []) kept.add(lower(ref.file));
  }
  const files = new Map<string, MediaRef>();
  for (const e of all) {
    if (!gone.has(lower(e.id))) continue;
    for (const ref of filesOf(e)) if (own(ref) && !kept.has(lower(ref.file))) files.set(lower(ref.file), ref);
  }
  for (const ref of extraFiles) if (own(ref) && !kept.has(lower(ref.file))) files.set(lower(ref.file), ref);
  return { entries: all.filter((e) => gone.has(lower(e.id))).map((e) => e.id), files: [...files.values()], rewrite };
}
