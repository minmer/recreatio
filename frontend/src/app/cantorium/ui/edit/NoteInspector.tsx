/**
 * 2026-12-25 — THE SELECTED NOTES IN NUMBERS (documentation/CANTORIUM.md "Editor"): every field of their `NoteEdit` as a number —
 * pitch, drift, vibrato depth and rate, transition depth, length and retune time, onset and end, level, formant — and the renderer
 * tier per note (automatic, A, B, C). With several notes a field shows the first note's value and writes all of them. Below, the
 * take's regions (breath, sibilance, level, formant over a stretch of time) with their values. View.
 */

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Segment } from '../../../ui/Segment';
import type { NoteEditPatch } from '../../dsp/editList';
import type { NoteEdit, RegionEdit, Tier } from '../../dsp/types';
import type { NoteBox } from './rollModel';
import { valueText, type Unit } from './words';

type Field = 'centerOffsetCents' | 'driftScale' | 'vibratoDepthScale' | 'vibratoRateScale' | 'onsetShiftMs' | 'endShiftMs' | 'gainDb' | 'formantSemitones';

const FIELDS: readonly { readonly field: Field; readonly unit: Unit; readonly min: number; readonly max: number; readonly step: number; readonly neutral: number }[] = [
  { field: 'centerOffsetCents', unit: 'cents', min: -1200, max: 1200, step: 1, neutral: 0 },
  { field: 'driftScale', unit: 'scale', min: 0, max: 2, step: 0.05, neutral: 1 },
  { field: 'vibratoDepthScale', unit: 'scale', min: 0, max: 2, step: 0.05, neutral: 1 },
  { field: 'vibratoRateScale', unit: 'scale', min: 0.5, max: 1.5, step: 0.05, neutral: 1 },
  { field: 'onsetShiftMs', unit: 'ms', min: -400, max: 400, step: 1, neutral: 0 },
  { field: 'endShiftMs', unit: 'ms', min: -400, max: 400, step: 1, neutral: 0 },
  { field: 'gainDb', unit: 'db', min: -24, max: 12, step: 0.5, neutral: 0 },
  { field: 'formantSemitones', unit: 'st', min: -6, max: 6, step: 0.1, neutral: 0 }
];

type TrField = 'depthScale' | 'timeScale' | 'retuneMs';
const TRANSITION: readonly { readonly field: TrField; readonly unit: Unit; readonly min: number; readonly max: number; readonly step: number; readonly neutral: number | null }[] = [
  { field: 'depthScale', unit: 'scale', min: 0, max: 2, step: 0.05, neutral: 1 },
  { field: 'timeScale', unit: 'scale', min: 0, max: 2, step: 0.05, neutral: 1 },
  { field: 'retuneMs', unit: 'ms', min: 0, max: 300, step: 5, neutral: null }
];

type RegionField = 'gainDb' | 'sibilanceDb' | 'breathDb' | 'formantSemitones';
const REGION_FIELDS: readonly RegionField[] = ['breathDb', 'sibilanceDb', 'gainDb', 'formantSemitones'];

interface InspectorProps {
  readonly notes: readonly NoteBox[];
  readonly edits: Readonly<Record<string, NoteEdit>>;
  readonly regions: readonly RegionEdit[];
  readonly editable: boolean;
  readonly onPatch: (patch: NoteEditPatch, gesture: string) => void;
  readonly onClear: () => void;
  readonly onRegion: (r: RegionEdit) => void;
  readonly onRemoveRegion: (id: string) => void;
  readonly onSeek: (t: number) => void;
  /** Session offset of the take (regions are take seconds). */
  readonly at: number;
}

export function NoteInspector(p: InspectorProps) {
  const t = useT();
  const first = p.notes[0];
  const e = first === undefined ? undefined : p.edits[first.id];
  const tierNow: 'auto' | Tier = e?.tier ?? 'auto';
  return (
    <div className="ct-ed-inspect">
      {first === undefined ? (
        <p className="wk-note">{t('cantoriumEdit.note.none')}</p>
      ) : (
        <>
          <p className="ct-ed-inspect-head">
            {p.notes.length === 1
              ? t('cantoriumEdit.note.one', { syllable: first.syllable ?? '', id: first.id })
              : t('cantoriumEdit.note.many', { count: p.notes.length })}
          </p>
          <div className="ct-ed-fields">
            {FIELDS.map((f) => {
              const v = (e?.[f.field] as number | undefined) ?? f.neutral;
              return (
                <label key={f.field} className="ct-ed-num" data-field={f.field}>
                  <span>{t(`cantoriumEdit.field.${f.field}`)}</span>
                  <input
                    type="number" className="ct-ed-num-in" min={f.min} max={f.max} step={f.step} value={Number(v.toFixed(2))} disabled={!p.editable}
                    onChange={(ev) => {
                      const n = Number(ev.target.value);
                      if (!Number.isFinite(n)) return;
                      const c = Math.min(f.max, Math.max(f.min, n));
                      p.onPatch({ [f.field]: c === f.neutral ? null : c } as NoteEditPatch, `field:${f.field}:${first.key}`);
                    }}
                  />
                  <span className="ct-ed-num-unit">{t(`cantoriumEdit.unitName.${f.unit}`)}</span>
                </label>
              );
            })}
            {TRANSITION.map((f) => {
              const v = e?.transition?.[f.field] ?? f.neutral ?? 0;
              return (
                <label key={f.field} className="ct-ed-num" data-field={`transition.${f.field}`}>
                  <span>{t(`cantoriumEdit.field.transition.${f.field}`)}</span>
                  <input
                    type="number" className="ct-ed-num-in" min={f.min} max={f.max} step={f.step} value={Number(v.toFixed(2))} disabled={!p.editable}
                    onChange={(ev) => {
                      const n = Number(ev.target.value);
                      if (!Number.isFinite(n)) return;
                      const c = Math.min(f.max, Math.max(f.min, n));
                      const next: Record<string, number> = { ...(e?.transition ?? {}) };
                      if (f.neutral !== null && c === f.neutral) delete next[f.field]; else next[f.field] = c;
                      p.onPatch({ transition: Object.keys(next).length === 0 ? null : next }, `field:transition.${f.field}:${first.key}`);
                    }}
                  />
                  <span className="ct-ed-num-unit">{t(`cantoriumEdit.unitName.${f.unit}`)}</span>
                </label>
              );
            })}
          </div>
          <div className="ct-ed-tier">
            <span>{t('cantoriumEdit.note.tier')}</span>
            <Segment<'auto' | Tier>
              now={tierNow}
              busy={!p.editable}
              options={[
                { value: 'auto', label: t('cantoriumEdit.note.tierAuto') },
                { value: 'A', label: t('cantoriumEdit.tier.A') },
                { value: 'B', label: t('cantoriumEdit.tier.B') },
                { value: 'C', label: t('cantoriumEdit.tier.C') }
              ]}
              onPick={(v) => p.onPatch({ tier: v === 'auto' ? null : v }, `tier:${first.key}:${v}`)}
            />
          </div>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={!p.editable} onClick={p.onClear}>
              <Icon name="undo" />{t('cantoriumEdit.note.clear')}
            </button>
          </div>
        </>
      )}
      <h3 className="ct-ed-sub">{t('cantoriumEdit.region.title')}</h3>
      {p.regions.length === 0 ? (
        <p className="wk-note">{t('cantoriumEdit.region.none')}</p>
      ) : (
        <ul className="ct-ed-regions">
          {p.regions.map((r) => (
            <li key={r.id} className="ct-ed-region" data-region={r.id}>
              <button type="button" className="wk-link-btn" onClick={() => p.onSeek(p.at + r.from)}>
                {t('cantoriumEdit.region.span', { from: valueText(t, 's', p.at + r.from), to: valueText(t, 's', p.at + r.to) })}
              </button>
              {REGION_FIELDS.map((f) => r[f] === undefined ? null : (
                <label key={f} className="ct-ed-num">
                  <span>{t(`cantoriumEdit.region.${f}`)}</span>
                  <input
                    type="number" className="ct-ed-num-in" step={f === 'formantSemitones' ? 0.1 : 0.5} min={f === 'formantSemitones' ? -6 : -36} max={f === 'formantSemitones' ? 6 : 12}
                    value={r[f]} disabled={!p.editable}
                    onChange={(ev) => { const n = Number(ev.target.value); if (Number.isFinite(n)) p.onRegion({ ...r, [f]: n }); }}
                  />
                </label>
              ))}
              <button type="button" className="wk-icon-btn" disabled={!p.editable} onClick={() => p.onRemoveRegion(r.id)}>
                <Icon name="trash" label={t('cantoriumEdit.region.remove')} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
