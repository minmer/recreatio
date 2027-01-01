/**
 * ORBIS — FINDING BY NAME ON THE MAP (`orbis/ui/map/find.ts`, `MapSearch.tsx`), without a browser: folding, two words, ranking, the
 * part that is chosen, the time 20,000 towers take, and the words of the component as the server renders it.
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeWorld } from './orbis-map-world.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-find-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.tsx'), `${['orbis/ui/map/find', 'orbis/ui/map/model', 'orbis/ui/map/MapSearch', 'orbis/place/place'].map((f) => `export * from '${app}${f}';\n`).join('')}export { registerLang, setAppLang } from '${app}core/i18n';\nexport { createElement } from 'react';\nexport { renderToStaticMarkup } from 'react-dom/server';\n`);
await build({ entryPoints: [join(workspace, 'entry.tsx')], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' }, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, loader: { '.css': 'empty' }, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
M.setAppLang('en', false);
M.registerLang('en', { orbisMap: JSON.parse(await readFile(join(process.cwd(), 'src/locales/en/orbisMap.json'), 'utf8')) });

let passed = 0;
let failed = 0;
const check = (name, fn) => { try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };

const words = (w) => (typeof w === 'string' ? w : '');
const made = makeWorld(M.placeNew, { towers: 30, continents: 2, subs: 2 });
const towers = [...made.towers.values()];
const name = (i, title) => { towers[i].title = title; };
name(0, 'Żółta łąka');
name(1, 'Große Straße');
name(2, 'Élan vital');
name(3, 'Golden ratio');
name(4, 'The golden rule of mechanics');
name(5, 'Marigold');
name(6, 'Gold');
[...made.regions.values()][2].title = 'Gold mines';
const index = M.mapIndex(made);
const titles = (query, there, most) => M.findThings(index, query, words, there, most).found.map((f) => f.title);

check('case, accents, ł and ß do not count', () => {
  assert.deepEqual(titles('zolta LAKA'), ['Żółta łąka']);
  assert.deepEqual(titles('grosse strasse'), ['Große Straße']);
  assert.deepEqual(titles('straße'), ['Große Straße']);
  assert.deepEqual(titles('elan'), ['Élan vital']);
});

check('all words must occur, in any order', () => {
  assert.deepEqual(titles('rule golden'), ['The golden rule of mechanics']);
  assert.deepEqual(titles('golden nothing'), []);
  assert.deepEqual(titles('   '), []);
});

check('ranking: begins, a word begins, contains; regions first; then the shorter title', () => {
  assert.deepEqual(titles('gold'), ['Gold mines', 'Gold', 'Golden ratio', 'The golden rule of mechanics', 'Marigold']);
  const some = M.findThings(index, 'gold', words, undefined, 2);
  assert.equal(some.found.length, 2);
  assert.equal(some.total, 5);
});

check('the path names the regions around, outermost first', () => {
  const tower = M.findThings(index, 'marigold', words).found[0];
  const leaf = made.regions.get(towers[5].region);
  assert.equal(tower.path, `${made.regions.get(leaf.parent).title} › ${leaf.title}`);
  assert.equal(M.findThings(index, 'gold mines', words).found[0].path, made.regions.get([...made.regions.values()][2].parent).title);
});

check('towers that are not shown are not found', () => {
  assert.deepEqual(titles('gold', (id) => id === towers[6].id), ['Gold mines', 'Gold']);
});

check('20,000 towers', () => {
  const big = M.mapIndex(makeWorld(M.placeNew, { towers: 20000, continents: 8, subs: 6 }));
  const queries = ['a', 'o', 'in', 'density 12', 'the lever', 'ten 1', 'friction', 'zzz', 'motion', 'res 3'];
  const at = performance.now();
  M.findThings(big, 'a', words);
  const first = performance.now() - at;
  const times = [];
  for (let i = 0; i < 50; i += 1) { const t = performance.now(); M.findThings(big, queries[i % queries.length], words); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  const median = times[25];
  assert(median < 15, `median ${median.toFixed(1)} ms`);
  return `first ${Math.round(first)} ms, then median ${median.toFixed(1)} ms, worst ${times.at(-1).toFixed(1)} ms`;
});

check('the component as the server renders it', () => {
  const html = M.renderToStaticMarkup(M.createElement(M.MapSearch, { index, words, part: null, onGo: () => {} }));
  for (const text of ['aria-label="Find by name"', 'aria-label="Tower or region"', 'aria-label="Found"', 'role="combobox"', 'role="listbox"']) assert(html.includes(text), text);
  assert(!html.includes('orbisMap.'), 'a key stands where words should');
});

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
