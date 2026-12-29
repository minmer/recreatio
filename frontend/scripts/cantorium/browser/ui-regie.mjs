/**
 * 2026-12-26 — THE CONTROL ROOM IN THE BROWSER (area `browser`; documentation/CANTORIUM.md "Control room"): the whole way of the order in
 * headless Edge, on the real session screen over a studio in memory. Three synthetic takes of a soprano of six phrases (one wrong
 * note in the first, everything late in the second, one phrase off the pitch in all three) → the voice put together → the listening
 * pass in real time with two presses → their cards → the questions → a few words sung again into a simulated microphone, hands-free,
 * discarded, taken back and kept (2026-12-27) → finished; Undo over the cards; the listening pass with a finger at 390 × 844; German and Polish words. Screenshots in
 * `CANTORIUM_SHOTS` (default a temp folder). The singer of the microphone starts with the headphones (`HeadphonePlayer.play`), as a
 * person would. NO_BROWSER=1 skips it.
 */
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage, press, serve } from './ui-edit.mjs';

const AREA = 'browser';
const SR = 48000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** The phrase that is off in every take, and the phrases marked while listening. */
const WEAK = 4, MARKED = [0, 2];

export const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement, useEffect, useState } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import '${app}cantorium/ui/cantorium.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { addTrack, createSession, saveVoice, updateTrack } from '${app}cantorium/store/sessions';
import { attachScore } from '${app}cantorium/store/score';
import { saveTake } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { reviewOf } from '${app}cantorium/store/review';
import { synthVoice } from '${app}cantorium/bench/synthVoice';
import { HeadphonePlayer } from '${app}cantorium/engine/player';
import { SessionScreen } from '${app}cantorium/ui/session/SessionScreen';
import { MODE_WORDS } from '${app}cantorium/ui/paths';
import { UiHosts } from '${app}ui/dialogs';
import { ControlRoom } from '${app}cantorium/ui/regie/room';
import { undecidedNow } from '${app}cantorium/ui/record/undecided';
import { analyseTake, analysisQueue, audioHere, takeAudio } from '${app}cantorium/analysis/client';
import { EditPlayer } from '${app}cantorium/ui/edit/player';

class FileStore extends MemoryStore {
  files = new Map();
  sent = 0; measured = 0;
  async upload(file) {
    if (w.__offline === true) throw new Error('offline');
    if (file.type.startsWith('audio/')) this.sent += 1; else this.measured += 1;
    const id = crypto.randomUUID();
    this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
    return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId };
  }
  /** __slow(ref): how long a file is on its way (ms; -1: it does not come). Used by ui-wait.mjs. */
  async fileBlob(ref) { const ms = w.__slow?.(ref) ?? 0; if (ms < 0) throw new Error('offline'); if (ms > 0) await new Promise((r) => setTimeout(r, ms)); return this.files.get(ref.file) ?? null; }
  async removeFiles(files) { for (const f of files) this.files.delete(f.file); }
}

const late = Number(new URLSearchParams(location.search).get('later') ?? 0);
if (late > 0) { const real = Date.now.bind(Date); Date.now = () => real() + late * 60000; }
/* The same ids after a reload: what lies on this device then finds its session again. */
if (new URLSearchParams(location.search).has('same')) {
  let n = 0;
  const D = window.Date, values = crypto.getRandomValues.bind(crypto);
  class Fixed extends D { constructor(...a) { super(...(a.length > 0 ? a : [1.7e12 + (n += 1)])); } }
  window.__same = (on) => { window.Date = on ? Fixed : D; crypto.getRandomValues = on ? (x) => { x.fill(0); return x; } : values; };
  window.__same(true);
}
const w = window, SR = ${SR}, WEAK = ${WEAK};
const PH = 6, BAR = 2, MIDI = [67, 69, 71, 72, 71];
/* A hyphen: the word goes on. */
const WORDS = [['Wi-', 'taj', 'po-', 'kar-', 'mie'], ['w któ-', 'rym', 'nie-', 'po-', 'ję'], ['nie-', 'ba', 'i', 'zie-', 'mi'], ['Twór-', 'ca', 'jest', 'u-', 'kryt'], ['Wi-', 'taj', 'na-', 'po-', 'ju'], ['zu-', 'peł-', 'nie', 'świę-', 'ty']];
const syllable = (p, k) => { const goes = WORDS[p][k].endsWith('-'), came = k > 0 && WORDS[p][k - 1].endsWith('-'); return '<syllabic>' + (came ? (goes ? 'middle' : 'end') : goes ? 'begin' : 'single') + '</syllabic><text>' + WORDS[p][k].replace('-', '') + '</text>'; };
const STEP = { 67: 'G', 69: 'A', 71: 'B', 72: 'C' };
const pitchXml = (m, down) => { const o = Math.floor(m / 12) - 1 - down; return '<pitch><step>' + STEP[m] + '</step><octave>' + o + '</octave></pitch>'; };
function xml() {
  const part = (id, down, lyrics) => {
    let s = '<part id="' + id + '">';
    for (let p = 0; p < PH; p += 1) for (let b = 0; b < 2; b += 1) {
      s += '<measure number="' + (p * 2 + b + 1) + '">';
      if (p === 0 && b === 0) s += '<attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>';
      const ks = b === 0 ? [0, 1, 2, 3] : [4];
      for (const k of ks) s += '<note>' + pitchXml(MIDI[k], down) + '<duration>' + (b === 0 ? 1 : 2) + '</duration><type>' + (b === 0 ? 'quarter' : 'half') + '</type>' + (lyrics ? '<lyric number="1">' + syllable(p, k) + '</lyric>' : '') + '</note>';
      if (b === 1) s += '<note><rest/><duration>2</duration><type>half</type></note>';
      s += '</measure>';
    }
    return s + '</part>';
  };
  return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Witaj, pokarmie</work-title></work><part-list><score-part id="P1"><part-name>Sopran</part-name></score-part><score-part id="P2"><part-name>Bas</part-name></score-part></part-list>' + part('P1', 0, true) + part('P2', 1, false) + '</score-partwise>';
}
/** The voice of the whole piece; \`fault(phrase, note)\` → { detune, late } or nothing. */
const sing = (seed, fault = () => null, by = 0) => {
  const notes = [];
  for (let p = 0; p < PH; p += 1) for (let k = 0; k < 5; k += 1) {
    const t = p * 2 * BAR + k * 0.5, f = fault(p, k) ?? {}, late = f.late ?? 0;
    notes.push({ midi: MIDI[k] + by, start: Math.max(0.02, t + late), end: t + (k === 4 ? 0.92 : 0.44) + late, vowel: ['a', 'o', 'e', 'i', 'u'][k], consonant: k % 2 === 0 ? 'm' : 't', consonantMs: 45, detune: f.detune ?? 0 });
  }
  const x = synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 25 }, driftRange: 4, seed, tail: 0.5, noiseDb: -62, levelDb: -12 }).audio;
  const y = new Float32Array(PH * 2 * BAR * SR); y.set(x.subarray(0, y.length)); return y;
};

/* The microphone: silence until the headphones play, then the singer sings along from the same place (well). */
const mic = { ctx: null, dest: null, voice: null, src: null, sang: 0 };
navigator.mediaDevices.getUserMedia = async () => {
  if (mic.ctx === null) {
    mic.ctx = new AudioContext({ sampleRate: SR });
    mic.dest = mic.ctx.createMediaStreamDestination();
    const hum = mic.ctx.createBufferSource(), b = mic.ctx.createBuffer(1, SR, SR), d = b.getChannelData(0);
    for (let i = 0; i < SR; i += 1) d[i] = (Math.random() - 0.5) * 0.0012;
    hum.buffer = b; hum.loop = true; hum.connect(mic.dest); hum.start();
  }
  await mic.ctx.resume();
  return mic.dest.stream;
};
const play = HeadphonePlayer.prototype.play, stopP = HeadphonePlayer.prototype.stop;
HeadphonePlayer.prototype.play = function (from, when, to) {
  if (mic.ctx !== null && mic.voice !== null) {
    try { mic.src?.stop(); } catch { /* not started */ }
    const src = mic.ctx.createBufferSource(), b = mic.ctx.createBuffer(1, mic.voice.length, SR);
    b.copyToChannel(mic.voice, 0); src.buffer = b; src.connect(mic.dest);
    const at = mic.ctx.currentTime + (when - this.ctx.currentTime) + 0.02;
    src.start(at + Math.max(0, -from), Math.max(0, from)); mic.src = src; mic.sang += 1;
  }
  return play.call(this, from, when, to);
};
HeadphonePlayer.prototype.stop = function (...a) { try { mic.src?.stop(); } catch { /* ended */ } return stopP.apply(this, a); };

const rooms = [], seen = ControlRoom.prototype.view;
ControlRoom.prototype.view = function () { if (rooms.at(-1) !== this) rooms.push(this); return seen.call(this); };
/* The room on screen, read for the reasons of a judgement. */
const judged = ControlRoom.prototype.judged;
let room = null;
ControlRoom.prototype.judged = function (take) { room = this; return judged.call(this, take); };

const root = createRoot(document.getElementById('root'));
const me = { ring: {}, roles: [], person: {}, names: new Map() };
let studio = null, sid = '', ids = null;
function Shell() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const on = () => setHash(location.hash); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const rest = hash.split('?')[0].split('/').slice(4).map(decodeURIComponent);
  return createElement('div', { className: 'wk-root', id: 'frame' }, createElement(SessionScreen, { me, studio, sessionId: sid, modeWord: rest[1], trail: rest.slice(2), canWrite: true }), createElement(UiHosts));
}
const doc = () => reviewOf(studio.store, ids.track);
const track = () => studioIndex(studio.store).tracks.get(ids.track).doc;
w.__t = {
  async setup() {
    const store = new FileStore('studio-rg', 'area-rg');
    const made = await createSession(store, { title: 'Witaj, pokarmie', mode: 'free', tracks: [{ name: 'Sopran', role: 'lead', part: { partId: 'P1', voice: '1' } }, { name: 'Bas', role: 'bass', part: { partId: 'P2', voice: '1' } }] });
    sid = made.id;
    await attachScore(store, sid, new File([xml()], 'witaj.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }), { from: 'import' });
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const weak = (d) => (p, k) => (p === WEAK ? { detune: d - k * 8 } : null);
    const tk = async (x) => (await saveTake(store, { session: sid, track: made.tracks[0], channels: [x], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device })).id;
    const mix = (a, b) => (p, k) => a(p, k) ?? b(p, k);
    const t1 = await tk(sing(1, mix(weak(-62), (p, k) => (p === 0 && k === 2 ? { detune: 55 } : p === 2 && k === 1 ? { detune: -20 } : null))));
    const t2 = await tk(sing(2, mix(weak(-70), (p, k) => (p === 1 || p === 5 ? { late: 0.11 } : p === 2 ? { late: 0.035 } : p === 0 && k === 2 ? { detune: 45 } : null))));
    const t3 = await tk(sing(3, mix(weak(-58), (p, k) => (p === 3 ? { late: 0.09, detune: 24 } : p === 0 && k === 2 ? { detune: 48 } : null))));
    await updateTrack(store, made.tracks[0], { active: t1 });
    ids = { track: made.tracks[0], t1, t2, t3 };
    /* A second row of the soprano, sung an octave lower: the same three takes (rows=wrong: the row says "as written"). */
    const rows = new URLSearchParams(location.search).get('rows');
    if (rows !== null) {
      const who = async (name) => saveVoice(store, { v: 1, name, tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0 });
      await updateTrack(store, made.tracks[0], { voice: await who('Anna') });
      const low = await addTrack(store, sid, { name: 'Sopran', role: 'lead', part: { partId: 'P1', voice: '1' }, voice: await who('Michał'), ...(rows === 'wrong' ? {} : { transpose: -12 }) }, 1);
      const faults = [mix(weak(-62), (p, k) => (p === 0 && k === 2 ? { detune: 55 } : p === 2 && k === 1 ? { detune: -20 } : null)), mix(weak(-70), (p, k) => (p === 1 || p === 5 ? { late: 0.11 } : p === 2 ? { late: 0.035 } : p === 0 && k === 2 ? { detune: 45 } : null)), mix(weak(-58), (p, k) => (p === 3 ? { late: 0.09, detune: 24 } : p === 0 && k === 2 ? { detune: 48 } : null))];
      for (const [i, f] of faults.entries()) await saveTake(store, { session: sid, track: low, channels: [sing(i + 1, f, -12)], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device });
      ids.low = low;
    }
    mic.voice = sing(9);
    studio = { library: { libraryId: 'studio-rg', areaId: 'area-rg', epoch: 1, nameSealed: '', createdAt: '2026-12-26T00:00:00Z', updatedAt: '2026-12-26T00:00:00Z', entries: 0, published: 0, writes: true, kind: 'studio', name: 'Studio' }, store };
    location.hash = '#/workspace/cantorium/studio-rg/' + sid;
    w.__same?.(false); w.__offline = w.__offlineNext === true;
    root.render(createElement(Shell));
    return ids;
  },
  /** For ui-wait.mjs: a sung bass, as many short takes as this page keeps decoded, marks made by hand, and when a sound began. */
  async bass() {
    const i = studioIndex(studio.store), id = i.tracksOf.get(sid)[1].id, about = { session: sid, track: id, sr: SR, latencyMs: 9.8, driftPpm: 0, device: i.takes.get(ids.t1).doc.device };
    ids.bass = (await saveTake(studio.store, { ...about, channels: [sing(5, () => null, -12)], at: 0 })).id; ids.short = [];
    for (let k = 0; k < 12; k += 1) { const x = new Float32Array(SR >> 2); x.fill(0.001 * (k + 1)); ids.short.push((await saveTake(studio.store, { ...about, channels: [x], at: 40 + k })).id); }
    await updateTrack(studio.store, id, { active: ids.bass });
    return true;
  },
  /** Nothing of the voices is decoded in this page any more, as after opening it afresh. */
  async forget() { for (const k of ids.short) await takeAudio(studio.store, k); return true; },
  async mark(...at) { for (const x of at) await rooms.at(-1).press(x, 'wrong'); return Object.keys(doc().marks).length; },
  named(file) { const i = studioIndex(studio.store); for (const [id, t] of i.takes) { if (t.doc.file.file === file) return id === ids.bass ? 'bass' : 'take'; if ((t.doc.renders ?? []).some((r) => r.file.file === file)) return 'render'; } return 'other'; },
  /** Which voices this page has decoded. */
  here() { return ['t1', 't2', 't3', 'bass'].filter((k) => audioHere(studio.store, ids[k])).join(' '); },
  /** A whole analysis runs from now on. */
  analyse() { w.__analysis = null; const t = performance.now(); void analyseTake(studio.store, ids.bass).then(() => { w.__analysis = performance.now() - t; }, (e) => { w.__analysis = String(e); }); return true; },
  running() { return analysisQueue().running !== null; },
  sounds: [], track() { return ids.track; }, build() { return rooms.at(-1).build().then(() => true); },
  sent() { return studio.store.sent; }, measured() { return studio.store.measured; },
  waiting() { return undecidedNow().map((g) => ({ takeId: g.takeId, words: g.about.words ?? null, sung: g.about.sung ?? null, at: g.lanes[0]?.at, s: g.lanes[0] === undefined ? 0 : g.lanes[0].channels[0].length / g.take.sr, lanes: g.lanes.map((l) => l.state) })); },
  async recs() { try { let d = await navigator.storage.getDirectory(); for (const n of ['cantorium', 'rec']) d = await d.getDirectoryHandle(n); const out = []; for await (const [n] of d.entries()) out.push(n); return out; } catch { return []; } },
  dark(on) { document.documentElement.dataset.mode = on ? 'dark' : 'light'; return true; },
  review() { return JSON.parse(JSON.stringify(doc())); },
  comp() { return JSON.stringify(track().comp ?? null); },
  /** A row of the session, whole: its document, its takes' information, its phrases as judged. */
  row(id) { const i = studioIndex(studio.store), t = i.tracks.get(id).doc; return { voice: i.voices.get(t.voice)?.doc.name ?? null, transpose: t.transpose ?? 0, takes: t.takes, comp: (t.comp?.segments ?? []).map((s) => s.take), sung: t.takes.map((x) => { const d = i.takes.get(x).doc; return { who: i.voices.get(d.sung?.voice)?.doc.name ?? null, by: d.sung?.transpose ?? null, octave: d.analysis?.octave ?? 0 }; }) }; },
  facts() { const f = rooms.at(-1)?.facts; return f == null ? null : { of: rooms.at(-1).trackId, phrases: f.phrases.map((p) => p.takes.map((t) => Math.round(t.value))), aspects: f.phrases.map((p) => p.takes.map((t) => Object.fromEntries(Object.entries(t.aspects).map(([k, v]) => [k, Math.round(v)])))) }; },
  go(...trail) { location.hash = '#/workspace/cantorium/studio-rg/' + [sid, ...trail].join('/'); return true; },
  /** Everything the room can change, to compare before and after. */
  state() { const i = studioIndex(studio.store), { undo, summary, pace, ...r } = doc(); return JSON.stringify([track().comp ?? null, track().takes.map((t) => i.takes.get(t).doc.edits ?? null), r.marks, r.locks, r.answers, r.retakes, r.skipped ?? null]); },
  takes() { const i = studioIndex(studio.store); return track().takes.map((t) => { const d = i.takes.get(t).doc; return { id: t, at: d.at, s: d.samples / d.sampleRate, latency: d.latencyMs }; }); },
  active() { return track().active ?? null; },
  why(take) { const f = room?.facts; return f === undefined || f === null ? '' : JSON.stringify([f.takes.find((t) => t.id === take)?.match, f.phrases[WEAK].takes.map((t) => [t.take.slice(0, 4), t.value.toFixed(0), t.sung, Object.values(t.aspects).map((a) => Math.round(a)).join('/')])]); },
  screen() { return document.querySelector('[data-ct="regie"]')?.dataset.screen ?? null; },
  now() { const b = document.querySelector('.ct-rg-listen progress'); return b === null ? -1 : b.value; },
  tiles() { return [...document.querySelectorAll('[data-ct="rg-tile"]')].map((e) => e.dataset.state); },
  attr(sel, name) { return document.querySelector(sel)?.getAttribute(name) ?? null; },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  has(sel) { return document.querySelector(sel) !== null; },
  click(sel) { const e = document.querySelector(sel); if (e === null || e.disabled) return false; e.click(); return true; },
  rect(sel) { const e = document.querySelector(sel); if (e === null) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; },
  /** Targets of the room smaller than 48 px on a side, and anything wider than the screen. */
  small() { return [...document.querySelectorAll('.ct-rg button:not(.wk-link-btn):not([role="switch"]), .ct-rg .ui-switch-words')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 47.5 || r.width < 47.5); }).map((e) => (e.dataset.ct ?? e.textContent) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)); },
  wide() { return document.documentElement.scrollWidth - document.documentElement.clientWidth; },
  /** The coin of the blind comparison, for one question. */
  coin(x) { w.__random ??= Math.random; Math.random = x === null ? w.__random : () => x; return true; },
  sang() { return mic.sang; }, words: MODE_WORDS
};
const start = EditPlayer.prototype.start;
EditPlayer.prototype.start = function (...a) { return start.apply(this, a).then((x) => { w.__t.sounds.push(performance.now()); return x; }); };
w.__ready = true;
`;

export async function run(kit) {
  const rows = [], r = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, `ui-regie Edge: ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1') { r('the control room', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  if (findBrowser() === null) { r('a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-regie');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-regie-'));
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP), { record: true });
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1280, height: 900 });
    const b = browser;
    const go = async (query) => { await b.send('Page.navigate', { url: `${served.url}?${query}` }); await b.until('window.__ready === true', 30000); return b.eval('__t.setup()'); };
    const shot = async (name) => { await sleep(350); await b.shot(join(shots, `${name}.png`)); };
    const click = (ct) => b.eval(`__t.click('[data-ct="${ct}"]')`);
    const on = (screen, ms = 8000) => b.until(`__t.screen() === '${screen}'`, ms);
    const step = () => b.eval(`__t.attr('[data-ct="rg-step"]', 'data-step')`);
    const review = () => b.eval('__t.review()');
    const small = [];
    const sizes = async (where) => { for (const s of await b.eval('__t.small()')) small.push(`${where}: ${s}`); };

    /* -- 1. The first screen: the control room, and the voice put together ------------------------------------------------------- */
    await b.size(1280, 900);
    const ids = await go('lang=de');
    const t0 = Date.now();
    const open = await b.until(`__t.has('[data-ct="rg-step"]')`, 60000);
    r('the first screen of a sung session is the control room; next: put together', open ? await step() : 'nothing', '', `build; opened in ${((Date.now() - t0) / 1000).toFixed(1)} s with three takes to analyse`, open && await step() === 'build');
    await shot('home-build-de');
    await click('rg-next');
    await b.until(`__t.attr('[data-ct="rg-step"]', 'data-step') !== 'build'`, 30000);
    await sleep(1500);
    const tiles = await b.eval('__t.tiles()'), home = await step();
    r('the map: six phrases, the one off in every take says "sing again"', tiles.join(' '), '', `phrase ${WEAK + 1} again; next: listen (${home})`, tiles.length === 6 && tiles[WEAK] === 'again' && home === 'listen');
    await sizes('home');
    await shot('home-de');

    /* -- 2. The listening pass, in real time, with two presses ------------------------------------------------------------------- */
    await click('rg-next');
    await on('listen');
    await b.until(`!document.querySelector('[data-ct="rg-play"]').disabled`, 5000);
    await press(b, ' ');
    const started = await b.until('__t.now() > 0.2', 20000);
    /* 0.8 s after the wrong note of phrase 1 and after a note of phrase 3. */
    for (const p of MARKED) {
      await b.until(`__t.now() >= ${p * 4 + (p === 0 ? 1 : 0.5) + 0.8}`, 40000);
      await press(b, 'Enter');
      if (p === 0) await shot('listen-de');
    }
    const still = await b.eval(`__t.attr('.ct-rg-listen-row [data-ct="rg-play"]', 'aria-pressed')`);
    await sizes('listen');
    const ended = await b.until(`__t.has('[data-ct="rg-listened"]')`, 60000);
    const rv = await review(), marks = Object.values(rv.marks).sort((x, y) => x.at - y.at);
    r('listening pass: space plays, Enter marks, playback goes on to the end', `${marks.length} marks`, '', `2, playing after the presses: ${still}, heard to the end ${rv.heard !== undefined}`, started && ended && marks.length === 2 && still === 'true' && rv.heard !== undefined);
    r('each mark names the phrase that was heard', marks.map((x) => x.from.toFixed(1)).join(', '), 's', MARKED.map((p) => (p * 4).toFixed(1)).join(', '), marks.length === 2 && marks.every((x, i) => Math.abs(x.from - MARKED[i] * 4) < 0.3));

    /* -- 3. The cards ------------------------------------------------------------------------------------------------------------- */
    await click('rg-listen-on');
    await on('marks');
    const offered = await b.until(`['looking', null].indexOf(__t.attr('[data-ct="rg-offer"]', 'data-offer')) < 0`, 40000);
    const fault = await b.eval(`__t.text('[data-ct="rg-fault"]')`), offer = await b.eval(`__t.attr('[data-ct="rg-offer"]', 'data-offer')`);
    r('first card: the fault in one sentence and a prepared remedy', offer, '', `ready; “${fault}”`, offered && offer !== 'again' && (fault ?? '').length > 10);
    await sizes('marks');
    await shot('mark-de');
    const before = await b.eval('__t.state()');
    const switched = await click('rg-remedy');
    await sleep(700);
    await press(b, '1');
    await b.until(`Object.values(__t.review().marks).some((m) => m.state === 'fixed')`, 15000);
    const after = await b.eval('__t.state()');
    await b.eval('document.activeElement?.blur?.()');
    await press(b, 'z', { ctrl: true });
    await b.until(`Object.values(__t.review().marks).filter((m) => m.state === 'open').length === 2`, 10000);
    const undone = await b.eval('__t.state()');
    r('taking the remedy, then one Undo: exactly as before', switched && after !== before && undone === before ? 'the same' : 'different', '', undone === before ? 'the same comp, corrections, marks and locks' : `the same; ${[...before].findIndex((c, i) => c !== undone[i])}: ${before.slice(Math.max(0, [...before].findIndex((c, i) => c !== undone[i]) - 60)).slice(0, 160)} → ${undone.slice(Math.max(0, [...before].findIndex((c, i) => c !== undone[i]) - 60)).slice(0, 160)}`, switched && after !== before && undone === before);
    await b.until(`['looking', null].indexOf(__t.attr('[data-ct="rg-offer"]', 'data-offer')) < 0`, 40000);
    await press(b, '1');
    await b.until(`Object.values(__t.review().marks).some((m) => m.state === 'fixed')`, 15000);
    await b.until(`!document.querySelector('[data-ct="rg-leave"]')?.disabled && __t.attr('[data-ct="rg-card"]', 'data-card') !== null`, 5000);
    await sleep(400);
    await click('rg-chip-late');
    await press(b, '4');
    const cleared = await b.until(`__t.has('[data-ct="rg-finished"]')`, 15000);
    r('the second card left as it is; the stack is finished', cleared ? 'finished' : 'not', '', 'finished', cleared);

    /* -- 4. The questions --------------------------------------------------------------------------------------------------------- */
    await click('rg-finished-map');
    await on('home');
    await sleep(600);
    const asks = await step(), locked = Object.values((await review()).locks).map((l) => l.from);
    let asked = 0;
    const heard = [];
    if (asks === 'questions') {
      await click('rg-next');
      await on('questions');
      /* 2026-12-29 — Put off without an answer: another one is asked, until all were put off and the first comes again. */
      const seen = [], here = () => b.eval(`__t.attr('[data-ct="rg-card"]', 'data-card') + ' ' + (__t.text('[data-ct="rg-steps-count"]') ?? '')`);
      for (let i = 0; i < 12; i += 1) {
        const x = await here();
        if (seen.length > 0 && x.split(' ')[0] === seen[0].split(' ')[0]) { seen.push(x); break; }
        seen.push(x);
        if (!(await click('rg-step-next'))) break;
        await sleep(120);
      }
      const names = seen.map((x) => x.split(' ')[0]), none = Object.keys((await review()).answers).length;
      r('questions: "next" puts one off, the others come, then the first again; nothing is answered', seen.map((x) => x.slice(x.indexOf(' ') + 1)).join(' · '), '', `${none} answers`, names.length > 2 && names[0] === names.at(-1) && new Set(names).size === names.length - 1 && none === 0);
      while (asked < 14 && !(await b.eval(`__t.has('[data-ct="rg-finished"]') || __t.has('[data-ct="rg-pause"]')`))) {
        if (!(await b.until(`document.querySelector('[data-ct="rg-one"]')?.disabled === false`, 40000))) break;
        const card = await b.eval(`__t.attr('[data-ct="rg-card"]', 'data-card')`);
        heard.push(card);
        if (asked === 0) { await sizes('questions'); await shot('question-de'); }
        await press(b, ['1', '0', '2'][asked % 3]);
        asked += 1;
        await b.until(`__t.attr('[data-ct="rg-card"]', 'data-card') !== ${JSON.stringify(card)}`, 15000);
      }
      await click('rg-finished-map');
      await on('home');
      await sleep(600);
    }
    const answers = Object.values((await review()).answers);
    r('questions: asked, answered with keys, never about what is locked, under the limit', asked, 'questions', `1…12, none about a decided phrase; next was ${asks}`, asked >= 1 && asked <= 12 && answers.length === asked && answers.every((a) => !locked.some((f) => Math.abs(f - a.from) < 0.3)));

    /* -- 5. Singing again ----------------------------------------------------------------------------------------------------------- */
    const next = await step();
    await shot('home-retakes-de');
    await click('rg-next');
    await on('retakes');
    await b.until(`__t.has('[data-ct="rg-sing"]')`, 8000);
    const say = await b.eval(`__t.text('[data-ct="rg-list"]')`);
    await sizes('retakes');
    await shot('retake-list-de');
    const sentWas = await b.eval('__t.sent()'), compWas = await b.eval('__t.comp()'), activeWas = await b.eval('__t.active()');
    await click('rg-sing');
    const sings = await b.until(`__t.attr('[data-ct="rg-phase"]', 'data-key') === 'sing'`, 30000);
    await sleep(1200);
    await shot('retake-sing-de');
    const result = await b.until(`__t.has('[data-ct="decide"]')`, 90000);
    await b.until(`__t.attr('[data-ct="decide"] [data-ct="rg-play"]', 'aria-pressed') === 'true'`, 20000);
    const verdict = await b.eval(`__t.attr('[data-ct="verdict"]', 'data-verdict')`), got = (await b.eval('__t.waiting()'))[0], sent = await b.eval('__t.sent()');
    r('sung again: one press, the round runs by itself, is judged and plays at once', verdict ?? 'none', '', `list “${(say ?? '').slice(0, 110)}”; next was ${next}`, next === 'retakes' && sings && result && ['clear', 'better'].includes(verdict) && await b.eval(`__t.attr('[data-ct="decide"] [data-ct="rg-play"]', 'aria-pressed')`) === 'true');
    r('only the marked words are recorded, with their margins', got === undefined ? 'none' : `${got.at.toFixed(4)} s, ${got.s.toFixed(3)} s long`, '', `words ${got?.words?.from.toFixed(2)}–${got?.words?.to.toFixed(2)} s of the line ${WEAK * 4}–${WEAK * 4 + 3}`, got !== undefined && got.words !== null && Math.abs(got.at - (got.words.from - 0.35)) < 0.0005 && Math.abs(got.s - (got.words.to - got.words.from + 0.7)) < 0.15 && got.words.from >= WEAK * 4 - 0.01 && got.words.to <= WEAK * 4 + 3.01);
    await sizes('decide');
    await shot('decide-de');
    const same = async () => (await b.eval('__t.comp()')) === compWas && (await b.eval('__t.active()')) === activeWas && (await b.eval('__t.takes()')).length === 3 && (await b.eval('__t.sent()')) === sentWas;
    r('until the answer it is no take, nothing is sent, and what plays is unchanged', `${(await b.eval('__t.takes()')).length} takes, ${sent - sentWas} files sent`, '', '3 takes, 0 sent', await same());
    await press(b, 'Delete');
    const gone = await b.until(`__t.attr('[data-ct="settled"]', 'data-state') === 'discarded'`, 10000);
    await shot('discarded-de');
    const back = await click('take-back'), open2 = await b.until(`__t.has('[data-ct="rg-keep-take"]')`, 10000);
    r('discarded, and taken back', `${gone ? 'discarded' : '—'}, ${back && open2 ? 'taken back' : '—'}`, '', 'still no take, nothing sent', gone && back && open2 && await same());
    await click('rg-keep-take');
    const placed = await b.until(`Object.values(__t.review().retakes).some((x) => x.state === 'done') || __t.has('[data-ct="rg-finished"]')`, 30000);
    await sleep(800);
    const fresh = (await b.eval('__t.takes()')).filter((x) => ![ids.t1, ids.t2, ids.t3].includes(x.id));
    r('kept: it is a take, and it plays in its place', `${fresh.length} new; ${Object.values((await review()).retakes).map((x) => x.state).join(' ')}`, '', 'one new take, the place is done', placed && fresh.length === 1 && (await b.eval('__t.comp()')).includes(fresh[0].id) && (await b.eval('__t.waiting()')).length === 0 && (await b.eval('__t.recs()')).length === 0);
    await b.eval(`__t.click('[data-ct="rg-finished-map"]') || __t.click('[data-ct="rg-map"]')`);
    await on('home');
    await sleep(1200);
    const end = await step(), done = await b.eval('__t.tiles()');
    r('finished: to the mix', end, '', `mix; ${done.join(' ')}; ${await b.eval(`__t.text('[data-ct="rg-minutes"]')`)}`, end === 'mix' && !done.includes('again') && !done.includes('question'));
    await shot('home-done-de');
    await sleep(4500);
    const sum = (await review()).summary;
    r('the state is kept for the assistant', sum?.phrases?.length ?? 0, 'phrases', `6, minutes ${sum?.minutes}`, sum?.phrases?.length === 6);

    /* -- 6. The phone: the listening pass and a card with one thumb ----------------------------------------------------------------- */
    await b.size(390, 844, true);
    await b.eval('__t.dark(true)');
    await sizes('phone home');
    const wide = [await b.eval('__t.wide()')];
    await shot('phone-home-dark');
    await b.eval(`__t.click('[data-ct="rg-way-listen"]')`);
    await on('listen');
    await b.eval(`__t.click('.ct-rg-listen-row [data-ct="rg-play"]')`);
    await b.until('__t.now() > 1.5', 20000);
    const p = await b.eval(`__t.rect('[data-ct="rg-wrong"]')`), was = Object.keys((await review()).marks).length;
    await b.touch('touchStart', [[p.x, p.y]]);
    await b.touch('touchEnd', []);
    await sleep(500);
    const now = Object.keys((await review()).marks).length;
    wide.push(await b.eval('__t.wide()'));
    await sizes('phone listen');
    await shot('phone-listen-dark');
    await b.eval(`__t.click('.ct-rg-listen-row [data-ct="rg-play"]')`);
    await b.until(`__t.has('[data-ct="rg-listened"]')`, 5000);
    await click('rg-listen-on');
    await on('marks');
    await b.until(`['looking', null].indexOf(__t.attr('[data-ct="rg-offer"]', 'data-offer')) < 0`, 40000);
    wide.push(await b.eval('__t.wide()'));
    await sizes('phone marks');
    await shot('phone-mark-dark');
    r('phone: a tap on the big surface marks once, while it plays', now - was, 'mark', `1; the surface ${Math.round(p.w)} × ${Math.round(p.h)} px`, now - was === 1 && p.h > 200);
    r('phone: nothing wider than the screen', Math.max(...wide), 'px', '0', Math.max(...wide) <= 0);
    r('every target at least 48 px', small.length, 'smaller', small.length === 0 ? 'none' : [...new Set(small)].slice(0, 6).join(' | '), small.length === 0);

    /* -- 7. Polish ------------------------------------------------------------------------------------------------------------------ */
    await b.size(1280, 900);
    await go('lang=pl');
    await b.until(`__t.has('[data-ct="rg-step"]')`, 60000);
    const pl = await b.eval(`document.querySelector('[data-ct="regie"]').textContent`), tab = await b.eval(`__t.text('[data-ct="tab-regie"]')`);
    r('Polish words, no key left bare', tab, '', 'Reżyserka', tab === 'Reżyserka' && !/cantoriumRegie/.test(pl));
    await shot('home-pl');

    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 400), probs.length === 0);
    r('screenshots', shots, '', 'information', null);
  } catch (e) {
    r('the control room', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
