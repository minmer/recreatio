/**
 * 2026-12-25 — WHAT „WHERE I SPOKE ABOUT THIS" READS (Cogita package 2), loaded only when the list is asked for (`TextsHere.tsx`
 * imports it dynamically): the Library's index stays out of the map's chunk until then. Browser-only (the open stores of this tab);
 * never reached by the import check.
 * <code>
 *   textsHereNow(targets)   the rows (`textsHere.ts`) from `textsAbout` (joint 2), the stores not looked at, whether any
 *                           Scriptorium is in reach at all
 *   storesStamp()           changes when a store of this tab changes, opens or a readable one appears
 *   openStores(missing)     the one button of joint 3
 * </code>
 */

import { libraryKindOf, openedLibraryRow, openedLibraryRows } from '../../library/library';
import { loadedStores } from '../../library/libraryStore';
import { openStores, textsAbout, type Store } from '../../library/pointsAt';
import { referenceIndex } from '../../library/refIndex';
import { isBooksStore, whereText } from '../../library/refLabels';
import { textsHere, type PlaceInText, type TextHere } from './textsHere';

export interface TextsHereNow {
  readonly rows: readonly TextHere[];
  readonly missing: readonly Store[];
  /** A Scriptorium this account reads, open here or not: without one there is nothing to say. */
  readonly reach: boolean;
}

const isWriting = (libraryId: string): boolean => { const row = openedLibraryRow(libraryId); return row !== undefined && libraryKindOf(row) === 'writing'; };

export function textsHereNow(targets: readonly string[]): TextsHereNow {
  const { texts, missing } = textsAbout(targets);
  const reach = missing.length > 0 || loadedStores().some((s) => isWriting(s.libraryId));
  if (texts.length === 0) return { rows: [], missing, reach };
  /* The same index `textsAbout` just used (memoised by the stores' revisions): where in each text the pointer stands. */
  const index = referenceIndex(loadedStores(), isBooksStore);
  const byFrom = new Map<string, PlaceInText[]>();
  for (const target of targets) {
    for (const hit of index.to(target)) {
      const from = hit.from.id.toLowerCase();
      const list = byFrom.get(from) ?? [];
      list.push({ from: hit.from.id, field: hit.ref.field, ...(hit.ref.at === undefined ? {} : { at: hit.ref.at }), where: whereText(hit) });
      byFrom.set(from, list);
    }
  }
  return { rows: textsHere(texts, (ids) => ids.flatMap((id) => byFrom.get(id.toLowerCase()) ?? [])), missing, reach };
}

/** What the list depends on: every open store's revision and the readable Scriptoria not open here. */
export function storesStamp(): string {
  const open = loadedStores();
  const ids = new Set(open.map((s) => s.libraryId));
  const closed = openedLibraryRows().filter((r) => !ids.has(r.libraryId) && libraryKindOf(r) === 'writing').map((r) => r.libraryId);
  return `${open.map((s) => `${s.libraryId}:${s.revision}`).join(',')}|${closed.join(',')}`;
}

export { openStores };
