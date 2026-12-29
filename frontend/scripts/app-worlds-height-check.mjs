/**
 * 2026-12-26 — THE HEIGHT MAP, THE NEIGHBOURS, AND STORES BESIDE THE TAB (documentation/COGITA-WORLDS.md, 4c), without a browser and
 * without a service, on made-up worlds (`lib/madeUpWorld.mjs`):
 *   1. outlines thinned (`thinRing`): never more points than asked, nearly the same area, the same every time;
 *   2. the map of a world that needs others: towers, needs inside and outside, what it proves (inner "covers" followed, never a question
 *      for the lesson only), what its stories and laboratories ask for, regions and coast; read back; old formats ignored;
 *   3. the keeper: index and height map in one save, neither makes the other old; written again only after a change;
 *   4. `LibraryStore`: slots of `peek` beside each other, `'aside'` (off the bus, no writing), letting a world go;
 *   5. what neighbours say (`near.ts`): read from four kinds, the list of readable bases, what is no longer readable is forgotten;
 *   6. SIZES AND TIMES: 24 towers, and 600 towers with 6 000 questions.
 *
 *   node scripts/app-worlds-height-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { LARGE, madeUpGroup, madeUpWorld, SMALL } from './lib/madeUpWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-worlds-height-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worlds/heightMap';
export * from '${app}cogita/worlds/heightRead';
export * from '${app}cogita/worlds/near';
export * from '${app}cogita/worlds/types';
export { INDEX_KIND, INDEX_TOWERS, readWorldIndex, stampOf } from '${app}cogita/worldIndex';
export { heightCurrent, indexCurrent, rebuildIndex } from '${app}cogita/worldIndexKeeper';
export { openAside, openWorld, releaseWorld, travelled, withMembers } from '${app}cogita/worlds';
export { memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { asideStore, forgetLibrary, forgetPeeks, loadedStores, setLibraryCache, storeOf } from '${app}library/libraryStore';
export { sealEntry } from '${app}library/library';
export { idbKeys } from '${app}core/idb';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;

/* A device: just enough of an IndexedDB for `core/idb.ts`. */
const device = new Map();
const later = (result) => { const r = { result }; setTimeout(() => r.onsuccess?.(), 0); return r; };
const objectStore = (name) => {
  if (!device.has(name)) device.set(name, new Map());
  const kept = device.get(name);
  return {
    get: (k) => later(kept.get(k)), put: (v, k) => { kept.set(k, structuredClone(v)); return later(k); }, delete: (k) => { kept.delete(k); return later(undefined); },
    clear: () => { kept.clear(); return later(undefined); }, getAllKeys: () => later([...kept.keys()])
  };
};
/** As in a browser: a transaction is through once its requests are. */
const transaction = () => { const work = { objectStore }; setTimeout(() => work.oncomplete?.(), 0); return work; };
globalThis.indexedDB = { open: () => later({ objectStoreNames: { contains: () => true }, transaction, close: () => undefined }) };
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const sorted = (list) => [...list].sort();
const area2 = (r) => { let s = 0; const n = r.length / 2; for (let i = 0; i < n; i += 1) { const j = (i + 1) % n; s += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; } return Math.abs(s / 2); };
const inside = (r, x, y) => { let c = false; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

/* -- 1. Outlines ---------------------------------------------------------------------------------------------------------------- */

const wavy = Array.from({ length: 2000 }, (_, i) => { const a = (i / 2000) * 2 * Math.PI, r = 300 + 40 * Math.sin(5 * a) + 6 * Math.sin(61 * a); return [r * Math.cos(a), r * Math.sin(a)]; }).flat();
for (const max of [24, 64]) {
  const thin = m.thinRing(wavy, max);
  assert.ok(thin.length <= 2 * max && thin.length > max, `${thin.length / 2} points of at most ${max}`);
  assert.ok(thin.every(Number.isInteger));
  assert.ok(Math.abs(area2(thin) / area2(wavy) - 1) < 0.06, `area ${area2(thin)} of ${area2(wavy)}`);
  assert.deepEqual(m.thinRing(wavy, max), thin);
}
assert.deepEqual(m.thinRing([0, 0, 10, 0], 24), []);
assert.deepEqual(m.thinRing([0, 0, 10, 0, 10, 10, 0, 10], 24), [0, 0, 10, 0, 10, 10, 0, 10]);
ok('thinRing: at most 24 or 64 whole points, the area within 6 %, the same every time');

/* -- 2. The map of a world that needs others ------------------------------------------------------------------------------------- */

const group = madeUpGroup(3, { towers: 40, questions: 160, covers: 0.4, lesson: 0.05 });
const bases = [];
for (const w of group) {
  const made = await m.memoryBase(w.doc, { libraryId: w.id, areaId: '00000000-0000-7000-8000-00000000a000' });
  assert.ok(!('error' in made), made.error);
  bases.push({ ...made, facts: w.facts, id: w.id });
}
const nameOf = (lib) => (id) => `@${lib.entry(m.longId(id))?.data._ref}`;
const maps = [];
for (const b of bases) {
  const map = await m.heightMapOf(b.lib);
  maps.push(map);
  const { facts } = b;
  const at = (ref) => m.towerIn(map, ref);
  assert.deepEqual(sorted(map.refs.map((r) => `@${r}`)), sorted(facts.towers), 'every tower once');
  for (const [tower, needs] of facts.needs) assert.deepEqual(sorted(map.needs[at(tower)].map((i) => `@${map.refs[i]}`)), sorted(needs), `needs of ${tower}`);
  for (let i = 0; i < map.ids.length; i += 1) assert.equal(map.h[i], map.needs[i].length === 0 ? 0 : 1 + Math.max(...map.needs[i].map((n) => map.h[n])), 'the height is the longest chain below');
  assert.deepEqual(sorted(map.outer.map(([i, r]) => `@${map.refs[i]} ${r}`)), sorted(facts.outerNeeds.map(([t, r]) => `${t} ${r}`)), 'what its towers need elsewhere');
  assert.deepEqual(sorted(map.asks), sorted(new Set(facts.outerAsks)), 'what its stories and laboratories need elsewhere');
  /* What it proves elsewhere, followed by hand from the facts. */
  const out = new Map();
  for (const [q, r] of facts.outerCovers) out.set(q, [...(out.get(q) ?? []), r]);
  const lessonOnly = new Set(facts.lessonOnly);
  const want = new Map();
  for (const q of facts.questions) {
    if (lessonOnly.has(q)) continue;
    const found = new Set(), seen = new Set([q]), stack = [q];
    while (stack.length > 0) { const x = stack.pop(); for (const r of out.get(x) ?? []) found.add(r); for (const y of facts.covers.get(x) ?? []) if (!seen.has(y)) { seen.add(y); stack.push(y); } }
    if (found.size > 0) want.set(q, sorted(found));
  }
  const name = nameOf(b.lib);
  assert.deepEqual(new Map(sorted(map.proves.map(([q, r]) => JSON.stringify([name(q), r]))).map((x) => JSON.parse(x))), new Map(sorted([...want].map((x) => JSON.stringify(x))).map((x) => JSON.parse(x))), 'what it proves elsewhere');
  assert.deepEqual((map.provesRefs ?? []).map((r) => `@${r}`), map.proves.map(([q]) => name(q)), 'and by which name it is named itself');
  /* Shape. */
  assert.ok(map.coast.length / 2 <= m.COAST_POINTS && map.coast.length >= 6, `coast ${map.coast.length / 2}`);
  assert.ok(map.regions.length >= 3 && map.regions.every((r) => r.ring.length / 2 <= m.RING_POINTS && r.ring.length >= 6 && r.name !== '' && r.towers.length > 0));
  assert.equal(new Set(map.regions.filter((r) => r.level === 0).flatMap((r) => r.towers)).size, map.ids.length, 'every tower lies in one land');
  const ashore = map.xy.filter(([x, y]) => inside(map.coast, x, y)).length;
  assert.ok(ashore >= 0.97 * map.xy.length, `${ashore} of ${map.xy.length} towers inside the thinned coast`);
  for (const r of map.regions) assert.ok(r.towers.filter((i) => inside(r.ring, ...map.xy[i])).length >= 0.8 * r.towers.length, `${r.name}: its towers inside its outline`);
  assert.ok(map.labels.every((l) => l.length > 0 && l.length <= m.HEIGHT_LABEL));
}
assert.ok(maps[2].outer.length > 0 && maps[2].proves.length > 0 && maps[2].asks.length > 0, 'the made-up worlds do need each other');
assert.deepEqual([maps[0].outer.length, maps[0].proves.length, maps[0].asks.length], [0, 0, 0]);
ok(`heightMapOf: 3 worlds of 40 towers — towers, needs, heights, ${maps[1].outer.length + maps[2].outer.length} needs and ${maps[1].proves.length + maps[2].proves.length} proving questions across worlds, regions and coast as in the files`);

assert.deepEqual(m.readHeightMap(JSON.parse(JSON.stringify(maps[2]))), maps[2]);
{
  const { proves, provesRefs } = maps[2];
  const holed = m.readHeightMap({ ...maps[2], proves: [['q', 'no list'], ...proves], provesRefs: ['lost', ...provesRefs] });
  assert.deepEqual([holed.proves, holed.provesRefs], [proves, provesRefs], 'a broken line takes its name with it');
  assert.ok(!('provesRefs' in m.readHeightMap({ ...maps[2], provesRefs: provesRefs.slice(1) })), 'names that do not fit the lines are none');
}
/* A base that draws towers from another one: whoever reads it may not read that one. Its map names nothing of it, also not a region after one of its towers. */
{
  const small = (p, names) => ({
    format: 'recreatio.cogita.course', version: 1, name: p, settings: { handle: p }, flows: [],
    kinds: [{ ref: `@${p}/topic`, name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'needs', label: 'Needs', type: 'ref', to: [], multi: true, prerequisite: 'up' }] }],
    entities: names.flatMap((name, n) => [
      { ref: `@${p}/t${n}`, kinds: [`@${p}/topic`], data: { name, ...(n === 0 ? {} : { needs: [`@${p}/t0`] }) } },
      { ref: `@${p}/q${n}`, kinds: ['question'], data: { form: 'one', prompt: `${name}?`, about: [`@${p}/t${n}`], options: ['a', 'b'], correct: [0] } }
    ])
  });
  const made = async (p, names, id) => { const x = await m.memoryBase(small(p, names), { libraryId: id }); assert.ok(!('error' in x), x.error); return x.lib; };
  const far = await made('far', ['secret root', 'secret one', 'secret two', 'secret three'], '00000000-0000-7000-8000-0000000000f1');
  const near = await made('near', ['near root', 'near one', 'near two'], '00000000-0000-7000-8000-0000000000f2');
  /* Everything here stands on the root over there: it is the central tower of their common region. */
  const root = near.byImportRef('near/t0', 'entity'), base = far.byImportRef('far/t0', 'entity').id;
  await near.store.save({ id: root.id, kind: root.kind, data: { ...near.entry(root.id).data, needs: [base] } });
  const wide = new m.CogitaLibrary(near.store, false);
  wide.setSources([{ store: far.store, name: 'Far', kind: 'knowledge' }]);
  const { world } = await m.baseWorldOf(wide), map = await m.heightMapOf(wide);
  assert.deepEqual([[...world.places.keys()].filter((id) => !wide.isOwn(id)).length, map.ids.length], [4, 3], 'towers of both in this world, its own on the map');
  assert.ok(map.regions.length > 0 && !JSON.stringify(map).includes('secret'), `nothing on this map is called like something of the other base: ${map.regions.map((r) => r.name)}`);
  ok('a map made with towers of another base names nothing of it');
}
const { outer: _o, asks: _a, proves: _p, ...thin } = JSON.parse(JSON.stringify(maps[0]));
assert.deepEqual(m.readHeightMap(thin), maps[0], 'empty lists may be missing (cleanData)');
for (const broken of [null, {}, { ...maps[0], v: 1 }, { ...maps[0], labels: maps[0].labels.slice(1) }, { ...maps[0], needs: maps[0].needs.map(() => [9999]) }, { layout: [] }]) assert.equal(m.readHeightMap(broken), null);
const id0 = m.longId(maps[0].ids[3]);
assert.deepEqual([m.towerIn(maps[0], id0), m.towerIn(maps[0], id0.toUpperCase()), m.towerIn(maps[0], maps[0].ids[3]), m.towerIn(maps[0], `@${maps[0].refs[3].toUpperCase()}`), m.towerIn(maps[0], '@nowhere')], [3, 3, 3, 3, -1]);
ok('readHeightMap: there and back; format 1, broken lists and an old map give null; towerIn by name and by id, long and short');

/* -- 3. The keeper --------------------------------------------------------------------------------------------------------------- */

const store = bases[1].lib.store;
const ofKind = (s, kind) => s.all().filter((e) => e.kind === kind);
await store.save({ kind: m.HEIGHT_KIND, data: { layout: 'an old map', nodes: [1, 2] } });
const old = ofKind(store, m.HEIGHT_KIND)[0];
let saves = [];
const saveAll = store.saveAll.bind(store);
store.saveAll = (inputs, ...rest) => { saves.push(inputs.map((i) => i.kind)); return saveAll(inputs, ...rest); };
assert.equal(await m.rebuildIndex(store), true);
assert.deepEqual(saves, [[m.HEIGHT_KIND]], 'a small world with a name: only the height map');
assert.equal(m.heightCurrent(store), true);
assert.equal(await m.rebuildIndex(store), false, 'nothing changed: nothing written');
assert.equal(ofKind(store, m.HEIGHT_KIND).length, 2, 'the old document stays, the new one stands beside it');
assert.deepEqual(store.own(old.id).data, old.data);
/* Two parts: now it wants an index as well. */
for (const [i, e] of store.all().filter((x) => x.kind === 'entity' && /^w2\/t\d+$/.test(String(x.data._ref))).entries()) await store.save({ id: e.id, kind: e.kind, data: { ...e.data, _part: i % 2 === 0 ? 'one' : 'two' } });
assert.equal(m.heightCurrent(store), false);
saves = [];
assert.equal(await m.rebuildIndex(store), true);
assert.deepEqual(saves.map(sorted), [[m.INDEX_KIND, m.HEIGHT_KIND].sort()], 'both in one save');
assert.deepEqual([m.indexCurrent(store), m.heightCurrent(store), await m.rebuildIndex(store), await m.rebuildIndex(store)], [true, true, false, false], 'neither makes the other old');
const index = m.readWorldIndex(ofKind(store, m.INDEX_KIND)[0].data);
assert.ok([...ofKind(store, m.HEIGHT_KIND), ...ofKind(store, m.INDEX_KIND)].every((e) => !index.known.has(e.id.toLowerCase())), 'neither stands in the index');
const plain = madeUpWorld({ seed: 5 }).doc;
delete plain.settings.handle;
const nameless = (await m.memoryBase(plain)).lib.store;
assert.equal(await m.rebuildIndex(nameless), false, 'a small world nobody can name gets neither');
/* A base it draws from cannot be read here: its map would miss towers. */
const lacking = (await m.memoryBase(madeUpWorld({ seed: 6 }).doc)).lib;
await lacking.saveSettings({ sources: [{ id: '00000000-0000-7000-8000-0000000000ff', kind: 'knowledge', name: 'Common' }] });
assert.equal(await m.rebuildIndex(lacking.store), false);
ok('the keeper: index and height map in one save, both current afterwards; an old document stays; no map while a base it draws from cannot be read');

/* -- 4. The store: slots, beside the tab, letting go ------------------------------------------------------------------------------------ */

m.setLibraryCache(true);
const areaId = '00000000-0000-7000-8000-00000000a000';
const key = crypto.getRandomValues(new Uint8Array(32));
const ring = { made: 'up' };
const sealRow = async (e) => ({
  entryId: e.id, kind: e.kind, epoch: 1, sealed: await m.sealEntry(key, { v: 1, id: e.id, kind: e.kind, data: e.data }), version: 1,
  createdAt: e.createdAt, updatedAt: e.updatedAt, deletedAt: null, publishedAt: null, publishedAs: null
});
const server = new Map();
for (const b of bases) server.set(b.id, await Promise.all(b.lib.store.all().map(sealRow)));
const asked = [];
const open = (s) => {
  s.readVia(async (since, ids, kinds) => { asked.push({ id: s.libraryId, since, kinds }); return { now: '2026-12-26T10:00:00Z', entries: since !== null ? [] : server.get(s.libraryId).filter((r) => (kinds === undefined || kinds.includes(r.kind)) && (ids === undefined || ids.includes(r.entryId))) }; });
  s.useKeys(async (_area, epochs) => new Map(epochs.map((e) => [e, key])));
  return s;
};
const row = (id) => ({ libraryId: id, areaId });
const [A, B, C] = bases.map((b) => b.id);
const wait = (ms = 20) => new Promise((r) => { setTimeout(r, ms); });
const slots = async (id) => sorted((await m.idbKeys('library', `entries-peek:${id}`)).map((k) => k.slice(`entries-peek:${id}`.length)));

const first = open(m.asideStore(ring, row(B)));
await first.peek([m.INDEX_KIND, 'view']);
await first.peek(m.NEAR_KINDS, 'near');
await wait();
assert.deepEqual(await slots(B), ['', ':near']);
const again = open(m.asideStore(ring, row(B)));
assert.deepEqual(sorted(new Set((await again.peekKept([m.INDEX_KIND, 'view'])).map((e) => e.kind))), ['view', m.INDEX_KIND].sort(), 'the first list of kinds is still there');
assert.ok((await again.peekKept(m.NEAR_KINDS, 'near')).some((e) => e.kind === 'settings'));
assert.equal(await again.peekKept(['view'], 'near'), null);
ok('peek: two purposes, two slots on the device; neither overwrites the other');

const tab = open(m.storeOf(ring, row(A)));
await tab.sync();
const aside = open(m.asideStore(ring, row(B)));
let heard = 0;
tab.subscribe(() => { heard += 1; });
const before = tab.revision;
await aside.sync();
assert.ok(aside.loaded && aside.all().length === bases[1].lib.store.all().length);
assert.deepEqual([heard, tab.revision, m.loadedStores().length], [0, before, 1], 'the tab does not notice');
await assert.rejects(aside.save({ kind: 'entity', data: { name: 'x' } }), /only be read/);
await assert.rejects(aside.remove(aside.all()[0].id), /only be read/);
assert.equal(await aside.writeCopy(), true);
const fromDevice = open(m.asideStore(ring, row(B)));
asked.length = 0;
await fromDevice.sync();
assert.deepEqual([asked.length, asked[0].since], [1, '2026-12-26T10:00:00Z'], 'the next time it reads the copy on the device and asks only for what is new');
ok("'aside': off the bus and out of the list, never writes, keeps the copy on the device");

const tabB = open(m.storeOf(ring, row(B)));
await tabB.sync();
const seenByA = tab.revision;
assert.equal(m.loadedStores().length, 2);
assert.equal(m.releaseWorld(B), true);
tabB.setPeers(() => []);
assert.deepEqual(m.loadedStores().map((s) => s.libraryId), [A]);
const letGo = tabB.revision;
server.get(A).push(await sealRow({ id: '00000000-0000-7000-8000-00000000beef', kind: 'entity', data: { name: 'new' }, createdAt: '2026-12-26T11:00:00Z', updatedAt: '2026-12-26T11:00:00Z' }));
tab.readVia(async () => ({ now: '2026-12-26T11:00:00Z', entries: server.get(A).slice(-1) }));
await tab.sync();
assert.ok(tab.revision > seenByA && tabB.revision === letGo, 'a world let go is not told of changes any more');
/* A source of an open world stays; travelling keeps the last two. */
const withSource = await sealRow({ id: '00000000-0000-7000-8000-00000000cafe', kind: 'settings', data: { sources: [{ id: B, kind: 'knowledge', name: 'World 2' }] }, createdAt: '2026-12-26T12:00:00Z', updatedAt: '2026-12-26T12:00:00Z' });
const D = '00000000-0000-7000-8000-00000000dddd';
server.set(D, [withSource]);
const openAll = async (...ids) => { for (const id of ids) await open(m.storeOf(ring, row(id))).sync(); };
await openAll(B, D);
assert.equal(m.releaseWorld(B), false, 'a source of an open world stays');
m.travelled(A); m.travelled(B); m.travelled(D); m.travelled(D);
assert.deepEqual(sorted(m.loadedStores().map((s) => s.libraryId)), sorted([B, D]));
await openAll(C);
m.travelled(C);
assert.deepEqual(sorted(m.loadedStores().map((s) => s.libraryId)), sorted([B, C, D]), 'B is a source of D and stays');
await openAll(A);
m.travelled(A);
assert.deepEqual(sorted(m.loadedStores().map((s) => s.libraryId)), sorted([A, C]), 'D goes, and then nobody needs B');
ok('letting go: off the list and the bus; a source of an open world stays; of the worlds travelled to, the last two stay open');

m.forgetLibrary(B);
await wait();
assert.deepEqual(await slots(B), [], 'a deleted base leaves no slot');

/* -- 5. Neighbours --------------------------------------------------------------------------------------------------------------------- */

const entry = (kind, data, n = 1) => ({ id: `00000000-0000-7000-8000-00000000000${n}`, kind, data, updatedAt: `2026-12-0${n}T00:00:00Z` });
const read = m.readNear({ libraryId: B, areaId, name: 'World 2', open: true }, [
  entry('settings', { handle: 'Mathe', storageAreaId: ' area-s ', worlds: [{ id: A, handle: 'w1', name: 'One' }], groups: [{ id: 'G1', name: 'All', at: '2026' }], from: [{ id: C, at: '2026-12-01', was: { x: 'y', z: 3 } }], movedTo: [C, { id: D }] }),
  entry('circle', { wider: [A.toUpperCase()] }, 2), entry('classsession', { name: 's' }, 3), entry(m.HEIGHT_KIND, { v: 1 }, 4), entry(m.HEIGHT_KIND, maps[1], 5)
], { ...maps[1], at: '1999' });
assert.deepEqual([read.handle, read.worlds.length, read.groups[0].id, read.home, read.from, read.movedTo, [...read.sessions].length, read.map.at],
  ['mathe', 1, 'g1', A, [{ id: C, at: '2026-12-01', was: { x: 'y' } }], [C, D], 1, maps[1].at]);
const empty = m.readNear({ libraryId: B, areaId, name: 'x', open: false }, []);
assert.deepEqual([read.storageAreaId, 'storageAreaId' in empty], ['area-s', false]);
assert.deepEqual([empty.handle, empty.worlds, empty.groups, empty.home, empty.map], [undefined, [], [], undefined, null]);

let listed = [A, C];
globalThis.fetch = async (url) => {
  if (String(url).includes('/workspace/libraries')) return new Response(JSON.stringify({ libraries: listed.map((id) => ({ libraryId: id, areaId: `area-of-${id}`, epoch: 1, nameSealed: '', createdAt: '', updatedAt: '', entries: 1, published: 0, writes: false, kind: 'knowledge', areaPublic: true, areaRuleAt: '2026-01-01' })) }), { status: 200, headers: { 'content-type': 'application/json' } });
  throw new TypeError('no network');
};
const me = { ring };
let told = 0;
m.onNear(() => { told += 1; });
const nearC = await m.nearOf({ me }, C);
assert.deepEqual([nearC.handle, nearC.open, nearC.known, nearC.groups.length, nearC.worlds.map((w) => w.handle)], ['w3', true, true, 1, ['w1', 'w2']]);
assert.equal(m.nearNow(C), nearC);
assert.ok(told >= 1);
assert.equal(await m.nearOf({ me }, B), null, 'not in the list: not readable');
assert.equal(await m.nearOf({ me: null, worlds: [] }, D), null, 'without an account only what the open world names');
await wait();
assert.deepEqual(await slots(C), [':near']);
assert.equal(m.readNear({ libraryId: C, areaId, name: '', open: true }, await open(m.asideStore(ring, row(C))).peekKept(m.NEAR_KINDS, 'near')).handle, 'w3', 'what the device kept says the same without the service');
/* C can no longer be read: nothing of it stays, in the tab or on the device. */
listed = [A];
await m.basesOf(me, true);
await wait();
assert.deepEqual([m.nearNow(C), await slots(C), await m.nearOf({ me }, C)], [undefined, [], null]);
ok('near: four kinds say everything; the list of readable bases decides; what can no longer be read leaves the tab and the device');

/* A map this device worked out itself. */
const { lib: mine } = await m.memoryBase(madeUpWorld({ seed: 9 }).doc);
let made = 0;
const make = () => { made += 1; return m.heightMapOf(mine); };
const here = await m.heightHere(mine, make);
assert.deepEqual([here.ids.length, made], [24, 1]);
await m.rebuildIndex(mine.store);
assert.deepEqual([await m.heightHere(mine, make), made], [here, 1], 'the stored one, when it fits');
ok('heightHere: the stored map when it fits, otherwise worked out');

const readsHere = { libraryId: A, areaId, open: true };
const others = [{ libraryId: B, areaId, open: false, handle: 'b', name: 'B' }, { libraryId: C, areaId: 'x', open: true, handle: 'b', name: 'C' }, { libraryId: D, areaId: 'x', open: false, handle: 'd', name: 'D' }];
assert.deepEqual(m.withMembers([], readsHere, others), { worlds: [{ id: C, handle: 'b', name: 'C' }], left: 0 }, 'an open world names only open ones');
assert.deepEqual(m.withMembers([], { ...readsHere, open: false }, others).worlds.map((w) => [w.id, w.handle]), [[B, 'b'], [C, 'b-2']], 'a closed one also those of its own area');
const forty = Array.from({ length: 40 }, (_, i) => ({ id: `w${i}`, handle: `w${i}`, name: '' }));
assert.equal(m.withMembers(forty, readsHere, others).left, 1);
ok('withMembers: a group makes its worlds known to each other, never a closed one to an open one; says when the list is full');

/* -- 6. Sizes and times ------------------------------------------------------------------------------------------------------------------ */

const kib = (n) => `${(n / 1024).toFixed(1)} KiB`;
for (const [name, options] of [['24 towers', SMALL], ['600 towers', LARGE]]) {
  const other = madeUpWorld({ seed: 3, handle: 'other', prefix: 'ot' }).facts;
  const doc = madeUpWorld({ ...options, seed: 11, outer: [{ handle: 'other', towers: other.towers, questions: other.questions, needs: 0.1, covers: 0.05 }], worlds: [{ id: A, handle: 'other', name: 'Other' }] }).doc;
  const { lib } = await m.memoryBase(doc);
  const t0 = performance.now();
  const base = await m.baseWorldOf(lib);
  const t1 = performance.now();
  const map = await m.heightMapOf(lib, base);
  const t2 = performance.now();
  const again2 = await m.heightMapOf(lib, base);
  const t3 = performance.now();
  assert.deepEqual(again2, map);
  const json = JSON.stringify(map);
  const sealed = await m.sealEntry(key, { v: 1, id: A, kind: m.HEIGHT_KIND, data: map });
  const t4 = performance.now();
  m.readHeightMap(JSON.parse(json));
  const t5 = performance.now();
  console.log(`     ${name}: ${lib.store.all().length} entries, ${map.regions.length} regions, ${map.outer.length} needs outside, ${map.proves.length} proving questions → ${kib(json.length)} JSON, ${kib(sealed.length)} sealed (${kib(gzipSync(json).length)} gzip)`);
  console.log(`       cards and world ${(t1 - t0).toFixed(0)} ms · island and map ${(t2 - t1).toFixed(0)} ms (the map alone, island known: ${(t3 - t2).toFixed(0)} ms) · reading ${(t5 - t4).toFixed(1)} ms`);
  assert.ok(sealed.length < 512 * 1024, 'a height map is small');
}
ok('sizes and times measured');

await rm(workspace, { recursive: true, force: true });
console.log(`\napp-worlds-height-check: ${passed} passed`);
process.exit(0);
