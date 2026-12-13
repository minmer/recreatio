/**
 * 2026-12-13 — COGITA-ARBEITSRÄUME, P2 (der Editor, documentation/cogita-workspaces/DESIGN.md §8): was der Editor rechnet, ohne Browser.
 *   1. alte Arkusze (LAYERS_EXAMPLE, fixtures/layers-sample.json, Misja ISS) — geöffnet und ohne Änderung gespeichert ergibt genau
 *      `worksheetJson`; eine alte Änderung (Titel) bleibt ein alter Arkusz;
 *   2. neue Kennungen: nie doppelt, nie `~`, nie `|`; `idVerdict`;
 *   3. Umbenennen: jede Stelle folgt (needs mit und ohne Vorsilbe, uses, methods, task, finding, findings, {{finding:…}}, Beleg),
 *      hin und zurück ergibt dasselbe JSON; die Prüfung bleibt sauber;
 *   4. Löschen: jeder Verweis fällt weg (Material-Stücke, needs, findings), die Befunde einer gelöschten Aufgabe bleiben ohne Aufgabe;
 *   5. Inhalt: neue Schlüssel, ↑/↓, Speichern und Lesen behält die Reihe;
 *   6. Graph: Stufen nach der Reihenfolge, Kanten nach Art, Kreise in der letzten Stufe, Sperrgründe; Probleme je Stelle;
 *   7. neue Frage zu einem Befund: die passende Form, scope/owner/group; Tabelle als Text.
 *
 *   node scripts/app-workspace-editor-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-editor-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readWorksheet, worksheetJson } from '${app}cogita/layers/layers';
export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/worksheet/editor/editModel';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaContext } from '${app}cogita/ui';
export { WorksheetEditor } from '${app}cogita/worksheet/WorksheetEditor';
export { GraphView } from '${app}cogita/worksheet/editor/GraphView';
export { TaskFields } from '${app}cogita/worksheet/editor/TaskFields';
export { ResourcesFields, MethodsFields, GeneralFields } from '${app}cogita/worksheet/editor/Sections';
export { FindingsFields, DeliverableFields } from '${app}cogita/worksheet/editor/FindingsFields';
export { EditCtx } from '${app}cogita/worksheet/editor/pickers';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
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
const codes = (list) => list.map((p) => `${p.code}@${p.at}:${p.ids.join(',')}`).sort();
const S = (x) => JSON.stringify(x);

/* == 1. Alte Arkusze: geöffnet und gespeichert wie bisher ============================================================================ */
const ISS = {
  name: 'Misja ISS', subject: 'fizyka', story: 'Lecisz na stację.', data: [{ symbol: 'g', name: 'przyspieszenie ziemskie', value: 9.81, unit: 'm/s²' }],
  phases: [
    { id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'Wysokość', final: '@iss/p1-h', space: 2 }, { id: 't1b', title: 'Bez pytań', text: 'Tylko tekst.' }] },
    { id: 'p3', name: 'Start', purpose: 'core', tasks: [{ id: 't3', title: 'Przyspieszenie', formula: '@iss/p3-formula', steps: [{ label: 'siła wypadkowa', question: '@iss/p3-net' }], final: '@iss/p3-a', hints: ['F − Q'], solution: 'a ≈ 4,03' }] },
    { id: 'p4', name: 'Orbita', purpose: 'application', tasks: [{ id: 't4', title: 'Prędkość', final: '@iss/p4-v', selfCheck: true }] }
  ]
};
const sample = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const olds = [
  ...(M.LAYERS_EXAMPLE.worksheets ?? []).map((d, i) => [`LAYERS_EXAMPLE #${i + 1}`, d]),
  ...(sample.worksheets ?? []).map((d, i) => [`layers-sample #${i + 1}`, d]),
  ['Misja ISS', ISS]
];
check('old sources: at least three worksheets', olds.length >= 3, true);
for (const [name, raw] of olds) {
  const data = clone(raw);
  const old = M.worksheetJson(M.readWorksheet('x', data));
  const draft = M.readWorkspace('x', data);
  check(`${name}: opened and saved without edits = worksheetJson exactly`, S(M.saveData(draft)), S(old));
  check(`${name}: the editor's draft has no problem of the graph rules`, codes(M.validateWorkspace(M.forChecks(draft))), []);
  /* Eine Änderung an einem alten Feld: noch immer ein alter Arkusz, keine neuen Schlüssel. */
  const first = M.tasksOf(draft)[0];
  const edited = M.patchTask(draft, first.id, { title: `${first.title} (2)` });
  const saved = M.saveData(edited);
  const keys = ['brief', 'resources', 'methods', 'findings', 'deliverable'].filter((k) => k in saved);
  const taskKeys = saved.phases.flatMap((p) => p.tasks.flatMap((k) => Object.keys(k).filter((x) => ['needs', 'uses', 'methods', 'content', 'complete', 'weight'].includes(x))));
  check(`${name}: an old field edited — saved as an old worksheet (no new key), the edit kept`, [keys, taskKeys, saved.phases[0].tasks[0].title], [[], [], `${first.title} (2)`]);
  check(`${name}: same as worksheetJson of the edited worksheet`, S(saved), S(M.worksheetJson(M.readWorksheet('x', { ...old, phases: old.phases.map((p, i) => (i === 0 ? { ...p, tasks: p.tasks.map((k, j) => (j === 0 ? { ...k, title: `${first.title} (2)` } : k)) } : p)) }))));
  check(`${name}: graph without edges — one level, every task open`, (() => { const g = M.graphLayout(draft); return [g.levels <= 1, g.edges.length, g.nodes.every((n) => n.reasons.length === 0)]; })(), [true, 0, true]);
}
{
  /* Ein neuer Raum aus dem Editor: eine Phase, eine Aufgabe, gespeichert ohne neue Schlüssel. */
  const fresh = M.emptyWorkspace('New', 'Phase 1');
  const saved = M.saveData(fresh, 'n1');
  check('a new empty workspace is saved as a plain worksheet', [Object.keys(saved).sort(), saved.phases[0].tasks[0].id], [['data', 'name', 'phases'], 'p1t1']);
}

/* == 2.–5. Ein Raum zum Ändern =========================================================================================================== */
const DOC = {
  name: 'Titration', subject: 'chemistry',
  brief: { role: 'Analyst', objective: 'Find c.', context: 'Use {{finding:f-v}} from the burette.' },
  resources: [
    { id: 'r-proc', name: 'Procedure', kind: 'document', text: 'Steps.' },
    { id: 'r-table', name: 'Readings', kind: 'dataset', table: { columns: ['V', 'pH'], rows: [[0, 1.2], [12.5, 7]] }, needs: ['t-vol'] },
    { id: 'r-src', name: 'Book', kind: 'passage', passage: { work: '@lib/book', locator: 's. 3' } }
  ],
  methods: [{ id: 'm-titr', name: 'Titration', text: 'Add base until neutral; V = {{finding:f-v}}.', towers: ['@t/acids'], groups: ['ph'] }],
  findings: [
    { id: 'f-v', name: 'Volume', type: 'number', unit: 'mL', task: 't-vol', question: '@q/v' },
    { id: 'f-c', name: 'Concentration', type: 'number', unit: 'mol/L', task: 't-conc', question: '@q/c' },
    { id: 'f-src', name: 'Source', type: 'evidence', task: 't-conc', value: { text: 'p. 3', resource: 'r-src' } }
  ],
  phases: [{ id: 'p1', name: 'Lab', purpose: 'core', tasks: [
    { id: 't-vol', title: 'Read the burette', uses: ['r-proc'], methods: ['m-titr'], links: { groups: ['ph'] } },
    { id: 't-conc', title: 'Concentration', text: 'V = {{finding:f-v}}', needs: ['finding:f-v', 'task:t-vol'], uses: ['r-table', 'r-src'], methods: ['m-titr'],
      hints: ['Use {{ finding:f-v }}.'],
      content: [{ id: 'c1', text: 'With V = {{finding:f-v}} …' }, { id: 'c2', question: '@q/c', finding: 'f-c' }, { id: 'c3', resource: 'r-table' }, { id: 'c4', text: 'Good.', role: 'feedback', when: 'right' }] },
    { id: 't-check', title: 'Check', needs: ['f-c', 'f-v', 'f-src'], content: [{ text: 'Compare.' }] }
  ] }],
  deliverable: { title: 'Report', findings: ['f-c', 'f-v'], content: [{ id: 'd1', resource: 'r-table' }], write: true, model: 'c = {{finding:f-c}}' }
};
const ws = M.readWorkspace('w1', clone(DOC));
check('the sample workspace has no problem', codes(M.validateWorkspace(ws)), []);

/* -- 2. Kennungen -- */
{
  const ids = new Set(M.idsOf(ws));
  const fresh = [M.freshId(ws, 'task', 'p1'), M.freshId(ws, 'finding'), M.freshId(ws, 'resource'), M.freshId(ws, 'method')];
  check('fresh ids never collide, never start with ~, never contain |', fresh.every((x) => !ids.has(x) && !x.startsWith('~') && !x.includes('|')), true);
  check('fresh ids by kind', fresh, ['p1t4', 'f4', 'r4', 'm2']);
  const crowded = M.readWorkspace('w', { ...clone(DOC), findings: [...clone(DOC).findings, { id: 'f4', name: 'x', task: 't-vol', value: 1 }, { id: 'r4', name: 'y', task: 't-vol', value: 2 }] });
  check('fresh ids skip ids taken by any kind', [M.freshId(crowded, 'finding'), M.freshId(crowded, 'resource')], ['f6', 'r5']);
  check('idVerdict', ['t-vol', 'f-v', ' ', '~x', 'a|b', 'a b', 'p1', 'f-new'].map((to) => M.idVerdict(ws, 't-vol', to)), ['same', 'taken', 'empty', 'reserved', 'reserved', 'reserved', 'taken', 'ok']);
  check('cleanId strips ~, | and spaces', M.cleanId(' ~~a b|c '), 'a-bc');
}

/* -- 3. Umbenennen -- */
{
  const t = M.renameId(ws, 'task', 't-vol', 't-burette');
  const j = M.saveData(t);
  const tasks = j.phases[0].tasks;
  check('rename task: the task, needs with prefix, resource needs, finding task',
    [tasks[0].id, tasks[1].needs, j.resources[1].needs, j.findings[0].task], ['t-burette', ['finding:f-v', 'task:t-burette'], ['t-burette'], 't-burette']);
  check('rename task and back: identical JSON', S(M.saveData(M.renameId(t, 'task', 't-burette', 't-vol'))), S(M.saveData(ws)));
  check('rename task: still no problem', codes(M.validateWorkspace(t)), []);

  const f = M.renameId(ws, 'finding', 'f-v', 'f-volume');
  const fj = M.saveData(f);
  check('rename finding: id, needs (with prefix and plain), deliverable findings, markup everywhere',
    [fj.findings[0].id, fj.phases[0].tasks[1].needs, fj.phases[0].tasks[2].needs, fj.deliverable.findings, fj.brief.context, fj.methods[0].text, fj.phases[0].tasks[1].text, fj.phases[0].tasks[1].content[0].text, fj.phases[0].tasks[1].hints[0]],
    ['f-volume', ['finding:f-volume', 'task:t-vol'], ['f-c', 'f-volume', 'f-src'], ['f-c', 'f-volume'], 'Use {{finding:f-volume}} from the burette.', 'Add base until neutral; V = {{finding:f-volume}}.', 'V = {{finding:f-volume}}', 'With V = {{finding:f-volume}} …', 'Use {{finding:f-volume}}.']);
  check('rename finding: a content item naming it follows', S(M.saveData(M.renameId(ws, 'finding', 'f-c', 'f-conc')).phases[0].tasks[1].content[1]), S({ id: 'c2', question: '@q/c', finding: 'f-conc' }));
  check('rename finding: still no problem', codes(M.validateWorkspace(f)), []);
  check('rename finding and back: identical JSON except normalised markup spacing',
    S(M.saveData(M.renameId(f, 'finding', 'f-volume', 'f-v'))), S(M.saveData(ws)).replace('{{ finding:f-v }}', '{{finding:f-v}}'));

  const r = M.renameId(ws, 'resource', 'r-table', 'r-data');
  const rj = M.saveData(r);
  check('rename resource: uses, content items (task and deliverable)', [rj.resources[1].id, rj.phases[0].tasks[1].uses, rj.phases[0].tasks[1].content[2], rj.deliverable.content[0]],
    ['r-data', ['r-data', 'r-src'], { id: 'c3', resource: 'r-data' }, { id: 'd1', resource: 'r-data' }]);
  check('rename resource: evidence value follows', M.saveData(M.renameId(ws, 'resource', 'r-src', 'r-book')).findings[2].value, { text: 'p. 3', resource: 'r-book' });
  check('rename resource and back: identical', S(M.saveData(M.renameId(r, 'resource', 'r-data', 'r-table'))), S(M.saveData(ws)));

  const m = M.renameId(ws, 'method', 'm-titr', 'm-acid');
  check('rename method: tasks follow', M.saveData(m).phases[0].tasks.map((k) => k.methods ?? []), [['m-acid'], ['m-acid'], []]);
  check('rename of an unknown id or to the same id: unchanged', [M.renameId(ws, 'task', 'nope', 'x') === ws, M.renameId(ws, 'task', 't-vol', 't-vol') === ws], [true, true]);
}

/* -- 4. Löschen -- */
{
  const t = M.removeId(ws, 'task', 't-vol');
  const tj = M.saveData(t);
  check('remove task: gone, needs naming it removed (task:), resource needs removed, its finding keeps no task',
    [tj.phases[0].tasks.map((k) => k.id), tj.phases[0].tasks[0].needs, tj.resources[1].needs ?? [], tj.findings[0].task], [['t-conc', 't-check'], ['finding:f-v'], [], '']);
  check('remove task: the check names the orphaned finding (and its needs)', codes(M.validateWorkspace(t)).filter((c) => c.startsWith('workspace.findingNoTask')), ['workspace.findingNoTask@f-v:']);

  const f = M.removeId(ws, 'finding', 'f-c');
  const fj = M.saveData(f);
  check('remove finding: gone from findings, needs, deliverable; content item keeps the question without finding',
    [fj.findings.map((x) => x.id), fj.phases[0].tasks[2].needs, fj.deliverable.findings, fj.phases[0].tasks[1].content[1]], [['f-v', 'f-src'], ['f-v', 'f-src'], ['f-v'], { id: 'c2', question: '@q/c' }]);
  check('remove finding: no unknown reference left', codes(M.validateWorkspace(f)).filter((c) => /unknown/.test(c)), []);

  const r = M.removeId(ws, 'resource', 'r-table');
  const rj = M.saveData(r);
  check('remove resource: uses and items showing it removed (task and deliverable)', [rj.phases[0].tasks[1].uses, rj.phases[0].tasks[1].content.map((c) => c.id), rj.deliverable.content ?? []], [['r-src'], ['c1', 'c2', 'c4'], []]);
  check('remove resource: evidence loses the resource', M.saveData(M.removeId(ws, 'resource', 'r-src')).findings[2].value, 'p. 3');
  check('remove resource: no problem', codes(M.validateWorkspace(r)), []);
  const m = M.removeId(ws, 'method', 'm-titr');
  check('remove method: tasks forget it, no problem', [M.saveData(m).methods, M.saveData(m).phases[0].tasks.map((k) => k.methods ?? []), codes(M.validateWorkspace(m))], [undefined, [[], [], []], []]);
}

/* -- 5. Inhalt -- */
{
  const task = M.tasksOf(ws)[1];
  const item = M.newItem('text', task.content);
  check('new content key never collides', [item.key, M.newItemKey([{ kind: 'text', key: 'c2', text: 'a', role: 'explain' }, { kind: 'text', key: 'c3', text: 'b', role: 'explain' }])], ['c5', 'c4']);
  const moved = M.moveItem(task.content, 3, -1);
  const w2 = M.patchTask(ws, task.id, { content: moved });
  check('move ↑: order kept through save and read', M.readWorkspace('w1', M.saveData(w2)).phases[0].tasks[1].content.map((c) => c.key), ['c1', 'c2', 'c4', 'c3']);
  check('move out of range: unchanged', M.moveItem(task.content, 0, -1).map((c) => c.key), ['c1', 'c2', 'c3', 'c4']);
  const added = M.patchTask(ws, task.id, { content: [...task.content, M.newItem('question', task.content, '@q/new')] });
  check('a new question item is saved with its key', M.saveData(added).phases[0].tasks[1].content[4], { id: 'c5', question: '@q/new' });
  check('a new question item without a card: workspace.questionMissing (live check with cards)', codes(M.planProblems(M.planWorkspace(M.forChecks(added), (ref) => (ref === '@q/new' ? undefined : { answer: { form: 'number', values: [1], unit: '' } })))), ['workspace.questionMissing@t-conc:@q/new']);
  const empty = M.patchTask(ws, 't-check', { content: [] });
  check('an extended workspace: an emptied task is taskEmpty (forChecks keeps extended)', codes(M.planProblems(M.planWorkspace(M.forChecks(empty), () => ({ answer: { form: 'number', values: [1], unit: '' } })))), ['workspace.taskEmpty@t-check:']);
}

/* == 6. Graph ========================================================================================================================== */
{
  const g = M.graphLayout(ws);
  const at = Object.fromEntries(g.nodes.map((n) => [n.id, [n.level, n.row]]));
  check('levels: t-vol 0, t-conc 1, t-check 2, deliverable 2 (rows in document order)', at, { 't-vol': [0, 0], 't-conc': [1, 0], 't-check': [2, 0], '~deliverable': [2, 1] });
  check('edges by kind (finding via f-v, task, resource via r-table)', g.edges.map((e) => `${e.from}>${e.to}:${e.kind}${e.via ? `/${e.via}` : ''}`).sort(),
    ['t-conc>t-check:finding/f-c', 't-conc>t-check:finding/f-src', 't-conc>~deliverable:finding/f-c', 't-vol>t-check:finding/f-v', 't-vol>t-conc:finding/f-v', 't-vol>t-conc:resource/r-table', 't-vol>t-conc:task', 't-vol>~deliverable:finding/f-v'].sort());
  check('lock reasons with nothing done', g.nodes.find((n) => n.id === 't-conc').reasons.map((r) => `${r.kind}:${r.id}`), ['finding:f-v', 'task:t-vol', 'resource:r-table']);
  check('levels and rows', [g.levels, g.rows], [3, 2]);
  const cyc = M.patchTask(ws, 't-vol', { needs: ['t-check'] });
  const gc = M.graphLayout(cyc);
  check('a cycle: its nodes in the last level, marked; the check names it', [gc.nodes.filter((n) => n.cyclic).map((n) => n.id), Math.max(...gc.nodes.map((n) => n.level)) === gc.levels - 1, codes(M.validateWorkspace(cyc)).filter((c) => c.startsWith('workspace.cycle')).length],
    [['t-vol', 't-conc', 't-check', '~deliverable'], true, 1]);
  const probs = M.validateWorkspace(M.patchTask(ws, 't-check', { needs: ['f-zzz'], methods: ['m-none'] }));
  check('problems at a place; worst level; sorted must first', [M.problemsAt(probs, 't-check').map((p) => p.code).sort(), M.worstLevel(M.problemsAt(probs, 't-check')), M.sortedProblems([{ level: 'info' }, { level: 'must' }, { level: 'should' }]).map((p) => p.level)],
    [['workspace.unknownMethod', 'workspace.unknownNeed'], 'must', ['must', 'should', 'info']]);
  check('problems naming ids (duplicate) reach each place', M.problemsAt([{ code: 'workspace.duplicateId', level: 'must', at: '', ids: ['a', 'b'] }], 'b').length, 1);
}

/* == 7. Neue Frage, Tabelle ============================================================================================================ */
{
  check('new question for a number finding', M.questionDataFor(ws, 'w1', { type: 'number', unit: 'mL', task: 't-vol', name: 'Volume' }, 'Volume?'),
    { form: 'number', prompt: 'Volume?', scope: 'worksheet', owner: 'w1', group: 'ph', answers: [], unit: 'mL', tolerance: 0.02, relative: true });
  check('new question for a choice finding (group from a method)', M.questionDataFor(ws, 'w1', { type: 'choice', task: 't-conc', name: 'Kind' }, 'Kind?'),
    { form: 'one', prompt: 'Kind?', scope: 'worksheet', owner: 'w1', group: 'ph', options: [], correct: [] });
  check('new question for evidence: lines on the task\'s passage', M.questionDataFor(ws, 'w1', { type: 'evidence', task: 't-conc', name: 'Src' }, 'Mark.'),
    { form: 'lines', prompt: 'Mark.', scope: 'worksheet', owner: 'w1', group: 'ph', passage: { work: '@lib/book', locator: 's. 3' }, lines: '' });
  check('new question for a conclusion: an open text question, no group without one', M.questionDataFor(ws, 'w1', { type: 'conclusion', task: 't-check', name: 'Th' }, 'Why?'),
    { form: 'text', prompt: 'Why?', scope: 'worksheet', owner: 'w1', answers: [] });
  check('table from text', M.tableFrom('V [mL], pH', '0; 1,2\n12.5; 7\nend; x'), { columns: ['V [mL]', 'pH'], rows: [[0, 1.2], [12.5, 7], ['end', 'x']] });
  check('table rows to text and back', M.tableFrom('a', M.tableRowsText([[1, 'x'], [2.5, 'y']])).rows, [[1, 'x'], [2.5, 'y']]);
}

/* == 8. Gezeichnet (ohne Browser) ====================================================================================================== */
{
  const num = (ref, owner, unit, answer) => ({ ref, kind: 'question', data: { form: 'number', prompt: ref, answers: [answer], unit, scope: 'worksheet', owner, group: 'ph' } });
  const fixture = {
    format: 'recreatio.cogita.course',
    kinds: [{ ref: '@t/k', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }],
    entities: [
      { ref: '@t/acids', kind: '@t/k', data: { name: 'Acids' } },
      { ref: '@q/base', kind: 'question', data: { form: 'number', prompt: 'base', answers: ['1'], unit: '', group: 'ph' } },
      num('@q/v', '@w/titr', 'mL', '12,5'), num('@q/c', '@w/titr', 'mol/L', '0,1'),
      ...['@iss/p1-h', '@iss/p3-net', '@iss/p3-a', '@iss/p3-formula', '@iss/p4-v'].map((r) => num(r, '@w/iss', '', '1'))
    ],
    worksheets: [{ ref: '@w/titr', ...clone(DOC) }, { ref: '@w/iss', ...clone(ISS) }]
  };
  const made = await M.memoryBase(fixture);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const docOf = (ref) => lib.docs('worksheet').find((d) => d.data._ref === ref);
  const ctxValue = { lib, name: 'Preview', writes: true, keyOf: async () => undefined, keyIn: async () => undefined, who: null, me: null, href: () => '#' };
  const draw = (el, edit = true) => {
    const was = console.error;
    console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
    const editValue = { look: () => undefined, listId: 'l', groups: ['ph'], owner: 'w1', busy: false, makeQuestion: async () => null };
    try { return M.renderToStaticMarkup(M.createElement(M.CogitaContext.Provider, { value: ctxValue }, edit ? M.createElement(M.EditCtx.Provider, { value: editValue }, el) : el)); }
    catch (e) { return `RENDER ERROR ${e instanceof Error ? e.stack : String(e)}`; }
    finally { console.error = was; }
  };
  const fine = (html) => !html.startsWith('RENDER ERROR');
  const titr = docOf('w/titr');
  const iss = docOf('w/iss');
  const sheetOf = (d) => ({ ...M.readWorksheet(d.id, d.data), ref: d.data._ref });
  const shell = draw(M.createElement(M.WorksheetEditor, { worksheet: sheetOf(titr), onSaved: () => {}, onClose: () => {} }), false);
  check('the editor draws for a workspace (tabs incl. the preview — X7, the brief open first)', [fine(shell) || shell.slice(0, 300), (shell.match(/data-wse-tab="/g) ?? []).length, shell.includes('data-wse-section="general"')], [true, 8, true]);
  const old = draw(M.createElement(M.WorksheetEditor, { worksheet: sheetOf(iss), onSaved: () => {}, onClose: () => {} }), false);
  check('the editor draws for an old worksheet, no problem badge', [fine(old) || old.slice(0, 300), old.includes('data-wse-problems-total="0"')], [true, true]);
  const wsLoaded = M.readWorkspace(titr.id, titr.data);
  const probs = M.validateWorkspace(M.patchTask(wsLoaded, 't-check', { needs: ['f-zzz'] }));
  const graph = draw(M.createElement(M.GraphView, { ws: wsLoaded, problems: probs, onOpen: () => {} }));
  check('the graph draws every node and edge, a must problem in red, the list says what opens what', [fine(graph) || graph.slice(0, 300), (graph.match(/data-wse-node="/g) ?? []).length, (graph.match(/data-wse-edge="/g) ?? []).length, /data-wse-node="[^"]*"[^>]*>/.test(graph), graph.includes('Opens after:'), graph.includes('data-wse-problem="workspace.unknownNeed"')],
    [true, 4, M.graphLayout(wsLoaded).edges.length, true, true, true]);
  const task = M.tasksOf(wsLoaded)[1];
  const taskHtml = draw(M.createElement(M.TaskFields, { ws: wsLoaded, task, n: 2, i: 1, count: 3, focus: false, reasons: [{ kind: 'task', id: 't-vol' }], problems: [], onChange: () => {}, onRename: () => {}, onNewStep: () => {}, onRemove: () => {}, onMove: () => {} }));
  check('a task draws its needs, uses, methods and its content in order', [fine(taskHtml) || taskHtml.slice(0, 300), (taskHtml.match(/data-wse-item="/g) ?? []).map(() => 1).length, taskHtml.includes('data-wse-locked="t-conc"')], [true, 4, true]);
  const parts = [
    M.createElement(M.GeneralFields, { ws: wsLoaded, onChange: () => {} }),
    M.createElement(M.ResourcesFields, { ws: wsLoaded, problems: [], onChange: () => {}, onRename: () => {}, onRemove: () => {}, onAdd: () => {} }),
    M.createElement(M.MethodsFields, { ws: wsLoaded, problems: [], onChange: () => {}, onRename: () => {}, onRemove: () => {}, onAdd: () => {} }),
    M.createElement(M.FindingsFields, { ws: wsLoaded, problems: [], onChange: () => {}, onRename: () => {}, onRemove: () => {}, onAdd: () => {} }),
    M.createElement(M.DeliverableFields, { ws: wsLoaded, problems: [], onChange: () => {} }),
    M.createElement(M.DeliverableFields, { ws: { ...wsLoaded, deliverable: null }, problems: [], onChange: () => {} })
  ].map((el) => draw(el));
  check('brief, resources, methods, findings, deliverable (with and without) draw', parts.map((h) => fine(h) || h.slice(0, 300)), parts.map(() => true));
  check('resources, methods and findings draw one card each', [(parts[1].match(/data-wse-resource="/g) ?? []).length, (parts[2].match(/data-wse-method="/g) ?? []).length, (parts[3].match(/data-wse-finding="/g) ?? []).length], [3, 1, 3]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
