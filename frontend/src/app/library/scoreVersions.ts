/**
 * 2026-12-25 — VERSIONS OF A SCORE (`files` of a `score` work: `{ id, label, file, version, current }`). A stored version never
 * changes: an import that names it with another file keeps the stored one (and says so), and one the file leaves out stays.
 * New versions are added; "current" may move. MusicXML (.musicxml, .xml, .mxl) is stored as it is (`MusicFiles.tsx`). Pure.
 */

import { itemsOf, str, type EntryData } from './libraryKinds';

const fileId = (item: Record<string, unknown>): string => {
  const f = item.file;
  return typeof f === 'object' && f !== null && typeof (f as { file?: unknown }).file === 'string' ? (f as { file: string }).file : '';
};

/** Keep every stored version as it was; returns the versions an import tried to change. */
export function keepScoreVersions(before: EntryData, data: Record<string, unknown>): string[] {
  if (str(data, 'workType') !== 'score' && str(before, 'workType') !== 'score') return [];
  const stored = itemsOf(before, 'files').filter((i) => str(i, 'version') !== '');
  if (stored.length === 0) return [];
  const incoming = itemsOf(data, 'files').map((i) => ({ ...i }));
  const changed: string[] = [];
  for (const old of stored) {
    const version = str(old, 'version');
    const at = incoming.findIndex((i) => (str(old, 'id') !== '' && str(i, 'id') === str(old, 'id')) || str(i, 'version') === version);
    if (at < 0) { incoming.push({ ...old }); continue; }
    const now = incoming[at]!;
    if (fileId(now) !== fileId(old) || str(now, 'version') !== version) changed.push(version);
    incoming[at] = { ...old, ...(now.current === undefined ? {} : { current: now.current }) };
  }
  data.files = incoming;
  return changed;
}
