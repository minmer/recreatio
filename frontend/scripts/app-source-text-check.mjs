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

  console.log(`\n${passed} checks passed`);
} finally {
  globalThis.BroadcastChannel = broadcastChannel;
  await rm(workspace, { recursive: true, force: true });
}
