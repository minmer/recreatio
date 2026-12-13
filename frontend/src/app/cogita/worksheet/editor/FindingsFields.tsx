/**
 * 2026-12-13 — BEFUNDE UND ERGEBNIS IM EDITOR (DESIGN.md §2). Ein Befund: Name, Art (Zahl, Text, Wahl, Beleg, Schluss), die Aufgabe,
 * die ihn ergibt, die Frage, deren Antwort ihn einreicht („Neue Frage" legt eine gebundene Frage der passenden Form an), der Wert laut
 * Autor (sonst gilt die richtige Antwort der Frage), Einheit, was weiter gilt (der Schlüssel oder die eigene richtige Antwort), Notiz.
 * Das Ergebnis: Titel, Text, die Befunde, die es zusammenstellt (der Reihe nach), was vorher fertig sein muss, Inhalt wie eine Aufgabe,
 * ein eigener Text, die Musterlösung, Zeilen im Druck.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import {
  DELIVERABLE, FINDING_TYPES, findingValueJson, readFindingValue, tasksOf, type Deliverable, type Finding, type FindingType, type FindingValue, type Workspace
} from '../../workspace/workspace';
import type { WorkspaceProblem } from '../../workspace/workspaceGraph';
import { ContentItems } from './ContentItems';
import { moveItem, patchById, problemsAt, questionDataFor } from './editModel';
import { IdField, NeedsField, ProblemList, QuestionField, RowTools, useEdit } from './pickers';

/** Der Wert, wie man ihn tippt (eine Wahl: durch Kommas). */
const valueText = (v: FindingValue | undefined): string =>
  v === undefined ? '' : v.type === 'number' ? v.text : v.type === 'choice' ? v.choices.join(', ') : v.text;

/** Getippt → Wert in der Art des Befunds (ein Beleg behält Stelle, Zeilen und Material). */
function valueFrom(type: FindingType, s: string, unit: string | undefined, had: FindingValue | undefined): FindingValue | undefined {
  if (type === 'choice') return readFindingValue(type, s.split(',').map((x) => x.trim()).filter((x) => x !== ''));
  if (type === 'evidence' && had?.type === 'evidence') return readFindingValue(type, { ...(findingValueJson(had) as object), text: s }, unit);
  return readFindingValue(type, s, unit);
}

export function FindingsFields({ ws, problems, onChange, onRename, onRemove, onAdd }: {
  ws: Workspace; problems: readonly WorkspaceProblem[]; onChange: (findings: Finding[]) => void;
  onRename: (from: string, to: string) => void; onRemove: (id: string) => void; onAdd: () => void;
}) {
  const t = useT();
  return (
    <div className="wse-section" data-wse-section="findings">
      <p className="cg-muted">{t('cogitaWorkspaceEditor.finding.says')}</p>
      {ws.findings.map((f, i) => (
        <FindingFields key={f.id} ws={ws} f={f} problems={problemsAt(problems, f.id)} i={i} count={ws.findings.length}
          onChange={(patch) => onChange(patchById(ws.findings, f.id, patch))} onMove={(by) => onChange(moveItem(ws.findings, i, by))}
          onRename={(to) => onRename(f.id, to)} onRemove={() => onRemove(f.id)} />
      ))}
      <button type="button" className="wk-btn wk-btn-line" onClick={onAdd} disabled={tasksOf(ws).length === 0} data-wse-add="finding">{t('cogitaWorkspaceEditor.finding.add')}</button>
    </div>
  );
}

function FindingFields({ ws, f, problems, i, count, onChange, onMove, onRename, onRemove }: {
  ws: Workspace; f: Finding; problems: readonly WorkspaceProblem[]; i: number; count: number;
  onChange: (patch: Partial<Finding>) => void; onMove: (by: -1 | 1) => void; onRename: (to: string) => void; onRemove: () => void;
}) {
  const t = useT();
  const { owner, makeQuestion } = useEdit();
  const [value, setValue] = useState(valueText(f.value));
  const commitValue = (type = f.type, unit = f.unit) => {
    const v = value.trim() === '' ? undefined : valueFrom(type, value, unit, f.value);
    onChange({ value: v } as Partial<Finding>);
  };
  const newQuestion = () => {
    void makeQuestion(questionDataFor(ws, owner ?? '', f, f.name)).then((id) => { if (id !== null) onChange({ question: id }); });
  };
  const task = tasksOf(ws).find((k) => k.id === f.task);
  return (
    <details className="ws-edit-task wse-card" open={f.name === '' || problems.length > 0} data-wse-finding={f.id}>
      <summary>{f.name || f.id} <small className="cg-muted">· {t(`cogitaWorkspaceEditor.finding.type.${f.type}`)} · {task?.title || f.task || '—'}</small></summary>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('common.name')}</span><input value={f.name} onChange={(e) => onChange({ name: e.target.value })} /></label>
        <IdField ws={ws} kind="finding" id={f.id} onRename={onRename} />
      </div>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.finding.typeLabel')}</span>
          <select value={f.type} onChange={(e) => { const type = e.target.value as FindingType; onChange({ type, value: value.trim() === '' ? undefined : valueFrom(type, value, f.unit, undefined) } as Partial<Finding>); }} data-wse-finding-type="">
            {FINDING_TYPES.map((x) => <option key={x} value={x}>{t(`cogitaWorkspaceEditor.finding.type.${x}`)}</option>)}
          </select>
        </label>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.finding.task')}</span>
          <select value={f.task} onChange={(e) => onChange({ task: e.target.value })} data-wse-finding-task="">
            <option value="">{t('common.choose')}</option>
            {f.task !== '' && task === undefined && <option value={f.task}>{t('cogitaWorkspaceEditor.missingRef', { ref: f.task })}</option>}
            {tasksOf(ws).map((k) => <option key={k.id} value={k.id}>{k.title || k.id}</option>)}
          </select>
        </label>
      </div>
      <QuestionField label={t('cogitaWorkspaceEditor.finding.question')} value={f.question ?? ''} onChange={(q) => onChange({ question: q === '' ? undefined : q } as Partial<Finding>)}
        {...(owner === null ? {} : { onNew: newQuestion })} />
      {owner === null && <small className="cg-muted">{t('cogitaWorksheet.edit.saveFirst')}</small>}
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.finding.value')}</span>
          <input value={value} placeholder={t('cogitaWorkspaceEditor.finding.valueHint')} onChange={(e) => setValue(e.target.value)} onBlur={() => commitValue()} data-wse-finding-value="" />
        </label>
        {f.type === 'number' && (
          <label className="wk-field ws-narrow"><span>{t('cogitaWorksheet.edit.unit')}</span>
            <input value={f.unit ?? ''} onChange={(e) => onChange({ unit: e.target.value.trim() === '' ? undefined : e.target.value } as Partial<Finding>)} onBlur={(e) => commitValue(f.type, e.target.value.trim() === '' ? undefined : e.target.value.trim())} />
          </label>
        )}
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.finding.verify')}</span>
          <select value={f.verify} onChange={(e) => onChange({ verify: e.target.value === 'own' ? 'own' : 'key' })}>
            <option value="key">{t('cogitaWorkspaceEditor.finding.verifyKey')}</option>
            <option value="own">{t('cogitaWorkspaceEditor.finding.verifyOwn')}</option>
          </select>
        </label>
      </div>
      <label className="wk-field"><span>{t('cogitaWorkspaceEditor.finding.note')}</span><input value={f.note ?? ''} onChange={(e) => onChange({ note: e.target.value.trim() === '' ? undefined : e.target.value } as Partial<Finding>)} /></label>
      <ProblemList ws={ws} problems={problems} />
      <RowTools i={i} count={count} onMove={onMove} onRemove={onRemove} />
    </details>
  );
}

/* -- Ergebnis ----------------------------------------------------------------------------------------------------------- */

export function DeliverableFields({ ws, problems, onChange }: { ws: Workspace; problems: readonly WorkspaceProblem[]; onChange: (d: Deliverable | null) => void }) {
  const t = useT();
  const d = ws.deliverable;
  if (d === null) {
    return (
      <div className="wse-section" data-wse-section="deliverable">
        <p className="cg-muted">{t('cogitaWorkspaceEditor.deliverable.says')}</p>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => onChange({ title: t('cogitaWorkspaceEditor.deliverable.heading'), needs: [], findings: [], content: [], write: false, space: 10 })} data-wse-add="deliverable">
          {t('cogitaWorkspaceEditor.deliverable.add')}
        </button>
      </div>
    );
  }
  const set = (patch: Partial<Deliverable>) => onChange({ ...d, ...patch });
  const opt = (s: string) => (s.trim() === '' ? undefined : s);
  return (
    <div className="wse-section" data-wse-section="deliverable">
      <label className="wk-field"><span>{t('common.title')}</span><input value={d.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="wk-field"><span>{t('cogitaWorkspaceEditor.deliverable.text')}</span><textarea rows={3} value={d.text ?? ''} onChange={(e) => set({ text: opt(e.target.value) } as Partial<Deliverable>)} /></label>
      <fieldset className="wse-content">
        <legend>{t('cogitaWorkspaceEditor.deliverable.findings')}</legend>
        <ol className="wse-items">
          {d.findings.map((id, i) => {
            const f = ws.findings.find((x) => x.id === id);
            return (
              <li key={id} className={`wse-item${f === undefined ? ' is-missing' : ''}`}>
                <div className="wse-item-head">
                  <span>{f?.name ?? t('cogitaWorkspaceEditor.missingRef', { ref: id })}</span>
                  <RowTools i={i} count={d.findings.length} onMove={(by) => set({ findings: moveItem(d.findings, i, by) })} onRemove={() => set({ findings: d.findings.filter((x) => x !== id) })} />
                </div>
              </li>
            );
          })}
        </ol>
        <select value="" aria-label={t('cogitaWorkspaceEditor.deliverable.findings')} onChange={(e) => { if (e.target.value !== '') set({ findings: [...d.findings, e.target.value] }); }}>
          <option value="">{t('common.add')}</option>
          {ws.findings.filter((f) => !d.findings.includes(f.id)).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </fieldset>
      <NeedsField ws={ws} self={null} label={t('cogitaWorkspaceEditor.deliverable.needs')} values={d.needs} onChange={(needs) => set({ needs })} />
      {d.needs.length === 0 && d.findings.length > 0 && <small className="cg-muted">{t('cogitaWorkspaceEditor.deliverable.needsDefault')}</small>}
      <ContentItems ws={ws} items={d.content} task={null} onChange={(content) => set({ content })} />
      <label className="ws-check"><input type="checkbox" checked={d.write} onChange={(e) => set({ write: e.target.checked })} data-wse-write="" /> {t('cogitaWorkspaceEditor.deliverable.write')}</label>
      <label className="wk-field"><span>{t('cogitaWorkspaceEditor.deliverable.model')}</span><textarea rows={4} value={d.model ?? ''} onChange={(e) => set({ model: opt(e.target.value) } as Partial<Deliverable>)} /></label>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.space')}</span><input type="number" min={0} max={60} value={d.space} onChange={(e) => set({ space: Math.max(0, Math.min(60, Math.round(Number(e.target.value) || 0))) })} className="ws-narrow" /></label>
      <ProblemList ws={ws} problems={problemsAt(problems, DELIVERABLE)} />
      <button type="button" className="wk-link-btn wk-danger-link" onClick={() => onChange(null)} data-wse-remove="deliverable">{t('cogitaWorkspaceEditor.deliverable.remove')}</button>
    </div>
  );
}
