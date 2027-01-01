/**
 * MY OWN WORKS ON THE SHELF, THE ONE PICKER, QUOTATIONS THAT COULD BE CONNECTED (`library/own/`, `library/pick/`), without a browser and a service:
 *   1. a block without a body speaks through its points, a public edition through its text: both are versions like everything that has words;
 *   2. the shelf: finished works once, under their own id, with what was written, spoken and published; who cannot open the Scriptorium learns nothing;
 *   3. what may be the same work is proposed, and a yes writes versions beside and changes nothing else;
 *   4. words of mine in a source: against a slow, simple calculation at random; what is named already is no proposal; the address in the book is read back;
 *   5. a yes to a connection: the pointer has the words, the place is right, the text is untouched;
 *   6. what the picker writes is read back as the same words and the same place, whatever signs are in them;
 *   7. speed: 400 own texts, 7,000 prayers, two million words of books.
 *
 *   node scripts/app-own-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-own-'));
const entry = join(workspace, 'entry.ts'), app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `${['own/editions', 'own/confirm', 'own/connect', 'own/lookThrough', 'pick/put', 'versions/version', 'versions/load', 'versions/types', 'versions/revision'].map((f) => `export * from '${app}library/${f}';`).join('\n')}
export { parseMarkup, plainText, markupRefs } from '${app}library/libraryMarkup';
export { wordSpans } from '${app}library/words';
export { takeWords } from '${app}library/versions/carrier';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const frozen = (v) => { if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) frozen(x); } return v; };
const e = (id, kind, data) => frozen({ id, kind, data });

try {
const BODY = 'Droga prowadzi przez las i przez pole. Kto idzie, ten widzi więcej niż ten, kto stoi.\n\nA rzeka płynie obok i nikogo nie pyta o imię ani o dom.\n\nWieczorem ognisko gaśnie powoli, a wędrowcy liczą gwiazdy i mówią o tym, co zostawili za sobą na progu.';
const entries = {
  t1: e('t1', 'text', { title: 'Droga przez las', body: BODY, status: 'final', date: '2020-03-01' }),
  d1: e('d1', 'delivery', { texts: ['t1'], date: '2020-03-02', place: 'Zalesie', recordings: [{ id: 'r', file: { file: 'x' } }], transcript: 'Droga prowadzi przez las, moi drodzy.' }),
  d2: e('d2', 'delivery', { texts: ['t1'], date: '2021-03-02' }),
  draft: e('draft', 'text', { title: 'Szkic o moście', body: 'Most nie jest jeszcze gotowy.', status: 'draft' }),
  told: e('told', 'text', { title: 'Powiedziane bez kartki', body: '', plan: [{ id: 'a', text: 'Zacznij od **domu**.' }, { id: 'b', include: 'block' }, { id: 'c', text: '![@q1]' }, { id: 'd', text: 'Skończ na drodze [@q1].' }] }),
  d3: e('d3', 'delivery', { texts: ['told'], date: '2022-01-01' }),
  block: e('block', 'text', { title: 'O chlebie', use: 'block', status: 'final', plan: [{ id: 'a', text: 'Chleb jest z ziarna.' }, { id: 'b', text: 'Ziarno jest z ziemi.' }] }),
  other: e('other', 'text', { title: 'Cudze słowa', body: 'To napisał ktoś inny dawno temu.', status: 'final', origin: 'quoted' }),
  again: e('again', 'text', { title: 'Droga przez las', body: BODY.replace('pole', 'łąkę'), status: 'draft', revises: 't1' }),
  book: e('book', 'project', { title: 'Książka o drogach', status: 'done', projectType: 'book' }),
  half: e('half', 'project', { title: 'Zbiór w pracy', status: 'writing', projectType: 'book' }),
  index: e('index', 'project', { title: 'Pytania', projectType: 'index' })
};
const editionOf = (id, source, data, at) => e(id, 'publication', { of: 'text', source, title: data.title, publishedAt: at, content: { v: 1, text: { id: source, kind: 'text', data }, deliveries: [], cites: [] } });
const open = { p1: editionOf('p1', 't1', { title: 'Droga przez las', body: BODY }, '2020-04-05T10:00:00Z'), ps: e('ps', 'publication', { of: 'project', source: 'book', title: 'Książka o drogach', publishedAt: '2023-01-01T00:00:00Z', content: { v: 1, project: { id: 'book', kind: 'project', data: {} }, nodes: [], cites: [] } }) };
const shelf = (libraryId, ...lists) => ({ libraryId, all: () => lists.flatMap((l) => Object.values(l)) });
const groundOver = (all, parts = {}) => ({ get: (id) => all[id], texts: (w) => Object.values(all).filter((x) => x.kind === 'sourcetext' && x.data.work === w), part: async (id) => parts[id] ?? null });
const reachOver = (all) => ({ look: { get: (id) => all[id], byKey: () => undefined }, pointing: (id) => Object.values(all).filter((x) => JSON.stringify(x.data).includes(`"${id}"`)) });

/* -- 1 -- */
const plan = m.asWording(entries.told), blockWords = m.asWording(entries.block), edition = m.asWording(open.p1), text = m.asWording(entries.t1);
assert.equal(plan.text, 'Zacznij od domu.\n\nSkończ na drodze.'); assert.equal(plan.carrier.field, 'plan');
assert.equal(blockWords.text, 'Chleb jest z ziarna.\n\nZiarno jest z ziemi.');
assert.equal(edition.text, text.text); assert.equal(edition.rev, text.rev); assert.equal(edition.carrier.entry, 'p1');
assert.equal(m.asWording(open.ps), null); assert.equal(m.asWording(entries.t1).carrier.field, 'body');
for (const v of [plan, blockWords, edition, text]) { assert.deepEqual(m.readCarrier(JSON.parse(JSON.stringify(v.carrier))), v.carrier); const got = await m.wordsOf(v.carrier, groundOver({ ...entries, ...open })); assert.equal(got.state, 'same'); assert.equal(got.text, v.text); }
ok('a plan, a block, an edition: words like all others, and a pointer finds them again');

/* -- 2 -- */
const mine = m.ownIndex([shelf('w', entries), shelf('public', open)]), works = m.ownWorks(mine);
assert.deepEqual(works.map((w) => [w.entry.id, w.sort, w.libraryId]).sort(), [['block', 'block', 'w'], ['book', 'project', 'w'], ['t1', 'text', 'w'], ['told', 'text', 'w']]);
assert.deepEqual(works.find((w) => w.entry.id === 't1').editions.map((x) => [x.step, x.entry.id, x.date, x.where, x.recorded, x.words]), [['written', 't1', '2020-03-01', '', false, true], ['spoken', 'd1', '2020-03-02', 'Zalesie', true, true], ['spoken', 'd2', '2021-03-02', '', false, false], ['published', 'p1', '2020-04-05', '', false, true]]);
assert.deepEqual(works.find((w) => w.entry.id === 'book').editions.map((x) => x.step), ['written', 'published']);
assert.equal(works[0].entry, entries.book, 'the same entry, not a copy');
for (const x of [entries.t1, entries.d1, open.p1]) assert.equal(m.workOf(x, mine), 't1');
const guest = m.ownIndex([shelf('public', open)]);
assert.deepEqual([m.ownWorks(guest), m.editionsOf('t1', guest), m.workOf(open.p1, guest)], [[], [], '']);
ok('the shelf: four finished works, each once with its editions; who has only the public place finds none');

/* -- 3 -- */
const twins = { ...entries,
  copy: e('copy', 'text', { title: 'Droga przez las.', body: `Na początek jedno zdanie więcej. ${BODY}`, status: 'final' }), long: e('long', 'text', { title: 'Droga przez las', body: BODY.replace('pole', 'łąkę'), date: '2020-03-01' }),
  notes: e('notes', 'text', { title: 'Droga przez las', body: 'Tylko kilka notatek do niej.', date: '2020-03-01' }),
  day: e('day', 'text', { title: 'Coś innego', body: 'Zupełnie inne słowa.', date: '2020-03-01' }), print: e('print', 'work', { title: 'Droga przez las' }), short: e('short', 'work', { title: 'Droga' }) };
const big = m.ownIndex([shelf('w', twins)]), books = [{ entry: twins.print, libraryId: 'b' }, { entry: twins.short, libraryId: 'b' }];
assert.deepEqual(m.likely(twins.long, big, books).map((l) => [l.entry.id, l.why]), [['t1', 'words'], ['copy', 'words'], ['notes', 'day'], ['print', 'book']]);
assert.deepEqual(m.likely(twins.long, big, books, new Set(['copy'])).map((l) => l.entry.id), ['t1', 'notes', 'print']);
assert.deepEqual(m.likely(twins.day, big, books), []);
const lookTwins = reachOver(twins).look, before = JSON.stringify(twins), saves = m.sameWork(twins.long, twins.copy, 'Droga przez las', lookTwins);
assert.deepEqual(saves.map((s) => s.kind).sort(), ['textwork', 'wording', 'wording']);
const after = { ...twins, ...Object.fromEntries(saves.map((s) => [s.id, e(s.id, s.kind, s.data)])) }, reach3 = reachOver(after);
assert.deepEqual(m.saidSame('long', reach3).texts.map((x) => x.id), ['copy']); assert.deepEqual(m.saidSame('copy', reach3).texts.map((x) => x.id), ['long']);
const third = m.sameWork(twins.long, twins.print, 'x', reach3.look, m.saidSame('long', reach3).by);
assert.equal(third.length, 1); assert.ok(saves.some((s) => s.id === third[0].id), 'what was said before is carried on');
const last = { ...after, [third[0].id]: e(third[0].id, third[0].kind, third[0].data) };
assert.deepEqual([m.saidSame('long', reachOver(last)).texts, m.saidSame('long', reachOver(last)).books].map((l) => l.map((x) => x.id)), [['copy'], ['print']]);
assert.equal(JSON.stringify(twins), before);
ok('perhaps the same work: by words, by title and day, a book; a yes stands beside, from both sides, and nothing else is changed');

/* -- 4 -- */
const rnd = seeded(11), vocabulary = Array.from({ length: 60 }, (_, i) => `slowo${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`), say = (n) => Array.from({ length: n }, () => vocabulary[Math.floor(rnd() * vocabulary.length)]);
for (let round = 0; round < 200; round += 1) {
  const texts = Array.from({ length: 3 }, () => say(40)), source = say(60);
  const planted = Math.floor(rnd() * 3), from = Math.floor(rnd() * 25), size = 8 + Math.floor(rnd() * 7), at = Math.floor(rnd() * 40);
  source.splice(at, size, ...texts[planted].slice(from, from + size));
  const own = texts.map((w, i) => m.ownText(e(`x${i}`, 'text', { body: w.join(' ') }))), found = m.runPast(m.seedsOf(own), source);
  /* slow and simple: every pair of places with five equal words must lie inside something that was found */
  texts.forEach((w, i) => { for (let a = 0; a + 5 <= w.length; a += 1) for (let b = 0; b + 5 <= source.length; b += 1) if (w.slice(a, a + 5).join(' ') === source.slice(b, b + 5).join(' ')) assert.ok(found.some((f) => f.text === i && f.mine[0] <= a + 1 && f.mine[1] >= a + 5 && f.there[0] <= b + 1 && f.there[1] >= b + 5), `round ${round}`); });
  for (const f of found) { assert.equal(texts[f.text][f.mine[0] - 1], source[f.there[0] - 1]); assert.equal(texts[f.text][f.mine[1] - 1], source[f.there[1] - 1]); assert.ok(f.mine[0] >= 1 && f.mine[1] <= texts[f.text].length); }
}
const SAID = 'Niecierpliwe jest wiosło nasze, dopóki nie dobije w Porcie';
const own4 = {
  s1: e('s1', 'text', { title: 'Kazanie', body: `Każdy szuka. Jak napisał ktoś dawno: ${SAID}, i to jest prawda.\n\nInny akapit: „${SAID}” [@q1, nr 4]. Koniec.` }),
  s2: e('s2', 'delivery', { texts: ['s1'], transcript: 'Mówię wam, niecierpliwe jest nasze wiosło i dopóki nie dobije w Porcie nie ma domu.' }),
  q1: e('q1', 'quote', { work: 'w1', locator: 'nr 4', text: `${SAID}.` }), w1: e('w1', 'work', { title: 'Listy z drogi', scheme: 'numbered' }),
  l1: e('l1', 'lit_text', { id: 'l', entity_type: 'text_resource', title: 'Modlitwa', text: `Panie, ${SAID.toLowerCase()} na wieki.`, revision: 1 }),
  song: e('song', 'work', { title: 'Pieśń o wiośle', lyrics: `1. Niecierpliwe jest wiosło nasze,\ndopóki nie dobije w Porcie,\nrzeko jasna.` })
};
const texts4 = Object.values(own4).flatMap((x) => m.ownText(x) ?? []), seeds4 = m.seedsOf(texts4), hits = [];
await m.throughThings(seeds4, Object.values(own4), { stopped: () => false, onFound: (t, f, hit) => hits.push([t, f, hit]) });
assert.deepEqual(texts4.map((t) => t.entry.id), ['s1', 's2']);
let all4 = []; const reach4 = reachOver(own4);
for (const [t, f, hit] of hits) if (!m.isConnected({ text: t, mine: f.mine }, hit, reach4)) all4 = m.addTo(all4, t, f.mine, hit);
const first = all4.find((p) => p.mine[0] < 10), second = all4.find((p) => p.text.entry.id === 's1' && p.mine[0] > 10);
assert.equal(first.words, SAID); assert.deepEqual(first.hits.map((h) => h.entry.id).sort(), ['l1', 'q1', 'song']);
assert.deepEqual(second.hits.map((h) => h.entry.id).sort(), ['l1', 'song'], 'the quotation that the text names there already is no proposal');
assert.deepEqual(m.citesIn('Raz dwa [@q1, nr 4] trzy.\n\n![@q2]\n\nCztery [@q3; @q4].'), [{ at: 2, key: 'q1' }, { at: 3, key: 'q2' }, { at: 4, key: 'q3' }]);
ok('found at random like by hand; quotation, prayer and song beside each other; what is named already is left out');

const block = (loc, words) => ({ type: 'paragraph', loc, text: words });
const manifest = e('st', 'sourcetext', { work: 'w1', scheme: 'numbered', edition: {}, parts: [{ id: 'sp', key: 'a', label: 'I', order: 0, blocks: 3, words: 40, first: 'nr 3', last: 'nr 5' }, { id: 'gone', key: 'b', label: 'II', order: 1, blocks: 1, words: 4 }] });
const parts = { sp: e('sp', 'sourcepart', { work: 'w1', blocks: [block('nr 3', 'Przyjaciel pisze do przyjaciela.'), block('nr 4', `Mówią wszyscy, że niecierpliwe jest wiosło nasze,7 dopóki nie dobije w Porcie.`), block('nr 5', 'Koniec listu.')] }) };
const with4 = { ...own4, st: manifest }, ground4 = groundOver(with4, parts), inBooks = [];
const shelf4 = m.booksIn(Object.values(with4), ground4), done4 = await m.throughBooks(seeds4, shelf4, ground4, { stopped: () => false, onFound: (t, f, hit) => inBooks.push([t, f, hit]) });
assert.deepEqual([shelf4.length, m.partsIn(shelf4), done4.closed], [1, 2, 1]);
const inBook = inBooks.find(([t, f]) => t.entry.id === 's1' && f.mine[0] < 10);
assert.equal(inBook[2].place.locator, 'nr 4');
const read = await m.wordsOf(inBook[2].place, ground4); assert.equal(read.state, 'same'); assert.ok(m.formsOf(read.text).join(' ').startsWith('niecierpliwe jest wiosło nasze'), read.text);
ok('in a book: the place and the numbers of the words, read back; a part that cannot be opened is counted');

/* -- 5 -- */
const still = JSON.stringify(own4);
for (const [name, hit, place] of [['quotation', first.hits.find((h) => h.entry.id === 'q1'), { work: 'w1', locator: 'nr 4' }], ['song', first.hits.find((h) => h.entry.id === 'song'), { work: 'song', locator: '' }], ['book', inBook[2], { work: 'w1', locator: 'nr 4' }]]) {
  const [one, ...rest] = m.connection(first, hit, reach4, 'Wiosło'); assert.equal(rest.length, 0, name);
  assert.equal(one.kind, 'wording'); assert.equal(one.data.text, undefined, 'it copies nothing');
  const at = m.readPlaces(one.data)[0]; assert.deepEqual({ work: at.work, locator: at.locator }, place);
  const got = await m.wordsOf(m.readCarrier(one.data.from), ground4); assert.deepEqual([got.state, got.text], ['same', SAID]);
  const now = { ...own4, [one.id]: e(one.id, one.kind, one.data) };
  assert.ok(m.isConnected(first, hit, reachOver(now)), `${name}: not proposed again`); assert.deepEqual(m.connectedFrom('s1', reachOver(now)).map((x) => x.id), [one.id]);
  const more = m.connection(first, first.hits.find((h) => h.entry.id === 'song'), reachOver(now), 'Wiosło'); assert.equal(more[0].id, one.id, 'a second source of the same words is a second place');
}
const pair = m.connection(first, first.hits.find((h) => h.entry.id === 'l1'), reach4, 'Wiosło');
assert.deepEqual(pair.map((s) => s.kind).sort(), ['textwork', 'wording', 'wording']);
assert.ok(m.isConnected(first, first.hits.find((h) => h.entry.id === 'l1'), reachOver({ ...own4, ...Object.fromEntries(pair.map((s) => [s.id, e(s.id, s.kind, s.data)])) })));
assert.equal(JSON.stringify(own4), still);
ok('a yes writes a pointer with its place; my text stays letter for letter');

/* -- 6 -- */
const look6 = reach4.look, token = (id) => id, quotes = ['„', '”'];
const picked = (entry, locator, words, whole = true) => ({ entry, locator, text: words, whole, carrier: null });
for (const words of ['Zwykłe słowa.', 'Gwiazdka * i _kreska_, [nawias] oraz $5 i {x} a^b ~c~ `d` <e> |f|', '# nie nagłówek', '1. nie lista', '- nie punkt', '> nie cytat', 'Wiersz pierwszy,\nwiersz drugi.', 'Akapit.\n\nDrugi akapit.', 'Ukośnik \\ i (![@q1]) nic']) for (const how of ['words', 'block']) {
  const made = m.markup(picked(own4.w1, 'nr 4; 5]', words), how, look6, token, quotes);
  const plain = m.plainText(made.text, true, 'plain', true).replace(/\\\$/g, '$').replace(/\s+/g, ' ').trim(), want = words.replace(/\s+/g, ' ').trim();
  assert.equal(how === 'words' ? plain.slice(1, -1) : plain, want, `${how}: ${made.text}`);
  assert.deepEqual(m.markupRefs(made.text), [{ key: 'w1', locator: 'nr 4, 5' }], made.text);
}
assert.deepEqual(m.waysOf(picked(own4.q1, '', 'x')), ['words', 'block', 'place', 'embed']); assert.deepEqual(m.waysOf(picked(own4.q1, '', 'x', false)), ['words', 'block', 'place']); assert.deepEqual(m.waysOf(picked(own4.w1, 'nr 1', '')), ['place']);
assert.equal(m.markup(picked(own4.q1, '', 'x'), 'embed', look6, token, quotes).text, '![@q1]');
assert.deepEqual([...m.toldApart([{ id: 'a', name: 'Psalm 23', facts: ['polski', 'Wujek, Ps 22', 'Dom', 'Pan mię'] }, { id: 'b', name: 'Psalm 23', facts: ['polski', 'Nowa, Ps 23', 'Dom', 'Pan mój'] }, { id: 'c', name: 'Psalm 24', facts: ['polski', '', 'Dom', 'Pańska'] }])],
  [['a', 'Wujek, Ps 22 · Pan mię'], ['b', 'Nowa, Ps 23 · Pan mój']], 'only what differs is said, and only where the names are the same');
const version = e('v', 'wording', { text: 'Słowa', places: [{ id: 'p1', work: 'w1', locator: 'nr 5' }] }), loose = e('v2', 'wording', { text: 'Słowa' });
assert.deepEqual([m.named(picked(version, '', 'Słowa'), look6), m.named(picked(loose, '', 'Słowa'), look6), m.named(picked(own4.q1, '', 'x'), look6)], [{ id: 'w1', locator: 'nr 5' }, { id: 'v2', locator: '' }, { id: 'q1', locator: '' }]);
assert.deepEqual([m.takenBy(picked(version, '', ''), ['work', 'quote'], look6), m.takenBy(picked(loose, '', ''), ['work'], look6), m.takenBy(picked(own4.q1, '', ''), ['work'], look6), m.takenBy(picked(own4.w1, 'nr 1', ''), ['work'], look6)], [{ id: 'w1', locator: 'nr 5' }, null, { id: 'w1', locator: 'nr 4' }, { id: 'w1', locator: 'nr 1' }]);
const spoken = m.asWording(e('d', 'delivery', { transcript: '[0:00] Kochani, prom czeka.\n\n[0:14] On rusza pierwszy.\n\nA my za nim.' })), units = spoken.divisions[0].units;
assert.deepEqual(['Kochani', 'rusza', 'za nim'].map((w) => m.minuteAt(units, spoken.text.indexOf(w))), ['0:00', '0:14', '0:14']);
assert.equal(m.minuteAt(m.asWording(e('d2', 'delivery', { transcript: 'Bez czasu.' })).divisions[0].units, 0), '');
ok('what the picker writes is read as the same words with the same place; words that were spoken have their minute');

/* -- 7 -- */
const r7 = seeded(5), many = Array.from({ length: 30000 }, (_, i) => `${'bcdfghklmnprstwz'[i % 16]}${'aeiouy'[Math.floor(r7() * 6)]}${'bcdfghklmnprstwz'[Math.floor(r7() * 16)]}${'aeiou'[Math.floor(r7() * 5)]}${i.toString(36).replace(/\d/g, 'q')}`), talk = (n) => Array.from({ length: n }, () => many[Math.floor(r7() ** 2 * many.length)]);
const sermons = Array.from({ length: 400 }, (_, i) => e(`k${i}`, 'text', { body: talk(1500).join(' ') })), prayers = Array.from({ length: 7000 }, (_, i) => e(`m${i}`, 'lit_text', { id: `m${i}`, entity_type: 'text_resource', title: 'M', text: talk(90).join(' '), revision: 1 }));
let t0 = performance.now(); const own7 = sermons.flatMap((x) => m.ownText(x) ?? []), seeds7 = m.seedsOf(own7), built = performance.now() - t0;
t0 = performance.now(); await m.throughThings(seeds7, prayers, { stopped: () => false, onFound: () => undefined }); const things = performance.now() - t0;
const chapter = Array.from({ length: 200 }, () => talk(10000)); chapter[77].splice(500, 12, ...m.formsOf(sermons[9].data.body).slice(100, 112));
t0 = performance.now(); let got7 = 0; for (const c of chapter) got7 += m.runPast(seeds7, c).filter((f) => f.same >= 12 && f.text === 9).length; const run = performance.now() - t0;
assert.equal(got7, 1);
assert.ok(built < 20000 && things < 20000 && run < 20000, `${built} ${things} ${run}`);
ok(`speed: 400 texts read in ${Math.round(built)} ms, 7,000 prayers in ${Math.round(things)} ms, 2,000,000 words of books run past in ${Math.round(run)} ms`);
console.log(`${passed} checks passed.`);
} finally { await rm(workspace, { recursive: true, force: true }); }
