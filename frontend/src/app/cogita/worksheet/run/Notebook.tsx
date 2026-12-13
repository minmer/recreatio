/**
 * 2026-12-13 — DAS HEFT (documentation/cogita-workspaces/DESIGN.md §5, W5): je Befund nebeneinander, was der Lernende EINGEREICHT
 * hat (mit seiner Bewertung) und der GEPRÜFTE Wert, mit dem die späteren Aufgaben rechnen — der Schlüssel, oder die eigene Antwort,
 * wenn sie stimmte und der Befund sie gelten lässt. Ein Fehler bleibt sichtbar, läuft aber nie weiter.
 */

import { useT } from '../../../core/i18n';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { notebook, type WorkspaceState } from '../../workspace/workspaceState';
import { GradeChip, taskName, ValueText } from './bits';

export function Notebook({ plan, state, onOpenTask }: { plan: WorkspacePlan; state: WorkspaceState; onOpenTask: (task: string) => void }) {
  const t = useT();
  const entries = notebook(plan, state);
  const verified = entries.filter((e) => e.state === 'verified').length;
  return (
    <section className="wsp-pane" data-wsp-pane="notatnik" data-wsp-notebook={entries.length} data-wsp-notebook-verified={verified}>
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.notatnik')}</h3>
      <p className="cg-muted">{t('cogitaWorkspace.notebook.lede')}</p>
      <ul className="wsp-notebook">
        {entries.map((e) => {
          const f = e.finding;
          const differs = e.submitted !== undefined && e.verified !== undefined && e.submitted.grade !== 'right' && e.submitted.grade !== 'open';
          return (
            <li key={f.id} className={`wsp-note is-${e.state}`} data-wsp-finding={f.id} data-wsp-finding-state={e.state} data-wsp-differs={differs || undefined}>
              <div className="wsp-note-head">
                <strong>{f.name}</strong>
                <span className="wsp-kind">{t(`cogitaWorkspace.findingType.${f.type}`)}{f.unit === undefined ? '' : ` · ${f.unit}`}</span>
                {f.task !== '' && <button type="button" className="wk-link-btn" onClick={() => onOpenTask(f.task)} data-wsp-finding-task={f.task}>{taskName(t, plan, f.task)}</button>}
              </div>
              <div className="wsp-note-cols">
                <div className="wsp-note-col" data-wsp-submitted="">
                  <span className="wsp-note-label">{t('cogitaWorkspace.notebook.submitted')}</span>
                  {e.submitted === undefined
                    ? <span className="cg-muted">{t('cogitaWorkspace.notebook.nothing')}</span>
                    : <><span className="wsp-value">{e.submitted.text === '' ? t('cogitaWorkspace.notebook.empty') : e.submitted.text}</span><GradeChip grade={e.submitted.grade} /></>}
                </div>
                <div className="wsp-note-col is-verified" data-wsp-verified-col="">
                  <span className="wsp-note-label">{t('cogitaWorkspace.notebook.verified')}</span>
                  {e.verified !== undefined
                    ? <><ValueText value={e.verified.value} /><span className="cg-muted wsp-source">{t(`cogitaWorkspace.notebook.source.${e.verified.source}`)}</span></>
                    : <span className="cg-muted">{e.state === 'locked' ? t('cogitaWorkspace.notebook.locked') : t('cogitaWorkspace.notebook.pending')}</span>}
                </div>
              </div>
              {differs && <p className="wsp-note-differs">{t('cogitaWorkspace.notebook.differs')}</p>}
              {f.note !== undefined && e.state === 'verified' && <p className="cg-muted">{f.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
