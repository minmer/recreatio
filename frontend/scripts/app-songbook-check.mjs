/**
 * 2026-12-27 — SONGBOOKS (`scriptorium/songbook/songbook.ts`, documentation/LITURGY.md „Songbooks"), over invented songs in another collection: the
 * selection copies no words, changed order, one stanza left out, a corrected word appears; numbers, finding, moving, hours, the booklet, JSON; the words
 * of an older piece become a hymn, and a song finds its music.
 *
 *   node scripts/app-songbook-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = await mkdtemp(join(tmpdir(), 'app-songbook-')), app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const eq = (a, b, label) => { assert.deepEqual(JSON.parse(JSON.stringify(a)), b, label); ok(label); };
try {
  await writeFile(join(out, 'entry.ts'), `
export * as B from '${app}scriptorium/songbook/songbook';
export * as L from '${app}library/liturgy/liturgyJson';
export * as D from '${app}library/liturgy/defaults';
export * as R from '${app}library/liturgy/resources';
export * as S from '${app}library/liturgy/show/steps';
export * as E from '${app}library/liturgy/export';
export * as M from '${app}library/liturgy/songs/songModel';
export * as J from '${app}library/libraryJson';
export * as W from '${app}scriptorium/scriptoriumJson';
`);
  await build({ entryPoints: [join(out, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'entry.js'), logLevel: 'error', loader: { '.css': 'empty', '.wasm': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, nodePaths: [join(process.cwd(), 'node_modules')] });
  const { B, L, D, R, S, E, M, J, W } = await import(pathToFileURL(join(out, 'entry.js')).href);

  /* -- Ten invented songs in a collection of their own; the third in two versions ---------------------- */
  const LIT = 'lib-lit', BOOK = 'lib-books', WRITE = 'lib-writing';
  const song = (n, more = {}) => ({
    entity_type: 'text_resource', id: `zz.song.${n}`, title: `Harbour song ${n}`, resource_type: 'hymn', work_id: `zz.work.${n}`, edition_id: 'zz.ed', language: 'en', complete: true,
    text: `Lantern ${n} is lit\nby the quiet water\n\nCome home, sailor ${n}\n\nNets ${n} are drying\nin the morning wind\n\nBells ${n} are ringing\nover the grey roofs`,
    layout: [{ text: `Lantern ${n} is lit`, label: '1', end: 'line' }, { text: 'by the quiet water', end: 'stanza' }, { text: `Come home, sailor ${n}`, kind: 'response', label: 'Ref.', end: 'stanza' },
      { text: `Nets ${n} are drying`, label: '2', end: 'line' }, { text: 'in the morning wind', end: 'stanza' }, { text: `Bells ${n} are ringing`, label: '3', end: 'line' }, { text: 'over the grey roofs', end: 'stanza' }], ...more });
  const doc = { format: 'recreatio/liturgy', version: 2, entities: [
    { entity_type: 'text_edition', id: 'zz.ed', title: 'Harbour edition', language: 'en', license: 'invented', permitted_usage: ['private', 'print'] },
    { entity_type: 'text_edition', id: 'zz.ed2', title: 'Island edition', language: 'en', license: 'invented', permitted_usage: ['private'] },
    ...Array.from({ length: 10 }, (_, i) => ({ entity_type: 'canonical_work', id: `zz.work.${i + 1}`, title: `Harbour song ${i + 1}`, work_type: 'hymn', numbering_systems: { harbour: 100 + i } })),
    ...Array.from({ length: 10 }, (_, i) => song(i + 1)),
    song(3, { id: 'zz.song.3.island', title: 'Island song 3', edition_id: 'zz.ed2' })
  ] };
  const read = (d) => { const p = L.planLiturgyImport(d, D.effectiveEntities([]), []); assert.deepEqual(p.problems, []); return p.create; };
  const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  let own = read(doc);
  const entriesOf = (list) => list.map((e, i) => ({ id: uuid(100 + i), kind: { text_resource: 'lit_text', text_edition: 'lit_edition', canonical_work: 'lit_work' }[e.entity_type] ?? 'lit_other', key: e.id, libraryId: LIT, data: { ...e } }));
  const rooms = (id) => { if (id !== LIT) return undefined; const entities = D.effectiveEntities(own); return { libraryId: LIT, name: 'Songs of the harbour', entities, index: R.indexOf(entities) }; };
  const writing = new Map();
  const look = () => { const lit = entriesOf(own), all = [...lit, ...writing.values()]; return { all: () => all, ofKind: (k) => all.filter((e) => e.kind === k), get: (id) => all.find((e) => e.id === id), own: (id) => writing.get(id), byKey: (k) => all.find((e) => e.key === k), title: (e) => String(e.data.title ?? ''), backlinks: () => [] }; };
  const save = (inputs) => { for (const e of inputs) writing.set(e.id, { ...e, libraryId: WRITE }); };
  const idOf = (key) => look().byKey(key).id;

  /* -- Made of a collection, put in order, one stanza left out ------------------------------------------ */
  const made = B.newSongbook('Evening at the pier', Array.from({ length: 10 }, (_, i) => idOf(`zz.song.${i + 1}`)));
  save(made.inputs);
  const items = () => B.itemsOfBook(look().get(made.id), look(), rooms), show = () => B.showOf('Evening at the pier', items(), rooms);
  eq(items().map((i) => [i.number, i.resource.id]), Array.from({ length: 10 }, (_, i) => [String(i + 1), `zz.song.${i + 1}`]), 'ten songs of another collection, numbered in their order');
  assert.ok(!JSON.stringify([...writing.values()]).includes('Lantern'), 'no words copied'); ok('the songbook holds no word of a song');
  save(B.moved(items(), 9, 0, look()));
  save(B.moved(items(), 1, 3, look()));
  eq(items().map((i) => i.resource.id.slice(8)), ['10', '2', '3', '1', '4', '5', '6', '7', '8', '9'], 'the last one dragged to the front, the next one two places down');
  eq(items().map((i) => i.number)[0], '10', 'its own number goes with a song');
  save(B.numbered(items(), look()));
  eq(items().map((i) => i.number), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], 'numbered from 1 in the new order');
  const second = items()[1];
  save([B.withTarget(look().get(second.node.id), { locator: B.writeStanzas(['1', '3'], S.stanzaNames(second.resource)) })]);
  const words = (part) => part.steps.map((s) => s.lines.map((l) => l.segs.map((x) => x.text).join(' ')).join(' / '));
  eq(words(show().source.doc.parts[1]), ['Lantern 2 is lit / by the quiet water', 'Come home, sailor 2', 'Bells 2 are ringing / over the grey roofs', 'Come home, sailor 2'], 'the second stanza left out, the refrain after each');
  {
    const d = show().source.doc, seen = [];
    let at = S.START;
    while (at !== null) { if (at.step === 0) seen.push(d.parts[at.part].number); at = S.stepAfter(d, at, 1); }
    eq(seen, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], '„next" goes from the first song to the last');
  }
  const fixed = structuredClone(doc);
  const four = fixed.entities.find((e) => e.id === 'zz.song.5');
  four.text = four.text.replace('quiet', 'silver'); four.layout[1].text = 'by the silver water';
  own = read(fixed);
  assert.ok(words(show().source.doc.parts[5])[0].includes('silver water')); ok('a corrected word of a song appears in the songbook');
  eq(show().source.from, [{ libraryId: LIT, edition: 'zz.ed' }], 'the edition behind it is named (it decides about printing and showing to others)');

  /* -- Another version, a heading, an hour, a text that cannot be read ----------------------------------- */
  const versions = B.versionsOf(items()[2].resource, B.songsIn(rooms(LIT), own));
  eq(versions.map((v) => v.edition).sort(), ['Harbour edition', 'Island edition'], 'two versions are two editions of one work');
  save([B.withTarget(look().get(items()[2].node.id), { ref: idOf('zz.song.3.island') })]);
  eq(B.titleOf(items()[2]), 'Island song 3', 'the other version stands in the book');
  const hour = { libraryId: LIT, date: '2027-01-11', hour: 'compline', profile: '-', optional: '-', complementary: false };
  eq(B.hourOf(B.hourUrl(hour)), hour, 'an hour of a day is its address, there and back');
  eq([B.hourOf('#/workspace/library/x/screen/hour/2027-02-30/lauds'), B.hourOf('#/workspace/library/x/screen/hour/2027-02-03/tea'), B.hourOf('https://example.org')], [null, null, null], 'no such day, no such hour, no such address');
  save([B.nodeInput(made.id, 11, { title: 'At night' }), B.nodeInput(made.id, 12, { number: '11', materials: [B.hourMaterial(hour)] }), B.nodeInput(made.id, 13, { number: '12', materials: [B.songMaterial(uuid(999))] })]);
  eq(items().slice(10).map((i) => i.kind), ['heading', 'hour', 'missing'], 'a heading, an hour, a text that is not there');
  eq([show().missing.map((i) => i.kind).includes('missing'), show().missing.some((i) => i.kind === 'heading')], [true, false], 'what cannot be shown is said; a heading is not missing');
  const flat = (list) => list.map((i) => [i.locator, i.number]);
  assert.ok(flat(items()).length === 13);

  /* -- Stanzas ------------------------------------------------------------------------------------------ */
  const names = ['1', '2', '3', '4', '5'];
  eq([B.readStanzas('1, 3-5', names), B.writeStanzas(['1', '3', '4', '5'], names), B.writeStanzas(names, names), B.writeStanzas(['2', '3'], names), B.readStanzas('9, 4-2', names)], [['1', '3', '4', '5'], '1, 3-5', '', '2, 3', []], 'stanzas read and written; all of them says nothing');

  /* -- Finding ------------------------------------------------------------------------------------------- */
  const find = (q) => B.findSongs(q, items(), B.findableItem).map((h) => [h.of.number, h.line]);
  eq(find('7')[0], ['7', null], 'by its number here');
  eq(find('lantern 9'), [['10', null]], 'by its first line');
  eq(find('NETS 6 drying')[0], ['7', 'Nets 6 are drying'], 'by any line, which is shown');
  eq(find('submarine'), [], 'nothing found');
  eq(B.findSongs('104', B.songsIn(rooms(LIT), own), B.findableSong).map((h) => h.of.resource.id), ['zz.song.5'], 'in a collection by the number of the work');

  /* -- The booklet --------------------------------------------------------------------------------------- */
  const html = E.printBooklet(show().source.doc, 'A5');
  assert.ok(html.includes('size:A5') && /\.stanza\{[^}]*break-inside:avoid/.test(html)); ok('a stanza is never cut by a page');
  eq([(html.match(/class="song"/g) ?? []).length, (html.match(/Come home, sailor 2</g) ?? []).length, html.includes('Nets 2 are')], [show().source.doc.parts.length, 2, false], 'the booklet: every part, the refrain after each stanza, the stanza left out stays out');

  /* -- As JSON, pointing across collections ----------------------------------------------------------------- */
  const spec = W.SCRIPTORIUM_SPEC;
  const json = { format: spec.format, version: spec.version, entries: [
    { kind: 'project', key: 'pier', data: { projectType: 'songbook', title: 'Pier' } },
    { kind: 'node', data: { project: '@pier', order: 1, number: '27', materials: [{ kind: 'source', ref: '@zz.song.4', locator: '1' }] } },
    { kind: 'node', data: { project: '@pier', order: 2, materials: [{ kind: 'source', ref: idOf('zz.song.5') }] } },
    { kind: 'node', data: { project: '@pier', order: 3, materials: [{ kind: 'source', ref: '@zz.song.77' }] } }] };
  const base = { ...look(), own: (id) => writing.get(id), ownByKey: (k) => [...writing.values()].find((e) => e.key === k) };
  const plan = J.planLibraryImport(json, base, spec);
  assert.ok(!('error' in plan), JSON.stringify(plan));
  eq(plan.drafts.filter((d) => d.kind === 'node').slice(0, 2).map((d) => d.data.materials[0].ref), [idOf('zz.song.4'), idOf('zz.song.5')], 'an import points at a song in another collection, by @key and by id');
  assert.ok(JSON.stringify([plan.missing, plan.warnings]).includes('zz.song.77')); ok('a song that is not there is reported');
  save(plan.drafts.slice(0, 2).map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })));
  eq(B.itemsOfBook(look().byKey('pier'), look(), rooms).map((i) => [i.number, i.resource.id, i.locator]), [['27', 'zz.song.4', '1']], '… and it reads as a songbook');

  /* -- The words of an older piece, and the music of a song --------------------------------------------------- */
  const lyrics = 'Kettle on the stove\nsteam upon the pane\n\nRef.: Stay a while, stay\n\n2. Boots beside the door\nmud from every lane\n\nRef.\n\n3. Lamp above the bed\n';
  const s = M.songOf(lyrics);
  eq([s.stanzas, s.refrain, s.layout.map((u) => [u.label ?? null, u.kind ?? null, u.end])], [3, true, [['1', null, 'line'], [null, null, 'stanza'], ['Ref.', 'response', 'stanza'], ['2', null, 'line'], [null, null, 'stanza'], ['3', null, 'stanza']]], 'stanzas, their numbers and the refrain once');
  eq(M.songOf('One line\n\nLa la\n\nTwo line\n\nLa la').layout.filter((u) => u.kind === 'response').length, 1, 'a stanza that returns is the refrain');
  const plain = (x) => x.replace(/\s+/g, ' ').trim();
  assert.equal(plain(s.text), 'Kettle on the stove steam upon the pane Stay a while, stay Boots beside the door mud from every lane Lamp above the bed'); ok('no word is lost');
  const moved = M.wordsDocument({ title: 'Żółta łódka', words: lyrics, language: 'en', edition: { title: 'Kitchen songs', license: 'mine' } }, new Set(['song.zolta-lodka']), 'test');
  const mp = L.planLiturgyImport(moved.doc, D.effectiveEntities(own), own);
  eq([mp.problems, mp.create.map((e) => e.id), mp.create.find((e) => e.entity_type === 'text_edition').permitted_usage], [[], ['edition.kitchen-songs', 'song.zolta-lodka.2', 'song.zolta-lodka.2.text'], ['private']], 'it imports, a taken name gets a number, nobody else may see it live or printed yet');
  const work = (id, workType, data) => ({ id, kind: 'work', libraryId: BOOK, data: { workType, title: workType, ...data } });
  const all = [...entriesOf(own), work('p1', 'piece', { words: idOf('zz.song.3') }), work('s1', 'score', { piece: 'p1' }), work('r1', 'recording', { piece: 'p1' }), work('r2', 'recording', { piece: 'p2' })];
  const music = M.musicOfWords(all, look().byKey('zz.song.3.island'));
  eq([music.words.length, music.pieces.map((e) => e.id), music.scores.map((e) => e.id), music.recordings.map((e) => e.id)], [2, ['p1'], ['s1'], ['r1']], 'from any version of the words: the piece, its sheet music, its recordings');
  eq(M.musicOfPiece(all, all.find((e) => e.id === 'p1')).words.length, 2, 'from the piece: the words in both versions');
  console.log(`\n${passed} checks passed`);
} finally { await rm(out, { recursive: true, force: true }); }
