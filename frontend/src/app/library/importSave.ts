/**
 * 2026-11-16 — EIN IMPORT SPEICHERT IN EINEM ZAPIS (Bibliothek, Skryptorium). Ein Werk hat schnell tausend Knoten:
 * eine Anfrage je Eintrag und ein Neuzeichnen je Eintrag dauerten Stunden. Erst alles in einer Transaktion
 * (`saveAll`); geht das nicht (zu gross, ein neuerer Stand irgendwo), dann mehrere zugleich (`saveMany`) — und der
 * Grund steht in den Warnungen. Der Fortschritt wird nur alle paar Dutzend Einträge gemeldet (jede Meldung zeichnet neu).
 *
 * 2026-12-06 — `remove`: was dasselbe Dokument löschen lässt (ein Knoten eines Werks), in derselben Transaktion; im
 * Rückfall danach einzeln.
 */

import { t } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import type { LibraryStore, SaveInput } from './libraryStore';

/**
 * 2026-12-23 — removals that go to the trash: their files stay (`keepFiles`), and in the fallback an entry is removed only once its
 * trash entry (`trashOf`: removed id → id of the trash entry among the inputs) is saved.
 */
export interface ImportRemoveOptions { readonly keepFiles?: boolean; readonly trashOf?: ReadonlyMap<string, string> }

const EVERY = 50;

export async function saveImport(store: LibraryStore, inputs: readonly SaveInput[], stage: (what: string) => void, saving: (n: number, total: number) => string, remove: readonly string[] = [], options: ImportRemoveOptions = {}):
  Promise<{ done: number; failed: { id: string; error: string }[]; warnings: string[]; removed: string[] }> {
  const say = (n: number, total: number) => { if (n === total || n % EVERY === 0) stage(saving(n, total)); };
  try {
    await store.saveAll(inputs, say, remove, undefined, { keepFiles: options.keepFiles === true });
    return { done: inputs.length, failed: [], warnings: [], removed: [...remove] };
  } catch (e) {
    /* 2026-12-29 — no room for all of it, or nobody knows whether it was saved: one after the other would leave half of it, or save it again. */
    if (e instanceof WorkspaceError && (e.verdict === 'full' || e.verdict === 'unsure')) throw e;
    const reason = e instanceof WorkspaceError || e instanceof Error ? e.message : '';
    const result = await store.saveMany(inputs, say);
    const removed: string[] = [];
    const failed = new Set(result.failed.map((f) => f.id));
    for (const id of remove) {
      const trash = options.trashOf?.get(id);
      if (trash !== undefined && failed.has(trash)) continue;
      try { await store.remove(id, { keepFiles: options.keepFiles === true }); removed.push(id); } catch { /* bleibt — der Bericht sagt es */ }
    }
    return { done: result.saved.length, failed: result.failed, warnings: [t('libraryData.store.batchFallback', { reason })], removed };
  }
}
