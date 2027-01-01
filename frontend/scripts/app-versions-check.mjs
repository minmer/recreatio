/**
 * VERSIONS (`src/app/library/versions/`), without a browser and without a service:
 *   1. one hash for all: the shared vectors (`scripts/fixtures/revision-vectors.json`), what counts as the same words;
 *   2. every old thing read as a version: quotation, text of Liturgia with its divisions, own text, delivery with seconds, words of a song;
 *   3. a passage: made, read again; the book corrected at random and compared with a slow, simple calculation. It never shows other words;
 *   4. the four answers: same, changed, missing, closed; a version that points at a version, and in a circle.
 *   5. words compared (against a slow table), divisions of the same words that cross each other, marked, and carried along a correction;
 *   6. the two kinds: the example of the guide, out and in again without a change; what does not fit is said; the guard of public things.
 *   7. making a small text from marked words, at random, and read back; what a person wrote over it;
 *   8. finding: the same words, without accents and note numbers, one word different, the same sentence in other words; import logs never;
 *   9. the page of a text: places of several entries together, "quoted after"; the words were corrected: three answers;
 *  10. speed with 7,000 texts of Liturgia and 1,000 long texts.
 *
 *   node scripts/app-versions-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-versions-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, ['revision', 'types', 'carrier', 'version', 'load', 'diff', 'divide', 'kinds', 'settle', 'guide', 'make', 'equal', 'page', 'repair', 'rightsSlot', 'compare', 'address', 'open', 'there'].map((f) => `export * from '${app}library/versions/${f}';`).join('\n') + `
export { exportLibrary, planLibraryImport } from '${app}library/libraryJson';
export { hiddenInPlan, refuseHidden } from '${app}refs/guard';
export { isLibraryKind, kindOf, entryTitle } from '${app}library/libraryKinds';
export { MemoryStore } from '${app}cogita/memoryBase';
export { resourceLines } from '${app}library/liturgy/text';
export { refsOf } from '${app}library/refIndex';
export { openLibraries } from '${app}library/library';
export { storeOf } from '${app}library/libraryStore';
export { newId } from '${app}core/ids';
export { wordSpans } from '${app}library/words';
export { textVersion, placeUnits } from '${app}library/liturgy/text';
export { partData, planSourceImport, nextManifest } from '${app}library/sourceText';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

try {
/* -- 1 ---------------------------------------------------------------------------------------------------------------------------- */
const vectors = JSON.parse(await readFile('scripts/fixtures/revision-vectors.json', 'utf8'));
for (const v of vectors.vectors) { assert.equal(m.revOf(v.text), v.rev, `rev of ${JSON.stringify(v.text)}`); assert.equal(m.keyOf(v.text), v.key, `key of ${JSON.stringify(v.text)}`); assert.equal(m.textVersion(v.text), v.rev); }
for (const group of vectors.sameWords) assert.equal(new Set(group.map(m.keyOf)).size, 1, group.join(' | '));
assert.notEqual(m.keyOf('Droga jest długa'), m.keyOf('Droga była długa'));
ok(`one hash: ${vectors.vectors.length} shared vectors, ${vectors.sameWords.length} groups of the same words`);

/* -- 2 ---------------------------------------------------------------------------------------------------------------------------- */
const T = 'Bądź pochwalona, siostro wodo, cicha i jasna. * Ty niesiesz światło ku dolinie.\n\nBądź pochwalony, bracie wietrze.';
const lit = { id: 'l1', kind: 'lit_text', data: { schema_version: '2.0', entity_type: 'text_resource', id: 'psalm.woda', title: 'Pieśń wody', resource_type: 'psalm', language: 'pl', edition_id: 'e', text: T, _refs: ['ed1'],
  layout: [{ text: 'Bądź pochwalona, siostro wodo, cicha i jasna. *', id: '1a', end: 'mediant' }, { text: 'Ty niesiesz światło ku dolinie.', id: '1b', end: 'verse' }, { text: 'Bądź pochwalony, bracie wietrze.', id: '2', end: 'verse' }] } };
const bag = new Map([[lit.id, lit], ['ed1', { id: 'ed1', kind: 'lit_edition', data: { title: 'Wydanie', library_entry_id: 'w1' } }]]);
const look = { get: (id) => bag.get(id), byKey: () => undefined };
const psalm = m.asWording(lit, look);
assert.equal(psalm.text, T); assert.equal(psalm.rev, m.textVersion(T)); assert.equal(psalm.divisions[0].units.length, 3); assert.equal(psalm.places[0].work, 'w1');
assert.deepEqual(m.divisionFaults(psalm.text, psalm.divisions[0]), []);
const quote = { id: 'q1', kind: 'quote', data: { text: '„Droga  jest długa”', work: 'w1', locator: 's. 12', language: 'pl' } };
assert.equal(m.asWording(quote, look).places[0].locator, 's. 12'); assert.equal(m.asWording(quote).text, '„Droga jest długa”');
const own = { id: 't1', kind: 'text', data: { title: 'Kazanie', body: '# Wstęp\n\nDroga jest **długa**, ale prowadzi do domu.\n\n- jeden\n- dwa' } };
const body = m.asWording(own, look);
assert.ok(body.text.includes('Droga jest długa, ale prowadzi do domu.')); assert.ok(!body.text.includes('*'));
const cues = [[0, 4, 'Dobry wieczór wszystkim'], [4, 9, 'droga jest długa'], [9, 14, 'ale prowadzi do domu']];
const vtt = `WEBVTT\n\n${cues.map(([a, b, w]) => `00:00:${String(a).padStart(2, '0')}.000 --> 00:00:${String(b).padStart(2, '0')}.000\n${w}\n`).join('\n')}`;
const { cuesFrom, cuesText } = await (async () => { const e = join(workspace, 'c.ts'); await writeFile(e, `export { cuesFrom, cuesText } from '${app}scriptorium/sermons/passages/cues';`);
  await build({ entryPoints: [e], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'c.mjs'), nodePaths: [join(process.cwd(), 'node_modules')], define: { 'import.meta.env': '{}' }, logLevel: 'error' }); return import(pathToFileURL(join(workspace, 'c.mjs')).href); })();
const spoken = { id: 'd1', kind: 'delivery', data: { transcript: 'Dobry wieczór wszystkim. [0:04]\n\nDroga jest długa, ale prowadzi do domu.', cues: cuesText(cuesFrom(vtt)) } };
const said = m.asWording(spoken, look);
assert.equal(said.divisions[0].units.length, 2); assert.ok(Math.abs(said.divisions[0].units[1].sec[0] - 4) < 0.3, 'the second paragraph begins at second 4');
assert.deepEqual(m.wordsBetween(spoken.data, 4, 9), [4, 6]);
const song = { id: 's1', kind: 'work', data: { workType: 'piece', title: 'Pieśń', lyrics: '1. Idzie wiatr przez pole,\nniesie głos.\n\nRef. Chwała Ci, Panie!\n\n2. Idzie noc,\nświecą gwiazdy.' } };
const sung = m.asWording(song, look);
assert.equal(sung.divisions[0].units.length, 5); assert.equal(sung.divisions[0].units[2].kind, 'response'); assert.equal(sung.text.split('\n\n').length, 3);
const ground = (more = {}) => ({ get: (id) => ({ q1: quote, l1: lit, t1: own, d1: spoken, s1: song, ...more.entries })[id], texts: () => more.texts ?? [], part: async (id) => more.parts?.[id] ?? null });
for (const v of [psalm, body, said, sung, m.asWording(quote)]) { const back = await m.wordsOf(v.carrier, ground()); assert.equal(back.state, 'same', v.origin); assert.equal(back.text, v.text); assert.equal(back.signs, undefined); }
const half = await m.wordsOf({ in: 'liturgy', entry: 'l1', units: ['1b'], ...m.markOf('Ty niesiesz światło ku dolinie.') }, ground());
assert.equal(half.text, 'Ty niesiesz światło ku dolinie.'); assert.equal(half.divisions[0].units[0].at, 0);
const seconds = await m.wordsOf({ in: 'text', entry: 'd1', field: 'transcript', from: 4, to: 9, ...m.markOf('Droga jest długa') }, ground());
assert.equal(seconds.text, 'Droga jest długa');
ok('quotation, text of Liturgia, own text, delivery with seconds and a song are read as versions, and point back at themselves');

/* -- 3 ---------------------------------------------------------------------------------------------------------------------------- */
const VOCABULARY = 'droga światło woda wiatr dom noc gwiazda pole ręka głos chleb góra rzeka dziecko ogień kamień i w na jest był'.split(' ');
const rnd = seeded(20261231), pick = (list) => list[Math.floor(rnd() * list.length)], upTo = (n) => Math.floor(rnd() * n);
const sentence = () => { const w = Array.from({ length: 4 + upTo(9) }, () => pick(VOCABULARY)); if (rnd() < 0.3) w[1] += ','; if (rnd() < 0.15) w[2] = `„${w[2]}”`; if (rnd() < 0.1) w[3] += '{{page 12}}'; return `${w[0][0].toUpperCase()}${w.join(' ').slice(1)}${pick(['.', '.', '!', '?', ';'])}`; };
const manifestOf = (parts) => ({ id: 'txt', kind: 'sourcetext', data: { work: 'w1', scheme: 'bible', edition: {}, parts: parts.map((p, i) => ({ id: `part${i}`, key: `k${i}`, label: `K ${i}`, order: i, first: p.blocks[0].loc, last: p.blocks[p.blocks.length - 1].loc, blocks: p.blocks.length, words: 1 })) } });
const book = () => [1, 2].map((chapter) => ({ blocks: Array.from({ length: 12 }, (_, i) => ({ type: 'paragraph', loc: `J ${chapter},${i + 1}`, text: Array.from({ length: 1 + upTo(2) }, sentence).join(' ') })) }));
const onBook = (parts) => ground({ texts: [manifestOf(parts)], parts: Object.fromEntries(parts.map((p, i) => [`part${i}`, { id: `part${i}`, kind: 'sourcepart', data: { work: 'w1', blocks: p.blocks } }])) });
/** The slow way: every verse of the place split at spaces, its marks and signs stripped by hand. */
const slowWords = (blocks) => blocks.flatMap((b) => b.text.replace(/\{\{[^}]*\}\}/g, '').split(/\s+/).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').toLowerCase()).filter((w) => w !== ''));
const versesAt = (parts, c, a, b) => parts[c - 1].blocks.filter((x) => { const v = Number(/,(\d+)$/.exec(x.loc)?.[1]); return x.loc.startsWith(`J ${c},`) && v >= a && v <= b; });
const holds = (all, part) => all.some((_, i) => part.every((w, k) => all[i + k] === w));
const count = { same: 0, signs: 0, moved: 0, changed: 0, missing: 0 };
for (let round = 0; round < 4000; round += 1) {
  const parts = book(), c = 1 + upTo(2), a = 1 + upTo(10), b = Math.min(12, a + upTo(3)), locator = a === b ? `J ${c},${a}` : `J ${c},${a}-${b}`;
  const before = slowWords(versesAt(parts, c, a, b)), from = 1 + upTo(before.length), to = Math.min(before.length, from + upTo(12));
  const whole = m.takeWords(m.piecesAt([{ blocks: parts[c - 1].blocks, words: null, scheme: 'bible', edition: {} }], locator), [from, to]);
  assert.deepEqual(m.formsOf(whole.text), before.slice(from - 1, to), 'the fast count is the slow count');
  assert.ok(!whole.text.includes('{{'));
  assert.equal(whole.units.map((u) => whole.text.slice(u.at, u.to)).join('').replace(/\s/g, ''), whole.text.replace(/\s/g, ''));
  const carrier = m.readCarrier(JSON.parse(JSON.stringify({ in: 'source', work: 'w1', locator, words: [from, to], ...m.markOf(whole.text) })));
  for (let n = upTo(4); n > 0; n -= 1) {
    const list = parts[c - 1].blocks, at = Math.min(list.length - 1, Math.max(0, a - 2 + upTo(b - a + 3))), x = list[at], w = x.text.split(/ (?![^{}]*\}\})/), k = upTo(w.length);
    const kind = upTo(6);
    if (kind === 0) w[k] = pick(VOCABULARY); else if (kind === 1) w.splice(k, 0, pick(VOCABULARY)); else if (kind === 2) w.splice(k, 1); else if (kind === 3) w[k] = w[k].replace(/[,.;]?$/, pick([',', '.', '']));
    else if (kind === 4 && list.length > 3) { list.splice(at, 1); continue; } else w[k] = `{{page ${upTo(90)}}}${w[k]}`;
    list[at] = { ...x, text: w.join(' ') || 'dom' };
  }
  const got = await m.wordsOf(carrier, onBook(parts)), now = slowWords(versesAt(parts, c, a, b)), meant = before.slice(from - 1, to);
  if (got.state === 'same') {
    assert.deepEqual(m.formsOf(got.text), meant, 'never other words');
    if (got.signs !== true) assert.equal(got.text, whole.text, 'letter for letter');
    count[got.signs ? 'signs' : got.moved ? 'moved' : 'same'] += 1;
  } else {
    if (got.state === 'changed') assert.equal('text' in got, false);
    if (now.length > 0 && String(now.slice(from - 1, to)) === String(meant)) assert.fail(`the words stand there: ${JSON.stringify({ got, meant })}`);
    if (got.state === 'missing') assert.ok(now.length === 0 || to > now.length);
    count[got.state] += 1;
  }
}
assert.ok(Object.values(count).every((n) => n > 40), JSON.stringify(count));
ok(`a book corrected at random, 4000 times against the slow calculation: ${JSON.stringify(count)}`);

/* a text of Liturgia corrected: a division made for the old words is never laid over the new ones */
for (let round = 0; round < 1000; round += 1) {
  const w = T.split(' '); w.splice(upTo(w.length), upTo(2), pick(VOCABULARY)); const text = w.join(' ');
  const old = m.liturgyText(lit.data), stale = { ...lit, data: { ...lit.data, text, layout: undefined, layouts: [{ id: 'main', on: old.rev, units: old.divisions[0].units }] } };
  const got = await m.wordsOf({ in: 'liturgy', entry: 'l1', units: ['1b'], ...m.markOf('Ty niesiesz światło ku dolinie.') }, ground({ entries: { l1: stale } }));
  assert.equal(got.state, text === T ? 'same' : 'changed');
  const all = await m.wordsOf({ in: 'liturgy', entry: 'l1', ...m.markOf(T) }, ground({ entries: { l1: stale } }));
  if (all.state === 'same' && text !== T) assert.equal(all.divisions.length, 0);
}
ok('a division holds for its own words only');

/* -- 4 ---------------------------------------------------------------------------------------------------------------------------- */
const mark = m.markOf('Droga jest długa');
assert.equal((await m.wordsOf({ in: 'source', work: 'w9', locator: 'J 1,1', words: [1, 2], ...mark }, ground())).state, 'closed');
assert.equal((await m.wordsOf({ in: 'quote', entry: 'nobody', ...mark }, ground())).state, 'closed');
assert.equal((await m.wordsOf({ in: 'source', work: 'w1', locator: 'J 9,1', words: [1, 2], ...mark }, onBook(book()))).state, 'missing');
const small = { id: 'v1', kind: 'wording', data: { title: 'Zdanie', from: { in: 'quote', entry: 'q1', ...m.markOf('„Droga jest długa”') } } };
const smaller = { id: 'v2', kind: 'wording', data: { from: { in: 'wording', entry: 'v1', ...mark } } };
const deep = ground({ entries: { v1: small, v2: smaller } });
assert.equal((await m.openVersionOf('v1', deep)).words.text, '„Droga jest długa”');
assert.equal((await m.openVersionOf('v2', deep)).words.signs, true);
const ring = ground({ entries: { v1: { ...small, data: { from: { in: 'wording', entry: 'v2', ...mark } } }, v2: smaller } });
assert.equal((await m.openVersionOf('v1', ring)).words.state, 'missing');
assert.equal(m.readCarrier({ in: 'quote', entry: 'q1' }), null, 'a pointer that does not say which words it means is none');
assert.equal(m.readCarrier({ in: 'source', work: 'w1', locator: '', words: [5, 2], ...mark }).words, undefined);
ok('same, changed, missing, closed; versions of versions, and a circle ends');

/* -- 5 ---------------------------------------------------------------------------------------------------------------------------- */
const table = (a, b) => { const d = a.map(() => 0).concat(0).map(() => new Array(b.length + 1).fill(0)); for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]); return d[0][0]; };
for (let round = 0; round < 3000; round += 1) {
  const a = Array.from({ length: upTo(14) }, () => pick(VOCABULARY.slice(0, 5))), b = Array.from({ length: upTo(14) }, () => pick(VOCABULARY.slice(0, 5))), got = m.diffWords(a, b);
  assert.deepEqual(got.flatMap((s) => a.slice(...s.a)), a); assert.deepEqual(got.flatMap((s) => b.slice(...s.b)), b);
  for (const s of got) if (s.same) assert.deepEqual(a.slice(...s.a), b.slice(...s.b));
  assert.equal(got.reduce((n, s) => n + (s.same ? s.a[1] - s.a[0] : 0), 0), table(a, b), `the most words in common: ${a} | ${b}`);
}
ok('two wordings compared word by word, 3000 times as good as the slow table');

const psalmText = 'Rzeko cicha, rzeko jasna, nieś nas do domu. Góro wysoka, daj nam cień. Bracie wietrze, zawołaj dzieci do domu.';
let two = m.plainUnits(psalmText);
two = m.endAfter(psalmText, two, 3, 'mediant'); two = m.endAfter(psalmText, two, 7, 'verse'); two = m.endAfter(psalmText, two, 9, 'mediant'); two = m.endAfter(psalmText, two, 12, 'verse');
two = m.markWords(psalmText, two, 0, 3, { role: 'choir1' }); two = m.markWords(psalmText, two, 4, 7, { role: 'choir2' });
let scenes = m.markWords(psalmText, m.plainUnits(psalmText), 2, 9, { label: 'U wody' }); scenes = m.endAfter(psalmText, scenes, 9, 'part');
for (const units of [two, scenes]) { assert.equal(m.divisionProblem(psalmText, units), null); assert.equal(new Set(units.map((u) => u.id)).size, units.length); }
assert.deepEqual(two.map((u) => psalmText.slice(u.at, u.to)), ['Rzeko cicha, rzeko jasna,', 'nieś nas do domu.', 'Góro wysoka,', 'daj nam cień.', 'Bracie wietrze, zawołaj dzieci do domu.']);
assert.deepEqual(scenes.map((u) => [psalmText.slice(u.at, u.to), u.label]), [['Rzeko cicha,', undefined], ['rzeko jasna, nieś nas do domu. Góro wysoka,', 'U wody'], ['daj nam cień. Bracie wietrze, zawołaj dzieci do domu.', undefined]]);
const revP = m.revOf(psalmText), drawn = m.divisionLines(psalmText, revP, { id: 'a', on: revP, units: two });
assert.equal(drawn[0].segs[0].mark, '*'); assert.equal(drawn[1].role, 'choir2'); assert.equal(m.divisionLines(psalmText + ' Amen.', m.revOf(psalmText + ' Amen.'), { id: 'a', on: revP, units: two }), null);
assert.deepEqual(m.divisionLines(T, m.revOf(T), psalm.divisions[0]).map((l) => l.segs.map((s) => s.text)), m.resourceLines({ resource_type: 'psalm', text: T, layout: psalm.divisions[0] }).map((l) => l.segs.map((s) => s.text)), 'a psalm looks as in the breviary');
assert.equal(m.endAfter(psalmText, two, 3, null).length, two.length - 1);
let certain = 0, unsureCount = 0;
for (let round = 0; round < 4000; round += 1) {
  const before = [sentence(), sentence(), sentence(), sentence()].join(' ').replace(/\{\{page 12\}\}/g, '');
  let units = m.plainUnits(before); const n = m.formsOf(before).length;
  for (let k = 0; k < 5; k += 1) units = m.endAfter(before, units, upTo(n), pick(['line', 'mediant', 'verse', 'stanza', 'part']));
  if (rnd() < 0.5) units = m.markWords(before, units, 2, 5, { role: 'cantor', label: 'x' });
  assert.equal(m.divisionProblem(before, units), null);
  const w = before.split(' '); for (let k = 1 + upTo(2); k > 0; k -= 1) { const at = upTo(w.length); const how = upTo(3); if (how === 0) w[at] = 'inaczej'; else if (how === 1) w.splice(at, 0, 'nowe'); else w.splice(at, 1); }
  const after = w.join(' '), got = m.carryDivision(before, after, units);
  assert.equal(m.divisionProblem(after, got.units), null, `${before} | ${after}`);
  /* a unit it is sure of holds the first and the last word it had */
  for (const u of got.units) if (!got.unsure.includes(u.id)) {
    const was = units.find((x) => x.id === u.id), a = m.formsOf(before.slice(was.at, was.to)), b = m.formsOf(after.slice(u.at, u.to));
    assert.equal(b[b.length - 1] === a[a.length - 1] || u === got.units[got.units.length - 1], true, `${a} | ${b}`); certain += 1;
  } else unsureCount += 1;
}
assert.ok(certain > 1000 && unsureCount > 300);
ok(`divisions that cross each other, marked by words; carried along 4000 corrections (${certain} units sure, ${unsureCount} shown for a look)`);

/* -- 6 ---------------------------------------------------------------------------------------------------------------------------- */
const store = new m.MemoryStore('lib-a', 'area-a');
const take = async (doc) => { const p = m.planLibraryImport(doc, store); if (!('error' in p)) await store.saveAll(p.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data }))); return p; };
const plan = await take(m.VERSIONS_EXAMPLE);
assert.deepEqual(plan.warnings, []); assert.equal(plan.created, 3);
const river = store.byKey('rzeka-pl'), latin = store.byKey('rzeka-la'), song1 = store.byKey('piesn-o-rzece');
assert.deepEqual([river.data.translates, river.data.of], [latin.id, [song1.id]]);
const riverV = m.asWording(river, store);
assert.equal(riverV.own, true); assert.equal(riverV.divisions[0].on, riverV.rev); assert.equal(riverV.divisions[0].units[1].role, 'choir2');
const out = m.exportLibrary('x', store.all(), store), again = m.planLibraryImport(out, store);
assert.equal(out.entries.length, 3); assert.equal(again.unchanged, 3, JSON.stringify(again)); assert.deepEqual(again.warnings, []);
const bad = m.planLibraryImport({ format: 'recreatio/library', version: 1, entries: [
  { kind: 'wording', key: 'a', data: { from: { in: 'quote', entry: '@rzeka-la' } } },
  { kind: 'wording', key: 'b', data: { text: 'Dom', own: 'yes', divisions: [{ units: [{ text: 'Inne słowa' }] }], places: [{ work: '@piesn-o-rzece', words: 'x' }] } } ] }, store);
assert.equal(bad.warnings.length, 5, bad.warnings.join('\n'));
for (const kind of ['wording', 'textwork']) { assert.equal(m.isLibraryKind(kind), false); for (const f of m.kindOf(kind).fields) assert.ok(f.says.length > 3 && !f.says.includes('versionKinds'), f.key); }
assert.ok(m.versionsDescription().includes('"rev"'));
/* what points where is found without anything of its own (the page of a text asks the same index) */
const pointer = { kind: 'wording', data: { from: { in: 'source', work: '11111111-1111-4111-8111-111111111111', locator: 'J 1,1', words: [1, 2], ...mark }, places: [{ id: 'p1', work: '22222222-2222-4222-8222-222222222222', locator: 's. 5', role: 'quoted' }] } };
const found = m.refsOf(pointer, (x) => x);
assert.deepEqual(found.map((r) => [r.target.slice(0, 2), r.locator]).sort(), [['11', 'J 1,1'], ['22', 's. 5']]);
ok('the two kinds: the example of the guide imports cleanly, goes out and in without a change; five faults, five sentences');
const id = Object.fromEntries(['open', 'closed', 'openWork', 'closedWork', 'closedQuote', 'bothWork'].map((n) => [n, m.newId()]));
const row = (libraryId, open) => ({ libraryId, areaId: `area-${libraryId}`, kind: 'books', writes: true, entries: 1, epoch: 1, nameSealed: '', nameEpoch: 1, areaPublic: open, areaRuleAt: open ? '2026-01-01T00:00:00Z' : null });
const rows = [row(id.open, true), row(id.closed, false)];
await m.openLibraries({}, rows);
const ring1 = {}, stores = rows.map((r) => m.storeOf(ring1, r)), [openS, closedS] = stores;
const stored = (libraryId, eid, kind, data) => ({ libraryId, id: eid, kind, data, version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, publishedAs: null });
openS.put(stored(id.open, id.openWork, 'work', { title: 'Open book' })); closedS.put(stored(id.closed, id.closedWork, 'work', { title: 'Closed book' })); closedS.put(stored(id.closed, id.closedQuote, 'quote', { text: 'x' }));
openS.put(stored(id.open, id.bothWork, 'work', { title: 'Free book' }));
for (const [s, lib, work] of [[closedS, id.closed, id.openWork], [closedS, id.closed, id.bothWork], [openS, id.open, id.bothWork]]) s.put(stored(lib, m.newId(), 'sourcetext', { work, scheme: 'pages', parts: [] }));
const save = (data, before) => m.refuseHidden(id.open, 'wording', data, before, (x) => x, stores).then(() => 'saved', (e) => e.message);
assert.equal(await save({ text: 'x', places: [{ work: id.openWork }] }), 'saved');
assert.match(await save({ text: 'x', places: [{ work: id.closedWork }] }), /Closed book/);
assert.notEqual(await save({ from: { in: 'quote', entry: id.closedQuote, ...mark } }), 'saved');
const shut = { from: { in: 'source', work: id.openWork, locator: 's. 1', ...mark } };
assert.match(await save(shut), /Open book/, 'the book is public, its text is not');
assert.equal(await save(shut, shut), 'saved', 'what stood there before stays');
const planned = await m.hiddenInPlan(id.open, [{ id: m.newId(), kind: 'wording', data: shut }], () => undefined, (x) => x, stores);
assert.equal(planned.refused.length, 1);
assert.equal(await save({ from: { ...shut.from, work: id.bothWork } }), 'saved');
ok('a version in a public library: refused where it leads to a closed entry, or to words that lie in a closed library only');
/* -- 7 ---------------------------------------------------------------------------------------------------------------------------- */
const schemes = { bible: (i) => `J 1,${i + 1}`, numbered: (i) => `nr ${i + 1}`, pages: () => undefined, outline: () => undefined };
const made7 = { place: 0, part: 0 };
for (let round = 0; round < 2500; round += 1) {
  const scheme = pick(Object.keys(schemes)), blocks = Array.from({ length: 8 }, (_, i) => ({ type: 'paragraph', ...(schemes[scheme](i) === undefined ? {} : { loc: schemes[scheme](i) }), text: sentence() + ' ' + sentence() }));
  if (scheme === 'pages' && rnd() < 0.5) blocks.splice(3, 0, { type: 'page', page: '46' }), blocks.unshift({ type: 'page', page: '45' });
  if (rnd() < 0.3) blocks.push({ type: 'note', id: 'n1', text: 'Przypis' });
  const manifest = { id: 'txt', kind: 'sourcetext', data: { work: 'w1', scheme, edition: {}, parts: [0, 1].map((n) => ({ id: `part${n}`, key: `k${n}`, label: 'x', order: n, ...(scheme === 'bible' || scheme === 'numbered' ? { first: blocks[0].loc, last: scheme === 'bible' ? 'J 1,8' : 'nr 8' } : {}), ...(blocks[0].type === 'page' && n === 0 ? { pages: [45, 46] } : {}) })).slice(0, scheme === 'bible' || scheme === 'numbered' ? 1 : 2) } };
  const g = ground({ texts: [manifest], parts: { part0: { data: { blocks } }, part1: { data: { blocks: [{ type: 'paragraph', text: sentence() }] } } } });
  const words = blocks.flatMap((b, i) => (b.type !== 'paragraph' ? [] : m.piecesOfBlocks(blocks, [i], scheme)[0].spans.map((x) => ({ i, x }))));
  const a = upTo(words.length), z = Math.min(words.length - 1, a + upTo(30)), first = words[a].i, last = words[z].i;
  const shown = first === last ? blocks[first].text.slice(words[a].x[0], words[z].x[1]) : [blocks[first].text.slice(words[a].x[0]), ...blocks.slice(first + 1, last).map((b) => b.text ?? `[s. ${b.page}]`), blocks[last].text.slice(0, words[z].x[1])].join(' ');
  const got = await m.carrierFor({ first, last, text: shown.replace(/\{\{[^}]*\}\}/g, ' ').replace(/\[s\. \d+\]/g, ' '), before: words.slice(0, a).filter((w) => w.i === first).length }, { work: 'w1', key: 'k0', blocks, words: null, scheme, edition: {} }, g);
  assert.ok(got, JSON.stringify({ scheme, shown, blocks }));
  assert.deepEqual(m.formsOf(got.text), words.slice(a, z + 1).map((w) => blocks[w.i].text.slice(...w.x).toLowerCase()), 'exactly the marked words, though the same words stand elsewhere too');
  const back = await m.wordsOf(got.carrier, g);
  assert.equal(back.text, got.text); assert.equal('text' in got.carrier, false); made7[got.carrier.locator === '' ? 'part' : 'place'] += 1;
  /* and a smaller one out of it */
  const n = m.formsOf(got.text).length, r = [1 + upTo(n), n], cut = m.takeWords([{ raw: got.text, spans: (await import(pathToFileURL(join(workspace, 'entry.mjs')).href)).wordSpans(got.text), marked: false, before: '\n\n' }], r);
  const smaller = await m.wordsOf(m.narrowed(got.carrier, r, cut.text), g);
  assert.ok(smaller.state === 'same', JSON.stringify({ smaller, cut, text: got.text })); assert.deepEqual(m.formsOf(smaller.text), m.formsOf(got.text).slice(r[0] - 1));
}
assert.ok(made7.part > 100 && made7.place > 500, JSON.stringify(made7));
assert.deepEqual([m.writtenOver('Droga jest długa.', 'Droga jest  długa.'), m.writtenOver('Droga jest długa.', 'Droga – jest długa'), m.writtenOver('Droga jest bardzo długa.', 'Droga jest […] długa.'), m.writtenOver('Droga jest długa.', 'Droga była długa.')], ['same', 'signs', 'left-out', 'other']);
const narrowLit = await m.wordsOf({ in: 'liturgy', entry: 'l1', words: [3, 9], ...m.markOf('siostro wodo, cicha i jasna. * Ty niesiesz') }, ground());
assert.equal(narrowLit.state, 'same', JSON.stringify(narrowLit)); assert.equal(narrowLit.divisions[0].units.length, 2); assert.equal(narrowLit.divisions[0].units[0].at, 0);
ok(`a small text from marked words, 2500 at random, each read back: ${JSON.stringify(made7)}`);

/* -- 8 ---------------------------------------------------------------------------------------------------------------------------- */
const sentenceA = 'Niecierpliwe jest wiosło nasze, dopóki nie dobije w cichym domu.';
const many = [
  { id: 'w-a', kind: 'wording', data: { text: sentenceA } }, { id: 'q-same', kind: 'quote', data: { text: '„niecierpliwe jest wiosło nasze\ndopóki nie dobije w cichym domu”' } },
  { id: 'q-note', kind: 'quote', data: { text: 'Niecierpliwe jest wiosło nasze, dopóki nie dobije w cichym domu7.' } }, { id: 'q-one', kind: 'quote', data: { text: 'Niecierpliwe jest wiosło moje, dopóki nie dobije w cichym domu.' } },
  { id: 'l-long', kind: 'lit_text', data: { text: `${Array.from({ length: 30 }, sentence).join(' ')} Bo wiosła nasze są niecierpliwe, dopóki nie dobiją w domu cichym. ${Array.from({ length: 30 }, sentence).join(' ')}` } },
  { id: 't-own', kind: 'text', data: { body: `# Słowo\n\n${sentence()}\n\nJak pisze: niecierpliwe jest **wiosło** człowieka, póki nie dobije w cichym domu.` } }, { id: 'log', kind: 'importlog', data: { text: sentenceA } }, { id: 'q-else', kind: 'quote', data: { text: 'Rzeko cicha, rzeko jasna, nieś nas do domu.' } }];
const index = await m.equalIndex(many), eq = m.findEqual(index, sentenceA, new Set(['w-a']));
assert.deepEqual([eq.same, eq.nearly, eq.close.map((x) => x.entry), eq.like.map((x) => x.entry)].map((l) => l.map((e) => e.id)), [['q-same'], ['q-note'], ['q-one'], ['l-long', 't-own'].sort()].map((x) => x), JSON.stringify(eq.like.map((x) => [x.entry.id, x.like])));
assert.equal(m.looseForm('inquiétum'), 'inquietum'); assert.equal(m.looseForm('Porcie7'), 'porcie'); assert.equal(m.looseForm('H2O'), 'h2o');
const range8 = m.passageLike(m.ownPieces(many[5].data, 'body'), sentenceA), passage8 = m.takeWords(m.ownPieces(many[5].data, 'body'), range8).text;
assert.equal(passage8, 'niecierpliwe jest wiosło człowieka, póki nie dobije w cichym domu.');
assert.equal(m.passageLike(m.ownPieces({ body: 'Zupełnie inne zdanie o niebie i ziemi.' }, 'body'), sentenceA), null);
const few = [{ id: 'short', kind: 'lit_text', data: { text: 'Pan mię prowadzi, na miejscu pastwiska tam mię posadził, nad wodą posilenia wychował mię.' } }, ...Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, kind: 'lit_text', data: { text: sentence() } }))], longer = 'Pan mię rządzi, a niczego mi nie dostanie; na miejscu paszej tam mię posadził. Nad wodą posilenia wychował mię, duszę moję nawrócił. Prowadził mię szcieżkami sprawiedliwości dla imienia swego.';
assert.deepEqual(m.findEqual(await m.equalIndex(few), longer).like.map((x) => x.entry.id), ['short'], 'also when the other one is the shorter');
ok('the same words, nearly the same, one word different, the same sentence in other words with its passage; an import log is no place');

/* -- 9 ---------------------------------------------------------------------------------------------------------------------------- */
const W = Object.fromEntries(['conf', 'book', 'cat'].map((k) => [k, { id: k, kind: 'work', data: { title: k, scheme: 'numbered' } }]));
const e9 = [...Object.values(W), { id: 'tw', kind: 'textwork', data: { title: 'Wiosło' } }, { id: 'la', kind: 'wording', data: { of: ['tw'], lang: 'la', text: 'Inquietum est cor nostrum.' } },
  { id: 'pl', kind: 'wording', data: { of: ['tw'], text: 'Niecierpliwe jest wiosło nasze.', translates: 'la', own: 'yes', places: [{ id: 'p1', work: 'book', locator: 'nr 3', role: 'quoted' }, { id: 'p2', work: 'conf', locator: 'nr 1', role: 'original', after: 'p1' }] } },
  { id: 'q9', kind: 'quote', data: { text: 'Niecierpliwe jest wiosło nasze', work: 'cat', locator: 'nr 30' } }, { id: 'other', kind: 'wording', data: { of: ['tw'], text: 'Wiosło nasze nie zna spokoju.' } }];
const map9 = new Map(e9.map((e) => [e.id, e])), look9 = { get: (x) => map9.get(x), byKey: () => undefined };
const world9 = { look: look9, pointing: (x) => e9.filter((e) => JSON.stringify(e.data).includes(`"${x}"`)), equal: await m.equalIndex(e9) };
const page9 = m.textPage(m.asWording(map9.get('pl'), look9), world9);
assert.deepEqual(page9.places.map((p) => [p.work, p.role, p.via?.work, p.differs]), [['conf', 'original', undefined, undefined], ['book', 'quoted', undefined, undefined], ['cat', 'printed', undefined, undefined]]);
assert.equal(page9.original.id, 'la'); assert.deepEqual(page9.same.map((v) => v.id), ['q9']); assert.deepEqual(page9.others.map((v) => v.id), ['other']);
assert.deepEqual(m.textPage(m.asWording(map9.get('la'), look9), world9).translations.map((v) => v.id), ['pl']);
const after9 = m.joinPlaces([m.asWording({ id: 'x', kind: 'wording', data: { text: 'a', places: [{ id: 'p1', work: 'book', locator: 'nr 3', role: 'printed' }, { id: 'p2', work: 'conf', locator: '', role: 'quoted', after: 'p1' }] } })]);
assert.equal(after9.find((p) => p.work === 'conf').via.work, 'book', 'quoted after, as long as the original is not here');
{
  const novel = { id: 'novel', kind: 'work', data: { title: 'Prom', scheme: 'outline' } }, lookN = { get: (x) => (x === 'novel' ? novel : undefined), byKey: () => undefined };
  const at = (id, locator) => m.asWording({ id, kind: 'wording', data: { text: 'a', places: [{ id: 'p', work: 'novel', locator, role: 'printed' }] } });
  assert.deepEqual([m.joinPlaces([at('x', 'ks. 1, rozdz. 1'), at('y', 'ks. I, rozdz. 1')], lookN).length, m.joinPlaces([at('x', 'ks. 1, rozdz. 1'), at('y', 'ks. 2, rozdz. 1')], lookN).length], [1, 2], 'one place, written twice, stands once');
  const there = at('x', 'ks. 1, rozdz. 7, ak. 12-14').places, here = (target, place) => m.belongsHere({ target, place }, ['mine'], there, lookN);
  assert.deepEqual([here('MINE', ''), here('novel', 'ks. I, rozdz. 7, ak. 13'), here('novel', 'ks. I, rozdz. 8'), here('novel', '')], [true, true, false, false], 'a tower that rests on the same place of the book');
}
assert.equal(m.placesMeet('nr 3-5', 'nr 4', W.book), true); assert.equal(m.placesMeet('nr 3', 'nr 4', W.book), false);
assert.equal(m.mayTranslate(m.asWording(quote), []).yes, false, 'nobody has said that it is free');
const answers = { keep: 0, take: 0, print: 0, lost: 0 };
for (let round = 0; round < 600; round += 1) {
  const parts = book(), text = m.takeWords(m.piecesAt([{ blocks: parts[0].blocks, words: null, scheme: 'bible', edition: {} }], 'J 1,3-5'), [3, 14])?.text;
  if (text === undefined) continue;
  const from = { in: 'source', work: 'w1', locator: 'J 1,3-5', words: [3, 14], ...m.markOf(text) }, was = structuredClone(parts[0].blocks);
  const b = 2 + upTo(3), w = parts[0].blocks[b].text.split(/ (?![^{}]*\}\})/); w.splice(upTo(w.length), upTo(2), 'poprawione', ...(rnd() < 0.3 ? ['słowo'] : [])); parts[0].blocks[b] = { ...parts[0].blocks[b], text: w.join(' ') };
  const g = onBook(parts); if ((await m.wordsOf(from, g)).state === 'same') continue;
  const history = async function* () { yield { id: 'part0', kind: 'sourcepart', data: { work: 'w1', blocks: parts[0].blocks } }; if (round % 5 !== 0) yield { id: 'part0', kind: 'sourcepart', data: { work: 'w1', blocks: was } }; };
  const old = await m.earlierWords(from, g, history);
  assert.equal(old, round % 5 === 0 ? null : text);
  const now = await m.wordsNow(from, old, g);
  assert.notEqual(now, null); assert.equal((await m.wordsOf(now.carrier, g)).text, now.text);
  const taken = m.answered({ from }, from, 'take', old, now); assert.equal((await m.wordsOf(taken.from, g)).state, 'same'); answers.take += 1;
  if (old === null) { assert.equal(m.answered({ from }, from, 'keep', old, now), null); answers.lost += 1; continue; }
  assert.ok(m.formsOf(now.text).filter((x) => m.formsOf(old).includes(x)).length >= 6, `${old} | ${now.text}`);
  for (const how of ['keep', 'print']) {
    const data = m.answered({ title: 'x', from }, from, how, old, now), v = m.asWording({ id: 'v', kind: 'wording', data });
    assert.equal(v.text, old); assert.equal(data.from, undefined); assert.equal(v.places[0].rev, now.carrier.rev); assert.equal(v.places[0].asPrinted === true, how === 'print'); answers[how] += 1;
  }
}
ok(`the page: places of all entries with these words, original, translation, other versions; corrected words, three answers: ${JSON.stringify(answers)}`);

const marked9 = { id: 'dv', kind: 'delivery', data: { transcript: '[0:00] Pierwsze zdanie o rzece.\n\n[0:40] Drugie zdanie o domu.\n\n[1:20] Trzecie zdanie o drodze.' } };
assert.deepEqual(m.ownPieces(marked9.data, 'transcript').map((p) => [p.raw, p.unit?.sec]), [['Pierwsze zdanie o rzece.', [0, 40]], ['Drugie zdanie o domu.', [40, 80]], ['Trzecie zdanie o drodze.', [80, 80]]]);
assert.equal((await m.wordsOf({ in: 'text', entry: 'dv', field: 'transcript', from: 41, to: 60, ...m.markOf('Drugie zdanie o domu.') }, ground({ entries: { dv: marked9 } }))).text, 'Drugie zdanie o domu.', 'no cues: the time marks at the paragraphs');

const verses = m.proposeVerses('Pan jest przewoźnikiem moim, brzegu mi nie braknie. Na szerokich łodziach mnie sadza. Prowadzi mnie pod most, gdzie mogę odetchnąć.', { text: 'Pan jest moim przewoźnikiem, nie brak mi brzegu. Na szerokich tratwach mnie sadza. Prowadzi mnie pod most, abym mógł odetchnąć.',
  units: [[0, 48, 1], [49, 82, 2], [83, 127, 3]].map(([at, to, verse]) => ({ at, to, verse, id: `v${verse}` })) });
assert.deepEqual(verses.units.map((u) => u.verse), [1, 2, 3]); assert.equal(m.proposeVerses('Zupełnie co innego stoi tutaj.', { text: 'Stary prom płynie cicho. Woda go niesie do domu.', units: [{ at: 0, to: 24, verse: 1 }, { at: 25, to: 48, verse: 2 }] }), null);
assert.ok(m.divisionLines(T, m.revOf(T), { id: 'a', on: m.revOf(T), units: psalm.divisions[0].units.map((u, i) => ({ ...u, verse: i + 1 })) }, { counted: true }).every((l) => l.verse === undefined), 'the strophes of a breviary are never shown as verses');
ok('the verses of the Bible proposed by comparing; the counter of a breviary is not shown');

let beside = 0;
for (let round = 0; round < 1500; round += 1) {
  /* the words of a version carry no page marks */
  const said = Array.from({ length: 3 + upTo(8) }, () => sentence().replace(/\{\{[^}]*\}\}/g, '')), other = said.flatMap((x) => (rnd() < 0.1 ? [] : [rnd() < 0.3 ? x.split(' ').map((w) => (rnd() < 0.15 ? 'inaczej' : w)).join(' ') : x]));
  if (other.length === 0) continue;
  /* the same novel in 19 and in 20 chapters: the breaks fall elsewhere */
  const put = (list) => list.map((x, i) => x + (i === list.length - 1 ? '' : rnd() < 0.4 ? '\n\n' : ' ')).join(''), a = put(said), c = put(other), got = m.compareTexts({ text: a }, { text: c });
  if (got.how !== 'words') continue;
  const flat = (side, only) => m.formsOf(got.rows.map((r) => r[side].filter((x) => !only || !x.differs).map((x) => x.text).join(' ')).join(' '));
  assert.deepEqual(flat('a'), m.formsOf(a)); assert.deepEqual(flat('b'), m.formsOf(c), 'every word of both is there, once and in order');
  assert.deepEqual(flat('a', true), flat('b', true), 'what is not marked is the same on both sides'); beside += 1;
}
assert.ok(beside > 1200);
const sides = m.compareTexts({ text: 'Pan pasie mnie. Prowadzi nad wodę.', units: [{ at: 0, to: 15, verse: 1, end: 'verse' }, { at: 16, to: 34, verse: 2, end: 'verse' }] }, { text: 'Dominus regit me. Super aquam educavit.', units: [{ at: 0, to: 17, verse: 1, end: 'verse' }, { at: 18, to: 39, verse: 2, end: 'verse' }] });
assert.deepEqual([sides.how, sides.rows.map((r) => r.label)], ['verses', ['1', '2']]);
const trip = (h) => m.readAddress(h.split('/').slice(4).map(decodeURIComponent), (x) => x === 'w1');
for (const c of [{ in: 'source', work: 'w1', locator: 'J 1,3-5', words: [3, 9] }, { in: 'source', work: 'w1', locator: '', part: 'k2', words: [1, 4] }, { in: 'text', entry: 't1', field: 'body', words: [2, 5] }, { in: 'text', entry: 's1', field: 'lyrics' }]) {
  const at = trip(m.carrierPath(c)), want = c.in === 'source' ? { work: 'w1', locator: c.locator, words: c.words, ...(c.part === undefined ? {} : { part: c.part }) } : { entry: c.entry, ...(c.field === 'lyrics' ? { lyrics: true } : {}), ...(c.words === undefined ? {} : { words: c.words }) };
  assert.deepEqual(at, want);
}
for (let round = 0; round < 1500; round += 1) {
  const e = pick(['q1', 'l1', 't1', 'd1', 's1']), whole = await m.openAddress({ entry: e, ...(e === 's1' ? { lyrics: true } : {}) }, ground()), n = m.formsOf(whole.version.text), a = 1 + upTo(n.length), z = a + upTo(n.length - a + 1);
  const part = await m.openAddress({ entry: e, words: [a, z], ...(e === 's1' ? { lyrics: true } : {}) }, ground());
  assert.deepEqual(m.formsOf(part.version.text), n.slice(a - 1, z), `${e} ${a}-${z}`); assert.equal((await m.wordsOf(part.version.carrier, ground())).state, 'same'); assert.equal(part.kept, false);
}
ok(`side by side by words, ${beside} pairs with other breaks: no word lost, only different ones marked; every address leads back; 1500 parts of every kind of thing`);

/* -- 10 --------------------------------------------------------------------------------------------------------------------------- */
const big = [...Array.from({ length: 7000 }, (_, i) => ({ id: `b${i}`, kind: 'lit_text', data: { text: Array.from({ length: 12 }, () => sentence() + ' ' + 'x'.repeat(4) + Math.floor(rnd() * 5000).toString(36)).join(' ') } })), ...Array.from({ length: 1000 }, (_, i) => ({ id: `t${i}`, kind: 'text', data: { body: Array.from({ length: 150 }, sentence).join(' ') } }))];
let slices = 0; const t0 = performance.now(), bigIndex = await m.equalIndex(big, async () => { slices += 1; }), t1 = performance.now();
const ask = big[4321].data.text; let hits = 0; for (let i = 0; i < 100; i += 1) hits += m.findEqual(bigIndex, i % 2 === 0 ? ask : sentenceA).same.length;
const t2 = performance.now(), again10 = performance.now(); await m.equalIndex(big, async () => {}); const t3 = performance.now();
assert.equal(hits, 50); assert.ok((t2 - t1) / 100 < 60, `one search ${(t2 - t1) / 100} ms`);
ok(`speed, 7,000 texts of Liturgia and 1,000 long own texts: read once ${Math.round(t1 - t0)} ms in ${slices} slices, again ${Math.round(t3 - again10)} ms, one search ${((t2 - t1) / 100).toFixed(1)} ms`);
} finally { await rm(workspace, { recursive: true, force: true }); }
console.log(`\n${passed} checks passed.`);
