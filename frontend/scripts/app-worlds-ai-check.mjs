/**
 * 2026-12-26 — SEVERAL WORLDS IN THE COPY FOR AI, IN A FILE AND IN THE SERVICE'S CHECKS (documentation/COGITA-WORLDS.md, 4e), without a
 * browser and without a service (the service's own side: `backend/Api.Tests/AiAccessChecks.cs`):
 *   1. `setup.world`: what a base says of others; nothing for one that stands by itself;
 *   2. the copy of a home holds no word of its addition, that of the addition names its home; no finding about other worlds in any copy;
 *      the names of worlds outside the link are not in it;
 *   3. a file: groups go out and in (a name is enough), from, movedTo and home are only for reading, `before` and `circle` never go out,
 *      the worlds of a file are added and none is taken away;
 *   4. an import looked at by the service: there, missing there, and one and the same line for "not shared" and "unknown"; a home that
 *      would name its addition is held; the findings between worlds out of the copies are those of the app.
 *
 *   node scripts/app-worlds-ai-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { withSeededIds } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-ai-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export { snapshotDoc, snapshotSetup } from '${app}aiAccess/aiSnapshot';
export { planImport, exportCourse } from '${app}cogita/json';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { baseWorldOf, heightMapOf } from '${app}cogita/worlds/heightMap';
export { outerFindings, outerUses } from '${app}cogita/worlds/outerChecks';
export { outerChecksFor, useAdditions } from '${app}importCheck/outer';
export { checkKnowledge } from '${app}importCheck/knowledge';
export { statementData } from '${app}library/circles';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const U = (n) => `01a00000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const PHY = U(1), MAT = U(2), ADD = U(3), LONE = U(4), GONE = U(5), OLD = U(6);

/* -- Four small worlds: physics needs mathematics; "Closed book" adds to mathematics; a lone one -------------------------------------- */

const kind = (p) => ({ ref: `@${p}/topic`, name: 'Topic', label: '{name}', fields: [
  { key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'see', label: 'See', type: 'ref', multi: true, external: true }
] });
const tower = (p, id, data = {}, covers = []) => [
  { ref: `@${p}/${id}`, kinds: [`@${p}/topic`], data: { name: id.toUpperCase(), ...data } },
  { ref: `@${p}/${id}/q`, kinds: ['question'], data: { form: 'one', prompt: `What is ${id}?`, about: [`@${p}/${id}`], options: ['This', 'That'], correct: [0], ...(covers.length === 0 ? {} : { covers }) } }
];
const course = (p, entities, settings, more = {}) => ({ format: 'recreatio.cogita.course', version: 1, name: p, ...(settings === null ? {} : { settings }), kinds: [kind(p)], entities, ...more });
const baseOf = async (doc, id) => { const b = await withSeededIds(5, () => m.memoryBase(doc, { libraryId: id, areaId: 'area' })); assert.ok(!('error' in b), b.error); return b.lib; };
/** What only the app writes into the settings (a cut, a statement), beside what a file may say. */
const write = async (lib, data, circle) => {
  const had = lib.settingsEntry();
  await lib.store.saveAll([{ id: had?.id ?? U(90), kind: 'settings', data: { ...(had?.data ?? {}), ...data } }, ...(circle === undefined ? [] : [{ id: U(91), kind: 'circle', data: m.statementData([circle]) }])], undefined, []);
};
const GROUP = { id: U(70), name: 'Natural sciences', at: '2026-12-26T00:00:00.010Z' }; // the moment of the import below
const worlds = [{ id: MAT, handle: 'mathe', name: 'Mathematics' }, { id: GONE, handle: 'secret', name: 'The Hidden Name' }];
const phyDoc = course('phy', [
  ...tower('phy', 'a'), ...tower('phy', 'b', { needs: ['@phy/a', '@@mathe:@mat/one'], see: ['@@secret:@x/y'] }), ...tower('phy', 'c', { needs: ['@@mathe:@mat/gone'] }, ['@@mathe:@mat/one/q'])
], { handle: 'phy', worlds, groups: [GROUP] }, { episodes: [{ ref: '@phy/ep/s', name: 'The story', kind: 'story', needs: ['@@mathe:@mat/two'] }] });
const phy = await baseOf(phyDoc, PHY);
await write(phy, { from: [{ id: OLD, at: '2026-12-26T07:00:00.000Z', was: { [U(60)]: U(61) } }], movedTo: [{ id: GONE, at: '2026-12-26T07:00:00.000Z' }], before: { answers: ['x'] } });
const mat = await baseOf(course('mat', [...tower('mat', 'one', { needs: ['@@physik:@phy/b'] }), ...tower('mat', 'two')], { handle: 'mathe', worlds: [{ id: PHY, handle: 'physik', name: 'Physics' }], groups: [{ ...GROUP, name: 'Sciences' }] }), MAT);
const add = await baseOf(course('add', [...tower('add', 'one', { needs: ['@@mathe:@mat/one'] })], { handle: 'closed-book', worlds: [{ id: MAT, handle: 'mathe', name: 'Mathematics' }] }), ADD);
await write(add, {}, MAT);
const lone = await baseOf(course('lone', tower('lone', 'a'), null), LONE);
const part = (lib, name, readers = 'members') => ({ store: lib.store, kind: 'knowledge', name, readers });
const all = [part(phy, 'Physics', 'everyone'), part(mat, 'Mathematics'), part(add, 'Closed book'), part(lone, 'Lone')];
const id = (lib, ref) => lib.byImportRef(ref, 'entity').id;

/* -- 1. setup.world --------------------------------------------------------------------------------------------------------------- */

const setups = new Map();
for (const p of all) setups.set(p.name, await m.snapshotSetup(all, p.store.libraryId));
const w = setups.get('Physics').world;
assert.deepEqual([w.handle, w.groups, w.home, w.from, w.movedTo], ['phy', [GROUP], undefined, [OLD], [GONE]]);
assert.deepEqual(w.outer.map((x) => [x.name, x.sort, x.refs]).sort(), [['@phy/b', 'tower', ['@@mathe:@mat/one']], ['@phy/c', 'tower', ['@@mathe:@mat/gone']], ['@phy/ep/s', 'story', ['@@mathe:@mat/two']]]);
assert.deepEqual(w.proves.map((x) => [x.name, x.sort, x.refs]), [['@phy/c/q', 'question', ['@@mathe:@mat/one/q']]]);
assert.deepEqual([...w.towers.refs].sort(), ['phy/a', 'phy/b', 'phy/c']);
assert.equal(w.towers.needs.length, 3);
assert.deepEqual(w.towers.outer.map(([, r]) => r).sort(), ['@@mathe:@mat/gone', '@@mathe:@mat/one']);
assert.ok(!('world' in setups.get('Lone')), 'a base that has nothing to do with others says nothing');
ok('setup.world: handle, groups, where from and to, what is needed and proved outside; nothing for a lone base');

/* -- 2. A home and its addition ---------------------------------------------------------------------------------------------------- */

const copyOf = (name) => JSON.stringify(m.snapshotDoc(all, all.find((p) => p.name === name).store.libraryId, 'now', true, setups.get(name)));
const home = copyOf('Mathematics');
for (const word of [ADD, 'Closed book', 'closed-book', 'add/one', 'homeNamesAddition', 'circle"']) assert.ok(!home.includes(word), `the home's copy says "${word}"`);
assert.equal(setups.get('Mathematics').world.home, undefined);
assert.equal(setups.get('Closed book').world.home, MAT);
for (const [name, s] of setups) {
  const codes = [...new Set((s.worldChecks.findings ?? []).map((f) => f.code))];
  assert.ok(Array.isArray(s.worldChecks.findings) && !codes.some((c) => c.startsWith('outer') || c.startsWith('home')), `${name}: ${codes}`);
}
const phyCopy = copyOf('Physics');
assert.ok(!phyCopy.includes('The Hidden Name') && phyCopy.includes('Mathematics'), 'only the names of worlds in the same link');
assert.ok(!phyCopy.includes('"before"') && !phyCopy.includes(U(61)), 'the bookkeeping of a cut stays out');
const alone = JSON.stringify(m.snapshotDoc([all[0]], PHY, 'now', true, await m.snapshotSetup([all[0]], PHY)));
assert.ok(!alone.includes('"Mathematics"'), 'shared alone, it names no other world');
ok('a home holds no word of its addition, the addition names its home; no findings about other worlds; no name from outside the link');

/* -- 3. A file ----------------------------------------------------------------------------------------------------------------------- */

const settingsOf = (lib) => m.exportCourse(lib, 'x').settings[0];
const out = settingsOf(phy);
assert.deepEqual([out.groups, out.from, out.movedTo], [[GROUP], [{ id: OLD, at: '2026-12-26T07:00:00.000Z' }], [{ id: GONE, at: '2026-12-26T07:00:00.000Z' }]]);
assert.ok(!('before' in out) && !('home' in out) && !('circle' in out));
assert.equal(settingsOf(add).home, '@@mathe');
const file = (settings) => ({ format: 'recreatio.cogita.course', version: 1, name: 'x', settings });
const taken = (lib, settings) => { const plan = m.planImport(lib, file(settings)); assert.ok(!('error' in plan), plan.error); return { data: plan.docs.find((d) => d.kind === 'settings').data, warnings: plan.warnings }; };
const back = taken(phy, out);
assert.deepEqual([back.data.groups, back.data.from, back.data.movedTo, back.data.before], [[GROUP], phy.settingsEntry().data.from, phy.settingsEntry().data.movedTo, { answers: ['x'] }], 'its own file changes nothing');
assert.ok(!back.warnings.some((x) => x.includes('whose addition')), 'and nothing is said');
const other = taken(phy, { home: '@@mathe', movedTo: [], from: [{ id: LONE }], circle: { wider: [MAT] }, before: {} });
assert.deepEqual([other.data.home, other.data.circle, other.data.from, other.data.before], [undefined, undefined, phy.settingsEntry().data.from, { answers: ['x'] }]);
assert.equal(other.warnings.filter((x) => x.includes('"home"') && x.includes('"from"') && x.includes('"circle"')).length, 1);
const named = taken(phy, { groups: ['natural sciences', { name: 'Second' }] }).data.groups;
assert.deepEqual([named[0].id, named[0].name, named[1].name, named.length], [GROUP.id, 'natural sciences', 'Second', 2]);
assert.ok(/^[0-9a-f-]{36}$/.test(named[1].id) && named[1].at !== '');
assert.equal(taken(phy, { groups: Array.from({ length: 10 }, (_, i) => `G${i}`) }).data.groups.length, 8);
assert.deepEqual(taken(phy, { worlds: [{ id: LONE, handle: 'lone', name: 'Lone' }] }).data.worlds.map((x) => x.handle), ['lone', 'mathe', 'secret'], 'a file adds worlds and takes none away');
assert.ok(!('worlds' in taken(lone, { language: 'en' }).data));
ok('a file: groups by id or name, origin and home only for reading, nothing of a cut goes out, worlds are only added');

/* -- 4. What the service looks up ------------------------------------------------------------------------------------------------------ */

const doc = { format: 'recreatio.cogita.course', version: 1, name: 'x', kinds: [kind('new')], entities: tower('new', 'd', { needs: ['@@mathe:@mat/one', '@@mathe:@mat/nope', '@@secret:@x/y', '@@nobody:@x/z'], see: ['@@secret:@x/offer'] }) };
const seen = await m.checkKnowledge(doc, undefined, undefined, undefined, undefined, { '@@mathe:@mat/one': { state: 'ok', world: 'Mathematics' }, '@@mathe:@mat/nope': { state: 'missing', world: 'Mathematics' } });
assert.deepEqual(seen.errors, []);
assert.equal(seen.warnings.filter((x) => x.includes('@@mathe:@mat/nope') && x.includes('has no such entry')).length, 1);
assert.ok(!seen.warnings.some((x) => x.includes('@@mathe:@mat/one') && x.includes('has no such entry')));
const notes = seen.advice.filter((x) => x.includes('could not be looked up'));
assert.equal(notes.length, 2);
const blank = (x) => x.replace('secret', 'W').replace('secret', 'W').replace('nobody', 'W').replace('nobody', 'W').replace('@x/y', '@x').replace('@x/z', '@x');
assert.equal(blank(notes[0]), blank(notes[1]), 'not shared and unknown read the same');
const plain = await m.checkKnowledge(doc);
assert.ok(!(plain.advice ?? []).some((x) => x.includes('looked up')), 'the preview without a service says nothing of it');

const snapOf = async (name) => { const p = all.find((x) => x.name === name); return JSON.parse(JSON.stringify(m.snapshotDoc(all, p.store.libraryId, 'now', true, setups.get(name)))); };
const matSnap = await snapOf('Mathematics');
const bad = { format: 'recreatio.cogita.course', version: 1, name: 'x', entities: [{ ref: '@mat/one', data: { see: ['@@closed-book:@add/one'] } }] };
assert.deepEqual((await m.checkKnowledge(bad, matSnap)).errors, [], 'an addition that is not shared: nothing');
m.useAdditions(MAT, [{ id: ADD, name: 'Closed book', handle: 'closed-book' }]);
assert.equal((await m.checkKnowledge(bad, matSnap)).errors.length, 1, 'a shared one: the import is held, as in the app');
m.useAdditions(MAT, []);

/* The findings between worlds out of the copies are those the app finds with the bases open. */
const serviceWorld = (name, open = false) => { const p = all.find((x) => x.name === name), s = setups.get(name); return { id: p.store.libraryId, name, open, handle: s.world.handle, worlds: s.course.settings[0].worlds, towers: s.world.towers }; };
const there = (ref) => { const at = /^@@mathe:@(.*)$/.exec(ref)?.[1]; return at !== undefined && mat.byImportRef(at, 'entity') !== undefined; };
const uses = [['outer', 'needs'], ['proves', 'covers']].flatMap(([key, how]) => (w[key] ?? []).flatMap((x) => x.refs.map((ref) => ({ ...x, refs: undefined, how, ref, there: there(ref) }))));
const got = m.outerChecksFor({ here: PHY, worlds: [serviceWorld('Physics', true), serviceWorld('Mathematics')], uses });
const near = async (lib, name, open) => ({ libraryId: lib.libraryId, name, open, handle: lib.settings().handle, worlds: lib.settings().worlds, map: await m.heightMapOf(lib) });
const mine = m.outerFindings(await near(phy, 'Physics', true), m.outerUses(phy, (await m.baseWorldOf(phy)).world), new Map([[MAT, await near(mat, 'Mathematics', false)]]), (_l, ref) => there(`@@mathe:${ref}`));
const say = (list) => list.map((f) => [f.code, f.weight, f.entity?.id ?? null, f.message]).sort();
assert.deepEqual(say(got), say(mine));
assert.deepEqual(say(got).map(([c]) => c), ['outerHidden', 'outerLoop', 'outerMissing', 'outerNeed'], JSON.stringify(say(got)));
assert.equal(got.find((f) => f.code === 'outerLoop').entity.id, id(phy, 'phy/b'));
ok('the service: found, missing, one line for not shared and unknown; an addition is not named; the findings are those of the app');

console.log(`\napp-worlds-ai-check: ${passed} passed`);
