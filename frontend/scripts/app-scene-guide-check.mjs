/**
 * 2026-12-18 — THE SCENE GUIDE CANNOT DRIFT (guide-visuals, section "Scene module" in templates/cogita/grafiki-AI.md, as the MCP
 * serves it from backend/Api/Library/ImportFormats.json — run `node scripts/import-formats.mjs` first).
 *
 *   Every fenced block of the guide that starts with  ```json scene     is a whole drawing: it is read as a scene and runs through
 *                                                     the drawing check of the MCP (recreatioDrawingCheck, phone, every step);
 *                                  ```json question  is a whole question (form "interactive" with sceneTask): the task's own
 *                                                     solution passes its grader (drawingReport), the import check finds nothing,
 *                                                     and its picture runs through the drawing check with the solution state;
 *                                  ```json part      is a fragment: it must parse as JSON.
 *   Also: the five kits and the 17 forms are all there, and the `page` / `knowledge-base` descriptions name the new keys.
 *   2026-12-20 — the same for guide-kits (zestawy-AI.md), where  ```json kit  is a whole kit (nothing wrong with it; the scenes of
 *   the guide may name it), every question with "build" is run (the solution reaches the goal, the untouched scene does not); and
 *   the course `example-scenes` imports without a warning about its scenes, each of them run in time.
 *
 *   node scripts/app-scene-guide-check.mjs
 */

import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-scene-guide-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { drawingOf } from '${app}pages/motion/drawing';
export { drawingReport, interactiveImportWarnings } from '${app}cogita/interactiveCheck';
export { recreatioDrawingCheck } from '${app}importCheck/server';
export { kitProblems } from '${app}pages/motion/scene/kitCheck';
export { withKitsEverywhere, kitLookup } from '${app}pages/motion/scene/kitRefs';
export { checkImport } from '${app}importCheck/registry';
export { planImport } from '${app}cogita/json';
export { CogitaLibrary } from '${app}cogita/store';
export { MemoryStore } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const doc = JSON.parse(await readFile(join(process.cwd(), '../backend/Api/Library/ImportFormats.json'), 'utf8'));
  const format = (id) => {
    const f = doc.formats.find((x) => x.id === id);
    assert.ok(f !== undefined, `format ${id} exists`);
    return f.parts.join('\n\n');
  };
  const guide = format('guide-visuals');
  assert.ok(!guide.includes('<!--scene'), 'no unexpanded kit placeholder (<!--scene…-->) is left in the guide');

  const blocksOf = (text) => [...text.matchAll(/```json (scene|question|part|kit)\n([\s\S]*?)\n```/g)].map((x, i) => ({ tag: x[1], text: x[2], i }));
  const blocks = blocksOf(guide);
  const parse = (b) => { try { return JSON.parse(b.text); } catch (e) { assert.fail(`block ${b.i + 1} (${b.tag}): not JSON — ${e.message}`); } };
  const phone = { devices: ['phone'], maxBoxes: 0, lang: 'pl' };
  const count = { scene: 0, question: 0, part: 0, kit: 0 };
  const spaces = new Set();
  const sorts = new Set();

  const kits = [];
  const tryBlock = async (b) => {
    const given = parse(b);
    const v = b.tag === 'kit' ? given : m.withKitsEverywhere(given, m.kitLookup(kits.map((data) => ({ data }))));
    const first = b.text.slice(0, 60).replace(/\s+/g, ' ');
    count[b.tag] += 1;
    if (b.tag === 'part') return;
    if (b.tag === 'kit') {
      assert.deepEqual(m.kitProblems(v), [], `kit block ${b.i + 1} (${first})`);
      kits.push(v);
      return;
    }
    if (b.tag === 'scene') {
      const d = m.drawingOf(v);
      assert.ok(d?.live?.world?.scene, `block ${b.i + 1} (${first}): reads as a scene`);
      spaces.add(d.live.world.scene.space?.kind ?? 'free');
      const report = JSON.parse(await m.recreatioDrawingCheck(JSON.stringify({ drawing: v, ...phone }), '{}'));
      assert.equal(report.error, undefined, `block ${b.i + 1}: ${report.error}`);
      assert.deepEqual((report.problems ?? []).map((x) => `${x.code} ${x.message ?? ''}`), [], `scene block ${b.i + 1} (${first}): drawing check`);
      return;
    }
    /* a question */
    assert.equal(v.form, 'interactive', `question block ${b.i + 1}: form interactive`);
    assert.ok(v.sceneTask !== undefined, `question block ${b.i + 1}: has a sceneTask`);
    sorts.add(v.sceneTask.kind);
    const r = m.drawingReport(v);
    assert.deepEqual(r.problems, [], `question block ${b.i + 1} (${v.sceneTask.kind}): drawingReport problems`);
    assert.equal(r.solved, true, `question block ${b.i + 1} (${v.sceneTask.kind}): the author's solution passes the grader`);
    assert.deepEqual(m.interactiveImportWarnings({ entities: [{ id: `q${b.i}`, kinds: ['question'], data: v }] }), [], `question block ${b.i + 1}: import warnings`);
    const report = JSON.parse(await m.recreatioDrawingCheck(JSON.stringify({ question: v, ...phone }), '{}'));
    assert.deepEqual((report.problems ?? []).map((x) => `${x.code} ${x.message ?? ''}`), [], `question block ${b.i + 1} (${v.sceneTask.kind}): drawing check`);
    if (v.sceneTask.kind === 'build') assert.equal(report.trial?.reachable ?? true, true, `question block ${b.i + 1}: the goal is reached by the solution only`);
  };
  for (const b of blocks) await tryBlock(b);
  ok(`guide-visuals: ${count.scene} scenes, ${count.question} questions and ${count.part} fragments parse; scenes and questions pass the drawing, task and import checks`);

  /* the five kits and the 17 forms */
  for (const kit of ['obwód', 'cykl Calvina', 'przekrój skał', 'komórka bakteryjna', 'Narodzenia']) assert.ok(guide.toLowerCase().includes(kit.toLowerCase()), `kit "${kit}" is in the guide`);
  for (const n of Array.from({ length: 17 }, (_, i) => i + 1)) assert.ok(new RegExp(`^#{2,4} Forma ${n}\\b`, 'm').test(guide), `a section for form ${n}`);
  assert.ok(/^#{2,4} (\d+\. )?Moduł sceny/m.test(guide), 'the scene module section');
  for (const kind of ['point', 'error', 'label', 'order', 'connect']) assert.ok(sorts.has(kind), `a question block with a ${kind} task`);
  for (const s of ['ring', 'layers', 'free']) assert.ok(spaces.has(s), `a scene block in space ${s}`);
  ok('guide-visuals: five kits, 17 forms, the task kinds point/error/label/order/connect and the spaces are all there');

  /* the kit guide, and its course */
  {
    const text = format('guide-kits');
    assert.ok(!text.includes('<!--scene'), 'no unexpanded placeholder is left in guide-kits');
    const own = blocksOf(text);
    const before = { ...count };
    await Promise.all(own.filter((b) => b.tag === 'kit').map(tryBlock));
    await Promise.all(own.filter((b) => b.tag !== 'kit').map(tryBlock));
    const n = (k) => count[k] - before[k];
    assert.ok(n('kit') >= 2 && n('scene') >= 2 && n('question') >= 6, JSON.stringify(own.map((b) => b.tag)));
    for (const key of ['"domains"', '"models"', '"extend"', '"actions"', '"rules"', '`curves`', '"sources"', '"wanted"', '"scopes"', '"tray"', '"accept"', '"pace"', '"take"', 'happened(', 'period(', 'check_drawing', 'example-scenes']) assert.ok(text.includes(key), `guide-kits names ${key}`);
    ok(`guide-kits: ${n('kit')} kits, ${n('scene')} scenes, ${n('question')} questions and ${n('part')} fragments; every task is reached by its solution only`);

    const course = JSON.parse(doc.formats.find((x) => x.id === 'example-scenes').parts.join(''));
    const plan = m.planImport(new m.CogitaLibrary(new m.MemoryStore('sceny', 'sceny'), true), course);
    assert.ok(!('error' in plan), JSON.stringify(plan.error));
    assert.deepEqual(plan.warnings, [], 'example-scenes: warnings of the import');
    const checked = await m.checkImport('knowledge-base', course, { run: 6 });
    const runs = checked.runs.scenes;
    assert.ok(runs.length >= 12, `example-scenes: ${runs.length} scenes run`);
    assert.deepEqual(runs.filter((r) => r.kind === 'question' && r.reachable !== true).map((r) => JSON.stringify(r).slice(0, 300)), [], 'example-scenes: every question is reached by its solution');
    assert.deepEqual(runs.flatMap((r) => r.problems ?? []), [], 'example-scenes: problems of the runs');
    for (const name of ['electronics', 'heat', 'solutions', 'concepts', 'board', 'network']) assert.deepEqual(JSON.parse(format(`kit-${name}`)).ref, name, `kit-${name} is served whole`);
    ok(`example-scenes imports without a warning, ${runs.length} scenes run; the six kits are served whole`);
  }

  /* the other two guides name the new keys */
  const page = format('page');
  for (const key of ['"kernel"', '"look"', '"callouts"', '"compare"', '"space"', '"focus"']) assert.ok(page.includes(key), `page format names ${key}`);
  const kb = format('knowledge-base');
  assert.ok(kb.includes('sceneTask'), 'knowledge-base names sceneTask');
  for (const key of ['"kits"', '"take"', 'guide-kits']) assert.ok(kb.includes(key), `knowledge-base names ${key}`);
  for (const key of ['"kits"', '"scopes"', 'guide-kits']) assert.ok(page.includes(key), `page format names ${key}`);
  for (const kind of ['point', 'error', 'label', 'order', 'connect', 'build']) assert.ok(new RegExp(`"kind": "${kind}"`).test(kb), `knowledge-base has an example of the ${kind} task`);
  assert.ok(kb.includes('"explain": "@'), 'knowledge-base shows explain "@name"');
  ok('page and knowledge-base descriptions name the scene keys and every task kind');

  console.log(`\napp-scene-guide-check: ${passed} checks passed (${blocks.length} blocks)`);
} catch (error) {
  console.error(error);
  console.error(`\napp-scene-guide-check: FAILED after ${passed} passed`);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
}
