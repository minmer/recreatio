/**
 * 2026-12-27 — A PRIVATE SESSION ON A PUBLIC SONG (area `browser`; documentation/CANTORIUM.md "A song of a wider circle"), the real session screen
 * over studios and Libraries in memory: the copy of the score is offered up for the one that stands in the public Library; the public
 * sopranos are quiet rows, one is heard; my alto is mixed with it; the soprano is replaced, then taken away, and the mix says so and changes
 * nothing by itself; a newer version of the score asks; and what a visitor gets holds no trace of my alto. Tones, invented words. NO_BROWSER=1 skips it.
 */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { FILE_STORE } from '../voices.mjs';
import { buildPage, press, serve } from './ui-edit.mjs';

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement as h } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import '${app}cantorium/ui/cantorium.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { ADDITION_KIND } from '${app}library/additions';
import { createSession, saveVoice, updateTrack } from '${app}cantorium/store/sessions';
import { attachScore } from '${app}cantorium/store/score';
import { saveTake, loadTakeAudio } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { finishVoice } from '${app}cantorium/store/finished';
import { publishVoices, withdrawSinger, tracksIn } from '${app}cantorium/store/publish';
import { SessionScreen } from '${app}cantorium/ui/session/SessionScreen';
import { MODE_WORDS } from '${app}cantorium/ui/paths';
import { UiHosts } from '${app}ui/dialogs';
import { SongPage } from '${app}library/voices/SongPage';
import { shownToVisitors } from '${app}library/voices/lines';

const SR = 48000, G = globalThis;
${FILE_STORE}
class Store extends FileStore { async elsewhere(id) { return G.__stores.get(id.toLowerCase()) ?? null; } async keepFileHere() { return true; } }
const list = [], real = G.fetch.bind(G);
G.fetch = async (url, init = {}) => {
  const lib = /library\\/([^/]+)\\/voices$/.exec(String(url))?.[1], answer = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
  if (lib === undefined) return real(url, init);
  if (init.method === 'POST') { const b = JSON.parse(init.body), who = b.of === undefined ? [b.singer] : list.filter((x) => b.of.includes(x.file)).map((x) => x.singer); for (const file of b.files) for (const singer of who) list.push({ library: lib, singer, file }); return answer({ ok: true }); }
  return answer({ voices: list.filter((x) => x.library === lib).map((x) => x.file) });
};
const libRow = (id, area, name, areaPublic) => ({ libraryId: id, areaId: area, epoch: 1, nameSealed: '', createdAt: '2026-12-27T00:00:00Z', updatedAt: '2026-12-27T00:00:00Z', entries: 0, published: 0, writes: true, kind: 'books', name, areaPublic });
const theirs = new Store('studio-t', 'area-t'), mine = new Store('studio-m', 'area-m'), open = new Store('lib-open', 'area-open'), choir = new Store('lib-choir', 'area-m');
const studio = { library: { ...libRow('studio-m', 'area-m', 'My studio', false), kind: 'studio' }, store: mine };
G.__rows = [libRow('lib-open', 'area-open', 'Songs for all', true), libRow('lib-choir', 'area-m', 'My choir', false)];
G.__stores = new Map([['lib-open', open], ['lib-choir', choir]]);
G.__loadedStores = [open, choir];
const me = { ring: {}, roles: [], person: {}, names: new Map() }, all = { store: open, everyone: true, writes: true, home: false };
const root = createRoot(document.getElementById('root'));
const show = (el) => { root.render(h('div', { className: 'wk-root', id: 'frame' }, el, h(UiHosts))); };
const device = { inputId: 'i', inputLabel: 'I', outputId: 'o', outputLabel: 'O', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 0, spreadMs: 0, driftPpm: 0, measuredAt: '2026-12-27T10:00:00Z' };
let session = '', t = null, work = null, recording = '', hz = 523;
const file = (xml) => new File([xml], 'laruma.musicxml', { type: 'application/vnd.recordare.musicxml+xml' });
const sing = async (st, s, track, f) => { const x = Float32Array.from({ length: 8 * SR }, (_, k) => 0.1 * Math.sin((2 * Math.PI * f * k) / SR)), k = await saveTake(st, { session: s, track, channels: [x], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }); await updateTrack(st, track, { active: k.id }); };
const finish = (st, id) => finishVoice(st, id, { songEnd: 8, render: async (k) => { const d = studioIndex(st).takes.get(k).doc, a = await loadTakeAudio(st, d); return { audio: a.channels[0], sr: a.sr, at: d.at }; } });
const put = (tracks) => publishVoices(theirs, all, [all], () => false, { session: t.id, tracks, unnamed: 'Voice' });
const doc = () => studioIndex(mine).sessions.get(session).doc;
const mix = () => [...studioIndex(mine).mixes.values()].find((x) => x.doc.session === session)?.doc;
const shown = (e) => ({ ...e, data: shownToVisitors(e.kind, e.data, new Set(list.filter((x) => x.library === 'lib-open').map((x) => x.file))) });

G.__t = {
  async setup() {
    const singer = (st, name, extra = {}) => saveVoice(st, { v: 1, name, tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0, ...extra }), yes = { consent: { yes: true, name: 'full', at: '2026-12-27T10:00:00Z' } };
    const ref = await open.upload(file(G.__xml1));
    work = await open.save({ kind: 'work', data: { workType: 'score', title: 'Laruma', files: [{ id: 'f1', label: 'Score', file: ref, version: '1' }] } });
    const link = { from: 'library', library: { libraryId: 'lib-open', entryId: work.id, fileId: 'f1', version: '1' } }, S = { name: 'Sopran', role: 'lead', part: { partId: 'P1', voice: '1' } }, A = { name: 'Alt', role: 'harmony', part: { partId: 'P2', voice: '1' } };
    this.anna = await singer(theirs, 'Anna', yes); const ewa = await singer(theirs, 'Ewa', yes);
    t = await createSession(theirs, { title: 'Laruma', mode: 'free', tracks: [{ ...S, voice: this.anna }, { ...S, voice: ewa }] });
    await attachScore(theirs, t.id, file(G.__xml1), link, { ...ref, library: 'lib-open' });
    for (const [i, f] of [[0, 523], [1, 525]]) { await sing(theirs, t.id, t.tracks[i], f); await finish(theirs, t.tracks[i]); }
    recording = (await put(t.tracks)).recording;
    /* Mine, from before: with a copy of the score of its own. */
    const maria = await singer(mine, 'Maria Cicha'), s = await createSession(mine, { title: 'My evening', mode: 'free', tracks: [{ ...S, voice: maria }, { ...A, voice: maria }] });
    session = s.id;
    await attachScore(mine, session, file(G.__xml1), link);
    await sing(mine, session, s.tracks[1], 330); await finish(mine, s.tracks[1]);
    return { recording, alto: s.tracks[1], own: mine.files.size };
  },
  go(mode) { location.hash = '#/x/' + mode; G.dispatchEvent(new Event('hashchange')); show(h(SessionScreen, { key: session, me, studio, sessionId: session, modeWord: MODE_WORDS[mode], trail: [], canWrite: true })); return true; },
  again(mode) { show(null); return new Promise((r) => setTimeout(() => { this.go(mode); r(true); }, 50)); },
  async replace() { hz += 1; await sing(theirs, t.id, t.tracks[0], hz); await finish(theirs, t.tracks[0]); await put([t.tracks[0]]); return true; },
  async withdraw() { await withdrawSinger(theirs, [all], this.anna, async () => ({ files: [] })); return true; },
  async newer() { const ref = await open.upload(file(G.__xml2)), e = open.own(work.id); await open.save({ id: e.id, kind: 'work', data: { ...e.data, files: [...e.data.files, { id: 'f2', label: 'Score', file: ref, version: '2', current: true }] } }); return true; },
  score() { const d = doc(); return { at: d.score.file.library, version: d.score.library.version, own: mine.files.size, earlier: (d.earlier ?? []).length, takes: [...studioIndex(mine).takes.values()].map((x) => x.doc.score !== undefined) }; },
  points() { const m = mix(); return Object.entries(m?.voices ?? {}).map(([id, v]) => ({ id, file: v.file.file, at: v.at, chain: m.tracks[id] !== undefined })); },
  line() { return tracksIn(open.own(recording)).map((i) => ({ id: 'base:' + i.id, file: i.file.file, singer: i.singer })); },
  inner() { return choir.all().map((e) => ({ kind: e.kind, of: e.data.of, lines: tracksIn(e).map((i) => i.label) })); },
  hints(words) { const s = JSON.stringify(open.all().map(shown)); return words.filter((w) => s.includes(w)); },
  visit() { G.__loadedStores = []; const v = new Store('lib-open', 'area-open'); v.files = open.files; v.adopt(open.all().map(shown)); G.__page = v; location.hash = '#/piesn/lib-open/' + recording; show(h(SongPage, { key: 'v', address: { slug: 'lib-open', tail: [recording] } })); return true; },
  click(sel, n = 0) { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  has(sel) { return document.querySelector(sel) !== null; },
  attr(sel, a) { return document.querySelector(sel)?.getAttribute(a) ?? null; },
  lufs() { const e = document.querySelector('[data-ct-mx-loud]'); return e === null || e.classList.contains('is-mixing') || e.dataset.lufs === undefined ? null : Number(e.dataset.lufs); },
  peak(id) { return document.querySelector('[data-ct-mx-strip="' + id + '"] .ct-mx-strip-peak')?.textContent ?? null; },
  wide() { return document.documentElement.scrollWidth - document.documentElement.clientWidth; }
};
G.__ready = true;
`;

const xml = (alto) => `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Sopran</part-name></score-part><score-part id="P2"><part-name>Alt</part-name></score-part></part-list>${[['P1', ['C', 'D', 'E', 'G'], 5], ['P2', alto, 4]].map(([id, steps, oct]) => `<part id="${id}">${[1, 2, 3, 4].map((k) => `<measure number="${k}">${k === 1 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' : ''}${steps.map((s) => `<note><pitch><step>${s}</step><octave>${oct}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><lyric><syllabic>single</syllabic><text>la</text></lyric></note>`).join('')}</measure>`).join('')}</part>`).join('')}</score-partwise>`;

export async function run(kit) {
  const rows = [], r = (name, value, limit, ok) => rows.push(kit.row('browser', `ui-base Edge: ${name}`, value, '', limit, ok));
  if (process.env.NO_BROWSER === '1' || findBrowser() === null) { r('a public song', 'skipped', 'needs Edge or Chrome', null); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-base');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-base-')), at = (p) => join(kit.APP, p).split('\\').join('/');
  /* The collections come from the page's own stores; everything else is the app's code. */
  await writeFile(join(dir, 'stubLibrary.ts'), `export * from '${at('library/library.ts')}';\nconst G = globalThis as any;\nexport const loadLibraries = async () => ({ libraries: G.__rows });\nexport const openLibraries = async () => G.__rows;\nexport const openedLibraryRow = (id: string) => G.__rows.find((r: any) => r.libraryId === id);\nexport const openedLibraryRows = () => G.__rows;\nexport const openedLibraryNames = () => new Map(G.__rows.map((r: any) => [r.libraryId, r.name]));\n`);
  await writeFile(join(dir, 'stubStore.ts'), `export * from '${at('library/libraryStore.ts')}';\nconst G = globalThis as any;\nexport const storeOf = (_: unknown, row: any) => G.__stores.get(row.libraryId);\nexport const loadedStores = () => G.__loadedStores ?? [];\n`);
  await writeFile(join(dir, 'stubOpen.ts'), `export * from '${at('library/libraryOpen.ts')}';\nconst G = globalThis as any;\nexport const pageLibrary = async () => G.__page;\nexport const findOnPage = async (_: string, id: string) => { const entry = G.__page.own(id); return entry === undefined ? null : { store: G.__page, entry }; };\nexport const usePageLibrary = () => ({ store: G.__page, revision: 1, state: 'ready' });\n`);
  const ours = (a) => /(voices|exports|session|ui|store)[\\/](VoicePlayer|RecordingVoices|SongPage|voiceAudio|songScore|PublishDialog|songPlaces|libraryScores|score)\.tsx?$|library[\\/]CircleUi\.tsx$|liturgy[\\/](songs[\\/]SongMusic\.tsx|rooms\.ts)$/.test(a.importer);
  const plugins = [{ name: 'stores', setup(b) { for (const [filter, file] of [[/\/library$/, 'stubLibrary.ts'], [/\/libraryStore$/, 'stubStore.ts'], [/\/libraryOpen$/, 'stubOpen.ts']]) b.onResolve({ filter }, (a) => (ours(a) ? { path: join(dir, file) } : undefined)); } }];
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, `globalThis.__xml1 = ${JSON.stringify(xml(['E', 'E', 'G', 'G']))}; globalThis.__xml2 = ${JSON.stringify(xml(['E', 'D', 'G', 'G']))};\n${PAGE(kit.APP)}`, { record: true, mix: true, plugins });
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1280, height: 900 });
    /* A step that does not come ends the drive: the next ones would only wait for it. */
    const b = { ...browser, until: async (what, ms) => { if (await browser.until(what, ms)) return true; await browser.shot(join(shots, 'stopped.png')); throw new Error(`did not come: ${what} — ${browser.problems.slice(-2).join(' | ')}`); } }, is = (sel) => `__t.has(${JSON.stringify(sel)})`;
    await b.send('Page.navigate', { url: `${served.url}?lang=en` });
    await b.until('window.__ready === true', 30000);
    const ids = await b.eval('__t.setup()');

    /* -- the score that stands there -- */
    await b.eval(`__t.go('record')`);
    await b.until(is('[data-ct="score-there"]'), 20000);
    const offer = await b.eval(`__t.text('[data-ct="score-there"]')`);
    await b.eval(`__t.click('[data-ct="score-use-there"]')`);
    await b.until(is('[data-ask-yes]'), 5000);
    const list = await b.eval(`__t.text('.ui-ask')`);
    await b.shot(join(shots, 'score-there.png'));
    await b.eval(`__t.click('[data-ask-yes]')`);
    await b.until(`__t.score().at === 'lib-open'`, 10000);
    const sc = await b.eval('__t.score()');
    r('a session with a copy of the score is offered the one of the wider circle, with a preview; then the copy is gone', `${offer.slice(0, 90)}…; ${ids.own} → ${sc.own} files`, 'names the Library; one file less', offer.includes('Songs for all') && list.includes('laruma.musicxml') && sc.own === ids.own - 1 && !(await b.eval(is('[data-ct="score-there"]'))));

    /* -- the voices that are there -- */
    await b.until(`document.querySelectorAll('[data-ct-base]').length === 2`, 15000);
    const names = await b.eval(`[...document.querySelectorAll('.ct-base-name')].map((e) => e.textContent.trim())`), heard = `[...document.querySelectorAll('[data-ct-base-hear]')].map((e) => e.getAttribute('aria-pressed')).join()`;
    const first = await b.eval(heard);
    await b.eval(`document.querySelectorAll('[data-ct-base-hear]')[1].focus()`);
    await press(b, ' ');
    const both = await b.until(`${heard} === 'true,true'`, 3000), kept = await b.eval(`JSON.stringify(Object.values(localStorage)).includes('base:')`);
    await b.eval(`document.querySelector('[data-ct="base-voices"]').scrollIntoView({ block: 'center' })`);
    await b.shot(join(shots, 'record.png'));
    await b.size(360, 800, true);
    await b.sleep(300);
    const wide = await b.eval('__t.wide()');
    await b.eval(`document.querySelector('[data-ct="base-voices"]').scrollIntoView({ block: 'center' })`);
    await b.shot(join(shots, 'record-360.png'));
    await b.size(1280, 900);
    r('the public sopranos are quiet rows with their circle; one is heard, the second by the keyboard; 360 px', `${names.join(' | ')}; ${first} → ${both ? 'true,true' : await b.eval(heard)}; ${wide} px`, 'Anna, Ewa, Songs for all; true,false → true,true; 0', names.length === 2 && names.every((n) => n.includes('Songs for all')) && names[0].includes('Anna') && first === 'true,false' && both && kept && wide <= 0);

    /* -- the mix -- */
    await b.eval(`__t.go('mix')`);
    await b.until(`__t.lufs() !== null && ${is('[data-ct-mx-add] button')}`, 40000);
    const alone = await b.eval(`document.querySelectorAll('[data-ct-mx-strip]').length`), untouched = await b.eval('__t.points().length');
    await b.eval(`document.querySelector('[data-ct-mx-add] button').focus()`);
    await press(b, ' ');
    await b.until(`document.querySelectorAll('[role="menuitem"]').length === 2`, 5000);
    await b.shot(join(shots, 'mix-add.png'));
    await press(b, ' ');
    if (!(await browser.until(is('[data-ct-mx-guest]'), 1500))) await b.eval(`document.querySelectorAll('[role="menuitem"]')[0].click()`);
    await b.until(`${is('[data-ct-mx-guest]')} && __t.points().length === 1`, 15000);
    const id = (await b.eval('__t.line()'))[0].id, sounds = `(__t.peak('${id}') ?? '').match(/\\d/) !== null && __t.lufs() !== null`;
    await b.until(sounds, 20000);
    const p1 = await b.eval('__t.points()'), l1 = await b.eval('__t.line()'), own1 = await b.eval('__t.score().own');
    await b.shot(join(shots, 'mix.png'));
    r('mixed with mine: one strip more, the mix points at the file there and copies nothing', `${alone} → ${await b.eval(`document.querySelectorAll('[data-ct-mx-strip]').length`)} strips; ${p1.length} voice at ${p1[0]?.at} s; peak ${await b.eval(`__t.peak('${id}')`)}; ${own1 - sc.own} files more`, '+1; −1 s; a level; 0', untouched === 0 && p1.length === 1 && p1[0].file === l1[0].file && p1[0].at === -1 && p1[0].chain && own1 === sc.own && await b.eval(sounds));

    await b.eval('__t.replace()');
    const said = await b.until(`__t.attr('[data-ct-mx-guest]', 'data-state') === 'replaced'`, 15000), words = await b.eval(`__t.text('.ct-base-news')`);
    await b.sleep(1300);
    const p2 = await b.eval('__t.points()');
    await b.shot(join(shots, 'mix-replaced.png'));
    await b.eval(`__t.click('[data-ct-mx-take]')`);
    await b.until(`__t.attr('[data-ct-mx-guest]', 'data-state') === 'here' && __t.points()[0].file !== '${p1[0]?.file}' && ${sounds}`, 20000);
    const p3 = await b.eval('__t.points()'), l3 = await b.eval('__t.line()');
    r('the soprano is replaced there: the mix says so and changes nothing by itself; „Take the new one" does', `${words}; ${p2[0].file === p1[0].file ? 'unchanged' : 'changed'}, then ${p3[0].file === l3[0].file ? 'the new one' : '?'}`, 'a sentence; unchanged, then the new one', said && p2[0].file === p1[0].file && p3[0].file === l3[0].file && await b.eval(sounds));

    /* -- out, into my circle: my alto and the mix -- */
    await b.eval(`__t.click('.ct-mx-bar-end button[aria-haspopup="menu"]')`);
    await b.until(`document.querySelectorAll('[role="menuitem"]').length >= 3`, 5000);
    await b.eval(`[...document.querySelectorAll('[role="menuitem"]')].find((e) => /Bibliotheca/.test(e.textContent)).click()`);
    await b.until(is('[data-ct-publish-library]'), 15000);
    await b.eval(`(() => { const s = document.querySelector('[data-ct-publish-library]'); s.value = 'lib-choir'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await b.until(is('[data-ct-publish-mix]'), 8000);
    await b.eval(`(document.querySelector('[data-ct-publish-mix] input, [data-ct-publish-mix] button, input[data-ct-publish-mix], button[data-ct-publish-mix]') ?? document.querySelector('[data-ct-publish-mix]')).click()`);
    await b.until(`!document.querySelector('[data-ct-publish-go]').disabled`, 5000);
    await b.shot(join(shots, 'publish.png'));
    await b.eval(`__t.click('[data-ct-publish-go]')`);
    const went = await b.until(is('[data-ct-published]'), 60000), inner = await b.eval('__t.inner()');
    const hints = await b.eval(`__t.hints(['Alt', 'Maria', 'My evening', 'My choir', 'lib-choir', 'studio-m', ${JSON.stringify(ids.alto)}])`);
    r('my alto and the mix of both: an addition in my circle; the public side holds no trace', `${inner[0]?.kind}: ${inner[0]?.lines.join(', ')}; ${hints.length} hints`, 'addition: a mix, Alt · Maria Cicha; 0', went && inner.length === 1 && inner[0].kind === 'addition' && inner[0].of === ids.recording && inner[0].lines.length === 2 && inner[0].lines.some((x) => x === 'Alt · Maria Cicha') && hints.length === 0);

    /* -- a newer version of the score -- */
    await b.eval('__t.newer()');
    await b.eval(`__t.again('record')`);
    await b.until(is('[data-ct="score-newer"]'), 15000);
    const still = await b.eval('__t.score().version');
    await b.eval(`__t.click('[data-ct="score-use-newer"]')`);
    await b.until(is('[data-ask-yes]'), 5000);
    await b.eval(`__t.click('[data-ask-yes]')`);
    await b.until(`__t.score().version === '2'`, 10000);
    const sc2 = await b.eval('__t.score()'), tag = await b.until(is('[data-ct="lane-score"]'), 5000);
    await b.eval(`document.querySelector('[data-ct="lane-score"]')?.scrollIntoView({ block: 'center' })`);
    await b.shot(join(shots, 'score-newer.png'));
    r('a newer version of the score: it asks; my take keeps the one it was sung with, and says so', `${still} → ${sc2.version}; ${sc2.takes.join()}; ${tag ? 'said' : 'not said'}`, '1 → 2; true; said', still === '1' && sc2.version === '2' && sc2.takes.join() === 'true' && sc2.earlier === 1 && tag);

    /* -- taken away by its singer -- */
    await b.eval('__t.withdraw()');
    await b.eval(`__t.again('mix')`);
    const gone = await b.until(`__t.attr('[data-ct-mx-guest]', 'data-state') === 'gone' && __t.lufs() !== null`, 40000), told = await b.eval(`__t.text('.ct-base-news')`), silent = await b.eval(`__t.attr('[data-ct-mx-strip="${id}"] [data-ct-mx-state]', 'data-ct-mx-state')`);
    await b.size(360, 800, true);
    await b.sleep(300);
    const wide2 = await b.eval('__t.wide()');
    await b.shot(join(shots, 'mix-gone-360.png'));
    await b.size(1280, 900);
    r('taken away by its singer: silent in the mix, and said; 360 px', `${told}; ${silent}; ${wide2} px`, 'a sentence; silent; 0', gone && told.length > 20 && silent === 'silent' && wide2 <= 0);
    await b.eval(`__t.click('[data-ct-mx-drop]')`);
    r('taken out of the mix', `${await b.until('__t.points().length === 0', 5000)}`, 'true', await b.eval('__t.points().length === 0'));

    /* -- the visitor -- */
    await b.eval('__t.visit()');
    await b.until(is('[data-vp-row]'), 15000);
    const page = await b.eval(`document.getElementById('frame').textContent`), n = await b.eval(`document.querySelectorAll('[data-vp-row]').length`);
    r('a visitor sees the public voices only', `${n} voice; ${/Alt|Maria|My /.test(page) ? 'a trace' : 'no trace'}`, '1; no trace', n === 1 && !/Alt|Maria|My /.test(page));

    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, probs.length === 0 ? 'none' : probs.slice(0, 3).join(' | ').slice(0, 500), probs.length === 0);
  } catch (e) {
    r('a public song', 'broken', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
