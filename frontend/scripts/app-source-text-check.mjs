/**
 * 2026-12-08 — QUELLENTEXTE IM GANZEN EINLESEN, nachgemessen (recreatio/source-text v1).
 *
 *   1. Seiten in Serien: [8], 8, 8*, 8’, 8”, 8", 8'', (8), 8**, A8, 8a?, römisch, Bereiche — welche Serie,
 *      dass verschiedene Serien verschieden bleiben (Import, Überschneidung, Verzeichnis, Stelle, Rückschrift).
 *   2. Geteilte Seite ≠ doppelt: zwei Teile auf derselben gedruckten Seite; Warnungen nennen Schlüssel, Label, Serie.
 *   3. Labels (Rysunek, Tabela, Twierdzenie): Schlüssel, Bereich, Kollisionen nur bei echten Nummern.
 *   4. Stellen je Regel, die parsePlace annimmt (outline: rozdz. 3, § 2, ak. 7).
 *   5. Fussnoten: je Teil.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-source-text-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as loc from '${app}library/locations';
export * as src from '${app}library/sourceText';
export * as srcImp from '${app}library/sourceImport';
export * as lab from '${app}library/textLabels';
export { checkSourceText } from '${app}importCheck/parts';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});
const broadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (what) => { passed += 1; console.log(`ok  ${what}`); };

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const { loc, src, srcImp, lab } = m;
  const P = (t, s = 'pages', o) => loc.parsePlace(t, s, o);
  const key = (label) => loc.seriesKeyOf(label);

  /* -- 1. Seiten in Serien ------------------------------------------------------------------------ */
  assert.deepEqual(
    ['8', '[8]', '(8)', '8*', '8**', "8'", '8’', '8′', "8''", '8"', '8”', '8″', '8’’', 'A8', 'a8', '†8', '8°', 'xii', 'XII', 'xii*', '(xii)'].map(key),
    ['#', '[#]', '(#)', '#*', '#**', "#'", "#'", "#'", "#''", "#''", "#''", "#''", "#''", 'A#', 'A#', '†#', '#°', 'i', 'i', 'i*', '(i)'],
    'printed labels and their series: one apostrophe = prime, two = double prime ("8\\"", "8”", "8″" and "8\'\'" are ONE series), brackets and parentheses are their own');
  assert.deepEqual(['8a', '8n', '„8”', '8 *', '', 'abc', '8-9'].map(key), [null, null, null, null, null, null, null],
    'not a page label: a letter after the number, quotes around it, a space before the mark, a range');
  const v = (label) => P(`s. ${label}`).pages[0]?.from ?? null;
  const values = ['8', '[8]', '(8)', '8*', '8**', "8'", "8''", 'A8', 'xii'].map(v);
  assert.equal(new Set(values).size, values.length, 'every series keeps its own number for page 8');
  assert.deepEqual([v('8”'), v('8"'), v('8″')], [v("8''"), v("8''"), v("8''")], 'a typographic closing quote after a page number is the double prime, never plain page 8');
  assert.equal(v("8''"), 818_500_008, 'the same number as the service (AiAccessChecks)');
  assert.notEqual(v('8”'), v('8'), '8” does not collide with plain page 8');
  assert.deepEqual([P('s. 8”').rest, P('8”').pages.length, P('„s. 12”', 'pages').rest !== '' || P('„s. 12”', 'pages').pages[0]?.from === 12], ['', 1, true],
    'nothing of 8” left unread; inside „…” quotes the closing quote stays a quotation mark');
  assert.deepEqual(P("s. 3''–5''").pages, [{ from: v("3''"), to: v("5''") }], 'a range inside one series');
  ok('page labels: series keys for brackets, stars, primes (all quote forms), letters, roman; distinct series stay distinct');

  /* -- 1b. Teile mit Seiten aus mehreren Serien ---------------------------------------------------- */
  const W = { id: 'w-missal', kind: 'work', key: 'mszal', data: { workType: 'book', title: 'Mszał' } };
  const doc = (k, order, blocks, extra = {}) => ({ format: src.SOURCE_FORMAT, version: 1, work: '@mszal', scheme: 'pages', portion: { key: k, label: `Label ${k}`, order }, blocks, ...extra });
  const plan = (d, manifest) => src.planSourceImport(d, { work: W, ...(manifest === undefined ? {} : { manifest }) });
  const proper = doc('proprium', 1, [{ type: 'page', page: '7' }, { type: 'paragraph', text: 'A' }, { type: 'page', page: '8' }, { type: 'paragraph', text: 'B' }]);
  const insert = doc('wklejka', 2, [{ type: 'page', page: '8”' }, { type: 'paragraph', text: 'C' }, { type: 'page', page: '9”' }, { type: 'paragraph', text: 'D' }]);
  const mixed = doc('mix', 3, [{ type: 'page', page: '20' }, { type: 'paragraph', text: 'E' }, { type: 'page', page: '1*' }, { type: 'paragraph', text: 'F' }, { type: 'page', page: '2*' }, { type: 'paragraph', text: 'G' }]);
  const pi = plan(insert);
  assert.ok(!('error' in pi) && pi.warnings.length === 0, `a portion on 8”, 9” imports without warnings: ${JSON.stringify(pi.warnings ?? pi.error)}`);
  const pm = plan(mixed);
  assert.deepEqual(pm.warnings, [], 'going from plain pages into another series is no "page order" warning');
  assert.deepEqual([pm.summary.pages, pm.summary.pageRanges], [[20, 20], [[20, 20], [v('1*'), v('2*')]]], 'a part over two series: its pages per series, the first one as before');
  assert.deepEqual(srcImp.previewPortions(W, undefined, [proper, insert, mixed]).warnings, [], 'plain 7–8, 8”–9” and 20 + 1*–2*: no overlaps');
  let man;
  for (const [i, d] of [proper, insert, mixed].entries()) man = src.readManifest(src.nextManifest(man, W.id, plan(d, man), `p${i}`));
  const where = (q) => { const r = src.placeInManifest(man, q); return r.status === 'found' ? r.part.key : r.status; };
  assert.deepEqual([where('s. 8'), where('s. 8”'), where("s. 9''"), where('s. 2*'), where('s. 20'), where('s. 15')], ['proprium', 'wklejka', 'wklejka', 'mix', 'mix', 'none'],
    'a citation finds its part by page in the right series');
  assert.equal(src.pageRangeLabel(man.parts.find((p) => p.key === 'wklejka').pages), "s. 8''–9''", 'written back as printed (double prime)');
  const legacy = src.readManifest({ work: 'w', parts: [{ id: 'x', key: 'x', label: 'x', order: 1, pages: [20, v('2*')] }] }).parts[0];
  assert.deepEqual(legacy.pageRanges, [[20, 99_999], [Math.floor(v('2*') / 100_000) * 100_000, v('2*')]], 'an old manifest whose range ran across series is read as one range per series');
  const blocksMixed = pm.blocks;
  assert.deepEqual(src.findBlocks(blocksMixed, P('s. 1*'), 'pages'), [3], 'the reader finds a page of another series (block after the page mark)');
  assert.deepEqual(src.findBlocks(blocksMixed, P('s. 20'), 'pages'), [1], '… and plain page 20 only where it is');
  const across = src.blockPages([{ type: 'page', page: '8' }, { type: 'paragraph', text: 'x {{page 1*}} y' }]);
  assert.deepEqual(across[1], { from: 8, to: 8 }, 'a block running into another series keeps the page where it began (no range across series)');
  ok('portions over several series: no false page-order/overlap warnings, per-series ranges, citations and reader find the right part');

  /* -- 2. geteilte Seite, Doppeltes --------------------------------------------------------------- */
  const a = doc('a', 1, [{ type: 'page', page: '5' }, { type: 'heading', text: 'I' }, { type: 'paragraph', text: 'one' }]);
  const b = doc('b', 2, [{ type: 'page', page: '5' }, { type: 'heading', text: 'II' }, { type: 'paragraph', text: 'two' }]);
  const c = doc('c', 3, [{ type: 'page', page: '5' }, { type: 'heading', text: 'III' }, { type: 'paragraph', text: 'three' }, { type: 'page', page: '6' }]);
  assert.deepEqual(srcImp.previewPortions(W, undefined, [a, b]).warnings, [], 'two sections on one printed page are no duplicates');
  const same = srcImp.previewPortions(W, undefined, [a, { ...a, portion: { key: 'a2', label: 'Label a2', order: 2 } }]).warnings;
  assert.equal(same.length, 1, 'the same content under another key is named');
  assert.ok(same[0].includes('[a2]') && same[0].includes('[a]') && same[0].includes('Label a') && same[0].includes('same content') && same[0].includes('s. 5'), `… with both keys, labels, the reason and the page: ${same[0]}`);
  const sameCounts = srcImp.previewPortions(W, undefined, [a, { ...b, blocks: [{ type: 'page', page: '5' }, { type: 'heading', text: 'X' }, { type: 'paragraph', text: 'two' }] }]).warnings;
  assert.deepEqual(sameCounts, [], 'same page, same number of blocks and words, different text: no duplicate (compared by content within one file)');
  const wide = srcImp.previewPortions(W, undefined, [doc('w1', 1, [{ type: 'page', page: '5' }, { type: 'paragraph', text: 'a' }, { type: 'page', page: '7' }, { type: 'paragraph', text: 'b' }]), doc('w2', 2, [{ type: 'page', page: '6' }, { type: 'paragraph', text: 'c' }, { type: 'page', page: '8' }])]).warnings.filter((w) => !w.includes('Missing pages'));
  assert.ok(wide.length === 1 && wide[0].includes('more than one page') && wide[0].includes('s. 6–7'), `overlapping page ranges: named with the shared pages: ${wide}`);
  const twice = srcImp.previewPortions(W, undefined, [a, { ...a, blocks: [...a.blocks, { type: 'paragraph', text: 'more' }] }]);
  assert.ok(twice.lines.some((l) => l.includes('Label a')), 'the same key twice in one file: the second replaces the first (a line says so)');
  void c;
  ok('a shared page is not a duplicate; the same content under another key is');

  /* -- 3. Labels ----------------------------------------------------------------------------------- */
  const K = (label, fallback = null) => { const k = lab.labelKey(label, fallback); return k === null ? null : lab.keyText(k); };
  assert.deepEqual(
    [K('Twierdzenie 2.3'), K('(2.4)'), K('Rys. 1', 'figure'), K('Tabela 3', 'table'), K('Figure 1', 'figure'), K('Rysunek', 'figure'), K('Dowód', 'proof'), K('Ćwiczenie 1', 'exercise'), K('Lemat A'), K('Twierdzenie 2.3 (Pitagorasa)')],
    ['theorem 2.3', 'eq 2.4', 'figure 1', 'table 3', 'figure 1', null, null, 'exercise 1', 'lemma a', 'theorem 2.3'],
    'canonical label keys: "<kind> <number>", number lower-cased; no number → no key');
  assert.deepEqual(
    [K('Modlitwa nad darami', 'other'), K('Kolekta', 'other'), K('Msza w dzień', 'other'), K('Prefacja I o Adwencie', 'other'), K('Prefacja I wielkanocna', 'other'), K('Modlitwa 2', 'other')],
    [null, null, null, 'prefacja i', 'prefacja i', 'modlitwa 2'],
    'a word that is no kind: a capital letter inside a word is no number; the leading word becomes the kind');
  const labels = (blocks) => plan(doc('l', 1, blocks)).warnings.filter((w) => /label|Label/.test(w));
  assert.deepEqual(labels([
    { type: 'statement', kind: 'other', label: 'Modlitwa nad darami', text: 'x' }, { type: 'statement', kind: 'other', label: 'Modlitwa po Komunii', text: 'y' },
    { type: 'figure', label: 'Rysunek', alt: 'a' }, { type: 'figure', label: 'Rysunek', alt: 'b' },
    { type: 'proof', text: 'p1' }, { type: 'proof', text: 'p2' }
  ]), [], 'unnumbered prayers, two unnumbered figures, many proofs: no label collision');
  const dup = labels([{ type: 'heading', text: 'Rozdz. 2' }, { type: 'figure', label: 'Rys. 1', alt: 'a' }, { type: 'heading', text: 'Rozdz. 3' }, { type: 'figure', label: 'Rysunek 1', alt: 'b' }]);
  assert.equal(dup.length, 1, 'Figure 1 twice in one portion is named once');
  assert.ok(dup[0].includes('figure 1') && dup[0].includes('Rys. 1') && dup[0].includes('Rysunek 1') && dup[0].includes('2'), `… with its key, both labels as written and where: ${dup[0]}`);
  const blocks = plan(doc('l2', 1, [{ type: 'figure', label: 'Rys. 1', alt: 'a' }, { type: 'figure', label: 'Rysunek 1', alt: 'b' }])).blocks;
  assert.deepEqual(src.labelBlocks(blocks, 'Rys. 1'), [0], 'a reference to a doubled label goes to the first occurrence (limitation: no scope)');
  ok('labels: canonical keys, no collisions without numbers, doubled numbers named with key, labels and blocks');

  /* -- 4. Stellen je Regel ------------------------------------------------------------------------- */
  const spans = (t, s) => JSON.stringify(P(t, s).spans) + (P(t, s).rest === '' ? '' : ` rest=${P(t, s).rest}`);
  assert.deepEqual([spans('rozdz. 3, § 2, ak. 7', 'outline'), spans('t. 2, cz. 1, rozdz. 3', 'outline'), spans('rozdz. III', 'outline'), spans('3.2.7', 'outline'), spans('ak. 7', 'outline'), spans('rozdz. 3, ust. 2', 'outline')],
    [
      JSON.stringify([{ from: [null, null, null, 3, 2, 7], to: [null, null, null, 3, 2, 7] }]),
      JSON.stringify([{ from: [2, 1, null, 3, null, null], to: [2, 1, null, 3, null, null] }]),
      JSON.stringify([{ from: [null, null, null, 3, null, null], to: [null, null, null, 3, null, null] }]),
      JSON.stringify([{ from: [null, null, null, 3, 2, 7], to: [null, null, null, 3, 2, 7] }]),
      JSON.stringify([{ from: [null, null, null, null, null, 7], to: [null, null, null, null, null, 7] }]),
      JSON.stringify([{ from: [null, null, null, 3, null, null], to: [null, null, null, 3, null, null] }]) + ' rest=ust. 2'
    ], 'outline: volume, part, book, chapter, § and paragraph (ak.) — words, roman, dotted; unknown words stay as rest');
  assert.deepEqual([spans('nr 24', 'numbered'), spans('kan. 915 § 1', 'numbered'), spans('I-II, q. 90, a. 1, ad 2', 'aquinas'), spans('2.0121', 'decimal'), spans('§§ 1–5', 'sections')],
    ['[{"from":[24],"to":[24]}]', '[{"from":[915,1],"to":[915,1]}]', '[{"from":[2,90,1,4,2],"to":[2,90,1,4,2]}]', '[{"from":[2,0,1,2,1],"to":[2,0,1,2,1]}]', '[{"from":[1,1],"to":[1,5]}]'],
    'other schemes as documented');
  ok('parsePlace: accepted forms per scheme (outline with ak. for editorial paragraphs)');

  /* -- 5. Fussnoten: je Teil ---------------------------------------------------------------------- */
  const n1 = plan(doc('n1', 1, [{ type: 'paragraph', text: 'x{{note 1}}' }, { type: 'note', id: '1', text: 'a' }]));
  const n2 = plan(doc('n2', 2, [{ type: 'paragraph', text: 'y{{note 1}}' }, { type: 'note', id: '1', text: 'b' }]));
  const n3 = plan(doc('n3', 3, [{ type: 'paragraph', text: 'z{{note 7}}' }]));
  assert.deepEqual([n1.warnings, n2.warnings, n3.warnings.length], [[], [], 1], 'note ids are per portion: numbering may restart; a note in another portion is not found');
  ok('footnotes are scoped to one portion');

  /* -- 6. MCP check_import "source-text": auch mit portions, nichts gespeichert --------------------- */
  const checked = m.checkSourceText({ format: src.SOURCE_FORMAT, version: 1, work: '@mszal', scheme: 'pages', portions: [{ portion: proper.portion, blocks: proper.blocks }, { portion: { key: 'kopia', label: 'Kopia', order: 9 }, blocks: proper.blocks }] });
  assert.ok((checked.errors ?? []).length === 0 && checked.changes.length === 2 && checked.warnings.some((w) => w.includes('[kopia]') && w.includes('[proprium]')),
    `check_import source-text reads portions, one line per part, duplicates named: ${JSON.stringify(checked)}`);
  ok('check_import source-text: a document with portions, lines per part, duplicate content named');

  console.log(`\n${passed} checks passed`);
} finally {
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
