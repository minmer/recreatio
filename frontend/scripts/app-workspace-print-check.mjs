/**
 * 2026-12-13 — ARBEITSRÄUME: MCP-FORMAT, LEITFADEN, DRUCK (documentation/cogita-workspaces/DESIGN.md §8 P4), ohne Browser und ohne Dienst:
 *   1. alte Arkusze (LAYERS_EXAMPLE, fixtures/layers-sample.json) drucken genau wie bisher: Blatt = `printSheet`, Schlüssel = `answerKey`;
 *   2. neue Räume (WORKSPACE_EXAMPLE, fixtures/workspace-sample.json — Physik, Chemie, Geschichte, Literatur): das Blatt trägt Auftrag,
 *      Material, Methoden, „braucht"-Zeilen, das leere Heft und das Ergebnis — NIE einen Wert des Schlüssels, eine Rückmeldung, einen Schluss,
 *      eine Lösung oder die Musterlösung; der Schlüssel trägt sie alle;
 *   3. der Abschnitt „Workspaces" der Formatbeschreibung: in `layersDescription`/`courseDescription`, jedes Stichwort, das Beispiel wörtlich,
 *      dieselben Schlüssel in en/de/pl; das Beispiel geht durch den Import der App ohne Fehler und ohne Befund;
 *   4. guide-workspaces und guide-layers; import-formats meldet guide-workspaces und example-workspace an.
 *
 *   node scripts/app-workspace-print-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'app-workspace-print-'));
const entry = join(dir, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { readWorksheet } from '${app}cogita/layers/layers';
export { LAYERS_EXAMPLE, layersDescription } from '${app}cogita/layers/layersFormat';
export { WORKSPACE_EXAMPLE, workspacesDescription } from '${app}cogita/workspace/workspaceFormat';
export { cardLookup, planSheet, printSheet, answerKey, answerText } from '${app}cogita/worksheet/worksheetModel';
export { workspacePrint, workspaceKey, paperText } from '${app}cogita/worksheet/print/workspacePrint';
export { readWorkspace } from '${app}cogita/workspace/workspace';
export { validateWorkspace } from '${app}cogita/workspace/workspaceGraph';
export { planWorkspace, planProblems } from '${app}cogita/workspace/workspacePlan';
export { findingText } from '${app}cogita/workspace/workspaceState';
export { planImport, importProblems, applyImport, courseDescription } from '${app}cogita/json';
export { layerFindings } from '${app}cogita/layers/layerChecks';
export { MemoryStore, memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(dir, 'e.js')).href);
await rm(dir, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const clone = (x) => JSON.parse(JSON.stringify(x));

/** Eine Baza aus einem Kurs-JSON (der Import der App), je Arkusz der alte Plan und der Plan des Raums. */
async function load(doc) {
  const made = await M.memoryBase(clone(doc));
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const out = [];
  for (const d of lib.docs('worksheet')) {
    const look = M.cardLookup(lib, await lib.contextCards(d.id), set.cards);
    const ws = M.readWorkspace(d.id, d.data);
    out.push({ ref: `@${d.data._ref}`, ws, sheet: M.planSheet(M.readWorksheet(d.id, d.data), look), plan: M.planWorkspace(ws, look) });
  }
  return out;
}

/* == 1. Alte Arkusze drucken wie bisher ============================================================================================== */
const layersSample = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const olds = [...await load(M.LAYERS_EXAMPLE), ...await load(layersSample)];
check('old sources: at least two old worksheets', olds.length >= 2, true);
for (const s of olds) {
  const paper = M.workspacePrint(s.sheet, s.plan);
  const key = M.workspaceKey(s.sheet, s.plan);
  check(`${s.ref}: not extended — the sheet is exactly printSheet, the key exactly answerKey`,
    [paper.extended, JSON.stringify(paper.sheet) === JSON.stringify(M.printSheet(s.sheet)), key.extended, JSON.stringify(key.phases) === JSON.stringify(M.answerKey(s.sheet))], [false, true, false, true]);
  const phase = s.ws.phases[0].id;
  const sheetP = M.planSheet(s.sheet.sheet, () => undefined, phase);
  check(`${s.ref}: one phase only — still printSheet`, JSON.stringify(M.workspacePrint(sheetP, M.planWorkspace(s.ws, () => undefined, phase)).sheet) === JSON.stringify(M.printSheet(sheetP)), true);
}

/* == 2. Neue Räume: Blatt ohne Schlüssel, Schlüssel mit allem ======================================================================== */
const sample = JSON.parse(await readFile('scripts/fixtures/workspace-sample.json', 'utf8'));
const news = [...await load(M.WORKSPACE_EXAMPLE), ...await load(sample)];
check('new sources: the example and the four domains are extended workspaces', [news.length, news.every((s) => s.ws.extended)], [5, true]);
const MIN = 3;
for (const s of news) {
  const paper = M.workspacePrint(s.sheet, s.plan);
  const key = M.workspaceKey(s.sheet, s.plan);
  check(`${s.ref}: extended sheet and key`, [paper.extended, key.extended], [true, true]);
  /* Was nie auf dem Blatt steht: Antworten der Fragen, Schlüsselwerte der Befunde mit Frage, Rückmeldungen, Schlüsse, Lösungen, Musterlösung. */
  const secrets = [];
  const items = [...s.plan.tasks, ...(s.plan.deliverable === null ? [] : [s.plan.deliverable])].flatMap((p) => p.items);
  for (const c of items) {
    if (c.kind === 'question' && c.card != null) secrets.push(['answer', M.answerText(c.card)]);
    if (c.kind === 'text' && (c.role !== 'explain' || c.when !== undefined)) secrets.push([c.role, c.text]);
  }
  for (const pf of s.plan.findings.values()) if (pf.key !== null && pf.finding.question !== undefined) secrets.push(['finding', M.findingText(pf.key)]);
  for (const k of s.ws.phases.flatMap((p) => p.tasks)) if (k.solution !== undefined) secrets.push(['solution', k.solution]);
  if (s.ws.deliverable?.model !== undefined) secrets.push(['model', s.ws.deliverable.model]);
  /* Eine Antwort, die schon in der Frage steht ("primary or secondary?"), verrät nichts. */
  const prompts = items.flatMap((c) => (c.kind === 'question' && c.card != null ? [c.card.prompt.map((x) => x.text).join(' ')] : []));
  const real = secrets.filter(([, v]) => v.length >= MIN && !prompts.some((q) => q.includes(v)));
  /* Das Material ist Stoff des Autors (Tabellen dürfen Zahlen tragen) — geprüft wird alles, was das Blatt selbst setzt. */
  const student = JSON.stringify({ brief: paper.brief, methods: paper.methods, phases: paper.phases, notebook: paper.notebook, deliverable: paper.deliverable });
  check(`${s.ref}: the student sheet never prints a key value, feedback, conclusion, solution or model`, real.filter(([, v]) => student.includes(v)), []);
  const keyText = JSON.stringify(key);
  check(`${s.ref}: the answer key has every one of them`, real.filter(([, v]) => !keyText.includes(v)), []);
  check(`${s.ref}: every task, a notebook row per finding, the deliverable`,
    [paper.phases.flatMap((p) => p.tasks).length, paper.notebook.length, paper.deliverable !== null],
    [s.plan.tasks.length, s.ws.findings.length, s.ws.deliverable !== null]);
  const needed = s.ws.phases.flatMap((p) => p.tasks).filter((k) => k.needs.length > 0).map((k) => k.id);
  check(`${s.ref}: a "needs" line on every task with prerequisites`, paper.phases.flatMap((p) => p.tasks).filter((k) => k.needs.length > 0).map((k) => k.id), needed);
  check(`${s.ref}: {{finding:…}} becomes a slot with the finding's name on paper`, student.includes('{{finding:'), false);
}
{
  const ex = news[0];
  const paper = M.workspacePrint(ex.sheet, ex.plan);
  const r = Object.fromEntries(paper.resources.map((x) => [x.id, x]));
  check('example: resources — a locked dataset says after which task, a passage prints work + locator, the image by name',
    [r['r-pomiary'].opensAfter, r['r-podrecznik'].passage, r['r-skala'].media !== undefined, r['r-procedura'].opensAfter],
    [[{ kind: 'task', n: 1, title: 'Zmierz pH' }], { work: 'lib/chemia-podrecznik', locator: 's. 41' }, true, []]);
  check('example: the task that needs a finding names it with its task; the notebook prints only a given value (no question)',
    [paper.phases[0].tasks[1].needs, paper.notebook.map((f) => f.given ?? null)],
    [[{ kind: 'finding', name: 'pH próbki A', n: 1 }], [null, '18 °C', null, null]]);
  check('example: the deliverable prints write lines and assembles findings by name', [paper.deliverable.write, paper.deliverable.findings], [6, ['pH próbki A', 'Odczyn próbki A', 'Przyczyna', 'Temperatura wody']]);
  check('example: the method lists its towers, slides and sources', [paper.methods[0].towers.length, paper.methods[0].slides.length, paper.methods[0].sources], [2, 1, [{ work: 'lib/chemia-podrecznik', locator: 's. 38' }]]);
  const key = M.workspaceKey(ex.sheet, ex.plan);
  check('example key: weight 2 on the cause task, own answer marked for verify "own", the model', [key.phases[0].tasks[2].weight, key.findings.find((f) => f.id === 'f-przyczyna').own, key.deliverable.model !== undefined], [2, true, true]);
  check('paperText: slot with the finding name', M.paperText('pH = {{finding:f-ph}}.', ex.ws), 'pH = [pH próbki A].');
}

/* == 3. Der Abschnitt „Workspaces" ==================================================================================================== */
{
  const part = M.workspacesDescription();
  check('the course description carries the section (inside the part „Warstwy")', [M.layersDescription().includes(part), M.courseDescription().includes(part)], [true, true]);
  check('the section carries its example verbatim', part.includes(JSON.stringify(M.WORKSPACE_EXAMPLE)), true);
  const keys = ['"brief"', '"role"', '"objective"', '"context"', '"constraints"', '"success"', '"resources"', '"passage"', '"locator"', '"table"', '"values"', '"media"', '"graphic"',
    '"needs"', '"methods"', '"towers"', '"sources"', '"flows"', '"uses"', '"content"', '"complete"', '"weight"', '"feedback"', '"conclusion"', '"when"', '"finding"', '"resource"', '"flow"',
    '"findings"', '"type"', '"task"', '"question"', '"value"', '"unit"', '"verify"', '"own"', '"deliverable"', '"write"', '"model"', '"space"', '"workspaces"', '{{finding:',
    'guide-workspaces', 'example-workspace', 'workspace.cycle', 'workspace.findingNoValue', 'workspace.findingElsewhere', 'workspace.questionMissing', 'workspace.findingForm',
    'workspace.taskEmpty', 'workspace.findingUnused', 'workspace.passageInvalid', 'workspace.resourceEmpty', 'layer.boundNoBase'];
  check('the section names every key, the checks, the guide and the example', keys.filter((k) => !part.includes(k)), []);
  const langs = {};
  const print = {};
  for (const l of ['en', 'de', 'pl']) {
    langs[l] = Object.keys(JSON.parse(await readFile(`src/locales/${l}/cogitaDataFormat.json`, 'utf8')).workspaces ?? {});
    const p = JSON.parse(await readFile(`src/locales/${l}/cogitaWorkspacePrint.json`, 'utf8'));
    print[l] = [...Object.keys(p.sheet), ...Object.keys(p.key)];
  }
  check('the same section keys and print keys in en, de and pl', [langs.de, langs.pl, print.de, print.pl], [langs.en, langs.en, print.en, print.en]);

  const EX = M.WORKSPACE_EXAMPLE;
  const store = new M.MemoryStore('warsztat-test', 'warsztat-obszar');
  const writer = new M.CogitaLibrary(store, true);
  const plan = M.planImport(writer, EX);
  check('the example plans without an error', 'error' in plan ? plan.error : null, null);
  if (!('error' in plan)) {
    check('the JSON alone (no files) has no blocking problem', M.importProblems(writer, plan).blocked, []);
    await M.applyImport(writer, plan, () => undefined, [], new Map());
    const lib = new M.CogitaLibrary(store, false);
    const findings = M.layerFindings(lib, new Map());
    check('the layer and workspace checks find nothing that must be fixed', findings.filter((f) => f.weight === 'must').map((f) => f.code), []);
    if (findings.length > 0) console.log(`     findings: ${findings.map((f) => `${f.code}(${f.weight})`).join(', ')}`);
    const loaded = await load(EX);
    check('the example: no graph or card problem', [...M.validateWorkspace(loaded[0].ws), ...M.planProblems(loaded[0].plan)].map((p) => p.code), []);
  }
}

/* == 4. Leitfäden und Anmeldung ======================================================================================================= */
{
  const guide = await readFile('../templates/cogita/warsztaty-AI.md', 'utf8');
  check('guide-workspaces: layers, brief, resources, methods, graph, findings, deliverable, assessment, four disciplines, print, checks, checklist',
    ['## 1. Three layers, three jobs', '## 3. The brief', '## 4. Resources', '## 5. Methods', '## 6. Tasks and the graph', '## 7. Findings: submitted versus verified', '## 8. The deliverable',
      '## 9. Assessment', '## 10. Four disciplines, one architecture', '**Physics', '**Chemistry', '**History', '**Literature', '## 11. Print and answer key', '## 13. Checks', '## 14. Checklist',
      'workspace.passageInvalid', 'workspace.resourceEmpty', 'example-workspace', 'guide-good-world', 'guide-layers', '## 17. Labs', 'workspace.findingNoStatement', 'workspace.materialUnknown'].filter((k) => !guide.includes(k)), []);
  check('guide-workspaces: its JSON snippets parse', [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => { try { JSON.parse(m[1]); return true; } catch { return false; } }), [true, true, true, true, true, true, true]);
  check('guide-workspaces: LF line ends like guide-layers', guide.includes('\r'), false);
  const layers = await readFile('../templates/cogita/warstwy-AI.md', 'utf8');
  check('guide-layers: worksheets can be workspaces, names guide-workspaces and keeps its old sections',
    ['guide-workspaces', 'example-workspace', '**Workspaces (2026-12-13).**', '## 5. Worksheets in detail', '## 8. Migrating an existing world'].filter((k) => !layers.includes(k)), []);
  const formats = await readFile('scripts/import-formats.mjs', 'utf8');
  check('import-formats registers guide-workspaces (warsztaty-AI.md) and example-workspace (WORKSPACE_EXAMPLE)',
    [formats.includes("id: 'guide-workspaces'"), formats.includes("await file('warsztaty-AI.md')"), formats.includes("id: 'example-workspace'"), formats.includes('export { WORKSPACE_EXAMPLE } from')], [true, true, true, true]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
