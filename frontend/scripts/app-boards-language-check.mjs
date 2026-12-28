/**
 * THE MOVEMENT OF THE FORMS AND "THE LANGUAGE OF THE BOARDS" (2026-12-28; `cogita/boards/ui/BoardLanguage.tsx`, W12) — in a real browser:
 *
 *   the words    every form of the data has a sentence and a sample in three languages, every sample is read and drawn without a fault
 *   the page     every form, also one an import brought, and every relation of the data stands on it; nothing sticks out at 320 px
 *   the movement a tap plays a form once; it ends by itself, leaves everything where it stood, can be stopped, and rests when motion is off
 *   the button   on a board without a sermon
 *
 *   node scripts/app-boards-language-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-boards-language-'));
const root = process.cwd().replace(/\\/g, '/');
const dir = `${root}/src/app/pages/motion/scene/scheme`;
let passed = 0;
const problems = [];
const check = async (name, run) => { try { await run(); passed += 1; } catch (e) { problems.push(`${name}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`); } };

/* -- the words -- */
await writeFile(join(workspace, 'entry.ts'), ['templates', 'schemeText', 'layout', 'faults', 'spelled', 'scheme'].map((f) => `export * from '${dir}/${f}';`).join('\n'));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', nodePaths: [join(process.cwd(), 'node_modules')], outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': '{"DEV":false}' }, loader: { '.css': 'empty' }, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
for (const lang of ['en', 'de', 'pl']) {
  const words = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/boardLanguage.json`), 'utf8'));
  for (const t of M.BUILT_IN_TEMPLATES) await check(`${lang} ${t.template}`, () => {
    assert.ok(words.fits[t.template]?.length > 5, 'no sentence');
    const { scheme, bad } = M.readSchemeText(t.template, words.sample[t.template] ?? '');
    assert.equal(bad.length, 0, `cannot be read: ${JSON.stringify(bad)}`); assert.equal(scheme.form, t.template); assert.ok(scheme.items.length >= 2);
    const places = new Set(t.places.map((p) => p.name));
    if (t.axes !== true) for (const x of scheme.items) assert.ok(places.has(M.splitPlace(x.place).name), `no place "${x.place}"`);
    for (const l of scheme.links) assert.ok(M.RELATION.has(l.kind));
    for (const width of [280, 520]) { const f = M.faultsOf(M.layoutScheme(M.spelled(scheme, M.builtInBook), { width }), { width, height: 400 }); assert.deepEqual([f.overlaps, f.crossed], [[], []], `${width}`); }
  });
  await check(`${lang}: the families`, () => { for (const f of [...M.FORM_FAMILIES, ...[...M.RELATION.values()].map((r) => r.family)]) assert.ok(words.family[f], f); });
}

/* -- the page -- */
const page = await buildPage(join(workspace, 'page'), 'boardLanguage', join(process.cwd(), 'scripts/harness/boardLanguage.tsx'), { body: 'margin:0', lang: 'en' });
const b = await launch({ page, width: 1280, height: 900 });
const forms = "[...document.querySelectorAll('[data-form]')]";
const look = async (q) => { await b.open(q, 700); await b.until(`${forms}.length > 0`, 8000); };
/** Every drawing has been near the screen once; on a busy machine that takes as long as it takes. */
const seeAll = async () => { const empty = "[...document.querySelectorAll('.bd-form-stage, .bd-relation-sign')].find((e) => e.querySelector('.sch-t') === null)"; for (let i = 0; i < 400 && await b.eval(`(() => { const e = ${empty}; e?.scrollIntoView({ block: 'center' }); return e !== undefined; })()`); i += 1) await b.sleep(40); await b.eval('scrollTo(0, 0)'); await b.sleep(150); };
try {
  await look('motion=full'); await seeAll();
  await check('every form and every relation of the data stands there, with a drawing', async () => {
    assert.deepEqual((await b.eval(`${forms}.map((e) => e.dataset.form)`)).sort(), [...M.BUILT_IN_TEMPLATES.map((t) => t.template), 'two-under-one'].sort());
    assert.equal(await b.eval(`${forms}.filter((e) => e.querySelector('.sch-t') === null).length`), 0);
    assert.deepEqual((await b.eval("[...document.querySelectorAll('[data-relation]')].map((e) => e.dataset.relation)")).sort(), [...M.RELATION.keys()].sort());
    assert.equal(await b.eval("[...document.querySelectorAll('[data-relation]')].filter((e) => e.querySelector('.sch-t') === null).length"), 0);
  });
  const still = (id) => `[...document.querySelectorAll('[data-form="${id}"] .sch-svg :is(path, text, rect, circle, .sch-t)')].filter((e) => e.closest('.sch-hits') === null && !e.matches('.sch-under')).map((e) => [e.getAttribute('d'), e.getAttribute('transform'), e.getAttribute('opacity'), e.style.opacity, e.getAttribute('x'), e.getAttribute('y')].join('|')).join('\\n')`;
  const now = (id) => `document.querySelectorAll('[data-form="${id}"] .is-now').length`;
  /* all at once: each on its own clock */
  const all = [...M.BUILT_IN_TEMPLATES.map((t) => t.template), 'two-under-one'];
  const before = {}; for (const id of all) before[id] = await b.eval(still(id));
  await b.eval(`window.__moved = {}; const list = ${JSON.stringify(all)}; const was = {}; for (const id of list) { document.querySelector('[data-form="' + id + '"] .bd-form-stage').click(); __moved[id] = new Set(); }
    window.__watch = setInterval(() => { for (const id of list) for (const e of document.querySelectorAll('[data-form="' + id + '"] .is-now[data-id]')) __moved[id].add(e.dataset.id); }, 40); 0`);
  await b.sleep(400);
  await check('a tap begins, the button says so', async () => { const on = await b.eval(`${forms}.filter((e) => e.querySelector('[data-form-play]').getAttribute('aria-pressed') === 'true').length`); assert.equal(on, all.length); });
  await b.until(`${forms}.every((e) => e.querySelector('[data-form-play]').getAttribute('aria-pressed') === 'false')`, 26000);
  await b.eval('clearInterval(__watch); 0'); await b.sleep(200);
  for (const id of all) await check(`${id}: shown once, then as it was`, async () => {
    const seen = await b.eval(`__moved[${JSON.stringify(id)}].size`); assert.ok(seen >= 2, `only ${seen} things were meant`);
    assert.equal(await b.eval(now(id)), 0, 'something is still marked');
    assert.equal(await b.eval(still(id)), before[id], 'something stands elsewhere than before');
  });
  await check('it can be stopped', async () => {
    const play = `document.querySelector('[data-form="chain"] [data-form-play]')`;
    await b.eval(`${play}.click(); 0`); await b.sleep(900); assert.ok(await b.eval(now('chain')) > 0);
    await b.eval(`${play}.click(); 0`); await b.sleep(150); assert.equal(await b.eval(now('chain')), 0); assert.equal(await b.eval(still('chain')), before.chain);
  });
  await check('nothing sticks out on a small phone', async () => { await b.size(320, 700, true); await look('lang=pl'); await seeAll(); assert.ok(await b.eval('document.documentElement.scrollWidth') <= 320, 'the page is wider than the screen'); });
  await check('with motion off a thing is only marked', async () => {
    await b.size(1280, 900, false); await look('motion=off'); await b.eval("document.querySelector('[data-form=\"chain\"] .bd-form-stage').click(); 0"); await b.sleep(1700);
    assert.ok(await b.eval(now('chain')) > 0); assert.equal(await b.eval(`[...document.querySelectorAll('[data-form="chain"] .sch-link .sch-line')].filter((e) => (e.getAttribute('d') ?? '') === '').length`), 0, 'a line was taken away');
  });
  await check('a board without a sermon has the button, and it plays', async () => {
    await b.open('view=place&motion=full', 700); await b.until("document.querySelector('[data-board-show]') !== null", 6000);
    await b.eval("document.querySelector('[data-board-show]').click(); 0"); await b.sleep(900); assert.ok(await b.eval("document.querySelectorAll('.is-now').length") > 0);
    await b.until("document.querySelector('[data-board-show]').getAttribute('aria-pressed') === 'false'", 9000); assert.equal(await b.eval("document.querySelectorAll('.is-now').length"), 0);
  });
  await check('whoever looks sees no sign of the author at work; in the check they are there', async () => {
    const signs = "[document.querySelectorAll('.sch-signs > *').length, /\\bnew\\b/.test([...document.querySelectorAll('[data-hit]')].map((e) => e.getAttribute('aria-label')).join(' '))]";
    assert.deepEqual(await b.eval(signs), [0, false]);
    await b.open('view=place&small=1', 700); await b.until("document.querySelector('.sch-t') !== null", 6000);
    const [n, said] = await b.eval(signs); assert.ok(n >= 3 && said, 'the check shows nothing');
  });
  await check('no error in the browser', () => assert.deepEqual(b.problems.slice(0, 3), []));
} finally { await b.close(); await rm(workspace, { recursive: true, force: true }).catch(() => undefined); }

console.log(`The language of the boards: ${passed} checks passed, ${problems.length} failed.`);
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
