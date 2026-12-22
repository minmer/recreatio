/**
 * 2026-12-22 — THE TASK LINE (order §5 row 3, §9.1; ledger F4, S4): one row under the object — dots for all tasks (filled = done, ring =
 * now), "2 of 3 works" where something is measured, the task in one or two lines (one on a phone on its side), and on the right the
 * calculator (package CALC fills the slot) and Help — or Next as soon as the task is done. A tap on the line opens the task list.
 */

import type { ReactNode } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { TaskLineModel } from './taskModel';

export interface TaskLineProps {
  readonly model: TaskLineModel;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly calc?: ReactNode;
}

export function TaskLine({ model, open, onToggle, calc }: TaskLineProps) {
  const t = useT();
  const now = model.tasks.find((x) => x.id === model.current) ?? null;
  const n = now === null ? 0 : model.tasks.indexOf(now) + 1;
  const works = model.works ?? null;
  return (
    <div className="bn-line" data-bn-line={model.current ?? ''}>
      <button type="button" className="bn-line-task" aria-expanded={open} onClick={onToggle}
        aria-label={now === null ? t('bench.tasks.open') : t('bench.tasks.nowOf', { n, count: model.tasks.length, text: now.text })} data-bn-line-open="">
        <span className="bn-dots" aria-hidden="true">
          {model.tasks.map((x) => <span key={x.id} className={`bn-dot is-${x.id === model.current ? 'now' : x.state}`} />)}
        </span>
        {works !== null && works.all > 0 && (
          <span className={`bn-works${works.ok >= works.all ? ' is-all' : ''}`} data-bn-works={`${works.ok}/${works.all}`}>
            {t('bench.tasks.works', { ok: works.ok, count: works.all })}{(works.plus ?? 0) > 0 && <span className="bn-plus">{t('bench.tasks.plus', { n: works.plus ?? 0 })}</span>}
          </span>
        )}
        <span className="bn-line-text">{now?.text ?? t('bench.tasks.none')}</span>
      </button>
      {calc !== undefined && calc !== null && <span className="bn-line-calc" data-bn-calc-slot="">{calc}</span>}
      {model.next !== undefined && model.next !== null ? (
        <button type="button" className="bn-line-btn is-next" onClick={model.next} data-bn-next=""><Icon name="next" /><span>{t('bench.next')}</span></button>
      ) : model.help !== undefined && model.help !== null ? (
        <button type="button" className="bn-line-btn" onClick={model.help} data-bn-help=""><Icon name="info" /><span>{t('bench.help')}</span></button>
      ) : null}
    </div>
  );
}
