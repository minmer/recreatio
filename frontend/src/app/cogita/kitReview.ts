/**
 * 2026-12-22 — THE IMPORT DIALOG TRIES THE KITS OF THE BENCH (order §4.6; ledger K10 browser part, K14, K15). In the browser, before
 * anything is saved:
 *
 * <code>
 *   trials    every kit of the import that carries `trials` runs them (on the sample objects of the kits, `samples`)
 *   tries     every tool of a laboratory's toolbox and options, on its own objects (a worksheet that uses a lab) or on the samples:
 *             a place to work on, each choice, the steps, undo (`bench/kitTrials.ts` tryTools)
 *   replays   a kit of the world the import changes: every laboratory question of the base that names it is judged again with the
 *             new kit — its `solved` (`interactiveCheck.ts` drawingReport) and its `samples` — and what no longer works is named
 *   samples   (V10) every laboratory question that comes in and is judged line by line: its samples replayed through the grader
 *             (`sceneTask.ts` replaySamples) — a sample that does not give what it expects, a solution short of the full score and a
 *             constraint that cannot be read are named; a target without a nearly right sample is advice
 * </code>
 * The objects are made here, by the packages that own them (scene, program); a sort without a maker is "not tried", with the reason.
 */

import { drawingOf } from '../pages/motion/drawing';
import { kitParts, withBenchParts, type KitSource, type ReadKits } from '../pages/motion/bench/benchKits';
import type { BenchObject } from '../pages/motion/bench/benchTypes';
import { makerOf, namesKit, objectSorts, registerKitRuns, registerObjectMaker, replayWorld, runKitTrials, sampleOf, tryTools, type LabReplay, type ToolTry, type TrialResult, type WorldLab } from '../pages/motion/bench/kitTrials';
import { expandWorksheet, usesLab } from '../pages/motion/bench/labKits';
import { makeProgramObject } from '../pages/motion/bench/objects/programObject';
import { sceneObject } from '../pages/motion/bench/objects/sceneObject';
import { textObject } from '../pages/motion/bench/objects/textObject';
import { Program } from '../pages/motion/liveRun';
import { kitTrials as programRuns } from '../pages/motion/program/programRun';
import { benchKitsOfWorld, isBenchKit, worldKitSource, type WorldKitDoc } from '../pages/motion/bench/worldKits';
import { withKits } from '../pages/motion/scene/kitRefs';
import { withinRuns } from '../pages/motion/scene/clock';
import { t } from '../core/i18n';
import { drawingOfText, interactiveSpec } from './interactive';
import { drawingReport } from './interactiveCheck';
import type { ImportPlan } from './json';
import { planGraphicLookup, planWithKits, questionWithKits, resolveQuestionGraphic } from './questionGraphic';
import { readSceneTask, replaySamples, sampleNoteText } from './sceneTask';
import type { CogitaLibrary } from './store';

type Raw = Record<string, unknown>;

/** V10 — the author's samples of one laboratory question, replayed through the grader. */
export interface SampleReview {
  /** The question, by its prompt. */
  readonly lab: string;
  /** How many samples its task has. */
  readonly count: number;
  /** What is wrong, in words: a sample that does not give what it expects, a solution short of the full score, a constraint not read. */
  readonly fails: readonly string[];
  /** Advice, in words: a target without a sample that is only nearly right. */
  readonly advice: readonly string[];
}

export interface KitReview {
  readonly trials: readonly TrialResult[];
  readonly tries: readonly { readonly where: string; readonly tries: readonly ToolTry[] }[];
  readonly replays: readonly { readonly kit: string; readonly labs: readonly LabReplay[] }[];
  readonly samples: readonly SampleReview[];
}

const EMPTY: KitReview = { trials: [], tries: [], replays: [], samples: [] };
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A question judged line by line (its task is `extended`): it has samples to replay, or targets that want some. */
const judgedByLines = (data: Readonly<Record<string, unknown>>): boolean => data.form === 'interactive' && readSceneTask(data.sceneTask)?.extended === true;

/** Does the dialog review this plan: kits, worksheets that use a lab, questions judged line by line? */
export function reviewWanted(plan: Pick<ImportPlan, 'docs' | 'entities'>): boolean {
  return plan.docs.some((d) => d.kind === 'kit' || (d.kind === 'worksheet' && usesLab(d.data))) || plan.entities.some((e) => e.kinds.includes('question') && judgedByLines(e.data));
}

/** The fixed seed of the import check (`interactiveCheck.ts` drawingReport, seed 7): the same draw of the random values. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** So long (ms) the samples of one import may compute together (a scene that must run); what does not fit is not replayed. */
const SAMPLES_RUN = 20_000;

/** A constraint of a task that could not be read (`unknown:<name>`, `param:<name>.<param>`), in words. */
function problemWords(code: string): string {
  const at = code.indexOf(':');
  const what = at < 0 ? code : code.slice(0, at);
  const rest = at < 0 ? '' : code.slice(at + 1);
  if (what === 'unknown') return t('benchKits.dialog.checkUnknown', { name: rest });
  if (what === 'param') { const dot = rest.lastIndexOf('.'); return t('benchKits.dialog.checkParam', { name: dot < 0 ? rest : rest.slice(0, dot), param: dot < 0 ? '' : rest.slice(dot + 1) }); }
  return code;
}

/** V10 — one question's samples replayed (its kits and graphic already put in): `null` when it is not judged line by line. */
function sampleReview(data: Readonly<Record<string, unknown>>, lab: string): SampleReview | null {
  const spec = interactiveSpec(data, seeded(7));
  const task = spec?.sceneTask;
  const drawing = spec === null ? null : drawingOfText(spec.drawing);
  if (spec === null || task === undefined || !task.extended || drawing === null) return null;
  const replay = replaySamples(task, drawing.live, spec.fixed);
  return {
    lab, count: task.samples.length,
    fails: [...task.problems.map(problemWords), ...replay.notes.filter((n) => n.code !== 'noNearSample').map(sampleNoteText)],
    advice: replay.notes.filter((n) => n.code === 'noNearSample').map(sampleNoteText)
  };
}

const shortName = (s: string): string => (s.length > 60 ? `${s.slice(0, 59)}…` : s);

/** The makers of the objects this app has, with the world's kits put into a scene's drawing (`lookup`); who runs a program kit's `runs`. */
export function registerMakers(lookup: KitSource): void {
  registerObjectMaker('scene', {
    make: (spec, kits) => {
      const raw = isObj(spec) && isObj(spec.drawing) ? spec.drawing : spec;
      const drawing = drawingOf(withKits(raw, lookup));
      return drawing.live === null ? null : sceneObject({ id: 'scene', name: text(isObj(spec) ? spec.name : '') || 'scene', drawing, kits });
    }
  });
  registerObjectMaker('text', {
    make: (spec, kits) => {
      const raw = isObj(spec) && isObj(spec.drawing) ? spec.drawing : spec;
      const drawing = drawingOf(withKits(withBenchParts(raw, kits, 'text'), lookup));
      const run = drawing.live === null ? null : new Program(drawing.live).text;
      return run === null ? null : textObject({ id: 'text', run, marks: kits.marks, name: text(isObj(spec) ? spec.name : '') || 'text' });
    }
  });
  registerObjectMaker('program', {
    make: (spec, kits) => makeProgramObject({ id: 'program', name: text(isObj(spec) ? spec.name : '') || 'program', spec: isObj(spec) && isObj(spec.program) ? spec.program : spec, statements: kits.statements, delay: 0 })
  });
  registerKitRuns('program', programRuns);
}

/** The objects of a bench: one per entry (`{ name, sort, … }`), made by the maker of its sort. */
function objectsOf(entries: readonly unknown[], kits: ReadKits): { objects: BenchObject[]; missing: string[] } {
  const objects: BenchObject[] = [];
  const missing: string[] = [];
  for (const e of entries) {
    const r = isObj(e) ? e : {};
    const sort = text(r.sort);
    const maker = makerOf(sort);
    const made = maker === undefined ? null : (() => { try { return maker.make(r, kits); } catch { return null; } })();
    if (made === null) missing.push(sort || '—'); else objects.push(made);
  }
  return { objects, missing };
}

/** The sample objects of the given sorts (all sorts with a maker when none is given). */
function samplesFor(sorts: readonly string[], kits: ReadKits): BenchObject[] {
  const out: BenchObject[] = [];
  for (const sort of sorts.length === 0 ? objectSorts() : sorts) {
    const maker = makerOf(sort);
    const sample = sampleOf(sort, kits);
    if (maker === undefined || sample === undefined) continue;
    try { const o = maker.make(sample, kits); if (o !== null) out.push(o); } catch { /* not this sort */ }
  }
  return out;
}

const dispose = (objects: readonly BenchObject[]) => { for (const o of objects) o.dispose?.(); };

/** THE REVIEW OF THE KITS OF ONE IMPORT PLAN (synchronous; the dialog runs it after it has drawn). */
export function reviewKits(lib: CogitaLibrary, plan: ImportPlan): KitReview {
  const incoming: WorldKitDoc[] = plan.docs.filter((d) => d.kind === 'kit').map((d) => ({ id: d.id, data: d.data }));
  const sheets = plan.docs.filter((d) => d.kind === 'worksheet' && usesLab(d.data));
  const judged = plan.entities.filter((e) => e.kinds.includes('question') && judgedByLines(e.data));
  if (incoming.length === 0 && sheets.length === 0 && judged.length === 0) return EMPTY;
  const ids = new Set(incoming.map((d) => d.id));
  const after: WorldKitDoc[] = [...incoming, ...lib.docs('kit').filter((e) => !ids.has(e.id)).map((e) => ({ id: e.id, data: e.data as Raw }))];
  const lookup = worldKitSource(after);
  registerMakers(lookup);

  /* K14 — the trials of every kit that comes in */
  const trials = incoming.flatMap((d) => runKitTrials(d.data, lookup));

  /* K10 — every tool tried: on the objects of a worksheet that uses a lab, else on the samples */
  const tries: { where: string; tries: ToolTry[] }[] = [];
  const triedLabs = new Set<string>();
  for (const s of sheets) {
    const { sheet } = expandWorksheet(s.data, lookup);
    if (sheet === null) continue;
    const bench = isObj(sheet.bench) ? sheet.bench : {};
    const kits = benchKitsOfWorld({ docs: after, kits: list(bench.kits), layers: list(bench.layers) as never, sorts: list(bench.objects).map((o) => text(isObj(o) ? o.sort : '')) });
    const { objects } = objectsOf(list(bench.objects), kits);
    triedLabs.add(text(isObj(sheet.basedOn) ? sheet.basedOn.lab : ''));
    try { tries.push({ where: text(s.data.name) || text(sheet.name) || s.id, tries: tryTools(kits, objects) }); } finally { dispose(objects); }
  }
  for (const d of incoming) {
    if (!isBenchKit(d.data)) continue;
    const parts = kitParts(d.data);
    const lab = parts.find((p) => p.kind === 'lab');
    if (lab === undefined && !parts.some((p) => p.kind === 'toolbox')) continue;
    if (lab !== undefined && triedLabs.has(lab.ref)) continue;
    const kits = benchKitsOfWorld({ docs: after, kits: [lab === undefined ? d.data : (typeof lab.data.toolbox === 'string' ? lab.data.toolbox : d.data), ...list(lab?.data.kits)] });
    const sorts = lab === undefined ? [] : list(lab.data.params).map((p) => text(isObj(p) ? p.type : '')).filter((x) => makerOf(x) !== undefined);
    const objects = samplesFor(sorts, kits);
    try { tries.push({ where: text(lab?.ref) || text(d.data.ref) || d.id || '—', tries: tryTools(kits, objects) }); } finally { dispose(objects); }
  }

  /* K15 — a kit of the world that changes: the laboratory questions of the base that use it, judged again — their `solved`, and
     what their samples say now and did not say with the kit as it was */
  const replays: { kit: string; labs: LabReplay[] }[] = [];
  const questions = lib.entities().filter((e) => e.data.form === 'interactive' && e.data.drawing !== undefined);
  const asItWas = worldKitSource(lib.docs('kit').map((e) => ({ id: e.id, data: e.data as Raw })));
  const failsOf = (data: Raw): string[] => (judgedByLines(data) ? [...(sampleReview(data, '')?.fails ?? [])] : []);
  for (const d of plan.docs.filter((x) => x.kind === 'kit' && !x.isNew)) {
    const before = lib.docs('kit').find((e) => e.id === d.id);
    if (before === undefined || JSON.stringify(before.data) === JSON.stringify(d.data)) continue;
    const ref = text(d.data.ref ?? d.data._ref);
    const labs: WorldLab[] = questions.filter((q) => namesKit(q.data.drawing, ref)).slice(0, 40)
      .map((q) => ({ name: text(q.data.prompt) || q.id, drawing: q.data.drawing, sceneTask: q.data.sceneTask, data: q.data }));
    if (labs.length === 0) continue;
    replays.push({
      kit: ref,
      labs: withinRuns(SAMPLES_RUN, () => replayWorld(d.data, labs, lookup, (lab, put) => {
        const now = questionWithKits(lab.data ?? {}, put);
        const report = drawingReport(now);
        const had = new Set(failsOf(questionWithKits(lab.data ?? {}, (x) => withKits(x, asItWas))));
        const fresh = failsOf(now).filter((f) => !had.has(f));
        const solved = report?.solved ?? null;
        const ok = solved === null && !judgedByLines(now) ? null : solved !== false && fresh.length === 0;
        return { ok, why: [...(report?.problems ?? []), ...fresh].join(' ') };
      }))
    });
  }

  /* V10 — the samples of every laboratory question that comes in, replayed through the grader with the kits and graphics it will have */
  const graphic = planGraphicLookup(plan.docs, (ref) => lib.namedGraphic(ref, false), (name) => lib.kit(name));
  const put = planWithKits(plan.docs, (name) => lib.kit(name));
  const samples = withinRuns(SAMPLES_RUN, () => judged.slice(0, 60).flatMap((e): SampleReview[] => {
    const lab = shortName(text(e.data.prompt) || e.id);
    try {
      const r = sampleReview(questionWithKits(resolveQuestionGraphic(e.data, graphic), put), lab);
      return r === null ? [] : [r];
    } catch (err) {
      return [{ lab, count: 0, fails: [t('benchKits.dialog.samplesFailed', { why: err instanceof Error ? err.message : String(err) })], advice: [] }];
    }
  }));
  return { trials, tries, replays, samples };
}
