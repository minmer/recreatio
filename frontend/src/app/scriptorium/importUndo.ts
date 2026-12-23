/**
 * UNDOING A WHOLE IMPORT (2026-12-23) — every import into the Scriptorium writes its records (kind `importlog`, one per work and one
 * for the rest, all with the same `importId`); each record carries in `undo` what is needed to take its part back:
 *
 * <code>
 *   new       the entry the import created, with a fingerprint of what it wrote (`whole`) — undone: it goes to the trash
 *   changed   the old value of every field the import changed (`before`, null: the field was empty) and a fingerprint of the value
 *             the import wrote (`after`) — undone: the old values come back; a moved delivery is a change of its `texts`
 *   removed   the trash entry that holds it (`trash`) — undone: it comes back from the trash under its own id
 *   merged    a duplicate merged into the original: in the trash like a removal; the original and the deliveries are changes
 * </code>
 *
 * WHEN THE AUTHOR WORKED ON IT AFTERWARDS: a field whose value is no longer the fingerprint of what the import wrote was edited later.
 * Such an entry is a conflict — the author answers per entry: keep the later edit, or take the old value. Fields nobody touched since
 * come back without a question; an entry the import created and the author changed since is kept unless the author says otherwise.
 *
 * Pure: `planUndo` decides, `ImportUndo.tsx` asks and saves (in one save, the trash entries and the records marked undone with it).
 */

import { isObject } from '../core/jsonKit';
import { str, type EntryData, type LibEntry } from '../library/libraryKinds';
import { readTrash, type TrashItem } from './trash';

export type UndoChange = 'new' | 'changed' | 'removed' | 'merged';

export interface UndoItem {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly change: UndoChange;
  /** changed: field → its value before the import (null: it was empty). */
  readonly before?: Readonly<Record<string, unknown>>;
  /** changed: field → fingerprint of the value the import wrote. */
  readonly after?: Readonly<Record<string, string>>;
  /** new: fingerprint of the whole entry as the import wrote it. */
  readonly whole?: string;
  /** removed / merged: the trash entry. */
  readonly trash?: string;
}

/* -- Fingerprints ------------------------------------------------------------------------------------------------------- */

/** A value as the store keeps it: nothing empty, keys in order, trailing spaces gone (`cleanData`). */
export function norm(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') { const s = value.replace(/\s+$/u, ''); return s.trim() === '' ? null : s; }
  if (Array.isArray(value)) { const list = value.map(norm); return list.length === 0 ? null : list; }
  if (isObject(value)) {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value).sort()) { const v = norm(value[k]); if (v !== null) out[k] = v; }
    return Object.keys(out).length === 0 ? null : out;
  }
  return value;
}

/** FNV-1a over the normalized JSON, 2×32 bits — short, stable, enough to see "someone changed this". */
export function fingerprint(value: unknown): string {
  const s = JSON.stringify(norm(value)) ?? 'null';
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
}

/** The fields of a whole entry that count (`_aliases` and the like are the store's). */
const own = (data: EntryData): EntryData => Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_') || k === '_merged'));
export const wholeFingerprint = (data: EntryData): string => fingerprint(own(data));

/* -- What one import did ------------------------------------------------------------------------------------------------- */

interface DraftLike { readonly id: string; readonly kind: string; readonly data: EntryData; readonly existing: boolean }

/**
 * The undo items of a plan: `before` from the stored entries, `after` from what the plan writes. `trashOf`: removed id → its trash
 * entry; `merged`: ids removed by a merge.
 */
export function undoItemsOf(drafts: readonly DraftLike[], removed: readonly string[], get: (id: string) => LibEntry | undefined, titleOf: (e: { kind: string; data: EntryData }) => string,
  trashOf: ReadonlyMap<string, string>, merged: ReadonlySet<string> = new Set()): UndoItem[] {
  const out: UndoItem[] = [];
  for (const d of drafts) {
    const title = titleOf(d).slice(0, 120);
    if (!d.existing) { out.push({ id: d.id, kind: d.kind, title, change: 'new', whole: wholeFingerprint(d.data) }); continue; }
    const was = get(d.id)?.data ?? {};
    const before: Record<string, unknown> = {};
    const after: Record<string, string> = {};
    for (const k of new Set([...Object.keys(own(was)), ...Object.keys(own(d.data))])) {
      if (fingerprint(was[k]) === fingerprint(d.data[k])) continue;
      before[k] = norm(was[k]);
      after[k] = fingerprint(d.data[k]);
    }
    if (Object.keys(after).length > 0) out.push({ id: d.id, kind: d.kind, title, change: 'changed', before, after });
  }
  for (const id of removed) {
    const e = get(id);
    const trash = trashOf.get(id);
    if (e === undefined || trash === undefined) continue;
    out.push({ id, kind: e.kind, title: titleOf(e).slice(0, 120), change: merged.has(id) ? 'merged' : 'removed', trash });
  }
  return out;
}

/** The undo items stored in import records. */
export function undoItemsIn(logs: readonly LibEntry[]): UndoItem[] {
  return logs.flatMap((log) => (Array.isArray(log.data.undo) ? log.data.undo : []).flatMap((raw): UndoItem[] => {
    if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.kind !== 'string') return [];
    const change = raw.change === 'new' || raw.change === 'removed' || raw.change === 'merged' ? raw.change : 'changed';
    return [{
      id: raw.id, kind: raw.kind, title: typeof raw.title === 'string' ? raw.title : '', change,
      ...(isObject(raw.before) ? { before: raw.before } : {}),
      ...(isObject(raw.after) ? { after: Object.fromEntries(Object.entries(raw.after).filter(([, v]) => typeof v === 'string')) as Record<string, string> } : {}),
      ...(typeof raw.whole === 'string' ? { whole: raw.whole } : {}),
      ...(typeof raw.trash === 'string' ? { trash: raw.trash } : {})
    }];
  }));
}

/* -- The imports of a Scriptorium ----------------------------------------------------------------------------------------- */

export interface ImportRun {
  readonly importId: string;
  readonly at: string;
  readonly logs: readonly LibEntry[];
  readonly undoneAt: string;
  /** Counts by change. */
  readonly counts: Readonly<Record<UndoChange, number>>;
}

/** Every import with an undo record, newest first. */
export function importRuns(all: readonly LibEntry[]): ImportRun[] {
  const by = new Map<string, LibEntry[]>();
  for (const e of all) {
    if (e.kind !== 'importlog') continue;
    const id = str(e.data, 'importId');
    if (id === '' || !Array.isArray(e.data.undo)) continue;
    by.set(id, [...(by.get(id) ?? []), e]);
  }
  return [...by].map(([importId, logs]) => {
    const counts: Record<UndoChange, number> = { new: 0, changed: 0, removed: 0, merged: 0 };
    for (const item of undoItemsIn(logs)) counts[item.change] += 1;
    return { importId, logs, at: logs.map((l) => str(l.data, 'at')).sort()[0] ?? '', undoneAt: logs.map((l) => str(l.data, 'undoneAt')).find((x) => x !== '') ?? '', counts };
  }).sort((a, b) => b.at.localeCompare(a.at));
}

/* -- Planning the undo --------------------------------------------------------------------------------------------------- */

export interface UndoConflict {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  /** Changed after the import: these fields (an entry the import created: `whole`). */
  readonly fields: readonly string[];
  readonly created: boolean;
}

export interface UndoPlan {
  /** Entries to write back (old values; per conflict as chosen). */
  readonly saves: readonly { id: string; kind: string; key?: string; data: EntryData }[];
  /** Entries the import created, to the trash. */
  readonly toTrash: readonly LibEntry[];
  /** Trash items to restore (what the import removed). */
  readonly restore: readonly TrashItem[];
  readonly conflicts: readonly UndoConflict[];
  /** What cannot come back: the trash was emptied, or an entry is gone since. */
  readonly missing: readonly { readonly title: string; readonly why: 'trashEmptied' | 'goneSince' }[];
  /** Nothing to do any more (all fields already as before). */
  readonly unchanged: number;
}

/** The answer per conflicting entry: keep what was written later, or take the old value. */
export type UndoChoice = 'later' | 'old';

export function planUndo(items: readonly UndoItem[], all: readonly LibEntry[], choices: ReadonlyMap<string, UndoChoice> = new Map()): UndoPlan {
  const byId = new Map(all.map((e) => [e.id.toLowerCase(), e]));
  const trashById = new Map(all.flatMap((e) => { const one = readTrash(e); return one === null ? [] : [[one.trashId.toLowerCase(), one] as const]; }));
  const saves: { id: string; kind: string; key?: string; data: EntryData }[] = [];
  const toTrash: LibEntry[] = [];
  const restore: TrashItem[] = [];
  const conflicts: UndoConflict[] = [];
  const missing: { title: string; why: 'trashEmptied' | 'goneSince' }[] = [];
  let unchanged = 0;
  /* Several records of one import may name the same entry (never twice the same change): the first wins. */
  const seen = new Set<string>();
  for (const item of items) {
    const key = `${item.change}:${item.id.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const now = byId.get(item.id.toLowerCase());
    if (item.change === 'removed' || item.change === 'merged') {
      if (now !== undefined) { unchanged += 1; continue; }
      const t = item.trash === undefined ? undefined : trashById.get(item.trash.toLowerCase());
      if (t === undefined) missing.push({ title: item.title, why: 'trashEmptied' }); else restore.push(t);
      continue;
    }
    if (item.change === 'new') {
      if (now === undefined) { unchanged += 1; continue; }
      const later = item.whole !== undefined && wholeFingerprint(now.data) !== item.whole;
      if (later) {
        conflicts.push({ id: item.id, kind: item.kind, title: item.title, fields: [], created: true });
        if (choices.get(item.id) !== 'old') continue;
      }
      toTrash.push(now);
      continue;
    }
    if (now === undefined) { missing.push({ title: item.title, why: 'goneSince' }); continue; }
    const data: EntryData = { ...now.data };
    const edited: string[] = [];
    let touched = false;
    for (const [field, old] of Object.entries(item.before ?? {})) {
      const current = fingerprint(now.data[field]);
      if (current === fingerprint(old)) continue;
      if (current !== item.after?.[field]) { edited.push(field); if (choices.get(item.id) !== 'old') continue; }
      if (old === null) delete data[field]; else data[field] = old;
      touched = true;
    }
    if (edited.length > 0) conflicts.push({ id: item.id, kind: item.kind, title: item.title, fields: edited, created: false });
    if (touched) saves.push({ id: now.id, kind: now.kind, ...(now.key === undefined ? {} : { key: now.key }), data });
    else if (edited.length === 0) unchanged += 1;
  }
  return { saves, toTrash, restore, conflicts, missing, unchanged };
}
