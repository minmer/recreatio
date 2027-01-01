import { useT } from '../../core/i18n';
import { STATES, type RightsState } from './rights';

/** What will be written: nothing new, one of the states, or the record away again. */
export function DecidedSelect({ value, record, disabled, label, onChange }: { readonly value: RightsState | 'away' | ''; readonly record: boolean; readonly disabled: boolean; readonly label: string; readonly onChange: (v: RightsState | 'away' | '') => void }) {
  const t = useT();
  return (
    <select className="rt-select" value={value} disabled={disabled} aria-label={label} data-rights-will="" onChange={(e) => onChange(e.target.value as RightsState | 'away' | '')}>
      <option value="">{t(record ? 'rights.line.keep' : 'rights.line.leave')}</option>
      {STATES.map((s) => <option key={s} value={s}>{t(`rights.states.${s}.name`)}</option>)}
      {record && <option value="away">{t('rights.line.away')}</option>}
    </select>
  );
}
