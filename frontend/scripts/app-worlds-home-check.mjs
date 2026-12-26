/**
 * 2026-12-26 — ONE HOME, OTHERS ADD: THE SMALL VERSION (documentation/COGITA-WORLDS.md, 4a), without a browser and without a service:
 *   1. the statement: exactly one home; made and undone in one save, the home's name noted in the addition's list; no chains; a home that
 *      names the world already is not offered; additions are found among the readable worlds only;
 *   2. the home as first source of the addition, only lent: kinds, templates, looks, drawings hold and names are found (`namedAnywhere`),
 *      its towers are pointed at, never learned, listed or counted here; `byImportRef` stays with the own entries; an explicit source stays
 *      what it was; a home that cannot be read is missing, nothing breaks; what the home asks of its books is asked there alone;
 *   3. a need into the home written as a plain id binds like "@@home:…" (`Place.outer`);
 *   4. the import: a kind or template that lives in the home is refused with its name; a home that would name its addition is held;
 *   5. the world check `homeNamesAddition`: source, list of worlds, "@@…", an id — and nothing when the addition is not readable.
 *
 *   node scripts/app-worlds-home-check.mjs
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

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-home-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/home';
export * from '${app}cogita/worlds/homeChecks';
export { baseWorldOf, heightMapOf } from '${app}cogita/worlds/heightMap';
export { crossText } from '${app}cogita/worlds/outerRefs';
export { readNear } from '${app}cogita/worlds/near';
export { drawnFrom, loadSources } from '${app}cogita/sources';
export { importProblems, planImport } from '${app}cogita/json';
export { worldChecks } from '${app}cogita/worldChecks';
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { TEMPLATE_PRESETS } from '${app}cogita/presets';
export { CogitaLibrary } from '${app}cogita/store';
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

/* -- Two made-up worlds: a home of three towers, and an addition of two with a kind of its own ------------------------------------ */

const topic = (p) => ({ ref: `@${p}/topic`, name: `Topic ${p}`, label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' }] });
const tower = (p, kind, id, data = {}, about = `@${p}/${id}`) => [
  { ref: `@${p}/${id}`, kinds: [kind], data: { name: id.toUpperCase(), ...data } },
  { ref: `@${p}/${id}/q`, kinds: ['question'], data: { form: 'one', prompt: `What is ${id}?`, about: [about], options: ['This', 'That'], correct: [0] } }
];
const course = (p, entities, more = {}) => ({ format: 'recreatio.cogita.course', version: 1, name: p, settings: { handle: p }, kinds: [topic(p)], entities, flows: [], ...more });
const HOME = '00000000-0000-4000-8000-00000000000a', ADD = '00000000-0000-4000-8000-00000000000b', OTHER = '00000000-0000-4000-8000-00000000000c';
let seed = 5;
const baseOf = async (doc, id) => { const b = await withSeededIds(seed++, () => m.memoryBase(doc, { libraryId: id, areaId: `area-${id.slice(-1)}` })); assert.ok(!('error' in b), b.error); return b.lib; };
const home = await baseOf(course('home', [...tower('home', '@home/topic', 'a'), ...tower('home', '@home/topic', 'b', { needs: ['@home/a'] }), ...tower('home', '@home/topic', 'c')], {
  graphics: [{ ref: '@home/pic', name: 'Pic', drawing: { width: 10, height: 10, items: [] } }],
  templates: [{ ref: '@home/tpl', name: 'Name of a topic', kinds: ['@home/topic'], graph: { nodes: [], edges: [] } }],
  looks: [{ ref: '@home/look', name: 'Look' }]
}), HOME);
const idOf = (lib, name) => lib.byImportRef(name)?.id ?? assert.fail(name);
const homeNear = (lib = home, more = {}) => m.readNear({ libraryId: lib.libraryId, areaId: 'x', name: 'Home', open: true, ...more }, lib.store.all());
const open = (stores) => async (ref) => stores.find((s) => s.libraryId === ref.id) ?? null;

/* -- 1. The statement ----------------------------------------------------------------------------------------------------------- */

const empty = await baseOf(course('add', []), ADD);
assert.equal(m.homeIdOf(empty.store), null);
await m.saveHome(empty, { libraryId: HOME, name: 'Home', handle: 'home' });
assert.equal(m.homeIdOf(empty.store), HOME);
assert.deepEqual(empty.settings().worlds, [{ id: HOME, handle: 'home', name: 'Home' }]);
await m.saveHome(empty, { libraryId: OTHER, name: 'Other world' });
assert.deepEqual([m.homeIdOf(empty.store), empty.store.all().filter((e) => e.kind === 'circle').length, empty.settings().worlds.map((w) => w.handle)], [OTHER, 1, ['home', 'other-world']]);
await m.saveHome(empty, null);
assert.deepEqual([m.homeIdOf(empty.store), empty.store.all().filter((e) => e.kind === 'circle').length], [null, 0]);
await m.saveHome(empty, { libraryId: HOME, name: 'Home', handle: 'home' });
const before = JSON.stringify(home.store.all());
const addNear = m.readNear({ libraryId: ADD, areaId: 'y', name: 'Closed book', open: false }, empty.store.all());
const world = (id, more = {}) => ({ libraryId: id, name: id, worlds: [], ...more });
assert.equal(addNear.home, HOME);
assert.deepEqual(m.additionsOf(HOME, [homeNear(), addNear, world(OTHER)]).map((n) => n.libraryId), [ADD]);
assert.deepEqual([
  m.homeChoice(OTHER, homeNear(), [homeNear(), addNear]), m.homeChoice(HOME, homeNear(), []), m.homeChoice(HOME, world(OTHER), [addNear]), m.homeChoice(OTHER, addNear, [addNear]),
  m.homeChoice(OTHER, world(HOME, { worlds: [{ id: OTHER, handle: 'x', name: 'x' }] }), [])
], ['ok', 'self', 'added', 'adds', 'names']);
assert.equal(JSON.stringify(home.store.all()), before);
ok('statement: exactly one home, made and undone in one save; no chains; the home itself is never touched');

/* -- 2. The home as first source, only lent ----------------------------------------------------------------------------------------- */

const { loaded, missing } = await m.loadSources(empty, open([home.store]));
assert.deepEqual([loaded.length, missing.length, loaded[0].lent, empty.sourcesLoaded()], [1, 0, true, false]);
empty.setSources(loaded);
assert.equal(empty.sourcesLoaded(), true);
const kind = idOf(home, 'home/topic');
assert.deepEqual([empty.kind(kind)?.name, empty.kindOf('@home/topic'), empty.templates().map((x) => x.name), empty.namedGraphic('@home/pic')?.id], ['Topic home', kind, ['Name of a topic'], idOf(home, 'home/pic')]);
assert.deepEqual([empty.byImportRef('home/topic'), empty.namedAnywhere('@home/a', 'entity')?.id, empty.namedAnywhere('home/a', 'kind')], [undefined, idOf(home, 'home/a'), undefined]);
assert.deepEqual([empty.entities().length, (await empty.cards('learn')).cards.length, empty.docs('revision').length], [0, 0, 0]);
assert.deepEqual([empty.entity(idOf(home, 'home/a'))?.id, empty.isLent(idOf(home, 'home/a')), empty.isOwn(idOf(home, 'home/a'))], [idOf(home, 'home/a'), true, false]);
/* The addition's own content, written with the home's kind and its names. */
const plan = m.planImport(empty, { format: 'recreatio.cogita.entities', version: 1, name: 'add', entities: [
  ...tower('add', '@home/topic', 'x', { needs: ['@home/b'] }), ...tower('add', '@home/topic', 'y', { needs: ['@add/x', '@@home:@home/c'] }),
  { ref: '@add/deep', kinds: ['question'], data: { form: 'one', prompt: 'More about a?', about: ['@home/a'], options: ['1', '2'], correct: [0] } }
] });
assert.ok(!('error' in plan), plan.error);
assert.deepEqual([m.importProblems(empty, plan).blocked, plan.warnings.filter((w) => w.includes('home/b'))], [[], []]);
await empty.saveBatch(plan.entities.map((e) => ({ sort: 'entity', id: e.id, kinds: e.kinds, data: e.data, marks: e.marks })));
assert.equal(empty.entities().length, 5);
const cards = (await empty.cards('learn')).cards;
assert.deepEqual([...new Set(cards.map((c) => empty.isOwn(c.question.split(':')[0])))], [true], 'only the own questions are learned here');
assert.deepEqual(empty.dependencies().filter((d) => !empty.isOwn(d.child)), []);
assert.equal(m.leansOnHome(empty), 2);
/* An explicit source stays what it was: everything of it counts here. */
const both = await baseOf({ ...course('both', []), settings: { handle: 'both' } }, OTHER);
await both.saveSettings({ sources: [{ id: HOME, kind: 'knowledge', name: 'Home' }] });
await m.saveHome(both, { libraryId: HOME, name: 'Home', handle: 'home' });
assert.deepEqual(m.drawnFrom(both.store).map((s) => [s.id, s.lent]), [[HOME, undefined]]);
both.setSources((await m.loadSources(both, open([home.store]))).loaded);
assert.equal(both.entities().length, 6);
/* A home this reader cannot open. */
const alone = new m.CogitaLibrary(empty.store, false);
const away = await m.loadSources(alone, open([]));
alone.setSources(away.loaded);
assert.deepEqual([away.missing.map((s) => s.id), alone.entities().length, alone.kind(kind)], [[HOME], 5, undefined]);
/* A template of the home over the people of its library: its cards are the home's. */
{
  const books = new m.MemoryStore('00000000-0000-4000-8000-0000000000ff', 'area-books');
  await books.save({ kind: 'person', data: { personType: 'person', givenNames: 'Ada', surname: 'Lovelace' } });
  const shelf = await baseOf(course('shelf', []), '00000000-0000-4000-8000-00000000000d');
  await shelf.saveSettings({ sources: [{ id: books.libraryId, kind: 'library', name: 'Books' }] });
  await shelf.store.save({ kind: 'template', data: m.TEMPLATE_PRESETS.find((p) => p.id === 'ask').make('person', { key: 'surname', label: 'Surname' }) });
  const adds = await baseOf(course('adds', []), '00000000-0000-4000-8000-00000000000e');
  await m.saveHome(adds, { libraryId: shelf.libraryId, name: 'Shelf', handle: 'shelf' });
  for (const lib of [shelf, adds]) lib.setSources((await m.loadSources(lib, open([shelf.store, books]))).loaded);
  const asked = async (lib) => (await lib.cards('learn')).cards.length;
  assert.ok(await asked(shelf) >= 1);
  assert.deepEqual([adds.templates().length, await asked(adds)], [1, 0], 'the cards of the home are not asked here a second time');
}
ok('lent home: kinds, templates, drawings and names hold; its towers are pointed at, never learned or counted; explicit sources stay; without the home nothing breaks');

/* -- 3. A need into the home ------------------------------------------------------------------------------------------------------ */

const w = (await m.baseWorldOf(empty)).world;
const outer = (lib, wld, name) => (wld.places.get(idOf(lib, name))?.outer ?? []).map(m.crossText);
assert.deepEqual([outer(empty, w, 'add/x'), outer(empty, w, 'add/y')], [[`@@home:${idOf(home, 'home/b')}`], ['@@home:@home/c']]);
assert.deepEqual([...w.places.keys()].sort(), [idOf(empty, 'add/x'), idOf(empty, 'add/y')].sort());
assert.deepEqual([...(await m.heightMapOf(empty)).ids].length, 2);
const lone = (await m.baseWorldOf(alone)).world;
assert.deepEqual([...lone.places.values()].flatMap((p) => p.outer ?? []).map(m.crossText), [], 'without the home its kinds are not there: no need binds');
ok('needs: a plain id of a tower of the home binds like "@@home:…"; the height map knows only the own towers');

/* -- 4. The import ---------------------------------------------------------------------------------------------------------------- */

const problems = (lib, doc) => { const p = m.planImport(lib, doc); assert.ok(!('error' in p), p.error); return m.importProblems(lib, p).blocked; };
const again = problems(empty, course('add', [], { kinds: [{ ...topic('home'), name: 'A second one' }, topic('add2')], templates: [{ ref: '@home/tpl', name: 'Tpl', kinds: ['@home/topic'], graph: { nodes: [], edges: [] } }] }));
assert.deepEqual([again.length, again.every((x) => x.includes('lives in'))], [2, true], again.join('\n'));
assert.equal(problems(empty, course('add', [], { kinds: [topic('home')] })).length, 1, 'the kind of the home itself, by its name');
assert.deepEqual(problems(empty, course('add', [], { kinds: [topic('add2')] })), []);
/* A story of the addition may name, link and need towers of its home. */
const tale = (to) => course('add', [], { episodes: [{ ref: '@add/tale', name: 'Tale', kind: 'story', needs: [to], segments: [{ id: 's1', name: 'Scene', text: 'Somebody claims.', links: { towers: [to] } }] }] });
assert.deepEqual([problems(empty, tale('@home/a')).length, problems(empty, tale('@home/nobody')).length > 0], [0, true]);
const naming = { format: 'recreatio.cogita.entities', version: 1, name: 'home', entities: [{ ref: '@home/d', kinds: ['@home/topic'], data: { name: 'See [[there|@@add:@add/x]]', needs: ['@home/a'] } }] };
assert.deepEqual(problems(home, naming), [], 'nobody here knows of an addition: nothing is said');
m.noteAdditions(HOME, [addNear]);
const held = problems(home, naming);
assert.deepEqual([held.length, held[0].includes('Closed book')], [1, true], held.join('\n'));
m.noteAdditions(HOME, []);
ok('import: what lives in the home is not made a second time; a home that would name its addition is held, for who can read it only');

/* -- 5. The world check --------------------------------------------------------------------------------------------------------------- */

const addition = { ...addNear, map: await m.heightMapOf(empty), has: (id) => empty.store.own(id) !== undefined };
assert.deepEqual(m.homeFindings(home, [addition]), []);
const told = await baseOf(course('home', [...tower('home', '@home/topic', 'a')]), HOME);
await told.saveSettings({ sources: [{ id: ADD, kind: 'knowledge', name: 'x' }], worlds: [{ id: ADD, handle: 'closed', name: 'x' }] });
const a = told.entity(idOf(told, 'home/a'));
await told.saveEntity({ id: a.id, kinds: a.kinds, data: { ...a.data, name: 'A [[more|@@closed:@add/x]]', needs: [idOf(empty, 'add/y')] } });
const found = m.homeFindings(told, [addition]);
assert.deepEqual([found.length, [...new Set(found.map((f) => `${f.code} ${f.weight}`))], found.filter((f) => f.entity?.name === '@home/a').length], [4, ['homeNamesAddition must'], 2], JSON.stringify(found, null, 1));
assert.deepEqual(m.homeFindings(told, []), []);
const said = JSON.stringify(m.worldChecks(told, { cards: (await told.cards('learn')).cards }));
assert.ok(!said.includes('homeNamesAddition') && !said.includes('addition'), 'the list that goes to AI readers says nothing');
ok('homeNamesAddition: source, list of worlds, "@@…" and an id; never in the list that goes to others');

console.log(`\napp-worlds-home-check: ${passed} passed`);
