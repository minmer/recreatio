/**
 * 2026-12-25 (Cogita package 2) — WHAT TEXTS POINT AT, FOR THE IMPORT REVIEW. An improved world imported over the old one
 * (`"wholeWorld": true`) keeps a tower that texts of the Scriptorium point at: its removal starts unticked, „17 texts point here"
 * (`importReview.ts` `kept`, `json.ts` `pointedBy`), and the owner may still tick it.
 *
 * Counted with joint 2 (`library/pointsAt.ts`: `pointsAt` finds which removals anything of a Scriptorium points at, `textsAbout`
 * counts the texts of each — a delivery counts for its text) over the stores this tab has open. The Scriptoria this account may
 * read that are not open here are `missing` (the line of joint 3, `ui/Missing.tsx`), opened with `open`; the review then counts
 * again (`stamp` changes). Only texts count: a quote, a work or another Library entry that points at a tower does not keep it —
 * it is not what „texts point here" means (other knowledge bases pointing in: `worldsImport.ts` `incomingLinksFor`).
 *
 * UI only, loaded on demand (`loadImportTexts`): the service's import check never reaches it and plans as before.
 */

import { loadedStores } from '../library/libraryStore';
import type { Store } from '../library/pointsAt';
import type { ImportTexts } from './importReview';

type Points = typeof import('../library/pointsAt');
let points: Points | null = null;
let loading: Promise<void> | null = null;

/** Loads joint 2 once (the Library's index stays out of the import dialog until there is something to delete). */
export function loadImportTexts(): Promise<void> {
  loading ??= import('../library/pointsAt').then((m) => { points = m; }, () => { loading = null; });
  return loading;
}

/** What the review needs: the count, what it did not look at, and the one button. */
export interface ReviewTexts extends ImportTexts {
  readonly missing: readonly Store[];
  readonly open: () => Promise<void>;
}

/** `null` until `loadImportTexts` is done. */
export function importTexts(): ReviewTexts | null {
  const p = points;
  if (p === null) return null;
  const missing = p.storesNotOpen(['writing']);
  const stamp = ['texts', ...loadedStores().map((s) => `${s.libraryId}:${s.revision}`), ...missing.map((s) => `-${s.libraryId}`)].join('|');
  return { stamp, missing, open: () => p.openStores(missing), count: (ids) => countTexts(p, ids) };
}

/** How many texts point at each of `ids` (only those with at least one). One pass over the index first, then each hit alone. */
function countTexts(p: Points, ids: readonly string[]): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const hit = new Set(p.pointsAt(ids, ['writing']).hits.map((h) => h.target.toLowerCase()));
  for (const id of ids) {
    if (!hit.has(id.toLowerCase())) continue;
    const n = p.textsAbout([id]).texts.length;
    if (n > 0) out.set(id, n);
  }
  return out;
}
