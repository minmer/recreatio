/**
 * 2026-12-26 — SUGGESTIONS ACCEPTED IN A TAKE THAT IS NOT ON SCREEN (documentation/CANTORIUM.md "Editor", decision 49): a comp of
 * several takes is corrected in every take it plays. The take's edits, its decisions and one step of its undo history are written
 * together, as the editor writes them — Ctrl+Z in that take takes it back; so does the returned function. Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { accept, record } from '../../dsp/editList';
import type { Suggestion } from '../../dsp/types';
import { mustGet, studioIndex } from '../../store/docs';
import { loadHistory, saveEdits } from '../../store/history';

/** Accept `ids` in take `takeId`; gives what takes it back (nothing when the take was changed since). */
export async function acceptInTake(store: LibraryStore, takeId: string, suggestions: readonly Suggestion[], ids: readonly string[]): Promise<() => Promise<void>> {
  const doc = mustGet(studioIndex(store).takes, takeId).doc;
  const before = { accepted: doc.accepted, rejected: doc.rejected };
  const h = loadHistory(store, takeId);
  const next = accept({ edits: h.present, ...before }, suggestions, { by: 'ids', ids });
  await saveEdits(store, takeId, next.edits, record({ past: h.past, future: h.future }, h.present), next);
  const written = JSON.stringify(mustGet(studioIndex(store).takes, takeId).doc.edits);
  return async () => {
    if (JSON.stringify(mustGet(studioIndex(store).takes, takeId).doc.edits) !== written) return;
    await saveEdits(store, takeId, h.present, { past: h.past, future: h.future }, before);
  };
}
