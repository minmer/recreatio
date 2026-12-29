/**
 * 2026-12-29 — THE LEXICON (`src/app/cogita/lexicon/`), without a browser and without a service:
 *   1. the ready-made kinds: a scheme file in three languages, imported as any scheme, twice the same; the files in `templates/cogita/`;
 *   2. a thought: one statement, sources with place and role;
 *   3. languages: chosen with a fallback, changed one by one, searched in all, exported and imported again without a loss;
 *   4. an older base goes out byte for byte as before, and an older website finds a text where a text stood;
 *   5. layers over three levels: the upper adds, the lower stays as it is and sees nothing; a missing or changed entry is reported, never lost;
 *   6. a long definition is said, not refused.
 *
 *   node scripts/app-lexicon-check.mjs            (--write: writes the scheme files anew)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const workspace = await mkdtemp(join(tmpdir(), 'app-lexicon-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/lexicon/languages';
export * from '${app}cogita/lexicon/layers';
export * from '${app}cogita/lexicon/scheme';
export { addLexiconKinds, startLexicon } from '${app}cogita/lexicon/start';
export { loadSources } from '${app}cogita/sources';
export { exportCourse, planImport, applyImport } from '${app}cogita/json';
export { memoryBase, MemoryStore } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { storeOf } from '${app}library/libraryStore';
export { sureLang } from '${app}cogita/lang';
export { outsideOf, labelOf } from '${app}cogita/schema';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic',
  plugins: [
    { name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }
  ],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);
await rm(workspace, { recursive: true, force: true });

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const same = (v) => JSON.stringify(v);

/* -- 1. The kinds as a scheme file ---------------------------------------------------------------------------------------------- */

const FILES = { en: 'lexicon.json', de: 'lexicon.de.json', pl: 'lexicon.pl.json' };
const schemes = {};
for (const lang of ['en', 'de', 'pl']) {
  const words = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/lexicon.json`), 'utf8'));
  const say = (key) => { const v = key.split('.').slice(1).reduce((o, k) => o?.[k], words); assert.equal(typeof v, 'string', `${lang}: ${key}`); return v; };
  schemes[lang] = m.lexiconScheme(say);
  const file = join(process.cwd(), '../templates/cogita', FILES[lang]);
  if (process.argv.includes('--write')) await writeFile(file, `${JSON.stringify(schemes[lang], null, 2)}\n`);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), schemes[lang], `${FILES[lang]} is not what the app offers: run with --write`);
}
ok('the scheme files in three languages are what the app offers');

const bases = {};
for (const lang of ['en', 'de', 'pl']) {
  const base = await m.memoryBase(schemes[lang], { libraryId: `lex-${lang}` });
  assert.equal(base.error, undefined, base.error);
  assert.deepEqual(base.warnings, [], `${lang}: ${base.warnings.join('; ')}`);
  assert.deepEqual(m.missingKinds(base.writer), []);
  const again = m.planImport(base.writer, schemes[lang]);
  assert.equal(again.kinds.filter((k) => k.isNew).length, 0);
  /* Another language of the same file finds the same kinds: no second set. */
  assert.equal(m.planImport(base.writer, schemes[lang === 'en' ? 'de' : 'en']).kinds.filter((k) => k.isNew).length, 0);
  bases[lang] = base;
}
ok('imported like any scheme, without a warning; a second time and in another language nothing new');

for (const lang of ['en', 'de', 'pl']) for (const k of schemes[lang].kinds) assert.match(k.name, /^Lexicon: /);
const older = await m.memoryBase({ format: 'recreatio.cogita.schema', version: 1, name: 'x', kinds: [{ name: 'Person', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }] }, { libraryId: 'older' });
assert.equal(m.kindIdOf(older.writer, 'person'), undefined, 'a kind somebody called "Person" is not the ready-made one');
await m.addLexiconKinds(older.writer);
assert.deepEqual(m.missingKinds(older.writer), []);
assert.equal(older.writer.refKinds.filter((k) => k.name === 'Person').length, 1);
assert.deepEqual(await m.addLexiconKinds(older.writer), []);
ok('added to a base that has kinds of its own: nothing of the same name is touched');

/* -- 2. and 3. A thought; languages ------------------------------------------------------------------------------------------------ */

const DOC = {
  format: 'recreatio.cogita.course', version: 1, name: 'Physics', settings: [{ language: 'en' }], kinds: schemes.en.kinds,
  entities: [
    { ref: '@physics/inertia', kinds: ['@lexicon/term'], data: { name: { en: 'Inertia', de: 'Trägheit', pl: 'Bezwładność' }, definition: { en: 'A body keeps its motion.', de: 'Ein Körper behält seine Bewegung.' } } },
    { ref: '@physics/force', kinds: ['@lexicon/term'], data: { name: 'Force', definition: 'What changes motion.' } },
    { ref: '@physics/vis', kinds: ['@lexicon/term'], data: { name: { la: 'Vis' } } },
    { ref: '@physics/rest', kinds: ['@lexicon/thought'], data: {
      statement: { en: 'Rest is a kind of motion.', de: 'Ruhe ist eine Art Bewegung.' },
      supports: [{ value: '@physics/inertia', locator: 'p. 13' }, { value: '@physics/force', locator: 'ch. 2' }], contradicts: [{ value: '@physics/force', locator: 'p. 5' }]
    } }
  ]
};
const { writer: lib, warnings: said, error } = await m.memoryBase(DOC, { libraryId: 'physics' });
assert.equal(error, undefined, error);
assert.deepEqual(said, [], said?.join('; '));
const byRef = (base, ref) => base.entity(base.byImportRef(ref, 'entity').id);
const inertia = byRef(lib, 'physics/inertia'), force = byRef(lib, 'physics/force'), rest = byRef(lib, 'physics/rest'), vis = byRef(lib, 'physics/vis');

assert.deepEqual(m.sourcesOf(rest).map((s) => [s.role, s.target, s.place]), [['supports', inertia.id, 'p. 13'], ['supports', force.id, 'ch. 2'], ['contradicts', force.id, 'p. 5']]);
assert.equal(m.lexiconKindIn(lib, rest.kinds), 'thought');
ok('a thought: one statement, any number of sources, each with its place and its role');

assert.equal(inertia.data.name, 'Inertia');
assert.equal(inertia.data.name__de, 'Trägheit');
assert.ok(Object.values(inertia.data).every((v) => typeof v === 'string'), 'an older website finds a text in every one of these fields');
assert.deepEqual(Object.keys(force.data).filter((k) => k.includes('__')), []);
const kindOfTerm = lib.kind(inertia.kinds[0]);
assert.deepEqual(m.outsideOf(inertia, lib.look), [], 'the languages are no leftovers outside the scheme');
assert.ok(kindOfTerm.fields.every((f) => !f.key.includes('__')));
ok('stored beside the plain text, which stays where it always stood');

const fieldOf = (e) => (key) => lib.kind(e.kinds[0]).fields.find((f) => f.key === key);
const name = (e, lang) => m.spokenData(e.data, lang, fieldOf(e)).name;
assert.deepEqual(['en', 'de', 'pl', 'fr'].map((l) => name(inertia, l)), ['Inertia', 'Trägheit', 'Bezwładność', 'Inertia']);
assert.equal(m.spokenData(inertia.data, 'pl', fieldOf(inertia)).definition, 'A body keeps its motion.');
assert.deepEqual(['en', 'de', 'la'].map((l) => name(vis, l)), ['Vis', 'Vis', 'Vis']);
assert.equal(m.spokenData(force.data, 'de', fieldOf(force)), force.data, 'nothing to choose: the very same object');
await useLocale('de');
assert.equal(lib.label(inertia), 'Trägheit');
await useLocale('en');
assert.equal(lib.label(lib.entity(inertia.id)), 'Inertia');
ok('shown in the language of the person, with a fallback');

for (const word of ['inertia', 'trägheit', 'bezwładność', 'behält']) assert.ok(lib.search(word).some((e) => e.id === inertia.id), `found by “${word}”`);
ok('searched in every language');

let one = { ...inertia.data };
const patch = (p) => { one = Object.fromEntries(Object.entries({ ...one, ...p }).filter(([, v]) => v !== undefined)); };
patch(m.withLanguage(one, 'name', 'de', '', 'en'));
assert.equal('name__de' in one, false);
assert.equal(one.name__pl, 'Bezwładność');
patch(m.withLanguage(one, 'name', 'pl', '', 'en'));
assert.deepEqual(Object.keys(one).filter((k) => k.startsWith('name')), ['name'], 'one language left: as if there had never been others');
patch(m.withLanguage(one, 'name', 'fr', 'Inertie', 'en'));
assert.deepEqual([one.name, one.name__fr, one.name__in], ['Inertia', 'Inertie', 'en']);
ok('changed one by one; the last one leaves no trace');

const out = m.exportCourse(lib, 'Physics');
const outOf = (ref) => out.entities.find((e) => e.ref === `@${ref}`);
assert.deepEqual(outOf('physics/inertia').data.name, { en: 'Inertia', de: 'Trägheit', pl: 'Bezwładność' });
assert.equal(outOf('physics/force').data.name, 'Force');
const copy = await m.memoryBase(JSON.parse(JSON.stringify(out)), { libraryId: 'physics-copy' });
assert.equal(copy.error, undefined, copy.error);
const bare = (doc) => same({ ...doc, settings: doc.settings.map(({ ref: _own, ...s }) => s) }); /* every base has its own settings entry */
assert.equal(bare(m.exportCourse(copy.writer, 'Physics')), bare(out));
const back = m.planImport(lib, JSON.parse(JSON.stringify(out)));
for (const e of back.entities) { const data = { ...lib.entity(e.id).data }; assert.deepEqual(Object.fromEntries(Object.entries(e.data).filter(([k]) => !k.startsWith('_'))), Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_')))); }
const fix = m.planImport(lib, { format: 'recreatio.cogita.entities', version: 1, entities: [{ ref: '@physics/inertia', data: { name: { de: 'Beharrung', pl: null } } }] });
assert.equal(fix.error, undefined, fix.error);
assert.deepEqual([fix.entities[0].data.name, fix.entities[0].data.name__de, fix.entities[0].data.name__pl], ['Inertia', 'Beharrung', undefined]);
ok(`out and in again without a loss; a correction names only the language it changes`);

/* An import writes over nothing in another language, whoever imports. */
const T = { en: 'Force', de: 'Kraft', pl: 'Siła', la: 'Vis' };
const PLAINS = { ...T, enLong: 'The change of the motion is what this force does.', deLong: 'Die Änderung der Bewegung ist das, was die Kraft bewirkt.', plLong: 'Siła to jest to, co się zmienia, oraz nie jest masą.', frLong: 'La force est un changement.' };
const ENT = 'recreatio.cogita.entities';
const bare1 = { format: 'recreatio.cogita.course', version: 1, name: 'x', kinds: [{ ref: '@l/thing', name: 'Thing', label: '{name}', fields: [
  { key: 'name', label: 'Name', type: 'line', role: 'name' }, { key: 'range', label: 'Range', type: 'line' }, { key: 'size', label: 'Size', type: 'text' }, { key: 'size__de', label: 'Size (own field)', type: 'line' }, { key: 'pair', label: 'Pair', type: 'json' }, { key: 'more', label: 'More', type: 'line', multi: true }] }] };
const wordsOf = (d) => Object.entries(d).filter(([k, v]) => /^name(__(?!in$)[a-z]+)?$/.test(k) && typeof v === 'string').map(([, v]) => v);
let tried = 0;
for (const ui of ['en', 'de', 'pl']) {
  await useLocale(ui);
  for (const baseSays of [undefined, 'en', 'de', 'pl']) for (const docSays of [undefined, 'en', 'de', 'pl']) for (const [is, plain] of Object.entries(PLAINS)) for (const x of ['en', 'de', 'pl', 'la']) {
    const of = is.replace('Long', '');
    /* A base that says it is in German means its unmarked texts too. */
    if (baseSays !== undefined && baseSays !== of) continue;
    const b = await m.memoryBase({ ...bare1, ...(baseSays === undefined ? {} : { settings: [{ language: baseSays }] }), entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: plain } }, { ref: '@l/b', kinds: ['@l/thing'], data: { name: { [of]: plain, cs: 'Síla' } } }] }, { libraryId: 'langs' });
    assert.equal(b.error, undefined, b.error);
    const got = m.planImport(b.writer, { format: ENT, version: 1, ...(docSays === undefined ? {} : { settings: [{ language: docSays }] }), entities: ['a', 'b'].map((n) => ({ ref: `@l/${n}`, data: { name: { [x]: 'NEW' } } })) });
    assert.equal(got.error, undefined, got.error);
    const what = JSON.stringify({ ui, baseSays, docSays, plain, x });
    const [a, bb] = got.entities.map((e) => e.data);
    assert.ok(wordsOf(a).includes('NEW') && wordsOf(bb).includes('NEW'), what);
    if (x !== of) { assert.ok(wordsOf(a).includes(plain), `written over: ${what} ${JSON.stringify(a)}`); assert.ok(wordsOf(bb).includes(plain), what); }
    else assert.ok(!wordsOf(bb).includes(plain), what);
    assert.ok(wordsOf(bb).includes('Síla'), what);
    /* What is kept because nobody knows its language is said, and what is known is not. */
    if (baseSays === undefined && m.sureLang(plain) === null) { assert.ok(got.warnings.length === 1, `${what} ${got.warnings}`); assert.equal(a.name, plain); assert.equal(a.name__in, 'und'); }
    else assert.deepEqual(got.warnings, [], what);
    tried += 1;
  }
}
await useLocale('en');
for (const [is, plain] of Object.entries(PLAINS)) assert.ok([null, is.replace('Long', '')].includes(m.sureLang(plain)), `${plain}: ${m.sureLang(plain)}`);
assert.equal(m.sureLang(PLAINS.plLong), 'pl');
for (const doubtful of ['Er war in an Land', 'To masa, a to nie', 'a to in an', 'Łódź', 'Ősz és tűz örök', 'von Neumann and the machine']) assert.equal(m.sureLang(doubtful), null, doubtful);
ok(`an import in one language leaves the text of every other as it is (${tried} cases, in every language of the app); a guess is never enough`);

/* New texts: the language the document sets, else the one of the base, never the one of the app. */
const thing = (b) => b.writer.entities().find((e) => e.data._ref === 'l/a' || e.data.name !== undefined).data;
for (const ui of ['en', 'de', 'pl']) {
  await useLocale(ui);
  const b = await m.memoryBase({ ...bare1, settings: [{ language: 'de' }], entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: { en: 'Force', de: 'Kraft' } } }] }, { libraryId: 'new' });
  assert.deepEqual([thing(b).name, thing(b).name__in, thing(b).name__en], ['Kraft', 'de', 'Force'], ui);
  const none = await m.memoryBase({ ...bare1, entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: { pl: 'Siła' } } }] }, { libraryId: 'new2' });
  assert.deepEqual([thing(none).name, thing(none).name__in], ['Siła', 'pl'], `${ui}: nobody has said the language of the base, so it is noted`);
}
await useLocale('en');
/* The same entry twice in one document; the unknown language cleared up; a plain text against a marked one. */
const twice = await m.memoryBase({ ...bare1, entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: { en: 'Force' } } }, { ref: '@l/a', kinds: ['@l/thing'], data: { name: { de: 'Kraft' } } }] }, { libraryId: 'twice' });
assert.deepEqual([thing(twice).name, thing(twice).name__in, thing(twice).name__de], ['Force', 'en', 'Kraft']);
const known = await m.memoryBase({ ...bare1, entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: 'Siła' } }] }, { libraryId: 'known' });
const into = async (b, data, settings) => { const p = m.planImport(b.writer, { format: ENT, version: 1, ...(settings === undefined ? {} : { settings }), entities: [{ ref: '@l/a', data }] }); assert.equal(p.error, undefined, p.error); await m.applyImport(b.writer, p, () => undefined); return { warnings: p.warnings, data: Object.fromEntries(Object.entries(thing(b)).filter(([k]) => k.startsWith('name') || k.startsWith('size') || k === 'range')) }; };
let now = await into(known, { name: { en: 'Force' } });
assert.deepEqual(now.data, { name: 'Siła', name__in: 'und', name__en: 'Force' });
assert.match(now.warnings.join(), /not known in which language 1 text .*l\/a: Name/);
assert.deepEqual(m.exportCourse(known.writer, 'x').entities[0].data.name, { und: 'Siła', en: 'Force' });
now = await into(known, { name: { pl: 'Siła' } });
assert.deepEqual(now.data, { name: 'Siła', name__in: 'pl', name__en: 'Force' });
now = await into(known, { name: 'Forces' }, [{ language: 'en' }]);
assert.deepEqual([now.data.name, now.data.name__en ?? now.data.name], ['Siła', 'Forces'], 'a plain text of an English document is no Polish one');
ok('the language of a new text is the one of the document, then of the base, never of the app; what is unknown can be said later');

/* Only declared texts, only known languages. */
const odd = { name: 'Odd', range: { min: '1', max: '2' }, size: 'big', size__de: 'an own field', pair: { en: '1', de: '2' }, more: { en: 'x', de: 'y' } };
const oddDoc = { ...bare1, settings: [{ language: 'en' }], entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { ...odd, range__min: 'x', size__in: 'en' } }] };
const oddBase = await m.memoryBase(oddDoc, { libraryId: 'odd' });
const oddIs = thing(oddBase);
for (const k of ['range', 'size', 'size__de', 'pair']) assert.deepEqual(oddIs[k], odd[k], k);
assert.equal(oddIs.range__min, 'x');
const oddOut = m.exportCourse(oddBase.writer, 'x').entities[0].data;
for (const k of ['range', 'size__de', 'pair']) assert.deepEqual(oddOut[k], odd[k], `out: ${k}`);
assert.equal(oddOut.size__de, 'an own field');
assert.ok(m.outsideOf(oddBase.writer.entities()[0], oddBase.writer.look).some((o) => o.key === 'range__min'), 'an unknown ending is a leftover as ever');
for (const v of [{ min: '1', max: '2' }, { en: 'a', min: 'b' }, { xx: 'a' }, { en: 1 }, {}, ['en'], { EN: 'a' }, { in: 'a' }]) assert.equal(m.isLanguages(v), false, JSON.stringify(v));
for (const v of [{ en: 'a' }, { la: 'a', grc: 'b', pl: null }, { und: 'a' }]) assert.equal(m.isLanguages(v), true, JSON.stringify(v));
now = await into(oddBase, { size: { pl: 'duży' }, size__de: 'still its own' });
assert.deepEqual([now.data.size, now.data.size__pl, now.data.size__de], ['big', 'duży', 'still its own']);
ok('only declared texts, and only when every key is a known language: { min, max } and fields of their own stay as they are');

/* Two entries become one: each text keeps its language. */
const pairBase = await m.memoryBase({ ...bare1, entities: [{ ref: '@l/a', kinds: ['@l/thing'], data: { name: 'Siła' } }, { ref: '@l/b', kinds: ['@l/thing'], data: { name: { en: 'Force', de: 'Kraft' } } }, { ref: '@l/c', kinds: ['@l/thing'], data: { size: 'big' } }] }, { libraryId: 'pair' });
const [pa, pb, pc] = pairBase.writer.entities().map((e) => e.id);
await pairBase.writer.merge(pa, pb);
const nameNow = (id) => Object.fromEntries(Object.entries(pairBase.writer.entity(id).data).filter(([k]) => k.startsWith('name')));
assert.deepEqual(nameNow(pa), { name: 'Siła', name__in: 'und', name__en: 'Force', name__de: 'Kraft' });
await pairBase.writer.merge(pc, pa);
assert.deepEqual(nameNow(pc), { name: 'Siła', name__in: 'und', name__en: 'Force', name__de: 'Kraft' });
ok('two entries become one: no text gets the language of another');

/* A new Lexicon says its language. */
for (const ui of ['de', 'pl', 'en']) {
  await useLocale(ui);
  const ring = {}, store = m.storeOf(ring, { libraryId: `fresh-${ui}`, areaId: 'a' });
  const mem = new m.MemoryStore(`fresh-${ui}`, 'a');
  for (const name of ['sync', 'save', 'saveMany', 'saveAll', 'all', 'own', 'get', 'ownByKey', 'byKey']) store[name] = mem[name].bind(mem);
  await m.startLexicon(ring, { libraryId: `fresh-${ui}`, areaId: 'a' }, null, false);
  assert.equal(mem.all().find((e) => e.kind === 'settings')?.data.language, ui);
}
await useLocale('en');
ok('a new Lexicon says in which language it is written');

/* -- 4. An older base ----------------------------------------------------------------------------------------------------------------- */

for (const file of ['slownik.json', 'przyklad-swiat.json', 'wywod.json', 'fakty.json']) {
  const doc = JSON.parse(await readFile(join(process.cwd(), '../templates/cogita', file), 'utf8'));
  const base = await m.memoryBase(doc, { libraryId: `old-${file}` });
  assert.equal(base.error, undefined, `${file}: ${base.error}`);
  const before = same(m.exportCourse(base.writer, 'x'));
  const fieldOf = (e) => (key) => e.kinds.flatMap((k) => base.writer.kind(k)?.fields ?? []).find((f) => f.key === key);
  for (const e of base.writer.entities()) {
    assert.equal(m.foldLanguages(e.data, fieldOf(e)), e.data);
    assert.equal(base.writer.spoken(e), e);
  }
  assert.equal(m.lexiconProblems(base.writer).length, 0);
  assert.equal(same(m.exportCourse(base.writer, 'x')), before);
}
ok('older bases: every entry the same object as before, nothing reported, the export unchanged');

/* -- 5. Layers over three levels --------------------------------------------------------------------------------------------------------- */

const levels = {};
const open = async (ref) => levels[ref.id]?.store ?? null;
const link = async (base) => { const got = await m.loadSources(base, open); base.setSources(got.loaded); return got.missing; };
/* A store in memory counts its own seconds: here the days of each layer follow one another. */
const at = (base, time) => { base.store.tick = time; };
const make = async (id, on, time) => {
  const base = new m.CogitaLibrary(new m.MemoryStore(id, `area-${id}`), true);
  at(base, time);
  levels[id] = base;
  if (on !== null) await base.saveSettings({ sources: [{ id: on, kind: 'knowledge', name: `Lexicon ${on}` }] });
  await link(base);
  return base;
};
const ground = await make('ground', null, 0);
await m.addLexiconKinds(ground);
const motion = await ground.saveEntity({ kinds: [m.kindIdOf(ground, 'thought')], data: { statement: 'Everything moves.' } });
const book = await ground.saveEntity({ kinds: [m.kindIdOf(ground, 'term')], data: { name: 'Book' } });
const groundBefore = same(ground.store.all());

const middle = await make('middle', 'ground', 1000);
assert.deepEqual(m.missingKinds(middle), [], 'the kinds of the base count');
const midAdd = await middle.saveEntity({ kinds: [m.kindIdOf(middle, 'addition')], data: { of: motion.id, text: 'In the school', supports: [{ value: book.id, locator: 'p. 1' }] } });
const top = await make('top', 'middle', 2000);
assert.equal(top.sourceList().length, 2, 'the base of the base is there');
const topAdd = await top.saveEntity({ kinds: [m.kindIdOf(top, 'addition')], data: { of: motion.id, contradicts: [{ value: book.id, locator: 'p. 9' }], forms: ['Motion'] } });
const own = await top.saveEntity({ kinds: [m.kindIdOf(top, 'term')], data: { name: 'Own' } });

const seen = m.layeredOf(top, motion.id);
assert.deepEqual(seen.additions.map((a) => [a.entity.id, a.from.libraryId]), [[midAdd.id, 'middle'], [topAdd.id, 'top']]);
assert.deepEqual(seen.sources.map((s) => [s.role, s.place, s.from.libraryId]), [['supports', 'p. 1', 'middle'], ['contradicts', 'p. 9', 'top']]);
assert.deepEqual(seen.names, ['Motion']);
assert.deepEqual(m.layeredOf(middle, motion.id).additions.map((a) => a.entity.id), [midAdd.id]);
assert.deepEqual(m.layeredOf(ground, motion.id).additions, []);
assert.equal(ground.entity(midAdd.id), undefined);
assert.equal(middle.entity(own.id), undefined);
assert.equal(same(ground.store.all()), groundBefore, 'the base is byte for byte what it was');
assert.deepEqual(m.lexiconProblems(top), []);
ok('three levels: each adds, none changes what is beneath, and from beneath nothing above is seen');

at(ground, 3000);
await ground.saveEntity({ id: motion.id, kinds: [m.kindIdOf(ground, 'thought')], data: { statement: 'Everything flows.' } });
assert.deepEqual(m.lexiconProblems(top).map((p) => [p.code, p.at, p.target]), [['base-changed', topAdd.id, motion.id]]);
await ground.store.remove(motion.id);
const topBefore = same(top.store.own(topAdd.id));
assert.deepEqual(m.lexiconProblems(top).filter((p) => p.code === 'missing-entry').map((p) => [p.at, p.target]), [[topAdd.id, motion.id]]);
assert.equal(same(top.store.own(topAdd.id)), topBefore, 'the addition is kept');
ok('an entry beneath that changed or went: reported, the addition kept');

const without = new m.CogitaLibrary(levels.top.store, true);
delete levels.middle;
const missing = await link(without);
assert.deepEqual(missing.map((s) => s.id), ['middle']);
const problems = m.lexiconProblems(without, missing);
assert.deepEqual(problems.map((p) => p.code), ['base-missing'], 'what may lie in the closed base is not called gone');
ok('a base that cannot be opened: said once, nothing else is called missing');

/* -- 6. Long definitions ----------------------------------------------------------------------------------------------------------------- */

const long = await ground.saveEntity({ kinds: [m.kindIdOf(ground, 'term')], data: { name: 'Long', definition: 'x'.repeat(m.DEFINITION_LENGTH + 1) } });
assert.equal(m.isLongDefinition('x'.repeat(m.DEFINITION_LENGTH)), false);
assert.deepEqual(m.lexiconProblems(ground).map((p) => [p.code, p.at, p.length]), [['long-definition', long.id, m.DEFINITION_LENGTH + 1]]);
ok('a long definition is saved and mentioned');

console.log(`\n${passed} checks passed.`);
