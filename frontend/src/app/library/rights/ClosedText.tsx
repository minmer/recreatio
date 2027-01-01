/**
 * INSTEAD OF A TEXT THAT IS NOT OPEN HERE: what it is, and the way to it — never an empty box and never an error. The service gave nothing out; this browser
 * does not know whether the text is held back or was never there, and says only that it cannot be read here.
 */

import type { ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { segText, workSegs } from '../libraryCite';
import { str, type LibEntry, type Lookup } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { decide, type Fetchable } from './decide';

/** Did this part of a text arrive here at all? One that is known and only failed to load is another matter: that is said as before. */
export const partArrived = (id: string | undefined): boolean => id !== undefined && loadedStores().some((s) => s.ownsHeavy(id));

/** A link the source itself carries; only a real web address. */
const webOf = (work: LibEntry | undefined): string | undefined => { const url = work === undefined ? '' : str(work.data, 'url').trim(); return /^https?:\/\//i.test(url) ? url : undefined; };

export function ClosedText({ work, look, locator = '', template = null, fetched, find }: {
  readonly work: LibEntry | undefined;
  readonly look: Lookup;
  readonly locator?: string;
  /** Step 3 and step 4 are built elsewhere and handed in here: the passage fetched on this device; what helps to find it in one's own copy. */
  readonly template?: Fetchable | null;
  readonly fetched?: ReactNode;
  readonly find?: ReactNode;
}) {
  const t = useT();
  const link = webOf(work), { step } = decide({ thing: null, reader: 'everybody', there: false, template: fetched === undefined ? null : template, find: { ...(link === undefined ? {} : { link }) } });
  return (
    <div className="wk-note" data-rights-closed={step}>
      <p><strong>{t('rights.closed.title')}</strong></p>
      <p>{t('rights.closed.says')}</p>
      {step === 3 ? fetched : <>
        {work !== undefined && <p>{t('rights.closed.look')}: {segText(workSegs(work, look, 'full', locator))}</p>}
        {find}
        {link !== undefined && <p><a href={link} target="_blank" rel="noopener noreferrer">{t('rights.closed.web')}</a></p>}
      </>}
    </div>
  );
}
