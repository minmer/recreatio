/**
 * 2026-12-13 — DIE BEWERTUNG (documentation/cogita-workspaces/DESIGN.md §5, W8): gerechnet, nicht verfasst — je Aufgabe aus der ersten
 * und der besten Antwort je Frage, getrennt nach SELBSTÄNDIG gelöst (richtig beim ersten Versuch, ohne Hinweis, ohne Hilfe) und MIT
 * HILFE gelöst, gewogen mit dem Gewicht der Aufgabe. Die Antworten zählen weiter für die Kenntnis wie jede andere.
 */

import { fmtNumber, useT } from '../../../core/i18n';
import { DELIVERABLE } from '../../workspace/workspace';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { assessment, type TaskResult, type WorkspaceState } from '../../workspace/workspaceState';
import { taskName } from './bits';
import { Fold, useFolds, type Folds } from './Fold';
import { criteriaAssessment } from '../../workspace/workspaceEvidence';

const PARTS = ['independent', 'assisted', 'partly', 'wrong', 'open'] as const;

export function AssessmentView({ plan, state, onOpenTask, folds: given }: { plan: WorkspacePlan; state: WorkspaceState; onOpenTask: (task: string) => void; folds?: Folds }) {
  const t = useT();
  /* 2026-12-13 (U) — die Zahlen und der Balken stehen; Legende, Erklärung, Kriterien und die Liste je Aufgabe in einer Klappe. */
  const own = useFolds('wynik', ['details']);
  const folds = given ?? own;
  const a = assessment(plan, state);
  /* X3 — die Kriterien je Teil (erst nach dem Erledigen ausgewertet). */
  const crit = criteriaAssessment(plan, state).filter((r) => r.evaluated);
  const critBlock = crit.length === 0 ? null : (
    <ul className="wsp-results" data-wsp-criteria-summary={crit.length}>
      {crit.map((r) => (
        <li key={r.owner} data-wsp-criteria-of={r.owner}>
          <span>{t('cogitaWorkspace.assessment.criteriaOf', { name: taskName(t, plan, r.owner) })}</span>
          <span className={`wsp-chip is-${r.passed ? 'right' : 'partly'}`}>{t('cogitaWorkspace.criteria.score', { met: r.met, count: r.results.length })}</span>
        </li>
      ))}
    </ul>
  );
  if (a.total === 0) return critBlock ?? <p className="cg-muted" data-wsp-assessment="none">{t('cogitaWorkspace.assessment.none')}</p>;
  const pct = (x: number | null) => (x === null ? '–' : `${fmtNumber(Math.round(x * 100), {}, t.lang)} %`);
  const share = (n: number) => (a.total === 0 ? 0 : (n / a.total) * 100);
  let x = 0;
  const bars = PARTS.filter((k) => a[k] > 0).map((k) => { const w = share(a[k]); const one = { k, x, w }; x += w; return one; });
  return (
    <section className="wsp-assessment" data-wsp-assessment={a.total} data-wsp-independent={Math.round((a.independentShare ?? 0) * 100)} data-wsp-solved={Math.round((a.solvedShare ?? 0) * 100)}>
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.assessment.title')}</h3>
      <div className="wsp-scores">
        <p className="wsp-score is-independent"><span className="wsp-score-n">{pct(a.independentShare)}</span><span>{t('cogitaWorkspace.assessment.independentShare')}</span></p>
        <p className="wsp-score is-solved"><span className="wsp-score-n">{pct(a.solvedShare)}</span><span>{t('cogitaWorkspace.assessment.solvedShare')}</span></p>
      </div>
      <svg className="wsp-bar" viewBox="0 0 100 6" preserveAspectRatio="none" role="img" aria-label={t('cogitaWorkspace.assessment.bar', { independent: pct(a.independentShare), solved: pct(a.solvedShare) })}>
        {bars.map((b) => <rect key={b.k} className={`is-${b.k}`} x={b.x} y={0} width={b.w} height={6} />)}
      </svg>
      <Fold folds={folds} id="details" className="wsp-assessment-more" summary={t('cogitaWorkspace.assessment.details')}>
      <ul className="wsp-legend">
        {PARTS.map((k) => <li key={k} className={`is-${k}`}><span className="wsp-swatch" aria-hidden="true" />{t(`cogitaWorkspace.result.${k}`)}</li>)}
      </ul>
      <p className="cg-muted">{t('cogitaWorkspace.assessment.explain')}</p>
      {critBlock}
      <ul className="wsp-results">
        {[...a.results.entries()].map(([id, r]: [string, TaskResult]) => (
          <li key={id} data-wsp-result={id} data-wsp-result-is={r}>
            {id === DELIVERABLE ? <span>{taskName(t, plan, id)}</span> : <button type="button" className="wk-link-btn" onClick={() => onOpenTask(id)}>{taskName(t, plan, id)}</button>}
            <span className={`wsp-chip is-${r}`}>{t(`cogitaWorkspace.result.${r}`)}</span>
          </li>
        ))}
      </ul>
      </Fold>
    </section>
  );
}
