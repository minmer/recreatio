/** 2026-12-21 — the lab tasks of a worksheet, in its order: the questions that stand on a workbench. */

import { benchTask } from '../../benchSign';
import type { InteractiveSpec } from '../../interactive';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { runItems } from './taskRunModel';

export const labsOf = (whole: WorkspacePlan): { readonly key: string; readonly question: string; readonly spec: InteractiveSpec }[] =>
  whole.tasks.flatMap((p) => runItems(p, 'steps')).flatMap((c) => {
    if (c.kind !== 'question' || c.card == null || c.card.answer.form !== 'interactive') return [];
    const spec = c.card.answer as InteractiveSpec;
    return benchTask(spec) ? [{ key: c.key, question: c.question, spec }] : [];
  });
