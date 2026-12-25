/**
 * 2026-12-25 — STAND-IN FOR JOINT 3 (`<Missing stores={…} onOpen={…} />` in `ui/`, built by Cogita): one line that says which
 * stores an overview did not look at, and one button that opens them. Nothing when nothing is missing (rule 10). Replace the
 * import with Cogita's component once it exists; the props are the same.
 */

import { useState } from 'react';
import { useT } from '../core/i18n';

export function MissingStores({ stores, onOpen }: { stores: readonly { readonly libraryId: string; readonly name: string }[]; onOpen: () => Promise<void> | void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (stores.length === 0) return null;
  const names = stores.map((s) => s.name || t('libraryData.notOpen.unnamed')).join(', ');
  return (
    <p className="lib-rel-where" data-missing-stores="">
      {t('libraryData.notOpen.line', { count: stores.length, names })}{' '}
      <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setBusy(true); void Promise.resolve(onOpen()).finally(() => setBusy(false)); }}>
        {busy ? t('libraryData.notOpen.opening') : t('libraryData.notOpen.open', { count: stores.length })}
      </button>
    </p>
  );
}
