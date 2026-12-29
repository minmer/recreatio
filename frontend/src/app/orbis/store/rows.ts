/** ORBIS STORE — THE SEALED ROWS OF A LAYER, OPENED: every entry as it is stored, not yet understood. */

import { isObject } from '../../core/jsonKit';
import { openEntry, type SealedEntry } from '../../library/library';
import type { Access } from './access';
import { several, type Fault } from './faults';

/** Unknown fields are still there. */
export interface RawEntry { readonly id: string; readonly kind: string; readonly version: number; readonly epoch: number; readonly data: Record<string, unknown> }

export async function openRows(access: Access, rows: readonly SealedEntry[]): Promise<{ readonly raw: Map<string, RawEntry>; readonly faults: Fault[] }> {
  const keys = new Map<number, Uint8Array>();
  for (const epoch of new Set(rows.map((r) => r.epoch))) { const key = await access.key(epoch).catch(() => undefined); if (key !== undefined) keys.set(epoch, key); }
  const raw = new Map<string, RawEntry>();
  const faults: Fault[] = [];
  const docs = await several(rows, 32, (row) => openEntry(keys, row));
  rows.forEach((row, at) => {
    const doc = docs[at];
    if (doc != null && isObject(doc.data)) {
      /* Every entry says inside its seal whose it is: one of another layer under the same key is not taken. */
      if (typeof doc.data.of !== 'string' || doc.data.of.toLowerCase() !== access.library.toLowerCase()) { faults.push({ code: 'otherLayer', library: access.library, entry: row.entryId, kind: row.kind }); return; }
      raw.set(row.entryId, { id: row.entryId, kind: row.kind, version: row.version, epoch: row.epoch, data: doc.data });
    } else faults.push({ code: keys.has(row.epoch) ? 'broken' : 'locked', library: access.library, entry: row.entryId, kind: row.kind });
  });
  return { raw, faults };
}
