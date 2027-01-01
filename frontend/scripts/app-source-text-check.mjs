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
export { checkTex } from '${app}ui/tex/katexCore';
export * as te from '${app}library/textEdit';
export * as qc from '${app}library/quoteCheck';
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

  /* -- 7. Gliederung: Art UND Zahl jeder Ebene (Principia-Fall, synthetisch) ------------------------ */
  const O = (t) => { const p = P(t, 'outline'); assert.equal(p.rest, '', `"${t}" read completely`); return p.spans[0]; };
  const ov = (x, y) => loc.overlap(O(x), O(y));
  const co = (x, y) => loc.contains(O(x), O(y));
  assert.deepEqual([ov('ks. 1, § 1, ak. 1–2', 'cz. 1, rozdz. 1, ak. 1–8'), ov('cz. 1, rozdz. 1, ak. 1–8', 'ks. 1, § 1, ak. 1–2'), co('cz. 1, rozdz. 1, ak. 1–8', 'ks. 1, § 1, ak. 1–2')], [false, false, false],
    'ks./§/ak. and cz./rozdz./ak. are different branches although both say ak. 1 (both directions)');
  assert.deepEqual([ov('ks. 1, § 1, ak. 3', 'ks. 2, § 1, ak. 3'), ov('cz. 1, rozdz. 2, ak. 1', 'cz. 2, rozdz. 2, ak. 1'), ov('cz. 1', 'ks. 1')], [false, false, false],
    'identical numbers in different branches: different book, different part, no shared level at all');
  assert.deepEqual([co('rozdz. 3', 'rozdz. 3, ak. 5'), co('rozdz. 3, ak. 5', 'rozdz. 3'), ov('rozdz. 3, ak. 5', 'rozdz. 3, § 2, ak. 5'), ov('t. 1, rozdz. 3', 'rozdz. 3, ak. 5'), co('cz. 3, ks. 1', 'cz. 3, ks. 1, § 1, ak. 1'), ov('ks. 1, § 1, ak. 1', 'cz. 3, ks. 1, § 1, ak. 1')], [true, false, true, true, true, true],
    'nesting: a chapter contains its paragraph; a citation may leave out a level above (t.) or in between (§) — still found');
  assert.deepEqual([ov('rozdz. 1, ak. 1–4', 'rozdz. 1, ak. 5–8'), ov('rozdz. 1, ak. 1–5', 'rozdz. 1, ak. 4–8'), co('rozdz. 1, ak. 1–5', 'rozdz. 1, ak. 4–8'), co('rozdz. 1, ak. 1–8', 'rozdz. 1, ak. 4–5')], [false, true, false, true],
    'ranges: adjacent do not overlap, genuinely overlapping do (neither contains the other), nested are contained');
  const multi = { from: O('ks. 1, § 1, ak. 3').from, to: O('ks. 1, § 3, ak. 4').to };
  assert.deepEqual([loc.overlap(multi, O('ks. 1, § 2, ak. 7')), loc.overlap(multi, O('ks. 1, § 3, ak. 5')), loc.overlap(multi, O('ks. 1, § 1, ak. 2')), loc.contains(multi, O('ks. 1, § 2, ak. 9'))], [true, false, false, true],
    'a part from § 1 ak. 3 to § 3 ak. 4 is a range in the order of the work (§ 2 ak. 7 inside, § 3 ak. 5 and § 1 ak. 2 outside)');
  assert.deepEqual([JSON.stringify(O('cz. 3, ks. 1, § 1, ak. 1')), JSON.stringify(O('t. 0, ks. II, § 10, ak. 1')), loc.formatPlace(P('r. III, ak. 2', 'outline'))],
    [JSON.stringify({ from: [null, 3, 1, null, 1, 1], to: [null, 3, 1, null, 1, 1] }), JSON.stringify({ from: [0, null, 2, null, 10, 1], to: [0, null, 2, null, 10, 1] }), 'rozdz. 3, ak. 2'],
    'the proposed edition architecture cz. 3, ks. 1, § 1, ak. 1 is read level by level; zero and roman numbers; canonical form');
  const OD = (k, order, blocks) => doc(k, order, blocks, { scheme: 'outline' });
  const book = OD('ks1-s1', 2, [{ type: 'paragraph', loc: 'ks. 1, § 1, ak. 1', text: 'b1' }, { type: 'paragraph', loc: 'ks. 1, § 1, ak. 2', text: 'b2' }]);
  const intro = OD('cz1-r1', 1, Array.from({ length: 8 }, (_, i) => ({ type: 'paragraph', loc: `cz. 1, rozdz. 1, ak. ${i + 1}`, text: `i${i + 1}` })));
  assert.deepEqual(srcImp.previewPortions(W, undefined, [intro, book]).warnings, [], 'two portions in different branches with the same ak. numbers: no overlap warning');
  const sameAgain = srcImp.previewPortions(W, undefined, [intro, OD('cz1-r1b', 3, [{ type: 'paragraph', loc: 'cz. 1, rozdz. 1, ak. 4', text: 'x' }, { type: 'paragraph', loc: 'cz. 1, rozdz. 1, ak. 9', text: 'y' }])]).warnings;
  assert.ok(sameAgain.length === 1 && sameAgain[0].includes('[cz1-r1b]') && sameAgain[0].includes('rozdz. 1, ak. 4–9'), `a genuine overlap in the same branch is still named: ${sameAgain}`);
  let om;
  for (const [i, d] of [intro, book].entries()) om = src.readManifest(src.nextManifest(om, W.id, plan(d, om), `o${i}`));
  const at = (q) => { const r = src.placeInManifest(om, q); return r.status === 'found' ? r.part.key : r.status; };
  assert.deepEqual([at('ks. 1, § 1, ak. 2'), at('cz. 1, rozdz. 1, ak. 2'), at('ks. 2, § 1, ak. 1')], ['ks1-s1', 'cz1-r1', 'none'], 'a citation goes to its branch');
  const both = plan(OD('both', 1, [...intro.blocks, ...book.blocks])).blocks;
  assert.deepEqual([src.findBlocks(both, P('ks. 1, § 1, ak. 2', 'outline'), 'outline'), src.findBlocks(both, P('cz. 1, rozdz. 1, ak. 2', 'outline'), 'outline')], [[9], [1]], 'the reader finds the block of the asked branch only');
  const locWarn = plan(OD('lw', 1, [{ type: 'paragraph', loc: 'rozdz. 3, ak. 2', text: 'a' }, { type: 'paragraph', loc: 'r. III, ak. 2', text: 'b' }, { type: 'paragraph', loc: 'rozdz. 3, ust. 2', text: 'c' }])).warnings;
  assert.ok(locWarn.some((w) => w.includes('r. III, ak. 2') && w.includes('already')) && locWarn.some((w) => w.includes('ust. 2') && w.includes('unread')), `the same place in another spelling is a duplicate; an unknown level is named as unread: ${locWarn}`);
  ok('outline places: level kind and number, branches, nesting, adjacent/overlapping/multi-level ranges, citations, reader, duplicates');

  /* -- 8. Wzory: JSON- und LaTeX-Entwertung, Befehlsnamen, zusammengeklebte Wzory -------------------- */
  const TP = (blocks, extra = {}) => src.planSourceImport(doc('m', 1, blocks, extra), { work: W, tex: m.checkTex });
  const fromJson = JSON.parse(String.raw`{"text": "Koszt \\$25, wzór $\\Delta S = \\frac{Q}{T}$, procent $50\\%$, klamra $\\{x\\}$, kod \\\\"}`).text;
  assert.equal(fromJson, String.raw`Koszt \$25, wzór $\Delta S = \frac{Q}{T}$, procent $50\%$, klamra $\{x\}$, kod \\`, 'JSON "\\\\$25" is the text \\$25 (one backslash), "\\\\Delta" is \\Delta');
  const esc = TP([{ type: 'paragraph', text: fromJson }]);
  assert.deepEqual([esc.warnings, src.pieces(String.raw`Koszt \$25`)], [[], [{ t: 'text', v: 'Koszt $25' }]], `escaped dollar, \\% and \\{ in formulas: no warnings; \\$ reads as a dollar: ${esc.warnings}`);
  const merged = TP([{ type: 'paragraph', text: String.raw`$\DeltaS$ i $\alphav$` }]).warnings;
  assert.ok(merged.some((w) => w.includes(String.raw`\DeltaS`) && w.includes(String.raw`\Delta S`)) && merged.some((w) => w.includes(String.raw`\alpha v`)), `a merged command name gets the split as a suggestion: ${merged}`);
  const everywhere = TP([
    { type: 'theorem', label: 'Twierdzenie 1', title: String.raw`o $\frac{1}{$`, text: 'x' }, { type: 'heading', text: String.raw`$\frac{2}{$` },
    { type: 'list', items: [String.raw`$\frac{3}{$`] }, { type: 'table', columns: [String.raw`$\frac{4}{$`], rows: [[String.raw`$\frac{5}{$`]], text: String.raw`$\frac{6}{$` },
    { type: 'note', id: '1', text: String.raw`$\frac{7}{$` }, { type: 'figure', text: String.raw`$\frac{8}{$`, alt: String.raw`$\frac{9}{$` }, { type: 'paragraph', text: 'a{{note 1}}' }
  ]);
  assert.equal(everywhere.summary.texErrors, 9, `every text-bearing place is typeset: statement title, heading, list, table column/cell/caption, note, figure caption and alt: ${everywhere.warnings}`);
  assert.deepEqual(TP([{ type: 'paragraph', text: String.raw`$\alphav$` }], { edition: { macros: { [String.raw`\alphav`]: String.raw`\alpha_v` } } }).warnings, [], 'the same name defined in edition.macros is no error');
  const glue = TP([{ type: 'paragraph', text: '$$a$ i $b$$' }, { type: 'paragraph', text: '$x$$y$' }, { type: 'paragraph', text: '$x$ $y$ oraz $$z$$' }]).warnings;
  assert.ok(glue.some((w) => w.includes('block 1') && w.includes('glued')) && glue.some((w) => w.includes('block 2') && w.includes('side by side')) && !glue.some((w) => w.includes('block 3')), `glued and adjacent formulas named where they are, a proper text not: ${glue}`);
  assert.deepEqual(src.pieces('$x$$y$').map((p) => p.t), ['math', 'math'], '… and the validator reads them exactly as the reader (two inline formulas)');
  const server = m.checkSourceText({ format: src.SOURCE_FORMAT, version: 1, scheme: 'outline', portions: [{ portion: intro.portion, blocks: intro.blocks }, { portion: book.portion, blocks: [...book.blocks, { type: 'paragraph', loc: 'ks. 1, § 1, ak. 3', text: String.raw`$\DeltaS$` }] }] });
  const serverSays = JSON.stringify(server);
  assert.ok(!serverSays.includes('overlap') && serverSays.includes(String.raw`\\Delta S`) && !serverSays.includes('still running'), `check_import source-text (the same code on the server) typesets the formulas and sees no false overlap: ${serverSays}`);
  ok('formulas: JSON vs LaTeX escaping, merged command names suggested (never fixed), edition macros, glued/adjacent formulas, typeset in check_import too');

  /* -- 9. Fussnoten in Aussagen, Tabellen, Bildunterschriften; eine Fussnote für zwei Teile -------- */
  const deep = plan(doc('fn', 1, [
    { type: 'theorem', label: 'Twierdzenie 1', blocks: [{ type: 'paragraph', text: 'a{{note 1}}' }, { type: 'proof', blocks: [{ type: 'paragraph', text: 'b{{note 2}}' }] }] },
    { type: 'table', rows: [['c{{note 3}}', 'd']], text: 'Tabela{{note 4}}' },
    { type: 'figure', label: 'Rys. 1', text: 'e{{note 5}}' },
    ...[1, 2, 3, 4, 5].map((n) => ({ type: 'note', id: String(n), text: `n${n}` }))
  ]));
  assert.deepEqual(deep.warnings, [], `notes referenced in a nested statement, a proof, a table cell, a table caption and a figure caption are all found: ${deep.warnings}`);
  const shared = (k, o) => doc(k, o, [{ type: 'paragraph', text: `${k}{{note 12}}` }, { type: 'note', id: '12', text: 'one note for both portions' }]);
  assert.deepEqual([plan(shared('s1', 1)).warnings, plan(shared('s2', 2)).warnings], [[], []], 'a note shared by two portions is written into each, with the same id');
  ok('footnotes: nested statements, tables, captions; a shared note copied into each portion');

  /* -- 10. Einen gespeicherten Text ändern (textEdit): export → Korrektur → Plan ------------------- */
  const te = m.te;
  const store = (docs, work = W) => {
    let mf;
    const parts = new Map();
    for (const [i, d] of docs.entries()) {
      const p = src.planSourceImport(d, { work, ...(mf === undefined ? {} : { manifest: mf }) });
      assert.ok(!('error' in p), `stored portion plans: ${p.error}`);
      const id = `${work.id}-p${i}`;
      mf = src.readManifest(src.nextManifest(mf, work.id, p, id));
      parts.set(p.portion.key, { id, key: p.portion.key, label: p.portion.label, order: p.portion.order, blocks: p.blocks });
    }
    return { work, manifest: mf, part: (k) => parts.get(k), parts, writable: true };
  };
  const ED = (k, order, blocks) => doc(k, order, blocks);
  const thm = { type: 'statement', kind: 'theorem', label: 'Twierdzenie 1', blocks: [{ type: 'paragraph', text: 'inside' }, { type: 'paragraph', text: 'inside two' }] };
  const H = store([
    ED('r1', 1, [{ type: 'heading', text: 'Rozdział 1' }, { type: 'paragraph', text: 'Pierwszy akapit z błendem.' }, { type: 'paragraph', text: 'Drugi akapit z błendem.' }]),
    ED('r2', 2, [{ type: 'heading', text: 'Rozdział 2' }, thm, { type: 'paragraph', text: 'Po twierdzeniu.' }]),
    ED('r3', 3, [{ type: 'heading', text: 'Rozdział 3' }, { type: 'paragraph', text: 'Trzeci.' }])
  ]);
  const PL = (d, home = H, other) => te.planTextChanges(d, { here: home, ...(other === undefined ? {} : { other }) });
  const err = (r) => ('error' in r ? r.error : '');
  const rev = (k, home = H) => te.partRev(home.part(k));
  const exported = te.exportForChanges(W, H.manifest, [...H.parts.values()]);
  const flat = te.exportForChanges(W, H.manifest, [...H.parts.values()], true);
  assert.ok(typeof exported.base === 'string' && exported.portions.every((p) => typeof p.rev === 'string'), 'export carries base and a rev per part');
  assert.deepEqual(flat.portions[1].blocks.map((b) => b.n), [0, 1, 2, 3, 4], 'indexed export numbers the stored (flat) blocks from 0');
  const again = PL(exported);
  assert.ok(!('error' in again) && again.writes.length === 0 && again.removes.length === 0 && again.manifest === null, `export → re-import changes nothing: ${err(again)}${JSON.stringify(again.lines)}`);
  const head = (r1) => ({ format: src.SOURCE_FORMAT, version: 1, work: '@mszal', ...r1 });
  const ed = (k, edits, extra = {}) => head({ portions: [{ portion: { key: k }, rev: rev(k), edits, ...extra }] });
  const fixed = PL(ed('r1', [{ n: 1, block: { type: 'paragraph', text: 'Pierwszy akapit z błędem.' }, was: 'z błendem' }, { n: 2, delete: true }, { after: -1, blocks: [{ type: 'page', page: '3' }] }]));
  assert.ok(!('error' in fixed), err(fixed));
  assert.deepEqual(fixed.writes[0].plan.blocks.map((b) => b.text ?? b.page), ['3', 'Rozdział 1', 'Pierwszy akapit z błędem.'], 'set, delete and "after -1" (at the start) against the stored blocks');
  assert.ok(fixed.writes[0].replaces && fixed.writes[0].id === H.manifest.parts[0].id, 'a corrected part keeps its id');
  const into = PL(ed('r2', [{ into: 1, blocks: [{ type: 'paragraph', text: 'third inside' }] }, { after: 2, blocks: [{ type: 'paragraph', text: 'between' }] }]));
  assert.ok(!('error' in into), err(into));
  const nested = src.nestBlocks(into.writes[0].plan.blocks);
  assert.deepEqual([nested[1].blocks.map((b) => b.text), nested.length], [['inside', 'between', 'inside two', 'third inside'], 3], '"into" appends inside the statement, "after" a block inside it stays inside');
  assert.match(err(PL(ed('r2', [{ into: 0, blocks: [] }]))), /not a statement/, '"into" a heading is refused');
  assert.match(err(PL(head({ portions: [{ portion: { key: 'r1' }, edits: [{ n: 1, delete: true }] }] }))), /need "rev"/, 'edits without rev are refused');
  assert.match(err(PL(head({ portions: [{ portion: { key: 'r1' }, rev: '0000000000000000', edits: [{ n: 1, delete: true }] }] }))), /changed since it was read/, 'edits against an old rev are refused');
  assert.match(err(PL(ed('r1', [{ n: 1, delete: true, was: 'zupełnie inny' }]))), /"was" says/, 'a "was" that does not match is refused');
  assert.match(err(PL(ed('r1', [{ n: 9, delete: true }]))), /no block n = 9/, 'a block number that does not exist is refused');
  assert.match(err(PL(ed('r1', [{ n: 1, delete: true }, { n: 1, delete: true }]))), /twice/, 'the same block changed twice is refused');
  ok('edits: set/delete/after/into against stored blocks, guarded by rev and was; export → import is no change');

  const rm1 = PL(head({ portions: [{ portion: { key: 'r3' }, rev: rev('r3'), remove: true }] }));
  assert.ok(!('error' in rm1) && rm1.removes.length === 1 && rm1.removes[0].key === 'r3' && rm1.manifest.parts.length === 2 && !rm1.emptied, `remove with rev: ${err(rm1)}`);
  assert.match(err(PL(head({ portions: [{ portion: { key: 'r3' }, remove: true }] }))), /need "rev"/, 'remove without rev is refused');
  const all = PL(head({ portions: ['r1', 'r2', 'r3'].map((k) => ({ portion: { key: k }, rev: rev(k), remove: true })) }));
  assert.ok(!('error' in all) && all.emptied && all.removes.length === 3, 'removing every part empties the text');
  const ren = PL(head({ portions: [{ portion: { key: 'rozdzial-3', oldKey: 'r3', label: 'Rozdział trzeci' } }] }));
  assert.ok(!('error' in ren) && ren.writes.length === 1 && ren.writes[0].id === H.part('r3').id && ren.removes.length === 0 && ren.manifest.parts.some((p) => p.key === 'rozdzial-3') && !ren.manifest.parts.some((p) => p.key === 'r3'),
    `a rename keeps the id and the blocks: ${err(ren)}`);
  assert.match(err(PL(head({ portions: [{ portion: { key: 'r1', oldKey: 'r3' } }] }))), /belongs to another stored part/, 'renaming onto a key in use is refused');
  const rel = PL(head({ portions: [{ portion: { key: 'r2', label: 'Rozdział drugi', order: 7 } }] }));
  assert.ok(!('error' in rel) && rel.writes[0].plan.portion.label === 'Rozdział drugi' && rel.writes[0].plan.blocks.length === H.part('r2').blocks.length, 'relabel and reorder without blocks keeps the blocks');
  ok('remove (rev), emptied text, rename via oldKey (same id), relabel without blocks');

  const split = PL(head({ portions: [
    { portion: { key: 'r1' }, rev: rev('r1'), take: [{ key: 'r1', first: 0, last: 1 }] },
    { portion: { key: 'r1b', label: 'Rozdział 1 (dalej)', order: 1.5 }, take: [{ key: 'r1', first: 2 }] }
  ] }));
  assert.ok(!('error' in split), err(split));
  assert.deepEqual(split.writes.map((w) => [w.key, w.plan.blocks.length, w.replaces]), [['r1', 2, true], ['r1b', 1, false]], 'split: a part takes its own first blocks, a new part the rest (computed against the state before)');
  const merge = PL(head({ portions: [
    { portion: { key: 'r2' }, rev: rev('r2'), take: [{ key: 'r2' }, { key: 'r3', first: 1 }] },
    { portion: { key: 'r3' }, rev: rev('r3'), remove: true }
  ] }));
  assert.ok(!('error' in merge) && merge.writes[0].plan.blocks.length === 6 && merge.removes[0].key === 'r3', `merge: r2 + the text of r3, r3 removed: ${err(merge)}`);
  assert.match(err(PL(head({ portions: [{ portion: { key: 'cut', order: 9 }, take: [{ key: 'r2', first: 2 }] }] }))), /cuts the statement/, 'a take that cuts a statement is refused');
  const W2 = { id: 'w-other', kind: 'work', key: 'inne', data: { workType: 'book', title: 'Inne' } };
  const H2 = store([{ ...ED('x1', 1, [{ type: 'paragraph', text: 'Z innego wydania.' }]), work: '@inne' }], W2);
  const other = (ref) => (ref === '@inne' ? H2 : undefined);
  const moved = PL(head({ portions: [{ portion: { key: 'x1', order: 4 }, take: [{ work: '@inne', key: 'x1', move: true, rev: rev('x1', H2) }] }] }), H, other);
  assert.ok(!('error' in moved) && moved.moves.length === 1 && moved.moves[0].home === H2 && moved.moves[0].parts[0].key === 'x1' && moved.writes[0].key === 'x1', `take with move from another work: ${err(moved)}`);
  assert.match(err(PL(head({ portions: [{ portion: { key: 'x1', order: 4 }, take: [{ work: '@inne', key: 'x1', move: true, first: 0 }] }] }), H, other)), /whole part/, 'move takes whole parts only');
  assert.match(err(PL(head({ portions: [{ portion: { key: 'x1', order: 4 }, take: [{ work: '@brak', key: 'x1' }] }] }), H, other)), /no readable text/, 'take from an unknown work is refused');
  ok('take: split, merge + remove, never cutting a statement, from another work with move');

  const base = exported.base;
  const rep = PL(head({ base, replace: [{ find: 'błendem', with: 'błędem', count: 2 }] }));
  assert.ok(!('error' in rep) && rep.writes.length === 1 && rep.writes[0].key === 'r1' && rep.lines.some((l) => l.includes('2×')), `replace in the whole text with base and count: ${err(rep)}`);
  assert.ok(JSON.stringify(rep.writes[0].plan.blocks).includes('Drugi akapit z błędem.'), '… the text is corrected');
  assert.match(err(PL(head({ replace: [{ find: 'błendem', with: 'błędem' }] }))), /give "base"/, 'replace without base is refused');
  assert.match(err(PL(head({ base, replace: [{ find: 'błendem', with: 'błędem', count: 3 }] }))), /"count" says 3/, 'a count that does not match is refused');
  assert.match(err(PL(head({ base: '0000000000000000', replace: [{ find: 'błendem', with: 'błędem' }] }))), /text changed since/, 'a base that does not match is refused');
  const both2 = PL(head({ base, replace: [{ find: 'błendem', with: 'błędem', parts: ['r1'] }], portions: [{ portion: { key: 'r1' }, rev: rev('r1'), edits: [{ n: 2, delete: true }] }] }));
  assert.ok(!('error' in both2) && both2.writes.length === 1 && JSON.stringify(both2.writes[0].plan.blocks).includes('Pierwszy akapit z błędem.') && !JSON.stringify(both2.writes[0].plan.blocks).includes('Drugi'), `edits and replace together in one part: ${err(both2)}`);
  const pv = srcImp.previewPortions(W, H.manifest, head({ base, replace: [{ find: 'błendem', with: 'błędem' }] }), undefined, { part: H.part });
  assert.ok(!('error' in pv) && pv.lines.length >= 2, `the preview shows the same plan: ${JSON.stringify(pv)}`);
  ok('replace across the whole text: needs base, count checked, combined with edits; the preview uses the same plan');

  /* -- 11. check_import im Dienst: gegen die Texte, die der Dienst mitgibt (AiMcpTools.StoredTextsJsonAsync) ---------- */
  const textsJson = (home, ref, keys) => ({ texts: [{ ref, workId: home.work.id, workKey: home.work.key, workTitle: home.work.data.title, scheme: 'pages', collection: 'Test',
    parts: home.manifest.parts.map((p) => ({ key: p.key, label: p.label, order: p.order, ...(keys === undefined || keys.includes(p.key) ? { blocks: home.part(p.key).blocks } : {}) })) }] });
  const viaServer = m.checkSourceText(ed('r1', [{ n: 1, block: { type: 'paragraph', text: 'Pierwszy akapit z błędem.' } }]), textsJson(H, '@mszal', ['r1']));
  assert.ok((viaServer.errors ?? []).length === 0 && viaServer.note.includes('Mszał') && viaServer.changes.some((l) => l.includes('corrections: 1 changed')), `check_import: edits checked against the stored text: ${JSON.stringify(viaServer)}`);
  const stale = m.checkSourceText(head({ portions: [{ portion: { key: 'r1' }, rev: '0000000000000000', edits: [{ n: 1, delete: true }] }] }), textsJson(H, '@mszal', ['r1']));
  assert.ok(stale.errors.some((e) => e.includes('changed since it was read')), `check_import: an old rev is an error: ${JSON.stringify(stale.errors)}`);
  const noText = m.checkSourceText(ed('r1', [{ n: 1, delete: true }]));
  assert.ok(noText.note.includes('no readable text') && noText.errors.length > 0, `check_import without the stored text says so: ${JSON.stringify(noText)}`);
  const unloaded = m.checkSourceText(head({ base, replace: [{ find: 'błendem', with: 'błędem' }] }), textsJson(H, '@mszal', ['r1']));
  assert.ok(unloaded.errors.some((e) => e.includes('could not be loaded')), 'a part the service could not give is an error, never silently skipped');
  assert.match(err(PL(head({ portions: [{ portion: { key: 'r1' }, partial: { first: 0, last: 1, of: 3 }, blocks: [{ type: 'paragraph', text: 'x' }] }] }))), /only a piece/, 'a "partial" page of export_text is never taken back as the whole part');
  ok('check_import source-text: against the stored text the service gives (edits, stale rev, missing text, missing parts)');

  /* 2027-01-01 — the printed number of a picture stands beside it: a reference to it has its target, one to no picture has none */
  const captions = (ref) => plan(doc('ryc', 1, [{ type: 'paragraph', text: `Zob. {{ref ${ref}}}.` }, { type: 'figure', label: 'Ilustracja 6.1 (red.)', text: 'most' }, { type: 'paragraph', text: 'Rysunek 6.4. Most nad rzeką.' }, { type: 'paragraph', text: 'Rysunek 6.6 pokazuje co innego.' }])).warnings.filter((w) => w.includes('{{ref'));
  assert.deepEqual(captions('rysunek 6.4'), []); assert.equal(captions('rysunek 6.6').length, 1);
  ok('a reference to the printed number of a picture is not called lost');

  /* -- 12. Zitate gegen den vollen Text (quoteCheck) ---------------------------------------------------------------------- */
  const QB = plan(doc('q', 1, [
    { type: 'page', page: '10' }, { type: 'paragraph', text: 'Modlitwa jest rozmową z Bogiem, w której człowiek staje się sobą.' },
    { type: 'paragraph', text: 'Kto się modli, ten nie jest sam; jego słowo trafia do Kogoś, kto słucha.' },
    { type: 'page', page: '11' }, { type: 'paragraph', text: 'Inny akapit na stronie jedenastej, o czym innym zupełnie.' }
  ])).blocks;
  const Q = (text, locator = 's. 10') => m.qc.checkQuote(text, QB, locator, 'pages');
  assert.equal(Q('„Modlitwa jest rozmową z Bogiem, w której człowiek staje się sobą”.').state, 'same', 'the same words, other quotation marks and punctuation: same');
  assert.equal(Q('Modlitwa jest rozmową z Bogiem […] staje się sobą').state, 'same', 'an ellipsis is a gap');
  assert.equal(Q('w której człowiek staje się sobą. Kto się modli').state, 'same', 'a quote running into the next paragraph');
  assert.equal(Q('Inny akapit na stronie jedenastej').state, 'elsewhere', 'verbatim, but on another page than cited: elsewhere');
  assert.equal(Q('Inny akapit na stronie jedenastej', 's. 11').state, 'same', '… and same at the right page');
  const dif = Q('Modlitwa jest rozmową z Panem, w której człowiek staje się sobą.');
  assert.ok(dif.state === 'differs' && dif.found.includes('Bogiem') && dif.missing.includes('panem') && dif.similarity > 0.8, `one word changed: differs, with what the text reads: ${JSON.stringify(dif)}`);
  assert.equal(Q('Zupełnie inne zdanie, którego nie ma nigdzie w tej książce.').state, 'notFound', 'nothing similar: notFound');
  assert.equal(Q('modlitwa jest rozmowa z bogiem').state, 'differs', 'diacritics count (rozmowa ≠ rozmową)');
  const qw = srcImp.previewPortions(W, undefined, doc('q', 1, [{ type: 'page', page: '10' }, { type: 'paragraph', text: 'Modlitwa jest rozmową z Bogiem, w której człowiek odnajduje siebie.' }]), undefined,
    { quotes: [{ title: 'ratzinger-1', text: 'Modlitwa jest rozmową z Bogiem, w której człowiek staje się sobą.', locator: 's. 10' }, { title: 'ok', text: 'rozmową z Bogiem', locator: 's. 10' }] });
  assert.ok(qw.warnings.length === 1 && qw.warnings[0].includes('ratzinger-1') && qw.warnings[0].includes('odnajduje siebie'), `importing a text names the quotes of the work that differ from it: ${JSON.stringify(qw.warnings)}`);
  ok('quotes against the full text: same (gaps, punctuation, across paragraphs), elsewhere, differs with the text, notFound; warnings on text import');

  console.log(`\n${passed} checks passed`);
} finally {
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
