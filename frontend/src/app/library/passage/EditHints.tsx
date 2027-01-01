/** A PASSAGE — the hints corrected by hand: what is changed here is not computed again (`entry.ts` `withHand`). */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { toast } from '../../ui/dialogs';
import { FieldList } from '../LibraryFields';
import type { EntryData, LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { HINT_FIELDS, withHand } from './entry';

export function EditHints({ store, entry, onSave, onClose }: { store: LibraryStore; entry: LibEntry; onSave: (data: EntryData) => Promise<boolean>; onClose: () => void }) {
  const t = useT();
  const [data, setData] = useState<EntryData>(entry.data), [busy, setBusy] = useState(false);
  const save = async (): Promise<void> => {
    setBusy(true);
    const ok = await onSave(withHand(entry.data, data));
    setBusy(false);
    if (ok) onClose(); else toast(t('common.failed'));
  };
  return (
    <form className="psg-box psg-noprint" data-edit-hints="" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <FieldList store={store} kind="passage" data={data} set={(patch) => setData((was) => ({ ...was, ...patch }))} readOnly={busy} only={['locator', 'scene', ...HINT_FIELDS]} />
      <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy}>{t('common.save')}</button><button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button></div>
    </form>
  );
}
