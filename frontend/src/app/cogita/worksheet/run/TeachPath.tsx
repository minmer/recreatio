/**
 * 2026-12-13 (T4–T7) — „TEACH ME HOW TO SOLVE THIS TASK": der persönliche, kleinste Lernweg einer Aufgabe, im Arbeitsraum (zuerst fürs
 * Telefon). Die Aufgabe bleibt darunter eingehängt (nur verborgen): zurück ist man genau dort, wo man war — Antworten, Material, Heft,
 * Befunde liegen in `worksheet:<id>`, das der Lernweg nie berührt (er schreibt nur `teach:<arkusz>:<aufgabe>`).
 * <code>
 *   Liste      die Türme in der Reihenfolge der Voraussetzungen (Name, kurze Beschreibung, Stand), zum Wählen (alle / keine)
 *   je Turm    „Check if I know this" — der Durchgang der Weltkarte (`WorldRun`): gekonnt nach ihrer Regel
 *              „Teach me" — die kürzeste Route durch Abläufe, Erklärungen und Fragen der gebrauchten Gruppen (`TeachRoute.tsx`)
 *              „Skip" — ausgelassen, nie gekonnt
 *   geführt    ein Turm nach dem anderen (Balken, zurück, weiter, jederzeit verlassen), am Ende die Zusammenfassung und zurück
 * </code>
 */

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import type { Card } from '../../cardBasics';
import { mergePosition, type FlowPosition, type Learner } from '../../learn';
import { useCtx } from '../../ui';
import type { WsTask } from '../../workspace/workspace';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import {
  guideOf, learnedEvent, preparedOf, type Prepared, readTeachState, selectEvent, skipEvent, TEACH_POSITION, teachNeeds, teachPath, teachPosition, teachRoute,
  teachRouteId, teachRows, teachSummary, type TeachRow, type TeachStatus, type TeachTower
} from '../../workspace/teach';
import { masteryOf, teachBaseOfLib } from '../../workspace/teachLib';
import type { RunCtx } from './TaskRun';

const WorldRun = lazy(() => import('../../worldmap/WorldRun').then((m) => ({ default: m.WorldRun })));
const TeachRouteView = lazy(() => import('./TeachRoute'));

type View =
  | { readonly kind: 'list' }
  | { readonly kind: 'guide'; readonly at: number }
  | { readonly kind: 'check'; readonly tower: string; readonly back: View }
  | { readonly kind: 'teach'; readonly tower: string; readonly back: View }
  | { readonly kind: 'finish' };

/** Wer hier lernt (nur im Lernen; Vortrag zeigt den Weg nicht, die Vorschau merkt nichts). */
const learnerOf = (ctx: Pick<RunCtx, 'mode' | 'learner'>): Learner | null => (ctx.mode === 'learn' ? ctx.learner : null);

/** Die Basiskarten über einen Turm (seine Karten auf der Weltkarte: Fragen „about", Vorlagen ihres Eintrags). */
export const towerCards = (cards: readonly Card[], tower: string): Card[] =>
  cards.filter((c) => c.scope === undefined && ((c.about ?? []).includes(tower) || (c.template !== undefined && c.entity === tower)));

/** Ein Zähler, der mit jeder Änderung beim Lernenden steigt (die Beherrschung wird dann neu gerechnet). */
function useLearnerTick(learner: Learner | null): number {
  const [tick, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  return tick;
}

/** WIE VORBEREITET je Aufgabe (nur im Lernen mit Konto, nur Aufgaben mit einem Weg): gekonnte / gebrauchte Türme. */
export function usePrepared(whole: WorkspacePlan | null, cards: readonly Card[], learner: Learner | null): ReadonlyMap<string, Prepared> {
  const { lib } = useCtx();
  const tick = useLearnerTick(learner);
  return useMemo(() => {
    const out = new Map<string, Prepared>();
    if (whole === null || learner === null) return out;
    const base = teachBaseOfLib(lib);
    const mastered = masteryOf(lib, cards, learner);
    for (const p of whole.tasks) {
      if (p.task === null) continue;
      const needs = teachNeeds(whole.ws, p.task, base);
      if (needs.off) continue;
      const prep = preparedOf(teachPath(needs, base), mastered);
      if (prep.total > 0) out.set(p.id, prep);
    }
    return out;
  }, [lib, lib.revision, whole, cards, learner, tick]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Das Modell der Aufgabe für die Ansichten (auch für den Knopf und die Liste der Aufgaben). */
export function useTeach(ctx: Pick<RunCtx, 'mode' | 'learner' | 'cards' | 'whole'>, task: WsTask) {
  const { lib } = useCtx();
  const learner = learnerOf(ctx);
  const base = useMemo(() => teachBaseOfLib(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const needs = useMemo(() => teachNeeds(ctx.whole.ws, task, base), [ctx.whole.ws, task, base]);
  const tick = useLearnerTick(learner);
  const mastered = useMemo(() => masteryOf(lib, ctx.cards, learner), [lib, lib.revision, ctx.cards, learner, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { base, needs, mastered, learner };
}

/** Der Knopf „Teach me how to solve this task" — nur, wo der Weg etwas hat (und nie im Vortrag). */
export function TeachButton({ ctx, task, onOpen, hint }: { ctx: RunCtx; task: WsTask; onOpen: () => void; hint?: 'locked' | 'wrong' }) {
  const t = useT();
  const { lib } = useCtx();
  const base = useMemo(() => teachBaseOfLib(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const needs = useMemo(() => teachNeeds(ctx.whole.ws, task, base), [ctx.whole.ws, task, base]);
  const count = useMemo(() => teachPath(needs, base).towers.length, [needs, base]);
  if (ctx.mode === 'present' || count === 0) return null;
  return (
    <div className={`wsp-teach-cta${hint === undefined ? '' : ` is-${hint}`}`} data-wsp-teach-cta={hint ?? 'task'}>
      {hint !== undefined && <span className="cg-muted">{t(`cogitaTeach.hint.${hint}`)}</span>}
      <button type="button" className={hint === undefined ? 'wk-btn wk-btn-line ws-wide' : 'wk-link-btn'} onClick={onOpen} data-wsp-teach-open={task.id}>
        {t('cogitaTeach.action')}
      </button>
    </div>
  );
}

/** Der Stand eines Turms, sichtbar UND gesagt: gekonnt ✓ (voll), gelernt ◐ (Rand), übersprungen (gestrichelt), offen. */
export function StatusBadge({ status }: { status: TeachStatus }) {
  const t = useT();
  return (
    <span className={`wsp-teach-badge is-${status}`} title={t(`cogitaTeach.statusLong.${status}`)} data-wsp-teach-badge={status}>
      <span className="wsp-teach-mark" aria-hidden="true">{status === 'mastered' ? '✓' : status === 'learned' ? '◐' : status === 'skipped' ? '–' : '○'}</span>
      <span>{t(`cogitaTeach.status.${status}`)}</span>
      <span className="wsp-teach-sr">{t(`cogitaTeach.statusLong.${status}`)}</span>
    </span>
  );
}

function whyLine(t: T, tower: TeachTower, rows: readonly TeachRow[]): string {
  if (tower.needed) return t('cogitaTeach.needed');
  const names = tower.for.map((id) => rows.find((r) => r.tower.id === id)?.tower.label ?? id);
  return t('cogitaTeach.basis', { name: names.join(', ') });
}

/** DIE DREI HANDLUNGEN eines Turms. */
function TowerActions({ row, canCheck, steps, onCheck, onTeach, onSkip }: {
  row: TeachRow; canCheck: boolean; steps: number; onCheck: () => void; onTeach: () => void; onSkip: (on: boolean) => void;
}) {
  const t = useT();
  const skipped = row.status === 'skipped';
  return (
    <div className="wsp-teach-actions" role="group" aria-label={row.tower.label}>
      <button type="button" className="wk-btn wk-btn-line" disabled={!canCheck} onClick={onCheck} data-wsp-teach-check={row.tower.id}
        title={canCheck ? undefined : t('cogitaTeach.checkNoLearner')}>{t('cogitaTeach.check')}</button>
      <button type="button" className="wk-btn wk-btn-line" disabled={steps === 0} onClick={onTeach} data-wsp-teach-teach={row.tower.id}
        title={steps === 0 ? t('cogitaTeach.teachNothing') : t('cogitaTeach.teachSteps', { count: steps })}>
        {row.status === 'mastered' || row.status === 'learned' ? t('cogitaTeach.revisit') : t('cogitaTeach.teach')}
      </button>
      {row.status !== 'mastered' && (
        <button type="button" className="wk-link-btn" aria-pressed={skipped} onClick={() => onSkip(!skipped)} data-wsp-teach-skip={row.tower.id}>
          {skipped ? t('cogitaTeach.unskip') : t('cogitaTeach.skip')}
        </button>
      )}
    </div>
  );
}

/** DER LERNWEG EINER AUFGABE (über der verborgenen Aufgabe). */
export function TeachPath({ ctx, task, onClose, start = 'list' }: { ctx: RunCtx; task: WsTask; onClose: () => void; /** Wo der Weg beginnt (die Liste; „finish": die Zusammenfassung, für Prüfungen). */ start?: 'list' | 'finish' }) {
  const t = useT();
  const { lib } = useCtx();
  const { base, needs, mastered, learner } = useTeach(ctx, task);
  const ws = ctx.whole.ws;
  const posId = TEACH_POSITION(ws.id, task.id);
  /* Die Liste steht fest, solange der Weg offen ist (ein eben gekonnter Turm verschwindet nicht unter den Fingern). */
  const [path] = useState(() => teachPath(needs, base, mastered));
  const [local, setLocal] = useState<FlowPosition | undefined>(undefined);
  const keep = ctx.keep && learner !== null;
  const position = keep ? learner!.progress.positions.get(posId) : local;
  const st = useMemo(() => readTeachState(position), [position]);
  const rows = teachRows(path, mastered, st);
  const [view, setView] = useState<View>({ kind: start });
  const [guided, setGuided] = useState<string[]>([]);
  const write = (events: readonly string[]) => {
    const next = teachPosition(position, posId, events, Date.now());
    if (keep) void learner!.keepPosition(next);
    else setLocal((had) => mergePosition(had, next));
  };
  const routes = useMemo(() => new Map(path.towers.map((x) => [x.id, teachRoute(base, x.id, x.groups, needs)] as const)), [path, base, needs]);
  const rowOf = (id: string) => rows.find((r) => r.tower.id === id);
  const selectedCount = rows.filter((r) => r.selected).length;
  const actions = (row: TeachRow, back: View) => (
    <TowerActions row={row} canCheck={learner !== null} steps={routes.get(row.tower.id)?.steps.length ?? 0}
      onCheck={() => setView({ kind: 'check', tower: row.tower.id, back })} onTeach={() => setView({ kind: 'teach', tower: row.tower.id, back })}
      onSkip={(on) => write([skipEvent(row.tower.id, Date.now(), on)])} />
  );
  const backToTask = <button type="button" className="wk-link-btn" onClick={onClose} data-wsp-teach-close="">← {t('cogitaTeach.back')}</button>;

  if (view.kind === 'check') {
    const row = rowOf(view.tower);
    const cards = towerCards(ctx.cards, view.tower);
    return (
      <section className="wsp-teach" data-wsp-teach={task.id} data-wsp-teach-view="check">
        <Suspense fallback={<Loading />}>
          {learner !== null && row !== undefined && (
            <WorldRun lib={lib} learner={learner} place={view.tower} name={row.tower.label} cards={cards} onClose={() => setView(view.back)} />
          )}
        </Suspense>
      </section>
    );
  }
  if (view.kind === 'teach') {
    const row = rowOf(view.tower);
    const route = routes.get(view.tower);
    if (row === undefined || route === undefined) return null;
    return (
      <section className="wsp-teach" data-wsp-teach={task.id} data-wsp-teach-view="teach">
        <Suspense fallback={<Loading />}>
          <TeachRouteView route={route} id={teachRouteId(ws.id, task.id, view.tower)} name={row.tower.label} cards={ctx.cards} learner={learner}
            backLabel={t('cogitaTeach.routeBack')}
            onClose={(ended) => { if (ended) write([learnedEvent(view.tower, Date.now())]); setView(view.back); }} />
        </Suspense>
      </section>
    );
  }
  if (view.kind === 'finish') {
    const sum = teachSummary(rows, guided);
    return (
      <section className="wsp-teach" data-wsp-teach={task.id} data-wsp-teach-view="finish">
        {backToTask}
        <h3 className="wsp-teach-title">{t('cogitaTeach.finish.title')}</h3>
        {(['mastered', 'learned', 'skipped', 'open'] as const).map((s) => (
          <div key={s} className="wsp-teach-sum" data-wsp-teach-sum={s} data-count={sum[s].length}>
            <h4><StatusBadge status={s} /> <span className="cg-muted">{sum[s].length}</span></h4>
            {sum[s].length > 0 && <ul>{sum[s].map((x) => <li key={x.id}>{x.label}</li>)}</ul>}
          </div>
        ))}
        <p className="cg-muted">{t('cogitaTeach.finish.says')}</p>
        <button type="button" className="wk-btn ws-wide" onClick={onClose} data-wsp-teach-return="">{t('cogitaTeach.back')}</button>
      </section>
    );
  }
  if (view.kind === 'guide') {
    const id = guided[view.at];
    const row = id === undefined ? undefined : rowOf(id);
    if (row === undefined) return <section className="wsp-teach" data-wsp-teach={task.id}>{backToTask}</section>;
    const share = Math.round((100 * view.at) / Math.max(1, guided.length));
    return (
      <section className="wsp-teach" data-wsp-teach={task.id} data-wsp-teach-view="guide" data-wsp-teach-at={view.at}>
        <div className="wsp-teach-top">
          <button type="button" className="wk-link-btn" onClick={() => setView({ kind: 'list' })} data-wsp-teach-leave="">← {t('cogitaTeach.guide.leave')}</button>
          <span className="cg-muted">{t('cogitaTeach.guide.of', { n: view.at + 1, count: guided.length })}</span>
        </div>
        <span className="wsp-teach-bar" role="progressbar" aria-valuemin={0} aria-valuemax={guided.length} aria-valuenow={view.at}
          aria-label={t('cogitaTeach.guide.of', { n: view.at + 1, count: guided.length })}>
          <i ref={(el) => { if (el !== null) el.style.width = `${share}%`; }} />
        </span>
        <article className={`wsp-teach-card is-${row.status}`} data-wsp-teach-tower={row.tower.id} data-wsp-teach-status={row.status}>
          <header className="wsp-teach-head"><h3>{row.tower.label}</h3><StatusBadge status={row.status} /></header>
          <p className="cg-muted wsp-teach-why">{whyLine(t, row.tower, rows)}</p>
          {row.tower.description !== undefined && <p className="wsp-teach-desc">{row.tower.description}</p>}
          {actions(row, view)}
        </article>
        <div className="ws-actions">
          <button type="button" className="wk-btn ws-wide" onClick={() => setView(view.at + 1 >= guided.length ? { kind: 'finish' } : { kind: 'guide', at: view.at + 1 })} data-wsp-teach-next="">
            {view.at + 1 >= guided.length ? t('cogitaTeach.guide.finish') : t('cogitaTeach.guide.next')}
          </button>
          {view.at > 0 && <button type="button" className="wk-link-btn" onClick={() => setView({ kind: 'guide', at: view.at - 1 })} data-wsp-teach-prev="">{t('cogitaTeach.guide.prev')}</button>}
        </div>
      </section>
    );
  }

  /* -- Die Liste ---------------------------------------------------------------------------------------------------------- */
  const setAll = (on: boolean) => write(rows.map((r) => selectEvent(r.tower.id, Date.now(), on)));
  return (
    <section className="wsp-teach" data-wsp-teach={task.id} data-wsp-teach-view="list" data-wsp-teach-count={rows.length}>
      {backToTask}
      <h3 className="wsp-teach-title">{t('cogitaTeach.title')}</h3>
      <p className="cg-muted">{t('cogitaTeach.lede')}</p>
      {!keep && <p className="cg-muted" data-wsp-teach-local="">{t('cogitaLayers.ask.notCounted')}</p>}
      {rows.length === 0 ? <p className="cg-muted" data-wsp-teach-empty="">{t('cogitaTeach.empty')}</p> : (
        <>
          <div className="wsp-teach-select" role="group" aria-label={t('cogitaTeach.selected', { count: selectedCount })}>
            <span className="cg-muted">{t('cogitaTeach.selected', { count: selectedCount })}</span>
            <button type="button" className="wk-link-btn" onClick={() => setAll(true)} data-wsp-teach-all="">{t('cogitaTeach.selectAll')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setAll(false)} data-wsp-teach-none="">{t('cogitaTeach.selectNone')}</button>
          </div>
          <ol className="wsp-teach-list">
            {rows.map((row) => (
              <li key={row.tower.id} className={`wsp-teach-row is-${row.status}`} data-wsp-teach-tower={row.tower.id} data-wsp-teach-status={row.status} data-wsp-teach-selected={row.selected || undefined}>
                <label className="wsp-teach-pick">
                  <input type="checkbox" checked={row.selected} onChange={(e) => write([selectEvent(row.tower.id, Date.now(), e.target.checked)])} data-wsp-teach-pick={row.tower.id} />
                  <span className="wsp-teach-name">{row.tower.label}</span>
                </label>
                <StatusBadge status={row.status} />
                <p className="cg-muted wsp-teach-why">{whyLine(t, row.tower, rows)}</p>
                {row.tower.description !== undefined && <p className="wsp-teach-desc">{row.tower.description}</p>}
                {actions(row, { kind: 'list' })}
              </li>
            ))}
          </ol>
          <button type="button" className="wk-btn ws-wide" disabled={selectedCount === 0} data-wsp-teach-start=""
            onClick={() => { const g = guideOf(rows); setGuided(g); setView(g.length === 0 ? { kind: 'finish' } : { kind: 'guide', at: 0 }); }}>
            {t('cogitaTeach.start', { count: selectedCount })}
          </button>
        </>
      )}
      <button type="button" className="wk-btn wk-btn-line ws-wide" onClick={onClose} data-wsp-teach-return="">{t('cogitaTeach.back')}</button>
    </section>
  );
}

