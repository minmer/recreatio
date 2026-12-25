/**
 * 2026-12-25 — IN MY HEADPHONES WHILE I SING (documentation/CANTORIUM.md "Recording engine", decision 47): what the singer hears
 * during a take, chosen in one place and always in view — five presets in one bar (only my voice · my voice and my part · my voice
 * and the others · everything · only the others; any other mix reads "my own mix"), then the sources one by one as buttons that are
 * on or off (my voice live, my part, the other voices, the recorded tracks, my earlier take, the click, the reference tone), and
 * under "Levels" a slider for each. A source this session cannot play is not offered (no score: no guide voices and no reference;
 * no other recorded track; no earlier take on the armed track). The model and its storage per device: `hearing.ts`. The click is
 * the session's metronome (the same flag as the transport bar's button). Nothing moves here but the bar's marker (M4, `ui/Segment`).
 */

import { useId } from 'react';
import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import { Segment } from '../../../ui/Segment';
import { LEVEL_OF, PRESETS, presetOf, VOICE_SOURCES, withPreset, type HearPreset, type Hearing, type VoiceSource } from './hearing';

/** What this session can play into the headphones now. */
export interface HearingOffer {
  /** The session has a readable score (guide voices). */
  readonly score: boolean;
  /** The armed track sings a voice of the score (its own guide, the reference tone). */
  readonly part: boolean;
  /** Another track has a take. */
  readonly tracks: boolean;
  /** The armed track has a take of its own. */
  readonly earlier: boolean;
}

const ICON: Readonly<Record<VoiceSource, IconName>> = { me: 'radio', part: 'music', others: 'users', tracks: 'layers', earlier: 'history' };

export function HeadphonePanel({ hearing, onHearing, offer, click, onClick, monitorWaits, busy }: {
  hearing: Hearing;
  onHearing: (hearing: Hearing) => void;
  offer: HearingOffer;
  /** The session's metronome. */
  click: boolean;
  onClick: (on: boolean) => void;
  /** My voice is chosen but the microphone is not open yet. */
  monitorWaits: boolean;
  /** A take is running: its sources were set at its start. */
  busy: boolean;
}) {
  const t = useT();
  const titleId = useId();
  const offered = (s: VoiceSource): boolean => s === 'me' || (s === 'part' ? offer.part : s === 'others' ? offer.score : s === 'tracks' ? offer.tracks : offer.earlier);
  const sources = VOICE_SOURCES.filter(offered);
  const now = presetOf(hearing);
  const options: { value: HearPreset | 'custom'; label: string }[] = PRESETS.map((p) => ({ value: p, label: t(`cantoriumRecord.hear.preset.${p}`) }));
  if (now === 'custom') options.push({ value: 'custom', label: t('cantoriumRecord.hear.preset.custom') });

  const toggle = (on: boolean, label: string, icon: IconName, flip: () => void, note: string, data: string) => (
    <button
      key={data} type="button" className={`wk-btn wk-btn-quiet${on ? ' is-on' : ''}`} aria-pressed={on} disabled={busy}
      onClick={flip} title={note} data-hear={data}
    >
      <Icon name={icon} /> {label}
    </button>
  );

  return (
    <section className="wk-box ct-hear" aria-labelledby={titleId} data-ct="hearing" data-preset={now}>
      <h2 className="wk-h3" id={titleId}>{t('cantoriumRecord.hear.title')}</h2>
      <div className="ct-hear-presets" role="group" aria-label={t('cantoriumRecord.hear.presets')}>
        <Segment now={now} options={options} busy={busy} onPick={(p) => { if (p !== 'custom') onHearing(withPreset(hearing, p)); }} />
      </div>
      <div className="ct-hear-sources" role="group" aria-label={t('cantoriumRecord.hear.sources')}>
        {sources.map((s) => toggle(hearing[s], t(`cantoriumRecord.hear.source.${s}`), ICON[s], () => onHearing({ ...hearing, [s]: !hearing[s] }), t(`cantoriumRecord.hear.note.${s}`), s))}
        {toggle(click, t('cantorium.transport.metronome'), 'clock', () => onClick(!click), t('cantoriumRecord.hear.note.click'), 'click')}
        {offer.part && toggle(hearing.reference, t('cantoriumRecord.phones.reference'), 'bell', () => onHearing({ ...hearing, reference: !hearing.reference }), t('cantoriumRecord.phones.referenceNote'), 'reference')}
      </div>
      <p className="ct-lede">
        {t('cantoriumRecord.hear.always')}
        {monitorWaits && hearing.me ? ` ${t('cantoriumRecord.hear.meWaits')}` : ''}
      </p>
      <details className="ct-hear-levels">
        <summary>{t('cantoriumRecord.hear.levels')}</summary>
        <fieldset className="ct-hear-sliders" disabled={busy}>
          {sources.map((s) => {
            const key = LEVEL_OF[s];
            const label = t(`cantoriumRecord.hear.source.${s}`);
            return (
              <label key={s} className={`wk-field${hearing[s] ? '' : ' is-off'}`}>
                <span>{t('cantoriumRecord.phones.level', { what: label, db: hearing[key] })}</span>
                <input type="range" min={-40} max={0} step={1} value={hearing[key]} onChange={(e) => onHearing({ ...hearing, [key]: Number(e.target.value) })} />
              </label>
            );
          })}
        </fieldset>
      </details>
    </section>
  );
}
