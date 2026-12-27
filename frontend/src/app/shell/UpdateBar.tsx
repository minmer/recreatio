/** „Es gibt eine neue Fassung" (2026-12-27) — eine Zeile über der Ansicht, nur in der App, die sich selbst erneuert (`core/appUpdate.ts`). */

import { useState } from 'react';

import { startUpdate, useAppVersion } from '../core/appUpdate';
import { useT } from '../core/i18n';

/** Weggelegt gilt für diese Fassung, bis die App neu startet; im Konto steht sie weiter. */
const LATER = 'recreatio:update:later';
const laterNow = (): string => { try { return window.sessionStorage.getItem(LATER) ?? ''; } catch { return ''; } };

export function UpdateBar() {
  const t = useT();
  const next = useAppVersion()?.next;
  const [later, setLater] = useState(laterNow);
  if (next === undefined || later === String(next.versionCode)) return null;

  const notNow = () => {
    const code = String(next.versionCode);
    try { window.sessionStorage.setItem(LATER, code); } catch { /* dann nur für dieses Bild */ }
    setLater(code);
  };

  return (
    <aside className="wk-heldlink" role="status" aria-label={t('device.update.ready')}>
      <p>{t('device.update.ready')}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={() => void startUpdate()}>{t('device.update.go')}</button>
      </div>
      <button type="button" className="wk-heldlink-x" aria-label={t('common.close')} onClick={notNow}>×</button>
    </aside>
  );
}
