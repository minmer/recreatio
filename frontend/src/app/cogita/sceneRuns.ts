/**
 * 2026-12-20 — EVERY SCENE OF AN IMPORT RUN (`check_import` with "run": N): the scenes of the document's questions, graphics and
 * slides, each from its beginning for N seconds of its own time (a question with a "run" of its own: for that long), untouched
 * and with the author's solution (`pages/motion/scene/trial.ts`). Short: the values, the first events, what is right, whether
 * the goal can be reached.
 */

import { isObject, trimmed as str } from '../core/jsonKit';
import type { Live } from '../pages/motion/liveModel';
import { readTrial, tryScene, type TrialReport, type TrialRun } from '../pages/motion/scene/trial';
import { drawingOfText, interactiveSpec } from './interactive';
import { runsLeft } from '../pages/motion/scene/clock';
import type { KitLookup } from '../pages/motion/scene/kitRefs';
import { planGraphicLookup, planWithKits, questionGraphicRef, questionWithKits, resolveQuestionGraphic, type GraphicLookup } from './questionGraphic';

type Data = Readonly<Record<string, unknown>>;
interface Planned {
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Data }[];
  readonly docs: readonly { readonly id: string; readonly kind: string; readonly data: Data }[];
}

export interface SceneRunInfo extends Omit<TrialReport, 'begin' | 'solution'> {
  /** Where the scene stands: the question's prompt, the graphic's name, the slide (step id and flow). */
  readonly where: string;
  readonly kind: 'question' | 'graphic' | 'slide';
  readonly begin: TrialRun;
  readonly solution: TrialRun | null;
}

export interface SceneRuns {
  readonly scenes: readonly SceneRunInfo[];
  /** Scenes that were not run: the check has only so much time — run them one by one with check_drawing. */
  readonly skipped: readonly string[];
}

/** All runs of one import together may take so long (ms). */
const ALL_BUDGET = 45_000;
const MAX_EVENTS = 12;

const computes = (live: Live | null): boolean => {
  const s = live?.world?.scene ?? null;
  return s !== null && (s.unit !== null || s.time !== null);
};
const short = (s: string): string => (s.length > 70 ? `${s.slice(0, 69)}…` : s);
const brief = (r: TrialRun): TrialRun => ({ ...r, events: r.events.slice(0, MAX_EVENTS), ...(r.events.length > MAX_EVENTS || r.moreEvents !== undefined ? { moreEvents: Math.max(0, r.events.length - MAX_EVENTS) + (r.moreEvents ?? 0) } : {}) });

export function sceneRunsOf(plan: Planned, seconds: number, graphic?: GraphicLookup, kit?: KitLookup): SceneRuns {
  const scenes: SceneRunInfo[] = [];
  const skipped: string[] = [];
  const begun = Date.now();
  const lookup = planGraphicLookup(plan.docs, graphic, kit);
  const withKits = planWithKits(plan.docs, kit);
  const put = (where: string, kind: SceneRunInfo['kind'], live: Live | null, fixed: Readonly<Record<string, number>>, own: Parameters<typeof readTrial>[1]) => {
    if (!computes(live)) return;
    const left = Math.min(ALL_BUDGET - (Date.now() - begun), runsLeft());
    if (left < 1000) { skipped.push(where); return; }
    const ask = readTrial(own.run > 0 ? own.run : seconds, own);
    const r = ask === null ? null : tryScene(live, fixed, ask, Math.min(left / 2, 12_000));
    if (r !== null) scenes.push({ where, kind, ...r, begin: brief(r.begin), solution: r.solution === null ? null : brief(r.solution) });
  };
  for (const e of plan.entities) {
    if (!e.kinds.includes('question') || e.data.form !== 'interactive') continue;
    const ref = questionGraphicRef(e.data.drawing);
    if (ref !== null && lookup(ref) === null) continue;
    const spec = interactiveSpec(questionWithKits(resolveQuestionGraphic(e.data, lookup), withKits), () => 0.5);
    if (spec === null) continue;
    const task = spec.sceneTask ?? null;
    put(short(str(e.data.prompt) || e.id), 'question', drawingOfText(spec.drawing)?.live ?? null, spec.fixed, { goal: task?.goal ?? null, solved: task?.solved ?? null, run: task?.run ?? 0, after: task?.after ?? 0 });
  }
  const none = { goal: null, solved: null, run: 0, after: 0 };
  const textOf = (v: unknown): string => (typeof v === 'string' ? v : isObject(v) ? JSON.stringify(v) : '');
  for (const d of plan.docs) {
    if (d.kind === 'graphic') put(str(d.data.name) || d.id, 'graphic', drawingOfText(textOf(withKits(d.data.drawing)))?.live ?? null, {}, none);
    if (d.kind !== 'flow' || !isObject(d.data.graph) || !Array.isArray(d.data.graph.nodes)) continue;
    for (const n of d.data.graph.nodes) {
      const drawing = isObject(n) && isObject(n.config) ? n.config.drawing : undefined;
      if (isObject(drawing) && Array.isArray(drawing.elements)) put(`${str((n as Data).id)} (${str(d.data.name) || d.id})`, 'slide', drawingOfText(textOf(withKits(drawing)))?.live ?? null, {}, none);
    }
  }
  return { scenes, skipped };
}
