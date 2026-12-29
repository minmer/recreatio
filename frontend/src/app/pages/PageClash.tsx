/** 2026-12-29 — "this page was changed in the meantime" (`partsSaver.ts`): nothing saves itself until one of the two is chosen. */

import { useState } from 'react';

import { useT } from '../core/i18n';

export function PageClash({ onTheirs, onMine }: { readonly onTheirs: () => Promise<unknown>; readonly onMine: () => Promise<unknown> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const run = (what: () => Promise<unknown>) => { setBusy(true); void what().finally(() => setBusy(false)); };
  return (
    <div className="wk-note wk-page-clash" role="alert" data-page-clash="">
      <p><strong>{t('pages.editor.clash.title')}</strong> {t('pages.editor.clash.text')}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-clash-theirs="" onClick={() => run(onTheirs)}>{t('pages.editor.clash.theirs')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-clash-mine="" onClick={() => run(onMine)}>{t('pages.editor.clash.mine')}</button>
      </div>
      <p>{t('pages.editor.clash.lost')}</p>
    </div>
  );
}
