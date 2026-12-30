/**
 * How long a link works and for how many: one sentence that says it, with everything that can be changed folded behind it. In the dialog for
 * links (`Share.tsx`), and where many links are made in one go (`communities/CommunityRun.tsx`).
 */

import type { ReactNode } from 'react';

import { useT } from '../core/i18n';
import { daysUntil, endDay, FEW, fitTerms, mostDays, MOST_PEOPLE, NO_END, type LinkTerms, type TermsCase } from './shareRules';

/** The sentence, and behind it what can be changed. */
export function TermsFold({ says, children }: { readonly says: string; readonly children: ReactNode }) {
  const t = useT();
  return (
    <details className="wk-fold wk-terms" data-link-terms="">
      <summary><span className="wk-terms-says" data-link-says="">{says}</span> <span className="wk-terms-more">{t('links.make.change')}</span></summary>
      <div className="wk-form">{children}</div>
    </details>
  );
}

interface Change { readonly terms: LinkTerms; readonly of: TermsCase; readonly busy?: boolean; readonly onTerms: (next: LinkTerms) => void }

export function EndField({ terms, of, busy, onTerms }: Change) {
  const t = useT();
  const noEnd = mostDays(of) === NO_END;
  const open = terms.days >= NO_END;
  return (
    <>
      {!open && (
        <label className="wk-field">
          <span>{t('links.make.until')}</span>
          <input type="date" value={endDay(terms.days)} min={endDay(1)} max={endDay(mostDays(of))} disabled={busy} required data-link-until=""
            onChange={(e) => { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) onTerms(fitTerms({ ...terms, days: daysUntil(e.target.value) }, of)); }} />
        </label>
      )}
      {noEnd && (
        <label className="wk-check">
          <input type="checkbox" checked={open} disabled={busy} data-link-no-end=""
            onChange={(e) => onTerms({ ...terms, days: e.target.checked ? NO_END : 365 })} />
          <span>{t('links.make.noEnd')}</span>
        </label>
      )}
    </>
  );
}

export function UsesField({ terms, of, busy, onTerms }: Change) {
  const t = useT();
  const kind = terms.uses === null ? 'many' : terms.uses === 1 ? 'one' : 'some';
  return (
    <>
      <label className="wk-field">
        <span>{t('links.make.uses')}</span>
        <select value={kind} disabled={busy} data-link-uses="" onChange={(e) => onTerms({ ...terms, uses: e.target.value === 'one' ? 1 : e.target.value === 'some' ? FEW : null })}>
          <option value="one">{t('links.make.usesOne')}</option>
          <option value="some">{t('links.make.usesSome')}</option>
          <option value="many">{t('links.make.usesMany')}</option>
        </select>
        <span className="wk-hint">{t('links.make.usesHint')}</span>
      </label>
      {kind === 'some' && (
        <label className="wk-field">
          <span>{t('links.make.usesNumber')}</span>
          <input type="number" inputMode="numeric" min={2} max={MOST_PEOPLE} value={terms.uses ?? FEW} disabled={busy} data-link-uses-number=""
            onChange={(e) => onTerms(fitTerms({ ...terms, uses: Math.max(2, Number(e.target.value)) }, of))} />
        </label>
      )}
    </>
  );
}
