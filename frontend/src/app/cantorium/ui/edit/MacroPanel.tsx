/**
 * 2026-12-25 — THE CORRECTION MACROS (documentation/CANTORIUM.md §3.4): four strengths 0–100 % (pitch center, drift, timing,
 * leveling) and the retune speed, written into every note at once by `dsp/macros.ts` `applyMacros` — one undo step. Beside each
 * slider how many notes it changes now (`macroEffects`). Only a macro whose slider was moved takes part (one left alone keeps the
 * notes' fields — accepted suggestions included); notes edited by hand stay unless asked. The sliders start at the singer's
 * preferred strengths when the track has a voice profile. Cheap note arithmetic on the analysis, no audio: on the page. View.
 */

import { useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Switch } from '../../../ui/Switch';
import { applyMacros, macroEffects, type Macros } from '../../dsp/macros';
import type { EditList, TakeAnalysis, TargetNote, Thresholds } from '../../dsp/types';
import { valueText } from './words';

type Name = 'center' | 'drift' | 'timing' | 'leveling';
const NAMES: readonly Name[] = ['center', 'drift', 'timing', 'leveling'];

interface MacroProps {
  readonly analysis: TakeAnalysis;
  readonly edits: EditList;
  readonly targets: readonly TargetNote[] | undefined;
  readonly thresholds: Thresholds | undefined;
  readonly start: Readonly<Record<Name, number>> | null;
  readonly editable: boolean;
  readonly onApply: (next: EditList) => void;
}

export function MacroPanel(p: MacroProps) {
  const t = useT();
  const [values, setValues] = useState<Record<Name, number>>(() => ({ center: 0, drift: 0, timing: 0, leveling: 0, ...(p.start ?? {}) }));
  const [touched, setTouched] = useState<ReadonlySet<Name>>(new Set());
  const [retune, setRetune] = useState<number | null>(null);
  const [byHand, setByHand] = useState(false);
  const macros = useMemo<Macros>(() => {
    const m: { -readonly [K in keyof Macros]: Macros[K] } = {};
    for (const n of NAMES) if (touched.has(n)) m[n] = values[n];
    if (retune !== null) m.retuneMs = retune;
    if (byHand) m.includeByHand = true;
    return m;
  }, [values, touched, retune, byHand]);
  const options = useMemo(() => ({ ...(p.thresholds === undefined ? {} : { thresholds: p.thresholds }), ...(p.targets === undefined ? {} : { targets: p.targets }) }), [p.thresholds, p.targets]);
  const effects = useMemo(() => macroEffects(p.analysis, p.edits, macros, options), [p.analysis, p.edits, macros, options]);
  const any = touched.size > 0 || retune !== null;
  return (
    <div className="ct-ed-macros">
      <p className="wk-note">{t('cantoriumEdit.macro.lede')}</p>
      {NAMES.map((n) => {
        const e = effects[n];
        return (
          <label key={n} className={`ct-ed-macro${touched.has(n) ? '' : ' is-untouched'}`} data-macro={n}>
            <span className="ct-ed-macro-head">
              <span>{t(`cantoriumWords.macro.${n}`)}</span>
              <output>{valueText(t, 'pct', values[n])}</output>
            </span>
            <input
              type="range" min={0} max={1} step={0.01} value={values[n]} disabled={!p.editable}
              aria-valuetext={valueText(t, 'pct', values[n])}
              onChange={(ev) => {
                const v = Number(ev.target.value);
                setValues((o) => ({ ...o, [n]: v }));
                setTouched((o) => new Set([...o, n]));
              }}
            />
            <span className="ct-ed-macro-effect">
              {touched.has(n) ? t('cantoriumWords.macro.effect', { count: e.notes }) : t('cantoriumEdit.macro.untouched')}
            </span>
          </label>
        );
      })}
      <label className={`ct-ed-macro${retune === null ? ' is-untouched' : ''}`} data-macro="retune">
        <span className="ct-ed-macro-head">
          <span>{t('cantoriumWords.macro.retune')}</span>
          <output>{retune === null ? t('cantoriumEdit.macro.retuneKeep') : t('cantoriumWords.macro.retuneMs', { ms: retune })}</output>
        </span>
        <input
          type="range" min={0} max={200} step={5} value={retune ?? 40} disabled={!p.editable}
          aria-valuetext={retune === null ? t('cantoriumEdit.macro.retuneKeep') : t('cantoriumWords.macro.retuneMs', { ms: retune })}
          onChange={(ev) => setRetune(Number(ev.target.value))}
        />
      </label>
      <Switch on={byHand} onChange={setByHand} label={t('cantoriumWords.macro.includeByHand')} disabled={!p.editable} />
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={!p.editable || !any} onClick={() => p.onApply(applyMacros(p.analysis, p.edits, macros, options))}>
          {t('cantoriumEdit.macro.apply')}
        </button>
        <button type="button" className="wk-btn wk-btn-line" disabled={!any} onClick={() => { setTouched(new Set()); setRetune(null); }}>
          {t('cantoriumEdit.macro.reset')}
        </button>
      </div>
    </div>
  );
}
