/**
 * 2026-12-13 — COGITA-ARBEITSRÄUME, P1 (documentation/cogita-workspaces/DESIGN.md §8 P1): der Lauf des Lernenden ohne Browser.
 *   1. der Weg: Reiter und Aufgabe in `arkusze/<id>/<reiter>/<aufgabe>`, hin und zurück;
 *   2. ein alter Arkusz (Misja ISS) läuft dieselben Stufen wie bisher (Formel → Zwischenwerte → Endwert; Selbstkontrolle = Ergebnis);
 *   3. die Stücke der Reihe nach: alles bis zur offenen Frage, Rückmeldung erst nach der Antwort und nur bei passendem "when";
 *   4. "complete": "correct": falsch → Wiederholung, erst richtig → erledigt (dann „mit Hilfe");
 *   5. jede Antwort schreibt sofort ihre Ereignisse (Bewertung, Eingabe des Befunds); die letzte schliesst die Aufgabe;
 *   6. nach dem Neuladen (Stelle als JSON) geht es an derselben Frage weiter; Hinweise machen „mit Hilfe";
 *   7. Vortrag schreibt nichts in die Stelle des Lernenden; das Heft: falsche Eingabe bleibt, weiter geht der Schlüssel;
 *   8. die Ansichten zeichnen ohne Fehler (Aufgabenliste mit Sperrgründen, Aufgabe, Material, Heft, Bewertung, Ergebnis, Auftrag);
 *   9. (2026-12-13 U) Klappen: das erste Mal nur die erste, danach die zuletzt geöffnete (eigene kleine Stelle je Gruppe, zwei Geräte je
 *      Schlüssel), EIN Knopf, ein Zeichen je Zeile, kein „‹ zurück" in einer Bühne, die Leiste angedockt (CSS). Im echten Browser:
 *      `scripts/fullpage-drive.mjs`.
 *
 *   node scripts/app-workspace-run-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-run-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { cardLookup, planSheet, stagesFor } from '${app}cogita/worksheet/worksheetModel';
export { readWorksheet } from '${app}cogita/layers/layers';
export { memoryBase } from '${app}cogita/memoryBase';
export { mergePosition } from '${app}cogita/learn';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/workspace/workspaceState';
export * from '${app}cogita/worksheet/run/taskRunModel';
export { TaskList } from '${app}cogita/worksheet/run/TaskList';
export { TaskRun } from '${app}cogita/worksheet/run/TaskRun';
export { ResourcesTab } from '${app}cogita/worksheet/run/ResourcesTab';
export { Notebook } from '${app}cogita/worksheet/run/Notebook';
export { AssessmentView } from '${app}cogita/worksheet/run/AssessmentView';
export { DeliverableView } from '${app}cogita/worksheet/run/DeliverableView';
export { BriefView } from '${app}cogita/worksheet/run/BriefView';
export { MethodsTab } from '${app}cogita/worksheet/run/MethodsTab';
export { tabsOf, workspaceOf, WorkspaceShell, TAB_ICON } from '${app}cogita/worksheet/run/WorkspaceShell';
export * from '${app}cogita/worksheet/run/openParts';
export { OpenStoreContext } from '${app}cogita/worksheet/run/Fold';
export { WorksheetRun, WorkspaceRun, SharedData, PhaseHead, PurposeLegend } from '${app}cogita/worksheet/WorksheetRun';
export { CogitaContext } from '${app}cogita/ui';
export { InFullFrame } from '${app}ui/FullFrame';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.worker.ts': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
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

/* Gebundene Fragen brauchen eine Gruppe mit einer Basisfassung (W9) — wie app-workspace-core-check. */
function grouped(doc) {
  const extra = [];
  for (const e of doc.entities ?? []) {
    if (e.kind !== 'question' || e.data.scope === undefined || e.data.group !== undefined) continue;
    e.data.group = `g${e.ref}`;
    extra.push({ ref: `${e.ref}-base`, kind: 'question', data: { ...e.data, scope: undefined, owner: undefined, group: e.data.group, prompt: `${e.data.prompt} (base)` } });
  }
  return { ...doc, entities: [...(doc.entities ?? []), ...extra] };
}
async function load(doc) {
  const made = await M.memoryBase(grouped(clone(doc)));
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const out = [];
  for (const d of lib.docs('worksheet')) {
    const bound = await lib.contextCards(d.id);
    const look = M.cardLookup(lib, bound, set.cards);
    const ws = M.readWorkspace(d.id, d.data);
    out.push({ id: d.id, ref: d.data._ref, ws, look, plan: M.planWorkspace(ws, look), old: M.planSheet(M.readWorksheet(d.id, d.data), look), cards: [...bound, ...set.cards] });
  }
  return { lib, sheets: out };
}
const byRef = (L, ref) => L.sheets.find((s) => `@${s.ref}` === ref || s.ref === ref);

const wq = (ref, owner, prompt, data) => ({ ref, kind: 'question', data: { prompt, scope: 'worksheet', owner, ...data } });
const num = (answer, unit, more = {}) => ({ form: 'number', answers: [answer], unit, ...more });
const OLD = '@iss/ws';
const ISS = {
  format: 'recreatio.cogita.course',
  entities: [
    wq('@iss/p1-h', OLD, 'Wysokość orbity ISS w metrach', num('408000', 'm')),
    wq('@iss/p3-formula', OLD, 'Złóż wzór', { form: 'build', items: ['a', '=', 'F', '/', 'm'], extra: ['·'] }),
    wq('@iss/p3-net', OLD, 'Siła wypadkowa', num('2,21', 'MN', { tolerance: 0.03, relative: true })),
    wq('@iss/p3-a', OLD, 'Przyspieszenie', num('4,03', 'm/s²', { tolerance: 0.03, relative: true })),
    wq('@iss/p4-v', OLD, 'Prędkość ISS', num('7,67', 'km/s', { tolerance: 0.02, relative: true }))
  ],
  worksheets: [{
    ref: OLD, name: 'Misja ISS', subject: 'fizyka', story: 'Lecisz na stację.', data: [{ symbol: 'g', name: 'przyspieszenie ziemskie', value: 9.81, unit: 'm/s²' }],
    phases: [
      { id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'Wysokość', final: '@iss/p1-h', space: 2 }, { id: 't1b', title: 'Bez pytań', text: 'Tylko tekst.' }] },
      { id: 'p3', name: 'Start', purpose: 'core', tasks: [{ id: 't3', title: 'Przyspieszenie', formula: '@iss/p3-formula', steps: [{ label: 'siła wypadkowa', question: '@iss/p3-net' }], final: '@iss/p3-a', hints: ['F − Q'], solution: 'a ≈ 4,03' }] },
      { id: 'p4', name: 'Orbita', purpose: 'application', tasks: [{ id: 't4', title: 'Prędkość', final: '@iss/p4-v', selfCheck: true }] }
    ]
  }]
};
const F = '@d/ws/fall';
const T = '@d/ws/titr';
const DOMAINS = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@d/k/topic', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }],
  entities: [
    { ref: '@d/t-kin', kind: '@d/k/topic', data: { name: 'Kinematics' } },
    wq('@d/q/fall-t', F, 'Read the fall time from the table for h = 2 m.', num('0,64', 's', { tolerance: 0.02 })),
    wq('@d/q/fall-g', F, 'Compute g from h = 2 m and the verified time.', num('9,77', 'm/s²', { tolerance: 0.02, relative: true })),
    wq('@d/q/fall-ok', F, 'Is the result within 2 % of 9,81 m/s²?', { form: 'truefalse', value: true }),
    wq('@d/q/tit-v', T, 'Burette volume used?', num('12,5', 'mL', { tolerance: 0.1 })),
    wq('@d/q/tit-c', T, 'Concentration of the acid?', num('0,125', 'mol/L', { tolerance: 0.02, relative: true })),
    wq('@d/q/tit-kind', T, 'The sample turns litmus red. It is …', { form: 'one', options: ['acidic', 'basic', 'neutral'], correct: [0] })
  ],
  worksheets: [
    {
      ref: F, name: 'Drop test', subject: 'physics',
      brief: { role: 'Test engineer', objective: 'Determine g from a drop test.', context: 'A ball falls from two heights.', constraints: ['Neglect air resistance.'], success: ['g within 2 % of 9,81 m/s²'] },
      resources: [
        { id: 'r-setup', name: 'Set-up', kind: 'document', text: 'A ball is dropped from rest.' },
        { id: 'r-data', name: 'Timing table', kind: 'dataset', table: { columns: ['h [m]', 't [s]'], rows: [[1, 0.45], [2, 0.64]] }, needs: ['t-read'] }
      ],
      methods: [{ id: 'm-kin', name: 'Uniform acceleration', text: '$h = \\frac{1}{2} g t^2$', towers: ['@d/t-kin'], sources: [{ work: '@lib/physics-book', locator: 's. 23' }] }],
      findings: [
        { id: 'f-t', name: 'Fall time (2 m)', type: 'measurement', task: 't-read', question: '@d/q/fall-t', unit: 's' },
        { id: 'f-g', name: 'g', type: 'number', task: 't-g', question: '@d/q/fall-g' }
      ],
      phases: [{ id: 'p1', name: 'Experiment', purpose: 'core', tasks: [
        { id: 't-read', title: 'Read the timing', uses: ['r-setup'], methods: ['m-kin'], content: [{ text: 'Look at the set-up first.' }] },
        { id: 't-g', title: 'Compute g', needs: ['f-t'], uses: ['r-data'], methods: ['m-kin'], hints: ['g = 2h / t²'],
          content: [{ text: 'With t = {{finding:f-t}}:' }, { question: '@d/q/fall-g', finding: 'f-g' }, { text: 'Close to the textbook value.', role: 'feedback', when: 'right' }, { text: 'Check the time again.', role: 'feedback', when: 'wrong' }, { text: 'g is constant near the surface.', role: 'conclusion' }] }
      ] }],
      deliverable: { title: 'Test report', findings: ['f-g'], content: [{ question: '@d/q/fall-ok' }], write: true, model: 'g ≈ 9,77 m/s², within 0,5 %.' }
    },
    {
      ref: T, name: 'Titration', subject: 'chemistry', brief: { objective: 'Find the acid concentration.' },
      findings: [
        { id: 'f-v', name: 'Volume', type: 'quantity', task: 't-vol', question: '@d/q/tit-v' },
        { id: 'f-c', name: 'Concentration', type: 'quantity', task: 't-conc', question: '@d/q/tit-c' },
        { id: 'f-kind', name: 'Sample is', type: 'classification', task: 't-class', question: '@d/q/tit-kind' }
      ],
      phases: [{ id: 'p1', name: 'Lab', purpose: 'core', tasks: [
        { id: 't-vol', title: 'Read the burette' },
        { id: 't-conc', title: 'Concentration', needs: ['finding:f-v'], hints: ['c = n / V'], weight: 2 },
        { id: 't-class', title: 'Litmus', complete: 'correct' },
        { id: 't-read', title: 'Safety note', content: [{ text: 'Wear goggles.' }] }
      ] }],
      deliverable: { title: 'Lab report', findings: ['f-c', 'f-kind'], write: true, model: 'c = 0,125 mol/L; acidic.' }
    }
  ]
};

const RIGHT = { correct: true, correctness: 1 };
const WRONG = { correct: false, correctness: 0 };
const keys = (view) => view.entries.map((e) => `${e.item.kind === 'text' ? `${e.item.role}` : e.item.kind}:${e.item.key}:${e.state}`);
/** Eine Antwort durch die reine Logik, wie `RunEntries` sie schreibt. */
function answer(whole, pos, task, key, outcome, given, now, opts = {}) {
  const p = M.planOf(whole, task);
  const items = M.runItems(p, opts.mode ?? 'steps');
  const item = items.find((c) => c.key === key);
  const open = item.finding !== undefined && whole.findings.get(item.finding)?.key === null;
  const prior = M.itemLog(pos, task).get(key);
  return M.mergePosition(pos, M.positionAfterAnswer(whole, pos, { task, item, outcome, given, now, taskHints: opts.hints ?? 0, open, items, since: opts.since ?? 0, ...(prior === undefined ? {} : { prior }) }));
}

/* == 1. Der Weg ============================================================================================================== */
check('route: tasks list, a task, every tab; unknown → tasks', [
  M.readRunAt([]), M.readRunAt(['zadania', 't-g']), M.readRunAt(['notatnik']), M.readRunAt(['wynik', 'x']), M.readRunAt(['bogus'])
], [{ tab: 'zadania', task: null }, { tab: 'zadania', task: 't-g' }, { tab: 'notatnik', task: null }, { tab: 'wynik', task: null }, { tab: 'zadania', task: null }]);
check('route round trip; druk/edytuj/nowy are never tabs', [
  M.WS_TABS.every((tab) => JSON.stringify(M.readRunAt(M.runAtTail({ tab, task: null }))) === JSON.stringify({ tab, task: null })),
  M.runAtTail({ tab: 'zadania', task: 't3' }), M.runAtTail(M.HOME), M.RESERVED_TAIL.some((x) => M.WS_TABS.includes(x))
], [true, ['zadania', 't3'], [], false]);

/* == 2. Alter Arkusz ========================================================================================================== */
const I = await load(ISS);
const iss = I.sheets[0];
{
  const p3 = M.planOf(iss.plan, 't3');
  const old3 = iss.old.tasks.find((p) => p.task.id === 't3');
  check('ISS t3: the same stages as before (formula → step → final), the same cards', M.runItems(p3, 'steps').map((c) => `${c.key}:${c.card.key}`),
    M.stagesFor(old3, false).map((s) => `${s.kind === 'step' ? `step${s.index + 1}` : s.kind}:${s.card.key}`));
  const p4 = M.planOf(iss.plan, 't4');
  const old4 = iss.old.tasks.find((p) => p.task.id === 't4');
  check('ISS t4: self-check offered, asks only the result (like stagesFor self)', [M.offersSelfCheck(p4), M.offersSelfCheck(p3), M.runItems(p4, 'self').map((c) => c.card.key)], [true, false, M.stagesFor(old4, true).map((s) => s.card.key)]);
  check('ISS tabs: brief (story), tasks, resources (shared data) — no methods, notebook, result', M.tabsOf(iss.ws), ['zlecenie', 'zadania', 'materialy']);
  /* Lösen: jede Stufe schreibt; die letzte schliesst t3. */
  let pos;
  pos = answer(iss.plan, pos, 't3', 'formula', RIGHT, ['a', '=', 'F', '/', 'm'], 100);
  const st1 = M.readWorkspaceState(pos);
  const v1 = M.runView(M.runItems(p3, 'steps'), M.itemLog(pos, 't3'), { complete: 'answered' });
  check('ISS t3 after the formula: one mark event, not done, the step is current', [pos.chapters, st1.done.has('t3'), v1.current], [['ws:m|t3|formula|100|i'], false, 'step1']);
  pos = answer(iss.plan, pos, 't3', 'step1', WRONG, '1', 101);
  pos = answer(iss.plan, pos, 't3', 'final', RIGHT, '4,03', 102);
  const st = M.readWorkspaceState(pos);
  check('ISS t3 after the last stage: done (visited + done event), next = t1 (first open answerable)', [st.done.has('t3'), pos.visited, pos.chapters.includes('ws:d|t3'), pos.step], [true, ['t3'], true, 't1']);
  check('ISS t3 verdict partly, first wrong = the step', [M.runVerdict(M.runItems(p3, 'steps'), M.itemLog(pos, 't3')), M.firstWrong(M.runItems(p3, 'steps'), M.itemLog(pos, 't3'))], ['partly', 'step1']);
  /* Selbstkontrolle: das Ergebnis allein schliesst t4. */
  const self = answer(iss.plan, pos, 't4', 'final', RIGHT, '7,67', 103, { mode: 'self' });
  check('ISS t4 self-check: the result alone finishes the task', M.readWorkspaceState(self).done.has('t4'), true);
  /* Noch einmal: ab `since` zählt nur der neue Durchgang, der erste bleibt für die Bewertung. */
  const again = M.runView(M.runItems(p3, 'steps'), M.itemLog(pos, 't3', 200), { complete: 'answered' });
  check('solve again: a new attempt starts at the formula; the first attempt stays first', [again.current, M.readWorkspaceState(pos).marks.get('t3|formula').first], ['formula', 'independent']);
}

/* == 3.–6. Neue Räume ========================================================================================================== */
const D = await load(DOMAINS);
const fall = byRef(D, F);
const titr = byRef(D, T);
{
  const pg = M.planOf(fall.plan, 't-g');
  const items = M.runItems(pg, 'steps');
  const fresh = M.runView(items, new Map(), { complete: 'answered' });
  check('sequence before answering: explain text, then the question current; feedback and conclusion wait', keys(fresh), ['explain:c1:shown', 'question:c2:current']);
  /* Antwort richtig, noch vor „Dalej": die Rückmeldung „right" steht, „wrong" nicht, der Schluss noch nicht. */
  let pos = M.nextPosition(fall.plan, undefined, { finished: 't-read', now: 1 });
  const right = answer(fall.plan, pos, 't-g', 'c2', RIGHT, '9,8', 10);
  const held = M.runView(items, M.itemLog(right, 't-g'), { held: 'c2', complete: 'answered' });
  check('held after a right answer: feedback "right" shown, "wrong" not, conclusion after Dalej', keys(held), ['explain:c1:shown', 'question:c2:held', 'feedback:c3:shown']);
  const after = M.runView(items, M.itemLog(right, 't-g'), { complete: 'answered' });
  check('after Dalej: the conclusion appears, the run is complete', [keys(after), after.complete], [['explain:c1:shown', 'question:c2:answered', 'feedback:c3:shown', 'conclusion:c5:shown'], true]);
  const wrong = answer(fall.plan, pos, 't-g', 'c2', WRONG, '12', 10);
  check('held after a wrong answer: feedback "wrong" only', keys(M.runView(items, M.itemLog(wrong, 't-g'), { held: 'c2', complete: 'answered' })), ['explain:c1:shown', 'question:c2:held', 'feedback:c4:shown']);
  check('events of one answer: mark + submission of the finding, and the task done (its only question)', [right.chapters.filter((c) => c.startsWith('ws:m|') || c.startsWith('ws:s|')), M.readWorkspaceState(right).done.has('t-g')],
    [['ws:m|t-g|c2|10|i', 'ws:s|f-g|10|r|9,8'], true]);
  /* Hinweis aufgedeckt → „mit Hilfe". */
  pos = M.mergePosition(pos, M.positionHint(fall.plan, pos, M.hintEvent('t-g', 1), 5));
  const hinted = answer(fall.plan, pos, 't-g', 'c2', RIGHT, '9,77', 10, { hints: M.readWorkspaceState(pos).hints.get('t-g') });
  check('a task hint shown (stored) makes a right answer assisted', [M.readWorkspaceState(pos).hints.get('t-g'), M.readWorkspaceState(hinted).marks.get('t-g|c2').first], [1, 'assisted']);
  /* Text in {{finding:…}} nur geprüft. */
  check('{{finding:f-t}} shows the verified key value, never the own input', M.withFindings('t = {{finding:f-t}}', fall.plan, M.readWorkspaceState(M.nextPosition(fall.plan, undefined, { finished: 't-read', now: 1, events: [M.submitEvent('f-t', 1, 'wrong', '0,9 s')] }))), 't = 0,64 s');
}
{
  /* complete: correct */
  const pc = M.planOf(titr.plan, 't-class');
  const items = M.runItems(pc, 'steps');
  let pos = answer(titr.plan, undefined, 't-class', '~f-kind', WRONG, 'basic', 10);
  const v1 = M.runView(items, M.itemLog(pos, 't-class'), { complete: 'correct' });
  check('complete correct: wrong → not done, the question again (retry)', [M.readWorkspaceState(pos).done.has('t-class'), v1.current, v1.entries[0].retry], [false, '~f-kind', true]);
  pos = answer(titr.plan, pos, 't-class', '~f-kind', RIGHT, 'acidic', 11);
  const st = M.readWorkspaceState(pos);
  check('complete correct: right at the second try → done, first wrong, best assisted, task result assisted', [st.done.has('t-class'), st.marks.get('t-class|~f-kind').first, st.marks.get('t-class|~f-kind').best, M.taskResult(titr.plan, st, 't-class')], [true, 'wrong', 'assisted', 'assisted']);
  /* Ein Lese-Stück: keine Frage, „Przeczytane". */
  const pr = M.planOf(titr.plan, 't-read');
  const vr = M.runView(M.runItems(pr, 'steps'), new Map(), { complete: 'answered' });
  check('a reading task: all shown, complete, nothing asked; "I have read it" finishes it', [keys(vr), vr.complete, vr.asked, M.readWorkspaceState(M.positionDone(titr.plan, undefined, 't-read', 5)).done.has('t-read')], [['explain:c1:shown'], true, 0, true]);
}
{
  /* Mitten in t-conc gehen und wiederkommen (die Stelle als JSON, wie gespeichert). t-conc hat nur seine Befund-Frage; ein Raum mit zwei. */
  const raw = clone(DOMAINS);
  raw.worksheets[1].phases[0].tasks[1].content = [{ question: '@d/q/tit-v', label: 'again' }, { question: '@d/q/tit-c', finding: 'f-c' }];
  raw.worksheets[1].phases[0].tasks[1].needs = [];
  const R = await load(raw);
  const tw = byRef(R, T);
  const p = M.planOf(tw.plan, 't-conc');
  const items = M.runItems(p, 'steps');
  let pos = answer(tw.plan, undefined, 't-conc', 'c1', RIGHT, '12,5', 10);
  const reloaded = JSON.parse(JSON.stringify(pos));
  const v = M.runView(items, M.itemLog(reloaded, 't-conc'), { complete: 'answered' });
  check('leave mid-task, reload: the first answer kept, the run resumes at the second question; not done yet', [v.current, M.resumeAt(tw.plan, M.readWorkspaceState(reloaded), 't-conc'), M.readWorkspaceState(reloaded).done.has('t-conc')], ['c2', 'c2', false]);
}
{
  /* Heft: falsche Eingabe bleibt sichtbar, weiter geht der Schlüssel. */
  let pos = answer(fall.plan, undefined, 't-read', '~f-t', WRONG, '0,9 s', 10);
  const st = M.readWorkspaceState(pos);
  const nb = M.notebook(fall.plan, st).find((e) => e.finding.id === 'f-t');
  check('notebook: the wrong entry stays with its grade, the verified value is the key, t-g opens', [nb.state, nb.submitted.text, nb.submitted.grade, M.findingText(nb.verified.value), M.workspaceProgress(fall.plan, st).tasks.get('t-g').state],
    ['verified', '0,9 s', 'wrong', '0,64 s', 'available']);
  /* Abgeben: eigener Text + erledigt. */
  pos = answer(fall.plan, pos, 't-g', 'c2', RIGHT, '9,77', 11);
  const dv = M.runView(M.runItems(fall.plan.deliverable, 'steps'), M.itemLog(pos, '~deliverable'), { complete: 'answered' });
  check('deliverable: cannot hand in before its question / with an empty text', [M.canHandIn(dv, true, 'ok'), M.canHandIn({ ...dv, complete: true }, true, '  ')], [false, false]);
  pos = answer(fall.plan, pos, '~deliverable', 'c1', RIGHT, true, 12);
  check('answering the deliverable question does not hand it in', M.readWorkspaceState(pos).done.has('~deliverable'), false);
  pos = M.mergePosition(pos, M.handIn(fall.plan, pos, 'g is 9,77', 13));
  const st2 = M.readWorkspaceState(pos);
  check('hand in: own text kept, deliverable done, the whole workspace finished', [st2.texts.get('~deliverable').text, st2.done.has('~deliverable'), pos.done], ['g is 9,77', true, true]);
  check('assessment: t-read wrong, t-g independent, deliverable independent', [...M.assessment(fall.plan, st2).results.entries()], [['t-read', 'wrong'], ['t-g', 'independent'], ['~deliverable', 'independent']]);
  check('present mode records locally, learn with an account into the learner', [M.recordsTo('present', true), M.recordsTo('learn', false), M.recordsTo('learn', true)], ['local', 'local', 'learner']);
  check('next task skips locked ones (and ignores locks in present mode)', [M.nextTaskAfter(titr.plan, titr.plan, M.readWorkspaceState(undefined), 't-vol')?.id, M.nextTaskAfter(titr.plan, titr.plan, M.readWorkspaceState(undefined), 't-vol', true)?.id], ['t-class', 't-conc']);
}

/* == 8. Die Ansichten ============================================================================================================ */
{
  const ctxValue = (lib) => ({ lib, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
  const wrap = (lib, node) => draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(lib) }, node)));
  const state = M.readWorkspaceState(undefined);
  const progress = M.workspaceProgress(fall.plan, state);
  const list = wrap(D.lib, h(M.TaskList, { plan: fall.plan, whole: fall.plan, state, progress, keep: true, ignoreLocks: false, onOpen: () => undefined, onBrief: () => undefined }));
  check('task list: no error; t-g locked and visible (lock glyph) — its reasons and "do first" are in the task itself (below), not in the list', [okHtml(list), /data-wsp-task-state="locked"/.test(list), /data-wsp-glyph="locked"/.test(list), count(list, 'data-wsp-reason='), /data-wsp-brief-short/.test(list)], ['ok', true, true, 0, true]);
  const oldList = wrap(I.lib, h(M.TaskList, { plan: iss.plan, whole: iss.plan, state, progress: M.workspaceProgress(iss.plan, state), keep: false, ignoreLocks: false, onOpen: () => undefined }));
  check('old sheet list: story, shared data, legend, no lock', [okHtml(oldList), oldList.includes('Lecisz na stację.'), /data-worksheet-data="1"/.test(oldList), /ws-legend/.test(oldList), /data-locked/.test(oldList)], ['ok', true, true, true, false]);
  const ctx = (plan, pos, mode = 'learn') => ({
    whole: plan, shown: plan, mode, learner: null, position: pos, state: M.readWorkspaceState(pos), write: () => undefined, keep: false, ignoreLocks: mode === 'present', cards: [],
    openTask: () => undefined, openTab: () => undefined, toList: () => undefined
  });
  const locked = wrap(D.lib, h(M.TaskRun, { ctx: ctx(fall.plan, undefined), task: M.planOf(fall.plan, 't-g') }));
  check('a locked task: says what is missing, what first', [okHtml(locked), /data-wsp-locked/.test(locked), /data-wsp-do-first/.test(locked)], ['ok', true, true]);
  const presented = wrap(D.lib, h(M.TaskRun, { ctx: ctx(fall.plan, undefined, 'present'), task: M.planOf(fall.plan, 't-g') }));
  check('present mode: the same task is open, the question shown, not counted', [okHtml(presented), /data-wsp-locked/.test(presented), /data-wsp-question="c2"/.test(presented)], ['ok', false, true]);
  const pos = M.nextPosition(fall.plan, undefined, { finished: 't-read', now: 1, events: [M.submitEvent('f-t', 1, 'wrong', '0,9 s')] });
  const open = wrap(D.lib, h(M.TaskRun, { ctx: ctx(fall.plan, pos), task: M.planOf(fall.plan, 't-g') }));
  check('an open task: verified input (key 0,64 s, not 0,9), its resource, methods, hint, current question', [okHtml(open), /data-wsp-input-ready/.test(open), open.includes('0,64 s'), open.includes('0,9 s'), /data-wsp-uses="1"/.test(open), /data-wsp-method-link="m-kin"/.test(open), /data-worksheet-hint/.test(open), /data-wsp-question="c2"/.test(open)],
    ['ok', true, true, false, true, true, true, true]);
  const done = wrap(I.lib, h(M.TaskRun, { ctx: ctx(iss.plan, answer(iss.plan, undefined, 't1', 'final', RIGHT, '408000', 5)), task: M.planOf(iss.plan, 't1') }));
  check('a done old task opens on its summary (verdict, values, again)', [okHtml(done), /data-worksheet-summary="right"/.test(done), /data-wsp-again/.test(done)], ['ok', true, true]);
  const res = wrap(D.lib, h(M.ResourcesTab, { plan: fall.plan, state, avail: M.resourceAvailability(fall.ws, state.done), onOpenTask: () => undefined }));
  check('resources: set-up open, table locked with reasons', [okHtml(res), /data-wsp-resources-locked="1"/.test(res), /data-wsp-resource="r-data" data-wsp-locked/.test(res)], ['ok', true, true]);
  const nb = wrap(D.lib, h(M.Notebook, { plan: fall.plan, state: M.readWorkspaceState(pos), onOpenTask: () => undefined }));
  check('notebook: submitted and verified side by side, the difference said', [okHtml(nb), /data-wsp-finding-state="verified"/.test(nb), /data-wsp-differs/.test(nb)], ['ok', true, true]);
  const before = answer(fall.plan, answer(fall.plan, pos, 't-g', 'c2', RIGHT, '9,77', 2), '~deliverable', 'c1', RIGHT, true, 3);
  const fin = M.mergePosition(before, M.handIn(fall.plan, before, 'Report', 4));
  const del = wrap(D.lib, h(M.DeliverableView, { ctx: ctx(fall.plan, fin) }));
  check('result: assessment, assembled findings, handed in, the model shown', [okHtml(del), /data-wsp-assessment="3"/.test(del), /data-wsp-assembled-finding="f-g"/.test(del), /data-wsp-handed/.test(del), /data-wsp-model/.test(del)], ['ok', true, true, true, true]);
  const lockedDel = wrap(D.lib, h(M.DeliverableView, { ctx: ctx(fall.plan, undefined) }));
  check('result locked before its findings', [okHtml(lockedDel), /data-wsp-deliverable="locked"/.test(lockedDel)], ['ok', true]);
  const brief = wrap(D.lib, h(M.BriefView, { ws: fall.ws }));
  check('brief: role, objective, context, constraints, success', [okHtml(brief), /data-wsp-role/.test(brief), /data-wsp-constraints="1"/.test(brief), /data-wsp-success="1"/.test(brief)], ['ok', true, true, true]);
  const meth = wrap(D.lib, h(M.MethodsTab, { plan: fall.plan, cards: [], learner: null, onOpenTask: () => undefined }));
  check('methods: tower named, used by both tasks', [okHtml(meth), meth.includes('Kinematics'), count(meth, 'wk-link-btn')], ['ok', true, 2]);
  const shell = wrap(D.lib, h(M.WorksheetRun, { worksheet: M.readWorksheet(fall.id, D.lib.docs('worksheet').find((d) => d.id === fall.id).data), mode: 'learn', learner: null }));
  check('WorksheetRun (unchanged props) renders the shell (loading until the cards are counted)', okHtml(shell), 'ok');
  check('workspaceOf: a plain worksheet becomes the stored workspace', M.workspaceOf(D.lib, M.readWorksheet(fall.id, {})).extended, true);
}

/* == 9. Klappen, ein Knopf, Zeichen, die Leiste (2026-12-13 U) ===================================================================== */
{
  const ctxValue = (lib) => ({ lib, name: 'Podgląd', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
  const wrapIn = (lib, store, node, framed = true) => draw(h(M.InFullFrame.Provider, { value: framed }, h(M.CogitaContext.Provider, { value: ctxValue(lib) }, h(M.OpenStoreContext.Provider, { value: store }, node))));
  /* Ein Raum mit zwei Phasen: t-read (core) und t-g (application). */
  const raw = clone(DOMAINS);
  const sheet = raw.worksheets.find((w) => `@${w.ref}` === F || w.ref === F || w.ref === F.slice(1)) ?? raw.worksheets[0];
  const [read, g] = sheet.phases[0].tasks;
  sheet.phases = [{ ...sheet.phases[0], tasks: [read] }, { id: 'p2', name: 'Druga faza', purpose: 'application', tasks: [g] }];
  const R = await load(raw);
  const two = R.sheets.find((s) => s.ws.phases.length === 2);
  const flows = new Map();
  const memStore = () => M.positionStore(two.id, (flow) => flows.get(flow), (pos) => flows.set(pos.flow, M.mergePosition(flows.get(pos.flow), pos)), () => 1000 + flows.size);
  const state0 = M.readWorkspaceState(undefined);
  /* 2026-12-13 (L2) — ein neuer Raum mit Abhängigkeiten zeigt zuerst die Karte (app-workspace-lab-check.mjs); hier gilt die Liste (Gruppe "view" = list). */
  const asList = (store) => ({ get: (g) => (g === 'view' ? { key: 'list', task: null, at: 0 } : store.get(g)), put: (g, k, t) => store.put(g, k, t) });
  const list = (store, state = state0, last = null) => wrapIn(R.lib, asList(store), h(M.TaskList, { plan: two.plan, whole: two.plan, state, progress: M.workspaceProgress(two.plan, state), keep: true, ignoreLocks: false, onOpen: () => undefined, onBrief: () => undefined, last }));
  const openFolds = (html) => [...html.matchAll(/<details[^>]*?open=""[^>]*?data-wsp-fold="([^"]+)"/g)].map((m) => m[1]);
  const first = list(memStore());
  check('first visit: only the FIRST phase is open (the one of the next task); the brief is folded to role + one line', [okHtml(first), openFolds(first), count(first, 'data-wsp-fold="phase:'), /data-wsp-fold="brief"/.test(first)], ['ok', ['phase:p1'], 2, true]);
  check('one primary button (start), the colour legend behind ⓘ, rows: number + title + ONE glyph; detail only as tooltip', [
    count(first, 'class="wk-btn ws-wide"') + count(first, 'class="wk-btn wk-btn-line ws-wide"'), /<details class="wsp-info" data-wsp-legend="">/.test(first), count(first, 'data-wsp-glyph='), count(first, 'class="ws-task-state"'), count(first, 'data-wsp-reason='), count(first, 'data-wsp-lock-note')
  ], [1, true, 2, 0, 0, 0]);
  check('a locked task stays visible with the lock glyph; „what is missing” is in the task itself (TaskRun), the row says so as tooltip', [
    /data-wsp-glyph="locked"/.test(first), /data-wsp-task-state="locked"/.test(first), first.includes('title="Zamknięte — otwórz, by zobaczyć, co najpierw"')
  ], [true, true, true]);
  /* Der Lernende klappt die zweite Phase auf — beim nächsten Besuch ist SIE offen (und nur sie). */
  const store = memStore();
  store.put('zadania', 'phase:p2');
  const again = list(store);
  check('later visit: the LAST opened phase is open instead of the first', openFolds(again), ['phase:p2']);
  check('the open part lives in its own small position per group (never in worksheet:<id>)', [[...flows.keys()], flows.get(M.OPEN_POSITION(two.id, 'zadania')).step], [[`wsopen:${two.id}:zadania`], 'phase:p2']);
  store.put(undefined, 'zadania', 't-g');
  check('the last task is marked in the list', /data-wsp-last="true"/.test(list(store, state0, 't-g')), true);
  check('a remembered part that no longer exists falls back to the first rule', M.initialOpen(['phase:p1', 'phase:p2'], 'phase:gone', 'phase:p2'), 'phase:p2');
  /* Zwei Geräte: je Gruppe gilt die jüngere Stelle; verschiedene Gruppen bleiben beide. */
  const a = M.openPosition(two.id, 'zadania', 'phase:p1', 10);
  const b = M.openPosition(two.id, 'zadania', 'phase:p2', 20);
  check('two devices merged by key: the newer opening wins, either order', [M.readOpen(M.mergePosition(a, b)).key, M.readOpen(M.mergePosition(b, a)).key], ['phase:p2', 'phase:p2']);
  const devA = new Map([[a.flow, a], [M.OPEN_POSITION(two.id, 'materialy'), M.openPosition(two.id, 'materialy', 'res:r-data', 15)]]);
  const devB = new Map([[b.flow, b]]);
  const merged = new Map(devA);
  for (const [k, v] of devB) merged.set(k, M.mergePosition(merged.get(k), v));
  check('…and another group of the other device is kept (per-key, never a whole set)', [M.readOpen(merged.get(a.flow)).key, M.readOpen(merged.get(M.OPEN_POSITION(two.id, 'materialy'))).key], ['phase:p2', 'res:r-data']);
  const before = flows.size;
  store.put('zadania', 'phase:p2');
  check('putting the same open part again writes nothing (positions do not grow)', flows.size === before && flows.get(M.OPEN_POSITION(two.id, 'zadania')).at < 2000, true);
  /* Die anderen Reiter: je eine Klappe, das erste Mal die erste. */
  const st = M.readWorkspaceState(undefined);
  const res = wrapIn(D.lib, M.positionStore('x', () => undefined, () => undefined), h(M.ResourcesTab, { plan: fall.plan, state: st, avail: M.resourceAvailability(fall.ws, st.done), onOpenTask: () => undefined }));
  check('resources: every resource a fold, only the first open one is open; a locked one shows a lock glyph in its head', [okHtml(res), openFolds(res).length, count(res, 'data-wsp-fold="res:'), /data-wsp-glyph="locked"/.test(res)], ['ok', 1, fall.ws.resources.length, true]);
  const brief = wrapIn(D.lib, null, h(M.BriefView, { ws: fall.ws }));
  check('brief tab: the role stands, the parts are folds — the first open', [/data-wsp-role/.test(brief), openFolds(brief)], [true, ['objective']]);
  const meth = wrapIn(D.lib, null, h(M.MethodsTab, { plan: fall.plan, cards: [], learner: null, onOpenTask: () => undefined }));
  check('methods: one fold per method, the first open', [count(meth, 'data-wsp-fold="method:'), openFolds(meth).length], [fall.ws.methods.length, 1]);
  /* Der Rückweg „‹ Wróć na stronę" nur, wo kein Fenster schon eines hat. */
  const sheetDoc = M.readWorksheet(fall.id, D.lib.docs('worksheet').find((d) => d.id === fall.id).data);
  const inStage = wrapIn(D.lib, null, h(M.WorkspaceShell, { worksheet: sheetDoc, mode: 'learn', learner: null, onClose: () => undefined, backLabel: 'Wróć na stronę' }), true);
  const ownRoute = wrapIn(D.lib, null, h(M.WorkspaceShell, { worksheet: sheetDoc, mode: 'learn', learner: null, onClose: () => undefined, backLabel: 'Arkusze' }), false);
  check('the workspace back link is hidden inside a stage/frame, kept on its own route', [count(inStage, 'data-wsp-back'), count(ownRoute, 'data-wsp-back')], [0, 1]);
  check('tab icons come from the app’s set: brief=clipboard, tasks=list, resources=paperclip, methods=bulb, notebook=pencil, result=trophy',
    M.WS_TABS.map((x) => M.TAB_ICON[x]), ['form', 'list', 'clip', 'bulb', 'compose', 'trophy']);
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(join(process.cwd(), 'src/app/cogita/worksheet/run/workspace.css'), 'utf8');
  const tabsRule = css.match(/\n\.wsp-tabs \{([^}]*)\}/)?.[1] ?? '';
  check('CSS: the tab bar is docked — sticky at the very bottom (0), full width, opaque, with the safe area; no floating offset or rounded island',
    [/position: sticky; bottom: 0;/.test(tabsRule), /safe-area-inset-bottom/.test(tabsRule), /background: var\(--wk-surface\)/.test(tabsRule), /border-radius/.test(tabsRule), /[^-]bottom: var\(--wk-space/.test(css)], [true, true, true, false, false]);
  check('CSS: in a full window the workspace is a column — the content scrolls, the bar is its own row below (cannot cover anything)', [
    /:is\(\.cg-stage-body\.is-worksheet, \.wk-fullframe-body\) \.wsp-shell \{ display: grid; grid-template-rows: minmax\(0, 1fr\) auto;/.test(css),
    /\.wsp-shell > \.wsp-scroll \{\s*overflow-y: auto;/.test(css), /\.wsp-shell > \.wsp-tabs \{ position: static;/.test(css), /\.wsp-body \{[^}]*padding-bottom: var\(--wk-space-4\)/.test(css)
  ], [true, true, true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
