/**
 * 2026-12-23 — THE ARCHIVE OF TEXTS (scriptorium/sermons/archive, markup, LaTeX, Lektorium, publishing), without a browser and
 * without the service, on made-up texts:
 *
 *   Markup        `::: pominięte {źródło="@…" powód="…"}` in all its spellings; heading `{strand=…}` and paragraph `{point=…}`
 *                 never shown as words, kept as data attributes
 *   LaTeX         the cover with the series picture, the omission, building blocks inlined (skip and order kept)
 *   Strands       one strand through all days in the order of the tree; the marks editor's setters
 *   Publishing    any kind; a quoted text refused (and taken out when public from before); blocks travel along, quoted ones not
 *   Lektorium     no quoted texts, no blocks; filters by language and strand; the starter set of text types imports
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sermon-archive-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const S = `${app}scriptorium/sermons/`;
await writeFile(entry, `
export * as LM from '${app}library/libraryMarkup';
export * as MV from '${app}library/markupView';
export * as LX from '${app}scriptorium/latex';
export * as SM from '${S}sermonModel';
export * as SR from '${S}strands';
export * as PU from '${S}publish';
export * as RO from '${S}room';
export * as MK from '${S}archive/marks';
export { StrandView } from '${S}archive/StrandView';
export { litDayOf } from '${S}litDayOf';
export { planScriptoriumImport } from '${app}scriptorium/scriptoriumJson';
export * as ST from '${S}stations';
export { entryTitle } from '${app}library/libraryKinds';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
const { LM, MV, LX, SM, SR, PU, RO, MK } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- A store in memory ---------------------------------------------------------------------------------------------------- */
function storeOf(libraryId, outside = null) {
  const list = [];
  const s = {
    libraryId, revision: 1, loaded: true, areaId: 'area', list,
    all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k),
    get: (id) => list.find((e) => e.id === id) ?? outside?.get(id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key) ?? outside?.byKey(key); },
    ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id),
    title: (e) => X.entryTitle(e, s), subscribe: () => () => undefined, openFile: async () => null, texts: () => [],
    put: (inputs, remove = []) => {
      for (const id of remove) { const i = list.findIndex((e) => e.id === id); if (i >= 0) list.splice(i, 1); }
      for (const x of inputs) {
        const was = list.find((e) => e.id === x.id);
        const data = Object.fromEntries(Object.entries(x.data).filter(([, v]) => v !== undefined && v !== ''));
        if (was === undefined) list.push({ id: x.id ?? `n-${list.length}-${libraryId}`, kind: x.kind, ...(x.key === undefined ? {} : { key: x.key }), data, libraryId, updatedAt: '2026-12-01T10:00:00Z' });
        else list[list.indexOf(was)] = { ...was, data };
      }
      s.revision += 1;
      return s;
    }
  };
  return s;
}
const html = (element) => X.renderToStaticMarkup(element);
const blocksHtml = (source, look) => html(X.createElement(MV.Blocks, { blocks: LM.parseMarkup(source), look, notes: null, prefix: 'x-' }));
const dayOf = (date) => X.litDayOf(date);
const nameOf = () => null;

try {
  /* == Markup: the omission ================================================================================================ */
  const library = storeOf('LIB');
  library.put([{ id: 'W1', kind: 'work', key: 'zmyslona', data: { title: 'Zmyślona książka' } }]);
  const spellings = [
    ['pominięte', 'źródło', 'powód'], ['pominiete', 'zrodlo', 'powod'], ['omitted', 'source', 'reason'], ['ausgelassen', 'quelle', 'grund'], ['OMITTED', 'Source', 'Reason']
  ];
  for (const [open, source, reason] of spellings) {
    const md = `Przed.\n\n::: ${open} {${source}="@zmyslona" ${reason}="prawa autorskie"}\nOpis tego, co tu było.\n:::\n\nPo.`;
    const parsed = LM.parseMarkup(md);
    const omitted = parsed.find((b) => b.t === 'omitted');
    ok(omitted !== undefined, `omission: "::: ${open}" opens the block`);
    eq([omitted.source, omitted.sourceText, omitted.reason, LM.plainText(md).includes('Opis tego')], ['zmyslona', '', 'prawa autorskie', true], `omission: ${source}/${reason} read (${open})`);
    eq(parsed.map((b) => b.t), ['p', 'omitted', 'p'], `omission: the paragraphs around it stay (${open})`);
  }
  {
    const md = '::: pominięte {źródło="Kronika parafii, s. 12" powód="za długie"}\nOpis.\n:::';
    const [b] = LM.parseMarkup(md);
    eq([b.t, b.source, b.sourceText, b.reason], ['omitted', '', 'Kronika parafii, s. 12', 'za długie'], 'omission: a source in words, not a key');
    const bare = LM.parseMarkup('::: omitted\nOpis.\n:::')[0];
    eq([bare.t, bare.source, bare.reason], ['omitted', '', ''], 'omission: no attributes at all');
    const nested = LM.parseMarkup('::: details Więcej\n::: pominięte {źródło="@zmyslona"}\nW środku.\n:::\nDalej.\n:::');
    ok(nested.length === 1 && nested[0].t !== 'omitted' && JSON.stringify(nested[0]).includes('"t":"omitted"') && JSON.stringify(nested[0]).includes('Dalej'), 'omission: nested inside a fold, the fold closes at its own :::');
    ok(LM.parseMarkup('::: pominięteX\nA\n:::')[0].t !== 'omitted', 'omission: only the whole word opens it');
    const unclosed = LM.parseMarkup('::: pominięte {powód="x"}\nBez końca.');
    eq([unclosed[0].t, unclosed[0].reason], ['omitted', 'x'], 'omission: unclosed at the end still is one');
    eq(LM.citedKeys('::: pominięte {źródło="@zmyslona"}\nA\n:::'), ['zmyslona'], 'omission: its source counts as cited');
    eq(LM.markupRefs('::: omitted {source=@zmyslona}\nA\n:::').map((r) => r.key), ['zmyslona'], 'omission: its source is a reference (also without quotes)');
    eq(LM.mapRefTokens('A\n\n::: pominięte {źródło="@zmyslona" powód="r"}\nB\n:::', (k) => (k === 'zmyslona' ? 'W1' : k)), 'A\n\n::: pominięte {źródło="@W1" powód="r"}\nB\n:::', 'omission: the source maps between stored id and shown key');
    eq(LM.omissionsIn('x\n\n::: ausgelassen {quelle="@zmyslona" grund="g"}\nOpis.\n:::').map((o) => [o.source, o.reason, o.text]), [['zmyslona', 'g', 'Opis.']], 'omission: omissionsIn lists them');
    const box = blocksHtml('::: pominięte {źródło="@zmyslona" powód="prawa autorskie"}\nOpis tego, co tu było.\n:::', library);
    ok(box.includes('data-markup-omitted') && box.includes('lib-omitted') && box.includes('Pominięte') && box.includes('Opis tego') && box.includes('Zmyślona książka') && box.includes('prawa autorskie'), 'omission: drawn as a box with the description, the source by its name and the reason');
    ok(!box.includes(':::') && !box.includes('źródło='), 'omission: no markup words in the box');
  }

  /* == Markup: attributes are data, not words =========================================================================== */
  {
    const md = '## Słowa Mszy {strand=slowa-mszy}\n\n{point=z3} Akapit z punktem.\n\n### Bez {strand="a b" extra=1}\n\n{point=z4}\n\nZwykły akapit {nie=atrybut} w środku.';
    const parsed = LM.parseMarkup(md);
    const h = parsed.filter((b) => b.t === 'h');
    eq(h.map((b) => [JSON.stringify(b.c).includes('{strand'), b.attrs]), [[false, { strand: 'slowa-mszy' }], [false, { strand: 'a b', extra: '1' }]], 'attrs: heading attributes taken off the words, kept as data');
    const p = parsed.filter((b) => b.t === 'p');
    eq(p[0].attrs, { point: 'z3' }, 'attrs: a leading paragraph marker is data');
    ok(!JSON.stringify(p[0].c).includes('{point'), 'attrs: … and not words');
    ok(JSON.stringify(p[p.length - 1].c).includes('{nie=atrybut}') && p[p.length - 1].attrs === undefined, 'attrs: braces in the middle of a paragraph stay words');
    const plain = LM.plainText(md);
    ok(!plain.includes('{strand') && !plain.includes('{point') && plain.includes('Słowa Mszy') && plain.includes('Akapit z punktem'), 'attrs: plain text without them');
    eq(SR.headingAttrs('Słowa Mszy {strand=slowa-mszy}'), { text: 'Słowa Mszy', attrs: { strand: 'slowa-mszy' } }, 'attrs: the same reading as strands.ts (heading)');
    eq([LM.splitHeadingAttrs('Słowa Mszy {strand=slowa-mszy}').text, LM.splitLeadingAttrs('{point=z3} A').text, LM.splitLeadingAttrs('{point=z3} A').attrs], ['Słowa Mszy', 'A', { point: 'z3' }], 'attrs: … and the paragraph');
    const shown = blocksHtml(md, library);
    ok(shown.includes('data-strand="slowa-mszy"') && shown.includes('data-point="z3"') && shown.includes('data-extra="1"'), 'attrs: drawn as data-* attributes');
    ok(!shown.includes('{strand') && !shown.includes('{point'), 'attrs: never drawn as words');
    ok(!blocksHtml('{onclick=alert(1)} A', library).includes(' onclick='), 'attrs: no event handler through a marker');
  }

  /* == A booklet: strands, blocks, quoted, adapted, fiction ============================================================== */
  const mine = storeOf('MINE', library);
  const picture = { package: 'obrazy/Okładka Adwent.jpg', alt: 'Lampa', caption: 'Lampa w oknie', credit: 'rys. autorka', accent: '#aa3300', focus: { x: 0.5, y: 0.4 } };
  mine.put([
    { id: 'P', kind: 'project', key: 'adwent', data: { title: 'Rozważania adwentowe', kinds: ['devotion'], strands: [{ key: 'slowa', name: 'Słowa Mszy', description: 'Czytania dnia' }, { key: 'mysl', name: 'Myśl dnia' }], picture } },
    /* the nodes stored out of order: the read-through follows the tree, not the list */
    { id: 'N2', kind: 'node', data: { project: 'P', order: 2, title: 'Dzień drugi', text: 'T2' } },
    { id: 'N1', kind: 'node', data: { project: 'P', order: 1, title: 'Dzień pierwszy', text: 'T1' } },
    { id: 'N3', kind: 'node', data: { project: 'P', order: 3, title: 'Dzień trzeci', text: 'T3' } },
    { id: 'T1', kind: 'text', data: { title: 'Iskra', date: '2026-11-30', kinds: ['devotion'], lang: 'pl', plan: [{ id: 'z1', text: 'Myśl', depth: 0 }], body: '## Słowa Mszy {strand=slowa}\n\nCzytanie pierwsze.\n\n## Myśl {strand=mysl}\n\n{point=z1} Myśl pierwsza.' } },
    { id: 'T2', kind: 'text', data: { title: 'Funke', date: '2026-12-01', kinds: ['devotion'], lang: 'de', origin: 'adapted', source: 'Nach einer erfundenen Geschichte.', body: '## Worte {strand=slowa}\n\nLesung zwei.' } },
    { id: 'T3', kind: 'text', data: { title: 'Płomień', date: '2026-12-02', kinds: ['devotion'], lang: 'pl', fiction: 'character', fictionNote: 'Tobiasz jest postacią wymyśloną.', body: '## Słowa Mszy {strand=slowa}\n\nCzytanie trzecie.\n\n### Dopisek\n\nW środku wątku.' } },
    { id: 'Q', kind: 'text', data: { title: 'Cudzy tekst', kinds: ['article'], lang: 'pl', origin: 'quoted', source: 'Z gazety, wymyślonej.', body: 'Tylko do wglądu.' } },
    { id: 'B', kind: 'text', data: { title: 'Modlitwa wspólna', use: 'block', lang: 'pl', plan: [{ id: 't1', text: 'Wstęp', depth: 0 }, { id: 't2', text: 'Prośba', depth: 0 }, { id: 't3', text: 'Amen', depth: 0 }] } },
    { id: 'QB', kind: 'text', data: { title: 'Cudza modlitwa', use: 'block', origin: 'quoted', plan: [{ id: 'q1', text: 'Nie nasza', depth: 0 }] } },
    { id: 'A', kind: 'text', data: {
      title: 'Artykuł o lampie', kinds: ['article'], lang: 'pl',
      plan: [{ id: 'z1', text: 'Początek', depth: 0 }, { id: 'z2', text: '', include: 'B', skip: ['t2'], order: ['t3'] }, { id: 'z3', text: '', include: 'QB' }],
      body: 'Wstęp.\n\n::: pominięte {źródło="@zmyslona" powód="prawa autorskie"}\nTu stał długi cytat o lampie.\n:::\n\nKoniec.'
    } }
  ]);
  const look = mine;

  /* == LaTeX ================================================================================================================= */
  {
    const article = LX.textToLatex(mine.get('A'), look);
    ok(article.includes('\\begin{quote}\\small') && article.includes('\\textsc{Pominięte}') && article.includes('prawa autorskie') && article.includes('Tu stał długi cytat') && article.includes('Zmyślona książka'), 'latex: the omission printed with its label, reason, description and source');
    ok(!article.includes(':::') && !article.includes('źródło='), 'latex: no markup words of the omission');
    const plan = LX.inlinedPlan(mine.get('A'), look).map((p) => [p.id, p.text, p.depth]);
    eq(plan, [['z1', 'Początek', 0], ['z2', 'Modlitwa wspólna', 0], ['z2/t3', 'Amen', 1], ['z2/t1', 'Wstęp', 1], ['z3', 'Cudza modlitwa', 0], ['z3/q1', 'Nie nasza', 1]], 'latex: blocks inlined under their point, order first, skipped left out');
    ok(article.includes('Amen') && !article.includes('Prośba'), 'latex: the printed plan has the block points, not the skipped one');
    ok(article.includes('\\maketitle') && !article.includes('\\begin{titlepage}'), 'latex: without a picture the plain title');
    const day = LX.textToLatex(mine.get('T1'), look);
    ok(day.includes('\\begin{titlepage}') && day.includes('\\IfFileExists{Okladka-Adwent.jpg}{\\includegraphics') && day.includes('Rozważania adwentowe') && day.includes('Lampa w oknie · rys. autorka'), 'latex: a day of a series gets the cover with the series picture, the series title, caption and credit');
    ok(day.includes('\\usepackage{graphicx}'), 'latex: graphicx in the preamble');
    ok(!day.includes('{strand') && !day.includes('{point') && day.includes('Słowa Mszy') && day.includes('Myśl pierwsza'), 'latex: strand headings and point markers without their attributes');
    eq(LX.coverFileName({ package: '', file: { file: 'f', name: 'Zdjęcie łąki.PNG', mime: 'image/png' } }), 'Zdjecie-laki.png', 'latex: the cover file name is plain ASCII');
    const book = LX.projectToLatex(mine.get('P'), look);
    ok(book.includes('\\begin{titlepage}') && book.includes('Okladka-Adwent.jpg'), 'latex: the booklet as a book has the cover too');
  }

  /* == Strands through all days ============================================================================================ */
  {
    const [place] = SM.placesOf('T1', look);
    ok(place !== undefined, 'strands: the day stands in its structure');
    const days = SR.strandThrough(place.model, 'slowa', look);
    eq(days.map((d) => d.node.id), ['N1', 'N2', 'N3'], 'strands: read through in the order of the tree');
    eq(SR.strandThrough(place.model, 'mysl', look).map((d) => d.node.id), ['N1'], 'strands: days without the strand are left out');
    const view = html(X.createElement(X.StrandView, { model: place.model, strand: 'slowa', look, hrefOf: (id) => `#/t/${id}` }));
    const order = ['Dzień pierwszy', 'Dzień drugi', 'Dzień trzeci'].map((w) => view.indexOf(w));
    ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], 'strands: the view shows the days in order');
    ok(view.includes('Słowa Mszy') && view.includes('Czytania dnia') && view.includes('href="#/t/T1"') && view.includes('href="#/t/T3"'), 'strands: the view names the strand, its description, and links every day');
    ok(view.includes('Czytanie pierwsze') && view.includes('Lesung zwei') && view.includes('W środku wątku') && !view.includes('Myśl pierwsza'), 'strands: only this strand (with its sub-headings), not the others');
    ok(view.includes('Tobiasz jest postacią wymyśloną'), 'strands: the fiction note of a day');
    eq((view.match(/data-strand-day/g) ?? []).length, 3, 'strands: one block per day');
    ok(!view.includes('{strand'), 'strands: no attributes as words');
    ok(html(X.createElement(X.StrandView, { model: place.model, strand: 'nic', look, hrefOf: (id) => id })).includes('data-strand-view'), 'strands: an unknown strand draws its empty state');
  }

  /* == The marks editor ===================================================================================================== */
  {
    const body = '# Tytuł\n\n## Słowa {strand=slowa}\n\n{point=z1} Pierwszy.\n\nDrugi\nw dwóch liniach.\n\n- lista\n\n```\nkod\n```';
    eq(MK.headingLines(body).map((h) => [h.text, h.strand]), [['Tytuł', ''], ['Słowa', 'slowa']], 'marks: headings with their strand');
    eq(MK.paragraphLines(body).map((p) => [p.text.split('\n')[0], p.point]), [['Pierwszy.', 'z1'], ['Drugi', '']], 'marks: paragraphs with their point (not lists, not code)');
    const h0 = MK.headingLines(body)[0].line;
    const set = MK.setHeadingStrand(body, h0, 'mysl');
    eq(MK.headingLines(set).map((h) => h.strand), ['mysl', 'slowa'], 'marks: a strand set on a heading');
    eq(MK.headingLines(MK.setHeadingStrand(set, MK.headingLines(set)[1].line, '')).map((h) => h.strand), ['mysl', ''], 'marks: … and taken off');
    const p1 = MK.paragraphLines(body)[1].line;
    const pointed = MK.setParagraphPoint(body, p1, 'z2');
    eq(MK.paragraphLines(pointed).map((p) => p.point), ['z1', 'z2'], 'marks: a point set on a paragraph');
    ok(pointed.includes('{point=z2} Drugi\nw dwóch liniach.'), 'marks: the paragraph keeps its words');
    eq(MK.paragraphLines(MK.setParagraphPoint(pointed, p1, '')).map((p) => p.point), ['z1', ''], 'marks: … and taken off');
  }

  /* == Publishing ========================================================================================================== */
  const open = storeOf('OPEN');
  const publish = (wish) => {
    const plan = PU.planPublish(wish, mine, PU.publicationsIn([open]), dayOf, nameOf);
    open.put(plan.drafts.map((d) => ({ ...(d.id === null ? {} : { id: d.id }), kind: 'publication', data: PU.publicationData(d, d.files.map((f) => ({ from: f.file, file: f })), '2026-12-02T10:00:00Z') })), plan.remove);
    return plan;
  };
  {
    eq([PU.refusal(mine.get('Q')), PU.refusal(mine.get('T1')), PU.refusal(mine.get('T2'))], ['quoted', null, null], 'publish: a quoted text is refused, own and adapted are not');
    eq([PU.sermonContent('Q', mine, dayOf, nameOf), PU.sermonContent('B', mine, dayOf, nameOf)], [null, null], 'publish: no content for a quoted text or a block on its own');
    const plan = publish({ publish: ['T1', 'T2', 'T3', 'Q', 'A'], structures: ['P'] });
    eq([...plan.refused], ['Q'], 'publish: the quoted text is refused (with its reason)');
    const contents = PU.publicationsIn([open]);
    const pubs = [...contents.values()];
    const texts = pubs.map((p) => p.content).filter((c) => 'text' in c).map((c) => c.text.id).sort();
    eq(texts, ['A', 'T1', 'T2', 'T3'], 'publish: every kind goes out (devotions, an article), not the quoted one');
    const article = pubs.map((p) => p.content).find((c) => 'text' in c && c.text.id === 'A');
    eq((article.blocks ?? []).map((b) => b.id), ['B'], 'publish: the block travels along, the quoted block does not');
    const carried = article.blocks[0].data;
    ok(carried.use === 'block' && Array.isArray(carried.plan) && carried.body === undefined, 'publish: the block carries its plan, not more');
    const closed = (article.text.data.plan ?? []).find((p) => p.id === 'z3');
    ok(closed !== undefined && closed.include === undefined && closed.text === 'Cudza modlitwa', 'publish: the include of a quoted block becomes a point with its title');
    ok(pubs.some((p) => 'project' in p.content && p.content.project.id === 'P'), 'publish: the booklet goes out as a structure');
    /* a text marked quoted after it went out is taken out at the next publishing */
    mine.put([{ id: 'T3', kind: 'text', data: { ...mine.get('T3').data, origin: 'quoted' } }]);
    const again = publish({ publish: ['T1'] });
    ok(again.remove.length >= 1 && ![...PU.publicationsIn([open]).values()].some((p) => 'text' in p.content && p.content.text.id === 'T3'), 'publish: a public text now quoted is withdrawn');
    mine.put([{ id: 'T3', kind: 'text', data: { ...mine.get('T3').data, origin: '' } }]);
    publish({ publish: ['T3'] });
  }

  /* == Lektorium =========================================================================================================== */
  {
    const room = RO.roomOf([...PU.publicationsIn([open]).values()], library);
    const shown = room.sermons.map((s) => s.text.id).sort();
    eq(shown, ['A', 'T1', 'T2', 'T3'], 'room: all kinds, never a quoted text or a block');
    ok(!room.has('Q') && !room.has('B'), 'room: a quoted text or a block is not readable on its own');
    ok(room.structures.some((m) => m.project.id === 'P'), 'room: the booklet is a series');
    const none = RO.NO_FILTER;
    const ids = (f) => RO.filterSermons(room.sermons, { ...none, ...f }).map((s) => s.text.id).sort();
    eq(ids({ lang: 'de' }), ['T2'], 'room: filter by language');
    eq(ids({ strand: 'mysl' }), ['T1'], 'room: filter by strand');
    eq(ids({ strand: 'slowa', lang: 'pl' }), ['T1', 'T3'], 'room: both together');
    eq(ids({ kind: 'article' }), ['A'], 'room: filter by kind (an archive kind)');
    eq(RO.choicesFor(room.sermons, none, 'lang').map((c) => [c.value, c.count]).sort(), [['de', 1], ['pl', 3]], 'room: language choices with counts');
    eq(RO.choicesFor(room.sermons, { ...none, lang: 'pl' }, 'strand', room.structures).map((c) => [c.value, c.count]).sort(), [['mysl', 1], ['slowa', 2]], 'room: strand choices count what would be left');
    ok(RO.choicesFor(room.sermons, none, 'strand', room.structures).some((c) => c.label === 'Słowa Mszy'), 'room: a strand is named by its series');
    eq([RO.FILTER_PARAMS.lang, RO.FILTER_PARAMS.strand], ['lg', 'lr'], 'room: the address keys');
  }

  /* == The starter set of text types ======================================================================================= */
  {
    const doc = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', 'rodzaje-tekstow.json'), 'utf8'));
    const store = storeOf('TT');
    const plan = X.planScriptoriumImport(doc, store);
    ok(!('error' in plan), `text types: the starter set plans (${plan.error ?? ''})`);
    eq(plan.warnings, [], 'text types: no warnings');
    eq(plan.drafts.filter((d) => d.kind === 'texttype').length, doc.entries.length, 'text types: every entry is a text type');
  }

  /* == The C57 cases import cleanly; a manuscript without place gets its station (coordinator, 2026-12-23) ============== */
  for (const name of ['droga', 'tafla-2026-06-07']) {
    const doc = JSON.parse(await readFile(join(process.cwd(), '..', 'templates', 'sermons', `${name}.json`), 'utf8'));
    const store = storeOf(`C-${name}`);
    const plan = X.planScriptoriumImport(doc, store);
    ok(!('error' in plan), `case ${name}: plans (${plan.error ?? ''})`);
    eq(plan.warnings, [], `case ${name}: no warnings`);
    store.put(plan.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })));
    if (name === 'droga') {
      const stations = X.ST.stationsIn(store);
      eq(stations.length, 6, 'droga: six stations');
      eq(X.ST.stationOverlaps(stations).length, 0, 'droga: no overlaps');
      const manuscript = store.ownByKey('rekopis-2019-03-10');
      const where = X.ST.whereOf(manuscript.data, stations);
      eq([where.place, where.derived], ['Kraków-Mistrzowice', true], 'droga: the 2019 manuscript without place is in Mistrzowice, derived');
      eq(X.ST.whereOf({ date: '2021-06-30' }, stations).place, 'Kraków-Mistrzowice', 'droga: the last day of a station still counts');
    }
  }

  console.log(`app-sermon-archive-check: ${checks} checks passed.`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}
