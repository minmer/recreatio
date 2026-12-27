/**
 * 2026-12-25 — EDYCJA, THE EDITOR (area `browser`, agent "ui-edit"; documentation/CANTORIUM.md "Editor"). Two halves:
 *
 *   Node   the incremental preview (`analysis/renderTake.ts`) laid over the page's copy (`renderClient.applyPreview`) against a full
 *          preview of the same edits, sample for sample, over a chain of one-note changes and a region (the non-incremental way
 *          back); the keys (`keys.ts`), the snap of the pitch tool (`tools.ts`), a comp phrase and a moved border (`sessionPlan.ts`);
 *   Edge   a page with the real Edycja (`ui/edit/EditMode.tsx`) over a studio in memory — three tracks, four takes analysed by the
 *          real analysis worker (one only when the editor asks: progress per stage), previews and final renders by the real render
 *          worker: suggestions accepted, undone and redone and saved with the take; keys; the pitch tool dragged with the snap and
 *          with Alt; the preview of a one-note change; a final render; A/B recorded at the output (the original sample for sample);
 *          split, lasso, macros, Auto-comp, a double fitted to its guide; undo after a reload; the help sheet; the phone layout;
 *          Polish words. Screenshots at 1440×900 and 390×844 in light and dark (`CANTORIUM_SHOTS`, default a temp folder).
 *
 * `run(kit)` is imported by the `browser` area; NO_BROWSER=1 skips the Edge half. The browser profile and the page folder are deleted
 * at the end.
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

/* -- Node --------------------------------------------------------------------------------------------------------------------- */

async function nodeRows(kit, row) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export { analyseTake } from '${A}cantorium/dsp/pipeline';
    export { previewOf } from '${A}cantorium/analysis/renderTake';
    export { applyPreview } from '${A}cantorium/analysis/renderClient';
    export { setNoteEdit, setRegion } from '${A}cantorium/dsp/editList';
    export { EMPTY_EDITS } from '${A}cantorium/dsp/types';
    export { synthVoice } from '${A}cantorium/bench/synthVoice';
    export { snapCents, dragPatches } from '${A}cantorium/ui/edit/tools';
    export { actionOf } from '${A}cantorium/ui/edit/keys';
    export { pickForPhrase, moveBorder } from '${A}cantorium/ui/edit/sessionPlan';
    export { heardOf, openHints, UNTOUCHED } from '${A}cantorium/ui/edit/hearing';
    export { whyPhrases } from '${A}cantorium/ui/edit/compWhy';
    export { changesOf } from '${A}cantorium/ui/edit/changes';
    export { accept } from '${A}cantorium/dsp/editList';
  `, 'ui-edit');

  /* The incremental preview against the full one. */
  const notes = Array.from({ length: 10 }, (_, i) => ({ midi: 67 + [0, 2, 4, 5, 7, 5, 4, 2, 0, 2][i], start: 0.5 + i * 1.2, end: 1.5 + i * 1.2, vowel: ['a', 'o', 'e', 'i', 'u'][i % 5], consonant: i % 2 === 0 ? 'm' : 't', detune: [0, 25, 0, -20, 0, 0, 30, 0, -15, 0][i] }));
  const voice = m.synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 35 }, driftRange: 8, seed: 3, tail: 0.5, noiseDb: -62, levelDb: -12 }).audio;
  const analysis = m.analyseTake(voice, SR, { role: 'lead' });
  const ids = [...analysis.align.notes].sort((a, b) => a.start - b.start).map((n) => n.id);
  const pick = (k) => ids[Math.min(ids.length - 1, k)];
  const full = (edits) => m.previewOf({ audio: voice, sr: SR, analysis }, edits);
  const held = { audio: voice, sr: SR, analysis };
  let edits = m.EMPTY_EDITS, copy = null;
  const steps = [
    ['one note +30 ct', (e) => m.setNoteEdit(e, pick(1), { centerOffsetCents: -25 })],
    ['a second note', (e) => m.setNoteEdit(e, pick(3), { centerOffsetCents: 20 })],
    ['the first again', (e) => m.setNoteEdit(e, pick(1), { centerOffsetCents: -10 })],
    ['a level edit', (e) => m.setNoteEdit(e, pick(6), { gainDb: -3 })],
    ['a region (whole take again)', (e) => m.setRegion(e, { id: 'r1', from: 4.4, to: 4.9, breathDb: -6 })],
    ['a note after the region', (e) => m.setNoteEdit(e, pick(8), { centerOffsetCents: 15 })]
  ];
  let worst = 0, incr = 0, incMs = 0, fullMs = 0;
  const log = [];
  for (const [name, f] of steps) {
    edits = f(edits);
    const t0 = performance.now();
    const p = m.previewOf(held, edits);
    const ms = performance.now() - t0;
    copy = m.applyPreview(voice, copy, p);
    const t1 = performance.now();
    const ref = full(edits);
    fullMs = Math.max(fullMs, performance.now() - t1);
    const refAudio = m.applyPreview(voice, null, ref).audio;
    let d = 0;
    for (let i = 0; i < voice.length; i += 1) d = Math.max(d, Math.abs(copy.audio[i] - refAudio[i]));
    worst = Math.max(worst, d);
    if (p.incremental) { incr += 1; incMs = Math.max(incMs, ms); }
    log.push(`${name}: ${p.incremental ? 'incremental' : 'whole'} ${ms.toFixed(0)} ms, Δ ${d.toExponential(1)}`);
  }
  row('incremental preview laid over the copy = a full preview of the same edits (6 steps, largest sample difference)', worst, '', `≤ 1e-6; ${log.join('; ')}`, worst <= 1e-6 && incr >= 3);
  row('incremental preview of a one-note change (slowest of the incremental steps, Node)', incMs, 'ms', `< a whole-take preview (${fullMs.toFixed(0)} ms for ${(voice.length / SR).toFixed(1)} s)`, incr >= 3 && incMs < fullMs);

  /* Keys. */
  const k = (key, o = {}) => m.actionOf({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
  const keys = [
    [k('z', { ctrlKey: true }), 'undo'], [k('Z', { ctrlKey: true, shiftKey: true }), 'redo'], [k('y', { ctrlKey: true }), 'redo'],
    [k(' '), 'play'], [k('b'), 'ab'], [k('2'), 'tool:center'], [k('0'), 'tool:region'], [k('ArrowUp'), 'nudge:pitch:1'],
    [k('ArrowUp', { shiftKey: true }), 'nudge:pitch:10'], [k('ArrowLeft'), 'nudge:time:-1'], [k('Enter'), 'accept'], [k('Enter', { shiftKey: true }), 'reject'],
    [k('?'), 'help'], [k(']'), 'zoom:pitch:1'], [k('-'), 'zoom:time:-1'], [k('a', { altKey: true }), 'none']
  ];
  const said = (a) => (a === null ? 'none' : a.kind === 'tool' ? `tool:${a.tool}` : a.kind === 'nudge' ? `nudge:${a.axis}:${a.step}` : a.kind === 'zoom' ? `zoom:${a.axis}:${a.steps}` : a.kind);
  const keyOk = keys.filter(([a, want]) => said(a) === want).length;
  row('keys → actions (undo/redo, play, A/B, tools, nudges, accept/reject, help, zoom)', `${keyOk}/${keys.length}`, '', 'all', keyOk === keys.length);

  /* The pitch tool's snap. */
  const snaps = [
    [m.snapCents(6922, 6900, 'target', false), 6900], [m.snapCents(6962, 6900, 'target', false), 7000], [m.snapCents(6962.37, 6900, 'cents', false), 6962],
    [m.snapCents(6962.37, 6900, 'target', true), 6962.4]
  ];
  const snapOk = snaps.filter(([a, b]) => Math.abs(a - b) < 1e-9).length;
  const d = { tool: 'center', notes: [{ id: 'n1', edit: undefined, center: 6880, target: 6900, writtenStart: null, writtenEnd: null, start: 1, end: 2 }], primary: 'n1', part: 'onset' };
  const up = m.dragPatches(d, 0, -14, 100, 14, { alt: false, shift: false }, 'target').patches.get('n1')?.centerOffsetCents;
  const free = m.dragPatches(d, 0, -5, 100, 14, { alt: true, shift: false }, 'target').patches.get('n1')?.centerOffsetCents;
  row('pitch tool: snap to the target (±30 ct), else the semitone; whole cents; Alt free', `${snapOk}/${snaps.length}; drag 1 st → ${up} ct, Alt 5 px → ${free} ct`, '', '4/4; +120 (lands on 7000); +35.7', snapOk === snaps.length && up === 120 && Math.abs(free - 35.7) < 0.05);

  /* What is heard: every state of a take's sound, on A and on B. */
  const S = (state, coming = false) => ({ untouched: false, state, tier: 'B', coming });
  const heard = [[m.UNTOUCHED, 'untouched', 'untouched'], [S('loading', true), 'original', 'loading'], [S('quick', true), 'original', 'quick'], [S('quick'), 'original', 'quickOnly'], [S('final'), 'original', 'final'], [S('failed'), 'original', 'failed']];
  const heardOk = heard.filter(([s, a, b]) => m.heardOf(s, true) === a && m.heardOf(s, false) === b).length;
  row('"you hear": original, untouched, being computed, quick, final, failed — on A and on B', `${heardOk}/${heard.length}`, '', 'all', heardOk === heard.length);

  /* Why a take plays a phrase. */
  const asp = (pitch, missing = 100) => ({ pitch, timing: 80, stability: 80, noise: 80, clipping: 100, missing });
  const ps = (score, a, miss = []) => ({ score, aspects: a, missing: miss });
  const phs = [0, 1, 2, 3, 4].map((i) => ({ from: i * 2, to: i * 2 + 1.5, targets: [i] }));
  const sA = { phrases: [ps(90, asp(95)), ps(70, asp(60)), ps(80, asp(80)), ps(60, asp(70, 50), [3]), ps(71, asp(70))] };
  const sB = { phrases: [ps(60, asp(40)), ps(74, asp(70)), ps(79, asp(80)), ps(65, asp(60)), ps(70, asp(70))] };
  const compA = (auto) => ({ auto, segments: [{ take: 'A', from: 0, to: 6.4, fadeMs: 10 }, { take: 'B', from: 6.4, to: 6.9, fadeMs: 10 }, { take: 'A', from: 6.9, to: 10, fadeMs: 10 }] });
  const rules = (list) => list.map((x) => x.rule).join(' ');
  const wa = m.whyPhrases(phs, [sA, sB], ['A', 'B'], compA(true), null), wh = m.whyPhrases(phs, [sA, sB], ['A', 'B'], compA(false), null), wn = m.whyPhrases(phs, [sA, sB], ['A', 'B'], undefined, 'A');
  row('why this take: best, kept to save a cut, near, patched; by hand; nothing chosen', rules(wa), '', `best steady near patched near; by hand: ${rules(wh)}; no comp: ${rules(wn)}; gains ${wa[0].gains}, patch ${wa[3].patches}`,
    rules(wa) === 'best steady near patched near' && rules(wh) === 'best hand near hand near' && rules(wn) === 'whole whole whole whole whole' && wa[0].gains[0] === 'pitch' && wa[3].patches[0] === 'B' && wa[1].margin === -4);

  /* What is open where the take is heard, and what was changed. */
  const all = analysis.suggestions, none = { accepted: [], rejected: [] };
  const whole = m.openHints(all, 0, 'A', [{ take: 'A', from: 0, to: 99 }], none), half = m.openHints(all, 0, 'A', [{ take: 'A', from: 0, to: 5 }, { take: 'B', from: 5, to: 99 }], none);
  const size = (h) => h.clear.length + h.small.length + h.look.length;
  const inHalf = all.filter((s) => s.at <= 5.05).length;
  row('open suggestions: every one in one group; only where the take is heard', `${size(whole)} / ${size(half)}`, '', `${all.length} / ${inHalf}; clear ${whole.clear.length}, small ${whole.small.length}, for the ear ${whole.look.length}`, size(whole) === all.length && size(half) === inHalf && inHalf < all.length && whole.clear.every((s) => s.edit !== null || s.region !== undefined));
  const did = m.accept({ edits: m.EMPTY_EDITS, ...none }, all, { by: 'ids', ids: whole.clear.map((s) => s.id) });
  const hand = m.setNoteEdit(did.edits, pick(0), { gainDb: -2 });
  const ch = m.changesOf(analysis, hand, all, did.accepted);
  const pitchLines = ch.flatMap((c) => c.lines.filter((l) => l.field === 'centerOffsetCents' && l.before !== null));
  row('changes: every corrected note a row, with where it comes from; the pitch nearer to the note after than before', ch.length, 'rows', `≥ 2; sources ${ch.map((c) => c.source).join(' ')}; ${pitchLines.map((l) => `${l.before.toFixed(0)}→${l.after.toFixed(0)} ct`).join(', ')}`,
    ch.length >= 2 && ch.filter((c) => c.source === 'hand').length === 1 && ch.filter((c) => c.source === 'sugg').every((c) => c.suggestions.length > 0) && pitchLines.length > 0 && pitchLines.every((l) => Math.abs(l.after) < Math.abs(l.before)));

  /* Comp: a phrase from take B, then its border moved. */
  const takes = new Map([['A', { at: 0, samples: 10 * SR, sampleRate: SR }], ['B', { at: 0, samples: 10 * SR, sampleRate: SR }]]);
  const comp = m.pickForPhrase({ active: 'A' }, takes, 'B', { from: 3, to: 6 });
  const moved = m.moveBorder(comp, 0, 2.5);
  const segs = comp.segments.map((s) => `${s.take}:${s.from}-${s.to}`).join(' ');
  row('comp: a phrase taken from another take; its border dragged', segs, '', `A:0-3 B:3-6 A:6-10; moved → ${moved.segments.map((s) => `${s.take}:${s.from}-${s.to}`).join(' ')}`, segs === 'A:0-3 B:3-6 A:6-10' && moved.segments[0].to === 2.5 && moved.segments[1].from === 2.5);
}

/* -- Edge: the page ----------------------------------------------------------------------------------------------------------- */

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { createSession, updateTrack } from '${app}cantorium/store/sessions';
import { saveTake } from '${app}cantorium/store/takes';
import { studioIndex } from '${app}cantorium/store/docs';
import { synthVoice } from '${app}cantorium/bench/synthVoice';
import { analyseTake, takeAudio } from '${app}cantorium/analysis/client';
import { EditMode } from '${app}cantorium/ui/edit/EditMode';
import { UiHosts } from '${app}ui/dialogs';
import { transportOf } from '${app}cantorium/ui/session/transport';
import { GUTTER, RULER, layoutOf } from '${app}cantorium/ui/edit/view';

/* The output, recorded: every AudioContext at 48 kHz, its destination a gain that also feeds a recorder. */
const Base = window.AudioContext;
const tap = { on: false, chunks: [] };
const REC = URL.createObjectURL(new Blob([
  "class Rec extends AudioWorkletProcessor { process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; } }\\n" +
  "registerProcessor('rec-tap', Rec);"
], { type: 'text/javascript' }));
class TapContext extends Base {
  constructor(o) {
    super({ ...(o ?? {}), sampleRate: ${SR} });
    const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get.call(this);
    const dest = this.createGain();
    dest.connect(real);
    this.__dest = dest;
    /* The recorder runs on the audio thread and posts every block: nothing is lost while the page is busy. */
    this.__rec = this.audioWorklet.addModule(REC).then(() => {
      const node = new AudioWorkletNode(this, 'rec-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = (e) => { if (tap.on) tap.chunks.push(e.data); };
      dest.connect(node);
      node.connect(real);
    });
  }
  get destination() { return this.__dest; }
}
window.AudioContext = TapContext;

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
const SR = ${SR};
const root = createRoot(document.getElementById('root'));
const libRow = (id, area) => ({ libraryId: id, areaId: area, epoch: 1, nameSealed: '', createdAt: '2026-12-25T00:00:00Z', updatedAt: '2026-12-25T00:00:00Z', entries: 0, published: 0, writes: true });
const me = { ring: {}, roles: [], person: {}, names: new Map() };
let studio = null, sessionId = '', ids = null, shown = null;

const melody = (base, detunes, shift = 0) => Array.from({ length: 10 }, (_, i) => ({
  midi: base + [0, 2, 4, 5, 7, 5, 4, 2, 0, 2][i], start: 0.5 + i * 1.2 + shift, end: 1.5 + i * 1.2 + shift,
  vowel: ['a', 'o', 'e', 'i', 'u'][i % 5], consonant: i % 2 === 0 ? 'm' : 't', detune: detunes[i] ?? 0
}));
const fit = (x, s) => { const y = new Float32Array(Math.round(s * SR)); y.set(x.subarray(0, Math.min(x.length, y.length))); return y; };
const clone = (x) => JSON.parse(JSON.stringify(x));

w.__t = {
  async setup() {
    const t0 = performance.now();
    const store = new FileStore('studio-ed', 'area-ed');
    const made = await createSession(store, { title: 'Ave verum (edit test)', mode: 'free', tracks: [
      { name: 'Sopran', role: 'lead' }, { name: 'Dubel', role: 'double' }, { name: 'Bas', role: 'bass' }] });
    sessionId = made.id;
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const opt = (seed, level) => ({ sr: SR, vibrato: { rate: 5.5, extent: 35 }, driftRange: 8, seed, tail: 0.5, noiseDb: -62, levelDb: level });
    const lead1 = fit(synthVoice(melody(67, [0, 28, 0, -24, 0, 0, 32, 0, -18, 0]), opt(1, -12)).audio, 13);
    const lead2 = fit(synthVoice(melody(67, [10, 0, -30, 0, 22, 0, 0, -12, 0, 26]), opt(5, -12)).audio, 13);
    const dbl = fit(synthVoice(melody(67, [0, 12, 0, -8, 0, 0, 10, 0, 0, 0], 0.045), opt(3, -13)).audio, 13);
    const bass = fit(synthVoice(Array.from({ length: 24 }, (_, i) => ({ midi: 48 + [0, 5, 7, 3][i % 4], start: 0.5 + i * 1.2, end: 1.4 + i * 1.2, vowel: 'o', consonant: 'm', detune: i % 5 === 2 ? 26 : 0 })), opt(4, -12)).audio, 30);
    const tk = async (track, channels) => (await saveTake(store, { session: made.id, track, channels: [channels], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device })).id;
    ids = { lead: made.tracks[0], double: made.tracks[1], bass: made.tracks[2] };
    ids.lead1 = await tk(ids.lead, lead1);
    ids.lead2 = await tk(ids.lead, lead2);
    ids.dbl = await tk(ids.double, dbl);
    ids.bassTake = await tk(ids.bass, bass);
    await updateTrack(store, ids.lead, { active: ids.lead1 });
    const errors = [], notes = [], suggestions = [];
    let analysed = 0;
    for (const id of [ids.lead1, ids.lead2, ids.dbl]) {
      try { const a = await analyseTake(store, id); analysed += 1; notes.push(a.align.notes.length); suggestions.push(a.suggestions.length); } catch (e) { errors.push(String(e).slice(0, 200)); }
    }
    studio = { library: { ...libRow('studio-ed', 'area-ed'), kind: 'studio', name: 'Studio of the test' }, store };
    return { ms: performance.now() - t0, analysed, errors, notes, suggestions, ids };
  },
  show(canWrite = true) {
    shown = createElement(EditMode, { me, studio, sessionId, trail: [], canWrite });
    root.render(createElement('div', { className: 'wk-root', id: 'frame' }, shown, createElement(UiHosts)));
    return true;
  },
  hide() { root.render(createElement('div', null)); return true; },
  dark(on) { document.documentElement.dataset.mode = on ? 'dark' : 'light'; return true; },
  blur() { document.activeElement?.blur?.(); return true; },
  rect(sel) { const e = document.querySelector(sel); if (e === null) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height }; },
  click(sel) { const e = document.querySelector(sel); if (e === null) return false; e.click(); return true; },
  clickText(sel, text) { const e = [...document.querySelectorAll(sel)].find((x) => (x.textContent ?? '').includes(text) && !x.disabled); if (e === undefined) return false; e.click(); return true; },
  range(sel, value) {
    const e = document.querySelector(sel); if (e === null) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(value));
    e.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  },
  choose(sel, value) {
    const e = document.querySelector(sel); if (e === null) return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, String(value));
    e.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  },
  text(sel) { return document.querySelector(sel)?.textContent ?? null; },
  has(sel) { return document.querySelector(sel) !== null; },
  count(sel) { return document.querySelectorAll(sel).length; },
  notes() { const m = /^(\\d+)/.exec(document.querySelector('.ct-ed-foot')?.textContent ?? ''); return m === null ? 0 : Number(m[1]); },
  canvas() {
    const c = document.querySelector('.ct-ed-stage canvas'); if (c === null) return null;
    const v = (c.dataset.view ?? '').split(',').map(Number);
    const r = c.getBoundingClientRect();
    return { frames: Number(c.dataset.frames ?? 0), drawMs: Number(c.dataset.drawMs ?? 0), tiles: c.dataset.tiles ?? '', cursor: c.dataset.cursor ?? '', t0: v[0], top: v[1], pps: v[2], pxs: v[3], left: r.left, topPx: r.top, w: r.width, h: r.height };
  },
  take(id) { const d = studioIndex(studio.store).takes.get(id)?.doc; return d === undefined ? null : clone({ edits: d.edits ?? null, accepted: d.accepted ?? [], rejected: d.rejected ?? [], aligned: d.aligned ?? null }); },
  track(id) { const d = studioIndex(studio.store).tracks.get(id)?.doc; return d === undefined ? null : clone(d); },
  /** A note of a take on screen: its centre (time middle, body pitch with its edit) in page pixels. */
  async note(takeId, k) {
    const a = await analyseTake(studio.store, takeId);
    const n = [...a.align.notes].sort((x, y) => x.start - y.start)[k];
    const sh = a.shapes.find((s) => s.id === n.id);
    const take = studioIndex(studio.store).takes.get(takeId).doc;
    const off = take.edits?.notes?.[n.id]?.centerOffsetCents ?? 0;
    const c = w.__t.canvas();
    const mid = take.at + (n.start + n.end) / 2;
    return { id: n.id, start: take.at + n.start, end: take.at + n.end, center: sh.center, x: c.left + GUTTER + (mid - c.t0) * c.pps, y: c.topPx + RULER + ((c.top - (sh.center + off)) / 100) * c.pxs, pxs: c.pxs, pps: c.pps };
  },
  /** Screen x of a session time, and the roll's top and bottom. */
  geometry(t, rows) {
    const c = w.__t.canvas();
    const L = layoutOf(c.w, c.h, rows);
    return { x: c.left + GUTTER + (t - c.t0) * c.pps, top: c.topPx + L.roll.y, bottom: c.topPx + L.roll.y + L.roll.h };
  },
  /** The lead put together from both takes: the first half from one, the second from the other. */
  async bothTakes() { await updateTrack(studio.store, ids.lead, { comp: { segments: [{ take: ids.lead1, from: 0, to: 6.4, fadeMs: 10 }, { take: ids.lead2, from: 6.4, to: 13, fadeMs: 10 }] } }); return true; },
  seek(t) { transportOf(sessionId).seek(t); return true; },
  playing() { return transportOf(sessionId).state().playing; },
  /** Play from \`from\` for \`seconds\` and record the output. */
  async record(from, seconds) {
    const tr = transportOf(sessionId);
    tr.stop();
    tr.seek(from);
    tap.chunks = [];
    /* Count the player's swaps while recording (a new corrected take or new pieces). */
    const driver = tr.drivers?.[tr.drivers.length - 1];
    let swaps = 0;
    if (driver !== undefined && driver.__counted !== true) {
      const restart = driver.restart;
      driver.restart = function () { w.__swaps = (w.__swaps ?? 0) + 1; return restart.call(this); };
      driver.__counted = true;
    }
    const swaps0 = w.__swaps ?? 0;
    const made = driver?.context?.();
    if (made?.__rec !== undefined) await made.__rec;
    tap.on = true;
    tr.play();
    /* Until the output holds that much sound — not by the wall clock: on a loaded machine the audio thread runs behind it, and a stop
       by the clock would fade inside the stretch compared. */
    const heard = () => tap.chunks.reduce((s, c) => s + c.length, 0) / SR;
    const until = async (sec) => { const t0 = performance.now(); while (heard() < sec && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50)); };
    await until(seconds / 2);
    /* What the player holds right now (its private state, read for the check). */
    const pl = tr.drivers?.[tr.drivers.length - 1];
    const state = { bypass: pl?.bypass, match: pl?.match, sides: (pl?.sides ?? []).map((x) => [x.take.slice(0, 4), x.orig.gain.value, x.corr === null ? null : x.corr.gain.value]), tracks: (pl?.tracks ?? []).map((t) => [t.audible, t.pieces.map((p) => p.take.slice(0, 4) + ' ' + p.from.toFixed(2) + '-' + p.to.toFixed(2)).join(',')]) };
    await until(seconds);
    tr.stop();
    await new Promise((r) => setTimeout(r, 200));
    tap.on = false;
    const len = tap.chunks.reduce((s, c) => s + c.length, 0);
    const rec = new Float32Array(len);
    let o = 0;
    for (const c of tap.chunks) { rec.set(c, o); o += c.length; }
    w.__rec = rec;
    let peak = 0;
    for (const v of rec) peak = Math.max(peak, Math.abs(v));
    swaps = (w.__swaps ?? 0) - swaps0;
    return { samples: len, peak, swaps, state: JSON.stringify(state) };
  },
  /** The last recording against the take's stored samples: aligned on an unedited stretch, then the largest difference in two stretches (s). */
  async compare(takeId, probe, inA, inB) {
    const orig = (await takeAudio(studio.store, takeId)).audio, rec = w.__rec;
    const p0 = Math.round(probe * SR), len = 2048;
    let shift = null;
    for (let j = 0; j + len < rec.length && shift === null; j += 1) {
      if (Math.abs(rec[j] - orig[p0]) > 1e-6) continue;
      let ok = true;
      for (let i = 1; i < len; i += 1) if (Math.abs(rec[j + i] - orig[p0 + i]) > 1e-6) { ok = false; break; }
      if (ok) shift = j - p0;
    }
    if (shift === null) return { shift: null };
    const diff = ([a, b]) => {
      let d = 0, n = 0, e = 0, at = -1, bad = 0, first = -1;
      for (let i = Math.round(a * SR); i < Math.round(b * SR); i += 1) {
        const r = rec[i + shift];
        if (r === undefined) continue;
        const x = Math.abs(r - orig[i]);
        if (x > d) { d = x; at = i / SR; }
        if (x > 1e-6) { bad += 1; if (first < 0) first = i / SR; }
        e += x * x; n += 1;
      }
      return { max: d, rms: n === 0 ? 0 : Math.sqrt(e / n), n, at, bad, first };
    };
    return { shift, a: diff(inA), b: diff(inB) };
  }
};
w.__ready = true;
`;

const DICTS = (fe, lang) => async () => {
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

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

/** A folder served over http (module workers need it). */
export function serve(dir) {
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

/** The page (`page` = its TSX text) with the dictionaries, and every worker built apart as Vite builds them. `record`: with the
 *  recorder's worklet and writer too. */
export async function buildPage(kit, dir, page, { record = false, mix = false, plugins = [] } = {}) {
  const fe = kit.FRONTEND;
  await mkdir(join(dir, 'out'), { recursive: true });
  await writeFile(join(dir, 'dicts.ts'), await DICTS(fe, 'en')());
  await writeFile(join(dir, 'page.tsx'), page);
  await writeFile(join(dir, 'entry.ts'), `import './dicts';\nimport './page';\n`);
  const common = {
    bundle: true, format: 'esm', platform: 'browser', logLevel: 'error', target: 'es2022', jsx: 'automatic',
    nodePaths: [join(fe, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.wasm': 'empty', '.onnx': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  };
  const assets = join(dir, 'assets.ts');
  if (record) await writeFile(assets, `export const captureWorklet = (): string => '/out/worklet.js';\nexport const makeWriter = (): Worker => new Worker('/out/writer.js', { type: 'module' });\n`);
  await build({
    ...common, entryPoints: { page: join(dir, 'entry.ts') }, outdir: join(dir, 'out'),
    plugins: [...plugins, ...(record ? [{ name: 'assets', setup(b) { b.onResolve({ filter: /\.\/engineAssets$/ }, () => ({ path: assets })); } }] : [])]
  });
  const workers = [['analysis.worker.ts', 'cantorium/analysis/analysis.worker.ts'], ['render.worker.ts', 'cantorium/analysis/render.worker.ts'], ['codec.worker.ts', 'cantorium/store/codec.worker.ts'],
    ...(mix ? [['mix.worker.ts', 'cantorium/analysis/mix.worker.ts']] : []),
    ...(record ? [['bleed.worker.ts', 'cantorium/ui/record/bleed.worker.ts'], ['worklet.js', 'cantorium/engine/capture.worklet.ts'], ['writer.js', 'cantorium/engine/writer.worker.ts']] : [])];
  for (const [name, src] of workers) await build({ ...common, entryPoints: [join(kit.APP, src)], outfile: join(dir, 'out', name) });
  await writeFile(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/out/page.css"><style>body{margin:0}#frame{min-height:100vh;padding:16px;box-sizing:border-box}</style></head><body><div id="root"></div><script type="module" src="/out/page.js"></script></body></html>');
}

const VK = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Escape: 27, Enter: 13, ' ': 32, Delete: 46 };

/** A key with modifiers (CDP), as the window's keydown sees it. */
export async function press(b, key, mods = {}) {
  const modifiers = (mods.alt ? 1 : 0) | (mods.ctrl ? 2 : 0) | (mods.shift ? 8 : 0);
  const vk = VK[key] ?? key.toUpperCase().charCodeAt(0);
  const code = key.length > 1 ? key : /[a-z]/i.test(key) ? `Key${key.toUpperCase()}` : /[0-9]/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : '';
  const text = key.length === 1 && !mods.ctrl ? { text: key, unmodifiedText: key } : {};
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, windowsVirtualKeyCode: vk, ...text });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode: vk });
  await sleep(60);
}

/** A mouse drag from (x0, y0) to (x1, y1) in steps, with modifiers. */
async function dragTo(b, x0, y0, x1, y1, mods = {}) {
  const modifiers = (mods.alt ? 1 : 0) | (mods.ctrl ? 2 : 0) | (mods.shift ? 8 : 0);
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, modifiers, pointerType: 'mouse' });
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1, modifiers, pointerType: 'mouse' });
  for (let i = 1; i <= 8; i += 1) {
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8, button: 'left', buttons: 1, modifiers, pointerType: 'mouse' });
    await sleep(16);
  }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1, modifiers, pointerType: 'mouse' });
  await sleep(80);
}

export async function run(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  try { await nodeRows(kit, (n, v, u, l, ok) => row(`ui-edit: ${n}`, v, u, l, ok)); } catch (e) { row('ui-edit: editor logic in Node', 'broken', '', String(e?.stack ?? e).slice(0, 300), false); }
  if (process.env.NO_BROWSER === '1') { row('ui-edit: the editor in Edge', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  if (findBrowser() === null) { row('ui-edit: the editor in Edge: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }

  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-edit');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-edit-page-'));
  let browser = null, server = null;
  const r = (name, value, unit, limit, ok) => row(`ui-edit Edge: ${name}`, value, unit, limit, ok);
  try {
    await buildPage(kit, dir, PAGE(kit.APP));
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1440, height: 900 });
    const b = browser;
    const go = async (query = '') => { await b.send('Page.navigate', { url: `${served.url}${query}` }); return b.until('window.__ready === true', 30000); };
    const shot = async (name, wd, ht, dark) => {
      await b.size(wd, ht, wd < 600);
      await b.eval(`__t.dark(${dark})`);
      await sleep(500);
      await b.shot(join(shots, `${name}-${wd}-${dark ? 'dark' : 'light'}.png`));
    };
    const tap = async (sel) => { const p = await b.eval(`__t.rect(${JSON.stringify(sel)})`); if (p == null) return false; await b.click(p.x, p.y); return true; };
    const take = (id) => b.eval(`__t.take(${JSON.stringify(id)})`);
    const editedCount = (tk) => Object.keys(tk?.edits?.notes ?? {}).length;
    const keys = async (...list) => { await b.eval('__t.blur()'); for (const [k, m] of list) await press(b, k, m); };

    if (!(await go('?lang=en'))) throw new Error(`page did not load: ${b.problems.slice(-3).join(' | ')}`);
    const setup = await b.eval('__t.setup()');
    const ids = setup?.ids ?? {};
    r('studio in memory: 3 tracks, 3 of 4 takes analysed by the analysis worker first', setup?.analysed ?? 0, 'takes', `3; notes ${setup?.notes?.join('/')}, suggestions ${setup?.suggestions?.join('/')}; ${((setup?.ms ?? 0) / 1000).toFixed(1)} s ${setup?.errors?.[0] ?? ''}`, setup?.analysed === 3);

    /* -- open; the fourth take analysed when the editor asks, its progress per stage ------------------------------------------ */
    const t0 = Date.now();
    await b.eval('__t.show()');
    const drawn = await b.until(`__t.notes() > 0 && (__t.canvas()?.frames ?? 0) > 0`, 30000);
    r('Edycja opens: the roll drawn, the notes counted', (Date.now() - t0) / 1000, 's', `≤ 5 s; ${await b.eval('__t.notes()')} notes, ${await b.eval('__t.canvas()?.frames')} frames`, drawn && Date.now() - t0 <= 5000);
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.bass)}] .ct-ed-track-name')`);
    const stages = new Set();
    const stageOf = (s) => { if (s) stages.add(s.replace(/\s*\(\d+ %\).*$/, '').replace(/^Analysing the take: /, '')); };
    const tb = Date.now();
    /* Every stage the page shows, however short: a look from here every 0.1 s misses them on a quick machine. */
    await b.eval(`(() => { const seen = window.__stages = []; const look = () => { const s = document.querySelector('[data-analysis]')?.textContent?.trim(); if (s && seen.at(-1) !== s) seen.push(s); }; new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true }); look(); return true; })()`);
    /* Leave while it runs and come back: the analysis went on, and the editor says at once where it is (it once joined a stopped one: "waiting 0 %"). */
    await b.until(`__t.has('[data-analysis="running"]')`, 10000);
    await sleep(500);
    const beforeLeave = await b.eval(`__t.text('[data-analysis]')`);
    await b.eval('__t.hide()');
    await sleep(300);
    await b.eval('__t.show()');
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.bass)}] .ct-ed-track-name')`);
    const rejoined = await b.until(`__t.has('[data-analysis="running"]') || (__t.notes() > 0 && !__t.has('[data-analysis]'))`, 1500);
    const afterLeave = await b.eval(`__t.text('[data-analysis]')`);
    stageOf(beforeLeave); stageOf(afterLeave);
    const pctOf = (s) => Number(/(\d+) %/.exec(s ?? '')?.[1] ?? 100);
    r('left while a take is analysed and opened again: it goes on where it was', `${pctOf(beforeLeave)} % → ${pctOf(afterLeave)} %`, '', `not back to the start; "${beforeLeave}" → "${afterLeave ?? 'ready'}"`, rejoined && pctOf(afterLeave) >= pctOf(beforeLeave));
    await shot('flow-running', 1440, 900, false);
    while (Date.now() - tb < 60000) {
      const s = await b.eval(`__t.text('[data-analysis]')`);
      stageOf(s);
      if (await b.eval('__t.notes() > 0 && !__t.has("[data-analysis]")')) break;
      await sleep(120);
    }
    for (const s of (await b.eval('window.__stages')) ?? []) stageOf(s);
    const bassNotes = await b.eval('__t.notes()');
    r('a take not analysed yet: analysed when the editor asks, progress shown per stage', stages.size, 'stages seen', `≥ 2 (${[...stages].join(' → ')}); then ${bassNotes} notes in ${((Date.now() - tb) / 1000).toFixed(1)} s`, stages.size >= 2 && bassNotes > 0);
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.lead)}] .ct-ed-track-name')`);
    const steps = () => b.eval(`[...document.querySelectorAll('.ct-ed-step')].map((e) => e.dataset.state).join(' ')`);
    const hear = () => b.eval(`document.querySelector('.ct-ed-hear')?.dataset.hear ?? null`);
    await b.until(`__t.notes() > 0 && document.querySelector('[data-step="2"]')?.dataset.state === 'open' && !document.querySelector('[data-act="flow-auto"]')?.disabled`, 20000);
    await b.eval('__t.seek(1)');
    await sleep(200);
    r('the overview first: takes measured, the choice open, corrections open, nothing to compute', await steps(), '', `done open open later; heard: ${await hear()} — "${(await b.eval(`__t.text('.ct-ed-hear')`))?.slice(0, 110)}"`, (await steps()) === 'done open open later' && (await hear()) === 'untouched');
    await shot('flow', 1440, 900, false);
    await b.eval(`__t.click('[data-panel="sugg"]')`);
    await b.until(`__t.count('[data-sugg]') > 0`, 20000);

    /* -- suggestions: accept all, undo, redo; saved with the take ---------------------------------------------------------- */
    const nSugg = await b.eval(`__t.count('[data-sugg]')`);
    const kinds = await b.eval(`[...document.querySelectorAll('[data-kind]')].map((e) => e.dataset.kind).join(', ')`);
    r('suggestions panel: grouped by kind, with reason, size and confidence', nSugg, 'suggestions', `≥ 1; kinds ${kinds}; first: ${(await b.eval(`__t.text('[data-sugg]')`))?.slice(0, 90)}`, nSugg >= 1);
    await shot('edit', 1440, 900, false);
    await b.eval(`__t.clickText('.ct-ed-sg > .ct-ed-sg-tools button', 'Accept all')`);
    const ta = Date.now();
    const saved1 = await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.accepted?.length ?? 0) === ${nSugg} && !__t.has('[data-saving]')`, 10000);
    const t1 = await take(ids.lead1);
    r('accept all: the edits and the marks saved with the take', t1?.accepted?.length ?? 0, 'accepted', `= ${nSugg}; ${editedCount(t1)} notes edited; saved in ${((Date.now() - ta) / 1000).toFixed(1)} s`, saved1 && editedCount(t1) > 0);
    await keys(['z', { ctrl: true }]);
    const undone = await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.accepted?.length ?? 1) === 0 && Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length === 0 && !__t.has('[data-saving]')`, 10000);
    await keys(['z', { ctrl: true, shift: true }]);
    const redone = await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.accepted?.length ?? 0) === ${nSugg} && !__t.has('[data-saving]')`, 10000);
    r('Ctrl+Z takes the acceptance back (edits and marks), Ctrl+Shift+Z brings it again — both saved', `${undone ? 'undone' : 'not undone'} / ${redone ? 'redone' : 'not redone'}`, '', 'undone / redone', undone && redone);
    await keys(['z', { ctrl: true }]);
    await b.until(`Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length === 0 && !__t.has('[data-saving]')`, 10000);

    /* -- keys: select all, nudge -------------------------------------------------------------------------------------------- */
    await keys(['a', { ctrl: true }], ['ArrowUp'], ['ArrowUp'], ['ArrowUp'], ['ArrowUp', { shift: true }]);
    const nudged = await b.until(`(() => { const e = __t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}; const v = Object.values(e); return v.length === __t.notes() && v.every((x) => Math.abs((x.centerOffsetCents ?? 0) - 13) < 1e-6); })()`, 10000);
    const tn = await take(ids.lead1);
    r('Ctrl+A, ↑ ↑ ↑, Shift+↑: every note +13 ct, saved', editedCount(tn), 'notes', `all ${await b.eval('__t.notes()')} at +13 ct (${Object.values(tn?.edits?.notes ?? {})[0]?.centerOffsetCents} ct)`, nudged);
    await keys(['Escape'], ['z', { ctrl: true }], ['z', { ctrl: true }], ['z', { ctrl: true }], ['z', { ctrl: true }]);
    const clean = await b.until(`Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length === 0 && !__t.has('[data-saving]')`, 10000);
    r('four undos: back to the untouched take', clean ? 'untouched' : 'edits left', '', 'untouched', clean);

    /* -- the pitch tool: snap, then Alt ------------------------------------------------------------------------------------- */
    await keys(['2']);
    const toolOn = await b.eval(`document.querySelector('.ct-ed')?.dataset.tool`);
    const n3 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 3)`);
    await b.mouse('mouseMoved', n3.x, n3.y);
    await sleep(80);
    const cursor = (await b.eval('__t.canvas()'))?.cursor;
    await dragTo(b, n3.x, n3.y, n3.x, n3.y - n3.pxs);
    await b.until(`__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes?.[${JSON.stringify(n3.id)}] !== undefined && !__t.has('[data-saving]')`, 10000);
    const off3 = (await take(ids.lead1))?.edits?.notes?.[n3.id]?.centerOffsetCents ?? 0;
    const landed = n3.center + off3;
    const onSemi = Math.abs(landed / 100 - Math.round(landed / 100)) * 100;
    r('pitch tool (key 2), drag one semitone up: snapped onto the next semitone', off3, 'ct', `+50…+150, lands ${onSemi.toFixed(2)} ct from a semitone (≤ 0.15); tool ${toolOn}, cursor over the note "${cursor}"`, toolOn === 'center' && cursor === 'pitch' && off3 > 50 && off3 < 150 && onSemi <= 0.15);
    const n6 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 6)`);
    const want = 37;
    const c6a = await b.eval('__t.canvas()');
    await dragTo(b, n6.x, n6.y, n6.x, n6.y - (want / 100) * n6.pxs, { alt: true });
    const c6b = await b.eval('__t.canvas()');
    await b.until(`__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes?.[${JSON.stringify(n6.id)}] !== undefined && !__t.has('[data-saving]')`, 10000);
    const off6 = (await take(ids.lead1))?.edits?.notes?.[n6.id]?.centerOffsetCents ?? 0;
    const px = 100 / n6.pxs;
    r('pitch tool with Alt: free, no snap', off6, 'ct', `${want} ± ${(px + 0.2).toFixed(1)} (one pixel = ${px.toFixed(1)} ct); canvas top ${c6a?.topPx}→${c6b?.topPx}, view top ${c6a?.top}→${c6b?.top}`, Math.abs(off6 - want) <= px + 0.2);

    /* -- preview and final render --------------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-panel="render"]')`);
    const pv = await b.until(`document.querySelector('.ct-ed-render dd[data-state]')?.dataset.state === 'ready'`, 30000);
    const pvText = await b.eval(`__t.text('.ct-ed-render dd[data-state]')`);
    const pvMs = Number(/(\d+) ms/.exec(pvText ?? '')?.[1] ?? NaN);
    r('instant preview (tier A) of the last one-note change, in the render worker', pvMs, 'ms', `≤ 100 ms and incremental ("${pvText}")`, pv && /changed notes only/.test(pvText ?? '') && pvMs <= 100);
    await b.eval(`__t.clickText('.ct-ed-render button', 'Render now')`);
    const fin = await b.until(`document.querySelectorAll('.ct-ed-render dd[data-state]')[1]?.dataset.state === 'ready'`, 90000);
    const finText = await b.eval(`document.querySelectorAll('.ct-ed-render dd[data-state]')[1]?.textContent`);
    const finMs = Number(/(\d+) ms/.exec(finText ?? '')?.[1] ?? NaN);
    r('final render (background, tier B: tier C not installed here)', finMs, 'ms', `≤ 5000 for 13 s ("${finText}"); render panel: ${(await b.eval(`__t.text('.ct-ed-render')`))?.slice(0, 160)}`, fin && /tier B/.test(finText ?? '') && finMs <= 5000);
    await shot('render', 1440, 900, true);

    /* -- A/B at the output -------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.lead)}] .ct-ed-sm')`);
    await sleep(300);
    const n2 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 2)`);
    const from = Math.round((n2.start + 0.1) * SR) / SR;
    const probe = from + 0.25;
    const inEdited = [n3.start + 0.15, n3.end - 0.1];
    const ab = await b.eval(`__t.text('[data-act="ab"]')`);
    const hearB = await hear();
    await keys(['b']);
    const abOn = await b.eval(`document.querySelector('[data-act="ab"]')?.dataset.side`);
    const hearA = await hear();
    r('"you hear" follows A/B: the final quality on B, the original on A', `${hearB} → ${hearA}`, '', 'final → original', hearB === 'final' && hearA === 'original');
    const recA = await b.eval(`__t.record(${from}, 3.2)`);
    const cA = await b.eval(`__t.compare(${JSON.stringify(ids.lead1)}, ${probe}, [${from + 0.05}, ${from + 2.2}], [${inEdited[0]}, ${inEdited[1]}])`);
    await keys(['b']);
    await b.eval(`__t.clickText('.ct-ed-render .ui-switch-words', 'Same loudness')`);
    await sleep(200);
    const recB = await b.eval(`__t.record(${from}, 3.2)`);
    const cB = await b.eval(`__t.compare(${JSON.stringify(ids.lead1)}, ${probe}, [${from + 0.05}, ${n2.end - 0.05}], [${inEdited[0]}, ${inEdited[1]}])`);
    const dbA = cA?.shift == null ? NaN : cA.a.max === 0 ? -Infinity : 20 * Math.log10(cA.a.max);
    r('A/B: B pressed → the original at the output, sample for sample (largest difference over 2.1 s)', Number.isFinite(dbA) ? dbA : String(dbA), 'dBFS', `≤ −120 (exact); "${ab}" → side ${abOn}; ${recA?.samples} samples recorded, peak ${recA?.peak?.toFixed(3)}; ${recA?.swaps} swaps while recording; shift ${cA?.shift}; worst at ${cA?.a?.at?.toFixed(3)} s, ${cA?.a?.bad} samples differ from ${cA?.a?.first?.toFixed(3)} s`, cA?.shift != null && abOn === 'a' && (cA.a.max === 0 || dbA <= -120) && cA.a.n > 90000);
    const bEdited = cB?.b?.rms ?? 0, bOut = cB?.a?.max ?? 1;
    r('A/B: B again → the corrected take: differs inside the edited note, equal outside it', `${(20 * Math.log10(Math.max(1e-12, bEdited))).toFixed(1)} / ${(bOut === 0 ? '−∞' : (20 * Math.log10(bOut)).toFixed(1))}`, 'dB rms inside / max outside', `inside > −40, outside ≤ −120; ${recB?.samples} samples, ${recB?.swaps} swaps, shift ${cB?.shift}; matched loudness off for this one; outside: ${cB?.a?.bad} samples differ, worst at ${cB?.a?.at?.toFixed(3)} s`, cB?.shift != null && bEdited > 0.01 && (bOut === 0 || 20 * Math.log10(bOut) <= -120));
    /* A preview arriving while playing (a far note nudged): the new sound takes over on the same time line, no jump, no gap. */
    await keys(['1']);
    const n8 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 8)`);
    const recording = b.eval(`__t.record(${from}, 3.2)`);
    await sleep(700);
    await b.click(n8.x, n8.y);
    await keys(['ArrowUp', { shift: true }]);
    const recS = await recording;
    const cS = await b.eval(`__t.compare(${JSON.stringify(ids.lead1)}, ${probe}, [${from + 0.05}, ${n2.end - 0.05}], [${inEdited[0]}, ${inEdited[1]}])`);
    const sOut = cS?.a?.max ?? 1;
    r('a preview arriving while playing: taken over on the same time line (unedited stretch across the swap)', sOut === 0 ? '−∞' : 20 * Math.log10(sOut), 'dBFS', `≤ −100 (a 12 ms crossfade of equal samples), ≥ 1 swap while recording (${recS?.swaps}); shift ${cS?.shift}`, cS?.shift != null && (recS?.swaps ?? 0) >= 1 && (sOut === 0 || 20 * Math.log10(sOut) <= -100));
    await keys(['z', { ctrl: true }], ['Escape']);
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.lead)}] .ct-ed-sm')`);
    await b.eval(`__t.clickText('.ct-ed-render .ui-switch-words', 'Same loudness')`);

    /* -- split at the playhead, lasso ------------------------------------------------------------------------------------------- */
    await keys(['1']);
    const n5 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 5)`);
    await b.click(n5.x, n5.y);
    await b.eval(`__t.seek(${(n5.start + n5.end) / 2})`);
    await keys(['s']);
    const split = await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.edits?.splits ?? []).length === 1 && !__t.has('[data-saving]')`, 10000);
    const notesAfter = await b.eval('__t.notes()');
    await keys(['z', { ctrl: true }]);
    const unsplit = await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.edits?.splits ?? []).length === 0 && !__t.has('[data-saving]')`, 10000);
    r('S splits the selected note at the playhead (one note more), Ctrl+Z joins it again', notesAfter, 'notes', `one more than before; undone ${unsplit}`, split && unsplit);
    const n0 = await b.eval(`__t.note(${JSON.stringify(ids.lead1)}, 0)`);
    const gL = await b.eval(`__t.geometry(${n0.start - 0.2}, 2)`), gR = await b.eval(`__t.geometry(5.2, 2)`);
    await dragTo(b, gL.x, gL.top + 6, gR.x, gR.bottom - 4);
    await sleep(200);
    const lassoed = Number(await b.eval(`__t.text('[data-panel="note"] .wk-tab-n')`) ?? 0);
    r('lasso on empty ground selects the notes inside it', lassoed, 'notes', `4 (the first four, 0.3–5.2 s); from ${gL.x.toFixed(0)}, ${gL.top.toFixed(0)} to ${gR.x.toFixed(0)}, ${gR.bottom.toFixed(0)}, view ${JSON.stringify(await b.eval('(({ t0, top, pps, pxs, left, topPx, w, h }) => ({ t0, top, pps, pxs, left, topPx, w, h }))(__t.canvas())'))}, notes ${JSON.stringify(await b.eval(`Promise.all([0, 1, 2, 3, 4].map((k) => __t.note(${JSON.stringify(ids.lead1)}, k))).then((l) => l.map((n) => [n.start, n.end, n.x, n.y].map((x) => Math.round(x * 10) / 10)))`))}`, lassoed === 4);
    await b.eval(`__t.click('[data-panel="note"]')`);
    await sleep(300);
    const fields = await b.eval(`__t.count('.ct-ed-panel [data-field]')`);
    r('note panel for the selection: the values as numbers', fields, 'fields', '≥ 8', fields >= 8);
    await shot('note', 1440, 900, false);
    await keys(['Escape']);

    /* -- macros -------------------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-panel="macro"]')`);
    await b.until(`__t.has('[data-macro="center"] input')`, 10000);
    const before = editedCount(await take(ids.lead1));
    await b.eval(`__t.range('[data-macro="center"] input', 1)`);
    await sleep(200);
    const effect = await b.eval(`__t.text('[data-macro="center"] .ct-ed-macro-effect')`);
    await b.eval(`__t.clickText('.ct-ed-macros button', 'Apply to the take')`);
    const macroOk = await b.until(`Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length > ${before} && !__t.has('[data-saving]')`, 10000);
    const afterMacro = editedCount(await take(ids.lead1));
    await keys(['z', { ctrl: true }]);
    const macroUndo = await b.until(`Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length === ${before} && !__t.has('[data-saving]')`, 10000);
    r('macro "center" at 100 %: the affected notes shown, applied in one step, one undo takes it back', afterMacro, 'notes edited', `> ${before}; "${effect}"; undone ${macroUndo}`, macroOk && macroUndo && /\d/.test(effect ?? ''));
    await shot('macro', 1440, 900, true);

    /* -- takes and Auto-comp ------------------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-panel="takes"]')`);
    const table = await b.until(`__t.has('.ct-ed-comp-table tbody tr')`, 30000);
    const phrases = await b.eval(`__t.count('.ct-ed-comp-table tbody tr:not(.ct-ed-why)')`);
    await b.eval(`__t.clickText('.ct-ed-takes button', 'Auto-comp')`);
    const comped = await b.until(`(__t.track(${JSON.stringify(ids.lead)})?.comp?.segments?.length ?? 0) > 0`, 30000);
    const comp = (await b.eval(`__t.track(${JSON.stringify(ids.lead)})`))?.comp;
    r('takes scored per phrase; Auto-comp written to the track', comp?.segments?.length ?? 0, 'segments', `≥ 1; ${phrases} phrases in the table; ${comp?.segments?.map((s) => `${s.take === ids.lead1 ? '1' : '2'}:${s.from.toFixed(1)}–${s.to.toFixed(1)}`).join(' ')}`, table && comped);
    await shot('takes', 1440, 900, false);

    /* -- why, the overview's one press over every take of the comp, the changes, one take alone -------------------------------- */
    const whys = await b.eval(`[...document.querySelectorAll('.ct-ed-why')].map((e) => e.dataset.why)`);
    r('under every phrase: why this take plays it', whys?.length ?? 0, 'phrases', `= ${phrases}, each with a reason (${whys?.join(' ')}); "${(await b.eval(`__t.text('.ct-ed-why-text')`))?.slice(0, 120)}"`, whys?.length === phrases && whys.every((x) => x !== '' && x !== 'none'));
    await b.eval(`__t.seek(9)`);
    await b.eval(`__t.click('.ct-ed-why-play [data-listen=${JSON.stringify(ids.lead2)}]')`);
    const alone = await b.until(`__t.playing() && /alone/.test(__t.text('.ct-ed-hear') ?? '') && /Take 2/.test(__t.text('.ct-ed-hear') ?? '')`, 5000);
    const ended = await b.until(`!__t.playing() && !/alone/.test(__t.text('.ct-ed-hear') ?? '')`, 25000);
    r('a phrase in one take alone: it plays, the line says so, it ends by itself and the whole voice is back', `${alone ? 'played' : 'not played'} / ${ended ? 'ended' : 'not ended'}`, '', 'played / ended', alone && ended);
    await b.eval(`__t.click('[data-panel="flow"]')`);
    await b.eval('__t.bothTakes()');
    const used = [ids.lead1, ids.lead2];
    await b.until(`document.querySelectorAll('[data-flow-hints]').length === 2 && __t.has('[data-act="flow-clear"]')`, 5000);
    const nBefore = await Promise.all(used.map(async (id) => (await take(id))?.accepted?.length ?? 0));
    const clearText = await b.eval(`__t.text('[data-act="flow-clear"]')`);
    await b.eval(`__t.click('[data-act="flow-clear"]')`);
    const flowDone = await b.until(`!__t.has('[data-act="flow-clear"]') && document.querySelector('[data-step="4"]')?.dataset.state === 'done' && !__t.has('[data-saving]')`, 60000);
    const nAfter = await Promise.all(used.map(async (id) => (await take(id))?.accepted?.length ?? 0));
    const sounds = await b.eval(`[...document.querySelectorAll('[data-flow-sound]')].map((e) => e.dataset.heard).join(' ')`);
    r('"accept the clear corrections": in every take the comp plays, then all of it in final quality', `${nBefore.join('/')} → ${nAfter.join('/')}`, 'accepted per take', `more in both; "${clearText?.slice(0, 40)}"; steps ${await steps()}; sound ${sounds}`, flowDone && nAfter.every((x, i) => x > nBefore[i]) && sounds.split(' ').every((x) => x === 'final' || x === 'untouched'));
    await shot('flow-done', 1440, 900, false);
    await b.eval(`__t.clickText('.ui-toast-act', 'Undo')`);
    const backAll = await b.until(`${JSON.stringify(used)}.every((id, i) => (__t.take(id)?.accepted?.length ?? -1) === ${JSON.stringify(nBefore)}[i]) && !__t.has('[data-saving]')`, 10000);
    r('one "Undo" takes them back in every take', backAll ? 'back' : 'not back', '', 'as before', backAll);
    await b.until(`__t.has('[data-act="flow-clear"]')`, 5000);
    await b.eval(`__t.click('[data-act="flow-clear"]')`);
    await b.until(`!__t.has('[data-act="flow-clear"]') && !__t.has('[data-saving]')`, 20000);
    await b.eval(`__t.click('[data-panel="changes"]')`);
    await b.until(`__t.count('[data-change]') > 0`, 5000);
    const nCh = await b.eval(`__t.count('[data-change]')`);
    const firstCh = await b.eval(`__t.text('[data-change]')`);
    await shot('changes', 1440, 900, true);
    await b.eval(`document.querySelector('[data-change] .ct-ed-sg-act button').click()`);
    const heardA = await b.until(`__t.playing() && document.querySelector('[data-act="ab"]')?.dataset.side === 'a'`, 5000);
    await b.until(`!__t.playing()`, 10000);
    await b.eval(`document.querySelectorAll('[data-change] .ct-ed-sg-act button')[1].click()`);
    const heardB = await b.until(`__t.playing() && document.querySelector('[data-act="ab"]')?.dataset.side === 'b'`, 5000);
    await b.until(`!__t.playing()`, 10000);
    await b.eval(`document.querySelector('[data-change] .ct-ed-sg-act .wk-icon-btn').click()`);
    const oneLess = await b.until(`__t.count('[data-change]') === ${nCh - 1} && !__t.has('[data-saving]')`, 10000);
    r('changes: a row per correction, before → after; A and B play the place; one taken back', nCh, 'rows', `≥ 1; "${firstCh?.slice(0, 120)}"; A ${heardA}, B ${heardB}, one less ${oneLess}`, nCh >= 1 && /→/.test(firstCh ?? '') && heardA && heardB && oneLess);

    /* -- the double fitted to its guide ------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.double)}] .ct-ed-track-name')`);
    await b.until(`__t.has('[data-panel="double"]') && __t.notes() > 0`, 20000);
    await b.eval(`__t.click('[data-panel="double"]')`);
    await b.until(`__t.has('.ct-ed-double select')`, 5000);
    await b.eval(`__t.choose('.ct-ed-double select', ${JSON.stringify(ids.lead)})`);
    await b.until(`__t.track(${JSON.stringify(ids.double)})?.guide?.track === ${JSON.stringify(ids.lead)}`, 10000);
    await sleep(300);
    await b.eval(`__t.clickText('.ct-ed-double button', 'Fit to the guide')`);
    const fitted = await b.until(`__t.take(${JSON.stringify(ids.dbl)})?.edits?.warp !== undefined && __t.take(${JSON.stringify(ids.dbl)})?.aligned === true && !__t.has('[data-saving]')`, 60000);
    const warp = (await take(ids.dbl))?.edits?.warp;
    await shot('double', 1440, 900, true);
    await b.eval(`__t.blur()`);
    await keys(['z', { ctrl: true }]);
    const unwarped = await b.until(`__t.take(${JSON.stringify(ids.dbl)})?.edits?.warp === undefined && !__t.has('[data-saving]')`, 10000);
    r('"Fit to the guide": the double warped onto the lead (withWarp), undoable', warp?.points?.length ?? (warp === undefined ? 0 : 'kept'), 'warp points', `> 0; aligned true; undone ${unwarped}`, fitted && unwarped);

    /* -- undo after a reload ------------------------------------------------------------------------------------------------ */
    await b.eval(`__t.click('[data-track=${JSON.stringify(ids.lead)}] .ct-ed-track-name')`);
    await b.until(`__t.notes() > 0`, 10000);
    const kept = editedCount(await take(ids.lead1));
    await b.eval('__t.hide()');
    await sleep(300);
    await b.eval('__t.show()');
    const back = await b.until(`__t.notes() > 0 && __t.has('[data-act="undo"]:not(:disabled)')`, 20000);
    await b.eval(`__t.click('[data-act="undo"]')`);
    const after = await b.until(`Object.keys(__t.take(${JSON.stringify(ids.lead1)})?.edits?.notes ?? {}).length !== ${kept} && !__t.has('[data-saving]')`, 10000);
    r('undo survives leaving the editor (history kept with the take)', back && after ? 'yes' : 'no', '', `undo enabled after the reload and it works (${kept} → ${editedCount(await take(ids.lead1))} edited notes)`, back && after);
    await b.eval(`__t.click('[data-act="redo"]')`);
    await b.until(`!__t.has('[data-saving]')`, 10000);

    /* -- help sheet ----------------------------------------------------------------------------------------------------------- */
    await keys(['?']);
    const help = await b.until(`__t.has('[role="dialog"] .ct-ed-keys')`, 5000);
    const lines = await b.eval(`__t.count('[role="dialog"] .ct-ed-keys dt')`);
    await shot('help', 1440, 900, false);
    await keys(['Escape']);
    const closed = await b.until(`!__t.has('[role="dialog"]')`, 3000);
    r('? opens the shortcuts sheet, Esc closes it', lines, 'shortcuts', `≥ 20; closed ${closed}`, help && closed && lines >= 20);

    /* -- screenshots of the main view ------------------------------------------------------------------------------------- */
    await b.eval(`__t.click('[data-panel="sugg"]')`);
    await shot('edit', 1440, 900, true);

    /* -- phone ------------------------------------------------------------------------------------------------------------- */
    await b.size(390, 844, true);
    await sleep(800);
    await shot('flow', 390, 844, false);
    await b.eval(`__t.click('[data-panel="sugg"]')`);
    await sleep(300);
    const phone = await b.eval(`({ phone: document.querySelector('.ct-ed')?.dataset.phone, tools: __t.has('.ct-ed-tools'), note: __t.has('.ct-ed-phone'), tabs: __t.count('[data-panel]'), wide: document.documentElement.scrollWidth })`);
    const firstOpen = await b.eval(`[...document.querySelectorAll('[data-sugg]')].find((e) => !e.classList.contains('is-accepted') && !e.classList.contains('is-rejected'))?.dataset.sugg ?? null`);
    if (firstOpen !== null) await b.eval(`document.querySelector('[data-sugg=${JSON.stringify(firstOpen)}] .ct-ed-sg-act button').click()`);
    const acceptedPhone = firstOpen !== null && await b.until(`(__t.take(${JSON.stringify(ids.lead1)})?.accepted ?? []).includes(${JSON.stringify(firstOpen)}) && !__t.has('[data-saving]')`, 10000);
    r('phone (390 px): listen and accept, no tools, a calm note, no sideways scrolling', `${phone?.tabs} tabs, tools ${phone?.tools ? 'shown' : 'hidden'}`, '', `2 tabs (overview, suggestions), tools hidden, note shown, page ${phone?.wide} px ≤ 391, a suggestion accepted and saved (${acceptedPhone})`, phone?.phone === 'yes' && !phone.tools && phone.note && phone.tabs === 2 && phone.wide <= 391 && acceptedPhone);
    await shot('edit', 390, 844, false);
    await shot('edit', 390, 844, true);
    await b.size(1440, 900, false);

    /* -- read only --------------------------------------------------------------------------------------------------------- */
    await b.eval('__t.show(false)');
    /* Back from the phone size: wait until the editor has measured itself wide again (the phone layout has no tools at all). */
    await b.until(`__t.notes() > 0 && document.querySelector('.ct-ed')?.dataset.phone === 'no' && __t.count('.ct-ed-tool') > 0`, 10000);
    const ro = await b.eval(`({ tools: __t.count('.ct-ed-tool:not(:disabled)'), accept: __t.count('.ct-ed-sg-act'), note: __t.text('.ct-ed-status') })`);
    r('without write access: only the select tool, no accept buttons, a note says why', `${ro?.tools} tool, ${ro?.accept} accept buttons`, '', `1, 0; "${ro?.note}"`, ro?.tools === 1 && ro?.accept === 0 && /write access/.test(ro?.note ?? ''));

    /* -- Polish ------------------------------------------------------------------------------------------------------------- */
    await go('?lang=pl');
    await b.eval('__t.setup()');
    await b.eval('__t.show()');
    await b.until(`__t.notes() > 0`, 30000);
    const pl = await b.eval(`__t.text('.ct-ed-bar')`);
    r('the editor in Polish', /Odtwórz/.test(pl ?? '') && /Pętla/.test(pl ?? '') ? 'yes' : 'no', '', `Odtwórz, Pętla (${(pl ?? '').slice(0, 70)})`, /Odtwórz/.test(pl ?? '') && /Pętla/.test(pl ?? ''));
    await shot('edit-pl', 1440, 900, false);
    await go('?lang=de');
    await b.eval('__t.setup()');
    await b.eval('__t.show()');
    await b.until(`__t.notes() > 0 && !document.querySelector('[data-act="flow-auto"]')?.disabled`, 30000);
    await b.eval('__t.seek(1)');
    await shot('flow-de', 1440, 900, false);
    await b.eval(`__t.click('[data-act="flow-auto"]')`);
    await b.until(`document.querySelector('[data-step="2"]')?.dataset.state === 'done'`, 20000);
    await b.eval(`__t.click('[data-panel="takes"]')`);
    await sleep(500);
    await b.eval(`document.querySelector('.ct-ed-comp')?.scrollIntoView()`);
    await shot('takes-de', 1440, 900, false);

    const probs = b.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(p));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 300), probs.length === 0);
    r('screenshots', shots, '', 'information', null);
  } catch (e) {
    r('the editor in Edge', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
