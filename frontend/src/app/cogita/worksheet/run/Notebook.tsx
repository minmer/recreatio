/**
 * 2026-12-13 — DAS HEFT (documentation/cogita-workspaces/DESIGN.md §5, W5): je Befund nebeneinander, was der Lernende EINGEREICHT
 * hat (mit seiner Bewertung) und der GEPRÜFTE Wert, mit dem die späteren Aufgaben rechnen — der Schlüssel, oder die eigene Antwort,
 * wenn sie stimmte und der Befund sie gelten lässt. Ein Fehler bleibt sichtbar, läuft aber nie weiter.
 */

import { useT } from '../../../core/i18n';
import { assemblySections } from '../../workspace/workspaceGraph';
import { fits, type Assembly } from '../../workspace/workspaceEvidence';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { notebook, type WorkspaceState } from '../../workspace/workspaceState';
import { GradeChip, StateGlyph, taskName, ValueText, type GlyphState } from './bits';
import { Fold, useFolds } from './Fold';
import { ProvenanceChain, StatusLine } from './evidenceBits';

/**
 * 2026-12-13 (X1, X2, X4) — dazu je Befund sein Erkenntnisstand (Hypothese … Schluss, Sicherheit, ±), die Kette seiner Herkunft, was ihm
 * widerspricht, und — wenn das Ergebnis zusammengestellt wird — „Ins Ergebnis" (in den ersten passenden Abschnitt mit Platz).
 */
export function Notebook({ plan, state, onOpenTask, assembly, onPlace }: {
  plan: WorkspacePlan; state: WorkspaceState; onOpenTask: (task: string) => void; assembly?: Assembly; onPlace?: (finding: string, section: string) => void;
}) {
  const t = useT();
  const sections = assemblySections(plan.ws);
  const placed = new Set(assembly === undefined ? [] : [...assembly.values()].flat());
  const pool = new Set(plan.ws.deliverable?.pool ?? plan.ws.findings.map((f) => f.id));
  const target = (id: string) => sections.find((s) => fits(plan.ws, s.accepts, id) && (s.max === undefined || (assembly?.get(s.id)?.length ?? 0) < s.max));
  const entries = notebook(plan, state);
  const verified = entries.filter((e) => e.state === 'verified').length;
  /* 2026-12-13 (U) — je Befund eine Klappe: im Kopf Name und EIN Zeichen (geprüft ✓, eingereicht ◐, offen ○, zu 🔒). */
  const folds = useFolds('notatnik', entries.map((e) => `note:${e.finding.id}`));
  const glyph: Readonly<Record<string, GlyphState>> = { verified: 'done', submitted: 'progress', locked: 'locked' };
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
              <Fold folds={folds} id={`note:${f.id}`} className="wsp-note-fold" summary={<>
                <StateGlyph state={glyph[e.state] ?? 'ready'} label={t(`cogitaWorkspace.notebook.state.${e.state}`)} />
                <span className="wsp-fold-name">{f.name}</span>
                {e.submitted !== undefined && <GradeChip grade={e.submitted.grade} />}
              </>}>
              <div className="wsp-note-head">
                <span className="wsp-kind">{t(`cogitaWorkspace.findingType.${f.type}`)}{f.unit === undefined ? '' : ` · ${f.unit}`}</span>
                {f.task !== '' && <button type="button" className="wk-link-btn" onClick={() => onOpenTask(f.task)} data-wsp-finding-task={f.task}>{taskName(t, plan, f.task)}</button>}
                <StatusLine finding={f} />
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
              <ProvenanceChain finding={f} plan={plan} state={state} onOpenTask={onOpenTask} />
              {onPlace !== undefined && sections.length > 0 && e.state === 'verified' && pool.has(f.id) && (placed.has(f.id)
                ? <span className="wsp-chip is-right" data-wsp-in-result={f.id}>{t('cogitaWorkspace.notebook.inResult')}</span>
                : target(f.id) !== undefined && <button type="button" className="wk-btn wk-btn-line wsp-place" onClick={() => onPlace(f.id, target(f.id)!.id)} data-wsp-note-place={f.id}>{t('cogitaWorkspace.notebook.place', { section: target(f.id)!.title || t('cogitaWorkspace.assembly.main') })}</button>)}
              </Fold>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
