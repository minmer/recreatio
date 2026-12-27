/**
 * 2026-12-25 — A DOUBLE FITTED TO ITS GUIDE (documentation/CANTORIUM.md "Editor", order §4): for a double or a harmony with a guide,
 * "Fit to the guide" aligns the edited take to the guide's take (`dsp/doubles.ts` `alignDouble` in the analysis worker: how tight,
 * whether the endings and the consonants follow, whether the pitch is pulled towards the guide's) and writes the result as the
 * edit list's warp (`withWarp`) — previewed at once and undone like every edit. The choices are kept on the track (`guide`). View.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import type { DoubleOptions } from '../../dsp/doubles';
import type { Doc } from '../../store/docs';
import type { TrackDoc } from '../../store/model';
import { valueText } from './words';

interface DoubleProps {
  readonly track: Doc<TrackDoc>;
  /** The session's other tracks (the guide is one of them). */
  readonly others: readonly Doc<TrackDoc>[];
  readonly nameOf: (trackId: string) => string;
  /** The guide take the alignment would use (null: the guide track has no take). */
  readonly guideTake: string | null;
  readonly aligned: boolean;
  readonly editable: boolean;
  readonly onGuide: (guide: NonNullable<TrackDoc['guide']>) => void;
  readonly onAlign: (options: DoubleOptions) => Promise<void>;
  readonly onRemove: () => void;
}

export function DoublePanel(p: DoubleProps) {
  const t = useT();
  const g = p.track.doc.guide;
  const [tight, setTight] = useState(g?.tightness ?? 0.8);
  const [endings, setEndings] = useState(g?.endings ?? true);
  const [consonants, setConsonants] = useState(g?.consonants ?? true);
  /* A harmony keeps its own pitch (its notes and the ensemble suggestions decide it); a double is pulled towards its guide. */
  const [pitch, setPitch] = useState(p.track.doc.role === 'double');
  const guideId = g?.track ?? '';
  const keep = (patch: Partial<NonNullable<TrackDoc['guide']>>) => {
    if (guideId === '' && patch.track === undefined) return;
    p.onGuide({ track: guideId, tightness: tight, endings, consonants, ...(g?.take === undefined ? {} : { take: g.take }), ...patch });
  };
  return (
    <div className="ct-ed-double">
      <p className="wk-note">{t('cantoriumEdit.double.lede')}</p>
      <label className="wk-field">
        <span>{t('cantoriumEdit.double.guide')}</span>
        <select value={guideId} disabled={!p.editable} onChange={(e) => keep({ track: e.target.value })}>
          <option value="" disabled>{t('cantoriumEdit.double.pick')}</option>
          {p.others.map((o) => <option key={o.id} value={o.id}>{p.nameOf(o.id)}</option>)}
        </select>
      </label>
      <label className="ct-ed-macro">
        <span className="ct-ed-macro-head"><span>{t('cantoriumEdit.double.tightness')}</span><output>{valueText(t, 'pct', tight)}</output></span>
        <input
          type="range" min={0} max={1} step={0.05} value={tight} disabled={!p.editable}
          aria-valuetext={valueText(t, 'pct', tight)}
          onChange={(e) => setTight(Number(e.target.value))}
          onPointerUp={() => keep({ tightness: tight })}
        />
      </label>
      <Switch on={endings} disabled={!p.editable} onChange={(v) => { setEndings(v); keep({ endings: v }); }} label={t('cantoriumEdit.double.endings')} />
      <Switch on={consonants} disabled={!p.editable} onChange={(v) => { setConsonants(v); keep({ consonants: v }); }} label={t('cantoriumEdit.double.consonants')} />
      <Switch on={pitch} disabled={!p.editable} onChange={setPitch} label={t('cantoriumEdit.double.pitch')} />
      {guideId !== '' && p.guideTake === null && <p className="wk-warn">{t('cantoriumEdit.double.noGuideTake')}</p>}
      <div className="wk-actions">
        <WorkButton
          label={t('cantoriumEdit.double.align')} icon="link"
          disabled={!p.editable || p.guideTake === null}
          run={() => p.onAlign({ tightness: tight, endings, consonants, pitch })}
        />
        {p.aligned && (
          <button type="button" className="wk-btn wk-btn-line" disabled={!p.editable} onClick={p.onRemove}>{t('cantoriumEdit.double.remove')}</button>
        )}
      </div>
      {p.aligned && <p className="wk-note">{t('cantoriumEdit.double.aligned')}</p>}
    </div>
  );
}
