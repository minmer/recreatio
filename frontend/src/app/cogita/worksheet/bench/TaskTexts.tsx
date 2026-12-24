/**
 * 2026-12-24 (SCREEN-ORDER §10.5) — THE TEXT ITEMS OF A TASK'S CONTENT ON THE BENCH, with the checked values put in: what explains
 * (a conclusion once the task is done), each with its picture — shown with the question, as `ReadRise` does. The words are chosen by
 * `taskTextItems` and the task line's words by `taskText` (both in sheetWords.ts, pure).
 */

import { useMemo } from 'react';
import { useT } from '../../../core/i18n';
import { resourceAvailability } from '../../workspace/workspaceGraph';
import type { WsTaskPlan } from '../../workspace/workspacePlan';
import { withFindings } from '../../workspace/workspaceState';
import { PictureView, WsMarkup } from '../run/LabBits';
import type { RunCtx } from '../run/TaskRun';
import { taskTextItems } from './sheetWords';

/** THE TEXT ITEMS OF A TASK'S CONTENT, with their pictures and the checked values (nothing when it has none). */
export function TaskContentTexts({ ctx, task, done = false }: { readonly ctx: RunCtx; readonly task: WsTaskPlan; readonly done?: boolean }) {
  const t = useT();
  const ws = ctx.whole.ws;
  const avail = useMemo(() => resourceAvailability(ws, ctx.state.done), [ws, ctx.state.done]);
  const items = taskTextItems(task, done);
  if (items.length === 0) return null;
  return (
    <div className="wsb-task-texts" data-wsb-task-texts={items.length}>
      {items.map((c) => {
        const body = c.text === '' ? null : <WsMarkup text={withFindings(c.text, ctx.whole, ctx.state, '…')} ws={ws} avail={avail} />;
        const pic = c.image === undefined ? null : <PictureView picture={c.image} />;
        return c.role === 'conclusion'
          ? <div key={c.key} className="wsp-conclusion" data-wsp-conclusion=""><strong>{t('cogitaWorkspace.run.conclusion')}</strong>{pic}{body}</div>
          : <div key={c.key} className="wsp-text">{pic}{body}</div>;
      })}
    </div>
  );
}
