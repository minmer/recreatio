/**
 * PLACES READ RIGHT (`library/bible.ts`, `library/locations.ts`), 2026-12-31, without a browser:
 *   1. the nine test places of the order: read, and written back the way they were typed;
 *   2. books with one chapter: a single number is a verse; at a block of a text "Jud 1" may still head the chapter;
 *   3. the letters of verses are kept beside the place, never lost, and never disturb finding and comparing;
 *   4. plays and poems have places of their own; a percentage and the position of a device are no page and no paragraph;
 *   5. ordinary places of the other books are read and written as they always were (4,000 made-up ones).
 *
 *   node scripts/app-places-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-places-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * as bible from '${app}library/bible';
export * as loc from '${app}library/locations';
export * as src from '${app}library/sourceText';
export * as hits from '${app}library/refIndex';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
try {
  const { bible, loc, src } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  let passed = 0;
  const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
  const P = (t, s = 'bible', o) => loc.parsePlace(t, s, o);
  const F = (t, s = 'bible', o) => loc.formatPlace(P(t, s, o), t);
  const at = (t, s, o) => P(t, s, o).spans.map((x) => [x.from.filter((n) => n !== null).join('.'), x.to.filter((n) => n !== null).join('.')].filter((v, i, all) => i === 0 || v !== all[0]).join('–')).join(' ');
  const meet = (a, b, s = 'bible') => P(a, s).spans.some((x) => P(b, s).spans.some((y) => loc.overlap(x, y)));

  /* 1 — [typed, read as (book.chapter.verse), written back] */
  const NINE = [
    ['Łk 10,30–37', '49.10.30–49.10.37', 'Łk 10,30-37'], ['Łk 1,26–2,5', '49.1.26–49.2.5', 'Łk 1,26–2,5'], ['Mt 5,3-12; 6,1', '47.5.3–47.5.12 47.6.1', 'Mt 5,3-12; Mt 6,1'],
    ['Rdz 1,1–2,4a', '1.1.1–1.2.4', 'Rdz 1,1–2,4a'], ['Ps 23', '23.23', 'Ps 23'], ['Ps 51(50),3', '23.51.3', 'Ps 51(50),3'], ['1 Kor 13', '53.13', '1 Kor 13'], ['2 J 4', '70.1.4', '2 J 4'], ['Ps 22,2a', '23.22.2', 'Ps 22,2a']
  ];
  const order = Object.fromEntries(['Rdz', 'Mt', 'Łk', 'Ps', '1 Kor', '2 J'].map((b) => [b, bible.bookOf(b).order]));
  for (const [typed, read, back] of NINE) {
    const name = /^(\d? ?\p{L}+)/u.exec(typed)[1];
    assert.equal(at(typed), read.replace(/(^|[ –])(\d+)\./g, (_m, a) => `${a}${order[name]}.`), typed);
    assert.equal(F(typed), back, typed); assert.equal(P(typed).rest, '', typed);
    assert.equal(at(F(typed)), at(typed), `${typed}: written back it is the same place`);
  }
  ok(`the ${NINE.length} test places: read, written back as typed, read again the same`);

  /* 2 */
  const one = bible.bibleBooks().filter((b) => bible.hasOneChapter(b.id)).map((b) => b.pl);
  assert.deepEqual(one, ['Ab', 'Flm', '2 J', '3 J', 'Jud']);
  for (const b of one) {
    const o = bible.bookOf(b).order;
    assert.deepEqual([at(`${b} 3`), at(`${b} 3-5`), at(`${b} 3.7`), at(`${b} 1,3`), at(`${b} 1:3`), at(b)], [`${o}.1.3`, `${o}.1.3–${o}.1.5`, `${o}.1.3 ${o}.1.7`, `${o}.1.3`, `${o}.1.3`, `${o}`], b);
    assert.deepEqual([F(`${b} 3`), F(`${b} 1,3`), F(`${b} 3nn`)], [`${b} 3`, `${b} 1,3`, `${b} 3nn`], `${b}: written as typed`);
    assert.ok(meet(`${b} 3`, `${b} 1,3`) && !meet(`${b} 3`, `${b} 1,4`) && meet(`${b} 3`, b), `${b}: found under both ways of writing`);
  }
  assert.deepEqual([at('Philemon 10,12'), at('J 4'), at('1 J 4'), P('Jud 8,3').spans.length], [`${bible.bookOf('Flm').order}.1.10 ${bible.bookOf('Flm').order}.1.12`, `${bible.bookOf('J').order}.4`, `${bible.bookOf('1 J').order}.4`, 0]);
  const letter = [{ type: 'heading', loc: 'Jud 1', text: 'List' }, { type: 'paragraph', loc: 'Jud 1,1', text: 'a' }, { type: 'paragraph', loc: 'Jud 1,2', text: 'b' }, { type: 'paragraph', loc: 'Jud 1,3', text: 'c' }];
  const short = letter.slice(1).map((b, i) => ({ ...b, loc: `Jud ${i + 1}` }));
  assert.deepEqual([src.findBlocks(letter, P('Jud 3'), 'bible'), src.findBlocks(short, P('Jud 1,3'), 'bible'), src.findBlocks(short, P('Jud 1'), 'bible')], [[3], [2], [0]]);
  const manifest = { work: 'w', scheme: 'bible', edition: {}, parts: [{ id: 'p', key: 'jud', label: 'Jud', order: 1, first: 'Jud 1', last: 'Jud 1', blocks: 4, words: 4 }] };
  assert.equal(src.placeInManifest(manifest, 'Jud 3').status, 'found', 'a part that says only "Jud 1" still holds verse 3');
  ok('books with one chapter: verse and chapter told apart, both ways of writing meet, stored headings go on working');

  /* 3 */
  const letters = [['Est 4,17a-17z', 'Est 4,17a-17z'], ['Est 4,17a-z', 'Est 4,17a-17z'], ['Est 4,17k', 'Est 4,17k'], ['Rdz 2,4b-7', 'Rdz 2,4b-7'], ['Iz 9,1-3.5-6a', 'Iz 9,1-3; Iz 9,5-6a'], ['Ps 118,1-2.16ab', 'Ps 118,1-2; Ps 118,16ab'], ['Est 4,17l-17n', 'Est 4,17l-17n'], ['Luke 2:4b', 'Łk 2,4b']];
  for (const [typed, back] of letters) { assert.equal(F(typed), back, typed); assert.equal(P(typed).rest, '', typed); assert.ok(loc.partOfVerse(P(typed)), typed); }
  assert.deepEqual([at('Est 4,17a-17z'), P('Est 4,17a-17z').spans[0].from.length, loc.partOfVerse(P('Ps 22,2'))], [`${bible.bookOf('Est').order}.4.17`, 3, false], 'the path holds whole verses; the letter stands beside it');
  assert.ok(meet('Ps 22,2a', 'Ps 22,2b') && meet('Est 4,17a-17z', 'Est 4,17k') && !meet('Rdz 1,1–2,4a', 'Rdz 2,5'));
  assert.equal(loc.placeSortKey(P('Ps 22,2a')), loc.placeSortKey(P('Ps 22,2')));
  assert.deepEqual([F('Mk 16,9nn'), F('Mk 16,9n'), F('Mk 16,9f'), F('Dz 1,8n.14')], ['Mk 16,9nn', 'Mk 16,9-10', 'Mk 16,9-10', 'Dz 1,8-9; Dz 1,14'], '"n" and "nn" after a whole verse still mean the next ones');
  assert.deepEqual([F('Ps 50(51),3', 'bible', { psalms: 'greek' }), F('Ps 50,3', 'bible', { psalms: 'greek' }), F('Ps 51(50)'), F('Ps 9(9A)')], ['Ps 51(50),3', 'Ps 51,3', 'Ps 51(50)', 'Ps 9(9A)']);
  assert.deepEqual(['Ps 22,2a', 'Ps 51(50),3', 'Rdz 1,1–2,4a', '2 J 4'].map((t) => loc.formatPlace(P(t), t, true)), ['Ps 22,2', 'Ps 51,3', 'Rdz 1,1–2,4', '2 J 4'], 'the plain form for whatever compares written places');
  const verse = [{ type: 'paragraph', loc: 'Est 4,17a', text: 'x' }, { type: 'paragraph', loc: 'Est 4,17b', text: 'y' }];
  assert.deepEqual([src.selectionLocator(verse, 1, 1, 'bible'), src.selectionLocator(verse, 0, 1, 'bible'), src.findBlocks(verse, P('Est 4,17k'), 'bible')], ['Est 4,17b', 'Est 4,17a-17b', [0, 1]]);
  const greek = [{ type: 'paragraph', loc: 'Ps 22,1', text: 'x' }, { type: 'paragraph', loc: 'Ps 22,2', text: 'y' }], own = src.selectionLocator(greek, 0, 1, 'bible', { psalms: 'greek' });
  assert.deepEqual([own, F(own, 'bible', { psalms: 'greek' }), src.findBlocks(greek, P(own, 'bible', { psalms: 'greek' }), 'bible', { psalms: 'greek' })], ['Ps 22,1-2', 'Ps 23,1-2', [0, 1]], 'marked words of a Bible with the Greek counting: its own number, so that the place leads back to them');
  ok('letters of verses and the second psalm number: kept, shown, not in the way of finding');

  /* 4 */
  const outline = (t, s = 'outline') => { const p = P(t, s); return [p.spans.length === 0 ? '' : loc.formatPlace({ ...p, rest: '', pages: [] }), p.pages.map((x) => x.from).join(), p.rest]; };
  for (const s of ['outline', 'pages']) {
    assert.deepEqual([outline('akt II, sc. 1', s), outline('Akt 2, scena 1, w. 12–20', s), outline('Act 2, Scene 1, line 12', s), outline('ks. I, w. 12', s), outline('zwr. 3, w. 2', s)],
      [['akt 2, sc. 1', '', ''], ['akt 2, sc. 1, w. 12–20', '', ''], ['akt 2, sc. 1, w. 12', '', ''], ['ks. 1, w. 12', '', ''], ['zwr. 3, w. 2', '', '']], s);
    assert.ok(meet('akt II', 'akt 2, sc. 1', s) && !meet('akt II, sc. 1', 'akt II, sc. 2', s) && meet('ks. I, w. 10–20', 'ks. I, w. 12', s) && !meet('ks. I, w. 12', 'ks. II, w. 12', s));
    assert.deepEqual(['45%', 'ok. 45 %', 'loc. 1234', 'loc. 1234–1240', 'Kindle 1234'].map((t) => outline(t, s)), [['', '', '45%'], ['', '', 'ok. 45 %'], ['', '', 'loc. 1234'], ['', '', 'loc. 1234–1240'], ['', '', 'Kindle 1234']]);
  }
  for (const s of ['numbered', 'sections', 'decimal', 'aquinas', 'bible']) for (const t of ['akt II, sc. 1', 'w. 12', '45%', 'loc. 1234', 'zwr. 3']) assert.deepEqual([P(t, s).spans, P(t, s).pages, F(t, s)], [[], [], t], `${s}: ${t}`);
  assert.deepEqual([F('s. 45, w. 12', 'pages'), outline('s. 45, w. 12', 'pages'), F('rozdz. 3, 45%', 'pages'), outline('rozdz. 3, 45%', 'pages'), F('s. 45, 12%', 'pages')], ['s. 45, w. 12', ['', '45', 'w. 12'], 'rozdz. 3, 45%', ['rozdz. 3', '', '45%'], 's. 45, 12%']);
  assert.deepEqual([outline('w XIX wieku', 'pages')[0], P('rozdz. 3', 'outline').spans[0].from.length, P('nr 24', 'numbered').spans.length, P('§ 43', 'sections').spans.length, P('Dz.U. poz. 1234', 'numbered').spans.length], ['', 6, 1, 1, 1]);
  const play = [{ type: 'heading', loc: 'akt I, sc. 1', text: 'x' }, { type: 'paragraph', text: 'a' }, { type: 'heading', loc: 'akt I, sc. 2', text: 'y' }, { type: 'paragraph', text: 'b' }];
  assert.deepEqual(src.findBlocks(play, P('akt 1, sc. 2', 'outline'), 'outline'), [2, 3], 'a scene is found in a text');
  ok('plays and poems: act, scene, stanza, line; percent, position and a line on a page are no page and no paragraph');

  /* 5 */
  let s = 7; const rnd = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return 1 + (s % n); };
  const books = bible.bibleBooks().filter((b) => !bible.hasOneChapter(b.id));
  for (let i = 0; i < 4000; i += 1) {
    const b = books[rnd(books.length) - 1], c = rnd(28), v = rnd(30), w = v + rnd(9), d = c + rnd(3), kind = i % 6;
    const [text, spans, back] = kind === 0 ? [`${b.pl} ${c}`, [[c, null, c, null]], null] : kind === 1 ? [`${b.pl} ${c},${v}`, [[c, v, c, v]], null] : kind === 2 ? [`${b.pl} ${c},${v}-${w}`, [[c, v, c, w]], null]
      : kind === 3 ? [`${b.pl} ${c},${v}–${d},${w}`, [[c, v, d, w]], null] : kind === 4 ? [`${b.en} ${c}:${v},${w}`, [[c, v, c, v], [c, w, c, w]], `${b.pl} ${c},${v}; ${b.pl} ${c},${w}`] : [`${b.la} ${c},${v}nn`, [[c, v, c, null]], `${b.pl} ${c},${v}nn`];
    assert.deepEqual(bible.parseBible(text).map((x) => [x.from.c, x.from.v, x.to.c, x.to.v]), spans, text);
    assert.equal(bible.formatBible(bible.parseBible(text)), back ?? text, text);
    assert.ok(bible.parseBible(text).every((x) => x.marks === undefined), text);
  }
  ok('4,000 made-up places of the other books are read and written as before');
  console.log(`\nplaces: ${passed} groups passed`);
} finally { await rm(workspace, { recursive: true, force: true }); }
