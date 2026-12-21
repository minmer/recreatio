/**
 * 2026-12-21 — AFTER A LAB WORKSHEET (the result is handed in): what the learner built on the bench of this worksheet, laid over the
 * author's solution (`SceneExplain`: one possible reading of a text, one possible build — not a key), with three questions to think
 * about; and the WORKSHOP („Pracownia"): the same bench with the kit's whole box, no goal and nothing graded — what is built there
 * is kept apart from the worksheet's own bench. Both read the bench as this device keeps it (`benchContext.ts`).
 */

import { useCallback, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { later } from '../../../ui/later';
import { readBenchShot, writeBenchShot } from '../../../pages/motion/scene/benchContext';
import type { WorldShot } from '../../../pages/motion/liveThings';
import { benchMemory, benchOf, benchKey, benchTask } from '../../InteractiveAnswer';
import { drawingOfText, type InteractiveSpec } from '../../interactive';
import { SceneExplain } from '../../SceneExplainView';
import { WithTexts } from '../../TextSources';
import { useCtx } from '../../ui';
import { runItems } from './taskRunModel';
import type { RunCtx } from './TaskRun';

const Live = later(() => import('../../../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));
const Bench = later(() => import('../../../pages/motion/scene/SceneBench').then((m) => m.SceneBench));

/** The scene of a task without its task: the whole box of its kits, nothing locked, no steps. */
function freeScene(drawing: string): string | null {
  try {
    const d = JSON.parse(drawing) as Record<string, unknown>;
    if (typeof d.world !== 'object' || d.world === null) return null;
    const { allow: _a, offer: _o, steps: _s, bench: _b, ...world } = d.world as Record<string, unknown>;
    return JSON.stringify({ ...d, world: { ...world, parts: true } });
  } catch { return null; }
}

function Workshop({ text, learner, scope, from, identity }: { text: string; learner: string; scope: string; from: WorldShot | null; identity: string }) {
  const drawing = useMemo(() => drawingOfText(text), [text]);
  const key = benchKey(learner, `${scope}|free`, text);
  const { sign } = benchOf(text);
  const [startFrom] = useState(() => readBenchShot(key, sign) ?? from);
  const saving = useRef(0);
  const onWorld = useCallback((shot: WorldShot) => {
    window.clearTimeout(saving.current);
    saving.current = window.setTimeout(() => writeBenchShot(key, sign, shot), 400);
  }, [key, sign]);
  if (drawing === null) return null;
  return (
    <Bench memory={benchMemory(learner, `${scope}|free`)}>
      <div className="cg-answer cg-live"><Live drawing={drawing} identity={identity} startFrom={startFrom} onWorld={onWorld} /></div>
    </Bench>
  );
}

export function LabAfter({ ctx }: { ctx: RunCtx }) {
  const t = useT();
  const { who, seat } = useCtx();
  const [open, setOpen] = useState(false);
  const learner = who?.accountId ?? seat ?? '';
  const ws = ctx.whole.ws;
  const scope = ws.ref ?? ws.id;
  /* the last lab task the learner has a bench for (one bench for the whole worksheet: its last state) */
  const last = useMemo(() => {
    const labs = ctx.whole.tasks.flatMap((p) => runItems(p, 'steps')).flatMap((c) => {
      if (c.kind !== 'question' || c.card == null || c.card.answer.form !== 'interactive' || !benchTask(c.card.answer as InteractiveSpec)) return [];
      const spec = c.card.answer as InteractiveSpec;
      return [{ key: c.key, spec, shot: readBenchShot(benchKey(learner, scope, spec.drawing), benchOf(spec.drawing).sign) }];
    });
    return [...labs].reverse().find((l) => l.shot !== null) ?? labs[labs.length - 1] ?? null;
  }, [ctx.whole, learner, scope]);
  const free = useMemo(() => (last === null ? null : freeScene(last.spec.drawing)), [last]);
  if (last === null) return null;
  return (
    <section className="ws-task wsp-after" data-wsp-after="">
      {last.shot !== null && (
        <>
          <h3>{t('cogitaWorkspace.after.title')}</h3>
          <ul className="wsp-after-ask">
            {(['what', 'why', 'compare'] as const).map((q) => <li key={q}>{t(`cogitaWorkspace.after.${q}`)}</li>)}
          </ul>
          <WithTexts drawing={last.spec.drawing}>{() => <SceneExplain spec={last.spec} given={{ vars: {}, world: last.shot }} identity={`after|${last.key}`} />}</WithTexts>
        </>
      )}
      {free !== null && (
        <>
          <h3>{t('cogitaWorkspace.after.workshop')}</h3>
          <p>{t('cogitaWorkspace.after.workshopSays')}</p>
          <button type="button" className="wk-btn ws-wide" aria-expanded={open} onClick={() => setOpen(!open)} data-wsp-workshop="">{t(open ? 'cogitaWorkspace.after.close' : 'cogitaWorkspace.after.open')}</button>
          {open && <WithTexts drawing={free}>{() => <Workshop text={free} learner={learner} scope={scope} from={last.shot} identity={`free|${last.key}`} />}</WithTexts>}
        </>
      )}
    </section>
  );
}
