/**
 * 2026-12-25 — THE RECORDING ENGINE IN A REAL BROWSER (area `browser`, documentation/CANTORIUM.md "Recording engine"): headless Edge
 * with a fake microphone that plays a WAV made here (a sung line from `synthVoice`), a small page served by a node `http` server
 * from a temp folder — once without and once with COOP/COEP, so both capture paths run (MessagePort, SharedArrayBuffer ring).
 * The input is opened 1.5 s before a take, as in the app (wizard, level meter): right after opening, the fake device's first
 * few hundred milliseconds sometimes do not follow the file (the browser's stream start, upstream of the engine):
 *
 *   record     5 s through getUserMedia → capture worklet → writer worker → OPFS chunks → the take; its length is exactly
 *              5 s × rate, and it matches the WAV sample for sample (correlation, also in every quarter second: nothing dropped);
 *   crash      the renderer is killed 3 s into a take; on reload the recovery finds the chunks in OPFS and rebuilds the take;
 *   idb        the IndexedDB fallback records and is found by the recovery;
 *   latency    an OfflineAudioContext loopback with a known delay of 1234 samples — straight, and through the capture worklet and
 *              writer worker (the frame bookkeeping of a real take) — recovered within ±1 sample.
 *
 * `run(kit)` is imported by the lead's `browser` area; NO_BROWSER=1 skips it. The browser profile is deleted at the end.
 */
import { build } from 'esbuild';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { findBrowser } from '../../harness/cdp.mjs';

const AREA = 'browser';
/** ENGINE_TRACE=1: every page call with its time on stderr (to find where a run waits). */
const trace = process.env.ENGINE_TRACE === '1' ? (text) => process.stderr.write(`[engine ${new Date().toISOString().slice(11, 23)}] ${text}\n`) : () => undefined;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PAGE = (app) => `
import { Recorder, Capture } from '${app}cantorium/engine/recorder';
import { findTakes, recoverTake, discardTake } from '${app}cantorium/engine/recovery';
import { recoveryStores } from '${app}cantorium/engine/opfs';
import { latencyFromCapture } from '${app}cantorium/engine/calibrate';
import { detectCaps, capGaps } from '${app}cantorium/engine/caps';
import { mls } from '${app}cantorium/dsp/latency';

const w = window as any;
const b64 = (x: Float32Array): string => {
  const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
/* The fake device needs a moment after opening (the app opens the input long before a take, in the wizard). */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 1500));
w.__t = {
  caps() { const c = detectCaps(); return { caps: c, isolated: (globalThis as any).crossOriginIsolated === true, gaps: capGaps(c).map((g) => g.id) }; },
  async record(seconds: number, prefer?: string, keep = false) {
    const rec = await Recorder.open({ prefer: prefer as any });
    await settle();
    const wcaps = await rec.capture.workerCaps();
    let levels = 0, pitch = 0, voiced = 0;
    rec.capture.levels.on((e) => { levels += 1; pitch += e.pitch.length; voiced += e.pitch.filter((p) => Number.isFinite(p.cents)).length; });
    const at = rec.ctx.currentTime + 0.3;
    const h = await rec.record({ takeId: 'rec-' + Date.now().toString(36), at, stopAt: at + seconds, profile: null, live: { a4: 440 } });
    const take = await h.done;
    if (!keep) await rec.capture.discard(take.takeId);
    const out = { sr: take.sr, frames: take.frames, startFrame: take.startFrame, path: rec.capture.path, storage: rec.capture.storage, dropped: take.dropped,
      peakDb: take.peakDb, levels, pitch, voiced, wcaps, settings: rec.settings, takeId: take.takeId, complete: take.complete, b64: b64(take.channels[0]!) };
    await rec.close();
    return out;
  },
  async crashStart(takeId: string) {
    const rec = await Recorder.open({});
    await settle();
    w.__rec = rec;
    w.__recAt = 0;
    rec.capture.levels.on((e) => { w.__recAt = e.at; });
    const h = await rec.record({ takeId, profile: null });
    w.__startFrame = h.startFrame;
    return { path: rec.capture.path, storage: rec.capture.storage, sr: rec.sr };
  },
  async recover() {
    const found = await findTakes(await recoveryStores());
    const out: unknown[] = [];
    for (const f of found) {
      try {
        const t = await recoverTake(f);
        out.push({ takeId: f.takeId, store: f.store.kind, complete: t?.complete ?? null, frames: t?.frames ?? 0, startFrame: t?.startFrame ?? -1, sr: t?.sr ?? 0, b64: t === null ? '' : b64(t.channels[0]!) });
        await discardTake(f.store, f.takeId);
      } catch (e) {
        out.push({ takeId: f.takeId, error: String(e) });
      }
    }
    return out;
  },
  /* A take being recorded, and one finished but not yet saved, are not offered; after the studio closed unsaved, it is. */
  async liveSkip() {
    const ids = async (): Promise<string[]> => (await findTakes(await recoveryStores())).map((f) => f.takeId);
    const rec = await Recorder.open({});
    await settle();
    const h = await rec.record({ takeId: 'live-take', profile: null });
    await new Promise((r) => setTimeout(r, 1200));
    const during = await ids();
    const take = await h.stop();
    const unsaved = await ids();
    await rec.close();
    await new Promise((r) => setTimeout(r, 300));
    const closed = await ids();
    const left = (await findTakes(await recoveryStores())).find((f) => f.takeId === 'live-take');
    if (left !== undefined) await discardTake(left.store, left.takeId);
    return { during, unsaved, closed, frames: take.frames };
  },
  async offline() {
    const sr = 48000, delay = 1234;
    const played = mls(14).map((v) => v * 0.5);
    const ctx = new OfflineAudioContext(1, sr * 2, sr);
    const buf = ctx.createBuffer(1, played.length, sr);
    buf.copyToChannel(played, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const d = ctx.createDelay(1);
    d.delayTime.value = delay / sr;
    src.connect(d).connect(ctx.destination);
    src.start(0.2);
    const out = await ctx.startRendering();
    const straight = latencyFromCapture(played, out.getChannelData(0), 0, Math.round(0.2 * sr), sr);
    /* The same loopback recorded by the capture worklet and the writer worker. */
    const ctx2 = new OfflineAudioContext(1, sr * 3, sr);
    const buf2 = ctx2.createBuffer(1, played.length, sr);
    buf2.copyToChannel(played, 0);
    const src2 = ctx2.createBufferSource();
    src2.buffer = buf2;
    const d2 = ctx2.createDelay(1);
    d2.delayTime.value = delay / sr;
    src2.connect(d2);
    const cap = await Capture.create({ ctx: ctx2, source: d2, sourceChannels: 1 });
    src2.start(0.5);
    let begun: Promise<any> | null = null;
    /* Rendering goes on only once start and stop are posted to the worklet (offline, 3 s render in a few milliseconds). */
    const port = cap.node.port;
    const post = port.postMessage.bind(port) as (m: unknown) => void;
    (port as any).postMessage = (m: { type?: string }) => { post(m); if (m.type === 'stop') setTimeout(() => { void ctx2.resume(); }, 100); };
    void ctx2.suspend(0.1).then(() => { begun = cap.begin({ takeId: 'offline', at: 0.2, stopAt: 2.5, memory: true }); });
    await ctx2.startRendering();
    const h = await (begun as unknown as Promise<any>);
    const take = await h.done;
    const through = latencyFromCapture(played, take.channels[0], take.startFrame, Math.round(0.5 * sr), sr);
    cap.close();
    return { straight: straight.samples, through: through.samples, startFrame: take.startFrame, frames: take.frames };
  }
};
w.__ready = true;
`;

const ASSETS = `export const captureWorklet = (): string => '/worklet.js';
export const makeWriter = (): Worker => new Worker('/writer.js', { type: 'module' });
`;

/** A 16-bit mono WAV. */
function wav16(x, sr) {
  const data = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i += 1) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.wav': 'audio/wav' };

function serve(dir, isolated) {
  const server = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const file = join(dir, path === '/' ? 'index.html' : path.slice(1));
    try {
      const body = await readFile(file);
      const headers = { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' };
      if (isolated) { headers['Cross-Origin-Opener-Policy'] = 'same-origin'; headers['Cross-Origin-Embedder-Policy'] = 'require-corp'; headers['Cross-Origin-Resource-Policy'] = 'same-origin'; }
      res.writeHead(200, headers);
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

/** Headless Edge with a fake microphone (the launch of harness/cdp.mjs, plus the media flags). */
async function launch(exe, profile, wavFile) {
  const port = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavFile}`,
    '--autoplay-policy=no-user-gesture-required', '--window-size=800,600', 'about:blank'
  ], { stdio: 'ignore' });
  let ver = null;
  for (let i = 0; i < 80 && ver === null; i += 1) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  if (ver === null) { proc.kill(); throw new Error('browser did not start'); }
  const problems = [];
  const base = `http://127.0.0.1:${port}/json`;
  let ws = null, id = 0, tab = null;
  const waiting = new Map();
  const attach = async (target) => {
    tab = target;
    ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.method === 'Runtime.exceptionThrown') problems.push(`exception: ${JSON.stringify(msg.params.exceptionDetails).slice(0, 300)}`);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(`console: ${msg.params.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 300)}`);
      if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    });
    await send('Page.enable');
    await send('Runtime.enable');
  };
  const send = (method, params = {}, wait = true) => new Promise((resolve) => {
    id += 1;
    if (wait) waiting.set(id, resolve); else resolve(null);
    ws.send(JSON.stringify({ id, method, params }));
  });
  await attach((await (await fetch(`${base}/list`)).json()).find((x) => x.type === 'page'));
  const api = {
    problems, send,
    async open(url) {
      trace(`open ${url}`);
      await send('Page.navigate', { url });
      for (const end = Date.now() + 30000; Date.now() < end;) { if (await api.eval('window.__ready === true', 5000)) return true; await sleep(100); }
      return false;
    },
    async eval(expr, ms = 90000) {
      trace(`→ ${expr.slice(0, 70)}`);
      let timer = null;
      const late = new Promise((r) => { timer = setTimeout(() => r({ late: true }), ms); });
      const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), late]);
      clearTimeout(timer);
      trace(`← ${expr.slice(0, 40)} ${r?.late === true ? 'TIMEOUT' : r?.result?.exceptionDetails ? 'threw' : 'ok'}`);
      if (r?.late === true) { problems.push(`timeout after ${ms / 1000} s: ${expr.slice(0, 60)}`); return undefined; }
      if (r?.result?.exceptionDetails) { problems.push(`eval: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`); return undefined; }
      return r?.result?.result?.value;
    },
    /* The renderer dies; the next page is a new tab of the same profile (OPFS and IndexedDB stay). */
    async crash() {
      await send('Page.crash', {}, false);
      await sleep(1000);
      const dead = tab;
      waiting.clear();
      try { ws.close(); } catch { /* gone */ }
      await attach(await (await fetch(`${base}/new?about:blank`, { method: 'PUT' })).json());
      await fetch(`${base}/close/${dead.id}`).catch(() => undefined);
    },
    /* The whole process tree (on Windows the renderers outlive a killed browser process and hold the profile a while). */
    async close() {
      try { ws.close(); } catch { /* gone */ }
      const exited = new Promise((r) => { if (proc.exitCode !== null) r(); else proc.once('exit', r); });
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill();
      await Promise.race([exited, sleep(5000)]);
      for (let i = 0; i < 30; i += 1) { try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(500); } }
    }
  };
  return api;
}

const floats = (b64) => { const buf = Buffer.from(b64, 'base64'); return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4); };

export async function run(kit) {
  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1') { row('engine in Edge (recording, crash recovery, latency)', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  const exe = findBrowser();
  if (exe === null) { row('engine in Edge: a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }
  const app = kit.APP;
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-engine-page-'));
  const profile = await mkdtemp(join(tmpdir(), 'cantorium-engine-edge-'));
  const servers = [];
  let browser = null;
  try {
    /* The bundles: page, worklet and writer apart (as Vite builds them). */
    await writeFile(join(dir, 'page.ts'), PAGE(app));
    await writeFile(join(dir, 'assets.ts'), ASSETS);
    const common = { bundle: true, format: 'esm', platform: 'browser', logLevel: 'error', nodePaths: [join(kit.FRONTEND, 'node_modules')], target: 'es2020' };
    await build({ ...common, entryPoints: [join(dir, 'page.ts')], outfile: join(dir, 'page.js'),
      plugins: [{ name: 'assets', setup(b) { b.onResolve({ filter: /\.\/engineAssets$/ }, () => ({ path: join(dir, 'assets.ts') })); } }] });
    await build({ ...common, entryPoints: [join(kit.APP, 'cantorium/engine/capture.worklet.ts')], outfile: join(dir, 'worklet.js') });
    await build({ ...common, entryPoints: [join(kit.APP, 'cantorium/engine/writer.worker.ts')], outfile: join(dir, 'writer.js') });
    await writeFile(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/page.js"></script></body></html>');

    /* The fake microphone: a sung line, 8 s, looped by the browser. */
    const { synthVoice } = await kit.bundle(`export { synthVoice } from '${app}cantorium/bench/synthVoice';`, 'engine-wav');
    const SR = 48000;
    const line = synthVoice([
      { midi: 60, start: 0.2, end: 1.0, vowel: 'a', consonant: 't' }, { midi: 64, start: 1.1, end: 2.0, vowel: 'o', consonant: 'm' },
      { midi: 67, start: 2.1, end: 3.2, vowel: 'e', consonant: 's' }, { midi: 65, start: 3.4, end: 4.4, vowel: 'i' },
      { midi: 62, start: 4.5, end: 5.6, vowel: 'u', consonant: 'k' }, { midi: 69, start: 5.8, end: 7.6, vowel: 'a', consonant: 'p' }
    ], { sr: SR, seed: 21, noiseDb: -70, tail: 0.2, levelDb: -9 }).audio;
    const ref = line.slice(0, SR * 8);
    const wavFile = join(dir, 'mic.wav');
    await writeFile(wavFile, wav16(ref, SR));
    const ref16 = Float32Array.from(ref, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767))) / 32767);
    const dsp = await kit.bundle(`export { crossCorrelate } from '${app}cantorium/dsp/fft'; export { resample } from '${app}cantorium/dsp/resample';`, 'engine-fft');
    /* The fake device may run at another rate (44.1 kHz in Edge): the browser resamples the WAV, the reference follows. */
    const refs = new Map([[SR, ref16]]);
    const refAt = (sr) => { if (!refs.has(sr)) refs.set(sr, dsp.resample(ref16, SR, sr)); return refs.get(sr); };

    /* Where a recording sits in the looped WAV, and how well it matches — overall and in every quarter second. */
    const match = (x, sr) => {
      const one = refAt(sr);
      const loop = new Float32Array(one.length * 2 + x.length);
      for (let i = 0; i < loop.length; i += 1) loop[i] = one[i % one.length];
      /* Aligned on the middle two seconds. */
      const from = Math.max(0, Math.floor(x.length / 2) - sr);
      const probe = x.subarray(from, Math.min(x.length, from + sr * 2));
      const { r, lag0 } = dsp.crossCorrelate(loop, probe);
      let best = -Infinity, lag = 0;
      for (let i = lag0 + from; i < lag0 + from + one.length; i += 1) if (r[i] > best) { best = r[i]; lag = i - lag0 - from; }
      const corrOf = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = a; i < b; i += 1) { const u = x[i], v = loop[lag + i]; ab += u * v; aa += u * u; bb += v * v; } return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0; };
      const all = corrOf(0, x.length);
      let worst = 1, bad = '';
      const win = Math.round(sr / 4), reach = 8192;
      for (let a = 0; a + win <= x.length; a += win) {
        let e = 0;
        for (let i = a; i < a + win; i += 1) e += loop[lag + i] * loop[lag + i];
        if (e / win < 1e-7) continue;
        const c = corrOf(a, a + win);
        worst = Math.min(worst, c);
        if (c < 0.98 && bad === '') {
          /* Where the first bad quarter really sits: a shift says samples went missing (or came twice) before it. */
          const s0 = Math.max(0, lag + a - reach);
          const { r, lag0 } = dsp.crossCorrelate(loop.subarray(s0, lag + a + win + reach), x.subarray(a, a + win));
          let k = 0;
          for (let i = 1; i < r.length; i += 1) if (r[i] > r[k]) k = i;
          bad = `first bad quarter at ${(a / sr).toFixed(2)} s, shifted ${k - lag0 - (lag + a - s0)} samples`;
        }
      }
      return { all, worst, lag, bad };
    };

    browser = await launch(exe, profile, wavFile);
    const plain = await serve(dir, false);
    const iso = await serve(dir, true);
    servers.push(plain.server, iso.server);

    /* -- the MessagePort path (the app is not cross-origin isolated) ---------------------------------------------------------- */
    if (!(await browser.open(plain.url))) throw new Error('page did not load');
    const caps = await browser.eval('__t.caps()');
    row('Edge: capabilities (plain page)', caps.gaps.join(' ') || '—', '', 'information: gaps on a not isolated page', caps.caps.worklet === true && caps.isolated === false ? null : false);
    const r1 = await browser.eval('__t.record(5)');
    if (r1 === undefined) throw new Error(`record failed: ${browser.problems.slice(-3).join(' | ')}`);
    const x1 = floats(r1.b64);
    const m1 = match(x1, r1.sr);
    row('Edge, MessagePort path: take length', r1.frames, 'frames', `= 5 s × ${r1.sr} (exact frames)`, r1.frames === 5 * r1.sr && r1.path === 'port' && r1.dropped === 0);
    row('Edge, MessagePort path: take against the fake microphone', m1.all, 'corr.', '≥ 0.99', m1.all >= 0.99);
    row('Edge, MessagePort path: worst quarter second (no dropped samples)', m1.worst, 'corr.', `≥ 0.98 ${m1.bad}`, m1.worst >= 0.98);
    row('Edge, MessagePort path: storage while recording', r1.storage, '', 'opfs-sync (sync handles in the worker)', r1.storage === 'opfs-sync' && r1.wcaps.opfsSync === true);
    row('Edge: live meters and pitch while recording', r1.levels / 5, 'meter posts/s', `≤ 60/s; pitch frames ${r1.pitch} (${r1.voiced} voiced)`, r1.levels / 5 <= 61 && r1.levels / 5 >= 20 && r1.voiced > 100);

    /* -- the latency loopback in an OfflineAudioContext ---------------------------------------------------------------------- */
    const off = await browser.eval('__t.offline()');
    row('Edge: OfflineAudioContext loopback, 1234 samples (DelayNode)', off?.straight ?? NaN, 'samples', '1234 ± 1', off !== undefined && Math.abs(off.straight - 1234) <= 1);
    row('Edge: same loopback through the capture worklet + writer', off?.through ?? NaN, 'samples', '1234 ± 1', off !== undefined && Math.abs(off.through - 1234) <= 1 && off.startFrame === Math.round(0.2 * SR) && off.frames === Math.round(2.3 * SR));

    /* -- crash midway, recovery on reload ------------------------------------------------------------------------------------- */
    const cs = await browser.eval(`__t.crashStart('crash-take')`);
    let at = 0;
    for (let i = 0; i < 100 && at < 3; i += 1) { await sleep(100); at = (await browser.eval('window.__recAt')) ?? 0; }
    const atKill = at;
    await browser.crash();
    if (!(await browser.open(plain.url))) throw new Error('page did not load after the crash');
    /* The dead tab's locks and file handles go a moment after it: the recovery finds the take once they are gone. */
    let crashTake, waited = 0;
    for (const t0 = Date.now(); crashTake === undefined && Date.now() - t0 < 20000;) {
      crashTake = ((await browser.eval('__t.recover()')) ?? []).find((f) => f.takeId === 'crash-take' && f.error === undefined);
      waited = Date.now() - t0;
      if (crashTake === undefined) await sleep(500);
    }
    const xc = crashTake ? floats(crashTake.b64) : new Float32Array(0);
    const mc = xc.length > cs.sr ? match(xc, crashTake.sr) : { all: 0, worst: 0 };
    row('Edge: renderer killed 3 s into a take → recovered from OPFS', (crashTake?.frames ?? 0) / cs.sr, 's', `≥ ${(atKill - 0.5).toFixed(2)} s (meters said ${atKill.toFixed(2)} s), not complete; found after ${(waited / 1000).toFixed(1)} s`, crashTake !== undefined && crashTake.complete === false && crashTake.frames / crashTake.sr >= atKill - 0.5 && cs.storage === 'opfs-sync');
    row('Edge: recovered take against the fake microphone', mc.all, 'corr.', `≥ 0.99, worst quarter ≥ 0.98 (${mc.worst.toFixed(5)}) ${mc.bad ?? ''}`, mc.all >= 0.99 && mc.worst >= 0.98);

    /* -- the IndexedDB fallback ------------------------------------------------------------------------------------------------ */
    const ri = await browser.eval(`__t.record(2, 'idb', true)`);
    const fi = await browser.eval('__t.recover()');
    const idbTake = (fi ?? []).find((f) => f.takeId === ri?.takeId);
    const xi = idbTake ? floats(idbTake.b64) : new Float32Array(0);
    const same = ri !== undefined && idbTake !== undefined && xi.length === ri.frames && floats(ri.b64).every((v, i) => v === xi[i]);
    row('Edge: IndexedDB fallback — recorded and found by the recovery', idbTake?.frames ?? 0, 'frames', `= 2 s × ${ri?.sr} (exact), bit-exact, complete`, ri?.storage === 'idb' && same && idbTake.frames === 2 * ri.sr && idbTake.complete === true && idbTake.store === 'idb');

    const ls = await browser.eval('__t.liveSkip()');
    const has = (list) => (list ?? []).includes('live-take');
    row('Edge: recovery leaves a take alone while recording and until saved (Web Lock)', ls === undefined ? 'broken' : `${has(ls.during)}/${has(ls.unsaved)}/${has(ls.closed)}`, 'offered', 'false/false/true (recording / done, unsaved / studio closed)', ls !== undefined && !has(ls.during) && !has(ls.unsaved) && has(ls.closed));

    /* -- the SharedArrayBuffer ring (COOP/COEP) -------------------------------------------------------------------------------- */
    if (!(await browser.open(iso.url))) throw new Error('isolated page did not load');
    const capsIso = await browser.eval('__t.caps()');
    row('Edge: capabilities (COOP/COEP page)', capsIso?.gaps.join(' ') || '—', '', 'information: SharedArrayBuffer available', capsIso?.isolated === true && capsIso.caps.sab === true ? null : false);
    const r2 = await browser.eval('__t.record(5)');
    const x2 = r2 ? floats(r2.b64) : new Float32Array(0);
    const m2 = x2.length > 0 ? match(x2, r2.sr) : { all: 0, worst: 0 };
    row('Edge, SharedArrayBuffer ring (COOP/COEP): take length', r2?.frames ?? 0, 'frames', `= 5 s × ${r2?.sr} (exact frames)`, capsIso?.isolated === true && r2?.path === 'sab' && r2.frames === 5 * r2.sr && r2.dropped === 0);
    row('Edge, SharedArrayBuffer ring: take against the fake microphone', m2.all, 'corr.', `≥ 0.99, worst quarter ≥ 0.98 (${m2.worst.toFixed(5)}) ${m2.bad ?? ''}`, m2.all >= 0.99 && m2.worst >= 0.98);

    const probs = browser.problems.filter((p) => !/favicon/.test(p));
    row('Edge: errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 200), probs.length === 0);
  } catch (e) {
    row('engine in Edge', 'broken', '', String(e?.stack ?? e).slice(0, 300), false);
  } finally {
    if (browser !== null) await browser.close();
    for (const s of servers) s.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    await rm(profile, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
