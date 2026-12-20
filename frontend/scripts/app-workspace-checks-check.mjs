/**
 * 2026-12-13 — COGITA-ARBEITSRÄUME, P3 (documentation/cogita-workspaces/DESIGN.md §8 P3): Import, Export und die Prüfungen der
 * Arbeitsräume — EINE Umsetzung (`layers/layerChecks.ts` über `workspace/`) für die Vorschau des Imports, `check_import` und die
 * Kontrolle der Welt (`get_world_checks`), ohne Browser und ohne Dienst:
 *   1. die vier Fächer (`fixtures/workspace-sample.json`: Physik, Chemie, Geschichte, Literatur) gehen sauber durch — kein
 *      `workspace.*`, kein `layer.*`, nichts blockiert; was absichtlich so ist (unabhängige Aufgaben, Material später offen, eine
 *      Aufgabe nur zum Lesen, eine Frage ohne richtige Antwort, ein Befund mit Wert ohne Frage, `verify: "own"`) meldet nichts;
 *      "workspaces" ist ein anderer Name für "worksheets";
 *   2. Export und wieder herein: dieselben Arbeitsräume, wieder ohne Befund;
 *   3. die kaputte Welt (`fixtures/workspace-broken.json`): jeder Code `workspace.*` genau einmal, mit seiner Stufe; `must` blockiert;
 *   4. neue Verweise (Methoden, Material, Inhalt) ins Leere → `layer.linkGone`, eine fremde gebundene Frage → `layer.otherOwner`,
 *      eine Stelle, deren "work" ein Eintrag der Baza ist → `workspace.passageInvalid`;
 *   5. alte Arkusze (`layers-sample.json`, `layers-broken.json`, `LAYERS_EXAMPLE`): kein `workspace.*`, dieselben Befunde und Stempel;
 *   6. der Dienst (Jint-Bündel, frisch gebaut — `ImportCheck.js` wird nicht geschrieben): `check_import` und `get_world_checks`
 *      finden dasselbe wie die App.
 *
 *   node scripts/app-workspace-checks-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const workspace = await mkdtemp(join(tmpdir(), 'app-workspace-checks-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { worldChecks } from '${app}cogita/worldChecks';
export { exportCourse, exportSetup, planImport, importProblems, nameIn } from '${app}cogita/json';
export { layerProblems, layerFindings, authoredStamp } from '${app}cogita/layers/layerChecks';
export { LAYERS_EXAMPLE } from '${app}cogita/layers/layersFormat';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { feedbackForAi } from '${app}cogita/feedback';
export { readWorkspace, workspaceJson } from '${app}cogita/workspace/workspace';
export { WORKSPACE_CODES, LEVEL_OF } from '${app}cogita/workspace/workspaceGraph';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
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
const codes = (list) => [...new Set(list.map((i) => i.code))].sort();
const ws = (list) => list.filter((i) => i.code.startsWith('workspace.'));
const empty = (name) => new M.CogitaLibrary(new M.MemoryStore(name, `${name}-obszar`), true);
const sample = JSON.parse(await readFile('scripts/fixtures/workspace-sample.json', 'utf8'));
const broken = JSON.parse(await readFile('scripts/fixtures/workspace-broken.json', 'utf8'));
const layersSample = JSON.parse(await readFile('scripts/fixtures/layers-sample.json', 'utf8'));
const layersBroken = JSON.parse(await readFile('scripts/fixtures/layers-broken.json', 'utf8'));
/** Die Codes, die P3 selbst in `layerChecks.ts` rechnet (Rohdaten + Baza), dazu die des Kerns. */
const P3_CODES = ['workspace.passageInvalid', 'workspace.resourceEmpty'];
/* 2026-12-13 (L9) — der kaputte Arkusz hat auch einen Wahl-Befund ohne Aussage (workspace-lab-check prüft die übrigen Labor-Codes). */
const LAB_FIRED = ['workspace.findingNoStatement'];
const ALL_CODES = [...M.WORKSPACE_CODES, ...P3_CODES, ...LAB_FIRED].sort();
const LEVEL = { ...M.LEVEL_OF, 'workspace.passageInvalid': 'must', 'workspace.resourceEmpty': 'should' };

try {
  /* == 1. Vier Fächer, sauber ======================================================================================================= */
  const lib0 = empty('wc-plan');
  const plan = M.planImport(lib0, sample);
  check('sample: plans', 'error' in plan ? plan.error : 'ok', 'ok');
  check('sample: four workspaces, four subjects, each extended', plan.docs.filter((d) => d.kind === 'worksheet').map((d) => [d.data.subject, M.readWorkspace(d.id, d.data).extended]),
    [['physics', true], ['chemistry', true], ['history', true], ['literature', true]]);
  check('sample: import preview — no workspace or layer problem at all', M.layerProblems(lib0, plan).map((i) => `${i.code}: ${i.message}`), []);
  check('sample: nothing blocks the import', M.importProblems(lib0, plan).blocked, []);
  check('sample: the import resolved the bound questions to ids; library works stay as written',
    (() => { const d = plan.docs.find((x) => x.data.subject === 'history').data; return [d.findings.every((f) => !String(f.question).startsWith('@')), d.resources[0].passage.work]; })(), [true, '@lib/charter']);
  {
    const alias = clone(sample);
    alias.workspaces = alias.worksheets;
    delete alias.worksheets;
    const ap = M.planImport(empty('wc-alias'), alias);
    check('"workspaces" is read as "worksheets": the same four docs, the same (empty) problems', 'error' in ap ? ap.error : [ap.docs.filter((d) => d.kind === 'worksheet').map((d) => d.data.name), M.layerProblems(empty('wc-alias2'), ap).length],
      [plan.docs.filter((d) => d.kind === 'worksheet').map((d) => d.data.name), 0]);
    const both = clone(sample);
    both.workspaces = [both.worksheets.pop()];
    const bp = M.planImport(empty('wc-both'), both);
    check('both lists in one document: all docs imported, owners resolve in both', 'error' in bp ? bp.error : [bp.docs.filter((d) => d.kind === 'worksheet').length, M.layerProblems(empty('wc-both2'), bp).length], [4, 0]);
  }
  const made = await M.memoryBase(sample, { libraryId: 'wc-swiat', areaId: 'wc-obszar' });
  check('sample: imports through the app import', 'error' in made ? made.error : 'ok', 'ok');
  check('sample: no import warning', made.warnings ?? [], []);
  const lib = made.writer;
  const { cards } = await lib.cards();
  const report = M.worldChecks(lib, { cards });
  check('world checks: no workspace.* and no layer.* finding on the four domains', report.findings.filter((f) => f.code.startsWith('workspace.') || f.code.startsWith('layer.')).map((f) => `${f.code}: ${f.message}`), []);
  check('check_import (app): the sample has no error', (await M.checkKnowledge(sample)).errors ?? [], []);

  /* == 2. Export und wieder herein ================================================================================================== */
  {
    const out = M.exportCourse(lib, 'Workspaces');
    check('export writes "worksheets" (never "workspaces"), four of them', [out.workspaces === undefined, out.worksheets.length], [true, 4]);
    const fall = out.worksheets.find((w) => w.name === 'Drop test');
    check('export: questions and towers of the new keys as @name, local ids and library works as written',
      [fall.findings.map((f) => f.question), fall.methods[0].towers, fall.phases[0].tasks[1].needs, fall.phases[0].tasks[1].content[1], fall.methods[0].sources[0].work],
      [['@ws/q/fall-t', '@ws/q/fall-g'], ['@ws/t/kinematics'], ['f-t'], { question: '@ws/q/fall-g', finding: 'f-g' }, '@lib/physics-book']);
    const again = await M.memoryBase(out, { libraryId: 'wc-znowu', areaId: 'wc-znowu-obszar' });
    check('re-import of the export into a new base: no error, no workspace/layer finding', 'error' in again ? again.error
      : M.worldChecks(again.writer, { cards: (await again.writer.cards()).cards }).findings.filter((f) => f.code.startsWith('workspace.') || f.code.startsWith('layer.')).length, 0);
    if (!('error' in again)) {
      const out2 = M.exportCourse(again.writer, 'Workspaces');
      const strip = (w) => { const { _authored, ...rest } = w; return rest; };
      check('export → import → export: the same worksheets', JSON.stringify(out2.worksheets.map(strip)), JSON.stringify(out.worksheets.map(strip)));
    }
  }

  /* == 3. Die kaputte Welt: jeder Code einmal ======================================================================================= */
  {
    const blib = empty('wb-plan');
    const bplan = M.planImport(blib, broken);
    check('broken: plans (problems are not plan errors)', 'error' in bplan ? bplan.error : 'ok', 'ok');
    const found = M.layerProblems(blib, bplan);
    check('broken: every workspace.* code fires (and no layer.* problem)', codes(found), ALL_CODES);
    const count = (c) => found.filter((i) => i.code === c).length;
    check('broken: each code exactly once', ALL_CODES.filter((c) => count(c) !== 1), []);
    check('broken: levels as the core gives them (must / should / info)', ALL_CODES.map((c) => [c, found.find((i) => i.code === c)?.weight]), ALL_CODES.map((c) => [c, LEVEL[c]]));
    const msg = (c) => found.filter((i) => i.code === c).map((i) => i.message).join(' | ');
    check('broken: messages name the place and the ids',
      [/t-d → t-e → t-d/.test(msg('workspace.cycle')), /t-nothing/.test(msg('workspace.unknownNeed')), /r-none/.test(msg('workspace.unknownResource')), /m-none/.test(msg('workspace.unknownMethod')),
        /f-ghost/.test(msg('workspace.unknownFinding')), /r-doc/.test(msg('workspace.duplicateId')), /~reserved/.test(msg('workspace.reservedId')), /t-nobody/.test(msg('workspace.findingNoTask')),
        /No value/.test(msg('workspace.findingNoValue')), /f-else/.test(msg('workspace.findingElsewhere')), /f-novalue/.test(msg('workspace.findingUnused')), /Nothing to hand in/.test(msg('workspace.deliverableEmpty')),
        /@wb\/q\/gone/.test(msg('workspace.questionMissing')), /“number”.*“one”/.test(msg('workspace.findingForm')), /Empty task/.test(msg('workspace.taskEmpty')),
        /Lost passage/.test(msg('workspace.passageInvalid')), /Nothing here/.test(msg('workspace.resourceEmpty')), /scale\.m/.test(msg('workspace.findingTake'))], new Array(18).fill(true));
    check('broken: every message and fix is a real text (no raw key)', found.every((i) => !/worldChecks\./.test(i.message) && !/worldChecks\./.test(i.fix) && !/\{\w+\}/.test(i.message)), true);
    check('broken: entity = the workspace by its @name', [...new Set(found.map((i) => i.entity?.name))].sort(), ['@wb/ws/a', '@wb/ws/b']);
    const blocked = M.importProblems(blib, bplan).blocked;
    check('broken: every must blocks the import, should/info do not', [found.filter((i) => i.weight === 'must').every((i) => blocked.includes(i.message)), found.filter((i) => i.weight !== 'must').some((i) => blocked.includes(i.message))], [true, false]);
    const viaMemory = await M.memoryBase(broken);
    check('broken: the memory import refuses it like the app', 'error' in viaMemory, true);
    const ck = await M.checkKnowledge(broken);
    check('check_import (app): the must messages are errors, should/info are warnings', [found.filter((i) => i.weight === 'must').every((i) => ck.errors.includes(i.message)), found.filter((i) => i.weight !== 'must').every((i) => ck.warnings.includes(i.message))], [true, true]);
    const alias = clone(broken); alias.workspaces = alias.worksheets; delete alias.worksheets;
    const ap = M.planImport(empty('wb-alias'), alias);
    check('broken under "workspaces": the same problems', codes(M.layerProblems(empty('wb-alias2'), ap)), ALL_CODES);
  }

  /* == 4. Neue Verweise, fremde Fragen, Stellen der Bibliothek ====================================================================== */
  {
    const bad = clone(sample);
    const fall = bad.worksheets[0];
    fall.methods[0].towers.push('@ws/t/none');
    fall.methods[0].groups.push('ws/no-group');
    fall.methods[0].flows = ['@ws/f/none'];
    fall.resources.push({ id: 'r-photo', name: 'Photo', kind: 'image', media: '@ws/m/none' }, { id: 'r-graph', name: 'Graph', kind: 'diagram', graphic: '@ws/g/none', slides: ['@ws/s/none'] });
    fall.phases[0].tasks[0].content.push({ flow: '@ws/f/none' }, { slides: ['@ws/s/none2'] });
    fall.phases[0].tasks[0].content.push({ question: '@ws/q/tit-v' });
    fall.deliverable.content.push({ question: '@ws/q/ch-date' });
    bad.worksheets[2].resources[0].passage.work = '@ws/t/sources';
    bad.worksheets[2].methods[0].sources.push({ locator: 's. 9' });
    bad.worksheets[3].findings[0].value = { text: 'lines 3–4', passage: { locator: '1-8' } };
    const l = empty('wc-bad');
    const p = M.planImport(l, bad);
    const found = M.layerProblems(l, p);
    const msg = (c) => found.filter((i) => i.code === c).map((i) => i.message).join(' | ');
    check('new links into nothing are layer.linkGone (tower, group, flow, media, graphic, slides of methods, material and content)',
      ['tower @ws/t/none', 'group “ws/no-group”', 'path @ws/f/none', 'media @ws/m/none', 'graphic @ws/g/none', 'slide @ws/s/none', 'slide @ws/s/none2'].map((x) => msg('layer.linkGone').includes(x)), new Array(7).fill(true));
    check('…named once per link (one line per workspace)', found.filter((i) => i.code === 'layer.linkGone').length, 1);
    check('questions of another workspace asked in new content: layer.otherOwner', [/Burette volume used/.test(msg('layer.otherOwner')), /In which year/.test(msg('layer.otherOwner'))], [true, true]);
    check('library passages: a "work" that is a tower of this base, a source without work, an evidence value without work',
      [/Charter.*entry of this base/.test(msg('workspace.passageInvalid')), /Source criticism/.test(msg('workspace.passageInvalid')), /Evidence/.test(msg('workspace.passageInvalid'))], [true, true, true]);
    check('nothing else fires', codes(found), ['layer.linkGone', 'layer.otherOwner', 'workspace.passageInvalid']);
    /* Ein Medium, das es gibt, aber ohne Datei: ein Hinweis wie bei einem Odcinek. */
    const withMedia = clone(sample);
    withMedia.media = [{ ref: '@ws/m/photo', name: 'Photo of the gate', mime: 'image/jpeg', package: 'media/gate.jpg' }];
    withMedia.worksheets[0].resources.push({ id: 'r-photo', name: 'Photo', kind: 'image', media: '@ws/m/photo' });
    const lm = empty('wc-media');
    const pm = M.planImport(lm, withMedia);
    const media = M.layerProblems(lm, pm);
    check('material with a declared media file not attached yet: layer.mediaNoFile (info), never blocks', [codes(media), media[0]?.weight, /material “Photo”/.test(media[0]?.message ?? ''), M.importProblems(lm, pm).blocked.length], [['layer.mediaNoFile'], 'info', true, 0]);
    const mediaId = pm.docs.find((d) => d.kind === 'media').id;
    check('…the ZIP package holds it: nothing; the file cannot be opened: layer.mediaUnreadable (must)', [M.layerProblems(lm, pm, new Map([['media/gate.jpg', 'ok']])).length, codes(M.layerProblems(lm, pm, new Map([[mediaId, 'unreadable']])))], [0, ['layer.mediaUnreadable']]);
  }

  /* == 5. Alte Arkusze bleiben, wie sie waren ======================================================================================= */
  {
    const ls = empty('wc-ls');
    const lp = M.planImport(ls, layersSample);
    check('layers-sample: no workspace.* problem; only the media notes it always had', codes(M.layerProblems(ls, lp)), ['layer.mediaNoFile']);
    const lb = empty('wc-lb');
    const bp = M.planImport(lb, layersBroken);
    check('layers-broken: no workspace.* problem, the same layer.* codes as before',
      codes(M.layerProblems(lb, bp)), ['layer.boundInBaseFlow', 'layer.boundNoBase', 'layer.boundNoGroup', 'layer.boundNoOwner', 'layer.checkpointEmpty', 'layer.checkpointUnlinked', 'layer.linkGone', 'layer.mediaMissing', 'layer.mediaNoFile', 'layer.otherOwner', 'layer.ownerMismatch', 'layer.unlinked', 'story.noNeeds']);
    const le = empty('wc-le');
    const ep = M.planImport(le, M.LAYERS_EXAMPLE);
    check('LAYERS_EXAMPLE: no workspace.* problem', ws(M.layerProblems(le, ep)).length, 0);
    const sheet = lp.docs.find((d) => d.kind === 'worksheet');
    check('layers-sample: the authoring stamp of the old worksheet counts the same groups', Object.keys(sheet.data._authored.groups), ['ls/sila', 'ls/przyspieszenie']);
    check('layers-sample: an old worksheet stays an old worksheet (not extended)', M.readWorkspace(sheet.id, sheet.data).extended, false);
    const fall = plan.docs.find((d) => d.data.subject === 'physics');
    check('a new workspace: the stamp also counts the groups of methods and content questions, the towers of methods',
      [Object.keys(fall.data._authored.groups).sort(), Object.keys(fall.data._authored.towers).length], [['ws/g-from-fall', 'ws/read-table', 'ws/tolerance'], 1]);
  }

  /* == 6. Der Dienst (Jint-Bündel): dasselbe wie die App ============================================================================ */
  {
    /* Ein gespeicherter Arbeitsraum mit Problemen (am Import vorbei, wie ein älterer Stand) — die Kontrolle der Welt findet sie. */
    const fall = lib.docs('worksheet').find((d) => d.data.subject === 'physics');
    const raw = clone(fall.data);
    raw.phases[0].tasks[0].needs = ['f-g'];
    raw.resources.push({ id: 'r-void', name: 'Void' });
    raw.findings.push({ id: 'f-loose', name: 'Loose', type: 'text', task: 't-read', value: 'x' });
    await lib.saveDoc('worksheet', raw, fall.id);
    const here = M.worldChecks(lib, { cards: (await lib.cards()).cards });
    check('world checks (app): the stored workspace shows its problems', codes(ws(here.findings)), ['workspace.cycle', 'workspace.findingUnused', 'workspace.resourceEmpty']);
    const named = M.nameIn(lib);
    const snapshot = {
      library: lib.libraryId, name: 'Workspaces', madeAt: '2026-12-13T10:00:00Z',
      kinds: lib.kinds.filter((k) => !k.id.startsWith('~') && !['question', 'work', 'person'].includes(k.id)).map((k) => ({ id: k.id, name: k.name })),
      entries: lib.entities().filter((e) => lib.isOwn(e.id)).map((e) => ({ id: e.id, kind: e.kinds[0], kinds: e.kinds, ...(typeof lib.entry(e.id)?.data._ref === 'string' ? { ref: lib.entry(e.id).data._ref } : {}), data: Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('_'))) })),
      setup: { course: (await M.exportSetup(lib, 'Workspaces')).course, feedback: M.feedbackForAi(lib, named) }
    };
    const { bundle } = await import(pathToFileURL(join(process.cwd(), 'scripts/import-check-bundle.mjs')).href);
    const fresh = await bundle();
    const ctx = vm.createContext({});
    vm.runInContext('delete globalThis.Intl;', ctx);
    vm.runInContext(fresh.js, ctx);
    const locales = JSON.parse(fresh.locales);
    const there = JSON.parse(await ctx.recreatioWorldChecks(JSON.stringify({ base: snapshot, lang: 'en' }), JSON.stringify(locales)));
    const key = (f) => `${f.code}|${f.weight}|${f.entity?.name ?? ''}|${f.message}`;
    check('server: the workspaces keep their ids', there.restored.missing, 0);
    check('server get_world_checks: the same workspace and layer findings as the app (word for word)',
      there.findings.filter((f) => f.code.startsWith('workspace.') || f.code.startsWith('layer.')).map(key).sort(), here.findings.filter((f) => f.code.startsWith('workspace.') || f.code.startsWith('layer.')).map(key).sort());
    const chkSample = JSON.parse(await ctx.recreatioImportCheck(JSON.stringify({ format: 'knowledge-base', document: sample, lang: 'en' }), JSON.stringify(locales)));
    check('server check_import: the sample has no error', chkSample.messages.filter((m) => m.level === 'error').map((m) => m.text), []);
    const appBroken = await M.checkKnowledge(broken);
    const chkBroken = JSON.parse(await ctx.recreatioImportCheck(JSON.stringify({ format: 'knowledge-base', document: broken, lang: 'en' }), JSON.stringify(locales)));
    const wsLines = (list) => (list ?? []).filter((m) => /Broken lab|Nothing to hand in/.test(m)).sort();
    const level = (r, l) => (r.messages ?? []).filter((m) => m.level === l).map((m) => m.text);
    check('server check_import: the broken file — the same errors and warnings as the app', [wsLines(level(chkBroken, 'error')), wsLines(level(chkBroken, 'warning'))], [wsLines(appBroken.errors), wsLines(appBroken.warnings)]);
    check('server check_import: every must of the broken file is an error there', wsLines(level(chkBroken, 'error')).length >= M.WORKSPACE_CODES.filter((c) => M.LEVEL_OF[c] === 'must').length, true);
    const pl = JSON.parse(await ctx.recreatioImportCheck(JSON.stringify({ format: 'knowledge-base', document: broken, lang: 'pl' }), JSON.stringify(locales)));
    check('server check_import in Polish: the texts are translated', level(pl, 'error').some((m) => /zadania czekają na siebie w kółko/.test(m)), true);
    await lib.saveDoc('worksheet', fall.data, fall.id);
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
