/**
 * 2026-12-13 — DER AUFTRAG (documentation/cogita-workspaces/DESIGN.md §2 „Brief"): wer der Lernende in dieser Aufgabe ist, was
 * herauskommen soll, die Lage, die Grenzen, woran man den Erfolg erkennt. Ein alter Arkusz: seine Geschichte als Lage.
 */

import { useT } from '../../../core/i18n';
import { briefOf, type Workspace } from '../../workspace/workspace';
import { Fold, useFolds } from './Fold';
import { WsMarkup } from './LabBits';

/** 2026-12-13 (U) — die Rolle steht immer; Ziel, Lage, Grenzen und Erfolg sind Klappen (das erste Mal die erste offen). */
export function BriefView({ ws, onStart }: { ws: Workspace; onStart?: () => void }) {
  const t = useT();
  const b = briefOf(ws);
  const keys = b === null ? [] : [
    ...(b.objective !== undefined ? ['objective'] : []), ...(b.context !== undefined ? ['context'] : []),
    ...(b.constraints.length > 0 ? ['constraints'] : []), ...(b.success.length > 0 ? ['success'] : [])
  ];
  const folds = useFolds('zlecenie', keys);
  if (b === null) return null;
  return (
    <section className="wsp-pane wsp-brief" data-wsp-pane="zlecenie">
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.zlecenie')}</h3>
      {b.role !== undefined && <p className="wsp-role" data-wsp-role="">{t('cogitaWorkspace.brief.youAre', { role: b.role })}</p>}
      {b.objective !== undefined && (
        <Fold folds={folds} id="objective" className="wsp-brief-part" data={{ 'data-wsp-objective': '' }} summary={t('cogitaWorkspace.brief.objective')}>
          <div className="wsp-objective"><WsMarkup text={b.objective} ws={ws} inline /></div>
        </Fold>
      )}
      {b.context !== undefined && (
        <Fold folds={folds} id="context" className="wsp-brief-part" data={{ 'data-wsp-context': '' }} summary={t('cogitaWorkspace.brief.context')}>
          <div className="ws-story"><WsMarkup text={b.context} ws={ws} /></div>
        </Fold>
      )}
      {b.constraints.length > 0 && (
        <Fold folds={folds} id="constraints" className="wsp-brief-part" data={{ 'data-wsp-constraints': b.constraints.length }} summary={t('cogitaWorkspace.brief.constraints')}>
          <ul>{b.constraints.map((c, i) => <li key={i}><WsMarkup text={c} ws={ws} inline /></li>)}</ul>
        </Fold>
      )}
      {b.success.length > 0 && (
        <Fold folds={folds} id="success" className="wsp-brief-part" data={{ 'data-wsp-success': b.success.length }} summary={t('cogitaWorkspace.brief.success')}>
          <ul className="wsp-success">{b.success.map((c, i) => <li key={i}><WsMarkup text={c} ws={ws} inline /></li>)}</ul>
        </Fold>
      )}
      {onStart !== undefined && <button type="button" className="wk-btn ws-wide" onClick={onStart} data-wsp-brief-tasks="">{t('cogitaWorkspace.brief.toTasks')}</button>}
    </section>
  );
}
