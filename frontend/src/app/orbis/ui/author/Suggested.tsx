/** ORBIS — THE REPETITION INTERVALS THE AUTHOR SUGGESTS (`WorldEntry.spacing`), and whether the learners may choose others for themselves. */

import { useState } from 'react';

import { spacingName, SpacingPicker } from '../../../cogita/SpacingSettings';
import '../../../cogita/cogita.css';
import { spacingWords } from '../../../cogita/lang';
import { PRESET_SPACING, UNIT_MS } from '../../../cogita/spacing';
import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import type { Stack } from '../../store/openStack';
import { suggestedSpacing } from '../../world/suggested';
import { saveSetting, type Told } from './saveSetting';

export function Suggested({ stack, me, writes, reload }: { readonly stack: Stack; readonly me: Me | null; readonly writes: boolean; readonly reload: () => void }) {
  const t = useT();
  const W = spacingWords(t.lang);
  const mine = stack.top.world.data.spacing;
  const holds = suggestedSpacing({ layers: stack.layers.map((l) => ({ id: l.library, world: l.world.data, regions: [], chunks: [], skeleton: {} })) }) ?? PRESET_SPACING.standard;
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Told | null>(null);
  const locked = mine?.locked === true;

  const save = async (spacing: { readonly first: number; readonly growth: number; readonly locked: boolean } | null) => {
    if (me === null) return;
    setBusy(true);
    setSaid(null);
    setSaid(await saveSetting(stack, me.ring, { spacing: spacing === null ? null : { ...spacing, first: spacing.first / UNIT_MS.minute } }, reload, t));
    setBusy(false);
  };

  return (
    <details className="aut-more" data-aut-spacing={mine === undefined ? '' : 'mine'}>
      <summary>{t('orbisSpacing.title')}</summary>
      <p>{t('orbisSpacing.suggest.says')}</p>
      {mine === undefined && <p>{t('orbisSpacing.suggest.none', { how: spacingName(holds, W) })}</p>}
      <div className="wk-form orb-intervals">
        <SpacingPicker value={holds} disabled={!writes || busy} W={W} onChange={(sp) => void save({ first: sp.first, growth: sp.growth, locked })} />
        {mine !== undefined && (
          <>
            <label className="pe-check orb-choice">
              <input type="checkbox" checked={!locked} disabled={!writes || busy} onChange={(e) => void save({ first: mine.first, growth: mine.growth, locked: !e.target.checked })} data-aut-spacing-may="" />
              <span>{t('orbisSpacing.suggest.may')}</span>
            </label>
            {writes && <button type="button" className="wk-link-btn aut-tap" disabled={busy} onClick={() => void save(null)} data-aut-spacing-clear="">{t('orbisSpacing.suggest.clear')}</button>}
          </>
        )}
      </div>
      <p><small>{t('orbisSpacing.suggest.anew')}</small></p>
      {said !== null && <p className={said.wrong ? 'wk-error' : 'wk-note'} role={said.wrong ? 'alert' : 'status'} data-aut-spacing-said="">{said.text}</p>}
    </details>
  );
}
