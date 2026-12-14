/**
 * 2026-11-16 — GRAFIKEN IM ZAPIS (`library/visual.ts`, `library/visuals/Visuals.tsx`), ohne Browser geprüft:
 *
 *   1. Der Leser: ein Zaun bleibt ein Block (nichts darin wird Absatz, Liste oder Überschrift), ein Zaun ohne Ende reicht bis
 *      zum Schluss, Tabellen mit Kopf und Ausrichtung, Zellen sind Zapis (Wzory, Verweise), `\|` in einer Zelle.
 *   2. Diagramme: Arten und ihre Namen, Zahlen wie Menschen sie schreiben (1 234,5 · 12 % · −3), Trenner, Lücken, Warnungen
 *      statt Abbruch, die Grenzen (acht Reihen, drei bei Punkten).
 *   3. Funktionen, Schema, Baum, Zeitleiste: was gelesen wird und was gewarnt wird; die Schichten eines Schemas (Kreise).
 *   4. Klartext (Suche, Auszüge, MCP): eine Grafik in Worten, eine Tabelle Zeile für Zeile, Code, wie er ist.
 *   5. Gezeichnet (renderToStaticMarkup): eine Tabelle, Code, und eine Grafik im Zapis — überall, wo `Blocks` zeichnet.
 *   6. „Wstaw grafikę": das Beispiel jeder Art liest sich ohne Warnung und steht als eigener Absatz.
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-visual-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as V from '${app}library/visual';
export { insertBlock } from '${app}library/VisualInsert';
export { layers, niceTicks } from '${app}library/visuals/Visuals';
export * as PL from '${app}library/plotLayout';
export { fencedVisualWarnings } from '${app}library/visualLint';
export { default as Visual } from '${app}library/visuals/Visuals';
export { parseMarkup, plainText, citedKeys, unknownColors, TEXT_COLORS } from '${app}library/libraryMarkup';
export { slideLintOf } from '${app}cogita/slideLint';
export { Blocks } from '${app}library/markupView';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic',
  nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  loader: { '.css': 'empty' }, logLevel: 'error'
});

/* Der Speicher der Bibliothek horcht sonst auf andere Tabs — und hält den Prozess offen. */
globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const { V } = m;
  const F = '```';

  /* -- 1. Der Leser ---------------------------------------------------------------------------------------- */
  {
    const blocks = m.parseMarkup(`Wstęp.\n\n${F}chart Ludność\n## nie nagłówek\n- nie lista\n| Rok | A |\n| 2020 | 1 |\n${F}\n\nKoniec.`);
    assert.deepEqual(blocks.map((b) => b.t), ['p', 'fence', 'p']);
    assert.equal(blocks[1].lang, 'chart');
    assert.equal(blocks[1].info, 'Ludność');
    assert.equal(blocks[1].body, '## nie nagłówek\n- nie lista\n| Rok | A |\n| 2020 | 1 |');
    ok('a fence stays one block: nothing inside becomes a heading, list or table; lang and title from its first line');
    const open = m.parseMarkup(`Tekst\n${F}plot\ny = x`);
    assert.deepEqual(open.map((b) => b.t), ['p', 'fence']);
    assert.equal(open[1].body, 'y = x');
    ok('a fence without its end reaches to the end of the text (as while typing)');
    const tilde = m.parseMarkup('~~~~python\nprint(1)\n~~~~');
    assert.equal(tilde[0].t, 'fence'); assert.equal(tilde[0].lang, 'python');
    ok('~~~ fences too; another language is code');
    const table = m.parseMarkup('| Pojęcie | Wzór |\n|:--|--:|\n| pole koła | $\\pi r^2$ |\n| a \\| b | [[słowo|@x]] |');
    assert.equal(table[0].t, 'table');
    assert.deepEqual(table[0].align, ['left', 'right']);
    assert.equal(table[0].head.length, 2);
    assert.equal(table[0].rows[0][1][0].t, 'math');
    assert.equal(table[0].rows[1][0][0].v, 'a | b');
    assert.equal(table[0].rows[1][1][0].t, 'ref');
    assert.deepEqual(m.citedKeys('| a | [[b|@klucz]] |\n| c | d |'), ['klucz']);
    ok('a table: header from the |---| line, alignment, cells are markup (formulas, references), \\| inside a cell, references counted');
    assert.deepEqual(m.parseMarkup('| tylko jedna linia').map((b) => b.t), ['p']);
    assert.deepEqual(m.parseMarkup('Zdanie\n| ciąg dalszy').map((b) => b.t), ['p']);
    ok('one line with | or a | inside a paragraph stays text');
    const inQuote = m.parseMarkup(`::: details Dowód\n${F}tree\nA\n  B\n${F}\n:::`);
    assert.equal(inQuote[0].t, 'details'); assert.equal(inQuote[0].c[0].t, 'fence');
    ok('a graphic inside a fold (::: details) is read there');
  }

  /* -- 2. Diagramme ------------------------------------------------------------------------------------------ */
  {
    assert.equal(V.numberOf('1 234,5'), 1234.5);
    assert.equal(V.numberOf('1.234,5'), 1234.5);
    assert.equal(V.numberOf('12 %'), 12);
    assert.equal(V.numberOf('−3'), -3);
    assert.equal(V.numberOf('2.5', false), 2.5);
    assert.equal(V.numberOf('abc'), null);
    assert.deepEqual(V.rangeOf('-3..3'), [-3, 3]);
    assert.deepEqual(V.rangeOf('10 do 0'), [0, 10]);
    ok('numbers as people write them (1 234,5 · 1.234,5 · 12 % · −3) and ranges (-3..3, „10 do 0")');
    const c = V.readVisual('wykres', 'Ludność', 'type: linia\ny: mln\n| Rok | Polska | Czechy |\n|---|---|---|\n| 1950 | 25,0 | 8,9 |\n| 1990 | 38,1 | |\n| 2020 | 38,3 | 10,7 |');
    assert.equal(c.warnings.length, 0, c.warnings.join('; '));
    assert.equal(c.visual.kind, 'chart'); assert.equal(c.visual.type, 'line');
    assert.deepEqual(c.visual.series, ['Polska', 'Czechy']);
    assert.deepEqual(c.visual.rows.map((r) => r.at), [1950, 1990, 2020]);
    assert.deepEqual(c.visual.rows[1].values, [38.1, null]);
    ok('a chart: Polish names (wykres, linia), a separator row skipped, decimal commas, an empty cell is a gap, years as numbers');
    const csv = V.readVisual('chart', '', 'Owoc,Kg\njabłka,2.5\ngruszki,3');
    assert.deepEqual(csv.visual.rows.map((r) => r.values[0]), [2.5, 3]);
    const semi = V.readVisual('chart', '', 'Owoc;Kg\njabłka;2,5');
    assert.deepEqual(semi.visual.rows[0].values, [2.5]);
    ok('separators: with "," decimals are dots; with ";" (or | or tab) the comma is decimal');
    const bad = V.readVisual('chart', '', 'type: tort\n| x | a |\n| p | 1 |\n| q | dużo |');
    assert.equal(bad.visual.type, 'bar');
    assert.equal(bad.warnings.length, 2);
    assert.deepEqual(bad.visual.rows[1].values, [null]);
    ok('mistakes warn and the rest is drawn: unknown type → columns, a word instead of a number → empty');
    const many = V.readVisual('chart', '', `| x |${' s |'.repeat(10)}\n| a |${' 1 |'.repeat(10)}`);
    assert.equal(many.visual.series.length, V.MAX_SERIES);
    const dots = V.readVisual('chart', '', 'type: scatter\n| x | a | b | c | d |\n| 1 | 1 | 2 | 3 | 4 |');
    assert.equal(dots.visual.series.length, V.MAX_SCATTER_SERIES);
    const dotsBad = V.readVisual('chart', '', 'type: scatter\n| x | a |\n| jeden | 1 |');
    assert.equal(dotsBad.visual, null);
    ok('limits: eight series (the checked palette), three for points; points need numbers in the first column');
    assert.equal(V.readVisual('chart', '', 'type: bar').visual, null);
    ok('no data: nothing drawn, said why');
  }

  /* -- 3. Funktionen, Schema, Baum, Zeitleiste ---------------------------------------------------------------- */
  {
    const p = V.readVisual('plot', 'Ruch', 'y = x^2\nf(x) = sin(x)\nx: 0..5 czas [s]\ny: -1..30\npoint: 2, 4 tu');
    assert.equal(p.warnings.length, 0, p.warnings.join('; '));
    assert.deepEqual(p.visual.xRange, [0, 5]); assert.deepEqual(p.visual.yRange, [-1, 30]);
    assert.equal(p.visual.x, 'czas [s]');
    assert.deepEqual(p.visual.functions.map((f) => f.expr), ['x^2', 'sin(x)']);
    assert.deepEqual(p.visual.points, [{ x: 2, y: 4, label: 'tu' }]);
    ok('a plot: functions (y = …, f(x) = …), x range with its axis name, y range, a labelled point');
    assert.equal(V.readVisual('plot', '', 'x: 0..1').visual, null);
    ok('a plot with nothing to draw says so');

    const d = V.readVisual('diagram', '', 'direction: right\nświatło -> chlorofil: pochłania\nCO2[dwutlenek węgla] -> glukoza\nA -> B -> C\nA ..> C\nX <- Y\nsam');
    assert.equal(d.warnings.length, 0, d.warnings.join('; '));
    assert.equal(d.visual.direction, 'right');
    assert.equal(d.visual.nodes.find((n) => n.id === 'CO2').label, 'dwutlenek węgla');
    assert.deepEqual(d.visual.edges.map((e) => `${e.from}>${e.to}:${e.style}${e.label === '' ? '' : `:${e.label}`}`),
      ['światło>chlorofil:arrow:pochłania', 'CO2>glukoza:arrow', 'A>B:arrow', 'B>C:arrow', 'A>C:dashed', 'Y>X:arrow']);
    assert.ok(d.visual.nodes.some((n) => n.id === 'sam'));
    ok('a diagram: labelled arrows, id[long text], chains, dashed, reversed, a lone box, direction');
    const rows = m.layers({ nodes: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })), edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }, { from: 'a', to: 'd' }].map((e) => ({ ...e, label: '', style: 'arrow' })) });
    assert.deepEqual(rows.map((r) => r.length), [1, 2, 1]);
    assert.equal(rows[0][0], 'a');
    ok('layers: each box below its deepest source; a cycle is broken at its back edge (no endless loop)');
    const tr = V.readVisual('tree', 'Części mowy', 'Części mowy\n  Odmienne\n    rzeczownik\n  - Nieodmienne\n    spójnik\n    rzeczownik');
    assert.equal(tr.visual.tree, true);
    assert.equal(tr.visual.nodes.length, 6);
    assert.deepEqual(tr.visual.edges.map((e) => `${e.from}>${e.to}`), ['Części mowy>Odmienne', 'Odmienne>rzeczownik', 'Części mowy>Nieodmienne', 'Nieodmienne>spójnik', 'Nieodmienne>rzeczownik#6']);
    ok('a tree from indentation (with "- "), the same word twice is two boxes');
    const tl = V.readVisual('oś-czasu', '', 'title: Bosko\n1815: narodziny\n1859–1888 — Zgromadzenie\nXIV w.: coś\nbez daty');
    assert.equal(tl.visual.title, 'Bosko');
    assert.deepEqual(tl.visual.items.map((i) => i.when), ['1815', '1859–1888', 'XIV w.']);
    assert.equal(tl.warnings.length, 1);
    ok('a timeline: dates as written (ranges, centuries), "—" or ":", a line without a date warns');
    assert.deepEqual(m.niceTicks(0, 38.3, 4), [0, 10, 20, 30, 40]);
    ok('axis ticks: 1, 2, 5 × 10ⁿ, rounded outwards');
  }

  /* -- 3b. 2026-12-10 — ```plot: Schritt, Gitter, Geometrie im Import ------------------------------------------- */
  {
    const { PL } = m;
    const s = V.readVisual('plot', '', 'y = min(2*x, 10)\nx: 0..10 czas [s] step 2\ny: 0..12 prędkość [m/s] krok 3\ngrid: off');
    assert.equal(s.warnings.length, 0, s.warnings.join('; '));
    assert.deepEqual([s.visual.xRange, s.visual.x, s.visual.xStep, s.visual.yRange, s.visual.y, s.visual.yStep, s.visual.grid], [[0, 10], 'czas [s]', 2, [0, 12], 'prędkość [m/s]', 3, false]);
    const only = V.readVisual('plot', '', 'y = x\nx: step 0,5\ngrid: tak');
    assert.deepEqual([only.warnings, only.visual.xRange, only.visual.xStep, only.visual.x, only.visual.grid], [[], [-5, 5], 0.5, 'x', true]);
    const old = V.readVisual('plot', '', 'y = x\nx: -3..3\ny: wartość');
    assert.deepEqual([old.warnings, old.visual.xStep, old.visual.yStep, old.visual.grid, old.visual.y], [[], null, null, true, 'wartość']);
    ok('axis lines: range, title with unit and "step N" (also krok, decimal comma, step alone); grid: off|tak; old axis lines read as before');
    const bad = V.readVisual('plot', '', 'y = x\nx: 0..10 step zero\ngrid: może\ny: 0..1000 step 1');
    assert.equal(bad.warnings.length, 3, bad.warnings.join('; '));
    assert.deepEqual([bad.visual.xStep, bad.visual.grid, bad.visual.yStep, bad.visual.xRange], [null, true, null, [0, 10]]);
    ok('a step that is no number, an unknown grid word and a step giving over 60 ticks warn (and fall back)');
    /* 2026-12-10 — `data:` / `pointer:` (auch dane/wskaźnik); ohne sie `null` = wie der Ort will (Frage: aus, Folie: an). */
    const sw = V.readVisual('plot', '', 'f(x) = 40 + 10*x\ndata: on\nwskaźnik: off');
    assert.deepEqual([sw.warnings, sw.visual.data, sw.visual.pointer, sw.visual.functions[0].name], [[], true, false, 'f(x)']);
    assert.deepEqual([old.visual.data, old.visual.pointer], [null, null]);
    const swBad = V.readVisual('plot', '', 'y = x\npointer: może');
    assert.deepEqual([swBad.warnings.length, swBad.visual.pointer], [1, null]);
    ok('plot switches data: on|off and pointer: on|off (also dane, wskaźnik); unset = decided by the place; an unknown word warns');
    assert.deepEqual(PL.stepTicks(0, 10, 2), [0, 2, 4, 6, 8, 10]);
    assert.deepEqual(PL.stepTicks(-1.5, 1.4, 0.5), [-1.5, -1, -0.5, 0, 0.5, 1]);
    assert.deepEqual(PL.stepTicks(0.1, 0.35, 0.1), [0.1, 0.2, 0.3]);
    assert.equal(PL.stepTicks(0, 100, 1), null);
    const f = PL.plotFrame(s.visual, 640, PL.plotSamples(s.visual).samples, String);
    assert.deepEqual([f.xTicks, f.yTicks, f.lo, f.hi], [[0, 2, 4, 6, 8, 10], [0, 3, 6, 9, 12], 0, 12]);
    const auto = V.readVisual('plot', '', 'y = x^2\nx: 0..3\ny: step 4').visual;
    const fa = PL.plotFrame(auto, 640, PL.plotSamples(auto).samples, String);
    assert.deepEqual([fa.lo, fa.hi, fa.yTicks], [0, 12, [0, 4, 8, 12]]);
    const nice = PL.plotFrame(old.visual, 640, PL.plotSamples(old.visual).samples, String);
    assert.deepEqual(nice.xTicks, [-3, -2, -1, 0, 1, 2, 3]);
    ok('ticks: every multiple of the step in the range (no float noise); without a y range rounded out to the step; without a step 1-2-5 ticks as before');

    const issues = (body) => PL.plotIssues(V.readVisual('plot', '', body).visual).map((i) => i.key);
    assert.deepEqual(issues('y = x\nx: 0..10\ny: 0..10\npoint: 12, 5 za daleko\npoint: 5, -3'), ['pointOutside', 'pointOutside']);
    assert.deepEqual(issues('y = x\nx: 0..10\ny: 0..10\npoint: 5, 5 pierwszy punkt\npoint: 5.3, 5.1 drugi punkt'), ['labelsOverlap', 'labelOnPoint']);
    assert.deepEqual(issues('y = x\nx: 0..10\ny: 0..10\npoint: 5, 10 szczyt'), ['labelCut']);
    assert.deepEqual(issues(`y = x\nx: 0..10\ny: 0..10\npoint: 1, 5 ${'bardzo długi opis '.repeat(5)}`), ['labelCut']);
    assert.deepEqual(issues('y = x\nx: 0..10 step 0.25'), ['ticksCrowded']);
    assert.deepEqual(issues('y = x +\nx: 0..10'), ['badExpr']);
    assert.deepEqual(issues('y = min(2*x, 10)\nx: 0..10 czas [s]\ny: 0..12 prędkość [m/s]\npoint: 5, 10 koniec przyspieszania\npoint: 2, 4 start'), []);
    const which = PL.plotIssues(V.readVisual('plot', '', 'y = x\nx: 0..10\ny: 0..10\npoint: 4, 5 lewy\npoint: 4.7, 5 praw').visual);
    assert.ok(which.some((i) => i.key === 'labelsOverlap' && i.params.width === 320) && !which.some((i) => i.params.width === 640), JSON.stringify(which));
    ok('geometry: points outside the range, overlapping labels, a label on another point, labels cut at the top or the side, crowded step ticks, a broken function — a clean plot says nothing; phone width (320 px) is checked too');

    /* Die Beispiele in templates/cogita/grafiki-AI.md und „Wstaw grafikę" haben keine Geometrie-Probleme. */
    const { readFile } = await import('node:fs/promises');
    const guide = await readFile(join(process.cwd(), '../templates/cogita/grafiki-AI.md'), 'utf8');
    const fences = [...guide.matchAll(/^```plot([^\n]*)\n([\s\S]*?)^```/gm)];
    assert.ok(fences.length >= 2);
    for (const [, info, body] of fences) {
      const r = V.readVisual('plot', info, body);
      assert.deepEqual([r.warnings, PL.plotIssues(r.visual).map((i) => `${i.key} ${JSON.stringify(i.params)}`)], [[], []], body);
    }
    /* 2026-12-14 — auch jedes ```chart des Leitfadens liest sich ohne Warnung. */
    const charts = [...guide.matchAll(/^```chart([^\n]*)\n([\s\S]*?)^```/gm)];
    assert.ok(charts.length >= 6, String(charts.length));
    for (const [, info, body] of charts) assert.deepEqual(V.readVisual('chart', info, body).warnings, [], body);
    const tpl = V.visualTemplate('plot').split('\n');
    assert.deepEqual(PL.plotIssues(V.readVisual('plot', '', tpl.slice(1, -1).join('\n')).visual), []);
    ok('every ```plot in the AI guide and the "Wstaw grafikę" example passes the geometry check');

    const text = `Wstęp.\n\n${F}plot Ruch\ny = x\nx: 0..10\ny: 0..10\npoint: 12, 3 poza\n${F}\n\n${F}python\nprint(1)\n${F}\n\n::: details Więcej\n${F}chart\ntype: tort\n| x | a |\n| p | 1 |\n${F}\n:::`;
    const lint = m.fencedVisualWarnings(text);
    assert.deepEqual(lint.map((w) => [w.kind, w.title]), [['plot', 'Ruch'], ['chart', '']], JSON.stringify(lint));
    assert.ok(lint[0].text.includes('poza') && lint[1].text.includes('tort'));
    assert.deepEqual(m.fencedVisualWarnings(`${F}plot\ny = {a}*x\npoint: {a}, 1 a\n${F}`, true), []);
    const slide = m.slideLintOf({ kinds: [], entities: [{ id: 'e1', kinds: ['k'], data: { tytul: 'Wykres', tekst: text } }] }, () => [], 'pl');
    assert.equal(slide.filter((w) => w.includes('„Wykres”')).length, 2, slide.join('\n'));
    ok('the import lints every graphic in a text (also inside ::: details), code stays silent; generator placeholders are skipped; slideLintOf reports them per entry');
  }

  /* -- 3c. 2026-12-14 — ```chart für Messgeräte: data/pointer, Achsen, viele Zeilen, Bezugslinien, Unsicherheit, Band ------- */
  {
    const { PL } = m;
    const plain = V.readVisual('chart', '', '| Rok | A |\n| 2020 | 1 |\n| 2021 | 2 |').visual;
    assert.deepEqual([plain.data, plain.pointer, plain.markers, plain.xRange, plain.yRange, plain.xStep, plain.yStep, plain.refs, plain.bands, plain.rows[0].errors],
      [true, 'on', null, null, null, null, null, [], [], [null]]);
    ok('a chart without the new keys reads as before: data and pointer on, automatic markers, no ranges, no lines, no errors');
    const sw = V.readVisual('chart', '', 'data: off\nwskaźnik: krzyżyk\nmarkers: on\n| x | a |\n| 1 | 1 |\n| 2 | 2 |');
    assert.deepEqual([sw.warnings, sw.visual.data, sw.visual.pointer, sw.visual.markers], [[], false, 'crosshair', true]);
    assert.equal(V.readVisual('chart', '', 'pointer: off\n| x | a |\n| 1 | 1 |').visual.pointer, 'off');
    const swBad = V.readVisual('chart', '', 'data: może\npointer: lupa\nmarkers: chyba\n| x | a |\n| 1 | 1 |');
    assert.equal(swBad.warnings.length, 3, swBad.warnings.join('; '));
    assert.ok(swBad.warnings[1].includes('crosshair'), swBad.warnings[1]);
    assert.deepEqual([swBad.visual.data, swBad.visual.pointer, swBad.visual.markers], [true, 'on', null]);
    ok('chart switches: data on|off, pointer on|off|crosshair (also wskaźnik: krzyżyk), markers on|off; unknown words warn and keep the default');

    /* Ein Massenspektrum mit 120 Punkten: Zahlen in der ersten Spalte, feste Achsen mit Schritt. */
    const spectrum = ['type: line', 'x: 10..130 m/z step 10', 'y: 0..100 intensywność [%] step 20', '| m/z | I |', ...Array.from({ length: 120 }, (_x, i) => `| ${10 + i} | ${(Math.round(100 * Math.exp(-(((i - 60) / 8) ** 2)) * 10) / 10).toString().replace('.', ',')} |`)].join('\n');
    const sp = V.readVisual('chart', 'Widmo', spectrum);
    assert.deepEqual(sp.warnings, []);
    assert.deepEqual([sp.visual.rows.length, sp.visual.xRange, sp.visual.xStep, sp.visual.x, sp.visual.yRange, sp.visual.yStep, sp.visual.y, V.chartNumericX(sp.visual)],
      [120, [10, 130], 10, 'm/z', [0, 100], 20, 'intensywność [%]', true]);
    assert.ok(sp.visual.rows.length > V.LINE_MARKERS_UP_TO && sp.visual.markers === null);
    ok('a 120-point spectrum: real x scale, fixed ranges with steps and labels, no warning; above 24 rows a line has no markers unless markers: on');
    const long = (k, type = 'line', first = (i) => String(i)) => V.readVisual('chart', '', [`type: ${type}`, '| x | a |', ...Array.from({ length: k }, (_x, i) => `| ${first(i)} | ${i} |`)].join('\n'));
    const l400 = long(450);
    assert.deepEqual([l400.visual.rows.length, l400.warnings.length], [400, 1]);
    assert.deepEqual([long(300).visual.rows.length, long(300).warnings], [300, []]);
    const bars = long(300, 'bar');
    assert.deepEqual([bars.visual.rows.length, bars.warnings.length], [200, 1]);
    const words = long(300, 'line', (i) => `w${i}`);
    assert.deepEqual([words.visual.rows.length, words.warnings.length], [200, 1]);
    ok('rows: a line over numbers up to 400 (more: first 400 + warning); other charts and lines over words keep 200');
    const ignored = V.readVisual('chart', '', 'type: hbar\nx: 0..10\ny: 0..5\n| k | a |\n| p | 1 |');
    assert.equal(ignored.warnings.length, 2, ignored.warnings.join('; '));
    assert.deepEqual([ignored.visual.xRange, ignored.visual.yRange], [null, null]);
    const fine = V.readVisual('chart', '', 'type: line\nx: 0..100 step 1\n| x | a |\n| 0 | 1 |\n| 100 | 2 |');
    assert.deepEqual([fine.warnings.length, fine.visual.xStep], [1, null]);
    const bad = V.readVisual('chart', '', 'x: 3..\ny: 0..10 step zero\n| x | a |\n| 1 | 1 |');
    assert.equal(bad.warnings.length, 2, bad.warnings.join('; '));
    ok('axis lines like ```plot: a range where it cannot work (x of columns, hbar) warns and is dropped; too fine a step and a broken range or step warn');

    /* Titrationskurve: vline am Äquivalenzpunkt, hline bei pH 7 — auch unter der Tabelle. */
    const titr = V.readVisual('chart', 'Miareczkowanie', 'type: line\nx: objętość NaOH [ml]\ny: 0..14 pH step 2\nvline: 25 punkt równoważnikowy\n| V | pH |\n| 0 | 1 |\n| 20 | 2 |\n| 24 | 3 |\n| 25 | 7 |\n| 26 | 11 |\n| 40 | 12,5 |\nhline: 7 obojętny\nhline: 8,2 fenoloftaleina');
    assert.deepEqual(titr.warnings, []);
    assert.deepEqual(titr.visual.refs, [{ axis: 'x', at: 25, label: 'punkt równoważnikowy' }, { axis: 'y', at: 7, label: 'obojętny' }, { axis: 'y', at: 8.2, label: 'fenoloftaleina' }]);
    assert.equal(titr.visual.rows.length, 6);
    const refBad = V.readVisual('chart', '', 'hline: wysoko\nvline: 3 x\n| k | a |\n| p | 1 |');
    assert.equal(refBad.warnings.length, 2, refBad.warnings.join('; '));
    assert.deepEqual(refBad.visual.refs, []);
    const refShare = V.readVisual('chart', '', 'type: share\nhline: 3 x\n| k | a |\n| p | 1 |');
    assert.deepEqual([refShare.warnings.length, refShare.visual.refs], [1, []]);
    ok('hline/vline: number (decimal comma) then label, also below a | table; no number warns; vline needs a numeric x, hline a vertical chart');

    /* Unsicherheit: Spalte ±Reihe oder Zelle „3,1 ± 0,2". */
    const err = V.readVisual('chart', 'Gęstość', '| Próbka | ρ | ±ρ | m |\n| A | 3,1 ± 0,2 | | 5 +- 1 |\n| B | 2,8 | 0,3 | 4 |\n| C | 2,5 | | 3 +/- 0,5 |');
    assert.deepEqual(err.warnings, []);
    assert.deepEqual(err.visual.series, ['ρ', 'm']);
    assert.deepEqual(err.visual.rows.map((r) => [r.values, r.errors]), [[[3.1, 5], [0.2, 1]], [[2.8, 4], [0.3, null]], [[2.5, 3], [null, 0.5]]]);
    const errBad = V.readVisual('chart', '', '| k | a | ±b |\n| p | 1 ± x | 2 |\n| q | 2 ± -1 | |');
    assert.equal(errBad.warnings.length, 3, errBad.warnings.join('; '));
    assert.deepEqual(errBad.visual.rows.map((r) => [r.values[0], r.errors[0]]), [[1, null], [2, null]]);
    const errStack = V.readVisual('chart', '', 'type: stacked\n| k | a |\n| p | 1 ± 0,1 |');
    assert.equal(errStack.warnings.length, 1);
    ok('uncertainty: a ±series column or "3,1 ± 0,2" / "+-" / "+/-" in a cell; an unknown ±column, a non-number or negative error warn; stacked warns (not drawn)');

    const band = V.readVisual('chart', '', 'type: line\nband: średnia dolna granica górna granica\n| t | średnia | dolna granica | górna granica | inna |\n| 1 | 5 | 4 | 6 | 1 |\n| 2 | 6 | 5 | 7 | 2 |');
    assert.deepEqual([band.warnings, band.visual.bands], [[], [{ series: 0, lower: 1, upper: 2 }]]);
    assert.deepEqual([...V.chartBoundOnly(band.visual)], [1, 2]);
    assert.deepEqual(V.readVisual('chart', '', 'type: line\nband: średnia; dolna granica; górna granica\n| t | średnia | dolna granica | górna granica |\n| 1 | 5 | 4 | 6 |').visual.bands, [{ series: 0, lower: 1, upper: 2 }]);
    const bandBad = V.readVisual('chart', '', 'type: line\nband: a b zzz\n| t | a | b | c |\n| 1 | 1 | 2 | 3 |');
    assert.deepEqual([bandBad.warnings.length, bandBad.visual.bands], [1, []]);
    assert.equal(V.readVisual('chart', '', 'type: bar\nband: a b c\n| t | a | b | c |\n| 1 | 1 | 2 | 3 |').warnings.length, 1);
    ok('band: three series names (with spaces, or separated by ; or |); the bounds are hidden as lines; unknown names or a non-line chart warn');

    /* Das Fadenkreuz rundet auf ein Fünftel des Strichabstands. */
    assert.deepEqual(PL.snapToTick(3.17, 1), { value: 3.2, digits: 1 });
    assert.deepEqual(PL.snapToTick(47.3, 10), { value: 48, digits: 0 });
    assert.deepEqual(PL.snapToTick(0.0123, 0.05), { value: 0.01, digits: 2 });
    assert.deepEqual(PL.snapToTick(7.13, 1.25), { value: 7.25, digits: 2 });
    assert.deepEqual(PL.snapToTick(-0.04, 1), { value: 0, digits: 1 });
    ok('crosshair: the cursor position rounded to tick step / 5 (3.17 at step 1 → 3.2; 47.3 at step 10 → 48), with as many decimals as that fifth');

    /* Klartext und Tabelle: ohne Daten nur Titel, Achsen, Reihen; Bezugslinien immer; „3,1 ± 0,2". */
    const hidden = m.plainText(`${F}chart Widmo\ndata: off\ntype: line\nx: m/z\ny: intensywność\nhline: 50 połowa\n| m/z | I |\n| 10 | 1 |\n| 11 | 2 |\n${F}`);
    assert.ok(hidden.includes('Widmo') && hidden.includes('oś x: m/z') && hidden.includes('oś y: intensywność') && hidden.includes('Serie: I') && hidden.includes('połowa: y = 50'), hidden);
    assert.ok(!hidden.includes('10 | 1'), hidden);
    const shown = m.plainText(`${F}chart\n| k | a |\n| p | 3,1 ± 0,2 |\n${F}`);
    assert.ok(shown.includes('p | 3.1 ± 0.2'), shown);
    const label = (s) => s;
    const html = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: 'Gęstość', body: '| Próbka | ρ | ±ρ |\n| A | 3,1 ± 0,2 |  |\n| B | 2,8 | 0,3 |', label }));
    assert.ok(html.includes('<td class="vz-num">3,1 ± 0,2</td>') && html.includes('<td class="vz-num">2,8 ± 0,3</td>') && !html.includes('±ρ'), html);
    const noData = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: 'X', body: 'data: off\npointer: crosshair\n| k | a |\n| p | 1 |', label }));
    assert.ok(!noData.includes('data-visual-data') && !noData.includes('vz-num'), noData);
    const hbar = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: 'X', body: 'type: hbar\ndata: off\npointer: off\n| k | a |\n| p | 17 |', label }));
    assert.ok(!hbar.includes('17') && !hbar.includes('title='), hbar);
    const old = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: 'Owoce', body: '| Owoc | 2023 | 2024 |\n| jabłka | 2 | 3 |\n| gruszki | 1 | 2 |', label }));
    assert.ok(old.includes('data-visual-data=""') && old.includes('<td class="vz-num">3</td>') && !old.includes('±'), old);
    ok('drawn: the data table shows "3,1 ± 0,2" (no column ±ρ); data: off has no table; hbar with data/pointer off shows no value and no title; an old chart keeps its table');

    /* Der Import meldet kaputte Bezugslinien, Unsicherheiten und Bänder. */
    const lint = m.fencedVisualWarnings(`${F}chart Zły\ntype: line\nhline: wysoko\nband: a b\npointer: lupa\n| x | a | ±zz |\n| 1 | 1 ± x | 1 |\n| 2 | 2 | |\n${F}`);
    assert.equal(lint.length, 5, JSON.stringify(lint));
    ok('the import lints malformed hline, band, pointer, ±column and error cells');
  }

  /* -- 4. Klartext ---------------------------------------------------------------------------------------------- */
  {
    const plain = m.plainText(`Przed.\n\n${F}chart Owoce\n| Owoc | kg |\n| jabłka | 2 |\n${F}\n\n| a | b |\n|---|---|\n| $x^2$ | c |\n\n${F}diagram\nA -> B: daje\n${F}\n\n${F}python\nprint(1)\n${F}`);
    assert.ok(plain.includes('Wykres: Owoce'), plain);
    assert.ok(plain.includes('jabłka | 2'), plain);
    assert.ok(plain.includes('a | b'), plain);
    assert.ok(plain.includes('A → B (daje)'), plain);
    assert.ok(plain.includes('print(1)'), plain);
    ok('plain text (search, excerpts, MCP): a graphic in words, a table row by row, code as written');
  }

  /* -- 5. Gezeichnet ------------------------------------------------------------------------------------------- */
  {
    const look = { get: () => undefined, byKey: () => undefined };
    const html = m.renderToStaticMarkup(m.createElement(m.Blocks, { blocks: m.parseMarkup(`| a | b |\n|---|--:|\n| **1** | $x$ |\n\n${F}python\nprint(1)\n${F}`), look, notes: null, prefix: 'p-' }));
    assert.ok(html.includes('<table class="lib-table">'), html);
    assert.ok(html.includes('<th>a</th>') && html.includes('class="is-right"') && html.includes('<strong>1</strong>'), html);
    assert.ok(html.includes('<pre class="lib-code" data-code-lang="python"><code>print(1)</code></pre>'), html);
    ok('drawn by Blocks (every markup text): a table with its header and alignment, code as code');
    const label = (s) => s;
    const chart = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: 'Owoce', body: '| Owoc | 2023 | 2024 |\n| jabłka | 2 | 3 |\n| gruszki | 1 | 2 |', label }));
    assert.ok(chart.includes('data-visual="chart-bar"') && chart.includes('data-visual-legend="2"') && chart.includes('data-visual-data=""'), chart);
    assert.ok(chart.includes('<td class="vz-num">3</td>'), chart);
    ok('a chart: figure with its title, a legend from two series, the data table');
    const broken = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'chart', info: '', body: 'type: bar', label }));
    assert.ok(broken.includes('vz-broken') && broken.includes('data-visual-warn="1"'), broken);
    ok('nothing to draw: the fence text and why');
    const tl = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'timeline', info: '', body: '1815: narodziny\n1841: święcenia', label }));
    assert.ok(tl.includes('data-visual-moment="1"') && tl.includes('narodziny'), tl);
    const dg = m.renderToStaticMarkup(m.createElement(m.Visual, { lang: 'diagram', info: '', body: 'A -> B\nA -> C', label }));
    assert.ok(dg.includes('data-visual-layer="1"') && (dg.match(/data-visual-node=/g) ?? []).length === 3, dg);
    ok('a timeline and a diagram: dates in order, boxes in layers');
  }

  /* -- 6. Wstaw grafikę ------------------------------------------------------------------------------------------ */
  {
    for (const kind of [...V.VISUAL_KINDS]) {
      const text = V.visualTemplate(kind);
      const blocks = m.parseMarkup(text);
      assert.equal(blocks.length, 1, kind);
      const read = V.readVisual(blocks[0].lang, blocks[0].info, blocks[0].body);
      assert.equal(read.warnings.length, 0, `${kind}: ${read.warnings.join('; ')}`);
      assert.notEqual(read.visual, null, kind);
    }
    assert.equal(m.parseMarkup(V.visualTemplate('table'))[0].t, 'table');
    ok('every example of "Wstaw grafikę" reads without a warning');
    const put = m.insertBlock('Pierwszy akapit.\nDrugi', 'XX', 16);
    assert.equal(put.text, 'Pierwszy akapit.\n\nXX\n\nDrugi');
    assert.equal(m.insertBlock('', 'XX').text, 'XX\n');
    ok('inserted as its own paragraph at the caret (empty lines around it)');
  }
  {
    /* 2026-11-21 — farbiger Text: [Wörter]{.red}. */
    const [p] = m.parseMarkup('Woda [na **słońcu**]{.orange} i [x]{.big .blue} oraz [y]{.rot}, a [link](https://a.pl) zostaje.');
    const colors = p.c.filter((i) => i.t === 'color').map((i) => [i.color, i.c.map((x) => x.t).join('+')]);
    assert.deepEqual(colors, [['orange', 'text+b'], ['blue', 'text'], ['rot', 'text']]);
    assert.ok(p.c.some((i) => i.t === 'link'));
    ok('colours: [words]{.red} with markup inside, several classes (the first known), an unknown name kept for the warning; a link stays a link');
    const html = m.renderToStaticMarkup(m.createElement(m.Blocks, { blocks: m.parseMarkup('**[A]{.red}** [B]{.mark} [C]{.rot}'), notes: null }));
    assert.match(html, /<strong><span class="lib-c lib-c-red" data-text-color="red">A<\/span><\/strong>/);
    assert.match(html, /<span class="lib-c lib-c-mark" data-text-color="mark">B<\/span>/);
    assert.ok(!html.includes('rot') && html.includes('C'));
    ok('drawn as a span of the palette (also inside bold, "mark" as highlighter); an unknown colour — the words without colour');
    assert.equal(m.plainText('[Ważne]{.red} zdanie'), 'Ważne zdanie');
    assert.deepEqual([m.unknownColors('[a]{.red} [b]{.rot} [c]{.Blau}'), m.unknownColors('bez koloru')], [['rot', 'blau'], []]);
    const warn = m.slideLintOf({ kinds: [], entities: [{ id: 'e1', kinds: ['k'], data: { tytul: 'Slajd', blocks: [{ type: 'paragraph', text: '[x]{.rot}' }] } }, { id: 'e2', kinds: ['k'], data: { tytul: 'Dobry', blocks: [{ text: '[x]{.green}' }] } }] }, () => [], 'pl');
    assert.equal(warn.length, 1);
    assert.ok(warn[0].includes('.rot') && warn[0].includes('„Slajd”') && warn[0].includes('mark'), warn[0]);
    assert.equal(m.TEXT_COLORS.length, 10);
    ok('plain text drops the colour; the import warns once per entry about a colour that does not exist (with the allowed ones)');
  }
  console.log(`\n${passed} passed, 0 failed`);
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
  process.exit(process.exitCode ?? 0);
}
