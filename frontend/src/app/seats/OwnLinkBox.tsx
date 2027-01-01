/**
 * The personal link, to copy or to send to oneself (`LinkCare.tsx`, `LinkArrival.tsx`, `PlaceAccess.tsx`). `url`: as `seatKeep.ts` `linkTo` gives it.
 * `paper`: it can be printed, too, with a code for the camera; nobody types such an address. What stands over it on the sheet. Never in the app: there is no printer.
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../core/i18n';
import { native } from '../core/platform';
import { onPaper } from '../links/LinkShare';
import { QrCode } from '../ui/QrCode';

const whole = (local: string): string => `${window.location.origin}${window.location.pathname}${local}`;

export function OwnLinkBox({ url, paper }: { url: string; paper?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLSpanElement>(null);
  const full = whole(url);
  useEffect(() => { setCopied(false); }, [full]);
  const print = (): void => {
    const drawn = code.current?.querySelector('svg');
    onPaper(t('seats.link.title'), 'margin:2cm;font-family:system-ui,sans-serif;color:#000', (sheet) => {
      const add = (tag: string, words: string, style = ''): void => { const one = sheet.createElement(tag); one.textContent = words; one.style.cssText = style; sheet.body.append(one); };
      add('h1', paper ?? '');
      add('p', t('seats.keep.paper'));
      if (drawn != null) { const qr = sheet.importNode(drawn, true); qr.setAttribute('width', '7cm'); qr.setAttribute('height', '7cm'); sheet.body.append(qr); }
      add('p', full, 'overflow-wrap:anywhere;font-size:10pt');
      add('p', t('seats.keep.nobody'));
    });
  };
  return (
    <div className="wk-own-link">
      <input className="wk-link-url" readOnly value={full} aria-label={t('seats.link.title')} onFocus={(e) => e.currentTarget.select()} data-own-link="" />
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.clipboard?.writeText(full).then(() => setCopied(true), () => undefined); }}>{copied ? t('common.copied') : t('common.copy')}</button>
        {typeof navigator.share === 'function' && (
          <button type="button" className="wk-btn wk-btn-line" onClick={() => { void navigator.share({ url: full, title: t('seats.link.title') }).catch(() => undefined); }}>{t('seats.own.send')}</button>
        )}
        {paper !== undefined && !native && <button type="button" className="wk-btn wk-btn-line" onClick={print} data-own-link-print="">{t('seats.keep.print')}</button>}
      </div>
      {paper !== undefined && !native && <span ref={code} hidden><QrCode value={full} size={168} marginSize={2} /></span>}
    </div>
  );
}
