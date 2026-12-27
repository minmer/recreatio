/**
 * 2026-12-27 — VOICES FOR OTHERS, IN BROWSERS (area `browser`; documentation/CANTORIUM.md "Publishing", LIBRARY.md „Voices of a recording").
 *   ui       Edge: the dialog asks every singer once, publishes four voices of two circles, asks before it replaces; then the page of the song
 *            as a visitor without an account reads it: four voices, the soprano changed while they play, the words along, a link, 360 px
 *   offset   Edge and Firefox: three voices of 3:10 min through the real copy for listening (MP3), the browser's own decoder and the
 *            player's engine; how far apart they are at 0:01 and at 3:01, in one mix rendered at once and in a real playback (at the
 *            beginning, after a change of voice while it plays, and from 3:00 on; `VOICES_LONG=1`: three minutes without a break)
 * Voices are tones and short bursts at different pitches, words are invented. NO_BROWSER=1 skips it.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage } from './ui-edit.mjs';

const LIMIT_MS = 10;
const VOICES = [['Sopran', 'P1', 72], ['Alt', 'P2', 67], ['Tenor', 'P3', 60], ['Bas', 'P4', 48]];
const WORDS = [['begin', 'La'], ['end', 'ruma'], ['single', 'ti'], ['single', 'noli'], ['begin', 'se'], ['end', 'mora'], ['single', 've'], ['single', 'dam']];
const NAME = { 72: ['C', 5], 67: ['G', 4], 60: ['C', 4], 48: ['C', 3] };
const XML = `<?xml version="1.0"?><score-partwise version="4.0"><part-list>${VOICES.map(([n, p]) => `<score-part id="${p}"><part-name>${n}</part-name></score-part>`).join('')}</part-list>${VOICES.map(([, p, midi]) => `<part id="${p}">${[0, 1, 2, 3].map((k) => `<measure number="${k + 1}">${k === 0 ? '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="60"/></direction>' : ''}${[0, 1, 2, 3].map((i) => { const [s, w] = WORDS[(k * 4 + i) % 8]; return `<note><pitch><step>${NAME[midi][0]}</step><octave>${NAME[midi][1]}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><lyric><syllabic>${s}</syllabic><text>${w}</text></lyric></note>`; }).join('')}</measure>`).join('')}</part>`).join('')}</score-partwise>`;

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement as h } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { createSession, saveVoice, updateTrack } from '${app}cantorium/store/sessions';
import { saveTake, loadTakeAudio } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { finishVoice } from '${app}cantorium/store/finished';
import { listeningFile } from '${app}cantorium/store/audio';
import PublishDialog from '${app}cantorium/ui/exports/PublishDialog';
import { UiHosts } from '${app}ui/dialogs';
import { SongPage } from '${app}library/voices/SongPage';
import { RecordingVoices } from '${app}library/voices/RecordingVoices';
import { shownToVisitors, voiceFilesOf } from '${app}library/voices/lines';
import { VoiceEngine, codecGap, VOICE_RATE } from '${app}library/voices/voiceEngine';

const SR = 48000, G = globalThis;
class FileStore extends MemoryStore {
  files = new Map();
  async upload(file) { const id = crypto.randomUUID(); this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type })); return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId }; }
  async fileBlob(ref) { (G.__loaded ??= []).push(ref.name); return this.files.get(ref.file) ?? null; }
  async removeFiles(files) { for (const f of files) this.files.delete(f.file); }
}
/* The service's list of voices whose singers agreed. */
const list = [], real = G.fetch.bind(G);
G.fetch = async (url, init = {}) => {
  const lib = /library\\/([^/]+)\\/voices$/.exec(String(url))?.[1];
  if (lib === undefined) return real(url, init);
  if (init.method === 'POST') { const b = JSON.parse(init.body); for (const file of b.files) list.push({ library: lib, singer: b.singer, file }); return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } }); }
  return new Response(JSON.stringify({ voices: list.filter((x) => x.library === lib).map((x) => x.file) }), { headers: { 'content-type': 'application/json' } });
};

const root = createRoot(document.getElementById('root'));
const show = (el) => { root.render(h('div', { className: 'wk-root', id: 'frame' }, el, h(UiHosts))); };
const libRow = (id, area, name, areaPublic) => ({ libraryId: id, areaId: area, epoch: 1, nameSealed: '', createdAt: '2026-12-27T00:00:00Z', updatedAt: '2026-12-27T00:00:00Z', entries: 0, published: 0, writes: true, kind: 'books', name, areaPublic });
const studio = { library: { ...libRow('studio-1', 'area-choir', 'Studio', false), kind: 'studio' }, store: new FileStore('studio-1', 'area-choir') };
const open = new FileStore('lib-open', 'area-open'), choir = new FileStore('lib-choir', 'area-choir');
G.__rows = [libRow('lib-open', 'area-open', 'Songs for all', true), libRow('lib-choir', 'area-choir', 'Choir', false)];
G.__stores = new Map([['lib-open', open], ['lib-choir', choir]]);
let session = '', tracks = [];
const me = { ring: {}, roles: [], person: {}, names: new Map() };

/** What a reader without an account gets of the public Library: the same files, the entries as the service and \`libraryOpen.ts\` leave them. */
const visitor = () => { const v = new FileStore('lib-open', 'area-open'); v.files = open.files; v.adopt(open.all().map((e) => ({ ...e, data: shownToVisitors(e.kind, e.data, new Set(list.filter((x) => x.library === 'lib-open').map((x) => x.file))) }))); return v; };

/* -- bursts at one pitch, one every second, 20 ms long, and where they are found again -------------------------------------------- */
const burst = (hz, seconds, lead) => { const x = new Float32Array(Math.round(seconds * SR)), n = Math.round(0.02 * SR); for (let s = 0; s < seconds - lead - 1; s += 1) { const at = Math.round((lead + s) * SR); for (let i = 0; i < n; i += 1) x[at + i] += 0.25 * Math.sin((2 * Math.PI * hz * i) / SR) * 0.5 * (1 - Math.cos((2 * Math.PI * i) / n)); } return x; };
/** The middle of the burst of this pitch near a second, in ms from that second. */
const found = (x, hz, second) => {
  const a = Math.max(0, Math.round((second - 0.2) * SR)), b = Math.min(x.length, Math.round((second + 0.25) * SR)), w = 240;
  let sum = 0, at = 0;
  const env = [];
  for (let c = a; c + w < b; c += 12) { let re = 0, im = 0; for (let i = 0; i < w; i += 1) { const p = (2 * Math.PI * hz * (c + i)) / SR, g = 0.5 * (1 - Math.cos((2 * Math.PI * i) / w)); re += x[c + i] * Math.cos(p) * g; im += x[c + i] * Math.sin(p) * g; } env.push([c + w / 2, re * re + im * im]); }
  const top = Math.max(...env.map((e) => e[1]));
  for (const [c, e] of env) if (e > top * 0.05) { sum += e; at += e * c; }
  return top < 1e-6 ? null : (at / sum / SR - second) * 1000;
};
const PITCHES = [1000, 2500, 5000, 8000];
const spread = (x, second, which) => { const at = which.map((i) => found(x, PITCHES[i], second)); return at.some((v) => v === null) ? null : Math.round((Math.max(...at) - Math.min(...at)) * 1000) / 1000; };

async function offset(long) {
  const seconds = 190, lead = 1, out = { seconds, agent: navigator.userAgent }, t0 = performance.now();
  const voices = await Promise.all([0, 1, 2, 3].map(async (i) => {
    const file = await listeningFile([burst(PITCHES[i], seconds, lead)], 'voice');
    const buffer = await new OfflineAudioContext(1, 1, VOICE_RATE).decodeAudioData(await file.arrayBuffer());
    return { id: 'v' + i, buffer, skip: codecGap(buffer.length, seconds * SR), lead, gain: 0 };
  }));
  out.made = Math.round(performance.now() - t0);
  out.gap = voices.map((v) => v.buffer.length - seconds * SR + ' (' + v.skip + ' left out)')[0];
  /* 1. In one mix, rendered at once, from the first to the last second. */
  const off = new OfflineAudioContext(1, 185 * SR, SR), all = new VoiceEngine(off);
  all.play(voices.slice(0, 3), 0, 0);
  const mix = (await off.startRendering()).getChannelData(0);
  out.start = spread(mix, 1, [0, 1, 2]); out.end = spread(mix, 181, [0, 1, 2]);
  out.place = [found(mix, PITCHES[0], 1), found(mix, PITCHES[0], 181)].map((v) => v - 10);
  /* 2. Played in real time into a recorder (silent for the room). */
  const ctx = new AudioContext({ sampleRate: SR });
  const code = 'registerProcessor("rec", class extends AudioWorkletProcessor { process(i) { const c = i[0][0]; if (c) this.port.postMessage(c.slice()); return true; } })';
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 4000))]);
  out.state = ctx.state;
  if (ctx.state !== 'running') return out;
  const rec = new AudioWorkletNode(ctx, 'rec', { numberOfOutputs: 1 }), still = ctx.createGain();
  still.gain.value = 0; rec.connect(still); still.connect(ctx.destination);
  let parts = [];
  rec.port.onmessage = (e) => { parts.push(e.data); };
  const engine = new VoiceEngine(ctx, rec);
  const take = async (ms) => { parts = []; await new Promise((r) => setTimeout(r, ms)); const n = parts.reduce((s, p) => s + p.length, 0), x = new Float32Array(n); let at = 0; for (const p of parts) { x.set(p, at); at += p.length; } return x; };
  /* The bursts of all voices in a recording: found by the first voice, the others against it. */
  const apart = (x, which) => { const n = Math.floor(x.length / SR), got = []; let best = 0, at = 0; for (let c = 0; c + 960 < Math.min(x.length, 1.2 * SR); c += 48) { let e = 0; for (let i = 0; i < 960; i += 8) e += x[c + i] * x[c + i]; if (e > best) { best = e; at = c; } } for (let s = at / SR; s < n - 0.4; s += 1) { const v = spread(x, s, which); if (v !== null && s > 0.25) got.push(v); } return got.length === 0 ? null : Math.max(...got); };
  engine.play(voices.slice(0, 3), 0);
  out.playStart = apart(await take(3300), [0, 1, 2]);
  /* The first voice is another singer now, while it plays: the place stays. */
  const before = engine.now, clock0 = ctx.currentTime;
  engine.set([voices[3], voices[1], voices[2]]);
  await new Promise((r) => setTimeout(r, 300));
  out.jump = Math.round(((engine.now - before) - (ctx.currentTime - clock0)) * 1e6) / 1000;
  out.changed = apart(await take(3300), [3, 1, 2]);
  /* The same on a machine too busy to be in time: nothing reaches the sound before the moment chosen has passed. */
  engine.set([voices[0], voices[1], voices[2]]);
  for (const stop = performance.now() + 450; performance.now() < stop;);
  await new Promise((r) => setTimeout(r, 300));
  out.late = apart(await take(3300), [0, 1, 2]);
  engine.set([voices[3], voices[1], voices[2]]);
  await new Promise((r) => setTimeout(r, 300));
  if (long) { await new Promise((r) => setTimeout(r, (180 - engine.now) * 1000)); out.longWay = true; } else { engine.seek([voices[3], voices[1], voices[2]], 180); await new Promise((r) => setTimeout(r, 400)); /* the old place has faded out */ }
  out.playEnd = apart(await take(3300), [3, 1, 2]);
  out.at = Math.round(engine.now);
  engine.close();
  await ctx.close();
  out.ms = Math.round(performance.now() - t0);
  return out;
}

G.__t = {
  async setup() {
    const score = await open.upload(new File([G.__xml], 'song.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }));
    const work = await open.save({ kind: 'work', data: { workType: 'score', title: 'Laruma', files: [{ id: 'f1', label: 'Score', file: score, version: '1' }] } });
    const copy = await studio.store.upload(new File([G.__xml], 'song.musicxml'));
    const singer = (name, extra = {}) => saveVoice(studio.store, { v: 1, name, tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0, ...extra });
    const anna = await singer('Anna Nowa'), michal = await singer('Michał'), kid = await singer('Zosia', { child: true });
    const rows = [['Sopran', 'P1', anna, 0, 440], ['Sopran', 'P1', michal, -12, 220], ['Alt', 'P2', kid, 0, 330], ['Tenor', 'P3', michal, 0, 262], ['Bas', 'P4', michal, 0, 131]];
    const made = await createSession(studio.store, { title: 'Laruma', mode: 'score', score: { from: 'library', file: copy, fileName: 'song.musicxml', sha256: 'x', library: { libraryId: 'lib-open', entryId: work.id, fileId: 'f1', version: '1' } },
      tracks: rows.map(([name, partId, voice, transpose]) => ({ name, role: 'lead', part: { partId, voice: '1' }, voice, ...(transpose === 0 ? {} : { transpose }) })) });
    session = made.id; tracks = made.tracks;
    const device = { inputId: 'i', inputLabel: 'I', outputId: 'o', outputLabel: 'O', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 0, spreadMs: 0, driftPpm: 0, measuredAt: '2026-12-27T10:00:00Z' };
    for (const [i, id] of tracks.entries()) {
      const hz = rows[i][4], x = Float32Array.from({ length: 16 * SR }, (_, k) => 0.1 * Math.sin((2 * Math.PI * hz * k) / SR));
      const t = await saveTake(studio.store, { session, track: id, channels: [x], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device });
      await updateTrack(studio.store, id, { active: t.id });
      await this.finish(id);
    }
    return { tracks, anna, michal, kid };
  },
  finish(id) { return finishVoice(studio.store, id, { songEnd: 16, render: async (k) => { const d = studioIndex(studio.store).takes.get(k).doc, a = await loadTakeAudio(studio.store, d); return { audio: a.channels[0], sr: a.sr, at: d.at }; } }); },
  dialog(first) { G.__loadedStores = [open, choir]; const index = studioIndex(studio.store); show(h(PublishDialog, { key: Math.random(), me, studio, session: index.sessions.get(session), tracks: index.tracksOf.get(session), ...(first === undefined ? {} : { first }), onClose: () => show(null) })); return true; },
  visit(id, query) { G.__loadedStores = []; G.__page = visitor(); G.__loaded = []; location.hash = '#/piesn/lib-open/' + id + (query ? '?' + query : ''); show(h(SongPage, { key: Math.random(), address: { slug: 'lib-open', tail: [id] } })); return true; },
  member(id) { G.__loadedStores = [open, choir]; show(h(RecordingVoices, { recording: open.own(id), store: open })); return true; },
  entries() { return [open, choir].map((s) => s.all().filter((e) => e.kind !== 'work' || e.data.workType === 'recording').map((e) => ({ id: e.id, kind: e.kind, of: e.data.of, score: e.data.score, file: e.data.scoreFile, lines: (e.kind === 'work' ? e.data.tracks : e.data.items.tracks).map((i) => ({ id: i.id, label: i.label, voice: i.voice, singer: i.singer, file: i.file.file })) }))); },
  files() { return [open.files.size, choir.files.size]; },
  hint(words) { const s = JSON.stringify(visitor().all()); return words.filter((w) => s.includes(w)); },
  offset,
  click(sel, n = 0) { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  has(sel) { return document.querySelector(sel) !== null; },
  rect(sel) { const e = document.querySelector(sel); if (e === null) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  wide() { return document.documentElement.scrollWidth - document.documentElement.clientWidth; },
  seconds() { const [m, s] = (document.querySelector('[data-vp-time]')?.textContent ?? '0:0').split(':').map(Number); return m * 60 + s; },
  sounding() { return [...document.querySelectorAll('[data-vp-row]')].filter((r) => Number(r.querySelector('[data-vp-level]').dataset.level) > 0).map((r) => r.dataset.vpRow); },
  on() { return [...document.querySelectorAll('[data-vp-row]')].map((r) => [...r.querySelectorAll('[data-vp-line][aria-pressed="true"]')].map((b) => b.textContent.trim()).join('+') || 'off'); }
};
G.__ready = true;
if (new URLSearchParams(location.search).get('mode') === 'offset') offset(new URLSearchParams(location.search).get('long') === '1').catch((e) => ({ error: String(e?.stack ?? e) })).then((r) => real('/result', { method: 'POST', body: JSON.stringify(r) }));
`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
/** Serves the page and takes the measurement of a browser nobody drives. */
function serve(dir) {
  let told = () => undefined;
  const server = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/result') { let s = ''; for await (const c of req) s += c; res.end('ok'); told(JSON.parse(s)); return; }
    const file = join(dir, path === '/' ? 'index.html' : decodeURIComponent(path.slice(1)));
    try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/`, result: (ms) => new Promise((done) => { told = done; setTimeout(() => done({ error: 'no answer in time' }), ms); }) })));
}

const FIREFOX = [process.env.FIREFOX_EXE, 'C:/Program Files/Mozilla Firefox/firefox.exe', '/usr/bin/firefox', '/Applications/Firefox.app/Contents/MacOS/firefox'].find((p) => p && existsSync(p));

/** Firefox without a window, with a profile of its own; the page measures by itself and sends the result. */
async function inFirefox(served, query, ms) {
  const profile = await mkdtemp(join(tmpdir(), 'cantorium-firefox-'));
  await writeFile(join(profile, 'user.js'), ['media.autoplay.default", 0', 'media.autoplay.blocking_policy", 0', 'browser.shell.checkDefaultBrowser", false', 'datareporting.policy.dataSubmissionEnabled", false', 'toolkit.telemetry.reportingpolicy.firstRun", false', 'browser.aboutwelcome.enabled", false', 'app.update.enabled", false'].map((p) => `user_pref("${p});`).join('\n'));
  const waits = served.result(ms), proc = spawn(FIREFOX, ['--headless', '--no-remote', '-profile', profile, `${served.url}${query}`], { stdio: 'ignore' });
  try { return await waits; } finally {
    if (process.platform === 'win32' && proc.pid !== undefined) spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); else proc.kill();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
  }
}

function offsetRows(r, name, o) {
  if (o.error !== undefined) { r(`${name}: voices together`, 'broken', '', String(o.error).slice(0, 300), false); return; }
  const ok = (v) => v !== null && v !== undefined && Math.abs(v) <= LIMIT_MS;
  r(`${name}: three voices of 3:10 min in one mix, apart at 0:01 and at 3:01`, `${o.start} and ${o.end}`, 'ms', `≤ ${LIMIT_MS} ms; from their written place ${o.place.map((v) => v.toFixed(2)).join(' and ')} ms; decoded length +${o.gap}`, ok(o.start) && ok(o.end) && o.place.every((v) => Math.abs(v) <= LIMIT_MS));
  if (o.state !== 'running') { r(`${name}: played in real time`, `the sound output stays ${o.state}`, '', 'needs a sound output', null); return; }
  r(`${name}: played, apart at the beginning, after a change while playing, and ${o.longWay ? 'after three minutes without a break' : 'from 3:00 on'}`, `${o.playStart}, ${o.changed}, ${o.playEnd}`, 'ms', `≤ ${LIMIT_MS} ms each; the place moved by ${o.jump} ms at the change`, ok(o.playStart) && ok(o.changed) && ok(o.playEnd) && Math.abs(o.jump) <= 1);
  r(`${name}: another voice chosen while the machine is too busy to start it in time`, o.late, 'ms', `≤ ${LIMIT_MS} ms apart all the same`, ok(o.late));
}

export async function run(kit) {
  const rows = [], r = (name, value, unit, limit, ok) => rows.push(kit.row('browser', `ui-voices ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1' || findBrowser() === null) { r('voices for others', 'skipped', '', 'needs Edge or Chrome', null); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-voices'), only = process.env.VOICES_ONLY ?? '', long = process.env.VOICES_LONG === '1';
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-voices-')), at = (p) => join(kit.APP, p).split('\\').join('/');
  /* The collections come from the page's own stores; everything else is the app's code. */
  await writeFile(join(dir, 'stubLibrary.ts'), `export * from '${at('library/library.ts')}';\nconst G = globalThis as any;\nexport const loadLibraries = async () => ({ libraries: G.__rows });\nexport const openLibraries = async () => G.__rows;\nexport const openedLibraryRow = (id: string) => G.__rows.find((r: any) => r.libraryId === id);\nexport const openedLibraryNames = () => new Map(G.__rows.map((r: any) => [r.libraryId, r.name]));\n`);
  await writeFile(join(dir, 'stubStore.ts'), `export * from '${at('library/libraryStore.ts')}';\nconst G = globalThis as any;\nexport const storeOf = (_: unknown, row: any) => G.__stores.get(row.libraryId);\nexport const loadedStores = () => G.__loadedStores ?? [];\n`);
  await writeFile(join(dir, 'stubOpen.ts'), `export * from '${at('library/libraryOpen.ts')}';\nconst G = globalThis as any;\nexport const pageLibrary = async () => G.__page;\nexport const findOnPage = async (_: string, id: string) => { const entry = G.__page.own(id); return entry === undefined ? null : { store: G.__page, entry }; };\nexport const usePageLibrary = () => ({ store: G.__page, revision: 1, state: 'ready' });\n`);
  const ours = (a) => /(voices|exports|session)[\\/](VoicePlayer|RecordingVoices|SongPage|voiceAudio|songScore|PublishDialog|songPlaces)\.tsx?$|library[\\/]CircleUi\.tsx$|liturgy[\\/](songs[\\/]SongMusic\.tsx|rooms\.ts)$/.test(a.importer);
  const plugins = [{ name: 'stores', setup(b) { for (const [filter, file] of [[/\/library$/, 'stubLibrary.ts'], [/\/libraryStore$/, 'stubStore.ts'], [/\/libraryOpen$/, 'stubOpen.ts']]) b.onResolve({ filter }, (a) => (ours(a) ? { path: join(dir, file) } : undefined)); } }];
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP), { plugins });
    await writeFile(join(dir, 'index.html'), (await readFile(join(dir, 'index.html'), 'utf8')).replace('<script', () => `<script>window.__xml = ${JSON.stringify(XML)}</script><script`));
    const served = await serve(dir);
    server = served.server;

    if (only === '' || only === 'firefox') {
      if (FIREFOX === undefined) r('Firefox: voices together', 'skipped', '', 'needs Firefox', null);
      else offsetRows(r, 'Firefox', await inFirefox(served, `?lang=en&mode=offset${long ? '&long=1' : ''}`, long ? 300000 : 80000));
    }
    if (only === 'firefox') return rows;
    browser = await launch({ page: join(dir, 'index.html'), width: 1100, height: 1000 });
    const b = browser, tap = async (sel) => { const p = await b.eval(`__t.rect(${JSON.stringify(sel)})`); if (!p) return false; await b.click(p.x, p.y); return true; };
    await b.send('Page.navigate', { url: `${served.url}?lang=en` });
    await b.until('window.__ready === true', 30000);
    if (only === '' || only === 'edge') {
      await b.click(5, 5);
      offsetRows(r, 'Edge', await b.eval(`__t.offset(${long}).catch((e) => ({ error: String(e?.stack ?? e) }))`) ?? { error: 'no result' });
    }
    if (only === 'edge') return rows;

    /* -- the dialog ------------------------------------------------------------------------------------------------------------- */
    const ids = await b.eval('__t.setup()');
    await b.eval('__t.dialog()');
    await b.until(`document.querySelectorAll('[data-ct-consent]').length === 3`, 15000);
    const waits = await b.eval(`document.querySelector('[data-ct-publish-go]').disabled`);
    await b.shot(join(shots, 'dialog.png'));
    /* Michał says no first: his three voices go off the list, and nobody else's. */
    await b.eval(`__t.click('[data-ct-consent="${ids.michal}"] [data-ct-consent-no]')`);
    await b.until(`document.querySelectorAll('[data-ct-out-no]').length === 3`, 5000);
    const barred = await b.eval(`document.querySelectorAll('[data-ct-out-pick]:disabled').length`);
    await b.eval(`__t.click('[data-ct-consent="${ids.anna}"] .wk-seg-opt', 1)`);
    await b.eval(`__t.click('[data-ct-consent="${ids.anna}"] [data-ct-consent-yes]')`);
    await b.eval(`__t.click('[data-ct-consent="${ids.kid}"] [data-ct-consent-yes]')`);
    await b.until(`!document.querySelector('[data-ct-publish-go]').disabled`, 5000);
    r('dialog: every singer is asked once; a no keeps the voice inside', `${waits ? 'waits' : 'open'}; ${barred} barred`, '', 'waits; 3 barred (Michał), the others may go', waits && barred === 3);
    /* He changes the answer. */
    await b.eval(`document.querySelector('[data-ct-singers]').open = true`);
    await b.eval(`__t.click('[data-ct-consent="${ids.michal}"] .wk-seg-opt', 0)`);
    await b.eval(`__t.click('[data-ct-consent="${ids.michal}"] [data-ct-consent-yes]')`);
    await b.until(`document.querySelectorAll('[data-ct-out-pick]:checked').length === 5`, 5000);
    await b.size(360, 780, true);
    const wide1 = await b.eval('__t.wide()');
    await b.shot(join(shots, 'dialog-360.png'));
    await b.size(1100, 1000);
    await b.eval(`__t.click('[data-ct-publish-go]')`);
    const went = await b.until(`__t.has('[data-ct-published]')`, 60000), first = (await b.eval('__t.entries()'))[0], files1 = await b.eval('__t.files()');
    r('publish: one recording, five lines, the sheet music named; 360 px', `${first?.[0]?.lines.map((l) => l.label).join(', ')}; ${wide1} px`, '', 'Sopran · Anna, Sopran · Michał, Alt, Tenor · Michał, Bas · Michał; 0', went && first.length === 1 && first[0].lines.map((l) => l.label).join(', ') === 'Sopran · Anna, Sopran · Michał, Alt, Tenor · Michał, Bas · Michał' && first[0].file === 'f1' && wide1 <= 0);
    /* Again: the question names the version, exactly that line is new, the old files are gone. */
    await b.eval(`__t.finish('${ids.tracks[0]}')`);
    await b.eval(`__t.dialog('${ids.tracks[0]}')`);
    await b.until(`!(document.querySelector('[data-ct-publish-go]')?.disabled ?? true)`, 10000);
    await b.eval(`__t.click('[data-ct-publish-go]')`);
    const asks = await b.until(`__t.has('[data-ask-yes]')`, 10000), question = await b.eval(`__t.text('.ui-ask') ?? ''`);
    await b.shot(join(shots, 'replace.png'));
    await b.eval(`__t.click('[data-ask-yes]')`);
    await b.until(`__t.has('[data-ct-published]')`, 60000);
    const second = (await b.eval('__t.entries()'))[0], files2 = await b.eval('__t.files()'), fresh = second[0].lines.filter((l, i) => l.file !== first[0].lines[i].file).map((l) => l.label);
    r('published again: a question, then exactly that line is replaced', `${asks ? 'asked' : 'not asked'}; new: ${fresh.join(', ')}; ${second.length} recording; files ${files1[0]} → ${files2[0]}`, '', 'asked; Sopran · Anna; 1; the same number', asks && question.length > 10 && fresh.join() === 'Sopran · Anna' && second.length === 1 && files1[0] === files2[0]);

    /* -- the page of the song, without an account ------------------------------------------------------------------------------- */
    const id = second[0].id;
    await b.eval(`__t.visit('${id}')`);
    const page = await b.until(`document.querySelectorAll('[data-vp-row]').length === 4`, 10000), before = await b.eval('__loaded.length'), on0 = await b.eval('__t.on()');
    await tap('[data-vp-play]');
    await b.until(`__t.sounding().length === 4`, 20000);
    const all = await b.eval('__t.sounding()'), loaded = await b.eval('__loaded.filter((n) => n.startsWith("voice"))');
    await b.until(`__t.seconds() >= 3`, 8000);
    const said = await b.eval(`[...document.querySelectorAll('[data-vp-word]')].map((e) => e.textContent.trim()).join(' ')`);
    await b.shot(join(shots, 'player.png'));
    r('a visitor hears four voices together; only what is chosen is loaded, as the small copy', `${all.join(', ')}; ${before} files before the press, then ${loaded.length} (${[...new Set(loaded)].join()})`, '', 'four rows; 4 × mp3', page && all.length === 4 && loaded.length === 4 && loaded.every((n) => n.endsWith('.mp3')) && on0.join() === 'Anna,Singer 1,Michał,Michał');
    r('the words move along', said, '', 'invented words of the score', /Laruma/.test(said));
    const s0 = await b.eval('__t.seconds()'), w0 = Date.now();
    await b.eval(`document.querySelectorAll('[data-vp-row]')[0].querySelectorAll('[data-vp-line]')[1].click()`);
    await b.until(`__loaded.filter((n) => n.startsWith('voice')).length === 5 && __t.sounding().length === 4`, 8000);
    await b.sleep(1500);
    const moved = await b.eval('__t.seconds()') - s0, real = (Date.now() - w0) / 1000, now = await b.eval('__t.on()'), playing = await b.eval(`document.querySelector('[data-vp]').dataset.phase`);
    r('the soprano changed while it plays: the place stays', `${now[0]}; ${playing}; ${moved} s later after ${real.toFixed(1)} s`, '', 'Michał, an octave lower; playing on', now[0] === 'Michał, an octave lower' && playing === 'playing' && Math.abs(moved - real) <= 1.2);
    await b.eval(`__t.click('.vp-modes .wk-seg-opt', 1)`);
    await b.eval(`(() => { const s = document.querySelector('[data-vp-mine]'); s.value = 'alt'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const without = await b.until(`__t.sounding().join() === 'sopran,tenor,bas'`, 5000);
    await b.eval(`__t.click('.vp-modes .wk-seg-opt', 2)`);
    const alone = await b.until(`__t.sounding().join() === 'alt'`, 5000);
    r('without my voice, only my voice', `${without}, ${alone}`, '', 'soprano, tenor, bass; then the alto alone', without && alone);
    await b.eval(`navigator.clipboard.writeText = async (x) => { window.__copied = x; }`);
    await b.eval(`__t.click('[data-vp-link]')`);
    const link = await b.eval('window.__copied');
    await b.size(360, 780, true);
    await b.sleep(300);
    const wide = await b.eval('__t.wide()');
    await b.shot(join(shots, 'player-360.png'));
    await b.eval(`__t.visit('${id}', ${JSON.stringify(String(link).split('?').pop())})`);
    await b.until(`document.querySelectorAll('[data-vp-row]').length === 4`, 10000);
    const back = await b.eval(`[__t.on()[0], document.querySelector('[data-vp-mine]')?.value, __t.seconds()]`);
    r('a link carries the choice; 360 px', `${back.join(', ')}; ${wide} px`, '', 'Michał, an octave lower, alt, the place; 0 px', back[0] === 'Michał, an octave lower' && back[1] === 'alt' && back[2] >= 3 && wide <= 0);
    await b.size(1100, 1000);

    /* -- a voice that stays among us -------------------------------------------------------------------------------------------- */
    await b.eval(`__t.dialog('${ids.tracks[3]}')`);
    await b.until(`__t.has('[data-ct-publish-library]')`, 10000);
    await b.eval(`(() => { const s = document.querySelector('[data-ct-publish-library]'); s.value = 'lib-choir'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await b.until(`document.querySelector('[data-ct-out="${ids.tracks[3]}"]')?.textContent.includes('moves from')`, 8000);
    const says = await b.eval(`__t.text('[data-ct-out="${ids.tracks[3]}"] .ct-out-note')`);
    await b.shot(join(shots, 'move.png'));
    await b.until(`!document.querySelector('[data-ct-publish-go]').disabled`, 5000);
    await b.eval(`__t.click('[data-ct-publish-go]')`);
    await b.until(`__t.has('[data-ct-published]')`, 60000);
    const [pub, own] = await b.eval('__t.entries()'), hint = await b.eval(`__t.hint(['Tenor', 'lib-choir', ${JSON.stringify(second[0].lines[3].id)}])`);
    r('a voice moved into my circle: it stands there, and the visitor’s copy holds no trace', `${says}; public ${pub[0].lines.length}, mine ${own[0]?.kind} with ${own[0]?.lines.length}; traces: ${hint.length}`, '', 'moves from … to …; 4; an addition with 1; 0', pub[0].lines.length === 4 && own.length === 1 && own[0].kind === 'addition' && own[0].of === id && hint.length === 0);
    await b.eval(`__t.member('${id}')`);
    await b.until(`document.querySelectorAll('[data-vp-row]').length === 4`, 10000);
    const mark = await b.eval(`__t.text('[data-circle-mark]')`);
    await b.shot(join(shots, 'member.png'));
    r('whoever reads both sees one song, the private voice marked', mark, '', '◐ Choir, on the tenor', mark?.includes('Choir') && await b.eval(`document.querySelectorAll('[data-vp-row]')[2].querySelector('[data-circle-mark]') !== null`));

    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 400), probs.length === 0);
  } catch (e) {
    r('voices for others', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
