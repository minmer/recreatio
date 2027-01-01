/** An area is renamed by hand, by whoever administers it. No import does that (`core/keepsName.ts`). */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { type AreaRow, renameArea } from './area';

export function AreaName({ area, busy, onAct }: {
  readonly area: AreaRow;
  readonly busy: boolean;
  readonly onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? area.name;
  const changed = name.trim() !== '' && name.trim() !== area.name;
  return (
    <section aria-labelledby="area-name-h">
      <h2 className="wk-h2" id="area-name-h">{t('areas.rename.title')}</h2>
      <form className="wk-form" onSubmit={(e) => {
        e.preventDefault();
        if (changed) void onAct(t('areas.rename.saving'), async () => { await renameArea(area.areaId, name.trim()); setTyped(null); });
      }}>
        <label className="wk-field">
          <span>{t('areas.rename.field')}</span>
          <input value={name} maxLength={200} disabled={busy} onChange={(e) => setTyped(e.target.value)} data-area-name="" />
          <small>{t('areas.rename.hint')}</small>
        </label>
        <div className="wk-actions"><button type="submit" className="wk-btn wk-btn-line" disabled={busy || !changed}>{t('areas.rename.save')}</button></div>
      </form>
    </section>
  );
}
