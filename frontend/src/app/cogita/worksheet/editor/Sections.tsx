/**
 * 2026-12-13 — DIE TEILE DES ARBEITSRAUMS IM EDITOR (DESIGN.md §2): Allgemeines und Auftrag (Rolle, Ziel, Lage, Grenzen, Erfolg —
 * ohne Auftrag gilt die alte "story" als Lage), gemeinsame Daten wie bisher, Material (Text, Stelle der Bibliothek, Tabelle, Werte,
 * Medium, Grafik, Folien; "needs" = erst später offen), Methoden (Erklärung, Türme, Gruppen, Folien, Abläufe, Stellen der Bibliothek).
 * Was gezeigt wird, sagen die gesetzten Felder — die Art des Materials ist nur ein Hinweis für die Anzeige.
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import type { SharedValue } from '../../layers/layers';
import { RESOURCE_KINDS, type Brief, type Method, type PassageRef, type Resource, type ResourceKind, type Workspace } from '../../workspace/workspace';
import type { WorkspaceProblem } from '../../workspace/workspaceGraph';
import { moveItem, patchById, problemsAt, replaceIn, tableFrom, tableRowsText } from './editModel';
import { DocList, DocPick, GroupsField, IdField, LinesField, NeedsField, PassageField, PictureField, ProblemList, RefList, RowTools } from './pickers';

/* -- Allgemeines und Auftrag -------------------------------------------------------------------------------------------- */

export function GeneralFields({ ws, onChange }: { ws: Workspace; onChange: (patch: Partial<Workspace>) => void }) {
  const t = useT();
  const b: Brief = ws.brief ?? { constraints: [], success: [] };
  const setBrief = (patch: Partial<Brief>) => onChange({ brief: { ...b, ...patch } });
  const opt = (s: string) => (s === '' ? undefined : s);
  return (
    <div className="wse-section" data-wse-section="general">
      <label className="wk-field"><span>{t('common.name')}</span><input value={ws.name} onChange={(e) => onChange({ name: e.target.value })} data-worksheet-name="" /></label>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.subject')}</span><input value={ws.subject ?? ''} onChange={(e) => onChange({ subject: opt(e.target.value) } as Partial<Workspace>)} /></label>
      <fieldset className="wse-brief" data-wse-brief="">
        <legend>{t('cogitaWorkspaceEditor.brief.heading')}</legend>
        <small className="cg-muted">{t('cogitaWorkspaceEditor.brief.says')}</small>
        <div className="ws-edit-row">
          <label className="wk-field"><span>{t('cogitaWorkspaceEditor.brief.role')}</span><input value={b.role ?? ''} onChange={(e) => setBrief({ role: opt(e.target.value) })} /></label>
          <label className="wk-field"><span>{t('cogitaWorkspaceEditor.brief.objective')}</span><input value={b.objective ?? ''} onChange={(e) => setBrief({ objective: opt(e.target.value) })} /></label>
        </div>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.brief.context')}</span><textarea rows={3} value={b.context ?? ''} placeholder={ws.story ?? ''} onChange={(e) => setBrief({ context: opt(e.target.value) })} /></label>
        <LinesField label={t('cogitaWorkspaceEditor.brief.constraints')} values={b.constraints} onChange={(constraints) => setBrief({ constraints })} />
        <LinesField label={t('cogitaWorkspaceEditor.brief.success')} values={b.success} onChange={(success) => setBrief({ success })} />
        <PictureField label={t('cogitaWorkspaceEditor.lab.image.cover')} value={b.image} onChange={(image) => setBrief({ image })} />
      </fieldset>
      <label className="wk-field"><span>{t('cogitaWorksheet.edit.story')}</span><textarea rows={3} value={ws.story ?? ''} onChange={(e) => onChange({ story: opt(e.target.value) } as Partial<Workspace>)} /></label>
      <DataRows data={ws.data} legend={t('cogitaWorksheet.data.heading')} onChange={(data) => onChange({ data })} />
      <label className="ws-check"><input type="checkbox" checked={ws.compare === true} onChange={(e) => onChange({ compare: e.target.checked ? true : undefined } as Partial<Workspace>)} data-worksheet-compare="" />{t('cogitaWorkspaceEditor.compare')}</label>
      <small className="cg-muted">{t('cogitaWorkspaceEditor.compareSays')}</small>
    </div>
  );
}

/** Werte (Symbol, Name, Wert, Einheit) — die gemeinsamen Daten und die Werte eines Materials. */
export function DataRows({ data, legend, onChange }: { data: readonly SharedValue[]; legend: string; onChange: (data: SharedValue[]) => void }) {
  const t = useT();
  const put = (i: number, patch: Partial<SharedValue>) => onChange(replaceIn(data, i, { ...data[i]!, ...patch }));
  return (
    <fieldset className="ws-edit-data" data-worksheet-edit-data={data.length}>
      <legend>{legend}</legend>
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

/* -- Material ----------------------------------------------------------------------------------------------------------- */

export function ResourcesFields({ ws, problems, onChange, onRename, onRemove, onAdd }: {
  ws: Workspace; problems: readonly WorkspaceProblem[]; onChange: (resources: Resource[]) => void;
  onRename: (from: string, to: string) => void; onRemove: (id: string) => void; onAdd: () => void;
}) {
  const t = useT();
  return (
    <div className="wse-section" data-wse-section="resources">
      <p className="cg-muted">{t('cogitaWorkspaceEditor.resource.says')}</p>
      {ws.resources.map((r, i) => (
        <ResourceFields key={r.id} ws={ws} r={r} problems={problemsAt(problems, r.id)} i={i} count={ws.resources.length}
          onChange={(patch) => onChange(patchById(ws.resources, r.id, patch))} onMove={(by) => onChange(moveItem(ws.resources, i, by))}
          onRename={(to) => onRename(r.id, to)} onRemove={() => onRemove(r.id)} />
      ))}
      <button type="button" className="wk-btn wk-btn-line" onClick={onAdd} data-wse-add="resource">{t('cogitaWorkspaceEditor.resource.add')}</button>
    </div>
  );
}

function ResourceFields({ ws, r, problems, i, count, onChange, onMove, onRename, onRemove }: {
  ws: Workspace; r: Resource; problems: readonly WorkspaceProblem[]; i: number; count: number;
  onChange: (patch: Partial<Resource>) => void; onMove: (by: -1 | 1) => void; onRename: (to: string) => void; onRemove: () => void;
}) {
  const t = useT();
  const [columns, setColumns] = useState((r.table?.columns ?? []).join(', '));
  const [rows, setRows] = useState(tableRowsText(r.table?.rows ?? []));
  const commitTable = () => { const table = tableFrom(columns, rows); onChange(table === undefined ? { table: undefined } as Partial<Resource> : { table }); };
  const opt = (s: string) => (s.trim() === '' ? undefined : s);
  return (
    <details className="ws-edit-task wse-card" open={r.name === '' || problems.length > 0} data-wse-resource={r.id}>
      <summary>{r.name || r.id} <small className="cg-muted">· {t(`cogitaWorkspaceEditor.resource.kind.${r.kind}`)}{r.needs.length > 0 ? ` · ${t('cogitaWorkspaceEditor.resource.later')}` : ''}</small></summary>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('common.name')}</span><input value={r.name} onChange={(e) => onChange({ name: e.target.value })} /></label>
        <IdField ws={ws} kind="resource" id={r.id} onRename={onRename} />
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.resource.kindLabel')}</span>
          <select value={r.kind} onChange={(e) => onChange({ kind: e.target.value as ResourceKind })}>
            {RESOURCE_KINDS.map((k) => <option key={k} value={k}>{t(`cogitaWorkspaceEditor.resource.kind.${k}`)}</option>)}
          </select>
        </label>
      </div>
      <NeedsField ws={ws} self={null} label={t('cogitaWorkspaceEditor.resource.needs')} values={r.needs} onChange={(needs) => onChange({ needs })} />
      <label className="wk-field"><span>{t('cogitaWorkspaceEditor.resource.text')}</span><textarea rows={4} value={r.text ?? ''} onChange={(e) => onChange({ text: opt(e.target.value) } as Partial<Resource>)} /></label>
      <PassageField label={t('cogitaWorkspaceEditor.resource.passage')} value={r.passage} onChange={(passage: PassageRef | undefined) => onChange({ passage } as Partial<Resource>)} />
      <fieldset className="wse-table">
        <legend>{t('cogitaWorkspaceEditor.resource.table')}</legend>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.resource.columns')}</span><input value={columns} onChange={(e) => setColumns(e.target.value)} onBlur={commitTable} /></label>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.resource.rows')}</span><textarea rows={4} className="ws-json" value={rows} onChange={(e) => setRows(e.target.value)} onBlur={commitTable} /></label>
      </fieldset>
      <DataRows data={r.values} legend={t('cogitaWorkspaceEditor.resource.values')} onChange={(values) => onChange({ values })} />
      <div className="ws-edit-row">
        <DocPick kind="media" label={t('cogitaWorkspaceEditor.resource.media')} value={r.media} onChange={(media) => onChange({ media } as Partial<Resource>)} />
        <DocPick kind="graphic" label={t('cogitaWorkspaceEditor.resource.graphic')} value={r.graphic} onChange={(graphic) => onChange({ graphic } as Partial<Resource>)} />
      </div>
      <RefList label={t('cogitaWorkspaceEditor.content.slides')} kinds={['slide']} values={r.slides} onChange={(slides) => onChange({ slides })} />
      <ProblemList ws={ws} problems={problems} />
      <RowTools i={i} count={count} onMove={onMove} onRemove={onRemove} />
    </details>
  );
}

/* -- Methoden ----------------------------------------------------------------------------------------------------------- */

export function MethodsFields({ ws, problems, onChange, onRename, onRemove, onAdd }: {
  ws: Workspace; problems: readonly WorkspaceProblem[]; onChange: (methods: Method[]) => void;
  onRename: (from: string, to: string) => void; onRemove: (id: string) => void; onAdd: () => void;
}) {
  const t = useT();
  return (
    <div className="wse-section" data-wse-section="methods">
      <p className="cg-muted">{t('cogitaWorkspaceEditor.method.says')}</p>
      {ws.methods.map((m, i) => {
        const set = (patch: Partial<Method>) => onChange(patchById(ws.methods, m.id, patch));
        const here = problemsAt(problems, m.id);
        return (
          <details key={m.id} className="ws-edit-task wse-card" open={m.name === '' || here.length > 0} data-wse-method={m.id}>
            <summary>{m.name || m.id}</summary>
            <div className="ws-edit-row">
              <label className="wk-field"><span>{t('common.name')}</span><input value={m.name} onChange={(e) => set({ name: e.target.value })} /></label>
              <IdField ws={ws} kind="method" id={m.id} onRename={(to) => onRename(m.id, to)} />
            </div>
            <label className="wk-field"><span>{t('cogitaWorkspaceEditor.method.text')}</span><textarea rows={4} value={m.text ?? ''} onChange={(e) => set({ text: e.target.value.trim() === '' ? undefined : e.target.value } as Partial<Method>)} /></label>
            <div className="ws-edit-row">
              <RefList label={t('cogitaWorksheet.edit.towers')} values={m.towers} onChange={(towers) => set({ towers })} />
              <GroupsField label={t('cogitaWorksheet.edit.groups')} values={m.groups} onChange={(groups) => set({ groups })} />
            </div>
            <RefList label={t('cogitaWorkspaceEditor.content.slides')} kinds={['slide']} values={m.slides} onChange={(slides) => set({ slides })} />
            <DocList kind="flow" label={t('cogitaWorkspaceEditor.method.flows')} values={m.flows} onChange={(flows) => set({ flows })} />
            <label className="wk-field"><span>{t('cogitaWorkspaceEditor.lab.method.kind')}</span><input value={m.kind ?? ''} list="wse-method-kinds" onChange={(e) => set({ kind: e.target.value.trim() === '' ? undefined : e.target.value.trim() } as Partial<Method>)} data-wse-method-kind="" /></label>
            <datalist id="wse-method-kinds">{['technique', 'procedure', 'concept', 'tool', 'safety', 'reference', 'calculation'].map((k) => <option key={k} value={k} />)}</datalist>
            <fieldset className="wse-method-images" data-wse-method-images={m.images.length}>
              <legend>{t('cogitaWorkspaceEditor.lab.method.images')}</legend>
              {m.images.map((p, j) => (
                <div key={j} className="ws-edit-row">
                  <PictureField label={t('cogitaWorkspaceEditor.lab.method.imageN', { n: j + 1 })} value={p}
                    onChange={(next) => set({ images: next === undefined ? m.images.filter((_, q) => q !== j) : replaceIn(m.images, j, next) })} />
                  <RowTools i={j} count={m.images.length} onMove={(by) => set({ images: moveItem(m.images, j, by) })} onRemove={() => set({ images: m.images.filter((_, q) => q !== j) })} />
                </div>
              ))}
              <PictureField label={t('cogitaWorkspaceEditor.lab.method.addImage')} value={undefined} onChange={(p) => { if (p !== undefined) set({ images: [...m.images, p] }); }} />
            </fieldset>
            <fieldset className="wse-sources">
              <legend>{t('cogitaWorkspaceEditor.method.sources')}</legend>
              {m.sources.map((s, j) => (
                <div key={j} className="wse-row">
                  <PassageField label={t('cogitaWorkspaceEditor.method.sourceN', { n: j + 1 })} value={s}
                    onChange={(p) => set({ sources: p === undefined ? m.sources.filter((_, q) => q !== j) : replaceIn(m.sources, j, p) })} />
                  <RowTools i={j} count={m.sources.length} onMove={(by) => set({ sources: moveItem(m.sources, j, by) })} onRemove={() => set({ sources: m.sources.filter((_, q) => q !== j) })} />
                </div>
              ))}
              <SourceAdd onAdd={(p) => set({ sources: [...m.sources, p] })} />
            </fieldset>
            <ProblemList ws={ws} problems={here} />
            <RowTools i={i} count={ws.methods.length} onMove={(by) => onChange(moveItem(ws.methods, i, by))} onRemove={() => onRemove(m.id)} />
          </details>
        );
      })}
      <button type="button" className="wk-btn wk-btn-line" onClick={onAdd} data-wse-add="method">{t('cogitaWorkspaceEditor.method.add')}</button>
    </div>
  );
}

/** Eine neue Stelle: erst das Werk wählen, dann steht sie in der Liste. */
function SourceAdd({ onAdd }: { onAdd: (p: PassageRef) => void }) {
  const t = useT();
  return <PassageField label={t('cogitaWorkspaceEditor.method.sourceAdd')} value={undefined} onChange={(p) => { if (p !== undefined) onAdd(p); }} />;
}
