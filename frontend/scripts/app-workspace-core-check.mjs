/**
 * 2026-12-13 — COGITA-ARBEITSRÄUME, P0 (documentation/cogita-workspaces/DESIGN.md §2–§5): der Kern ohne Browser und ohne Dienst.
 *   1. alte Arkusze (das Format-Beispiel LAYERS_EXAMPLE, fixtures/layers-sample.json, Misja ISS) sind Arbeitsräume: gelesen und
 *      geschrieben wie bisher, dieselben Stufen, Nummern, Lösbarkeit, Stellen wie `planSheet`/`positionAfter`, keine Prüfungsbefunde;
 *   2. vier kleine Räume aus vier Fächern (Physik, Chemie, Geschichte, Literatur) — derselbe Code, kein Fach im Code: gelesen,
 *      geschrieben, über den Import der App gespeichert, ohne Befund der Prüfung;
 *   3. Regeln des Graphen: Kreise, unbekannte Verweise, doppelte und reservierte Kennungen werden abgelehnt;
 *   4. zu / offen / erledigt mit Gründen, was zuerst zu tun ist, Material, das erst später offen ist;
 *   5. EINGEREICHT ≠ GEPRÜFT: eine falsche Eingabe bleibt im Heft, weiter geht der Schlüssel; `verify: "own"`;
 *   6. Stand über Geräte (mergePosition), Wiederaufnahme, selbständig vs. mit Hilfe.
 *
 *   node scripts/app-workspace-core-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-core-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readWorksheet, worksheetJson } from '${app}cogita/layers/layers';
export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';
export { cardLookup, planSheet, positionAfter, sheetProgress } from '${app}cogita/worksheet/worksheetModel';
export { memoryBase } from '${app}cogita/memoryBase';
export { mergePosition } from '${app}cogita/learn';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/workspace/workspaceState';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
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

/**
 * Gebundene Fragen brauchen heute eine Gruppe mit einer Basisfassung (layer.boundNoGroup / boundNoBase, must — DECISIONS W9): jede
 * gebundene Frage ohne Gruppe bekommt ihre eigene, dazu eine Basisfrage derselben Gruppe.
 */
function grouped(doc) {
  const extra = [];
  for (const e of doc.entities ?? []) {
    if (e.kind !== 'question' || e.data.scope === undefined || e.data.group !== undefined) continue;
    e.data.group = `g${e.ref}`;
    extra.push({ ref: `${e.ref}-base`, kind: 'question', data: { ...e.data, scope: undefined, owner: undefined, group: e.data.group, prompt: `${e.data.prompt} (base)` } });
  }
  return { ...doc, entities: [...(doc.entities ?? []), ...extra] };
}

/** Eine Baza aus einem Kurs-JSON (der Import der App), dazu je Arkusz Raum, Plan und alter Plan. */
async function load(doc) {
  const made = await M.memoryBase(grouped(doc));
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const sheets = [];
  for (const d of lib.docs('worksheet')) {
    const bound = await lib.contextCards(d.id);
    const look = M.cardLookup(lib, bound, set.cards);
    const ws = M.readWorkspace(d.id, d.data);
    sheets.push({ id: d.id, ref: d.data._ref, data: d.data, ws, look, plan: M.planWorkspace(ws, look), old: M.planSheet(M.readWorksheet(d.id, d.data), look) });
  }
  return { lib, sheets, warnings: made.warnings };
}
const byRef = (loaded, ref) => loaded.sheets.find((s) => s.ref === ref.replace(/^@/, '') || `@${s.ref}` === ref);

/* == 1. Alte Arkusze sind Arbeitsräume ================================================================================================= */
const OLD = '@iss/ws';
const wq = (ref, prompt, data) => ({ ref, kind: 'question', data: { prompt, scope: 'worksheet', owner: OLD, ...data } });
const num = (answer, unit, more = {}) => ({ form: 'number', answers: [answer], unit, ...more });
const ISS = {
  format: 'recreatio.cogita.course',
  entities: [
    wq('@iss/p1-h', 'Wysokość orbity ISS w metrach', num('408000', 'm')),
    wq('@iss/p3-formula', 'Złóż wzór', { form: 'build', items: ['a', '=', 'F', '/', 'm'], extra: ['·'] }),
    wq('@iss/p3-net', 'Siła wypadkowa', num('2,21', 'MN', { tolerance: 0.03, relative: true })),
    wq('@iss/p3-a', 'Przyspieszenie', num('4,03', 'm/s²', { tolerance: 0.03, relative: true })),
    wq('@iss/p4-v', 'Prędkość ISS', num('7,67', 'km/s', { tolerance: 0.02, relative: true }))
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
const sample = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const olds = [];
for (const [name, doc] of [['LAYERS_EXAMPLE', M.LAYERS_EXAMPLE], ['layers-sample.json', sample], ['Misja ISS', ISS]]) {
  const loaded = await load(clone(doc));
  for (const s of loaded.sheets) {
    /* Eine Aufgabe, deren Frage es nicht gibt (der Import hätte sie abgelehnt) — nachträglich in die gespeicherten Daten. */
    if (name === 'Misja ISS') {
      s.data = clone(s.data);
      s.data.phases[2].tasks.push({ id: 't5', title: 'Zgubione', final: '@iss/nie-ma' });
      s.ws = M.readWorkspace(s.id, s.data);
      s.plan = M.planWorkspace(s.ws, s.look);
      s.old = M.planSheet(M.readWorksheet(s.id, s.data), s.look);
    }
    olds.push({ name: `${name} ${s.ref}`, ...s });
  }
}
check('three old sources, one worksheet each', olds.length, 3);
for (const s of olds) {
  const sheet = M.readWorksheet(s.id, s.data);
  check(`${s.name}: read as a workspace, the worksheet part is identical; no new key`, [JSON.stringify(M.worksheetJson(s.ws)) === JSON.stringify(M.worksheetJson(sheet)), s.ws.extended], [true, false]);
  check(`${s.name}: written back exactly as before (no new keys)`, JSON.stringify(M.workspaceJson(s.ws)), JSON.stringify(M.worksheetJson(sheet)));
  check(`${s.name}: round trip read(json(x)) = x`, JSON.stringify(M.readWorkspace(s.id, M.workspaceJson(s.ws))), JSON.stringify({ ...s.ws, ref: undefined, authored: undefined }));
  const KEY = { formula: 'formula', final: 'final' };
  const oldStages = s.old.tasks.map((p) => [p.task.id, p.n, p.stages.map((st) => `${st.kind === 'step' ? `step${st.index + 1}` : KEY[st.kind]}:${st.card?.key ?? '-'}`), p.missing, p.stages.some((st) => st.card !== null)]);
  const newStages = s.plan.tasks.map((p) => [p.id, p.n, p.items.filter((c) => c.kind === 'question').map((c) => `${c.key}:${c.card?.key ?? '-'}`), p.missing, p.answerable]);
  check(`${s.name}: the same stages, cards, numbers, missing refs and answerability as planSheet`, newStages, oldStages);
  check(`${s.name}: no problem from the graph rules or the card rules`, [...codes(M.validateWorkspace(s.ws)), ...codes(M.planProblems(s.plan))], []);
  check(`${s.name}: no deliverable, no findings, brief = the old story, data = material ~data`,
    [s.plan.deliverable, s.ws.findings.length, M.briefOf(s.ws)?.context ?? null, M.resourcesOf(s.ws).map((r) => r.id)],
    [null, 0, sheet.story ?? null, sheet.data.length > 0 ? ['~data'] : []]);
  /* Stellen: dieselben wie `positionAfter` / `sheetProgress`, Aufgabe für Aufgabe. */
  let oldPos; let newPos; let same = true;
  for (const [i, p] of s.old.tasks.entries()) {
    oldPos = M.positionAfter(s.old, oldPos, p.task.id, 1000 + i, 'ref');
    newPos = M.nextPosition(s.plan, newPos, { finished: p.task.id, now: 1000 + i, ref: 'ref' });
    const a = M.sheetProgress(s.old, oldPos);
    const b = M.workspaceProgress(s.plan, M.readWorkspaceState(newPos));
    if (JSON.stringify(oldPos) !== JSON.stringify(newPos) || a.next !== b.next || a.finished !== b.finished) same = false;
  }
  check(`${s.name}: positions after each task identical to positionAfter; progress identical to sheetProgress`, same, true);
  check(`${s.name}: every task open (no edges)`, [...M.taskAvailability(s.ws, new Set()).values()].every((a) => a.state === 'available'), true);
}
{
  const iss = olds.find((s) => s.name.startsWith('Misja'));
  check('ISS: a task without questions stays unanswerable (as before); a missing reference is missing', [iss.plan.tasks.find((p) => p.id === 't1b').answerable, iss.plan.tasks.find((p) => p.id === 't5').missing], [false, ['@iss/nie-ma']]);
  check('ISS: the old missing stage is left to layer.linkGone (no workspace.questionMissing)', codes(M.planProblems(iss.plan)), []);
}

/* == 2. Vier Fächer, ein Code ========================================================================================================= */
const bq = (ref, owner, prompt, data) => ({ ref, kind: 'question', data: { prompt, scope: 'worksheet', owner, ...data } });
const DOMAINS = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@d/k/topic', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }],
  entities: [
    { ref: '@d/t-kin', kind: '@d/k/topic', data: { name: 'Kinematics' } },
    /* Physik — ein Fallversuch */
    bq('@d/q/fall-t', '@d/ws/fall', 'Read the fall time from the table for h = 2 m.', num('0,64', 's', { tolerance: 0.02 })),
    bq('@d/q/fall-g', '@d/ws/fall', 'Compute g from h = 2 m and the verified time.', num('9,77', 'm/s²', { tolerance: 0.02, relative: true })),
    bq('@d/q/fall-ok', '@d/ws/fall', 'Is the result within 2 % of 9,81 m/s²?', { form: 'truefalse', value: true }),
    /* Chemie — eine Titration */
    bq('@d/q/tit-v', '@d/ws/titr', 'Burette volume used?', num('12,5', 'mL', { tolerance: 0.1 })),
    bq('@d/q/tit-c', '@d/ws/titr', 'Concentration of the acid?', num('0,125', 'mol/L', { tolerance: 0.02, relative: true })),
    bq('@d/q/tit-kind', '@d/ws/titr', 'The sample turns litmus red. It is …', { form: 'one', options: ['acidic', 'basic', 'neutral'], correct: [0] }),
    /* Geschichte — eine Urkunde */
    bq('@d/q/ch-date', '@d/ws/charter', 'In which year was the charter issued?', { form: 'text', answers: ['1257'] }),
    bq('@d/q/ch-src', '@d/ws/charter', 'Is the charter a primary or a secondary source?', { form: 'one', options: ['primary', 'secondary'], correct: [0] }),
    bq('@d/q/ch-claim', '@d/ws/charter', 'What does the charter show?', { form: 'one', options: ['a town founded under Magdeburg law', 'a royal marriage'], correct: [0] }),
    /* Literatur — ein Gedicht */
    bq('@d/q/poem-lines', '@d/ws/poem', 'Mark the lines that show the speaker’s doubt.', { form: 'lines', passage: { work: '@lib/poem', locator: '1-8' }, lines: '3-4' }),
    bq('@d/q/poem-thesis', '@d/ws/poem', 'Which thesis do the lines support?', { form: 'many', options: ['the speaker doubts', 'the speaker hesitates', 'the speaker rejoices'], correct: [0, 1] })
  ],
  worksheets: [
    {
      ref: '@d/ws/fall', name: 'Drop test', subject: 'physics',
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
        { id: 't-g', title: 'Compute g', needs: ['f-t'], uses: ['r-data'], methods: ['m-kin'],
          content: [{ text: 'With t = {{finding:f-t}}:' }, { question: '@d/q/fall-g', finding: 'f-g' }, { text: 'Close to the textbook value.', role: 'feedback', when: 'right' }, { text: 'g is constant near the surface.', role: 'conclusion' }] }
      ] }],
      deliverable: { title: 'Test report', findings: ['f-g'], content: [{ question: '@d/q/fall-ok' }], model: 'g ≈ 9,77 m/s², within 0,5 %.' }
    },
    {
      ref: '@d/ws/titr', name: 'Titration', subject: 'chemistry', brief: { objective: 'Find the acid concentration.' },
      findings: [
        { id: 'f-v', name: 'Volume', type: 'quantity', task: 't-vol', question: '@d/q/tit-v' },
        { id: 'f-c', name: 'Concentration', type: 'quantity', task: 't-conc', question: '@d/q/tit-c' },
        { id: 'f-kind', name: 'Sample is', type: 'classification', task: 't-class', question: '@d/q/tit-kind' }
      ],
      phases: [{ id: 'p1', name: 'Lab', purpose: 'core', tasks: [
        { id: 't-vol', title: 'Read the burette' },
        { id: 't-conc', title: 'Concentration', needs: ['finding:f-v'], hints: ['c = n / V'], weight: 2 },
        { id: 't-class', title: 'Litmus', complete: 'correct' }
      ] }],
      deliverable: { title: 'Lab report', findings: ['f-c', 'f-kind'], write: true, model: 'c = 0,125 mol/L; acidic.' }
    },
    {
      ref: '@d/ws/charter', name: 'The town charter', subject: 'history',
      brief: { role: 'Archivist', objective: 'Date and classify the charter, then say what it shows.' },
      resources: [
        { id: 'r-charter', name: 'Charter', kind: 'passage', passage: { work: '@lib/charter', locator: 's. 3' } },
        { id: 'r-letter', name: 'A later letter', kind: 'document', text: 'A letter of 1290 mentions the town.', needs: ['f-date'] }
      ],
      findings: [
        { id: 'f-date', name: 'Year', type: 'fact', task: 't-date', question: '@d/q/ch-date' },
        { id: 'f-src', name: 'Kind of source', type: 'classification', task: 't-src', question: '@d/q/ch-src' },
        { id: 'f-claim', name: 'What it shows', type: 'conclusion', task: 't-claim', question: '@d/q/ch-claim' }
      ],
      phases: [{ id: 'p1', name: 'Source work', purpose: 'core', tasks: [
        { id: 't-date', title: 'Date it', uses: ['r-charter'] },
        { id: 't-src', title: 'Classify it', uses: ['r-charter'] },
        { id: 't-claim', title: 'Conclude', needs: ['f-date', 'f-src'], uses: ['r-letter'], content: [{ resource: 'r-letter' }] }
      ] }],
      deliverable: { title: 'Reconstruction', findings: ['f-date', 'f-src', 'f-claim'], write: true }
    },
    {
      ref: '@d/ws/poem', name: 'Reading a poem', subject: 'literature', brief: { objective: 'Argue what the speaker feels, with evidence.' },
      resources: [{ id: 'r-poem', name: 'The poem', kind: 'passage', passage: { work: '@lib/poem', locator: '1-8' } }],
      findings: [
        { id: 'f-ev', name: 'Evidence', type: 'evidence', task: 't-ev', question: '@d/q/poem-lines' },
        { id: 'f-thesis', name: 'Thesis', type: 'thesis', task: 't-thesis', question: '@d/q/poem-thesis', verify: 'own' }
      ],
      phases: [{ id: 'p1', name: 'Argument', purpose: 'core', tasks: [
        { id: 't-ev', title: 'Find the evidence', uses: ['r-poem'] },
        { id: 't-thesis', title: 'State the thesis', needs: ['t-ev'] }
      ] }],
      deliverable: { title: 'Interpretation', needs: ['f-thesis'], findings: ['f-ev', 'f-thesis'], write: true, model: 'Doubt (lines 3–4) …' }
    }
  ]
};
const D = await load(clone(DOMAINS));
const fall = byRef(D, '@d/ws/fall');
const titr = byRef(D, '@d/ws/titr');
const charter = byRef(D, '@d/ws/charter');
const poem = byRef(D, '@d/ws/poem');
check('four domains imported through the app import, each a worksheet doc', [fall, titr, charter, poem].map((s) => s !== undefined && s.ws.extended), [true, true, true, true]);
for (const s of [fall, titr, charter, poem]) {
  check(`${s.ws.name}: no problem from the graph rules or the card rules`, [...codes(M.validateWorkspace(s.ws)), ...codes(M.planProblems(s.plan))], []);
  check(`${s.ws.name}: round trip read(json(x)) = x`, JSON.stringify(M.readWorkspace(s.id, M.workspaceJson(s.ws))), JSON.stringify({ ...s.ws, ref: undefined, authored: undefined }));
  check(`${s.ws.name}: every question resolved, every task answerable`, [s.plan.tasks.flatMap((p) => p.missing), s.plan.tasks.every((p) => p.answerable), s.plan.deliverable.answerable], [[], true, true]);
  check(`${s.ws.name}: the order of the graph has no cycle`, M.workspaceGraph(s.ws).cycles, []);
}
check('finding types: aliases read to five types (measurement/quantity → number, classification → choice, fact → text, thesis → conclusion)',
  [...fall.ws.findings, ...titr.ws.findings, ...charter.ws.findings, ...poem.ws.findings].map((f) => f.type),
  ['number', 'number', 'number', 'number', 'choice', 'text', 'choice', 'conclusion', 'evidence', 'conclusion']);
check('the key values come from the questions, typed by the finding (number + unit, choice, text, evidence with passage and lines)',
  [fall.plan.findings.get('f-t').key, titr.plan.findings.get('f-kind').key, charter.plan.findings.get('f-date').key, poem.plan.findings.get('f-ev').key, poem.plan.findings.get('f-thesis').key],
  [{ type: 'number', value: 0.64, unit: 's', text: '0.64' }, { type: 'choice', choices: ['acidic'] }, { type: 'text', text: '1257' },
    { type: 'evidence', text: '', passage: { work: '@lib/poem', locator: '1-8' }, lines: [3, 4] }, { type: 'conclusion', text: 'the speaker doubts, the speaker hesitates' }]);
check('task content in order; finding questions appended where the task does not name them; the item carries its finding',
  [fall.plan.tasks[0].items.map((c) => `${c.kind}:${c.key}:${c.finding ?? ''}`), fall.plan.tasks[1].items.map((c) => `${c.kind}:${c.role ?? ''}:${c.finding ?? ''}`)],
  [['text:c1:', 'question:~f-t:f-t'], ['text:explain:', 'question:question:f-g', 'text:feedback:', 'text:conclusion:']]);
check('the import resolved @names inside the new keys (question → id), plain task/finding ids and unknown library works stay',
  [fall.ws.findings[0].question.startsWith('@'), fall.ws.phases[0].tasks[1].needs, charter.ws.resources[0].passage.work, M.linkRefsOf(fall.ws).towers.every((x) => !x.startsWith('@'))], [false, ['f-t'], '@lib/charter', true]);

/* == 3. Regeln des Graphen ============================================================================================================== */
{
  const raw = clone(fall.data);
  raw.phases[0].tasks[0].needs = ['f-g'];
  const cyc = M.readWorkspace('x', raw);
  check('a cycle (t-read needs f-g from t-g, which needs f-t from t-read) is a must', codes(M.validateWorkspace(cyc)), ['workspace.cycle@t-read:t-read,t-g,t-read']);
  check('tasks on a cycle are locked, naming each other', [...M.taskAvailability(cyc, new Set()).entries()].filter(([id]) => id.startsWith('t-')).map(([id, a]) => `${id}:${a.state}:${a.reasons.map((r) => r.id).join(',')}`), ['t-read:locked:f-g', 't-g:locked:f-t,r-data']);
  const self = clone(titr.data); self.phases[0].tasks[0].needs = ['t-vol'];
  check('a task needing itself is a cycle', codes(M.validateWorkspace(M.readWorkspace('x', self))), ['workspace.cycle@t-vol:t-vol,t-vol']);
  const bad = clone(charter.data);
  bad.phases[0].tasks[0].needs = ['nobody', 'task:f-date'];
  bad.phases[0].tasks[1].uses = ['r-none'];
  bad.phases[0].tasks[1].methods = ['m-none'];
  bad.findings.push({ id: 't-date', name: 'Twin', task: 't-date', value: 'x' }, { id: '~mine', name: 'Reserved', task: 't-src', value: 'y' }, { id: 'f-orphan', name: 'No task', value: 'z' }, { id: 'f-empty', name: 'Nothing', task: 't-src' });
  bad.deliverable.findings.push('f-none');
  const ws = M.readWorkspace('x', bad);
  check('unknown needs, resources, methods, findings; duplicate and reserved ids; findings without task or value',
    codes(M.validateWorkspace(ws)).filter((c) => !c.startsWith('workspace.findingUnused')),
    ['workspace.duplicateId@:t-date', 'workspace.findingNoTask@f-orphan:', 'workspace.findingNoValue@f-empty:', 'workspace.reservedId@:~mine', 'workspace.unknownFinding@~deliverable:f-none',
      'workspace.unknownMethod@t-src:m-none', 'workspace.unknownNeed@t-date:nobody,task:f-date', 'workspace.unknownResource@t-src:r-none'].sort());
  check('every code has a level; must blocks', M.WORKSPACE_CODES.every((c) => ['must', 'should', 'info'].includes(M.LEVEL_OF[c])), true);
  const empty = clone(poem.data); empty.deliverable = { title: 'Nothing' }; empty.phases[0].tasks.push({ id: 't-none', title: 'Empty', needs: [] });
  const ew = M.readWorkspace(poem.id, empty);
  check('an empty deliverable (should) and an empty task of a new workspace (should); a finding nobody uses (info)',
    [...codes(M.validateWorkspace(ew)), ...codes(M.planProblems(M.planWorkspace(ew, poem.look)))], ['workspace.deliverableEmpty@~deliverable:', 'workspace.findingUnused@:f-ev,f-thesis', 'workspace.taskEmpty@t-none:']);
  const form = clone(titr.data); form.findings[0].question = '@d/q/tit-kind'; form.phases[0].tasks[2].content = [{ question: '@d/q/gone' }];
  const fw = M.readWorkspace(titr.id, form);
  check('a number finding asked by a choice question (should); a new content question that does not exist (must)',
    codes(M.planProblems(M.planWorkspace(fw, titr.look))), ['workspace.findingForm@f-v:one', 'workspace.questionMissing@t-class:@d/q/gone']);
  const forms = (ref) => { const c = titr.look(ref); return c === undefined ? null : c.answer.form; };
  check('the same rules without cards (contentProblems with the stored forms — import, check_import)', codes(M.contentProblems(fw, forms)), codes(M.planProblems(M.planWorkspace(fw, titr.look))));
}

/* == 4. Zu, offen, erledigt ============================================================================================================== */
{
  const none = new Set();
  const a = M.taskAvailability(fall.ws, none);
  check('physics fresh: reading open; computing locked by the finding f-t AND the table that opens after t-read; report locked by f-g',
    [a.get('t-read').state, a.get('t-g').state, a.get('t-g').reasons, a.get('~deliverable').reasons],
    ['available', 'locked', [{ kind: 'finding', id: 'f-t', task: 't-read' }, { kind: 'resource', id: 'r-data', reasons: [{ kind: 'task', id: 't-read' }] }], [{ kind: 'finding', id: 'f-g', task: 't-g' }]]);
  check('what to do first for the report: t-read (the only open ancestor)', [M.unlockFrontier(fall.ws, none, '~deliverable'), M.unlockFrontier(fall.ws, none, 't-read')], [['t-read'], []]);
  check('material: the set-up from the start, the table after t-read', [...M.resourceAvailability(fall.ws, none).entries()].map(([id, r]) => `${id}:${r.state}`), ['r-setup:available', 'r-data:locked']);
  const after = M.taskAvailability(fall.ws, new Set(['t-read']));
  check('after t-read: t-g open, the table open; report still waits for f-g', [after.get('t-g').state, M.resourceAvailability(fall.ws, new Set(['t-read'])).get('r-data').state, after.get('~deliverable').state], ['available', 'available', 'locked']);
  const c = M.taskAvailability(titr.ws, none);
  check('chemistry: independent tasks in any order (t-vol, t-class open), t-conc waits for f-v', ['t-vol', 't-conc', 't-class'].map((id) => c.get(id).state), ['available', 'locked', 'available']);
  const h = M.taskAvailability(charter.ws, new Set(['t-src']));
  check('history: classified but not dated → the conclusion waits for f-date and for the letter (which opens with f-date)',
    h.get('t-claim').reasons, [{ kind: 'finding', id: 'f-date', task: 't-date' }, { kind: 'resource', id: 'r-letter', reasons: [{ kind: 'finding', id: 'f-date', task: 't-date' }] }]);
  check('order of the graph: document order where free', [M.workspaceGraph(fall.ws).order, M.workspaceGraph(charter.ws).order], [['t-read', 't-g', '~deliverable'], ['t-date', 't-src', 't-claim', '~deliverable']]);
  check('next task skips locked ones: chemistry after t-vol → t-conc (now open), with t-vol and t-class done → t-conc',
    [M.nextPosition(titr.plan, undefined, { finished: 't-vol', now: 1 }).step, M.nextPosition(titr.plan, { flow: 'x', step: '', visited: ['t-class'], at: 0 }, { now: 2 }).step], ['t-conc', 't-vol']);
}

/* == 5. Eingereicht ≠ geprüft ============================================================================================================ */
{
  const W = M.WORKSPACE_POSITION(fall.id);
  check('the position key is the old worksheet key', W, `worksheet:${fall.id}`);
  /* Der Lernende liest falsch ab (0,9 s statt 0,64 s). */
  const card = fall.plan.findings.get('f-t').card;
  let pos = M.nextPosition(fall.plan, undefined, { now: 10, events: [M.submitEvent('f-t', 10, 'wrong', '0,9 s'), M.markEvent('t-read', '~f-t', 10, 'wrong')] });
  let st = M.readWorkspaceState(pos);
  check('submitted but the task not finished: in the notebook as submitted, nothing verified, t-g still locked',
    [M.notebook(fall.plan, st).map((e) => `${e.finding.id}:${e.state}`), M.verifiedValue(fall.plan, st, 'f-t'), M.taskAvailability(fall.ws, st.done).get('t-g').state], [['f-t:submitted', 'f-g:locked'], null, 'locked']);
  pos = M.mergePosition(pos, M.nextPosition(fall.plan, pos, { finished: 't-read', now: 20 }));
  st = M.readWorkspaceState(pos);
  const entry = M.notebook(fall.plan, st)[0];
  check('task done: the WRONG submission stays in the notebook, the verified value is the key', [entry.state, entry.submitted.text, entry.submitted.grade, entry.verified], ['verified', '0,9 s', 'wrong', { value: { type: 'number', value: 0.64, unit: 's', text: '0.64' }, source: 'key' }]);
  check('downstream t-g receives the verified 0,64 s, never 0,9 s', M.inputsFor(fall.plan, st, 't-g').map((x) => M.findingText(x.verified.value)), ['0,64 s']);
  check('the task text shows the verified value', M.withFindings('With t = {{finding:f-t}}, g = {{finding:f-g}}', fall.plan, st), 'With t = 0,64 s, g = …');
  check('the card of the finding is the bound question of the worksheet', [card.scope, card.owner === fall.id], ['worksheet', true]);
  /* `verify: "own"` — Literatur: die eigene, richtige These geht weiter (eine der zwei richtigen Lesarten genügt nicht: many verlangt beide). */
  let p2 = M.nextPosition(poem.plan, undefined, { finished: 't-ev', now: 1, events: [M.submitEvent('f-ev', 1, 'right', [3, 4])] });
  p2 = M.mergePosition(p2, M.nextPosition(poem.plan, p2, { finished: 't-thesis', now: 2, events: [M.submitEvent('f-thesis', 2, 'right', ['the speaker doubts', 'the speaker hesitates'])] }));
  const s2 = M.readWorkspaceState(p2);
  check('verify own + right: the learner’s own value is the verified one; verify key: the key', [M.verifiedValue(poem.plan, s2, 'f-thesis'), M.verifiedValue(poem.plan, s2, 'f-ev').source],
    [{ value: { type: 'conclusion', text: 'the speaker doubts, the speaker hesitates' }, source: 'own' }, 'key']);
  const p3 = M.mergePosition(p2, M.nextPosition(poem.plan, p2, { now: 3, events: [M.submitEvent('f-thesis', 3, 'wrong', 'the speaker rejoices')] }));
  check('verify own + a later wrong submission: back to the key (the latest submission counts, both kept as count)',
    [M.verifiedValue(poem.plan, M.readWorkspaceState(p3), 'f-thesis').source, M.readWorkspaceState(p3).submissions.get('f-thesis').count], ['key', 2]);
  check('the deliverable is part of being finished: all tasks done is not done while the report is open', [p2.done ?? false, M.nextPosition(poem.plan, p2, { finished: '~deliverable', now: 4 }).done], [false, true]);
  check('a text of the learner (report) is kept, the latest wins, long texts cut at 4000',
    M.readWorkspaceState(M.mergePosition({ flow: 'w', step: '', visited: [], at: 1, chapters: [M.textEvent('~deliverable', 1, 'first')] }, { flow: 'w', step: '', visited: [], at: 2, chapters: [M.textEvent('~deliverable', 2, `second|${'x'.repeat(5000)}`)] })).texts.get('~deliverable').text.length, 4000);
}

/* == 6. Geräte, Wiederaufnahme, Bewertung ================================================================================================= */
{
  const P = M.WORKSPACE_POSITION(titr.id);
  /* Telefon: t-vol selbständig richtig; Rechner (später): t-class zuerst falsch, dann richtig (mit Hilfe). */
  const phone = M.nextPosition(titr.plan, undefined, { finished: 't-vol', now: 100, events: [M.markEvent('t-vol', '~f-v', 100, 'independent'), M.submitEvent('f-v', 100, 'right', '12,5')] });
  const desk = M.nextPosition(titr.plan, undefined, { now: 200, events: [M.markEvent('t-class', '~f-kind', 150, 'wrong')] });
  const desk2 = M.mergePosition(desk, M.nextPosition(titr.plan, desk, { finished: 't-class', now: 210, events: [M.markEvent('t-class', '~f-kind', 210, 'assisted')] }));
  const both = M.mergePosition(phone, desk2);
  const st = M.readWorkspaceState(both);
  check('two devices merge: both tasks done, events united', [[...st.done].sort(), st.marks.size, both.flow], [['t-class', 't-vol'], 2, P]);
  check('first attempt and best attempt per question', [st.marks.get('t-class|~f-kind').first, st.marks.get('t-class|~f-kind').best, st.marks.get('t-class|~f-kind').tries], ['wrong', 'assisted', 2]);
  check('stageMark: right first try without help = independent; with a question hint, a second try or help = assisted; wrong = wrong',
    [M.stageMark({ correct: true }), M.stageMark({ correct: true, hints: 1 }), M.stageMark({ correct: true, tries: 2 }), M.stageMark({ correct: true, helped: true }), M.stageMark({ correct: false })],
    ['independent', 'assisted', 'assisted', 'assisted', 'wrong']);
  const resumeBefore = M.resumeAt(titr.plan, M.readWorkspaceState(desk), 't-class');
  check('resume: complete "correct" waits at the wrong question; nothing left after the right one', [resumeBefore, M.resumeAt(titr.plan, st, 't-class'), M.taskComplete(titr.plan, st, 't-class')], ['~f-kind', null, true]);
  const withConc = M.mergePosition(both, M.nextPosition(titr.plan, both, { finished: 't-conc', now: 300, events: [M.hintEvent('t-conc', 1), M.markEvent('t-conc', '~f-c', 300, 'wrong')] }));
  const s3 = M.readWorkspaceState(withConc);
  const a = M.assessment(titr.plan, s3);
  check('assessment: independent and assisted tracked apart, weights count (t-conc weight 2, wrong)',
    [[...a.results.entries()], a.total, a.independent, a.assisted, a.wrong, a.open, a.independentShare, a.solvedShare],
    [[['t-vol', 'independent'], ['t-conc', 'wrong'], ['t-class', 'assisted']], 4, 1, 1, 2, 0, 0.25, 0.5]);
  check('task hints revealed are kept (resume shows them)', s3.hints.get('t-conc'), 1);
  check('a task done without marks (old progress, projector) is unrated, not wrong', M.taskResult(titr.plan, M.readWorkspaceState({ flow: P, step: '', visited: ['t-vol'], at: 1 }), 't-vol'), 'unrated');
  check('unknown chapter lines are ignored', M.readWorkspaceState({ flow: P, step: '', visited: [], at: 1, chapters: ['asked:x', 'ws:s|bad', 'ws:m|a|b|c|z'] }).marks.size, 0);
  check('reset: a newer position with reset drops the old events', M.readWorkspaceState(M.mergePosition(withConc, { flow: P, step: 't-vol', visited: [], at: 999, reset: true })).marks.size, 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
