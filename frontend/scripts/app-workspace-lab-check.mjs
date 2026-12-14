/**
 * 2026-12-13 (L1–L9) — ARBEITSRÄUME ALS LABORE (documentation/cogita-workspaces/SUMMARY.md „Labore"), ohne Browser:
 *   1. Schema: Titelbild, Orientierung, Aussagen, Bilder, Art/Symbol der Methode, gemeinsames Material — lesen ↔ schreiben verlustfrei;
 *      ohne die neuen Schlüssel ändert sich nichts (die vier Bereiche, ISS, Schichten-Beispiel);
 *   2. Import, Export, wieder herein: Bilder als @name, "@arkusz#material" bleibt wörtlich; die Prüfung ist sauber (nur mediaNoFile);
 *   3. gemeinsames Material über zwei Arbeitsräume (ein Schritt weit, kein Kreis);
 *   4. die vier neuen Prüfungen (findingNoStatement, statementPlaceholder, materialUnknown, imageNoAlt) + linkGone eines Bildes;
 *   5. Aussagen: richtig / falsch, die eigene Antwort daneben, {{value}}/{{finding:}}/{{material:}};
 *   6. Orientierung: verfasst + abgeleitet, nie leer;
 *   7. Ansichten: Einführung (erstes Mal, dann gesehen), Karte (Knoten, Kanten, Karte der gewählten Aufgabe, Liste als Wahl),
 *      Aufgabe (Bild, Orientierung, Verweis aufs Material), „Ins Notizbuch", Heft (Aussagen, Details hinter ⓘ), Methoden (Bilder),
 *      Material (gemeinsam gekennzeichnet); schmale Schirme: die Karte rollt quer in ihrem eigenen Kasten;
 *   8. Druck: Titelbild, Aufgabenbild, Orientierung, Bild im Inhalt, Abbildungen, Aussage mit Lücke, Schlüssel mit Aussage;
 *   9. „Einführung gesehen" und Karte/Liste: je eine kleine Stelle, zwei Geräte je Schlüssel;
 *  11. L14–L19 (2026-12-14): {{…}} in jedem Text (Chip, nie Klammern, Prüfung je Feld), Zahlen in der Sprache, Einstiege oben + „Hier anfangen",
 *      Material an der Frage ("uses" am Stück).
 *
 *   node scripts/app-workspace-lab-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-lab-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { cardLookup, planSheet } from '${app}cogita/worksheet/worksheetModel';
export { readWorksheet, worksheetJson } from '${app}cogita/layers/layers';
export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';
export { WORKSPACE_EXAMPLE } from '${app}cogita/workspace/workspaceFormat';
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { mergePosition } from '${app}cogita/learn';
export { exportCourse, planImport, importProblems } from '${app}cogita/json';
export { layerProblems } from '${app}cogita/layers/layerChecks';
export * from '${app}cogita/workspace/workspace';
export * from '${app}cogita/workspace/workspaceGraph';
export * from '${app}cogita/workspace/workspacePlan';
export * from '${app}cogita/workspace/workspaceState';
export * from '${app}cogita/workspace/workspaceLab';
export * from '${app}cogita/worksheet/run/taskRunModel';
export * from '${app}cogita/worksheet/run/openParts';
export { workspacePrint, workspaceKey } from '${app}cogita/worksheet/print/workspacePrint';
export { TaskList } from '${app}cogita/worksheet/run/TaskList';
export { TaskRun } from '${app}cogita/worksheet/run/TaskRun';
export { Notebook } from '${app}cogita/worksheet/run/Notebook';
export { MethodsTab } from '${app}cogita/worksheet/run/MethodsTab';
export { ResourcesTab, TableView, cellText } from '${app}cogita/worksheet/run/ResourcesTab';
export { BriefView } from '${app}cogita/worksheet/run/BriefView';
export { fmtDecimal, fmtDecimalText, withLang } from '${app}core/i18n';
export { checkNumber } from '${app}cogita/check';
export { IntroView, OrientBlock, AddedCard, TaskMap, WsMarkup, MaterialChips, hasIntro, hasMap, withoutShortcuts } from '${app}cogita/worksheet/run/LabBits';
export { layoutMap } from '${app}cogita/worksheet/run/mapLayout';
export { workspaceOf, WorkspaceShell } from '${app}cogita/worksheet/run/WorkspaceShell';
export { OpenStoreContext } from '${app}cogita/worksheet/run/Fold';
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
const codes = (list) => [...new Set(list.map((i) => i.code))].sort();

const LAB = JSON.parse(await readFile('scripts/fixtures/workspace-lab.json', 'utf8'));
const SAMPLE = JSON.parse(await readFile('scripts/fixtures/workspace-sample.json', 'utf8'));
const LAYERS = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);

async function load(doc, name = 'lab') {
  const made = await M.memoryBase(clone(doc), { libraryId: name, areaId: `${name}-obszar` });
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const sheets = [];
  for (const d of lib.docs('worksheet')) {
    const look = M.cardLookup(lib, await lib.contextCards(d.id), set.cards);
    const ws = M.workspaceOf(lib, M.readWorksheet(d.id, d.data));
    sheets.push({ id: d.id, ref: d.data._ref, ws, look, plan: M.planWorkspace(ws, look), sheet: M.planSheet(M.readWorksheet(d.id, d.data), look) });
  }
  return { lib, sheets, by: (ref) => sheets.find((s) => s.ref === ref) };
}
const RIGHT = { correct: true, correctness: 1 };
const WRONG = { correct: false, correctness: 0 };
function answer(whole, pos, task, key, outcome, given, now) {
  const p = M.planOf(whole, task);
  const items = M.runItems(p, 'steps');
  const item = items.find((c) => c.key === key || (c.kind === 'question' && c.finding === key));
  const open = item.finding !== undefined && whole.findings.get(item.finding)?.key === null;
  const prior = M.itemLog(pos, task).get(item.key);
  return M.mergePosition(pos, M.positionAfterAnswer(whole, pos, { task, item, outcome, given, now, taskHints: 0, open, items, since: 0, ...(prior === undefined ? {} : { prior }) }));
}

/* == 1. Schema =================================================================================================================== */
const oreRaw = LAB.worksheets.find((w) => w.ref === '@lab/ws/ore');
{
  const ws = M.readWorkspace('ore', oreRaw);
  check('brief: cover image with alt and caption', ws.brief.image, { ref: '@lab/m/cover', alt: 'A fist-sized grey ore on a white lab bench', caption: "The prospector's sample" });
  const look = M.tasksOf(ws).find((k) => k.id === 't-look');
  check('task: orientation (known, why) and an image with alt', [look.orient, look.image], [{ known: 'The ore is heavy, grey and partly magnetic.', why: 'A magnet test is quick — but it must not be over-read.' }, { ref: '@lab/m/cover', alt: 'The grey ore, close up' }]);
  const metal = M.tasksOf(ws).find((k) => k.id === 't-metal');
  check('content: an image-only item is kept (text empty), with alt', metal.content[0], { kind: 'text', key: 'c1', text: '', role: 'explain', image: { ref: '@lab/g/separator', alt: 'The separator again: only magnetic grains move' } });
  check('method: kind, images with alt and caption', [ws.methods[0].kind, ws.methods[0].images], ['technique', [{ ref: '@lab/g/separator', alt: 'A magnet above a stream of grains; dark grains jump to the magnet', caption: 'Only magnetic grains move' }]]);
  check('findings: statement / statementIfRight / statementIfWrong read as written', ws.findings.map((f) => [f.id, f.statement !== undefined, f.statementIfRight !== undefined, f.statementIfWrong !== undefined]),
    [['f-sep', false, true, true], ['f-mass', true, false, false], ['f-metal', true, false, false]]);
  const again = M.readWorkspace('ore', M.workspaceJson(ws));
  check('round trip: readWorkspace(workspaceJson(w)) = w (all new keys)', JSON.stringify(again) === JSON.stringify(ws), true);
  check('a material reference "@sheet#id" is recognised; a local id or a plain @name is not', ['@lab/ws/materials#r-table', 'r-table', '@lab/ws/materials', 'a b#c'].map(M.isMaterialRef), [true, false, false, false]);
  check('"image" as an object ({media|graphic|ref, alt, caption}) reads the same', [M.readPicture({ graphic: '@g', alt: 'x' }), M.readPicture({ media: '@m' }, 'alt beside'), M.readPicture(''), M.readPicture({ alt: 'only alt' })],
    [{ ref: '@g', alt: 'x' }, { ref: '@m', alt: 'alt beside' }, undefined, undefined]);
  check('"orient" or "image" alone makes an old sheet a workspace (new keys), "orient": {} does not', [
    M.readWorkspace('x', { name: 'x', phases: [{ id: 'p', name: 'p', tasks: [{ id: 't', title: 't', orient: { why: 'w' } }] }] }).extended,
    M.readWorkspace('x', { name: 'x', phases: [{ id: 'p', name: 'p', tasks: [{ id: 't', title: 't', image: '@m' }] }] }).extended,
    M.readWorkspace('x', { name: 'x', phases: [{ id: 'p', name: 'p', tasks: [{ id: 't', title: 't', orient: {} }] }] }).tasks
  ], [true, true, undefined]);
}

/* == 10. Ohne die neuen Schlüssel: alles wie bisher ================================================================================ */
{
  const olds = [...SAMPLE.worksheets, ...(LAYERS.worksheets ?? []), ...(M.LAYERS_EXAMPLE.worksheets ?? []), ...(M.WORKSPACE_EXAMPLE.worksheets ?? [])];
  const NEW = ['image', 'alt', 'caption', 'orient', 'statement', 'statementIfRight', 'statementIfWrong', 'images', 'icon'];
  const leaks = olds.flatMap((raw) => {
    const ws = M.readWorkspace('x', raw);
    const json = JSON.stringify(M.workspaceJson(ws));
    const had = JSON.stringify(raw);
    return NEW.filter((k) => json.includes(`"${k}":`) && !had.includes(`"${k}":`)).map((k) => `${raw.name}:${k}`);
  });
  check('existing sheets: no new key appears when writing them back', leaks, []);
  const iss = M.readWorkspace('iss', { name: 'ISS', story: 'Fly.', phases: [{ id: 'p', name: 'p', tasks: [{ id: 't1', title: 'a' }, { id: 't2', title: 'b' }] }] });
  check('an old sheet: no introduction, no map, no lab problem, withMaterials returns the same object', [M.hasIntro(iss), M.hasMap(iss), M.labProblems(iss).length, M.withMaterials(iss, () => null) === iss], [false, false, 0, true]);
  const old = M.readWorksheet('iss', { name: 'ISS', phases: [{ id: 'p', name: 'p', tasks: [{ id: 't1', title: 'a', text: 'x' }] }] });
  const ex = M.WORKSPACE_EXAMPLE.worksheets.map((raw) => M.readWorkspace('ex', raw));
  check('the format example (MCP) has no lab problem — its choice finding carries a statement', ex.flatMap((w) => M.labProblems(w)).map((p) => p.code), []);
  check('an old sheet still writes exactly worksheetJson', JSON.stringify(M.workspaceJson(M.readWorkspace('iss', M.worksheetJson(old)))) === JSON.stringify(M.worksheetJson(old)), true);
}

/* == 2. Import, Prüfung, Export ===================================================================================================== */
const L = await load(LAB);
const ore = L.by('lab/ws/ore');
const river = L.by('lab/ws/river');
const mats = L.by('lab/ws/materials');
{
  const lp = empty('lab-import');
  const plan = M.planImport(lp, clone(LAB));
  check('import plans without error', 'error' in plan ? plan.error : 'ok', 'ok');
  const found = M.layerProblems(lp, plan);
  check('the fixture is clean: only layer.mediaNoFile (the cover is declared, its file comes later — info, never blocks)', [codes(found), found.every((i) => i.weight === 'info'), M.importProblems(lp, plan).blocked.length], [['layer.mediaNoFile'], true, 0]);
  const media = L.lib.docs('media')[0];
  const graphic = L.lib.docs('graphic')[0];
  check('images resolve on import: the cover to the medium, the method illustration to the graphic', [ore.ws.brief.image.ref === media.id, ore.ws.methods[0].images[0].ref === graphic.id], [true, true]);
  check('"@sheet#id" stays literal through the import (the # keeps the importer off it)', M.tasksOf(ore.ws).find((k) => k.id === 't-look').uses, ['r-sample', '@lab/ws/materials#r-table']);
  const out = M.exportCourse(L.lib, 'Labs');
  const oreOut = out.worksheets.find((w) => w.name === 'The grey ore');
  check('export: images as @name, shared materials as written, statements and orientation kept', [
    oreOut.brief.image, oreOut.methods[0].images[0].image, oreOut.phases[0].tasks[0].uses, oreOut.findings[2].statement, oreOut.phases[0].tasks[0].orient.why, oreOut.resources.length
  ], ['@lab/m/cover', '@lab/g/separator', ['r-sample', '@lab/ws/materials#r-table'], LAB.worksheets[1].findings[2].statement, 'A magnet test is quick — but it must not be over-read.', 1]);
  const lp2 = empty('lab-again');
  const p2 = M.planImport(lp2, out);
  check('re-import of the export: no workspace.* finding', 'error' in p2 ? p2.error : codes(M.layerProblems(lp2, p2)).filter((c) => c.startsWith('workspace.')), []);
}

/* == 3. Gemeinsames Material ======================================================================================================= */
{
  const shared = (s) => s.ws.resources.filter((r) => r.shared !== undefined).map((r) => [r.id, r.name, r.shared.title]);
  check('the ore lab gets the reference table (uses) and the safety card (a link in its brief) from the shared sheet (id = the reference)', shared(ore), [['@lab/ws/materials#r-table', 'Reference table', 'Shared references'], ['@lab/ws/materials#r-safety', 'Safety card', 'Shared references']]);
  check('the river lab gets both (uses + a resource item), in order of mention', shared(river), [['@lab/ws/materials#r-safety', 'Safety card', 'Shared references'], ['@lab/ws/materials#r-table', 'Reference table', 'Shared references']]);
  check('the shared sheet itself is a material library: resources, no tasks, no lab problem', [mats.ws.resources.length, M.tasksOf(mats.ws).length, M.labProblems(mats.ws).length], [2, 0, 0]);
  check('shared materials are open from the start (no "needs" carried over) and never written back', [M.resourceAvailability(river.ws, new Set()).get('@lab/ws/materials#r-table')?.state, M.workspaceJson(river.ws).resources], ['available', undefined]);
  /* Ein Schritt weit: was der andere Arkusz selbst holt, kommt nicht mit — kein Kreis möglich. */
  const loopDoc = clone(LAB);
  loopDoc.worksheets[0].phases = [{ id: 'p', name: 'p', purpose: 'core', tasks: [{ id: 't', title: 't', uses: ['@lab/ws/river#r-x'], content: [{ text: 'x' }] }] }];
  loopDoc.worksheets[2].resources = [{ id: 'r-x', name: 'X', text: 'Uses {{material:@lab/ws/materials#r-table}}' }];
  const LL = await load(loopDoc, 'lab-loop');
  check('one hop only: A uses B#x while B uses A#y — each gets the other’s own material, nothing further, no cycle', [
    LL.by('lab/ws/materials').ws.resources.filter((r) => r.shared).map((r) => r.id), LL.by('lab/ws/river').ws.resources.filter((r) => r.shared).map((r) => r.id).sort()
  ], [['@lab/ws/river#r-x'], ['@lab/ws/materials#r-safety', '@lab/ws/materials#r-table']]);
  const lookup = M.materialLookupFrom(() => L.lib.docs('worksheet'));
  check('lookup by lasting name and by id; unknown sheet or material → null', [
    M.resolveMaterial('@lab/ws/materials#r-table', lookup)?.resource.name, M.resolveMaterial(`${mats.id}#r-safety`, lookup)?.resource.name,
    M.resolveMaterial('@lab/ws/none#r-table', lookup), M.resolveMaterial('@lab/ws/materials#r-none', lookup)
  ], ['Reference table', 'Safety card', null, null]);
}

/* == 4. Prüfungen ================================================================================================================== */
{
  const run = (mutate) => {
    const doc = clone(LAB);
    mutate(doc);
    const lp = empty(`lab-rule-${Math.random().toString(36).slice(2, 8)}`);
    const plan = M.planImport(lp, doc);
    if ('error' in plan) return plan.error;
    return M.layerProblems(lp, plan).filter((i) => i.code !== 'layer.mediaNoFile');
  };
  const one = (mutate) => { const r = run(mutate); return typeof r === 'string' ? r : r.map((i) => [i.code, i.weight]); };
  check('findingNoStatement: a choice finding without a statement (should)', one((d) => { delete d.worksheets[1].findings[2].statement; }), [['workspace.findingNoStatement', 'should']]);
  check('findingNoStatement: also a yes/no question behind a text finding', one((d) => { const f = d.worksheets[1].findings[0]; f.type = 'text'; delete f.statementIfRight; delete f.statementIfWrong; }), [['workspace.findingNoStatement', 'should']]);
  check('…but not a number finding without a statement', one((d) => { delete d.worksheets[1].findings[1].statement; }), []);
  check('statementPlaceholder: an unknown {{…}} (must)', one((d) => { d.worksheets[1].findings[1].statement = 'About {{valu}} and {{finding:f-none}}.'; }), [['workspace.statementPlaceholder', 'must']]);
  check('materialUnknown: an unknown shared material in "uses" (must)', one((d) => { d.worksheets[1].phases[0].tasks[0].uses.push('@lab/ws/materials#r-none'); }), [['workspace.materialUnknown', 'must']]);
  check('materialUnknown: {{material:x}} of nothing in a text (must)', one((d) => { d.worksheets[1].phases[0].tasks[0].content[0].text = 'See {{material:r-nowhere}}.'; }), [['workspace.materialUnknown', 'must']]);
  check('materialUnknown: a shared sheet that is not in the base', one((d) => { d.worksheets[2].phases[0].tasks[0].uses = ['@lab/ws/gone#r-safety']; }), [['workspace.materialUnknown', 'must']]);
  check('imageNoAlt: a method illustration without alt (should)', one((d) => { delete d.worksheets[1].methods[0].images[0].alt; }), [['workspace.imageNoAlt', 'should']]);
  check('imageNoAlt: the cover without alt', one((d) => { delete d.worksheets[1].brief.alt; }), [['workspace.imageNoAlt', 'should']]);
  check('an image that points nowhere is layer.linkGone (must)', one((d) => { d.worksheets[1].phases[0].tasks[0].image = '@lab/m/none'; }), [['layer.linkGone', 'must']]);
  const texts = run((d) => { delete d.worksheets[1].findings[2].statement; d.worksheets[1].phases[0].tasks[0].uses.push('@lab/ws/materials#r-none'); delete d.worksheets[1].brief.alt; d.worksheets[1].findings[1].statement = '{{x}}'; });
  check('every message in words — no raw key, no {placeholder}', typeof texts === 'string' ? texts : texts.every((i) => !/worldChecks\.|\{\w+\}/.test(i.message.replace(/\{\{x\}\}/g, ''))), true);
  check('the brief is named as such in a message', typeof texts === 'string' ? texts : texts.some((i) => i.code === 'workspace.imageNoAlt' && /the brief/.test(i.message)), true);
  check('every lab code has a level; the editor gets the same problems (labProblems is the one implementation)', [M.LAB_CODES.every((c) => ['must', 'should', 'info'].includes(M.LEVEL_OF[c])), M.labProblems(ore.ws, { lookup: M.materialLookupFrom(() => L.lib.docs('worksheet')) }).length], [true, 0]);
}

/* == 5. Aussagen ================================================================================================================== */
const W = ore.plan;
{
  let pos;
  pos = answer(W, pos, 't-look', 'f-sep', WRONG, 'true', 1);
  let st = M.readWorkspaceState(pos);
  const wrong = M.statementOf(W, st, 'f-sep');
  check('wrong yes/no answer: the notebook says the CORRECT, qualified conclusion (statementIfWrong), the own answer kept apart', [wrong.text.startsWith('Correction:'), wrong.grade, wrong.given, st.submissions.get('f-sep').text], [true, 'wrong', 'true', 'true']);
  const right = M.statementOf(W, M.readWorkspaceState(answer(W, undefined, 't-look', 'f-sep', RIGHT, 'false', 1)), 'f-sep');
  check('right answer: statementIfRight, no "your answer" line', [right.text.startsWith('Magnetic separation only'), right.given], [true, undefined]);
  pos = answer(W, pos, 't-mass', 'f-mass', RIGHT, '36', 2);
  st = M.readWorkspaceState(pos);
  check('{{value}} = the checked value with its unit', M.statementOf(W, st, 'f-mass').text, 'The 50 g sample contains about 36 g of iron (72 % of its mass).');
  pos = answer(W, pos, 't-metal', 'f-metal', WRONG, 'copper', 3);
  st = M.readWorkspaceState(pos);
  const metal = M.statementOf(W, st, 'f-metal');
  check('{{finding:id}} filled, {{material:…}} kept for the view (a link), the wrong choice only as "your answer"', [metal.text, metal.given],
    ['The ore yields iron — about 36 g from this sample, see {{material:@lab/ws/materials#r-table}}.', 'copper']);
  check('a finding without any statement: null (the old "name: value" stays)', M.statementOf(river.plan, M.readWorkspaceState(undefined), 'none'), null);
  check('templates: wrong → IfWrong ?? statement ?? IfRight; right → IfRight ?? statement; none → statement ?? IfRight', [
    M.statementTemplate({ statement: 's', statementIfWrong: 'w' }, 'wrong'), M.statementTemplate({ statementIfRight: 'r' }, 'wrong'), M.statementTemplate({ statement: 's', statementIfRight: 'r' }, 'right'), M.statementTemplate({ statementIfRight: 'r' }, null)
  ], ['w', 'r', 'r', 'r']);
  check('fillStatement: unknown names stay as written (the check reports them)', M.fillStatement('{{value}} {{finding:x}} {{other}}', 'V', () => null, '…'), 'V … {{other}}');
  check('materialPlain: {{material:id}} → its name (print), unknown kept', M.materialPlain('see {{material:a}} and {{material:b}}', (id) => (id === 'a' ? 'Table A' : null)), 'see Table A and {{material:b}}');
}

/* == 6. Orientierung =============================================================================================================== */
{
  const st0 = M.readWorkspaceState(undefined);
  const look = M.orientationOf(W, st0, 't-look');
  check('t-look: authored known and why; "what we find out" derived from its finding', [look.known !== undefined, look.facts.length, look.discover, look.discoverFindings, look.why !== undefined], [true, 0, undefined, ['What the magnet does'], true]);
  const pos = answer(W, undefined, 't-look', 'f-sep', RIGHT, 'false', 1);
  const st1 = M.readWorkspaceState(M.mergePosition(pos, M.positionDone(W, pos, 't-look', 2)));
  const mass = M.orientationOf(W, st1, 't-mass');
  check('t-mass: "what we know" derived from the verified finding it needs — as its statement', [mass.facts.map((f) => [f.finding, f.ready]), mass.facts[0].text.startsWith('Magnetic separation only'), mass.discover], [[['f-sep', true]], true, 'The mass of iron in the 50 g sample.']);
  const metal = M.orientationOf(W, st0, 't-metal');
  check('t-metal: needs a TASK → the findings of that task (not yet checked: named, not ready)', metal.facts.map((f) => [f.finding, f.ready, f.text]), [['f-mass', false, 'Iron in the sample']]);
  check('an old sheet or a task with nothing to say: null (no empty boxes)', [M.orientationOf(river.plan, st0, 'none'), M.orientationOf({ ...river.plan, ws: { ...river.ws, extended: false } }, st0, 't-ph')], [null, null]);
}

/* == 7. Ansichten ================================================================================================================== */
{
  const ctxValue = (lib) => ({ lib, name: 'Lab', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
  const flows = new Map();
  const memStore = (ws) => M.positionStore(ws, (flow) => flows.get(flow), (pos) => flows.set(pos.flow, M.mergePosition(flows.get(pos.flow), pos)), () => 1000 + flows.size);
  const wrap = (node, store = null, framed = true) => draw(h(M.InFullFrame.Provider, { value: framed }, h(M.CogitaContext.Provider, { value: ctxValue(L.lib) }, h(M.OpenStoreContext.Provider, { value: store }, node))));
  const st0 = M.readWorkspaceState(undefined);

  const intro = wrap(h(M.IntroView, { ws: ore.ws, seen: false, onStart: () => undefined }));
  check('introduction: one page — cover (with alt as the medium has no file: its name), title, role, context with the material link, objective, success, constraints, start',
    [okHtml(intro), /data-wsp-intro="first"/.test(intro), /data-wsp-picture=/.test(intro), /data-wsp-role/.test(intro), /data-wsp-material-links="1"/.test(intro), /data-wsp-objective/.test(intro), /data-wsp-success="2"/.test(intro), /data-wsp-constraints="1"/.test(intro), /data-wsp-intro-start/.test(intro), count(intro, '<details')],
    ['ok', true, true, true, true, true, true, true, true, 0]);
  check('the material link shows the material’s name, not its reference', [intro.includes('Safety card'), intro.includes('{{material:')], [true, false]);

  const sheetDoc = M.readWorksheet(ore.id, L.lib.docs('worksheet').find((d) => d.id === ore.id).data);
  const sh = (store) => wrap(h(M.WorkspaceShell, { worksheet: sheetDoc, mode: 'learn', learner: null }), store);
  check('the shell renders (cards load lazily) — intro decisions are tested on the parts below', okHtml(sh(memStore('x'))), 'ok');

  const progress = M.workspaceProgress(W, st0);
  const list = (store, last = null) => wrap(h(M.TaskList, { plan: W, whole: W, state: st0, progress, keep: true, ignoreLocks: false, onOpen: () => undefined, onResult: () => undefined, last }), store);
  const map = list(memStore(ore.ws.ref ?? ore.id));
  const nodes = [...map.matchAll(/data-wsp-map-node="([^"]+)"/g)].map((m) => m[1]);
  check('task map first: every task and the result as nodes, edges = only direct steps (a chain: look → mass → metal → result, no shortcut arrows), the switch to the list', [okHtml(map), M.hasMap(ore.ws), nodes, count(map, 'data-wsp-map-edge='), /data-wsp-view="map"/.test(map), count(map, 'data-wsp-fold="phase:')],
    ['ok', true, ['t-look', 't-mass', 't-metal', '~deliverable'], 3, true, 0]);
  {
    const e = (from, to) => ({ from, to });
    const keys = (list) => M.withoutShortcuts(list).map((x) => `${x.from}>${x.to}`).sort();
    check('shortcut arrows dropped: 1→2→3, 1→4, 3+4→5 keeps 1→2 and 1→4, drops 1→5 and 2→5', keys([e('1', '2'), e('2', '3'), e('1', '4'), e('3', '5'), e('4', '5'), e('1', '5'), e('2', '5')]),
      ['1>2', '1>4', '2>3', '3>5', '4>5']);
    check('shortcut arrows: a cycle does not loop forever, independent edges stay', keys([e('a', 'b'), e('b', 'a'), e('c', 'd')]), ['a>b', 'b>a', 'c>d']);

    /* Die Zeichnung (mapLayout.ts), an Formen wie in den Laboren: keine Linie hinter einer Karte, eigene Anschlüsse, Start über der ersten Verwendung. */
    const E = (s) => s.split(' ').map((p) => { const [a, b] = p.split('>'); return e(a, b); });
    const O = (rowMax) => ({ nodeW: 152, nodeH: 64, gapX: 16, gapY: 44, pad: 10, rowMax });
    const labA = [['1', '2', '3', '4', '5', '6', '7', '8', '9'], E('1>8 2>8 3>8 2>4 8>4 4>5 5>6 7>6 6>9 3>5')];
    const labC = [['1', '2', '3', '4', '5', '6', '7', '8', '9', 'R'], E('1>4 1>5 1>6 1>8 2>4 2>5 2>8 3>6 3>8 7>8 7>6 4>9 5>9 6>9 8>9 4>R 9>R 5>R')];
    const wide = [[...Array.from({ length: 17 }, (_, i) => `t${i + 1}`), 'a', 'b', 'R'], E(`${Array.from({ length: 17 }, (_, i) => `t${i + 1}>R`).join(' ')} a>b b>R`)];
    /* Liegt ein Stück einer Linie (zwischen ihren Punkten, als Gerade genähert) über einer Karte, die weder Anfang noch Ende ist? */
    const behind = (L) => {
      const hits = [];
      for (const ed of L.edges) for (let i = 1; i < ed.points.length; i += 1) {
        const p = ed.points[i - 1]; const q = ed.points[i];
        for (let s = 1; s < 20; s += 1) {
          const x = p.x + ((q.x - p.x) * s) / 20; const y = p.y + ((q.y - p.y) * s) / 20;
          for (const [id, b] of L.pos) if (id !== ed.from && id !== ed.to && x > b.x + 2 && x < b.x + 150 && y > b.y + 2 && y < b.y + 62) hits.push(`${ed.from}>${ed.to}@${id}`);
        }
      }
      return [...new Set(hits)];
    };
    for (const [name, [ids, edges], rowMax] of [['lab A', labA, 4], ['lab A phone', labA, 2], ['lab C', labC, 4], ['lab C phone', labC, 2], ['17 + chain', wide, 4], ['17 + chain phone', wide, 2]]) {
      const L = M.layoutMap(ids, edges, O(rowMax));
      check(`map drawing ${name}: every task placed, no line runs behind a card, no two cards overlap`, [L.pos.size, behind(L), [...L.pos].some(([a, p]) => [...L.pos].some(([b, q]) => a !== b && Math.abs(p.x - q.x) < 152 && Math.abs(p.y - q.y) < 64))], [ids.length, [], false]);
    }
    const A = M.layoutMap(...labA, O(4));
    check('map drawing lab A: only direct steps (2→4, 3→5 are shortcuts), no crossings', [A.edges.map((x) => `${x.from}>${x.to}`).sort(), A.crossings], [['1>8', '2>8', '3>8', '4>5', '5>6', '6>9', '7>6', '8>4'], 0]);
    /* L15 (2026-12-14) — umgekehrt: jede Aufgabe ohne Voraussetzung steht in der obersten Reihe, auch 7 (früher direkt über 5). */
    check('map drawing lab A: every start task (1, 2, 3, 7) stands in the top row — 7 no longer pulled down beside 5', [['1', '2', '3', '7'].map((id) => A.pos.get(id).y), A.pos.get('7').y < A.pos.get('5').y], [[10, 10, 10, 10], true]);
    const into8 = A.edges.filter((x) => x.to === '8').map((x) => x.points.at(-1).x);
    check('map drawing: lines into one card arrive at separate points, ordered like their sources', [new Set(into8).size, ['1', '2', '3'].map((s) => A.edges.find((x) => x.from === s && x.to === '8').points.at(-1).x).every((x, i, xs) => i === 0 || xs[i - 1] < x)], [3, true]);
    const W = M.layoutMap(...wide, O(4));
    const lanes = new Set(W.edges.filter((x) => x.to === 'R').flatMap((x) => x.points.slice(1, -1).map((p) => Math.round(p.x) + ':' + Math.round(p.y))));
    const rows = new Set([...W.pos.values()].map((p) => p.y)).size;
    check('map drawing, 17 tasks into the result: lines to the same card share one trunk per row (no ribbon)', lanes.size <= 2 * rows, true);
    const loose = M.layoutMap([...Array.from({ length: 15 }, (_, i) => `x${i}`), 'p', 'q'], E('p>q'), O(4));
    const gridY = [...new Set(Array.from({ length: 15 }, (_, i) => loose.pos.get(`x${i}`).y))];
    check('map drawing: tasks without any link stand as a centred grid above the linked ones (4 per row), the map no wider than the grid',
      [gridY.length, Math.max(...gridY) < loose.pos.get('p').y, loose.width, Math.round(loose.pos.get('x12').x + 152 / 2 + loose.pos.get('x14').x + 152 / 2) === Math.round(loose.width)],
      [4, true, 10 * 2 + 4 * 152 + 3 * 16, true]);
  }
  check('node states: first ready, the rest locked (lock glyph), the selected one’s card with orientation and "open"', [
    [...map.matchAll(/data-wsp-map-node="[^"]+" data-wsp-task-state="([^"]+)"/g)].map((m) => m[1]), /data-wsp-map-card="t-look"/.test(map), /data-wsp-orient=""/.test(map), /data-wsp-map-open="t-look"/.test(map)
  ], [['available', 'locked', 'locked', 'locked'], true, true, true]);
  const back = list(memStore(ore.ws.ref ?? ore.id), 't-metal');
  check('back from a task: that task is selected again; a locked one says what is missing and what first', [/data-wsp-map-card="t-metal"/.test(back), /data-wsp-reason=/.test(back), /data-wsp-do-first/.test(back)], [true, true, true]);
  const listStore = memStore('list-pref');
  listStore.put('view', 'list');
  const asList = list(listStore);
  check('the list stays available — chosen once, remembered (group "view")', [/data-wsp-view="list"/.test(asList), count(asList, 'data-wsp-fold="phase:'), count(asList, 'data-wsp-map-node=')], [true, 2, 0]);
  const svgW = Number(/<svg class="wsp-map-canvas" width="(\d+(?:\.\d+)?)"/.exec(map)?.[1] ?? 0);
  check('narrow screens: the map is drawn at its own size in a scrolling box (no squeeze), nodes 88 px tall (three title lines + the start mark)', [/class="wsp-map"/.test(map), svgW > 0, /<foreignObject[^>]*height="88"/.test(map)], [true, true, true]);
  check('river (one task, only an edge into the result): no map, the list as before', [M.hasMap(river.ws), /data-wsp-map=/.test(wrap(h(M.TaskList, { plan: river.plan, whole: river.plan, state: st0, progress: M.workspaceProgress(river.plan, st0), keep: true, ignoreLocks: false, onOpen: () => undefined })))], [false, false]);

  const ctx = (plan, pos) => ({ whole: plan, shown: plan, mode: 'learn', learner: null, position: pos, state: M.readWorkspaceState(pos), write: () => undefined, keep: false, ignoreLocks: false, cards: [], openTask: () => undefined, openTab: () => undefined, toList: () => undefined });
  const task = wrap(h(M.TaskRun, { ctx: ctx(W, undefined), task: M.planOf(W, 't-look') }));
  check('a task: its image, its orientation (known · find out · why), the material link in its text, no old "inputs" box', [okHtml(task), /class="wsp-picture wsp-task-image"/.test(task), /data-wsp-orient-known/.test(task), /data-wsp-orient-discover/.test(task), /data-wsp-orient-why/.test(task), /data-wsp-material-links/.test(task), /class="wsp-inputs"/.test(task)],
    ['ok', true, true, true, true, true, false]);
  const metalTask = wrap(h(M.TaskRun, { ctx: { ...ctx(W, undefined), ignoreLocks: true }, task: M.planOf(W, 't-metal') }));
  check('an image-only content item is drawn as a figure', [okHtml(metalTask), /data-wsp-picture="[^"]+"/.test(metalTask)], ['ok', true]);

  let pos = answer(W, undefined, 't-look', 'f-sep', WRONG, 'true', 1);
  const added = wrap(h(M.AddedCard, { plan: W, state: M.readWorkspaceState(pos), finding: 'f-sep', onOpen: () => undefined }));
  check('"added to your notebook" after a wrong answer: the correct statement, the own answer small, a way to the notebook', [okHtml(added), /data-wsp-added="f-sep"/.test(added), /data-wsp-added-statement/.test(added), added.includes('Correction:'), /data-wsp-given/.test(added), /data-wsp-added-open/.test(added)],
    ['ok', true, true, true, true, true]);
  pos = M.mergePosition(pos, M.positionDone(W, pos, 't-look', 2));
  pos = answer(W, pos, 't-mass', 'f-mass', RIGHT, '36', 3);
  const nb = wrap(h(M.Notebook, { plan: W, state: M.readWorkspaceState(pos), onOpenTask: () => undefined }));
  check('notebook: a clean list of statements, the wrong answer only as a small line, details behind ⓘ, no "submitted | checked" columns in sight', [
    okHtml(nb), count(nb, 'data-wsp-statement'), nb.includes('Correction:'), count(nb, 'data-wsp-given'), count(nb, 'data-wsp-note-more'), /<details class="wsp-note-more"[^>]*open/.test(nb), /data-wsp-differs="true"/.test(nb)
  ], ['ok', 2, true, 1, 3, false, true]);
  const meth = wrap(h(M.MethodsTab, { plan: W, cards: [], learner: null, onOpenTask: () => undefined }));
  check('methods: illustrations (graphic) and an icon for the kind; the towers stay a separate line', [okHtml(meth), /data-wsp-method-images="1"/.test(meth), /data-wsp-method-towers="1"/.test(meth)], ['ok', true, true]);
  const res = wrap(h(M.ResourcesTab, { plan: river.plan, state: st0, avail: M.resourceAvailability(river.ws, st0.done), onOpenTask: () => undefined }));
  check('resources: shared materials marked with their origin; the kind is an icon (its word in the tooltip)', [okHtml(res), count(res, 'data-wsp-shared='), /class="wsp-kind" title="reference"/.test(res)], ['ok', 2, true]);
}

/* == 8. Druck ======================================================================================================================= */
{
  const paper = M.workspacePrint(ore.sheet, W);
  const t0 = paper.phases[0].tasks[0];
  const t2 = paper.phases[1].tasks[0];
  check('sheet: cover in the brief, task image, orientation, image item, method illustration', [paper.brief.image?.alt, t0.image?.alt, t0.orient?.why !== undefined, t2.items[0].kind === 'text' && t2.items[0].image !== undefined, paper.methods[0].images?.length],
    ['A fist-sized grey ore on a white lab bench', 'The grey ore, close up', true, true, 1]);
  check('sheet: statements with a gap instead of the value; {{material}} → its name', [paper.notebook.find((f) => f.id === 'f-mass').statement, paper.notebook.find((f) => f.id === 'f-metal').statement],
    ['The 50 g sample contains about __________ of iron (72 % of its mass).', 'The ore yields __________ — about [Iron in the sample] from this sample, see Reference table.']);
  const key = M.workspaceKey(ore.sheet, W);
  const kf = (id) => key.findings.find((f) => f.id === id);
  check('key: the statement with the key value; the wrong-answer framing where it differs', [kf('f-mass').statement, kf('f-sep').statement?.startsWith('Magnetic'), kf('f-sep').statementIfWrong?.startsWith('Correction:')],
    ['The 50 g sample contains about 36 g of iron (72 % of its mass).', true, true]);
  const old = await load(SAMPLE, 'lab-old');
  const plain = old.sheets.map((s) => M.workspacePrint(s.sheet, s.plan)).filter((p) => p.extended).flatMap((p) => p.phases.flatMap((ph) => ph.tasks.filter((k) => k.image !== undefined || k.orient !== undefined)));
  check('the four domains print without images or orientation (they have none)', plain.length, 0);
}

/* == 9. Gesehen, Karte/Liste: kleine Stellen, zwei Geräte ========================================================================== */
{
  const flowsA = new Map();
  const flowsB = new Map();
  const dev = (flows, at) => M.positionStore('lab/ws/ore', (f) => flows.get(f), (p) => flows.set(p.flow, M.mergePosition(flows.get(p.flow), p)), () => at);
  const A = dev(flowsA, 100);
  const B = dev(flowsB, 200);
  check('first visit: the introduction is not seen yet', A.get('intro'), null);
  A.put('intro', 'seen');
  B.put('view', 'list');
  check('"intro seen" and the view are each their own small position (never worksheet:<id>)', [[...flowsA.keys()], [...flowsB.keys()]], [['wsopen:lab/ws/ore:intro'], ['wsopen:lab/ws/ore:view']]);
  const merged = new Map(flowsA);
  for (const [k, v] of flowsB) merged.set(k, M.mergePosition(merged.get(k), v));
  const C = M.positionStore('lab/ws/ore', (f) => merged.get(f), () => undefined);
  check('two devices merge per key: the other device sees the intro as seen and the list chosen', [C.get('intro')?.key, C.get('view')?.key], ['seen', 'list']);
  check('reload: the same answers from the stored positions (JSON round trip)', M.readOpen(JSON.parse(JSON.stringify(merged.get('wsopen:lab/ws/ore:intro')))).key, 'seen');
}

/* == 11. L14–L19: Platzhalter in jedem Text, Zahlen in der Sprache, Einstiege oben, Material an der Frage ======================== */
{
  const MAT = '{{material:@lab/ws/materials#r-safety}}';
  const GONE = '{{material:@lab/ws/none#r-x}}';
  const BOGUS = '{{bogus}}';
  const all = `${MAT} ${GONE} ${BOGUS}`;
  const doc = clone(LAB);
  const o = doc.worksheets.find((w) => w.ref === '@lab/ws/ore');
  o.brief.objective = `Decide the metal ${all}`;
  o.brief.constraints = [`Wear gloves, see ${all}.`];
  o.brief.success = [`Named with its share ${all}`];
  const look = o.phases[0].tasks[0];
  look.text = `Task text ${all}`;
  look.hints = [`Hint ${all}`];
  look.orient = { known: `Known ${all}`, discover: `Discover ${all}`, why: `Why ${all}` };
  look.content.push({ text: `Feedback ${all}`, role: 'feedback' });
  o.methods[0].text = `Method ${all}`;
  o.deliverable.text = `Result ${all}`;
  o.deliverable.model = `Model ${all}`;
  o.phases[1].tasks[0].content[2].text = `Conclusion ${all}`;
  o.findings[1].statement = `About {{value}} of iron, see ${MAT}.`;
  /* Die Einfuhr hält so ein Dokument an (must) — die Ansichten bekommen den Raum darum unmittelbar (dieselben Leser wie beim Öffnen). */
  const X = { lib: L.lib };
  const lookup = M.materialLookupFrom(() => L.lib.docs('worksheet'));
  const xws = M.withMaterials(M.readWorkspace(ore.id, o), lookup);
  const xo = { ws: xws, plan: M.planWorkspace(xws, ore.look) };
  const probs = M.labProblems(xo.ws, { lookup });
  const where = (code) => [...new Set(probs.filter((p) => p.code === code).map((p) => p.at))].sort();
  const methodId = xo.ws.methods[0].id;
  check('validator: an unknown {{…}} is reported in EVERY field — brief lists, orientation, hints, content, feedback, methods, result, conclusion (statementPlaceholder, must)',
    [where('workspace.statementPlaceholder'), probs.filter((p) => p.code === 'workspace.statementPlaceholder').every((p) => p.level === 'must' && p.ids.includes('{{bogus}}'))],
    [['', '~deliverable', methodId, 't-look', 't-metal'].sort(), true]);
  check('validator: an unresolvable {{material:@sheet#id}} is reported in every field (materialUnknown); the resolvable one is not', [where('workspace.materialUnknown'), probs.some((p) => p.ids.includes('@lab/ws/materials#r-safety'))],
    [['', '~deliverable', methodId, 't-look', 't-metal'].sort(), false]);
  check('validator: {{value}} counts only in a statement; {{finding:<known>}} anywhere', [
    M.labProblems({ ...xo.ws, methods: [{ ...xo.ws.methods[0], text: 'See {{value}} and {{finding:f-mass}}' }] }).filter((p) => p.code === 'workspace.statementPlaceholder' && p.at === methodId).map((p) => p.ids)
  ], [[['{{value}}']]]);
  check('validator: the import preview (layerProblems) reports the same two codes for the brief', (() => {
    const lp = empty('lab-ph-import');
    const plan = M.planImport(lp, clone(doc));
    if ('error' in plan) return plan.error;
    const found = M.layerProblems(lp, plan).filter((i) => i.code.startsWith('workspace.'));
    return [...new Set(found.map((i) => i.code))].sort();
  })(), ['workspace.materialUnknown', 'workspace.statementPlaceholder']);

  /* Der Renderer, an jedem Feld (markupOf zählt jedes Feld auf, das gezeigt wird): ein Chip mit dem Namen, nie Klammern. */
  const names = (id) => M.resourcesOf(xo.ws).find((r) => r.id === id)?.name ?? null;
  const fields = M.markupOf(xo.ws).filter((m) => m.text.includes(MAT));
  const viewed = fields.map((m) => M.viewMarkup(m.text, names));
  check(`renderer: ${fields.length} texts naming a shared material (with an unknown one and a typo beside it) — every one shows the material as a link with its title, the unknown one and the typo as nothing, never braces`,
    [fields.length >= 13, viewed.every((v) => !v.includes('{{') && !v.includes('}}')), viewed.every((v) => v.includes('[Safety card](#wsp-material:%40lab%2Fws%2Fmaterials%23r-safety)'))],
    [true, true, true]);
  check('renderer: plain mode (a line without markup) names the material; {{finding:x}} without a value → "…"', [M.viewMarkup(`see ${MAT} ${GONE}{{bogus}}`, names, 'plain'), M.viewMarkup('{{finding:f-mass}} g', names)], ['see Safety card ', '… g']);
  check('renderer: a text without {{ is returned unchanged (old sheets: same object)', (() => { const t = 'Plain *text* with {braces}.'; return M.viewMarkup(t, names) === t; })(), true);

  const ctxValue = (lib) => ({ lib, name: 'Lab', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' });
  const wrapX = (node) => draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(X.lib) }, h(M.OpenStoreContext.Provider, { value: null }, node))));
  const clean = (html) => [okHtml(html), html.includes('{{'), (html.match(/href="#wsp-material:/g) ?? []).length > 0];
  const intro = wrapX(h(M.IntroView, { ws: xo.ws, seen: true, onStart: () => undefined }));
  check('view: the introduction — objective, constraints ("Warunki") and success show the material chip, no braces', [...clean(intro), (intro.match(/href="#wsp-material:/g) ?? []).length], ['ok', false, true, 4]);
  const brief = wrapX(h(M.BriefView, { ws: xo.ws }));
  check('view: the brief tab (folds) — the same', clean(brief), ['ok', false, true]);
  const ctxX = (pos) => ({ whole: xo.plan, shown: xo.plan, mode: 'learn', learner: null, position: pos, state: M.readWorkspaceState(pos), write: () => undefined, keep: false, ignoreLocks: true, cards: [], openTask: () => undefined, openTab: () => undefined, toList: () => undefined });
  const hinted = M.positionHint(xo.plan, undefined, M.hintEvent('t-look', 1), 1, xo.ws.ref);
  const taskHtml = wrapX(h(M.TaskRun, { ctx: ctxX(hinted), task: M.planOf(xo.plan, 't-look') }));
  check('view: a task — its text, the opened hint and the orientation (known · discover · why) show chips, no braces', [...clean(taskHtml), /data-worksheet-hints="1"/.test(taskHtml), /data-wsp-orient-why/.test(taskHtml)], ['ok', false, true, true, true]);
  const meth = wrapX(h(M.MethodsTab, { plan: xo.plan, cards: [], learner: null, onOpenTask: () => undefined }));
  check('view: methods — no braces', [okHtml(meth), meth.includes('{{')], ['ok', false]);
  let pos = answer(xo.plan, undefined, 't-mass', 'f-mass', RIGHT, '36', 2);
  const nbX = wrapX(h(M.Notebook, { plan: xo.plan, state: M.readWorkspaceState(pos), onOpenTask: () => undefined }));
  check('view: notebook statement with {{value}} and a material — chip, no braces', clean(nbX), ['ok', false, true]);

  /* Material an der Frage (L18/L19). */
  const chips = wrapX(h(M.MaterialChips, { ids: ['r-sample', '@lab/ws/materials#r-table', 'r-none'], ws: xo.ws }));
  check('question card: a "Materials" chip row — one button per known material (unknown ids skipped), each opens a dialog, nothing else changes', [okHtml(chips), (chips.match(/data-wsp-q-material=/g) ?? []).length, /aria-haspopup="dialog"/.test(chips), /data-wsp-q-materials="2"/.test(chips)], ['ok', 2, true, true]);
  check('question card: no materials → no row', wrapX(h(M.MaterialChips, { ids: [], ws: xo.ws })), '');
  const lookPlan = M.planOf(xo.plan, 't-look');
  const runHtml = wrapX(h(M.TaskRun, { ctx: ctxX(undefined), task: lookPlan }));
  check('task run: the current question carries the task\'s materials as chips (no scrolling back up)', [/data-wsp-q-materials="2"/.test(runHtml), (runHtml.match(/data-wsp-q-material=/g) ?? []).length], [true, 2]);
  const usesDoc = clone(LAB);
  usesDoc.worksheets.find((w) => w.ref === '@lab/ws/ore').phases[0].tasks[0].content[1].uses = ['r-sample'];
  const U = await load(usesDoc, 'lab-uses');
  const uo = U.by('lab/ws/ore');
  const item = M.tasksOf(uo.ws).find((k) => k.id === 't-look').content.find((c) => c.kind === 'question');
  check('"uses" on a question item: read, written back, round trip lossless', [item.uses, M.workspaceJson(uo.ws).phases[0].tasks[0].content[1].uses, JSON.stringify(M.readWorkspace('x', M.workspaceJson(uo.ws))) === JSON.stringify(M.readWorkspace('x', M.workspaceJson(M.readWorkspace('x', M.workspaceJson(uo.ws)))))], [['r-sample'], ['r-sample'], true]);
  const runU = wrapX(h(M.TaskRun, { ctx: { ...ctxX(undefined), whole: uo.plan, shown: uo.plan }, task: M.planOf(uo.plan, 't-look') }));
  check('"uses" on a question item: only those materials as chips on that card', [(runU.match(/data-wsp-q-material="([^"]+)"/g) ?? [])], [['data-wsp-q-material="r-sample"']]);
  check('"uses" on a question item naming nothing → materialUnknown', (() => { const d = clone(usesDoc); d.worksheets.find((w) => w.ref === '@lab/ws/ore').phases[0].tasks[0].content[1].uses = ['r-nowhere']; return M.labProblems(M.readWorkspace('x', d.worksheets.find((w) => w.ref === '@lab/ws/ore'))).map((p) => [p.code, p.at, p.ids]); })(),
    [['workspace.materialUnknown', 't-look', ['r-nowhere']]]);
  check('without "uses" on items: the export of the original fixture has no "uses" on content items', JSON.stringify(M.workspaceJson(xo.ws).phases.flatMap((ph) => ph.tasks.flatMap((k) => (k.content ?? []).map((c) => c.uses)))).includes('"r-'), false);

  /* Zahlen in der Sprache (L17) — nur die Anzeige; gespeichert und verglichen wird die Zahl. */
  check('numbers: decimal comma in pl and de, dot in en', [M.fmtDecimal(4.5, 'pl'), M.fmtDecimal(0.2, 'de'), M.fmtDecimal(4.5, 'en'), M.fmtDecimal(-0.125, 'pl')], ['4,5', '0,2', '4.5', '-0,125']);
  check('numbers: thousands from 10 000 with a narrow no-break space in pl/de (none below), en as Intl', [M.fmtDecimal(12345.6, 'pl'), M.fmtDecimal(1234.5, 'de'), M.fmtDecimal(1234567, 'de'), M.fmtDecimal(12345, 'en')], ['12 345,6', '1234,5', '1 234 567', '12,345']);
  check('numbers as text in a table: a pure decimal gets the comma and keeps its digits ("0.20" → "0,20"); anything else stays', [M.fmtDecimalText('0.20', 'pl'), M.fmtDecimalText('4.5', 'de'), M.fmtDecimalText('4.5', 'en'), M.fmtDecimalText('50 g', 'pl'), M.fmtDecimalText('v1.2b', 'pl')], ['0,20', '4,5', '4.5', '50 g', 'v1.2b']);
  check('table cells: numbers and decimal strings in the language', [M.cellText(0.2, 'pl'), M.cellText(4.5, 'pl'), M.cellText('4.5', 'pl'), M.cellText(4.5, 'en'), M.cellText('mass', 'pl')], ['0,2', '4,5', '4,5', '4.5', 'mass']);
  const tbl = M.withLang('pl', () => draw(h(M.TableView, { table: { columns: ['c', 'n'], rows: [['a', 0.2], ['b', 4.5]] } })));
  check('a dataset table rendered in Polish shows 0,2 and 4,5 (no dot)', [tbl.includes('<td class="ws-data-value">0,2</td>'), tbl.includes('<td class="ws-data-value">4,5</td>'), tbl.includes('4.5')], [true, true, false]);
  check('{{value}} and finding values in the language: 4,5 g in pl, 4.5 g in en (stored value unchanged)', [
    M.withLang('pl', () => M.findingText({ type: 'number', value: 4.5, unit: 'g', text: '4.5' })), M.findingText({ type: 'number', value: 4.5, unit: 'g', text: '4.5' }),
    M.withLang('pl', () => M.fillStatement('About {{value}}.', M.findingText({ type: 'number', value: 4.5, unit: 'g', text: '4.5' }), () => null))
  ], ['4,5 g', '4.5 g', 'About 4,5 g.']);
  const exp = { values: [4.5], tolerance: 0, relative: false };
  check('answers: "4,5" and "4.5" are both right, "4,6" is not (checkNumber)', [M.checkNumber(exp, '4,5').correct, M.checkNumber(exp, '4.5').correct, M.checkNumber(exp, '4,6').correct, M.parseDecimal('4,5'), M.parseDecimal('4.5')], [true, true, false, 4.5, 4.5]);

  /* Einstiege oben (L15), viele Aufgaben, mehrere Wurzeln, Telefon (2 je Reihe). */
  const e = (from, to) => ({ from, to });
  const E = (str) => str.split(' ').map((p) => { const [a, b] = p.split('>'); return e(a, b); });
  const O = (rowMax) => ({ nodeW: 152, nodeH: 84, gapX: 16, gapY: 44, pad: 10, rowMax });
  const ids12 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'R'];
  const edges12 = E('2>4 3>4 4>5 5>6 1>9 6>9 7>10 10>11 9>11 8>12 11>12 12>R');
  for (const rowMax of [4, 2]) {
    const Lm = M.layoutMap(ids12, edges12, O(rowMax));
    const roots = ['1', '2', '3', '7', '8'];
    const rest = ids12.filter((id) => !roots.includes(id));
    check(`map drawing, 13 nodes, 5 start tasks, ${rowMax} per row: every start task above every other task; no overlap`, [
      Math.max(...roots.map((id) => Lm.pos.get(id).y)) < Math.min(...rest.map((id) => Lm.pos.get(id).y)),
      [...Lm.pos].some(([a, p]) => [...Lm.pos].some(([b, q]) => a !== b && Math.abs(p.x - q.x) < 152 && Math.abs(p.y - q.y) < 84)), Lm.pos.size
    ], [true, false, 13]);
  }
  /* „Hier anfangen": nur offene Einstiege, die verfügbar und nicht erledigt sind — Zeichen + Wort, nicht nur Farbe. */
  const flowsS = new Map();
  const store = M.positionStore('lab/ws/ore', (f) => flowsS.get(f), (p) => flowsS.set(p.flow, M.mergePosition(flowsS.get(p.flow), p)), () => 1);
  const st0 = M.readWorkspaceState(undefined);
  const wrapS = (node) => draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(L.lib) }, h(M.OpenStoreContext.Provider, { value: store }, node))));
  const mapS = (state) => wrapS(h(M.TaskList, { plan: W, whole: W, state, progress: M.workspaceProgress(W, state), keep: true, ignoreLocks: false, onOpen: () => undefined, onResult: () => undefined, last: null }));
  const m0 = mapS(st0);
  check('"Start here": on the open entry task only (t-look), with an icon and the word; locked tasks and the result have none', [
    [...m0.matchAll(/data-wsp-map-node="([^"]+)"[^>]*data-wsp-start="true"/g)].map((x) => x[1]), (m0.match(/data-wsp-start-mark=""/g) ?? []).length, /data-wsp-start-mark=""><svg[^>]*>.*?<\/svg>Start here<\/span>/.test(m0), /data-wsp-start-card=""/.test(m0)
  ], [['t-look'], 1, true, true]);
  let pd = answer(W, undefined, 't-look', 'f-sep', RIGHT, 'false', 1);
  pd = M.mergePosition(pd, M.positionDone(W, pd, 't-look', 2));
  const m1 = mapS(M.readWorkspaceState(pd));
  check('"Start here" disappears once the entry task is done (t-mass is next, but it is not an entry task)', (m1.match(/data-wsp-start-mark=""/g) ?? []).length, 0);
  const freeDoc = clone(LAB);
  freeDoc.worksheets.find((w) => w.ref === '@lab/ws/ore').phases[0].tasks.push({ id: 't-free', title: 'Anytime reading', content: [{ text: 'Read.' }] });
  const F = await load(freeDoc, 'lab-free');
  const fo = F.by('lab/ws/ore');
  const mapF = draw(h(M.InFullFrame.Provider, { value: true }, h(M.CogitaContext.Provider, { value: ctxValue(F.lib) }, h(M.OpenStoreContext.Provider, { value: store },
    h(M.TaskList, { plan: fo.plan, whole: fo.plan, state: st0, progress: M.workspaceProgress(fo.plan, st0), keep: true, ignoreLocks: false, onOpen: () => undefined, onResult: () => undefined, last: null })))));
  check('"Start here" not on a task without any link (it stands in the grid on top, doable any time) — only on the start of a way', [/data-wsp-map-node="t-free"/.test(mapF), [...mapF.matchAll(/data-wsp-map-node="([^"]+)"[^>]*data-wsp-start="true"/g)].map((x) => x[1])], [true, ['t-look']]);
  check('the map keeps the authored numbers (1, 2, 3 on the nodes)', [...m0.matchAll(/<span class="wsp-map-n">(\d+)<\/span>/g)].map((x) => x[1]), ['1', '2', '3']);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
