/**
 * TO THE LEGAL PAGES, one quiet line: at sign-in, in the account, under public pages, beside "Report", at the first visit with a personal
 * link. In the browser a page opens beside the app; in the Android app it opens over it (`LegalFrame.tsx`), so nothing that is being typed is lost.
 *
 * While a new version of the terms is announced, the line says from when it holds.
 */
import { lazy, Suspense, useState, type MouseEvent, type ReactNode } from 'react';
import { native } from '../core/platform';
import { fmtDate, rich, useT } from '../core/i18n';
import { LEGAL, legalHref, type LegalPage } from './legalPath';
import { coming, dayDate } from './terms';
import './legal.css';

const LegalFrame = lazy(() => import('./LegalFrame').then((m) => ({ default: m.LegalFrame })));

/** One link to a legal page. */
export function LegalLink({ page, children }: { page: LegalPage; children: ReactNode }) {
  const t = useT();
  const [over, setOver] = useState(false);
  const open = native ? (e: MouseEvent) => { e.preventDefault(); setOver(true); } : undefined;
  return (
    <>
      <a className="wk-link" href={legalHref(page, t.lang)} target="_blank" rel="noopener" data-legal={page} onClick={open}>{children}</a>
      {over && <Suspense fallback={null}><LegalFrame page={page} onClose={() => setOver(false)} /></Suspense>}
    </>
  );
}

/** "From 1 September 2027 new terms of use hold." — only while one is announced. */
export function ComingLine({ className = 'wk-legal-soon' }: { className?: string }) {
  const t = useT();
  const soon = coming();
  if (soon === null) return null;
  const date = fmtDate(dayDate(soon.from), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  return <p className={className} data-legal-soon="">{rich(t('legal.coming', { date }), { terms: (s) => <LegalLink key="terms" page="terms">{s}</LegalLink> })}</p>;
}

export function LegalLinks({ pages = ['privacy', 'terms', 'children'], className }: { pages?: readonly LegalPage[]; className?: string }) {
  const t = useT();
  return (
    <nav className={`wk-legal${className === undefined ? '' : ` ${className}`}`} aria-label={t('legal.links.label')} data-legal-links="">
      <ComingLine />
      {LEGAL.filter((p) => pages.includes(p)).map((p) => <LegalLink key={p} page={p}>{t(`legal.links.${p}`)}</LegalLink>)}
    </nav>
  );
}
