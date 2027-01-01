/**
 * ARRANGEMENTS (`src/app/library/forms/`), without a browser and without a service, over invented texts:
 *   1. a place means exact words: after a correction it never shows other ones as if they were meant; the answers; the old words found again;
 *   2. an existing songbook read as an arrangement: the same songs, stanzas and words as its own page, and nothing of it changed;
 *   3. by date: its own day, every day, the day before and after; a day that is none;
 *   4. moving and numbering write only the order and the number;
 *   5. as JSON: the example of the guide, out and in again; no words in it; an import that names no wording is said to be open; the general format
 *      does not speak of these fields;
 *   6. whoever may not open a text sees nothing of it in the arrangement;
 *   7. where a text stands: only places that mean some of the same words.
 *
 *   node scripts/app-forms-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(join(tmpdir(), 'app-forms-')), app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const eq = (a, b, label) => { assert.deepEqual(JSON.parse(JSON.stringify(a)), b, label); ok(label); };
try {
  await writeFile(join(out, 'entry.ts'), [
    ...['kind', 'arrangement', 'answers', 'guide', 'draw', 'said'].map((f) => `export * from '${app}library/forms/${f}';`),
    `export * as B from '${app}scriptorium/songbook/songbook';`, `export * as L from '${app}library/liturgy/liturgyJson';`, `export * as D from '${app}library/liturgy/defaults';`, `export * as R from '${app}library/liturgy/resources';`, `export * as S from '${app}library/liturgy/show/steps';`,
    `export * as J from '${app}library/libraryJson';`, `export { SCRIPTORIUM_SPEC } from '${app}scriptorium/scriptoriumJson';`, `export { groundOf, wordsOf } from '${app}library/versions/load';`, `export { markOf } from '${app}library/versions/revision';`, `export { earlierWords, wordsNow } from '${app}library/versions/repair';`,
    `export { asWording } from '${app}library/versions/version';`, `export { fieldRefs, kindOf } from '${app}library/libraryKinds';`].join('\n'));
  await build({ entryPoints: [join(out, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: join(out, 'entry.mjs'), logLevel: 'error', loader: { '.css': 'empty', '.wasm': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, nodePaths: [join(process.cwd(), 'node_modules')],
    banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" } });
  const m = await import(pathToFileURL(join(out, 'entry.mjs')).href), { B, L, D, R, S, J } = m;

  /* -- A small world: a collection of songs, a library, a Scriptorium --------------------------------------------------------------- */
  const LIT = 'lib-lit', BOOKS = 'lib-books', WRITE = 'lib-writing', uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const song = (n, more = {}) => ({ entity_type: 'text_resource', id: `zz.song.${n}`, title: `Harbour song ${n}`, resource_type: 'hymn', work_id: `zz.work.${n}`, edition_id: 'zz.ed', language: 'en', complete: true,
    layout: [{ text: `Lantern ${n} is lit`, label: '1', end: 'line' }, { text: 'by the quiet water', end: 'stanza' }, { text: `Come home, sailor ${n}`, kind: 'response', label: 'Ref.', end: 'stanza' }, { text: `Nets ${n} are drying`, label: '2', end: 'line' }, { text: 'in the morning wind', end: 'stanza' }, { text: `Bells ${n} are ringing`, label: '3', end: 'line' }, { text: 'over the grey roofs', end: 'stanza' }],
    text: `Lantern ${n} is lit\nby the quiet water\n\nCome home, sailor ${n}\n\nNets ${n} are drying\nin the morning wind\n\nBells ${n} are ringing\nover the grey roofs`, ...more });
  const doc = { format: 'recreatio/liturgy', version: 2, entities: [
    { entity_type: 'text_edition', id: 'zz.ed', title: 'Harbour edition', language: 'en', license: 'invented', permitted_usage: ['private'] }, { entity_type: 'text_edition', id: 'zz.ed2', title: 'Island edition', language: 'en', license: 'invented', permitted_usage: ['private'] },
    ...Array.from({ length: 6 }, (_, i) => ({ entity_type: 'canonical_work', id: `zz.work.${i + 1}`, title: `Harbour song ${i + 1}`, work_type: 'hymn' })), ...Array.from({ length: 6 }, (_, i) => song(i + 1)), song(3, { id: 'zz.song.3.island', title: 'Island song 3', edition_id: 'zz.ed2' })] };
  const read = (d) => { const p = L.planLiturgyImport(d, D.effectiveEntities([]), []); assert.deepEqual(p.problems, []); return p.create; };
  let own = read(doc);
  const entriesOf = (list) => list.map((e, i) => ({ id: uuid(100 + i), kind: { text_resource: 'lit_text', text_edition: 'lit_edition', canonical_work: 'lit_work' }[e.entity_type] ?? 'lit_other', key: e.id, libraryId: LIT, data: { ...e } }));
  const rooms = (id) => { if (id !== LIT) return undefined; const entities = D.effectiveEntities(own); return { libraryId: LIT, name: 'Songs of the harbour', entities, index: R.indexOf(entities) }; };
  const kept = new Map(), all = () => [...entriesOf(own), ...kept.values()];
  const look = { all, ofKind: (k) => all().filter((e) => e.kind === k), get: (id) => all().find((e) => e.id === id), own: (id) => kept.get(id), byKey: (k) => all().find((e) => e.key === k), ownByKey: (k) => [...kept.values()].find((e) => e.key === k), title: (e) => String(e.data.title ?? ''), backlinks: () => [], peers: () => [] };
  const put = (libraryId, inputs) => { for (const e of inputs) kept.set(e.id, { ...e, libraryId, version: (kept.get(e.id)?.version ?? 0) + 1 }); };
  const ground = () => m.groundOf(look), rows = (id) => m.rowsOf(look.get(id), look, rooms, (lib, name) => (lib === LIT ? look.byKey(name)?.id : undefined));
  const flat = (text) => text.replace(/\s+/g, ' ').trim(), said = (row) => m.readSaid(row.from, ground());

  /* -- 1 -- */
  const WATER = 'Woda idzie powoli przez dolinę i nikogo nie budzi.', RIVER = uuid(20);
  put(BOOKS, [{ id: RIVER, kind: 'wording', key: 'rzeka-pl', data: { title: 'Woda', lang: 'pl', text: WATER } }]);
  const form = m.newForm('Wieczór', false), F = form.id;
  put(WRITE, [form, m.placeInput(F, 1, { block: 'heading', title: 'Na początek' }), m.placeInput(F, 2, { block: 'rubric', line: 'Wszyscy wstają.' }), m.placeInput(F, 3, { ...m.passageData(m.asWording(look.get(RIVER), look).carrier), number: '1' }),
    m.placeInput(F, 4, m.passageData(m.asWording(look.byKey('zz.song.3'), look).carrier)), m.placeInput(F, 5, { block: 'words', line: 'Cisza.' })]);
  eq(rows(F).map((r) => [r.block, r.number]), [['heading', ''], ['rubric', ''], ['passage', '1'], ['passage', ''], ['words', '']], 'headings, instructions, own words and passages in their order');
  assert.ok(!JSON.stringify([...kept.values()].filter((e) => e.libraryId === WRITE)).match(/Woda idzie|Lantern/)); ok('no word of a text is copied into the arrangement');
  eq([(await said(rows(F)[2])).words.text, m.nameOfPassage(rows(F)[3], ground())], [WATER, 'Harbour song 3'], 'a passage says its words; it is called like its text');
  const before = kept.get(RIVER), BETTER = WATER.replace('powoli', 'cicho');
  put(BOOKS, [{ ...before, data: { ...before.data, text: BETTER } }]);
  const after = await said(rows(F)[2]);
  eq([after.words.state, m.saidAtOnce(rows(F)[2].from, ground()).words.state], ['changed', 'changed'], 'corrected: the place does not show the new words as if they were meant');
  const history = async function* (id) { if (id === RIVER) yield before; }, from = rows(F)[2].from;
  const old = await m.earlierWords(from, ground(), history), now = await m.wordsNow(from, old, ground()), node = kept.get(rows(F)[2].id);
  eq([old, now.text], [WATER, BETTER], 'the words before are found again, the words of now beside them');
  const take = m.answerSaves(node, from, 'take', old, now, look.get(RIVER)), keep = m.answerSaves(node, from, 'keep', old, now, look.get(RIVER));
  eq([take.wording === undefined, take.node.data.from.rev === m.markOf(BETTER).rev, take.node.data.number, take.node.data.order], [true, true, '1', 3], '"take the new words": only the pointer changes');
  eq([keep.wording.data.text, keep.wording.data.title, keep.wording.data.lang, keep.node.data.from.in, keep.node.data.from.entry === keep.wording.id], [WATER, 'Woda', 'pl', 'wording', true], '"keep the old ones": they become a version of their own');
  eq(m.answerSaves(node, from, 'keep', null, now, look.get(RIVER)), null, 'words that are not found cannot be kept');
  put(BOOKS, [keep.wording]); put(WRITE, [keep.node]);
  eq([(await said(rows(F)[2])).words.text, kept.get(RIVER).data.text], [WATER, BETTER], '… the arrangement says what it said, the corrected text stays corrected');

  /* -- 2 -- */
  const made = B.newSongbook('Evening at the pier', [1, 2, 3, 4, 5].map((n) => look.byKey(`zz.song.${n}`).id));
  put(WRITE, made.inputs);
  const items = () => B.itemsOfBook(look.get(made.id), look, rooms), second = items()[1];
  put(WRITE, [B.withTarget(look.get(second.node.id), { locator: B.writeStanzas(['1', '3'], S.stanzaNames(second.resource)) }), B.nodeInput(made.id, 6, { title: 'At night' }),
    B.nodeInput(made.id, 7, { number: '7', materials: [B.hourMaterial({ libraryId: LIT, date: '2027-01-11', hour: 'compline', profile: '-', optional: '-', complementary: false })] }), B.nodeInput(made.id, 8, { number: '8', materials: [B.songMaterial(uuid(999))] })]);
  const frozen = JSON.stringify([...kept.values()]), bookRows = rows(made.id);
  eq(bookRows.map((r) => [r.block, r.number]), [...[1, 2, 3, 4, 5].map((n) => ['passage', String(n)]), ['heading', ''], ['hour', '7'], ['gone', '8']], 'a songbook read as an arrangement: the same places and numbers');
  const show = B.showOf('x', items(), rooms).source.doc.parts, spoken = (part) => { const seen = new Set(); return flat(part.steps.flatMap((s) => { const words = flat(s.lines.map((l) => l.segs.map((x) => x.text).join(' ')).join(' ')); if (seen.has(words)) return []; seen.add(words); return [words]; }).join(' ')); };
  const saidRows = []; for (const r of bookRows.filter((x) => x.block === 'passage')) saidRows.push(flat((await said(r)).words.text));
  eq(saidRows, show.slice(0, 5).map(spoken), 'every song has exactly the words, stanzas and refrain its own page has');
  assert.ok(!saidRows[1].includes('Nets') && saidRows[1].includes('Bells')); ok('the stanza left out in the songbook is left out here');
  const fixedDoc = structuredClone(doc), five = fixedDoc.entities.find((e) => e.id === 'zz.song.5');
  five.text = five.text.replace('quiet', 'silver'); five.layout[1].text = 'by the silver water'; own = read(fixedDoc);
  assert.ok((await said(rows(made.id)[4])).words.text.includes('silver')); ok('a songbook follows its songs, as today');
  eq(JSON.stringify([...kept.values()]) === frozen, true, 'reading it changed nothing of what is stored');
  put(WRITE, [B.withTarget(look.get(items()[2].node.id), { ref: look.byKey('zz.song.3.island').id })]);
  eq([m.nameOfPassage(rows(made.id)[2], ground()), m.nameOfPassage(rows(F)[3], ground())], ['Island song 3', 'Harbour song 3'], 'one song in two books, each with its own version');

  /* -- 3 -- */
  const dated = m.newForm('Droga', true), word = m.passageData(m.asWording(look.get(RIVER), look).carrier);
  put(WRITE, [dated, m.placeInput(dated.id, 1, { block: 'rubric', line: 'Każdego dnia' }), m.placeInput(dated.id, 2, { ...word, day: '2027-01-02' }), m.placeInput(dated.id, 3, { ...word, day: '2027-01-05' }), m.placeInput(dated.id, 4, { block: 'words', line: 'x', day: 'jutro' })]);
  const list = rows(dated.id), days = m.daysOf(list);
  eq([m.isByDate(dated), days, m.rowsOn(list, '2027-01-05').map((r) => list.indexOf(r) + 1), m.rowsOn(list, '2027-01-03').map((r) => list.indexOf(r) + 1)], [true, ['2027-01-02', '2027-01-05'], [1, 3, 4], [1, 4]], 'a day has its own places and those of every day; "tomorrow" is no day');
  eq([m.besideDay(days, '2027-01-03'), m.besideDay(days, '2027-01-02'), m.besideDay([], '2027-01-02')], [{ before: '2027-01-02', after: '2027-01-05' }, { after: '2027-01-05' }, {}], 'the day before and after that have something');

  /* -- 4 -- */
  const moved = B.moved(rows(F).map((r) => r.item), 4, 1, look), had = new Map(moved.map((e) => [e.id, kept.get(e.id).data]));
  assert.ok(moved.length > 0 && moved.every((e) => Object.keys({ ...e.data, ...had.get(e.id) }).every((k) => k === 'order' || JSON.stringify(e.data[k]) === JSON.stringify(had.get(e.id)[k])))); ok('moving writes only the order');
  put(WRITE, moved); eq(rows(F).map((r) => r.block), ['heading', 'words', 'rubric', 'passage', 'passage'], 'the last place moved up to the second');

  /* -- 5 -- */
  const guide = m.formsDescription(), general = J.kindsDoc([m.kindOf('project'), m.kindOf('node')]);
  assert.ok(['"from"', 'formOrder', 'rubric', 'Rules:'].every((w) => guide.includes(w)), guide); ok('the guide tells the format of an arrangement');
  eq(['formOrder', 'Of an arrangement', 'passage\"', '"form"'].filter((w) => general.includes(w)), [], 'nothing of it in the general format'); ok('the general format does not speak of it');
  const base = { ...look, get: (id) => look.get(id) }, plan = J.planLibraryImport(structuredClone(m.FORM_EXAMPLE), base, m.SCRIPTORIUM_SPEC);
  assert.ok(!('error' in plan), JSON.stringify(plan)); eq([plan.warnings, plan.missing ?? []], [[], []], 'the example of the guide comes in without a warning');
  put(WRITE, plan.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })));
  const imported = look.byKey('wieczor-nad-rzeka'), its = rows(imported.id), third = its[2];
  eq([m.isForm(imported), its.map((r) => r.block), third.from.entry === RIVER, third.loose], [true, ['heading', 'rubric', 'passage', 'words'], true, true], '… and reads as an arrangement; which wording it means is still open');
  const settled = await m.readSaid(third.from, ground(), true);
  eq([settled.words.text, settled.from.rev === m.markOf(BETTER).rev], [BETTER, true], '… it shows the words of now, and knows the mark that settles them');
  const exported = J.exportLibrary('x', [imported, ...its.map((r) => kept.get(r.id))], { ...base }, m.SCRIPTORIUM_SPEC);
  assert.ok(!JSON.stringify(exported).includes('Woda idzie')); ok('what goes out has no word of a text');
  const again = J.planLibraryImport(JSON.parse(JSON.stringify(exported)), base, m.SCRIPTORIUM_SPEC);
  assert.ok(!('error' in again), JSON.stringify(again)); for (const d of again.drafts) { const was = kept.get(d.id); assert.ok(was !== undefined, 'the same entry'); assert.deepEqual(JSON.parse(JSON.stringify(d.data)), JSON.parse(JSON.stringify(was.data))); } ok('out and in again: nothing is different');
  const place = kept.get(rows(F)[3].id); assert.ok(JSON.stringify(m.fieldRefs(place)).includes(place.data.from.entry)); ok('what a place points at is known as a reference');

  /* -- 6 -- */
  const shut = new Set([RIVER]), less = { ...look, all: () => all().filter((e) => !shut.has(e.id)), get: (id) => (shut.has(id) ? undefined : look.get(id)) }, theirs = m.rowsOf(imported, less, rooms, () => undefined)[2], g = m.groundOf(less);
  eq([theirs.block, m.nameOfPassage(theirs, g), m.sourceWords(theirs.from, g), ['closed', 'missing'].includes((await m.readSaid(theirs.from, g, true)).words.state)], ['passage', '', '', true], 'whoever may not open a text sees neither its words nor its title nor its book');

  /* -- 7 -- */
  const c = (words, locator = 'nr 1') => ({ in: 'source', work: 'w', locator, ...(words === undefined ? {} : { words }), rev: 'v0' });
  eq([m.overlapping(c([1, 5]), c([5, 9])), m.overlapping(c([1, 5]), c([6, 9])), m.overlapping(c(undefined), c([6, 9])), m.overlapping(c([1, 5]), c([1, 5], 'nr 2')), m.overlapping(c([1, 5]), { in: 'wording', entry: 'w', rev: 'v0' })], [true, false, true, false, false], 'some of the same words, or not');
  console.log(`\n${passed} checks passed`);
} finally { await rm(out, { recursive: true, force: true }); }
