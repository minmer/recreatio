/**
 * THE ONE REVIEW QUEUE (2026-12-23) — everything an import proposed and the author has not checked yet, structure by structure,
 * sermon by sermon, with progress („62 zostało w Rekolekcje 2026"); accept per field or per sermon. Also what still needs work:
 * deliveries without coverage, open notes „do poprawki". `at`: a structure, a text or a delivery to start at; ◀ ▶ step through
 * (`reviewPath`). The marks are those of C56 (`proposals.ts`); checking is `checkedPatch`, nothing new is stored.
 */

import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { useT, type T } from '../../../core/i18n';
import { IMPROVE_KINDS, itemsOf, kindOf, str, type LibEntry } from '../../../library/libraryKinds';
import { isContextItem } from '../context';
import { dateWords } from '../../sermon';
import { patchNode } from '../../work/workModel';
import { reviewPath, sermonPath, structurePath } from '../modes';
import { viewPath } from '../../../routes';
import { Loading } from '../../../ui/Loading';
import { useWritings } from '../../../cogita/boards/bases';
import { sheetLook } from '../passages/check/checkModel';
import { useCardsWaiting } from '../passages/check/Waiting';
import { checkedPatch } from '../proposals';
import type { SermonDesk } from '../useSermonDesk';
import { inCheck, proposedValue, reviewQueue, stopIndex, stopsOf, tasksLeft, type ReviewStop, type ReviewTask } from './reviewModel';

/* 2026-12-28 — a sermon with boards and passages is checked step by step */
const SermonCheck = lazy(() => import('../passages/check/SermonCheck'));

const fieldName = (kind: string, field: string): string => kindOf(kind)?.fields.find((f) => f.key === field)?.label ?? field;

function entryName(entry: LibEntry, t: T): string {
  if (entry.kind === 'delivery') {
    const date = str(entry.data, 'date');
    return t('sermonHome.review.delivery', { when: [date === '' ? '' : dateWords(date, t.lang), str(entry.data, 'occasion')].filter((x) => x !== '').join(' · ') || '—' });
  }
  if (entry.kind === 'node') return t('sermonHome.review.node', { title: str(entry.data, 'title') || t('common.untitled') });
  if (entry.kind === 'project') return t('sermonHome.review.project');
  return t('sermonHome.review.text');
}

export function ReviewQueue({ desk, at }: { desk: SermonDesk; at: string }) {
  const t = useT();
  const id = desk.library.libraryId;
  const cards = useCardsWaiting(desk.sermons);
  const groups = reviewQueue(desk.sermons, desk.structures, sheetLook(desk.store, useWritings()), cards);
  const stops = stopsOf(groups);
  const left = tasksLeft(groups);
  /* Progress of this sitting: what was left when the queue opened. */
  const start = useRef(left);
  if (left > start.current) start.current = left;
  const done = start.current - left;

  /* a sermon that is being checked stays until one goes on, also when its last answer took it out of the queue */
  const [pin, setPin] = useState<{ readonly at: string; readonly stop: ReviewStop; readonly index: number } | null>(null);
  const found = stops[stopIndex(stops, pin?.at === at ? pin.stop.id : at)];
  const kept = pin !== null && pin.at === at && found?.id !== pin.stop.id ? pin : null;
  const checking = kept === null && found?.sermon != null && found.tasks.some(inCheck) ? found : null;
  useEffect(() => { if (checking !== null && (pin?.at !== at || pin.stop.id !== checking.id)) setPin({ at, stop: { ...checking, tasks: [] }, index: stops.indexOf(checking) }); });

  if (stops.length === 0 && kept === null) {
    return (
      <div className="sr-queue" data-review-left="0">
        <p className="sh-crumbs"><a className="wk-link" href={viewPath('scriptorium', id)}>{t('workshop.queue.back')}</a></p>
        <p className="wk-note">{t('sermonHome.review.nothing')}</p>
      </div>
    );
  }
  const index = kept === null ? stops.indexOf(found!) : Math.min(kept.index, stops.length);
  const stop = kept?.stop ?? found!;
  const prev = stops[index - 1];
  const next = kept === null ? stops[index + 1] : stops[index];
  const inSteps = kept !== null || checking !== null || pin?.stop.id === stop.id;
  const nameOf = (s: ReviewStop): string => (s.sermon !== null ? s.sermon.title || t('common.untitled') : str(s.structure?.project.data ?? {}, 'title') || t('common.untitled'));

  const save = async (entry: LibEntry, what?: { field?: string; list?: string; id?: string }, then?: string) => {
    const live = desk.store.get(entry.id) ?? entry;
    const ok = await desk.save([patchNode(live, checkedPatch(live.kind, live.data, what))]);
    if (ok && then !== undefined) window.location.hash = reviewPath(id, then);
  };
  const acceptStop = async () => {
    const entries = [...new Map(stop.tasks.filter((x) => (x.kind === 'field' || x.kind === 'item') && !inCheck(x)).map((x) => [x.entry.id, desk.store.get(x.entry.id) ?? x.entry])).values()];
    const ok = await desk.save(entries.map((e) => patchNode(e, checkedPatch(e.kind, e.data))), t('sermonHome.review.accepted'));
    if (ok && next !== undefined) window.location.hash = reviewPath(id, next.id);
  };
  const proposals = stop.tasks.filter((x) => (x.kind === 'field' || x.kind === 'item') && !inCheck(x));
  const live = stop.sermon === null ? null : desk.byId.get(stop.sermon.id) ?? stop.sermon;
  const work = stop.tasks.filter((x) => x.kind === 'coverage' || x.kind === 'note');

  return (
    <div className="sr-queue" data-review-left={left} data-review-stop={stop.id}>
      <p className="sh-crumbs"><a className="wk-link" href={viewPath('scriptorium', id)}>{t('workshop.queue.back')}</a></p>
      <header className="sr-head">
        <h2 className="wk-h2">{t('sermonHome.review.title')}</h2>
        <p className="sr-progress-words" role="status">{t('sermonHome.review.left', { count: left })}{done > 0 ? ` · ${t('sermonHome.review.done', { count: done })}` : ''}</p>
        <progress className="sr-progress" max={Math.max(1, start.current)} value={done} aria-label={t('sermonHome.review.progress')} />
      </header>

      <details className="sr-groups">
        <summary className="wk-link-btn">{t('sermonHome.review.where', { count: groups.length })}</summary>
        <ul className="sr-group-list">
          {groups.map((g) => (
            <li key={g.structure?.project.id ?? 'singles'}>
              <a className={g.stops.includes(stop) ? 'sr-group is-on' : 'sr-group'} href={reviewPath(id, g.stops[0]!.id)}>
                {t('sermonHome.review.leftIn', { count: g.left, where: g.structure === null ? t('sermonHome.cycles.singles') : str(g.structure.project.data, 'title') || t('common.untitled') })}
              </a>
            </li>
          ))}
        </ul>
      </details>

      <nav className="sr-step" aria-label={t('sermonHome.review.step')}>
        {prev === undefined ? <span className="wk-btn wk-btn-small wk-btn-line is-off" aria-disabled="true">{t('sermonHome.review.prev')}</span>
          : <a className="wk-btn wk-btn-small wk-btn-line" href={reviewPath(id, prev.id)} rel="prev" data-review-prev="">{t('sermonHome.review.prev')}</a>}
        <span className="sr-step-at">{t('sermonHome.review.stop', { n: index + 1, count: Math.max(index + 1, stops.length) })}</span>
        {next === undefined ? <span className="wk-btn wk-btn-small wk-btn-line is-off" aria-disabled="true">{t('sermonHome.review.next')}</span>
          : <a className="wk-btn wk-btn-small wk-btn-line" href={reviewPath(id, next.id)} rel="next" data-review-next="">{t('sermonHome.review.next')}</a>}
      </nav>

      <section className="sr-stop" aria-label={nameOf(stop)}>
        <p className="sh-row-meta">{stop.structure === null ? t('sermonHome.cycles.singles') : <a className="wk-link" href={structurePath(id, stop.structure.project.id)}>{str(stop.structure.project.data, 'title') || t('common.untitled')}</a>}</p>
        <h3 className="sr-stop-title">
          {stop.sermon !== null ? <a href={sermonPath(id, stop.sermon.id)}>{nameOf(stop)}</a> : nameOf(stop)}
        </h3>
        {stop.sermon !== null && stop.sermon.date !== '' && <p className="sh-row-meta">{dateWords(stop.sermon.date, t.lang)}</p>}
        {inSteps && live !== null ? (
          <Suspense fallback={<Loading label={t('common.loading')} />}>
            <SermonCheck key={live.id} desk={desk} sermon={live} restLeft={proposals.length + work.length} rest={rest()} next={next === undefined ? null : reviewPath(id, next.id)} />
          </Suspense>
        ) : rest()}
      </section>
    </div>
  );

  function rest() {
    return (
      <>
        {proposals.length > 0 && (
          <>
            <div className="sr-acts">
              <span className="sh-mark" data-status="check">{t('sermonHome.review.proposals', { count: proposals.length })}</span>
              {desk.library.writes && <button type="button" className="wk-btn wk-btn-small" onClick={() => void acceptStop()} data-review-accept-all="">{stop.sermon !== null ? t('sermonHome.review.acceptSermon') : t('sermonHome.review.acceptStructure')}</button>}
            </div>
            <ul className="sr-tasks">
              {proposals.map((task, i) => <TaskRow key={`${task.entry.id}-${task.field ?? task.list}-${task.item ?? ''}-${i}`} desk={desk} task={task} onCheck={(what) => void save(task.entry, what)} />)}
            </ul>
          </>
        )}
        {work.length > 0 && (
          <>
            <h4 className="sh-sub">{t('sermonHome.review.work')}</h4>
            <ul className="sr-tasks">
              {work.map((task, i) => (
                <li key={`${task.entry.id}-${task.kind}-${i}`} className="sr-task" data-task={task.kind}>
                  {task.kind === 'coverage' ? (
                    <>
                      <span className="sr-task-what">{entryName(task.entry, t)}</span>
                      <span className="sr-task-value">{t('sermonHome.review.noCoverage')}</span>
                      {stop.sermon !== null && <a className="wk-link" href={sermonPath(id, stop.sermon.id, 'plan', null, task.entry.id)}>{t('sermonHome.review.markPlan')}</a>}
                    </>
                  ) : (
                    <>
                      <span className="sr-task-what">{[IMPROVE_KINDS.find((k) => k.value === task.note?.kind)?.label ?? task.note?.kind ?? '', task.note?.point ?? ''].filter((x) => x !== '').join(' · ')}</span>
                      <span className="sr-task-value">{task.note?.text}</span>
                      {stop.sermon !== null && <a className="wk-link" href={sermonPath(id, stop.sermon.id, 'tafla', task.note?.point || null)}>{t('sermonHome.review.openNote')}</a>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </>
    );
  }
}

function TaskRow({ desk, task, onCheck }: { desk: SermonDesk; task: ReviewTask; onCheck: (what: { field?: string; list?: string; id?: string }) => void }) {
  const t = useT();
  const value = proposedValue(task);
  const what = task.kind === 'field' ? fieldName(task.entry.kind, task.field ?? '') : t('sermonHome.review.item', { list: task.list === 'corrections' && itemsOf(task.entry.data, 'corrections').some((c) => str(c, 'id') === task.item && isContextItem(c)) ? t('sermonPage.context.title') : fieldName(task.entry.kind, task.list ?? '') });
  return (
    <li className="sr-task" data-task={task.kind} data-task-field={task.field ?? task.list ?? ''}>
      <span className="sr-task-what">{entryName(task.entry, t)} · {what}</span>
      {value !== '' && <span className="sr-task-value">{value}</span>}
      {desk.library.writes && (
        <button type="button" className="wk-btn wk-btn-small wk-btn-line" data-review-check=""
          onClick={() => onCheck(task.kind === 'field' ? { field: task.field } : { list: task.list, id: task.item })}>{t('sermonHome.review.check')}</button>
      )}
    </li>
  );
}
