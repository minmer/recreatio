/**
 * FORGET, THE BUTTON (2026-12-25, package 5) — asks first and says honestly what stays: a mark with only the day (so other devices
 * delete their sealed copy at the next sync) and a sealed copy in the database backups until they are overwritten. The store does the
 * rest (`LibraryStore.forget`, `forget.ts`). It works for every collection; for now it belongs only at my notes — whoever builds that
 * window (Cogita / People & Groups, joint 4) places it there. Nothing else shows it.
 */

import { useState } from 'react';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { ask, toast } from '../ui/dialogs';
import type { LibraryStore } from './libraryStore';

export function ForgetEntry({ store, ids, onDone }: {
  readonly store: LibraryStore;
  readonly ids: readonly string[];
  readonly onDone?: (forgotten: number) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const yes = await ask({
      title: t('libraryData.forget.ask', { count: ids.length }),
      body: (
        <>
          <p>{t('libraryData.forget.goes')}</p>
          <p>{t('libraryData.forget.stays')}</p>
          <p className="wk-warn">{t('libraryData.forget.backups')}</p>
        </>
      ),
      confirm: t('libraryData.forget.button'),
      danger: true
    });
    if (!yes) return;
    setBusy(true);
    try {
      const done = await store.forget(ids);
      toast(t('libraryData.forget.done', { count: done.forgotten }));
      onDone?.(done.forgotten);
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : String(e), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="wk-btn wk-btn-line wk-btn-small" data-forget-entry disabled={busy || ids.length === 0} onClick={() => void run()}>
      {t('libraryData.forget.button')}
    </button>
  );
}
