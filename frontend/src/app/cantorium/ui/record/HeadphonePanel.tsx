/**
 * 2026-12-25 — THE HEADPHONE MIX AND THE TAKE'S OPTIONS (documentation/CANTORIUM.md "Recording engine", order §1.5/§1.6): how loud
 * the score's other voices (guide synth), the singer's own guide voice (off by default), and the tracks already recorded are; a
 * reference tone before the count-in; the monitor level; and how the take runs — punch (only the loop region replaces what lies
 * underneath, crossfaded), cycle (the loop region again and again, one lane per pass, optionally a fixed number of passes), auto-stop
 * after silence. Punch and cycle need a loop region (set in the transport bar). Count-in and pre-roll are the session's settings.
 */

import { useT } from '../../../core/i18n';
import { Switch } from '../../../ui/Switch';
import type { HeadphoneLevels } from './rig';
import { PASS_CHOICES, SILENCE_CHOICES } from './recordPlan';

export interface TakeOptions {
  readonly punch: boolean;
  readonly cycle: boolean;
  readonly passes: number;
  readonly silenceS: number;
  readonly monitorDb: number;
}

export const DEFAULT_OPTIONS: TakeOptions = { punch: false, cycle: false, passes: 0, silenceS: 0, monitorDb: -6 };

export function HeadphonePanel({ levels, onLevels, options, onOptions, hasLoop, hasScore, countIn, preRoll, busy }: {
  levels: HeadphoneLevels;
  onLevels: (levels: HeadphoneLevels) => void;
  options: TakeOptions;
  onOptions: (options: TakeOptions) => void;
  hasLoop: boolean;
  hasScore: boolean;
  countIn: number;
  preRoll: number;
  busy: boolean;
}) {
  const t = useT();
  const db = (label: string, value: number, change: (v: number) => void, min = -40) => (
    <label className="wk-field ct-grow">
      <span>{t('cantoriumRecord.phones.level', { what: label, db: value })}</span>
      <input type="range" min={min} max={0} step={1} value={value} disabled={busy} onChange={(e) => change(Number(e.target.value))} />
    </label>
  );
  return (
    <details className="wk-box ct-phones" data-ct="headphones">
      <summary className="ct-phones-summary">{t('cantoriumRecord.phones.title')}</summary>
      <div className="ct-phones-body">
        <fieldset className="ct-fieldset" disabled={busy}>
          <legend className="wk-h3">{t('cantoriumRecord.phones.mix')}</legend>
          {hasScore && db(t('cantoriumRecord.phones.guide'), levels.guideDb, (v) => onLevels({ ...levels, guideDb: v }))}
          {hasScore && (
            <Switch on={levels.ownGuideDb !== null} onChange={(on) => onLevels({ ...levels, ownGuideDb: on ? -18 : null })} label={t('cantoriumRecord.phones.ownGuide')} note={t('cantoriumRecord.phones.ownGuideNote')} />
          )}
          {hasScore && levels.ownGuideDb !== null && db(t('cantoriumRecord.phones.ownGuideLevel'), levels.ownGuideDb, (v) => onLevels({ ...levels, ownGuideDb: v }))}
          {db(t('cantoriumRecord.phones.tracks'), levels.tracksDb, (v) => onLevels({ ...levels, tracksDb: v }))}
          {hasScore && <Switch on={levels.reference} onChange={(on) => onLevels({ ...levels, reference: on })} label={t('cantoriumRecord.phones.reference')} note={t('cantoriumRecord.phones.referenceNote')} />}
          {db(t('cantoriumRecord.phones.monitor'), options.monitorDb, (v) => onOptions({ ...options, monitorDb: v }))}
        </fieldset>
        <fieldset className="ct-fieldset" disabled={busy}>
          <legend className="wk-h3">{t('cantoriumRecord.phones.take')}</legend>
          <p className="wk-note">{t('cantoriumRecord.phones.countIn', { count: countIn, s: preRoll })}</p>
          <Switch
            on={options.punch && hasLoop} disabled={!hasLoop} onChange={(on) => onOptions({ ...options, punch: on, cycle: on ? false : options.cycle })}
            label={t('cantoriumRecord.phones.punch')} note={hasLoop ? t('cantoriumRecord.phones.punchNote') : t('cantoriumRecord.phones.needsLoop')} attrs={{ 'data-ct': 'punch' }}
          />
          <Switch
            on={options.cycle && hasLoop} disabled={!hasLoop} onChange={(on) => onOptions({ ...options, cycle: on, punch: on ? false : options.punch })}
            label={t('cantoriumRecord.phones.cycle')} note={hasLoop ? t('cantoriumRecord.phones.cycleNote') : t('cantoriumRecord.phones.needsLoop')} attrs={{ 'data-ct': 'cycle' }}
          />
          {options.cycle && hasLoop && (
            <label className="wk-field ct-narrow">
              <span>{t('cantoriumRecord.phones.passes')}</span>
              <select value={options.passes} onChange={(e) => onOptions({ ...options, passes: Number(e.target.value) })}>
                {PASS_CHOICES.map((n) => <option key={n} value={n}>{n === 0 ? t('cantoriumRecord.phones.untilStopped') : t('cantoriumRecord.phones.passesN', { count: n })}</option>)}
              </select>
            </label>
          )}
          <label className="wk-field ct-narrow">
            <span>{t('cantoriumRecord.phones.autoStop')}</span>
            <select value={options.silenceS} onChange={(e) => onOptions({ ...options, silenceS: Number(e.target.value) })}>
              {SILENCE_CHOICES.map((n) => <option key={n} value={n}>{n === 0 ? t('cantoriumRecord.phones.autoStopOff') : t('cantoriumRecord.phones.autoStopS', { s: n })}</option>)}
            </select>
          </label>
        </fieldset>
      </div>
    </details>
  );
}
