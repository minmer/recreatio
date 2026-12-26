/**
 * 2026-12-21 — AFTER A LAB WORKSHEET (the result is handed in): what the learner built on the bench of this worksheet, laid over the
 * author's solution (`SceneExplain`: one possible reading of a text, one possible build — not a key), with three questions to think
 * about; what others built, where the worksheet allows it ("compare", `BenchOthers.tsx`); and the WORKSHOP („Pracownia"): the same bench with the kit's whole box, no goal and nothing graded — what is built there
 * is kept apart from the worksheet's own bench. Both read the bench as it is kept for the learner (`benchStore.tsx`).
 *
 * 2026-12-23 (WORKSHEET) — the bench is one per worksheet (`~bench`, version 2): what the learner built is its object's state there;
 * a worksheet the learner worked on before the workbench still shows the old shot of the question (Z1). The workshop is a workbench
 * of its own and opens as its own place (`WorkshopBench.tsx`); ‹ brings the learner back here.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import { later } from '../../../ui/later';
import { StagePlace } from '../../../ui/stage/usePlace';
import { useBenchStore } from '../../benchStore';
import { benchName, benchOf, benchWho } from '../../benchSign';
import { NextStepCard } from '../../learnNext/NextStepCard';
import { SceneExplain } from '../../SceneExplainView';
import { WithTexts } from '../../TextSources';
import { useCtx } from '../../ui';
import { SHEET_BENCH, sheetObjects, sheetSign } from '../bench/benchSheet';
import { BenchOthers } from './BenchOthers';
import { labsOf } from './labsOf';
import type { RunCtx } from './TaskRun';
import type { WorldShot } from '../../../pages/motion/liveThings';

const WorkshopBench = later(() => import('../bench/WorkshopBench').then((m) => m.WorkshopBench));

/** The scene of a task without its task: the whole box of its kits, nothing locked, no steps. */
function freeScene(drawing: string): string | null {
  try {
    const d = JSON.parse(drawing) as Record<string, unknown>;
    if (typeof d.world !== 'object' || d.world === null) return null;
    const { allow: _a, offer: _o, steps: _s, bench: _b, ...world } = d.world as Record<string, unknown>;
    return JSON.stringify({ ...d, world: { ...world, parts: true } });
  } catch { return null; }
}

/** A stored object state as a shot of the world (a scene's snapshot is one, with its groups and notes beside). */
const shotOf = (v: unknown): WorldShot | null => (typeof v === 'object' && v !== null && Array.isArray((v as { things?: unknown }).things) ? v as WorldShot : null);

/** 2026-12-26 (COGITA-ORDER D3) — and then the way on: the learner's one next step, also when no task of the laboratory has a bench. */
export function LabAfter({ ctx }: { ctx: RunCtx }) {
  return <><LabBuilt ctx={ctx} /><LabNext ctx={ctx} /></>;
}

/** The next step alone: on the list of a finished laboratory (`TaskList.tsx`), which has no page "result" when it asks for none. */
export function LabNext({ ctx }: { ctx: RunCtx }) {
  /* A finished laboratory opened again is a free workshop: it keeps nothing, but the learner is there and has a next step. */
  const learner = ctx.keep ? ctx.learner : ctx.workshop === true ? ctx.record?.learner ?? null : null;
  return learner !== null ? <NextStepCard learner={learner} /> : null;
}

function LabBuilt({ ctx }: { ctx: RunCtx }) {
  const t = useT();
  const { who, seat } = useCtx();
  const [open, setOpen] = useState(false);
  const learner = who?.accountId ?? seat ?? '';
  const ws = ctx.whole.ws;
  const scope = ws.ref ?? ws.id;
  const store = useBenchStore(benchWho(learner));
  /* the last lab task the learner has a bench for: its object on the worksheet's bench, else (before the workbench) its old shot */
  const last = useMemo(() => {
    const specs = sheetObjects(ws, ctx.whole);
    const bench = store.readState(scope, SHEET_BENCH, sheetSign(specs), '');
    const labs = labsOf(ctx.whole).map((l) => {
      const object = specs.find((s) => s.questions.includes(l.question));
      const mine = object === undefined || bench === null ? null : shotOf(bench.objects[object.id]);
      return { ...l, shot: mine ?? store.read(scope, benchName(l.spec.drawing), benchOf(l.spec.drawing).sign)?.shot ?? null };
    });
    return [...labs].reverse().find((l) => l.shot !== null) ?? labs[labs.length - 1] ?? null;
  }, [ws, ctx.whole, store, scope]);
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
      {ws.compare === true && <WithTexts drawing={last.spec.drawing}>{() => <BenchOthers text={last.spec.drawing} mine={last.shot} scope={scope} learner={ctx.keep ? ctx.learner : null} />}</WithTexts>}
      {free !== null && (
        <>
          <h3>{t('cogitaWorkspace.after.workshop')}</h3>
          <p>{t('cogitaWorkspace.after.workshopSays')}</p>
          <button type="button" className="wk-btn ws-wide" aria-expanded={open} onClick={() => setOpen(!open)} data-wsp-workshop="">{t(open ? 'cogitaWorkspace.after.close' : 'cogitaWorkspace.after.open')}</button>
          <StagePlace spec={open ? { kind: 'lab', name: t('cogitaWorkspace.after.workshop'), address: `workshop:${scope}`, inside: null, insideName: ws.name, look: 'fill', onLeave: () => setOpen(false) } : null}>
            <WithTexts drawing={free}>{() => <WorkshopBench text={free} scope={scope} from={last.shot} />}</WithTexts>
          </StagePlace>
        </>
      )}
    </section>
  );
}
