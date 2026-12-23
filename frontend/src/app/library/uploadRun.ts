/**
 * 2026-12-23 — LONG UPLOADS THAT KEEP WHAT IS FINISHED (a folder of recordings, a Scriptorium package; `FolderUpload.tsx`,
 * `PackagePanel.tsx`):
 *
 * - before the first upload the chosen files are weighed against the free space of the library (`loadFiles` → `total`,
 *   `quota`, `Library.Quota.cs`): „needs 3.2 GB, 1.9 GB free";
 * - a request that did not reach the service is tried again a few times (`retrying`, as `mediaStore.ts` does for pieces);
 *   a no of the service (quota, size, right) stands;
 * - progress is said in files and in bytes (`progressText`).
 */

import { useEffect, useState } from 'react';

import { gbText, loadFiles } from '../cogita/files';
import { t } from '../core/i18n';
import { Unreachable } from '../core/session';

const GB = 1024 * 1024 * 1024;
const MB = 1024 * 1024;

/** What a library holds and may hold, in bytes. */
export interface LibrarySpace {
  readonly total: number;
  readonly quota: number;
}

/** Free bytes in the library (never below 0). */
export const freeOf = (space: LibrarySpace): number => Math.max(0, space.quota - space.total);

/** A size in words: GB from 1 GB, else MB („3.2 GB", „640 MB"). */
export function sizeWords(bytes: number): string {
  if (bytes >= GB) return t('libraryData.space.gb', { n: gbText(bytes) });
  return t('libraryData.space.mb', { n: Math.max(bytes > 0 ? 1 : 0, Math.round(bytes / MB)) });
}

/** The line before the first upload, and whether the files fit. */
export function spaceNeed(needs: number, space: LibrarySpace): { readonly text: string; readonly fits: boolean } {
  const free = freeOf(space);
  const fits = needs <= free;
  const text = t('libraryData.space.needs', { needs: sizeWords(needs), free: sizeWords(free) });
  return { text: fits ? text : `${text} ${t('libraryData.space.short', { more: sizeWords(needs - free) })}`, fits };
}

/** „File 3 of 12 · 0.4 of 1.2 GB" while uploading. */
export const progressText = (n: number, total: number, done: number, all: number): string =>
  t('libraryData.upload.progress', { n, total, done: sizeWords(done), all: sizeWords(all) });

/** The free space of a library, loaded once (again when `revision` changes); `null` while loading or when it cannot be read. */
export function useLibrarySpace(libraryId: string, revision: unknown): LibrarySpace | null {
  const [space, setSpace] = useState<LibrarySpace | null>(null);
  useEffect(() => {
    let alive = true;
    loadFiles(libraryId).then((r) => { if (alive) setSpace({ total: r.total, quota: r.quota }); }, () => { if (alive) setSpace(null); });
    return () => { alive = false; };
  }, [libraryId, revision]);
  return space;
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A request again when the service did not answer — at most `times` in all, waiting a little longer each time. */
export async function retrying<T>(run: () => Promise<T>, times = 3, wait = 1000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= times || !(error instanceof Unreachable)) throw error;
      await pause(wait * attempt);
    }
  }
}
