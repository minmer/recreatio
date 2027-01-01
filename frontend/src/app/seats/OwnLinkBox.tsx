/** The personal link, to copy or to send to oneself (`LinkCare.tsx`, `LinkArrival.tsx`, `PlaceAccess.tsx`). `url`: as `seatKeep.ts` `linkTo` gives it. */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';

const whole = (local: string): string => `${window.location.origin}${window.location.pathname}${local}`;

export function OwnLinkBox({ url }: { url: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const full = whole(url);
  useEffect(() => { setCopied(false); }, [full]);
  return (
    <div className="wk-own-link">
      <input className="wk-link-url" readOnly value={full} aria-label={t('seats.link.title')} onFocus={(e) => e.currentTarget.select()} data-own-link="" />
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.clipboard?.writeText(full).then(() => setCopied(true), () => undefined); }}>{copied ? t('common.copied') : t('common.copy')}</button>
        {typeof navigator.share === 'function' && (
          <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.share({ url: full, title: t('seats.link.title') }).catch(() => undefined); }}>{t('seats.own.send')}</button>
        )}
      </div>
    </div>
  );
}
