/**
 * 2026-12-25 (Cogita package 2) — AN OLD VERSION RESTORED KEEPS THE ENTRY'S NAMES. „History → restore" (`EntityEditor.tsx`) saves
 * an old version as the new one; the names the entry has now (`_ref`, the carried `_refs` from merges) stay, as on every other save
 * (`keepNames` in `store.ts`): texts and other bases name it by them. Checked in `app-ref-names-check.mjs` (path 12).
 */

import type { Entry } from '../library/libraryStore';
import { keepNames, type CogitaLibrary } from './store';

export function restoreVersion(lib: CogitaLibrary, entityId: string, doc: { readonly kind: string; readonly data: Readonly<Record<string, unknown>> }): Promise<Entry> {
  const entry = lib.entry(entityId);
  return lib.store.save({
    id: entityId, kind: entry?.kind ?? doc.kind, ...(entry?.key === undefined ? {} : { key: entry.key }),
    data: keepNames(lib.store.own(entityId)?.data, doc.data)
  });
}
