/**
 * 2026-12-10 (Eigentümer: „ein QR-Code — für einen Schüler und so weiter — soll sich mit einem Klick im ganzen Fenster zeigen,
 * damit man ihn schnell scannen kann") — EIN QR-CODE, DER SICH VERGRÖSSERN LÄSST. Klein an seinem Platz wie bisher; ein Klick
 * (oder Enter) zeigt ihn im ganzen Fenster, so gross, wie der Bildschirm es zulässt, auf Weiss. Zurück mit Esc, × oder dem Pfeil.
 */

import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

import { useT } from '../core/i18n';
import { Fullscreen } from './Modal';

export function QrCode({ value, size, marginSize, title, ...data }: {
  readonly value: string;
  readonly size: number;
  readonly marginSize?: number;
  /** Was über dem großen Code steht (sonst „Scan this code"). */
  readonly title?: string;
} & { readonly [key: `data-${string}`]: string | undefined }) {
  const t = useT();
  const [big, setBig] = useState(false);
  return (
    <>
      <button type="button" className="wk-qr-open" onClick={() => setBig(true)} aria-label={t('ui.qr.enlarge')} title={t('ui.qr.enlarge')} data-qr-open="">
        <QRCodeSVG value={value} size={size} {...(marginSize === undefined ? {} : { marginSize })} {...data} />
      </button>
      {big && (
        <Fullscreen title={title ?? t('ui.qr.title')} onClose={() => setBig(false)}>
          <div className="wk-qr-full" onClick={() => setBig(false)} data-qr-full="">
            <QRCodeSVG value={value} size={1024} marginSize={4} />
          </div>
        </Fullscreen>
      )}
    </>
  );
}
