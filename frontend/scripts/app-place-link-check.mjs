/**
 * 2026-12-26 — PLACE NAMES THAT CAN BE TAPPED (`library/placeLink.ts`, `ui/geo/PlaceLink.tsx`, `ui/geo/placePause.ts`):
 *   1. the form: coordinates, a zoom, a name for the map, an entry; an unreadable target leaves the words, never the signs; old links,
 *      gaps, notes and texts are read as before; ids ↔ names, the refs of a text, its plain words;
 *   2. reading along: the spans of a recording find the words around and in a place (also a name cut by two spans); the place stays a tap;
 *   3. import and export: a name of the document becomes its entry, a lasting name stays; what is wrong is said (en, de, pl); the round trip
 *      keeps every sign; a page's text too; "speaker" on a step is kept and exported, and no longer shown;
 *   4. in a real browser (headless; tones made in the page, the map's style answered here, no network): tapping a place stops the story and
 *      its music at that second, the map opens there; ×, Escape, "back" and a tap beside it let it go on from the same second on the same
 *      step — silent, when it was silent; the wait before a page turns goes on too; no key turns a page under the map; a podcast in parts;
 *      the text of a page; no internet: one line and a way back.
 *
 *   node scripts/app-place-link-check.mjs        (about 60 s; PLACE_SHOTS=<dir> keeps pictures — with the real map, from the network)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = process.cwd().replace(/\\/g, '/');
const workspace = await mkdtemp(join(tmpdir(), 'app-place-'));
let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == A small world ====================================================================================================================== */
const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
const slide = (ref, tytul, tekst) => ({ ref, kinds: ['@p/k/slajd'], data: { tytul, tekst } });
const file = (id) => ({ file: `f-${id}`, type: 'audio', name: `${id}.wav`, mime: 'audio/wav' });
const S1 = 'Anna: Idziemy w stronę [[Kocka|map:51.6417,22.4417 Kock]]. Jan: Tam czeka **generał**.';
const world = {
  format: 'recreatio.cogita.course', name: 'Droga (przykład)',
  kinds: [
    { ref: '@p/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }] },
    { ref: '@p/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }] },
    { ref: '@p/k/miejsce', name: 'Miejsce', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'gdzie', label: 'Gdzie', type: 'geo' }] }
  ],
  entities: [
    slide('@p/s1', 'Początek', S1),
    slide('@p/s2', 'Okolica', 'Obok leży [[Serokomla|map:@p/serokomla]], dalej **[[Lublin|map:@lublin]]**, a [[Łuków|map:nigdzie]] na północy.'),
    slide('@p/s3', 'Koniec drogi', 'Tu, w [[Kocku|map:51.6417,22.4417 Kock]], kończy się droga.'),
    slide('@p/z', 'Zapis', '- W [[Kocku|map:51.6417, 22.4417 @ 12 Kock]].\n- [Link](https://example.org), [[wpis|@nic]], luka [[słowo]].'),
    { ref: '@p/serokomla', kinds: ['@p/k/miejsce'], data: { nazwa: 'Serokomla', gdzie: { lat: 51.7017, lon: 22.3283 } } },
    { ref: 'lublin', kinds: ['@p/k/miejsce'], data: { nazwa: 'Lublin', gdzie: { lat: 51.248, lon: 22.57 } } },
    { ref: '@p/jan', kinds: ['@p/k/postac'], data: { imie: 'Generał Jan' } }
  ],
  flows: [{
    ref: '@p/f', name: 'Droga', start: 'a', graph: {
      nodes: [
        node('a', 'show', { of: '@p/s1', audio: '@p/m/a', music: '@p/m/tlo', speaker: '@p/jan', sync: [{ t: [0, 6], text: 'Idziemy w stronę Kocka' }, { t: [6, 12], text: 'Tam czeka generał' }] }),
        node('b', 'show', { of: '@p/s2', speaker: '@p/jan' }), node('c', 'show', { of: '@p/s3', audio: '@p/m/c' }), node('z', 'end')
      ],
      edges: [edge('a', 'next', 'b'), edge('b', 'next', 'c'), edge('c', 'next', 'z')]
    }
  }],
  media: [
    { ref: '@p/m/a', name: 'a', mime: 'audio/wav', duration: 12, file: file('a') }, { ref: '@p/m/c', name: 'c', mime: 'audio/wav', duration: 12, file: file('c') },
    { ref: '@p/m/tlo', name: 'tlo', mime: 'audio/wav', duration: 12, file: file('tlo') }, { ref: '@p/m/pod', name: 'pod', mime: 'audio/wav', duration: 12, file: file('pod') }
  ],
  episodes: [{ ref: '@p/ep', name: 'Podcast', kind: 'audio', segments: [{ id: 'x', name: 'Pod Kockiem', media: '@p/m/pod', text: 'Bitwa pod [[Kockiem|map:51.6417,22.4417 Kock]] trwała kilka dni.' }] }]
};

/* == 1.–3. Without a browser =========================================================================================================== */
const app = `${FE}/src/app`;
await writeFile(join(workspace, 'e.ts'), `
export * from '${app}/library/placeLink';
export { parseInline, parseMarkup, placeFaults, placeKeys, mapRefTokens, citedKeys, markupRefs, plainText, inlineWords } from '${app}/library/libraryMarkup';
export { wordCount } from '${app}/library/libraryKinds';
export { svgText } from '${app}/library/plotLayout';
export { matchSync } from '${app}/cogita/story/sync';
export { karaokePieces, piecesRuns, isKaraokeMarkup } from '${app}/cogita/story/listenModel';
export { memoryBase } from '${app}/cogita/memoryBase';
export { exportCourse } from '${app}/cogita/json';
export { placeWarningsIn } from '${app}/library/placeCheck';
export { FlowPlayer, contentOfLibrary } from '${app}/cogita/FlowPlayer';
export { CogitaContext } from '${app}/cogita/ui';
export { renderToStaticMarkup } from 'react-dom/server';
export { createElement } from 'react';
`);
const env = { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) };
await build({ entryPoints: { e: join(workspace, 'e.ts') }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [`${FE}/node_modules`], define: env,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);

{
  const place = (s) => { const x = M.parseInline(s); return x.length === 1 && x[0].t === 'place' ? { ...x[0].to, words: M.inlineWords(x[0].c) } : x.map((i) => i.t); };
  check('1: coordinates — latitude first; spaces, a zoom and the name for the map are allowed', ['[[Kock|map:51.6417,22.4417]]', '[[Kock|map: 51.6417, 22.4417 ]]', '[[Kock|map:51.6417,22.4417@12]]', '[[Kocku|map:51.6417, -22.4417 @ 7.5 Nowy Kock]]'].map(place),
    [{ at: [51.6417, 22.4417], words: 'Kock' }, { at: [51.6417, 22.4417], words: 'Kock' }, { at: [51.6417, 22.4417], zoom: 12, words: 'Kock' }, { at: [51.6417, -22.4417], zoom: 7.5, name: 'Nowy Kock', words: 'Kocku' }]);
  check('1: an entry — an id, a key or a lasting name with "/"', ['[[Kock|map:@kock]]', '[[Kock|map:@miejsca/kock-1]]'].map(place), [{ key: 'kock', words: 'Kock' }, { key: 'miejsca/kock-1', words: 'Kock' }]);
  const bad = 'a [[Kock|map:51,64,22,44]] b [[Kock|map:151.6,22]] c [[**Kock**|map:gdzieś]] d';
  check('1: an unreadable target leaves the words, never the signs', [M.plainText(bad), M.placeFaults(bad).map((f) => f.fault)], ['a Kock b Kock c Kock d', ['comma', 'range', 'form']]);
  check('1: nothing to tap, an escape and code: only the first is a fault', [M.placeFaults('[[|map:51.6,22.4]]').map((f) => f.fault), M.placeFaults('\\[[Kock|map:x]]'), M.placeFaults('```\n[[Kock|map:x]]\n```')], [['words'], [], []]);
  check('1: old links and texts are read as before', ['[[Kock|@kock]]', '[[Kock|@kock|intro]]', '[[r|@@historia:@historia/r]]', '[[słowo]]', '[mapa](https://example.org)', 'map:51.6,22.4', '[[a|b]]'].map((s) => JSON.stringify(M.parseInline(s))),
    ['[{"t":"ref","key":"kock","c":[{"t":"text","v":"Kock"}]}]', '[{"t":"ref","key":"kock","c":[{"t":"text","v":"Kock"}],"mark":"intro"}]', '[{"t":"ref","key":"@@historia:@historia/r","c":[{"t":"text","v":"r"}]}]', '[{"t":"text","v":"słowo"}]',
      '[{"t":"link","href":"https://example.org","c":[{"t":"text","v":"mapa"}]}]', '[{"t":"text","v":"map:51.6,22.4"}]', JSON.stringify(M.parseInline('[[a|b]]'))]);
  const text = 'W [[Kocku|map:@kock]] i [[tu|@kock]], [[tam|map:51.6,22.4]] [@bt, 3].';
  check('1: names ↔ ids: a place entry is a reference like the others, coordinates are not', [M.mapRefTokens(text, (k) => (k === 'kock' ? 'ID-1' : k)), M.citedKeys(text), M.markupRefs(text).map((r) => r.key)],
    ['W [[Kocku|map:@ID-1]] i [[tu|@ID-1]], [[tam|map:51.6,22.4]] [@bt, 3].', ['kock', 'bt'], ['kock', 'bt']]);
  check('1: search, word count, labels of a drawing and a table keep only the words', [M.plainText(text), M.wordCount('[[Nowy Targ|map:49.47,20.03]] leży'), M.svgText('[[Kock|map:51.6,22.4]] 1939'), M.parseMarkup('| a | b |\n|---|---|\n| [[Kock|map:51.6,22.4]] | b |')[0].rows[0].map((c) => c[0].t)],
    ['W Kocku i tu, tam.', 3, 'Kock 1939', ['place', 'text']]);
}
{
  const spans = [{ text: 'Idziemy w stronę Kocka' }, { text: 'Tam czeka generał' }];
  const pieces = M.karaokePieces(S1, spans);
  const runs = M.piecesRuns(pieces);
  check('2: the spans find the words; coordinates and signs are not in the way', [M.matchSync(S1, spans).unmatched, M.isKaraokeMarkup(S1), pieces.map((p) => p.span)], [[], true, [-1, 0, -1, 1, -1]]);
  check('2: read along, the text shows no sign, the place is its own piece with its target, the bold stays', [runs.flat().map((r) => r.text).join(''), runs.flat().filter((r) => r.place).map((r) => [r.text, r.place.words, r.place.target.at, r.place.target.name]), runs.flat().filter((r) => r.bold).map((r) => r.text)],
    ['Anna: Idziemy w stronę Kocka. Jan: Tam czeka generał.', [['Kocka', 'Kocka', [51.6417, 22.4417], 'Kock']], ['generał']]);
  const cut = 'Do [[Nowego Targu|map:49.4775,20.0323]] daleko.';
  const two = M.piecesRuns(M.karaokePieces(cut, [{ text: 'Do Nowego' }, { text: 'Targu daleko' }]));
  check('2: a name cut by two spans: two taps to the same place, each with the whole name', two.flat().filter((r) => r.place).map((r) => [r.text, r.place.n, r.place.words]), [['Nowego', 0, 'Nowego Targu'], [' ', 0, 'Nowego Targu'], ['Targu', 0, 'Nowego Targu']]);
  check('2: spans written with the link itself fit too; texts without places as before', [M.matchSync(S1, [{ text: 'w stronę [[Kocka|map:51.6417,22.4417 Kock]]' }]).unmatched, M.matchSync('Ala ma 51 kotów', [{ text: 'ma 51' }]).matched.length], [[], 1]);
}
{
  const made = await M.memoryBase(world);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const by = (ref) => lib.byImportRef(ref);
  const lublin = lib.entities().find((e) => e.data.nazwa === 'Lublin').id;
  check('3: a name of the document became its entry, the lasting name stays', M.placeKeys(by('p/s2').data.tekst), ['p/serokomla', lublin]);
  check('3: both are found with their coordinates', M.placeKeys(by('p/s2').data.tekst).map((k) => M.pointOf((lib.markupLook.get(k) ?? lib.markupLook.byKey(k)).data)), [[51.7017, 22.3283], [51.248, 22.57]]);
  check('3: only the unreadable link is reported', made.warnings.filter((w) => /[Pp]lace link/.test(w)), ['“Okolica”: Place link “map:nigdzie” is not understood — write [[Kock|map:51.6417,22.4417]] or, for an entry with coordinates, [[Kock|map:@entry]]. Only the words are shown.']);
  const out = JSON.parse(JSON.stringify(M.exportCourse(lib)));
  const textOf = (doc, title) => doc.entities.find((e) => e.data.tytul === title).data.tekst;
  check('3: the export keeps the text sign by sign', [textOf(out, 'Początek'), textOf(out, 'Zapis')], [S1, world.entities[3].data.tekst]);
  const again = await M.memoryBase(out);
  const out2 = JSON.parse(JSON.stringify(M.exportCourse(again.lib)));
  check('3: … and so does a second round; the place entry is still found', [textOf(out2, 'Początek') === S1, M.placeKeys(textOf(out2, 'Okolica')).map((k) => (again.lib.markupLook.get(k) ?? again.lib.markupLook.byKey(k))?.data.nazwa)], [true, ['Serokomla', 'Lublin']]);
  const speakers = (doc) => doc.flows[0].graph.nodes.map((n) => n.config?.speaker ?? null);
  check('3: "speaker" of an old file comes in without a word and goes out again (twice)', [made.warnings.filter((w) => /speaker/i.test(w)), speakers(out), speakers(out2)], [[], ['@p/jan', '@p/jan', null, null], ['@p/jan', '@p/jan', null, null]]);
  const broken = structuredClone(world);
  broken.entities[0].data.tekst = '[[A|map:51,64,22,44]] [[B|map:51.6,222]] [[C|map:@p/nikt]] [[D|map:@p/jan]] [[|map:51.6,22.4]]';
  broken.flows[0].graph.nodes[1].config.label = '[[E|map:tam]]';
  const said = {};
  for (const lang of ['en', 'de', 'pl']) { await useLocale(lang); said[lang] = (await M.memoryBase(broken)).warnings.filter((w) => w.includes('map:') || w.includes('@p/')); }
  await useLocale('en');
  const kinds = [/decimal comma/, /not a place on Earth/, /names @p\/nikt, which does not exist/, /names @p\/jan, which has no coordinates/, /no words to tap/, /“Droga”, step b: .*“map:tam” is not understood/];
  check('3: the import says what is wrong — comma, not on Earth, unknown entry, entry without coordinates, no words, a step of a flow', kinds.map((k) => said.en.some((w) => k.test(w))), kinds.map(() => true));
  check('3: … as many sentences in German and Polish, no missing word', [said.de.length === said.en.length, said.pl.length === said.en.length, [...said.de, ...said.pl].some((w) => w.includes('visuals.'))], [true, true, false]);
  check('3: the text of a page module is checked the same way', M.placeWarningsIn({ config: { body: 'x [[A|map:91,2]]\n[[B|map:50,20]]' } }).length, 1);
  /* no speaker on the page any more */
  const { cards } = await lib.cards();
  const content = M.contentOfLibrary(lib, cards);
  const flow = content.flow(lib.docs('flow')[0].id);
  const was = console.error; console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect')) was(...a); };
  const html = M.renderToStaticMarkup(M.createElement(M.CogitaContext.Provider, { value: { lib, name: 'x', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, who: null } }, M.createElement(M.FlowPlayer, { flow, content, learner: null, gate: false })));
  console.error = was;
  check('3: no line above the slide says who speaks; the place in the text is a button', [html.includes('Generał Jan'), html.includes('data-story-speaker'), (html.match(/data-place="51.6417,22.4417"/g) ?? []).length], [false, false, 1]);
}

/* == 4. In a browser ===================================================================================================================== */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('SKIP part 4: no browser'); else { failed += 1; console.error('FAIL part 4: no browser found (NO_BROWSER=1 skips it)'); }
} else {
  const pre = `(function(){var A=window.Audio;window.__audio=[];window.Audio=function(s){var a=s===undefined?new A():new A(s);window.__audio.push(a);return a};window.Audio.prototype=A.prototype;
/* the second at which a voice (not the music) was told to play */
var P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(!this.loop)window.__from=this.currentTime;return P.call(this)};
var net=new URLSearchParams(location.search).get('net')||'stub',F=window.fetch;window.fetch=function(u,o){var s=String(u&&u.url||u);if(s.indexOf('openfreemap.org/styles')<0||net==='real')return F.call(window,u,o);
if(net==='fail')return Promise.reject(new TypeError('offline'));if(net==='hang')return new Promise(function(){});
return Promise.resolve(new Response(JSON.stringify({version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#dde5e8'}}]}),{headers:{'content-type':'application/json'}}));};
window.__world=${JSON.stringify(world)};})()`;
  await buildPage(workspace, 'place', `${FE}/scripts/harness/placeLink.tsx`, { pre, alias: [[/^\.\.?\/(media\/)?mediaStore$/, `${FE}/scripts/harness/stubMediaStore.ts`], [/maplibre-gl-worker\.mjs\?url$/, `${FE}/scripts/harness/stubMapWorker.ts`]] });
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const from = path.startsWith('/ml/') ? join(FE, 'node_modules/maplibre-gl/dist', path.slice(4)) : join(workspace, path);
    readFile(from).then((data) => { res.writeHead(200, { 'content-type': TYPES[extname(from)] ?? 'application/octet-stream' }); res.end(data); }, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/place.html`;
  const api = await launch({ page: join(workspace, 'place.html'), width: 390, height: 844 });
  try {
    const open = async (query) => { await api.send('Page.navigate', { url: `${base}?${query}` }); await api.until('window.__ready === true || !!window.__error || !!document.getElementById("err")', 15000); const err = await api.eval('window.__error || document.getElementById("err")?.textContent || ""'); if (err) console.error(err); await api.sleep(300); };
    const spot = (sel, nth = 0) => api.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.offsetParent !== null)[${nth}]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const tap = async (sel, nth = 0) => { await api.until(`[...document.querySelectorAll(${JSON.stringify(sel)})].some((x) => x.offsetParent !== null)`, 5000); const at = await spot(sel, nth); if (at === null) return false; await api.click(at[0], at[1]); await api.sleep(80); return true; };
    /* the narration: the playing (or last played) sound that is not the music (it loops) */
    const VOICE = `(window.__audio.filter((a) => !a.loop && a.src !== '').sort((a, b) => b.currentTime - a.currentTime)[0])`;
    const voice = () => api.eval(`(() => { const a = ${VOICE}; return a ? { t: a.currentTime, on: !a.paused } : null; })()`);
    const music = () => api.eval(`(() => { const a = window.__audio.find((x) => x.loop && x.src !== ''); return a ? { t: a.currentTime, on: !a.paused } : null; })()`);
    const mapState = () => api.eval(`document.querySelector('[data-place-map]')?.dataset.placeMap ?? null`);
    const step = () => api.eval(`document.querySelector('.wk-page').textContent.replace(/\\s+/g, ' ').match(/Anna: Idziemy|Obok leży|kończy się droga/)?.[0] ?? 'end'`);
    const near = (a, b, d) => a !== null && b !== null && Math.abs(a - b) <= d;
    const playing = (ms = 12000) => api.until(`(() => { const a = ${VOICE}; return !!a && !a.paused; })()`, ms);

    await open('at=story');
    check('4: the page may not begin to sound by itself — the story says so', await api.until('!!document.querySelector("[data-story-blocked]")', 20000), true);
    await tap('.pl-link');
    check('4: a tap on the place opens the map there, with the name of the place', [await api.until(`document.querySelector('[data-place-map]')?.dataset.placeMap === 'ready'`, 15000), await api.eval(`document.querySelector('[role="dialog"] h2')?.textContent`), await api.eval(`document.querySelector('.vm-label')?.textContent`)], [true, 'Kock', 'Kock']);
    await api.key('Escape'); await api.sleep(600);
    check('4: what had not begun to sound does not begin by closing the map', [await mapState(), (await voice())?.on ?? false, await api.eval('!!document.querySelector("[data-story-blocked]")')], [null, false, true]);

    await tap('[data-story-blocked]');
    await playing();
    await api.until(`(${VOICE})?.currentTime > 1.2`, 12000);
    const before = await voice();
    await tap('.pl-link');
    await api.sleep(150);
    const held = await voice();
    const heldMusic = await music();
    await api.sleep(1500);
    const still = await voice();
    check('4: the story is heard, a tap on the place stops it and the music', [before.on, before.t > 1, await mapState() !== null, held.on, heldMusic?.on], [true, true, true, false, false]);
    check('4: it stands at that second as long as the map is open (and the tap did not play the sentence from its start)', [near(still.t, held.t, 0.001), held.t >= before.t], [true, true]);
    for (const k of ['ArrowRight', ' ', 'Enter', 'ArrowLeft']) await api.key(k);
    check('4: no key turns a page under the map', [await step(), await mapState() !== null], ['Anna: Idziemy', true]);
    await tap('[role="dialog"] .wk-modal-x');
    await playing();
    await api.sleep(300);
    const from = await api.eval('window.__from');
    const after = await voice();
    check('4: × closes it — the same step goes on at exactly that second, the music too', [await mapState(), await step(), near(from, still.t, 0.005), after.on, after.t > still.t, (await music())?.on], [null, 'Anna: Idziemy', true, true, true, true]);

    await tap('[data-story-back10]');
    await tap('.pl-link'); await api.sleep(200);
    const t2 = (await voice()).t;
    await api.eval('history.back()'); await playing(); await api.sleep(200);
    const back = await voice();
    check('4: "back" closes only the map and the story goes on', [await mapState(), await step(), back.on, near(await api.eval('window.__from'), t2, 0.005)], [null, 'Anna: Idziemy', true, true]);

    await tap('[data-story-play]'); await api.sleep(200);
    const silent = await voice();
    await tap('.pl-link'); await api.sleep(300);
    await api.key('Escape'); await api.sleep(700);
    const quiet = await voice();
    check('4: held by the learner before (❚❚): it stays silent, at its second', [silent.on, quiet.on, near(silent.t, quiet.t, 0.001), await mapState()], [false, false, true, null]);
    await tap('[data-story-play]'); await playing();
    const again = await voice();
    check('4: … and ▶ goes on from there', [again.on, near(await api.eval('window.__from'), quiet.t, 0.005)], [true, true]);
    await tap('[data-story-back10]');
    await tap('.pl-link'); await api.sleep(300);
    await api.click(195, 8); await playing(); await api.sleep(200);
    check('4: a tap beside the window closes it too', [await mapState(), (await voice()).on], [null, true]);

    await api.key('ArrowRight'); await api.sleep(700);
    check('4: a slide without sound: entries with coordinates are places, the unreadable one only a word', [await step(), await api.eval('[...document.querySelectorAll(".pl-link")].map((e) => [e.textContent, e.dataset.place])'), await api.eval('document.querySelector(".wk-page").textContent.includes("a Łuków na północy")')], ['Obok leży', [['Serokomla', '51.7017,22.3283'], ['Lublin', '51.248,22.57']], true]);
    await tap('.pl-link', 1);
    check('4: … the map names the entry', [await api.until(`document.querySelector('.vm-label')?.textContent === 'Lublin'`, 10000), await api.eval(`document.querySelector('[role="dialog"] h2')?.textContent`)], [true, 'Lublin']);
    await api.key('Escape'); await api.sleep(300);

    await api.key('ArrowRight');
    await playing();
    /* the end of the clip, then the wait before the page turns (1 s) */
    await api.eval(`(() => { const a = window.__audio.find((x) => !x.loop && !x.paused); a.currentTime = 11.6; a.addEventListener('ended', () => setTimeout(() => document.querySelector('.pl-link').click(), 200), { once: true }); })()`);
    await api.until(`!!document.querySelector('[data-place-map]')`, 4000);
    await api.sleep(1800);
    const waiting = await step();
    await api.key('Escape'); await api.sleep(250);
    const soon = await step();
    check('4: opened in the wait before the page turns: it waits with the map, then turns after the rest of the wait', [waiting, soon, await api.until(`!document.querySelector('.wk-page').textContent.includes('kończy się droga')`, 3000)], ['kończy się droga', 'kończy się droga', true]);

    /* -- A podcast in parts: an element in the page ------------------------------------------------------------------------------------ */
    await open('at=podcast');
    const el = () => api.eval(`(() => { const a = document.querySelector('audio, video'); return a ? { t: a.currentTime, on: !a.paused } : null; })()`);
    await tap('.cg-media-play');
    await api.until(`document.querySelector('audio, video')?.currentTime > 0.8`, 12000);
    const p0 = await el();
    await tap('.pl-link'); await api.sleep(200);
    const p1 = await el(); await api.sleep(900); const p2 = await el();
    await api.key('Escape'); await api.until(`document.querySelector('audio, video')?.paused === false`, 5000);
    const p3 = await el();
    check('4: a podcast in parts: it stops with the map and goes on at its second', [p0?.on, p1?.on, near(p1?.t ?? null, p2?.t ?? null, 0.001), p3?.on, near(await api.eval('window.__from'), p2?.t ?? null, 0.005)], [true, false, true, true, true]);
    await api.eval(`document.querySelector('audio, video').pause()`); await api.sleep(100);
    await tap('.pl-link'); await api.sleep(200); await api.key('Escape'); await api.sleep(400);
    check('4: … paused before, it stays paused', (await el())?.on, false);

    /* -- Outside a story ----------------------------------------------------------------------------------------------------------------- */
    await api.size(390, 844, true);
    await open('at=page');
    await tap('.pl-link');
    check('4: in the text of a page the same link opens the map; the other links stay as they are', [await api.until(`document.querySelector('.vm-label')?.textContent === 'Kock'`, 10000), await api.eval(`document.querySelectorAll('.wk-page a[href="https://example.org"]').length`)], [true, 1]);
    const box = await api.eval(`(() => { const d = document.querySelector('[role="dialog"]').getBoundingClientRect(), m = document.querySelector('.vm-canvas').getBoundingClientRect(), x = document.querySelector('.wk-modal-x').getBoundingClientRect(); return { w: d.right <= innerWidth && d.left >= 0, fits: d.bottom <= innerHeight + 1, map: m.height, x: Math.min(x.width, x.height), over: document.documentElement.scrollWidth > innerWidth }; })()`);
    check('4: on a phone the window fits, the map is high, × is at least 44 px', [box.w, box.fits, box.map > 400, box.x >= 44, box.over], [true, true, true, true, false]);
    await api.key('Escape');
    await open('at=text');
    check('4: in a text of the base: one place, the gap and the unknown link are words', await api.eval('[document.querySelectorAll(".pl-link").length, document.querySelector(".wk-page").textContent.includes("luka słowo")]'), [1, true]);

    /* -- Without the internet ------------------------------------------------------------------------------------------------------------- */
    await open('at=page&net=fail');
    await tap('.pl-link');
    check('4: no internet: one line says so, a button leads back', [await api.until(`document.querySelector('[data-place-map]')?.dataset.placeMap === 'failed'`, 10000), await api.eval(`document.querySelectorAll('[role="dialog"] [role="status"]').length`), await api.eval(`document.querySelector('.pl-trouble button')?.textContent`)], [true, 1, 'Wstecz']);
    await tap('.pl-trouble button'); await api.sleep(300);
    check('4: … and it closes the window', await mapState(), null);
    await open('at=page&net=hang');
    await tap('.pl-link');
    check('4: a map that does not come: after a while the same line', [await mapState(), await api.until(`document.querySelector('[data-place-map]')?.dataset.placeMap === 'slow'`, 10000), await api.eval(`document.querySelectorAll('[role="dialog"] [role="status"]').length`)], ['loading', true, 1]);
    check('4: nothing went wrong in the page', api.problems.filter((p) => !/Failed to load resource|offline/.test(p)), []);

    /* -- Pictures (only on demand, with the real map) ------------------------------------------------------------------------------------- */
    const shots = process.env.PLACE_SHOTS;
    if (shots !== undefined && shots !== '') {
      for (const [w, h, size] of [[390, 844, 'phone'], [1280, 800, 'desktop']]) for (const dark of [0, 1]) {
        await api.size(w, h, w < 600);
        const name = `${size}-${dark === 1 ? 'dark' : 'light'}`;
        await open(`at=story&net=real&dark=${dark}`);
        await api.until('!!document.querySelector("[data-story-blocked]")', 20000);
        await tap('[data-story-blocked]'); await playing(); await api.sleep(1500);
        await api.shot(join(shots, `stories-place-slide-${name}.png`));
        await tap('.pl-link');
        await api.until(`document.querySelector('[data-place-map]')?.dataset.placeMap === 'ready'`, 20000); await api.sleep(3500);
        await api.shot(join(shots, `stories-place-map-${name}.png`));
      }
      await api.size(390, 844, true);
      await open('at=page&net=fail'); await tap('.pl-link'); await api.sleep(800);
      await api.shot(join(shots, 'stories-place-offline-phone-light.png'));
    }
  } finally {
    await api.close();
    server.close();
  }
}
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
