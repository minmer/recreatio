/**
 * 2026-12-26 — A HOME AND ONE ADDITION AS ONE WORLD (documentation/COGITA-WORLDS.md, 4a; `worlds/joined.ts`), without a browser and without a
 * service. Made-up worlds (`lib/madeUpWorld.mjs`): a home, and an addition full of attempts to change it.
 *   1. when two are joined, and when the addition opens alone; one switch
 *   2. what comes along: own entries, kinds, templates, paths, stories, laboratories; never settings, views, looks, reviews, built-in kinds,
 *      foreign merges; names both have, lists of worlds with the same name, "@@home:…" of a tower becomes the tower itself
 *   3. NOTHING OF THE HOME CHANGES: its entries, its cards, every tower (needs, groups, questions, lines), the state of every tower for five
 *      learners, what it leads to — also when the addition says "needed by", "part of", "covers", dependencies and reviews about the home
 *   4. the joined library writes nothing; settings, members, files, the made-anew card come from the base they belong to; what changes in a
 *      base comes along
 *
 *   node scripts/app-worlds-joined-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { madeUpAnswers, madeUpWorld, withSeededIds } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-joined-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/joined';
export { saveHome } from '${app}cogita/worlds/home';
export { baseWorldOf } from '${app}cogita/worlds/heightMap';
export { loadSources } from '${app}cogita/sources';
export { memoryBase } from '${app}cogita/memoryBase';
export { applyImport, planImport } from '${app}cogita/json';
export { CogitaLibrary } from '${app}cogita/store';
export { LibraryStore } from '${app}library/libraryStore';
export { absorb, EMPTY_PROGRESS } from '${app}cogita/learn';
export { learnerModel } from '${app}cogita/worldmap/learnerTowers';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { effectiveWorldFor } from '${app}cogita/worldmap/wmReview';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const HOME = '00000000-0000-4000-8000-00000000000a', ADD = '00000000-0000-4000-8000-00000000000b', THIRD = '00000000-0000-4000-8000-00000000000c', FAR = '00000000-0000-4000-8000-00000000000d';
let seed = 11;
const baseOf = async (doc, id) => { const b = await withSeededIds(seed++, () => m.memoryBase(doc, { libraryId: id, areaId: `area-${id.slice(-1)}` })); assert.ok(!('error' in b), b.error); return b.lib; };
const idOf = (lib, name) => (lib.byImportRef(name) ?? assert.fail(`${name} is not there`)).id;
const open = (stores) => async (ref) => stores.find((s) => s.libraryId === ref.id) ?? null;

/* -- The two worlds ----------------------------------------------------------------------------------------------------------------- */

const H = madeUpWorld({ seed: 3, name: 'The open book', handle: 'home', prefix: 'home', worlds: [{ id: THIRD, handle: 'far', name: 'Far' }] });
const home = await baseOf({ ...H.doc, templates: [{ ref: '@home/tpl', name: 'Name of a topic', kinds: ['@home/topic'], graph: { nodes: [], edges: [] } }] }, HOME);
/* An addition that uses the same handle "far" for another world and needs towers of the home. */
const A = madeUpWorld({ seed: 4, name: 'The closed book', handle: 'closed', prefix: 'add', towers: 9, questions: 24, regions: 2, stories: 0, labs: 0, worlds: [{ id: HOME, handle: 'home', name: 'Home' }, { id: FAR, handle: 'far', name: 'Farther' }], outer: [{ handle: 'home', towers: H.facts.towers.slice(0, 6), questions: [], needs: 0.5 }] });
const add = await baseOf(A.doc, ADD);
await m.saveHome(add, { libraryId: HOME, name: 'Home', handle: 'home' });
const draw = async (lib, stores) => { const { loaded } = await m.loadSources(lib, open(stores)); lib.setSources(loaded); return lib; };
await draw(add, [home.store]);
const h = (n) => idOf(home, `home/${n}`);

/* Everything an author of the addition could do to the home. */
const attempts = m.planImport(add, {
  format: 'recreatio.cogita.course', version: 1, name: 'attempts', settings: {},
  kinds: [{ ref: '@add/claim', name: 'Claim', label: '{name}', fields: [
    { key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'leads', label: 'Leads to', type: 'ref', multi: true, prerequisite: 'down' },
    { key: 'parts', label: 'Parts', type: 'ref', multi: true, part: 'down' }, { key: 'below', label: 'Below', type: 'ref', multi: true, structure: 'down' }
  ] }],
  entities: [
    { ref: '@add/c1', kinds: ['@add/claim'], data: { name: 'A claim about a tower', needs: ['@home/t2'], leads: ['@home/t5', '@add/t1'], parts: ['@home/t3'], below: ['@home/t4'] } },
    { ref: '@add/c1/q', kinds: ['question'], data: { form: 'one', prompt: 'Which claim?', about: ['@add/c1', '@home/t2'], covers: ['@home/q1', '@home/q2'], options: ['a', 'b'], correct: [0] } },
    { ref: '@add/deep', kinds: ['question'], data: { form: 'one', prompt: 'More about a tower of the home?', about: ['@home/t2'], options: ['a', 'b'], correct: [1] } },
    { ref: '@add/own', kinds: ['@home/topic'], data: { name: 'One of the kind of the home', summary: 'See [[there|@@home:@home/t1]] and [[the story|@@home:@home/ep0]] and [[far|@@far:@x/y]].', needs: ['@home/t7'] } },
    { ref: '@add/own/q', kinds: ['question'], data: { form: 'one', prompt: 'And this one?', about: ['@add/own'], options: ['a', 'b'], correct: [1] } }
  ],
  flows: [{ ref: '@add/walk', name: 'A walk to a tower of the home', look: 'reading', unit: '@home/u2', start: 'n0', graph: { nodes: [{ id: 'n0', type: 'question', config: { of: '@add/deep' } }, { id: 'end', type: 'end', config: {} }], edges: [{ id: 'e0', from: 'n0', out: 'right', to: 'end', in: 'in' }] } }],
  revisions: [], views: [{ ref: '@add/map2', name: 'Another map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@add/claim' } }], landscape: { style: 'world' } }],
  episodes: [{ ref: '@add/tale', name: 'A tale of the addition', kind: 'story', needs: ['@home/t1'], introduces: ['@add/c1'], segments: [{ id: 's1', name: 'Scene', text: 'Somebody claims.', links: { towers: ['@add/c1', '@home/t1'] } }] }]
});
assert.ok(!('error' in attempts), attempts.error);
await withSeededIds(seed++, () => m.applyImport(add, attempts, () => undefined));
const put = async (kind, data) => { await withSeededIds(seed++, () => add.store.save({ kind, data })); };
await add.saveSettings({
  dependencies: [{ parent: idOf(add, 'add/t0'), child: h('t1'), kind: 'prerequisite', impact: 0.5 }, { parent: h('t6'), child: h('t1'), kind: 'prerequisite', impact: 1 }],
  values: [{ name: 'gold' }], groups: [{ id: THIRD, name: 'A closed group', at: '2026-12-26T00:00:00.000Z' }]
});
await put('merge', { from: h('t4'), to: idOf(add, 'add/t0') });
await put('merge', { from: idOf(add, 'add/t8'), to: idOf(add, 'add/t7') });
await put('kind', { builtin: 'question', name: 'A question of ours', fields: [] });
await put('look', { name: 'Ours' });
await put('revision', { name: 'Ours', steps: [] });
const group = home.entities().find((e) => typeof e.data.group === 'string');
await add.saveEntity({ kinds: ['question'], data: { form: 'one', prompt: 'One of a group with a name of the home', about: [idOf(add, 'add/t2')], group: group?.data.group ?? 'home/lab0', options: ['a', 'b'], correct: [0] }, marks: { _ref: 'home/t1' } });
const before = JSON.stringify([home.store.all(), add.store.all()]);

/* -- 1. When ------------------------------------------------------------------------------------------------------------------------- */

assert.equal(m.JOINED_ON, true);
assert.equal(m.homeSource(add)?.store.libraryId, HOME);
assert.equal(m.homeSource(home), null, 'a home by itself stays by itself, also for somebody who reads its additions');
const lone = new m.CogitaLibrary(add.store, false);
assert.equal(m.homeSource(lone), null, 'the home cannot be read: the addition alone');
const third = await baseOf({ format: 'recreatio.cogita.course', version: 1, name: 'third', settings: {}, kinds: [], entities: [], flows: [] }, THIRD);
const two = new m.CogitaLibrary(add.store, false);
two.setSources([...add.sourceList(), { store: third.store, kind: 'knowledge', name: 'Third' }]);
assert.equal(m.homeSource(two), null, 'a third world is learned in the addition: it could not be told apart');
two.setSources(add.sourceList().map(({ lent: _l, ...s }) => s));
assert.equal(m.homeSource(two), null, 'the home is a source by the settings: it is learned there already');
ok('when: the home lent, both whole, no third world learned there; else the addition alone');

/* -- 2. What comes along ----------------------------------------------------------------------------------------------------------------- */

const joined = new m.JoinedLibrary({ home, addition: add });
const has = (name) => joined.byImportRef(name) !== undefined;
assert.deepEqual([joined.libraryId, joined.areaId, joined.writes, joined.parts.home === home, home.parts], [ADD, 'area-b', false, true, undefined]);
assert.deepEqual(['home/t0', 'home/ep0', 'home/lab0', 'home/f0', 'add/t0', 'add/c1', 'add/deep', 'add/claim', 'add/walk', 'add/tale', 'add/f0'].filter((n) => !has(n)), []);
const kindsIn = (list) => [...new Set(list.map((e) => e.kind))].sort();
const part = m.additionPart(home, add);
assert.deepEqual(kindsIn(part).filter((k) => ['settings', 'view', 'look', 'revision', 'circle', 'feedback', 'worldindex', 'worldmap', 'rules', 'reward'].includes(k)), []);
assert.deepEqual(part.filter((e) => e.kind === 'merge').map((e) => e.data.from), [idOf(add, 'add/t8')], 'only its own merges');
assert.equal(part.some((e) => e.kind === 'kind' && e.data.builtin !== undefined), false);
assert.deepEqual([joined.docs('view').length, joined.docs('look').length, joined.docs('revision').length], [home.docs('view').length, home.docs('look').length, home.docs('revision').length]);
/* A name both have is the home's. */
assert.equal(joined.byImportRef('home/t1')?.id, h('t1'));
const text = JSON.stringify(joined.store.own(idOf(add, 'add/own')).data);
assert.ok(text.includes(`[[there|${h('t1')}]]`) && text.includes('@@home:@home/ep0') && text.includes('@@far-2:@x/y'), text);
assert.deepEqual(joined.settings().worlds.map((w) => [w.handle, w.id]), [['far', THIRD], ['home', HOME], ['far-2', FAR]]);
assert.equal(joined.settings().groups, undefined);
assert.equal(joined.store.own(idOf(add, 'add/walk')).data.unit, undefined, 'a path of the addition is not the path to a tower of the home');
ok(`comes along: ${part.length} entries of the addition; not its settings, views, looks, reviews, built-in kinds, foreign merges; names, lists of worlds and links fit`);

/* -- 3. Nothing of the home changes --------------------------------------------------------------------------------------------------- */

const [alone, both, single] = [await m.baseWorldOf(home), await m.baseWorldOf(joined), await m.baseWorldOf(add)];
const plain = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Map ? [...x] : x instanceof Set ? [...x] : x)));
for (const e of home.store.all()) if (!['feedback', 'classsession', 'worldindex', 'worldmap'].includes(e.kind)) assert.equal(joined.store.own(e.id), e, 'the very same entry');
const homeIdsNow = new Set(home.store.all().map((e) => e.id));
const byKey = new Map(both.cards.map((c) => [c.key, c]));
for (const c of alone.cards) assert.deepEqual(byKey.get(c.key), c);
assert.equal(both.cards.length, alone.cards.length + single.cards.length);
const homeIds = new Set(home.store.all().map((e) => e.id));
for (const c of both.cards) if (!alone.cards.includes(c)) assert.ok(!(c.about ?? []).some((id) => homeIds.has(id)) && !(c.facts ?? []).some((f) => alone.cards.some((x) => x.facts?.includes(f))), `${c.key} counts for the home`);
const fingerprints = new Map(single.cards.map((c) => [c.key, c.fingerprint]));
for (const c of both.cards) if (fingerprints.has(c.key)) assert.equal(c.fingerprint, fingerprints.get(c.key), 'the same card as in the addition alone');
assert.deepEqual([...alone.world.placeKinds].filter((k) => !both.world.placeKinds.has(k)), []);
assert.ok(alone.world.places.size > 20);
for (const [id, p] of alone.world.places) {
  const { builds, ...rest } = plain(both.world.places.get(id)), { builds: was, ...before } = plain(p);
  assert.deepEqual(rest, before, `the tower ${p.label} is another one`);
  /* What stands on it may be more: towers of the addition, never another one of the home. */
  assert.deepEqual(builds.filter((x) => homeIdsNow.has(x)), was);
}
const more = [...both.world.places.keys()].filter((id) => !alone.world.places.has(id));
assert.ok(more.every((id) => add.isOwn(id)) && more.length >= 10, `${more.length} towers more`);
assert.ok(both.world.places.get(idOf(add, 'add/own')).needs.includes(h('t7')), 'a tower of the addition stands on the tower of the home');
const lines = (w, f) => new Map(m.linesOf(w, f));
const [l1, l2] = [plain(m.linesOf(alone.world, alone.flows)), plain(m.linesOf(both.world, both.flows))];
const idsOf = (v) => new Set(JSON.stringify(v).match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) ?? []);
assert.ok(lines && [...idsOf(l1)].every((id) => idsOf(l2).has(id)), 'every line of the home is there');

const answers = (cards, learner) => new Map(madeUpAnswers(cards, { learner, seed: 5, now: NOW }).map((a) => [a.id, a]));
const NOW = Date.UTC(2026, 11, 26, 12);
let compared = 0;
for (const learner of [0, 1, 2, 3, 4]) {
  const mine = answers(alone.cards, learner), theirs = answers(single.cards, learner === 0 ? 4 : learner);
  const who = (list) => ({ progress: { ...m.EMPTY_PROGRESS, answers: new Map(list), values: { '~rules.measure': 1 } } });
  const state = (lib, b, l) => m.learnerModel(lib, { world: b.world, lines: m.linesOf(b.world, b.flows) }, b.cards, l, m.effectiveWorldFor(lib, l), NOW).state;
  const a = state(home, alone, who(mine)), b = state(joined, both, who([...mine, ...theirs]));
  for (const id of alone.world.places.keys()) { assert.deepEqual(plain(b.towers.get(id)), plain(a.towers.get(id)), `learner ${learner}: a tower of the home stands otherwise`); compared += 1; }
}
/* What is known along the way never goes from the addition to the ground of the home. */
const implied = new m.JoinedLibrary({ home: Object.assign(Object.create(home), { settings: () => ({ ...home.settings(), implied: { share: 0.5 } }) }), addition: add });
assert.deepEqual(implied.dependencies().filter((d) => homeIds.has(d.parent) && !homeIds.has(d.child)), []);
assert.ok(joined.dependencies().every((d) => !homeIds.has(d.child) || homeIds.has(d.parent)), 'nothing of the home needs something of the addition');
ok(`the home stays: ${alone.world.places.size} towers and ${alone.cards.length} cards the same, ${compared} states of towers for five learners the same, ${more.length} towers more`);

/* -- 4. Only to look at, and from the right base ------------------------------------------------------------------------------------------- */

for (const name of m.JOINED_REFUSES) assert.equal(typeof m.LibraryStore.prototype[name], 'function', `${name} is no writer of the store any more`);
/* Whatever writes must be known here: a new one is asked about. */
const known = new Set(m.JOINED_REFUSES);
const writers = Object.getOwnPropertyNames(m.LibraryStore.prototype).filter((n) => /^(save|remove|move|merge|mark|pin|with|write|forget|prepare|rename|delete|put|set|store)/.test(n) && !known.has(n));
console.log(`     beside the refused: ${writers.join(', ')}`);
for (const work of [() => joined.saveSettings({ handle: 'x' }), () => joined.saveEntity({ kinds: ['question'], data: {} }), () => joined.remove(h('t1')), () => joined.saveDoc('look', { name: 'x' }), () => joined.store.save({ kind: 'look', data: {} }), () => joined.merge(h('t1'), h('t2')), () => joined.markChecked(h('t1'))]) {
  await assert.rejects(async () => work());
}
assert.equal(JSON.stringify([home.store.all(), add.store.all()]), before, 'both bases as they were');
const c = both.cards.find((x) => add.isOwn(x.question)), d = both.cards.find((x) => home.isOwn(x.question));
assert.deepEqual([joined.genWorldFor(c).kindOf('@add/claim'), joined.genWorldFor(d).kindOf('@add/claim')], [idOf(add, 'add/claim'), undefined]);
assert.deepEqual([joined.isOwn(h('t1')), joined.isOwn(idOf(add, 'add/t1')), joined.origin(h('t1')).libraryId, joined.areaOf(HOME), joined.areaOf(ADD)], [false, true, HOME, 'area-a', 'area-b']);
await add.saveEntity({ kinds: ['@home/topic'].map(() => h('topic')), data: { name: 'With a picture', summary: 'x', image: { file: 'file-1', type: 'image', name: 'p.png' } } });
assert.equal(joined.refresh(), true);
assert.equal(joined.refresh(), false);
assert.deepEqual([joined.fileOwner({ file: 'file-1' }), joined.fileOwner({ file: 'file-2' }), joined.fileOwner({ file: 'file-2', library: THIRD }), home.fileOwner({ file: 'f' })], [ADD, HOME, THIRD, HOME]);
assert.equal(joined.entities().filter((e) => e.data.name === 'With a picture').length, 1);
const was = (await joined.cards('learn')).cards;
assert.equal((await joined.cards('learn')).cards, was, 'the same cards while nothing changed');
assert.equal(joined.cardsReady('learn'), was);
ok('to look at only: every way to write is refused; files, cards made anew and areas from the base they belong to; changes come along');

console.log(`\napp-worlds-joined-check: ${passed} passed`);
