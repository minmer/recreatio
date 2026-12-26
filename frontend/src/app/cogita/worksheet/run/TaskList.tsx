/**
 * 2026-12-13 — DIE AUFGABEN EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §3, §8 P1): der Überblick wie bisher
 * (Phasen in der Farbe ihres Zwecks, „Dalej", Druck), dazu der Graph — eine zu Aufgabe bleibt sichtbar und sagt, was fehlt und was
 * zuerst zu tun ist (`unlockFrontier`). Ein alter Arkusz sieht genau aus wie bisher (Geschichte, gemeinsame Daten, Legende).
 *
 * 2026-12-13 (U, Eigentümer: „zu viel Information — ein Zeichen statt dessen; innen durch Klappen vereinfachen") — EIN Knopf
 * (Beginnen / Weiter / Noch einmal); der Auftrag zugeklappt auf Rolle + eine Zeile; jede Phase eine Klappe (beim ersten Mal die Phase
 * der nächsten Aufgabe, danach die zuletzt aufgeklappte, `Fold.tsx`); je Aufgabe Nummer, Titel und EIN Zeichen (erledigt ✓, begonnen ◐,
 * bereit ○, zu 🔒) — Schritte, „k z n gotowe" und die Gründe einer Sperre stehen im Hinweis am Zeiger und in der Aufgabe selbst
 * (`TaskRun` zeigt einer zu Aufgabe, was fehlt und was zuerst); die Legende der Farben hinter ⓘ.
 */

import { useContext, useMemo, useState, type ReactNode } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Markup, useCtx } from '../../ui';
import { briefOf } from '../../workspace/workspace';
import { askedItems, type WorkspacePlan, type WsTaskPlan } from '../../workspace/workspacePlan';
import type { TaskLevel, TaskStanding } from '../../workspace/taskLevels';
import type { WorkspaceProgress, WorkspaceState } from '../../workspace/workspaceState';
import { LevelMark } from '../../../ui/LevelMark';
import { levelWord } from './levelWords';
import { StateGlyph, type GlyphState } from './bits';
import { Fold, OpenStoreContext, useFolds } from './Fold';
import { hasMap, TaskMap, WsMarkup, wsPlain } from './LabBits';
import { PurposeLegend, SharedData } from './sheetBits';

export interface TaskListProps {
  /** Was gezeigt wird (mit `phase`: nur diese Phase). */
  readonly plan: WorkspacePlan;
  /** Der ganze Raum (Graph, Stand) — die Gründe einer Sperre zeigt seit U die Aufgabe selbst. */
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
  /** 2026-12-26 — die Stufe je erledigter Aufgabe und die des Ganzen (die seiner schwächsten). */
  readonly standings?: { readonly tasks: ReadonlyMap<string, TaskStanding>; readonly lab: 0 | TaskLevel } | null;
  /** 2026-12-13 (U) — die zuletzt geöffnete Aufgabe (markiert). */
  readonly last?: string | null;
  /** 2026-12-13 (L2) — das Ergebnis öffnen (Knoten „Ergebnis" der Karte). */
  readonly onResult?: () => void;
  /** 2026-12-26 — everything is done: the way on, where the list is the last page (`LabAfter.tsx`: the learner's next step). */
  readonly after?: ReactNode;
}

/** 2026-12-13 (L2) — Karte oder Liste (gemerkt in der Gruppe "view"; ein neuer Raum mit Abhängigkeiten beginnt mit der Karte). */
export type TaskView = 'map' | 'list';

/** Wie viele Fragen eine Aufgabe stellt (die alten Stufen und der neue Inhalt). */
const askedCount = (p: WsTaskPlan): number => askedItems(p).length;

/** Hat der Lernende in dieser Aufgabe schon etwas getan (eine Antwort, ein Hinweis)? */
const begun = (state: WorkspaceState, id: string): boolean => (state.hints.get(id) ?? 0) > 0 || [...state.marks.keys()].some((k) => k.startsWith(`${id}|`));

export function TaskList({ plan, whole, state, progress, keep, ignoreLocks, onOpen, onBrief, prepared, standings = null, last = null, onResult, after }: TaskListProps) {
  const t = useT();
  const { href } = useCtx();
  const ws = plan.ws;
  const done = state.done;
  const nextPlan = progress.next === null ? undefined : plan.tasks.find((p) => p.id === progress.next);
  const first = plan.tasks.find((p) => p.answerable && (ignoreLocks || progress.tasks.get(p.id)?.state !== 'locked'));
  const brief = briefOf(ws);
  const startedTasks = plan.tasks.filter((p) => done.has(p.id)).length;
  const phases = plan.ws.phases.filter((phase) => plan.tasks.some((p) => p.phase?.id === phase.id));
  const hasBrief = ws.extended && brief !== null && (brief.role !== undefined || brief.objective !== undefined);
  const keys = [...phases.map((p) => `phase:${p.id}`), ...(hasBrief ? ['brief'] : [])];
  /* Das erste Mal: die Phase der nächsten (sonst der ersten offenen) Aufgabe. */
  const startPhase = (nextPlan ?? first)?.phase?.id;
  const folds = useFolds('zadania', keys, startPhase === undefined ? null : `phase:${startPhase}`);
  const store = useContext(OpenStoreContext);
  const mapped = useMemo(() => hasMap(whole.ws), [whole.ws]);
  const [view, setView] = useState<TaskView>(() => (store?.get('view')?.key === 'list' ? 'list' : 'map'));
  const asMap = mapped && view === 'map';
  const pick = (v: TaskView) => { setView(v); store?.put('view', v); };

  /* EIN Knopf: weiter mit der nächsten Aufgabe — sonst beginnen — und am Ende noch einmal. */
  const primary = nextPlan !== undefined
    ? <button type="button" className="wk-btn ws-wide" onClick={() => onOpen(nextPlan.id)} data-worksheet-next={nextPlan.id}>
      <Icon name="play" />{startedTasks === 0 && done.size === 0 ? t('cogitaWorksheet.run.start') : t('cogitaWorksheet.run.continue', { n: nextPlan.n })}</button>
    : progress.finished
      ? first !== undefined && <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={() => onOpen(first.id)} data-worksheet-again=""><Icon name="refresh" />{t('cogitaWorksheet.run.again')}</button>
      : first !== undefined && <button type="button" className="wk-btn ws-wide" onClick={() => onOpen(first.id)}><Icon name="play" />{t('cogitaWorksheet.run.start')}</button>;

  return (
    <section className="wsp-pane" data-wsp-pane="zadania">
      <header className="ws-head wsp-list-head">
        <h2 className="ws-title">{ws.name}</h2>
        {(!ws.extended || ws.phases.length > 1) && (
          <details className="wsp-info" data-wsp-legend="">
            <summary aria-label={t('cogitaWorksheet.purpose.legend')} title={t('cogitaWorksheet.purpose.legend')}><Icon name="info" /></summary>
            <div className="wsp-info-pop"><PurposeLegend /></div>
          </details>
        )}
        {mapped && (
          <span className="wsp-view-switch" role="group" aria-label={t('cogitaWorkspace.lab.map.view')} data-wsp-view={view}>
            <button type="button" className="wsp-icon-btn" aria-pressed={view === 'map'} title={t('cogitaWorkspace.lab.map.asMap')} aria-label={t('cogitaWorkspace.lab.map.asMap')} onClick={() => pick('map')} data-wsp-view-btn="map"><Icon name="map" /></button>
            <button type="button" className="wsp-icon-btn" aria-pressed={view === 'list'} title={t('cogitaWorkspace.lab.map.asList')} aria-label={t('cogitaWorkspace.lab.map.asList')} onClick={() => pick('list')} data-wsp-view-btn="list"><Icon name="list" /></button>
          </span>
        )}
        {ws.subject !== undefined && <p className="cg-muted ws-subject">{ws.subject}</p>}
      </header>
      {/* Ein alter Arkusz: seine Geschichte und seine Daten wie bisher. Ein neuer: der Kern des Auftrags, zugeklappt (ganz im Reiter „Zlecenie"). */}
      {!ws.extended && ws.story !== undefined && <div className="ws-story"><Markup text={ws.story} /></div>}
      {!ws.extended && <SharedData data={ws.data} />}
      {hasBrief && brief !== null && (
        <Fold folds={folds} id="brief" className="wsp-brief-short" data={{ 'data-wsp-brief-short': '' }}
          summary={<span className="wsp-brief-line">
            {brief.role !== undefined && <strong className="wsp-role">{t('cogitaWorkspace.brief.youAre', { role: brief.role })}</strong>}
            {brief.objective !== undefined && <span className="wsp-objective-line">{wsPlain(brief.objective, ws)}</span>}
          </span>}>
          {brief.objective !== undefined && <div className="wsp-objective"><WsMarkup text={brief.objective} ws={ws} inline /></div>}
          {onBrief !== undefined && <button type="button" className="wk-link-btn" onClick={onBrief} data-wsp-to-brief="">{t('cogitaWorkspace.brief.readAll')}</button>}
        </Fold>
      )}
      <div className="ws-cta">
        {progress.finished && <p className="ws-finished" role="status" data-worksheet-done="">{t('cogitaWorksheet.run.finished')}</p>}
        {standings !== null && standings.lab !== 0 && <p className="wsp-lab-level" data-wsp-lab-level={standings.lab}>{t('bench.level.lab')} <LevelMark level={standings.lab} label={levelWord(standings.lab, t)} shown /></p>}
        {/* Auf der Karte öffnet die Karte der gewählten Aufgabe — kein zweiter „Beginnen" darüber. */}
        {(!asMap || progress.finished) && primary}
        {!keep && <p className="cg-muted">{t('cogitaLayers.ask.notCounted')}</p>}
      </div>
      {progress.finished && after}
      {asMap && <TaskMap plan={plan} whole={whole} state={state} progress={progress} ignoreLocks={ignoreLocks} initial={last} standings={standings?.tasks ?? null} onOpen={onOpen} {...(onResult === undefined ? {} : { onResult })} {...(prepared === undefined ? {} : { prepared })} />}
      {!asMap && phases.map((phase) => {
        const tasks = plan.tasks.filter((p) => p.phase?.id === phase.id);
        const doneHere = tasks.filter((p) => done.has(p.id)).length;
        return (
          <Fold key={phase.id} folds={folds} id={`phase:${phase.id}`} className={`ws-phase ws-purpose-${phase.purpose}`}
            data={{ 'data-worksheet-phase': phase.id, 'data-purpose': phase.purpose }}
            summary={<>
              <span className="ws-chip">{t(`cogitaWorksheet.purpose.${phase.purpose}`)}</span>
              <span className="wsp-fold-name">{phase.name}</span>
              <span className="wsp-count" title={t('cogitaWorkspace.list.doneOf', { done: doneHere, count: tasks.length })}>
                {doneHere === tasks.length ? <StateGlyph state="done" label={t('cogitaWorkspace.list.doneOf', { done: doneHere, count: tasks.length })} /> : `${doneHere}/${tasks.length}`}
              </span>
            </>}>
            {phase.intro !== undefined && <div className="ws-intro"><WsMarkup text={phase.intro} ws={ws} /></div>}
            <ol className="ws-tasks">
              {tasks.map((tp) => {
                const a = progress.tasks.get(tp.id);
                const isDone = done.has(tp.id);
                const locked = !isDone && a?.state === 'locked';
                const can = tp.answerable;
                const count = askedCount(tp);
                const prep = prepared?.get(tp.id);
                const glyph: GlyphState = isDone ? 'done' : locked ? (ignoreLocks ? 'ready' : 'locked') : begun(state, tp.id) ? 'progress' : 'ready';
                const stateText = !can ? t('cogitaWorksheet.run.noQuestions') : isDone ? t('cogitaWorkspace.list.done') : locked ? t('cogitaWorkspace.list.lockedSays')
                  : count === 0 ? t('cogitaWorkspace.list.read') : t('cogitaWorksheet.run.steps', { count });
                const prepText = prep === undefined ? null : prep.mastered >= prep.total ? `✓ ${t('cogitaTeach.preparedAll')}` : t('cogitaTeach.prepared', { n: prep.mastered, count: prep.total });
                const title = tp.task?.title || t('cogitaWorksheet.taskN', { n: tp.n });
                const level = standings?.tasks.get(tp.id)?.level ?? 0;
                return (
                  <li key={tp.id} value={tp.n} data-wsp-task-state={isDone ? 'done' : locked ? 'locked' : 'available'}>
                    <button type="button" className={`ws-task-row${locked ? ' is-locked' : ''}${last === tp.id ? ' is-last' : ''}`} disabled={!can} onClick={() => onOpen(tp.id)}
                      title={prepText === null ? stateText : `${stateText} · ${prepText}`} data-worksheet-task={tp.id} data-done={isDone || undefined} data-locked={locked || undefined}
                      data-wsp-last={last === tp.id || undefined} {...(prep === undefined ? {} : { 'data-wsp-prepared': `${prep.mastered}/${prep.total}` })}>
                      <span className="ws-task-n">{tp.n}</span>
                      <span className="ws-task-title">{title}</span>
                      {level !== 0 && <LevelMark level={level} label={levelWord(level, t)} />}
                      <StateGlyph state={glyph} label={stateText} />
                    </button>
                  </li>
                );
              })}
            </ol>
          </Fold>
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
