/**
 * 2026-12-23 (WORKSHEET, WORKBENCH-ORDER.md §9 and §12 "Cases for tasks and questions"; ledger F1, F5, S4–S15, W3, W10, Z1) — THE
 * TASKS AND QUESTIONS OF A BENCH, pure, without a browser, on the synthetic world `fixtures/bench-tasks.mjs` (a text lab and a circuit
 * lab; their questions come from `text-lab.json` and `scenes/blinker.json`):
 *
 *   1. the world loads; a laboratory question without a group is a note (info, in words), never a must; nothing blocks the import;
 *      S9 all four combinations of §9.3 in one world (nothing, a group without a normal question, a group with one, a tower)
 *   2. F1 one bench per worksheet: lab questions over the same texts are ONE object, tasks lay objects and a change of task keeps them;
 *      old worksheets without work for the hands keep their shell (F5); S7 the kinds of tasks
 *   3. §12 a laboratory question without a group: bound, never in cards(), its right answer reaches no tower — it counts in the lab
 *   4. §12 a laboratory question in a group, answered right on the bench: the group (and its tower) has the evidence, the bench grades
 *      the same card (key) the learner's record goes to; no review and no world-map input ever holds it
 *   5. §12 a question of a tower in a questionnaire task: the same card as at the tower (key, fingerprint), not copied, counts there
 *   6. §12 a gate with `"pass": 3` of 4: open after three right ones; the next task stood in the list before, locked with the reason
 *   7. §12 task B needs A, C is free: B locked with a reason, A and C open, the learner chooses
 *   8. §12 done stays done: a later Check that no longer holds keeps the part and the task done; a verdict reads the whole bench
 *   9. KITS: a text object is made through `withBenchParts` with the WORLD's kits (what is offered on a word is the world's, not the
 *      app's original); a lab question opened as a bench (W10) is graded with the world's `checks` kits (`gradedCard`, `cardPart`)
 *  10. Z1: what the old benches kept (V1 shots of every question) is read once into the worksheet's bench; a lab question opened alone
 *      reads its old place too
 *  11. help in steps (S12), the same for a task done `alone` (S13, 2026-12-26), the word for Find, `requires` (S14), the rules of a bench (`benchProblems`) in words
 *  12. `use` (a method of the world) written out; stored as written; the new keys of a worksheet and a task read back the same
 *  13. W10 the one object a question opens as (scene, text, code; a plain card none); a code question whose Python cannot start is said,
 *      never counted; W3 the stage a laboratory reaches from its tasks (weights)
 *  14. WB-0-20 done without Check (stories 2.2 and C.6), SCREEN §6: which tasks finish by themselves (every line judged — measured or a
 *      text judged; no panel question, no text to write, no code) and when (every line right now, a bonus too)
 *
 *   The §12 rows about kits (a changed kit, take, a newer original, `limit`) are KITS' (`app-bench-kits-check.mjs`); the rows about the
 *   stages of a ruin are RUIN's (`app-wm-lab-stage-check.mjs`). Both are named at the end, and must exist.
 *
 *   node scripts/app-bench-tasks-check.mjs
 */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';
import { benchTasksCourse } from './fixtures/bench-tasks.mjs';

await useLocale('pl');
const workspace = await mkdtemp(join(tmpdir(), 'app-bench-tasks-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { planImport, importProblems, exportCourse } from '${app}cogita/json';
export { layerProblems } from '${app}cogita/layers/layerChecks';
export { cardLookup } from '${app}cogita/worksheet/worksheetModel';
export { readWorkspace, workspaceJson, tasksOf } from '${app}cogita/workspace/workspace';
export { planWorkspace } from '${app}cogita/workspace/workspacePlan';
export { taskAvailability, benchProblems, BENCH_CODES } from '${app}cogita/workspace/workspaceGraph';
export { readWorkspaceState, WORKSPACE_POSITION } from '${app}cogita/workspace/workspaceState';
export { goalEvent, goalRecord } from '${app}cogita/workspace/workspaceEvidence';
export { positionAfterAnswer, itemLog, gatePassed, withEvents } from '${app}cogita/worksheet/run/taskRunModel';
export { mergePosition } from '${app}cogita/learn';
export * from '${app}cogita/worksheet/bench/benchSheet';
export * from '${app}cogita/worksheet/bench/sheetCheck';
export { makeObject, givenOf, codeGivenOf } from '${app}cogita/worksheet/bench/sheetObjects';
export { readSheetState } from '${app}cogita/worksheet/bench/WorksheetBench';
export { windowBench } from '${app}cogita/benchStore';
export { benchKitsOfWorld, worldKitSource, takeOriginals } from '${app}pages/motion/bench/worldKits';
export { benchWorld } from '${app}pages/motion/bench/useBench';
export { judge } from '${app}pages/motion/bench/verdict';
export { readGoalLines } from '${app}pages/motion/scene/goal';
export { interactiveSpec } from '${app}cogita/interactive';
export { solutionGiven } from '${app}cogita/sceneTask';
export { checkCard } from '${app}cogita/cards';
export { drawingOf } from '${app}pages/motion/drawing';
export { gaugeFromMarks, cardKnowness } from '${app}cogita/knowing';
export { start, readPlan } from '${app}cogita/revision';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { shareStage } from '${app}cogita/worldmap/model/labStage';
export { benchOf, benchName } from '${app}cogita/benchSign';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
/* the bundle reaches core/session.ts: without a channel the check ends by itself */
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.UTC(2026, 11, 23, 12);
const MIN = 60_000;
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const words = (s) => typeof s === 'string' && s.trim() !== '' && !/cogita[A-Z]\w*\.|worldChecks\./.test(s);

try {
  /* == 1. the world loads; a lab question without a group is a note ================================================================ */
  const course = benchTasksCourse();
  const preview = new M.CogitaLibrary(new M.MemoryStore('bt-pre', 'bt-pre-obszar'), true);
  const plan0 = M.planImport(preview, course);
  if ('error' in plan0) throw new Error(plan0.error);
  const issues = M.layerProblems(preview, plan0);
  const noGroup = issues.filter((i) => i.code === 'layer.boundNoGroup');
  check('1 a lab question without a group: one note (weight info), in words that name it', noGroup.map((i) => [i.weight, words(i.message), words(i.fix), i.message.includes('Łk 4') || i.message.includes('„')]), [['info', true, true, true]]);
  check('1 no layer problem of the world is a must', issues.filter((i) => i.weight === 'must').map((i) => `${i.code}: ${i.message}`), []);
  check('1 nothing blocks the import', M.importProblems(preview, plan0).blocked, []);
  /* S9: the four combinations of §9.3 in one world — linked with nothing (lk-2), a group without a normal question (led-2 alone in
     a group), a group with one (lk-1, led-1), a tower (the gate's and the tower's questions): two notes, never a must, nothing blocked */
  const four = clone(course);
  four.entities.find((e) => e.ref === '@bt/q/led-2').data.group = 'bt/volt';
  const preview4 = new M.CogitaLibrary(new M.MemoryStore('bt-pre4', 'bt-pre4-obszar'), true);
  const plan4 = M.planImport(preview4, four);
  if ('error' in plan4) throw new Error(plan4.error);
  const issues4 = M.layerProblems(preview4, plan4);
  check('1 S9 all four combinations of 9.3 import: a note for nothing, a note for a group without a normal question, no must',
    [issues4.filter((i) => i.code === 'layer.boundNoGroup' || i.code === 'layer.boundNoBase').map((i) => [i.code, i.weight, words(i.message), words(i.fix)]).sort(),
      issues4.filter((i) => i.weight === 'must').map((i) => i.code), M.importProblems(preview4, plan4).blocked],
    [[['layer.boundNoBase', 'info', true, true], ['layer.boundNoGroup', 'info', true, true]], [], []]);

  const made = await M.memoryBase(course);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const idOf = (ref) => lib.byImportRef(ref.replace(/^@/, ''))?.id;
  const keyOf = (ref) => [...set.cards, ...set.context].find((c) => c.entity === idOf(ref))?.key;
  const docOf = (ref) => lib.docs('worksheet').find((d) => d.data._ref === ref.replace(/^@/, ''));
  const kitDocs = lib.docs('kit').map((d) => ({ id: d.id, data: d.data }));
  const sheet = async (ref, data) => {
    const d = docOf(ref);
    const bound = await lib.contextCards(d.id);
    const look = M.cardLookup(lib, bound, set.cards);
    const ws = M.readWorkspace(d.id, data ?? d.data);
    return { d, ws, look, bound, plan: M.planWorkspace(ws, look) };
  };
  const T = await sheet('@bt/ws/text');
  const C = await sheet('@bt/ws/circuit');
  const taskOf = (S, id) => S.plan.tasks.find((p) => p.id === id);
  /* as the bench reads it: the stored data of the card's entity (a worksheet may name its questions as @name) */
  const dataOf = (id) => lib.entity(id)?.data ?? null;

  /* == 2. F1 one bench per worksheet; F5 the old shell; S7 kinds ===================================================================== */
  const objT = M.sheetObjects(T.ws, T.plan);
  const objC = M.sheetObjects(C.ws, C.plan);
  check('2 F1 the text lab: both lab questions over the same texts are ONE text object', objT.map((o) => [o.id, o.sort, o.questions.length]), [['o1', 'text', 2]]);
  check('2 F1 the shared object offers every tool of the kits: no `offer`, no `steps` of one question', ['offer', 'steps'].filter((k) => k in objT[0].raw.world), []);
  check('2 F1 the circuit lab: two scenes (other parts), one bench', [objC.map((o) => [o.id, o.sort]), M.sheetSign(objC).startsWith('wb:')], [[['o1', 'scene'], ['o2', 'scene']], true]);
  check('2 F1 both stand on a bench', [M.usesBench(T.ws, T.plan), M.usesBench(C.ws, C.plan)], [true, true]);
  check('2 F1 an object without a name of its own is headed by what it shows: its texts, else the drawing\'s description', [M.drawingName(objT[0].raw), M.drawingName(objC[0].raw), M.drawingName({ world: {} })], ['Łk 4,16–30 (test) · Iz 61,1–2 (test) · Iz 58,6 (test)', 'Bateria i dioda LED, obok pudełko z opornikami', '']);
  check('2 F1 a change of task keeps the object: both lab tasks lay o1; the bench is kept per worksheet (its sign), not per task',
    [M.taskObjects(taskOf(T, 't-mark'), objT), M.taskObjects(taskOf(T, 't-link'), objT), M.sheetSign(objT) === M.sheetSign(M.sheetObjects(T.ws, M.planWorkspace(T.ws, T.look)))], [['o1'], ['o1'], true]);
  check('2 S7 the kinds of tasks (as they hold: work, questionnaire)', T.plan.tasks.map((p) => [p.id, M.sheetTaskKind(T.ws, p, objT)]),
    [['t-mark', 'work'], ['t-link', 'work'], ['t-gate', 'questions'], ['t-tower', 'questions'], ['t-alone', 'work']]);
  check('2 S7 a kind as written wins; write alone is write; work and questions together are mixed',
    [M.sheetTaskKind(T.ws, { ...taskOf(T, 't-gate'), task: { ...taskOf(T, 't-gate').task, kind: 'mixed' } }, objT),
      M.sheetTaskKind(T.ws, { ...taskOf(T, 't-tower'), task: { ...taskOf(T, 't-tower').task, content: [], write: true } }, objT),
      M.sheetTaskKind(T.ws, { ...taskOf(T, 't-tower'), task: { ...taskOf(T, 't-tower').task, goal: 'x > 1' } }, objT)], ['mixed', 'write', 'mixed']);
  for (const file of ['workspace-lab.json', 'workspace-sample.json']) {
    const old = await M.memoryBase(JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures', file), 'utf8')));
    if ('error' in old) { check(`2 F5/Z1 ${file} loads`, old.error, null); continue; }
    const oc = await old.lib.cards();
    const rows = [];
    for (const d of old.lib.docs('worksheet')) {
      const ws = M.readWorkspace(d.id, d.data);
      const plan = M.planWorkspace(ws, M.cardLookup(old.lib, await old.lib.contextCards(d.id), oc.cards));
      const hands = plan.tasks.some((p) => M.taskQuestions(p).hands.length > 0);
      rows.push(M.usesBench(ws, plan) === hands && ws.bench === undefined && M.benchProblems(ws, () => true).length === 0);
    }
    check(`2 F5/Z1 ${file}: every worksheet stands on a bench exactly when a task has work for the hands, else keeps its shell; no bench rule`, rows.every((x) => x) && rows.length > 0, true);
  }

  /* == 3. §12 a lab question without a group ======================================================================================== */
  const LK1 = keyOf('@bt/q/lk-1');
  const LK2 = keyOf('@bt/q/lk-2');
  const LKBASE = keyOf('@bt/q/lk-base');
  const TOWER = keyOf('@bt/q/tower');
  const deps = [];
  const marksOf = (m) => (k) => m[k] ?? [];
  const right = (k) => ({ [k]: [{ at: NOW - 10 * MIN, correctness: 1 }] });
  check('3 lab questions are bound: never in cards(), only in their worksheet\'s context', [set.cards.some((c) => c.key === LK1 || c.key === LK2), T.bound.map((c) => c.key).sort()], [false, [LK1, LK2].sort()]);
  {
    const g0 = M.gaugeFromMarks(set.cards, marksOf({}), deps, NOW);
    const g = M.gaugeFromMarks(set.cards, marksOf(right(LK2)), deps, NOW);
    check('3 its right answer gives no card of the base a state (it belongs to no group, no tower)', [...g.states.keys()].sort(), [...g0.states.keys()].sort());
    /* it counts in the laboratory: the answer finishes its task */
    const p = taskOf(T, 't-link');
    const item = p.items.find((c) => c.kind === 'question');
    const pos = M.mergePosition(undefined, M.positionAfterAnswer(T.plan, undefined, { task: p.id, item, outcome: { correct: true, correctness: 1 }, given: {}, now: NOW, taskHints: 0, items: p.items, since: 0 }));
    check('3 …and it counts in its laboratory: the task is done', M.readWorkspaceState(pos).done.has('t-link'), true);
  }

  /* == 4. §12 a lab question in a group, answered right on the bench ================================================================== */
  const kits = M.benchKitsOfWorld({ docs: kitDocs, sorts: ['text'], lang: 'pl' });
  const sceneKits = M.sceneKitsOf(kits);
  {
    const p = taskOf(T, 't-mark');
    const parts = M.taskParts(T.ws, p, sceneKits, dataOf);
    const part = parts.find((x) => x.item !== null);
    check('4 the task\'s part is its lab question, graded with the card the learner\'s record goes to (same key)', [parts.length, part?.card?.key === LK1, part?.record === part?.item?.question, part?.lines.length > 0], [1, true, true, true]);
    const asWritten = M.planWorkspace(M.readWorkspace(T.d.id, benchTasksCourse().worksheets[0]), T.look);
    const writtenPart = M.taskParts(T.ws, asWritten.tasks[0], sceneKits, dataOf).find((x) => x.item !== null);
    check('4 the part reads the stored data of the card\'s entity: stored with ids, or written by @name (a method written out), the same card and lines', [part?.card?.entity === idOf('@bt/q/lk-1'), dataOf(part?.card?.entity ?? '') !== null, writtenPart?.item?.question, writtenPart?.card?.key === LK1, writtenPart?.lines.length === part?.lines.length], [true, true, '@bt/q/lk-1', true, true]);
    const spec = part.card.answer;
    const sol = M.solutionGiven(spec.sceneTask, M.drawingOf(JSON.parse(spec.drawing)).live, spec.fixed);
    const given = { vars: {}, world: sol?.world ?? null, scene: sol?.scene ?? { tapped: null, cards: {} } };
    check('4 the author\'s solution laid on the bench is right; the untouched text is not', [M.checkCard(part.card, given).correct, M.checkCard(part.card, { vars: {}, scene: { tapped: null, cards: {} } }).correct], [true, false]);
    const g0 = M.gaugeFromMarks(set.cards, marksOf({}), deps, NOW);
    const g1 = M.gaugeFromMarks(set.cards, marksOf(right(LK1)), deps, NOW);
    check('4 the group\'s base member (its tower) has the evidence: no state before, knowness > 0 after', [g0.states.has(LKBASE), g1.states.has(LKBASE), M.cardKnowness(g1, LKBASE) > 0], [false, true, true]);
    const marks = (k) => (k === LK1 ? [{ at: NOW - 3 * 86_400_000, correctness: 1 }] : []);
    const session = M.start({ plan: M.readPlan(set.cards, { mode: 'once', stackSize: 20, order: 'given', pick: 'next' }), all: set.cards, marks, deps, now: NOW, seed: 'bt' });
    const shown = JSON.stringify(session, (k, v) => (k === 'bound' ? undefined : v));
    const input = M.worldInputOf(lib, set.cards);
    check('4 no review ever asks it, no tower of the world map counts it as its own card', [shown.includes(`"${LK1}"`), input.cards.some((c) => c.key === LK1 || c.key === LK2)], [false, false]);
  }

  /* == 5. §12 a question of a tower in a questionnaire task =========================================================================== */
  {
    const p = taskOf(T, 't-tower');
    const asked = M.taskQuestions(p).asked;
    const base = set.cards.find((c) => c.key === TOWER);
    check('5 asked as at the tower: the very card of the base (key and fingerprint), in the panel, not on the hands', [asked.length, asked[0]?.card?.key === TOWER, asked[0]?.card?.fingerprint === base?.fingerprint, M.taskQuestions(p).hands.length], [1, true, true, 0]);
    const out = M.exportCourse(lib, 'bt');
    const named = out.entities.filter((e) => e.ref === '@bt/q/tower' || (e.data?.prompt ?? '') === base?.entityPrompt);
    const wsOut = out.worksheets?.find((w) => w.ref === '@bt/ws/text') ?? null;
    check('5 not copied: the export has the question once, and the worksheet names it', [named.length, JSON.stringify(wsOut ?? {}).includes('@bt/q/tower')], [1, true]);
    const g = M.gaugeFromMarks(set.cards, marksOf(right(TOWER)), deps, NOW);
    check('5 it counts there: the tower\'s card has the evidence', M.cardKnowness(g, TOWER) > 0, true);
  }

  /* == 6. §12 a gate with "pass": 3 of 4 ============================================================================================= */
  {
    const p = taskOf(T, 't-gate');
    const items = p.items.filter((c) => c.kind === 'question');
    const before = M.taskAvailability(T.ws, new Set());
    check('6 the task after the gate stands in the list from the start, locked with the reason (the gate)', [T.plan.tasks.some((x) => x.id === 't-alone'), before.get('t-alone')?.state, before.get('t-alone')?.reasons], [true, 'locked', [{ kind: 'task', id: 't-gate' }]]);
    let pos;
    /* what the learner's place keeps: every answer merged in (as the store does with what the bench writes) */
    const answer = (i, correct) => { pos = M.mergePosition(pos, M.positionAfterAnswer(T.plan, pos, { task: p.id, item: items[i], outcome: { correct, correctness: correct ? 1 : 0 }, given: {}, now: NOW + i * MIN, taskHints: 0, items: p.items, since: 0 })); };
    answer(0, true); answer(1, false); answer(2, true);
    const two = M.readWorkspaceState(pos);
    check('6 two right of four: not yet open', [M.gatePassed(p.items, M.itemLog(pos, p.id), 3), two.done.has('t-gate'), M.taskFinished(p, [], two, M.itemLog(pos, p.id), false)], [false, false, false]);
    answer(3, true);
    const three = M.readWorkspaceState(pos);
    const after = M.taskAvailability(T.ws, three.done);
    check('6 the third right one opens it (a wrong one on the way does not matter); the next task is open', [three.done.has('t-gate'), M.taskFinished(p, [], three, M.itemLog(pos, p.id), false), after.get('t-alone')?.state], [true, true, 'available']);
  }

  /* == 7. §12 task B needs A; C is free ============================================================================================== */
  {
    const avail = M.taskAvailability(T.ws, new Set());
    const states = T.plan.tasks.map((p) => ({ id: p.id, state: M.taskState(p.id, new Set(), avail, false) }));
    check('7 B (t-link) locked with A (t-mark) as the reason; A and the free C (t-tower) open', [avail.get('t-link')?.reasons, states.find((s) => s.id === 't-link').state, states.find((s) => s.id === 't-mark').state, states.find((s) => s.id === 't-tower').state], [[{ kind: 'task', id: 't-mark' }], 'locked', 'open', 'open']);
    check('7 the learner chooses: C when asked for, never the locked B (then the first open one)', [M.firstTask(states, 't-tower'), M.firstTask(states, 't-link'), M.firstTask(states, null)], ['t-tower', 't-mark', 't-mark']);
    check('7 a teacher\'s preview ignores the locks', M.taskState('t-link', new Set(), avail, true), 'open');
  }

  /* == 8. §12 done stays done ========================================================================================================= */
  {
    const task = { ...taskOf(T, 't-alone').task, goal: 'x >= 2' };
    const own = M.ownPart(T.ws, task, sceneKits);
    const world = (x) => ({ groups: [], members: [], names: { x }, functions: new Map() });
    const j1 = M.judge({ lines: own.lines, targets: own.targets, world: world(3) });
    const flow = M.WORKSPACE_POSITION(T.ws.id);
    const pos1 = M.withEvents(undefined, flow, [M.goalEvent(own.record, j1, NOW, null)], NOW);
    const s1 = M.readWorkspaceState(pos1);
    const j2 = M.judge({ lines: own.lines, targets: own.targets, world: world(1) });
    const pos2 = M.withEvents(pos1, flow, [M.goalEvent(own.record, j2, NOW + MIN, s1)], NOW + MIN);
    const s2 = M.readWorkspaceState(pos2);
    const p = { ...taskOf(T, 't-alone'), task };
    check('8 a part done at a Check stays done when the bench no longer holds it (one went on building)', [j1.done, j2.done, M.partDone(own, 't-alone', s1), M.partDone(own, 't-alone', s2)], [true, false, true, true]);
    check('8 …and so does the task', [M.taskFinished(p, [own], s1, new Map(), false), M.taskFinished(p, [own], s2, new Map(), false)], [true, true]);
    const text = M.makeObject(objT[0], '', kits, (d) => lib.withKits(d));
    const scene = M.makeObject({ ...objC[0], id: 'c1' }, '', M.benchKitsOfWorld({ docs: kitDocs, sorts: ['scene'], lang: 'pl' }), (d) => lib.withKits(d));
    const whole = M.benchWorld({ objects: new Map([[text.object.id, text.object], [scene.object.id, scene.object]]), groups: [] });
    const both = M.judge({ lines: M.readGoalLines([{ id: 'both', when: "count(segments(lk, 'Łk 4,16')) >= 0 && nthings >= 2" }]), targets: [], world: whole });
    check('8 a verdict reads the whole bench: one line naming the text and the circuit is judged over both', [text !== null && scene !== null, 'lk' in whole.names, '$world' in whole.names, both.lines[0]?.verdict, both.done], [true, true, true, 'right', true]);
  }

  /* == 9. KITS: the world's kits reach the objects and the grading ==================================================================== */
  {
    /* a world with bench kits of its own: copies of the originals, the text's options on a word changed */
    const taken = M.takeOriginals([{ take: 'bench-text' }], []).take;
    const own = taken.map((d) => (d.ref === 'bench-text' ? { ...d, kits: d.kits.map((k) => (k.kind === 'text' ? { ...k, options: { ...k.options, word: ['noteOn'] } } : k)) } : d));
    const docs = [...kitDocs, ...own.map((data, i) => ({ id: `bt-kit-${i}`, data }))];
    const at = { object: 'o1', at: { t: 'lk', a: 0, b: 0 } };
    const worldKits = M.benchKitsOfWorld({ docs, sorts: ['text'], lang: 'pl' });
    const legacyKits = M.benchKitsOfWorld({ docs: kitDocs, sorts: ['text'], lang: 'pl' });
    const inWorld = M.makeObject(objT[0], '', worldKits, (d) => lib.withKits(d));
    const inLegacy = M.makeObject(objT[0], '', legacyKits, (d) => lib.withKits(d));
    const original = taken.find((d) => d.ref === 'bench-text').kits.find((k) => k.kind === 'text').options.word;
    check('9 KITS a text object made for the bench takes what is offered on a word from the WORLD\'s kits (withBenchParts)', [worldKits.fallback, inWorld?.object.options(at)], [false, ['noteOn']]);
    check('9 KITS a world without bench kits: the app\'s original as before (never the text model\'s defaults)', [legacyKits.fallback, inLegacy?.object.options(at)], [true, original]);

    /* a world checks kit, used by a lab question: the card of the base does not know it; opened on a bench it is graded with it */
    const led = clone(benchTasksCourse().entities.find((e) => e.ref === '@bt/q/led-1'));
    const checksDoc = { ...own.find((d) => d.ref === 'bench-base'), kits: [...own.find((d) => d.ref === 'bench-base').kits, { kind: 'checks', checks: [{ id: 'lit', label: { en: '{part} lights', de: '{part} leuchtet', pl: '{part} świeci' }, params: [{ name: 'part' }], lines: [{ when: '{part}.i > 0.005' }] }] }] };
    const data = { ...led.data, sceneTask: { ...led.data.sceneTask, goal: [{ id: 'safe', when: '!happened(any(things, damaged))', label: 'Nic się nie przepala' }], check: [{ use: 'lit', params: { part: 'led1' }, id: 'lit' }] } };
    const sceneWorldKits = M.benchKitsOfWorld({ docs: [...kitDocs, ...[checksDoc, ...own.filter((d) => d.ref !== 'bench-base')].map((d, i) => ({ id: `bt-c-${i}`, data: d }))], sorts: ['scene'], lang: 'pl' });
    const sk = M.sceneKitsOf(sceneWorldKits);
    const plain = M.interactiveSpec(data, seeded(3));
    const card = { key: 'bt-lit', entity: 'bt-lit', question: 'bt-lit', prompt: [{ text: 'x' }], answer: plain };
    const graded = M.gradedCard(card, data, sk);
    check('9 KITS the world\'s checks kit is read (its lasting name)', [...sceneWorldKits.checks.keys()].filter((k) => k.endsWith('#lit')), ['bench-base#lit']);
    check('9 KITS read without the world (as the base reads a card): the constraint has no line', plain.sceneTask.lines.map((l) => l.id), ['safe']);
    check('9 KITS opened as a bench (W10, gradedCard): graded with the world\'s constraint, same key', [graded.key, graded.answer.sceneTask.lines.map((l) => l.id)], ['bt-lit', ['safe', 'lit']]);
    const item = { kind: 'question', key: 'k', question: 'bt-lit', card };
    check('9 KITS a lab question of a worksheet (cardPart): the same lines', M.cardPart(item, data, sk).lines.map((l) => l.id), ['safe', 'lit']);
    check('9 KITS no world data (a card alone): the card as it stands', M.gradedCard(card, null, sk) === card, true);
  }

  /* == 10. Z1: the old benches ======================================================================================================== */
  {
    const store = M.windowBench();
    const scope = T.ws.ref ?? T.ws.id;
    const o = objT[0];
    check('10 Z1 the shared text object knows where the old bench of its first question was', [o.old?.bench === M.benchName(JSON.parse(T.plan.tasks[0].items.find((c) => c.kind === 'question').card.answer.drawing) === null ? '' : T.plan.tasks[0].items.find((c) => c.kind === 'question').card.answer.drawing), typeof o.old?.sign], [true, 'string']);
    const shot = { things: [], text: { segs: [{ id: 's1', t: 'lk', a: 0, b: 2, cat: 'act', note: '' }], links: [], builds: {}, layers: [] } };
    store.write(scope, o.old.bench, o.old.sign, shot, true);
    const sign = M.sheetSign(objT);
    const read = M.readSheetState(store, scope, sign, objT);
    check('10 Z1 an old V1 shot of the question\'s bench is read as the object of the worksheet\'s bench', [read?.v, read?.sign === sign, JSON.stringify(read?.objects.o1) === JSON.stringify(shot)], [2, true, true]);
    store.writeState(scope, M.SHEET_BENCH, sign, { v: 2, sign, at: NOW, objects: { o1: { text: { segs: [], links: [], builds: {}, layers: [] } } }, groups: [] }, true);
    check('10 Z1 once the bench was kept, its own state wins (the old one is never read again)', M.readSheetState(store, scope, sign, objT)?.at, NOW);
    check('10 Z1 another bench (other objects) never takes it over', M.readSheetState(store, scope, M.sheetSign(objC), objC), null);
    /* W10: the old place of a lab question opened alone (InteractiveAnswer kept it under '' — the scope of a review) */
    const card = T.bound.find((c) => c.key === LK1);
    const q = M.questionObject(card);
    store.write('', q.old.bench, q.old.sign, shot, true);
    check('10 Z1 a lab question opened alone reads its old place as its one object', JSON.stringify(store.readState('', q.old.bench, q.old.sign, q.id)?.objects[q.id]) === JSON.stringify(shot), true);
  }

  /* == 11. help, alone, requires, the rules of a bench ================================================================================ */
  {
    const alone = taskOf(T, 't-alone').task;
    const free = taskOf(T, 't-mark').task;
    check('11 S12 help in four steps, in the bench\'s order; a step with nothing to offer is left out', [M.helpSteps(['place', 'find', 'hint', 'show'], free, { find: true, hint: true, show: true }), M.helpSteps(['show', 'place'], free, { find: true, hint: false, show: true }), M.helpSteps([], free, { find: false, hint: true, show: false })],
      [['place', 'find', 'hint', 'show'], ['show', 'place'], ['place', 'hint']]);
    /* 2026-12-26 — help always: a task done alone has only its own bench, the help is the same (how it was done says its level) */
    check('11 S13 a task done alone: the same help as every other task', M.helpSteps(['place', 'find', 'hint', 'show'], alone, { find: true, hint: true, show: true }), ['place', 'find', 'hint', 'show']);
    check('11 S12 the word Find opens with', [M.findWord(alone), M.findWord(free)], ['wszyscy', '']);
    const look = (ref) => { const d = docOf(ref); return d === undefined ? null : { id: d.id, name: d.data.name }; };
    check('11 S14 what is recommended before: found with its name, an unknown one by its name only', M.requiredSheets({ ...C.ws, requires: ['@bt/ws/text', '@bt/ws/none'] }, look).map((r) => [r.ref, r.id === docOf('@bt/ws/text')?.id, r.name]),
      [['@bt/ws/text', true, 'Tekst na stole (test)'], ['@bt/ws/none', false, '@bt/ws/none']]);
    const raw = {
      name: 'Zasady stołu (test)', requires: ['@bt/ws/text', '@bt/ws/none'],
      bench: { objects: [{ name: 'tekst', drawing: objT[0].raw }] },
      phases: [{ id: 'p', name: 'P', tasks: [
        { id: 'a', title: 'A', lay: ['tekst'], goal: 'x > 1' },
        { id: 'b', title: 'B', lay: ['nic'], goal: 'x > 2' },
        { id: 'c', title: 'C', pass: 5, content: [{ question: '@bt/q/g1' }, { question: '@bt/q/g2' }] }
      ] }]
    };
    const known = (ref) => docOf(ref) !== undefined;
    const rules = M.benchProblems(M.readWorkspace('x', raw), known);
    /* 2026-12-26 — no rule asks for a task done alone any more (`workspace.benchNoAlone` is gone): none of these tasks is marked. */
    check('11 the rules of a bench: a lay that is not on the bench (must), a gate asking too few (should), an unknown recommendation (should) — a task done alone is not asked for',
      rules.map((r) => [r.code, r.level, r.at, r.ids]), [['workspace.layUnknown', 'must', 'b', ['nic']], ['workspace.passTooMany', 'should', 'c', ['5', '2']], ['workspace.requiresUnknown', 'should', '', ['@bt/ws/none']]]);
    check('11 a worksheet without a bench meets none of them', M.benchProblems(M.readWorkspace('y', { name: 'Stary', phases: [{ id: 'p', name: 'P', tasks: [{ id: 'a', title: 'A', content: [{ text: 'czytaj' }] }] }] }), known), []);
    const fixed = { ...raw, phases: [{ ...raw.phases[0], tasks: [...raw.phases[0].tasks.slice(0, 1), { ...raw.phases[0].tasks[0], id: 'z' }] }], requires: ['@bt/ws/text'] };
    check('11 written right, no task done alone: no rule speaks', M.benchProblems(M.readWorkspace('x', fixed), known), []);
    /* the same rules in the import, in words */
    const withRules = { ...benchTasksCourse(), worksheets: [...benchTasksCourse().worksheets, { ref: '@bt/ws/rules', ...raw, bench: { objects: [{ name: 'tekst', drawing: objT[0].raw }] } }] };
    const pre = new M.CogitaLibrary(new M.MemoryStore('bt-rules', 'bt-rules-obszar'), true);
    const rp = M.planImport(pre, withRules);
    const said = 'error' in rp ? [] : M.layerProblems(pre, rp).filter((i) => (i.code ?? '').startsWith('workspace.') && ['benchNoAlone', 'layUnknown', 'passTooMany', 'requiresUnknown'].some((c) => i.code.endsWith(c)));
    check('11 in the import: the three rules, each in words with its fix', said.map((i) => [i.code, words(i.message), words(i.fix)]).sort(),
      [['workspace.layUnknown', true, true], ['workspace.passTooMany', true, true], ['workspace.requiresUnknown', true, true]]);
  }

  /* == 12. `use`, the new keys stored as written ====================================================================================== */
  {
    const lab = {
      ref: 'bt/lab/marks', kind: 'lab', version: '1', name: { en: 'Who acts?', de: 'Wer handelt?', pl: 'Kto działa?' }, toolbox: 'bench-text', kits: ['bench-text'],
      params: [{ name: 'main', type: 'text' }],
      tasks: [{ id: 'who', text: 'Kto działa w {main.label}?', lay: ['main'], goal: "count(segments(main, '1'), it.cat != null) >= 1" }, { id: 'alone', alone: true, text: 'Sam: {main.label}.', lay: ['main'] }]
    };
    const taken = M.takeOriginals([{ take: 'bench-text' }], []).take;
    const source = M.worldKitSource([lab, ...taken].map((data, i) => ({ id: `u${i}`, data })), false);
    const stored = { ref: 'bt/ws/use', name: 'Dzwony (test)', use: 'bt/lab/marks', params: { main: { label: 'Dzwony', drawing: { size: [480, 320], elements: [{ type: 'world' }], world: { texts: [{ id: 'main', loc: '1', label: 'Dzwony', verses: [{ loc: '1', text: 'Dzwon zadzwonił i chłopiec pobiegł.' }] }] } } } } };
    const ws = M.readWorkspace('u', stored, source);
    const plan = M.planWorkspace(ws, () => undefined);
    check('12 a worksheet that uses a method of the world is written out: the lab\'s tasks with the material, on a bench', [ws.use?.expanded, M.tasksOf(ws).map((k) => [k.id, k.text, k.lay]), M.usesBench(ws, plan), M.sheetObjects(ws, plan).map((o) => [o.id, o.sort])],
      [true, [['who', 'Kto działa w Dzwony?', ['main']], ['alone', 'Sam: Dzwony.', ['main']]], true, [['main', 'text']]]);
    check('12 …stored as written: the lab named, never copied in', M.workspaceJson(ws).use === undefined ? JSON.stringify(M.workspaceJson(ws)).includes('Kto działa w') : [M.workspaceJson(ws).use, 'tasks' in M.workspaceJson(ws) || JSON.stringify(M.workspaceJson(ws)).includes('Kto działa w')], ['bt/lab/marks', false]);
    check('12 without the world at hand it is read as it stands (nothing invented)', [M.readWorkspace('u', stored).use?.expanded, M.tasksOf(M.readWorkspace('u', stored)).length], [false, 0]);
    const keys = clone(T.d.data);
    keys.bench = { objects: [{ name: 'tekst', drawing: objT[0].raw }], defaults: { offerHelpAfter: 2 } };
    keys.targets = { act: { places: [] } };
    keys.calculator = { keys: 'basic' };
    keys.phases[0].tasks[4] = { ...keys.phases[0].tasks[4], kind: 'work', lay: ['tekst'], check: [{ use: 'at-least', params: { of: 'act', n: 2 } }], targets: { act: { places: [] } }, calculator: false, write: true };
    const ws2 = M.readWorkspace(T.d.id, keys);
    check('12 the new keys of a worksheet and a task read back the same (read ∘ json = id)', JSON.stringify(M.readWorkspace(T.d.id, M.workspaceJson(ws2))), JSON.stringify({ ...ws2, ref: undefined, authored: undefined }));
  }

  /* == 13. W10 the one object of a question; code; W3 the stage ======================================================================== */
  {
    const lk = T.bound.find((c) => c.key === LK1);
    const led = C.bound.find((c) => c.key === keyOf('@bt/q/led-1'));
    const gate = set.cards.find((c) => c.key === keyOf('@bt/q/g1'));
    const code = { key: 'bt-py', question: 'bt-py', prompt: [{ text: 'x' }], answer: { form: 'code', language: 'python', starter: 'def f():\n  return 1\n', cases: [] } };
    const objs = [lk, led, gate, code].map((c) => M.questionObject(c));
    check('13 W10 a question opens as one object: a text, a scene, none for a plain card, the code', objs.map((o) => (o === null ? null : [o.id, o.sort, o.questions.length])), [['o1', 'text', 1], ['o1', 'scene', 1], null, ['py1', 'python', 1]]);
    check('13 W10 a question alone keeps what it offers (one question narrows the tools)', 'offer' in objs[0].raw.world, true);
    const run = async (r) => M.codeGivenOf({ python: { runNow: async () => r } });
    const unavailable = await run({ status: 'unavailable', error: 'Python nie wystartował', passed: 0, total: 2, results: [] });
    const long = await run({ status: 'error', error: 'x'.repeat(500), passed: 0, total: 2, results: [] });
    const ok = await run({ status: 'ok', error: null, passed: 2, total: 2, results: [{ ok: true }, { ok: true }] });
    check('13 P5 Python that cannot start: said, never an answer; an error is clipped; a run gives its answer', [unavailable, long.given.error.length, long.problem, ok.given.passed, await M.codeGivenOf({ python: null })],
      [{ given: null, problem: 'Python nie wystartował' }, 200, null, 2, null]);
    const plans = T.plan.tasks;
    const stage = (done) => M.shareStage(plans.map((p) => ({ weight: p.task?.weight ?? 1, done: done.has(p.id) })));
    const ids = plans.map((p) => p.id);
    check('13 W3 the stage a laboratory reaches from its tasks (RUIN\'s rule): none, one, all but one, all', [stage(new Set()), stage(new Set(ids.slice(0, 1))) >= 1, stage(new Set(ids.slice(0, -1))) <= 9, stage(new Set(ids))], [0, true, true, 10]);
  }

  /* == 14. WB-0-20 done without Check ================================================================================================= */
  {
    const sk = M.sceneKitsOf(M.benchKitsOfWorld({ docs: kitDocs, sorts: ['scene'], lang: 'pl' }));
    const led = taskOf(C, 't-led');
    const ledParts = M.taskParts(C.ws, led, sk, dataOf);
    const mark = taskOf(T, 't-mark');
    const gate = taskOf(T, 't-gate');
    const ohm = taskOf(C, 't-ohm');
    const counted = { ...taskOf(T, 't-alone'), task: { ...taskOf(T, 't-alone').task, goal: 'x >= 2' } };
    const own = M.ownPart(T.ws, counted.task, sceneKits);
    check('14 WB-0-20 by itself: a circuit that is measured (the LED lights), an own goal that is measured',
      [ledParts.length > 0 && ledParts.every((x) => x.lines.length > 0), M.doneWithoutCheck(led, ledParts), M.doneWithoutCheck(counted, [own])], [true, true, true]);
    /* SCREEN §6 (2026-12-24): a task the bench can judge fully is done without Check — a text judged (segments, found) too; only questions,
       writing and code wait for the learner (before: a text judged waited as well, both now true) */
    check('14 SCREEN §6 by itself also: a text judged (segments, found); never: questions in the panel (a gate, a number), a text to write, code, nothing to fulfil',
      [M.doneWithoutCheck(mark, M.taskParts(T.ws, mark, sceneKits, dataOf)), M.doneWithoutCheck(taskOf(T, 't-alone'), [M.ownPart(T.ws, taskOf(T, 't-alone').task, sceneKits)]),
        M.doneWithoutCheck(gate, M.taskParts(T.ws, gate, sceneKits, dataOf)), M.doneWithoutCheck(ohm, M.taskParts(C.ws, ohm, sk, dataOf)),
        M.doneWithoutCheck({ ...counted, task: { ...counted.task, write: true } }, [own]), M.doneWithoutCheck(counted, [{ ...own, code: true }]), M.doneWithoutCheck(counted, [])],
      [true, true, false, false, false, false, false]);
    const world = (x) => ({ groups: [], members: [], names: { x }, functions: new Map() });
    const now = (part, x) => new Map([[part.id, M.judge({ lines: part.lines, targets: part.targets, world: world(x) })]]);
    check('14 WB-0-20 when: every line right now; not while one is wrong, not without a judgement of the part, not with no parts',
      [M.allHoldNow([own], now(own, 3)), M.allHoldNow([own], now(own, 1)), M.allHoldNow([own], new Map()), M.allHoldNow([], new Map())], [true, false, false, false]);
    const bonus = M.ownPart(T.ws, { ...counted.task, goal: [{ id: 'a', when: 'x >= 2' }, { id: 'b', when: 'x >= 5', level: 'bonus' }] }, sceneKits);
    check('14 WB-0-20 a bonus still open: the part is done, yet not by itself (Check stays the learner\'s); the bonus got: by itself',
      [bonus.lines.map((l) => l.level), now(bonus, 3).get(bonus.id).done, M.allHoldNow([bonus], now(bonus, 3)), M.allHoldNow([bonus], now(bonus, 6))], [['must', 'bonus'], true, false, true]);
  }

  /* == the rows of §12 that are other packages' =================================================================================== */
  check('the kit rows of §12 are checked by KITS, the stage rows by RUIN (the checks exist)', ['app-bench-kits-check.mjs', 'app-wm-lab-stage-check.mjs'].map((f) => existsSync(join(process.cwd(), 'scripts', f))), [true, true]);
} catch (e) {
  failed += 1;
  console.error(`FAIL the check stopped: ${e?.stack ?? e}`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log(`\n${failed === 0 ? 'ok' : 'FAIL'} — ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
