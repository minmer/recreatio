/**
 * 2026-12-25 — THE SHELF (common goal, Library & Scriptorium package 6), without a browser and without the service: a made-up
 * Scriptorium (an index of questions with chapters and a recording, sermons on 1 January of three years, a draft, a new version,
 * a place of service), the model of the shelf (`library/shelf/shelfModel.ts`) and its pages drawn by React on the server.
 *
 *   finished      only finished things stand on the shelf; a draft and a draft of a new version do not
 *   entrances     one line each; an entrance without content does not appear; a Library with only books shows nothing new
 *   Temat         questions → a question: its chapters with ▶ (the player at the start), then sermons, booklets, articles
 *   Dzień         today and the coming Sunday first; the year in its order; a day with its years beside each other; by date
 *   Dla kogo      the occasions of an index; without one, the audiences
 *   Droga         series · booklets · articles · films
 *   search        finished first, then the workshop; a hit in a transcript opens at that second
 *   three taps    „Why does the priest kiss the altar?" and „What have I said on 1 January?" — counted on the drawn pages
 *   old addresses the sermon home's entrances lead to the shelf (`scriptorium/sermons/oldAddresses.ts`)
 *
 *   node scripts/app-shelf-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-shelf-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as SM from '${app}library/shelf/shelfModel';
export { ShelfTop, ShelfPage, shelfPath } from '${app}library/shelf/Shelf';
export { litDayOf } from '${app}scriptorium/sermons/litDayOf';
export { shelfAddress } from '${app}scriptorium/sermons/oldAddresses';
export { entryTitle, kindOf } from '${app}library/libraryKinds';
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
const { SM } = X;

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks += 1; };
const eq = (a, b, what) => { assert.deepEqual(a, b, what); checks += 1; };

/* -- A made-up Scriptorium ------------------------------------------------------------------------------------------------------- */
const LIB = 'lib-s';
const list = [];
const store = {
  libraryId: LIB, revision: 1, loaded: true, areaId: 'area', list,
  all: () => list, own: (id) => list.find((e) => e.id === id), ownByKey: (k) => list.find((e) => e.key === k), readable: () => list,
  get: (id) => list.find((e) => e.id === id), byKey: (k) => { const key = k.replace(/^@/, ''); return list.find((e) => e.key === key); },
  ofKind: (k) => list.filter((e) => e.kind === k), backlinks: (id) => list.filter((e) => JSON.stringify(e.data).includes(id) && e.id !== id), title: (e) => X.entryTitle(e, store),
  subscribe: () => () => undefined, openFile: async () => null, texts: () => [], search: () => []
};
const add = (id, kind, data) => { list.push({ id, kind, data, libraryId: LIB, updatedAt: '2026-12-01T10:00:00Z' }); return id; };
add('idx', 'project', { projectType: 'index', entrance: 'theme', title: 'Siedem pytań', levels: [{ name: 'Pytanie' }] });
add('q1', 'node', { project: 'idx', order: 1, title: 'Dlaczego ksiądz całuje ołtarz?', intro: 'Krótko o geście.', topics: ['ołtarz'] });
add('q2', 'node', { project: 'idx', order: 2, title: 'Po co jest Msza?' });
add('c1', 'node', { project: 'idx', parent: 'q1', order: 1, title: 'Gest', text: 'tx1' });
add('c2', 'node', { project: 'idx', parent: 'q1', order: 2, title: 'Historia', text: 'tx2' });
add('tx1', 'text', { title: 'Pocałunek ołtarza', status: 'final', body: 'Ołtarz to Chrystus.' });
add('tx2', 'text', { title: 'Skąd ten gest', status: 'draft', body: '…' });
add('d1', 'delivery', { texts: ['tx1'], date: '2024-03-03', recordings: [{ id: 'r', file: { file: 'f-1', mime: 'audio/mpeg' } }], transcript: '[00:00:05] Na początku\n\n[00:01:12] kapłan całuje ołtarz, bo ołtarz to Chrystus.' });
for (const year of ['2019', '2022', '2025']) add(`ny${year}`, 'text', { title: `Boża Rodzicielka ${year}`, date: `${year}-01-01`, status: 'final', kinds: ['sunday'], audience: ['adults'] });
add('rel', 'text', { title: 'O ołtarzu w kościele', status: 'final', kinds: ['article'], topics: ['ołtarz'] });
add('book', 'text', { title: 'Książeczka adwentowa', status: 'final', kinds: ['booklet'], topics: ['Ołtarz'] });
add('wip', 'text', { title: 'Ołtarz — szkic', status: 'draft', kinds: ['sunday'], date: '2026-12-20' });
add('rev', 'text', { title: 'Pocałunek ołtarza (nowa)', status: 'revision', revises: 'tx1', body: 'Ołtarz…' });
add('vid', 'text', { title: 'Film o Mszy', status: 'final', kinds: ['sunday'], date: '2023-05-07' });
add('dv', 'delivery', { texts: ['vid'], date: '2023-05-07', recordings: [{ id: 'v', file: { file: 'f-2', mime: 'video/mp4' } }] });
add('st1', 'station', { place: 'Parafia A', from: '2018-08-25', role: 'vicar' });

const dayOf = (date) => X.litDayOf(date, []);
const part = SM.shelfPart(store, { libraryId: LIB, name: 'Moje kazania' }, dayOf);
const look = { library: { libraryId: LIB, name: 'Moje kazania', writes: false }, store, stations: part.stations, structures: part.structures, byId: part.byId, states: null };
const shelfOf = (parts) => ({ parts, lookOf: () => look, storeOf: () => store, books: [], liturgy: [], dayOf, opening: false, any: parts.some((p) => p.finished.length > 0) });
const shelf = shelfOf([part]);
const html = (el) => X.renderToStaticMarkup(el);
const page = (...trail) => html(X.createElement(X.ShelfPage, { shelf, trail }));
const hrefs = (markup) => [...markup.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));

/* == finished =================================================================================================================== */
{
  const ids = part.finished.map((i) => i.id).sort();
  ok(ids.includes('tx1') && ids.includes('ny2019') && !ids.includes('tx2') && !ids.includes('wip'), 'finished: final texts stand, drafts do not');
  ok(!part.items.some((i) => i.id === 'rev'), 'finished: a draft of a new version is not even an item of the shelf');
  ok(part.items.some((i) => i.id === 'wip'), 'finished: a draft is still an item (the workshop part of the search)');
}

/* == entrances ===================================================================================================================== */
{
  const lines = SM.entranceLines([part], '2026-12-25', dayOf);
  eq(lines.map((l) => l.entrance), ['temat', 'dzien', 'dla-kogo', 'droga'], 'entrances: four lines in their order');
  eq([lines[0].words.questions, lines[0].words.filled], [2, 1], 'entrances: Temat says how many questions and how many have something behind them');
  const book = { id: 'sbk', kind: 'project', data: { projectType: 'songbook', status: 'done', title: 'Invented songs' } };
  const withBook = SM.shelfPart({ ...store, all: () => [...list, book, { ...book, id: 'sbk2', data: { ...book.data, status: 'writing' } }], get: (id) => (id === 'sbk' ? book : store.get(id)) }, { libraryId: LIB, name: 'x' }, dayOf);
  eq([withBook.songbooks.map((e) => e.id), SM.entranceLines([withBook], '2026-12-25', dayOf).at(-1).entrance], [['sbk'], 'spiewniki'], 'entrances: a finished songbook has an entrance of its own, one in the making does not stand there');
  const empty = SM.shelfPart({ ...store, all: () => [] }, { libraryId: 'x', name: 'x' }, dayOf);
  eq(SM.entranceLines([empty], '2026-12-25', dayOf), [], 'entrances: an empty Scriptorium has none');
  eq(html(X.createElement(X.ShelfTop, { shelf: shelfOf([empty]) })), '', 'entrances: a Library with only books looks as it did (nothing drawn)');
  const top = html(X.createElement(X.ShelfTop, { shelf }));
  ok(top.includes('data-shelf-entrance="temat"') && top.includes('role="search"'), 'entrances: on top one search and the entrances');
  const noIndex = SM.shelfPart({ ...store, all: () => list.filter((e) => e.id !== 'idx') }, { libraryId: LIB, name: 'x' }, dayOf);
  const free = SM.entranceLines([noIndex], '2026-12-25', dayOf).find((l) => l.entrance === 'temat');
  ok(free !== undefined && free.words.topics === SM.themesOf(noIndex).length && free.count > 0, 'entrances: without an index Temat gathers the topics the texts carry');
  /* explanations (use: block): under their topic and in the search, never among the loose texts */
  const block = { id: 'blk', kind: 'text', data: { use: 'block', status: 'final', title: 'Pocałunek ołtarza', summary: 'Powitanie w domu.', topics: ['ołtarz'], body: 'Kapłan całuje ołtarz.' } };
  const withBlock = SM.shelfPart({ ...store, all: () => [...list.filter((e) => e.id !== 'idx'), block], get: (id) => (id === 'blk' ? block : store.get(id)) }, { libraryId: LIB, name: 'x' }, dayOf);
  const altar = SM.themesOf(withBlock).find((x) => x.key === 'oltarz');
  eq([altar.explanations.map((i) => i.id), altar.articles.map((i) => i.id), altar.booklets.map((i) => i.id)], [['blk'], ['rel'], ['book']], 'Temat: a theme shows its explanations first, then sermons, booklets, articles');
  ok(!withBlock.finished.some((i) => i.id === 'blk') && SM.shelfSearch('pocałunek', [withBlock]).finished.some((h) => h.hit.item.id === 'blk'), 'explanations: no loose text, but found by the search');
  const theme = html(X.createElement(X.ShelfPage, { shelf: shelfOf([withBlock]), trail: ['temat', LIB, 't:oltarz'] }));
  ok(theme.includes('data-shelf-theme="oltarz"') && theme.includes('Pocałunek ołtarza'), 'Temat: the page of a theme is drawn');
  /* 2026-12-25 — many themes: a phone shows the first ones, a filter and one button for the rest */
  const blocks = Array.from({ length: 30 }, (_, i) => ({ id: `b${i}`, kind: 'text', data: { use: 'block', status: 'final', title: `Wyjaśnienie ${i}`, topics: [`Temat ${String(i).padStart(2, '0')}`], body: 'Treść.' } }));
  const crowd = SM.shelfPart({ ...store, all: () => [...list.filter((e) => e.id !== 'idx'), ...blocks] }, { libraryId: LIB, name: 'x' }, dayOf);
  const many = html(X.createElement(X.ShelfPage, { shelf: shelfOf([crowd]), trail: ['temat'] }));
  ok(SM.themesOf(crowd).length > 30 && (many.match(/class="sh-row"/g) ?? []).length === 24 && many.includes('data-shelf-themes-all') && many.includes('data-shelf-theme-filter'), 'Temat: more than 24 themes — the first 24, a filter and „show all"');
  const few = html(X.createElement(X.ShelfPage, { shelf: shelfOf([noIndex]), trail: ['temat'] }));
  ok(!few.includes('data-shelf-theme-filter') && !few.includes('data-shelf-themes-all'), 'Temat: a few themes need no filter');
  /* 2026-12-28 — one list with the questions of a base: they come first, their other names are not listed beside them */
  const ask = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
  const word = SM.themesOf(withBlock).find((x) => x.key !== 'oltarz');
  const answering = SM.shelfPart({ ...store, all: () => [...list.filter((e) => e.id !== 'idx'), block, { id: 'ans', kind: 'text', data: { status: 'final', use: 'block', title: 'Bez słowa', issues: [{ issue: [ask] }] } }, { id: 'prop', kind: 'text', data: { status: 'final', use: 'block', title: 'Propozycja', issues: [{ issue: [other], proposed: 'yes' }] } }] }, { libraryId: LIB, name: 'x' }, dayOf);
  const listed = SM.themesOf(answering, [{ id: ask, library: 'kb', name: 'Co znaczy ołtarz?', aliases: ['Ołtarz'] }, { id: other, library: 'kb', name: 'Nic', aliases: [] }]);
  eq([listed[0].key, listed[0].title, listed[0].issue?.library, listed[0].explanations.map((i) => i.id).sort()], [`@${ask}`, 'Co znaczy ołtarz?', 'kb', ['ans', 'blk']], 'Temat: a question stands first, with the texts of its other names and those that answer it');
  ok(!listed.some((x) => x.key === 'oltarz' || x.key === `@${other}`) && (word === undefined || listed.some((x) => x.key === word.key)), 'Temat: its other name is not listed again, a question that was only proposed is not there, the remaining words are');
  const forWhom = SM.entranceLines([noIndex], '2026-12-25', dayOf).find((l) => l.entrance === 'dla-kogo');
  ok(forWhom !== undefined && forWhom.words.audiences > 0 && forWhom.words.occasions === undefined, 'Dla kogo without an index counts audiences, and says so (not „occasions")');
  ok(['topics', 'about'].every((k) => X.kindOf('node').fields.some((f) => f.key === k)), 'a node keeps topics and about (the import no longer drops them)');
}

/* == Temat: at most three taps to ▶ ================================================================================================ */
{
  const top = html(X.createElement(X.ShelfTop, { shelf }));
  const tap1 = hrefs(top).find((h) => h.endsWith('/polka/temat'));
  ok(tap1 !== undefined, 'three taps (Temat) 1: the Library links to Temat');
  const temat = page('temat');
  const tap2 = hrefs(temat).find((h) => h.includes('/polka/temat/lib-s/q1'));
  ok(tap2 !== undefined, 'three taps (Temat) 2: Temat lists the question');
  const question = page('temat', LIB, 'q1');
  const tap3 = hrefs(question).find((h) => h.includes('/kazanie/tx1/transkrypt/') && h.includes('?t=0'));
  ok(tap3 !== undefined, 'three taps (Temat) 3: the question shows its explanation with ▶ — the player starts');
  const page1 = SM.questionPage(part, SM.indexOf(part, 'theme'), 'q1');
  eq(page1.chapters.map((c) => [c.node.title, c.item?.id ?? null, c.play?.id ?? null]), [['Gest', 'tx1', 'd1'], ['Historia', null, null]], 'Temat: chapters in order, the unfinished one without content, ▶ from the delivery');
  eq([page1.sermons.map((i) => i.id), page1.booklets.map((i) => i.id), page1.articles.map((i) => i.id)], [[], ['book'], ['rel']], 'Temat: then sermons, booklets and articles that share its topic');
  ok(question.includes('data-shelf-actions="tx1"') && question.includes('Cytuj'), 'Temat: one row of actions at the explanation');
  ok(!question.includes('Ucz się'), 'Temat: „Ucz się" waits for joint 9 (Cogita) — not drawn');
}

/* == Search: „ołtarz" ================================================================================================================= */
{
  const found = SM.shelfSearch('ołtarz', [part]);
  ok(found.finished.length > 0 && found.finished.every((h) => part.finished.some((i) => i.id === h.hit.item.id)), 'search: finished things in the first list');
  ok(found.workshop.some((h) => h.hit.item.id === 'wip') && !found.finished.some((h) => h.hit.item.id === 'wip'), 'search: the draft lies in the workshop list');
  const hit = found.finished.find((h) => h.hit.where === 'transcript');
  ok(hit !== undefined && hit.hit.at === 72, 'search: a hit in a transcript knows its second');
  const markup = page('szukaj', 'ołtarz');
  ok(hrefs(markup).some((h) => h.includes('/kazanie/tx1/transkrypt/') && h.includes('?t=72')), 'three taps (search): the hit opens at that second');
  ok(markup.indexOf('data-shelf-hits="finished"') < markup.indexOf('data-shelf-hits="workshop"'), 'search: finished first, then the workshop');
}

/* == Dzień: 1 January ================================================================================================================= */
{
  const groups = SM.dayGroups([part]);
  const jan = groups.find((g) => g.years.some((y) => y.items.some((i) => i.id === 'ny2022')));
  ok(jan !== undefined && jan.years.length === 3, 'Dzień: the three sermons of 1 January are one day of the church year');
  eq(jan.years.map((y) => y.year), ['2025', '2022', '2019'], 'Dzień: the years beside each other, the newest first');
  ok(groups.every((g, i) => i === 0 || groups[i - 1].order <= g.order), 'Dzień: the year in the order of the church year');
  const firsts = SM.firstDays('2026-12-30', dayOf);
  eq(firsts.map((f) => f.date), ['2026-12-30', '2027-01-03'], 'Dzień: today and the coming Sunday first');
  eq(SM.todayAndSunday('2026-12-27').sunday, '2026-12-27', 'Dzień: on a Sunday, the coming Sunday is today');
  const dzien = page('dzien');
  const tap2 = hrefs(dzien).find((h) => h.includes(`/polka/dzien/${encodeURIComponent(jan.day)}`));
  ok(tap2 !== undefined, 'three taps (Dzień) 2: the year lists 1 January');
  const day = page('dzien', jan.day);
  ok(day.includes('data-shelf-years="3"') && ['2019', '2022', '2025'].every((y) => day.includes(`Boża Rodzicielka ${y}`)), 'three taps (Dzień) 3: all years beside each other');
  ok(dzien.includes('data-shelf-by-date'), 'Dzień: a switch to the calendar by date');
  const byDate = page('dzien', 'kalendarz');
  ok(byDate.includes('Boża Rodzicielka 2025') && !byDate.includes('szkic'), 'Dzień: the calendar by date shows only finished things');
  const withLiturgy = html(X.createElement(X.ShelfPage, { shelf: { ...shelf, liturgy: [{ libraryId: 'lit-1' }] }, trail: ['dzien', jan.day] }));
  ok(withLiturgy.includes('/library/lit-1/calendar/2025-01-01'), 'Dzień: it leads to the hours of that day when a Liturgia is open');
}

/* == Dla kogo and Droga ================================================================================================================ */
{
  const forWhom = page('dla-kogo');
  ok(forWhom.includes('data-shelf-audiences'), 'Dla kogo: without an occasion index, the audiences');
  ok(hrefs(page('dla-kogo', LIB, 'a:adults')).some((h) => h.includes('/kazanie/ny2019')), 'Dla kogo: an audience lists its texts');
  list.push({ id: 'occ', kind: 'project', data: { projectType: 'index', entrance: 'occasion', title: 'Okazje', levels: [{ name: 'Okazja' }] }, libraryId: LIB });
  list.push({ id: 'o1', kind: 'node', data: { project: 'occ', order: 1, title: 'Pierwsza Komunia' }, libraryId: LIB });
  const withOcc = SM.shelfPart(store, { libraryId: LIB, name: 'x' }, dayOf);
  eq(SM.questionsOf(withOcc, SM.indexOf(withOcc, 'occasion')).map((q) => q.node.title), ['Pierwsza Komunia'], 'Dla kogo: the occasions of an index');
  list.splice(list.findIndex((e) => e.id === 'occ'), 2);
  eq(SM.drogaItems(part, 'films').map((i) => i.id), ['vid'], 'Droga: films are texts with a video recording');
  eq(SM.drogaItems(part, 'booklets').map((i) => i.id), ['book'], 'Droga: booklets');
  eq(SM.drogaItems(part, 'articles').map((i) => i.id), ['rel'], 'Droga: articles');
  const droga = page('droga');
  ok(droga.includes('Parafia A') && droga.includes('data-shelf-way-filter="films"'), 'Droga: the places of service with the filters');
}

/* == Old addresses ===================================================================================================================== */
{
  const at = (...trail) => X.shelfAddress(trail);
  eq([at(), at('droga'), at('cykle'), at('kalendarz'), at('kalendarz', '2024-03'), at('tematy'), at('bloki'), at('szukaj', 'ołtarz')],
    [X.shelfPath('droga'), X.shelfPath('droga'), X.shelfPath('droga', 'series'), X.shelfPath('dzien', 'kalendarz'), X.shelfPath('dzien', 'kalendarz'), X.shelfPath('temat'), X.shelfPath('temat'), X.shelfPath('szukaj', 'ołtarz')],
    'old addresses: the bare home and the entrances of the sermon home lead to the shelf (since package 7)');
  eq([at('tematy', 'chleb'), at('cykle', 'p1'), at('bloki', 'b1'), at('kazanie', 'x'), at('watek', 'p', 's'), at('sprawdz'), at('opis'), at('szukaj', '-', 'kazania')], [null, null, null, null, null, null, null, null],
    'old addresses: a page of its own, the review, the five ways of working and the lists of the counts stay where they are');
}

await rm(workspace, { recursive: true, force: true });
console.log(`app-shelf-check: ${checks} checks passed`);
