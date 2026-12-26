/**
 * 2026-12-23 (WORKSHEET F1, F5, F6, S4–S8, S10, S12–S14, R1, R3, W3, W14, Z1; WORKBENCH-ORDER.md §5, §9) — A WORKSHEET ON ONE BENCH.
 * The bench stands for the whole worksheet; its tasks are laid on it. Groups, marks, links and what was built stay on it.
 *
 * 2026-12-24 (SCREEN-ORDER §5, §6) — ALL OPEN TASKS AT ONCE. There is no present task any more:
 *
 * <code>
 *   judging      after each change every open task is judged — each on the bench without what serves only the other tasks' targets
 *                (`taskWorld.ts`), so that tasks do not disturb each other; a task's judgement is made again only when the world it
 *                reads changed (its state's sign)
 *   done         every task the bench can judge in full is done the moment it all holds (marks and links in texts too); a task with a
 *                question in the panel, a text to write or code waits for the learner; work and a question: the question is offered
 *                once the work holds
 *   Check        from a task unfolded in the task panel: one sentence in the message line that names the next missing thing; mistakes
 *                are never commented on unasked
 *   fresh/alone  "Start on an empty bench": a bench of its own, stored apart (`~bench:<task>`), only that task judged there; "Back to
 *                the shared bench" leaves the shared one as it was
 *   again        2026-12-26 (night order, part 2 point 16) — a task done can be done again: on an empty bench stored apart
 *                (`~bench:~again`), the right results of the tasks it builds on ready there (`priorWork.ts`); only it is judged, as if it
 *                had never been done (`taskAgain.ts`); what comes out is a try with its level (`workspace/taskLevels.ts`). Also from a
 *                free workshop — there the repeat alone is recorded
 *   tools        2026-12-26 (point 15) — the box holds what the tasks judged here need (`taskTools.ts`)
 *   help         always, also for a task on a bench of its own; it chooses its task by itself: the one touched last, else a started one, else
 *                the first open one. What the learner asks for (the place, a search, a hint, the solution, step by step) is noted for the level
 *   calculator   the union of the keys of all open tasks
 *   the panel    open at the first opening with the brief on top; `arkusze/<id>/zadania/<task>` opens it with that task unfolded
 * </code>
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { stageDetour, stageEnter, usePlaceHost, useStageTrail } from '../../../ui/stage/usePlace';
import { answerSignals } from '../../adaptive';
import { benchMemory, benchWho } from '../../benchSign';
import { useBenchStore, useKeptBenchState, useStoredBenchState, type BenchStore } from '../../benchStore';
import { CalcButton, CalcScope } from '../../calc/calcHost';
import { calcHub, calcShown } from '../../calc/calcHub';
import { calcLinesOf, calcLinesWith, type CalcStrip } from '../../calc/calcModel';
import { unionCalcSettings } from '../../calc/calcRule';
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
import { benchJudged, hasNote, planStandings, repeatBegins, repeatEnds, tryEvent, type LevelTask, type RepeatEnd, type TryNote } from '../../workspace/taskLevels';
import type { BenchLayer, LayerLevel } from '../../../pages/motion/bench/benchKits';
import type { Address, BenchStateV2, GoalLine, ToolSpec } from '../../../pages/motion/bench/benchTypes';
import { benchGiven, benchWorld, useBench, type BenchController } from '../../../pages/motion/bench/useBench';
import { Workbench, type BenchRise } from '../../../pages/motion/bench/ui/Workbench';
import type { PanelTask, TaskLineGoal, TaskMaterial, TaskPanelModel } from '../../../pages/motion/bench/ui/taskModel';
import {
  check, isOwnRunner, judge, measuredBy, NO_CHECK, ownGoalsOf, ownRunOf, stateSign, wordPlaces, type CheckMemory, type Judgement, type VerdictWorld
} from '../../../pages/motion/bench/verdict';
import { claimOf, targetsRead, foreignGroups, joinClaims, linksWithout, NO_CLAIM, paleOf, type TaskClaim } from '../../../pages/motion/bench/taskWorld';
import { benchKitsOfWorld } from '../../../pages/motion/bench/worldKits';
import { drawingOf } from '../../../pages/motion/drawing';
import { shareStage } from '../../worldmap/model/labStage';
import { withBenchParts } from '../../../pages/motion/bench/benchKits';
import type { OpenStore } from '../run/openParts';
import type { RunCtx } from '../run/TaskRun';
import { againPosition, againText, readAgain, type AgainRun } from '../run/taskAgain';
import { answerEvents, itemLog, withEvents, type WsTab } from '../run/taskRunModel';
import { againSays, trySays } from '../run/levelWords';
import {
  drawingName, helpSteps, namesOfDrawing, plainLine, pointOfLine, requiredSheets, SHEET_BENCH, sheetObjects, sheetSign, sheetTaskKind, taskObjects,
  taskQuestions, taskState, findWord, type HelpStep, type SheetObject
} from './benchSheet';
import { codeGivenOf, givenOf, makeObject, type MadeObject } from './sheetObjects';
import { allHoldNow, doneWithoutCheck, notesOf, NOTE_KEY, objectOf, partDone, partGoals, sceneKitsOf, taskFinished, taskParts, withNote, worksOf, writeKey, type SheetPart } from './sheetCheck';
import { addressKey, givenWork, keepWas, layReady, layShot, shotOf, tasksBefore, WAS_BENCH, wasFor, type BenchShot, type TaskOn } from './priorWork';
import { taskText } from './sheetWords';
import { toolsOfTask } from './taskTools';
import { TaskContentTexts } from './TaskTexts';
import { SheetRise, type HelpWay, type Rise } from './SheetRise';
import type { DoneNext } from './DoneRise';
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
  /** Where the folds of the worksheet are kept (the task touched last, the brief seen, a task's own bench). */
  readonly open: OpenStore;
  /** The task asked for by the address (`arkusze/<id>/zadania/<task>`): the task panel opens with it unfolded. */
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

/** The name a task's own bench is kept under (`fresh`, `alone`: "Start on an empty bench"). */
export const ownBenchOf = (task: string): string => `${SHEET_BENCH}:${task}`;

/**
 * 2026-12-24 (MAP-USE-ORDER §8.2) — the bench of a FREE WORKSHOP (`ctx.workshop`): kept apart from the worksheet's own bench, which
 * it starts from the first time (what the learner built stays as it was).
 */
export const WORKSHOP_BENCH = `${SHEET_BENCH}|workshop`;

/** 2026-12-26 — the bench of the repeat under way (one per worksheet; its sign names the task and the moment it began). */
export const AGAIN_BENCH = `${SHEET_BENCH}:~again`;

/** A repeat just finished: what it gave (its bench stands until its sign is closed). */
interface AgainOver { readonly run: AgainRun; readonly end: RepeatEnd }

/** What rises for the task being done again (it sees the learner's place as the repeat does); everything else sees it as it is. */
const RUN_RISES: ReadonlySet<Rise['kind']> = new Set(['questions', 'write', 'read', 'help']);

/** Does a task get a bench of its own (and is it judged only there)? */
const ownOnly = (p: WsTaskPlan): boolean => p.task?.fresh === true || p.task?.alone === true;

/** A question's card in words for a row of the checklist. */
const cardLabel = (card: Card): string => { const s = plainLine(card.prompt.map((p) => p.text).join(' ')); return s.length > 90 ? `${s.slice(0, 89)}…` : s; };

/** The calculator's strip of this bench (`null`: nothing written). */
function stripNow(): CalcStrip | null {
  const v = calcHub.view();
  return v.strip.lines.length === 0 ? null : v.strip;
}

/** The live judgement of one task: per part, and the sign of the world it read. */
interface TaskLive { readonly j: ReadonlyMap<string, Judgement>; readonly state: string }

/** The tool that fits the first line not yet right: one that links for a `linked(…)` line, one that marks for a group's line. */
function fittingTool(lines: readonly GoalLine[], j: ReadonlyMap<string, Judgement> | undefined, tools: Iterable<ToolSpec>, usable: (tool: ToolSpec) => boolean): ToolSpec | null {
  const verdictOf = (id: string): string | null => { for (const x of j?.values() ?? []) { const l = x.lines.find((y) => y.id === id); if (l !== undefined) return l.verdict; } return null; };
  const first = lines.find((l) => l.level !== 'never' && verdictOf(l.id) !== 'right');
  if (first === undefined) return null;
  const all = [...tools].filter(usable);
  const links = /\blinked\s*\(/.test(first.when);
  const groups = /\b(made|found|members|groups|groupOf|nearly|missing|ordered|places)\s*\(/.test(first.when);
  if (links) return all.find((x) => x.do.some((s) => 'connect' in s)) ?? null;
  if (groups) return all.find((x) => x.do.some((s) => 'mark' in s)) ?? null;
  return null;
}

function SheetBench({ ctx: given, open, task: asked = null, bar, specs }: WorksheetBenchProps & { readonly specs: readonly SheetObject[] }) {
  const t = useT();
  const { lib, who, seat } = useCtx();
  const ws: Workspace = given.whole.ws;
  const scope = ws.ref ?? ws.id;
  const learnerKey = who?.accountId ?? seat ?? '';
  const store = useBenchStore(benchWho(learnerKey));
  const sign = sheetSign(specs);
  const own = objectOf(ws.bench) ?? {};
  const host = usePlaceHost();
  const trail = useStageTrail();
  const inWorld = trail.some((p) => p.kind === 'map');
  /* 2026-12-26 — a repeat under way (it goes on after a reload), and the one just finished, as long as its sign stands */
  const [again, setAgain] = useState<AgainRun | null>(() => {
    const r = readAgain(open.get('again')?.key);
    return r !== null && given.state.done.has(r.task) && given.shown.tasks.some((p) => p.id === r.task && p.task !== null) ? r : null;
  });
  const [over, setOver] = useState<AgainOver | null>(null);
  const run = over === null ? again : null;
  /* a free workshop (MAP-USE-ORDER §8.2): the same objects and tools, no task judged, nothing recorded; the solved tasks to look at */
  const workshop = given.workshop === true && again === null;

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

  /* -- the tasks -- */
  const avail = useMemo(() => taskAvailability(ws, given.state.done), [ws, given.state.done]);
  const plans = useMemo(() => given.shown.tasks.filter((p) => p.task !== null), [given.shown]);
  const stateOf = useCallback((id: string) => (run?.task === id ? 'open' as const : taskState(id, given.state.done, avail, given.ignoreLocks)), [run, given.state.done, avail, given.ignoreLocks]);
  const partsOf = useCallback((p: WsTaskPlan): SheetPart[] => taskParts(ws, p, sceneKits, (q) => objectOf(lib.entity(q)?.data)), [ws, sceneKits, lib]);
  const partsBy = useMemo(() => new Map(plans.map((p) => [p.id, partsOf(p)] as const)), [plans, partsOf]);
  const allLines = useMemo(() => [...partsBy.values()].flat().flatMap((x) => x.lines), [partsBy]);
  const titleOf = useCallback((p: WsTaskPlan): string => p.task?.title || t('cogitaWorksheet.taskN', { n: p.n }), [t]);

  /*
    2026-12-26 — THE LEARNER'S PLACE AS IT IS (`real`: a repeat from a workshop is recorded, the workshop is not), and as the repeat sees it
    (`ctx`: its task was never done). What is read goes by `ctx`, what is written goes into the real place (`keepIn`).
  */
  const real: RunCtx = useMemo(() => {
    if (given.workshop !== true || again === null) return given;
    const { workshop: _w, record, ...rest } = given;
    return record === undefined ? rest : { ...rest, ...record };
  }, [given, again]);
  const ctx: RunCtx = useMemo(() => {
    if (run === null) return real;
    const position = againPosition(real.position, run, (partsBy.get(run.task) ?? []).map((x) => x.record), [writeKey(run.task)]);
    return { ...real, position, state: readWorkspaceState(position) };
  }, [real, run, partsBy]);
  const realRef = useRef(real);
  realRef.current = real;
  const runRef = useRef(run);
  runRef.current = run;
  const keepIn = useCallback((change: { readonly finished?: string; readonly events?: readonly string[]; readonly now: number }) => {
    const c = realRef.current;
    c.write(nextPosition(c.whole, c.position, { ...change, ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
  }, [ws.ref]);

  /* -- the levels (`taskLevels.ts`): of every task done, and of the laboratory (its weakest) -- */
  const levelTask = useCallback((p: WsTaskPlan): LevelTask => ({ id: p.id, judged: p.task !== null && benchJudged(p.task, real.position) }), [real.position]);
  const { tasks: standings, lab } = useMemo(() => planStandings(given.whole, real.position, given.state.done), [given.whole, given.state.done, real.position]);
  /** Something of a try is noted once: a wrong Check, help asked for (a hint each time in a repeat: so many stand there). */
  const noteTry = useCallback((id: string, note: TryNote) => {
    const c = realRef.current;
    const since = runRef.current?.task === id ? runRef.current.since : 0;
    if (c.workshop === true || (since === 0 && c.state.done.has(id)) || (note !== 'hint' && hasNote(c.position, id, since, note))) return;
    const now = Date.now();
    keepIn({ events: [tryEvent(id, now, note)], now });
  }, [keepIn]);

  /* -- a task's own bench (`fresh`, `alone`), and the one of a repeat: only that task is judged there -- */
  const [ownTask, setOwnTask] = useState<string | null>(() => {
    const k = open.get('own')?.key ?? null;
    return !workshop && k !== null && plans.some((p) => p.id === k && ownOnly(p)) ? k : null;
  });
  /** The one task this bench stands for (`null`: the shared bench). */
  const solo = again?.task ?? (workshop ? null : ownTask);
  const soloPlan = solo === null ? null : plans.find((p) => p.id === solo) ?? null;
  const benchName = again !== null ? AGAIN_BENCH : workshop ? WORKSHOP_BENCH : ownTask === null ? SHEET_BENCH : ownBenchOf(ownTask);
  const againSign = useCallback((r: AgainRun): string => `${sign}|${r.task}|${r.since}`, [sign]);
  const benchSign = again !== null ? againSign(again) : solo === null ? sign : `${sign}|${solo}`;

  /* -- the objects, made once per bench (what is built lives in them; a change of the kits gives the tools, never new objects) -- */
  const kitsAtStart = useRef(kits);
  const made = useMemo(() => specs.flatMap((s, i) => {
    const first = given.whole.tasks.find((p) => taskObjects(p, specs).includes(s.id))?.task?.title ?? '';
    const m = makeObject(s, s.name || drawingName(s.raw) || first || t('cogitaWorksheet.bench.object', { n: i + 1 }), kitsAtStart.current, (d) => lib.withKits(d));
    return m === null ? [] : [m];
  }), [sign]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { for (const m of made) { try { m.object.dispose?.(); } catch { /* gone */ } } }, [made]);
  const objects = useMemo(() => made.map((m) => m.object), [made]);
  /* as written: every object, and what the author marked on it (before the learner's work is laid on) */
  const written = useMemo(() => ({ objects: shotOf(objects, []).objects, given: givenWork(objects) }), [objects]);
  const madeFor = useCallback((question: string): MadeObject | null => made.find((m) => m.spec.questions.includes(question)) ?? null, [made]);

  /* -- the learner's bench, kept (the shared one, or the task's own) -- */
  const readStored = useCallback(() => (workshop ? store.readState(scope, benchName, benchSign, '') ?? readSheetState(store, scope, sign, specs)
    : solo === null ? readSheetState(store, scope, sign, specs) : store.readState(scope, benchName, benchSign, '')),
    [store, scope, sign, solo, benchName, benchSign]); // eslint-disable-line react-hooks/exhaustive-deps
  const stored = useStoredBenchState(store, readStored);
  const keepState = useKeptBenchState(store, scope, benchName, benchSign);
  const [changes, setChanges] = useState(0);
  const onState = useCallback((s: BenchStateV2) => { keepState(s); setChanges((n) => n + 1); }, [keepState]);

  /* -- which tasks are judged here: the open ones of the shared bench, or the one of its own bench -- */
  const judgedIds = useMemo(() => (workshop ? [] : solo !== null ? (stateOf(solo) === 'open' ? [solo] : [])
    : plans.filter((p) => stateOf(p.id) === 'open' && !ownOnly(p)).map((p) => p.id)), [plans, stateOf, solo, workshop]);
  const doneIds = useMemo(() => (solo !== null ? [] : plans.filter((p) => given.state.done.has(p.id) && !ownOnly(p)).map((p) => p.id)), [plans, given.state.done, solo]);
  /* 2026-12-26 (point 15) — what the tasks judged here need of the toolbox; a tool goes with the last task that needs it */
  const toolUse = useMemo(() => new Map(judgedIds.map((id) => [id, toolsOfTask(plans.find((p) => p.id === id)!, partsBy.get(id) ?? [], specs)] as const)), [judgedIds, plans, partsBy, specs]);

  /* -- the task touched last (help, the calculator's name, the objects laid at the start) -- */
  const [touched, setTouched] = useState<string | null>(() => asked ?? open.get('bench')?.key ?? null);
  const touch = useCallback((id: string) => { setTouched(id); open.put('bench', id); }, [open]);

  /* -- the steps of the bench that are the worksheet's -- */
  const benchRef = useRef<BenchController | null>(null);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const notes = notesOf(ctx.state);
  const addNote = useCallback((text: string) => {
    const c = ctxRef.current;
    if (text.trim() === '' || c.workshop === true) return;
    keepIn({ events: [textEvent(NOTE_KEY, Date.now(), withNote(notesOf(c.state), text, NOTES_MAX))], now: Date.now() });
  }, [keepIn]);
  const [rise, setRiseNow] = useState<{ readonly rise: Rise; readonly task: string | null; readonly n: number } | null>(null);
  const setRise = useCallback((r: Rise | null, task: string | null = null) => setRiseNow((was) => (r === null ? null : { rise: r, task, n: (was?.n ?? 0) + 1 })), []);
  const openShelf = useCallback((id: string) => {
    if (id.startsWith('res:')) setRise({ kind: 'resource', id: id.slice(4) });
    else if (id.startsWith('met:')) setRise({ kind: 'method', id: id.slice(4) });
    else if (id === 'note') setRise({ kind: 'notebook' });
    else if (id === 'result') setRise({ kind: 'result' });
    else if (id === 'brief') setRise({ kind: 'intro' });
  }, [setRise]);
  const doCheckRef = useRef<() => void>(() => undefined);

  /* -- the pale work of tasks done (state, from the last judgement) -- */
  const [pale, setPale] = useState<{ readonly groups: readonly string[]; readonly links: readonly Address[] } | undefined>(undefined);
  const firstObjects = useMemo(() => {
    const p = plans.find((x) => x.id === (solo ?? touched)) ?? plans.find((x) => stateOf(x.id) === 'open') ?? plans[0];
    return p === undefined ? [] : taskObjects(p, specs);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bench = useBench({
    objects, ...(firstObjects.length === 0 ? {} : { shown: firstObjects }), kits,
    tasks: { order: plans.map((p) => p.id), open: judgedIds, done: [...given.state.done], use: toolUse },
    sign: benchSign, state: stored, onState,
    steps: { open: openShelf, take: (what) => addNote(what), check: () => doCheckRef.current(), calculate: () => calcHub.open() },
    memory: benchMemory(learnerKey, scope),
    ...(pale === undefined ? {} : { pale })
  });
  benchRef.current = bench;

  /* what a program judges over its own run: the lines of every task judged here */
  const judgedLines = useMemo(() => judgedIds.flatMap((id) => (partsBy.get(id) ?? []).flatMap((x) => x.lines)), [judgedIds, partsBy]);
  useEffect(() => {
    for (const m of made) {
      const o = m.object as unknown as { setGoals?: (g: ReturnType<typeof ownGoalsOf>) => void };
      if (isOwnRunner(m.object) && typeof o.setGoals === 'function') { try { o.setGoals(ownGoalsOf(judgedLines)); } catch { /* not this one */ } }
    }
  }, [made, judgedLines]);
  /* the lines a scene measures itself: compiled once when the lines are set, by the object whose names a line uses (§10.3) */
  const measured = useMemo(() => measuredBy(objects, allLines), [objects, allLines]);

  /* -- the world a verdict reads (all objects, the calculator, what is measured, what programs judged of their runs) -- */
  const worldOf = useCallback((b: Pick<BenchController, 'objects' | 'groups'>): VerdictWorld => {
    const strip = stripNow();
    return {
      ...benchWorld(b), calc: strip === null ? [] : calcLinesOf(strip, t.lang), ...(strip === null ? {} : { recalc: (n: number, v: number) => calcLinesWith(strip, n, v, t.lang) }),
      measured, ownRuns: objects.flatMap((o) => (isOwnRunner(o) ? [ownRunOf(o)] : []))
    };
  }, [measured, objects, t.lang]);
  /* the claims of every task (what its targets use), from the full world: a task is judged without what serves only the others */
  const claims = useRef(new Map<string, TaskClaim>());
  const taskWorld = useCallback((b: BenchController, base: VerdictWorld, id: string): VerdictWorld => {
    const mine = claims.current.get(id) ?? NO_CLAIM;
    const others = joinClaims([...claims.current].filter(([k]) => k !== id).map(([, c]) => c));
    const foreign = foreignGroups(mine, others);
    const w = foreign.size === 0 ? base : { ...base, ...benchWorld(b, (g) => !foreign.has(g)) };
    const links = linksWithout(w, mine, others);
    return links === w.links ? w : { ...w, links };
  }, []);
  const judgeParts = (ps: readonly SheetPart[], world: VerdictWorld): Map<string, Judgement> => {
    const j = new Map<string, Judgement>();
    for (const x of ps) if (x.lines.length > 0) { try { j.set(x.id, judge({ lines: x.lines, targets: x.targets, world, defaults: kits.defaults })); } catch { /* not judged */ } }
    return j;
  };

  /* -- every open task judged after each change; again only what a change can affect (the sign of the world it reads) -- */
  const [live, setLive] = useState<ReadonlyMap<string, TaskLive>>(new Map());
  const cache = useRef(new Map<string, TaskLive>());
  const claimSign = useRef('');
  const [judgeMs, setJudgeMs] = useState(0);
  const runningNow = bench.running.size > 0;
  /* a program's playback shown on a scene is never the learner's work (PROGRAM, WB-PROGRAM-13): while one plays, nothing is judged */
  const driving = made.some((m) => m.spec.sort === 'program' && bench.running.has(m.spec.id));
  const progressOf = useRef(new Map<string, number>());
  useEffect(() => {
    if (driving) return undefined;
    const ids = [...new Set([...judgedIds, ...doneIds])].filter((id) => (partsBy.get(id) ?? []).some((x) => x.lines.length > 0));
    if (ids.length === 0) { if (live.size > 0) setLive(new Map()); return undefined; }
    const run = () => {
      const b = benchRef.current;
      if (b === null) return;
      const t0 = performance.now();
      const base = worldOf(b);
      const sign0 = stateSign(base);
      if (claimSign.current !== sign0) {
        claimSign.current = sign0;
        const next = new Map<string, TaskClaim>();
        for (const id of ids) {
          const ps = partsBy.get(id) ?? [];
          next.set(id, claimOf(judgeParts(ps, base).values(), targetsRead(ps.flatMap((x) => x.lines), ps.flatMap((x) => x.targets.map((g) => g.id)))));
        }
        claims.current = next;
      }
      const out = new Map<string, TaskLive>();
      let moved: string | null = null;
      for (const id of judgedIds) {
        const ps = partsBy.get(id) ?? [];
        if (!ps.some((x) => x.lines.length > 0)) continue;
        const w = taskWorld(b, base, id);
        const s = stateSign(w);
        const was = cache.current.get(id);
        const now = was !== undefined && was.state === s ? was : { j: judgeParts(ps, w), state: s };
        cache.current.set(id, now);
        out.set(id, now);
        const ok = [...now.j.values()].reduce((n, x) => n + x.lines.filter((l) => l.verdict === 'right' && (l.level === 'must' || l.level === 'should')).length, 0);
        const before = progressOf.current.get(id);
        if (before !== undefined && ok !== before && moved === null) moved = id;
        progressOf.current.set(id, ok);
      }
      /* what serves only tasks done (and no open task) is drawn pale */
      const doneClaim = joinClaims(doneIds.map((id) => claims.current.get(id) ?? NO_CLAIM));
      const openClaim = joinClaims(judgedIds.map((id) => claims.current.get(id) ?? NO_CLAIM));
      const p = paleOf(base, doneClaim, openClaim);
      setPale((was) => (was !== undefined && JSON.stringify(was) === JSON.stringify(p) ? was : p));
      setLive(out);
      setJudgeMs(Math.round((performance.now() - t0) * 10) / 10);
      if (moved !== null) setTouched(moved);
    };
    const first = window.setTimeout(run, 120);
    const tick = runningNow ? window.setInterval(run, 700) : null;
    return () => { window.clearTimeout(first); if (tick !== null) window.clearInterval(tick); };
  }, [judgedIds, doneIds, partsBy, changes, runningNow, driving, worldOf, kits.defaults]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- Check (S6): judge, record, grade the questions, done when every part is -- */
  const checked = useRef(new Map<string, Judgement>());
  const memories = useRef(new Map<string, CheckMemory>());
  const recorded = useRef(new Map<string, string>());
  const outcomes = useRef(new Map<string, boolean>());
  const progress = useRef(new Map<string, number>());
  const stuckOf = useRef(new Map<string, number>());
  const helped = useRef(new Set<string>());
  const openedAt = useRef(Date.now());
  const offerAfter = Math.max(1, kits.defaults.offerHelpAfter ?? 3);
  const via = contextVia('worksheet', ws.id);

  /* 2026-12-26 (owner) — a finished task gets its sign at once (`asked`: answered in the panel — the verdict first, the sign after "Next"). */
  const finishWith = useCallback((p: WsTaskPlan, events: readonly string[], now: number, ps: readonly SheetPart[], asked = false, read = false): boolean => {
    const c = ctxRef.current;
    const at = WORKSPACE_POSITION(ws.id);
    const after = withEvents(c.position, at, events, now);
    const st: WorkspaceState = readWorkspaceState(after);
    const done = !c.state.done.has(p.id) && (read || taskFinished(p, ps, st, itemLog(after, p.id), (st.texts.get(writeKey(p.id))?.text ?? '') !== ''));
    const r = runRef.current;
    if (r?.task === p.id) {
      /* 2026-12-26 — done again: the try is over; when it counted, its level is kept with it */
      const was = realRef.current;
      const end = done ? repeatEnds(withEvents(was.position, at, events, now), levelTask(p), r.since, now) : null;
      keepIn({ events: [...events, ...(end?.events ?? [])], now });
      if (end !== null) { setOver({ run: r, end }); open.put('again', '-'); }
    } else {
      keepIn({ events, now, ...(done ? { finished: p.id } : {}) });
      if (done && solo === null && !workshop) keepOpened.current(p.id);
    }
    if (done) {
      const b = benchRef.current;
      b?.setDone([p.id]);
      const left = plans.filter((x) => x.id !== p.id && !realRef.current.state.done.has(x.id)).length;
      b?.say(left === 0 && r === null ? t('bench.say.doneAll', { name: titleOf(p) }) : t('bench.say.done', { name: titleOf(p) }), { label: t('bench.tasks.title'), run: () => benchRef.current?.openPanel({ kind: 'tasks' }) }, 'done');
      if (!asked) setRise({ kind: 'done' }, p.id);
    }
    return done;
  }, [ws.id, plans, t, titleOf, setRise, keepIn, levelTask, open, solo, workshop]); // eslint-disable-line react-hooks/exhaustive-deps
  /** What is built (scenes, programs) as it stands when a task is finished: kept for the tasks that open now — a repeat of them begins there. */
  const keepOpened = useRef<(finished: string) => void>(() => undefined);
  keepOpened.current = (finished: string) => {
    const c = realRef.current;
    const built = made.filter((m) => m.spec.sort !== 'text').map((m) => m.object);
    if (built.length === 0) return;
    const after = taskAvailability(ws, new Set([...c.state.done, finished]));
    const opened = plans.filter((x) => x.id !== finished && !c.state.done.has(x.id) && avail.get(x.id)?.state === 'locked' && after.get(x.id)?.state !== 'locked').map((x) => x.id);
    if (opened.length === 0) return;
    const next = keepWas(store.readState(scope, WAS_BENCH, sign, ''), sign, opened, shotOf(built, []).objects, Date.now());
    if (next !== null) store.writeState(scope, WAS_BENCH, sign, next);
  };

  const record = useCallback((card: Card, outcome: Outcome, given: unknown) => {
    const c = ctxRef.current;
    if (c.mode !== 'learn' || c.learner === null) return;
    const tags = outcome.correct ? [] : answerSignals(card, card.entity === undefined ? null : lib.entity(card.entity)?.data ?? null, given, outcome).tags;
    c.learner.record(card, outcome.correctness, {
      via, ms: Math.max(0, Date.now() - openedAt.current), ...(card.params === undefined ? {} : { params: card.params }), ...(card.seed === undefined ? {} : { seed: card.seed }), ...(tags.length === 0 ? {} : { tags })
    });
  }, [lib, via]);

  const openQuestions = useCallback((p: WsTaskPlan) => {
    touch(p.id);
    openedAt.current = Date.now();
    const q = taskQuestions(p);
    setRise(q.asked.length > 0 ? { kind: 'questions' } : p.task?.write === true ? { kind: 'write' } : { kind: 'read' }, p.id);
  }, [touch, setRise]);

  /*
    `quiet` (Z6, WB-0-20; SCREEN §6): the same Check, unasked, when everything of a task holds now — nothing is stopped, nothing rises,
    nothing at all is written unless every part and every question answered with the hands is right at this moment; once per state.
    A task with work and a question: the work is recorded and the question is offered (§10.6).
  */
  const quietDone = useRef(new Map<string, string>());
  /** How often the bench had changed when the repeat began. */
  const againFrom = useRef(0);
  const doCheck = useCallback(async (p: WsTaskPlan, quiet = false) => {
    const b = benchRef.current;
    if (p.task === null || b === null) return;
    if (stateOf(p.id) === 'locked') return;
    const ps = partsBy.get(p.id) ?? [];
    if (ps.length === 0) { if (!quiet) openQuestions(p); return; }
    touch(p.id);
    if (!quiet) {
      for (const m of made) if (m.python !== null && m.python.pending()) b.onDirect(() => m.python!.commit());
      /* what a program's playback shows on a scene is not judged: the playback stops and the scene gives back its own state first */
      for (const m of made) if (m.spec.sort === 'program' && b.running.has(m.spec.id)) b.toggleRun(m.spec.id);
      for (const m of made) { try { m.object.driven?.()?.show(null); } catch { /* not driven */ } }
      for (const m of made) { const o = m.object as unknown as { settled?: () => Promise<unknown> }; if (isOwnRunner(m.object) && typeof o.settled === 'function') { try { await o.settled(); } catch { /* as it stands */ } } }
    }
    const world = taskWorld(b, worldOf(b), p.id);
    const now = Date.now();
    const strip = stripNow();
    if (quiet) {
      const signNow = stateSign(world);
      if (quietDone.current.get(p.id) === signNow) return;
      const holds = judgeParts(ps, world);
      if (!allHoldNow(ps.filter((x) => x.lines.length > 0), holds) || ps.some((x) => x.code)) return;
      for (const part of ps) {
        if (part.item === null || part.card === null || partDone(part, p.id, ctx.state)) continue;
        const m = madeFor(part.item.question);
        if (m !== null && !checkCard(part.card, { ...givenOf(m), ...benchGiven(b), ...(strip === null ? {} : { strip }) }).correct) return;
      }
      quietDone.current.set(p.id, signNow);
    }
    const events: string[] = [];
    /* 2026-12-26 — a wrong Check: asked for, and something of the task is there and not right (what is still empty is no mistake) */
    let mistake = false;
    const hints = ctx.state.hints.get(p.id) ?? 0;
    let open1: { readonly part: SheetPart; readonly j: Judgement } | null = null;
    let wrongCard: string | null = null;
    let right = 0;
    for (const part of ps) {
      const j = part.lines.length === 0 ? null : judge({ lines: part.lines, targets: part.targets, world, defaults: kits.defaults });
      if (j !== null) {
        checked.current.set(part.id, j);
        if (j.lines.some((l) => (l.level === 'never' || l.level === 'must' || l.level === 'should') && (l.verdict === 'wrong' || l.verdict === 'close'))) mistake = true;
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
      if (!outcome.correct && !was && j === null) mistake = true;
      if (outcome.correct || was) right += 1;
      else if (open1 === null && j !== null) open1 = { part, j };
      else if (wrongCard === null) wrongCard = cardLabel(part.card);
      /* S10 — the answer counts for its group and tower like any other: once per changed bench, never again once it was done */
      const signNow = j?.state ?? stateSign(world);
      if (!was && recorded.current.get(part.id) !== signNow) { recorded.current.set(part.id, signNow); record(part.card, outcome, given); }
      if (outcome.correct && !was) events.push(...answerEvents({ task: p.id, item: part.item, outcome, given, now, taskHints: hints, helped: helped.current.has(p.id) }));
    }
    const since = runRef.current?.task === p.id ? runRef.current.since : 0;
    if (!quiet && mistake && !ctx.state.done.has(p.id) && !hasNote(realRef.current.position, p.id, since, 'wrong')) events.push(tryEvent(p.id, now, 'wrong'));
    const done = finishWith(p, events, now, ps) || ctx.state.done.has(p.id);
    /* §10.6 — the work holds, the task still asks its question: it is offered now */
    if (!done && open1 === null && wrongCard === null && taskQuestions(p).asked.length > 0) {
      b.say(t('cogitaWorksheet.bench.questionReady'), { label: t('bench.tasks.answer'), run: () => openQuestions(p) });
      return;
    }
    if (quiet || done) return;
    /* Check asked: ONE sentence, the next missing thing; after several Checks without progress, help is offered */
    let sentence = '';
    if (open1 !== null) {
      const r = check(memories.current.get(open1.part.id) ?? NO_CHECK, open1.j, open1.part.lines, open1.part.targets);
      memories.current.set(open1.part.id, r.memory);
      sentence = r.message.main || r.message.detail || r.message.rightText;
    } else if (wrongCard !== null) sentence = t('cogitaWorksheet.bench.notYetOf', { name: wrongCard });
    if (sentence === '') sentence = t('cogitaWorksheet.bench.holdsSoFar');
    const before = progress.current.get(p.id) ?? -1;
    progress.current.set(p.id, Math.max(before, right));
    const stuck = right > before ? 0 : (stuckOf.current.get(p.id) ?? 0) + 1;
    stuckOf.current.set(p.id, stuck);
    b.openPanel(null);
    b.say(sentence, stuck >= offerAfter ? { label: t('bench.help'), run: () => setRise({ kind: 'help' }, p.id) } : undefined);
  }, [ctx.state, partsBy, stateOf, made, worldOf, taskWorld, kits.defaults, madeFor, record, finishWith, openQuestions, touch, offerAfter, setRise, t]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the bench's own step `check` (a tool that checks): the task touched last */
  const helpTask = useMemo(() => {
    const pick = (id: string | null) => (id === null ? undefined : plans.find((x) => x.id === id && judgedIds.includes(x.id)));
    return pick(touched) ?? plans.find((x) => judgedIds.includes(x.id) && (progressOf.current.get(x.id) ?? 0) > 0) ?? plans.find((x) => judgedIds.includes(x.id)) ?? soloPlan ?? null;
  }, [touched, plans, judgedIds, soloPlan, live]); // eslint-disable-line react-hooks/exhaustive-deps
  doCheckRef.current = () => { if (helpTask !== null) void doCheck(helpTask); };
  /* every task judged in full is done the moment it all holds; work and a question: the question is offered */
  useEffect(() => {
    if (driving) return;
    /* a repeat is never done before something was done in it */
    if (run !== null && changes === againFrom.current) return;
    for (const id of judgedIds) {
      const p = plans.find((x) => x.id === id);
      const l = live.get(id);
      if (p === undefined || l === undefined || ctx.state.done.has(id)) continue;
      const ps = partsBy.get(id) ?? [];
      const worked = ps.filter((x) => x.lines.length > 0);
      const can = doneWithoutCheck(p, ps) || (taskQuestions(p).asked.length > 0 && p.task?.write !== true && worked.length > 0 && worked.length === ps.length);
      if (can && allHoldNow(worked, l.j)) void doCheck(p, true);
    }
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- questions in the panel, a text written, a task read -- */
  const riseTask = rise?.task ?? helpTask?.id ?? null;
  const risePlan = plans.find((x) => x.id === riseTask) ?? null;
  const onAnswer = useCallback((item: Parameters<typeof answerEvents>[0]['item'], a: ContextAnswer) => {
    const p = risePlan;
    if (p === null) return;
    const c = ctxRef.current;
    const now = Date.now();
    const open2 = item.kind === 'question' && item.finding !== undefined && c.whole.findings.get(item.finding)?.key === null;
    const prior = itemLog(c.position, p.id).get(item.key);
    finishWith(p, answerEvents({ task: p.id, item, outcome: a.outcome, given: a.given, now, taskHints: c.state.hints.get(p.id) ?? 0, open: open2, ...(prior === undefined ? {} : { prior }) }), now, partsBy.get(p.id) ?? [], true);
  }, [risePlan, finishWith, partsBy]);
  const onWrite = useCallback((text: string) => {
    const p = risePlan;
    if (p === null) return;
    const now = Date.now();
    finishWith(p, [textEvent(writeKey(p.id), now, text)], now, partsBy.get(p.id) ?? []);
  }, [risePlan, finishWith, partsBy]);
  const onRead = useCallback(() => {
    if (risePlan !== null) finishWith(risePlan, [], Date.now(), partsBy.get(risePlan.id) ?? [], false, true);
  }, [risePlan, finishWith, partsBy]);

  const lockWhy = useCallback((a: Availability | undefined): string => {
    const names = (a?.reasons ?? []).flatMap((r) => (r.kind === 'task' ? [r.id] : r.kind === 'finding' ? [r.task] : []))
      .map((id) => plans.find((x) => x.id === id)).flatMap((x) => (x === undefined ? [] : [x.task?.title || t('cogitaWorksheet.taskN', { n: x.n })]));
    return names.length === 0 ? t('cogitaWorksheet.bench.lockedLater') : t('cogitaWorksheet.bench.lockedBy', { list: [...new Set(names)].join(', ') });
  }, [plans, t]);

  /* -- help (§9.4) — for the task it chooses by itself -- */
  const findTool = useMemo(() => [...kits.tools.values()].find((tool) => tool.do.some((s) => 'find' in s)) ?? null, [kits.tools]);
  const hp = risePlan ?? helpTask;
  const w = hp?.task ?? null;
  const hpParts = useMemo(() => (hp === null ? [] : partsBy.get(hp.id) ?? []), [hp, partsBy]);
  const towers = useMemo(() => [...new Set((hp?.items ?? []).flatMap((c) => (c.kind === 'question' ? c.card?.about ?? [] : [])))], [hp]);
  const solutionFor = useCallback((parts: readonly SheetPart[], on?: string): { readonly object: MadeObject; readonly world: unknown } | null => {
    for (const part of parts) {
      const spec = part.card?.answer.form === 'interactive' ? part.card.answer : null;
      if (spec === null || spec.sceneTask === undefined || part.item === null) continue;
      const m = madeFor(part.item.question);
      if (m === null || m.program === null || (on !== undefined && m.spec.id !== on)) continue;
      const raw = m.spec.sort === 'text' ? withBenchParts(m.spec.raw, kitsAtStart.current, 'text') : m.spec.raw;
      let got: ReturnType<typeof solutionGiven> = null;
      try { got = solutionGiven(spec.sceneTask, drawingOf(lib.withKits(raw) as Raw).live, spec.fixed); } catch { got = null; }
      if (got !== null && got.world !== null) return { object: m, world: got.world };
    }
    return null;
  }, [madeFor, lib]);
  const solutionOf = useMemo(() => solutionFor(hpParts), [solutionFor, hpParts]);
  /* 2026-12-26 — the same help for every task (a task done alone has only its own bench) */
  const steps = w === null ? [] : helpSteps(kits.defaults.help ?? [], w, { find: findTool !== null && findWord(w) !== '', hint: (w.hints.length > 0 || w.methods.length > 0 || (inWorld && towers.length > 0)), show: solutionOf !== null || w.solution !== undefined });
  const hintsShown = hp === null ? 0 : ctx.state.hints.get(hp.id) ?? 0;
  const [shown, setShown] = useState<string | null>(null);

  const placeOf = useCallback((p: WsTaskPlan): Address | null => {
    const b = benchRef.current;
    if (b === null) return null;
    return lineAddress((partsBy.get(p.id) ?? []).flatMap((x) => x.lines), live.get(p.id)?.j, b, made, specs);
  }, [partsBy, live, made, specs]);
  /** `false`: there is no place to show (then nothing was helped). */
  const place = useCallback((): boolean => {
    const b = benchRef.current;
    if (b === null || hp === null) return false;
    const at = placeOf(hp);
    if (at === null) { b.say(t('cogitaWorksheet.bench.noPlace')); return false; }
    if (!b.shown.includes(at.object)) b.lay(at.object, 0);
    b.openPanel(null);
    window.setTimeout(() => { b.pulseAt(at); }, 0);
    return true;
  }, [hp, placeOf, t]);
  /* a hint opened: in the first try as always (`ws:h`), in a repeat with the repeat (its hints stand closed again) */
  const oneHint = useCallback((id: string) => {
    if (runRef.current?.task === id) { noteTry(id, 'hint'); return; }
    const now = Date.now();
    keepIn({ events: [hintEvent(id, (ctxRef.current.state.hints.get(id) ?? 0) + 1)], now });
  }, [keepIn, noteTry]);
  const onStep = useCallback((s: HelpStep) => {
    const b = benchRef.current;
    if (b === null || w === null || hp === null) return;
    if (s === 'place') { if (place()) noteTry(hp.id, 'help'); return; }
    noteTry(hp.id, 'help');
    if (s === 'find' && findTool !== null) {
      b.runOption(findTool.id);
      const word = findWord(w);
      window.setTimeout(() => { const now = benchRef.current; if (now?.asking !== null && now?.asking !== undefined && word !== '') now.answer(word); }, 0);
      return;
    }
    if (s === 'show') {
      helped.current.add(hp.id);
      oneHint(hp.id);
      if (solutionOf !== null) b.onDirect(() => { solutionOf.object.object.load(solutionOf.world); return true; });
      setShown(hp.id);
    }
  }, [w, hp, place, findTool, solutionOf, noteTry, oneHint]);
  const onHint = useCallback(() => { if (hp !== null) oneHint(hp.id); }, [hp, oneHint]);
  const ways: HelpWay[] = w === null ? [] : [
    ...w.methods.flatMap((id) => { const m = ws.methods.find((x) => x.id === id); return m === undefined ? [] : [{ id: `met:${id}`, label: t('cogitaWorksheet.bench.method', { name: m.name }), go: () => setRise({ kind: 'method', id }) }]; }),
    /* 2026-12-23 (Z6) — the tower by its label (the running app showed its raw id). */
    ...(inWorld ? towers.map((id) => { const e = lib.entity(id); return { id: `tower:${id}`, label: t('cogitaWorksheet.bench.tower', { name: e === undefined ? id : labelOf(e, lib.look) }), go: () => stageDetour(`tower:${id}`) }; }) : []),
    ...(ctx.mode === 'learn' && ctx.learner !== null ? [{ id: 'teach', label: t('cogitaWorksheet.bench.teachWay'), go: () => { if (hp !== null) noteTry(hp.id, 'help'); setRise({ kind: 'teach' }, hp?.id ?? null); } }] : [])
  ];
  const solution = w === null || shown !== hp?.id ? null : (
    <div className="wsb-solution" data-wsb-solution="">{w.solution !== undefined && <p>{plainLine(w.solution)}</p>}{solutionOf !== null && <p className="cg-muted">{t('cogitaWorksheet.bench.solutionLaid')}</p>}</div>
  );

  /* -- S14: what is recommended before; W3: going back to the world with what was built -- */
  const requires = useMemo(() => requiredSheets(ws, (ref) => {
    const hit = lib.docs('worksheet').find((d) => d.id === ref || (typeof d.data.ref === 'string' && d.data.ref.replace(/^@+/, '') === ref.replace(/^@+/, '')));
    return hit === undefined ? null : { id: hit.id, name: typeof hit.data.name === 'string' ? hit.data.name : ref };
  }).map((r) => ({ ref: r.ref, name: r.name, go: r.id === null ? null : inWorld ? () => stageEnter(`lab:${r.id}`) : sheetLink(r.id) })), [ws, lib, inWorld]);
  /* the stages of the building as the map counts them (RUIN's rule: the share of the done tasks by weight) */
  const builtFrom = useRef(given.state.done);
  const stageOf = (done: ReadonlySet<string>): number => shareStage(plans.map((p) => ({ weight: p.task?.weight ?? 1, done: done.has(p.id) })));
  const leave = host === null ? null : given.workshop === true ? () => host.leave({ changed: false }) : () => host.leave({ changed: true, built: { lab: ws.id, from: stageOf(builtFrom.current), to: stageOf(given.state.done) } });

  /* -- "Show on the bench": the panel closes, the task's objects are laid, the fitting tool is taken, the next place pulses once -- */
  const showTask = useCallback((p: WsTaskPlan) => {
    const b = benchRef.current;
    if (b === null) return;
    touch(p.id);
    b.openPanel(null);
    const ids = taskObjects(p, specs);
    if (ids[0] !== undefined) b.lay(ids[0], 0);
    if (ids[1] !== undefined) b.lay(ids[1], 1);
    const ps = partsBy.get(p.id) ?? [];
    const tool = fittingTool(ps.flatMap((x) => x.lines), live.get(p.id)?.j, kits.tools.values(), (x) => b.toolEntries().some((e) => 'held' in e && e.held.tool === x.id));
    const at = placeOf(p);
    if (tool !== null) b.takeTool({ tool: tool.id, category: '', bound: null });
    if (at !== null) window.setTimeout(() => { if (!b.shown.includes(at.object)) b.lay(at.object, 0); b.pulseAt(at); }, 30);
  }, [touch, specs, partsBy, live, kits.tools, placeOf]);

  /* -- a task's own bench: start it, and go back to the shared one (which stays as it was) -- */
  const startOwn = useCallback((id: string) => { setOwnTask(id); open.put('own', id); touch(id); benchRef.current?.openPanel(null); }, [open, touch]);
  const backShared = useCallback(() => { setOwnTask(null); open.put('own', ''); benchRef.current?.openPanel(null); }, [open]);

  /*
    -- 2026-12-26 — A TASK AGAIN: a bench of its own from nothing, the right results of the tasks it builds on ready there. They are composed
    on the objects themselves (nothing else can judge them) and the bench of now is laid back at once; the shared bench is never changed.
  */
  const readyFor = (p: WsTaskPlan): { readonly shot: BenchShot; readonly missing: readonly string[] } => {
    const nothing: BenchShot = { objects: written.objects, groups: [] };
    const b = benchRef.current;
    if (b === null || ownOnly(p)) return { shot: nothing, missing: [] };
    for (const id of [...b.running]) b.toggleRun(id);
    const before = shotOf(objects, []);
    const live1 = solo === null && !workshop;
    const kept = live1 ? null : readSheetState(store, scope, sign, specs);
    const shared: BenchShot = live1 ? shotOf(objects, b.groups) : kept === null ? nothing : { objects: kept.objects, groups: kept.groups };
    const first = tasksBefore(ws, p.id).filter((id) => plans.some((x) => x.id === id && !ownOnly(x)));
    const needed = first.filter((id) => (partsBy.get(id) ?? []).some((x) => x.lines.length > 0));
    const was = wasFor(store.readState(scope, WAS_BENCH, sign, ''), p.id);
    const isBuilt = new Set(made.filter((m) => m.spec.sort !== 'text').map((m) => m.spec.id));
    const solved = new Map([...isBuilt].flatMap((id) => { const s = [...first].reverse().map((x) => solutionFor(partsBy.get(x) ?? [], id)).find((x) => x !== null); return s === undefined || s === null ? [] : [[id, s.world] as const]; }));
    if (needed.length === 0) return { shot: was === null ? nothing : { objects: { ...written.objects, ...was }, groups: [] }, missing: [] };
    const objectsOf = (id: string): string[] => { const x = plans.find((y) => y.id === id); return x === undefined ? [] : taskObjects(x, specs); };
    /* what a scene does over time is not judged in a moment: laid as it stood when it was right, it counts as right */
    const sure = new Set(needed.filter((id) => { const on = objectsOf(id); return on.length > 0 && on.every((o) => isBuilt.has(o) && (was?.[o] !== undefined || solved.has(o))); }));
    try {
      return layReady({
        objects, written: written.objects, given: written.given, shared, needed, task: p.id, whole: !objectsOf(p.id).some((o) => isBuilt.has(o)),
        built: (id) => (isBuilt.has(id) ? was?.[id] ?? solved.get(id) ?? written.objects[id] : undefined),
        judge: (id, groups): TaskOn => {
          const ps = partsBy.get(id) ?? [];
          const worked = ps.filter((x) => x.lines.length > 0);
          const j = judgeParts(ps, worldOf({ objects: b.objects, groups }));
          const read = targetsRead(ps.flatMap((x) => x.lines), ps.flatMap((x) => x.targets.map((g) => g.id)));
          return {
            claim: claimOf(j.values(), read), holds: sure.has(id) || (worked.length > 0 && worked.every((x) => j.get(x.id)?.done === true)),
            right: new Set([...j.values()].flatMap((x) => x.pieces.filter((q) => (q.verdict === 'right' || q.verdict === 'close') && read.has(q.target)).map((q) => addressKey(q.at, q.group))))
          };
        },
        links: (mine, others, groups) => paleOf(worldOf({ objects: b.objects, groups }), mine, others).links
      });
    } finally { layShot(objects, before, written.objects); }
  };
  /** What a try left in this component goes: the next one begins without it. */
  const forgetTry = (id: string) => {
    for (const x of partsBy.get(id) ?? []) for (const m of [checked, memories, recorded, outcomes]) m.current.delete(x.id);
    for (const m of [cache, progress, progressOf, stuckOf, quietDone]) m.current.delete(id);
    helped.current.delete(id);
    setShown(null);
  };
  const beginAgain = (id: string) => {
    const p = plans.find((x) => x.id === id);
    if (p === undefined || !given.state.done.has(id)) return;
    const { shot, missing } = readyFor(p);
    const now = Date.now();
    const r: AgainRun = { task: id, since: now };
    /* a level known only from before gets its line, so that nothing done now can make it look worse */
    const freeze = repeatBegins(given.position, levelTask(p));
    if (freeze.length > 0) (given.record?.write ?? given.write)(nextPosition(given.whole, given.position, { events: freeze, now, ...(ws.ref === undefined ? {} : { ref: ws.ref }) }));
    store.writeState(scope, AGAIN_BENCH, againSign(r), { v: 2, sign: againSign(r), at: now, objects: shot.objects, groups: shot.groups });
    forgetTry(id);
    againFrom.current = changes;
    setOver(null);
    setAgain(r);
    open.put('again', againText(r));
    setRise(null);
    const names = missing.flatMap((x) => { const q = plans.find((y) => y.id === x); return q === undefined ? [] : [titleOf(q)]; });
    window.setTimeout(() => {
      const b = benchRef.current;
      if (b === null) return;
      b.openPanel(null);
      b.say(names.length === 0 ? t('bench.again.begun', { name: titleOf(p) }) : t('bench.again.missing', { list: names.join(', ') }));
      if ((partsBy.get(id) ?? []).length === 0) openQuestions(p); else touch(id);
      const ids = taskObjects(p, specs);
      if (ids[0] !== undefined) b.lay(ids[0], 0);
    }, 0);
  };
  const endAgain = useCallback(() => {
    if (again === null) return;
    forgetTry(again.task);
    setAgain(null);
    setOver(null);
    open.put('again', '-');
    benchRef.current?.openPanel(null);
    setRise(null);
  }, [again, open, setRise]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- the model of the task circle and the task panel -- */
  const goalsOf = (p: WsTaskPlan): TaskLineGoal[] => (partsBy.get(p.id) ?? []).flatMap((part) => {
    const was = partDone(part, p.id, ctx.state);
    const l = live.get(p.id);
    const g = partGoals(part, l?.j.get(part.id) ?? null, checked.current.get(part.id) ?? null, l?.state ?? null,
      { whole: part.card === null ? '' : cardLabel(part.card), line: (n) => t('cogitaWorksheet.bench.line', { n }) }, was ? 'right' : outcomes.current.get(part.id) === false ? 'wrong' : null);
    return was ? g.map((x) => (x.verdict === 'right' ? x : { ...x, verdict: x.verdict ?? 'right' })) : g;
  });
  /* a workshop: only the solved tasks, to look at — no action */
  const panelTasks: PanelTask[] = (given.workshop === true ? plans.filter((p) => given.state.done.has(p.id)) : plans).map((p) => {
    const st = stateOf(p.id);
    const k = p.task!;
    const goals = goalsOf(p);
    const works = worksOf(goals);
    const q = taskQuestions(p);
    const ps = partsBy.get(p.id) ?? [];
    const here = solo === null ? !ownOnly(p) : solo === p.id;
    const standing = standings.get(p.id);
    const repeats = run?.task === p.id;
    const canWork = st === 'open' && here;
    const more = <TaskContentTexts ctx={ctx} task={p} done={st === 'done'} />;
    return {
      id: p.id, title: titleOf(p), text: taskText(p, ctx.whole, ctx.state) || titleOf(p), state: st,
      ...(st === 'locked' ? { why: lockWhy(avail.get(p.id)) } : {}),
      ...(works.all > 0 && st === 'open' ? { progress: { ok: works.ok, all: works.all } } : {}),
      ...(standing === undefined || standing.level === 0 ? {} : { level: standing.level }), ...(repeats ? { repeat: true } : {}),
      ...(standing === undefined || standing.level === 0 || again !== null || given.mode === 'present' ? {} : { again: againSays(standing, Date.now(), t) }),
      ...(k.needs.length === 0 ? {} : { needs: k.needs }), goals, kind: t(`cogitaWorksheet.bench.kind.${sheetTaskKind(ws, p, specs)}`), ...(k.alone === true ? { alone: true } : {}),
      more,
      actions: workshop ? (given.record === undefined ? {} : { again: () => beginAgain(p.id) }) : {
        ...(canWork && (ps.length > 0 || taskObjects(p, specs).length > 0) ? { show: () => showTask(p) } : {}),
        ...(canWork && ps.length > 0 ? { check: () => { void doCheck(p); } } : {}),
        ...(st === 'open' && (q.asked.length > 0 || k.write === true || (ps.length === 0 && q.hands.length === 0)) ? { answer: () => openQuestions(p) } : {}),
        ...(st === 'open' && ownOnly(p) && solo !== p.id && again === null ? { empty: () => startOwn(p.id) } : {}),
        ...(st === 'done' && again === null && given.mode !== 'present' ? { again: () => beginAgain(p.id) } : {})
      }
    };
  });
  const hasResult = ws.deliverable !== null || ws.extended;
  const riseCtx = useRef<RunCtx>(ctx);
  const material = (kind: Rise, id: string, label: string, icon: string): TaskMaterial => ({ id, label, icon, render: () => renderRise(kind, () => benchRef.current?.openPanel({ kind: 'tasks', view: 'materials', material: null })) });
  const materials: TaskMaterial[] = [
    ...(briefOf(ws) !== null || requires.length > 0 ? [material({ kind: 'intro' }, 'brief', t('cogitaWorksheet.bench.brief'), 'form')] : []),
    ...ws.resources.filter((r) => r.legacy !== true).map((r) => material({ kind: 'resource', id: r.id }, `res:${r.id}`, r.name, 'clip')),
    ...ws.methods.map((m) => material({ kind: 'method', id: m.id }, `met:${m.id}`, m.name, 'bulb')),
    material({ kind: 'notebook' }, 'note', t('cogitaWorksheet.bench.notebook'), 'compose'),
    ...(hasResult ? [material({ kind: 'result' }, 'result', t('cogitaWorksheet.bench.result'), 'trophy')] : [])
  ];
  const model: TaskPanelModel = {
    tasks: panelTasks, brief: briefText(ws), materials, leave, ...(lab === 0 ? {} : { lab }),
    own: soloPlan === null ? null : again !== null
      ? { title: titleOf(soloPlan), back: endAgain, again: true, ...(given.workshop === true ? { workshop: true } : {}) }
      : { title: titleOf(soloPlan), back: backShared }
  };

  /* -- the first opening: the task panel with the brief on top; a direct link: that task unfolded -- */
  const introSeen = useCallback(() => { if (open.get('intro') === null) open.put('intro', 'seen'); }, [open]);
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const key = given.workshop === true || again !== null ? null : asked ?? (open.get('intro') === null ? '' : null);
    if (key === null || opened.current === key) return;
    opened.current = key;
    introSeen();
    window.setTimeout(() => benchRef.current?.openPanel({ kind: 'tasks', ...(asked === null ? {} : { unfold: asked }) }), 0);
    if (asked !== null) touch(asked);
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -- the calculator: the laboratory's strip; the union of the keys of all open tasks -- */
  const calcOpen = useSyncExternalStore(calcHub.subscribe, () => calcShown(calcHub.view()), () => false);
  const calcOwn = useMemo(() => {
    const settings = judgedIds.map((id) => plans.find((x) => x.id === id)).flatMap((p) => {
      if (p === undefined) return [];
      const own = p.task?.calculator ?? p.items.map((c) => (c.kind === 'question' ? (c.card as { calculator?: unknown } | undefined)?.calculator : undefined)).find((x) => x !== undefined);
      return own === undefined ? [] : [own];
    });
    return unionCalcSettings(settings);
  }, [judgedIds, plans]);
  const benchCtx: RunCtx = useMemo(() => ({
    ...ctx, openTask: (id: string) => { const p = plans.find((x) => x.id === id); if (p !== undefined) { if (stateOf(id) === 'locked') benchRef.current?.say(lockWhy(avail.get(id))); else benchRef.current?.openPanel({ kind: 'tasks', unfold: id }); } },
    openTab: (tab: WsTab) => { if (tab === 'notatnik') setRise({ kind: 'notebook' }); else if (tab === 'wynik') setRise({ kind: 'result' }); else if (tab === 'zlecenie') setRise({ kind: 'intro' }); else bench.openPanel(tab === 'zadania' ? { kind: 'tasks' } : { kind: 'tasks', view: 'materials' }); },
    toList: () => bench.openPanel({ kind: 'tasks' })
  }), [ctx, plans, stateOf, lockWhy, avail]); // eslint-disable-line react-hooks/exhaustive-deps
  riseCtx.current = benchCtx;

  /** What stands on the sign of a finished task: how it was done, what can be done now; everything done: where it goes on. */
  const afterOf = (task: WsTaskPlan | null): DoneNext | null => {
    if (task === null || !ctx.state.done.has(task.id)) return null;
    const at = (id: string | null) => { if (again !== null) endAgain(); benchRef.current?.openPanel({ kind: 'tasks', ...(id === null ? {} : { unfold: id }) }); };
    const rest = plans.filter((x) => x.id !== task.id && !given.state.done.has(x.id));
    const open3 = rest.filter((x) => stateOf(x.id) === 'open');
    const tried = trySays({ standing: standings.get(task.id) ?? null, end: over?.run.task === task.id ? over.end : null, now: Date.now(), t });
    return {
      name: titleOf(task), later: rest.length - open3.length, list: () => at(null), ...(tried === null ? {} : { tried }), ...(lab === 0 ? {} : { lab }),
      ...(over === null ? {} : { back: { workshop: given.workshop === true, run: endAgain } }),
      ...(given.mode === 'present' || (over === null && again !== null) ? {} : { again: () => beginAgain(task.id) }),
      open: open3.map((x) => ({ id: x.id, title: titleOf(x), go: () => at(x.id) })),
      onward: leave !== null ? { kind: 'leave', run: leave } : hasResult ? { kind: 'result', run: () => setRise({ kind: 'result' }) } : { kind: 'close', run: () => { benchRef.current?.openPanel(null); setRise(null); } }
    };
  };

  function renderRise(r: Rise, onClose: () => void, task: WsTaskPlan | null = risePlan ?? helpTask): ReactNode {
    return (
      <SheetRise rise={r} ctx={RUN_RISES.has(r.kind) ? riseCtx.current : { ...riseCtx.current, position: real.position, state: real.state }} task={task} onClose={onClose}
        onAnswer={onAnswer} written={task === null ? '' : ctx.state.texts.get(writeKey(task.id))?.text ?? ''} was={run === null || task === null ? '' : real.state.texts.get(writeKey(task.id))?.text ?? ''} onWrite={onWrite} onRead={onRead} after={afterOf(task)}
        message={null} cards={[]} stuck={false} next={null} steps={steps} hintsShown={hintsShown} ways={ways} solution={solution} onStep={onStep} onHint={onHint}
        notes={notes} onNote={addNote} requires={requires} leave={leave} />
    );
  }
  /* the sign of a repeat closed: its bench goes, the one before stands there again */
  const closeRise = useCallback(() => { setRiseNow(null); if (over !== null) endAgain(); }, [over, endAgain]);
  const benchRise: BenchRise | null = rise === null ? null : {
    key: `${rise.rise.kind}:${rise.task ?? ''}:${rise.n}`,
    node: renderRise(rise.rise, () => { benchRef.current?.openPanel(null); }, risePlan ?? helpTask),
    onClose: closeRise
  };
  /* the brief gives way to the calculator: who calculates has started */
  useEffect(() => { if (calcOpen && rise?.rise.kind === 'intro') setRiseNow(null); }, [calcOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const onHelp = !workshop && steps.length > 0 ? { label: t('bench.help'), run: () => setRise({ kind: 'help' }, helpTask?.id ?? null) } : null;

  return (
    <CalcScope level="lab" calculator={ws.calculator} strip={`lab:${ws.id}`}>
      <div className="wsb" data-wsb={ws.id} data-wsb-task={helpTask?.id ?? ''} data-wsb-open={judgedIds.join(',')} data-wsb-own={solo ?? ''} data-wsb-again={again === null ? undefined : over === null ? 'run' : 'over'} data-wsb-sign={benchSign}
        data-wsb-objects={made.length} data-wsb-rise-kind={rise?.rise.kind ?? ''} data-wsb-done={[...given.state.done].join(',')} data-wsb-lab={lab === 0 ? undefined : lab} data-wsb-judge-ms={judgeMs}
        data-wsb-pale={pale === undefined ? '' : pale.groups.join(',')} data-wsb-workshop={workshop || undefined}>
        {bar}
        <div className="wsb-bench">
          {/* a repeat is seen anew: where the text was touched last would show its answer */}
          <Workbench key={again === null ? '' : again.since} bench={bench} tasks={model} label={workshop ? t('cogitaWorksheet.bench.workshop', { name: ws.name }) : ws.name} rise={benchRise} calmAction={onHelp}
            {...(workshop ? { calm: t('cogitaWorksheet.bench.workshopCalm') } : {})} bare={inWorld || trail.length > 0}
            calc={helpTask === null ? null : <CalcButton {...(calcOwn === undefined ? {} : { own: calcOwn })} asks={false} name={titleOf(helpTask)} qkey={`${ws.id}#${helpTask.id}`} />}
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
