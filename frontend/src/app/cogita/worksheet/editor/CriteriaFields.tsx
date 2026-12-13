/**
 * 2026-12-13 (X3, X6) — KRITERIEN IM EDITOR, für eine Aufgabe oder das Ergebnis: je Kriterium Name, Gewicht, Pflicht, eine Bedingung
 * (Befund geprüft / eigene Antwort richtig / Zahl im Bereich / Wörter; eine Frage dieses Teils richtig; Karten im zusammengestellten
 * Ergebnis; eine Karte vor einer anderen), Alternativen („oder"), Rückmeldung bei erfüllt / nicht erfüllt; darüber, wann der Teil als
 * bestanden gilt (alle, mindestens N, Anteil der Gewichte). Ausgewertet wird nur automatisch (`workspaceEvidence.ts`).
 */

import { useState } from 'react';
import { useT } from '../../../core/i18n';
import { DELIVERABLE, deliverableItems, taskItems, tasksOf, type Condition, type Criteria, type Criterion, type Workspace } from '../../workspace/workspace';
import { assemblyPool, assemblySections } from '../../workspace/workspaceGraph';
import { moveItem } from './editModel';
import { PickMany, RowTools } from './pickers';

const num = (s: string): number | null => { const x = s.trim().replace(',', '.'); if (x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };

/** Wörter durch Kommas („a|b" = eines von beiden), übernommen beim Verlassen. */
function WordsField({ label, value, onChange }: { label: string; value: readonly string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return (
    <label className="wk-field"><span>{label}</span>
      <input value={text} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(text.split(',').map((x) => x.trim()).filter((x) => x !== ''))} data-wse-keywords="" />
    </label>
  );
}

function ConditionFields({ ws, owner, c, onChange }: { ws: Workspace; owner: string; c: Condition; onChange: (c: Condition) => void }) {
  const t = useT();
  const set = (patch: Partial<Condition>) => { const next: Record<string, unknown> = { ...c, ...patch }; for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]; onChange(next as Condition); };
  const task = tasksOf(ws).find((k) => k.id === owner);
  const items = (owner === DELIVERABLE ? deliverableItems(ws) : task === undefined ? [] : taskItems(ws, task)).filter((x) => x.kind === 'question');
  const sections = owner === DELIVERABLE ? assemblySections(ws) : [];
  const cards = owner === DELIVERABLE ? assemblyPool(ws) : [];
  const cardName = (id: string) => ws.findings.find((f) => f.id === id)?.name ?? ws.resources.find((r) => r.id === id)?.name ?? id;
  return (
    <div className="wse-condition" data-wse-condition="">
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.finding')}</span>
          <select value={c.finding ?? ''} onChange={(e) => set({ finding: e.target.value === '' ? undefined : e.target.value, ...(e.target.value === '' ? { grade: undefined, range: undefined } : {}) })} data-wse-criterion-finding="">
            <option value="">{t('common.none')}</option>
            {c.finding !== undefined && !ws.findings.some((f) => f.id === c.finding) && <option value={c.finding}>{t('cogitaWorkspaceEditor.missingRef', { ref: c.finding })}</option>}
            {ws.findings.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        {c.finding !== undefined && (
          <label className="ws-check"><input type="checkbox" checked={c.grade === 'right'} onChange={(e) => set({ grade: e.target.checked ? 'right' : undefined })} /> {t('cogitaWorkspaceEditor.criteria.gradeRight')}</label>
        )}
      </div>
      {c.finding !== undefined && (
        <div className="ws-edit-row">
          <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.rangeFrom')}</span>
            <input inputMode="decimal" defaultValue={c.range?.[0] ?? ''} onBlur={(e) => { const lo = num(e.target.value); const hi = c.range?.[1] ?? null; set({ range: lo === null && hi === null ? undefined : [lo, hi] }); }} data-wse-range-from="" />
          </label>
          <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.rangeTo')}</span>
            <input inputMode="decimal" defaultValue={c.range?.[1] ?? ''} onBlur={(e) => { const hi = num(e.target.value); const lo = c.range?.[0] ?? null; set({ range: lo === null && hi === null ? undefined : [lo, hi] }); }} data-wse-range-to="" />
          </label>
        </div>
      )}
      <div className="ws-edit-row">
        <WordsField label={c.finding === undefined ? t('cogitaWorkspaceEditor.criteria.keywordsText') : t('cogitaWorkspaceEditor.criteria.keywords')} value={c.keywords?.words ?? []}
          onChange={(words) => set({ keywords: words.length === 0 ? undefined : { words, min: Math.min(words.length, c.keywords?.min ?? words.length) } })} />
        {c.keywords !== undefined && (
          <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.atLeast')}</span>
            <input type="number" min={1} max={c.keywords.words.length} value={c.keywords.min} onChange={(e) => set({ keywords: { ...c.keywords!, min: Math.max(1, Math.min(c.keywords!.words.length, Math.round(Number(e.target.value) || 1))) } })} />
          </label>
        )}
      </div>
      {items.length > 0 && (
        <div className="ws-edit-row">
          <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.item')}</span>
            <select value={c.item ?? ''} onChange={(e) => set({ item: e.target.value === '' ? undefined : e.target.value, ...(e.target.value === '' ? { independent: undefined } : {}) })} data-wse-criterion-item="">
              <option value="">{t('common.none')}</option>
              {items.map((x, i) => <option key={x.key} value={x.key}>{(x.kind === 'question' && x.label) || t('cogitaWorkspaceEditor.criteria.questionN', { n: i + 1 })}</option>)}
            </select>
          </label>
          {c.item !== undefined && <label className="ws-check"><input type="checkbox" checked={c.independent === true} onChange={(e) => set({ independent: e.target.checked ? true : undefined })} /> {t('cogitaWorkspaceEditor.criteria.independent')}</label>}
        </div>
      )}
      {sections.length > 0 && (
        <>
          <PickMany label={t('cogitaWorkspaceEditor.criteria.assembled')} at="assembled" options={cards.map((id) => ({ id, label: cardName(id) }))} values={c.assembled?.ids ?? []}
            onChange={(ids) => set({ assembled: ids.length === 0 ? undefined : { ...c.assembled, ids, min: Math.min(ids.length, c.assembled?.min ?? ids.length) } })} />
          {c.assembled !== undefined && (
            <div className="ws-edit-row">
              <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.atLeast')}</span>
                <input type="number" min={1} max={c.assembled.ids.length} value={c.assembled.min} onChange={(e) => set({ assembled: { ...c.assembled!, min: Math.max(1, Math.min(c.assembled!.ids.length, Math.round(Number(e.target.value) || 1))) } })} />
              </label>
              <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.inSection')}</span>
                <select value={c.assembled.section ?? ''} onChange={(e) => { const { section: _s, ...rest } = c.assembled!; set({ assembled: e.target.value === '' ? rest : { ...rest, section: e.target.value } }); }}>
                  <option value="">{t('cogitaWorkspaceEditor.criteria.anySection')}</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.title || s.id}</option>)}
                </select>
              </label>
            </div>
          )}
          <div className="ws-edit-row">
            {[0, 1].map((i) => (
              <label key={i} className="wk-field"><span>{i === 0 ? t('cogitaWorkspaceEditor.criteria.before') : t('cogitaWorkspaceEditor.criteria.after')}</span>
                <select value={c.before?.[i] ?? ''} onChange={(e) => {
                  const pair: [string, string] = [c.before?.[0] ?? '', c.before?.[1] ?? ''];
                  pair[i] = e.target.value;
                  set({ before: pair[0] === '' && pair[1] === '' ? undefined : pair });
                }}>
                  <option value="">{t('common.none')}</option>
                  {cards.map((id) => <option key={id} value={id}>{cardName(id)}</option>)}
                </select>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const blank = (criteria: readonly Criterion[], name: string): Criterion => {
  const taken = new Set(criteria.map((k) => k.id));
  let n = criteria.length + 1;
  while (taken.has(`k${n}`)) n += 1;
  return { id: `k${n}`, name, weight: 1, required: false, when: {} };
};

/** Die Kriterien eines Teils (Aufgabe oder `~deliverable`); leer → `undefined`. */
export function CriteriaFields({ ws, owner, criteria, onChange }: { ws: Workspace; owner: string; criteria: Criteria | undefined; onChange: (c: Criteria | undefined) => void }) {
  const t = useT();
  const list = criteria?.list ?? [];
  const put = (next: readonly Criterion[], rule: Partial<Pick<Criteria, 'minimum' | 'score'>> = {}) => {
    if (next.length === 0) { onChange(undefined); return; }
    const merged = { minimum: criteria?.minimum, score: criteria?.score, ...rule };
    onChange({ list: next, ...(merged.minimum === undefined ? {} : { minimum: merged.minimum }), ...(merged.score === undefined ? {} : { score: merged.score }) });
  };
  const patch = (i: number, p: Partial<Criterion>) => put(list.map((k, j) => (j === i ? { ...k, ...p } : k)));
  const rule = criteria?.minimum !== undefined ? 'minimum' : criteria?.score !== undefined ? 'score' : 'all';
  return (
    <fieldset className="wse-content wse-criteria" data-wse-criteria={owner}>
      <legend>{t('cogitaWorkspaceEditor.criteria.title')}</legend>
      <small className="cg-muted">{t('cogitaWorkspaceEditor.criteria.says')}</small>
      {list.length > 0 && (
        <div className="ws-edit-row">
          <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.pass')}</span>
            <select value={rule} onChange={(e) => put(list, e.target.value === 'minimum' ? { minimum: Math.min(list.length, 1), score: undefined } : e.target.value === 'score' ? { score: 0.5, minimum: undefined } : { minimum: undefined, score: undefined })} data-wse-criteria-rule="">
              <option value="all">{t('cogitaWorkspaceEditor.criteria.passAll')}</option>
              <option value="minimum">{t('cogitaWorkspaceEditor.criteria.passMinimum')}</option>
              <option value="score">{t('cogitaWorkspaceEditor.criteria.passScore')}</option>
            </select>
          </label>
          {rule === 'minimum' && <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.minimum')}</span><input type="number" min={0} max={list.length} value={criteria?.minimum ?? 0} onChange={(e) => put(list, { minimum: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>}
          {rule === 'score' && <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.criteria.score')}</span><input type="number" min={0} max={100} step={5} value={Math.round((criteria?.score ?? 0) * 100)} onChange={(e) => put(list, { score: Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100 })} /></label>}
        </div>
      )}
      <ol className="wse-items">
        {list.map((k, i) => (
          <li key={k.id} className="wse-item" data-wse-criterion={k.id}>
            <div className="wse-item-head">
              <input value={k.name} aria-label={t('common.name')} onChange={(e) => patch(i, { name: e.target.value })} />
              <RowTools i={i} count={list.length} onMove={(by) => put(moveItem(list, i, by))} onRemove={() => put(list.filter((_, j) => j !== i))} />
            </div>
            <div className="ws-edit-row">
              <label className="wk-field ws-narrow"><span>{t('cogitaWorkspaceEditor.task.weight')}</span><input type="number" min={0} step={0.5} value={k.weight} onChange={(e) => patch(i, { weight: Math.max(0, Number(e.target.value) || 0) })} /></label>
              <label className="ws-check"><input type="checkbox" checked={k.required} onChange={(e) => patch(i, { required: e.target.checked })} /> {t('cogitaWorkspaceEditor.criteria.required')}</label>
            </div>
            <ConditionFields ws={ws} owner={owner} c={{ ...k.when, any: undefined }} onChange={(c) => patch(i, { when: { ...c, ...(k.when.any === undefined ? {} : { any: k.when.any }) } })} />
            {(k.when.any ?? []).map((alt, j) => (
              <div key={j} className="wse-alt">
                <span className="cg-muted">{t('cogitaWorkspaceEditor.criteria.or')}</span>
                <ConditionFields ws={ws} owner={owner} c={alt} onChange={(c) => patch(i, { when: { ...k.when, any: k.when.any!.map((x, q) => (q === j ? c : x)) } })} />
                <button type="button" className="wk-link-btn wk-danger-link" onClick={() => { const rest = k.when.any!.filter((_, q) => q !== j); const { any: _a, ...when } = k.when; patch(i, { when: rest.length === 0 ? when : { ...when, any: rest } }); }}>{t('common.remove')}</button>
              </div>
            ))}
            <button type="button" className="wk-link-btn" onClick={() => patch(i, { when: { ...k.when, any: [...(k.when.any ?? []), {}] } })} data-wse-add-alt="">{t('cogitaWorkspaceEditor.criteria.addAlt')}</button>
            <div className="ws-edit-row">
              <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.metText')}</span><input value={k.met ?? ''} onChange={(e) => patch(i, { met: e.target.value === '' ? undefined : e.target.value })} /></label>
              <label className="wk-field"><span>{t('cogitaWorkspaceEditor.criteria.unmetText')}</span><input value={k.unmet ?? ''} onChange={(e) => patch(i, { unmet: e.target.value === '' ? undefined : e.target.value })} /></label>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="wk-link-btn" onClick={() => put([...list, blank(list, t('cogitaWorkspaceEditor.criteria.newName', { n: list.length + 1 }))])} data-wse-add-criterion="">{t('cogitaWorkspaceEditor.criteria.add')}</button>
    </fieldset>
  );
}
