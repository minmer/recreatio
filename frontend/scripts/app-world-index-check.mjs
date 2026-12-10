/**
 * 2026-12-10 — EINE WELT IN TEILEN (COGITA.md §19), ohne Browser und ohne Datenbank:
 *   1. das versiegelte Verzeichnis (`cogita/worldIndex.ts`): bauen, lesen, was zu welchem Turm gehört, was alle brauchen;
 *   2. was geladen wird: Teile, Voraussetzungen ausserhalb (grau), die Teilwelt einer Klasse (`classTowers`, `worldScope.ts`);
 *   3. der Speicher mit nur einem Teil (`LibraryStore.setScope`): lädt nur die Wahl und Neues, gleicht gesiebt ab, ist nur zum
 *      Lesen; `peek` mit einem älteren Dienst (der `kinds` nicht kennt) ist der erste ganze Abgleich;
 *   4. das Verzeichnis aus einer echten Baza (Import mit `"part"` → `rebuildIndex`), die Karte (`loadedWorldInput`, `wmParts.ts`);
 *   5. EINE MESSUNG: ~3 000 Türme in 20 Teilen — wie viel ein Teil lädt, wie viel alles.
 *
 *   node scripts/app-world-index-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { randomUUID, webcrypto } from 'node:crypto';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-index-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/worldIndex';
export { partsScope, classScope, scopeOf, validKept, partNeeds } from '${app}cogita/worldScope';
export { rebuildIndex } from '${app}cogita/worldIndexKeeper';
export { memoryBase } from '${app}cogita/memoryBase';
export { worldInputOf } from '${app}cogita/worldmap/wmInput';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { loadedWorldInput } from '${app}cogita/worldmap/mapCore';
export { hull, outlinesOf, ghostsOf, insideOutline } from '${app}cogita/worldmap/wmParts';
export { readOnlyStore } from '${app}library/libraryStore';
export { sealEntry } from '${app}library/library';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const sorted = (it) => [...it].sort();

/* -- 1. Das Verzeichnis ------------------------------------------------------------------------------------------------------- */

for (let i = 0; i < 200; i += 1) { const u = randomUUID(); assert.equal(m.longUuid(m.shortUuid(u)), u); assert.equal(m.shortUuid(u).length, 22); }
ok('shortUuid / longUuid: 200 UUIDs hin und zurück, je 22 Zeichen');

const id = () => randomUUID();
const T = id(), A = id(), B = id(), C = id(), D = id(), E = id(), qA = id(), sB = id(), dC = id(), w = id(), F = id(), tpl = id(), set = id();
const P = Array.from({ length: 13 }, id);
const ref = (field, to, extra = {}) => ({ field, to, ...extra });
const ent = (eid, refs, label = eid.slice(0, 4)) => [eid, { id: eid, kinds: ['k'], label, refs }];
const place = (needs) => ({ needs });
const smallOwn = [
  { id: T, kind: 'entity', data: { nazwa: 'Tag' }, updatedAt: '2026-12-01T00:00:00Z' },
  { id: A, kind: 'entity', data: { _part: 'p1', _ref: '@w/a' }, updatedAt: '2026-12-01T00:00:01Z' },
  { id: B, kind: 'entity', data: { _part: 'p1' }, updatedAt: '2026-12-01T00:00:02Z' },
  { id: C, kind: 'entity', data: { _part: 'p2' }, updatedAt: '2026-12-01T00:00:03Z' },
  { id: D, kind: 'entity', data: { _part: 'p2' }, updatedAt: '2026-12-01T00:00:04Z' },
  { id: E, kind: 'entity', data: {}, updatedAt: '2026-12-01T00:00:05Z' },
  ...P.map((p, i) => ({ id: p, kind: 'entity', data: { _part: 'p3' }, updatedAt: `2026-12-01T00:01:${String(i).padStart(2, '0')}Z` })),
  { id: qA, kind: 'entity', data: { about: [A] }, updatedAt: '2026-12-01T00:00:06Z' },
  { id: sB, kind: 'entity', data: { explains: B }, updatedAt: '2026-12-01T00:00:07Z' },
  { id: dC, kind: 'entity', data: {}, updatedAt: '2026-12-01T00:00:08Z' },
  { id: w, kind: 'entity', data: {}, updatedAt: '2026-12-01T00:00:09Z' },
  { id: F, kind: 'flow', data: { steps: [{ about: '@w/a' }, { card: qA }, { template: tpl }] }, updatedAt: '2026-12-01T00:00:10Z' },
  { id: tpl, kind: 'template', data: {}, updatedAt: '2026-12-01T00:00:11Z' },
  { id: set, kind: 'settings', data: {}, updatedAt: '2026-12-02T00:00:00Z' }
];
const smallWorld = {
  places: new Map([[A, place([])], [B, place([A])], [C, place([B])], [D, place([])], [E, place([])], ...P.map((p) => [p, place([])])]),
  entries: new Map([
    ent(T, []), ent(A, [ref('tagi', T, { tag: 'up' })]), ent(B, [ref('wymaga', A, { prerequisite: 'up' })]),
    ent(C, [ref('wymaga', B, { prerequisite: 'up' }), ref('detal', dC)]), ent(D, []), ent(E, []), ...P.map((p) => ent(p, [])),
    ent(qA, [ref('about', A)]), ent(sB, [ref('explains', B)]), ent(dC, []), ent(w, P.map((p) => ref('x', p)))
  ])
};
const built = m.buildWorldIndex({ own: smallOwn, world: smallWorld });
const index = m.readWorldIndex(JSON.parse(JSON.stringify(built)));
assert.ok(index !== null);
assert.equal(built.ids.length, built.n * 22);
assert.equal(index.at, '2026-12-02T00:00:00Z');
assert.equal(index.count, smallOwn.length);
assert.deepEqual(index.parts, [{ key: 'p1', towers: 2 }, { key: 'p2', towers: 2 }, { key: 'p3', towers: 13 }, { key: '', towers: 1 }]);
assert.equal(index.towers.size, 18);
assert.equal(index.known.size, smallOwn.length);
ok('buildWorldIndex → JSON → readWorldIndex: Stand, Zahl, Teile ("" zuletzt), Türme, alle Kennungen');

const low = (s) => s.toLowerCase();
const tw = (x) => index.towers.get(low(x));
assert.deepEqual(tw(B).needs, [low(A)]);
assert.deepEqual(tw(A).tags, [low(T)]);
assert.ok(tw(A).attached.includes(low(qA)), 'Frage hängt am Turm');
assert.ok(tw(B).attached.includes(low(sB)), 'Folie hängt am Turm');
assert.ok(tw(C).attached.includes(low(dC)), 'Ding, auf das der Turm zeigt, gehört ihm');
assert.ok(tw(A).attached.includes(low(F)), 'Erzählung hängt an den Türmen, die sie nennt (auch über @name)');
assert.ok(!tw(A).attached.includes(low(tpl)), 'eine Vorlage wird nicht mitgenommen');
for (const s of [T, w, tpl, set]) assert.ok(index.shared.includes(low(s)), `für alle: ${s}`);
assert.ok(!index.shared.includes(low(qA)));
ok('was zu welchem Turm gehört: Fragen, Folien, Dinge, Erzählungen; für alle: Tags, Vorlagen, Einstellungen, Dinge an > SPREAD Türmen');

assert.equal(m.readWorldIndex({ v: 2 }), null);
assert.equal(m.readWorldIndex({ ...built, ids: built.ids.slice(1) }), null);
assert.equal(m.readWorldIndex(null), null);
ok('readWorldIndex: andere Fassung oder kaputte Tabelle → null');

/* -- 2. Was geladen wird ------------------------------------------------------------------------------------------------------ */

assert.deepEqual(sorted(m.partTowers(index, ['p2'])), sorted([C, D].map(low)));
const s2 = m.scopeFor(index, m.partTowers(index, ['p2']));
assert.deepEqual(sorted(s2.outside), sorted([A, B].map(low)));
for (const x of [C, D, dC, A, B, T, w, tpl, set]) assert.ok(s2.ids.has(low(x)), `geladen: ${x}`);
for (const x of [qA, sB, F, E, ...P]) assert.ok(!s2.ids.has(low(x)), `nicht geladen: ${x}`);
ok('Teil p2: seine Türme mit allem, was ihnen gehört; die Voraussetzungen A, B aus p1 nur selbst (ausserhalb); Fragen von A nicht');

const near = m.needsClosure(index, new Set([low(C)]), 1);
assert.deepEqual([...near], [low(B)]);
ok('needsClosure: die nächsten zuerst, höchstens cap');

assert.equal(m.classTowers(index, null), null);
assert.deepEqual(sorted(m.classTowers(index, { tags: [T], places: [], withBase: false })), [low(A)]);
assert.deepEqual(sorted(m.classTowers(index, { tags: [], places: [C], withBase: true })), sorted([A, B, C].map(low)));
assert.deepEqual(sorted(m.classTowers(index, { tags: [], places: [C], withBase: true, hidePlaces: [B] })), sorted([A, C].map(low)));
assert.deepEqual(sorted(m.classTowers(index, { tags: [], places: [], withBase: false, optIn: true, showPlaces: [D, 'nie-ma'] })), [low(D)]);
assert.equal(m.classTowers(index, { tags: [], places: [], withBase: false }), null);
assert.equal(m.classTowers(index, { tags: [], places: [], withBase: false, hidePlaces: [E] }).size, 17);
ok('classTowers: Tags, Orte, mit Grundlagen, versteckt, nur gezeigt, ohne Einschränkung → null');

const ps = m.partsScope(index, ['p2', 'p2', 'gibt-es-nicht']);
assert.equal(ps.key, `parts:p2|${index.at}|${index.count}`);
assert.equal(ps.since, index.at);
assert.deepEqual(sorted(ps.ids), sorted(s2.ids));
assert.equal(ps.info.via, 'parts');
assert.equal(ps.info.loading, s2.ids.size);
const view = (data, version = 3) => ({ id: id(), kind: 'view', data, version });
const area = randomUUID();
const views = [view({ forClass: area.toUpperCase(), landscape: { style: 'world', only: { tags: [], places: [C], withBase: false } } })];
const cs = m.classScope(index, views, area);
assert.equal(cs.key, `class:${area}:3|${index.at}|${index.count}`);
assert.deepEqual(sorted(cs.info.inside), [low(C)]);
assert.deepEqual(sorted(cs.info.outside), sorted([A, B].map(low)));
assert.deepEqual(cs.info.parts, ['p2']);
assert.equal(m.classScope(index, views, randomUUID()), null);
const empty = m.classScope(index, [view({ forClass: area, landscape: { style: 'world', only: { tags: [], places: [], withBase: false, optIn: true, showPlaces: [] } } })], area);
assert.equal(empty.info.inside.size, 0);
assert.deepEqual(sorted(empty.ids), sorted(index.shared));
ok('partsScope / classScope: Schlüssel mit Stand, nur bekannte Teile, Klasse ohne Turm lädt nur, was alle brauchen');

assert.equal(m.wantsPicker(index), false);
assert.equal(m.wantsIndex(10, 2, 10), true);
assert.equal(m.wantsIndex(399, 1, 4999), false);
assert.equal(m.wantsIndex(400, 1, 10), true);
assert.deepEqual(m.validKept(index, ['p2', 'weg']), ['p2']);
assert.equal(m.validKept(index, ['weg']), null);
assert.equal(m.validKept(index, 'all'), 'all');
assert.equal(m.partNeeds(index, 'p2').get('p1'), 2);
ok('Schwellen: Verzeichnis ab 2 Teilen / 400 Türmen / 5 000 Einträgen; gemerkte Wahl ohne verschwundene Teile; was ein Teil von anderen braucht');

/* -- 3. Der Speicher mit nur einem Teil --------------------------------------------------------------------------------------- */

const key = webcrypto.getRandomValues(new Uint8Array(32));
const keys = async () => new Map([[1, key]]);
async function rowOf(e, version = 1) {
  const doc = { v: 1, id: e.id, kind: e.kind, data: e.data };
  return { entryId: e.id, kind: e.kind, epoch: 1, sealed: await m.sealEntry(key, doc), version, createdAt: e.updatedAt, updatedAt: e.updatedAt, deletedAt: null, publishedAt: null, publishedAs: null };
}
/** Ein Dienst im Speicher: `since` → was neuer ist; `ids` → genau sie; `kinds` → nur sie (oder, als älterer Dienst, nicht beachtet). */
function fakeServer(rows, { oldBackend = false } = {}) {
  const calls = [];
  const now = () => rows.reduce((a, r) => (r.updatedAt > a ? r.updatedAt : a), '');
  const source = async (since, ids, kinds) => {
    calls.push({ since, ids: ids?.length ?? null, kinds: kinds ?? null });
    let out = rows;
    if (ids !== undefined) { const want = new Set(ids.map(low)); out = out.filter((r) => want.has(low(r.entryId))); }
    else if (since !== null) out = out.filter((r) => r.updatedAt > since);
    if (kinds !== undefined && !oldBackend) out = out.filter((r) => kinds.includes(r.kind));
    return { now: now(), entries: out };
  };
  return { rows, calls, source };
}
const smallRows = await Promise.all([...smallOwn, { id: id(), kind: m.INDEX_KIND, data: built, updatedAt: '2026-12-02T00:00:01Z' }].map((e) => rowOf(e)));
const lib = { libraryId: randomUUID(), areaId: randomUUID() };

{
  const server = fakeServer([...smallRows]);
  const store = m.readOnlyStore(lib, server.source, keys);
  const peek = await store.peek([m.INDEX_KIND, 'view']);
  assert.equal(peek.full, false);
  assert.equal(peek.entries.length, 1);
  assert.equal(store.loaded, false);
  assert.deepEqual(server.calls[0].kinds, [m.INDEX_KIND, 'view']);
  ok('peek (neuer Dienst): nur das Verzeichnis geholt und geöffnet, nichts eingetragen');

  const fresh = { id: id(), kind: 'entity', data: { neu: true }, updatedAt: '2026-12-03T00:00:00Z' };
  server.rows.push(await rowOf(fresh));
  server.rows.push(await rowOf({ ...smallOwn.find((e) => e.id === qA), updatedAt: '2026-12-03T00:00:01Z' }, 2));
  store.setScope(ps);
  await store.sync();
  const have = new Set(store.all().map((e) => low(e.id)));
  assert.equal(store.partial, true);
  assert.ok(store.loaded);
  for (const x of ps.ids) assert.ok(have.has(x), `im Teil: ${x}`);
  assert.ok(have.has(low(fresh.id)), 'Neues (dem Verzeichnis unbekannt) kommt mit');
  assert.ok(!have.has(low(qA)), 'geändert, aber in einem anderen Teil: bleibt draussen');
  assert.equal(have.size, ps.ids.size + 2, "der Teil, Neues und das Verzeichnis selbst");
  assert.equal(server.calls[1].since, index.at);
  assert.equal(server.calls[2].ids, ps.ids.size);
  ok(`erster Abgleich eines Teils: Änderungen seit dem Verzeichnis + ${server.calls[2].ids} Kennungen geholt → ${have.size} von ${new Set(server.rows.map((r) => r.entryId)).size} Einträgen`);

  const later = { id: id(), kind: 'entity', data: { noch: 1 }, updatedAt: '2026-12-04T00:00:00Z' };
  server.rows.push(await rowOf(later));
  server.rows.push(await rowOf({ ...smallOwn.find((e) => e.id === sB), updatedAt: '2026-12-04T00:00:01Z' }, 2));
  server.rows.push(await rowOf({ ...smallOwn.find((e) => e.id === dC), data: { geaendert: true }, updatedAt: '2026-12-04T00:00:02Z' }, 2));
  await store.sync();
  assert.ok(store.get(later.id) !== undefined);
  assert.ok(store.get(sB) === undefined);
  assert.equal(store.get(dC)?.data.geaendert, true);
  ok('späterer Abgleich: gesiebt — Neues und der Teil ja, andere Teile nein');

  await assert.rejects(() => store.remove(dC), /Only some parts/);
  await assert.rejects(() => store.removeMany([dC]));
  ok('ein Teil ist nur zum Lesen: löschen wird abgelehnt (vor jedem Schlüssel)');

  store.setScope(ps);
  assert.equal(store.loaded, true);
  store.setScope(null);
  assert.equal(store.loaded, false);
  assert.equal(store.all().length, 0);
  await store.sync();
  assert.equal(store.all().length, new Set(server.rows.map((r) => r.entryId)).size);
  assert.equal(store.partial, false);
  ok('dieselbe Wahl ändert nichts; das Ganze beginnt von vorn und lädt alles');
}
{
  const server = fakeServer([...smallRows], { oldBackend: true });
  const store = m.readOnlyStore({ libraryId: randomUUID(), areaId: lib.areaId }, server.source, keys);
  const peek = await store.peek([m.INDEX_KIND, 'view']);
  assert.equal(peek.full, true);
  assert.equal(store.loaded, true);
  assert.equal(store.all().length, smallRows.length);
  assert.equal(peek.entries.length, 1);
  await store.sync();
  assert.equal(server.calls.length, 2);
  assert.equal(server.calls[1].since, '2026-12-02T00:00:01Z');
  ok('peek (älterer Dienst ohne kinds): die Antwort ist der erste ganze Abgleich — nichts doppelt geholt');
}

/* -- 4. Eine echte Baza: Import mit "part", Verzeichnis, Karte ------------------------------------------------------------------ */

const kinds = [
  { ref: '@wi/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', to: ['@wi/temat'], multi: true, prerequisite: 'up' }] }
];
const towersJson = Array.from({ length: 12 }, (_, i) => ({ ref: `@wi/t${i}`, kinds: ['@wi/temat'], data: { nazwa: `T${i}`, ...(i > 0 ? { wymaga: [`@wi/t${i - 1}`] } : {}) } }));
const qs = towersJson.map((t, i) => ({ ref: `@wi/q${i}`, kinds: ['question'], data: { form: 'one', about: [t.ref], prompt: `Q${i}?`, options: ['a', 'b'], correct: [0] } }));
const made = await m.memoryBase({ format: 'recreatio.cogita.course', version: 1, name: 'Teile', part: 'erster', kinds, entities: [...towersJson, ...qs], views: [{ ref: '@wi/mapa', name: 'Mapa', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@wi/temat' } }], landscape: { style: 'world' } }] });
assert.ok(!('error' in made), made.error);
const store4 = made.lib.store;
const stamped = store4.all().filter((e) => e.kind === 'entity' && e.data._part === 'erster').length;
assert.ok(stamped >= 24, `_part an ${stamped}`);
/* Die Hälfte der Türme in einen zweiten Teil — wie ein zweiter Import mit "part": "zweiter". */
for (const e of store4.all().filter((x) => x.kind === 'entity' && /^T([6-9]|1\d)$/.test(String(x.data.nazwa ?? '')))) await store4.save({ id: e.id, kind: e.kind, data: { ...e.data, _part: 'zweiter' } });
const wrote = await m.rebuildIndex(store4, true);
assert.equal(wrote, true);
const realIndex = m.readWorldIndex(store4.all().find((e) => e.kind === m.INDEX_KIND).data);
assert.deepEqual(realIndex.parts.map((p) => [p.key, p.towers]), [['erster', 6], ['zweiter', 6]]);
for (const t of realIndex.towers.values()) assert.equal(t.attached.length >= 1, true);
ok('echte Baza: Import mit "part" stempelt _part; rebuildIndex schreibt das Verzeichnis (2 Teile, je 6 Türme, jede Frage an ihrem Turm)');

const { cards } = await made.lib.cards('learn');
const input = m.worldInputOf(made.lib, cards);
const world = m.readWorld(input);
assert.equal(world.places.size, 12);
const second = m.partsScope(realIndex, ['zweiter']);
assert.equal(second.info.outside.size, 6, "T0…T5 kommen vor T6 (die ganze Kette)");
const shown = m.loadedWorldInput(input, world, second.info.inside);
const shownWorld = m.readWorld(shown);
assert.equal(shownWorld.places.size, 6);
for (const pid of shownWorld.places.keys()) assert.ok(second.info.inside.has(low(pid)));
assert.equal(m.loadedWorldInput(input, world, new Set([...world.places.keys()].map(low))), input);
ok('loadedWorldInput: nur die Türme des geladenen Teils im Modell; alles geladen → dieselbe Eingabe');

/* Die Karte: Umrisse und graue Türme. */
const sq = m.hull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [5, 0]]);
assert.equal(sq.length, 4);
const places4 = [{ id: 'a', x: 0, y: 0, r: 10 }, { id: 'b', x: 100, y: 0, r: 10 }, { id: 'c', x: 500, y: 500, r: 10 }, { id: 'd', x: 900, y: 900, r: 10 }];
const outlines = m.outlinesOf(places4, (pid) => ({ a: 'p1', b: 'p1', c: 'p2' })[pid], (k) => k.toUpperCase());
assert.deepEqual(outlines.map((o) => o.key), ['p1', 'p2']);
assert.ok(m.insideOutline(outlines[0], 50, 0));
assert.ok(!m.insideOutline(outlines[0], 500, 500));
assert.ok(m.insideOutline(outlines[1], 500, 500));
assert.ok(outlines[0].label.y <= -10 - 26 + 1);
const ghosts = m.ghostsOf(new Set(['x1', 'x2']), { X1: [1, 2], x3: [5, 5] }, (g) => `L${g}`, () => 'p9');
assert.deepEqual(ghosts.map((g) => [g.id, g.x, g.y, g.part, g.label]), [['X1', 1, 2, 'p9', 'LX1']]);
ok('wmParts: Hülle, ein Umriss je Teil (ohne Teil keiner), Punkt-im-Umriss, graue Türme nur mit gespeicherter Stelle');

/* -- 5. Messung: ~3 000 Türme in 20 Teilen -------------------------------------------------------------------------------------- */

const PARTS = 20, PER = 150;
const big = { own: [], places: new Map(), entries: new Map() };
let tick = 0;
const at = () => new Date(Date.UTC(2026, 11, 1) + (tick += 1) * 1000).toISOString();
const addOwn = (eid, kind, data) => big.own.push({ id: eid, kind, data, updatedAt: at() });
const tags = Array.from({ length: 40 }, id);
for (const t of tags) { addOwn(t, 'entity', {}); big.entries.set(t, { id: t, kinds: ['tag'], label: 't', refs: [] }); }
const towerIds = [];
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (let p = 0; p < PARTS; p += 1) {
  const mine = [];
  for (let i = 0; i < PER; i += 1) {
    const tid = id();
    const needs = [];
    if (i > 0) needs.push(mine[Math.floor(rnd() * mine.length)]);
    if (i > 2 && rnd() < 0.3) needs.push(mine[Math.floor(rnd() * mine.length)]);
    if (p > 0 && rnd() < 0.08) needs.push(towerIds[p - 1][Math.floor(rnd() * PER)]);
    const tag = tags[Math.floor(rnd() * tags.length)];
    addOwn(tid, 'entity', { _part: `czesc-${String(p + 1).padStart(2, '0')}`, _ref: `@big/t${p}-${i}` });
    big.places.set(tid, { needs: [...new Set(needs)] });
    big.entries.set(tid, { id: tid, kinds: ['t'], label: 't', refs: [...new Set(needs)].map((n) => ref('wymaga', n, { prerequisite: 'up' })).concat([ref('tagi', tag, { tag: 'up' })]) });
    for (let q = 0; q < 3; q += 1) { const qid = id(); addOwn(qid, 'entity', { about: [tid] }); big.entries.set(qid, { id: qid, kinds: ['question'], label: 'q', refs: [ref('about', tid)] }); }
    const sid = id(); addOwn(sid, 'entity', { explains: tid }); big.entries.set(sid, { id: sid, kinds: ['slide'], label: 's', refs: [ref('explains', tid)] });
    mine.push(tid);
  }
  towerIds.push(mine);
  for (let f = 0; f < PER / 10; f += 1) addOwn(id(), 'flow', { steps: mine.slice(f * 10, f * 10 + 10).map((t) => ({ about: t })) });
}
for (let i = 0; i < 6; i += 1) addOwn(id(), i === 0 ? 'settings' : 'template', {});
const t0 = performance.now();
const bigBuilt = m.buildWorldIndex({ own: big.own, world: { places: big.places, entries: big.entries } });
const t1 = performance.now();
const bigJson = JSON.stringify(bigBuilt);
const t2 = performance.now();
const bigIndex = m.readWorldIndex(JSON.parse(bigJson));
const t3 = performance.now();
assert.equal(bigIndex.towers.size, PARTS * PER);
assert.equal(bigIndex.parts.length, PARTS);
assert.equal(m.wantsPicker(bigIndex), true);
const one = m.partsScope(bigIndex, ['czesc-07']);
const three = m.partsScope(bigIndex, ['czesc-01', 'czesc-02', 'czesc-03']);
const t4 = performance.now();
const all = m.partsScope(bigIndex, bigIndex.parts.map((p) => p.key));
const t5 = performance.now();
assert.equal(all.ids.size, big.own.length);
assert.equal(all.info.outside.size, 0);
assert.ok(one.ids.size < big.own.length / 10);

/* Der Speicher mit diesem Verzeichnis: versiegelt, ein Teil gegen alles. */
const bigRows = await Promise.all([...big.own, { id: id(), kind: m.INDEX_KIND, data: bigBuilt, updatedAt: at() }].map((e) => rowOf(e)));
const timeSync = async (scope) => {
  const server = fakeServer(bigRows);
  const store = m.readOnlyStore({ libraryId: randomUUID(), areaId: lib.areaId }, server.source, keys);
  const s = performance.now();
  await store.peek([m.INDEX_KIND, 'view']);
  if (scope !== null) store.setScope(scope);
  await store.sync();
  return { ms: performance.now() - s, entries: store.all().length, picked: server.calls.reduce((a, c) => a + (c.ids ?? 0), 0) };
};
const syncOne = await timeSync(one);
const syncAll = await timeSync(null);
assert.equal(syncAll.entries, bigRows.length);
assert.equal(syncOne.entries, one.ids.size + 1, "der Teil und das Verzeichnis");
ok(`Messung: ${PARTS * PER} Türme in ${PARTS} Teilen, ${big.own.length} Einträge`);
const kb = (n) => `${(n / 1024).toFixed(0)} KiB`;
console.log(`     Verzeichnis: ${kb(bigJson.length)} JSON (vor dem Versiegeln), bauen ${(t1 - t0).toFixed(0)} ms, lesen ${(t3 - t2).toFixed(0)} ms, Wahl aller Teile ${(t5 - t4).toFixed(0)} ms`);
console.log(`     ein Teil (czesc-07): ${one.info.inside.size} Türme drinnen, ${one.info.outside.size} grau ausserhalb → ${one.ids.size} Einträge (${(100 * one.ids.size / big.own.length).toFixed(1)} %)`);
console.log(`     drei Teile: ${three.info.inside.size} Türme, ${three.info.outside.size} ausserhalb → ${three.ids.size} Einträge (${(100 * three.ids.size / big.own.length).toFixed(1)} %)`);
console.log(`     alles: ${all.ids.size} Einträge; für alle (shared): ${bigIndex.shared.length}`);
console.log(`     Speicher (Node, ohne Netz): ein Teil ${syncOne.entries} Einträge in ${syncOne.ms.toFixed(0)} ms (${syncOne.picked} per pick) — alles ${syncAll.entries} in ${syncAll.ms.toFixed(0)} ms`);

await rm(workspace, { recursive: true, force: true });
console.log(`\napp-world-index-check: ${passed} passed`);
