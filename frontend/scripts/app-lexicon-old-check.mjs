/**
 * 2026-12-29 — AN OLDER WEBSITE AND THE LEXICON: the code of 3e0b9c9e5 (the last one before the Lexicon), taken from git into a folder for
 * temporary files, works on what the code of today has stored, and the other way round:
 *   1. it reads a base whose entries stand in several languages: names, reading view, search;
 *   2. it changes an entry (editor, import) and copies the base (export, import): no language is lost, and today's code reads it all again;
 *   3. a running world with a Lexicon as its source: the same names, cards, fingerprints and export in both, and its own entries unchanged.
 *
 *   node scripts/app-lexicon-old-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const OLD = '3e0b9c9e5';
const root = join(process.cwd(), '..');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] });
try { git('cat-file', '-e', `${OLD}^{commit}`); } catch { console.log(`not checked: ${OLD} is not in this copy of the repository`); process.exit(0); }

const workspace = await mkdtemp(join(tmpdir(), 'app-lexicon-old-'));
/* The tree is read file by file: no tar, which not every computer has the same. */
const files = git('ls-tree', '-r', '-z', '--name-only', OLD, 'frontend/src').toString('utf8').split('\0').filter((f) => /\.(ts|tsx|json|css|svg|mjs|js)$/.test(f));
const blobs = execFileSync('git', ['-C', root, 'cat-file', '--batch'], { input: files.map((f) => `${OLD}:${f}`).join('\n'), maxBuffer: 1 << 30 });
let at = 0;
for (const f of files) {
  const end = blobs.indexOf(10, at);
  const size = Number(blobs.subarray(at, end).toString('utf8').split(' ')[2]);
  assert.ok(Number.isFinite(size), f);
  const to = join(workspace, 'old', f);
  await mkdir(join(to, '..'), { recursive: true });
  await writeFile(to, blobs.subarray(end + 1, end + 1 + size));
  at = end + 1 + size + 1;
}

async function open(name, src) {
  const entry = join(workspace, `${name}.ts`);
  const app = `${src.replace(/\\/g, '/')}/app/`;
  await writeFile(entry, `
export { MemoryStore, memoryBase } from '${app}cogita/memoryBase';
export { CogitaLibrary } from '${app}cogita/store';
export { loadSources } from '${app}cogita/sources';
export { exportCourse, planImport, applyImport } from '${app}cogita/json';
export { labelOf, outsideOf } from '${app}cogita/schema';
export { readingOf } from '${app}cogita/EntityReading';
export { cardsOf } from '${app}cogita/learnHere/learnHereOpen';
`);
  await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, `${name}.mjs`), logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
    plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
  });
  return import(pathToFileURL(join(workspace, `${name}.mjs`)).href);
}
globalThis.BroadcastChannel = undefined;
let old, now;
try { old = await open('old', join(workspace, 'old/frontend/src')); now = await open('now', join(process.cwd(), 'src')); } finally { await rm(workspace, { recursive: true, force: true }); }

let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok   ${name}`); };
const plain = (v) => JSON.parse(JSON.stringify(v));
/** The same stored entries, opened by one of the two. */
const openIn = (m, id, entries) => { const store = new m.MemoryStore(id, `area-${id}`); store.adopt(plain(entries)); return new m.CogitaLibrary(store, true); };
const stored = (lib) => plain([...lib.store.all()]);
const words = (data) => Object.fromEntries(Object.entries(data).filter(([k]) => !k.startsWith('_')));
const byRef = (lib, ref) => lib.entity(lib.byImportRef(ref, 'entity').id);

/* -- 1. Reading ------------------------------------------------------------------------------------------------------------------------- */

const kinds = JSON.parse(await readFile(join(root, 'templates/cogita/lexicon.json'), 'utf8')).kinds;
const { writer: made, error, warnings } = await now.memoryBase({
  format: 'recreatio.cogita.course', version: 1, name: 'Physics', settings: [{ language: 'en' }], kinds,
  entities: [
    { ref: '@physics/inertia', kinds: ['@lexicon/term'], data: { name: { en: 'Inertia', de: 'Trägheit', pl: 'Bezwładność' }, definition: { en: 'A body keeps its *motion*.', de: 'Ein Körper behält seine Bewegung.' }, forms: ['law of inertia'] } },
    { ref: '@physics/vis', kinds: ['@lexicon/term'], data: { name: { la: 'Vis' }, related: ['@physics/inertia'] } },
    { ref: '@physics/force', kinds: ['@lexicon/term'], data: { name: 'Force', definition: 'What changes motion.' } },
    { ref: '@physics/rest', kinds: ['@lexicon/thought'], data: { statement: { en: 'Rest is a kind of motion.', de: 'Ruhe ist eine Art Bewegung.' }, supports: [{ value: '@physics/inertia', locator: 'p. 13' }] } },
    { ref: '@physics/more', kinds: ['@lexicon/addition'], data: { of: '@physics/inertia', text: { en: 'In the school', pl: 'W szkole' } } }
  ]
}, { libraryId: 'physics' });
assert.equal(error, undefined, error);
assert.deepEqual(warnings, []);
const before = stored(made);
const was = openIn(old, 'physics', before);
assert.equal(was.entities().length, 5);
const wasInertia = byRef(was, 'physics/inertia');
assert.equal(was.label(wasInertia), 'Inertia');
assert.equal(was.label(byRef(was, 'physics/vis')), 'Vis');
assert.equal(was.label(byRef(was, 'physics/force')), 'Force');
for (const e of was.entities()) {
  assert.ok(was.label(e).trim() !== '' && !/object Object/.test(was.label(e)));
  assert.doesNotMatch(JSON.stringify(old.readingOf(was, e)), /object Object/);
}
assert.match(JSON.stringify(old.readingOf(was, wasInertia)), /keeps its/);
for (const word of ['trägheit', 'behält', 'bezwładność']) assert.ok(was.search(word).some((e) => e.id === wasInertia.id), `an older website finds “${word}”`);
ok('an older website reads names, texts and references of entries in several languages, and finds them in each');

/* -- 2. Changing and copying -------------------------------------------------------------------------------------------------------------- */

/* As its editor saves: the data as it stood, with the changed field. */
await was.saveEntity({ id: wasInertia.id, kinds: wasInertia.kinds, data: { ...wasInertia.data, definition: 'A body keeps its state.' } });
const again = openIn(now, 'physics', stored(was));
const inertia = byRef(again, 'physics/inertia');
assert.deepEqual(words(inertia.data), { ...words(byRef(made, 'physics/inertia').data), definition: 'A body keeps its state.' });
assert.deepEqual(stored(was).filter((e) => e.id !== inertia.id), before.filter((e) => e.id !== inertia.id));
/* As its import corrects. */
const fix = old.planImport(was, { format: 'recreatio.cogita.entities', version: 1, entities: [{ ref: '@physics/inertia', data: { name: 'Inertia of bodies' } }] });
assert.equal(fix.error, undefined, fix.error);
await old.applyImport(was, fix, () => undefined);
assert.deepEqual(words(byRef(openIn(now, 'physics', stored(was)), 'physics/inertia').data), { ...words(inertia.data), name: 'Inertia of bodies' });
ok('an older website changes an entry in its editor and by an import: every other language is still there');

/* A copy made by the older website, brought in by either. */
const oldCopy = plain(old.exportCourse(openIn(old, 'physics', before), 'Physics'));
for (const [name, m] of [['old', old], ['now', now]]) {
  const got = await m.memoryBase(oldCopy, { libraryId: `copy-${name}` });
  assert.equal(got.error, undefined, got.error);
  for (const ref of ['physics/inertia', 'physics/vis', 'physics/force', 'physics/rest', 'physics/more']) {
    const [a, b] = [byRef(made, ref), byRef(got.writer, ref)].map((e) => Object.fromEntries(Object.entries(words(e.data)).filter(([, v]) => typeof v === 'string' && !/^[0-9a-f-]{36}$/.test(v))));
    assert.deepEqual(b, a, `${name}: ${ref}`);
  }
}
ok('a copy the older website makes brings every language back, there and here');

/* -- 3. A running world and a Lexicon as its source ----------------------------------------------------------------------------------------- */

const worldDoc = JSON.parse(await readFile(join(root, 'templates/cogita/przyklad-swiat.json'), 'utf8'));
const { writer: world, error: worldError } = await old.memoryBase(worldDoc, { libraryId: 'world' });
assert.equal(worldError, undefined, worldError);
const alone = stored(world);
const print = async (m, entries, lexicon) => {
  const lib = openIn(m, 'world', entries);
  if (lexicon) {
    const got = await m.loadSources(lib, async () => openIn(m, 'physics', before).store);
    assert.deepEqual(got.missing, []);
    lib.setSources(got.loaded);
  }
  const cards = await m.cardsOf(lib);
  const mine = lib.entities().filter((e) => lib.isOwn(e.id));
  return { lib, own: cards.filter((c) => lib.isOwn(c.entityId ?? c.entity ?? '') || !lexicon).map((c) => [c.key, c.fingerprint]).sort(), all: cards.map((c) => [c.key, c.fingerprint]).sort(), labels: mine.map((e) => [e.id, lib.label(e)]), copy: JSON.stringify(m.exportCourse(lib, 'x')) };
};
const oldAlone = await print(old, alone, false), nowAlone = await print(now, alone, false);
assert.ok(oldAlone.all.length > 0, 'the example has cards');
for (const k of ['all', 'labels', 'copy']) assert.deepEqual(nowAlone[k], oldAlone[k], `without a source: ${k}`);

/* Now the world takes the Lexicon as a source, points at it in a text and in a field. */
const writer = openIn(old, 'world', alone);
await writer.saveSettings({ sources: [{ id: 'physics', kind: 'knowledge', name: 'Physics' }] });
const topic = writer.entities().find((e) => typeof e.data.czym === 'string');
await writer.saveEntity({ id: topic.id, kinds: topic.kinds, data: { ...topic.data, czym: `${topic.data.czym} See [[rest|@${wasInertia.id}]].`, wymaga: [...(Array.isArray(topic.data.wymaga) ? topic.data.wymaga : []), wasInertia.id] } });
const joined = stored(writer);
for (const ui of ['en', 'pl']) {
  await useLocale(ui);
  const a = await print(old, joined, true), b = await print(now, joined, true);
  for (const k of ['all', 'labels']) assert.deepEqual(b[k], a[k], `with the Lexicon, ${ui}: ${k}`);
  assert.equal(b.copy, a.copy, `with the Lexicon, ${ui}: the export of the world`);
  /* Its cards are those it had, whatever the Lexicon brings. */
  const had = new Map(oldAlone.all);
  const mine = new Map(b.all.filter(([key]) => had.has(key)));
  assert.equal(mine.size, had.size, 'no card is gone');
  for (const [key, fingerprint] of mine) if (!key.includes(topic.id)) assert.equal(fingerprint, had.get(key), key);
  assert.equal(b.lib.label(b.lib.entity(wasInertia.id)), ui === 'pl' ? 'Bezwładność' : 'Inertia', 'the entry of the Lexicon, in the language of the person');
}
await useLocale('en');
/* Saving in the world with today's code changes only the entry that is saved. */
const live = (await print(now, joined, true)).lib;
const some = live.entity(topic.id);
await live.saveEntity({ id: some.id, kinds: some.kinds, data: { ...some.data } });
const pure = (e) => ({ id: e.id, kind: e.kind, data: e.data });
assert.deepEqual(stored(live).map(pure), joined.map(pure));
assert.equal(live.isOwn(wasInertia.id), false);
ok(`a running world with a Lexicon as its source: ${oldAlone.all.length} cards, their fingerprints, the names and the export the same in both`);

console.log(`\n${passed} checks passed.`);
process.exit(0);
