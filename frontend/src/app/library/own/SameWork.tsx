/** MY OWN WORKS — "perhaps the same work": what looks like an edition of this text, for a person to say yes or no. A yes writes a version beside; a no is remembered on this device. */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import type { LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { openedLibraryNames } from '../library';
import { dateWords } from '../../scriptorium/sermon';
import { str } from '../libraryKinds';
import { hrefOf } from '../versions/names';
import { pairKey, privateShelf, sameWork, sayNo, withoutWords } from './confirm';
import { saidSame, type Likely, type Reach } from './editions';

export function SameWork({ text, found, reach, onNo }: { text: LibEntry; found: readonly Likely[]; reach: Reach; onNo: () => void }) {
  const t = useT(), [failed, setFailed] = useState(''), names = openedLibraryNames();
  const yes = async (other: LibEntry) => {
    setFailed('');
    const saves = sameWork(text, other, str(text.data, 'title').trim() || t('common.untitled'), reach.look, saidSame(text.id, reach).by), store = privateShelf(loadedStores());
    if (store === undefined || saves.length === 0) { setFailed(t('ownWorks.nowhere')); throw new Error('nowhere'); }
    /* what somebody has written down before stays in its collection */
    const home = loadedStores().find((s) => s.own(text.id) !== undefined)?.libraryId ?? '', known = (id: string) => loadedStores().some((s) => s.own(id) !== undefined);
    for (const one of withoutWords(saves, home, store.libraryId, known)) await (loadedStores().find((s) => s.own(one.id ?? '') !== undefined) ?? store).save(one);
  };
  if (found.length === 0) return null;
  return (
    <div className="own-same" data-own="same">
      <p>{t('ownWorks.same.title')}</p>
      <ul className="ver-list">{found.map((f) => {
        const href = hrefOf(f.entry), title = str(f.entry.data, 'title').trim() || t('common.untitled'), day = str(f.entry.data, 'date');
        return (
          <li key={f.entry.id} className="ver-other" data-likely={f.entry.id}>
            <p>{href === null ? title : <a className="wk-link" href={href}>{title}</a>} <small className="ver-fact">· {[t(`ownWorks.same.why.${f.why}`), day === '' ? '' : dateWords(day), names.get(f.libraryId) ?? ''].filter((x) => x !== '').join(' · ')}</small></p>
            <div className="wk-actions">
              <WorkButton className="wk-btn wk-btn-quiet" label={t('ownWorks.same.yes')} run={() => yes(f.entry)} onError={(e) => setFailed((had) => had || (e instanceof Error ? e.message : t('common.failed')))} />
              <button type="button" className="wk-link-btn" onClick={() => { sayNo(pairKey(text.id, f.entry.id)); onNo(); }}>{t('ownWorks.same.no')}</button>
            </div>
          </li>
        );
      })}</ul>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
