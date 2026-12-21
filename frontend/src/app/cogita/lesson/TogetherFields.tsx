/**
 * 2026-12-21 — DIE EINSTELLUNG „GEMEINSAM" einer Stunde (`together.ts`): die Zeit für eine Frage und ob es von selbst weitergeht. Dieselben
 * Felder, wo eine Stunde entsteht (neue Sitzung, „Prowadź tutaj", Planung) und während sie läuft (das Feld des Leiters). Dazu die Uhr,
 * die Klasse und Leinwand sehen (`VoteClock`, nach der Zeit des Dienstes).
 */

import { useT } from '../../core/i18n';
import { serverNow, useServerClock, useTick } from '../contest/clock';
import { NEW_TOGETHER, TOGETHER_LIMITS, type Together } from './together';

export function TogetherFields({ value, onChange }: { readonly value: Together; readonly onChange: (next: Together) => void }) {
  const t = useT();
  const number = (key: 'seconds' | 'slide' | 'answer', label: string) => (
    <label className="wk-field"><span>{label}</span>
      <input type="number" min={TOGETHER_LIMITS[key][0]} max={TOGETHER_LIMITS[key][1]} defaultValue={value[key]} key={value[key]} data-together={key}
        onBlur={(e) => { const n = Math.min(TOGETHER_LIMITS[key][1], Math.max(TOGETHER_LIMITS[key][0], Math.round(Number(e.target.value)) || value[key])); e.target.value = String(n); if (n !== value[key]) onChange({ ...value, [key]: n }); }} />
    </label>
  );
  return (
    <fieldset className="cg-together" data-together-fields="">
      <legend>{t('cogitaLesson.together.title')}</legend>
      <label className="wk-check"><input type="checkbox" checked={value.seconds > 0} onChange={(e) => onChange({ ...value, seconds: e.target.checked ? NEW_TOGETHER.seconds : 0 })} data-together-timer="" />
        <span>{t('cogitaLesson.together.timer')}</span></label>
      {value.seconds > 0 && number('seconds', t('cogitaLesson.together.seconds'))}
      <label className="wk-check"><input type="checkbox" checked={value.auto} onChange={(e) => onChange({ ...value, auto: e.target.checked })} data-together-auto="" />
        <span>{t('cogitaLesson.together.auto')}</span></label>
      {value.auto && (
        <>
          <label className="wk-field"><span>{t('cogitaLesson.together.slides')}</span>
            <select value={value.slide > 0 ? 'fixed' : 'reading'} onChange={(e) => onChange({ ...value, slide: e.target.value === 'fixed' ? 20 : 0 })} data-together-slides="">
              <option value="reading">{t('cogitaLesson.together.slidesReading')}</option>
              <option value="fixed">{t('cogitaLesson.together.slidesFixed')}</option>
            </select>
          </label>
          {value.slide > 0 && number('slide', t('cogitaLesson.together.slide'))}
          {number('answer', t('cogitaLesson.together.answer'))}
        </>
      )}
      <p className="cg-muted">{t('cogitaLesson.together.says')}</p>
    </fieldset>
  );
}

/** „Noch 23 s" mit einem Balken — bis zum Schluss der Abstimmung. */
export function VoteClock({ closesAt, seconds }: { readonly closesAt: number; readonly seconds: number }) {
  const t = useT();
  useServerClock();
  useTick(200);
  const left = Math.max(0, closesAt - serverNow());
  const shown = Math.min(seconds, Math.ceil(left / 1000));
  return (
    <div className={`cg-vote-clock${shown <= 5 ? ' is-short' : ''}`} role="timer" data-vote-clock={shown}>
      <span className="cg-vote-clock-bar" aria-hidden><i ref={(el) => { if (el !== null) el.style.width = `${Math.min(100, (left / (seconds * 1000)) * 100)}%`; }} /></span>
      <strong>{t('cogitaLesson.together.left', { seconds: shown })}</strong>
    </div>
  );
}
