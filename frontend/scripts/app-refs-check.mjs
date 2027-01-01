/**
 * 2026-12-29 — REFERENCES BETWEEN THE FIVE PARTS (`src/app/refs/`), without a browser and without a service:
 *   1. directions: what is offered for something new, and that existing targets stay;
 *   2. public things point only at public things (D70): what existed before is saved and imported as ever and only named; the new kinds are refused;
 *   3. who builds on it: over the Bibliotheca, the Lexicon and its layers, other bases by "@@", the Scriptorium, the Cantorium and Orbis;
 *   4. what cannot be read is named and nothing waits for it; what is open answers first; the search can be stopped;
 *   5. `shelf:entry` opened: title, definition, sources by role, address, for a slide and in the language asked for.
 *
 *   node scripts/app-refs-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const workspace = await mkdtemp(join(tmpdir(), 'app-refs-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}refs/parts';
export * from '${app}refs/names';
export * from '${app}refs/publicOnly';
export * from '${app}refs/guard';
export * from '${app}refs/dependants';
export * from '${app}refs/openReference';
export { lookupFrom, openWords } from '${app}refs/slideLookup';
export { slideParts } from '${app}orbis/ui/SlideFace';
export { MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { loadSources } from '${app}cogita/sources';
export { addLexiconKinds } from '${app}cogita/lexicon/start';
export { isLexicon, kindIdOf } from '${app}cogita/lexicon/scheme';
export { layeredOf } from '${app}cogita/lexicon/layers';
export { LayersBox, LexiconField } from '${app}cogita/lexicon/LexiconParts';
export { CogitaContext } from '${app}cogita/ui';
export { Found } from '${app}refs/BuildsOnThis';
export { createElement } from '${app}../../node_modules/react/index.js';
export { renderToStaticMarkup } from '${app}../../node_modules/react-dom/server.browser.js';
export { storeOf } from '${app}library/libraryStore';
export { openLibraries } from '${app}library/library';
export { newId } from '${app}core/ids';
export { planImport } from '${app}cogita/json';
export { incomingIn } from '${app}cogita/worldsImport';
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

/* -- 1. Directions ------------------------------------------------------------------------------------------------------------------ */

const PARTS = ['bibliotheca', 'lexicon', 'orbis', 'scriptorium', 'cantorium'];
const offered = (from) => PARTS.filter((to) => m.offersReference(from, to));
assert.deepEqual(offered('orbis'), ['bibliotheca', 'lexicon', 'orbis']);
assert.deepEqual(offered('lexicon'), ['bibliotheca', 'lexicon']);
assert.deepEqual(offered('scriptorium'), PARTS);
assert.deepEqual(['books', 'liturgy', 'knowledge', 'orbis', 'writing', 'studio', undefined].map(m.partOfCollection), ['bibliotheca', 'bibliotheca', 'lexicon', 'orbis', 'scriptorium', 'cantorium', 'bibliotheca']);
const kinds = [{ id: 'work' }, { id: 'text' }, { id: 'sermon-type' }, { id: 'k1' }];
assert.deepEqual(m.offeredTargets(true, kinds, (id) => id === 'sermon-type', new Set()).map((k) => k.id), ['work', 'k1']);
assert.deepEqual(m.offeredTargets(true, kinds, (id) => id === 'sermon-type', new Set(['text'])).map((k) => k.id), ['work', 'text', 'k1']);
/* A base that is no Lexicon is offered what it was offered before there was one (3e0b9c9e5: every library, every kind). */
assert.deepEqual(m.offeredTargets(false, kinds, (id) => id === 'sermon-type', new Set()), kinds);
assert.deepEqual(['books', 'liturgy', 'knowledge', 'writing', 'studio', 'orbis'].map((k) => m.offersSource(false, m.partOfCollection(k))), [true, true, true, true, true, false]);
assert.deepEqual(['books', 'liturgy', 'knowledge', 'writing', 'studio', 'orbis'].map((k) => m.offersSource(true, m.partOfCollection(k))), [true, true, true, false, false, false]);
const own8 = { data: { name: 'Fact', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'supports', label: 'Supports', type: 'ref', multi: true }] } };
const [plain8, lex8, mixed8] = ['p8', 'l8', 'm8'].map((id) => new m.CogitaLibrary(new m.MemoryStore(id, 'a'), true));
assert.equal(m.isLexicon(plain8), false, 'an empty base');
await plain8.store.save({ kind: 'kind', ...own8 });
await m.addLexiconKinds(lex8);
const factKind = (await mixed8.store.save({ kind: 'kind', ...own8 })).id;
await m.addLexiconKinds(mixed8);
assert.deepEqual([plain8, lex8, mixed8].map((l) => m.isLexicon(l)), [false, true, false]);
ok('directions: offered for what is new; a field that points at texts already keeps them; a base that is no Lexicon keeps every choice');

/* An entry of a kind somebody made shows none of the boxes of a Lexicon, also if it has a field "supports". */
const source8 = await mixed8.saveEntity({ kinds: [m.kindIdOf(mixed8, 'term')], data: { name: 'Term' } });
const fact8 = await mixed8.saveEntity({ kinds: [factKind], data: { name: 'A fact', supports: [source8.id] } });
const thought8 = await mixed8.saveEntity({ kinds: [m.kindIdOf(mixed8, 'thought')], data: { statement: 'A thought', supports: [source8.id] } });
await mixed8.saveEntity({ kinds: [m.kindIdOf(mixed8, 'addition')], data: { of: fact8.id, text: 'More' } });
const boxes = (id) => m.renderToStaticMarkup(m.createElement(m.CogitaContext.Provider, { value: { lib: mixed8, writes: true } }, m.createElement(m.LayersBox, { entity: mixed8.entity(id), onOpen: () => undefined })));
assert.equal(boxes(fact8.id), '');
assert.match(boxes(thought8.id), /data-lexicon-role="supports"/);
assert.deepEqual([m.layeredOf(mixed8, fact8.id).sources, m.layeredOf(mixed8, thought8.id).sources.length], [[], 1]);
/* The editor stores no guess: in a base that has not said its language the text above is of an unknown one, until somebody says it. */
const termKind8 = m.kindIdOf(mixed8, 'term'), nameField = mixed8.kind(termKind8).fields.find((f) => f.key === 'name');
const fieldBox = (data) => m.renderToStaticMarkup(m.createElement(m.CogitaContext.Provider, { value: { lib: mixed8, writes: true } }, m.createElement(m.LexiconField, { field: nameField, kinds: [termKind8], data, writes: true, onPatch: () => undefined })));
assert.match(fieldBox({ name: 'Siła' }), /Nobody has said yet.*data-lexicon-is="pl"/);
await mixed8.saveSettings({ language: 'pl' });
assert.match(fieldBox({ name: 'Siła' }), /The text above is in Polish/);
assert.doesNotMatch(fieldBox({ name: 'Siła' }), /data-lexicon-is/);
ok('the boxes of a thought and of the layers: only for the ready-made kinds; the editor stores no guessed language');

/* -- 2. Public only at public --------------------------------------------------------------------------------------------------------- */

const ids = Object.fromEntries(['open', 'closed', 'openWork', 'closedWork', 'closedWork2', 'entry'].map((n) => [n, m.newId()]));
const row = (libraryId, kind, open) => ({ libraryId, areaId: `area-${libraryId}`, kind, writes: true, entries: 1, epoch: 1, nameSealed: '', nameEpoch: 1, areaPublic: open, areaRuleAt: open ? '2026-01-01T00:00:00Z' : null });
const rows = [row(ids.open, 'knowledge', true), row(ids.closed, 'books', false), row('desk', 'writing', true), row('agreed-not', 'books', true)];
rows[3].areaRuleAt = null;
await m.openLibraries({}, rows);
assert.deepEqual(rows.map((r) => m.readByAll(r)), [true, false, true, false]);
assert.equal(m.readByAll(undefined), undefined);
assert.deepEqual([ids.open, ids.closed, 'desk', 'nobody'].map(m.checksReferences), [true, false, false, false], 'only public collections, and never the one that saves while one writes');

const stored = (libraryId, id, kind, data, version = 1) => ({ libraryId, id, kind, data, version, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, publishedAs: null });
const ring = {};
const open = m.storeOf(ring, rows[0]), closed = m.storeOf(ring, rows[1]);
for (const [store, list] of [[open, [stored(ids.open, ids.openWork, 'work', { title: 'Open work' })]], [closed, [stored(ids.closed, ids.closedWork, 'work', { title: 'Closed work' }), stored(ids.closed, ids.closedWork2, 'work', { title: 'Second' })]]]) { for (const e of list) store.put(e); store.loaded = true; }
const key = { epoch: 1, key: crypto.getRandomValues(new Uint8Array(32)) };
const save = (store, input) => store.prepare(input, key).then(() => 'saved', (e) => e.message);
const entity = (data, more = {}) => ({ id: ids.entry, kind: 'entity', data: { _kinds: ['k'], ...data }, ...more });
/* What existed before: nothing is refused, whatever it points at. */
for (const [name, input] of Object.entries({
  field: entity({ on: ids.closedWork }), text: entity({ text: `See [@${ids.closedWork}, p. 3].` }), unknown: entity({ on: m.newId() }),
  settings: { kind: 'settings', data: { sources: [{ id: ids.closed, kind: 'books', name: 'My shelf' }] } }, quote: { kind: 'quote', data: { text: 'x', work: ids.closedWork } }
})) assert.equal(await save(open, input), 'saved', name);
/* The new kinds. */
const termKind = m.newId();
open.put(stored(ids.open, termKind, 'kind', { _ref: 'lexicon/term', name: 'Lexicon: term' }));
const term0 = (data, more = {}) => ({ id: ids.entry, kind: 'entity', data: { _kinds: [termKind], ...data }, ...more });
assert.equal(await save(open, term0({ sources: [ids.openWork] })), 'saved');
const refused = await save(open, term0({ sources: [ids.closedWork] }));
assert.match(refused, /Closed work/);
assert.match(refused, /Make .* public first, or choose something public\./);
assert.match(await save(open, term0({ definition: `See [@${ids.closedWork}, p. 3].` })), /Closed work/, 'also in a text');
assert.equal(await save(open, term0({ sources: [m.newId()] })), 'saved', 'a target nobody here knows is not judged');
assert.equal(await save(closed, term0({ sources: [ids.closedWork] })), 'saved');
ok('a public collection: entries of the kinds that existed before are saved as ever; only the new kinds of the Lexicon take no new reference to what not everybody can read');

open.put(stored(ids.open, ids.entry, 'entity', { _kinds: [termKind], sources: ids.closedWork }));
assert.equal(await save(open, term0({ sources: ids.closedWork, name: 'changed' })), 'saved');
assert.match(await save(open, term0({ sources: [ids.closedWork, ids.closedWork2] })), /Second/);
assert.equal(await save(open, { ...term0({ sources: ids.closedWork2 }), id: m.newId(), restoreVersion: 3 }), 'saved', 'what comes back from the trash stands as it was');
const inPlan = (planned) => m.hiddenInPlan(ids.open, planned, (id) => open.own(id)?.data, (t) => open.byKey(t)?.id, [open, closed]);
const plan = await inPlan([{ id: ids.entry, data: { _kinds: [termKind], sources: ids.closedWork } }, { id: m.newId(), data: { _kinds: [termKind], sources: ids.closedWork2 } }]);
assert.equal(plan.refused.length, 1);
assert.match(plan.refused[0], /Second/);
assert.match(plan.warning, /^1 reference leads .*Closed work/);
assert.deepEqual(m.hiddenNames(ids.open, 'entity', { on: ids.closedWork }, () => undefined, [open, closed]).length, 1, 'the line beside a reference');
assert.deepEqual(m.hiddenNames(ids.open, 'entity', { on: ids.openWork }, () => undefined, [open, closed]), []);
ok('what stood there before is only named; the preview of an import tells both apart');

/* An import into a public base, against the same import where nothing is checked: byte for byte the same plan and the same entries. */
open.delete?.(ids.entry);
const course = { format: 'recreatio.cogita.course', version: 1, kinds: [{ ref: '@fact', name: 'Fact', fields: [{ key: 'name', label: 'Name', type: 'line', role: 'name' }, { key: 'on', label: 'On', type: 'ref', multi: true, to: ['work'] }, { key: 'text', label: 'Text', type: 'markup' }] }],
  entities: [1, 2, 3, 4, 5].map((n) => ({ ref: `@fact-${n}`, kinds: ['@fact'], data: { name: `Fact ${n}`, on: [n % 2 === 0 ? ids.closedWork : ids.closedWork2], text: `As [@${ids.closedWork}, p. ${n}] says.` } })) };
const base = new m.CogitaLibrary(open, true);
base.setSources([{ id: ids.closed, kind: 'books', store: closed, lib: null }]);
const bring = async () => {
  const got = m.planImport(base, JSON.parse(JSON.stringify(course)), {});
  assert.ok(!('error' in got), got.error);
  const names = new Map();
  const calm = (v) => JSON.stringify(v).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => { if (Object.values(ids).includes(id)) return id; if (!names.has(id)) names.set(id, `#${names.size}`); return names.get(id); });
  const saved = [];
  for (const e of [...got.entities, ...got.docs]) saved.push((await open.prepare({ id: e.id, kind: e.kind ?? 'entity', data: { ...e.data, ...(e.kinds === undefined ? {} : { _kinds: e.kinds }) } }, key)).data);
  return { got, warnings: calm(got.warnings), saved: calm(saved) };
};
const agreed = rows[0].areaRuleAt;
rows[0].areaRuleAt = null;
assert.equal(m.checksReferences(ids.open), false);
const plain = await bring();
rows[0].areaRuleAt = agreed;
assert.equal(m.checksReferences(ids.open), true);
const checked = await bring();
assert.equal(checked.saved, plain.saved);
assert.equal(checked.warnings, plain.warnings);
assert.ok(checked.saved.includes(ids.closedWork) && checked.got.entities.length === 5);
const told = await inPlan([...checked.got.entities, ...checked.got.docs]);
assert.deepEqual(told.refused, []);
assert.match(told.warning, /^2 references lead .*Second.*Closed work.*They are saved all the same\.$/);
ok('an import into a public base with references into a closed library: the same entries and warnings as without the check, and one line more');

/* -- 3. Who builds on it --------------------------------------------------------------------------------------------------------------- */

/* The entries have real ids; here they are called by short names. */
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NAMES = ['w1', 'w2', 'q1', 't1', 't2', 'a1', 'c1', 's1', 'v1', 'set1', 'set2', 'set3'];
const U = Object.fromEntries(NAMES.map((n, i) => [n, uuid(i + 1)]));
const NAMED = /(?<=["|:@])(w1|w2|q1|t1|t2|a1|c1|s1|v1|set1|set2|set3)(?=["\],|])/g;
const real = (v) => JSON.parse(JSON.stringify(v).replace(NAMED, (n) => U[n]));
const short = (text) => NAMES.reduce((x, n) => x.replaceAll(U[n], n), text);
const entry = (id, kind, data, more = {}) => ({ id, kind, data, ...more });
const collections = real({
  books: { part: 'bibliotheca', entries: [entry('w1', 'work', { title: 'Principia' }, { key: 'newton1687' }), entry('q1', 'quote', { text: 'Every body …', work: 'w1', locator: 'p. 13' }), entry('w2', 'work', { title: 'Other' })] },
  lex: { part: 'lexicon', entries: [
    entry('set1', 'settings', { handle: 'physics', sources: [{ id: 'books', kind: 'books', name: 'Books' }] }),
    entry('t1', 'entity', { _kinds: ['term'], _ref: 'physics/inertia', name: 'Inertia', sources: [{ value: 'w1', locator: 'p. 1' }] }),
    entry('t2', 'entity', { _kinds: ['term'], _ref: 'physics/force', name: 'Force', related: ['t1'] })
  ] },
  upper: { part: 'lexicon', entries: [entry('set2', 'settings', { handle: 'school', sources: [{ id: 'lex', kind: 'knowledge', name: 'Lex' }] }), entry('a1', 'entity', { _kinds: ['addition'], of: 't1', text: 'More' })] },
  other: { part: 'lexicon', entries: [entry('set3', 'settings', { handle: 'chem', worlds: [{ id: 'lex', handle: 'physics', name: 'Lex' }] }), entry('c1', 'entity', { name: 'Mass', needs: ['@@physics:@physics/inertia'] })] },
  desk: { part: 'scriptorium', entries: [entry('log1', 'importlog', { at: '2026-12-31T22:48', undo: '@t1', changes: [{ id: 't1', kind: 'entity', title: 'Rest', change: 'new' }] }), entry('s1', 'text', { title: 'A sermon', body: 'He says [@newton1687, p. 40] that [[rest|@t1]] is nothing special.' })] },
  studio: { part: 'cantorium', entries: [entry('v1', 'song', { title: 'Song', work: 'w2' })] }
});
const slide = (n, text) => ({ n, name: `s${n}`, text });
/* as the app writes them: the title stands in the index of the world, never in the pack */
const TITLES = {};
const tower = (id, title, more = {}) => (TITLES[id] = title, { id, slides: [], entrances: [], groups: [], questions: [], bridges: [], ...more });
const file = (name, towers) => ({ file: name, hash: '', bytes: 1, towers });
const packs = real({
  p1: { v: 1, towers: [
    tower('orb:1', 'Rest and motion', { slides: [slide(1, { en: 'A body has [[inertia|lex:inertia]].', de: 'Ein Körper hat [[Trägheit|lex:inertia]].' }), slide(2, '![Every body|bib:q1, p. 13]')], groups: [{ n: 1, name: 'g', title: 'G' }] }),
    tower('orb:2', 'Force', { rests: [{ on: 'lex:t2', role: 'explains' }], entrances: [{ n: 1, name: 'e', needs: ['orb:1'], slides: [slide(3, 'Read [[Newton|bib:newton1687]].')] }] })
  ] },
  p2: { v: 1, towers: [tower('high:1', 'Built above', { entrances: [{ n: 2, name: 'e', needs: ['orb:1'], slides: [] }], slides: [slide(9, 'As [[inertia|lex:physics/inertia]] says.')] })] }
});
const region = (n, name, list, uses = []) => ({ v: 1, own: { n, name, parent: null, order: n, title: name, question: '?', land: [], chunk: 'c' }, towers: list[0].towers.length, packs: list, uses });
const world = (id, more) => ({ v: 1, handle: id, title: `World ${id}`, language: 'en', audience: '', viewpoint: '', shelves: [], state: 1, next: { tower: 9, region: 9, inner: 9 }, ...more });
const rowsOf = (list) => list.map((id, i) => ({ id, name: id, title: TITLES[id] ?? id, ways: [], groups: [], x: i, y: 0, height: 0, minutes: 1 }));
const layers = {
  orb: { id: 'orb', world: world('orb', { shelves: [{ name: 'lex', library: 'lex', part: 'lexicon' }, { name: 'bib', library: 'books', part: 'bibliotheca' }] }), regions: [region(1, 'Mechanics', [file('p1', ['orb:1', 'orb:2'])])], chunks: [], skeleton: { 'orb:1': rowsOf(['orb:1', 'orb:2']) } },
  high: { id: 'high', world: world('high', { base: { library: 'orb', state: 1 } }), regions: [region(1, 'More', [file('p2', ['high:1'])], ['orb:1'])], chunks: [], skeleton: { 'high:1': rowsOf(['high:1']) } }
};
const readers = ({ closed: shut = {}, open: near = [], log = [], slow = null } = {}) => ({
  pause: () => Promise.resolve(),
  collections: async () => [...Object.keys(collections).map((library) => ({ library, name: `The ${library}`, part: collections[library].part, open: near.includes(library) })), ...Object.keys(layers).map((library) => ({ library, name: `World ${library}`, part: 'orbis', open: false }))],
  shelf: async (one) => {
    log.push(one.library);
    if (slow === one.library) await new Promise(() => undefined);
    if (shut[one.library] !== undefined) throw new m.CannotRead(shut[one.library]);
    const { entries } = collections[one.library];
    return { library: one.library, entries: () => entries, ownByKey: (k) => entries.find((e) => e.key?.toLowerCase() === k.toLowerCase()), title: (e) => e.data.title ?? e.data.name ?? '', href: (e) => `#/${one.library}/${e.id}` };
  },
  layer: async (one, whole) => {
    if (shut[one.library] !== undefined) throw new m.CannotRead(shut[one.library]);
    return { layer: whole ? layers[one.library] : { ...layers[one.library], skeleton: {} }, pack: async (_r, f) => packs[f.file], href: (kind, id) => `#/${one.library}/${kind}/${id}` };
  }
});
const list = (d) => d.found.map((f) => short([f.part, f.way, f.id, f.target, f.place].join(' '))).sort();
const look4 = (what, by, options) => m.lookFor(Array.isArray(what) ? what.map((n) => U[n] ?? n) : what, by, options);
const before = JSON.stringify([collections, layers, packs]);

const all = await look4(['t1'], readers());
assert.deepEqual(list(all), [
  'lexicon addition a1 t1 ', 'lexicon entry c1 t1 ', 'lexicon entry t2 t1 ', 'orbis slide high:1 t1 ', 'orbis slide orb:1 t1 ', 'scriptorium entry s1 t1 '
].sort());
assert.deepEqual([all.done, all.blind, all.looking.length, all.unchecked.length], [true, false, 0, 0]);
assert.equal(all.found.find((f) => f.id === 'orb:1').title, 'Rest and motion');
assert.equal(all.found.find((f) => f.id === 'orb:1').href, '#/orb/tower/orb:1');
ok('an entry of a Lexicon: from its own base, a layer above, another base by "@@", a text, slides of both layers of Orbis');

assert.deepEqual(list(await look4(['w1'], readers())), ['bibliotheca entry q1 w1 p. 13', 'lexicon entry t1 w1 p. 1', 'orbis slide orb:2 w1 ', 'scriptorium entry s1 w1 p. 40'].sort());
assert.deepEqual(list(await look4(['q1'], readers())), ['orbis slide orb:1 q1 p. 13']);
assert.deepEqual(list(await look4(['w2'], readers())), ['cantorium entry v1 w2 ']);
assert.deepEqual(list(await look4(['t2'], readers())), ['orbis rest orb:2 t2 ']);
assert.deepEqual(list(await look4(['t1', 't2'], readers({}))).filter((x) => x.includes(' t2 t1')), [], 'what goes along does not count as built on it');
ok('passages, works, songs, and what a tower rests on');

const whole = await look4({ collections: ['lex'] }, readers());
assert.deepEqual(whole.found.filter((f) => f.target === 'lex').map((f) => `${f.library} ${f.way}`).sort(), ['orb shelf', 'other source', 'upper source']);
assert.ok(whole.found.some((f) => f.id === U.a1) && whole.found.some((f) => f.id === 'orb:2'));
assert.ok(whole.found.every((f) => f.library !== 'lex'));
assert.deepEqual((await look4({ collections: ['orb'] }, readers())).found.filter((f) => f.way === 'layer').map((f) => [f.library, f.target]), [['high', 'orb']]);
ok('a whole collection: everything in it, and what names it as source, shelf or base');

const towers = await look4(['orb:1'], readers());
assert.deepEqual(list(towers).filter((x) => x.startsWith('orbis entrance')), ['orbis entrance high:1 orb:1 ']);
assert.equal(towers.found[0].title, 'Built above');
assert.deepEqual((await look4(['t1'], readers(), { parts: ['orbis'] })).found.map((f) => f.id).sort(), ['high:1', 'orb:1']);
ok('a tower: what the layers above build on it; "explained at length in Orbis" is computed');
assert.equal(JSON.stringify([collections, layers, packs]), before, 'looking changes nothing');

/* -- 4. What cannot be read ------------------------------------------------------------------------------------------------------------- */

const steps = [];
const partly = await look4(['t1'], readers({ closed: { desk: 'offline', high: 'locked', other: 'failed' } }), { onUpdate: (d) => steps.push([d.looking.length, d.done]) });
assert.deepEqual(partly.unchecked.map((u) => [u.library, u.why]).sort(), [['desk', 'offline'], ['high', 'locked'], ['other', 'failed']]);
assert.ok(partly.done && partly.found.some((f) => f.id === U.a1));
assert.deepEqual([steps[0], steps.at(-1)], [[8, false], [0, true]]);
assert.ok(steps.every(([n], i) => i === 0 || n <= steps[i - 1][0]));
const shown = (d) => m.renderToStaticMarkup(m.createElement(m.Found, { now: d }));
const nobody = await look4(['a1'], readers());
assert.deepEqual(nobody.found, []);
assert.match(shown(nobody), /No collection you can read builds on this\..*Not searched: pages, courses and calendars\./);
assert.match(shown(all), /Not searched: pages/);
assert.doesNotMatch(shown({ ...nobody, done: false }), /Not searched|No collection/, 'nothing is said before the search is over');
ok('what cannot be read is named with the reason, the rest is found; each step is told; where nobody looks is said too');

const blind = await look4(['t1'], { ...readers(), collections: async () => { throw new Error('no network'); } });
assert.deepEqual([blind.done, blind.blind, blind.found.length], [true, true, 0]);
const log = [];
await look4(['s1'], readers({ log, open: ['desk', 'studio'] }));
assert.deepEqual(log.slice(0, 2).sort(), ['desk', 'studio'].slice(0, 2));
assert.equal(new Set(log).size, log.length, 'each collection is opened once');
const stop = new AbortController();
const heard = [];
const hung = look4(['w1'], readers({ slow: 'studio' }), { signal: stop.signal, onUpdate: (d) => heard.push(d) });
await new Promise((r) => { setTimeout(r, 50); });
assert.ok(heard.at(-1).found.length > 0 && !heard.at(-1).done, 'what is found already is there while one collection is still coming');
stop.abort();
const count = heard.length;
await new Promise((r) => { setTimeout(r, 20); });
assert.equal(heard.length, count);
void hung;
ok('without the list it says so; the open ones first, each once; one slow collection holds back nothing found; it can be stopped');

const many = { ...readers(), collections: async () => [{ library: 'big', name: 'Big', part: 'lexicon', open: true }], shelf: async () => big };
const bigEntries = Array.from({ length: 50_000 }, (_, i) => entry(uuid(1000 + i), 'entity', { _kinds: ['k'], name: `Entry ${i}`, text: `Some words about [[thing|@${uuid(1000 + ((i * 7) % 50_000))}]] and more.`, on: [uuid(1000 + ((i + 1) % 50_000))] }));
const big = { library: 'big', entries: () => bigEntries, ownByKey: () => undefined, title: (e) => e.data.name, href: () => '' };
const began = Date.now();
const found = await look4([uuid(1010)], many);
const took = Date.now() - began;
assert.ok(found.found.some((f) => f.id === uuid(1009)));
assert.ok(took < 15_000, `${took} ms for 50,000 entries`);
ok(`50,000 entries in ${took} ms`);

/* -- 5. shelf:entry --------------------------------------------------------------------------------------------------------------------- */

const WORDS = 'A [[body|lex:inertia]] and [[a place|map:rome]], [[x|@lex:force]], not https://x.y/z.\n![Every body|bib:q1, p. 13]\n![bib:q1]';
assert.deepEqual(m.refsInWords(WORDS).map((r) => [r.ref, r.place, r.quote]), [['lex:inertia', '', false], ['lex:force', '', false], ['bib:q1', 'p. 13', true], ['bib:q1', '', true]]);
assert.deepEqual(m.slideParts(WORDS).filter((p) => p.kind === 'quote').map((p) => [p.ref, p.place]), m.refsInWords(WORDS).filter((r) => r.quote).map((r) => [r.ref, r.place]), 'the slide reads the same');

const book = new m.MemoryStore('shelf-books', 'a1');
const newton = await book.save({ kind: 'person', data: { givenNames: 'Isaac', surname: 'Newton' } });
const work = await book.save({ kind: 'work', key: 'principia', data: { title: 'Principia', workType: 'book', authors: [newton.id], year: '1687' } });
const quote = await book.save({ kind: 'quote', key: 'law1', data: { text: 'Every body *perseveres*.', work: work.id, locator: 'p. 13' } });
const lib = new m.CogitaLibrary(new m.MemoryStore('shelf-lex', 'a2'), true);
await lib.saveSettings({ sources: [{ id: 'shelf-books', kind: 'books', name: 'Books' }] });
lib.setSources((await m.loadSources(lib, async () => book)).loaded);
await m.addLexiconKinds(lib);
const term = await lib.saveEntity({ kinds: [m.kindIdOf(lib, 'term')], data: { name: 'Inertia', name__in: 'en', name__de: 'Trägheit', definition: 'A body keeps its motion.', sources: [{ value: work.id, locator: 'p. 2' }] } });
const thought = await lib.saveEntity({ kinds: [m.kindIdOf(lib, 'thought')], data: { statement: 'Rest is motion.', supports: [{ value: quote.id, locator: 'p. 13' }], contradicts: [work.id] } });
await lib.saveEntity({ kinds: [m.kindIdOf(lib, 'addition')], data: { of: thought.id, explains: [{ value: work.id, locator: 'p. 99' }] } });
await lib.store.save({ ...lib.store.own(term.id), data: { ...lib.store.own(term.id).data, _ref: 'physics/inertia' } });
const shelves = [{ name: 'lex', library: 'shelf-lex', part: 'lexicon' }, { name: 'bib', library: 'shelf-books', part: 'bibliotheca' }, { name: 'gone', library: 'nowhere', part: 'lexicon' }];
const from = { lexicon: async (id) => (id === 'shelf-lex' ? lib : null), books: async (id) => (id === 'shelf-books' ? book : null) };
const opened = (ref, more = {}) => m.openReference(ref, { shelves, readers: from, language: 'en', ...more });

const inertia = await opened('lex:inertia');
assert.deepEqual([inertia.ok, inertia.title, inertia.definition, inertia.id], [true, 'Inertia', 'A body keeps its motion.', term.id]);
assert.equal(inertia.sources.length, 1);
assert.match(inertia.sources[0].title, /Principia.*p\. 2/);
assert.ok(inertia.href.includes(term.id) && inertia.href.includes('shelf-lex'));
assert.equal((await opened('LEX:@physics/inertia', { language: 'de' })).title, 'Trägheit');
const said = await opened(`lex:${thought.id}`);
assert.equal(said.definition, 'Rest is motion.');
assert.deepEqual(said.sources.map((s) => [s.role, s.place]), [['supports', 'p. 13'], ['contradicts', ''], ['explains', 'p. 99']]);
ok('an entry of a Lexicon: title, definition, sources of all its layers with role and place, address, in the language asked for');

/* Two layers that both call their Lexicon "lex": each slide looks on the shelves of ITS layer. */
const upperLex = { name: 'lex', library: 'shelf-upper', part: 'lexicon' };
const stack = [{ id: 'base', world: { shelves: [shelves[0], shelves[1]] } }, { id: 'mid', world: { shelves: [] } }, { id: 'top', world: { shelves: [upperLex] } }];
const on = (layer) => m.shelvesIn(stack, layer).map((s) => s.library);
assert.deepEqual(['base', 'mid', 'top', 'nobody'].map(on), [['shelf-lex', 'shelf-books'], ['shelf-lex', 'shelf-books'], ['shelf-upper', 'shelf-lex', 'shelf-books'], []], 'the own shelves first, then those beneath, never those above');
const asked = [];
const two = { lexicon: async (id) => { asked.push(id); return id === 'shelf-lex' ? lib : null; }, books: from.books };
assert.equal((await m.openReference('lex:inertia', { shelves: m.shelvesIn(stack, 'base'), readers: two, language: 'en' })).title, 'Inertia');
assert.equal((await m.openReference('lex:inertia', { shelves: m.shelvesIn(stack, 'top'), readers: two, language: 'en' })).ok, false);
assert.deepEqual(asked, ['shelf-lex', 'shelf-upper']);
assert.equal((await m.openReference('lex:inertia', { shelves: [{ ...upperLex, library: '00000000-0000-4000-8000-000000000000' }], readers: two })).why, 'closed');
assert.equal(asked.length, 2, 'a shelf without a collection asks nobody');
ok('two layers with a shelf of the same name: every slide finds the entry of its own layer');

const law = await opened('bib:law1', { place: 'p. 13' });
assert.equal(law.text, 'Every body perseveres.');
assert.match(law.origin, /Newton.*Principia.*p\. 13/);
assert.deepEqual([(await opened('nonsense')).why, (await opened('foo:bar')).why, (await opened('gone:x')).why, (await opened('lex:nothing')).why], ['form', 'shelf', 'closed', 'entry']);
const look = m.lookupFrom(await m.openWords([{ en: '[[body|lex:inertia]] [[x|lex:nothing]]' }, '![bib:law1, p. 13]'], { shelves, readers: from, language: 'en' }));
assert.equal(look.term('lex:inertia').title, 'Inertia');
assert.equal(look.term('lex:nothing'), undefined);
assert.match(look.quote('bib:law1', 'p. 13').origin, /Principia/);
assert.equal(look.openQuote, undefined, 'the line under a quotation is only read');
const seenQuotes = []; m.lookupFrom(new Map([['bib:law1|p. 13', law]]), (r) => seenQuotes.push(r), true).openQuote('bib:law1', 'p. 13');
assert.deepEqual(seenQuotes, [law], 'with the switch it opens the card of its source');
assert.equal(look.quote('bib:law1', 'p. 13').text, 'Every body perseveres.');
ok('a passage of the Bibliotheca; what is missing says why; ready for the slides');

/* -- 6. Other bases by "@@", as the bases that point call them; joined entries --------------------------------------------------------------- */

const storeReaders = (libs) => ({
  pause: () => Promise.resolve(),
  collections: async () => libs.map(({ lib: l, part = 'lexicon' }) => ({ library: l.libraryId, name: l.libraryId, part, open: true })),
  shelf: async (c) => { const { store } = libs.find((l) => l.lib.libraryId === c.library).lib; return { library: c.library, entries: () => store.all(), ownByKey: (k) => store.ownByKey(k), title: (e) => String(e.data.name ?? e.id), href: () => '' }; },
  layer: async () => { throw new Error('no layers here'); }
});
const baseNamed = async (id, settings) => { const l = new m.CogitaLibrary(new m.MemoryStore(id, `area-${id}`), true); if (settings !== null) await l.saveSettings(settings); return l; };
const [idA, idB, idC] = [m.newId(), m.newId(), m.newId()];
const oldName = await baseNamed(idA, { handle: 'mechanics' });   /* once called "physics" */
const namesake = await baseNamed(idB, { handle: 'physics' });    /* another base that has this name today */
const fact = await oldName.saveEntity({ kinds: ['k'], data: { name: 'Inertia' }, marks: { _ref: 'x/inertia' } });
const other = await namesake.saveEntity({ kinds: ['k'], data: { name: 'Something else' }, marks: { _ref: 'x/inertia' } });
const points = await baseNamed(idC, { handle: 'chem', worlds: [{ id: idA, handle: 'physics', name: 'Physics' }] });
const from1 = await points.saveEntity({ kinds: ['k'], data: { name: 'Mass', needs: ['@@physics:@x/inertia'], text: 'See [[this|@@physics:@x/inertia]].' } });
const three = storeReaders([{ lib: oldName }, { lib: namesake }, { lib: points }]);
assert.deepEqual((await m.lookFor([fact.id], three)).found.map((f) => f.id), [from1.id], 'the name the pointing base has for it counts');
assert.deepEqual((await m.lookFor([other.id], three)).found, [], 'not the base that has this name today');
ok('"@@name:" is read as the pointing base means it, not by the name a base has today');

const kept = await oldName.saveEntity({ kinds: ['k'], data: { name: 'Motion' }, marks: { _ref: 'x/motion' } });
const gone1 = await oldName.saveEntity({ kinds: ['k'], data: { name: 'Movement' }, marks: { _ref: 'x/movement' } });
const gone2 = await oldName.saveEntity({ kinds: ['k'], data: { name: 'Moving' } });
const late = await points.saveEntity({ kinds: ['k'], data: { name: 'By id', on: gone1.id } });
const late2 = await points.saveEntity({ kinds: ['k'], data: { name: 'By the first of two', on: [`@@physics:${gone2.id}`], text: `[[x|@${gone2.id}]]` } });
await oldName.merge(gone1.id, gone2.id);
await oldName.merge(kept.id, gone1.id);
assert.deepEqual((await m.lookFor([kept.id], three)).found.map((f) => [f.id, f.target]).sort(), [[late.id, kept.id], [late2.id, kept.id]].sort(), 'joined in Cogita');
const shelf6 = new m.CogitaLibrary(new m.MemoryStore(m.newId(), 'a'), true);
const oldWork = m.newId();
const bookNow = await shelf6.store.save({ kind: 'work', data: { title: 'Now', _merged: [oldWork] } });
const cites = await points.saveEntity({ kinds: ['k'], data: { name: 'Cites', on: [{ value: oldWork, locator: 'p. 3' }] } });
assert.deepEqual((await m.lookFor([bookNow.id], storeReaders([{ lib: shelf6, part: 'bibliotheca' }, { lib: points }]))).found.map((f) => [f.id, f.target, f.place]), [[cites.id, bookNow.id, 'p. 3']], 'joined in a library');
assert.equal(m.nameBook(shelf6.store.all())(oldWork), bookNow.id);
assert.equal(m.nameBook(oldName.store.all())(gone2.id), kept.id, 'also through two joinings');
ok('what still names an entry by the id it had before it was joined with another one is found');

/* Invented bases: whatever `incomingIn` (the search of today) finds, this one finds too. */
let seed = 20261229;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const pick = (xs) => xs[rnd(xs.length)];
const HANDLES = ['physics', 'mathe', 'chem', 'a-b_c', 'x1'];
let compared = 0;
for (let round = 0; round < 120; round += 1) {
  const bases = [];
  for (let b = 0; b < 3; b += 1) bases.push(await baseNamed(m.newId(), null));
  for (const b of bases) if (rnd(4) > 0) await b.saveSettings({ ...(rnd(4) > 0 ? { handle: pick(HANDLES) } : {}), worlds: bases.filter((x) => x !== b && rnd(5) > 0).map((x) => ({ id: x.libraryId, handle: pick(HANDLES), name: 'w' })) });
  for (const b of bases) b.plain = (await b.store.save({ kind: 'kind', data: { name: 'Thing', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] } })).id;
  const things = [];
  for (const b of bases) for (let n = 0; n < 5; n += 1) {
    const ref = `n/${pick(['one', 'two', 'three', 'four.b', 'five-c'])}`;
    const marks = rnd(5) === 0 ? {} : { _ref: ref, ...(rnd(3) === 0 ? { _refs: [`old/${ref}`, 'n/one'] } : {}) };
    if (rnd(4) === 0) { const d = await b.store.save({ kind: pick(['flow', 'view']), data: { name: `doc ${b.libraryId} ${n}`, ...marks } }); things.push({ b, id: d.id, ref: marks._ref }); }
    else { const e = await b.saveEntity({ kinds: [b.plain], data: { name: `thing ${b.libraryId} ${n}` }, marks }); things.push({ b, id: e.id, ref: marks._ref }); }
  }
  for (const b of bases) for (let n = 0; n < 20; n += 1) {
    const to = pick(things), name = to.ref === undefined || rnd(3) === 0 ? to.id : `@${rnd(2) === 0 ? to.ref.toUpperCase() : to.ref}`;
    const token = `@@${rnd(4) === 0 ? pick(HANDLES) : b.settings().worlds.find((w) => w.id === to.b.libraryId)?.handle ?? pick(HANDLES)}:${name}`, words = `See [[${pick(['this', '', 'a b'])}|${token}]] and more.`;
    const data = pick([{ on: token }, { on: [token] }, { on: [{ value: token }] }, { on: [{ value: token, locator: 'p. 1' }] }, { on: { ref: token, locator: 'p. 2' } }, { text: words }, { blocks: [{ type: 'text', text: words }] }, { text: `\`\`\`\n${words}\n\`\`\`` }, { on: { id: token } }, { text: `  ${token} ` }, { work: [token], locator: 'p. 3' }, { text: `${'x'.repeat(500)} ${words}` }]);
    if (rnd(5) === 0) await b.store.save({ kind: pick(['flow', 'view', 'revision', 'collection']), data: { name: `from ${round} ${n}.`, ...data } });
    else await b.saveEntity({ kinds: [b.plain], data: { name: `from ${round} ${n}.`, ...data } });
  }
  const readersNow = storeReaders(bases.map((l) => ({ lib: l })));
  const target = pick(bases), mine = target.store.all().filter((e) => e.kind !== 'settings' && e.kind !== 'kind');
  const goneNow = rnd(2) === 0 ? mine : [pick(mine)];
  const now = await m.lookFor(goneNow.map((e) => e.id), readersNow);
  const seen = new Set(now.found.map((f) => `${f.library}|${f.title}|${goneNow.find((e) => e.id === f.target)?.data.name}`));
  for (const b of bases) if (b !== target) for (const l of m.incomingIn(b, b.libraryId, target, new Set(goneNow.map((e) => e.id)))) {
    const from = [...b.store.all()].find((e) => l.from === e.id || l.from.includes(String(e.data.name)));
    assert.ok(seen.has(`${b.libraryId}|${from.data.name}|${l.target}`), `round ${round}: ${l.from} → ${l.target} is missed: ${JSON.stringify(from.data)}`);
    compared += 1;
  }
}
assert.ok(compared > 300, `only ${compared} links to compare`);
ok(`120 rounds of invented bases: all ${compared} links the search of today finds are found`);

/* -- The words --------------------------------------------------------------------------------------------------------------------------- */

for (const lang of ['en', 'de', 'pl']) {
  const words = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/refs.json`), 'utf8'));
  for (const way of ['entry', 'addition', 'source', 'shelf', 'layer', 'slide', 'rest', 'region', 'tower', 'entrance', 'question', 'bridge', 'cover']) assert.equal(typeof words.way[way], 'string', `${lang}: ${way}`);
  for (const part of PARTS) assert.equal(typeof words.part[part], 'string');
  for (const k of ['nothing', 'notSearched']) assert.equal(typeof words[k], 'string');
}
ok('every way and every part has its words in three languages');
console.log(`\n${passed} checks passed.`);
process.exit(0);
