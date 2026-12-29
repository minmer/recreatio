/** 2026-12-29 — THE SERVICE WAS NOT REACHED: said as such, with a second try — never as "there is nothing here". */

import { useT } from '../core/i18n';

export function NotReached({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <p className="wk-card-muted" role="status" data-not-reached="">
      {t('pageDoc.notReached')}{' '}
      <button type="button" className="wk-link-btn" onClick={onRetry}>{t('common.retry')}</button>
    </p>
  );
}
