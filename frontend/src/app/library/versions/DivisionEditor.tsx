/**
 * VERSIONS — DIVIDING THE WORDS: lines, verses, half verses, who says what, scenes. The words themselves are never changed here. Beside the drawing
 * of the words one sees at once how it will look. Verses of the Bible can be taken over from a version that has them; a person checks the edges.
 */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import { ROLES } from '../liturgy/schema';
import { LinesView } from '../liturgy/LiturgyText';
import { wordSpans } from '../words';
import { divisionLines, endAfter, markWords, plainUnits, proposeVerses, unitAt, type End } from './divide';
import { revOf } from './revision';
import type { Division, VUnit } from './types';
import { WordMarks, type Marks } from './WordMarks';

const ENDINGS: readonly End[] = ['line', 'mediant', 'flex', 'pause', 'verse', 'stanza', 'part'];
export interface VersesFrom { readonly name: string; readonly text: string; readonly units: readonly VUnit[] }

export function DivisionEditor({ text, start, id, verses, onSave, onClose }: {
  text: string; start: Division | undefined;
  /** The id of the division that is changed or made. */
  id: string;
  verses: readonly VersesFrom[];
  onSave: (d: Division) => Promise<void>; onClose: () => void;
}) {
  const t = useT();
  const [units, setUnits] = useState<readonly VUnit[]>(() => (start === undefined ? plainUnits(text) : start.units));
  const [past, setPast] = useState<readonly (readonly VUnit[])[]>([]), [title, setTitle] = useState(start?.title ?? ''), [marks, setMarks] = useState<Marks>(null), [unsure, setUnsure] = useState<readonly string[]>([]), [note, setNote] = useState('');
  const change = (next: readonly VUnit[]) => { setPast([...past.slice(-60), units]); setUnits(next); };
  const last = marks?.[1], at = last === undefined ? undefined : unitAt(text, units, last), first = marks === null ? undefined : unitAt(text, units, marks[0]);
  const span = last === undefined ? undefined : wordSpans(text)[last], ends = at === undefined || span === undefined ? undefined : /[\p{L}\p{N}]/u.test(text.slice(span[1], at.to)) ? undefined : at.end;
  const lines = useMemo(() => divisionLines(text, revOf(text), { id, on: revOf(text), units }), [text, units, id]);
  const set = (given: Parameters<typeof markWords>[4]) => { if (marks !== null) change(markWords(text, units, marks[0], marks[1], given)); };
  const take = (from: VersesFrom) => {
    const got = proposeVerses(text, from);
    if (got === null) { setNote(t('versions.divide.noVerses')); return; }
    change(got.units); setUnsure(got.unsure); setNote(got.unsure.length === 0 ? '' : t('versions.divide.unsure', { count: got.unsure.length }));
  };
  return (
    <section className="ver-divide" aria-label={t('versions.divide.title')}>
      <p className="ver-fact">{t('versions.divide.how')}</p>
      <WordMarks text={text} units={units} marks={marks} onMarks={setMarks} label={t('versions.words.mark')} unsure={unsure} />
      <div className="ver-tools" aria-label={t('versions.divide.tools')} role="group">
        <span className="ver-tools-h">{t('versions.divide.ends')}</span>
        {ENDINGS.map((e) => <button key={e} type="button" className="wk-btn wk-btn-quiet" disabled={marks === null} aria-pressed={ends === e} onClick={() => change(endAfter(text, units, marks![1], e))}>{t(`versions.divide.end.${e}`)}</button>)}
        <button type="button" className="wk-btn wk-btn-quiet" disabled={marks === null || ends === undefined} onClick={() => change(endAfter(text, units, marks![1], null))}>{t('versions.divide.end.none')}</button>
      </div>
      <div className="ver-tools" role="group" aria-label={t('versions.divide.marked')}>
        <label className="wk-field"><span>{t('versions.divide.role')}</span>
          <select disabled={marks === null} value={first?.role ?? ''} onChange={(e) => set({ role: (e.target.value || undefined) as VUnit['role'] })}>
            <option value="">{t('versions.divide.nobody')}</option>
            {ROLES.map((r) => <option key={r} value={r}>{t(`versions.divide.who.${r}`)}</option>)}
          </select>
        </label>
        <label className="wk-field"><span>{t('versions.divide.label')}</span><input type="text" disabled={marks === null} maxLength={80} value={first?.label ?? ''} onChange={(e) => set({ label: e.target.value || undefined })} /></label>
        <label className="wk-field wk-field-num"><span>{t('versions.divide.verse')}</span><input type="number" min={1} max={200} disabled={marks === null} value={first?.verse ?? ''} onChange={(e) => { const n = Math.floor(Number(e.target.value)); set({ verse: e.target.value === '' || n < 1 ? undefined : n }); }} /></label>
        <label className="pe-check"><input type="checkbox" disabled={marks === null} checked={first?.kind === 'response'} onChange={(e) => set({ kind: e.target.checked ? 'response' : undefined })} /><span>{t('versions.divide.refrain')}</span></label>
      </div>
      {verses.length > 0 && <div className="ver-tools">{verses.map((v, i) => <button key={i} type="button" className="wk-link-btn" onClick={() => take(v)}>{t('versions.divide.versesFrom', { name: v.name })}</button>)}</div>}
      {note !== '' && <p className="wk-note" role="status">{note}</p>}
      <details><summary>{t('versions.divide.preview')}</summary>{lines === null ? <p className="wk-warn">{t('versions.divide.broken')}</p> : <LinesView lines={lines} />}</details>
      <label className="wk-field"><span>{t('versions.divide.name')}</span><input type="text" maxLength={120} value={title} placeholder={t('versions.divide.nameHint')} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="wk-actions">
        <WorkButton className="wk-btn" label={t('common.save')} disabled={lines === null} run={async () => { await onSave({ id, ...(title.trim() === '' ? {} : { title: title.trim() }), on: revOf(text), units }); }} />
        <button type="button" className="wk-btn wk-btn-quiet" disabled={past.length === 0} onClick={() => { setUnits(past[past.length - 1]!); setPast(past.slice(0, -1)); }}>{t('versions.divide.undo')}</button>
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </section>
  );
}
