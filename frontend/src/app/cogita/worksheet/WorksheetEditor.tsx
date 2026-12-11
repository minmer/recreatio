/**
 * 2026-12-11 — DER EDITOR EINES ARKUSZ (Nauka → Arkusze → Edytuj; nur Schreibende): Titel, Rahmengeschichte, gemeinsame Daten, Phasen
 * mit Zweck, Aufgaben mit ihren Fragen (Zwischenwerte, Endwert, Formel), Hinweisen, Musterlösung, Selbstkontrolle und Zeilen im Druck —
 * oder alles als JSON (dieselbe Gestalt wie im Kurs-JSON, `worksheetJson`). Die Antworten sind gewöhnliche Fragen mit
 * `scope: "worksheet"` und `owner` = dieser Arkusz (D15): „Nowe pytanie" legt eine Zahlfrage an und hängt sie als Schritt an; ihre
 * Antwort, Einheit, Toleranz und gültigen Ziffern stehen im Eintrag der Frage.
 */

import { useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import { ask } from '../../ui/dialogs';
import { DEFAULT_SPACE, mergeLinks, PURPOSES, readWorksheet, worksheetJson, type Phase, type Purpose, type SharedValue, type Worksheet, type WorksheetTask } from '../layers/layers';
import { authoredStamp } from '../layers/layerChecks';
import { useAsyncKeep, useBusy, useCtx } from '../ui';
import { promptOf } from './worksheetModel';
import './worksheet.css';

export interface WorksheetEditorProps {
  /** Der Arkusz (fehlt: ein neuer). */
  readonly worksheet: Worksheet | null;
  readonly onSaved: (id: string) => void;
  readonly onClose: () => void;
}

const list = (s: string): string[] => [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter((x) => x !== ''))];
const emptyTask = (id: string): WorksheetTask => ({ id, title: '', text: '', links: { towers: [], groups: [], slides: [] }, steps: [], hints: [], selfCheck: false, space: DEFAULT_SPACE });
const freshId = (prefix: string, taken: readonly string[]): string => { let n = taken.length + 1; while (taken.includes(`${prefix}${n}`)) n += 1; return `${prefix}${n}`; };

export function WorksheetEditor({ worksheet, onSaved, onClose }: WorksheetEditorProps) {
  const t = useT();
  const { lib } = useCtx();
  const [draft, setDraft] = useState<Worksheet>(() => worksheet ?? { id: '', name: t('cogitaWorksheet.edit.newName'), data: [], phases: [{ id: 'p1', name: t('cogitaWorksheet.edit.phaseN', { n: 1 }), purpose: 'core', tasks: [emptyTask('p1t1')] }] });
  const [asJson, setAsJson] = useState(false);
  const [json, setJson] = useState('');
  const { busy, failed, run, setFailed } = useBusy();
  const id = worksheet?.id ?? null;
  /* Die eigenen Fragen des Arkusz — zur Wahl in den Schritten. */
  const [own] = useAsyncKeep(() => (id === null ? Promise.resolve([]) : lib.contextCards(id)), [lib, lib.revision, id]);
  const choices = useMemo(() => (own ?? []).filter((c) => c.entity !== undefined).map((c) => {
    const ref = lib.entry(c.entity!)?.data._ref;
    return { value: typeof ref === 'string' && ref !== '' ? `@${ref}` : c.entity!, label: promptOf(c) };
  }), [own, lib]);
  const listId = `ws-q-${id ?? 'new'}`;

  const set = (patch: Partial<Worksheet>) => setDraft((d) => ({ ...d, ...patch }));
  const setPhase = (i: number, patch: Partial<Phase>) => setDraft((d) => ({ ...d, phases: d.phases.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const setTask = (i: number, k: number, patch: Partial<WorksheetTask>) => setPhase(i, { tasks: draft.phases[i]!.tasks.map((x, j) => (j === k ? { ...x, ...patch } : x)) });
  const allTaskIds = draft.phases.flatMap((p) => p.tasks.map((x) => x.id));

  const save = () => run(async () => {
    let next = draft;
    if (asJson) {
      let parsed: unknown;
      try { parsed = JSON.parse(json); } catch { throw new Error(t('cogitaWorksheet.edit.badJson')); }
      next = readWorksheet(id ?? 'new', parsed);
    }
    if (next.name.trim() === '') throw new Error(t('cogitaWorksheet.edit.needName'));
    /* D31 — „Zapisz" nach einer Durchsicht erneuert den Stand beim Verfassen (`layer.baseChanged` vergleicht damit). */
    const target = id ?? lib.newId();
    const data = worksheetJson(next);
    const made = await lib.saveDoc('worksheet', { ...data, _authored: authoredStamp(lib, 'worksheet', data, target) }, target);
    onSaved(made.id);
  });

  /* Eine neue Zahlfrage dieses Arkusz als nächster Schritt der Aufgabe (der Arkusz muss gespeichert sein: er ist ihr Besitzer). */
  const newQuestion = (i: number, k: number) => run(async () => {
    if (id === null) throw new Error(t('cogitaWorksheet.edit.saveFirst'));
    const task = draft.phases[i]!.tasks[k]!;
    const label = t('cogitaWorksheet.run.stepN', { n: task.steps.length + 1 });
    const made = await lib.saveEntity({
      kinds: ['question'],
      data: { form: 'number', prompt: `${task.title || draft.name}: ${label}`, answers: [], unit: '', tolerance: 0.02, relative: true, scope: 'worksheet', owner: id, ...(task.links.groups[0] === undefined ? {} : { group: task.links.groups[0] }) }
    });
    setTask(i, k, { steps: [...task.steps, { label, question: made.id }] });
  });

  const remove = () => {
    if (id === null) { onClose(); return; }
    void ask({ title: t('cogitaWorksheet.edit.removeAsk', { name: draft.name }), body: t('cogitaWorksheet.edit.removeSays'), confirm: t('common.delete'), danger: true })
      .then((yes) => { if (yes) void run(async () => { await lib.remove(id); onClose(); }); });
  };

  return (
    <div className="ws-editor" data-worksheet-editor={id ?? 'new'}>
      <datalist id={listId}>{choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</datalist>
      <div className="ws-editor-bar">
        <button type="button" className="wk-link-btn" onClick={onClose}>← {t('cogitaLayers.worksheet.title')}</button>
        <label className="ws-check"><input type="checkbox" checked={asJson} onChange={(e) => {
          if (e.target.checked) setJson(JSON.stringify(worksheetJson(draft), null, 2));
          else { try { setDraft(readWorksheet(id ?? 'new', JSON.parse(json))); setFailed(null); } catch { setFailed(t('cogitaWorksheet.edit.badJson')); return; } }
          setAsJson(e.target.checked);
        }} data-worksheet-json-toggle="" /> {t('cogitaWorksheet.edit.json')}</label>
      </div>
      {asJson ? (
        <label className="wk-field"><span>{t('cogitaWorksheet.edit.json')}</span>
          <textarea className="ws-json" rows={24} spellCheck={false} value={json} onChange={(e) => setJson(e.target.value)} data-worksheet-json="" />
        </label>
      ) : (
        <>
          <label className="wk-field"><span>{t('common.name')}</span><input value={draft.name} onChange={(e) => set({ name: e.target.value })} data-worksheet-name="" /></label>
          <label className="wk-field"><span>{t('cogitaWorksheet.edit.subject')}</span><input value={draft.subject ?? ''} onChange={(e) => set({ subject: e.target.value || undefined } as Partial<Worksheet>)} /></label>
          <label className="wk-field"><span>{t('cogitaWorksheet.edit.story')}</span><textarea rows={4} value={draft.story ?? ''} onChange={(e) => set({ story: e.target.value || undefined } as Partial<Worksheet>)} /></label>
          <DataRows data={draft.data} onChange={(data) => set({ data })} />
          {draft.phases.map((p, i) => (
            <fieldset key={p.id} className={`ws-edit-phase ws-purpose-${p.purpose}`} data-worksheet-edit-phase={p.id}>
              <legend>{t('cogitaWorksheet.edit.phaseN', { n: i + 1 })}</legend>
              <div className="ws-edit-row">
                <label className="wk-field"><span>{t('common.name')}</span><input value={p.name} onChange={(e) => setPhase(i, { name: e.target.value })} /></label>
                <label className="wk-field"><span>{t('cogitaWorksheet.edit.purpose')}</span>
                  <select value={p.purpose} onChange={(e) => setPhase(i, { purpose: e.target.value as Purpose })}>
                    {PURPOSES.map((x) => <option key={x} value={x}>{t(`cogitaWorksheet.purpose.${x}`)}</option>)}
                  </select>
                </label>
              </div>
              <label className="wk-field"><span>{t('cogitaWorksheet.edit.intro')}</span><textarea rows={2} value={p.intro ?? ''} onChange={(e) => setPhase(i, { intro: e.target.value || undefined } as Partial<Phase>)} /></label>
              {p.tasks.map((task, k) => (
                <TaskFields key={task.id} task={task} listId={listId} n={k + 1} onChange={(patch) => setTask(i, k, patch)}
                  onNewQuestion={() => void newQuestion(i, k)} busy={busy}
                  onRemove={() => setPhase(i, { tasks: p.tasks.filter((_, j) => j !== k) })} />
              ))}
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-line" onClick={() => setPhase(i, { tasks: [...p.tasks, emptyTask(freshId(`${p.id}t`, allTaskIds))] })} data-worksheet-add-task="">{t('cogitaWorksheet.edit.addTask')}</button>
                {i > 0 && <button type="button" className="wk-link-btn" onClick={() => setDraft((d) => { const ph = d.phases.slice(); [ph[i - 1], ph[i]] = [ph[i]!, ph[i - 1]!]; return { ...d, phases: ph }; })}>{t('cogitaWorksheet.edit.up')}</button>}
                <button type="button" className="wk-link-btn wk-danger-link" onClick={() => setDraft((d) => ({ ...d, phases: d.phases.filter((_, j) => j !== i) }))}>{t('cogitaWorksheet.edit.removePhase')}</button>
              </div>
            </fieldset>
          ))}
          <button type="button" className="wk-btn wk-btn-line" onClick={() => { const pid = freshId('p', draft.phases.map((p) => p.id)); setDraft((d) => ({ ...d, phases: [...d.phases, { id: pid, name: t('cogitaWorksheet.edit.phaseN', { n: d.phases.length + 1 }), purpose: 'core', tasks: [] }] })); }} data-worksheet-add-phase="">
            {t('cogitaWorksheet.edit.addPhase')}
          </button>
        </>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-worksheet-save="">{t('common.save')}</button>
        <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={remove}>{t('common.delete')}</button>
      </div>
    </div>
  );
}

function DataRows({ data, onChange }: { data: readonly SharedValue[]; onChange: (data: SharedValue[]) => void }) {
  const t = useT();
  const put = (i: number, patch: Partial<SharedValue>) => onChange(data.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  return (
    <fieldset className="ws-edit-data" data-worksheet-edit-data={data.length}>
      <legend>{t('cogitaWorksheet.data.heading')}</legend>
      {data.map((v, i) => (
        <div key={i} className="ws-edit-row">
          <input aria-label={t('cogitaWorksheet.edit.symbol')} placeholder={t('cogitaWorksheet.edit.symbol')} value={v.symbol} onChange={(e) => put(i, { symbol: e.target.value })} className="ws-narrow" />
          <input aria-label={t('common.name')} placeholder={t('common.name')} value={v.name} onChange={(e) => put(i, { name: e.target.value })} />
          <input aria-label={t('cogitaWorksheet.edit.value')} placeholder={t('cogitaWorksheet.edit.value')} value={String(v.value)} inputMode="decimal"
            onChange={(e) => { const s = e.target.value; const n = Number(s.replace(',', '.')); put(i, { value: s.trim() !== '' && Number.isFinite(n) ? n : s }); }} className="ws-narrow" />
          <input aria-label={t('cogitaWorksheet.edit.unit')} placeholder={t('cogitaWorksheet.edit.unit')} value={v.unit ?? ''} onChange={(e) => put(i, { unit: e.target.value || undefined } as Partial<SharedValue>)} className="ws-narrow" />
          <button type="button" className="wk-link-btn wk-danger-link" aria-label={t('common.remove')} onClick={() => onChange(data.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="wk-link-btn" onClick={() => onChange([...data, { symbol: '', name: '', value: '' }])} data-worksheet-add-value="">{t('cogitaWorksheet.edit.addValue')}</button>
    </fieldset>
  );
}

function TaskFields({ task, n, listId, onChange, onNewQuestion, onRemove, busy }: {
  task: WorksheetTask; n: number; listId: string; busy: boolean;
  onChange: (patch: Partial<WorksheetTask>) => void; onNewQuestion: () => void; onRemove: () => void;
}) {
  const t = useT();
  const setLinks = (key: 'towers' | 'groups', value: string) => onChange({ links: mergeLinks({ ...task.links, [key]: list(value) }) });
  return (
    <details className="ws-edit-task" open={task.title === ''} data-worksheet-edit-task={task.id}>
      <summary>{t('cogitaWorksheet.taskTitle', { n, title: task.title || t('cogitaWorksheet.taskN', { n }) })}</summary>
      <label className="wk-field"><span>{t('common.title')}</span><input value={task.title} onChange={(e) => onChange({ title: e.target.value })} /></label>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.text')}</span><textarea rows={3} value={task.text} onChange={(e) => onChange({ text: e.target.value })} /></label>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorksheet.edit.towers')}</span><input defaultValue={task.links.towers.join(', ')} onBlur={(e) => setLinks('towers', e.target.value)} /></label>
        <label className="wk-field"><span>{t('cogitaWorksheet.edit.groups')}</span><input defaultValue={task.links.groups.join(', ')} onBlur={(e) => setLinks('groups', e.target.value)} /></label>
      </div>
      <label className="wk-field"><span>{t('cogitaWorksheet.run.formula')}</span>
        <input list={listId} value={task.formula ?? ''} placeholder={t('cogitaWorksheet.edit.questionRef')} onChange={(e) => onChange({ formula: e.target.value.trim() || undefined } as Partial<WorksheetTask>)} />
      </label>
      <fieldset className="ws-edit-steps">
        <legend>{t('cogitaWorksheet.edit.steps')}</legend>
        {task.steps.map((s, j) => (
          <div key={j} className="ws-edit-row">
            <input aria-label={t('cogitaWorksheet.edit.stepLabel')} placeholder={t('cogitaWorksheet.edit.stepLabel')} value={s.label} onChange={(e) => onChange({ steps: task.steps.map((x, q) => (q === j ? { ...x, label: e.target.value } : x)) })} />
            <input aria-label={t('cogitaWorksheet.edit.questionRef')} list={listId} value={s.question} onChange={(e) => onChange({ steps: task.steps.map((x, q) => (q === j ? { ...x, question: e.target.value.trim() } : x)) })} />
            <button type="button" className="wk-link-btn wk-danger-link" aria-label={t('common.remove')} onClick={() => onChange({ steps: task.steps.filter((_, q) => q !== j) })}>×</button>
          </div>
        ))}
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => onChange({ steps: [...task.steps, { label: '', question: '' }] })}>{t('cogitaWorksheet.edit.addStep')}</button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={onNewQuestion} data-worksheet-new-question="">{t('cogitaWorksheet.edit.newQuestion')}</button>
        </div>
      </fieldset>
      <label className="wk-field"><span>{t('cogitaWorksheet.run.final')}</span>
        <input list={listId} value={task.final ?? ''} placeholder={t('cogitaWorksheet.edit.questionRef')} onChange={(e) => onChange({ final: e.target.value.trim() || undefined } as Partial<WorksheetTask>)} />
      </label>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.hints')}</span><textarea rows={2} value={task.hints.join('\n')} onChange={(e) => onChange({ hints: e.target.value.split('\n') })} onBlur={(e) => onChange({ hints: e.target.value.split('\n').map((h) => h.trim()).filter((h) => h !== '') })} /></label>
      <label className="wk-field"><span>{t('cogitaWorksheet.run.solution')}</span><textarea rows={4} value={task.solution ?? ''} onChange={(e) => onChange({ solution: e.target.value || undefined } as Partial<WorksheetTask>)} /></label>
      <div className="ws-edit-row">
        <label className="ws-check"><input type="checkbox" checked={task.selfCheck} onChange={(e) => onChange({ selfCheck: e.target.checked })} /> {t('cogitaWorksheet.edit.selfCheck')}</label>
        <label className="wk-field"><span>{t('cogitaWorksheet.edit.space')}</span><input type="number" min={0} max={30} value={task.space} onChange={(e) => onChange({ space: Math.max(0, Math.min(30, Math.round(Number(e.target.value) || 0))) })} className="ws-narrow" /></label>
      </div>
      <button type="button" className="wk-link-btn wk-danger-link" onClick={onRemove}>{t('cogitaWorksheet.edit.removeTask')}</button>
    </details>
  );
}
