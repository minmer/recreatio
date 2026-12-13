/**
 * 2026-12-13 — DIE AUFGABEN EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §3, §8 P1): der Überblick wie bisher
 * (Phasen in der Farbe ihres Zwecks, „Dalej", Druck), dazu der Graph — eine zu Aufgabe bleibt sichtbar und sagt, was fehlt und was
 * zuerst zu tun ist (`unlockFrontier`). Ein alter Arkusz sieht genau aus wie bisher (Geschichte, gemeinsame Daten, Legende).
 */

import { useT } from '../../../core/i18n';
import { Markup, useCtx } from '../../ui';
import { briefOf } from '../../workspace/workspace';
import { unlockFrontier } from '../../workspace/workspaceGraph';
import { askedItems, type WorkspacePlan, type WsTaskPlan } from '../../workspace/workspacePlan';
import type { WorkspaceProgress, WorkspaceState } from '../../workspace/workspaceState';
import { DoFirst, LockReasons } from './bits';
import { PhaseHead, PurposeLegend, SharedData } from './sheetBits';

export interface TaskListProps {
  /** Was gezeigt wird (mit `phase`: nur diese Phase). */
  readonly plan: WorkspacePlan;
  /** Der ganze Raum (Graph, Stand). */
  readonly whole: WorkspacePlan;
  readonly state: WorkspaceState;
  readonly progress: WorkspaceProgress;
  /** Wird die Antwort gemerkt (sonst „zählt nicht")? */
  readonly keep: boolean;
  /** Vortrag: nichts ist zu (der Leiter zeigt jede Aufgabe), die Gründe stehen leise daneben. */
  readonly ignoreLocks: boolean;
  readonly onOpen: (task: string) => void;
  readonly onBrief?: () => void;
  /** 2026-12-13 (T7) — wie vorbereitet: gekonnte / gebrauchte Türme je Aufgabe (nur im Lernen; leer = nichts gezeigt). */
  readonly prepared?: ReadonlyMap<string, { readonly mastered: number; readonly total: number }>;
}

/** Wie viele Fragen eine Aufgabe stellt (die alten Stufen und der neue Inhalt). */
const askedCount = (p: WsTaskPlan): number => askedItems(p).length;

export function TaskList({ plan, whole, state, progress, keep, ignoreLocks, onOpen, onBrief, prepared }: TaskListProps) {
  const t = useT();
  const { href } = useCtx();
  const ws = plan.ws;
  const done = state.done;
  const nextPlan = progress.next === null ? undefined : plan.tasks.find((p) => p.id === progress.next);
  const first = plan.tasks.find((p) => p.answerable && (ignoreLocks || progress.tasks.get(p.id)?.state !== 'locked'));
  const brief = briefOf(ws);
  const startedTasks = plan.tasks.filter((p) => done.has(p.id)).length;
  return (
    <section className="wsp-pane" data-wsp-pane="zadania">
      <header className="ws-head">
        <h2 className="ws-title">{ws.name}</h2>
        {ws.subject !== undefined && <p className="cg-muted ws-subject">{ws.subject}</p>}
      </header>
      {/* Ein alter Arkusz: seine Geschichte und seine Daten wie bisher. Ein neuer: der Kern des Auftrags (ganz im Reiter „Zlecenie"). */}
      {!ws.extended && ws.story !== undefined && <div className="ws-story"><Markup text={ws.story} /></div>}
      {!ws.extended && <SharedData data={ws.data} />}
      {ws.extended && brief !== null && (brief.role !== undefined || brief.objective !== undefined) && (
        <div className="ws-story wsp-brief-short" data-wsp-brief-short="">
          {brief.role !== undefined && <p className="wsp-role">{t('cogitaWorkspace.brief.youAre', { role: brief.role })}</p>}
          {brief.objective !== undefined && <p className="wsp-objective">{brief.objective}</p>}
          {onBrief !== undefined && <button type="button" className="wk-link-btn" onClick={onBrief} data-wsp-to-brief="">{t('cogitaWorkspace.brief.readAll')}</button>}
        </div>
      )}
      <div className="ws-cta">
        {progress.finished && <p className="ws-finished" role="status" data-worksheet-done="">{t('cogitaWorksheet.run.finished')}</p>}
        {nextPlan !== undefined
          ? <button type="button" className="wk-btn ws-wide" onClick={() => onOpen(nextPlan.id)} data-worksheet-next={nextPlan.id}>
            {startedTasks === 0 && done.size === 0 ? t('cogitaWorksheet.run.start') : t('cogitaWorksheet.run.continue', { n: nextPlan.n })}</button>
          : first !== undefined && !progress.finished && <button type="button" className="wk-btn ws-wide" onClick={() => onOpen(first.id)}>{t('cogitaWorksheet.run.start')}</button>}
        {nextPlan === undefined && progress.finished && first !== undefined && <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => onOpen(first.id)}>{t('cogitaWorksheet.run.again')}</button>}
        {!keep && <p className="cg-muted">{t('cogitaLayers.ask.notCounted')}</p>}
      </div>
      {(!ws.extended || ws.phases.length > 1) && <PurposeLegend />}
      {plan.ws.phases.map((phase) => {
        const tasks = plan.tasks.filter((p) => p.phase?.id === phase.id);
        if (tasks.length === 0) return null;
        return (
          <section key={phase.id} className={`ws-phase ws-purpose-${phase.purpose}`} data-worksheet-phase={phase.id} data-purpose={phase.purpose}>
            <PhaseHead phase={phase} />
            <ol className="ws-tasks">
              {tasks.map((tp) => {
                const a = progress.tasks.get(tp.id);
                const isDone = done.has(tp.id);
                const locked = !isDone && a?.state === 'locked';
                const can = tp.answerable;
                const count = askedCount(tp);
                const prep = prepared?.get(tp.id);
                const stateText = !can ? t('cogitaWorksheet.run.noQuestions') : isDone ? t('cogitaWorkspace.list.done') : locked ? t('cogitaWorkspace.list.locked')
                  : count === 0 ? t('cogitaWorkspace.list.read') : t('cogitaWorksheet.run.steps', { count });
                return (
                  <li key={tp.id} value={tp.n} data-wsp-task-state={isDone ? 'done' : locked ? 'locked' : 'available'}>
                    <button type="button" className={`ws-task-row${locked ? ' is-locked' : ''}`} disabled={!can} onClick={() => onOpen(tp.id)}
                      data-worksheet-task={tp.id} data-done={isDone || undefined} data-locked={locked || undefined}>
                      <span className="ws-task-n">{tp.n}</span>
                      <span className="ws-task-title">{tp.task?.title || t('cogitaWorksheet.taskN', { n: tp.n })}</span>
                      <span className="ws-task-state">{stateText}</span>
                    </button>
                    {prep !== undefined && (
                      <span className="wsp-prepared" data-wsp-prepared={`${prep.mastered}/${prep.total}`} title={t('cogitaTeach.preparedLabel')}>
                        {prep.mastered >= prep.total ? `✓ ${t('cogitaTeach.preparedAll')}` : t('cogitaTeach.prepared', { n: prep.mastered, count: prep.total })}
                      </span>
                    )}
                    {locked && a !== undefined && (
                      <div className={`wsp-lock-note${ignoreLocks ? ' is-quiet' : ''}`} data-wsp-lock-note={tp.id}>
                        <span className="cg-muted">{t('cogitaWorkspace.lock.opensWhen')}</span>
                        <LockReasons reasons={a.reasons} plan={whole} onOpen={onOpen} />
                        {!ignoreLocks && <DoFirst tasks={unlockFrontier(whole.ws, done, tp.id)} plan={whole} onOpen={onOpen} />}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      {/* Auf einer Seite (Wybór nauki) gibt es keinen Weg in die Nauka — dort kein Druck. */}
      {href('arkusze') !== '#' && (
        <p className="ws-print-links">
          <a className="wk-link-btn" href={href('arkusze', ws.id, 'druk')} data-worksheet-print="">{t('cogitaWorksheet.print.open')}</a>
          <a className="wk-link-btn" href={href('arkusze', ws.id, 'druk', 'klucz')} data-worksheet-key="">{t('cogitaWorksheet.print.openKey')}</a>
        </p>
      )}
    </section>
  );
}
