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

  const blocks = [...guide.matchAll(/```json (scene|question|part)\n([\s\S]*?)\n```/g)].map((x, i) => ({ tag: x[1], text: x[2], i }));
  const parse = (b) => { try { return JSON.parse(b.text); } catch (e) { assert.fail(`block ${b.i + 1} (${b.tag}): not JSON — ${e.message}`); } };
  const phone = { devices: ['phone'], maxBoxes: 0, lang: 'pl' };
  const count = { scene: 0, question: 0, part: 0 };
  const spaces = new Set();
  const sorts = new Set();

  for (const b of blocks) {
    const v = parse(b);
    const first = b.text.slice(0, 60).replace(/\s+/g, ' ');
    count[b.tag] += 1;
    if (b.tag === 'part') continue;
    if (b.tag === 'scene') {
      const d = m.drawingOf(v);
      assert.ok(d?.live?.world?.scene, `block ${b.i + 1} (${first}): reads as a scene`);
      spaces.add(d.live.world.scene.space?.kind ?? 'free');
      const report = JSON.parse(await m.recreatioDrawingCheck(JSON.stringify({ drawing: v, ...phone }), '{}'));
      assert.equal(report.error, undefined, `block ${b.i + 1}: ${report.error}`);
      assert.deepEqual((report.problems ?? []).map((x) => `${x.code} ${x.message ?? ''}`), [], `scene block ${b.i + 1} (${first}): drawing check`);
      continue;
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
  }
  ok(`guide-visuals: ${count.scene} scenes, ${count.question} questions and ${count.part} fragments parse; scenes and questions pass the drawing, task and import checks`);

  /* the five kits and the 17 forms */
  for (const kit of ['obwód', 'cykl Calvina', 'przekrój skał', 'komórka bakteryjna', 'Narodzenia']) assert.ok(guide.toLowerCase().includes(kit.toLowerCase()), `kit "${kit}" is in the guide`);
  for (const n of Array.from({ length: 17 }, (_, i) => i + 1)) assert.ok(new RegExp(`^#{2,4} Forma ${n}\\b`, 'm').test(guide), `a section for form ${n}`);
  assert.ok(/^#{2,4} (\d+\. )?Moduł sceny/m.test(guide), 'the scene module section');
  for (const kind of ['point', 'error', 'label', 'order', 'connect']) assert.ok(sorts.has(kind), `a question block with a ${kind} task`);
  for (const s of ['ring', 'layers', 'free']) assert.ok(spaces.has(s), `a scene block in space ${s}`);
  ok('guide-visuals: five kits, 17 forms, the task kinds point/error/label/order/connect and the spaces are all there');

  /* the other two guides name the new keys */
  const page = format('page');
  for (const key of ['"kernel"', '"look"', '"callouts"', '"compare"', '"space"', '"focus"']) assert.ok(page.includes(key), `page format names ${key}`);
  const kb = format('knowledge-base');
  assert.ok(kb.includes('sceneTask'), 'knowledge-base names sceneTask');
  for (const kind of ['point', 'error', 'label', 'order', 'connect']) assert.ok(new RegExp(`"kind": "${kind}"`).test(kb), `knowledge-base has an example of the ${kind} task`);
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
