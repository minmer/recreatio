/**
 * 2026-12-13 — EINE AUFGABE IM EDITOR: die Felder des Arkusz wie bisher (Titel, Text, Türme, Gruppen, Formel, Zwischenwerte, Endwert,
 * Hinweise, Musterlösung, Selbstkontrolle, Zeilen im Druck) und die des Arbeitsraums (Kennung, "needs", "uses", "methods", Inhalt der
 * Reihe nach, "complete", "weight"); darunter, was sie sperrt, solange nichts erledigt ist, und ihre Probleme.
 */

import { useEffect, useRef } from 'react';
import { useT } from '../../../core/i18n';
import { mergeLinks } from '../../layers/layers';
import type { Orientation, WsTask, Workspace } from '../../workspace/workspace';
import type { LockReason, WorkspaceProblem } from '../../workspace/workspaceGraph';
import { ContentItems } from './ContentItems';
import { CriteriaFields } from './CriteriaFields';
import { GroupsField, IdField, LinesField, NeedsField, PickMany, PictureField, ProblemList, QuestionField, RefList, reasonText, RowTools, useSharedMaterials } from './pickers';
import { moveItem } from './editModel';
import { TeachFields } from './TeachFields';

export function TaskFields({ ws, task, n, focus, reasons, problems, onChange, onRename, onNewStep, onRemove, onMove, count, i }: {
  ws: Workspace; task: WsTask; n: number; focus: boolean; reasons: readonly LockReason[]; problems: readonly WorkspaceProblem[];
  onChange: (patch: Partial<WsTask>) => void; onRename: (to: string) => void; onNewStep: () => void; onRemove: () => void;
  onMove: (by: -1 | 1) => void; count: number; i: number;
}) {
  const t = useT();
  const box = useRef<HTMLDetailsElement | null>(null);
  useEffect(() => { if (focus && box.current !== null) { box.current.open = true; box.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [focus]);
  const bad = problems.some((p) => p.level === 'must');
  const shared = useSharedMaterials(ws.id);
  /* L2 — die Orientierung: was wir wissen (leer: aus den Befunden, die die Aufgabe braucht), was wir herausfinden, warum. */
  const o: Orientation = task.orient ?? {};
  const setOrient = (patch: Partial<Orientation>) => {
    const next = { ...o, ...patch };
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => typeof v === 'string' && v.trim() !== '')) as Orientation;
    onChange({ orient: Object.keys(clean).length === 0 ? undefined : clean } as Partial<WsTask>);
  };
  return (
    <details ref={box} className={`ws-edit-task wse-task${bad ? ' is-bad' : ''}`} open={task.title === '' || focus} data-worksheet-edit-task={task.id}>
      <summary>
        {t('cogitaWorksheet.taskTitle', { n, title: task.title || t('cogitaWorksheet.taskN', { n }) })}
        {reasons.length > 0 && <small className="cg-muted"> · {t('cogitaWorkspaceEditor.task.locked')}</small>}
        {problems.length > 0 && <small className={bad ? 'wse-bad' : 'cg-muted'}> · {t('cogitaWorkspaceEditor.problems.count', { count: problems.length })}</small>}
      </summary>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('common.title')}</span><input value={task.title} onChange={(e) => onChange({ title: e.target.value })} /></label>
        <IdField ws={ws} kind="task" id={task.id} onRename={onRename} />
      </div>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.text')}</span><textarea rows={3} value={task.text} onChange={(e) => onChange({ text: e.target.value })} /></label>
      <fieldset className="wse-orient" data-wse-orient="">
        <legend>{t('cogitaWorkspaceEditor.lab.orient.heading')}</legend>
        <small className="cg-muted">{t('cogitaWorkspaceEditor.lab.orient.says')}</small>
        <label className="wk-field"><span>{t('cogitaWorkspace.lab.orient.known')}</span><textarea rows={2} value={o.known ?? ''} onChange={(e) => setOrient({ known: e.target.value })} /></label>
        <label className="wk-field"><span>{t('cogitaWorkspace.lab.orient.discover')}</span><textarea rows={2} value={o.discover ?? ''} onChange={(e) => setOrient({ discover: e.target.value })} /></label>
        <label className="wk-field"><span>{t('cogitaWorkspace.lab.orient.why')}</span><textarea rows={2} value={o.why ?? ''} onChange={(e) => setOrient({ why: e.target.value })} /></label>
      </fieldset>
      <PictureField label={t('cogitaWorkspaceEditor.lab.image.task')} value={task.image} caption={false} onChange={(image) => onChange({ image } as Partial<WsTask>)} />

      <NeedsField ws={ws} self={task.id} label={t('cogitaWorkspaceEditor.task.needs')} values={task.needs} onChange={(needs) => onChange({ needs })} />
      <PickMany label={t('cogitaWorkspaceEditor.task.uses')} at="uses" empty={t('cogitaWorkspaceEditor.task.noResources')}
        options={[...ws.resources.filter((r) => r.shared === undefined).map((r) => ({ id: r.id, label: r.name })), ...shared]} values={task.uses} onChange={(uses) => onChange({ uses })} />
      <PickMany label={t('cogitaWorkspaceEditor.task.methods')} at="methods" empty={t('cogitaWorkspaceEditor.task.noMethods')}
        options={ws.methods.map((m) => ({ id: m.id, label: m.name }))} values={task.methods} onChange={(methods) => onChange({ methods })} />
      {reasons.length > 0 && <p className="wse-locked" data-wse-locked={task.id}>{t('cogitaWorkspaceEditor.task.opensAfter', { list: reasons.map((r) => reasonText(t, ws, r)).join('; ') })}</p>}

      <ContentItems ws={ws} items={task.content} task={task.id} onChange={(content) => onChange({ content })} />

      <details className="wse-legacy" open={task.formula !== undefined || task.final !== undefined || task.steps.length > 0}>
        <summary>{t('cogitaWorkspaceEditor.task.stages')}</summary>
        <QuestionField label={t('cogitaWorksheet.run.formula')} value={task.formula ?? ''} onChange={(v) => onChange({ formula: v || undefined } as Partial<WsTask>)} />
        <fieldset className="ws-edit-steps">
          <legend>{t('cogitaWorksheet.edit.steps')}</legend>
          {task.steps.map((s, j) => (
            <div key={j} className="ws-edit-row">
              <input aria-label={t('cogitaWorksheet.edit.stepLabel')} placeholder={t('cogitaWorksheet.edit.stepLabel')} value={s.label} onChange={(e) => onChange({ steps: task.steps.map((x, q) => (q === j ? { ...x, label: e.target.value } : x)) })} />
              <QuestionField label={t('cogitaWorksheet.edit.questionRef')} value={s.question} onChange={(v) => onChange({ steps: task.steps.map((x, q) => (q === j ? { ...x, question: v } : x)) })} />
              <RowTools i={j} count={task.steps.length} onMove={(by) => onChange({ steps: moveItem(task.steps, j, by) })} onRemove={() => onChange({ steps: task.steps.filter((_, q) => q !== j) })} />
            </div>
          ))}
          <div className="wk-actions">
            <button type="button" className="wk-link-btn" onClick={() => onChange({ steps: [...task.steps, { label: '', question: '' }] })}>{t('cogitaWorksheet.edit.addStep')}</button>
            <button type="button" className="wk-link-btn" onClick={onNewStep} data-worksheet-new-question="">{t('cogitaWorksheet.edit.newQuestion')}</button>
          </div>
        </fieldset>
        <QuestionField label={t('cogitaWorksheet.run.final')} value={task.final ?? ''} onChange={(v) => onChange({ final: v || undefined } as Partial<WsTask>)} />
      </details>

      <div className="ws-edit-row">
        <RefList label={t('cogitaWorksheet.edit.towers')} values={task.links.towers} onChange={(towers) => onChange({ links: mergeLinks({ ...task.links, towers }) })} />
        <GroupsField label={t('cogitaWorksheet.edit.groups')} values={task.links.groups} onChange={(groups) => onChange({ links: mergeLinks({ ...task.links, groups }) })} />
      </div>
      <TeachFields ws={ws} task={task} onChange={(teach) => onChange({ teach } as Partial<WsTask>)} />
      <LinesField label={t('cogitaWorksheet.edit.hints')} values={task.hints} onChange={(hints) => onChange({ hints })} />
      <label className="wk-field"><span>{t('cogitaWorksheet.run.solution')}</span><textarea rows={4} value={task.solution ?? ''} onChange={(e) => onChange({ solution: e.target.value || undefined } as Partial<WsTask>)} /></label>
      <div className="ws-edit-row">
        <label className="ws-check"><input type="checkbox" checked={task.selfCheck} onChange={(e) => onChange({ selfCheck: e.target.checked })} /> {t('cogitaWorksheet.edit.selfCheck')}</label>
        <label className="ws-check"><input type="checkbox" checked={task.complete === 'correct'} onChange={(e) => onChange({ complete: e.target.checked ? 'correct' : 'answered' })} data-wse-complete="" /> {t('cogitaWorkspaceEditor.task.completeCorrect')}</label>
      </div>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorksheet.edit.space')}</span><input type="number" min={0} max={30} value={task.space} onChange={(e) => onChange({ space: Math.max(0, Math.min(30, Math.round(Number(e.target.value) || 0))) })} className="ws-narrow" /></label>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.task.weight')}</span><input type="number" min={0} step={0.5} value={task.weight} onChange={(e) => onChange({ weight: Math.max(0, Number(e.target.value) || 0) })} className="ws-narrow" data-wse-weight="" /></label>
      </div>
      <CriteriaFields ws={ws} owner={task.id} criteria={task.criteria} onChange={(criteria) => onChange({ criteria } as Partial<WsTask>)} />
      <ProblemList ws={ws} problems={problems} />
      <div className="wk-actions">
        <button type="button" className="wk-link-btn" disabled={i === 0} onClick={() => onMove(-1)}>↑ {t('cogitaWorkspaceEditor.up')}</button>
        <button type="button" className="wk-link-btn" disabled={i === count - 1} onClick={() => onMove(1)}>↓ {t('cogitaWorkspaceEditor.down')}</button>
        <button type="button" className="wk-link-btn wk-danger-link" onClick={onRemove}>{t('cogitaWorksheet.edit.removeTask')}</button>
      </div>
    </details>
  );
}
