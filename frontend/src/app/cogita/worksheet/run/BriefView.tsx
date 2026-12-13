/**
 * 2026-12-13 — DER AUFTRAG (documentation/cogita-workspaces/DESIGN.md §2 „Brief"): wer der Lernende in dieser Aufgabe ist, was
 * herauskommen soll, die Lage, die Grenzen, woran man den Erfolg erkennt. Ein alter Arkusz: seine Geschichte als Lage.
 */

import { useT } from '../../../core/i18n';
import { Markup } from '../../ui';
import { briefOf, type Workspace } from '../../workspace/workspace';

export function BriefView({ ws, onStart }: { ws: Workspace; onStart?: () => void }) {
  const t = useT();
  const b = briefOf(ws);
  if (b === null) return null;
  return (
    <section className="wsp-pane wsp-brief" data-wsp-pane="zlecenie">
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.zlecenie')}</h3>
      {b.role !== undefined && <p className="wsp-role" data-wsp-role="">{t('cogitaWorkspace.brief.youAre', { role: b.role })}</p>}
      {b.objective !== undefined && (
        <div className="wsp-brief-part" data-wsp-objective=""><h4>{t('cogitaWorkspace.brief.objective')}</h4><p className="wsp-objective">{b.objective}</p></div>
      )}
      {b.context !== undefined && <div className="wsp-brief-part ws-story" data-wsp-context=""><Markup text={b.context} /></div>}
      {b.constraints.length > 0 && (
        <div className="wsp-brief-part" data-wsp-constraints={b.constraints.length}><h4>{t('cogitaWorkspace.brief.constraints')}</h4><ul>{b.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
      )}
      {b.success.length > 0 && (
        <div className="wsp-brief-part" data-wsp-success={b.success.length}><h4>{t('cogitaWorkspace.brief.success')}</h4><ul className="wsp-success">{b.success.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
      )}
      {onStart !== undefined && <button type="button" className="wk-btn ws-wide" onClick={onStart} data-wsp-brief-tasks="">{t('cogitaWorkspace.brief.toTasks')}</button>}
    </section>
  );
}
