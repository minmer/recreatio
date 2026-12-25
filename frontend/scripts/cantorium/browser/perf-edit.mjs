/**
 * 2026-12-25 — THE EDITOR'S FRAME TIMES (area `perf`, agent "ui-edit"; documentation/CANTORIUM.md §10 "60 fps with 8 tracks × 5 min"):
 * the real Edycja in headless Edge (software GL — SwiftShader, no hardware GPU) over a session of 8 tracks × 5 minutes, every take
 * analysed (one by the real analysis worker, timed; the other seven its copy moved by a few semitones, so each track has its own
 * notes on the roll). Then, one wheel event per frame dispatched on the canvas: zoom in, time scrolling, time zoom out and in, pitch
 * scrolling, pitch zoom, scrolling back — and per frame the FRAME TIME (the interval between frames: the target, p95 ≤ 16.7 ms), the
 * main thread's work (from the first frame callback to after the frame's paint on the page's thread) and the roll's own draw time
 * (`data-draw-ms`), overall and by gesture. Beside it: this browser's floor (a bare canvas of the roll's size filled every frame —
 * software GL composites a changed canvas no faster than that), an idle stretch (the machine's own jitter, other checks running) and a
 * short burst of real wheel input (CDP). NO_BROWSER=1 skips; the browser profile and the page folder are deleted at the end.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage, serve } from './ui-edit.mjs';

const AREA = 'perf';
const SR = 48000;
const MINUTES = 5;
const TRACKS = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** CPU time counters of the whole machine; with `since`, the busy share between the two readings. */
function busy(since) {
  const now = cpus().map((c) => ({ idle: c.times.idle, total: Object.values(c.times).reduce((a, b) => a + b, 0) }));
  if (since === undefined) return now;
  let idle = 0, total = 0;
  now.forEach((c, i) => { idle += c.idle - (since[i]?.idle ?? 0); total += c.total - (since[i]?.total ?? 0); });
  return total > 0 ? 1 - idle / total : NaN;
}

const PAGE = (app) => `
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import '${app}styles/base.css';
import '${app}ui/ui.css';
import { MemoryStore } from '${app}cogita/memoryBase';
import { createSession } from '${app}cantorium/store/sessions';
import { saveTake } from '${app}cantorium/store/takes';
import { saveAnalysis } from '${app}cantorium/store/analysisCache';
import { synthVoice } from '${app}cantorium/bench/synthVoice';
import { analyseTake } from '${app}cantorium/analysis/client';
import { EditMode } from '${app}cantorium/ui/edit/EditMode';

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
let studio = null, sessionId = '';
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? NaN : s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const sum = (xs) => ({ n: xs.length, p50: pct(xs, 0.5), p95: pct(xs, 0.95), max: xs.length === 0 ? NaN : Math.max(...xs) });

w.__t = {
  async setup(minutes, count) {
    const t0 = performance.now();
    const store = new FileStore('studio-perf', 'area-perf');
    const roles = ['lead', 'harmony', 'harmony', 'bass', 'double', 'extra', 'extra', 'harmony'];
    const made = await createSession(store, { title: 'Perf', mode: 'free', tracks: Array.from({ length: count }, (_, i) => ({ name: 'Voice ' + (i + 1), role: roles[i % roles.length] })) });
    sessionId = made.id;
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const seconds = minutes * 60, step = 1.25;
    const notes = [];
    for (let i = 0; 0.5 + i * step + 1 < seconds - 0.5; i += 1) {
      notes.push({ midi: 64 + [0, 2, 4, 5, 7, 9, 7, 5, 4, 2, 0, -1][i % 12] + (Math.floor(i / 24) % 3), start: 0.5 + i * step, end: 0.5 + i * step + (i % 7 === 6 ? 1.15 : 0.95),
        vowel: ['a', 'o', 'e', 'i', 'u'][i % 5], consonant: ['m', 't', 'l', 's'][i % 4], detune: [0, 18, -12, 0, 26, -22, 0, 8][i % 8] });
    }
    const ts = performance.now();
    const v = synthVoice(notes, { sr: SR, vibrato: { rate: 5.5, extent: 35 }, driftRange: 8, seed: 11, tail: 0.5, noiseDb: -62, levelDb: -12 }).audio;
    const audio = new Float32Array(seconds * SR);
    audio.set(v.subarray(0, Math.min(v.length, audio.length)));
    const synthMs = performance.now() - ts;
    const tsv = performance.now();
    const takes = [];
    for (const track of made.tracks) takes.push((await saveTake(store, { session: made.id, track, channels: [audio], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device })).id);
    const saveMs = performance.now() - tsv;
    const ta = performance.now();
    const a = await analyseTake(store, takes[0]);
    const analyseMs = performance.now() - ta;
    /* The other tracks: the same analysis a few semitones away (their own place on the roll; drawing costs the same). */
    const shifts = [0, -300, -500, -1200, 200, -700, -900, 400];
    for (let k = 1; k < takes.length; k += 1) {
      const d = shifts[k % shifts.length];
      await saveAnalysis(store, takes[k], { ...a, f0: { ...a.f0, cents: a.f0.cents.map((c) => c + d) }, shapes: a.shapes.map((s) => ({ ...s, center: s.center + d })) });
    }
    studio = { library: { ...libRow('studio-perf', 'area-perf'), kind: 'studio', name: 'Perf studio' }, store };
    return { ms: performance.now() - t0, synthMs, saveMs, analyseMs, notes: a.align.notes.length, frames: a.f0.cents.length, suggestions: a.suggestions.length };
  },
  show() { root.render(createElement('div', { className: 'wk-root', id: 'frame' }, createElement(EditMode, { me, studio, sessionId, trail: [], canWrite: true }))); return true; },
  ready() {
    const c = document.querySelector('.ct-ed-stage canvas');
    const foot = /^(\\d+)/.exec(document.querySelector('.ct-ed-foot')?.textContent ?? '');
    const status = document.querySelector('.ct-ed-status')?.textContent ?? '';
    return c !== null && foot !== null && Number(foot[1]) > 0 && !/analys/i.test(status);
  },
  canvas() { const c = document.querySelector('.ct-ed-stage canvas'); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, frames: Number(c.dataset.frames ?? 0), tiles: c.dataset.tiles ?? '' }; },
  /** The GPU the browser reports (software ones make the roll draw on CPU canvases, ui/edit/tiles.ts). */
  gpu() {
    const gl = document.createElement('canvas').getContext('webgl');
    if (gl === null) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info !== null ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  },
  /** Frame intervals while nothing happens (the machine's own jitter). */
  idle(ms) {
    return new Promise((resolve) => {
      const xs = []; let last = 0; const end = performance.now() + ms;
      const step = (t) => { if (last > 0) xs.push(t - last); last = t; if (performance.now() < end) requestAnimationFrame(step); else resolve(sum(xs)); };
      requestAnimationFrame(step);
    });
  },
  /**
   * One wheel event per frame by the plan (zoom in first, so that scrolling moves: the fitted view shows the whole session); per frame
   * the interval, the main thread's work and the roll's draw time, overall and by gesture.
   */
  run() {
    const c = document.querySelector('.ct-ed-stage canvas');
    const r = c.getBoundingClientRect();
    const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.3;
    const plan = [];
    const add = (name, n, f) => { for (let i = 0; i < n; i += 1) plan.push({ name, ...f(i) }); };
    add('zoom in', 12, () => ({ deltaY: -100, ctrlKey: true }));
    add('scroll', 100, () => ({ deltaY: 60, shiftKey: true }));
    add('zoom', 60, (i) => ({ deltaY: i % 20 < 10 ? 100 : -100, ctrlKey: true }));
    add('pitch scroll', 60, (i) => ({ deltaY: i % 30 < 15 ? 40 : -40 }));
    add('pitch zoom', 40, (i) => ({ deltaY: i % 20 < 10 ? -100 : 100, altKey: true }));
    add('scroll back', 100, () => ({ deltaY: -60, shiftKey: true }));
    const all = { iv: [], work: [], draw: [] }, by = {};
    const mc = new MessageChannel();
    let started = 0, i = 0, last = 0, cur = null, lastFrames = Number(c.dataset.frames ?? 0);
    mc.port1.onmessage = () => { const x = performance.now() - started; all.work.push(x); cur?.work.push(x); };
    return new Promise((resolve) => {
      const step = (t) => {
        started = performance.now();
        if (last > 0) { all.iv.push(t - last); cur?.iv.push(t - last); }
        last = t;
        const f = Number(c.dataset.frames ?? 0);
        if (f !== lastFrames) { const d = Number(c.dataset.drawMs ?? 0); all.draw.push(d); cur?.draw.push(d); lastFrames = f; }
        if (i >= plan.length) {
          const out = { intervals: sum(all.iv), work: sum(all.work), draw: sum(all.draw), slow: all.iv.filter((x) => x > 25).length, events: plan.length, by: {} };
          for (const [k, v] of Object.entries(by)) out.by[k] = { iv: sum(v.iv), work: sum(v.work), draw: sum(v.draw), painted: v.painted };
          setTimeout(() => resolve(out), 50);
          return;
        }
        const p = plan[i++];
        if (by[p.name] === undefined) by[p.name] = { iv: [], work: [], draw: [], painted: 0 };
        cur = by[p.name];
        cur.painted += Number((c.dataset.tiles ?? '0/0').split('/')[0]);
        /* Asked before the event, so next frame this callback runs before the roll's own draw: the work below includes it. */
        requestAnimationFrame(step);
        c.dispatchEvent(new WheelEvent('wheel', { deltaY: p.deltaY, deltaX: 0, shiftKey: !!p.shiftKey, ctrlKey: !!p.ctrlKey, altKey: !!p.altKey, clientX: cx, clientY: cy, bubbles: true, cancelable: true }));
        mc.port2.postMessage(0);
      };
      requestAnimationFrame(step);
    });
  },
  /** The floor of this browser: a bare canvas of the roll's size over it, filled anew every frame (no editor work at all). */
  async floor(n) {
    const real = document.querySelector('.ct-ed-stage canvas');
    const r = real.getBoundingClientRect();
    const c = document.createElement('canvas');
    c.width = Math.round(r.width * (window.devicePixelRatio || 1)); c.height = Math.round(r.height * (window.devicePixelRatio || 1));
    c.className = 'ct-ed-floor-probe';
    Object.assign(c.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    document.body.appendChild(c);
    const ctx = c.getContext('2d');
    const xs = [];
    await new Promise((resolve) => {
      let last = 0, k = 0;
      const step = (t) => {
        if (last > 0) xs.push(t - last);
        last = t;
        if (k++ >= n) { resolve(); return; }
        requestAnimationFrame(step);
        ctx.fillStyle = k % 2 === 0 ? '#f4f4f4' : '#f0f0f0';
        ctx.fillRect(0, 0, c.width, c.height);
      };
      requestAnimationFrame(step);
    });
    c.remove();
    return sum(xs);
  },
  /** Frame intervals recorded for \`ms\` (while the driver sends real input). */
  watch(ms) { return w.__t.idle(ms); }
};
w.__ready = true;
`;

export async function run(kit) {
  const rows = [];
  const r = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, `perf-edit: ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1') { r('editor frame times in Edge', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  if (findBrowser() === null) { r('editor frame times: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-perf-edit-page-'));
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP));
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1440, height: 900 });
    const b = browser;
    await b.send('Page.navigate', { url: `${served.url}?lang=en` });
    if (!(await b.until('window.__ready === true', 30000))) throw new Error(`page did not load: ${b.problems.slice(-3).join(' | ')}`);
    const setup = await b.eval(`__t.setup(${MINUTES}, ${TRACKS})`);
    r(`studio: ${TRACKS} tracks × ${MINUTES} min, one take analysed in the analysis worker`, (setup?.analyseMs ?? NaN) / 1000, 's', `information (§10: a 3-minute take ≤ 15 s, so ≈ 25 s for 5 min); ${setup?.notes} notes, ${setup?.frames} f0 frames, ${setup?.suggestions} suggestions; synth ${((setup?.synthMs ?? 0) / 1000).toFixed(1)} s, saving ${TRACKS} takes ${((setup?.saveMs ?? 0) / 1000).toFixed(1)} s`, null);
    const t0 = Date.now();
    await b.eval('__t.show()');
    const ready = await b.until('__t.ready()', 120000);
    await sleep(1500);
    const c0 = await b.eval('__t.canvas()');
    r(`Edycja open with ${TRACKS} analysed tracks`, (Date.now() - t0) / 1000, 's', `information; ${c0?.frames} frames drawn, tiles painted/scaled ${c0?.tiles}`, ready ? null : false);
    const idle = await b.eval('__t.idle(1500)');
    r('idle frame interval (the machine with the other checks running)', idle?.p95 ?? NaN, 'ms p95', `information; p50 ${idle?.p50?.toFixed(1)} ms, max ${idle?.max?.toFixed(1)} ms over ${idle?.n} frames; ${cpus().length} logical CPUs`, null);
    const gpu = String(await b.eval('__t.gpu()'));
    const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);
    r('the browser\'s GPU', soft ? 'software' : 'hardware', '', `information; ${gpu.slice(0, 120)} — ${soft ? 'so the roll draws on CPU canvases (an emulated GPU canvas measured 117 ms p50 per frame here)' : 'the roll draws on GPU canvases'}`, null);
    const floor = await b.eval('__t.floor(120)');
    const before = busy();
    const m = await b.eval('__t.run()');
    const load = busy(before);
    const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '—');
    r('the machine while measuring (this browser, the other agents\' checks and everything else)', Math.round(load * 100), '% of the CPUs busy', `information; ${cpus().length} logical CPUs — the frame times below are measured under this load`, null);
    r(`scrolling and zooming ${TRACKS} × ${MINUTES} min (one wheel event per frame): frame time`, m?.intervals?.p95 ?? NaN, 'ms p95', `≤ 16.7; p50 ${f1(m?.intervals?.p50)} ms, ${m?.slow} of ${m?.intervals?.n} frames over 25 ms; this browser's floor (a bare canvas of the roll's size filled every frame) p50 ${f1(floor?.p50)} / p95 ${f1(floor?.p95)} ms`, (m?.intervals?.p95 ?? Infinity) <= 16.7);
    r('the same: the editor\'s main-thread work per frame (event, roll draw, layout and paint on the page\'s thread)', m?.work?.p95 ?? NaN, 'ms p95', `≤ 16.7; p50 ${f1(m?.work?.p50)} ms, max ${f1(m?.work?.max)} ms over ${m?.work?.n} frames (${m?.events} events)`, (m?.work?.p95 ?? Infinity) <= 16.7);
    r('the same: the roll\'s own draw (tiles of the 7 dimmed tracks + the selected one live)', m?.draw?.p95 ?? NaN, 'ms p95', `information; p50 ${f1(m?.draw?.p50)} ms, max ${f1(m?.draw?.max)} ms over ${m?.draw?.n} draws`, null);
    const by = Object.entries(m?.by ?? {}).map(([k, x]) => `${k} ${f1(x.iv.p50)}/${f1(x.iv.p95)} (work ${f1(x.work.p95)}, draw ${f1(x.draw.p95)}, ${x.painted} tiles painted)`).join('; ');
    r('the same by gesture: frame time p50/p95 ms', Object.keys(m?.by ?? {}).length, 'gestures', `information; ${by}`, null);
    /* Real input: wheel events from the driver while the page records its frames. */
    const c = await b.eval('__t.canvas()');
    const watching = b.eval('__t.watch(2500)');
    for (let i = 0; i < 80; i += 1) {
      await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c.x + c.w / 2, y: c.y + c.h * 0.3, deltaX: 0, deltaY: i % 40 < 20 ? 80 : -80, modifiers: i % 2 === 0 ? 8 : 2 });
      await sleep(12);
    }
    const real = await watching;
    r('real wheel input (CDP, scroll and Ctrl-zoom alternating): frame interval', real?.p95 ?? NaN, 'ms p95', `information; p50 ${real?.p50?.toFixed(1)} ms, max ${real?.max?.toFixed(1)} ms over ${real?.n} frames`, null);
    const probs = b.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND|404/.test(p));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 300), probs.length === 0);
  } catch (e) {
    r('editor frame times in Edge', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
