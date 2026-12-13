/**
 * 2026-12-11 — DER EDITOR EINES ARKUSZ (Nauka → Arkusze → Edytuj; nur Schreibende): Titel, Rahmengeschichte, gemeinsame Daten, Phasen
 * mit Zweck, Aufgaben mit ihren Fragen (Zwischenwerte, Endwert, Formel), Hinweisen, Musterlösung, Selbstkontrolle und Zeilen im Druck —
 * oder alles als JSON. Die Antworten sind gewöhnliche Fragen mit `scope: "worksheet"` und `owner` = dieser Arkusz (D15).
 *
 * 2026-12-13 — DER EDITOR EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §8 P2). Jeder Arkusz ist ein Arbeitsraum
 * (`readWorkspace`); dazu kommen in Reitern Auftrag, Material (mit "needs": erst später offen), Methoden (Türme, Folien, Abläufe,
 * Stellen der Bibliothek), Befunde (mit „Neue Frage" in der passenden Form), das Ergebnis, und je Aufgabe "needs", "uses", "methods",
 * ihr Inhalt der Reihe nach, "complete", "weight". Der Reiter „Graph" zeigt die Abhängigkeiten der Aufgaben in Stufen, was sie sperrt,
 * und die Prüfung (`validateWorkspace` + `planProblems` mit den Karten) — sie läuft bei jeder Änderung mit, auch im JSON.
 * Gespeichert wird `saveData` (= `workspaceJson` des neu gelesenen Entwurfs): ein alter Arkusz, an dem nichts geändert wurde, wird genau
 * so gespeichert, wie er war (`worksheetJson`). Umbenennen und Löschen nehmen jeden Verweis mit (`editor/editModel.ts`).
 */

import { useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import { ask } from '../../ui/dialogs';
import { PURPOSES, worksheetJson, type Purpose, type Worksheet } from '../layers/layers';
import { isBaseKind } from '../kinds';
import { isObject } from '../../core/jsonKit';
import { authoredStamp } from '../layers/layerChecks';
import { bareGroup } from '../episode/episodeModel';
import { useAsyncKeep, useBusy, useCtx } from '../ui';
import { DELIVERABLE, readWorkspace, tasksOf, workspaceJson, type Workspace, type WsPhase, type WsTask } from '../workspace/workspace';
import { materialProblems, taskAvailability, validateWorkspace, type WorkspaceProblem } from '../workspace/workspaceGraph';
import { labProblems, materialLookupFrom } from '../workspace/workspaceLab';
import { planProblems, planWorkspace } from '../workspace/workspacePlan';
import { teachProblems } from '../workspace/teach';
import { teachBaseOfLib } from '../workspace/teachLib';
import { cardLookup, promptOf } from './worksheetModel';
import {
  emptyFinding, emptyMethod, emptyResource, emptyTask, emptyWorkspace, forChecks, freshId, moveItem, patchTask, problemsAt, removeId, renameId, saveData, type IdKind
} from './editor/editModel';
import { EditCtx, type EditCtxValue } from './editor/pickers';
import { TaskFields } from './editor/TaskFields';
import { GeneralFields, MethodsFields, ResourcesFields } from './editor/Sections';
import { DeliverableFields, FindingsFields } from './editor/FindingsFields';
import { GraphView } from './editor/GraphView';
import { WorkspaceShell } from './run/WorkspaceShell';
import './worksheet.css';
import './editor/workspaceEditor.css';

export interface WorksheetEditorProps {
  /** Der Arkusz (fehlt: ein neuer). */
  readonly worksheet: Worksheet | null;
  readonly onSaved: (id: string) => void;
  readonly onClose: () => void;
}

/** Dieselbe Saat wie die Nauka (`useSheet.ts`). */
const SEED = 'learn';

/* 2026-12-13 (X7) — „Vorschau": der Entwurf, wie ein Lernender ihn sieht (Antworten nur hier, nichts gespeichert). */
const TABS = ['general', 'tasks', 'resources', 'methods', 'findings', 'deliverable', 'graph', 'preview'] as const;
type Tab = (typeof TABS)[number];

/** In welchem Reiter eine Stelle steht. */
function tabOf(ws: Workspace, id: string): Tab {
  if (id === DELIVERABLE) return 'deliverable';
  if (tasksOf(ws).some((k) => k.id === id)) return 'tasks';
  if (ws.findings.some((f) => f.id === id)) return 'findings';
  if (ws.resources.some((r) => r.id === id)) return 'resources';
  if (ws.methods.some((m) => m.id === id)) return 'methods';
  return 'graph';
}

const parseJson = (s: string): unknown => { try { return JSON.parse(s); } catch { return undefined; } };

export function WorksheetEditor({ worksheet, onSaved, onClose }: WorksheetEditorProps) {
  const t = useT();
  const { lib } = useCtx();
  const id = worksheet?.id ?? null;
  /* Das Gespeicherte selbst (mit den neuen Schlüsseln) — `worksheet` trägt nur die alten. */
  const [draft, setDraft] = useState<Workspace>(() => {
    if (worksheet === null) return emptyWorkspace(t('cogitaWorksheet.edit.newName'), t('cogitaWorksheet.edit.phaseN', { n: 1 }));
    const doc = lib.docs('worksheet').find((e) => e.id === worksheet.id);
    return readWorkspace(worksheet.id, doc?.data ?? worksheetJson(worksheet));
  });
  const [tab, setTab] = useState<Tab>('general');
  const [focus, setFocus] = useState<string | null>(null);
  const [asJson, setAsJson] = useState(false);
  const [json, setJson] = useState('');
  const { busy, failed, run, setFailed } = useBusy();

  /* Die Karten: die eigenen Fragen des Raums (zur Wahl) und die der Baza — für die Prüfung mit Karten und die Gruppen. */
  const [cards] = useAsyncKeep(async () => {
    const [bound, set] = await Promise.all([id === null ? Promise.resolve([]) : lib.contextCards(id, SEED), lib.cards(SEED)]);
    return { bound, base: set.cards, context: set.context };
  }, [lib, lib.revision, id]);
  const look = useMemo(() => (cards == null ? null : cardLookup(lib, cards.bound, cards.base)), [cards, lib]);
  const groups = useMemo(() => [...new Set([...(cards?.base ?? []), ...(cards?.context ?? [])].flatMap((c) => (c.group === undefined ? [] : [bareGroup(c.group)])))].sort(), [cards]);
  const choices = useMemo(() => (cards?.bound ?? []).filter((c) => c.entity !== undefined).map((c) => {
    const ref = lib.entry(c.entity!)?.data._ref;
    return { value: typeof ref === 'string' && ref !== '' ? `@${ref}` : c.entity!, label: promptOf(c) };
  }), [cards, lib]);
  const listId = `ws-q-${id ?? 'new'}`;

  /* Was geprüft wird: der Entwurf — im JSON das JSON, solange es sich lesen lässt. */
  const shown = useMemo(() => {
    if (!asJson) return draft;
    const parsed = parseJson(json);
    return parsed === undefined ? draft : readWorkspace(id ?? 'new', parsed);
  }, [asJson, json, draft, id]);
  /* 2026-12-13 (P7-1) — dazu die Regeln des Materials wie in den Prüfungen (`materialProblems`): im JSON an den Rohdaten. */
  const problems = useMemo((): WorkspaceProblem[] => {
    const checked = forChecks(shown);
    const parsed = asJson ? parseJson(json) : undefined;
    const raw = isObject(parsed) ? parsed : workspaceJson(shown);
    const notWork = (work: string): boolean => { const e = lib.entity(work); return e !== undefined && (e.kinds.includes('question') || !e.kinds.some(isBaseKind)); };
    /* 2026-12-13 (T9) — der Lernweg (nur Aufgaben mit "teach"): dieselben Regeln wie Import und Prüfung der Welt. */
    return [...validateWorkspace(checked), ...materialProblems(checked, raw, notWork), ...(look === null ? [] : planProblems(planWorkspace(checked, look))),
      ...teachProblems(checked, teachBaseOfLib(lib)),
      /* 2026-12-13 (L9) — Aussagen, gemeinsames Material, Bilder: dieselbe Umsetzung wie Import und Prüfung der Welt. */
      ...labProblems(checked, { formOf: (ref) => { const e = lib.entity(ref.startsWith('@') ? lib.byImportRef(ref.slice(1), 'entity')?.id ?? ref : ref); return e === undefined || !e.kinds.includes('question') ? null : (typeof e.data.form === 'string' ? e.data.form : 'text'); }, lookup: materialLookupFrom(() => lib.docs('worksheet')) })];
  }, [shown, look, asJson, json, lib, lib.revision]);
  const locks = useMemo(() => taskAvailability(draft, new Set()), [draft]);

  const set = (patch: Partial<Workspace>) => setDraft((d) => ({ ...d, ...patch }));
  const setPhase = (i: number, patch: Partial<WsPhase>) => setDraft((d) => ({ ...d, phases: d.phases.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const rename = (kind: IdKind) => (from: string, to: string) => setDraft((d) => renameId(d, kind, from, to));
  const remove = (kind: IdKind) => (rid: string) => setDraft((d) => removeId(d, kind, rid));
  const open = (at: string) => { const next = tabOf(draft, at); setTab(next); setFocus(next === 'tasks' ? at : null); };

  const makeQuestion: EditCtxValue['makeQuestion'] = async (data) => {
    if (id === null) { setFailed(t('cogitaWorksheet.edit.saveFirst')); return null; }
    setFailed(null);
    try { return (await lib.saveEntity({ kinds: ['question'], data })).id; } catch (e) { setFailed(e instanceof Error && e.message !== '' ? e.message : t('common.failed')); return null; }
  };
  const ctx: EditCtxValue = { look, listId, groups, owner: id, busy, makeQuestion };

  const save = () => run(async () => {
    let next = draft;
    if (asJson) {
      const parsed = parseJson(json);
      if (parsed === undefined) throw new Error(t('cogitaWorksheet.edit.badJson'));
      next = readWorkspace(id ?? 'new', parsed);
    }
    if (next.name.trim() === '') throw new Error(t('cogitaWorksheet.edit.needName'));
    /* D31 — „Zapisz" nach einer Durchsicht erneuert den Stand beim Verfassen (`layer.baseChanged` vergleicht damit). */
    const target = id ?? lib.newId();
    const data = saveData(next, target);
    const made = await lib.saveDoc('worksheet', { ...data, _authored: authoredStamp(lib, 'worksheet', data, target) }, target);
    onSaved(made.id);
  });

  /* Eine neue Zahlfrage dieses Arkusz als nächster Schritt der Aufgabe (der Arkusz muss gespeichert sein: er ist ihr Besitzer). */
  const newStep = (task: WsTask) => {
    const label = t('cogitaWorksheet.run.stepN', { n: task.steps.length + 1 });
    void makeQuestion({ form: 'number', prompt: `${task.title || draft.name}: ${label}`, answers: [], unit: '', tolerance: 0.02, relative: true, scope: 'worksheet', owner: id ?? '', ...(task.links.groups[0] === undefined ? {} : { group: task.links.groups[0] }) })
      .then((made) => { if (made !== null) setDraft((d) => patchTask(d, task.id, { steps: [...task.steps, { label, question: made }] })); });
  };

  const removeSheet = () => {
    if (id === null) { onClose(); return; }
    void ask({ title: t('cogitaWorksheet.edit.removeAsk', { name: draft.name }), body: t('cogitaWorksheet.edit.removeSays'), confirm: t('common.delete'), danger: true })
      .then((yes) => { if (yes) void run(async () => { await lib.remove(id); onClose(); }); });
  };

  const toggleJson = (on: boolean) => {
    if (on) setJson(JSON.stringify(saveData(draft, id ?? 'new'), null, 2));
    else {
      const parsed = parseJson(json);
      if (parsed === undefined) { setFailed(t('cogitaWorksheet.edit.badJson')); return; }
      setDraft(readWorkspace(id ?? 'new', parsed));
      setFailed(null);
    }
    setAsJson(on);
  };

  const countIn = (which: Tab) => problems.filter((p) => (which === 'graph' ? true : p.at !== '' && tabOf(shown, p.at) === which)).length;
  const must = problems.filter((p) => p.level === 'must').length;
  let n = 0;

  return (
    <EditCtx.Provider value={ctx}>
      <div className="ws-editor wse" data-worksheet-editor={id ?? 'new'} data-wse-problems-total={problems.length}>
        <datalist id={listId}>{choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</datalist>
        <div className="ws-editor-bar">
          <button type="button" className="wk-link-btn" onClick={onClose}>← {t('cogitaLayers.worksheet.title')}</button>
          <label className="ws-check"><input type="checkbox" checked={asJson} onChange={(e) => toggleJson(e.target.checked)} data-worksheet-json-toggle="" /> {t('cogitaWorksheet.edit.json')}</label>
        </div>
        {asJson ? (
          <>
            <label className="wk-field"><span>{t('cogitaWorksheet.edit.json')}</span>
              <textarea className="ws-json" rows={24} spellCheck={false} value={json} onChange={(e) => setJson(e.target.value)} data-worksheet-json="" />
            </label>
            {parseJson(json) === undefined && <p className="wse-bad">{t('cogitaWorksheet.edit.badJson')}</p>}
            <GraphView ws={shown} problems={problems} onOpen={() => toggleJson(false)} />
          </>
        ) : (
          <>
            <nav className="wse-tabs" role="tablist" aria-label={t('cogitaWorkspaceEditor.tabs.label')}>
              {TABS.map((x) => {
                const c = countIn(x);
                return (
                  <button key={x} type="button" role="tab" aria-selected={tab === x} className={`wse-tab${tab === x ? ' is-on' : ''}`} onClick={() => { setTab(x); setFocus(null); }} data-wse-tab={x}>
                    {t(`cogitaWorkspaceEditor.tabs.${x}`)}
                    {c > 0 && <span className={`wse-badge${x === 'graph' ? (must > 0 ? ' is-must' : '') : problems.some((p) => p.level === 'must' && p.at !== '' && tabOf(shown, p.at) === x) ? ' is-must' : ''}`}>{c}</span>}
                  </button>
                );
              })}
            </nav>
            {tab === 'general' && <GeneralFields ws={draft} onChange={set} />}
            {tab === 'tasks' && (
              <div className="wse-section" data-wse-section="tasks">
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
                    <label className="wk-field"><span>{t('cogitaWorksheet.edit.intro')}</span><textarea rows={2} value={p.intro ?? ''} onChange={(e) => setPhase(i, { intro: e.target.value || undefined } as Partial<WsPhase>)} /></label>
                    {p.tasks.map((task, k) => {
                      n += 1;
                      return (
                        <TaskFields key={task.id} ws={draft} task={task} n={n} i={k} count={p.tasks.length} focus={focus === task.id}
                          reasons={locks.get(task.id)?.reasons ?? []} problems={problemsAt(problems, task.id)}
                          onChange={(patch) => setDraft((d) => patchTask(d, task.id, patch))} onRename={(to) => rename('task')(task.id, to)}
                          onNewStep={() => newStep(task)} onRemove={() => remove('task')(task.id)}
                          onMove={(by) => setPhase(i, { tasks: moveItem(p.tasks, k, by) })} />
                      );
                    })}
                    <div className="wk-actions">
                      <button type="button" className="wk-btn wk-btn-line" onClick={() => setDraft((d) => ({ ...d, phases: d.phases.map((x, j) => (j === i ? { ...x, tasks: [...x.tasks, emptyTask(freshId(d, 'task', x.id))] } : x)) }))} data-worksheet-add-task="">{t('cogitaWorksheet.edit.addTask')}</button>
                      {i > 0 && <button type="button" className="wk-link-btn" onClick={() => setDraft((d) => ({ ...d, phases: moveItem(d.phases, i, -1) }))}>{t('cogitaWorksheet.edit.up')}</button>}
                      <button type="button" className="wk-link-btn wk-danger-link" onClick={() => setDraft((d) => {
                        const gone = d.phases[i]?.tasks.map((k) => k.id) ?? [];
                        const cleaned = gone.reduce((w, tid) => removeId(w, 'task', tid), d);
                        return { ...cleaned, phases: cleaned.phases.filter((_, j) => j !== i) };
                      })}>{t('cogitaWorksheet.edit.removePhase')}</button>
                    </div>
                  </fieldset>
                ))}
                <button type="button" className="wk-btn wk-btn-line" onClick={() => setDraft((d) => {
                  let k = d.phases.length + 1;
                  while (d.phases.some((p) => p.id === `p${k}`)) k += 1;
                  return { ...d, phases: [...d.phases, { id: `p${k}`, name: t('cogitaWorksheet.edit.phaseN', { n: d.phases.length + 1 }), purpose: 'core', tasks: [] }] };
                })} data-worksheet-add-phase="">{t('cogitaWorksheet.edit.addPhase')}</button>
              </div>
            )}
            {tab === 'resources' && (
              <ResourcesFields ws={draft} problems={problems} onChange={(resources) => set({ resources })} onRename={rename('resource')} onRemove={remove('resource')}
                onAdd={() => setDraft((d) => ({ ...d, resources: [...d.resources, emptyResource(freshId(d, 'resource'), t('cogitaWorkspaceEditor.resource.newName', { n: d.resources.length + 1 }))] }))} />
            )}
            {tab === 'methods' && (
              <MethodsFields ws={draft} problems={problems} onChange={(methods) => set({ methods })} onRename={rename('method')} onRemove={remove('method')}
                onAdd={() => setDraft((d) => ({ ...d, methods: [...d.methods, emptyMethod(freshId(d, 'method'), t('cogitaWorkspaceEditor.method.newName', { n: d.methods.length + 1 }))] }))} />
            )}
            {tab === 'findings' && (
              <FindingsFields ws={draft} problems={problems} onChange={(findings) => set({ findings })} onRename={rename('finding')} onRemove={remove('finding')}
                onAdd={() => setDraft((d) => ({ ...d, findings: [...d.findings, emptyFinding(freshId(d, 'finding'), t('cogitaWorkspaceEditor.finding.newName', { n: d.findings.length + 1 }), tasksOf(d)[0]?.id ?? '')] }))} />
            )}
            {tab === 'deliverable' && <DeliverableFields ws={draft} problems={problems} onChange={(deliverable) => set({ deliverable })} />}
            {tab === 'graph' && <GraphView ws={draft} problems={problems} onOpen={open} />}
            {tab === 'preview' && (
              <div className="wse-section wse-preview" data-wse-section="preview">
                <p className="cg-muted">{t('cogitaWorkspaceEditor.preview.says')}</p>
                <WorkspaceShell worksheet={forChecks(draft)} mode="preview" />
              </div>
            )}
          </>
        )}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions wse-save">
          <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-worksheet-save="">{t('common.save')}</button>
          {must > 0 && <span className="wse-bad">{t('cogitaWorkspaceEditor.problems.mustCount', { count: must })}</span>}
          <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={removeSheet}>{t('common.delete')}</button>
        </div>
      </div>
    </EditCtx.Provider>
  );
}
