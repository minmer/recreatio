/**
 * 2026-12-13 — DER INHALT EINER AUFGABE (oder des Ergebnisses), der Reihe nach (DESIGN.md §2 "Content items"): Text (Erklärung,
 * Rückmeldung nach der vorigen Frage — immer, bei richtig, bei falsch —, Schluss), Folien, eine Frage (mit Rolle und Befund), ein
 * Ablauf, ein Material. Jedes Stück mit ↑/↓/×; die alten Stufen (Formel, Zwischenwerte, Endwert) stehen darunter wie bisher.
 */

import { useT } from '../../../core/i18n';
import type { ContentItem, QuestionRole, TextRole, Workspace } from '../../workspace/workspace';
import { moveItem, newItem, questionDataFor, replaceIn } from './editModel';
import { DocPick, PictureField, QuestionField, RefList, RowTools, useEdit, useSharedMaterials } from './pickers';

const TEXT_ROLES: readonly TextRole[] = ['explain', 'feedback', 'conclusion'];
const QUESTION_ROLES: readonly QuestionRole[] = ['question', 'formula', 'step', 'final'];
const KINDS: readonly ContentItem['kind'][] = ['text', 'slide', 'question', 'flow', 'resource'];

export function ContentItems({ ws, items, task, onChange }: {
  ws: Workspace; items: readonly ContentItem[];
  /** Die Aufgabe (ihre Befunde stehen zur Wahl); `null`: das Ergebnis. */
  task: string | null;
  onChange: (items: ContentItem[]) => void;
}) {
  const t = useT();
  const shared = useSharedMaterials(ws.id);
  const { owner, makeQuestion } = useEdit();
  const put = (i: number, c: ContentItem) => onChange(replaceIn(items, i, c));
  const own = task === null ? [] : ws.findings.filter((f) => f.task === task);
  const newQuestionAt = (i: number) => {
    const c = items[i];
    if (c?.kind !== 'question') return;
    const f = own.find((x) => x.id === c.finding);
    const prompt = c.label || f?.name || (task === null ? ws.deliverable?.title : ws.phases.flatMap((p) => p.tasks).find((k) => k.id === task)?.title) || ws.name;
    void makeQuestion(questionDataFor(ws, owner ?? '', { type: f?.type ?? 'text', task: task ?? '', name: prompt, ...(f?.unit === undefined ? {} : { unit: f.unit }) }, prompt))
      .then((id) => { if (id !== null) put(i, { ...c, question: id }); });
  };
  return (
    <fieldset className="wse-content" data-wse-content={items.length}>
      <legend>{t('cogitaWorkspaceEditor.content.heading')}</legend>
      {items.length === 0 && <small className="cg-muted">{t('cogitaWorkspaceEditor.content.empty')}</small>}
      <ol className="wse-items">
        {items.map((c, i) => (
          <li key={c.key} className={`wse-item is-${c.kind}`} data-wse-item={c.kind}>
            <div className="wse-item-head">
              <span className="cg-kind-tag">{t(`cogitaWorkspaceEditor.content.kind.${c.kind}`)}</span>
              <RowTools i={i} count={items.length} onMove={(by) => onChange(moveItem(items, i, by))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
            </div>
            {c.kind === 'text' && (
              <>
                <textarea rows={3} value={c.text} aria-label={t('cogitaWorkspaceEditor.content.kind.text')} onChange={(e) => put(i, { ...c, text: e.target.value })} />
                <div className="ws-edit-row">
                  <label className="wk-field"><span>{t('cogitaWorkspaceEditor.content.role')}</span>
                    <select value={c.role} onChange={(e) => { const role = e.target.value as TextRole; const { when: _w, ...rest } = c; put(i, role === 'feedback' ? { ...c, role } : { ...rest, role }); }}>
                      {TEXT_ROLES.map((r) => <option key={r} value={r}>{t(`cogitaWorkspaceEditor.content.textRole.${r}`)}</option>)}
                    </select>
                  </label>
                  {c.role === 'feedback' && (
                    <label className="wk-field"><span>{t('cogitaWorkspaceEditor.content.when')}</span>
                      <select value={c.when ?? ''} onChange={(e) => { const { when: _w, ...rest } = c; put(i, e.target.value === 'right' || e.target.value === 'wrong' ? { ...rest, when: e.target.value } : rest); }}>
                        <option value="">{t('cogitaWorkspaceEditor.content.whenAlways')}</option>
                        <option value="right">{t('cogitaWorkspaceEditor.content.whenRight')}</option>
                        <option value="wrong">{t('cogitaWorkspaceEditor.content.whenWrong')}</option>
                      </select>
                    </label>
                  )}
                </div>
                {c.role === 'feedback' && !items.slice(0, i).some((x) => x.kind === 'question') && <small className="wse-bad">{t('cogitaWorkspaceEditor.content.feedbackFirst')}</small>}
                <PictureField label={t('cogitaWorkspaceEditor.lab.image.item')} value={c.image} onChange={(image) => { const { image: _i, ...rest } = c; put(i, image === undefined ? rest : { ...rest, image }); }} />
              </>
            )}
            {c.kind === 'slide' && <RefList label={t('cogitaWorkspaceEditor.content.slides')} kinds={['slide']} values={c.slides} onChange={(slides) => put(i, { ...c, slides })} />}
            {c.kind === 'flow' && <DocPick kind="flow" label={t('cogitaWorkspaceEditor.content.kind.flow')} value={c.flow === '' ? undefined : c.flow} onChange={(flow) => put(i, { ...c, flow: flow ?? '' })} />}
            {c.kind === 'resource' && (
              <label className="wk-field"><span>{t('cogitaWorkspaceEditor.content.kind.resource')}</span>
                <select value={c.resource} onChange={(e) => put(i, { ...c, resource: e.target.value })}>
                  <option value="">{t('common.choose')}</option>
                  {c.resource !== '' && !ws.resources.some((r) => r.id === c.resource) && !shared.some((r) => r.id === c.resource) && <option value={c.resource}>{t('cogitaWorkspaceEditor.missingRef', { ref: c.resource })}</option>}
                  {ws.resources.filter((r) => r.shared === undefined).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  {shared.length > 0 && <optgroup label={t('cogitaWorkspaceEditor.lab.material.shared')}>{shared.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</optgroup>}
                </select>
              </label>
            )}
            {c.kind === 'question' && (
              <>
                <QuestionField label={t('cogitaWorkspaceEditor.content.kind.question')} value={c.question} onChange={(question) => put(i, { ...c, question })} {...(owner === null ? {} : { onNew: () => newQuestionAt(i) })} />
                <div className="ws-edit-row">
                  <label className="wk-field"><span>{t('cogitaWorksheet.edit.stepLabel')}</span><input value={c.label} onChange={(e) => put(i, { ...c, label: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('cogitaWorkspaceEditor.content.role')}</span>
                    <select value={c.role} onChange={(e) => put(i, { ...c, role: e.target.value as QuestionRole })}>
                      {QUESTION_ROLES.map((r) => <option key={r} value={r}>{t(`cogitaWorkspaceEditor.content.questionRole.${r}`)}</option>)}
                    </select>
                  </label>
                  {task !== null && (
                    <label className="wk-field"><span>{t('cogitaWorkspaceEditor.content.finding')}</span>
                      <select value={c.finding ?? ''} onChange={(e) => { const { finding: _f, ...rest } = c; put(i, e.target.value === '' ? rest : { ...rest, finding: e.target.value }); }}>
                        <option value="">{t('common.none')}</option>
                        {c.finding !== undefined && !own.some((f) => f.id === c.finding) && <option value={c.finding}>{t('cogitaWorkspaceEditor.missingRef', { ref: c.finding })}</option>}
                        {own.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="wk-actions wse-add">
        <span className="cg-muted">{t('cogitaWorkspaceEditor.content.add')}</span>
        {KINDS.filter((k) => k !== 'resource' || ws.resources.length > 0).map((k) => (
          <button key={k} type="button" className="wk-link-btn" onClick={() => onChange([...items, newItem(k, items)])} data-wse-add-item={k}>{t(`cogitaWorkspaceEditor.content.kind.${k}`)}</button>
        ))}
      </div>
    </fieldset>
  );
}
