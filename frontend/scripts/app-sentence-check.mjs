/**
 * 2026-12-26 — DOES THIS SENTENCE STAND HERE? (documentation/SCRIPTORIUM.md „Check a sentence" and „The recording as it was"), with made-up data.
 *
 *   without a browser   the exact sentence, other endings and a misheard word, over two paragraphs, a middle cut out, two halves of two sermons, an
 *                       invented one, a similar thought, a word that turns it around, subtitles; the counts; SHA-256; gaps; import and edition
 *   in a browser        (`harness/sentence.tsx`) the room, the shelf, the author's page: the three answers, the context note without a tap, the player,
 *                       a visitor beside a private circle, nothing sent or stored, the link, 3.4 million characters on a slowed device,
 *                       320 / 360 / 1280 px, three languages, dark, the keyboard
 *
 *   node scripts/app-sentence-check.mjs [shots-dir]      (NO_BROWSER=1: only the first part; PART=flow | big | views: one third of the browser part)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.argv[2] ?? null;
const PART = process.env.PART ?? '';
if (SHOTS !== null) await mkdir(SHOTS, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; return; }
  failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const work = await mkdtemp(join(tmpdir(), 'app-sentence-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(work, 'entry.ts'), `
export * as Q from '${app}scriptorium/sermons/sentence/sentence';
export * as R from '${app}scriptorium/sermons/recording/facts';
export * as H from '${app}core/sha256';
export * as B from '${app}scriptorium/sermons/publish';
export * as L from '${app}library/libraryJson';
export * as V from '${app}library/visitorSees';
export { hasRecording } from '${app}scriptorium/sermons/sermonModel';
export { viewOf, viewWord } from '${app}scriptorium/sermons/room';
export { MemoryStore } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(work, 'entry.mjs'), define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const { Q, R, H, B, V, hasRecording, viewOf, viewWord, MemoryStore } = await import(pathToFileURL(join(work, 'entry.mjs')).href);

/* == Without a browser ================================================================================================================ */
const source = (id, title, date, transcript, body = '', more = {}) => ({
  id, title, date, occasion: '', text: { id, kind: 'text', data: { title, body } },
  deliveries: transcript === null ? [] : [{ id: `${id}-d`, kind: 'delivery', data: { date, transcript, ...more } }]
});
const PORT = source('port', 'Port', '2020-05-10', '[0:01] Lampa płonęła o świcie, a port jeszcze spał.\n\n[0:40] Nie potrzebujemy tu płotów, powiedział latarnik do rybaków. Kto kocha, zostawia otwarte drzwi,\n\n[1:00] no i wie, gdzie one są. I nigdy nie zamyka ich ze strachu przed sąsiadem. Dobranoc wszystkim.');
const BOAT = source('lodz', 'Łódź', '2021-03-02', '[0:01] Zostaw łódź na brzegu i idź przed siebie bez lęku, bo woda pamięta twoje imię.\n\n[1:30] Inne słowa, o chlebie i soli.', 'Artykuł o *latarni*, która świeci dla wszystkich statków na morzu.');
const HAFEN = source('hafen', 'Hafen', '2022-06-05', '[0:10] Wir fürchten die Nachbarn im Hafen nicht. Der Weg ist groß genug für alle, die müde sind.');
const ALL = [PORT, BOAT, HAFEN];
const find = (words, sources = ALL, o) => Q.findSentence(sources, Q.readQuote(words), o);
const brief = (list) => list.map((f) => [f.answer, f.source.id, f.delivery === null ? 'text' : f.at]);
if (PART === '' || PART === 'flow') {
  /* done when 1 */
  check('the exact sentence, at its second', brief(await find('Nie potrzebujemy tu płotów, powiedział latarnik do rybaków')), [['here', 'port', 40]]);
  check('case, punctuation, accents and filler words do not matter', brief(await find('KTO KOCHA yyy zostawia, otwarte drzwi i wie gdzie one sa')).map((x) => x.slice(0, 2)), [['here', 'port']]);
  const loose = await find('Zostawił łodzie na brzegu i idź przed siebie bez lęku, bo wada pamięta twoje imię');
  check('other endings and one misheard word', brief(loose), [['here', 'lodz', 1]]);
  check('… and the words that differ are named', [loose[0].near > 0, loose[0].missing.length <= 2], [true, true]);
  const over = await find('Kto kocha, zostawia otwarte drzwi i wie, gdzie one są');
  check('over two paragraphs', [over[0].answer, over[0].passage.filter((p) => p.inside).length, over[0].at >= 46 && over[0].at <= 56], ['here', 2, true]);
  check('the passage: what stands before and after', [over[0].passage[0].inside, over[0].passage[0].at], [false, 1]);
  check('the prepared text and an article', brief(await find('artykuł o latarni która świeci dla wszystkich statków')), [['here', 'lodz', 'text']]);
  check('German: ß and umlauts', brief(await find('der Weg ist gross genug für alle die mude sind'))[0].slice(0, 2), ['here', 'hafen']);
  check('subtitles of a clip, rolling lines once', brief(await find('1\n00:00:01,000 --> 00:00:03,000\nKto kocha zostawia\n\n2\n00:00:03,000 --> 00:00:05,000\nKto kocha zostawia otwarte drzwi\n\n3\n00:00:05,000 --> 00:00:07,000\nno i wie gdzie one są')).map((x) => x.slice(0, 2)), [['here', 'port']]);
  /* done when 2 */
  const cut = await find('Nie potrzebujemy tu płotów, zamyka ich ze strachu przed sąsiadem');
  check('a middle cut out: similar, one place, the missing words counted and shown', [cut.length, cut[0].answer, cut[0].at, cut[0].cuts.length, cut[0].cuts[0].words, /^powiedział latarnik.*nigdy nie$/.test(cut[0].cuts[0].text)], [1, 'similar', 40, 1, 18, true]);
  check('… and where the second part begins', cut[0].cuts[0].at >= 60);
  const small = await find('Kto kocha zamyka ich ze strachu przed sąsiadem');
  check('a short first part is found too', [small[0].missing, small[0].cuts.length, small[0].cuts[0].words], [[], 1, 12]);
  /* done when 3 */
  const two = await find('Kto kocha, zostawia otwarte drzwi i idź przed siebie bez lęku, bo woda pamięta');
  check('two halves of two sermons: two places, none „here"', [two.length, two.map((f) => f.answer), new Set(two.map((f) => f.source.id)).size, Q.otherPart(two, two[0])?.source.id === two[1].source.id], [2, ['similar', 'similar'], 2, true]);
  /* done when 4 */
  check('an invented sentence', await find('Księżyc jest z sera i śpiewa kolędy w zimowe wieczory'), []);
  check('a similar thought in other words: never „here"', (await find('Człowiek, który ma miłość, nie zamyka swojego domu przed innymi')).some((f) => f.answer === 'here'), false);
  const other = await find('Kto nienawidzi, zostawia otwarte drzwi i wie, gdzie one są');
  check('one word replaced by quite another: similar, named', [other[0].answer, other[0].missing, other[0].extra], ['similar', ['nienawidzi'], ['kocha']]);
  check('a word left out that turns it around', (await find('Potrzebujemy tu płotów, powiedział latarnik do rybaków')).map((f) => [f.answer, f.turned]), [['similar', ['nie']]]);
  check('… and a German one behind it', (await find('Wir fürchten die Nachbarn im Hafen')).map((f) => [f.answer, f.turned]), [['similar', ['nicht']]]);
  check('too few words', await find('kto kocha'), []);
  check('the counts are counted', Q.countsOf([...ALL, source('x', 'x', '2023-01-01', '', '', { recordings: [{ file: { file: 'f' } }] })], hasRecording), { recordings: 3, texts: 1, silent: 1, from: '2020-05-10', to: '2022-06-05' });
  check('a date in every way it is written', ['2024', '2024-05', '2024-05-12', '12.05.2024', '5/2024', 'May'].map(Q.readWhen), ['2024', '2024-05', '2024-05-12', '2024-05-12', '2024-05', '']);
  const twice = [PORT, { ...source('port2', 'Port again', '2024-01-01', PORT.deliveries[0].data.transcript) }];
  check('a day given comes first, else the newer', [(await find('Kto kocha, zostawia otwarte drzwi', twice))[0].source.id, (await find('Kto kocha, zostawia otwarte drzwi', twice, { when: '2020' }))[0].source.id], ['port2', 'port']);
  const stop = new AbortController(); stop.abort();
  check('listening begins some seconds before', [Q.listenFrom({ at: 40 }), Q.listenFrom({ at: 2 }), Q.listenFrom({ at: null })], [35, 0, null]);
  check('the module\'s setting and the address say „zdanie"', [viewOf('zdanie'), viewOf('Zdanie'), viewWord('sentence'), viewOf('rok')], ['sentence', 'sentence', 'zdanie', 'year']);

  /* the recording as it was */
  for (const n of [0, 3, 55, 56, 63, 64, 65, 1000, 300000]) {
    const bytes = new Uint8Array(n).map((_, i) => (i * 7 + n) & 255);
    check(`SHA-256 of ${n} bytes`, await H.sha256Of(new Blob([bytes]), undefined, 777), createHash('sha256').update(bytes).digest('hex'));
  }
  const said = { recordings: [{ id: 'r1', silenced: 'yes', file: { file: 'a', sha256: 'f'.repeat(64), seconds: 61 } }, { id: 'r2', file: { file: 'b' } }], gaps: [{ at: '2:00', length: '0:05', kind: 'left-out' }, { at: '1:00', length: '0:08', kind: 'muted', reason: 'a name' }] };
  check('facts and gaps', [R.factsOf(said).map((f) => [f.seconds, f.silenced, f.sha256.length]), R.gapsOf(said).map((g) => [g.at, g.seconds, g.kind, g.reason]), R.unmeasured(said).map((f) => f.file)], [[[61, true, 64], [null, false, 0]], [[60, 8, 'muted', 'a name'], [120, 5, 'left-out', '']], ['b']]);
  check('the copy of an edition brings its own measure', R.factsOf(said, (r) => (r.file === 'b' ? { ...r, file: 'c', sha256: 'e'.repeat(64) } : r)).map((f) => [f.file.file, f.sha256[0]]), [['a', 'f'], ['c', 'e']]);
  const store = new MemoryStore('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
  const F = '33333333-3333-4333-8333-333333333333', D = '44444444-4444-4444-8444-444444444444';
  await store.saveAll([{ id: D, kind: 'delivery', data: { date: '2020-05-10', summary: 'stays', recordings: [{ id: 'r1', label: 'Sound', file: { file: F, type: 'audio', name: 'x.mp3' } }], gaps: said.gaps } }]);
  store.fileBlob = async () => new Blob(['made up']);
  check('measured when the author opens it: only the file gets something', [await R.measureRecordings(store, D, async () => ({ sha256: 'd'.repeat(64), seconds: 5, bytes: 7 })), store.own(D).data.recordings, store.own(D).data.summary], [true, [{ id: 'r1', label: 'Sound', file: { file: F, type: 'audio', name: 'x.mp3', sha256: 'd'.repeat(64), seconds: 5, bytes: 7 } }], 'stays']);
  check('the visitor and the edition keep the gaps', [V.visitorData('delivery', store.own(D).data).gaps.length, B.cleanEntry(store.own(D), store).data.gaps.length], [2, 2]);
}

/* == In a browser ===================================================================================================================== */
if (process.env.NO_BROWSER === '1' || findBrowser() === null) {
  if (process.env.NO_BROWSER !== '1') { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 skips)'); }
} else {
  const page = await buildPage(work, 'sentence', join(HERE, 'harness/sentence.tsx'), {
    lang: 'en',
    setup: (b) => {
      b.onResolve({ filter: /library\/libraryOpen$/ }, (a) => (/(RoomCard|roomOpen)\.tsx?$/.test(a.importer) ? { path: join(HERE, 'harness/stubPageWide.ts') } : undefined));
      b.onLoad({ filter: /[\\/]library[\\/]libraryStore\.ts$/ }, async (a) => ({ contents: `${await readFile(a.path, 'utf8')}\nexport const __put = (s: LibraryStore): void => { stores.set(s.libraryId, s); };\n`, loader: 'ts', resolveDir: dirname(a.path) }));
      b.onLoad({ filter: /[\\/]library[\\/]library\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace("let name = 'Biblioteka';", "let name = (globalThis as any).__names?.[row.libraryId] ?? 'Biblioteka';"), loader: 'ts', resolveDir: dirname(a.path) }));
      b.onLoad({ filter: /[\\/]core[\\/]ringOf\.ts$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replace('=> cached?.keys.ring ?? null;', '=> (globalThis as any).__ring ?? null;'), loader: 'ts', resolveDir: dirname(a.path) }));
    }
  });
  const b = await launch({ page, width: 1280, height: 900 });
  try {
    const open = async (query, hash = '') => { await b.open('blank=1', 10); await b.open(`${query}${hash}`, 100); const there = await b.until('document.querySelector("#ready, #err") !== null', 30000); if (!there || await b.eval('document.querySelector("#err")?.textContent ?? ""') !== '') throw new Error(`the page did not open (${query}): ${await b.eval('document.querySelector("#err")?.textContent ?? document.body.innerText.slice(0, 200)')} ${b.problems.join(' ')}`); await b.sleep(150); };
    const press = async (sel) => { if (!await b.until(`document.querySelector(${JSON.stringify(sel)}) !== null && !document.querySelector(${JSON.stringify(sel)}).disabled`, 5000)) throw new Error(`nothing to press: ${sel}`); await b.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); await b.sleep(120); };
    /** A real tap: only then may a recording begin to sound. */
    const tap = async (sel) => { const [x, y] = await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`); await b.click(x, y); await b.sleep(120); };
    const type = (words) => b.eval(`(() => { const e = document.querySelector('[data-sentence-field]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(words)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const done = () => b.until('document.querySelector("[data-sentence-done], [data-sentence-answer=short]") !== null', 15000);
    const ask = async (words) => { await type(words); await b.sleep(60); await press('[data-sentence-go]'); await done(); await b.sleep(150); };
    const answer = () => b.eval('document.querySelector("[data-sentence-answer]")?.dataset.sentenceAnswer ?? ""');
    const seen = (sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e !== null && e.getBoundingClientRect().height > 0 && e.closest('details:not([open])') === null; })()`);

    if (PART === '' || PART === 'flow') {
      await open('view=room');
      await press('[data-room-sentence]');
      check('the search field of the room leads to it', [await b.eval('document.querySelector("[data-sentence-check]") !== null'), await b.eval('location.hash')], [true, '#/?lv=zdanie']);
      await open('view=room&start=zdanie');
      check('the module\'s setting opens it', await b.eval('document.querySelector("[data-sentence-check]") !== null'));
      await ask('We need no fences here, said the keeper to the fishermen');
      check('these words stand here: at 0:40', [await answer(), await b.eval('document.querySelector("[data-sentence-find]").dataset.sentenceAt'), await b.eval('document.querySelector(".sq-verdict").innerText')], ['here', '40', 'These words stand here.']);
      check('the context note without a tap', [await seen('[data-sentence-find] [data-sermon-context="c1"]'), await b.eval('document.querySelector("[data-sentence-find] .sm-context-kind").textContent')], [true, 'Context']);
      check('the words are marked, the passage is whole', await b.eval('[[...document.querySelectorAll("[data-sentence-passage] mark")].map((e) => e.textContent).join(""), document.querySelectorAll("[data-sentence-passage] p").length]'), ['We need no fences here, said the keeper to the fishermen', 3]);
      check('a muted place: where, how long, why', await b.eval('/1:20\\s+muted, 8 seconds — reason: the name of a person/.test(document.querySelector("[data-recording-gaps]").innerText)'));
      check('the small print is there', await b.eval('document.querySelector("[data-sentence-print]").innerText.includes("the recording decides")'));
      check('the player offers this moment', await b.eval('document.querySelector("[data-sermon-play]").innerText'), 'Listen from 0:35');
      await tap('[data-sermon-play]');
      check('… and begins there', await b.until('(document.querySelector("audio")?.currentTime ?? 0) >= 35 && document.querySelector("audio").currentTime < 40', 4000));
      check('the way to the full recording', await b.eval('new URLSearchParams(document.querySelector("[data-sentence-whole]").getAttribute("href").split("?").pop()).get("lm")'), '40');
      check('nothing was sent, stored or put into the address', [await b.eval('window.__s.asked.length'), await b.eval('window.__s.kept.includes("fences")'), await b.eval('location.href.includes("fences")')], [0, false, false]);

      await ask('We need no fences here, but because the night is cold');
      check('cut out in the middle: similar, side by side, the missing words', [await answer(), await b.eval('Number(document.querySelector("[data-sentence-cut]").dataset.sentenceCut)'), await b.eval('document.querySelector("[data-sentence-cut] q").innerText.startsWith("said the keeper")'), await b.eval('document.querySelectorAll(".sq-both > div").length')], ['similar', 26, true, 2]);
      await ask('Whoever loves keeps the door open and walk along the shore because the water remembers');
      check('two halves: two places, said so', [await answer(), await b.eval('[...document.querySelectorAll("[data-sentence-find]")].map((e) => e.dataset.sentenceOf.slice(-2)).sort()'), await b.eval('document.querySelector("[data-sentence-together]") !== null')], ['similar', ['10', '12'], true]);
      await ask('The moon is made of cheese and sings in winter');
      check('invented: not found, with the counts and the years', [await answer(), await b.eval('document.querySelector("[data-sentence-answer] [role=status]").innerText')], ['none', 'Not found.\n\nThese words do not stand in the 2 recordings and the 2 texts published here (from 10 May 2020 to 6 January 2023).\n\nOne more recording has no transcript and could not be searched.']);
      check('no word of judgement', await b.eval('/\\b(fake|false|never said|did not say)\\b/i.test(document.body.innerText)'), false);
      await ask('We keep');
      check('too short: a few more words', await answer(), 'short');

      /* a visitor beside a private circle */
      const secret = 'Only the owl knows this secret about the northern pier';
      await ask(secret);
      const visitor = await b.eval('document.querySelector("[data-sentence-check]").innerText');
      check('a visitor: not found, no trace of a narrower circle', [await answer(), await b.eval('document.querySelector("[data-sentence-mine]") === null'), await b.eval('window.__s.asked.length')], ['none', true, 0]);
      await open('view=room&start=zdanie&mine=1');
      await b.until('window.__s.asked.length > 0', 4000); await b.sleep(300);
      await ask(secret);
      await b.until('document.querySelector("[data-sentence-mine]") !== null', 5000);
      check('signed in: the public answer is the same, mine is a list of its own', [await b.eval(`document.querySelector("[data-sentence-check] > .sq-answer").innerText === ${JSON.stringify(visitor)}.split("\\n\\n").find((x) => false) || document.querySelector("[data-sentence-answer]").dataset.sentenceAnswer`), await b.eval('document.querySelector("[data-sentence-mine]").innerText.startsWith("Only you see this: “Only me”")'), await b.eval('document.querySelector("[data-sentence-mine]").dataset.sentenceAnswer')], ['none', true, 'here']);
      check('… word for word', visitor.includes(await b.eval('document.querySelector("[data-sentence-check] > .sq-answer").innerText')));

      /* the link */
      await open('view=room&start=zdanie');
      await b.eval('navigator.clipboard ? (navigator.clipboard.writeText = (x) => { window.__copied = x; return Promise.resolve(); }) : Object.defineProperty(navigator, "clipboard", { value: { writeText: (x) => { window.__copied = x; return Promise.resolve(); } } })');
      await type('Leave the little boat behind and walk along the shore'); await b.sleep(80);
      await press('[data-sentence-link]');
      const copied = await b.eval('window.__copied');
      check('„Copy link" puts the words into a link, not into this address', [new URLSearchParams(copied.split('?').pop()).get('lz'), await b.eval('location.hash.includes("lz")')], ['Leave the little boat behind and walk along the shore', false]);
      await open('view=room', `#?${copied.split('?').pop()}`);
      await done();
      check('the link answers at once', [await answer(), await b.eval('document.querySelector("[data-sentence-find]").dataset.sentenceOf.slice(-2)')], ['here', '12']);
      await type('Something else entirely'); await b.sleep(100);
      check('who writes takes the words out of the address', [await b.eval('location.hash.includes("lz")'), await answer()], [false, '']);
      await open('view=room&kind=weekday', '#?lv=zdanie');
      await ask('We need no fences here, said the keeper');
      check('a page that shows only some sermons still searches all that is published', await answer(), 'here');

      /* the sermon's page */
      await open('view=room', '#?lo=9b1c0c1d-2b4f-4c5a-8d6e-000000000010');
      check('the recording: length, SHA-256, silenced copy', await b.eval('[document.querySelector("[data-recording-length]").innerText.trim(), document.querySelector("[data-recording-file]").dataset.recordingFile === "ab".repeat(32), document.querySelector("[data-recording-silenced]") !== null, document.querySelector("[data-recording-save]") !== null]'), ['Length 3:20 ·', true, true, true]);
      await press('[data-sermon-sentence]');
      check('a sermon\'s page leads to it', await b.eval('document.querySelector("[data-sentence-check]") !== null'));
      await b.eval('history.back()'); await b.sleep(300);
      check('… and „back" to the sermon', await b.eval('document.querySelector("[data-sermon]") !== null'));

      /* the shelf */
      await open('view=shelf', '#/workspace/library/polka/zdanie');
      check('the shelf: a mode of the one search', await b.eval('[document.querySelector("[data-search-mode]").dataset.searchMode, document.querySelectorAll("[data-search-mode] a").length]'), ['sentence', 2]);
      await ask(secret);
      await b.until('document.querySelector("[data-sentence-mine]") !== null', 5000);
      check('the shelf: the public answer, then my circle', [await answer(), await b.eval('document.querySelector("[data-sentence-mine] [data-sentence-find]").dataset.sentenceFind')], ['none', 'here']);
      await ask('We need no fences here, said the keeper');
      check('the shelf: the way into the sermon at its second', await b.eval('/scriptorium\\/9b1c.*000001\\/kazania\\/kazanie\\/.*transkrypt.*\\?t=40$/.test(document.querySelector("[data-sentence-whole]").getAttribute("href"))'));

      /* the author's page */
      await open('view=page');
      check('the author: not counted yet', [await b.eval('document.querySelector("[data-recording-measure]") !== null'), await b.eval('document.querySelector("[data-recording-file]").dataset.recordingFile')], [true, '']);
      await tap('[data-sermon-play]');
      check('counted when the author plays it', await b.until('document.querySelector("[data-recording-file]").dataset.recordingFile.length === 64 && document.querySelector("[data-recording-length]")?.dataset.recordingLength === "200"', 8000));
    }

    if (PART === '' || PART === 'big') {
      await open('view=room&start=zdanie&big=1');
      check('an archive of 3.4 million characters of transcripts', await b.eval('window.__chars > 3300000'));
      await b.eval('window.__long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ entryTypes: ["longtask"] })');
      await open('view=room&start=zdanie&big=1');
      await b.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await b.eval('window.__long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ entryTypes: ["longtask"] })');
      const time = async (words) => { await type(words); await b.sleep(100); return b.eval(`new Promise((go) => { const t = performance.now(); document.querySelector('[data-sentence-go]').click(); const look = () => { if (document.querySelector('[data-sentence-find], [data-sentence-done]') !== null) go(Math.round(performance.now() - t)); else if (performance.now() - t > 20000) go(-1); else setTimeout(look, 20); }; look(); })`); };
      const first = await time('We need no fences here, said the keeper to the fishermen');
      const none = await time('The moon is made of cheese and sings in winter');
      const long = await b.eval('Math.round(window.__long)');
      console.log(`  a device four times slower: first answer ${first} ms, „not found" ${none} ms, longest block ${long} ms`);
      check('the first answer within about two seconds on a slowed device', first > 0 && first < 2500);
      check('„not found" as well', none > 0 && none < 4000);
      check('the page never stands still for long', long < 400);
      await b.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }

    if (PART === '' || PART === 'views') {
      const flaws = () => b.eval(`(() => {
        const out = []; const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways ' + document.documentElement.scrollWidth);
        for (const e of document.querySelectorAll('.sq-check *, .sq-facts *, .sq-gaps *')) if (seen(e) && e.getBoundingClientRect().right > innerWidth + 1) out.push('out ' + e.className + ' ' + e.innerText?.trim().slice(0, 40));
        const lum = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        for (const e of document.querySelectorAll('.sq-check p, .sq-check mark, .sq-check li, .sq-check h3, .sq-check h5, .sq-cut, .sq-not, .sq-facts p, .sq-facts code, .sq-gaps li')) { if (!seen(e)) continue; let box = e; while (box && /rgba\\(.*, 0\\)|transparent/.test(getComputedStyle(box).backgroundColor)) box = box.parentElement; const bg = getComputedStyle(box ?? document.body).backgroundColor; if (!/^rgb/.test(bg)) continue; const [a, z] = [lum(getComputedStyle(e).color), lum(bg)].sort((x, y) => y - x); if ((a + 0.05) / (z + 0.05) < 4.5) out.push('too faint ' + ((a + 0.05) / (z + 0.05)).toFixed(1) + ' ' + e.className); }
        for (const e of document.querySelectorAll('.sq-check button, .sq-check a, .sq-check textarea, .sq-check input, .sq-facts button')) { if (!seen(e)) continue; if (e.tabIndex < 0) out.push('not by keyboard ' + e.className); if (!(e.innerText || e.labels?.length > 0)) out.push('no name ' + e.outerHTML.slice(0, 80)); }
        return [...new Set(out)].slice(0, 8); })()`);
      const views = [
        ['here', 'view=room&start=zdanie', '', 'We need no fences here, said the keeper to the fishermen'],
        ['cut', 'view=room&start=zdanie', '', 'We need no fences here, but because the night is cold'],
        ['two', 'view=room&start=zdanie', '', 'Whoever loves keeps the door open and walk along the shore because the water remembers'],
        ['none', 'view=room&start=zdanie&mine=1', '', 'Only the owl knows this secret about the northern pier'],
        ['shelf', 'view=shelf', '#/workspace/library/polka/zdanie', 'Leave the little boats behind and walk along the shore'],
        ['sermon', 'view=room', '#?lo=9b1c0c1d-2b4f-4c5a-8d6e-000000000010', null], ['author', 'view=page', '', null]
      ];
      for (const [w, h, touch, lang, dark] of [[320, 700, true, 'de', false], [360, 740, true, 'pl', true], [1280, 900, false, 'en', false], [1280, 900, false, 'pl', true]]) {
        await b.size(w, h, touch);
        for (const [name, query, hash, words] of views) {
          await open(`${query}&lang=${lang}${dark ? '&dark=1' : ''}`, hash);
          if (words !== null) { await ask(words); if (query.includes('mine=1') || name === 'shelf') await b.sleep(400); }
          check(`${name}, ${w} px, ${lang}${dark ? ', dark' : ''}`, await flaws(), []);
          if (SHOTS !== null) { const high = await b.eval('Math.ceil(document.querySelector("#ready").getBoundingClientRect().height + 24)'); await b.size(w, Math.min(4000, Math.max(h, high)), touch); await b.sleep(120); await b.shot(join(SHOTS, `${name}-${w}-${lang}.png`)); await b.size(w, h, touch); }
        }
      }
      /* by keyboard alone */
      await b.size(1280, 900);
      await open('view=room&start=zdanie');
      await type('Leave the little boat behind and walk along the shore'); await b.sleep(80);
      await b.eval('document.querySelector("[data-sentence-field]").focus()');
      await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 });
      await done();
      check('Ctrl+Enter asks; the answer is said to a screen reader', [await answer(), await b.eval('document.querySelector("[data-sentence-answer] [role=status]").innerText.includes("These words stand here.")')], ['here', true]);
    }
    check('no error in the console', b.problems, []);
  } catch (e) { failed += 1; console.error(`FAIL ${e.stack ?? e}`); } finally { await b.close(); }
}
await rm(work, { recursive: true, force: true }).catch(() => undefined);
console.log(`app-sentence-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
