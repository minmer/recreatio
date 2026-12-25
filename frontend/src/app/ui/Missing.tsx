/**
 * 2026-12-25 — JOINT 3: THE LINE THAT SAYS WHAT IS MISSING (Common goal, DECISIONS.md A2.2 and A3.3). Every overview that is
 * computed from the stores this tab has open says which readable ones it did not look at, and one button opens them:
 * „Not opened: Kazania. Open it too." When nothing is missing it says nothing (rule 10).
 * <code>
 *   stores   what was not looked at: a name each (an empty name reads „a library without a name")
 *   onOpen   open them; the overview asks again when it is done (the line then goes, or names what is still closed)
 * </code>
 * The same props as Library & Scriptorium's stand-in (`library/MissingStores.tsx`), so either can replace the other.
 */

import { useEffect, useRef, useState } from 'react';
import { useT } from '../core/i18n';

export interface MissingStore {
  readonly name: string;
  readonly libraryId?: string;
}

export function Missing({ stores, onOpen }: { readonly stores: readonly MissingStore[]; readonly onOpen: () => Promise<void> | void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  if (stores.length === 0) return null;
  const names = stores.map((s) => (s.name.trim() === '' ? t('ui.missing.unnamed') : s.name.trim())).join(', ');
  const open = () => {
    if (busy) return;
    setBusy(true);
    void Promise.resolve()
      .then(() => onOpen())
      .catch(() => undefined)
      .finally(() => { if (live.current) setBusy(false); });
  };
  return (
    <p className="wk-note wk-missing" data-missing-stores={stores.length}>
      {t('ui.missing.line', { count: stores.length, names })}{' '}
      <button type="button" className="wk-link-btn" disabled={busy} aria-busy={busy} onClick={open} data-missing-open="">
        {busy ? t('ui.missing.opening') : t('ui.missing.open', { count: stores.length })}
      </button>
    </p>
  );
}
