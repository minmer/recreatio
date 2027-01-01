/**
 * FOOTNOTES AND THE BIBLIOGRAPHY (`library/cite/`, `library/libraryCite.ts`), without a browser. All books and people are invented.
 *   1. style 1 letter for letter as it was on 31 December 2026: every kind of work, every form, the order of notes, LaTeX in both styles
 *      (`fixtures/cite-style1.txt`, written from the code before anything was changed; `--print` shows what comes out now);
 *   2. the kind of copy: an electronic book, a website, a recording; never the position of a device; the place counted in the chapter;
 *   3. quoted after another work, own translation, a text inside a book, my sermon as written and as spoken with its minute;
 *   4. an article with all of them, notes and bibliography against what a person wrote down;
 *   5. author and year from the same data, on the screen as well;
 *   6. a private source stays closed in a public sermon, its footnote is exact.
 *
 *   node scripts/app-cite-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-cite-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), `
export * as cite from '${app}library/libraryCite';
export * as latex from '${app}scriptorium/latex';
export * as view from '${app}library/markupView';
export * as markup from '${app}library/libraryMarkup';
export * as made from '${app}library/cite/cite';
export * as publish from '${app}scriptorium/sermons/publish';
export * as sermonPage from '${app}scriptorium/sermons/page/pageModel';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';

`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
try {
  const { cite, latex, view, markup, made, publish, sermonPage, renderToStaticMarkup, createElement } = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  let passed = 0;
  const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };

  /* -- An invented shelf -------------------------------------------------------------------------------------------------------- */
  const entries = [];
  const put = (id, kind, data) => { entries.push({ id, kind, key: `@${id}`, data }); return id; };
  const library = () => { const by = new Map(entries.map((e) => [e.id, e])); return { get: (id) => by.get(id), byKey: (k) => by.get(k.replace(/^@/, '')), all: () => entries, backlinks: (id) => entries.filter((e) => JSON.stringify(e.data).includes(`"${id}"`)) }; };
  put('p-lis', 'person', { name: 'Adam Lis', givenNames: 'Adam Jan', surname: 'Lis' });
  put('p-wilk', 'person', { name: 'Barbara Wilk', givenNames: 'Barbara', surname: 'Wilk' });
  put('p-sowa', 'person', { name: 'Celina Sowa-Bór', givenNames: 'Celina', surname: 'Sowa-Bór' });
  put('p-dab', 'person', { name: 'Daniel Dąb', givenNames: 'Daniel', surname: 'Dąb' });
  put('p-mono', 'person', { name: 'Anonim z Doliny' });
  put('p-org', 'person', { name: 'Towarzystwo Rzeczne', surname: 'Towarzystwo Rzeczne', personType: 'organization' });
  const BOOK = { workType: 'book', title: 'Rzeka i most', subtitle: 'Szkice', place: 'Zalesie', year: '1998', publisher: 'Wydawnictwo Brzeg' };
  put('book', 'work', { ...BOOK, authors: ['p-lis'], volume: '2', edition: '3', translators: ['p-wilk'] });
  put('book-bare', 'work', { workType: 'book', title: 'Dom nad wodą wielką i szeroką' });
  put('book-two', 'work', { ...BOOK, title: 'Dwa brzegi', subtitle: '', authors: ['p-lis', 'p-wilk'] });
  put('book-four', 'work', { ...BOOK, title: 'Cztery brzegi', subtitle: '', authors: ['p-lis', 'p-wilk', 'p-sowa', 'p-dab'] });
  put('book-edited', 'work', { ...BOOK, title: 'Księga rzek', subtitle: '', editors: ['p-sowa'] });
  put('book-org', 'work', { ...BOOK, title: 'Sprawozdanie', subtitle: '', authors: ['p-org'] });
  put('chapter', 'work', { workType: 'chapter', title: 'O promach', authors: ['p-dab'], container: ['book-edited'], pages: '45–60' });
  put('chapter-alone', 'work', { workType: 'chapter', title: 'O wiosłach', authors: ['p-dab'], year: '2001' });
  put('journal', 'work', { workType: 'journal', title: 'Zeszyty Rzeczne' });
  put('article', 'work', { workType: 'article', title: 'Mgła', authors: ['p-wilk'], container: ['journal'], volume: '12', issue: '3', year: '2020', pages: '7–19' });
  put('document', 'work', { workType: 'document', title: 'De fluminibus', authors: ['p-mono'], year: '1420', place: 'Dolina' });
  put('web', 'work', { workType: 'web', title: 'O łodziach', authors: ['p-wilk'], url: 'https://example.org/lodzie_%231', accessed: '2026-05-02' });
  put('bible', 'work', { workType: 'bible', title: 'Pismo Święte', siglum: 'BX', edition: '5', place: 'Zalesie', year: '1980', publisher: 'Brzeg' });
  put('bible-bare', 'work', { workType: 'bible', title: 'Biblia bez skrótu' });
  put('lecture', 'work', { workType: 'lecture', title: 'Wykład o tamie', authors: ['p-lis'], year: '1999', place: 'Zalesie' });
  put('other', 'work', { workType: 'other', title: 'Notatki' });
  put('piece', 'work', { workType: 'piece', title: 'Pieśń o rzece', composers: ['p-dab'], lyricists: ['p-wilk'], arrangers: ['p-lis'], catalogue: 'op. 3' });
  put('score', 'work', { workType: 'score', piece: ['piece'], editors: ['p-sowa'], publisher: 'Nuta', place: 'Zalesie', year: '2005', volume: '1' });
  put('album', 'work', { workType: 'album', title: 'Rzeczne pieśni', performers: ['p-org'], publisher: 'Płytarnia', year: '2010', catalogue: 'PL 7' });
  put('recording', 'work', { workType: 'recording', piece: ['piece'], performers: ['p-org'], album: ['album'], track: '5' });
  put('quote', 'quote', { text: 'Woda płynie dalej.', work: 'book', locator: 's. 23' });
  put('quote-bible', 'quote', { text: 'Na początku.', work: 'bible', locator: 'J 1,1' });
  put('quote-loose', 'quote', { text: 'Bez książki.', locator: 's. 4' });
  put('quote-bare', 'quote', { text: 'Bez niczego.' });
  put('text', 'text', { title: 'Kazanie nad rzeką', date: '2024-05-12', status: 'final' });
  put('text-bare', 'text', { body: 'x' });
  put('topic', 'topic', { title: 'Woda' });
  const look = library();
  const works = entries.filter((e) => e.kind === 'work');
  /* Slanted words between asterisks, links between angle brackets: the shape counts as well as the letters. */
  const shown = (segs) => segs.map((s) => { const x = s.italic ? `*${s.text}*` : s.text; return s.href === undefined ? x : `<${x}>`; }).join('');
  const inText = (words) => markup.parseMarkup(words);

  /* 1 — style 1 as it was */
  const lines = [];
  const say = (name, value) => lines.push(`${name}\t${value}`);
  for (const w of works) for (const mode of ['full', 'short', 'bib']) for (const at of ['', 's. 23']) say(`${w.id} ${mode} ${at || '-'}`, shown(cite.workSegs(w, look, mode, at)));
  const order = ['book|s. 1', 'book|s. 2', 'quote|', 'web|', 'book|s. 9', 'quote|s. 11', 'bible|J 6,35', 'bible|J 6,36', 'bible|', 'book|', 'text|', 'text-bare|s. 2', 'p-lis|s. 3', 'topic|', 'topic|x', 'gone|', 'gone|s. 1',
    'quote-bible|', 'quote-loose|', 'quote-bare|', 'article|s. 8', 'article|s. 8', 'chapter|s. 50', 'article|s. 9', 'chapter|', 'recording|1:23', 'recording|2:00', 'score|', 'recording|'];
  const state = cite.newCiteState();
  for (const one of order) { const [id, at] = one.split('|'); say(`note ${one}`, shown(cite.citeSegs(look.get(id), at, look, state))); }
  for (const { segs } of cite.bibliography([...works, look.get('book')], look)) say('bibliography', shown(segs));
  for (const e of entries.filter((x) => x.kind === 'quote')) say(`origin ${e.id}`, cite.originOf(e, look));
  for (const [id, at] of [['book', 's. 1'], ['bible', 'J 1,1'], ['bible', ''], ['quote', 's. 2'], ['text', ''], ['gone', 's. 1']]) say(`label ${id} ${at || '-'}`, cite.refLabel(id, at, look));
  const page = 'Pierwsze zdanie[@book, s. 5]. Drugie[@book, s. 6; @web]. Trzecie[@quote] i czwarte[@text], piąte[@text; @book-four, s. 7].^[Własna uwaga.] Szóste[@book, s. 8].\n\nSiódme[@bible, J 6,35] i [@gone, s. 1] oraz [@chapter, s. 50; @document, 24] [@p-lis].';
  for (const style of ['notes', 'authorYear']) {
    const ctx = latex.newLatexCtx(look, style);
    say(`latex ${style}`, latex.blocks(inText(page), ctx, 0).replace(/\n/g, '⏎'));
    say(`latex ${style} sources`, latex.sources(ctx, '\\section*{Źródła}').replace(/\n/g, '⏎'));
  }
  const notes = view.countNotes([inText(page)], look);
  say('screen notes', String(notes.list.length));
  for (const { segs } of cite.bibliography(notes.works, look)) say('screen sources', shown(segs));
  const now = `${lines.join('\n')}\n`;
  if (process.argv.includes('--print')) { process.stdout.write(now); }
  else {
    const was = (await readFile(new URL('./fixtures/cite-style1.txt', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
    const a = was.split('\n'), b = now.split('\n');
    a.forEach((line, i) => assert.equal(b[i], line, `line ${i + 1}`));
    assert.equal(now, was);
    ok(`style 1 letter for letter as before: ${lines.length} lines`);
    /* and through the new door */
    const again = made.cite, st = cite.newCiteState(), st2 = cite.newCiteState();
    for (const one of order) { const [id, at] = one.split('|'); assert.equal(shown(again('notes', look.get(id), at, look, st)), shown(cite.citeSegs(look.get(id), at, look, st2)), one); }
    assert.deepEqual(made.references('notes', works, look).map((x) => shown(x.segs)), cite.bibliography(works, look).map((x) => shown(x.segs)));

    /* 2 */
    const run = (list, options = { own: true }, style = 'notes') => { const s = cite.newCiteState(), l = library(); return list.map((one) => { const [id, at = ''] = one.split('|'); return shown(made.cite(style, l.get(id), at, l, s, options)); }); };
    put('ebook', 'work', { ...BOOK, title: 'Ujście', subtitle: '', authors: ['p-wilk'], copy: 'ebook' });
    put('ebook-closed', 'work', { ...BOOK, title: 'Źródło', subtitle: '', authors: ['p-wilk'] });
    put('its-text', 'sourcetext', { work: 'ebook-closed', scheme: 'outline', edition: { copy: 'ebook' }, parts: [] });
    put('online', 'work', { ...BOOK, title: 'Tama', subtitle: '', authors: ['p-dab'], copy: 'web', url: 'https://example.org/tama', accessed: '2026-04-01' });
    put('heard', 'work', { ...BOOK, title: 'Szum', subtitle: '', authors: ['p-dab'], copy: 'recording' });
    assert.deepEqual(run(['ebook|rozdz. 3, ak. 12', 'ebook|rozdz. 4, ak. 1, 27 %', 'web|', 'ebook|loc. 1234', 'online|rozdz. 2', 'heard|1:02:10']), [
      'B. Wilk, *Ujście* [e-book], Zalesie 1998, rozdz. 3, ak. 12', 'Tamże, rozdz. 4, ak. 1', 'B. Wilk, *O łodziach*, <https://example.org/lodzie_%231>, (dostęp: 2026-05-02)', 'B. Wilk, *Ujście*, dz. cyt.',
      'D. Dąb, *Tama*, Zalesie 1998, <https://example.org/tama>, (dostęp: 2026-04-01), rozdz. 2', 'D. Dąb, *Szum* [audiobook], Zalesie 1998, 1:02:10'
    ]);
    const withTexts = (l) => ({ ...l, texts: (id) => entries.filter((e) => e.kind === 'sourcetext' && e.data.work === id) });
    assert.equal(shown(made.cite('notes', look.get('book'), 's. 1', withTexts(library()), cite.newCiteState())), 'A. J. Lis, *Rzeka i most. Szkice*, t. 2, tłum. B. Wilk, wyd. 3, Zalesie 1998, s. 1');
    { const l = withTexts(library()); assert.equal(shown(made.cite('notes', l.get('ebook-closed'), 'rozdz. 1, ak. 2', l, cite.newCiteState())), 'B. Wilk, *Źródło* [e-book], Zalesie 1998, rozdz. 1, ak. 2'); }
    ok('the kind of copy decides the place; nothing of a device');

    /* 3 */
    put('after', 'quote', { text: 'Rzeka pamięta.', work: 'document', locator: '12', after: 'book-two', afterLocator: 's. 77' });
    put('after-quote', 'quote', { text: 'Rzeka pamięta.', work: 'document', after: 'quote' });
    put('own-words', 'quote', { text: 'Rzeka pamięta.', work: 'document', locator: '3', ownTranslation: 'yes' });
    put('tw', 'textwork', { title: 'Pieśń o moście' });
    const R = 'v0123456789abcdef';
    put('w-book', 'wording', { of: ['tw'], lang: 'pl', from: { in: 'source', work: 'book-edited', locator: 's. 31', rev: R } });
    put('w-bible', 'wording', { of: ['tw'], from: { in: 'source', work: 'bible', locator: 'Mt 6,9-13', rev: R } });
    put('w-after', 'wording', { text: 'x', own: 'yes', places: [{ id: 'a', work: 'document', locator: '12', role: 'original', after: 'b' }, { id: 'b', work: 'book-two', locator: 's. 77', role: 'quoted' }] });
    put('said', 'delivery', { texts: ['text'], date: '2024-05-12', place: 'Zalesie', transcript: '[0:00] Raz dwa trzy cztery.\n\n[1:09] Pięć sześć siedem.\n\nOsiem dziewięć.\n\n[2:30] Dziesięć.' });
    put('w-said', 'wording', { from: { in: 'text', entry: 'said', field: 'transcript', words: [8, 9], rev: R } });
    put('w-written', 'wording', { from: { in: 'text', entry: 'text', field: 'body', words: [1, 2], rev: R } });
    put('draft', 'text', { title: 'Szkic', status: 'draft' });
    assert.deepEqual(run(['after|', 'book-two|s. 78', 'document|4', 'after-quote|', 'own-words|']), [
      'Anonim z Doliny, *De fluminibus*, 12, cyt. za: A. J. Lis, B. Wilk, *Dwa brzegi*, Zalesie 1998, s. 77', 'A. J. Lis, B. Wilk, *Dwa brzegi*, dz. cyt., s. 78', 'Anonim z Doliny, *De fluminibus*, 4',
      'Anonim z Doliny, *De fluminibus*, dz. cyt., cyt. za: A. J. Lis, *Rzeka i most. Szkice*, t. 2, tłum. B. Wilk, wyd. 3, Zalesie 1998, s. 23', 'Anonim z Doliny, *De fluminibus*, dz. cyt., 3, przekład własny'
    ]);
    assert.deepEqual(run(['book-two|s. 1', 'after|']), ['A. J. Lis, B. Wilk, *Dwa brzegi*, Zalesie 1998, s. 1', 'Anonim z Doliny, *De fluminibus*, 12, cyt. za: tamże, s. 77']);
    assert.deepEqual(run(['w-book|', 'w-book|s. 32', 'w-bible|', 'w-after|']), [
      '*Pieśń o moście*, w: *Księga rzek*, red. C. Sowa-Bór, Zalesie 1998, s. 31', '*Pieśń o moście*, w: tamże, s. 32', 'Mt 6,9-13 (BX)',
      'Anonim z Doliny, *De fluminibus*, 12, cyt. za: A. J. Lis, B. Wilk, *Dwa brzegi*, Zalesie 1998, s. 77, przekład własny'
    ]);
    assert.deepEqual(run(['text|', 'said|2:30', 'w-said|', 'w-written|', 'said|0:00']), [
      '*Kazanie nad rzeką* (tekst, 12 maja 2024)', '*Kazanie nad rzeką* (wygłoszono 12 maja 2024, Zalesie), 2:30', 'Tamże, 1:09', '*Kazanie nad rzeką*, dz. cyt.', '*Kazanie nad rzeką* (wygłoszono 12 maja 2024), dz. cyt., 0:00'
    ]);
    { const l = library(); assert.deepEqual(['text', 'draft', 'said', 'topic', 'book', 'gone'].map((id) => [made.cited(l.get(id), l), made.cited(l.get(id), l, { own: true })].map(Number).join('')), ['01', '00', '01', '00', '11', '11']); }
    ok('quoted after another, own translation, a text inside a book, a sermon as written and as spoken');

    /* 4 — example 11 of the order */
    const article = 'Jeden[@book, s. 5]. Dwa[@ebook, rozdz. 3, ak. 12]. Trzy[@after]. Cztery[@book-two, s. 80]. Pięć[@text]. Sześć[@said, 1:09]. Siedem[@own-words]. Osiem[@chapter, s. 50].';
    const l4 = library(), n4 = view.countNotes([inText(article)], l4, { own: true });
    assert.deepEqual(made.references('notes', n4.works, l4, { own: true }).map((x) => shown(x.segs)), [
      'Anonim z Doliny, *De fluminibus*, Dolina 1420',
      'Dąb D., *O promach*, w: *Księga rzek*, red. C. Sowa-Bór, Wydawnictwo Brzeg, Zalesie 1998, s. 45–60',
      '*Kazanie nad rzeką* (tekst, 12 maja 2024)',
      '*Kazanie nad rzeką* (wygłoszono 12 maja 2024, Zalesie)',
      'Lis A. J., *Rzeka i most. Szkice*, t. 2, tłum. B. Wilk, wyd. 3, Wydawnictwo Brzeg, Zalesie 1998',
      'Lis A. J., Wilk B., *Dwa brzegi*, Wydawnictwo Brzeg, Zalesie 1998',
      'Wilk B., *Ujście* [e-book], Wydawnictwo Brzeg, Zalesie 1998'
    ]);
    assert.equal(n4.list.length, 8);
    /* the way from a footnote: what was spoken opens at the minute the footnote names, everything else at its own page */
    const hrefOf = (e, at) => sermonPage.spokenHref(e, at ?? '', () => 'lib') ?? `#own/${e.id}`;
    const ways = n4.list.map((n) => renderToStaticMarkup(createElement(view.MarkupLinks.Provider, { value: { hrefOf } }, n.body)).match(/href="([^"]+)"/)?.[1]);
    assert.deepEqual([ways[0], ways[4], ways[5]], ['#own/book', '#own/text', '#/workspace/scriptorium/lib/kazania/kazanie/text/transkrypt/-/said?t=69']);
    assert.equal(sermonPage.spokenHref(l4.get('said'), '', () => 'lib'), null);
    /* without the wish my own texts are links, as before, and the work that was not seen never stands in the list on its own */
    const n5 = view.countNotes([inText(article)], l4);
    assert.equal(n5.list.length, 6);
    assert.ok(!view.countNotes([inText('Trzy[@after].')], l4).works.some((w) => w.id === 'document'));
    ok('an article with a printed book, an electronic one and a text quoted after another; its bibliography');

    /* 5 */
    put('book-b', 'work', { ...BOOK, title: 'Brzeg', subtitle: '', authors: ['p-lis'] });
    put('undated', 'work', { workType: 'book', title: 'Bez daty', authors: ['p-dab'] });
    const l5 = library(), letters = made.yearLetters(['book', 'book-b', 'book-two', 'chapter'].map((x) => l5.get(x)), l5);
    assert.deepEqual([...letters], [['book-b', 'a'], ['book', 'b']]);
    assert.deepEqual(run(['book|s. 5', 'book-b|', 'book-two|s. 6', 'book-four|', 'chapter|s. 50', 'undated|', 'after|', 'bible|J 6,35', 'book-org|', 'ebook|rozdz. 3', 'said|1:09'], { own: true, letters }, 'authorYear'), [
      'Lis 1998b, s. 5', 'Lis 1998a', 'Lis i Wilk 1998, s. 6', 'Lis i in. 1998', 'Dąb 1998, s. 50', 'Dąb b.r.', 'Anonim z Doliny 1420, 12, cyt. za: Lis i Wilk 1998, s. 77', 'J 6,35 (BX)', 'Towarzystwo Rzeczne 1998', 'Wilk 1998, rozdz. 3', 'Kazanie nad rzeką 2024, 1:09'
    ]);
    assert.deepEqual(made.references('authorYear', ['book', 'book-b', 'chapter', 'book-edited', 'article', 'undated'].map((x) => l5.get(x)), l5, { letters }).map((x) => shown(x.segs)), [
      'Dąb D. 1998, *O promach*, w: *Księga rzek*, red. C. Sowa-Bór, Wydawnictwo Brzeg, Zalesie, s. 45–60', 'Dąb D. b.r., *Bez daty*', '*Księga rzek*, red. C. Sowa-Bór, Wydawnictwo Brzeg, Zalesie, 1998',
      'Lis A. J. 1998a, *Brzeg*, Wydawnictwo Brzeg, Zalesie', 'Lis A. J. 1998b, *Rzeka i most. Szkice*, t. 2, tłum. B. Wilk, wyd. 3, Wydawnictwo Brzeg, Zalesie', 'Wilk B. 2020, *Mgła*, „Zeszyty Rzeczne” 12, nr 3, s. 7–19'
    ]);
    const blocks5 = inText('Jeden[@book, s. 5]. Dwa[@book-b].'), n6 = view.countNotes([blocks5], l5, { style: 'authorYear' }), cites = [];
    markup.walkBlocks(blocks5, () => undefined, (i) => { if (i.t === 'cite') cites.push(shown(n6.said.get(i))); });
    assert.deepEqual([cites, n6.list.length], [['Lis 1998b, s. 5', 'Lis 1998a'], 0]);
    ok('author and year from the same data');

    /* 6 */
    const l6 = withTexts(library()), sermon = { id: 'pub', kind: 'text', key: '@pub', data: { title: 'Nad wodą', body: 'Raz[@ebook-closed, rozdz. 1, ak. 2]. Dwa[@after].' } };
    const given = publish.citesOf([sermon], l6), byId = new Map(given.map((e) => [e.id, e])), seen = { get: (id) => byId.get(id), byKey: (k) => byId.get(k.replace(/^@/, '')) };
    const there = view.countNotes([inText(sermon.data.body)], seen), s6 = cite.newCiteState();
    assert.deepEqual(['ebook-closed|rozdz. 1, ak. 2', 'after|'].map((x) => { const [id, at] = x.split('|'); return shown(made.cite('notes', seen.get(id), at, seen, s6)); }), [
      'B. Wilk, *Źródło* [e-book], Zalesie 1998, rozdz. 1, ak. 2', 'Anonim z Doliny, *De fluminibus*, 12, cyt. za: A. J. Lis, B. Wilk, *Dwa brzegi*, Zalesie 1998, s. 77'
    ]);
    assert.equal(there.list.length, 2);
    assert.ok(!JSON.stringify(given).includes('Rzeka pamięta') && !given.some((e) => e.kind === 'sourcetext'));
    ok('in a public sermon the footnote is exact and the source stays closed');
    console.log(`\n${passed} groups passed`);
  }
} finally { await rm(workspace, { recursive: true, force: true }); }
