/**
 * FETCHING A PASSAGE (`library/fetch/`): templates, places, addresses, the way of a foreign page through the app, recognising, the nine places, attacks,
 * and noise. No website is asked: every page here is invented, in the shapes that websites have.
 *
 *   node scripts/app-fetch-check.mjs [seed] [a file with templates to look at]
 */
import { useLocale } from './i18n-node.mjs';
import * as pages from './fixtures/fetch-pages.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = await mkdtemp(join(tmpdir(), 'app-fetch-'));
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(join(dir, 'in.ts'), ['template', 'clean', 'html', 'plan', 'recognise', 'request', 'passage', 'office', 'shelf', 'check', '../passage/stream'].map((f) => `export * from '${app}library/fetch/${f}';`).join('\n'));
await build({ entryPoints: [join(dir, 'in.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'out.mjs'), logLevel: 'error', loader: { '.json': 'json' } });
const m = await import(pathToFileURL(join(dir, 'out.mjs')).href);
await rm(dir, { recursive: true, force: true });

let ok = 0, bad = 0;
const is = (name, got, want = true) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) ok += 1; else { bad += 1; console.log(`FAILED  ${name}\n   got  ${a?.slice(0, 900)}\n   want ${b?.slice(0, 900)}`); }
};
const vectors = JSON.parse(await readFile(new URL('./fixtures/fetch-sources.json', import.meta.url), 'utf8'));
const read = (raw) => { const r = m.readTemplate(raw); if (r.template === null) console.log('template:', JSON.stringify(r.faults)); return r.template; };
const T = Object.fromEntries(vectors.good.map((g) => [g.key, read(g)]));

/* -- 1 Templates ------------------------------------------------------------------------------------------------------------------------------- */
for (const g of vectors.good) is(`good: ${g.key}`, T[g.key] !== null);
for (const b of vectors.bad) { const raw = structuredClone(vectors.good[0]); Object.assign(raw, b.set); Object.assign(raw.read, b.read); is(`bad: ${b.says}`, m.readTemplate(raw).template, null); }
is('a template that is no object', [null, 1, 'x', []].map((x) => m.readTemplate(x).template), [null, null, null, null]);
is('too much', m.readTemplate({ ...vectors.good[0], books: { Gen: 'x'.repeat(70000) } }).faults[0].why, 'size');
{ const raw = structuredClone(vectors.good[0]); delete raw.read.titled; is('without a sign that it is the right page', m.readTemplate(raw).faults.some((f) => f.at === 'read.signs')); }
{ const raw = structuredClone(vectors.good[2]); raw.use = 'me'; is('to listen to: a link and nothing else', m.readTemplate(raw).template, null); }
is('selectors: read', ['span.num', '.A4srod*', '#x', 'p[data-chapter=3]', '[style*=font-size:85%]', 'a[name]'].every((s) => m.readSelector(s) !== null));
is('selectors: refused', ['', '*', 'p > a', 'p a', 'p:hover', '[x', 'p,a', '.a.b.c.d.e.f.g', 'x{'].map((s) => m.readSelector(s)), Array(9).fill(null));
const sel = (s, tag, attrs) => m.fits(m.readSelector(s), tag, (n) => attrs[n]);
is('selectors: fit', [sel('span.num', 'span', { class: 'a num b' }), sel('span.num', 'span', { class: 'number' }), sel('.A4srod*', 'p', { class: 'x A4srodtytul2' }), sel('[a]', 'p', {}), sel('p[a^=he]', 'p', { a: 'hello' })], [true, false, true, false, true]);
is('an address cannot leave its host', m.fillAddress('https://shelf.example.org/wiki/{page}', { page: '//evil.example/..%2f?x#y' }, 'shelf.example.org') === null || m.addressOk(m.fillAddress('https://shelf.example.org/wiki/{page}', { page: '//evil.example/..%2f?x#y' }, 'shelf.example.org'), 'shelf.example.org'));
is('an address does not go up', m.fillAddress('https://shelf.example.org/wiki/{page}', { page: '../../x' }, 'shelf.example.org'), null);
is('a hole nobody filled', m.fillAddress('https://shelf.example.org/{page}', {}, 'shelf.example.org'), null);
is('no name of an object fills a hole', m.fillAddress('https://shelf.example.org/{title}', Object.create({ title: 'x' }), 'shelf.example.org'), null);

/* -- 2 Pages in the shapes that websites have, with invented words ------------------------------------------------------------------------------------ */
const asked = [], world = (options) => pages.world(T, asked, options), { words, wiki, house, COUNT } = pages, enc = new TextEncoder();
const get = async (t, place, wire = world()) => { asked.length = 0; return m.fetchPassage(t, m.planOf(t, m.askedPlace(place)), wire); };
const numbers = (r) => (r.ok ? r.pieces.map((p) => { const v = p.verses.map((x) => x.n); return `${p.there ?? p.chapter}:${v[0]}–${v.at(-1)}/${v.length}`; }).join(' ') : r.why);

/* -- 3 The nine places ------------------------------------------------------------------------------------------------------------------------------------ */
const nine = {
  'Łk 10,30–37': ['10:30–37/8', '10:30–37/8'], 'Łk 1,26–2,5': ['1:26–80/55 2:1–5/5', '1:26–80/55 2:1–5/5'], 'Mt 5,3-12; 6,1': ['5:3–12/10 6:1–1/1', '5:3–12/10 6:1–1/1'],
  'Rdz 1,1–2,4a': ['1:1–31/31 2:1–4/4', '1:1–31/31 2:1–4/4'], 'Ps 23': ['Ps 22:1–6/6', '23:1–6/6'], 'Ps 51(50),3': ['Ps 50:3–3/1', '51:3–3/1'], '1 Kor 13': ['13:1–13/13', '13:1–13/13'],
  '2 J 4': ['1:4–4/1', '1:4–4/1'], 'Ps 22,2a': ['Ps 21:2–2/1', '22:2–2/1']
};
for (const [place, [old, own]] of Object.entries(nine)) {
  const a = await get(T['old-bible'], place), b = await get(T['own-bible'], place, world());
  is(`${place}: the old one`, numbers(a), old);
  is(`${place}: the closed one`, place === 'Ps 22,2a' ? numbers(b) : numbers(b), own);
  if (a.ok) is(`${place}: the whole verse is said`, a.wholeVerse, /\da/.test(place));
}
{ const r = await get(T['own-bible'], 'Łk 10,30-31'); is('the words of the page, and nothing else', r.ok && r.pieces[0].verses.map((v) => v.lines), [[words(10, 30)], [words(10, 31)]]); }
{ const r = await get(T['old-bible'], 'Łk 10,1-2'); is('a big first letter joins its word; numbers and headings stay out', r.ok && r.pieces[0].verses.map((v) => v.lines), [[words(10, 1)], [words(10, 2)]]); }
is('addresses: the spelling of the website', [m.planOf(T['own-bible'], m.askedPlace('1 Kor 13')).pages[0].url, m.planOf(T['old-bible'], m.askedPlace('Ps 23')).pages[0].link], ['https://house.example.com/read/1-Kor/13/', 'https://shelf.example.org/wiki/Old_translation/Ksi%C4%99ga_Psalm%C3%B3w_22']);
is('to listen to: verses in the address, and a whole chapter without', ['Łk 10,30-37', 'Łk 10', 'Łk 10,30'].map((p) => decodeURI(m.planOf(T.listen, m.askedPlace(p)).pages[0].link)), ['https://voice.example.net/Łk,10,30-37', 'https://voice.example.net/Łk,10', 'https://voice.example.net/Łk,10,30']);
is('only the link: why', ['Rdz 32,5', 'Tb 1', 'Ps 9,2', 'Ps 115,1', 'Rdz 1–20', 'xyz', ''].map((p) => m.planOf(T['old-bible'], m.askedPlace(p)).no), ['counting', 'book', 'counting', 'counting', 'long', 'place', 'place']);
is('psalms of the older counting', [1, 8, 9, 10, 11, 23, 113, 114, 116, 117, 146, 147, 148, 150].map(m.vulgatePsalm), [1, 8, null, null, 10, 22, 112, null, null, 116, 145, null, 148, 150]);

/* -- 4 Not all of it: then the link --------------------------------------------------------------------------------------------------------------------------- */
const versesFrom = (html, c, from, to, t = T['own-bible'], values = { book: 'Lk', c: String(c), page: `Lk ${c}` }) => m.versesOf(html, t.read, values, c, [{ from, to }]);
const why = (r) => (r.ok ? 'ok' : r.why);
is('complete', why(versesFrom(house('Lk', 10, 42), 10, 30, 37)), 'ok');
is('a verse is missing', why(versesFrom(house('Lk', 10, 42, { skip: [33] }), 10, 30, 37)), 'order');
is('the first is missing', why(versesFrom(house('Lk', 10, 42, { skip: [30] }), 10, 30, 37)), 'verses');
is('the last is missing', why(versesFrom(house('Lk', 10, 36), 10, 30, 37)), 'verses');
is('one missing elsewhere does not matter', why(versesFrom(house('Lk', 10, 42, { skip: [3] }), 10, 30, 37)), 'ok');
is('… but in a whole chapter', why(versesFrom(house('Lk', 10, 42, { skip: [3] }), 10, null, null)), 'order');
is('another chapter', why(versesFrom(house('Lk', 10, 42, { chapter: 11 }), 10, 30, 37)), 'verses');
is('another book', why(versesFrom(house('Mk', 10, 42), 10, 30, 37)), 'page');
is('no sign of the chapter', why(versesFrom(house('Lk', 10, 42, { selected: 'https://house.example.com/read/Lk/100' }), 10, 30, 37)), 'page');
is('cut off on the way', why(versesFrom(house('Lk', 10, 42, { end: '' }), 10, 30, 37)), 'whole');
is('cut off in the middle', why(versesFrom(house('Lk', 10, 42).slice(0, 5000), 10, 1, 4)), 'whole');
is('the same verse twice', why(versesFrom(house('Lk', 10, 42).replace('<div class="prev-next"></div>', '<p data-chapter="10"><span class="num">30</span> inny tekst</p><div class="prev-next"></div>'), 10, 30, 37)), 'order');
is('a verse without words', why(versesFrom(house('Lk', 10, 42).replace(words(10, 31).split(' ').slice(0, 3).join(' '), '').replace(/(<span class="num">31<\/span>)[^]*?(?=<span class="num">32<)/, '$1 '), 10, 30, 32)), 'words');
is('lost letters', why(versesFrom(house('Lk', 10, 42, { extra: (v) => (v === 31 ? '\ufffd' : '') }), 10, 30, 37)), 'spoiled');
is('lost letters elsewhere', why(versesFrom(house('Lk', 10, 42, { extra: (v) => (v === 3 ? '\ufffd' : '') }), 10, 30, 37)), 'ok');
is('two verses in the wrong order', why(m.versesOf(wiki('A 3', 3, 9, { swap: true }), T['old-bible'].read, { page: 'A 3', c: '3' }, 3, [{ from: 1, to: 4 }])), 'order');
is('another page than asked for', why(m.versesOf(wiki('A 4', 3, 9), T['old-bible'].read, { page: 'A 3', c: '3' }, 3, [{ from: 1, to: 4 }])), 'page');
{ const joined = house('Lk', 10, 42, { skip: [32] }).replace('<span class="num">31</span>', '<span class="num">31-32</span>'); const r = versesFrom(joined, 10, 30, 33); is('two verses under one number', r.ok && r.got.map((v) => v.n), ['30', '31–32', '33']); const s = versesFrom(joined, 10, 32, 33); is('… asked for the second', s.ok && s.got.map((v) => v.n), ['31–32', '33']); }
{ const parted = house('Lk', 10, 42).replace('<span class="num">31</span>', '<span class="num">31a</span> Pół wersetu. <span class="num">31b</span>'); const r = versesFrom(parted, 10, 30, 32); is('a verse in two parts', r.ok && r.got.map((v) => v.n), ['30', '31a', '31b', '32']); }

/* -- 5 What a page may try ------------------------------------------------------------------------------------------------------------------------------------- */
const body = (inner) => house('Lk', 10, 42, { extra: (v) => (v === 31 ? inner : '') });
const said = (inner) => { const r = versesFrom(body(inner), 10, 30, 32); return r.ok ? r.got[1].lines.join('|') : r.why; };
const plain = words(10, 31);
for (const [name, inner] of Object.entries({
  script: '<script>alert(1)</script>', 'script in capitals': '<SCRIPT src=//x>alert(1)</SCRIPT >', onerror: '<img src=x onerror=alert(1)>', image: '<img src="https://x.example/p.png">', frame: '<iframe src="https://x.example">zły</iframe>',
  style: '<style>*{display:none}</style>', comment: '<!-- zły <b> -->', link: '<link rel=stylesheet href=//x>', meta: '<meta http-equiv=refresh content="0;url=//x">', svg: '<svg onload=alert(1)><text>zły</text></svg>', object: '<object data=x>zły</object>',
  template: '<template><b>zły</b></template>', noscript: '<noscript>zły</noscript>', textarea: '<textarea>zły</textarea>', hidden: '<span hidden>zły</span>', 'not shown': '<span style="display: none">zły</span>', 'direction marks': '\u202e\u2066\u200f\u061c', 'nothing seen': '\u200b\u200d\ufeff\u00ad\u2060', control: '\u0000\u0007\u001b', tags: '\u{e0041}\u{e0042}', private: '\ue000\uf8ff', instruction: '<?php echo 1 ?>', cdata: '<![CDATA[x]]>'.replace('x', '')
})) is(`does nothing: ${name}`, said(` ${inner}`), plain);
is('signs of a document stay letters', said(' &lt;script&gt;alert(1)&lt;/script&gt; [link](https://x) **x** $x$ :::'), `${plain} <script>alert(1)</script> [link](https://x) **x** $x$ :::`);
is('a word that is no reference spoils the passage', said(' &unbekannt;'), 'spoiled');
is('a page that sets a verse of its own', why(versesFrom(body('<span class="num">32</span> Podstawiony werset.'), 10, 30, 33)), 'order');
is('a page that names another chapter inside', why(m.versesOf(wiki('A 3', 3, 9, { after: '<span style="x" id="4:1"><sup>1</sup></span>Inny' }), T['old-bible'].read, { page: 'A 3', c: '3' }, 3, [{ from: null, to: null }])), 'ok');
is('nested too deep', why(versesFrom(house('Lk', 10, 42, { head: '<div>'.repeat(5000) }), 10, 30, 37)), 'page');
is('no name of an object is a tag, an attribute, a step in the JSON', [why(versesFrom(house('Lk', 10, 42, { head: '<constructor __proto__=x><toString>' }), 10, 30, 37)), m.pageIn('{"a":{}}', { as: 'json', take: ['a', 'constructor'] }, {})], ['ok', null]);
const time = (f) => { const t = performance.now(); f(); return performance.now() - t; };
for (const [name, piece] of Object.entries({ open: '<', tags: '<b>', closings: '</b>', attributes: '<a ', quotes: '<a b="', comments: '<!-', comments2: '<!--', amps: '&', amps2: '&#', entity: '&a', scripts: '<script', scripts2: '<script></script', p: '<p>', td: '<td>', blanks: ' ', marks: '<span class="num">', marks2: '<span class="num">1</span>', textarea: '<textarea>', svg: '<svg>', equals: '<a =', option: '<option>', li: '<ul><li>' })) {
  const html = `<html><body><p data-chapter="10">${piece.repeat(Math.floor(1_400_000 / piece.length))}`;
  const ms = time(() => versesFrom(html, 10, 1, 3));
  is(`1.4 MB of "${piece}": ${ms.toFixed(0)} ms`, ms < 2500);
}

/* -- 6 The request -------------------------------------------------------------------------------------------------------------------------------------------------- */
const R = T['own-bible'].read, page = enc.encode('<html>x</html>');
const one = (reply) => m.askPage(async () => reply, 'https://house.example.com/a', 'house.example.com', R);
const html = (o) => ({ status: 200, type: 'text/html', bytes: page, ...o });
is('an answer', await one(html({})), { ok: true, text: '<html>x</html>' });
is('not a page', (await one(html({ type: 'application/pdf' }))).why, 'kind');
is('no kind said', (await one(html({ type: '' }))).why, 'kind');
is('refused', [(await one(html({ status: 404 }))).why, (await one(html({ status: 500 }))).why, (await one(html({ status: 206 }))).why], ['refused', 'net', 'refused']);
is('too big', (await one(html({ bytes: new Uint8Array(m.MOST_ANSWER + 1) }))).why, 'big');
is('a cookie for another place', (await one(html({ cookies: 'a=b; Domain=recreatio.pl; Path=/' }))).why, 'away');
is('a cookie for itself', (await one(html({ cookies: 'a=b; Domain=.example.com' }))).ok);
is('letters nobody uses', (await one(html({ type: 'text/html; charset=utf-7' }))).why, 'letters');
is('letters in two bytes', (await one(html({ bytes: new Uint8Array([0xff, 0xfe, 60, 0]) }))).why, 'letters');
const moves = (to) => { let n = 0; return m.askPage(async (url) => { n += 1; return url.endsWith('/end') ? html({}) : html({ status: 301, moved: typeof to === 'function' ? to(n) : to }); }, 'https://house.example.com/a', 'house.example.com', R); };
is('moved on the same host', (await moves('/end')).ok);
is('moved elsewhere', [(await moves('https://evil.example/end')).why, (await moves('//evil.example/end')).why, (await moves('http://house.example.com/end')).why, (await moves('https://house.example.com:81/end')).why, (await moves('https://a@house.example.com/end')).why, (await moves('javascript:1')).why], Array(6).fill('away'));
is('moved in a circle', (await moves((n) => `/a${n}`)).why, 'away');
is('a wire that breaks', (await m.askPage(async () => { throw new Error('x'); }, 'https://house.example.com/a', 'house.example.com', R)).why, 'net');
is('another host is never asked', (await m.askPage(async () => html({}), 'https://evil.example/a', 'house.example.com', R)).why, 'away');
{ const gate = new AbortController(); setTimeout(() => gate.abort(), 20); const t = performance.now(); const r = await m.askPage(() => new Promise(() => {}), 'https://house.example.com/a', 'house.example.com', R, gate.signal); is('left while it is on its way', [r.why, performance.now() - t < 1000], ['net', true]); }
{ const t = performance.now(); const r = await m.askPage(() => new Promise(() => {}), 'https://house.example.com/a', 'house.example.com', R); is('no answer at all', [r.why, performance.now() - t < m.LONGEST_MS + 1500], ['slow', true]); }
{ /* the browser's own request: nothing goes along */
  const had = globalThis.fetch; let seen;
  globalThis.fetch = async (url, init) => { seen = init; return new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(200_000).fill(97)); } }), { headers: { 'Content-Type': 'text/html' } }); };
  const endless = await m.askPage(m.browserWire, 'https://house.example.com/a', 'house.example.com', R);
  is('an answer without an end', endless.why, 'big');
  is('nothing goes along', [seen.credentials, seen.referrerPolicy, seen.cache, seen.redirect, seen.headers === undefined], ['omit', 'no-referrer', 'no-store', 'error', true]);
  globalThis.fetch = had;
}
const latin = new Uint8Array([60, 109, 101, 116, 97, 32, 99, 104, 97, 114, 115, 101, 116, 61, 105, 115, 111, 45, 56, 56, 53, 57, 45, 50, 62, 0xb1, 0xe6, 0xea, 0xb3, 0xf1, 0xf3, 0xb6, 0xbc, 0xbf]);
is('older letters, said in the page', m.lettersOf(latin, 'text/html').slice(-9), 'ąćęłńóśźż');
is('older letters, said by the template', m.lettersOf(latin.slice(25), 'text/html', 'iso-8859-2'), 'ąćęłńóśźż');
is('entities', m.entities('&#160;&nbsp;&amp;amp; &#x105; &#128; &#0; &#xD800; &#99999999; &oacute; &foo; &amp'), '\u00a0\u00a0&amp; ą € \ufffd \ufffd \ufffd ó &foo; &amp');

/* -- 7 Free books: from the first words to the last --------------------------------------------------------------------------------------------------------------------- */
const scene = ['Wieczorem prom stał przy brzegu i nikt nie wołał.', 'Marta zapaliła lampę, a stary przewoźnik policzył deski na dnie łodzi.', 'Rano rzeka była niższa o łokieć i pachniała trawą.'];
const novel = JSON.stringify({ parse: { title: 'Prom/Tom I/Rozdział IV', text: `<div class="prp-pages-output"><p>Początek rozdziału, którego nikt nie szuka.</p>${scene.map((s) => `<p>${s}<sup class="reference">[1]</sup></p>`).join('')}<p>I koniec, też niepotrzebny.</p></div>` } });
const N = T['old-novels'], workPage = m.workThere(N, 'Prom nad rzeką', 'Bożena Wilk');
is('the work is known', [workPage !== undefined, m.workThere(N, 'Prom nad rzeką', 'Jan Kos') === undefined, m.workThere(N, 'Prom', 'Bożena Wilk') === undefined], [true, true, true]);
const workPlan = m.planWork(N, workPage, 't. 1, rozdz. 4');
is('its page', workPlan.pages[0].link, 'https://shelf.example.org/wiki/Prom/Tom_I/Rozdzia%C5%82_IV');
is('a chapter nobody wrote down: where the book begins', [m.planWork(N, workPage, 't. 1, rozdz. 5').no, m.planWork(N, workPage, 't. 1, rozdz. 5').links[0].url], ['place', 'https://shelf.example.org/wiki/Prom']);
const w = (a, b) => m.wordsOf(novel, N.read, workPlan.pages[0].values, a, b), forms = (s) => s.toLowerCase().match(/[\p{L}]+/gu).map((x) => x.normalize('NFC'));
const first = w(['wieczorem', 'prom', 'stal', 'przy'], ['i', 'pachniala', 'trawa']);
is('too few words for the end', first.ok, false);
void forms;
{ const r = w(m.formsIn('Wieczorem prom stał przy'), m.formsIn('łokieć i pachniała trawą')); is('from the first words to the last, unchanged', r.ok && r.got, scene); }
is('words that are not there', why(w(m.formsIn('Tych słów tutaj nie ma'), [])), 'words');

/* -- 8 The prayer of the hours ---------------------------------------------------------------------------------------------------------------------------------------------- */
const H = T.hours, day = { me: true, date: '2026-12-31', hour: 'vespers', today: '2026-12-31' };
is('the link leads to the day', m.officeFor(H, day).link, 'https://hours.example.org/xii_26/3112/index.php3');
is('which days are open', [['2026-12-01', '2026-12-31'], ['2026-11-30', '2026-12-31'], ['2027-01-01', '2026-12-29'], ['2027-01-01', '2026-12-30'], ['2027-01-20', '2026-12-31'], ['2027-02-01', '2026-12-31'], ['2027-02-30', '2027-02-01']].map(([d, today]) => m.officeOpen(d, today, 2)), [true, false, false, true, true, false, false]);
is('only the link: another day, a check that failed, a source that is only a link', [m.officeFor(H, { ...day, date: '2026-10-01' }).text, m.officeFor({ ...H, checked: { ok: false, at: '' } }, day).text, m.officeFor({ ...H, use: 'link' }, day).text], ['closed', 'no', 'no']);
{ const mine = { ...H, use: 'me', checked: { ok: true, at: '' } }, open = { ...mine, use: 'allowed', allowed: { by: 'x', on: '2026-12-31' } }; let n = 0; const wire = async () => { n += 1; return 'net'; };
  is('"only me" stays with the operator, also after a right check, whatever the service sent along', [m.officeFor(mine, day).text, m.officeFor(mine, { ...day, me: false }).text, m.officeFor(open, { ...day, me: false }).text], ['fetch', 'no', 'fetch']);
  await m.fetchOffice(mine, { ...day, me: false }, { psalms: [113, 147] }, wire); is('… and the website is not even asked', n, 0);
  is('… the same for a passage: a visitor, a member, in the browser and in the app', ['browser', 'app'].flatMap((device) => [true, false].map((me) => m.shut({ ...mine, read: { ...mine.read, way: 'browser' } }, { me, device, use: 'read' }))), [null, 'off', null, 'off']); }
is('never printed, never shown to a room', [m.officeFor(H, day).print, m.officeFor(H, day).live], [false, false]);
is('a source that is no prayer', m.officeFor(T['old-bible'], day), null);
const hourPage = (o = {}) => `<HTML><HEAD><META HTTP-EQUIV="Content-Type" CONTENT="text/html; CHARSET=ISO-8859-2"></HEAD><BODY><b class=day>${o.day ?? '31.12.2026'}</b><A name="hymn"></A><div class=a>Wieczór kładzie się na wodzie</div><div class=b>i gasną łodzie</div><A name="psalm"></A><div class=cd><font color=red>1 ant.</font> Woda płynie.</div><div class=c>Psalm 113</div><div class=c>Wymyślony wers pierwszy</div><div class=d>i jego druga połowa</div><div style="background: #FAE6D2">Reklama</div><div class=c>Psalm ${o.second ?? 147}</div><div class=c>Wymyślony wers drugi</div><A name="czyt"></A>Krótkie wymyślone czytanie.</BODY></HTML>`;
const latin2 = (s) => Uint8Array.from([...s].map((c) => { const at = 'ĄąĆćĘęŁłŃńÓóŚśŹźŻż'.indexOf(c); return at < 0 ? c.charCodeAt(0) : [0xa1, 0xb1, 0xc6, 0xe6, 0xca, 0xea, 0xa3, 0xb3, 0xd1, 0xf1, 0xd3, 0xf3, 0xa6, 0xb6, 0xac, 0xbc, 0xaf, 0xbf][at]; }));
const hourWire = (o) => async () => ({ status: 200, type: 'text/html', bytes: latin2(hourPage(o)) });
{ const r = await m.fetchOffice(H, day, { psalms: [113, 147] }, hourWire());
  is('the hour in its parts', r.ok && r.parts.map((p) => [p.name, p.psalm ?? '', p.lines]), [['hymn', '', ['Wieczór kładzie się na wodzie', 'i gasną łodzie']], ['psalmody', '', ['Woda płynie.']], ['psalmody', 'Psalm 113', ['Wymyślony wers pierwszy', 'i jego druga połowa']], ['psalmody', 'Psalm 147', ['Wymyślony wers drugi']], ['reading', '', ['Krótkie wymyślone czytanie.']]]); }
is('other psalms: the whole hour is a link', (await m.fetchOffice(H, day, { psalms: [113, 110] }, hourWire())).ok, false);
is('nothing to compare: a link', (await m.fetchOffice(H, day, { psalms: [] }, hourWire())).ok, false);
is('the page of another day: a link', (await m.fetchOffice(H, day, { psalms: [113, 147] }, hourWire({ day: '30.12.2026' }))).ok, false);
{ let n = 0; await m.fetchOffice(H, { ...day, date: '2026-10-01' }, { psalms: [113] }, async () => { n += 1; return 'net'; }); is('a closed day is not even asked for', n, 0); }

/* -- 9 The ladder of several versions --------------------------------------------------------------------------------------------------------------------------------------------- */
const all = Object.values(T), here = { templates: all, me: true, device: 'browser', use: 'read' };
const rows = (place, o = {}) => m.shelf({ ...here, ...o }, place, o.versions ?? []).map((r) => `${r.key}:${r.step}${r.fetch ? '+' : ''}`);
is('in a browser', rows('Ps 23'), ['old-bible:3+', 'own-bible:4', 'listen:4']);
is('in the app, the operator', rows('Ps 23', { device: 'app' }), ['old-bible:3+', 'own-bible:3+', 'listen:4']);
is('in the app, a visitor', rows('Ps 23', { device: 'app', me: false }), ['old-bible:3+', 'own-bible:4', 'listen:4']);
is('live: nothing that forbids it', rows('Ps 23', { device: 'app', use: 'live' }), ['old-bible:3+', 'own-bible:4', 'listen:4']);
is('a check that failed: the link for everybody', rows('Ps 23', { templates: all.map((t) => ({ ...t, checked: { ok: false, at: '' } })), device: 'app' }), ['old-bible:4', 'own-bible:4', 'listen:4']);
is('counted in another way: the link', rows('Ps 9,2'), ['old-bible:4', 'own-bible:4', 'listen:4']);
is('the same edition stands in the library: not twice', rows('Ps 23', { versions: [{ id: 'v1', title: 'Old translation', isbn: '' }] }), ['own-bible:4', 'listen:4']);
is('a book the website does not have', rows('Tb 1'), []);

/* -- 10 The small check ------------------------------------------------------------------------------------------------------------------------------------------------------------- */
{ const t = T['old-bible'], fresh = await m.runCheck(t, world());
  is('nothing expected yet: every place is told, and nothing is wrong', [fresh.ok, fresh.rows.length, fresh.rows.filter((r) => r.state === 'new').length], [true, 9, 9]);
  const known = { ...t, expects: fresh.rows.map((r) => r.found && ({ place: r.place, ...r.found })) };
  is('the same as expected', (await m.runCheck(known, world())).rows.every((r) => r.state === 'same'));
  const changed = await m.runCheck(known, world({ inside: (v) => `Zupełnie inne słowa ${'ab'[v % 2]}.` }));
  is('changed: not right any more', [changed.ok, changed.rows.every((r) => r.state === 'changed')], [false, true]);
  const net = await m.runCheck(known, async () => 'net');
  is('no way to the website: says nothing about the template', [net.ok, net.reached], [true, false]);
  const broken = await m.runCheck(known, async () => ({ status: 200, type: 'application/json', bytes: enc.encode('{}') }));
  is('another page than before: not right', broken.ok, false); }

/* -- 11 Noise: whatever a page holds, the answer is a passage without tags and signs nobody sees, or a reason ------------------------------------------------------------------------------ */
let seed = Number(process.argv[2]) || Date.now() % 1e9;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, pick = (l) => l[Math.floor(rnd() * l.length)];
const started = seed, bits = ['<', '>', '</', '"', "'", '=', '&', ';', '<!--', '-->', '<script>', '</script>', '<span class="num">', '</span>', '3', '10', '<p data-chapter="10">', '</p>', '<div class="prev-next">', ' hidden ', '\u202e', '\u0000', '\ufffd', '<svg>', '</svg>', '<table><td>', '\u{1f600}', '\ud800', '<a name="psalm">', '&#x202e;', '<style>', '&lt;script&gt;', '</body>', '{', '\\', '\n'];
let runs = 0, passed = 0, broken = 0, altered = 0;
const until = Date.now() + 8000;
while (Date.now() < until && runs < 6000) {
  runs += 1;
  let text = pick([house('Lk', 10, 12), hourPage(), house('Lk', 10, 12, { skip: [4] })]);
  for (let i = Math.floor(rnd() * 12); i >= 0; i -= 1) { const at = Math.floor(rnd() * text.length), cut = rnd() < 0.4 ? Math.floor(rnd() * 60) : 0; text = text.slice(0, at) + (rnd() < 0.8 ? pick(bits) : '') + text.slice(at + cut); }
  try {
    const r = versesFrom(text, 10, 2, 6), o = m.partsOf(text, H.read, { dd: '31', mm: '12', yyyy: '2026' });
    if (r.ok) {
      passed += 1;
      if (r.got.length < 5 && !r.got.some((v) => /[–a-z]/.test(v.n))) altered += 1;
    }
    for (const line of [...(r.ok ? r.got.flatMap((v) => v.lines) : []), ...(o.ok ? o.got.flatMap((p) => p.lines) : [])]) if (/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\ufffd\ud800-\udfff]/u.test(line)) broken += 1;
  } catch (e) { broken += 1; if (broken < 4) console.log(`noise (seed ${started}, run ${runs}):`, e); }
}
is(`noise: ${runs} pages, ${passed} still gave a passage, seed ${started}`, [broken, altered], [0, 0]);

/* -- 12 Nothing is kept: who may know of it at all ----------------------------------------------------------------------------------------------------------------------------------------------- */
{ const files = await readdir(join(app, 'library/fetch')), sources = await Promise.all(files.filter((f) => /\.tsx?$/.test(f)).map(async (f) => [f, await readFile(join(app, 'library/fetch', f), 'utf8')]));
  const code = (s) => s.replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  is('nothing here writes text down', sources.filter(([, s]) => /indexedDB|caches\.|sessionStorage|console\.|sendBeacon|navigator\.clipboard|dangerouslySetInnerHTML|innerHTML|DOMParser|\beval\b|new Function/.test(code(s))).map(([f]) => f), []);
  is('the only note on the device is the switch', sources.filter(([, s]) => /localStorage/.test(code(s))).map(([f]) => f), ['device.ts']);
  is('the request of the system is asked in one place', sources.filter(([, s]) => /CapacitorHttp\./.test(code(s))).map(([f]) => f), ['appWire.ts']);
  /* The words of a website reach two pieces that draw them, and no store, export, copy for a connector or offline file knows of this folder. */
  const all = (await readdir(app, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f));
  const from = async (what) => (await Promise.all(all.map(async (f) => [f, code(await readFile(join(app, f), 'utf8'))]))).filter(([, c]) => what.test(c)).map(([f]) => f).sort();
  is('who reads a passage', (await from(/\bfetchPassage\(/)).filter((f) => f !== 'library/fetch/passage.ts'), ['library/fetch/Ladder.tsx', 'library/fetch/SourcesAdmin.tsx', 'library/fetch/check.ts']);
  is('who knows of this folder outside it', (await from(/from '[^']*\/fetch\/|import\('[^']*\/fetch\//)).filter((f) => !f.startsWith('library/fetch/')), ['library/LibraryRelations.tsx', 'library/SourceJump.tsx', 'library/forms/OfficeFetch.tsx', 'library/forms/hourRuns.ts', 'library/passage/PassagePage.tsx', 'refs/ReferenceCard.tsx', 'reports/Sprawy.tsx', 'scriptorium/SermonParts.tsx', 'scriptorium/TextArticle.tsx', 'scriptorium/sermons/SermonPage.tsx', 'scriptorium/sermons/page/SermonView.tsx']);
  const config = await readFile(new URL('../capacitor.config.ts', import.meta.url), 'utf8').catch(() => '');
  is('… and is not switched on for the whole app', /CapacitorHttp\s*:\s*\{\s*enabled\s*:\s*true/.test(config), false); }

if (process.argv[3] !== undefined) {
  const list = JSON.parse(await readFile(process.argv[3], 'utf8')), r = m.readSourcesFile(list);
  console.log(`${process.argv[3]}: ${r.templates.length} templates; faults ${JSON.stringify(r.faults)}`);
  for (const t of r.templates) console.log(' ', t.key, t.use, ['Ps 23', 'Łk 10,30-37', '1 Kor 13', '2 J 4'].map((p) => { const plan = m.planOf(t, m.askedPlace(p)); return `${plan.no ?? 'reads'} ${plan.links.map((l) => decodeURI(l.url)).join(' ')}`; }).join(' | '));
  is('the file is taken', r.faults, []);
}
console.log(`fetch: ${ok} right, ${bad} wrong`);
process.exit(bad === 0 ? 0 : 1);
