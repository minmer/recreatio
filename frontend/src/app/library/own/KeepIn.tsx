/** MY OWN WORKS — where a yes is kept, and who can find it there. One Library is chosen for this device. */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { openedLibraryNames } from '../library';
import { loadedStores } from '../libraryStore';
import { chooseShelf, privateShelf, shelvesFor } from './confirm';

export function KeepIn() {
  const t = useT(), [, setTick] = useState(0), names = openedLibraryNames(), all = shelvesFor(loadedStores()), now = privateShelf(loadedStores());
  if (now === undefined) return null;
  return (
    <p className="ver-fact" data-own="keep-in">
      {all.length > 1
        ? <label>{t('ownWorks.keepIn')} <select value={now.libraryId} onChange={(e) => { chooseShelf(e.target.value); setTick((n) => n + 1); }}>{all.map((s) => <option key={s.libraryId} value={s.libraryId}>{names.get(s.libraryId) ?? ''}</option>)}</select></label>
        : <>{t('ownWorks.keepIn')} {names.get(now.libraryId) ?? ''}</>}
      {'. '}{t('ownWorks.keepSays')}
    </p>
  );
}
