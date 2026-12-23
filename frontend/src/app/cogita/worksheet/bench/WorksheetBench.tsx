/**
 * 2026-12-23 (WORKSHEET F1, F5, F6, S4–S8, S10, S12–S14, R1, R3, W3, W14, Z1; WORKBENCH-ORDER.md §5, §9) — A WORKSHEET ON ONE BENCH.
 * The bench stands for the whole worksheet; its tasks are laid on it. A change of task changes nothing on the bench — groups, marks,
 * links and what was built stay; only a task with `fresh` (and the last one, done `alone`) empties it, once, when one comes to it.
 *
 * <code>
 *   the six tabs   gone while the bench stands: the brief on top of the task list (and once, at the first opening, risen with what
 *                  is recommended before), the tasks in the task line, materials and methods on the shelf, the notebook and the
 *                  deliverable from the shelf (the deliverable also as the last entry of the list)
 *   a task         unfolds in the list: what it is about, what must be fulfilled, what is fulfilled, Check and Help
 *   Check          judges the bench (`judge` over the world of all objects, the calculator's lines, what a scene measures, what a
 *                  program judged of its own run), leaves a record per part (`goalEvent`), grades the questions answered with the
 *                  hands (`checkCard`, the world's constraints) — a right one counts for its group and tower like any answer — and,
 *                  when every part is done, the task is done (done stays done)
 *   questions      of a task: answered in the panel that rises from the task line, one at a time, the object visible above
 *   help           four steps (`bench-base` `help`): the place, a search, a hint (also as a way to the tower and back), show me
 *                  (recorded as not independent); the first one offered quietly after several Checks without progress
 *   the bench      kept per learner (`benchStore.tsx`, version 2) under the worksheet's scope as `~bench`; the benches the questions
 *                  had before the workbench are read once into their objects (Z1)
 * </code>
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { stageDetour, stageEnter, usePlaceHost, useStageTrail } from '../../../ui/stage/usePlace';
import { answerSignals } from '../../adaptive';
import { benchMemory, benchWho } from '../../benchSign';
import { useBenchStore, useKeptBenchState, useStoredBenchState, type BenchStore } from '../../benchStore';
import { CalcButton, CalcScope } from '../../calc/calcHost';
import { calcHub } from '../../calc/calcHub';
import { calcLinesOf, calcLinesWith, type CalcStrip } from '../../calc/calcModel';
import type { Card } from '../../cardBasics';
import { checkCard } from '../../cards';
import type { Outcome } from '../../check';
import type { ContextAnswer } from '../../layers/ContextQuestion';
import { contextVia } from '../../layers/layers';
import { solutionGiven } from '../../sceneTask';
import { WithTexts } from '../../TextSources';
import { useCtx } from '../../ui';
import { briefOf, type Workspace } from '../../workspace/workspace';
import { goalEvent } from '../../workspace/workspaceEvidence';
import { taskAvailability, type Availability } from '../../workspace/workspaceGraph';
import type { WsTaskPlan } from '../../workspace/workspacePlan';
import { hintEvent, nextPosition, readWorkspaceState, textEvent, WORKSPACE_POSITION, type WorkspaceState } from '../../workspace/workspaceState';
import type { BenchLayer, LayerLevel } from '../../../pages/motion/bench/benchKits';
import type { Address, BenchStateV2 } from '../../../pages/motion/bench/benchTypes';
import type { ShelfExtra } from '../../../pages/motion/bench/useBench';
import { benchGiven, benchWorld, useBench, type BenchController } from '../../../pages/motion/bench/useBench';
import { Workbench } from '../../../pages/motion/bench/ui/Workbench';
import type { TaskLineGoal, TaskLineModel, TaskLineTask } from '../../../pages/motion/bench/ui/taskModel';
import {
  check, isLineMaker, isOwnRunner, judge, measuredBy, NO_CHECK, ownGoalsOf, ownRunOf, stateSign, wordPlaces, type CheckMemory, type CheckMessage, type Judgement, type VerdictWorld
} from '../../../pages/motion/bench/verdict';
import { benchKitsOfWorld } from '../../../pages/motion/bench/worldKits';
import { drawingOf } from '../../../pages/motion/drawing';
import { shareStage } from '../../worldmap/model/labStage';
import { withBenchParts } from '../../../pages/motion/bench/benchKits';
import type { OpenStore } from '../run/openParts';
import type { RunCtx } from '../run/TaskRun';
import { answerEvents, itemLog, withEvents, type WsTab } from '../run/taskRunModel';
import {
  drawingName, firstTask, helpSteps, namesOfDrawing, nextOpen, plainLine, pointOfLine, requiredSheets, SHEET_BENCH, sheetObjects, sheetSign, sheetTaskKind, taskObjects,
  taskQuestions, taskState, taskWords, findWord, type HelpStep, type SheetObject
} from './benchSheet';
import { codeGivenOf, givenOf, makeObject, type MadeObject } from './sheetObjects';
import { allHoldNow, doneWithoutCheck, notesOf, NOTE_KEY, objectOf, partDone, partGoals, sceneKitsOf, taskFinished, taskParts, withNote, worksOf, writeKey, type SheetPart } from './sheetCheck';
import { SheetRise, type CardSaid, type HelpWay, type Rise } from './SheetRise';
import './worksheetBench.css';
import { labelOf } from '../../schema';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const LEVELS: readonly LayerLevel[] = ['world', 'lab', 'worksheet', 'task'];
const isLayer = (v: unknown): v is BenchLayer => isObj(v) && LEVELS.includes(v.level as LayerLevel) && typeof v.name === 'string';
const NOTES_MAX = 1800;

export interface WorksheetBenchProps {
  readonly ctx: RunCtx;
  /** Where the folds of the worksheet are kept (the task on the bench, the brief seen, a fresh task emptied). */
  readonly open: OpenStore;
  /** The task asked for by the address (`arkusze/<id>/zadania/<task>`). */
  readonly task?: string | null;
  /** The editor's bar (a preview): above the bench. */
  readonly bar?: ReactNode;
}

/** The texts every text object of the bench needs (a text lab opens when its texts are here). */
function textsWanted(specs: readonly SheetObject[]): unknown {
  return { world: { texts: specs.flatMap((s) => (s.sort === 'text' && isObj(s.raw) && isObj(s.raw.world) ? listOf(s.raw.world.texts) : [])) } };
}

export function WorksheetBench(props: WorksheetBenchProps) {
  const specs = useMemo(() => sheetObjects(props.ctx.whole.ws, props.ctx.whole), [props.ctx.whole]);
  const wanted = useMemo(() => textsWanted(specs), [specs]);
  return <WithTexts drawing={wanted}>{() => <SheetBench {...props} specs={specs} />}</WithTexts>;
}

/** The learner's bench of this worksheet — or, the first time, what the questions' benches kept before the workbench (Z1). */
export function readSheetState(store: BenchStore, scope: string, sign: string, specs: readonly SheetObject[]): BenchStateV2 | null {
  const mine = store.readState(scope, SHEET_BENCH, sign, '');
  if (mine !== null) return mine;
  const objects: Record<string, unknown> = {};
  let at = 0;
  for (const s of specs) {
    if (s.old === undefined) continue;
    const was = store.readState(scope, s.old.bench, s.old.sign, s.id);
    const shot = was === null ? undefined : was.objects[s.id] ?? Object.values(was.objects)[0];
    if (was !== null && shot !== undefined && shot !== null) { objects[s.id] = shot; at = Math.max(at, was.at); }
  }
  return Object.keys(objects).length === 0 ? null : { v: 2, sign, at, objects, groups: [] };
}

/** A question's card in words for a row of the checklist. */
const cardLabel = (card: Card): string => { const s = plainLine(card.prompt.map((p) => p.text).join(' ')); return s.length > 90 ? `${s.slice(0, 89)}…` : s; };

/** The calculator's strip of this bench (`null`: nothing written). */
function stripNow(): CalcStrip | null {
  const v = calcHub.view();
  return v.strip.lines.length === 0 ? null : v.strip;
}

function SheetBench({ ctx, open, task: asked = null, bar, specs }: WorksheetBenchProps & { readonly specs: readonly SheetObject[] }) {
  const t = useT();
  const { lib, who, seat } = useCtx();
  const ws: Workspace = ctx.whole.ws;
  const scope = ws.ref ?? ws.id;
  const learnerKey = who?.accountId ?? seat ?? '';
  const store = useBenchStore(benchWho(learnerKey));
  const sign = sheetSign(specs);
  const own = objectOf(ws.bench) ?? {};
  const host = usePlaceHost();
  const trail = useStageTrail();
  const inWorld = trail.some((p) => p.kind === 'map');

  /* -- the kits of the bench as its world has them (FRAME: `useBench({ kits })`, memoized) -- */
  const kitDocs = useMemo(() => lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Raw })), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const kits = useMemo(() => benchKitsOfWorld({
    docs: kitDocs, kits: listOf(own.kits),
    layers: [...listOf(own.layers).filter(isLayer), { level: 'worksheet', name: scope, ...(own.toolbox === undefined ? {} : { toolbox: own.toolbox }), ...(own.defaults === undefined ? {} : { defaults: own.defaults }) }],
    scenes: specs.filter((s) => s.sort === 'scene').map((s) => objectOf(lib.withKits(s.raw))?.world).filter(isObj),
    sorts: [...new Set(specs.map((s) => (s.sort === 'python' ? 'program' : s.sort)))],
    lang: t.lang
  }), [kitDocs, sign, t.lang, ws]); // eslint-disable-line react-hooks/exhaustive-deps
  const sceneKits = useMemo(() => sceneKitsOf(kits), [kits]);

  /* -- the objects, made once per bench (what is built lives in them; a change of the kits gives the tools, never new objects) -- */
  const kitsAtStart = useRef(kits);
  const made = useMemo(() => specs.flatMap((s, i) => {
    const first = ctx.whole.tasks.find((p) => taskObjects(p, specs).includes(s.id))?.task?.title ?? '';
    const m = makeObject(s, s.name || drawingName(s.raw) || first || t('cogitaWorksheet.bench.object', { n: i + 1 }), kitsAtStart.current, (d) => lib.withKits(d));
    return m === null ? [] : [m];
  }), [sign]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { for (const m of made) { try { m.object.dispose?.(); } catch { /* gone */ } } }, [made]);
  const objects = useMemo(() => made.map((m) => m.object), [made]);
  const madeFor = useCallback((question: string): MadeObject | null => made.find((m) => m.spec.questions.includes(question)) ?? null, [made]);

  /* -- the learner's bench, kept -- */
  /* read again when what is kept may have changed (another device, another tab: WB-FRAME-27) */
  const readStored = useCallback(() => readSheetState(store, scope, sign, specs), [store, scope, sign]); // eslint-disable-line react-hooks/exhaustive-deps
  const stored = useStoredBenchState(store, readStored);
  const keepState = useKeptBenchState(store, scope, SHEET_BENCH, sign);
  const [changes, setChanges] = useState(0);
  const onState = useCallback((s: BenchStateV2) => { keepState(s); setChanges((n) => n + 1); }, [keepState]);

  /* -- the tasks -- */
  const avail = useMemo(() => taskAvailability(ws, ctx.state.done), [ws, ctx.state.done]);
  const plans = useMemo(() => ctx.shown.tasks.filter((p) => p.task !== null), [ctx.shown]);
  const states = plans.map((p) => ({ id: p.id, state: taskState(p.id, ctx.state.done, avail, ctx.ignoreLocks) }));
  const [wanted, setWanted] = useState<string | null>(() => asked ?? open.get('bench')?.key ?? null);
  const current = firstTask(states, wanted);
  const plan = plans.find((p) => p.id === current) ?? null;
  const partsOf = useCallback((p: WsTaskPlan): SheetPart[] => taskParts(ws, p, sceneKits, (q) => objectOf(lib.entity(q)?.data)), [ws, sceneKits, lib]);
  const parts = useMemo(() => (plan === null ? [] : partsOf(plan)), [plan, partsOf]);
  const allLines = useMemo(() => parts.flatMap((x) => x.lines), [parts]);

  const [rise, setRise] = useState<Rise | null>(() => (open.get('intro') === null && (briefOf(ws) !== null || (ws.requires ?? []).length > 0) ? { kind: 'intro' } : null));
  const shelf = useMemo<ShelfExtra[]>(() => [
    ...ws.resources.filter((r) => r.legacy !== true).map((r) => ({ id: `res:${r.id}`, label: r.name, icon: 'clip' })),
    ...ws.methods.map((m) => ({ id: `met:${m.id}`, label: m.name, icon: 'bulb' })),
    { id: 'note', label: t('cogitaWorksheet.bench.notebook'), icon: 'compose' },
    ...(ws.deliverable !== null || ws.extended ? [{ id: 'result', label: t('cogitaWorksheet.bench.result'), icon: 'trophy' }] : []),
    ...(briefOf(ws) !== null ? [{ id: 'brief', label: t('cogitaWorksheet.bench.brief'), icon: 'form' }] : [])
  ], [ws, t]);

  /* -- the steps of the bench that are the worksheet's -- */
  const benchRef = useRef<BenchController | null>(null);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const notes = notesOf(ctx.state);
  const addNote = useCallback((text: string) => {
    const c = ctxRef.current;
    if (text.trim() === '') return;
    c.write(nextPosition(c.whole, c.position, { events: [textEvent(NOTE_KEY, Date.now(), withNote(notesOf(c.state), text, NOTES_MAX))], now: Date.now(), ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
  }, [ws.ref]);
  const openShelf = useCallback((id: string) => {
    if (id.startsWith('res:')) setRise({ kind: 'resource', id: id.slice(4) });
    else if (id.startsWith('met:')) setRise({ kind: 'method', id: id.slice(4) });
    else if (id === 'note') setRise({ kind: 'notebook' });
    else if (id === 'result') setRise({ kind: 'result' });
    else if (id === 'brief') setRise({ kind: 'intro' });
  }, []);
  const doCheckRef = useRef<() => void>(() => undefined);
  const bench = useBench({
    objects, ...(plan === null ? {} : { shown: taskObjects(plan, specs) }), shelf, kits,
    tasks: { order: plans.map((p) => p.id), current, done: [...ctx.state.done] },
    sign, state: stored, onState,
    steps: { open: openShelf, take: (what) => addNote(what), check: () => doCheckRef.current(), calculate: () => calcHub.open() },
    memory: benchMemory(learnerKey, scope)
  });
  benchRef.current = bench;

  /* -- a change of task lays out its objects; a fresh one (and the last, done alone) empties the bench once (§9.1, §9.4) -- */
  const laid = useRef<string | null>(null);
  useEffect(() => {
    if (plan === null || laid.current === plan.id) return;
    laid.current = plan.id;
    const ids = taskObjects(plan, specs);
    if (ids[0] !== undefined) bench.lay(ids[0], 0);
    if (ids[1] !== undefined) bench.lay(ids[1], 1);
    const w = plan.task;
    if (w !== null && (w.fresh === true || w.alone === true) && !ctx.state.done.has(plan.id) && open.get('fresh')?.key !== plan.id) {
      bench.clear();
      open.put('fresh', plan.id);
    }
    /* what a program judges over its own run: the lines of this task */
    for (const m of made) {
      const o = m.object as unknown as { setGoals?: (g: ReturnType<typeof ownGoalsOf>) => void };
      if (isOwnRunner(m.object) && typeof o.setGoals === 'function') { try { o.setGoals(ownGoalsOf(allLines)); } catch { /* not this one */ } }
    }
  }, [plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the lines a scene measures itself: compiled once when the task's lines are set */
  const measured = useMemo(() => measuredBy(objects.flatMap((o) => (isLineMaker(o) ? [o] : [])), allLines), [objects, allLines]);

  /* -- the world a verdict reads (all objects, the calculator, what is measured, what programs judged of their runs) -- */
  const worldOf = useCallback((b: BenchController): VerdictWorld => {
    const strip = stripNow();
    return {
      ...benchWorld(b), calc: strip === null ? [] : calcLinesOf(strip, t.lang), ...(strip === null ? {} : { recalc: (n: number, v: number) => calcLinesWith(strip, n, v, t.lang) }),
      measured, ownRuns: objects.flatMap((o) => (isOwnRunner(o) ? [ownRunOf(o)] : []))
    };
  }, [measured, objects, t.lang]);

  /* -- the checklist ticks while one works (measured lines at once; the rest from the last Check) -- */
  const [live, setLive] = useState<{ readonly task: string; readonly j: ReadonlyMap<string, Judgement>; readonly state: string } | null>(null);
  const runningNow = bench.running.size > 0;
  /* a program's playback shown on a scene is never the learner's work (PROGRAM, WB-PROGRAM-13): while one plays, nothing is judged */
  const driving = made.some((m) => m.spec.sort === 'program' && bench.running.has(m.spec.id));
  useEffect(() => {
    if (plan === null || driving || parts.every((x) => x.lines.length === 0)) return undefined;
    const run = () => {
      const b = benchRef.current;
      if (b === null) return;
      const world = worldOf(b);
      const j = new Map<string, Judgement>();
      for (const x of parts) if (x.lines.length > 0) { try { j.set(x.id, judge({ lines: x.lines, targets: x.targets, world, defaults: kits.defaults })); } catch { /* not judged */ } }
      setLive({ task: plan.id, j, state: stateSign(world) });
    };
    const first = window.setTimeout(run, 120);
    const tick = runningNow ? window.setInterval(run, 700) : null;
    return () => { window.clearTimeout(first); if (tick !== null) window.clearInterval(tick); };
  }, [plan, parts, changes, runningNow, driving, worldOf, kits.defaults]);

  /* -- Check (S6): judge, record, grade the questions, done when every part is -- */
  const checked = useRef(new Map<string, Judgement>());
  const memories = useRef(new Map<string, CheckMemory>());
  const recorded = useRef(new Map<string, string>());
  const outcomes = useRef(new Map<string, boolean>());
  const progress = useRef(new Map<string, number>());
  const helped = useRef(new Set<string>());
  const openedAt = useRef(Date.now());
  const [said, setSaid] = useState<{ readonly task: string; readonly message: CheckMessage | null; readonly cards: readonly CardSaid[]; readonly stuck: number } | null>(null);
  const offerAfter = Math.max(1, kits.defaults.offerHelpAfter ?? 3);
  const via = contextVia('worksheet', ws.id);

  const finishWith = useCallback((p: WsTaskPlan, events: readonly string[], now: number, ps: readonly SheetPart[]): boolean => {
    const c = ctxRef.current;
    const after = withEvents(c.position, WORKSPACE_POSITION(ws.id), events, now);
    const st: WorkspaceState = readWorkspaceState(after);
    const done = !c.state.done.has(p.id) && taskFinished(p, ps, st, itemLog(after, p.id), (st.texts.get(writeKey(p.id))?.text ?? '') !== '');
    c.write(nextPosition(c.whole, c.position, { events, now, ...(done ? { finished: p.id } : {}), ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
    if (done) benchRef.current?.setDone([p.id]);
    return done;
  }, [ws.id, ws.ref]);

  const record = useCallback((card: Card, outcome: Outcome, given: unknown) => {
    const c = ctxRef.current;
    if (c.mode !== 'learn' || c.learner === null) return;
    const tags = outcome.correct ? [] : answerSignals(card, card.entity === undefined ? null : lib.entity(card.entity)?.data ?? null, given, outcome).tags;
    c.learner.record(card, outcome.correctness, {
      via, ms: Math.max(0, Date.now() - openedAt.current), ...(card.params === undefined ? {} : { params: card.params }), ...(card.seed === undefined ? {} : { seed: card.seed }), ...(tags.length === 0 ? {} : { tags })
    });
  }, [lib, via]);

  /*
    2026-12-23 (Z6, WB-0-20) — `quiet`: the task is all measured and all of it holds now (`doneWithoutCheck`, `allHoldNow`; stories 2.2
    and C.6: "I did not press Check"). The same Check, unasked: nothing is stopped, nothing rises, and nothing at all is written unless
    every part and every question of the task is right at this moment — once per task.
  */
  const quietDone = useRef(new Set<string>());
  const doCheck = useCallback(async (quiet = false) => {
    const p = plan;
    const b = benchRef.current;
    if (p === null || p.task === null || b === null) return;
    if (taskState(p.id, ctx.state.done, avail, ctx.ignoreLocks) === 'locked') return;
    const ps = partsOf(p);
    if (ps.length === 0) {
      if (!quiet) setRise(taskQuestions(p).asked.length > 0 ? { kind: 'questions' } : p.task.write === true ? { kind: 'write' } : { kind: 'read' });
      return;
    }
    if (!quiet) {
      for (const m of made) if (m.python !== null && m.python.pending()) b.onDirect(() => m.python!.commit());
      /* what a program's playback shows on a scene is not judged: the playback stops and the scene gives back its own state first */
      for (const m of made) if (m.spec.sort === 'program' && b.running.has(m.spec.id)) b.toggleRun(m.spec.id);
      for (const m of made) { try { m.object.driven?.()?.show(null); } catch { /* not driven */ } }
      for (const m of made) { const o = m.object as unknown as { settled?: () => Promise<unknown> }; if (isOwnRunner(m.object) && typeof o.settled === 'function') { try { await o.settled(); } catch { /* as it stands */ } } }
    }
    const world = worldOf(b);
    const now = Date.now();
    const strip = stripNow();
    if (quiet) {
      if (!doneWithoutCheck(p, ps) || quietDone.current.has(p.id)) return;
      const holds = new Map<string, Judgement>();
      for (const part of ps) { try { holds.set(part.id, judge({ lines: part.lines, targets: part.targets, world, defaults: kits.defaults })); } catch { return; } }
      if (!allHoldNow(ps, holds)) return;
      for (const part of ps) {
        if (part.item === null || part.card === null || partDone(part, p.id, ctx.state)) continue;
        const m = madeFor(part.item.question);
        if (m !== null && !checkCard(part.card, { ...givenOf(m), ...benchGiven(b), ...(strip === null ? {} : { strip }) }).correct) return;
      }
      quietDone.current.add(p.id);
    }
    const events: string[] = [];
    const cards: CardSaid[] = [];
    const hints = ctx.state.hints.get(p.id) ?? 0;
    let open1: { readonly part: SheetPart; readonly j: Judgement } | null = null;
    let right = 0;
    for (const part of ps) {
      const j = part.lines.length === 0 ? null : judge({ lines: part.lines, targets: part.targets, world, defaults: kits.defaults });
      if (j !== null) {
        checked.current.set(part.id, j);
        events.push(goalEvent(part.record, j, now, ctx.state));
        right += j.lines.filter((l) => l.verdict === 'right' && (l.level === 'must' || l.level === 'should')).length;
      }
      const was = partDone(part, p.id, ctx.state);
      if (part.item === null) {
        if (!was && j?.done !== true && open1 === null && j !== null) open1 = { part, j };
        if (j?.done === true || was) right += 1;
        continue;
      }
      const m = madeFor(part.item.question);
      if (m === null || part.card === null) continue;
      let given: unknown = { ...givenOf(m), ...benchGiven(b), ...(strip === null ? {} : { strip }) };
      if (part.code) {
        /* Python could not start: said, never counted */
        const run = await codeGivenOf(m);
        if (run === null || run.problem !== null) { b.say(run?.problem || t('cogitaLearnRun.code.startFailed')); continue; }
        given = run.given;
      }
      const outcome = checkCard(part.card, given);
      outcomes.current.set(part.id, outcome.correct || was);
      cards.push({ id: part.id, label: cardLabel(part.card), right: outcome.correct || was });
      if (outcome.correct || was) right += 1;
      else if (open1 === null && j !== null) open1 = { part, j };
      /* S10 — the answer counts for its group and tower like any other: once per changed bench, never again once it was done */
      const signNow = j?.state ?? stateSign(world);
      if (!was && recorded.current.get(part.id) !== signNow) { recorded.current.set(part.id, signNow); record(part.card, outcome, given); }
      if (outcome.correct && !was) events.push(...answerEvents({ task: p.id, item: part.item, outcome, given, now, taskHints: hints, helped: helped.current.has(p.id) }));
    }
    const done = finishWith(p, events, now, ps) || ctx.state.done.has(p.id);
    /* done by itself: the dot fills and the line offers the next task (story 2.1); what an earlier Check said, if it stands open, says done */
    if (quiet) { if (said?.task === p.id) setSaid({ task: p.id, message: null, cards, stuck: 0 }); return; }
    let message: CheckMessage | null = null;
    if (open1 !== null) {
      const r = check(memories.current.get(open1.part.id) ?? NO_CHECK, open1.j, open1.part.lines, open1.part.targets);
      memories.current.set(open1.part.id, r.memory);
      message = r.message;
    }
    const before = progress.current.get(p.id) ?? -1;
    progress.current.set(p.id, Math.max(before, right));
    const stuck = done || right > before ? 0 : (said?.task === p.id ? said.stuck : 0) + 1;
    setSaid({ task: p.id, message, cards, stuck });
    b.openPanel(null);
    setRise({ kind: 'said' });
  }, [plan, ctx.state, ctx.ignoreLocks, avail, partsOf, made, worldOf, kits.defaults, madeFor, record, finishWith, said, t]);
  doCheckRef.current = () => { void doCheck(); };
  /* WB-0-20 — what is all measured is done the moment it all holds (the live judgement of now, never while a program's playback runs) */
  useEffect(() => {
    if (plan === null || live === null || live.task !== plan.id || driving || ctx.state.done.has(plan.id)) return;
    if (doneWithoutCheck(plan, parts) && allHoldNow(parts, live.j)) void doCheck(true);
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- questions in the panel, a text written, a task read -- */
  const onAnswer = useCallback((item: Parameters<typeof answerEvents>[0]['item'], a: ContextAnswer) => {
    const p = plan;
    if (p === null) return;
    const c = ctxRef.current;
    const now = Date.now();
    const open2 = item.kind === 'question' && item.finding !== undefined && c.whole.findings.get(item.finding)?.key === null;
    const prior = itemLog(c.position, p.id).get(item.key);
    finishWith(p, answerEvents({ task: p.id, item, outcome: a.outcome, given: a.given, now, taskHints: c.state.hints.get(p.id) ?? 0, open: open2, ...(prior === undefined ? {} : { prior }) }), now, partsOf(p));
  }, [plan, finishWith, partsOf]);
  const onWrite = useCallback((text: string) => {
    const p = plan;
    if (p === null) return;
    const now = Date.now();
    finishWith(p, [textEvent(writeKey(p.id), now, text)], now, partsOf(p));
  }, [plan, finishWith, partsOf]);
  const onRead = useCallback(() => {
    const c = ctxRef.current;
    if (plan === null) return;
    c.write(nextPosition(c.whole, c.position, { finished: plan.id, now: Date.now(), ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
    benchRef.current?.setDone([plan.id]);
  }, [plan, ws.ref]);

  /* -- opening a task (the list, Next, a link of a locked one) -- */
  const lockWhy = useCallback((a: Availability | undefined): string => {
    const names = (a?.reasons ?? []).flatMap((r) => (r.kind === 'task' ? [r.id] : r.kind === 'finding' ? [r.task] : []))
      .map((id) => plans.find((x) => x.id === id)).flatMap((x) => (x === undefined ? [] : [x.task?.title || t('cogitaWorksheet.taskN', { n: x.n })]));
    return names.length === 0 ? t('cogitaWorksheet.bench.lockedLater') : t('cogitaWorksheet.bench.lockedBy', { list: [...new Set(names)].join(', ') });
  }, [plans, t]);
  const riseFor = (p: WsTaskPlan): Rise | null => {
    if (p.task === null || ctx.state.done.has(p.id)) return null;
    if (taskQuestions(p).asked.length > 0) return { kind: 'questions' };
    if (p.task.write === true && partsOf(p).length === 0) return { kind: 'write' };
    if (partsOf(p).length === 0 && taskQuestions(p).hands.length === 0) return { kind: 'read' };
    return null;
  };
  const openTask = useCallback((id: string) => {
    const p = plans.find((x) => x.id === id);
    if (p === undefined) return;
    if (taskState(id, ctx.state.done, avail, ctx.ignoreLocks) === 'locked') { benchRef.current?.say(lockWhy(avail.get(id))); return; }
    setWanted(id);
    open.put('bench', id);
    openedAt.current = Date.now();
    benchRef.current?.openPanel(null);
    setRise(riseFor(p));
  }, [plans, ctx.state.done, avail, ctx.ignoreLocks, lockWhy, open]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the first opening: the task asked for (or the first open one) shows what it asks of the learner */
  const started = useRef(false);
  useEffect(() => {
    if (started.current || plan === null) return;
    started.current = true;
    if (rise === null) setRise(riseFor(plan));
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- help (§9.4) -- */
  const findTool = useMemo(() => [...kits.tools.values()].find((tool) => tool.do.some((s) => 'find' in s)) ?? null, [kits.tools]);
  const w = plan?.task ?? null;
  const towers = useMemo(() => [...new Set((plan?.items ?? []).flatMap((c) => (c.kind === 'question' ? c.card?.about ?? [] : [])))], [plan]);
  const solutionOf = useMemo(() => {
    for (const part of parts) {
      const spec = part.card?.answer.form === 'interactive' ? part.card.answer : null;
      if (spec === null || spec.sceneTask === undefined || part.item === null) continue;
      const m = madeFor(part.item.question);
      if (m === null || m.program === null) continue;
      const raw = m.spec.sort === 'text' ? withBenchParts(m.spec.raw, kitsAtStart.current, 'text') : m.spec.raw;
      let got: ReturnType<typeof solutionGiven> = null;
      try { got = solutionGiven(spec.sceneTask, drawingOf(lib.withKits(raw) as Raw).live, spec.fixed); } catch { got = null; }
      if (got !== null && got.world !== null) return { object: m, world: got.world };
    }
    return null;
  }, [parts, madeFor, lib]);
  const steps = w === null ? [] : helpSteps(kits.defaults.help ?? [], w, { find: findTool !== null && findWord(w) !== '', hint: (w.hints.length > 0 || w.methods.length > 0 || (inWorld && towers.length > 0)) && w.alone !== true, show: solutionOf !== null || w.solution !== undefined });
  const hintsShown = plan === null ? 0 : ctx.state.hints.get(plan.id) ?? 0;
  const [shown, setShown] = useState<string | null>(null);

  const place = useCallback(() => {
    const b = benchRef.current;
    if (b === null) return;
    const m = said?.task === plan?.id ? said?.message ?? null : null;
    const at: Address | null = m?.asidePiece ?? addressOf(m?.reveal ?? null, b, made, specs) ?? lineAddress(allLines, live?.j, b, made, specs);
    if (at === null) { b.say(t('cogitaWorksheet.bench.noPlace')); return; }
    if (!b.shown.includes(at.object)) b.lay(at.object, 0);
    window.setTimeout(() => { try { b.objects.get(at.object)?.reveal(at); } catch { /* gone */ } b.onSelect(at); }, 0);
  }, [said, plan, made, specs, allLines, live, t]);
  const onStep = useCallback((s: HelpStep) => {
    const b = benchRef.current;
    if (b === null || w === null || plan === null) return;
    if (s === 'place') { place(); return; }
    if (s === 'find' && findTool !== null) {
      b.runOption(findTool.id);
      const word = findWord(w);
      window.setTimeout(() => { const now = benchRef.current; if (now?.asking !== null && now?.asking !== undefined && word !== '') now.answer(word); }, 0);
      return;
    }
    if (s === 'show') {
      const c = ctxRef.current;
      helped.current.add(plan.id);
      c.write(nextPosition(c.whole, c.position, { events: [hintEvent(plan.id, (c.state.hints.get(plan.id) ?? 0) + 1)], now: Date.now(), ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
      if (solutionOf !== null) b.onDirect(() => { solutionOf.object.object.load(solutionOf.world); return true; });
      setShown(plan.id);
    }
  }, [w, plan, place, findTool, solutionOf, ws.ref]);
  const onHint = useCallback(() => {
    const c = ctxRef.current;
    if (plan === null) return;
    c.write(nextPosition(c.whole, c.position, { events: [hintEvent(plan.id, (c.state.hints.get(plan.id) ?? 0) + 1)], now: Date.now(), ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
  }, [plan, ws.ref]);
  const ways: HelpWay[] = w === null || w.alone === true ? [] : [
    ...w.methods.flatMap((id) => { const m = ws.methods.find((x) => x.id === id); return m === undefined ? [] : [{ id: `met:${id}`, label: t('cogitaWorksheet.bench.method', { name: m.name }), go: () => setRise({ kind: 'method', id }) }]; }),
    /* 2026-12-23 (Z6) — the tower by its label (the running app showed its raw id). */
    ...(inWorld ? towers.map((id) => { const e = lib.entity(id); return { id: `tower:${id}`, label: t('cogitaWorksheet.bench.tower', { name: e === undefined ? id : labelOf(e, lib.look) }), go: () => stageDetour(`tower:${id}`) }; }) : []),
    ...(ctx.mode === 'learn' && ctx.learner !== null ? [{ id: 'teach', label: t('cogitaWorksheet.bench.teachWay'), go: () => setRise({ kind: 'teach' }) }] : [])
  ];
  const solution = w === null || shown !== plan?.id ? null : (
    <div className="wsb-solution" data-wsb-solution="">{w.solution !== undefined && <p>{plainLine(w.solution)}</p>}{solutionOf !== null && <p className="cg-muted">{t('cogitaWorksheet.bench.solutionLaid')}</p>}</div>
  );

  /* -- S14: what is recommended before; W3: going back to the world with what was built -- */
  const requires = useMemo(() => requiredSheets(ws, (ref) => {
    const hit = lib.docs('worksheet').find((d) => d.id === ref || (typeof d.data.ref === 'string' && d.data.ref.replace(/^@+/, '') === ref.replace(/^@+/, '')));
    return hit === undefined ? null : { id: hit.id, name: typeof hit.data.name === 'string' ? hit.data.name : ref };
  }).map((r) => ({ ref: r.ref, name: r.name, go: r.id === null ? null : inWorld ? () => stageEnter(`lab:${r.id}`) : sheetLink(r.id) })), [ws, lib, inWorld]);
  /* the stages of the building as the map counts them (RUIN's rule: the share of the done tasks by weight) */
  const builtFrom = useRef(ctx.state.done);
  const stageOf = (done: ReadonlySet<string>): number => shareStage(plans.map((p) => ({ weight: p.task?.weight ?? 1, done: done.has(p.id) })));
  const leave = host === null ? null : () => host.leave({ changed: true, built: { lab: ws.id, from: stageOf(builtFrom.current), to: stageOf(ctx.state.done) } });

  /* -- the model of the task line -- */
  const kept = plan === null ? null : ctx.state;
  const goals: TaskLineGoal[] = plan === null ? [] : parts.flatMap((part) => {
    const was = kept !== null && partDone(part, plan.id, kept);
    const g = partGoals(part, live?.task === plan.id ? live.j.get(part.id) ?? null : null, checked.current.get(part.id) ?? null, live?.task === plan.id ? live.state : null,
      { whole: part.card === null ? '' : cardLabel(part.card), line: (n) => t('cogitaWorksheet.bench.line', { n }) }, was ? 'right' : outcomes.current.get(part.id) === false ? 'wrong' : null);
    return was ? g.map((x) => (x.verdict === 'right' ? x : { ...x, verdict: x.verdict ?? 'right' })) : g;
  });
  const works = worksOf(goals);
  const titleOf = (p: WsTaskPlan): string => p.task?.title || t('cogitaWorksheet.taskN', { n: p.n });
  const lineTasks: TaskLineTask[] = plans.map((p) => {
    const st = states.find((x) => x.id === p.id)!.state;
    const k = p.task!;
    return {
      id: p.id, title: titleOf(p), text: plainLine(taskWords(p)) || titleOf(p), state: st, ...(st === 'locked' ? { why: lockWhy(avail.get(p.id)) } : {}),
      ...(k.needs.length === 0 ? {} : { needs: k.needs }), ...(p.id === current ? { goals } : {}), kind: t(`cogitaWorksheet.bench.kind.${sheetTaskKind(ws, p, specs)}`), ...(k.alone === true ? { alone: true } : {})
    };
  });
  const currentDone = plan !== null && ctx.state.done.has(plan.id);
  const nextId = plan === null ? null : nextOpen(states, plan.id);
  const hasResult = ws.deliverable !== null || ws.extended;
  const model: TaskLineModel = {
    tasks: lineTasks, current, works: works.all > 0 ? works : null,
    brief: briefText(ws),
    result: hasResult ? { label: t('cogitaWorksheet.bench.result'), open: () => { bench.openPanel(null); setRise({ kind: 'result' }); } } : null,
    help: steps.length > 0 ? () => { bench.openPanel(null); setRise({ kind: 'help' }); } : null,
    next: currentDone ? (nextId !== null ? () => openTask(nextId) : hasResult ? () => setRise({ kind: 'result' }) : null) : null,
    check: plan !== null && !currentDone ? () => { void doCheck(); } : null,
    open: openTask
  };
  /* the brief stands on top of the task list the first time; seen once */
  const introSeen = useCallback(() => { if (open.get('intro') === null) open.put('intro', 'seen'); }, [open]);

  /* -- the calculator: the laboratory's strip; the task's own rule (`calculator`), else its first question's -- */
  const calcOpen = useSyncExternalStore(calcHub.subscribe, () => { const v = calcHub.view(); return v.open && v.owner !== null; }, () => false);
  const calcOwn = w?.calculator ?? (plan?.items ?? []).map((c) => (c.kind === 'question' ? (c.card as { calculator?: unknown } | undefined)?.calculator : undefined)).find((x) => x !== undefined);
  const benchCtx: RunCtx = useMemo(() => ({
    ...ctx, openTask, openTab: (tab: WsTab) => { if (tab === 'notatnik') setRise({ kind: 'notebook' }); else if (tab === 'wynik') setRise({ kind: 'result' }); else if (tab === 'zlecenie') setRise({ kind: 'intro' }); else bench.openPanel(tab === 'zadania' ? { kind: 'tasks' } : { kind: 'shelf', slot: 0 }); },
    toList: () => bench.openPanel({ kind: 'tasks' })
  }), [ctx, openTask]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the brief gives way to the calculator: who calculates has started (the object keeps its third, §5) */
  useEffect(() => { if (calcOpen && rise?.kind === 'intro') { introSeen(); setRise(null); } }, [calcOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const riseNode = rise === null ? null : (
    <SheetRise rise={rise} ctx={benchCtx} task={plan} onClose={() => { if (rise.kind === 'intro') introSeen(); setRise(null); }}
      onAnswer={onAnswer} written={plan === null ? '' : ctx.state.texts.get(writeKey(plan.id))?.text ?? ''} onWrite={onWrite} onRead={onRead}
      message={said?.task === plan?.id ? said?.message ?? null : null} cards={said?.task === plan?.id ? said?.cards ?? [] : []} stuck={(said?.task === plan?.id ? said?.stuck ?? 0 : 0) >= offerAfter}
      next={model.next ?? null} steps={steps} hintsShown={hintsShown} ways={ways} solution={solution} onStep={onStep} onHint={onHint}
      notes={notes} onNote={addNote} requires={requires} leave={leave} />
  );
  return (
    <CalcScope level="lab" calculator={ws.calculator} strip={`lab:${ws.id}`}>
      <div className="wsb" data-wsb={ws.id} data-wsb-task={current ?? ''} data-wsb-sign={sign} data-wsb-objects={made.length} data-wsb-rise-kind={rise?.kind ?? ''}
        data-wsb-done={[...ctx.state.done].join(',')}>
        {bar}
        <div className="wsb-bench">
          <Workbench bench={bench} tasks={model} label={ws.name} rise={riseNode}
            calc={plan === null ? null : <CalcButton {...(calcOwn === undefined ? {} : { own: calcOwn })} asks={false} name={titleOf(plan)} qkey={`${ws.id}#${plan.id}`} />}
            calcOpen={calcOpen} />
        </div>
      </div>
    </CalcScope>
  );
}

/* -- small helpers ------------------------------------------------------------------------------------------------------------------- */

/** The brief in one paragraph for the top of the task list: who one is, what is to come out, the situation. */
function briefText(ws: Workspace): string | null {
  const b = briefOf(ws);
  if (b === null) return null;
  const s = [b.role, b.objective, b.context].filter((x): x is string => typeof x === 'string' && x.trim() !== '').map(plainLine).join(' — ');
  return s === '' ? null : s.length > 420 ? `${s.slice(0, 419)}…` : s;
}

/** Another worksheet by its address in this app (the same list of worksheets), `null`: there is no such list here. */
function sheetLink(id: string): (() => void) | null {
  if (typeof window === 'undefined') return null;
  const at = window.location.hash;
  if (!/\/arkusze\/[^/?#]+/.test(at)) return null;
  return () => { window.location.hash = at.replace(/\/arkusze\/[^?#]*/, `/arkusze/${encodeURIComponent(id)}`); };
}

/** Where a target's place lies on the bench: a text's words, a part of a scene. */
function addressOf(p: Parameters<ReturnType<typeof wordPlaces>['place']>[0] | null, b: BenchController, made: readonly MadeObject[], specs: readonly SheetObject[]): Address | null {
  if (p === null) return null;
  if (p.part !== undefined) {
    const o = specs.find((s) => namesOfDrawing(s.raw).parts.includes(p.part!));
    return o === undefined ? null : { object: o.id, at: { part: p.part } };
  }
  const span = wordPlaces(benchWorld(b).functions).place(p);
  /* a span of words is keyed by its text (sort, colon, id) */
  const colon = span === null ? -1 : span.key.indexOf(':');
  if (span === null || span.key.slice(0, colon) !== 'text') return null;
  const text = span.key.slice(colon + 1);
  const o = specs.find((s) => namesOfDrawing(s.raw).texts.includes(text)) ?? specs.find((s) => s.sort === 'text');
  return o === undefined || !made.some((m) => m.spec.id === o.id) ? null : { object: o.id, at: { t: text, a: span.a, b: span.b } };
}

/** The first line not yet right, pointed at by what its expression names (a text and its verses, a part). */
function lineAddress(lines: readonly SheetPart['lines'][number][], j: ReadonlyMap<string, Judgement> | undefined, b: BenchController, made: readonly MadeObject[], specs: readonly SheetObject[]): Address | null {
  const texts = new Set(specs.flatMap((s) => namesOfDrawing(s.raw).texts));
  const parts = new Set(specs.flatMap((s) => namesOfDrawing(s.raw).parts));
  const verdictOf = (id: string): string | null => { for (const x of j?.values() ?? []) { const l = x.lines.find((y) => y.id === id); if (l !== undefined) return l.verdict; } return null; };
  for (const l of lines) {
    if (verdictOf(l.id) === 'right') continue;
    const at = pointOfLine(l.when, texts, parts);
    if (at === null) continue;
    if ('part' in at) return addressOf({ id: 'p', part: at.part }, b, made, specs);
    return addressOf({ id: 'p', text: at.text, ...(at.loc === '' ? {} : { loc: at.loc }) }, b, made, specs);
  }
  return null;
}

