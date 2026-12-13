/**
 * 2026-12-13 (T8) — DER LERNWEG EINER AUFGABE IM EDITOR: die abgeleiteten Türme und Gruppen (nur lesen, mit Herkunft), daneben
 * „weglassen" (→ "teach.remove"), Voraussetzungen ja/nein, ihre Tiefe, „kein Weg" — und die Vorschau des Weges, wie ein Lernender
 * ohne Stand ihn sähe (Türme der Reihe nach, Schritte je Route, was die Wache wegließ).
 */

import { useMemo } from 'react';
import { useT } from '../../../core/i18n';
import { useCtx } from '../../ui';
import { teachNeeds, teachPath, teachRoute } from '../../workspace/teach';
import { teachBaseOfLib } from '../../workspace/teachLib';
import type { TeachSpec, Workspace, WsTask } from '../../workspace/workspace';

const EMPTY: TeachSpec = { remove: [], basics: true };

export function TeachFields({ ws, task, onChange }: { ws: Workspace; task: WsTask; onChange: (teach: TeachSpec | undefined) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const base = useMemo(() => teachBaseOfLib(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const spec = task.teach;
  /* Alles, was abgeleitet würde (ohne Weglassen) — die Liste, aus der man weglässt. */
  const all = useMemo(() => teachNeeds(ws, { ...task, teach: { ...(spec ?? EMPTY), remove: [], off: undefined } as TeachSpec }, base), [ws, task, spec, base]);
  const needs = useMemo(() => teachNeeds(ws, task, base), [ws, task, base]);
  const path = useMemo(() => teachPath(needs, base), [needs, base]);
  const routes = useMemo(() => path.towers.map((x) => ({ tower: x, route: teachRoute(base, x.id, x.groups, needs) })), [path, base, needs]);
  const cur = spec ?? EMPTY;
  const set = (patch: Partial<TeachSpec>) => {
    const next = { ...cur, ...patch };
    onChange({ remove: next.remove, basics: next.basics, ...(next.depth === undefined ? {} : { depth: next.depth }), ...(next.off === true ? { off: true as const } : {}) });
  };
  const removed = new Set(cur.remove);
  const toggle = (key: string, out: boolean) => set({ remove: out ? [...cur.remove.filter((x) => x !== key), key] : cur.remove.filter((x) => x !== key) });
  const via = (id: string) => (all.via.get(id) ?? []).map((v) => t(`cogitaTeach.via.${v}`)).join(', ');
  return (
    <details className="wse-teach" open={spec !== undefined} data-wse-teach={task.id}>
      <summary>{t('cogitaTeach.editor.title')}</summary>
      <p className="cg-muted">{t('cogitaTeach.editor.lede')}</p>
      <div className="ws-edit-row">
        <label className="ws-check"><input type="checkbox" checked={spec !== undefined} onChange={(e) => onChange(e.target.checked ? EMPTY : undefined)} data-wse-teach-on="" /> {t('cogitaTeach.editor.on')}</label>
        <label className="ws-check"><input type="checkbox" checked={cur.off === true} onChange={(e) => set({ off: e.target.checked ? true : undefined })} data-wse-teach-off="" /> {t('cogitaTeach.editor.off')}</label>
      </div>
      {cur.off !== true && (
        <>
          <div className="ws-edit-row">
            <label className="ws-check"><input type="checkbox" checked={cur.basics} onChange={(e) => set({ basics: e.target.checked })} data-wse-teach-basics="" /> {t('cogitaTeach.editor.basics')}</label>
            <label className="wk-field"><span>{t('cogitaTeach.editor.depth')}</span>
              <input type="number" min={0} max={9} className="ws-narrow" value={cur.depth ?? ''} disabled={!cur.basics}
                onChange={(e) => set({ depth: e.target.value === '' ? undefined : Math.max(0, Math.round(Number(e.target.value) || 0)) })} data-wse-teach-depth="" /></label>
          </div>
          {all.towers.length > 0 && (
            <fieldset className="wse-teach-derived" data-wse-teach-towers={all.towers.length}>
              <legend>{t('cogitaTeach.editor.derived')}</legend>
              {all.towers.map((id) => (
                <label key={id} className="ws-check">
                  <input type="checkbox" checked={removed.has(id)} onChange={(e) => toggle(id, e.target.checked)} data-wse-teach-remove={id} />
                  {' '}{t('cogitaTeach.editor.leaveOut')}: <strong>{base.label(id)}</strong> <small className="cg-muted">({via(id)})</small>
                </label>
              ))}
            </fieldset>
          )}
          {all.groups.length > 0 && (
            <fieldset className="wse-teach-derived" data-wse-teach-groups={all.groups.length}>
              <legend>{t('cogitaTeach.editor.groups')}</legend>
              {all.groups.map((g) => (
                <label key={g} className="ws-check">
                  <input type="checkbox" checked={removed.has(`group:${g}`)} onChange={(e) => toggle(`group:${g}`, e.target.checked)} data-wse-teach-remove={`group:${g}`} />
                  {' '}{t('cogitaTeach.editor.leaveOut')}: <strong>{g}</strong>
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
      <div className="wse-teach-preview" data-wse-teach-preview={path.towers.length}>
        <strong>{t('cogitaTeach.editor.preview')}</strong>
        {path.towers.length === 0 ? <p className="cg-muted">{t('cogitaTeach.editor.previewEmpty')}</p> : (
          <ol>
            {routes.map(({ tower, route }) => {
              const leaked = route.dropped.filter((d) => d.reason !== 'owned').length;
              return (
                <li key={tower.id} data-wse-teach-step={tower.id} data-steps={route.steps.length}>
                  {tower.needed ? <strong>{tower.label}</strong> : tower.label}
                  {' · '}<span className="cg-muted">{route.steps.length === 0 ? t('cogitaTeach.editor.noRoute') : t('cogitaTeach.editor.steps', { count: route.steps.length })}</span>
                  {leaked > 0 && <span className="wse-teach-dropped" data-wse-teach-dropped={leaked}> · {t('cogitaTeach.editor.dropped', { count: leaked })}</span>}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </details>
  );
}
