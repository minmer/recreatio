/**
 * 2026-12-22 — THE TASK LIST over the bench (order §5, §9.1; ledger S4, S5): opened from the task line, over at most half of the bench
 * (the object keeps the rest; a tap on the object closes it). As a list or as the tree of what needs what. Done tasks with ✓ can be
 * opened again; the present one is unfolded with what it is about, what must be fulfilled and what already is; open and locked ones
 * stay readable, a locked one with its reason. The brief stands on top, the deliverable is the last entry.
 */

import { useLayoutEffect, useRef, useState } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon, type IconName } from '../../../../ui/icons';
import type { Verdict } from '../benchTypes';
import { taskTree, type TaskLineModel, type TaskLineTask } from './taskModel';

const VERDICT_ICON: Readonly<Record<Verdict, IconName>> = { right: 'check', close: 'dots', wrong: 'x', notYet: 'clock', notJudged: 'minus' };

export function TaskList({ model, onClose }: { readonly model: TaskLineModel; readonly onClose: () => void }) {
  const t = useT();
  const [tree, setTree] = useState(false);
  const rows = tree ? taskTree(model.tasks) : model.tasks.map((task) => ({ task, depth: 0 }));
  /* the present task stands whole in view (its Check and Help too), its title never scrolled away */
  const body = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const b = body.current;
    const open = b?.querySelector('[data-bn-task-unfolded]');
    const row = open?.closest('[data-bn-task]');
    if (b === null || b === undefined || open === null || open === undefined || row === null || row === undefined) return;
    const br = b.getBoundingClientRect();
    const below = open.getBoundingClientRect().bottom - br.bottom;
    if (below > 0) b.scrollTop += Math.min(below, row.getBoundingClientRect().top - br.top);
  }, [tree, model.current]);
  return (
    <section className="bn-tasks" aria-label={t('bench.tasks.title')} data-bn-tasks={tree ? 'tree' : 'list'}>
      <div className="bn-tasks-head">
        <span className="bn-ask-title">{t('bench.tasks.title')}</span>
        <span className="bn-switch" role="group" aria-label={t('bench.tasks.view')}>
          <button type="button" className="bn-icon" aria-pressed={!tree} onClick={() => setTree(false)} aria-label={t('bench.tasks.asList')} title={t('bench.tasks.asList')} data-bn-tasks-list=""><Icon name="list" /></button>
          <button type="button" className="bn-icon" aria-pressed={tree} onClick={() => setTree(true)} aria-label={t('bench.tasks.asTree')} title={t('bench.tasks.asTree')} data-bn-tasks-tree=""><Icon name="branch" /></button>
        </span>
        <button type="button" className="bn-icon" onClick={onClose} aria-label={t('bench.close')} title={t('bench.close')}><Icon name="down" /></button>
      </div>
      <div ref={body} className="bn-tasks-body">
        {model.brief !== undefined && model.brief !== null && model.brief !== '' && <p className="bn-brief" data-bn-brief="">{model.brief}</p>}
        <ol className="bn-task-rows">
          {rows.map(({ task, depth }) => <TaskRow key={task.id} task={task} depth={depth} n={model.tasks.indexOf(task) + 1} now={task.id === model.current} model={model} />)}
          {model.result !== undefined && model.result !== null && (
            <li className="bn-task is-result">
              <button type="button" className="bn-task-row" onClick={model.result.open} data-bn-result=""><Icon name="file" /><span className="bn-task-title">{model.result.label}</span></button>
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}

function TaskRow({ task, depth, n, now, model }: { readonly task: TaskLineTask; readonly depth: number; readonly n: number; readonly now: boolean; readonly model: TaskLineModel }) {
  const t = useT();
  const glyph: IconName = task.state === 'done' ? 'check' : task.state === 'locked' ? 'lock' : now ? 'play' : 'dots';
  const stateWord = task.state === 'done' ? t('bench.tasks.done') : task.state === 'locked' ? t('bench.tasks.locked') : now ? t('bench.tasks.now') : t('bench.tasks.openState');
  return (
    <li className={`bn-task is-${task.state}${now ? ' is-now' : ''} is-depth-${Math.min(depth, 4)}`} data-bn-task={task.id} data-bn-task-state={now ? 'now' : task.state}>
      <button type="button" className="bn-task-row" aria-current={now ? 'step' : undefined} aria-disabled={task.state === 'locked' ? true : undefined}
        onClick={() => model.open(task.id)} data-bn-task-open={task.id}>
        <span className="bn-task-n">{n}</span>
        <span className="bn-task-title">{task.title}</span>
        {task.kind !== undefined && <span className="bn-task-kind">{task.kind}</span>}
        <span className="bn-task-glyph" title={stateWord}><Icon name={glyph} label={stateWord} /></span>
      </button>
      {task.state === 'locked' && task.why !== undefined && task.why !== '' && <p className="bn-task-why" data-bn-task-why="">{task.why}</p>}
      {now && (
        <div className="bn-task-open" data-bn-task-unfolded="">
          <p className="bn-task-text">{task.text}</p>
          {(task.goals ?? []).length > 0 && (
            <ul className="bn-goals">
              {(task.goals ?? []).map((g) => {
                const word = g.verdict === null ? t('bench.verdict.notYet') : t(`bench.verdict.${g.verdict}`);
                return (
                  <li key={g.id} className={`bn-goal is-${g.verdict ?? 'notYet'}${g.grey === true ? ' is-grey' : ''}`} data-bn-goal={g.id} data-bn-verdict={g.verdict ?? 'none'}>
                    <span className="bn-goal-mark"><Icon name={VERDICT_ICON[g.verdict ?? 'notYet']} label={g.grey === true ? t('bench.verdict.changed') : word} /></span>
                    <span className="bn-goal-label">{g.label}{g.bonus === true && <span className="bn-plus">{t('bench.tasks.bonus')}</span>}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="bn-ask-row">
            {model.check !== undefined && model.check !== null && task.state !== 'done' && (
              <button type="button" className="bn-chip is-go" onClick={model.check} data-bn-check=""><Icon name="check" /><span className="bn-chip-word">{t('bench.tasks.check')}</span></button>
            )}
            {model.help !== undefined && model.help !== null && !task.alone && (
              <button type="button" className="bn-chip" onClick={model.help} data-bn-task-help=""><Icon name="info" /><span className="bn-chip-word">{t('bench.help')}</span></button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
