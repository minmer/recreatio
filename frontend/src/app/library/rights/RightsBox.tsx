/** Beside one source or one quotation (behind the trial "sources"): what is known about its rights, and a question where a quotation is unusually long. */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { useTrial } from '../../core/trials';
import { viewPath } from '../../routes';
import { str, type LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { longQuote } from './decide';
import { knownHere } from './onSave';

export function RightsBox({ store, entry }: { readonly store: LibraryStore; readonly entry: LibEntry }) {
  const t = useT(), on = useTrial('sources');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rights = useMemo(() => (on ? knownHere(store).of(entry.id) : null), [on, store, store.revision, entry.id]);
  if (!on) return null;
  const why = rights?.why ?? 'nothing', words = t(`rights.why.${why}`), state = rights?.state ?? 'nothing';
  return (
    <section className="lib-box" data-rights-box={state}>
      <h2 className="lib-box-h">{t('rights.tab')}</h2>
      <p><strong>{t(`rights.states.${state}.name`)}</strong>{rights !== null && <> — {words === `rights.why.${why}` ? why : words}</>}</p>
      {entry.kind === 'quote' && longQuote(str(entry.data, 'text'), rights) && <p className="wk-warn">{t('rights.out.long')}</p>}
      <p><a className="wk-link" href={viewPath('library', store.libraryId, 'prawa')}>{t('rights.page.title')} →</a></p>
    </section>
  );
}
