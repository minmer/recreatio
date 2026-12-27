/** Konto → die Fassung der App (2026-12-27): welche läuft, nachsehen, erneuern. Nur in der App, die sich selbst erneuert (`core/appUpdate.ts`). */

import { useState } from 'react';

import { builtAt, checkForUpdate, startUpdate, useAppVersion } from '../core/appUpdate';
import { fmtDate, useT } from '../core/i18n';
import { toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';

export function AppVersionLine() {
  const t = useT();
  const version = useAppVersion();
  const [busy, setBusy] = useState(false);
  if (version === null) return null;
  const { next } = version;

  const check = async () => {
    setBusy(true);
    const found = await checkForUpdate();
    setBusy(false);
    if (found?.next !== undefined) return;
    if (found?.reached === true) toast(t('device.update.newest'), { kind: 'ok' });
    else toast(t('device.update.unreached'), { kind: 'error' });
  };

  return (
    <div className="wk-line">
      <span className="wk-line-ic"><Icon name="refresh" /></span>
      <span className="wk-line-text">
        <span className="wk-line-title">{t('device.update.title')}</span>
        <span className="wk-line-sub">
          {next !== undefined ? t('device.update.ready') : t('device.update.from', { date: fmtDate(builtAt(version), { dateStyle: 'medium', timeStyle: 'short' }, t.lang) })}
        </span>
      </span>
      {next !== undefined
        ? <button type="button" className="wk-btn wk-btn-small" onClick={() => void startUpdate()}>{t('device.update.go')}</button>
        : <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => void check()}>{t(busy ? 'device.update.checking' : 'device.update.check')}</button>}
    </div>
  );
}
