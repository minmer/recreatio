/**
 * 2026-12-13 — „TEACH ME HOW TO SOLVE THIS TASK" (documentation/cogita-workspaces/DECISIONS.md K1–K…): der Lernweg einer Aufgabe — ohne
 * Browser, an `fixtures/workspace-teach.json` (Physik, Chemie, Geschichte, Literatur).
 *   1. Import, Vorschau, `check_import`, Weltprüfung: sauber;
 *   2. was eine Aufgabe braucht (abgeleitet + "teach" verfeinert), Reihenfolge der Voraussetzungen, Abstieg bis zum Gekonnten;
 *   3. Routen: nur die gebrauchten Gruppen, Hilfe nach „wrong", ohne Ablauf die Erklärfolien, nie die Antwort der Aufgabe;
 *   4. Stand: gekonnt nur aus Antworten (die Regel der Weltkarte), gelernt/übersprungen heben ihn nie; Merken, zwei Geräte;
 *      die Stelle des Arbeitsraums bleibt unberührt;
 *   5. JSON hin und zurück; die fünf Regeln (Vorschau, `check_import`, Editor) mit Texten;
 *   6. die Ansichten (Knopf, Liste, Abschluss, Route, Aufgabenliste, Editor); alte Arkusze unverändert.
 *
 *   node scripts/app-workspace-teach-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-teach-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { worldChecks } from '${app}cogita/worldChecks';
export { exportCourse, planImport, importProblems } from '${app}cogita/json';
export { layerProblems } from '${app}cogita/layers/layerChecks';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { cardLookup } from '${app}cogita/worksheet/worksheetModel';
export { mergePosition } from '${app}cogita/learn';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/workspace/workspaceState';
export * from '${app}cogita/workspace/teach';
export * from '${app}cogita/workspace/teachLib';
export { TaskRun } from '${app}cogita/worksheet/run/TaskRun';
export { TaskList } from '${app}cogita/worksheet/run/TaskList';
export { TeachPath, TeachButton, StatusBadge } from '${app}cogita/worksheet/run/TeachPath';
export { TeachRouteView } from '${app}cogita/worksheet/run/TeachRoute';
export { TeachFields } from '${app}cogita/worksheet/editor/TeachFields';
export { problemText } from '${app}cogita/worksheet/editor/pickers';
export { CogitaContext } from '${app}cogita/ui';
export { InFullFrame } from '${app}ui/FullFrame';
export { t } from '${app}core/i18n';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: { e: join(workspace, 'entry.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.worker.ts': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const h = M.createElement;
const draw = (node) => {
  const was = console.error;
  console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
  try { return M.renderToStaticMarkup(node); } catch (e) { return `RENDER ERROR ${e instanceof Error ? e.stack : String(e)}`; } finally { console.error = was; }
};
const okHtml = (html) => (html.startsWith('RENDER ERROR') ? html.slice(0, 600) : 'ok');
const count = (html, needle) => html.split(needle).length - 1;
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);
const fixture = JSON.parse(await readFile('scripts/fixtures/workspace-teach.json', 'utf8'));

async function load(doc) {
  const made = await M.memoryBase(clone(doc));
  if ('error' in made) throw new Error(made.error);
  const lib = made.writer ?? made.lib;
  const set = await lib.cards();
  const sheets = [];
  for (const d of lib.docs('worksheet')) {
    const bound = await lib.contextCards(d.id);
    const look = M.cardLookup(lib, bound, set.cards);
    const ws = M.readWorkspace(d.id, d.data);
    sheets.push({ id: d.id, name: d.data.name, ws, plan: M.planWorkspace(ws, look), data: d.data, cards: [...bound, ...set.cards] });
  }
  return { lib, made, sheets, cards: set.cards };
}
/** Ein Lernender ohne Netz: Antworten als Marken je Karte (dieselben auch als Antworten: das Weltmodell liest sie), Stellen in einer Map (wie `Learner`). */
function fakeLearner(marks = {}) {
  const listeners = new Set();
  const answers = new Map(Object.entries(marks).flatMap(([key, l]) => l.map((m, i) => [`${key}#${i}`, { key, at: m.at, correctness: m.correctness, via: 'rev' }])));
  const learner = {
    progress: { answers, snapshots: new Map(), suspended: new Set(), positions: new Map(), values: {}, runs: new Map() },
    marks: (key) => marks[key] ?? [],
    keepPosition: async (pos) => { learner.progress.positions.set(pos.flow, M.mergePosition(learner.progress.positions.get(pos.flow), pos)); for (const l of listeners) l(); },
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); }
  };
  return learner;
}

try {
  /* == 1. Vier Fächer, sauber ======================================================================================================= */
  const lib0 = empty('teach-plan');
  const plan = M.planImport(lib0, fixture);
  check('fixture: plans; four workspaces (physics, chemistry, history, literature)', 'error' in plan ? plan.error : plan.docs.filter((d) => d.kind === 'worksheet').map((d) => d.data.subject), ['physics', 'chemistry', 'history', 'literature']);
  check('fixture: import preview — no workspace / layer problem', 'error' in plan ? plan.error : M.layerProblems(lib0, plan).map((i) => `${i.code}: ${i.message}`), []);
  check('fixture: nothing blocks', 'error' in plan ? [] : M.importProblems(lib0, plan).blocked, []);
  check('fixture: check_import (app) — no error, no teach warning', await M.checkKnowledge(clone(fixture)).then((r) => [r.errors ?? [], (r.warnings ?? []).filter((w) => /learning path/i.test(w))]), [[], []]);
  const L = await load(fixture);
  const lib = L.lib;
  check('fixture: world checks — no workspace.* / layer.* finding', M.worldChecks(lib, { cards: L.cards }).findings.filter((f) => /^(workspace|layer)\./.test(f.code)).map((f) => `${f.code}: ${f.message}`), []);
  const base = M.teachBaseOfLib(lib);
  const id = (ref) => lib.byImportRef(ref.replace(/^@/, ''), 'entity')?.id ?? `?${ref}`;
  const label = (x) => base.label(x);
  const sheet = (name) => L.sheets.find((s) => s.name === name);
  const brake = sheet('Braking distance');
  const task = (s, tid) => M.taskById(s.ws, tid);
  const needsOf = (s, tid, mutate) => M.teachNeeds(s.ws, mutate === undefined ? task(s, tid) : mutate(task(s, tid)), base);

  /* == 2. Was die Aufgabe braucht, in welcher Reihenfolge ============================================================================ */
  const nDecel = needsOf(brake, 't-decel');
  check('derive t-decel: tower Kinematics (task + question), group of its question', [nDecel.towers.map(label), [...nDecel.via.get(id('@tc/t/kin'))], nDecel.groups],
    [['Kinematics'], ['task', 'question', 'group'], ['tc/kin-a']]);
  const nForce = needsOf(brake, 't-force');
  check('derive t-force: Kinematics (task) and Newton (through its question and the group tc/brake), its own question known', [nForce.towers.map(label), nForce.groups, nForce.own.size],
    [['Kinematics', "Newton's second law"], ['tc/brake'], 1]);
  const pForce = M.teachPath(nForce, base);
  check('path t-force: prerequisites first (Units → Kinematics → Newton), needed marked, levels', pForce.towers.map((x) => [x.label, x.needed, x.level]),
    [['Units and measurement', false, 1], ['Kinematics', true, 0], ["Newton's second law", true, 0]]);
  check('path: a prerequisite says what it comes before', pForce.towers[0].for.map(label), ['Kinematics']);
  const unitsKnown = (x) => x === id('@tc/t/units');
  check('path: a mastered prerequisite stops the descent; a mastered needed tower stays (marked)', [M.teachPath(nForce, base, unitsKnown).towers.map((x) => x.label), M.teachPath(nForce, base, (x) => x === id('@tc/t/kin')).towers.map((x) => x.label)],
    [['Kinematics', "Newton's second law"], ['Kinematics', "Newton's second law"]]);
  check('refine: basics:false → only needed; depth:0 the same; remove a tower', [
    M.teachPath(needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: [], basics: false } })), base).towers.map((x) => x.label),
    M.teachPath(needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: [], basics: true, depth: 0 } })), base).towers.map((x) => x.label),
    M.teachPath(needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: ['@tc/t/kin'], basics: true } })), base).towers.map((x) => x.label)
  ], [['Kinematics', "Newton's second law"], ['Kinematics', "Newton's second law"], ["Newton's second law"]]);
  check('refine: remove a tower → it is not needed any more', needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: ['@tc/t/kin'], basics: true } })).towers.map(label).includes('Kinematics'), false);
  check('refine: remove a group → no group left, Newton still through the question', [needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: ['group:tc/brake'], basics: true } })).groups, needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: ['group:tc/brake'], basics: true } })).towers.map(label)], [[], ['Kinematics', "Newton's second law"]]);
  check('refine: off → empty path', M.teachPath(needsOf(brake, 't-force', (k) => ({ ...k, teach: { remove: [], basics: true, off: true } })), base).towers.length, 0);
  check('other disciplines: chemistry / history / literature each one needed tower', ['Unknown sample', 'Town charter', 'Night poem'].map((n) => { const s = sheet(n); const k = s.ws.phases[0].tasks[0]; return M.teachPath(M.teachNeeds(s.ws, k, base), base).towers.map((x) => x.label); }),
    [['Acids and bases'], ['Source criticism'], ['Metaphor']]);

  /* == 3. Routen ======================================================================================================================== */
  const step = (s) => `${s.kind}:${label(s.id)}${s.help ? '+help' : ''}`;
  const rDecel = M.teachRoute(base, id('@tc/t/kin'), ['tc/kin-a'], nDecel);
  check('route t-decel / Kinematics: from the flow only the needed group (acceleration), its explanation first, help after wrong', [lib.docs('flow').find((x) => x.id === rDecel.flow)?.data.name, rDecel.steps.map(step)],
    ['Motion', ['slide:Acceleration', 'question:A bike speeds up from 0 to 6 m/s in 3 s. Acceleration?+help']]);
  const rUnits = M.teachRoute(base, id('@tc/t/units'), [], nForce);
  check('route of a prerequisite without a flow: its slides, then a base question as check (no full conquest)', rUnits.steps.map(step), ['slide:Units first', 'question:How many metres are 2,5 km?']);
  const rNewton = M.teachRoute(base, id('@tc/t/newton'), ['tc/brake'], nForce);
  check('route t-force / Newton: the same-answer base question and the {{finding:}} slide are kept out', [rNewton.steps.map(step), rNewton.dropped.map((d) => `${label(d.id)}:${d.reason}`)],
    [['slide:Force and acceleration', 'question:A 2 kg cart accelerates at 3 m/s². Net force?'], ['A 1200 kg car brakes at 3 m/s². Braking force? (base):answer']]);
  {
    /* Die Wache über ALLE Routen aller Aufgaben: keine eigene / gebundene Frage, keine Basisfrage derselben Gruppe mit derselben Antwort, kein Befund. */
    const leaks = [];
    for (const s of L.sheets) for (const k of M.tasksOf(s.ws)) {
      const nd = M.teachNeeds(s.ws, k, base);
      for (const x of M.teachPath(nd, base).towers) {
        const r = M.teachRoute(base, x.id, x.groups, nd);
        for (const st of r.steps) {
          const q = base.question(st.id);
          if (nd.own.has(st.id) || q?.bound) leaks.push(`${s.name}/${k.id}: own ${label(st.id)}`);
          if (q != null && q.group !== undefined && nd.answers.get(q.group)?.has(q.answer)) leaks.push(`${s.name}/${k.id}: answer ${label(st.id)}`);
          if (base.text(st.id).includes('{{finding:')) leaks.push(`${s.name}/${k.id}: finding ${label(st.id)}`);
          if (k.solution !== undefined && base.text(st.id).includes('3600')) leaks.push(`${s.name}/${k.id}: solution value ${label(st.id)}`);
        }
      }
    }
    check('no route of any task shows a workspace-owned question, the answer, a finding or the solution value', leaks, []);
  }
  check('route as a flow: questions, help as remedial, an end', (() => { const d = M.routeFlowData(rDecel, 'K'); return [d.graph.nodes.map((n) => n.type), d.graph.nodes.filter((n) => n.config?.remedial).length]; })(),
    [['show', 'question', 'show', 'end'], 1]);

  /* == 4. Stand, Merken, zwei Geräte ==================================================================================================== */
  const kin = id('@tc/t/kin');
  const units = id('@tc/t/units');
  const posId = M.TEACH_POSITION(brake.id, 't-force');
  let pos = M.teachPosition(undefined, posId, [M.skipEvent(units, 10, true)], 10);
  let st = M.readTeachState(pos);
  check('status: skipped', M.teachStatus(units, false, st), 'skipped');
  pos = M.mergePosition(pos, M.teachPosition(pos, posId, [M.learnedEvent(units, 20)], 20));
  st = M.readTeachState(pos);
  check('status: learned after the skip (newer), mastered wins over all', [M.teachStatus(units, false, st), M.teachStatus(units, true, st), M.teachStatus(kin, false, st)], ['learned', 'mastered', 'open']);
  check('default selection: open ones; an explicit choice wins', [M.isSelected(kin, 'open', st), M.isSelected(units, 'learned', st), M.isSelected(kin, 'open', M.readTeachState(M.teachPosition(pos, posId, [M.selectEvent(kin, 30, false)], 30)))], [true, false, false]);
  {
    /* Zwei Geräte: A wählt ab und überspringt, B lernt — vereinigt, je Turm das Neueste. */
    const a = M.teachPosition(undefined, posId, [M.selectEvent(kin, 100, false), M.skipEvent(kin, 101, true)], 101);
    const b = M.teachPosition(undefined, posId, [M.learnedEvent(kin, 150), M.selectEvent(kin, 160, true)], 160);
    const ab = M.readTeachState(M.mergePosition(a, b));
    const ba = M.readTeachState(M.mergePosition(b, a));
    check('two devices: merged both ways the same; newest per tower', [M.teachStatus(kin, false, ab), M.isSelected(kin, 'learned', ab), JSON.stringify([...ab.skipped, ...ab.selected, ...ab.learned]) === JSON.stringify([...ba.skipped, ...ba.selected, ...ba.learned]), M.teachStatus(kin, false, ba)], ['learned', true, true, 'learned']);
  }
  {
    /* Gekonnt nur aus Antworten — die Regel der Weltkarte. */
    const nowT = Date.now();
    const DAY = 86_400_000;
    const right = (k) => [{ at: nowT - 3 * DAY, correctness: 1 }, { at: nowT - DAY, correctness: 1 }, { at: nowT - 60_000, correctness: 1 }];
    const unitsCards = L.cards.filter((c) => (c.about ?? []).includes(units));
    const marks = Object.fromEntries(unitsCards.map((c) => [c.key, right(c.key)]));
    const learner = fakeLearner(marks);
    const mastered = M.masteryOf(lib, L.cards, learner);
    check('mastery from answers: Units right three times → mastered; Kinematics not', [unitsCards.length > 0, mastered(units), mastered(kin)], [true, true, false]);
    const own = fakeLearner(Object.fromEntries(unitsCards.slice(0, 1).map((c) => [c.key, [{ at: nowT - 2 * DAY, correctness: 1 }]])));
    const before = M.masteryOf(lib, L.cards, own)(units);
    own.progress.values['~rules.measure'] = nowT - 10 * DAY;
    check('mastery: the same rule as on the map — answered once two days ago, forgotten since: not mastered; won before the day of the change (2026-12-26): kept', [M.masteryOf(lib, L.cards, own)(units), before], [false, true]);
    const none = M.masteryOf(lib, L.cards, fakeLearner());
    const learnedSkipped = M.readTeachState(M.teachPosition(undefined, posId, [M.learnedEvent(kin, 5), M.skipEvent(units, 6, true)], 6));
    check('learned / skipped never raise mastery; without a learner nothing is mastered', [none(kin), none(units), M.teachStatus(kin, none(kin), learnedSkipped), M.masteryOf(lib, L.cards, null)(units)], [false, false, 'learned', false]);
    check('prepared: mastered of needed towers (t-decel: 0/1; with Kinematics answered it would count)', M.preparedOf(M.teachPath(nDecel, base), mastered), { mastered: 0, total: 1 });
    /* Die Stelle des Arbeitsraums bleibt unberührt: der Weg schreibt nur `teach:…`. */
    const wsPos = { flow: M.WORKSPACE_POSITION(brake.id), step: '', visited: [], at: 1, chapters: ['ws:d|t-decel|1'] };
    learner.progress.positions.set(wsPos.flow, wsPos);
    await learner.keepPosition(M.teachPosition(undefined, posId, [M.learnedEvent(kin, 7)], 7));
    check('return: the workspace position is the same object, the path lives apart', [learner.progress.positions.get(M.WORKSPACE_POSITION(brake.id)) === wsPos, [...learner.progress.positions.keys()].sort(), M.readWorkspaceState(learner.progress.positions.get(posId)).done.size],
      [true, [posId, M.WORKSPACE_POSITION(brake.id)].sort(), 0]);
  }

  /* == 5. JSON und Regeln =============================================================================================================== */
  {
    const out = M.exportCourse(lib, 'Teach');
    const tasksOut = out.worksheets.flatMap((w) => w.phases.flatMap((p) => p.tasks.map((k) => [k.id, k.teach])));
    check('export: "teach" kept (remove as @name), absent where not set', tasksOut, [['t-decel', { remove: ['@tc/t/energy'] }], ['t-force', undefined], ['t-test', {}], ['t-date', {}], ['t-figure', { basics: false }]]);
    const again = await M.memoryBase(clone(out));
    check('export → import again: the same paths', 'error' in again ? again.error : M.exportCourse(again.writer ?? again.lib, 'Teach').worksheets.flatMap((w) => w.phases.flatMap((p) => p.tasks.map((k) => k.teach ?? null))), tasksOut.map((x) => x[1] ?? null));
    check('read: teach:false = off; depth rounded; workspaceJson writes back', [M.readTeach(false), M.readTeach({ depth: 1.6, basics: false }), M.teachJson(M.readTeach({ remove: ['@a'], depth: 2, off: true }))],
      [{ remove: [], basics: true, off: true }, { remove: [], basics: false, depth: 2 }, { remove: ['@a'], depth: 2, off: true }]);
    check('teach alone does not make an old worksheet a workspace', M.readWorkspace('x', { name: 'Old', phases: [{ id: 'p', name: 'P', tasks: [{ id: 't', title: 'T', teach: {} }] }] }).extended, false);
  }
  {
    const d = clone(fixture);
    const W = (ref) => d.worksheets.find((w) => w.ref === ref);
    W('@tc/ws/brake').phases[0].tasks[1].teach = {};                                         /* t-force: the answer guard reports */
    W('@tc/ws/brake').phases[0].tasks[0].teach = { remove: ['@tc/s/units'] };                /* a slide is no tower */
    W('@tc/ws/lab').phases[0].tasks[0].groups = ['tc/none'];                                 /* a group without base question */
    W('@tc/ws/charter').phases[0].tasks[0].towers = ['@tc/s/source'];                        /* nothing derivable at all … */
    W('@tc/ws/charter').phases[0].tasks[0].content = [{ text: 'Read the charter.' }];        /* … and nothing asked by a question */
    W('@tc/ws/charter').phases[0].tasks[0].groups = ['tc/also-none'];
    d.entities.find((e) => e.ref === '@tc/t/units').data.needs = ['@tc/t/kin'];              /* a circle units ↔ kin */
    const lp = empty('teach-rules');
    const pl = M.planImport(lp, d);
    const issues = 'error' in pl ? [] : M.layerProblems(lp, pl).filter((i) => M.TEACH_CODES.includes(i.code));
    check('import preview: all five codes, each with a real text', [[...new Set(issues.map((i) => i.code))].sort(), issues.every((i) => !/worldChecks\.|\{\w+\}/.test(i.message))], [[...M.TEACH_CODES].sort(), true]);
    check('none of them blocks the import', 'error' in pl ? [] : issues.filter((i) => M.importProblems(lp, pl).blocked.includes(i.message)).map((i) => i.code), []);
    check('levels as LEVEL_OF', M.TEACH_CODES.map((c) => M.LEVEL_OF[c]), ['should', 'should', 'info', 'info', 'should']);
    const answer = issues.find((i) => i.code === 'workspace.teachGivesAnswer');
    check('teachGivesAnswer names the kept-out base question (same group, same answer as the task)', /1200 kg car/.test(answer?.message ?? ''), true);
    const r = await M.checkKnowledge(d);
    check('check_import (the same bundle the server runs): the texts arrive as warnings', ['learning path', 'give away'].map((w) => (r.warnings ?? []).some((x) => x.toLowerCase().includes(w))), [true, true]);
    /* Im Editor (nach einem Import ohne die fehlenden Gruppen, die `layer.linkGone` sperrt). */
    const d2 = clone(d);
    delete d2.worksheets.find((w) => w.ref === '@tc/ws/lab').phases[0].tasks[0].groups;
    delete d2.worksheets.find((w) => w.ref === '@tc/ws/charter').phases[0].tasks[0].groups;
    const L2 = await load(d2);
    const ed = L2.sheets.flatMap((s) => M.teachProblems(s.ws, M.teachBaseOfLib(L2.lib)).map((p) => [p.code, M.problemText(M.t, s.ws, p)]));
    check('editor: the same problems, worded (messageNone for nothing derived)', [[...new Set(ed.map((x) => x[0]))].sort(), ed.every((x) => !/worldChecks\.|\{\w+\}/.test(x[1])), ed.some((x) => x[0] === 'workspace.teachNothing' && /stays hidden/.test(x[1]))],
      [M.TEACH_CODES.filter((c) => c !== 'workspace.teachGroupUnknown').sort(), true, true]);
  }
  {
    /* Die Wache für Folien: eine Folie mit {{finding:…}} bleibt draußen (ohne Ablauf: die Folien des Turms). */
    const mini = M.teachBaseOf({
      entries: [{ id: 'T', kinds: ['topic'], data: { name: 'T' } }, { id: 'S1', kinds: ['slide'], data: { text: 'Plain', about: 'T' } }, { id: 'S2', kinds: ['slide'], data: { text: 'Ours is {{finding:f-x}}', about: 'T' } },
        { id: 'Q', kinds: ['question'], data: { prompt: 'q', form: 'number', answers: ['1'], about: ['T'], group: 'g' } }],
      resolve: (r) => r, label: (x) => x, needs: () => [], circles: [], flows: []
    });
    const r = M.teachRoute(mini, 'T', [], { own: new Set(), answers: new Map() });
    check('slides: one with {{finding:}} is kept out (reason finding), the others and a check stay', [r.steps.map((x) => x.id), r.dropped.map((x) => `${x.id}:${x.reason}`)], [['S1', 'Q'], ['S2:finding']]);
  }

  /* == 6. Die Ansichten ================================================================================================================ */
  {
    const ctxValue = { lib, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' };
    const wrap = (node) => draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue }, node)));
    const ctx = (s, mode = 'learn', learner = null, pos) => ({
      whole: s.plan, shown: s.plan, mode, learner, position: pos, state: M.readWorkspaceState(pos), write: () => undefined, keep: learner !== null && mode === 'learn', ignoreLocks: mode === 'present', cards: s.cards,
      openTask: () => undefined, openTab: () => undefined, toList: () => undefined
    });
    const run = wrap(h(M.TaskRun, { ctx: ctx(brake), task: M.planOf(brake.plan, 't-decel') }));
    check('task: the action "Teach me how to solve this task" is there', [okHtml(run), /data-wsp-teach-open="t-decel"/.test(run), run.includes('Teach me how to solve this task')], ['ok', true, true]);
    const locked = wrap(h(M.TaskRun, { ctx: ctx(brake), task: M.planOf(brake.plan, 't-force') }));
    check('locked task: the action with its hint', [okHtml(locked), /data-wsp-locked/.test(locked), /data-wsp-teach-cta="locked"/.test(locked)], ['ok', true, true]);
    const present = wrap(h(M.TaskRun, { ctx: ctx(brake, 'present'), task: M.planOf(brake.plan, 't-decel') }));
    check('present mode: no action', [okHtml(present), /data-wsp-teach-open/.test(present)], ['ok', false]);
    const learner = fakeLearner();
    learner.progress.positions.set(posId, M.teachPosition(undefined, posId, [M.skipEvent(units, 5, true), M.learnedEvent(kin, 6)], 6));
    const list = wrap(h(M.TeachPath, { ctx: ctx(brake, 'learn', learner), task: task(brake, 't-force'), onClose: () => undefined }));
    check('path list: three towers in order, statuses, checkboxes, select all/none, three actions each, start, back', [okHtml(list),
      [...list.matchAll(/data-wsp-teach-tower="([^"]+)"/g)].map((m) => label(m[1])), [...list.matchAll(/data-wsp-teach-status="([^"]+)"/g)].map((m) => m[1]),
      count(list, 'data-wsp-teach-pick='), /data-wsp-teach-all/.test(list) && /data-wsp-teach-none/.test(list),
      [count(list, 'data-wsp-teach-check='), count(list, 'data-wsp-teach-teach='), count(list, 'data-wsp-teach-skip=')], /data-wsp-teach-start/.test(list), /data-wsp-teach-return/.test(list)],
    ['ok', ['Units and measurement', 'Kinematics', "Newton's second law"], ['skipped', 'learned', 'open'], 3, true, [3, 3, 3], true, true]);
    check('path list: status said in words (not only colour), "Don\'t skip" on the skipped one, only the open one chosen', [list.includes('Skipped — left out, not mastered'), list.includes("Don&#x27;t skip"), count(list, 'data-wsp-teach-selected="true"')], [true, true, 1]);
    const finish = wrap(h(M.TeachPath, { ctx: ctx(brake, 'learn', learner), task: task(brake, 't-force'), onClose: () => undefined, start: 'finish' }));
    check('finish panel: mastered / learned / skipped / open counted, back to the task', [okHtml(finish), [...finish.matchAll(/data-wsp-teach-sum="(\w+)" data-count="(\d+)"/g)].map((m) => `${m[1]}:${m[2]}`), /data-wsp-teach-return/.test(finish)],
      ['ok', ['mastered:0', 'learned:1', 'skipped:1', 'open:0'], true]);
    const preview = wrap(h(M.TeachPath, { ctx: ctx(brake, 'preview'), task: task(brake, 't-force'), onClose: () => undefined }));
    check('preview: not counted, check disabled without a learner', [okHtml(preview), /data-wsp-teach-local/.test(preview), /disabled="" data-wsp-teach-check/.test(preview)], ['ok', true, true]);
    const route = wrap(h(M.TeachRouteView, { route: rNewton, id: M.teachRouteId(brake.id, 't-force', id('@tc/t/newton')), name: 'Newton', cards: brake.cards, learner: null, backLabel: 'Back', onClose: () => undefined }));
    check('route view: plays, never the task question or the leaking slide', [okHtml(route), route.includes('1200 kg'), route.includes('Our braking car')], ['ok', false, false]);
    const st0 = M.readWorkspaceState(undefined);
    const tl = wrap(h(M.TaskList, { plan: brake.plan, whole: brake.plan, state: st0, progress: M.workspaceProgress(brake.plan, st0), keep: true, ignoreLocks: false, onOpen: () => undefined, prepared: new Map([['t-decel', { mastered: 1, total: 1 }], ['t-force', { mastered: 0, total: 2 }]]) }));
    check('task list: "prepared" per task', [okHtml(tl), [...tl.matchAll(/data-wsp-prepared="([^"]+)"/g)].map((m) => m[1])], ['ok', ['1/1', '0/2']]);
    const fields = wrap(h(M.TeachFields, { ws: brake.ws, task: task(brake, 't-force'), onChange: () => undefined }));
    check('editor: derived towers to leave out, path preview with steps and the guard', [okHtml(fields), count(fields, 'data-wse-teach-remove='), /data-wse-teach-preview="3"/.test(fields), /data-wse-teach-dropped="1"/.test(fields)], ['ok', 3, true, true]);
  }

  /* == 7. Alte Arkusze unverändert ===================================================================================================== */
  {
    const old = { name: 'Old', phases: [{ id: 'p1', name: 'P', purpose: 'core', tasks: [{ id: 't1', title: 'Height', final: '@q1' }] }] };
    check('old worksheet: written back without "teach", not extended', [M.workspaceJson(M.readWorkspace('o', old)).phases[0].tasks[0].teach, M.readWorkspace('o', old).extended], [undefined, false]);
    for (const f of ['workspace-sample.json', 'workspace-evidence.json']) {
      let doc;
      try { doc = JSON.parse(await readFile(`scripts/fixtures/${f}`, 'utf8')); } catch { continue; }
      const lp = empty(`teach-old-${f}`);
      const pl = M.planImport(lp, doc);
      check(`${f}: no teach finding (no task sets "teach")`, 'error' in pl ? pl.error : M.layerProblems(lp, pl).filter((i) => M.TEACH_CODES.includes(i.code)).map((i) => i.code), []);
    }
  }
} catch (e) {
  failed += 1;
  console.error('CRASH', e instanceof Error ? e.stack : e);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
