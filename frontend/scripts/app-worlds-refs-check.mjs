/**
 * 2026-12-26 — WHAT BINDS ACROSS THE BORDER OF A WORLD (documentation/COGITA-WORLDS.md, 4c), without a browser and without a service:
 *   1. "@@world:@name": read, written, once each; which field binds ("prerequisite": "up", "covers" of a question), which never;
 *      "prerequisite" goes before "external": true; what stories and laboratories need outside;
 *   2. the map: `Place.outer`, also through entries without cards and through dependencies of the settings; `needs`, depths, order, groups
 *      and the island are the same, to the letter, as without the references outside; the knowledge order (`prerequisites`) ignores them;
 *   3. the import: one line per world for what binds and for what proves; a "down" outside is a problem; "covers" outside is accepted;
 *   4. whom a name means: always by the list of the world that wrote it;
 *   5. circles between worlds (`outerLoops`): found over several steps, only the towers inside them;
 *   6. the findings: outerMissing, outerLoop, outerHidden, outerNeed — and nothing about what the holder cannot read.
 *
 *   node scripts/app-worlds-refs-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { madeUpGroup, withSeededIds } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-refs-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/outerRefs';
export * from '${app}cogita/worlds/outerChecks';
export { baseWorldOf, heightMapOf } from '${app}cogita/worlds/heightMap';
export { shortId } from '${app}cogita/worlds/heightRead';
export { crossImportProblems, crossImportWarnings, crossUses } from '${app}cogita/worldsImport';
export { coversImportWarnings } from '${app}cogita/coversImport';
export { planImport } from '${app}cogita/json';
export { readField } from '${app}cogita/schema';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const texts = (refs) => refs.map(m.crossText);

/* -- 1. The references ---------------------------------------------------------------------------------------------------------- */

assert.deepEqual(m.crossOf(' @@Mathe:@brueche/kuerzen '), { handle: 'mathe', ref: '@brueche/kuerzen' });
assert.deepEqual(['@mathe', '@@:x', '@@ma the:x', '@@mathe:', 7, null].map(m.crossOf), [null, null, null, null, null, null]);
assert.deepEqual(texts(m.outerIn(['@a', '@@M:@x', '@@m:@x', '@@m:@y'])), ['@@m:@x', '@@m:@y']);
const F = (more) => m.readField({ key: 'needs', label: 'Needs', type: 'ref', multi: true, ...more });
assert.deepEqual([F({ prerequisite: 'up', external: true }), F({ external: true }), F({ external: true, structure: 'up' })].map((f) => [f.prerequisite, f.external, f.structure]), [['up', true, undefined], [undefined, true, undefined], [undefined, true, undefined]]);
assert.deepEqual([
  m.bindsOutside(F({ prerequisite: 'up', external: true }), false), m.bindsOutside(F({ external: true }), false), m.bindsOutside(F({ prerequisite: 'down' }), false),
  m.bindsOutside({ key: 'covers', type: 'ref' }, true), m.bindsOutside({ key: 'covers', type: 'ref' }, false)
], [true, false, false, true, false]);
assert.deepEqual(texts(m.outerNeedsOfDoc('episode', { needs: ['@a', '@@m:@x'], introduces: ['@@m:@never'] }, ['@@m:@hint'])), ['@@m:@x'], 'a story goes by its own "needs"');
assert.deepEqual(texts(m.outerNeedsOfDoc('episode', {}, ['@@m:@hint'])), ['@@m:@hint']);
const lab = { phases: [{ purpose: 'review', tasks: [{ towers: ['@a', '@@m:@x'] }, { links: { towers: ['@@m:@y'] } }] }, { purpose: 'core', tasks: [{ towers: ['@@m:@z'] }] }] };
assert.deepEqual([texts(m.outerNeedsOfDoc('worksheet', lab)), texts(m.outerNeedsOfDoc('worksheet', lab, ['@@m:@hint']))], [['@@m:@x', '@@m:@y'], ['@@m:@hint']]);
ok('references: read, once each; which field binds; "prerequisite" goes before "external"; stories and laboratories');

/* -- 2. The map ----------------------------------------------------------------------------------------------------------------- */

/** A small world by hand: towers `t…` with a question each; `step` is an entry without cards. `far` = with the references outside. */
const kindsOf = (p) => [
  { ref: `@${p}/topic`, name: 'Topic', label: '{name}', fields: [
    { key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' },
    { key: 'opens', label: 'Opens', type: 'ref', multi: true, prerequisite: 'down' }, { key: 'see', label: 'See', type: 'ref', multi: true, external: true }, { key: 'near', label: 'Near', type: 'ref', multi: true }
  ] },
  { ref: `@${p}/step`, name: 'Step', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' }] }
];
const tower = (p, id, data = {}, covers = []) => [
  { ref: `@${p}/${id}`, kinds: [`@${p}/topic`], data: { name: id.toUpperCase(), ...data } },
  { ref: `@${p}/${id}/q`, kinds: ['question'], data: { form: 'one', prompt: `What is ${id}?`, about: [`@${p}/${id}`], options: ['This', 'That'], correct: [0], ...(covers.length === 0 ? {} : { covers }) } }
];
const world = (p, entities, settings = {}, more = {}) => ({
  format: 'recreatio.cogita.course', version: 1, name: p, settings: { handle: p, ...settings }, kinds: kindsOf(p), entities, flows: [],
  views: [{ ref: `@${p}/map`, name: 'Map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: `@${p}/topic` } }], landscape: { style: 'world' } }], ...more
});
const baseOf = async (doc, id) => { const b = await withSeededIds(5, () => m.memoryBase(doc, { libraryId: id, areaId: 'area' })); assert.ok(!('error' in b), b.error); return b; };
const MATHE = { id: 'lib-mathe', handle: 'mathe', name: 'Mathe' };
const physics = (far) => world('phy', [
  ...tower('phy', 'a'),
  ...tower('phy', 'b', { needs: ['@phy/a', ...(far ? ['@@mathe:@m/one'] : [])] }),
  { ref: '@phy/s', kinds: ['@phy/step'], data: { name: 'S', needs: ['@phy/b', ...(far ? ['@@mathe:@m/two'] : [])] } },
  ...tower('phy', 'c', { needs: ['@phy/s'], ...(far ? { see: ['@@mathe:@m/three'] } : {}) }, far ? ['@phy/a/q', '@@mathe:@m/one/q'] : ['@phy/a/q']),
  ...tower('phy', 'd', { needs: ['@phy/a'] })
], { worlds: [MATHE], ...(far ? { dependencies: [{ parent: '@@mathe:@m/one', child: '@phy/d', kind: 'prerequisite' }] } : {}) });
const plain = await baseOf(physics(false), 'lib-phy');
const bound = await baseOf(physics(true), 'lib-phy');
const [w0, w1] = [(await m.baseWorldOf(plain.lib)).world, (await m.baseWorldOf(bound.lib)).world];
const named = (lib, id) => `@${lib.entry(id)?.data._ref ?? id}`;
assert.deepEqual(w1.order.map((id) => [named(bound.lib, id), texts(w1.places.get(id).outer ?? [])]).filter(([, o]) => o.length > 0).sort(), [
  ['@phy/b', ['@@mathe:@m/one']], ['@phy/c', ['@@mathe:@m/two']], ['@phy/d', ['@@mathe:@m/one']]
]);
assert.ok([...w0.places.values()].every((p) => !('outer' in p)));
const bare = (w) => ({ order: w.order, groups: w.groups, issues: w.issues, places: w.order.map((id) => { const { outer, ...rest } = w.places.get(id); return { ...rest, cards: rest.cards.length }; }) });
assert.deepEqual(JSON.parse(JSON.stringify(bare(w1))), JSON.parse(JSON.stringify(bare(w0))), 'nothing but `outer` differs');
assert.deepEqual([...bound.lib.prerequisites().needs].sort(), [...plain.lib.prerequisites().needs].sort());
const [h0, h1] = [await m.heightMapOf(plain.lib), await m.heightMapOf(bound.lib)];
for (const key of ['ids', 'xy', 'h', 'needs', 'regions', 'coast']) assert.deepEqual(h1[key], h0[key], `height map: ${key}`);
assert.deepEqual([h0.outer.length, h1.outer.length, h1.proves.map(([, r]) => r)], [0, 3, [['@@mathe:@m/one/q']]]);
ok('map: `outer` through entries without cards and dependencies; needs, depths, order, island and knowledge order stay the same');

/* … and with a generated world of 24 towers. */
const [low, high] = madeUpGroup(2, { seed: 4 });
const strip = (v) => (Array.isArray(v) ? v.filter((x) => !m.isCross(x)).map(strip) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v);
const [g0, g1] = [await baseOf(strip(high.doc), high.id), await baseOf(high.doc, high.id)];
const [b0, b1] = [(await m.baseWorldOf(g0.lib)).world, (await m.baseWorldOf(g1.lib)).world];
assert.deepEqual(b1.order.flatMap((id) => (b1.places.get(id).outer ?? []).map((r) => [named(g1.lib, id), m.crossText(r)])).sort(), [...high.facts.outerNeeds].sort());
assert.deepEqual(JSON.parse(JSON.stringify(bare(b1))), JSON.parse(JSON.stringify(bare(b0))));
assert.deepEqual((await m.heightMapOf(g1.lib)).xy, (await m.heightMapOf(g0.lib)).xy, 'the island stays');
ok(`map: a generated world with ${high.facts.outerNeeds.length} needs outside lies exactly as without them`);

/* -- 3. The import -------------------------------------------------------------------------------------------------------------- */

const planOf = (base, doc) => { const p = m.planImport(base.writer, doc); assert.ok(!('error' in p), p.error); return p; };
const empty = await m.memoryBase(world('x', tower('x', 'a')), { libraryId: 'lib-x', areaId: 'area' });
const wrong = world('phy', [
  ...tower('phy', 'a', { needs: ['@@mathe:@m/one'] }), ...tower('phy', 'b', { needs: ['@phy/a', '@@mathe:@m/two'], opens: ['@@mathe:@m/four'], near: ['@@mathe:@m/five'] }, ['@@mathe:@m/one/q', '@phy/a/q']),
  ...tower('phy', 'c', { needs: ['@@bio:@cell'], see: ['@@mathe:@m/three'] })
], { worlds: [MATHE] }, { episodes: [{ ref: '@phy/ep', name: 'The fall', kind: 'story', needs: ['@phy/a', '@@mathe:@m/one'], segments: [{ id: 's1', name: 'One', text: 'Somebody falls.' }] }] });
const plan = planOf(empty, wrong);
const said = m.crossImportWarnings(empty.writer, plan);
assert.equal(said.filter((w) => w.startsWith('“@@mathe”: 3 references bind')).length, 1, said.join('\n'));
assert.equal(said.filter((w) => w.startsWith('“@@bio”: 1 reference binds')).length, 1);
assert.equal(said.filter((w) => w.startsWith('“@@mathe”: 1 reference in "covers"')).length, 1);
assert.equal(said.length, 4, said.join('\n'));
assert.ok(said[3].includes('@@mathe:@m/five'), 'a plain field without "external" is still said');
assert.deepEqual(m.crossImportWarnings(empty.writer, plan, { binding: false }), [said[3]], 'the checks of a world do not call a need a mistake');
const problems = m.crossImportProblems(empty.writer, plan);
assert.equal(problems.length, 1);
assert.ok(problems[0].includes('@@mathe:@m/four') && problems[0].includes('"down"'));
assert.deepEqual(m.coversImportWarnings(empty.writer, plan), [], '"covers" outside is no mistake');
ok('import: one line per world for what binds and what proves; "down" outside is a problem; "covers" outside is accepted');

/* -- 4. Whom a name means ------------------------------------------------------------------------------------------------------- */

const from = (libraryId, handle, worlds) => ({ libraryId, handle, worlds });
assert.deepEqual([
  m.targetWorld(from('A', 'phy', [{ id: 'B', handle: 'mathe' }]), 'Mathe'), m.targetWorld(from('C', 'bio', [{ id: 'D', handle: 'mathe' }]), 'mathe'),
  m.targetWorld(from('A', 'phy', []), 'phy'), m.targetWorld(from('A', undefined, []), 'phy')
], ['B', 'D', 'A', null]);
ok('a name means the world its writer lists under it');

/* -- 5. Circles between worlds -------------------------------------------------------------------------------------------------- */

const mapOf = (ids, needs, outer) => ({ v: 2, at: '', count: 0, ids, refs: ids, labels: ids, xy: ids.map(() => [0, 0]), h: ids.map(() => 0), needs, outer, proves: [], asks: [], regions: [], coast: [] });
const near = (libraryId, map, more = {}) => ({ libraryId, name: libraryId, open: false, handle: libraryId.toLowerCase(), worlds: ['A', 'B', 'C'].filter((x) => x !== libraryId).map((x) => ({ id: x, handle: x.toLowerCase(), name: x })), map, ...more });
/* A: a1 → a2 → B:b1;  B: b1 → b2 → C:c1;  C: c1 → A:a1.  Beside it: A:a3 → a1, B:b3 needs nothing, C:c2 → B:b3. */
const A = near('A', mapOf(['a1', 'a2', 'a3'], [[1], [], [0]], [[1, '@@b:@b1']]));
const B = near('B', mapOf(['b1', 'b2', 'b3'], [[1], [], []], [[1, '@@c:@c1']]));
const C = near('C', mapOf(['c1', 'c2'], [[], []], [[0, '@@a:@a1'], [1, '@@b:@b3'], [1, '@@nobody:@x'], [1, '@@b:@gone']]));
const loops = m.outerLoops([A, B, C]);
assert.deepEqual([...loops.keys()].sort(), ['A|a1', 'A|a2', 'B|b1', 'B|b2', 'C|c1']);
assert.equal(new Set(loops.values()).size, 1);
assert.equal(m.outerLoops([A, B]).size, 0, 'without the third world there is no circle to see');
const R = (text) => m.crossOf(text);
assert.deepEqual([m.inLoop(loops, A, 'a2', R('@@b:@b1'), B), m.inLoop(loops, C, 'c2', R('@@b:@b3'), B), m.inLoop(loops, A, 'a3', R('@@b:@b1'), B)], [true, false, false]);
const big = Array.from({ length: 40 }, (_, k) => ({ libraryId: `w${k}`, name: `w${k}`, open: false, handle: `w${k}`, worlds: k === 0 ? [{ id: 'w39', handle: 'w39' }] : [{ id: `w${k - 1}`, handle: `w${k - 1}` }],
  map: mapOf(Array.from({ length: 600 }, (_, i) => `t${i}`), Array.from({ length: 600 }, (_, i) => (i === 0 ? [] : [i - 1])), [[0, `@@w${(k + 39) % 40}:@t599`]]) }));
const t0 = performance.now();
const all = m.outerLoops(big);
const ms = performance.now() - t0;
assert.equal(all.size, 24_000, 'one circle through 40 worlds of 600 towers');
ok(`circles: over several worlds, only the towers inside them (40 worlds of 600 towers: ${Math.round(ms)} ms)`);

/* -- 6. The findings ------------------------------------------------------------------------------------------------------------ */

const math = await baseOf(world('mathe', [...tower('m', 'one', { needs: ['@@phy:@phy/b'] }), ...tower('m', 'four')].map((e) => ({ ...e, kinds: e.kinds.map((k) => k.replace('@m/', '@mathe/')) })), { worlds: [{ id: 'lib-phy', handle: 'phy', name: 'Physics' }] }), 'lib-mathe');
const asNear = async (lib, open) => ({ libraryId: lib.libraryId, name: lib.settings().handle, open, handle: lib.settings().handle, worlds: lib.settings().worlds, map: await m.heightMapOf(lib) });
const uses = m.outerUses(bound.lib, w1);
assert.deepEqual(uses.map((u) => [u.sort, u.name, u.how, m.crossText(u.ref)]).sort(), [
  ['question', '@phy/c/q', 'covers', '@@mathe:@m/one/q'], ['tower', '@phy/b', 'needs', '@@mathe:@m/one'], ['tower', '@phy/c', 'needs', '@@mathe:@m/two'], ['tower', '@phy/d', 'needs', '@@mathe:@m/one']
]);
const here = await asNear(bound.lib, true);
const there = await asNear(math.lib, false);
const found = (nears, exists) => m.outerFindings(here, uses, nears, exists).map((f) => [f.code, f.weight, f.entity?.name ?? null]).sort();
/* b needs one, one needs b: a circle; c needs "two", which is not there; d needs one, but one does not need d. */
assert.deepEqual(found(new Map([['lib-mathe', there]])), [
  ['outerHidden', 'should', null], ['outerLoop', 'must', '@phy/b'], ['outerMissing', 'should', '@phy/c'], ['outerNeed', 'info', null]
]);
assert.deepEqual(found(new Map([['lib-mathe', { ...there, open: true }]]), () => true).map(([c]) => c), ['outerLoop', 'outerMissing', 'outerNeed']);
assert.deepEqual(found(new Map([['lib-mathe', { ...there, open: true }]]), () => false).filter(([c]) => c === 'outerMissing').map(([, , n]) => n), ['@phy/c', '@phy/c/q'], 'whoever has the other world open also knows its questions');
assert.deepEqual(found(new Map([['lib-mathe', null]])).map(([c]) => c), ['outerHidden', 'outerNeed'], 'a world nobody here can read: nothing is said about what is in it');
assert.deepEqual(found(new Map()).map(([c]) => c), ['outerNeed'], 'not looked at: nothing else is said');
const loose = m.outerFindings({ ...here, open: false, worlds: [] }, uses, new Map());
assert.deepEqual([...new Set(loose.map((f) => f.code))], ['outerMissing']);
for (const f of [...loose, ...m.outerFindings(here, uses, new Map([['lib-mathe', there]]))]) assert.ok(!/\{|cogitaWorlds\./.test(f.message + f.fix) && f.message.length > 20 && f.fix.length > 10, f.message);
ok('findings: missing, circle, hidden, needs; nothing about what the holder cannot read');

console.log(`\napp-worlds-refs-check: ${passed} passed`);
