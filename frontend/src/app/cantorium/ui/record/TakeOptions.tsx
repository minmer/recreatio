/**
 * 2026-12-25 — THE TAKE'S OPTIONS (documentation/CANTORIUM.md "Recording engine", order §1.5/§1.6): how the take runs — punch (only
 * the loop region replaces what lies underneath, crossfaded), cycle (the loop region again and again, one lane per pass, optionally
 * a fixed number of passes), auto-stop after silence. Punch and cycle need a loop region (set in the transport bar). Count-in and
 * pre-roll are the session's settings. What the headphones play is chosen apart, always in view: `HeadphonePanel.tsx`.
 */

import { useT } from '../../../core/i18n';
import { Switch } from '../../../ui/Switch';
import { PASS_CHOICES, SILENCE_CHOICES } from './recordPlan';

export interface TakeOptions {
  readonly punch: boolean;
  readonly cycle: boolean;
  readonly passes: number;
  readonly silenceS: number;
}

export const DEFAULT_OPTIONS: TakeOptions = { punch: false, cycle: false, passes: 0, silenceS: 0 };

export function TakeOptionsPanel({ options, onOptions, hasLoop, countIn, preRoll, busy }: {
  options: TakeOptions;
  onOptions: (options: TakeOptions) => void;
  hasLoop: boolean;
  countIn: number;
  preRoll: number;
  busy: boolean;
}) {
  const t = useT();
  return (
    <details className="wk-box ct-phones" data-ct="take-options">
      <summary className="ct-phones-summary">{t('cantoriumRecord.phones.title')}</summary>
      <div className="ct-phones-body">
        <fieldset className="ct-fieldset" disabled={busy}>
          <p className="wk-note">{t('cantoriumRecord.phones.countIn', { count: countIn, s: preRoll })}</p>
          <Switch
            on={options.punch && hasLoop} disabled={!hasLoop} onChange={(on) => onOptions({ ...options, punch: on, cycle: on ? false : options.cycle })}
            label={t('cantoriumRecord.phones.punch')} note={hasLoop ? t('cantoriumRecord.phones.punchNote') : t('cantoriumRecord.phones.needsLoop')} attrs={{ 'data-ct': 'punch' }}
          />
          <Switch
            on={options.cycle && hasLoop} disabled={!hasLoop} onChange={(on) => onOptions({ ...options, cycle: on, punch: on ? false : options.punch })}
            label={t('cantoriumRecord.phones.cycle')} note={hasLoop ? t('cantoriumRecord.phones.cycleNote') : t('cantoriumRecord.phones.needsLoop')} attrs={{ 'data-ct': 'cycle' }}
          />
        </fieldset>
        <fieldset className="ct-fieldset" disabled={busy}>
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
