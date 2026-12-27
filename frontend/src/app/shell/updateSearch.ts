/** „Nach neuer Version suchen" von Hand (2026-12-27) — dieselbe Handlung im Konto, in den Menüs und in den SMS. */

import { useRef } from 'react';

import { checkForUpdate, startUpdate, useAppVersion } from '../core/appUpdate';
import { useT } from '../core/i18n';
import { ask, toast } from '../ui/dialogs';

/** Sucht jetzt und sagt das Ergebnis; gibt es eine neue, fragt es und spielt sie ein. `null`: diese App erneuert sich nicht selbst. */
export function useUpdateSearch(): (() => Promise<void>) | null {
  const t = useT();
  const version = useAppVersion();
  const busy = useRef(false);
  if (version === null) return null;

  return async () => {
    if (busy.current) return;
    busy.current = true;
    /* Meist ist die Antwort gleich da; nur wenn es dauert, sagt eine Meldung, dass gesucht wird. */
    const slow = window.setTimeout(() => toast(t('device.update.checking')), 900);
    try {
      const found = await checkForUpdate();
      window.clearTimeout(slow);
      if (found?.reached !== true) toast(t('device.update.unreached'), { kind: 'error' });
      else if (found.next === undefined) toast(t('device.update.newest'), { kind: 'ok' });
      else if (await ask({ title: t('device.update.ready'), body: t('device.update.closes'), confirm: t('device.update.go'), cancel: t('device.update.later') })) await startUpdate();
    } finally {
      window.clearTimeout(slow);
      busy.current = false;
    }
  };
}
