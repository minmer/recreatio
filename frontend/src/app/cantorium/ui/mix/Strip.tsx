/**
 * 2026-12-25 — ONE STRIP OF THE CONSOLE (documentation/CANTORIUM.md §6): the track's name and role (a tap opens its chain below the
 * console), where its audio comes from (as recorded, corrected, edits not rendered yet), its level meter, the fader, the pan, mute
 * and solo, and its loudest peak in the last mix. On a phone the strip is a row: fader, mute and solo only.
 */

import { useT } from '../../../core/i18n';
import type { TrackChain } from '../../dsp/mix/types';
import type { TrackRole } from '../../dsp/types';
import { Meter, Slider } from './controls';
import type { StripState } from './useMixer';
import { dbText, panText } from './mixWords';

export function Strip({ id, name, role, chain, fallbackGain, state, peakDb, selected, narrow, meterRef, onChange, onSelect }: {
  id: string;
  name: string;
  role: TrackRole;
  chain: TrackChain;
  fallbackGain: number;
  state: StripState | 'silent';
  peakDb: number | null;
  selected: boolean;
  narrow: boolean;
  meterRef: (el: HTMLElement | null) => void;
  onChange: (next: TrackChain) => void;
  onSelect: () => void;
}) {
  const t = useT();
  return (
    <div className={`ct-mx-strip${selected ? ' is-selected' : ''}${chain.mute ? ' is-muted' : ''}${narrow ? ' is-row' : ''}`} data-ct-mx-strip={id} role="group" aria-label={name}>
      <button type="button" className="ct-mx-strip-name" onClick={onSelect} aria-pressed={selected} disabled={narrow}>
        <span className="ct-mx-strip-title">{name}</span>
        <span className="ct-mx-strip-role">{t(`cantoriumMix.role.${role}`)}</span>
      </button>
      <span className="ct-mx-state-slot">
        {state !== 'raw' && <span className={`ct-mx-state is-${state}`} data-ct-mx-state={state}>{t(`cantoriumMix.state.${state}`)}</span>}
      </span>
      <div className="ct-mx-strip-body">
        <Meter label={t('cantoriumMix.strip.meter', { name })} refTo={meterRef} />
        <Slider
          label={t('cantoriumMix.strip.gain')} value={chain.gainDb} min={-48} max={12} step={0.5} shown={dbText(t, chain.gainDb)}
          fallback={fallbackGain} vertical={!narrow} onChange={(v) => onChange({ ...chain, gainDb: v })} attrs={{ 'data-ct-mx-gain': id }}
        />
      </div>
      {!narrow && (
        <Slider label={t('cantoriumMix.strip.pan')} value={chain.pan} min={-1} max={1} step={0.01} shown={panText(t, chain.pan)} fallback={0} onChange={(v) => onChange({ ...chain, pan: v })} />
      )}
      <div className="ct-mx-strip-keys">
        <button type="button" className={`wk-btn wk-btn-line ct-mx-key${chain.mute ? ' is-on' : ''}`} aria-pressed={chain.mute} aria-label={t('cantoriumMix.strip.mute', { name })} title={t('cantoriumMix.strip.mute', { name })}
          onClick={() => onChange({ ...chain, mute: !chain.mute })} data-ct-mx-mute={id}>{t('cantoriumMix.strip.muteShort')}</button>
        <button type="button" className={`wk-btn wk-btn-line ct-mx-key${chain.solo ? ' is-on' : ''}`} aria-pressed={chain.solo} aria-label={t('cantoriumMix.strip.solo', { name })} title={t('cantoriumMix.strip.solo', { name })}
          onClick={() => onChange({ ...chain, solo: !chain.solo })} data-ct-mx-solo={id}>{t('cantoriumMix.strip.soloShort')}</button>
      </div>
      {!narrow && <span className="ct-mx-strip-peak">{peakDb === null ? t('cantoriumMix.unit.dbOff') : t('cantoriumMix.strip.peak', { db: dbText(t, peakDb) })}</span>}
    </div>
  );
}
