/**
 * 2026-12-25 — THE MIXER, ITS EXPORTS, PUBLISHING, THE SESSION FILE AND THE LICENCES PAGE (area `browser`, agent "ui-mix";
 * documentation/CANTORIUM.md "Mix"). Two halves:
 *
 *   Node        the mix engine (`ui/mix/mixEngine.ts`) on four synthetic voices (lead, harmony, bass, vocal percussion, 20 s):
 *               the demo at −14 LUFS / −1 dBTP — measured again on the WAV and FLAC files it becomes —, the master (no limiter,
 *               its true peak brought to the ceiling by gain only), a fader change that does not run the chains again, the comp
 *               crossfade without a step, the VP moved onto the grid, the denoise preview's measure, the CSV and the MIDI;
 *   Edge        a page with the real Miks mode (`ui/mix/MixMode.tsx`) over a studio in memory (the takes analysed by the real
 *               analysis worker, one corrected by the real render worker), the mix worker bundled apart as Vite would: the first
 *               mix, playing (a real tap), a change heard while playing, the meters, demo/master, every export (files caught
 *               before the disk and measured in the page), the printable report, the session ZIP out and in again through the
 *               import window, publishing into a second in-memory Library, the phone layout, the licences page; screenshots at
 *               1440×900 and 390×844 in light and dark (`CANTORIUM_SHOTS`, default a temp folder).
 *
 * `run(kit)` is imported by the `browser` area; NO_BROWSER=1 skips the Edge half. The browser profile and the page folder are
 * deleted at the end.
 */
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, sep } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';

const AREA = 'browser';
const SR = 48000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* -- Node: the engine ------------------------------------------------------------------------------------------------------- */

async function nodeRows(kit, row) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export { MixEngine } from '${A}cantorium/ui/mix/mixEngine';
    export { assembleTrack, gridShifts, gridVp, voiceCutDb, MIX_RATE } from '${A}cantorium/ui/mix/mixAudio';
    export { fullChain, fullBus } from '${A}cantorium/ui/mix/chainEdit';
    export { synthVoice } from '${A}cantorium/bench/synthVoice';
    export { encodeWav, decodeWav } from '${A}cantorium/dsp/codec/wav';
    export { encodeFlac, decodeFlac } from '${A}cantorium/dsp/codec/flac';
    export { encodeMp3 } from '${A}cantorium/dsp/codec/mp3';
    export { measureLoudness, truePeakDb } from '${A}cantorium/dsp/mix/loudness';
    export { reportCsv, reportRows, REPORT_COLUMNS, noteName } from '${A}cantorium/ui/exports/report';
    export { sessionMidi } from '${A}cantorium/ui/exports/midiExport';
  `, 'ui-mix');

  const seconds = 20;
  const line = (base, seed, level) => m.synthVoice(
    Array.from({ length: 15 }, (_, i) => ({ midi: base + [0, 2, 4, 5, 7, 5, 4, 2][i % 8], start: 0.4 + i * 1.3, end: 0.4 + i * 1.3 + 1.05, vowel: ['a', 'o', 'e', 'i', 'u'][i % 5], consonant: i % 2 === 0 ? 'm' : 't' })),
    { sr: SR, vibrato: { rate: 5.5, extent: 40 }, driftRange: 10, seed, tail: 0.5, noiseDb: -62, levelDb: level }
  ).audio;
  const vp = (() => {
    const x = new Float32Array(seconds * SR);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let k = 0; k * 0.3125 + 0.4 < seconds - 0.5; k += 1) {
      const at = Math.round((0.4 + k * 0.3125 + (rnd() - 0.5) * 0.03) * SR);
      const kick = k % 4 === 0;
      for (let i = 0; i < 0.12 * SR; i += 1) {
        const env = Math.exp(-i / (SR * (kick ? 0.05 : 0.02)));
        x[at + i] += (kick ? Math.sin((2 * Math.PI * 60 * i) / SR) * 0.5 : (rnd() * 2 - 1) * 0.25) * env;
      }
    }
    return x;
  })();
  const fit = (x) => { const y = new Float32Array(seconds * SR); y.set(x.subarray(0, Math.min(x.length, y.length))); return y; };
  const voices = { lead: fit(line(67, 1, -12)), harmony: fit(line(64, 2, -14)), bass: fit(line(48, 3, -12)), vp };
  const engine = new m.MixEngine(SR);
  for (const [id, audio] of Object.entries(voices)) engine.setTrack(id, { pieces: [{ audio, sr: SR, at: 0 }], a4: 440 });
  const order = Object.keys(voices).map((id) => ({ track: id, chain: m.fullChain(id) }));
  const bus = m.fullBus();

  const demo = engine.mix(bus, order, { meters: true });
  row('mix engine: demo (4 voices × 20 s), integrated loudness', demo.lufs, 'LUFS', '−14 ± 0.5', Math.abs(demo.lufs + 14) <= 0.5);
  row('mix engine: demo, true peak', demo.truePeakDb, 'dBTP', '≤ −1.0 (+0.1)', demo.truePeakDb <= -0.9);
  row('mix engine: first mix (every chain runs)', demo.ms, 'ms', '≤ 3000 for 4 × 20 s', demo.ms <= 3000 && demo.tracks.every((t) => t.processed));
  const faded = engine.mix(bus, order.map((o) => (o.track === 'lead' ? { ...o, chain: { ...o.chain, gainDb: -6, pan: -0.3 } } : o)), { meters: true });
  row('mix engine: a fader and a pan moved — no chain runs again', faded.ms, 'ms', `≤ first mix / 2 (${Math.round(demo.ms)} ms), 0 chains run`, faded.ms <= demo.ms / 2 && faded.tracks.every((t) => !t.processed));

  const wav = m.decodeWav(m.encodeWav([demo.left, demo.right], SR, 'pcm24'));
  const wl = m.measureLoudness(wav.channels, wav.sr);
  row('demo as WAV 24-bit / 48 kHz, measured on the file', wl.integrated, 'LUFS', `−14 ± 0.5; ${wav.bits}-bit, ${wav.sr} Hz`, Math.abs((wl.integrated) + 14) <= 0.5 && wav.bits === 24 && wav.sr === SR);
  const wtp = m.truePeakDb(wav.channels);
  row('demo as WAV, true peak on the file', wtp, 'dBTP', '≤ −1.0 (+0.1)', wtp <= -0.9);
  const flac = m.decodeFlac(m.encodeFlac([demo.left, demo.right], SR, 24));
  row('demo as FLAC 24-bit, true peak on the file', m.truePeakDb(flac.channels), 'dBTP', `≤ −1.0 (+0.1); ${flac.bits}-bit`, m.truePeakDb(flac.channels) <= -0.9 && flac.bits === 24);
  const t0 = performance.now();
  const mp3 = m.encodeMp3([demo.left, demo.right], SR, 320);
  const mp3ms = performance.now() - t0;
  const mixSeconds = demo.left.length / SR;
  const kbps = (mp3.length * 8) / mixSeconds / 1000;
  row('demo as MP3 320 kbps (own encoder)', kbps, 'kbps', `320 ± 10 over the mix (${mixSeconds.toFixed(2)} s with the tails, ${Math.round(mp3.length / 1024)} KiB); encoded in ${Math.round(mp3ms)} ms`, mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0 && Math.abs(kbps - 320) <= 10);

  const master = engine.mix(bus, order, { target: 'master' });
  row('mix engine: master, integrated loudness (no normalisation)', master.lufs, 'LUFS', 'information', null);
  row('mix engine: master, true peak against the ceiling', master.truePeakDb, 'dBTP', `≤ ${bus.limiter.ceilingDb} (+0.05); limiter cut ${master.limitedDb.toFixed(2)} dB; gain ${master.peakGainDb.toFixed(2)} dB`, master.truePeakDb <= bus.limiter.ceilingDb + 0.05 && Math.abs(master.limitedDb) < 1e-9);
  const louder = engine.mix({ ...bus, gainDb: 12 }, order, { target: 'master' });
  row('master 12 dB hotter: turned down by gain only, transients kept', louder.peakGainDb, 'dB', `< 0, true peak ${louder.truePeakDb.toFixed(2)} dBTP ≤ ceiling, limiter 0`, louder.peakGainDb < 0 && louder.truePeakDb <= bus.limiter.ceilingDb + 0.05 && Math.abs(louder.limitedDb) < 1e-9);
  const solo = engine.mix(bus, order.map((o) => (o.track === 'bass' ? { ...o, chain: { ...o.chain, solo: true } } : o)), { target: 'master' });
  const alone = engine.mix(bus, order.map((o) => (o.track === 'bass' ? o : { ...o, chain: { ...o.chain, mute: true } })), { target: 'master' });
  let soloDiff = 0;
  for (let i = 0; i < Math.min(solo.left.length, alone.left.length); i += 1) soloDiff = Math.max(soloDiff, Math.abs(solo.left[i] - alone.left[i]), Math.abs(solo.right[i] - alone.right[i]));
  row('solo the bass = every other track muted (largest sample difference)', soloDiff, '', `0 (both ${(solo.left.length / SR).toFixed(2)} s)`, soloDiff === 0 && solo.left.length === alone.left.length);

  /* The comp's crossfade: two takes of the same voice cut at 4 s, no step at the cut. */
  {
    const a = voices.lead, b = voices.lead.map((v) => v * 0.5);
    const x = m.assembleTrack([{ audio: a, sr: SR, at: 0, from: 0, to: 4, fadeMs: 20 }, { audio: b, sr: SR, at: 0, from: 4, to: 20, fadeMs: 20 }], SR);
    let step = 0;
    for (let i = Math.round(3.95 * SR); i < Math.round(4.05 * SR); i += 1) step = Math.max(step, Math.abs(x[i + 1] - x[i]));
    let worst = 0;
    for (let i = 1; i < a.length - 1; i += 1) worst = Math.max(worst, Math.abs(a[i + 1] - a[i]));
    row('comp: equal-power crossfade at a cut, largest sample step', step, '', `≤ the take's own largest step (${worst.toFixed(4)})`, step <= worst + 1e-6 && x.length === 20 * SR);
  }

  /* VP onto the grid: hits 25 ms off an eighth grid at 120 bpm, moved 100 %. */
  {
    const quarters = Float64Array.from({ length: 50 }, (_, i) => i * 0.5);
    const hits = [], x = new Float32Array(10 * SR);
    for (let k = 1; k < 16; k += 1) {
      const at = k * 0.25 + (k % 2 === 0 ? 0.025 : -0.02);
      hits.push({ at, end: at + 0.05, kind: 'snare', strength: -12 });
      for (let i = 0; i < 0.04 * SR; i += 1) x[Math.round(at * SR) + i] = Math.exp(-i / (0.005 * SR)) * (i % 2 === 0 ? 0.5 : -0.5);
    }
    const shifts = m.gridShifts(hits, quarters, 0.5, 100);
    const moved = m.gridVp(x, SR, hits, shifts);
    let worst = 0;
    for (const [i, h] of moved.hits.entries()) {
      const target = Math.round(h.at / 0.25) * 0.25;
      let first = -1;
      for (let j = Math.round((target - 0.02) * SR); j < Math.round((target + 0.02) * SR); j += 1) if (Math.abs(moved.audio[j]) > 0.1) { first = j; break; }
      worst = Math.max(worst, first < 0 ? 1 : Math.abs(first / SR - target) * 1000);
      void i;
    }
    row('VP onto the grid (100 %, eighths): onset after the move', worst, 'ms off', '≤ 1 ms (from ±20–25 ms)', worst <= 1);
    const half = m.gridShifts(hits, quarters, 0.5, 50);
    row('VP onto the grid (50 %): half the way', half[1] / ((Math.round(hits[1].at / 0.25) * 0.25) - hits[1].at), '', '0.5', Math.abs(half[1] / ((Math.round(hits[1].at / 0.25) * 0.25) - hits[1].at) - 0.5) < 1e-9);
  }

  /* The denoise preview's measure. */
  {
    const x = voices.lead;
    const same = m.voiceCutDb(x, x, SR);
    const halfX = x.map((v) => v * 0.5);
    const cut = m.voiceCutDb(x, halfX, SR);
    const gated = x.map((v, i) => (Math.abs(v) < 0.003 ? 0 : v));
    row('denoise preview: cut into the voice (same / −6 dB / pauses gated)', `${same.toFixed(2)} / ${cut.toFixed(2)} / ${m.voiceCutDb(x, gated, SR).toFixed(2)}`, 'dB', '0 / 6.02 / < 1', same === 0 && Math.abs(cut - 6.0206) < 0.01 && m.voiceCutDb(x, gated, SR) < 1);
  }

  /* The CSV and the MIDI of a made-up analysis: two notes, one corrected. */
  {
    const take = { v: 1, session: 's', track: 't', file: { file: 'f' }, sampleRate: SR, samples: SR, bits: 24, at: 1, latencyMs: 0, driftPpm: 0, device: {}, peakDb: -6, clipped: false, recordedAt: '', edits: { v: 1, notes: { n2: { centerOffsetCents: -30 } }, regions: [] }, accepted: ['s2'], rejected: [] };
    const analysis = {
      align: { notes: [{ id: 'n1', start: 0.5, end: 1.0, pre: 0.45, target: 0, syllable: 'A' }, { id: 'n2', start: 1.2, end: 1.9, pre: 1.15, target: 1, syllable: 've, "x"' }] },
      shapes: [{ id: 'n1', center: 6700, levelDb: -12 }, { id: 'n2', center: 6930, levelDb: -18 }],
      measures: [{ id: 'n1', pitchError: 0, onsetMs: 5 }, { id: 'n2', pitchError: 30, onsetMs: -12 }],
      suggestions: [{ id: 's2', note: 'n2', kind: 'pitch', strength: 'clear', confidence: 0.9, reason: { key: 'pitchSharp', values: { cents: 30 } }, edit: null, at: 1.2, size: 30 }]
    };
    const rows = m.reportRows([{ id: 't', name: 'Sopran', role: 'lead', takes: [{ id: 'k', lane: 1, doc: take, analysis, played: true, transpose: 0, targets: [{ index: 0, measure: 1, beat: 1, midi: 67 }, { index: 1, measure: 1, beat: 2, midi: 69 }] }] }]);
    const csv = m.reportCsv(rows, { header: m.REPORT_COLUMNS.map(String), decision: (d) => d, suggestion: (s) => s.reason.key, yes: 'yes', no: 'no', target: (name) => name, noteNames: 'C C# D D# E F F# G G# A A# B' });
    const lines = csv.split('\r\n');
    row('deviation CSV: BOM, header of 16, one line per note, quoted cells', `${lines.length - 2} lines`, '', '2 notes; n2: 30 ct → 0 ct after the correction, accepted', csv.charCodeAt(0) === 0xfeff && lines[0].split(',').length === 16 && lines.length === 4 && /"ve, ""x"""/.test(lines[2]) && /,30,0,/.test(lines[2]) && lines[2].endsWith(',accepted') && rows[1].correctedCents === 0);
    const midi = m.sessionMidi([{ name: 'Sopran', role: 'lead', takes: [{ doc: take, analysis }] }, { name: 'VP', role: 'vp', takes: [] }], null, 440);
    const head = String.fromCharCode(...midi.subarray(0, 4));
    const tracks = (midi[10] << 8) | midi[11];
    row('MIDI of the corrected notes: format 1, a tempo track and one per voice', tracks, 'tracks', 'MThd, 3 tracks (tempo + 2 voices)', head === 'MThd' && tracks === 3);
  }
}

/* -- Edge: the page --------------------------------------------------------------------------------------------------------- */

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { createSession, updateTrack } from '${app}cantorium/store/sessions';
import { saveTake, updateTake } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { EMPTY_EDITS } from '${app}cantorium/dsp/types';
import { synthVoice } from '${app}cantorium/bench/synthVoice';
import { analyseTake } from '${app}cantorium/analysis/client';
import { MixMode } from '${app}cantorium/ui/mix/MixMode';
import { AboutPage } from '${app}cantorium/ui/about/AboutPage';
import { SessionImport } from '${app}cantorium/ui/exports/SessionImport';
import { decodeWav } from '${app}cantorium/dsp/codec/wav';
import { decodeFlac } from '${app}cantorium/dsp/codec/flac';
import { measureLoudness, truePeakDb } from '${app}cantorium/dsp/mix/loudness';

class FileStore extends MemoryStore {
  files = new Map();
  async upload(file) {
    const id = crypto.randomUUID();
    this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
    return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId };
  }
  async fileBlob(ref) { return this.files.get(ref.file) ?? null; }
  async removeFiles(files) { for (const f of files) this.files.delete(f.file); }
}

const w = window;
const SR = 48000;
const downloads = [];
window.addEventListener('cantorium:download', (e) => { downloads.push(e.detail); e.preventDefault(); });
const root = createRoot(document.getElementById('root'));
const row = (id, area) => ({ libraryId: id, areaId: area, epoch: 1, nameSealed: '', createdAt: '2026-12-25T00:00:00Z', updatedAt: '2026-12-25T00:00:00Z', entries: 0, published: 0, writes: true });
let studio = null, sessionId = '', library = null;
const me = { ring: {}, roles: [], person: {}, names: new Map() };

const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const loud = (channels, sr) => { const l = measureLoudness(channels, sr); return { lufs: l.integrated, tp: truePeakDb(channels) }; };

w.__t = {
  async setup() {
    const t0 = performance.now();
    const store = new FileStore('studio-ui', 'area-ui');
    const made = await createSession(store, { title: 'Ave verum (test)', mode: 'free', tracks: [
      { name: 'Sopran', role: 'lead' }, { name: 'Alt', role: 'harmony' }, { name: 'Bas', role: 'bass' }, { name: 'Beatbox', role: 'vp' }] });
    sessionId = made.id;
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const seconds = 16;
    const line = (base, seed, level) => synthVoice(Array.from({ length: 12 }, (_, i) => ({ midi: base + [0, 2, 4, 5, 7, 5, 4, 2][i % 8], start: 0.4 + i * 1.25, end: 0.4 + i * 1.25 + 1.0, vowel: ['a', 'o', 'e', 'i', 'u'][i % 5], consonant: i % 2 === 0 ? 'm' : 't' })),
      { sr: SR, vibrato: { rate: 5.5, extent: 40 }, driftRange: 10, seed, tail: 0.5, noiseDb: -62, levelDb: level }).audio;
    const vp = new Float32Array(seconds * SR);
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let k = 0; k * 0.3125 + 0.4 < seconds - 0.5; k += 1) {
      const at = Math.round((0.4 + k * 0.3125 + (rnd() - 0.5) * 0.03) * SR), kick = k % 4 === 0;
      for (let i = 0; i < 0.12 * SR; i += 1) vp[at + i] += (kick ? Math.sin((2 * Math.PI * 60 * i) / SR) * 0.5 : (rnd() * 2 - 1) * 0.25) * Math.exp(-i / (SR * (kick ? 0.05 : 0.02)));
    }
    const fit = (x) => { const y = new Float32Array(seconds * SR); y.set(x.subarray(0, Math.min(x.length, y.length))); return y; };
    const audios = [fit(line(67, 1, -12)), fit(line(64, 2, -14)), fit(line(48, 3, -12)), vp];
    const takes = [];
    for (const [i, track] of made.tracks.entries()) {
      const t = await saveTake(store, { session: made.id, track, channels: [audios[i]], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device });
      await updateTrack(store, track, { active: t.id });
      takes.push(t.id);
    }
    /* A second lane on the lead (not played). */
    const lane2 = await saveTake(store, { session: made.id, track: made.tracks[0], channels: [fit(line(67, 9, -12))], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device });
    await updateTrack(store, made.tracks[0], { active: takes[0] });
    let analysed = 0;
    const errors = [];
    const notes = [];
    for (const id of [...takes, lane2.id]) {
      try { const a = await analyseTake(store, id); analysed += 1; notes.push(a.align.notes.length); } catch (e) { errors.push(String(e).slice(0, 200)); notes.push(0); }
    }
    /* The alto has a correction: the mixer renders it with the editor's render client. */
    let edited = false;
    try {
      const a = await analyseTake(store, takes[1]);
      const n = a.align.notes.find((x) => x.hit === undefined);
      if (n !== undefined) { await updateTake(store, takes[1], { edits: { ...EMPTY_EDITS, notes: { [n.id]: { centerOffsetCents: 25 } } } }); edited = true; }
    } catch (e) { errors.push(String(e).slice(0, 200)); }
    studio = { library: { ...row('studio-ui', 'area-ui'), kind: 'studio', name: 'Studio of the test' }, store };
    library = new FileStore('library-ui', 'area-ui');
    w.__libRow = { ...row('library-ui', 'area-ui'), kind: 'books' };
    w.__libOpen = { ...w.__libRow, name: 'Library of the test' };
    w.__libStore = library;
    return { ms: performance.now() - t0, analysed, errors, notes, edited, tracks: made.tracks.length, takes: takes.length + 1 };
  },
  show(view) {
    const el = view === 'about' ? createElement(AboutPage, { me, studio })
      : view === 'home' ? createElement('div', { className: 'ct-page' }, createElement(SessionImport, { studio, onImported: (id) => { w.__imported = id; } }))
      : createElement(MixMode, { me, studio, sessionId, trail: [], canWrite: true });
    root.render(createElement('div', { className: 'wk-root', id: 'frame' }, el));
    return true;
  },
  dark(on) { document.documentElement.dataset.mode = on ? 'dark' : 'light'; return true; },
  rect(sel) { const e = document.querySelector(sel); if (e === null) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  click(sel) { const e = document.querySelector(sel); if (e === null) return false; e.click(); return true; },
  clickText(sel, text) { const e = [...document.querySelectorAll(sel)].find((x) => (x.textContent ?? '').includes(text)); if (e === undefined) return false; e.click(); return true; },
  range(sel, value) {
    const e = document.querySelector(sel); if (e === null) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(value));
    e.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  },
  loud() { const e = document.querySelector('[data-ct-mx-loud]'); return e === null ? null : { lufs: e.dataset.lufs === undefined ? null : Number(e.dataset.lufs), tp: e.dataset.tp === undefined ? null : Number(e.dataset.tp), target: e.dataset.target ?? null, text: e.textContent }; },
  states() { return [...document.querySelectorAll('[data-ct-mx-strip]')].map((s) => ({ id: s.dataset.ctMxStrip, state: s.querySelector('[data-ct-mx-state]')?.dataset.ctMxState ?? 'raw' })); },
  playing() { return document.querySelector('[data-ct-mx-play]')?.dataset.ctMxPlay === 'on'; },
  time() { return document.querySelector('[data-ct-mx-time]')?.textContent ?? ''; },
  meter() { const e = document.querySelector('[data-ct-mx-strip="bus"] .ct-mx-meter'); return e === null ? -1 : Number(e.style.getPropertyValue('--ct-mx-l') || 0); },
  downloads() { return downloads.map((d) => ({ name: d.name, size: d.size, type: d.type })); },
  async file(i) {
    const d = downloads[i]; if (d === undefined) return null;
    const bytes = new Uint8Array(await d.blob.arrayBuffer());
    const head = String.fromCharCode(...bytes.subarray(0, 4));
    if (head === 'RIFF') { const a = decodeWav(bytes); return { kind: 'wav', sr: a.sr, bits: a.bits, channels: a.channels.length, seconds: a.channels[0].length / a.sr, ...loud(a.channels, a.sr) }; }
    if (head === 'fLaC') { const a = decodeFlac(bytes); return { kind: 'flac', sr: a.sr, bits: a.bits, channels: a.channels.length, seconds: a.channels[0].length / a.sr, ...loud(a.channels, a.sr) }; }
    if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 || head.startsWith('ID3')) {
      const ctx = new OfflineAudioContext(2, SR, SR);
      const b = await ctx.decodeAudioData(bytes.slice().buffer);
      const ch = [b.getChannelData(0), b.getChannelData(Math.min(1, b.numberOfChannels - 1))];
      return { kind: 'mp3', sr: b.sampleRate, channels: b.numberOfChannels, seconds: b.duration, kbps: Math.round((bytes.length * 8) / b.duration / 1000), ...loud(ch, b.sampleRate) };
    }
    if (head === 'MThd') return { kind: 'midi', tracks: (bytes[10] << 8) | bytes[11], size: bytes.length };
    if (head.startsWith('PK')) { let n = 0; for (let i = 0; i + 3 < bytes.length; i += 1) if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 1 && bytes[i + 3] === 2) n += 1; return { kind: 'zip', entries: n, size: bytes.length, b64: d.name.endsWith('.zip') && bytes.length < 40e6 ? b64(bytes) : '' }; }
    const text = new TextDecoder().decode(bytes);
    return { kind: 'text', bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, crlf: text.includes('\\r\\n'), lines: text.split('\\r\\n').filter((l) => l !== '').length, head: text.slice(0, 200) };
  },
  sessions() { const ix = studioIndex(studio.store); return [...ix.sessions.values()].map((s) => ({ id: s.id, title: s.doc.title, tracks: (ix.tracksOf.get(s.id) ?? []).length, takes: [...ix.takes.values()].filter((t) => t.doc.session === s.id).length })); },
  recordings() { return library.ofKind('work').filter((e) => e.data.workType === 'recording').map((e) => ({ id: e.id, title: e.data.title, tracks: e.data.tracks.length, labels: e.data.tracks.map((t) => t.label), files: library.files.size })); },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  has(sel) { return document.querySelector(sel) !== null; },
  count(sel) { return document.querySelectorAll(sel).length; }
};
w.__ready = true;
`;

const DICTS = (fe, lang) => {
  return async () => {
    const lit = (p) => JSON.stringify(p.split(sep).join('/'));
    let src = '';
    const parts = {};
    for (const one of ['pl', 'en', 'de']) {
      parts[one] = [];
      for (const f of (await readdir(join(fe, 'src/locales', one))).filter((x) => x.endsWith('.json'))) {
        const id = `${one}_${f.slice(0, -5).replace(/\W/g, '_')}`;
        src += `import ${id} from ${lit(join(fe, 'src/locales', one, f))};\n`;
        parts[one].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
      }
    }
    src += `const q = new URLSearchParams(location.search);\n(globalThis as any).__recreatioI18n = { app: q.get('lang') ?? ${JSON.stringify(lang)}, dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
    return src;
  };
};

const STUB_LIBRARY = `export const libraryKindOf = () => 'books';
export async function loadLibraries() { return { libraries: [(globalThis as any).__libRow] }; }
export async function openLibraries() { return [(globalThis as any).__libOpen]; }
`;
const STUB_STORE = `export function storeOf() { return (globalThis as any).__libStore; }
export const loadedStores = () => [(globalThis as any).__libStore];
`;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function serve(dir) {
  const server = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const file = join(dir, path === '/' ? 'index.html' : decodeURIComponent(path.slice(1)));
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

async function buildPageFiles(kit, dir) {
  const fe = kit.FRONTEND;
  await mkdir(join(dir, 'out'), { recursive: true });
  await writeFile(join(dir, 'dicts.ts'), await DICTS(fe, 'en')());
  await writeFile(join(dir, 'page.tsx'), PAGE(kit.APP));
  await writeFile(join(dir, 'entry.ts'), `import './dicts';\nimport './page';\n`);
  await writeFile(join(dir, 'stubLibrary.ts'), STUB_LIBRARY);
  await writeFile(join(dir, 'stubStore.ts'), STUB_STORE);
  const common = {
    bundle: true, format: 'esm', platform: 'browser', logLevel: 'error', target: 'es2022', jsx: 'automatic',
    nodePaths: [join(fe, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.wasm': 'empty', '.onnx': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  };
  const fromPublish = (a) => /(PublishDialog\.tsx|songPlaces\.ts)$/.test(a.importer);
  await build({
    ...common, entryPoints: { page: join(dir, 'entry.ts') }, outdir: join(dir, 'out'),
    plugins: [{ name: 'stub', setup(b) {
      b.onResolve({ filter: /library\/library$/ }, (a) => (fromPublish(a) ? { path: join(dir, 'stubLibrary.ts') } : undefined));
      b.onResolve({ filter: /library\/libraryStore$/ }, (a) => (fromPublish(a) ? { path: join(dir, 'stubStore.ts') } : undefined));
    } }]
  });
  /* The workers, apart (as Vite builds them), where `new URL('./x.worker.ts', import.meta.url)` of the page bundle points. */
  const workers = [['mix.worker.ts', 'cantorium/analysis/mix.worker.ts'], ['analysis.worker.ts', 'cantorium/analysis/analysis.worker.ts'], ['render.worker.ts', 'cantorium/analysis/render.worker.ts'], ['codec.worker.ts', 'cantorium/store/codec.worker.ts']];
  for (const [name, src] of workers) await build({ ...common, entryPoints: [join(kit.APP, src)], outfile: join(dir, 'out', name) });
  await writeFile(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/out/page.css"><style>body{margin:0}#frame{min-height:100vh;padding:16px}</style></head><body><div id="root"></div><script type="module" src="/out/page.js"></script></body></html>');
}

export async function run(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  try { await nodeRows(kit, (n, v, u, l, ok) => row(`ui-mix: ${n}`, v, u, l, ok)); } catch (e) { row('ui-mix: mix engine in Node', 'broken', '', String(e?.stack ?? e).slice(0, 300), false); }
  if (process.env.NO_BROWSER === '1') { row('ui-mix: the mixer in Edge', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  if (findBrowser() === null) { row('ui-mix: the mixer in Edge: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }

  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-mix');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-mix-page-'));
  let browser = null, server = null;
  const r = (name, value, unit, limit, ok) => row(`ui-mix Edge: ${name}`, value, unit, limit, ok);
  try {
    await buildPageFiles(kit, dir);
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1440, height: 900 });
    const b = browser;
    const go = async (query = '') => {
      await b.send('Page.navigate', { url: `${served.url}${query}` });
      return b.until('window.__ready === true', 30000);
    };
    const shot = async (name, w, h, dark, full = false) => {
      await b.size(w, h, w < 600);
      await b.eval(`__t.dark(${dark})`);
      await sleep(400);
      const file = join(shots, `${name}-${w}-${dark ? 'dark' : 'light'}.png`);
      if (!full) { await b.shot(file); return; }
      const m = await b.send('Page.getLayoutMetrics');
      const size = m.result.cssContentSize ?? m.result.contentSize;
      const got = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(6000, Math.ceil(size.height)), scale: 1 } });
      await writeFile(file, Buffer.from(got.result.data, 'base64'));
    };
    const tap = async (sel) => { const p = await b.eval(`__t.rect(${JSON.stringify(sel)})`); if (p === null || p === undefined) return false; await b.click(p.x, p.y); return true; };
    const nextFile = async (before, ms = 60000) => { const ok = await b.until(`__t.downloads().length > ${before}`, ms); return ok ? b.eval(`__t.file(${before})`) : null; };

    if (!(await go('?lang=en'))) throw new Error(`page did not load: ${b.problems.slice(-3).join(' | ')}`);
    const setup = await b.eval('__t.setup()');
    r('studio in memory: 4 tracks, 5 takes analysed by the analysis worker', setup?.analysed ?? 0, 'takes', `5; notes ${setup?.notes?.join('/')}; ${(setup?.ms / 1000).toFixed(1)} s ${setup?.errors?.[0] ?? ''}`, setup?.analysed === 5);

    /* -- the first mix ------------------------------------------------------------------------------------------------------ */
    const t0 = Date.now();
    await b.eval(`__t.show('mix')`);
    const mixed = await b.until(`(__t.loud()?.lufs ?? null) !== null`, 60000);
    const first = await b.eval('__t.loud()');
    r('first mix on the page (open → loudness shown)', (Date.now() - t0) / 1000, 's', `≤ 20 s; ${first?.lufs} LUFS, ${first?.tp} dBTP`, mixed && Date.now() - t0 <= 20000);
    r('demo target as shown', first?.lufs ?? NaN, 'LUFS', '−14 ± 0.5, true peak ≤ −0.9', first !== null && Math.abs(first.lufs + 14) <= 0.5 && first.tp <= -0.9);
    const settled = await b.until(`!__t.states().some((s) => s.state === 'rendering' || s.state === 'loading')`, 120000);
    const states = await b.eval('__t.states()');
    const alto = states?.find((s, i) => i === 1)?.state;
    r('the corrected alto: rendered by the render client, then mixed', alto ?? 'none', '', `corrected (else "unrendered" is shown); all: ${states?.map((s) => s.state).join(' ')}`, settled && alto === 'corrected');

    /* -- playing, a change while playing, the meters ------------------------------------------------------------------------ */
    await tap('[data-ct-mx-play]');
    await sleep(1500);
    const playing = await b.eval('__t.playing()');
    const at1 = await b.eval('__t.time()');
    const meterOn = await b.eval('__t.meter()');
    r('play (a real tap): the mix plays, the bus meter moves', meterOn ?? -1, 'level 0…1', `> 0 while playing; time ${at1}`, playing === true && meterOn > 0);
    await b.eval(`__t.click('[data-ct-mx-strip="bus"] .ct-mx-strip-name')`);
    await b.eval(`__t.clickText('.wk-seg-opt', 'Master')`);
    await b.until(`__t.loud()?.target === 'master'`, 30000);
    const m0 = await b.eval('__t.loud()');
    const sop = states?.[0]?.id;
    const tc = Date.now();
    await b.eval(`__t.range('[data-ct-mx-gain=${JSON.stringify(sop)}]', -12)`);
    const changed = await b.until(`Math.abs((__t.loud()?.lufs ?? 0) - ${m0?.lufs ?? 0}) > 0.3`, 30000);
    const dt = Date.now() - tc;
    const m1 = await b.eval('__t.loud()');
    const still = await b.eval('__t.playing()');
    r('a fader moved while playing (master): heard without stopping', dt, 'ms', `≤ 1500 ms from the move to the new mix; ${m0?.lufs} → ${m1?.lufs} LUFS; still playing`, changed && dt <= 1500 && still === true);
    r('master: no normalisation, true peak under the ceiling', m1?.tp ?? NaN, 'dBTP', '≤ −0.95', m1 !== null && m1.tp <= -0.95);
    await b.eval(`__t.range('[data-ct-mx-gain=${JSON.stringify(sop)}]', 0)`);
    await tap('[data-ct-mx-play]');
    await b.eval(`__t.clickText('.wk-seg-opt', 'Demo')`);
    await b.until(`__t.loud()?.target === 'demo'`, 30000);

    /* -- screenshots of the mixer --------------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-ct-mx-strip=${JSON.stringify(sop)}] .ct-mx-strip-name')`);
    await sleep(800);
    await tap('[data-ct-mx-play]');
    await sleep(1200);
    await shot('mix', 1440, 900, false);
    await shot('mix', 1440, 900, true);
    await tap('[data-ct-mx-play]');
    await b.eval(`__t.click('[data-ct-mx-strip="bus"] .ct-mx-strip-name')`);
    await shot('bus', 1440, 900, false, true);
    await b.eval(`__t.click('[data-ct-mx-strip=${JSON.stringify(states?.[3]?.id)}] .ct-mx-strip-name')`);
    await sleep(300);
    const gatingOnly = await b.eval(`__t.has('[data-ct-mx-denoise="gating"]') && !__t.has('[data-ct-mx-denoise] .wk-seg')`);
    r('denoise model not installed here: only the chain\'s own gating, no choice offered', gatingOnly ? 'gating' : 'choice shown', '', 'gating (the model appears once installed and allowed)', gatingOnly === true);
    const noGrid = await b.eval(`__t.has('[data-ct-mx-vp] [data-ct-mx-nogrid]')`);
    r('VP in a free session: the grid says why it cannot move the hits', noGrid ? 'note shown' : 'no note', '', 'note shown, the slider off', noGrid === true);
    await shot('vp', 1440, 900, true, true);
    await b.size(390, 844, true);
    await sleep(600);
    const narrow = await b.eval(`__t.has('[data-ct-mx-narrow]') && __t.count('.ct-mx-strip.is-row') === 5`);
    const wide = await b.eval('document.documentElement.scrollWidth');
    r('phone (390 px): strips as rows, the chains wait for a bigger screen (a calm note)', narrow ? 'yes' : 'no', '', `yes, no sideways scrolling (page ${wide} px wide)`, narrow === true && wide <= 391);
    await shot('mix', 390, 844, false);
    await shot('mix', 390, 844, true);
    await b.size(1440, 900, false);

    /* -- exports ------------------------------------------------------------------------------------------------------------ */
    await b.eval(`__t.click('[data-ct-mx-strip=${JSON.stringify(sop)}] .ct-mx-strip-name')`);
    await b.eval(`__t.clickText('button', 'File')`);
    await sleep(300);
    await b.eval(`__t.clickText('[role="menuitem"], button', 'Export…')`);
    const opened = await b.until(`__t.has('[data-ct-ex]')`, 10000);
    r('"File → Export…" opens the exports', opened ? 'yes' : 'no', '', 'yes', opened);
    await shot('exports', 1440, 900, false);
    const exp = async (key) => { const n = (await b.eval('__t.downloads().length')) ?? 0; await b.eval(`__t.click('[data-ct-ex="${key}"]')`); return { file: await nextFile(n, 120000), list: await b.eval('__t.downloads()') }; };
    const dw = await exp('demo-wav');
    r('export demo WAV: loudness of the file', dw.file?.lufs ?? NaN, 'LUFS', `−14 ± 0.5; ${dw.file?.bits}-bit ${dw.file?.sr} Hz, ${dw.file?.tp?.toFixed(2)} dBTP, ${dw.list?.at(-1)?.name}`, dw.file?.kind === 'wav' && Math.abs(dw.file.lufs + 14) <= 0.5 && dw.file.tp <= -0.9 && dw.file.bits === 24 && dw.file.sr === SR);
    const dm = await exp('demo-mp3');
    r('export demo MP3 320: loudness of the decoded file', dm.file?.lufs ?? NaN, 'LUFS', `−14 ± 0.6; ${dm.file?.kbps} kbps, true peak ${dm.file?.tp?.toFixed(2)} dBTP (information)`, dm.file?.kind === 'mp3' && Math.abs(dm.file.lufs + 14) <= 0.6 && dm.file.kbps >= 300 && dm.file.kbps <= 340);
    const mw = await exp('master-wav');
    r('export master WAV: true peak of the file', mw.file?.tp ?? NaN, 'dBTP', `≤ −0.95 (the ceiling, by gain); ${mw.file?.lufs?.toFixed(2)} LUFS`, mw.file?.kind === 'wav' && mw.file.tp <= -0.95 && mw.file.bits === 24);
    const mf = await exp('master-flac');
    r('export master FLAC 24-bit', mf.file?.bits ?? 0, 'bit', `24, 48 kHz, ${mf.file?.seconds?.toFixed(1)} s, ${mf.file?.lufs?.toFixed(2)} LUFS`, mf.file?.kind === 'flac' && mf.file.bits === 24 && mf.file.sr === SR);
    const st = await exp('stems');
    r('export stems: one ZIP, a stem per track', st.file?.entries ?? 0, 'files', `4; ${((st.file?.size ?? 0) / 1e6).toFixed(1)} MB`, st.file?.kind === 'zip' && st.file.entries === 4);
    const takeKeys = await b.eval(`[...document.querySelectorAll('[data-ct-ex^="dry-"], [data-ct-ex^="processed-"]')].map((e) => e.dataset.ctEx)`);
    const dry = await exp(takeKeys?.[0] ?? 'none');
    const proc = await exp(takeKeys?.[1] ?? 'none');
    r('export a take dry and processed (WAV 24-bit, 48 kHz)', `${dry.file?.seconds?.toFixed(1)} s / ${proc.file?.seconds?.toFixed(1)} s`, '', `both mono 24-bit; ${takeKeys?.length ?? 0} take buttons (5 takes × 2)`, dry.file?.kind === 'wav' && proc.file?.kind === 'wav' && dry.file.bits === 24 && proc.file.channels === 1 && takeKeys?.length === 10);
    const lanes = await b.eval(`[...document.querySelectorAll('[data-ct-ex="voice-${sop}"]')].map((e) => e.closest('.ct-ex-track').querySelectorAll('[data-ct-ex^="dry-"]').length)[0] ?? 0`);
    const vz = await exp(`voice-${sop}`);
    r('export all takes of a voice and the chosen version (ZIP)', vz.file?.entries ?? 0, 'files', `its ${lanes} take(s) + 1; ${vz.list?.at(-1)?.name}`, vz.file?.kind === 'zip' && lanes >= 1 && vz.file.entries === lanes + 1);
    const mi = await exp('midi');
    r('export MIDI of the corrected notes', mi.file?.tracks ?? 0, 'tracks', '5 (tempo + 4 voices)', mi.file?.kind === 'midi' && mi.file.tracks === 5);
    const cs = await exp('csv');
    r('export the deviation report (CSV)', cs.file?.lines ?? 0, 'lines', `header + one per sung note, UTF-8 BOM, CRLF; ${cs.file?.head?.slice(0, 60)}`, cs.file?.kind === 'text' && cs.file.bom && cs.file.crlf && cs.file.lines > 10);
    await b.eval(`__t.click('[data-ct-ex="paper"]')`);
    const paper = await b.until(`__t.has('[data-ct-rp] .ct-rp-chart')`, 30000);
    r('report to print: a table and a pitch chart per track', await b.eval(`__t.count('[data-ct-rp] .ct-rp-chart')`), 'charts', `≥ 3 (VP has no pitch); rows ${await b.eval(`__t.count('[data-ct-rp] tbody tr')`)}`, paper && (await b.eval(`__t.count('[data-ct-rp] .ct-rp-chart')`)) >= 3);
    await shot('report', 1440, 900, false);
    await b.key('Escape');
    await sleep(200);
    await b.key('Escape');
    await sleep(300);

    /* -- the session as a file and back --------------------------------------------------------------------------------------- */
    await b.eval(`__t.clickText('button', 'File')`);
    await sleep(300);
    await b.eval(`__t.clickText('[role="menuitem"], button', 'Session as a file')`);
    await b.until(`__t.has('[data-ct-session="zip"]')`, 10000);
    const nz = (await b.eval('__t.downloads().length')) ?? 0;
    await b.eval(`__t.click('[data-ct-session="zip"]')`);
    const zip = await nextFile(nz, 60000);
    r('session as ZIP: session.json and every file', zip?.entries ?? 0, 'files', `≥ 1 + 5 takes + analyses; ${((zip?.size ?? 0) / 1e6).toFixed(1)} MB`, zip?.kind === 'zip' && zip.entries >= 6);
    await b.key('Escape');
    await sleep(300);
    if (zip?.b64) {
      const zipFile = join(dir, 'session.zip');
      await writeFile(zipFile, Buffer.from(zip.b64, 'base64'));
      await b.eval(`__t.show('home')`);
      await sleep(300);
      await b.eval(`__t.click('[data-ct="import-session"]')`);
      await b.until(`__t.has('[data-ct-import-file]')`, 10000);
      await shot('import', 1440, 900, false);
      const doc = await b.send('DOM.getDocument', { depth: -1 });
      const q = await b.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: 'input[data-ct-import-file]' });
      await b.send('DOM.setFileInputFiles', { files: [zipFile], nodeId: q.result.nodeId });
      const imported = await b.until(`window.__imported !== undefined || __t.has('[data-ct-imported]')`, 60000);
      const sessions = await b.eval('__t.sessions()');
      const copy = sessions?.find((s) => s.id !== sessions[0]?.id);
      r('import the ZIP again (the window of the studio home): a new session, same tracks and takes', copy === undefined ? 'none' : `${copy.tracks} tracks, ${copy.takes} takes`, '', `= ${sessions?.[0]?.tracks} tracks, ${sessions?.[0]?.takes} takes; warnings ${await b.eval(`__t.text('[data-ct-import-warnings]') ?? 'none'`)}`, imported && copy !== undefined && copy.tracks === sessions[0].tracks && copy.takes === sessions[0].takes);
      await b.eval(`__t.show('mix')`);
      await b.until(`(__t.loud()?.lufs ?? null) !== null`, 60000);
    }

    /* -- publishing ----------------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.clickText('button', 'File')`);
    await sleep(300);
    await b.eval(`__t.clickText('[role="menuitem"], button', 'Publish to Bibliotheca')`);
    const pub = await b.until(`__t.has('[data-ct-publish-go]')`, 20000);
    await shot('publish', 1440, 900, false);
    if (pub) {
      /* Every voice is finished first, here in the window, then all of them and the ready mix go. */
      await b.until(`document.querySelectorAll('.ct-out-row [data-ct="finish"]').length === 4`, 10000);
      for (let i = 4; i > 0; i -= 1) { await b.eval(`__t.click('.ct-out-row [data-ct="finish"]')`); await b.until(`document.querySelectorAll('.ct-out-row [data-ct="finish"]').length < ${i}`, 60000); }
      await b.eval(`__t.click('[data-ct-publish-mix]')`);
      await b.until(`!document.querySelector('[data-ct-publish-go]').disabled`, 10000);
      await b.eval(`__t.click('[data-ct-publish-go]')`);
      const done = await b.until(`__t.has('[data-ct-published]')`, 120000);
      const recs = await b.eval('__t.recordings()');
      r('publish to a Library: a recording with the ready mix and a line per finished voice', recs?.[0]?.tracks ?? 0, 'tracks', `5 (${recs?.[0]?.labels?.join(', ')}); link ${await b.eval(`document.querySelector('[data-ct-published] a')?.getAttribute('href')`)}`, done && recs?.length === 1 && recs[0].tracks === 5 && recs[0].labels[0] === 'Whole');
      await b.key('Escape');
      await sleep(300);
    } else r('publish to a Library', 'no dialog', '', 'opens', false);

    /* -- the licences page ---------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.show('about')`);
    const about = await b.until(`__t.has('[data-ct-about-budget]') && __t.has('[data-ct-about] .wk-switch, [data-ct-about] input[type="checkbox"], [data-ct-about] [role="switch"]')`, 20000);
    r('licences page: never leaves the browser, the models manager, the size budget', await b.eval(`__t.count('[data-ct-about-budget] tbody tr')`), 'tiers', `9; models panel mounted ${about}`, about && (await b.eval(`__t.count('[data-ct-about-budget] tbody tr')`)) === 9);
    await shot('about', 1440, 900, false, true);
    await b.eval(`__t.rect('[data-ct-about-budget]')`);
    await sleep(300);
    await b.shot(join(shots, 'about-budget-1440-light.png'));
    await shot('about', 390, 844, true);
    await b.size(1440, 900, false);

    /* -- Polish words on the mixer -------------------------------------------------------------------------------------------- */
    await go('?lang=pl');
    await b.eval('__t.setup()');
    await b.eval(`__t.show('mix')`);
    await b.until(`(__t.loud()?.lufs ?? null) !== null`, 60000);
    const plWords = await b.eval(`__t.text('.ct-mx-bar')`);
    r('the mixer in Polish', /Odtwórz|Plik/.test(plWords ?? '') ? 'yes' : 'no', '', `Odtwórz, Plik (${(plWords ?? '').slice(0, 60)})`, /Odtwórz/.test(plWords ?? '') && /Plik/.test(plWords ?? ''));
    await shot('mix-pl', 1440, 900, false);

    const probs = b.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|404/.test(p));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 300), probs.length === 0);
    r('screenshots', shots, '', 'information', null);
  } catch (e) {
    r('the mixer in Edge', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
