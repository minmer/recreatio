/** An address to give away: copy it, share it with the sheet of the phone, show its code large, print the code. */

import { useRef, useState } from 'react';

import { useT } from '../core/i18n';
import { native } from '../core/platform';
import { QrCode } from '../ui/QrCode';

/** Prints a page of its own that `fill` writes; nothing of the page on the screen comes along. */
export function onPaper(title: string, style: string, fill: (paper: Document) => void): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  document.body.append(frame);
  const paper = frame.contentDocument, view = frame.contentWindow;
  if (paper === null || view === null) { frame.remove(); return; }
  paper.title = title;
  paper.body.style.cssText = style;
  fill(paper);
  view.addEventListener('afterprint', () => frame.remove());
  view.focus();
  view.print();
}

/** The code on a sheet of its own, with a name and one sentence. The address stays off the paper: whoever types it makes mistakes. */
const printCode = (code: SVGElement, title: string, says: string): void => onPaper(title, 'margin:2cm;text-align:center;font-family:system-ui,sans-serif;color:#000', (paper) => {
  const name = paper.createElement('h1'), line = paper.createElement('p');
  name.textContent = title;
  line.textContent = says;
  const drawn = paper.importNode(code, true);
  drawn.setAttribute('width', '12cm');
  drawn.setAttribute('height', '12cm');
  paper.body.append(name, drawn, line);
});

export function LinkShare({ url, title, says, opens = true }: {
  readonly url: string;
  /** What it leads to: over the large code and on the paper. */
  readonly title?: string;
  /** One sentence for the paper. */
  readonly says?: string;
  /** `false`: a public address, or one where people only ask. */
  readonly opens?: boolean;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const code = useRef<HTMLDivElement | null>(null);

  return (
    <div className="wk-link-share" data-link-share="">
      <input className="wk-link-url" readOnly value={url} aria-label={t('links.share.address')} onFocus={(e) => e.currentTarget.select()} />
      <div className="wk-actions">
        <button type="button" className="wk-btn" data-link-copy="" onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); });
        }}>{copied ? t('common.copied') : t('common.copy')}</button>
        {typeof navigator.share === 'function' && (
          <button type="button" className="wk-btn wk-btn-line" data-link-send="" onClick={() => void navigator.share({ url, title: title ?? t('links.share.title') }).catch(() => undefined)}>
            {t('common.share')}
          </button>
        )}
        {!native && (
          <button type="button" className="wk-btn wk-btn-line" data-link-print="" onClick={() => {
            const svg = code.current?.querySelector('svg');
            if (svg != null) printCode(svg, title ?? t('links.share.title'), says ?? '');
          }}>{t('links.share.print')}</button>
        )}
      </div>
      <div className="wk-link-qr" ref={code}><QrCode value={url} size={168} marginSize={2} title={title} /></div>
      {opens && <p className="wk-hint">{t('links.share.warn')}</p>}
    </div>
  );
}
