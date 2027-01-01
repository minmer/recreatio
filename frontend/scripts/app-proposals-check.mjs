/**
 * "WHAT COULD BE PUT IN ORDER" (`src/app/library/proposals/`), without a browser and without a service. All data is made up.
 *   1. it writes nothing: what the folder may import, name by name; no word of writing in it; a collection opened beside the tab refuses every change of an entry;
 *      everything below runs over collections of which every function but the reading ones throws, and nothing is asked of a service;
 *   2. the same texts: words, a psalm in five books (one counts the Greek way), a sentence quoted in two texts, editions; what is joined is left out;
 *   3. what others read: each reason with its ways out, held back means not outside, private and foreign collections make no ideas;
 *   3b. psalms quoted one number too high: certain only when the words stand in the psalm before and not in the one named; the rest is a list; what is right is no idea;
 *   4. published sermons, gaps with what would be won, leftovers with their uses, what stays;
 *   5. stopping, notes on the device, the file out and in again, every word there in three languages;
 *   6. speed with 7,000 texts and 10,000 quotations.
 *
 *   node scripts/app-proposals-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-proposals-')), app = join(process.cwd(), 'src/app/').replace(/\\/g, '/'), folder = join(process.cwd(), 'src/app/library/proposals');
await writeFile(join(workspace, 'entry.ts'), ['model', 'open', 'make', 'same', 'exposed', 'psalms', 'sermons', 'gaps', 'tests', 'stays', 'run', 'marks', 'file', 'words', 'bibles'].map((f) => `export * from '${app}library/proposals/${f}';`).join('\n') + `
export { MemoryStore } from '${app}cogita/memoryBase';
export { asideStore, LibraryStore } from '${app}library/libraryStore';
export { markOf } from '${app}library/versions/revision';
export { setAppLang, loadLang } from '${app}core/i18n';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
let asked = 0;
globalThis.fetch = () => { asked += 1; return Promise.reject(new Error('the service was asked')); };
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };

try {
/* -- 1 ---------------------------------------------------------------------------------------------------------------------------- */
/** Every name this folder may take from outside itself. A new one is written here only after somebody looked that it does not write. */
const MAY = {
  'react': '*', '../../routes': 'viewPath', '../../ui/Loading': 'Loading', '../../areas/area': 'loadAreas', '../../core/i18n': 'useT t appLang localeOf', '../../core/platform': 'saveBlob', '../../core/session': 'whoNow',
  '../../refs/publicOnly': 'readByAll', '../../scriptorium/sermons/publish': 'publicationsIn', '../library': 'loadLibraries openLibraries libraryKindOf', '../refLabels': 'hitHref baseEntryTitle isBooksStore', '../refIndex': 'referenceIndex warmReferenceIndex',
  '../libraryKinds': 'ids str entryTitle', '../libraryStore': 'asideStore wholeStore', '../libraryDuplicates': 'duplicatePairs', '../locations': 'parsePlace workOptions workScheme overlap formatPlace greekPlace', '../sourceText': 'readManifest textOptions partPageRanges findBlocks plainOfText readPart', '../cite/copy': 'copyKind',
  '../versions/equal': 'equalIndex findEqual passageLike', '../versions/carrier': 'countWords', '../versions/types': 'readCarrier', '../versions/revision': 'looseFormsOf', '../versions/version': 'asWording liturgyText ownPieces',
  '../rights/known': 'knownFrom', '../rights/outside': 'outside', '../rights/propose': 'propose peopleOf', '../rights/service': 'loadGuard', '../voices/lines': 'voiceFilesOf', '../voices/consent': 'declared'
};
const files = (await readdir(folder)).filter((f) => /\.tsx?$/.test(f)), sources = new Map(await Promise.all(files.map(async (f) => [f, await readFile(join(folder, f), 'utf8')])));
const plain = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
/** What is wrong with one file; the second half of this part shows that it does find something. */
const faults = (name, raw) => {
  const text = plain(raw), out = [];
  for (const [, what, from] of text.matchAll(/import\s+([^;'"]*?)\s*(?:from\s+)?['"]([^'"]+)['"]/g)) {
    if (from.startsWith('./') || /^type\b/.test(what)) continue;
    const names = what.replace(/[{}]/g, '').split(',').map((x) => x.trim()).filter((x) => x !== '' && !x.startsWith('type '));
    for (const one of names) if (MAY[from] !== '*' && !(MAY[from] ?? '').split(' ').includes(one)) out.push(`${name}: ${one} from ${from}`);
  }
  if (/\bimport\s*\(|\brequire\s*\(|export\s[^;]*\bfrom\s+['"]\.\.\//.test(text)) out.push(`${name}: another way to import`);
  if (/\.(?:save|saveMany|saveAll|prepareSave|remove|removeMany|removeFiles|forget|moveTo|moveHeavyTo|mergeInto|markDistinct|pinCitations|withdraw|upload|copyFilesTo|keepMade|keepFileHere|refreshAiNow|setScope|sync|publish)\w*\s*\(/.test(text.replace(/localStorage\.\w+/g, ''))) out.push(`${name}: a word of writing`);
  if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|\bidb\w+\s*\(|indexedDB|method\s*:|\bas any\b|\bas unknown\b|sessionStorage/.test(text)) out.push(`${name}: reaches outside`);
  if (name !== 'marks.ts' && /localStorage/.test(text)) out.push(`${name}: keeps something on the device`);
  return out;
};
assert.ok(files.length >= 15);
assert.deepEqual(files.flatMap((f) => faults(f, sources.get(f))), []);
for (const bad of ["import { storeOf } from '../libraryStore';", "import { switchGuard } from '../rights/service';", "import { runIt } from '../rights/work';", "const x = await import('../rights/work');", 'void store.save(entry);', 'c.store.sync();', "fetch('/x')", "call('/x', { method: 'POST' })", "localStorage.setItem('a', 'b')", "export { storeOf } from '../libraryStore';"]) assert.notDeepEqual(faults('x.ts', bad), [], bad);
/* and who takes something from the folder: the Library, its slug and the page, and nobody else (no connector, no public page, no import) */
const walk = async (dir) => (await readdir(dir, { withFileTypes: true })).flatMap((e) => (e.isDirectory() ? [join(dir, e.name)] : [])).reduce(async (all, d) => [...await all, ...await walk(d)], Promise.resolve((await readdir(dir)).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f))));
const users = [];
for (const f of [...await walk(join(process.cwd(), 'src')), ...await walk(join(process.cwd(), 'mcp')).catch(() => [])]) if (!f.startsWith(folder) && !f.includes('node_modules') && /proposals\/(?:slug|Prop|model|run|open|file|marks)/.test(await readFile(f, 'utf8'))) users.push(f.replace(/\\/g, '/').split('/src/')[1]);
assert.deepEqual(users, ['app/library/LibraryView.tsx']);
ok(`${files.length} files take only reading names from outside, hold no word of writing, and only the Library knows them`);

/* A collection opened beside the tab: whatever changes an entry is refused before the service hears of it. (Putting up a file is not refused there; the type ReadStore has no such function.) */
const ring = { has: () => false, get: () => undefined }, beside = m.asideStore(ring, { libraryId: 'l', areaId: 'a' }), WRITES = ['save', 'saveMany', 'saveAll', 'remove', 'removeMany', 'removeFiles', 'forget', 'moveTo', 'moveHeavyTo', 'mergeInto', 'markDistinct', 'withdraw'];
const there = WRITES.filter((w) => typeof beside[w] === 'function');
assert.ok(there.length >= 8, there.join(' '));
const things = [1, 2].map((n) => ({ libraryId: 'l', id: `00000000-0000-4000-8000-00000000000${n}`, kind: 'quote', data: { text: 'x' }, version: 1, epoch: 1, updatedAt: '2026-01-01T00:00:00Z' }));
for (const one of things) beside.put(one);
const [thing, other] = things, WITH = { save: [thing], saveMany: [things], saveAll: [things], removeMany: [[thing.id]], removeFiles: [[]], forget: [[thing.id]], withdraw: [[thing.id]], moveTo: [thing.id, beside], moveHeavyTo: [thing.id, beside] };
const open = [];
for (const w of there) { let said = null; try { await beside[w](...(WITH[w] ?? [thing.id, other.id])); } catch (e) { said = e; } if (said === null || said instanceof TypeError || asked > 0) open.push(w); asked = 0; }
assert.deepEqual(open, [], 'not refused');
assert.equal(asked, 0, 'a refused writing asked the service');
ok(`a collection opened beside the tab refuses ${there.length} writing functions, and the service is not asked`);

/** The reading functions; any other throws, so a run that ends has called none. */
const READS = new Set(['libraryId', 'revision', 'all', 'own', 'ownByKey', 'ownTexts', 'filesOf', 'heavyMany', 'heavyIsOpen', 'closeHeavy']);
let traps = 0;
const readOnly = (store) => new Proxy(store, {
  get: (at, key) => { if (typeof key === 'symbol' || READS.has(key)) { const v = at[key]; return typeof v === 'function' ? v.bind(at) : v; } traps += 1; throw new Error(`not a reading function: ${String(key)}`); },
  set: (_at, key) => { traps += 1; throw new Error(`written: ${String(key)}`); }
});
assert.throws(() => readOnly(beside).save, /not a reading/);
let made = 0;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const shelfOf = (list) => m.shelfOf(list.map(([c, entries, extra]) => {
  const store = new m.MemoryStore(c.id, c.id);
  store.adopt(entries.map((e) => ({ libraryId: c.id, version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', publishedAt: null, publishedAs: null, ...e })));
  return { kind: 'books', reach: 'me', forAll: false, leads: true, name: c.id, ...c, store: readOnly(Object.assign(store, extra)) };
}));
const e = (n, kind, data, key) => ({ id: id(n), kind, data, ...(key === undefined ? {} : { key }) });
const going = { on: async () => true, stopped: () => false };
const of = (list, kind) => list.filter((p) => p.kind === kind), who = (p) => p.members.map((x) => x.id).sort();

/* -- 2 ---------------------------------------------------------------------------------------------------------------------------- */
const book = (n, title, data = {}) => e(n, 'work', { workType: 'book', title, language: 'pl', copy: 'print', ...data });
const bible = (n, title, first, last, edition = {}) => [e(n, 'work', { workType: 'bible', title, language: 'pl', copy: 'print', ...(edition.psalms === undefined ? {} : { psalms: edition.psalms }) }), e(n + 500, 'sourcetext', { work: id(n), scheme: 'bible', edition, parts: [{ id: id(n + 700), key: 'ps', label: 'Psalmy', order: 0, blocks: 3, words: 30, first, last }] })];
const psalm = (n, text, data = {}) => e(n, 'lit_text', { entity_type: 'text_resource', id: `t-${n}`, resource_type: 'psalm', title: 'Psalm', language: 'pl', text, _refs: [id(20)], ...data });
const LINE = 'Rzeka niesie łódź do domu, a wiatr śpiewa nad wodą.', LONG = `Zaczynam od obrazu z podróży. ${LINE} Tak kończy się dzień i nikt nie pyta o drogę powrotną, bo wszyscy są już zmęczeni.`;
const texts = () => [
  [{ id: 'mine' }, [
    book(1, 'O rzekach'), book(2, 'O wiatrach'), e(10, 'quote', { work: id(1), text: LINE, locator: 's. 4' }), e(11, 'quote', { work: id(2), text: LINE.replace('łódź', 'łodź').replace('śpiewa', 'spiewa'), locator: 's. 9' }),
    e(12, 'quote', { work: id(1), text: 'Amen, amen.' }), e(13, 'quote', { work: id(2), text: 'Amen, amen.' }),
    ...bible(3, 'Biblia Pierwsza', 'Ps 1,1', 'Ps 30,5'), ...bible(4, 'Biblia Grecka', 'Ps 22,1', 'Ps 22,6', { psalms: 'greek' }), ...bible(5, 'Biblia Trzecia', 'Ps 40,1', 'Ps 60,2'), ...bible(6, 'Inna Grecka', 'Ps 23,1', 'Ps 23,4', { psalms: 'greek' }),
    e(14, 'quote', { work: id(3), text: 'Światło idzie przed wędrowcem przez dolinę.', locator: 'J 1,5' }), e(15, 'quote', { work: id(4), text: 'Blask prowadzi podróżnego nizinami nocą.', locator: 'J 1,5' }), e(16, 'quote', { work: id(3), text: 'Ziarno pada cicho na ziemię.', locator: 'J 12,24' }),
    book(7, 'Dzieje miasta', { year: '1901', edition: 'wyd. 1' }), book(8, 'Dzieje miasta', { year: '1955', edition: 'wyd. 2' }), book(9, 'Dzieje wsi', { year: '1901' })
  ]],
  [{ id: 'hours', kind: 'liturgy', leads: false, reach: 'others' }, [e(20, 'lit_work', { entity_type: 'work', work_type: 'psalm', numbering_systems: { hebrew: 23, greek: 22 } }), psalm(21, 'Mój pasterz zna drogę, niczego mi nie zabraknie.')]],
  [{ id: 'desk', kind: 'writing' }, [e(30, 'text', { title: 'Kazanie o rzece', body: LONG })]]
];
const sameIn = async (shelf) => { const x = await m.sameTexts(shelf, going); return [...x.found, ...await x.similar(going)]; };
const first = shelfOf(texts()), same = await sameIn(first);
assert.deepEqual(of(same, 'sameWords').map(who), [[id(10), id(11)]], 'equal but for accents; "Amen, amen" says nothing');
assert.equal(of(same, 'sameWords')[0].count, 3, 'the text and two pointers');
assert.deepEqual(of(same, 'samePsalm').map(who), [[id(3), id(4), id(21)]], 'psalm 23 stands in the first Bible and as 22 in a Greek one, not in the others');
assert.deepEqual(of(same, 'samePlace').map(who), [[id(14), id(15)]]);
assert.deepEqual(of(same, 'sameBook').map(who), [[id(7), id(8)]], 'two editions, not another title');
assert.deepEqual(of(same, 'similar').map(who), [[id(10), id(30)]]);
assert.ok(of(same, 'similar')[0].members.find((x) => x.id === id(30)).words.startsWith('Rzeka niesie łódź'), 'the passage and not the beginning of the text');
assert.ok(same.every((p) => p.members.every((x) => (x.words ?? '').replace(' …', '').split(' ').length <= 9)), 'never more than nine words');
ok(`the same texts: ${same.length} ideas, each with the right things in it`);

const joined = shelfOf([...texts(), [{ id: 'joined' }, [
  e(40, 'textwork', { title: 'Rzeka' }), ...[10, 11, 30].map((n, i) => e(41 + i, 'wording', { of: [id(40)], from: { in: n === 30 ? 'text' : 'quote', entry: id(n), ...(n === 30 ? { field: 'body' } : {}), ...m.markOf(LINE) } })), e(50, 'textwork', { title: 'Psalm 23' }),
  e(51, 'wording', { of: [id(50)], from: { in: 'liturgy', entry: id(21), ...m.markOf('Mój pasterz zna drogę, niczego mi nie zabraknie.') } }),
  ...[3, 4].map((n, i) => e(52 + i, 'wording', { of: [id(50)], lang: 'pl', from: { in: 'source', work: id(n), locator: n === 3 ? 'Ps 23' : 'Ps 22', ...m.markOf('Słowa psalmu w tej Biblii.') }, places: [{ id: 'p1', work: id(n), locator: n === 3 ? 'Ps 23' : 'Ps 22', role: 'printed', rev: m.markOf('Słowa psalmu w tej Biblii.').rev }] }))
]]]);
const after = await sameIn(joined);
assert.deepEqual([...of(after, 'sameWords'), ...of(after, 'samePsalm'), ...of(after, 'similar')].map((p) => [p.kind, p.about]), [], 'what is joined already is not proposed again');
const editions = shelfOf(texts().map(([c, list]) => [c, list.map((x) => (x.id === id(8) ? { ...x, data: { ...x.data, editionOf: [id(7)] } } : x))]));
assert.deepEqual(of(await sameIn(editions), 'sameBook'), []);
const foreign = shelfOf(texts().map(([c, list]) => [{ ...c, leads: false }, list]));
assert.deepEqual(await sameIn(foreign), [], 'nothing is proposed about collections of others alone');
ok('what is joined already is left out, and so is what belongs to others');

/* -- 3 ---------------------------------------------------------------------------------------------------------------------------- */
const wordy = Array.from({ length: 400 }, (_, i) => `słowo${i}`).join(' ');
const source = (n, title, right) => [book(n, title), e(n + 1, 'sourcetext', { work: id(n), scheme: 'pages', edition: {}, parts: [{ id: id(n + 2), key: 'a', label: 'I', order: 0, blocks: 1, words: 40 }] }), ...(right === undefined ? [] : [e(n + 3, 'rights', { of: id(n), state: right, uses: right === 'free' ? ['read', 'live', 'print', 'class', 'public', 'assistant'] : ['read'], why: 'years', by: 'hand' })])];
const openShelf = (over = {}) => shelfOf([
  [{ id: 'home' }, [e(100, 'work', { workType: 'book', title: 'Notatnik' }, 'notatnik-2024')]],
  [{ id: 'street', reach: 'everybody', forAll: true, ...over }, [
    ...source(110, 'Nikt nie zapisał praw'), ...source(120, 'Wolna książka', 'free'), ...source(130, 'Chroniona książka', 'protected'),
    e(140, 'wording', { lang: 'pl', text: 'Krótki fragment bez źródła, który ktoś przepisał.' }), e(141, 'quote', { work: id(130), text: wordy, locator: 's. 1' }), e(142, 'quote', { work: id(130), text: 'Krótkie zdanie.', locator: 's. 2' }),
    e(143, 'importlog', { title: 'Import', text: wordy }), e(144, 'importlog', { title: 'Import 2' }), e(145, 'note', { text: 'Zob. notatnik-2024, strona druga.' }), e(146, 'text', { title: 'Szkic', body: `Czytaj [@${id(100)}, s. 3].` })
  ]],
  [{ id: 'tower', kind: 'knowledge', reach: 'everybody', forAll: true }, [e(150, 'fact', { name: 'Wieża', source: id(100) })]],
  [{ id: 'class', kind: 'knowledge', reach: 'others' }, [e(151, 'fact', { name: 'Klasa', source: id(100) }), e(152, 'importlog', { title: 'x' })]],
  [{ id: 'theirs', reach: 'everybody', forAll: true, leads: false }, source(160, 'Cudza książka')]
]);
const out = await m.openThings(openShelf(), going), kinds = (list) => list.map((p) => `${p.kind} ${p.members[0].id.slice(-3)}`).sort();
assert.deepEqual(kinds(out), ['log 143', 'long 141', 'names 145', 'piece 140', 'points 146', 'points 150', 'whole 111', 'whole 131']);
const by = (kind, n) => out.find((p) => p.kind === kind && p.members[0].id === id(n));
assert.deepEqual(by('whole', 111).ways, ['sayFree', 'private', 'quote', 'permission']); assert.equal(by('whole', 111).sure, false);
assert.deepEqual(by('whole', 131).ways, ['private', 'quote', 'permission']); assert.equal(by('whole', 131).sure, true);
assert.equal(by('whole', 111).members[0].title, 'Nikt nie zapisał praw', 'a text is called like its book');
assert.equal(by('log', 143).members.length, 2, 'the notes about imports of one library are one idea');
assert.equal(by('names', 145).about, 'notatnik-2024');
assert.ok(out.every((p) => p.reach === 'everybody' && p.ways.length > 0));
assert.deepEqual(kinds(await m.openThings(openShelf({ held: new Set([id(112), id(132), id(140)]) }), going)), ['long 141', 'names 145', 'points 146', 'points 150'], 'what the service holds back is not outside');
const shared = await m.openThings(openShelf({ reach: 'others', forAll: false }), going);
assert.deepEqual(kinds(shared), ['log 143', 'long 141', 'piece 140', 'points 150', 'whole 111', 'whole 131']); assert.equal(shared.at(-1).reach, 'others', 'what everybody reads stands first');
assert.deepEqual(kinds(await m.openThings(openShelf({ reach: 'me', forAll: false }), going)), ['points 150']);
ok(`what others read: ${out.length} findings with their ways out; held back, private or of others: none`);

/* two things are called alike: the part of the house says which */
const twins = shelfOf([['books', 'liturgy'].map((kind, i) => [{ id: kind, name: 'Dom nad rzeką', kind, reach: 'everybody', forAll: true }, [e(170 + i, 'importlog', { title: 'Import' })]])].flat());
assert.deepEqual((await m.openThings(twins, going)).map((p) => p.about).sort(), ['Dom nad rzeką (Library)', 'Dom nad rzeką (Liturgy)']);
ok('notes about imports of two collections with one name are told apart');

/* -- 3b --------------------------------------------------------------------------------------------------------------------------- */
const opened = new Set(), shutAgain = [];
const verse = (loc, text) => ({ type: 'verse', loc, text }), heavy = new Map([
  [id(601), [verse('Ps 22,1', 'Pan jest moim przewoźnikiem, brzeg widzę już z daleka.'), verse('Ps 22,2', 'Na łąkach zielonych odpoczywam spokojnie.')]],
  [id(602), [verse('Ps 23,1', 'Latarnik zna wyspę i każdą łódź, która do niej płynie.'), verse('Ps 115,3', 'Kto policzy łodzie na wodzie?')]]
]);
const greek = (data = {}) => shelfOf([[{ id: 'mine', ...data }, [
  e(600, 'work', { workType: 'bible', title: 'Biblia Grecka', language: 'pl', psalms: 'greek' }), e(603, 'sourcetext', { work: id(600), scheme: 'bible', edition: { psalms: 'greek' }, parts: [{ id: id(601), key: 'a', label: 'Ps 22', order: 0, blocks: 2, words: 12, first: 'Ps 22,1', last: 'Ps 22,2' }, { id: id(602), key: 'b', label: 'Ps 23', order: 1, blocks: 2, words: 12, first: 'Ps 23,1', last: 'Ps 115,3' }] }),
  e(604, 'work', { workType: 'bible', title: 'Druga Grecka', language: 'pl', psalms: 'greek' }), e(605, 'work', { workType: 'bible', title: 'Biblia Hebrajska', language: 'pl' }),
  ...[[610, 600, 'Ps 23,1', 'Pan jest moim przewoźnikiem'], [611, 600, 'Ps 22,1', 'Pan jest moim przewoźnikiem'], [612, 600, 'Ps 23,1', 'Latarnik zna wyspę … która do niej płynie'], [613, 600, 'Ps 23,2', 'Na zielonych wzgórzach wolno mi śpiewać'], [614, 604, 'Ps 23,1', 'Pan jest moim przewoźnikiem'],
    [615, 605, 'Ps 23,1', 'Pan jest moim przewoźnikiem'], [616, 600, 'Ps 5,1', 'Pan jest moim przewoźnikiem'], [617, 600, 'J 1,1', 'Na początku było Słowo'], [618, 600, 'Ps 22(23),1', 'Pan jest moim przewoźnikiem'], [619, 600, 'Ps 23,1', 'Pan jest'], [620, 600, 'Ps 116,12', 'Kto policzy łodzie na wodzie?']]
    .map(([n, work, locator, text]) => e(n, 'quote', { work: id(work), locator, text }))
], { heavyMany: async (list) => list.map((x) => { opened.add(x); return { id: x, kind: 'sourcepart', data: { key: 'x', label: 'x', blocks: heavy.get(x) } }; }), heavyIsOpen: () => false, closeHeavy: (list) => shutAgain.push(...list) }]]);
const shifted = await m.shiftedPsalms(greek(), going);
assert.deepEqual(shifted.map((p) => [p.kind, p.sure, p.about, p.members.map((x) => [x.id.slice(-3), x.place])]), [
  ['psalmShift', true, 'Ps 22,1', [['610', 'Ps 23,1']]], ['psalmShift', true, 'Ps 115,3', [['620', 'Ps 116,12']]],
  ['psalmLook', false, '', [['613', 'Ps 23,2; perhaps Ps 22,2'], ['619', 'Ps 23,1; perhaps Ps 22,1'], ['614', 'Ps 23,1; perhaps Ps 22,1']]]
], 'the words decide; a right number, a psalm with one number in both countings and a place with both numbers are no ideas');
assert.ok([...opened].every((x) => shutAgain.includes(x)), 'a text opened for this is closed again');
assert.equal(m.titleOf(shifted[0]), 'Stands at Ps 22,1, the quotation says Ps 23,1');
assert.deepEqual(await m.shiftedPsalms(greek({ leads: false }), going), []);
ok('psalms one number too high: certain, to look at, and nothing about what is right');

/* -- 4 ---------------------------------------------------------------------------------------------------------------------------- */
const publication = (n, from, body) => e(n, 'publication', { of: 'text', source: id(from), publishedAt: '2026-05-01T10:00:00Z', sig: 's', content: { v: 1, text: { id: id(from), kind: 'text', data: { title: `Kazanie ${from}`, body } }, deliveries: [], cites: [] }, files: [] });
const pulpit = shelfOf([[{ id: 'desk', kind: 'writing' }, [e(200, 'text', { title: 'Kazanie 200', body: LONG }), e(201, 'text', { title: 'Kazanie 201', body: `${LONG} Dopisane.` })]], [{ id: 'shown', reach: 'everybody', forAll: true }, [publication(210, 200, LONG), publication(211, 201, LONG), publication(212, 299, LONG)]]]);
const sermons = await m.publishedCopies(pulpit, going);
assert.deepEqual(sermons.map((p) => [p.kind, p.members.length]).sort(), [['sermonAlone', 1], ['sermonChanged', 2], ['sermonSame', 2]]);
assert.deepEqual(of(sermons, 'sermonAlone')[0].ways, [], 'without its original there is nothing to point at');
ok('published sermons: the same words, other words, without an original');

const person = (n, name, years) => e(n, 'person', { personType: 'person', name, ...(years === undefined ? {} : { years }) });
const gapShelf = shelfOf([[{ id: 'mine' }, [
  person(300, 'Anna Bezdat'), person(301, 'Jan Dawny', '1801–1870'), person(302, 'Ewa Druga'), e(303, 'person', { personType: 'organization', name: 'Wydawnictwo Las' }), person(304, 'Nikt Nieczytany'),
  book(310, 'Pierwsza', { authors: [id(300)], year: '1890' }), book(311, 'Druga', { authors: [id(300), id(302)] }), book(312, 'Trzecia', { authors: [id(301)] }), book(313, 'Czwarta', { authors: [id(303)] }), book(314, 'Bez języka', { language: '', authors: [id(301)] }), book(315, 'Bez kopii', { copy: '', authors: [id(301)] }),
  e(320, 'sourcetext', { work: id(312), scheme: 'pages', edition: {}, parts: [{ id: id(330), key: 'a', label: 'I', order: 0, blocks: 1, words: 9 }] }), e(321, 'sourcetext', { work: id(310), scheme: 'pages', edition: {}, parts: [{ id: id(331), key: 'a', label: 'I', order: 0, blocks: 1, words: 9, pages: [1, 9] }] }),
  e(322, 'quote', { work: id(312), text: 'Coś tu stoi.' }), e(323, 'quote', { work: id(312), text: 'Coś innego.' })
]]]);
const gaps = await m.missingFacts(gapShelf, going, new Date('2026-06-01'));
const gap = (kind) => gaps.find((p) => p.kind === kind);
assert.deepEqual(gap('noYears').members.map((x) => [x.title, x.count]), [['Anna Bezdat', 2], ['Ewa Druga', 1]], 'nobody without a source, no organisation, the most useful first'); assert.equal(gap('noYears').won, 1);
assert.deepEqual(gap('noPages').members.map((x) => [x.title, x.count]), [['Trzecia', 2]]); assert.equal(gap('noPages').won, 2);
assert.deepEqual(gap('noLanguage').members.map((x) => x.title), ['Bez języka']); assert.deepEqual(gap('noCopy').members.map((x) => x.title), ['Bez kopii']);
ok('gaps: how many, what would be won, the most useful first');

const attic = shelfOf([[{ id: 'mine' }, [
  book(400, 'test'), book(401, 'Test 2'), book(402, 'Testament stary i nowy'), book(403, 'Próba teorii wiatru'), book(404, 'asdfgh'), book(405, 'xxxx'), e(406, 'work', { workType: 'book', title: '' }), e(407, 'person', { personType: 'person', name: 'Krz' }), book(408, 'Psst'), e(409, 'text', { title: 'Zwykły', body: `Zob. [@${id(400)}].` }), book(410, 'Brzmisz')
]], [{ id: 'world', kind: 'knowledge' }, [e(420, 'fact', { name: 'test' })]], [{ id: 'theirs', leads: false }, [book(430, 'test')]]]);
const rest = await m.trials(attic, going);
assert.deepEqual(rest.map((p) => [p.kind, p.members[0].id.slice(-3), p.count]).sort((a, b) => a[1].localeCompare(b[1])), [['testWord', '400', 1], ['testWord', '401', 0], ['testWord', '404', 0], ['keys', '405', 0], ['empty', '406', 0]]);
assert.equal(rest.at(-1).members[0].id, id(400), 'what is used stands last');
const stays = m.whatStays(first);
assert.equal(stays.length, 6); assert.ok(stays.every((p) => p.ways.length === 0)); assert.equal(stays.find((p) => p.kind === 'breviary').count, 1);
ok('leftovers with their uses, no honest title among them, no learning world; what stays has no way at all');

/* -- 5 ---------------------------------------------------------------------------------------------------------------------------- */
const told = [];
await m.lookThrough(first, () => false, (f) => told.push(f));
assert.deepEqual(told.map((f) => f.group), [...m.GROUPS, 'same'], 'the slow part of the first group comes last');
assert.ok(told[0].later && !told.at(-1).later && told.at(-1).list.length === told[0].list.length + 1);
const all = [told.at(-1), ...told.slice(1, -1)]; assert.ok(all.every((f) => f.whole));
const cut = []; let asks = 0;
await m.lookThrough(first, () => (asks += 1) > 60, (f) => cut.push(f));
assert.ok(cut.length < 6 && !cut.at(-1).whole, 'stopped: the group is marked as not complete');
const broken = shelfOf([[{ id: 'mine' }, []]]); broken.things.push({ get kind() { throw new Error('broken'); } });
const limp = []; await m.lookThrough(broken, () => false, (f) => limp.push(f));
assert.ok(limp.length >= 7 && limp.some((f) => !f.whole), 'one group that fails says so and does not end the others');
ok('one group after the other; stopped at once; a group that fails is said');

const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: (k) => { box.delete(k); } };
const one = same[0].id, two = same[1].id;
let marks = m.withMark(m.withMark({}, one, 'yes'), two, 'later');
assert.equal(m.keepMarks('a', marks), true); assert.deepEqual(m.readMarks('a'), marks); assert.deepEqual(m.readMarks('b'), {});
assert.ok(!/0000-4000|rzek/i.test([...box.values()].join()), 'a note holds no id and no title');
assert.deepEqual((await sameIn(shelfOf(texts()))).map((p) => p.id), same.map((p) => p.id), 'the same ideas have the same names tomorrow');
assert.equal(new Set(all.flatMap((f) => f.list.map((p) => p.id))).size, all.flatMap((f) => f.list).length);
const from = { found: all, marks, nameOf: (x) => first.collections.find((c) => c.id === x)?.name ?? '', leads: (x) => x !== 'hours', closed: ['Zamknięta'], made: new Date('2026-06-01T00:00:00Z') };
const json = m.asJson(from), doc = JSON.parse(json);
assert.equal(doc.groups.length, 7); assert.ok(!json.includes('kończy się dzień'), 'no text goes into the file, only its first words'); assert.deepEqual(doc.notLookedAt, ['Zamknięta']);
assert.deepEqual(m.answersIn(json), marks);
doc.groups[0].ideas[2].answer = 'no'; doc.groups[0].ideas[3].answer = 'delete everything'; doc.groups[0].ideas[3].id = '__proto__';
assert.deepEqual(m.answersIn(JSON.stringify(doc)), m.withMark(marks, same[2].id, 'no'), 'only yes, no and later come back');
for (const wrong of ['', '[]', '{}', 'null', '{"format":"recreatio/proposals"}', '{"format":"other","groups":[]}']) assert.equal(m.answersIn(wrong), null, wrong);
m.keepMarks('a', {}); assert.equal(box.size, 0, 'forgotten without a trace');
const roomless = globalThis.localStorage.setItem; globalThis.localStorage.setItem = () => { throw new Error('full'); }; assert.equal(m.keepMarks('a', marks), false); globalThis.localStorage.setItem = roomless;
ok('notes on this device only, the file out and in again');

const every = [...all, { group: 'open', list: [...out, ...shared], whole: false }, { group: 'psalms', list: shifted, whole: true }, { group: 'sermons', list: sermons, whole: true }, { group: 'gaps', list: gaps, whole: true }, { group: 'tests', list: rest, whole: true }];
for (const lang of ['en', 'de', 'pl']) {
  await useLocale(lang);
  const said = `${m.asText({ ...from, found: every })}${m.asJson({ ...from, found: every })}`;
  assert.ok(!/proposals\.|\{\w+\}|undefined|NaN/.test(said.replace('recreatio/proposals', '')), `${lang}: ${/.{40}(?:proposals\.|\{\w+\}|undefined|NaN).{40}/s.exec(said)?.[0]}`);
}
await useLocale('en');
const shownKinds = new Set(every.flatMap((f) => f.list.map((p) => p.kind))), words = JSON.parse(await readFile('src/locales/en/proposals.json', 'utf8'));
assert.deepEqual(Object.keys(words.kind).filter((k) => !shownKinds.has(k)), ['file'], 'every kind but files was seen here');
for (const [name, w] of Object.entries(words.way)) assert.deepEqual(Object.keys(w), ['name', 'does', 'costs', 'risks', 'back'], name);
ok('every kind and every way has its words in three languages');

/* -- 6 ---------------------------------------------------------------------------------------------------------------------------- */
const seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, rnd = seeded(7);
const vocabulary = Array.from({ length: 6000 }, () => Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => 'bcdfgklmnprstwz'[Math.floor(rnd() * 15)] + 'aeiouy'[Math.floor(rnd() * 6)]).join(''));
const say = (n) => Array.from({ length: n }, () => vocabulary[Math.floor(rnd() ** 2 * vocabulary.length)]).join(' ');
const many = [], sentences = Array.from({ length: 9000 }, () => say(8 + Math.floor(rnd() * 20)));
for (let i = 0; i < 150; i += 1) many.push(e(1000 + i, 'lit_work', { entity_type: 'work', work_type: 'psalm', numbering_systems: { hebrew: i + 1 } }));
for (let i = 0; i < 7000; i += 1) many.push(e(2000 + i, 'lit_text', { entity_type: 'text_resource', id: `t${i}`, resource_type: i % 5 === 0 ? 'hymn' : 'psalm', title: `T ${i}`, text: say(60 + Math.floor(rnd() * 60)), ...(i % 4 === 0 ? { _refs: [id(1000 + (i % 150))] } : {}) }));
const shelfBooks = Array.from({ length: 250 }, (_, i) => book(10000 + i, `Książka ${i}`));
const uses = Array.from({ length: 10000 }, (_, i) => e(20000 + i, 'quote', { work: id(10000 + (i % 250)), text: sentences[Math.min(i, 8999)], locator: `s. ${i % 300}` }));
const big = shelfOf([[{ id: 'hours', kind: 'liturgy' }, many], [{ id: 'mine', reach: 'everybody', forAll: true }, [...shelfBooks, ...uses, ...bible(9000, 'Biblia', 'Ps 1,1', 'Ps 150,6')]]]);
/* Node hands out all messages before any timer; a browser takes turns. So here a message is a turn of its own. */
globalThis.MessageChannel = class { port1 = { onmessage: null, close() { /* nothing is held open */ } }; port2 = { postMessage: () => { setImmediate(() => this.port1.onmessage?.()); } }; };
let longest = 0, last = performance.now(); const beat = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 0);
const begun = performance.now(), took = [], results = []; let at = begun;
await m.lookThrough(big, () => false, (f) => { const now = performance.now(); took.push(`${f.group} ${Math.round(now - at)}`); at = now; results.push(f); });
clearInterval(beat);
const whole = performance.now() - begun;
console.log(`     ${took.join(' ms, ')} ms; the page never waited longer than ${Math.round(longest)} ms`);
assert.ok(results.every((f) => f.whole)); assert.equal(of(results[0].list, 'samePsalm').length, 75, 'psalms in the breviary and in the Bible');
assert.ok(of(results[0].list, 'sameWords').length >= 1);
assert.ok(whole < 120000, `${Math.round(whole)} ms`); assert.ok(longest < 400, `${Math.round(longest)} ms`);
let halt = false; const stopAt = performance.now(); setTimeout(() => { halt = true; }, 100);
await m.lookThrough(shelfOf([[{ id: 'mine' }, uses.map((x) => ({ ...x, data: { ...x.data } }))]]), () => halt, () => undefined);
assert.ok(performance.now() - stopAt < 100 + longest + 300, `stopped after ${Math.round(performance.now() - stopAt)} ms`);
ok(`7,000 texts and 10,000 quotations in ${(whole / 1000).toFixed(1)} s, in pieces; stop is heard at once`);
assert.equal(traps, 1, 'some function that is not a reading one was called'); assert.equal(asked, 0, 'the service was asked');
ok('in the whole run no writing function was called and the service was not asked');
console.log(`${passed} checks passed.`);
} finally { await rm(workspace, { recursive: true, force: true }); }
