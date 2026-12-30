/**
 * A LEGAL PAGE OVER THE APP — only in the Android app, where there is no second tab: the app below stays as it is, with what is being typed.
 * The app answers an address without a file name with itself, therefore `index.html` stands in it, also in the links from page to page.
 */
import type { SyntheticEvent } from 'react';
import { useEffect } from 'react';
import { useT } from '../core/i18n';
import { isDark } from '../core/theme';
import { Modal } from '../ui/Modal';
import { legalHref, type LegalPage } from './legalPath';

const withFile = (href: string): string => href.replace(/\/(#|$)/, '/index.html$1');

export function LegalFrame({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const t = useT();
  const title = t(`legal.links.${page}`);
  /* A link of the page leads into the app: what lies over it goes. */
  useEffect(() => { window.addEventListener('hashchange', onClose); return () => window.removeEventListener('hashchange', onClose); }, [onClose]);
  const tidy = (e: SyntheticEvent<HTMLIFrameElement>) => {
    const doc = e.currentTarget.contentDocument;
    if (doc === null) return;
    doc.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    for (const a of doc.querySelectorAll<HTMLAnchorElement>('a[href^="/"]:not([href^="/#"])')) a.setAttribute('href', withFile(a.getAttribute('href')!));
  };
  return <Modal title={title} onClose={onClose} wide><iframe className="wk-legal-frame" src={withFile(legalHref(page, t.lang))} title={title} onLoad={tidy} data-legal-frame={page} /></Modal>;
}
