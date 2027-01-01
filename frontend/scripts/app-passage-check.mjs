/**
 * PASSAGES (`library/passage/`), without a browser, with invented books only:
 *   1. running words: notes, formulas, words divided at the end of a line or a page, numbers glued to a word;
 *   2. chapters and paragraphs as a reader counts them; never the key of a part, never the number of a file;
 *   3. the hints: words that stand once, never one that stands differently in another copy; no more than a handful is ever stored;
 *   4. the address: written, read back, public description, a page only of the edition the id names;
 *   5. where it leads: here, moved, changed, gone;
 *   6. a scene in an electronic copy and in a printed one with other pages: how often the estimated page is right;
 *   7. the nine places of the order as addresses.
 *
 *   node scripts/app-passage-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-passage-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['stream', 'chapters', 'hints', 'estimate', 'address', 'locate', 'place', 'entry', 'keep', 'see'].map((m) => `export * as ${m} from '${app}library/passage/${m}';`).join('\n') + `\nexport { parsePath } from '${app}routes';\nexport * as loc from '${app}library/locations';\nexport { planLibraryImport, exportLibrary, libraryDescription, LIBRARY_FORMAT, LIBRARY_VERSION } from '${app}library/libraryJson';\nexport { hiddenIn, newlyHidden } from '${app}refs/publicOnly';\nexport { kindOf } from '${app}library/libraryKinds';\nexport { refuseHidden } from '${app}refs/guard';\nexport { openLibraries } from '${app}library/library';\nexport { storeOf } from '${app}library/libraryStore';\n`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  let passed = 0;
  const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };
  const p = (text, more = {}) => ({ type: 'paragraph', text, ...more }), h = (text, more = {}) => ({ type: 'heading', level: 2, text, ...more });
  const said = (blocks) => m.stream.streamOf(blocks).map((t) => t.said).join(' ');

  /* 1 */
  const s1 = m.stream.streamOf([p('Pokój[^41] stał nad Rzeką5, w oto-\nczeniu $x^2$ drzew{{note 3}}. Biało-czerwony¹ dom Porcie7.'), p('Szli przez most, a woda pły-'), { type: 'page', page: '12' }, p('nęła dalej.')]);
  assert.equal(s1.map((t) => t.said).join(' '), 'Pokój stał nad Rzeką w otoczeniu drzew Biało czerwony dom Porcie Szli przez most a woda płynęła dalej');
  assert.deepEqual(s1.filter((t) => t.bad).map((t) => t.said), ['Rzeką', 'otoczeniu', 'Porcie', 'płynęła']);
  assert.deepEqual(s1.filter((t) => t.cut).map((t) => t.said), ['stał', 'w', 'drzew', 'Biało', 'dom']);
  assert.equal(s1.at(-1).page, 12);
  assert.equal(s1[0].form, 'pokoj');
  assert.deepEqual(m.stream.formsIn('Biało-czerwony dom Porcie7'), ['bialo', 'czerwony', 'dom', 'porcie']);
  assert.equal(m.stream.printed(m.stream.streamOf([p('Idź, rzekł „Lis” – i poszli.')]), 1, 3), 'rzekł „Lis” – i');
  ok('running words: notes, formulas, divided words and glued numbers');

  /* 2 */
  const { copyOf, chaptersOf, countParagraphs, numberIn } = m.chapters;
  const part = (key, label, blocks) => ({ key, label, blocks });
  const german = copyOf([
    part('cz-a-rozdz-01', 'cz-a-rozdz-01', [h('Rozdział pierwszy. Prom'), p('Odc. 4: „Głos Przewoźnika”, nr 12, 3 V 1902'), p('Pierwszy akapit.'), p('Drugi akapit, który biegnie dalej i'), { type: 'page', page: '9' }, p('kończy się za stroną.'), p('[^1] przypis pierwszy'), p('Rysunek 1. Prom'), { type: 'quote', text: 'Wiersz.' }, p('Trzeci akapit.')]),
    part('cz-a-rozdz-02', 'cz-a-rozdz-02', [h('Rozdział drugi. Most'), p('Jeden.'), p('5\t „Prom”, s. 31.'), p('Dwa.')])
  ], 'outline');
  const g = chaptersOf(german);
  assert.deepEqual(g.map((c) => c.label), ['Rozdział pierwszy. Prom', 'Rozdział drugi. Most']);
  assert.ok(!JSON.stringify(g).includes('cz-a'), 'the key of a part is not shown');
  assert.deepEqual([...countParagraphs(german, g[0]).numbers].map(([b, n]) => `${b}:${n}`), ['2:1', '3:2', '5:2', '8:2', '9:3']);
  assert.deepEqual([...countParagraphs(german, g[1]).numbers.values()], [1, 2]);
  /* files of an electronic book: "cz. 20" is no part of the book */
  const files = copyOf([1, 2, 3, 4].map((n) => part(`f${n}`, `f${n}`, [h(`Rozdział ${n}`, { loc: `cz. ${n + 18}, rozdz. ${n}` }), p('Ala.'), p('Ola.')])), 'outline');
  assert.equal(m.place.placeInCopy(files, 11, 11, 'ebook'), 'rozdz. 4, ak. 2');
  const real = copyOf([1, 2].flatMap((c) => [1, 2, 3].map((n) => part(`f${c}${n}`, `f${c}${n}`, [h(`Rozdział ${n}`, { loc: `cz. ${c}, rozdz. ${n}` }), p('Ala.')]))), 'outline');
  assert.equal(m.place.placeInCopy(real, 11, 11, 'ebook'), 'cz. 2, rozdz. 3, ak. 1');
  assert.equal(m.place.placeInCopy(german, 9, 9, 'ebook'), '„Rozdział pierwszy. Prom”, ak. 3');
  assert.deepEqual(['V', '5.', 'Rozdział XII. Lis', 'I poszli dalej', 'Rozdział', 'C. d.', 'XIV – Bal'].map(numberIn), [5, 5, 12, undefined, undefined, undefined, 14]);
  assert.deepEqual(chaptersOf(copyOf([part('a', 'Tom II, rozdział 3', [p('x.')]), part('b', 'Tom II, rozdział 4', [p('y.')])], 'pages')).map((c) => [c.volume, c.number]), [[2, 3], [2, 4]]);
  ok('chapters and paragraphs as a reader counts them');

  /* An invented novel: made by rule, so that nothing of anybody stands here. */
  let seed = 7;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const syl = ['ra', 'mo', 'li', 'ta', 'ke', 'zo', 'wi', 'du', 'pra', 'sto', 'gło', 'cze', 'nia', 'wał', 'ści', 'szę', 'by', 'ło', 'ją', 'ka', 'ry', 'ne'];
  const make = () => { const n = 1 + Math.floor(rnd() * 4.4); let w = ''; for (let i = 0; i < n; i += 1) w += syl[Math.floor(rnd() * syl.length)]; return w; };
  const stock = Array.from({ length: 24000 }, make), pick = () => stock[Math.floor(rnd() ** 4 * stock.length)];
  const sentence = () => { const n = 4 + Math.floor(rnd() * 16); let s = ''; for (let i = 0; i < n; i += 1) s += (i === 0 ? '' : rnd() < 0.12 ? ', ' : ' ') + pick(); return `${s[0].toUpperCase()}${s.slice(1)}${rnd() < 0.8 ? '.' : rnd() < 0.5 ? '?' : '!'}`; };
  const novel = Array.from({ length: 24 }, () => Array.from({ length: 45 + Math.floor(rnd() * 110) }, () => {
    const talk = rnd() < 0.45, n = talk ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 8);
    return `${talk ? '– ' : ''}${Array.from({ length: n }, sentence).join(' ')}`;
  }));
  const ebook = copyOf(novel.map((ps, i) => part(`x-${i + 1}`, `x-${i + 1}`, [h(`Rozdział ${i + 1}`), ...ps.map((t) => p(t))])), 'outline');

  /* 3 */
  const H = m.hints;
  const at = (c, n) => ebook.blocks.indexOf(ebook.blocks.filter((b) => b.type === 'heading')[c]) + n;
  const words = (text, a, b) => text.replace(/^– /, '').split(/\s+/).slice(a, b).join(' ');
  const scene = novel[4][20], found = H.findInCopy(ebook, `${words(scene, 0, 400)} ${novel[4][21]}`, at(4, 21));
  assert.ok(found !== null);
  const hints = H.hintsFor(ebook, found);
  assert.deepEqual(hints.chapter, { label: 'Rozdział 5', number: 5 });
  assert.equal(hints.paragraph, 21);
  assert.ok(hints.first.split(' ').length >= 4 && hints.first.split(' ').length <= 6);
  assert.equal(hints.once, true);
  assert.ok(!/[.,!?–]/.test(hints.search) && ebook.blocks.filter((b) => b.text.includes(hints.search)).length === 1, 'the words for the search stand once, with only blanks between');
  assert.equal(hints.around.length, 3);
  assert.ok(hints.percent > 5 && hints.percent < 60 && hints.page === undefined);
  /* never a word that stands differently elsewhere */
  const glued = copyOf([part('a', 'a', [h('Rozdział 1'), p('Spokojny strumień Porcie7. Zielona łąka czekała cierpliwie nad brzegiem rzeki, a oto-\nczenie milczało.')])], 'outline');
  const gh = H.hintsFor(glued, H.findInCopy(glued, 'Spokojny strumień Porcie7. Zielona łąka czekała cierpliwie nad brzegiem rzeki, a otoczenie milczało'));
  assert.equal(gh.search, 'Zielona łąka czekała cierpliwie');
  assert.ok(![gh.first, gh.last, gh.search, ...gh.around].join(' ').match(/Porcie|otoczenie|\d/), JSON.stringify(gh));
  /* over the border of two paragraphs, signs and accents left out */
  assert.ok(H.findInCopy(glued, 'zielona LAKA czekala') !== null);
  const settled = H.settleHints({ first: scene, last: scene, search: scene, around: scene.split(' '), percent: 3 });
  assert.ok([settled.first, settled.last, settled.search].every((x) => x.split(/\s+/).length <= 6) && settled.around.length === 3);
  /* words without blanks between them are no way round the six, nor is the name of a chapter */
  const glue = 'słowo'.repeat(300), glued9 = H.settleHints({ first: glue, last: `a ${glue}`, search: glue, around: [glue], chapter: { label: `Rozdział ${glue}`, number: 4 } });
  assert.deepEqual([glued9.first, glued9.last, glued9.search, glued9.around[0], glued9.chapter.label].map((x) => x.length), [90, 90, 90, 40, 120]);
  ok('hints: words that stand once, never a word that stands differently elsewhere, a handful at most');

  /* 4 */
  const A = m.address, U = (n) => `01a0${String(n).padStart(4, '0')}-0000-7000-8000-000000000000`;
  const back = (path) => { const a = m.parsePath(path); assert.equal(a.route, 'passage'); return A.readPassagePath(a.slug, a.tail, new URLSearchParams(path.split('?')[1] ?? '').get('in')); };
  const one = { id: U(1), place: 't. 1, rozdz. 5', first: ['pierwsze', 'slowa', 'sceny', 'tu'], last: ['i', 'ostatnie', 'jej', 'slowa'], in: U(9) };
  assert.equal(A.passagePath(one), `#/passage/${U(1)}/t._1,_rozdz._5/pierwsze-slowa-sceny-tu...i-ostatnie-jej-slowa?in=${U(9)}`);
  assert.deepEqual(back(A.passagePath(one)), one);
  assert.deepEqual(back(encodeURI(A.passagePath({ ...one, place: 'Łk 10,30-37', first: [], last: [], in: undefined }))), { id: U(1), place: 'Łk 10,30-37', first: [], last: [] });
  for (const place of ['Ps 51(50),3', 'a/b?c#d%e', 'nr 24']) assert.equal(back(A.passagePath({ id: U(1), place, first: [], last: [] })).place, place);
  assert.deepEqual(back(A.passagePath({ id: U(1), place: '', first: ['jeden', 'dwa'], last: [] })), { id: U(1), place: '', first: ['jeden', 'dwa'], last: [] });
  assert.equal(A.readPassagePath('nie-id', ['x']), null);
  const work = (n, data) => ({ id: U(n), kind: 'work', data: { workType: 'book', title: 'Rzeka', ...data } });
  const mine = work(2, { editionOf: [U(3)], year: '2009', publisher: 'Brzeg' }), root = work(3, {}), twin = work(4, { editionOf: [U(3)], year: '2009', publisher: 'Brzeg' });
  const open = (...n) => (id) => n.map(U).includes(id);
  const made = (work_, locator, isPublic, others = []) => A.addressOf({ work: work_, locator, isPublic, others, libraryOf: () => U(8), first: 'Zielona łąka czekała', last: 'nad brzegiem' });
  assert.deepEqual([made(mine, 's. 45', open()).narrow, made(mine, 's. 45', open()).address.id, made(mine, 's. 45', open()).address.place, made(mine, 's. 45', open()).address.in], [true, U(2), 's. 45', undefined]);
  /* the page belongs to the private edition: under the id of another one it is left out, a chapter is not */
  assert.deepEqual([made(mine, 's. 45', open(3), [root]).address.id, made(mine, 's. 45', open(3), [root]).address.place, made(mine, 's. 45', open(3), [root]).pageLeft], [U(3), '', true]);
  assert.equal(made(mine, 'rozdz. 3, s. 45', open(3), [root]).address.place, 'rozdz. 3');
  assert.deepEqual([made(mine, 's. 45', open(3, 4), [root, twin]).address.id, made(mine, 's. 45', open(3, 4), [root, twin]).address.place], [U(4), 's. 45']);
  assert.equal(made(mine, 's. 45', open(4), [root, twin]).address.in, U(8));
  /* a Bible with the Greek counting: the address says the number its page will read */
  const wujek = work(6, { workType: 'bible', psalms: 'greek' }), modern = work(7, { workType: 'bible', editionOf: [U(6)] });
  assert.deepEqual([made(wujek, 'Ps 22,1-6', open(6)).address.place, made(modern, 'Ps 23,1-6', open(6), [wujek]).address.place, made(modern, 'Ps 116', open(6), [wujek]).address.place, made({ ...wujek, data: { ...wujek.data, editionOf: [U(7)] } }, 'Ps 22,4', open(7), [modern]).address.place], ['Ps 22,1-6', 'Ps 22,1-6', '', 'Ps 23,4']);
  const vulgate = copyOf([part('ps', 'Ps', [p('Pan rządzi mną.', { loc: 'Ps 22,1' }), p('Pańska jest ziemia.', { loc: 'Ps 23,1' })])], 'bible', { psalms: 'greek' });
  assert.deepEqual([chaptersOf(vulgate).map((c) => c.label), m.locate.locatePassage(vulgate, { place: made(wujek, 'Ps 22,1', open(6)).address.place, first: ['pan', 'rzadzi'], last: [] }).state], [['Ps 22', 'Ps 23'], 'here']);
  assert.deepEqual(A.passageIdsIn(`Zob. [scena](#/passage/${U(2)}/s._45) i ${U(3)}`), [U(2)]);
  ok('the address: readable, read back, public description first, no page of another edition');

  /* 5 */
  const L = m.locate.locatePassage;
  const first = m.stream.formsIn(hints.first), last = m.stream.formsIn(hints.last), chapter5 = { place: 'rozdz. 5', first, last };
  const numbered = copyOf(novel.map((ps, i) => part(`x-${i + 1}`, `x-${i + 1}`, [h(`Rozdział ${i + 1}`, { loc: `rozdz. ${i + 1}` }), ...ps.map((t) => p(t))])), 'outline');
  assert.equal(L(numbered, chapter5).state, 'here');
  assert.deepEqual(L(numbered, chapter5).blocks, [at(4, 21), at(4, 22)]);
  /* the chapters are counted differently in this edition: the words decide */
  assert.equal(L(numbered, { ...chapter5, place: 'rozdz. 7' }).state, 'moved');
  assert.deepEqual(L(numbered, { ...chapter5, place: 'rozdz. 7' }).blocks, [at(4, 21), at(4, 22)]);
  const other = copyOf(novel.map((ps, i) => part(`x-${i + 1}`, '', [h(`Rozdział ${i + 1}`, { loc: `rozdz. ${i + 1}` }), ...ps.map((t, k) => p(i === 4 && k === 20 ? 'Zupełnie inne zdanie stoi tutaj.' : t))])), 'outline');
  assert.equal(L(other, chapter5).state, 'changed');
  assert.equal(L(other, { ...chapter5, place: 'rozdz. 70' }).state, 'gone');
  assert.equal(L(numbered, { place: '', first, last }).state, 'here');
  assert.equal(L(numbered, { place: 'rozdz. 5', first: [], last: [] }).state, 'here');
  /* a page and a chapter: the structure decides */
  const psalm = copyOf([part('ps', 'Ps 22', [p('Boże mój.', { loc: 'Ps 22,2' }), p('Wołam.', { loc: 'Ps 22,3' })])], 'bible');
  assert.deepEqual(L(psalm, { place: 'Ps 22,2a', first: [], last: [] }), { ...L(psalm, { place: 'Ps 22,2', first: [], last: [] }), wholeVerse: true });
  ok('here, moved, changed and gone; the words decide; half a verse shows the whole one and says so');

  /* 6 — the novel printed: lines of so many letters, pages of so many lines, a chapter begins on a new page or runs on */
  const print = (text, { width, lines, down, runOn }) => {
    let page = 7, line = 0;
    return text.map((ps) => {
      if (!runOn || line > lines - 8) { page += 1; line = 0; } else line += 3;
      line += down;
      const from = page, where = [];
      for (const t of ps) {
        let col = 3; const row = [];
        for (const w of t.split(' ')) { if (col + w.length > width) { col = 0; line += 1; if (line >= lines) { line = 0; page += 1; } } row.push(page); col += w.length + 1; }
        where.push(row); line += 1; if (line >= lines) { line = 0; page += 1; }
      }
      return { from, to: line === 0 ? page - 1 : page, where };
    });
  };
  const editions = [{ width: 58, lines: 36, down: 9 }, { width: 64, lines: 42, down: 4 }, { width: 50, lines: 31, down: 13 }, { width: 66, lines: 38, down: 2, runOn: true }, { width: 46, lines: 33, down: 6 }];
  const E = m.estimate;
  const measure = (learn) => {
    let n = 0, exact = 0, far = 0;
    editions.forEach((e, k) => {
      const book = print(novel, e), hits = [];
      seed = 100 + k;
      for (let i = 0; i < 120; i += 1) {
        const c = Math.floor(rnd() * novel.length), k2 = Math.floor(rnd() * novel[c].length), percent = H.hintsFor(ebook, H.blocksInCopy(ebook, [at(c, k2 + 1)])).percent;
        const { from, to, where } = book[c], really = where[k2][0], guess = E.guessPage({ chapter: String(c), first: from, last: to, percent }, hits);
        n += 1; if (guess.page === really) exact += 1; if (Math.abs(guess.page - really) > 1) far += 1;
        if (learn) hits.push({ chapter: String(c), first: from, last: to, percent, page: really });
      }
    });
    return { n, exact: Math.round((exact / n) * 1000) / 10, far };
  };
  const plain = measure(false), learnt = measure(true);
  console.log(`     estimated page: ${plain.exact} % exact of ${plain.n}, ${plain.far} more than one page off; with pages found before in the same copy ${learnt.exact} %, ${learnt.far} off`);
  assert.ok(plain.exact >= 74 && plain.far === 0 && learnt.exact > plain.exact && learnt.far === 0);
  assert.equal(E.guessPage({ chapter: 'a', first: 9, last: 9, percent: 80 }).page, 9);
  assert.equal(E.guessPage({ chapter: 'a', first: 9, last: 8, percent: 80 }), null);
  assert.equal(E.guessTime(50, 600, 1200), 900);
  ok('a scene in an electronic copy, found in five imagined printed ones');

  /* 7 */
  for (const [typed, back2] of [['Łk 10,30–37', 'Łk 10,30-37'], ['Łk 1,26–2,5', 'Łk 1,26-2,5'], ['Mt 5,3-12; 6,1', 'Mt 5,3-12; Mt 6,1'], ['Rdz 1,1–2,4a', 'Rdz 1,1-2,4a'], ['Ps 23', 'Ps 23'], ['Ps 51(50),3', 'Ps 51(50),3'], ['1 Kor 13', '1 Kor 13'], ['2 J 4', '2 J 4'], ['Ps 22,2a', 'Ps 22,2a']]) {
    const bible = { id: U(5), kind: 'work', data: { workType: 'bible', title: 'Pismo' } }, a = A.addressOf({ work: bible, locator: typed, isPublic: () => true });
    const read = back(encodeURI(A.passagePath(a.address)));
    assert.equal(read.place, back2);
    assert.deepEqual(m.loc.parsePlace(read.place, 'bible').spans.map((x) => [x.from, x.to]), m.loc.parsePlace(typed, 'bible').spans.map((x) => [x.from, x.to]), typed);
  }
  ok('the nine places of the order as addresses');
  /* 8 — a text that says no places of its own: the app counts, and finds again what it counted */
  const bare = copyOf(novel.map((ps, i) => part(`x-${i + 1}`, `x-${i + 1}`, [h(`Rozdział ${i + 1}`), ...ps.map((t) => p(t))])), 'outline');
  const counted = m.place.placeInCopy(bare, at(4, 21), at(4, 22), 'ebook');
  assert.match(counted, /^rozdz\. 5, ak\. \d+–\d+$/);
  assert.deepEqual(m.locate.blocksCounted(bare, counted), [at(4, 21), at(4, 22)]);
  assert.equal(L(bare, { place: counted, first, last }).state, 'here');
  assert.equal(L(bare, { place: 'rozdz. 5', first, last }).state, 'here');
  assert.equal(L(bare, { place: 'rozdz. 7', first, last }).state, 'moved');
  assert.equal(L(bare, { place: 'rozdz. 700', first: [], last: [] }).state, 'gone');
  const titled = copyOf([part('a', 'a', [h('Burza'), p('Jeden.'), p('Dwa.')]), part('b', 'b', [h('Cisza'), p('Trzy.'), p('Cztery.')])], 'outline');
  assert.equal(m.place.placeInCopy(titled, 5, 5, 'ebook'), '„Cisza”, ak. 2');
  assert.deepEqual(m.locate.blocksCounted(titled, '„Cisza”, ak. 2'), [5]);
  ok('places counted by the app lead back to the same paragraphs');

  /* 9 — the stored passage */
  const EN = m.entry, data9 = EN.dataOfHints(hints, { work: U(2), locator: 'rozdz. 5' }), kept9 = EN.hintsOfEntry(data9);
  for (const k of ['first', 'last', 'search', 'around', 'percent', 'percentTo', 'paragraph', 'chapter']) assert.deepEqual(kept9[k], hints[k], k);
  assert.ok(!('page' in data9), 'a page belongs to an edition');
  const byHand = EN.withHand(data9, { ...data9, paragraph: 99, first: 'inne pierwsze słowa' });
  assert.deepEqual(byHand.hand, ['first', 'paragraph']);
  assert.deepEqual([EN.dataOfHints(hints, byHand).paragraph, EN.dataOfHints(hints, byHand).first, EN.dataOfHints(hints, byHand).last], [99, 'inne pierwsze słowa', hints.last]);
  const long9 = 'jeden dwa trzy cztery pięć sześć siedem osiem dziewięć', said9 = [];
  const cut9 = EN.settlePassage({ work: U(2), first: long9, search: long9, around: ['raz', 'dwa', 'trzy', 'cztery'], scene: 'x'.repeat(900), percent: 140 }, (l) => said9.push(l));
  assert.deepEqual([cut9.first, cut9.search, cut9.around, cut9.scene.length, cut9.percent, said9.length], ['jeden dwa trzy cztery pięć sześć', 'jeden dwa trzy cztery pięć sześć', ['raz', 'dwa', 'trzy'], 400, undefined, 3]);
  const told9 = [], wide9 = { work: U(2), chapter: long9.repeat(20), note: 'xy'.repeat(4000), editions: [{ name: long9.repeat(20), first: 1, last: 2 }] }, narrow9 = EN.settlePassage(wide9, (l) => told9.push(l));
  assert.deepEqual([narrow9.chapter.length, narrow9.note.length, narrow9.editions[0].name.length, narrow9.editions[0].last, told9.length], [120, 1000, 120, 2, 2]);
  /* also what came in another way is shown no longer than that */
  assert.deepEqual([EN.editionsIn(wide9)[0].name.length, EN.hintsOfEntry(wide9).chapter.label.length, EN.sceneOf({ scene: 'y'.repeat(9000) }).length], [120, 120, 400]);
  /* the import cuts as well, whatever a document says */
  const doc9 = { format: m.LIBRARY_FORMAT, version: m.LIBRARY_VERSION, entries: [{ kind: 'work', key: 'a-book', data: { workType: 'book', title: 'Prom' } }, { kind: 'passage', key: 'scena', data: { ...m.kindOf('passage').example.data, first: long9, editions: [{ name: 'Brzeg 1998', first: 41, last: 60, page: 51 }] } }] };
  const plan9 = m.planLibraryImport(doc9, { get: () => undefined, byKey: () => undefined });
  assert.equal(plan9.error, undefined, String(plan9.error));
  const made9 = plan9.drafts.find((d) => d.kind === 'passage');
  assert.equal(made9.data.first, 'jeden dwa trzy cztery pięć sześć');
  assert.equal(made9.data.work, plan9.drafts.find((d) => d.kind === 'work').id);
  assert.deepEqual(EN.editionsIn(made9.data), [{ name: 'Brzeg 1998', first: 41, last: 60, page: 51 }]);
  assert.ok(plan9.warnings.some((w) => w.includes('scena') || w.includes('rozdz. 4')), plan9.warnings.join(' | '));
  const list = plan9.drafts.map((d) => ({ id: d.id, kind: d.kind, key: d.key, data: d.data })), look9 = { get: (id) => list.find((e) => e.id === id), byKey: (k) => list.find((e) => e.key === k.replace(/^@/, '')) };
  const again9 = m.planLibraryImport(m.exportLibrary('L', list, look9), { ...look9, all: () => list });
  assert.deepEqual([again9.error, again9.created, again9.updated], [undefined, 0, 0], 'what goes out comes back the same');
  ok('the stored passage: numbers and a few words, by hand stays, import and export');

  /* 10 — nothing public leads to a private address */
  const world = { resolve: () => undefined, homeOf: (id) => (id === U(2) ? { libraryId: 'P', name: 'Prywatna', title: 'X' } : id === U(3) ? { libraryId: 'O', name: 'Otwarta', title: 'Y' } : undefined), isPublic: (id) => id === 'O' };
  const text10 = { body: `Zob. [scena](#/passage/${U(2)}/rozdz._5) i [druga](#/passage/${U(3)})` };
  assert.deepEqual(m.hiddenIn('text', text10, world).map((x) => x.target), [U(2)]);
  assert.deepEqual(m.newlyHidden('text', text10, text10, world), []);
  assert.equal(m.see.maySee({ work: {}, opened: false, visitor: true }), 'hints');
  m.see.setMaySee(() => 'text');
  assert.equal(m.see.maySee({ work: {}, opened: false, visitor: true }), 'hints', 'no answer shows what is not open');
  m.see.setMaySee(null);
  /* what the device kept can be anything */
  assert.deepEqual(m.keep.readMyCopy({ kind: 'x', chapters: { a: [1, 2], b: 'c' }, hits: [{ chapter: 'a', first: 1, last: 2, percent: 5, page: 1 }, { page: 1 }] }), { chapters: { a: [1, 2] }, times: {}, hits: [{ chapter: 'a', first: 1, last: 2, percent: 5, page: 1 }] });
  assert.equal(m.keep.withHit(m.keep.withHit([], { chapter: 'a', first: 1, last: 9, percent: 50, page: 4 }), { chapter: 'a', first: 1, last: 9, percent: 50, page: 5 }).length, 1);
  /* a public passage may name a public description whose text lies closed; never a closed description */
  const row = (libraryId, open) => ({ libraryId, areaId: `area-${libraryId}`, kind: 'books', writes: true, entries: 1, epoch: 1, nameSealed: '', nameEpoch: 1, areaPublic: open, areaRuleAt: open ? '2026-01-01T00:00:00Z' : null });
  const rows = [row(U(70), true), row(U(71), false)], ring = {};
  await m.openLibraries(ring, rows);
  const stores = rows.map((r) => m.storeOf(ring, r)), put = (s, id, kind, data) => s.put({ libraryId: s.libraryId, id, kind, data, version: 1, epoch: 1, createdAt: '', updatedAt: '', publishedAt: null, publishedAs: null });
  put(stores[0], U(72), 'work', { title: 'Open book' }); put(stores[1], U(73), 'work', { title: 'Closed book' }); put(stores[1], U(74), 'sourcetext', { work: U(72), scheme: 'pages', parts: [] });
  const save = (data) => m.refuseHidden(U(70), 'passage', data, undefined, (x) => x, stores).then(() => 'saved', (e) => e.message);
  assert.equal(await save({ work: U(72), first: 'raz dwa trzy' }), 'saved');
  assert.match(await save({ work: U(73), first: 'raz dwa trzy' }), /Closed book/);
  assert.match(await save({ work: U(72), note: `#/passage/${U(73)}` }), /Closed book/);
  ok('a private address in a public text is found, a public passage never names a closed book; the device');
  console.log(`\n${passed} groups passed`);
} finally { await rm(workspace, { recursive: true, force: true }); }
