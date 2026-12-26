/**
 * 2026-12-26 — WHAT WAS CHANGED, NOTE BY NOTE (documentation/CANTORIUM.md "Editor", decision 49): every correction of the edited take
 * (`changes.ts`) with the measured value before and after, where it comes from and why; a tap goes there in the roll, A and B play
 * just that note before and after, and one correction alone can be taken back. View.
 */

import { useMemo } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { reasonText } from '../../dsp/suggest/words';
import type { EditList, Suggestion, TakeAnalysis } from '../../dsp/types';
import { changesOf, type Change, type ChangeLine } from './changes';
import { valueText } from './words';

interface ChangesProps {
  readonly analysis: TakeAnalysis;
  readonly edits: EditList;
  readonly suggestions: readonly Suggestion[];
  readonly accepted: readonly string[];
  readonly take: number;
  /** Bar and time of a take time, as text. */
  readonly whereOf: (takeSeconds: number) => string;
  readonly editable: boolean;
  readonly onGo: (c: Change) => void;
  readonly onListen: (c: Change, original: boolean) => void;
  readonly onBack: (c: Change) => void;
}

const fieldText = (t: T, field: string): string =>
  t(field === 'driftRange' ? 'cantoriumEdit.change.driftRange' : field.startsWith('region.') ? `cantoriumEdit.${field}` : `cantoriumEdit.field.${field}`);

function lineText(t: T, l: ChangeLine): string {
  const signed = l.unit !== 'scale' && l.field !== 'driftRange';
  const field = fieldText(t, l.field);
  if (l.before === null || l.after === null) return t('cantoriumEdit.change.by', { field, by: valueText(t, l.unit, l.by, signed) });
  return t('cantoriumEdit.change.fromTo', { field, before: valueText(t, l.unit, l.before, signed), after: valueText(t, l.unit, l.after, signed) });
}

export function ChangesPanel(p: ChangesProps) {
  const t = useT();
  const list = useMemo(() => changesOf(p.analysis, p.edits, p.suggestions, p.accepted), [p.analysis, p.edits, p.suggestions, p.accepted]);
  if (list.length === 0) return <p className="wk-note ct-ed-empty">{t('cantoriumEdit.change.none', { n: p.take })}</p>;
  const notes = list.filter((c) => c.note !== null).length;
  return (
    <div className="ct-ed-changes">
      <p className="ct-ed-sg-sum">{t('cantoriumEdit.change.summary', { count: notes, n: p.take, all: p.analysis.align.notes.length })}</p>
      <ul className="ct-ed-sg-list">
        {list.map((c) => {
          const whole = c.source === 'double' || c.source === 'track';
          const name = whole ? t(`cantoriumEdit.change.${c.source}`)
            : c.region !== null ? t('cantoriumEdit.change.region', { where: p.whereOf(c.from) })
              : c.syllable !== null && c.syllable !== '' ? t('cantoriumEdit.change.syllable', { syllable: c.syllable, where: p.whereOf(c.from) })
                : t('cantoriumEdit.change.note', { where: p.whereOf(c.from) });
          return (
            <li key={c.key} className="ct-ed-sg-item" data-change={c.key}>
              <button type="button" className="ct-ed-sg-text" onClick={() => p.onGo(c)} disabled={whole}>
                <strong>{name}</strong>
                {c.lines.map((l) => <span key={l.field} data-field={l.field}>{lineText(t, l)}</span>)}
                <span className="ct-ed-sg-meta">
                  {!whole && <span className="wk-tag">{t(`cantoriumEdit.change.source.${c.source}`)}</span>}
                  {c.source === 'hand' && c.suggestions.length > 0 && <span className="wk-tag">{t('cantoriumEdit.change.source.sugg')}</span>}
                  {c.suggestions.map((s) => <span key={s.id}>{reasonText(s.reason, t.lang)}</span>)}
                </span>
              </button>
              {!whole && (
                <span className="ct-ed-sg-act">
                  <button type="button" className="wk-btn wk-btn-line wk-btn-small" title={t('cantoriumEdit.change.hearA')} aria-label={t('cantoriumEdit.change.hearA')} onClick={() => p.onListen(c, true)}><Icon name="play" />{t('cantoriumEdit.change.a')}</button>
                  <button type="button" className="wk-btn wk-btn-line wk-btn-small" title={t('cantoriumEdit.change.hearB')} aria-label={t('cantoriumEdit.change.hearB')} onClick={() => p.onListen(c, false)}><Icon name="play" />{t('cantoriumEdit.change.b')}</button>
                  {p.editable && <button type="button" className="wk-icon-btn" onClick={() => p.onBack(c)}><Icon name="undo" label={t('cantoriumEdit.change.back')} /></button>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
