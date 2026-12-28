/** One answer, one save over all collections it touches, with a way back for as long as the message stands. */

import { t } from '../../../../core/i18n';
import { WorkspaceError } from '../../../../core/session';
import { openedLibraryKind, openedLibraryWrites } from '../../../../library/library';
import { loadedStores, saveTogether, type LibraryStore } from '../../../../library/libraryStore';
import { toast } from '../../../../ui/dialogs';
import { together, undoOf, type Written } from './checkAnswers';

/** The knowledge bases that are open here and that this account writes in. */
export const writtenBases = (): LibraryStore[] => loadedStores().filter((s) => openedLibraryKind(s.libraryId) === 'knowledge' && openedLibraryWrites(s.libraryId));

const send = async (parts: readonly Written<LibraryStore>[]): Promise<boolean> => {
  try {
    await saveTogether(await Promise.all(parts.map((p) => p.store.prepareSave(p.save, p.remove))));
    return true;
  } catch (e) {
    toast(e instanceof WorkspaceError ? e.message : t('sermons.saveFailed'), { kind: 'error' });
    return false;
  }
};

/** `done`: said when it is saved, with "Undo". Nothing to write counts as done. */
export async function sendAnswer(parts: readonly Written<LibraryStore>[], done: string, undone?: () => void): Promise<boolean> {
  const all = together(parts);
  if (all.length === 0) return true;
  const back = undoOf(all);
  if (!(await send(all))) return false;
  toast(done, { kind: 'ok', ms: 6000, action: { label: t('common.undo'), run: () => { void send(back).then((ok) => { if (ok) undone?.(); }); } } });
  return true;
}
