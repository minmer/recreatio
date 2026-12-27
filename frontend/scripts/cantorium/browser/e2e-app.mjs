/**
 * 2026-12-25 — THE CANTORIUM IN THE REAL APP, AGAINST A LOCAL API AND DATABASE (area `browser`, agent "e2e"; the order's "The
 * Cantorium must open and record at the end" and the test guide of the first hour; documentation/CANTORIUM.md "Checks and
 * benchmarks"). Runs only with `CANTORIUM_E2E=1` — the normal check run has no API — and then drives headless Edge with a fake
 * microphone that sings the quartet's lead (made here with `bench/synthVoice.ts`, with pitch and timing errors put in) through the app
 * as Vite serves it, talking to a running local API:
 *
 *   register a fresh account `zz-cant-<random>` the way a person does → the menu → an area → its Cantorium → the devices page (the
 *   ready check; the calibration, which a fake microphone cannot pass: it hears the file, never the output) → a session from the
 *   quartet MusicXML → room tone → two takes of the lead (record → sealed save → background analysis, timed) → Edycja: the
 *   suggestions, some accepted, A/B → Miks: loudness, a demo WAV exported (the downloaded file measured here) → a reload keeps all
 *   of it → the renderer killed while recording → the studio home offers the take, saved into its lane.
 *
 * Between the steps it reads the LOCAL database (sqlcmd; a server that is not `(localdb)\…` is refused) and the API's file folder:
 * the entry kinds and sizes, and that the sealed documents and files are ciphertext (no JSON, no FLAC/WAV/MusicXML magic, none of the
 * session's words). Environment: CANTORIUM_E2E_APP (default http://127.0.0.1:5261/), CANTORIUM_E2E_SQL (default (localdb)\rccant),
 * CANTORIUM_E2E_DB (default rc_cant), CANTORIUM_E2E_FILES (the API's `private-cogita-files`; without it the files are checked by
 * their rows only), CANTORIUM_SHOTS (screenshots). The browser profile and the download folder are deleted at the end.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, readFile, readdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { findBrowser } from '../../harness/cdp.mjs';

const AREA = 'browser';
const SR = 48000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUARTET = 'music/cantorium-quartet.musicxml';
const PASSWORD = 'zz-cant-Haslo-2026!';
/** Session time at which a take is stopped (the lead's first bars and a little). */
const TAKE_TO = 13.5;
/** The written notes the fake singer sings: those starting before this (s). */
const LINE_END = 16;
/** Pitch errors put in (ct, by note index) and timing errors (s, + = late): what the suggestions should find. */
const DETUNE = { 2: 30, 4: -25, 7: 40, 9: -35 };
const LATE = { 5: 0.05, 11: -0.045 };
/** The quartet's count-in: one bar of 4/4 at ♩ = 92. */
const COUNT_IN_S = 240 / 92;
/** Seconds of near-silence before the singing in the fake microphone's file (corrected after the first take). */
const PRE = Number(process.env.CANTORIUM_E2E_PRE ?? 4.7);

/* -- the fake singer ------------------------------------------------------------------------------------------------------------- */

const VOWELS = { a: 'a', ą: 'a', e: 'e', ę: 'e', i: 'i', o: 'o', ó: 'u', u: 'u', y: 'y' };
const CONSONANTS = { s: 's', ś: 's', z: 's', ż: 'sz', ź: 's', c: 't', t: 't', d: 't', k: 'k', g: 'k', p: 'p', b: 'p', m: 'm', n: 'n', l: 'l', r: 'l', ł: 'w', w: 'w' };
const vowelOf = (s) => { for (const ch of (s ?? '').toLowerCase()) if (VOWELS[ch] !== undefined) return VOWELS[ch]; return 'a'; };
const consonantOf = (s) => CONSONANTS[(s ?? '').toLowerCase()[0] ?? ''];

/** A 16-bit mono WAV. */
function wav16(x, sr) {
  const data = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i += 1) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

async function singer(kit) {
  const m = await kit.bundle(`
    export { readScoreFile } from '${kit.APP}music/score/mxl';
    export { timedNotes } from '${kit.APP}music/score/tempo';
    export { tracksFromScore } from '${kit.APP}cantorium/ui/sessionDraft';
    export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';
    export { decodeWav } from '${kit.APP}cantorium/dsp/codec/wav';
    export { measureLoudness, truePeakDb } from '${kit.APP}cantorium/dsp/mix/loudness';
  `, 'e2e-app');
  const bytes = await readFile(join(kit.FIXTURES, QUARTET));
  const score = await m.readScoreFile(new Uint8Array(bytes), 'cantorium-quartet.musicxml');
  const lead = m.tracksFromScore(score)[0];
  const written = m.timedNotes(score, lead.part.partId, lead.part.voice).filter((n) => n.unpitched !== true && n.start < LINE_END);
  const wav = (pre) => {
    const notes = written.map((n, i) => {
      const c = consonantOf(n.lyric);
      return { midi: n.midi, start: pre + n.start + (LATE[i] ?? 0), end: pre + n.end - 0.07, vowel: vowelOf(n.lyric), ...(c === undefined ? {} : { consonant: c }), ...(DETUNE[i] === undefined ? {} : { detune: DETUNE[i] }) };
    });
    return wav16(m.synthVoice(notes, { sr: SR, seed: 11, levelDb: -18, noiseDb: -70, tail: 25, vibrato: { rate: 5.5, extent: 30 } }).audio, SR);
  };
  return { m, lead: lead.name, notes: written.length, wav };
}

/* -- the browser ----------------------------------------------------------------------------------------------------------------- */

/** Put into every page before its own scripts: when the microphone opened (the fake file starts then), what was downloaded, and small
 *  DOM readers for the drive. Nothing of the app is changed. */
const INIT = `(() => {
  const w = window;
  w.__e2eGum = [];
  w.__e2eDownloads = [];
  w.__e2eHashes = [{ t: performance.now(), h: location.hash }];
  addEventListener('hashchange', () => { w.__e2eHashes.push({ t: performance.now(), h: location.hash }); });
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) {
    const real = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => { const s = await real(c); w.__e2eGum.push(performance.now()); return s; };
  }
  addEventListener('cantorium:download', (e) => { w.__e2eDownloads.push({ name: e.detail.name, size: e.detail.size, type: e.detail.type }); });
  const all = (s) => [...document.querySelectorAll(s)];
  const one = (s) => document.querySelector(s);
  const byText = (s, t) => all(s).find((x) => (x.textContent || '').includes(t));
  const centre = (e) => { if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  w.__e2e = {
    has: (s) => one(s) !== null,
    count: (s) => all(s).length,
    text: (s) => { const e = one(s); return e ? e.textContent : null; },
    texts: (s) => all(s).map((e) => (e.textContent || '').trim()),
    attr: (s, n) => { const e = one(s); return e ? e.getAttribute(n) : null; },
    attrs: (s, n) => all(s).map((e) => e.getAttribute(n)),
    rect: (s) => centre(one(s)),
    rectText: (s, t) => centre(byText(s, t) || null),
    click: (s) => { const e = one(s); if (!e) return false; e.click(); return true; },
    clickText: (s, t) => { const e = byText(s, t); if (!e) return false; e.click(); return true; },
    /* Layout at this window size, inside one root: a sideways page scroll, visible things past the right edge, controls that
       overlap each other, text cut by its own box, and short labels broken over lines (e.g. "Take saved" beside its ×). */
    layout: (root) => {
      const base = one(root);
      if (!base) return null;
      const vw = document.documentElement.clientWidth;
      const se = document.scrollingElement || document.documentElement;
      const shown = (e) => {
        const r = e.getBoundingClientRect();
        if (!(r.width > 2 && r.height > 2)) return false;
        const shut = e.closest('details:not([open])');
        if (shut && !(e.closest('summary') && e.closest('summary').parentElement === shut)) return false;
        if (typeof e.checkVisibility === 'function') return e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true });
        const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
      };
      const desc = (e) => { const c = typeof e.className === 'string' ? e.className.split(/\\s+/).filter(Boolean).slice(0, 2).join('.') : ''; const d = e.getAttribute('data-ct') || e.getAttribute('data-act') || ''; const t = (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 28); return e.tagName.toLowerCase() + (c ? '.' + c : '') + (d ? '[' + d + ']' : '') + (t ? ' “' + t + '”' : ''); };
      const els = [base, ...base.querySelectorAll('*')].filter(shown);
      const beyond = els.filter((e) => { const r = e.getBoundingClientRect(); return r.right > vw + 1 && r.left < vw + 2000; }).filter((e) => !e.parentElement || !(e.parentElement.getBoundingClientRect().right > vw + 1)).slice(0, 8).map((e) => desc(e) + ' right ' + Math.round(e.getBoundingClientRect().right) + '/' + vw);
      const ctrls = els.filter((e) => e.matches('button, a, input, select, textarea, [role="button"], [role="tab"]'));
      const overlaps = [];
      for (let i = 0; i < ctrls.length && overlaps.length < 8; i += 1) {
        const a = ctrls[i], ra = a.getBoundingClientRect();
        for (let j = i + 1; j < ctrls.length && overlaps.length < 8; j += 1) {
          const b = ctrls[j];
          if (a.contains(b) || b.contains(a)) continue;
          const rb = b.getBoundingClientRect();
          const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (ox > 2 && oy > 2) overlaps.push(desc(a) + ' × ' + desc(b) + ' (' + Math.round(ox) + '×' + Math.round(oy) + ' px)');
        }
      }
      const clipped = els.filter((e) => { const cs = getComputedStyle(e); if (!/hidden|clip/.test(cs.overflowX) || e.matches('canvas, svg, input, select, textarea')) return false; if (!(e.textContent || '').trim()) return false; return e.clientWidth > 2 && e.clientHeight > 2 && e.scrollWidth > e.clientWidth + 2 && e.children.length < 6; }).slice(0, 8).map((e) => desc(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
      /* A short text (≤ 24 characters, two words or more) whose own line boxes stand at more than one height: it was broken. */
      const wrapped = [];
      for (const e of els) {
        if (wrapped.length >= 8) break;
        for (const n of e.childNodes) {
          if (n.nodeType !== 3) continue;
          const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
          if (t.length < 3 || t.length > 24 || t.indexOf(' ') < 0) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          const tops = new Set([...range.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top / 3)));
          if (tops.size > 1) { wrapped.push(desc(e) + ' on ' + tops.size + ' lines'); break; }
        }
      }
      return { width: vw, sideways: Math.max(0, se.scrollWidth - se.clientWidth), beyond, overlaps, clipped, wrapped };
    }
  };
})();`;

async function launch(exe, profile, wavFile, downloads, phase) {
  /* Away from the 9300s of the other drives: on 2026-12-26 a parallel drive with the same port took over this run's tab. */
  const port = 21000 + Math.floor(Math.random() * 8000);
  const proc = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wavFile}`,
    '--autoplay-policy=no-user-gesture-required', '--lang=en-US', '--window-size=1440,900', 'about:blank'
  ], { stdio: 'ignore' });
  let ver = null;
  for (let i = 0; i < 120 && ver === null; i += 1) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  if (ver === null) { proc.kill(); throw new Error('browser did not start'); }
  const base = `http://127.0.0.1:${port}/json`;
  const problems = [];
  const failed = [];
  const navs = [];
  /* The browser's own socket: downloads into our folder. */
  const bws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((r) => bws.addEventListener('open', r, { once: true }));
  bws.send(JSON.stringify({ id: 1, method: 'Browser.setDownloadBehavior', params: { behavior: 'allow', downloadPath: downloads, eventsEnabled: true } }));
  let ws = null, tab = null, id = 0;
  const waiting = new Map();
  const reqs = new Map();
  const bodies = new Map();
  const send = (method, params = {}, wait = true) => new Promise((resolve) => {
    id += 1;
    if (wait) waiting.set(id, resolve); else resolve(null);
    try { ws.send(JSON.stringify({ id, method, params })); } catch { resolve(null); }
  });
  const attach = async (target) => {
    tab = target;
    ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      const p = msg.params;
      if (msg.method === 'Runtime.exceptionThrown') problems.push({ phase: phase.name, text: `exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text ?? '').slice(0, 500)}` });
      if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' && /cantorium/i.test(JSON.stringify(p.args)))) {
        problems.push({ phase: phase.name, text: `console.${p.type}: ${p.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 500)}` });
      }
      if (msg.method === 'Page.frameNavigated' && !p.frame.parentId) navs.push(`${new Date().toISOString().slice(11, 19)} [${phase.name}] document ${p.frame.url.replace(/^https?:\/\/[^/]+/, '')}`);
      if (msg.method === 'Page.navigatedWithinDocument') navs.push(`${new Date().toISOString().slice(11, 19)} [${phase.name}] within ${p.url.replace(/^https?:\/\/[^/]+/, '')}`);
      if (msg.method === 'Network.requestWillBeSent') reqs.set(p.requestId, { method: p.request.method, url: p.request.url });
      if (msg.method === 'Network.responseReceived' && p.response.status >= 400) {
        const q = reqs.get(p.requestId) ?? { method: '?', url: p.response.url };
        const one = { phase: phase.name, method: q.method, url: q.url.replace(/^https?:\/\/[^/]+/, ''), status: p.response.status, body: '' };
        failed.push(one);
        bodies.set(p.requestId, one);
      }
      if (msg.method === 'Network.loadingFinished' && bodies.has(p.requestId)) {
        const one = bodies.get(p.requestId);
        bodies.delete(p.requestId);
        void send('Network.getResponseBody', { requestId: p.requestId }).then((b) => { one.body = String(b?.result?.body ?? '').slice(0, 300); });
      }
      if (msg.method === 'Network.loadingFailed' && p.canceled !== true) {
        const q = reqs.get(p.requestId) ?? { method: '?', url: '?' };
        failed.push({ phase: phase.name, method: q.method, url: q.url.replace(/^https?:\/\/[^/]+/, ''), status: 0, body: p.errorText });
      }
      if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable', { maxResourceBufferSize: 4 << 20, maxTotalBufferSize: 32 << 20 });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: INIT });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  };
  await attach((await (await fetch(`${base}/list`)).json()).find((x) => x.type === 'page'));
  const api = {
    problems, failed, navs, send,
    async eval(expr, ms = 90000) {
      let timer = null;
      const late = new Promise((r) => { timer = setTimeout(() => r({ late: true }), ms); });
      const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), late]);
      clearTimeout(timer);
      if (r?.late === true) { problems.push({ phase: phase.name, text: `drive: timeout after ${ms / 1000} s: ${expr.slice(0, 80)}` }); return undefined; }
      if (r?.result?.exceptionDetails) return undefined;
      return r?.result?.result?.value;
    },
    async until(expr, ms = 10000, every = 150) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await api.eval(expr, Math.max(5000, ms))) return true; await sleep(every); } return false; },
    /* Always a full load (the same address with a fragment would only be a same-document navigation). */
    async open(url) { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url }); },
    async reload() { await send('Page.reload', { ignoreCache: false }); },
    async mouse(type, x, y) { await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' }); },
    async click(x, y) { await api.mouse('mouseMoved', x, y); await api.mouse('mousePressed', x, y); await api.mouse('mouseReleased', x, y); },
    async type(text) { await send('Input.insertText', { text }); },
    async shot(file, full = false) {
      let clip;
      if (full) { const m = await send('Page.getLayoutMetrics'); const s = m.result.cssContentSize ?? m.result.contentSize; clip = { x: 0, y: 0, width: 1440, height: Math.min(6000, Math.ceil(s.height)), scale: 1 }; }
      const r = await send('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip } : {}) });
      if (r?.result?.data) await writeFile(file, Buffer.from(r.result.data, 'base64'));
    },
    /* The renderer dies (no unload, no last write); the next page is a new tab of the same profile (OPFS, IndexedDB, cookies stay). */
    async crash() {
      await send('Page.crash', {}, false);
      await sleep(1500);
      const dead = tab;
      waiting.clear();
      try { ws.close(); } catch { /* gone */ }
      await attach(await (await fetch(`${base}/new?about:blank`, { method: 'PUT' })).json());
      await fetch(`${base}/close/${dead.id}`).catch(() => undefined);
    },
    async close() {
      try { ws.close(); } catch { /* gone */ }
      try { bws.close(); } catch { /* gone */ }
      const exited = new Promise((r) => { if (proc.exitCode !== null) r(); else proc.once('exit', r); });
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill();
      await Promise.race([exited, sleep(5000)]);
      for (let i = 0; i < 30; i += 1) { try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(500); } }
    }
  };
  return api;
}

/* -- the local database ---------------------------------------------------------------------------------------------------------- */

function sqlRunner(server, db) {
  if (!/^\(localdb\)\\/i.test(server)) throw new Error(`refused: ${server} is not a LocalDB instance`);
  return (query) => {
    /* `-y 0`: long values whole (it excludes `-h`, so the header and its dashes are dropped here). */
    const r = spawnSync('sqlcmd', ['-S', server, '-d', db, '-I', '-E', '-y', '0', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8', maxBuffer: 512 << 20 });
    if (r.status !== 0 || /^Msg \d+/m.test(r.stdout)) throw new Error(`sqlcmd: ${(r.stdout + r.stderr).trim().slice(0, 300)}`);
    const lines = r.stdout.split(/\r?\n/).map((l) => l.trim());
    const dash = lines.findIndex((l) => /^-+$/.test(l));
    return lines.slice(dash + 1).filter((l) => l !== '');
  };
}

const PLAIN = ['Sopran', 'Tenor', 'quartet', 'partwise', '"title"', '"tracks"', '"session"', 'zz-cant', 'fLaC', 'RIFF', 'WAVE', '<?xml'];
const entropy = (u) => { const c = new Float64Array(256); for (const b of u) c[b] += 1; let h = 0; for (const n of c) if (n > 0) { const p = n / u.length; h -= p * Math.log2(p); } return h; };
const looksJson = (u) => u.length > 0 && (u[0] === 0x7b || u[0] === 0x5b);

/** What the service holds for the studio: kinds, sizes, and that every sealed byte is ciphertext. */
async function studioRows(sql, lib, files, words) {
  const PLAIN_WORDS = [...PLAIN, ...words];
  const probe = (u) => { const s = Buffer.from(u).toString('latin1'); return PLAIN_WORDS.filter((w) => s.includes(Buffer.from(w, 'utf8').toString('latin1'))); };
  const head = sql(`SELECT CONCAT(kind, '|', DATALENGTH(name_sealed), '|', CONVERT(varchar(max), name_sealed, 2)) FROM app.library WHERE id = '${lib}'`)[0] ?? '';
  const [libKind, nameLen, nameHex] = head.split('|');
  const name = Buffer.from(nameHex ?? '', 'hex');
  const entries = sql(`SELECT CONCAT(kind, '|', DATALENGTH(sealed), '|', CONVERT(varchar(max), sealed, 2)) FROM app.library_entry WHERE library_id = '${lib}' AND deleted_at IS NULL`).map((l) => {
    const [kind, size, hex] = l.split('|');
    return { kind, size: Number(size), bytes: Buffer.from(hex ?? '', 'hex') };
  });
  const versions = sql(`SELECT CONCAT(v.kind, '|', DATALENGTH(v.sealed), '|', CONVERT(varchar(max), v.sealed, 2)) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = '${lib}'`).map((l) => {
    const [kind, size, hex] = l.split('|');
    return { kind, size: Number(size), bytes: Buffer.from(hex ?? '', 'hex') };
  });
  const fileRows = sql(`SELECT CONCAT(LOWER(CONVERT(varchar(36), id)), '|', size, '|', ISNULL(public_type, '')) FROM app.library_file WHERE library_id = '${lib}'`).map((l) => {
    const [id, size, pub] = l.split('|');
    return { id, size: Number(size), pub };
  });
  const kinds = {};
  for (const e of entries) { const k = kinds[e.kind] ?? { n: 0, bytes: 0 }; k.n += 1; k.bytes += e.size; kinds[e.kind] = k; }
  const bad = [];
  let minH = 8;
  for (const e of [...entries, ...versions]) {
    if (e.bytes.length !== e.size) bad.push(`${e.kind}: read ${e.bytes.length} of ${e.size} bytes`);
    if (looksJson(e.bytes)) bad.push(`${e.kind}: starts like JSON`);
    const words2 = probe(e.bytes);
    if (words2.length > 0) bad.push(`${e.kind}: plaintext ${words2.join(',')}`);
    if (e.bytes.length >= 1024) minH = Math.min(minH, entropy(e.bytes));
  }
  if (probe(name).length > 0 || looksJson(name)) bad.push('library name readable');
  const disk = [];
  if (files !== null) {
    for (const f of fileRows) {
      const path = join(files, lib.replace(/-/g, ''), `${f.id.replace(/-/g, '')}.sealed`);
      if (!existsSync(path)) { disk.push({ ...f, missing: true }); bad.push(`file ${f.id}: not on disk`); continue; }
      const u = await readFile(path);
      const magic = u.subarray(0, 4).toString('latin1');
      const words3 = probe(u);
      const h = entropy(u.subarray(0, Math.min(u.length, 1 << 20)));
      disk.push({ ...f, disk: u.length, magic: u.subarray(0, 8).toString('hex'), entropy: h, words: words3 });
      if (['fLaC', 'RIFF', '<?xm', 'PK\u0003\u0004'].includes(magic) || words3.length > 0) bad.push(`file ${f.id}: readable (${magic} ${words3.join(',')})`);
      if (f.pub !== '') bad.push(`file ${f.id}: public type ${f.pub}`);
    }
  }
  return { libKind, nameLen: Number(nameLen), kinds, entries: entries.length, versions: versions.length, files: fileRows, disk, bad, minH };
}

/* -- the drive ------------------------------------------------------------------------------------------------------------------- */

const clockOf = (s) => { const m = /(\d+):(\d+(?:\.\d+)?)/.exec(s ?? ''); return m === null ? NaN : Number(m[1]) * 60 + Number(m[2]); };
const cpuLoad = () => {
  if (process.platform !== 'win32') return null;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average'], { encoding: 'utf8' });
  const v = Number((r.stdout ?? '').trim());
  return Number.isFinite(v) ? v : null;
};

export async function run(kit) {
  const rows = [];
  const r = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, `e2e: ${name}`, value, unit, limit, ok));
  if (process.env.CANTORIUM_E2E !== '1') { r('the real app against a local API and database', 'skipped', '', 'CANTORIUM_E2E=1 with a local API, Vite and LocalDB', null); return rows; }
  if (process.env.NO_BROWSER === '1') { r('the real app against a local API and database', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  const exe = findBrowser();
  if (exe === null) { r('a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE)', false); return rows; }
  const APP_URL = (process.env.CANTORIUM_E2E_APP ?? 'http://127.0.0.1:5261/').replace(/\/?$/, '/');
  const SQL = process.env.CANTORIUM_E2E_SQL ?? '(localdb)\\rccant';
  const DB = process.env.CANTORIUM_E2E_DB ?? 'rc_cant';
  const FILES = process.env.CANTORIUM_E2E_FILES ?? null;
  let sql;
  try { sql = sqlRunner(SQL, DB); } catch (e) { r('the local database', SQL, '', String(e.message), false); return rows; }
  try { const h = await (await fetch(`${APP_URL}api/health`)).json(); if (h?.ok !== true) throw new Error(JSON.stringify(h)); } catch (e) { r('the app and its API answer', 'no', '', `${APP_URL}api/health: ${String(e?.message ?? e).slice(0, 120)}`, false); return rows; }

  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'e2e');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-e2e-'));
  const profile = await mkdtemp(join(tmpdir(), 'cantorium-e2e-edge-'));
  const downloads = join(dir, 'downloads');
  await mkdir(downloads, { recursive: true });
  const phase = { name: 'start' };
  const load = [];
  const noteLoad = (at) => { const v = cpuLoad(); load.push(`${at} ${v ?? '?'} %`); return v; };
  let b = null;
  const login = `zz-cant-${Math.random().toString(36).slice(2, 8)}`;
  const AREA_NAME = `zz-cant Chór ${login.slice(-4)}`;
  const STUDIO_NAME = `zz-cant Studio ${login.slice(-4)}`;
  const T = {};
  try {
    noteLoad('start');
    const voice = await singer(kit);
    const wavFile = join(dir, 'mic.wav');
    await writeFile(wavFile, voice.wav(PRE));
    const quartet = join(kit.FIXTURES, QUARTET).split('/').join(sep);
    b = await launch(exe, profile, wavFile, downloads, phase);
    const shot = async (name, full = false) => { await sleep(300); await b.shot(join(shots, `${name}.png`), full); };
    const tap = async (sel) => { const p = await b.eval(`__e2e.rect(${JSON.stringify(sel)})`); if (p == null) return false; await b.click(p.x, p.y); return true; };
    const tapText = async (sel, text) => { const p = await b.eval(`__e2e.rectText(${JSON.stringify(sel)}, ${JSON.stringify(text)})`); if (p == null) return false; await b.click(p.x, p.y); return true; };
    const typeInto = async (sel, text) => { if (!(await tap(sel))) return false; await sleep(100); await b.type(text); return true; };
    const has = (sel) => b.eval(`__e2e.has(${JSON.stringify(sel)})`);
    const text = (sel) => b.eval(`__e2e.text(${JSON.stringify(sel)})`);
    const texts = (sel) => b.eval(`__e2e.texts(${JSON.stringify(sel)})`);
    const count = (sel) => b.eval(`__e2e.count(${JSON.stringify(sel)})`);
    const hash = () => b.eval('location.hash');
    const hashLog = async () => (await b.eval(`(window.__e2eHashes || []).map((x) => (x.t / 1000).toFixed(1) + ' s ' + (x.h || '(none)')).join(' → ')`)) ?? '';
    const appReady = `!!document.querySelector('.wk-nav, form.wk-signin, [data-ct]')`;
    const goHash = async (h) => { await b.eval(`location.hash = ${JSON.stringify(h)}`); await sleep(300); };
    const problemsOf = (name) => b.problems.filter((p) => p.phase === name).map((p) => p.text);
    /* Layout of one screen at the window's 1440 px: one row per screen, every problem named (lead's request, 2026-12-25). */
    const layoutRow = async (what, root, shotName) => {
      const L = await b.eval(`__e2e.layout(${JSON.stringify(root)})`);
      const bad = L == null ? [`${root} not found`] : [
        ...(L.sideways > 0 ? [`the page scrolls sideways by ${L.sideways} px`] : []),
        ...L.beyond.map((x) => `past the right edge: ${x}`),
        ...L.overlaps.map((x) => `overlap: ${x}`),
        ...L.clipped.map((x) => `text cut: ${x}`),
        ...L.wrapped.map((x) => `short label broken over lines: ${x}`)];
      r(`layout (window 1440 px, page ${L?.width ?? '?'} px): ${what}`, bad.length === 0 ? 'clean' : `${bad.length} problems`, '',
        `${bad.length === 0 ? 'no overlap, nothing cut or past the edge, no sideways scroll' : bad.join(' | ').slice(0, 1800)}; screenshot ${shotName}.png`, bad.length === 0);
    };
    const say = (name, extra = '') => { const p = problemsOf(name); return p.length === 0 ? `no console errors${extra}` : `${p.length} console errors: ${p.slice(0, 2).join(' | ').slice(0, 300)}${extra}`; };

    /* -- 1. register ------------------------------------------------------------------------------------------------------------ */
    phase.name = 'register';
    await b.open(`${APP_URL}#/workspace`);
    if (!(await b.until(`!!document.querySelector('form.wk-signin')`, 60000))) throw new Error('the sign-in form did not appear');
    await tap('form.wk-signin .wk-swap .wk-link-btn');
    await b.until(`!!document.querySelector('form.wk-signin input[autocomplete="nickname"]')`, 5000);
    await typeInto('form.wk-signin input[autocomplete="username"]', login);
    await typeInto('form.wk-signin input[type="password"]', PASSWORD);
    await typeInto('form.wk-signin input[autocomplete="nickname"]', 'Zz Cant');
    await shot('01-register');
    const t0 = Date.now();
    await tap('form.wk-signin .wk-signin-go');
    const inside = await b.until(`!document.querySelector('form.wk-signin') && !!document.querySelector('.wk-nav')`, 300000, 500);
    T.register = (Date.now() - t0) / 1000;
    const local = Number(sql(`SELECT CONCAT(COUNT(*), '') FROM app.account WHERE login_id = N'${login}'`)[0] ?? 0);
    await shot('02-signed-in');
    r('register a fresh account through the sign-in form (keys made in the browser)', inside ? login : 'not signed in', '', `signed in, the account in the LOCAL database (${local} row); ${T.register.toFixed(1)} s; ${say('register')}`, inside && local === 1);
    if (!inside || local !== 1) throw new Error(local !== 1 ? 'the account is not in the local database: stopped (the app may talk to another API)' : 'registration did not finish');

    /* -- 2. the menu, an area ---------------------------------------------------------------------------------------------------- */
    phase.name = 'menu';
    await sleep(2500);
    const menu1 = await b.eval(`__e2e.attrs('[data-nav]', 'data-nav')`);
    phase.name = 'area';
    await goHash('#/workspace/areas/new');
    await b.until(`!!document.querySelector('form.wk-form input')`, 30000);
    await typeInto('form.wk-form input', AREA_NAME);
    const ta = Date.now();
    await tap('form.wk-form button[type="submit"]');
    const areaMade = await b.until(`location.hash.replace(/\\?.*$/, '') === '#/workspace/areas' && document.body.textContent.includes(${JSON.stringify(AREA_NAME)})`, 120000, 300);
    T.area = (Date.now() - ta) / 1000;
    await shot('03-area');
    r('an area the account leads (Groups → new)', areaMade ? AREA_NAME : 'not made', '', `made in ${T.area.toFixed(1)} s; ${say('area')}`, areaMade);
    phase.name = 'menu';
    await goHash('#/workspace');
    await sleep(2500);
    const menu2 = (await b.eval(`__e2e.attrs('[data-nav]', 'data-nav')`)) ?? [];
    await shot('04-menu');
    /* An account that leads no page gets the basic menu (Knowledge and Learning only, `WorkspaceFrame.tsx` `leadsNoPage`): the
       Cantorium follows the Library there — both absent or both present. */
    const basicSame = menu2.includes('cantorium') === menu2.includes('library');
    r('menu of an account without a page: the Cantorium shown exactly when the Library is', `cantorium ${menu2.includes('cantorium') ? 'shown' : 'absent'}, library ${menu2.includes('library') ? 'shown' : 'absent'}`, '',
      `consistent (basic menu); after registering: ${(menu1 ?? []).join(' ')}; after the area: ${menu2.join(' ')}`, basicSame);

    /* A page address opened on the local service beforehand (`slug add`, CANTORIUM_E2E_SLUG="path:code") and claimed here as a
       person does: the account leads a page, the full menu follows. */
    let viaMenu = false;
    const slug = process.env.CANTORIUM_E2E_SLUG ?? '';
    if (slug.includes(':')) {
      phase.name = 'page';
      const [path, code] = [slug.slice(0, slug.indexOf(':')), slug.slice(slug.indexOf(':') + 1)];
      await goHash('#/workspace/pages');
      await b.until(`!!document.querySelector('details.wk-fold summary')`, 30000);
      await tap('details.wk-fold summary');
      await b.until(`!!document.querySelector('details.wk-fold[open] form input')`, 5000);
      await typeInto('details.wk-fold form input', path);
      await typeInto('details.wk-fold form input[autocomplete="off"]', code);
      await tap('details.wk-fold form button[type="submit"]');
      const claimed = await b.until(`!document.querySelector('details.wk-fold form .wk-error') && document.body.textContent.includes(${JSON.stringify(path)}) && !(document.querySelector('details.wk-fold form input')?.value)`, 60000, 300);
      await b.open(`${APP_URL}#/workspace`);
      await b.until(`!!document.querySelector('.wk-nav')`, 60000);
      await sleep(2500);
      const menu3 = (await b.eval(`__e2e.attrs('[data-nav]', 'data-nav')`)) ?? [];
      const label = await text('a[data-nav="cantorium"]');
      await shot('04b-full-menu');
      viaMenu = menu3.includes('cantorium');
      if (viaMenu) await tap('a[data-nav="cantorium"]');
      const opens = viaMenu && await b.until(`location.hash.startsWith('#/workspace/cantorium') && !!document.querySelector('.ct-new-studio, [data-ct="studios"], [data-ct="new-session"]')`, 30000);
      r('full menu (the account leads a page): the Cantorium entry is there and opens the Cantorium', viaMenu ? `“${(label ?? '').trim()}”` : 'absent', '',
        `page ${path} claimed ${claimed}; menu ${menu3.join(' ')}; opens the studio list ${opens}; ${say('page')}`, claimed && viaMenu && opens && (label ?? '').includes('Cantorium'));
      viaMenu = viaMenu && opens;
    }

    /* -- 3. the area's Cantorium --------------------------------------------------------------------------------------------------- */
    phase.name = 'studio';
    if (!viaMenu) await goHash('#/workspace/cantorium');
    let listed = await b.until(`!!document.querySelector('.ct-new-studio')`, 60000);
    await shot('05-studio-list');
    /* Run 3 found the list gone a moment after the menu tap, the home screen in its place: the address history says what moved it. */
    await sleep(3000);
    let bounced = '';
    if (!(await has('.ct-new-studio'))) {
      bounced = `the studio list went away by itself: now ${await hash()}; addresses since load ${await hashLog()}; navigations ${b.navs.slice(-10).join(' | ')}`;
      await shot('05x-studio-list-gone');
      r('the studio list stays where the menu entry put it', 'went away', '', bounced, false);
      await goHash('#/workspace/cantorium');
      listed = await b.until(`!!document.querySelector('.ct-new-studio')`, 60000);
      await sleep(3000);
    }
    /* Name, Who sees it → the area, Found. Returns what happened; a first failure is written down with the screen's step-by-step
       state and the address history, then tried once more by address so the rest of the hour still runs. */
    const found = async (attempt) => {
      const steps = [];
      const note = async (what) => steps.push(`${what}: form ${await has('.ct-new-studio')}, ${await hash()}`);
      await note('before');
      await typeInto('.ct-new-studio input', STUDIO_NAME);
      await sleep(300);
      await note('name typed');
      await tap('.ct-new-studio .ui-pick');
      /* The popup is first put in the DOM hidden at the top left corner and placed a moment later (TreePick's `spot`): a tap at
         a row measured before that went to the brand link underneath and opened the home screen (runs 3, 4 and 8). Wait until
         it stands where it is drawn. */
      await b.until(`(() => { const p = document.querySelector('.ui-pick-pop'); if (!p || getComputedStyle(p).visibility !== 'visible') return false; const r = p.getBoundingClientRect(); return r.width > 0 && r.top > 0 && !!p.querySelector('[role="tree"] [role="treeitem"]'); })()`, 10000);
      await sleep(450);
      await note('picker open');
      await tapText('[role="tree"] [role="treeitem"]', AREA_NAME);
      await sleep(400);
      const picked = await text('.ct-new-studio .ui-pick');
      await note('area picked');
      const ts = Date.now();
      await tap('.ct-new-studio button.ui-work');
      const opened = await b.until(`/#\\/workspace\\/cantorium\\/[0-9a-f-]{36}$/.test(location.hash) && !!document.querySelector('[data-ct="new-session"]')`, attempt === 1 ? 60000 : 120000, 300);
      return { picked, opened, seconds: (Date.now() - ts) / 1000, steps };
    };
    let made = await found(1);
    if (!made.opened) {
      await shot('05y-studio-first-try');
      r('found the Cantorium right after reaching it through the menu', 'not opened', '',
        `picked “${made.picked}”; steps ${made.steps.join(' / ')}; addresses since load ${await hashLog()}; navigations ${b.navs.slice(-10).join(' | ')}; ${say('studio')}`, false);
      await goHash('#/workspace/cantorium');
      listed = await b.until(`!!document.querySelector('.ct-new-studio')`, 60000);
      await sleep(3000);
      made = await found(2);
    }
    const { picked, opened } = made;
    T.studio = made.seconds;
    const studioId = /cantorium\/([0-9a-f-]{36})/.exec((await hash()) ?? '')?.[1] ?? null;
    const libRow = studioId === null ? '' : sql(`SELECT CONCAT(l.kind, '|', a.id) FROM app.library l JOIN app.area a ON a.id = l.area_id WHERE l.id = '${studioId}'`)[0] ?? '';
    await shot('06-studio-home');
    r('found the area\'s Cantorium (Who sees it → the area)', opened ? 'studio home' : 'not opened', '', `list shown ${listed}; picked “${picked}”; ${T.studio.toFixed(1)} s; DB: ${libRow}; ${say('studio')}${opened ? '' : `; steps ${made.steps.join(' / ')}; addresses since load ${await hashLog()}; navigations ${b.navs.slice(-10).join(' | ')}`}`, listed && opened && /^studio\|/.test(libRow) && (picked ?? '').includes(AREA_NAME));
    if (studioId === null) throw new Error('no studio');
    const studioHash = `#/workspace/cantorium/${studioId}`;

    /* -- 4. devices: ready check, calibration -------------------------------------------------------------------------------------- */
    phase.name = 'devices';
    await goHash(`${studioHash}/urzadzenia`);
    await b.until(`!!document.querySelector('[data-ct="ready"]')`, 60000);
    if (await has('[data-ct="allow"]')) { await tap('[data-ct="allow"]'); await sleep(1200); }
    await tap('[data-ct="open-mic"]');
    const micOpen = await b.until(`!!document.querySelector('[data-ct="devices"] [data-ct="meter"]')`, 20000);
    await tap('[data-ct="headphones"]');
    await sleep(300);
    await tap('[data-ct="level-run"]');
    const levelDone = await b.until(`!!document.querySelector('#ct-step-level .ct-advice')`, 45000);
    const advice = await text('#ct-step-level .ct-advice');
    const tc = Date.now();
    await tap('[data-ct="calibrate"]');
    const calDone = await b.until(`!!document.querySelector('[data-ct="latency-result"]') || !!document.querySelector('#ct-step-latency .wk-error') || document.querySelector('[data-ct="calibrate"]')?.getAttribute('data-work') === 'failed'`, 120000, 300);
    T.calibration = (Date.now() - tc) / 1000;
    await sleep(800);
    const calText = (await text('[data-ct="latency-result"]')) ?? (await text('#ct-step-latency .wk-error')) ?? (await text('#ct-step-latency'));
    const runs = await texts('[data-ct="runs"] li');
    const items = await b.eval(`__e2e.attrs('[data-ct="ready-item"]', 'data-id')`);
    const states = await b.eval(`__e2e.attrs('[data-ct="ready-item"]', 'data-state')`);
    const of = (x) => states?.[items?.indexOf(x) ?? -1];
    const readyWord = await text('[data-ct="ready"] [role="status"]');
    await shot('07-devices', true);
    await layoutRow('devices page', '[data-ct="devices"]', '07-devices');
    r('devices: permission, input, headphones, level (fake microphone)', `${of('permission')}/${of('input')}/${of('headphones')}/${of('level')}`, '', `ok/ok/ok/ok or warn; mic open ${micOpen}; level advice “${advice}”`, micOpen && levelDone && of('permission') === 'ok' && of('headphones') === 'ok');
    r('calibration with the fake microphone (no loopback possible: the input is a file, the output never reaches it)', calDone ? 'answered' : 'no answer', '', `an answer in words, not a crash: “${(calText ?? '').replace(/\s+/g, ' ').slice(0, 200)}”; runs: ${(runs ?? []).join(' / ').slice(0, 200)}; ${T.calibration.toFixed(1)} s`, calDone);
    r('the ready check', `${(items ?? []).length} items`, '', `${(items ?? []).map((x, i) => `${x}:${states?.[i]}`).join(' ')}; “${readyWord}”; ${say('devices')}`, (items ?? []).length > 0 && problemsOf('devices').length === 0);

    /* -- 5. a session from the quartet MusicXML ------------------------------------------------------------------------------------ */
    phase.name = 'session';
    await goHash(studioHash);
    await b.until(`!!document.querySelector('[data-ct="new-session"]')`, 30000);
    await tap('[data-ct="new-session"]');
    await b.until(`!!document.querySelector('[data-ct="new-session-dialog"] input[data-ct="score-file"]')`, 20000);
    const doc = await b.send('DOM.getDocument', { depth: -1 });
    const input = await b.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: 'input[data-ct="score-file"]' });
    await b.send('DOM.setFileInputFiles', { files: [quartet], nodeId: input.result.nodeId });
    const read = await b.until(`document.querySelectorAll('[data-ct="draft-track"]').length === 5`, 30000);
    const draft = await b.eval(`[...document.querySelectorAll('[data-ct="draft-track"] .ct-draft-name')].map((e) => e.value).join(', ')`);
    await shot('08-new-session');
    const tn = Date.now();
    await tap('[data-ct="create-session"]');
    const inSession = await b.until(`!!document.querySelector('[data-ct="record-mode"]') && document.querySelectorAll('[data-ct="track"]').length === 5`, 120000, 300);
    T.session = (Date.now() - tn) / 1000;
    const sessionHash = ((await hash()) ?? '').replace(/\?.*$/, '');
    const sessionId = /cantorium\/[0-9a-f-]{36}\/([^/]+)\//.exec(sessionHash)?.[1] ?? null;
    r('new session with the quartet MusicXML: 5 voices, the session screen', draft ?? 'none', '', `Sopran, Alt, Tenor, Bas, VP; opened in ${T.session.toFixed(1)} s at ${sessionHash}; ${say('session')}`, read && inSession && draft === 'Sopran, Alt, Tenor, Bas, VP' && sessionId !== null);
    if (!inSession) throw new Error('no session screen');
    const recordUrl = `${APP_URL}${sessionHash.replace(/\/(edycja|miks)$/, '/nagrywanie')}`;

    /* -- 6. room tone, then two takes of the lead ------------------------------------------------------------------------------- */
    phase.name = 'room tone';
    const toneShown = await b.until(`!!document.querySelector('[data-ct="room-tone"]')`, 15000);
    if (toneShown) {
      await tap('[data-ct="room-tone-record"]');
      await b.until(`!document.querySelector('[data-ct="room-tone"]') || [...document.querySelectorAll('[data-ct="room-tone"] button')].some((x) => /anyway/i.test(x.textContent))`, 60000);
      if (await has('[data-ct="room-tone"]')) await tapText('[data-ct="room-tone"] button', 'anyway');
    }
    const toneGone = await b.until(`!document.querySelector('[data-ct="room-tone"]')`, 30000);
    r('room tone before the first take', toneShown && toneGone ? 'recorded' : 'not done', '', say('room tone'), toneShown && toneGone);

    const lead = '[data-ct="voice-head"]:first-child + [data-ct="track"]';
    let pre = PRE;
    const takes = [];
    /* The fake microphone's file as the open stream reads it: its singing starts at `filePre`, it loops every `fileLen` s. */
    let filePre = pre, fileLen = 0;
    const recordTake = async (n, until, { crash = false, warm = false } = {}) => {
      phase.name = crash ? 'crash' : `take ${n}`;
      if (!warm) {
        /* A fresh page: the microphone opens again at the tap, and the fake file starts from its beginning. */
        const bytes = voice.wav(pre);
        await writeFile(wavFile, bytes);
        filePre = pre;
        fileLen = (bytes.length - 44) / 2 / SR;
        await b.open(recordUrl);
        await b.until(`!!document.querySelector('[data-ct="record-mode"]') && document.querySelectorAll('[data-ct="track"]').length === 5`, 90000, 300);
      }
      if (!/Sopran/.test((await text('[data-ct="record"]')) ?? '')) { await tap(`${lead} [data-ct="arm"]`); await sleep(400); }
      const armed = (await text('[data-ct="record"]')) ?? '';
      const before = (await b.eval(`__e2e.attrs('${lead} [data-ct="lane"]', 'data-take')`)) ?? [];
      let rewound = '';
      if (warm) {
        /* Run 5: right after a take the playhead stands where it stopped and the next take records from there (a 3.9 s piece at
           0:10). A person goes back to the start for a retake of the line: the transport's first button. */
        const at0 = clockOf(await text('.ct-clock-time'));
        await tap('[data-ct="transport"] .wk-icon-btn');
        await sleep(400);
        rewound = `playhead ${at0.toFixed(1)} s after the last take, ${clockOf(await text('.ct-clock-time')).toFixed(1)} s after “to start”`;
      }
      if (warm) {
        /* A retake on the same page: the microphone is open and the file loops on. Tap so that the session's 0 (≈ 0.3 s to start
           + the count-in after the tap) meets the singing in the file. */
        const g = await b.eval('window.__e2eGum.slice(-1)[0] ?? null');
        const lead0 = 0.3 + COUNT_IN_S;
        const nowPerf = await b.eval('performance.now()');
        if (g !== null && nowPerf !== undefined && fileLen > 0) {
          let target = g + (filePre - lead0) * 1000;
          while (target < nowPerf + 1500) target += fileLen * 1000;
          await sleep(Math.max(0, target - nowPerf - 25));
        }
      }
      const tap0 = Date.now();
      await tap('[data-ct="record"]');
      let s0 = null, gum = null, started = null, last = 0;
      const deadline = Date.now() + 120000;
      while (Date.now() < deadline) {
        const s = await b.eval(`({ now: performance.now(), clock: __e2e.text('.ct-clock-time'), stop: __e2e.has('[data-ct="stop"]'), gum: window.__e2eGum.slice(-1)[0] ?? null })`);
        if (s === undefined) { await sleep(50); continue; }
        if (s.stop && started === null) started = Date.now();
        last = clockOf(s.clock);
        if (s.stop && s0 === null && last > 0.15 && last < 3) { s0 = s.now - last * 1000; gum = s.gum; }
        if (s.stop && last >= until) break;
        await sleep(40);
      }
      if (crash) return { armed, startS: started === null ? NaN : (started - tap0) / 1000, at: last, before };
      await shot(`take-${n}-recording`);
      const tStop = Date.now();
      await tap('[data-ct="stop"]');
      await b.until(`document.querySelector('[data-ct="after-take"] [data-ct="rg-keep-take"]') !== null`, 60000, 200);
      await tap('[data-ct="after-take"] [data-ct="rg-keep-take"]');
      const saved = await b.until(`['saved', 'waiting'].includes(document.querySelector('[data-ct="after-take"]')?.getAttribute('data-phase'))`, 240000, 200);
      const savedS = (Date.now() - tStop) / 1000;
      const phaseNow = await b.eval(`__e2e.attr('[data-ct="after-take"]', 'data-phase')`);
      const afterText = ((await text('[data-ct="after-take"]')) ?? '').replace(/\s+/g, ' ').slice(0, 200);
      await b.until(`document.querySelectorAll('${lead} [data-ct="lane"]').length > ${before.length}`, 30000);
      const after = (await b.eval(`__e2e.attrs('${lead} [data-ct="lane"]', 'data-take')`)) ?? [];
      const id = after.find((x) => !before.includes(x)) ?? null;
      const lane = `${lead} [data-ct="lane"][data-take="${id}"]`;
      const tA = Date.now();
      const analysed = id !== null && await b.until(`!document.querySelector('${lane} .ct-analysis[data-state="queued"], ${lane} .ct-analysis[data-state="running"]')`, 300000, 300);
      const analysisS = (Date.now() - tA) / 1000;
      const aState = id === null ? 'none' : ((await b.eval(`__e2e.attr('${lane} .ct-analysis', 'data-state')`)) ?? 'done');
      const meta = (await text(`${lane} .ct-lane-meta`)) ?? '';
      /* Where the fake singer came in: the file started when the microphone opened (gum); session 0 fell at s0. */
      const inFile = s0 !== null && gum !== null ? ((s0 - gum) / 1000) % Math.max(1e-9, fileLen) : NaN;
      const entry = filePre - inFile;
      const one = { n, id, armed, warm, rewound, startS: started === null ? NaN : (started - tap0) / 1000, savedS, analysisS, aState, phase: phaseNow, afterText, meta, entry, pre: filePre, stopAt: last };
      takes.push(one);
      if (!warm && Number.isFinite(entry)) pre = (s0 - gum) / 1000;
      return one;
    };

    for (const n of [1, 2]) {
      /* Take 1 on a fresh page (the microphone opens at the tap); take 2 right after it on the same page, as a retake is made. */
      const k = await recordTake(n, TAKE_TO, { warm: n === 2 });
      noteLoad(`after take ${n}`);
      await shot(`take-${n}-saved`);
      if (n === 1) {
        await layoutRow('transport bar (Recording)', '[data-ct="transport"]', 'take-1-saved');
        await layoutRow('recording screen after a take (box, meter, roll)', '[data-ct="record-mode"]', 'take-1-saved');
        await b.eval(`document.querySelector('[data-ct="track"]')?.scrollIntoView({ block: 'center' })`);
        await shot('take-1-tracks');
        await layoutRow('recording screen after a take, the track rows in view', '[data-ct="record-mode"]', 'take-1-tracks');
        await b.eval('window.scrollTo(0, 0)');
      }
      const active = await b.eval(`[...document.querySelectorAll('${lead} [data-ct="lane"]')].filter((l) => l.querySelector('.ct-plays')).map((l) => l.dataset.take).join(',')`);
      r(`take ${n} of the lead: recorded, saved sealed, in the lane`, k.phase ?? 'none', '', `saved; “${(k.armed ?? '').trim()}” (${k.warm ? `same page, microphone open; ${k.rewound}` : 'fresh page, microphone opened by the tap'}); began ${k.startS.toFixed(1)} s after the tap; stopped at ${k.stopAt.toFixed(1)} s; lane “${k.meta}”; saved ${k.savedS.toFixed(1)} s after stop; box “${k.afterText}”; fake singer came in ${Number.isFinite(k.entry) ? `${(k.entry * 1000).toFixed(0)} ms` : '?'} after 0; playing lane ${active === k.id ? 'this take' : active}`,
        k.phase === 'saved' && k.id !== null && new RegExp(`take ${n} on Sopran`).test(k.armed) && /at −/.test(k.meta));
      r(`take ${n}: analysed in the background`, k.analysisS, 's', `done (the tag goes); state ${k.aState}; ${say(`take ${n}`)}`, k.aState === 'done');
    }
    T.takes = takes.map((k) => ({ saved: k.savedS, analysis: k.analysisS }));

    /* -- 7. what the service holds ------------------------------------------------------------------------------------------------- */
    phase.name = 'database';
    const words = [AREA_NAME, STUDIO_NAME, 'Wiecz', 'cantorium-quartet'];
    const held1 = await studioRows(sql, studioId, FILES, words);
    const kinds1 = Object.entries(held1.kinds).map(([k, v]) => `${k} ${v.n} (${v.bytes} B)`).join(', ');
    r('the local database holds the studio sealed: kinds and sizes', kinds1, '', `session, tracks, takes …; ${held1.versions} versions; ${held1.files.length} files (${held1.files.map((f) => f.size).join(', ')} B); name sealed ${held1.nameLen} B; entropy ≥ ${held1.minH.toFixed(2)} bit/B`, held1.libKind === 'studio' && (held1.kinds.take?.n ?? 0) === 2 && (held1.kinds.session?.n ?? 0) === 1);
    r('ciphertext only (no JSON, no FLAC/WAV/MusicXML, no names or words of the session)', held1.bad.length, 'readable', held1.bad.length === 0 ? `none in ${held1.entries} entries, ${held1.versions} versions${FILES === null ? '' : `, ${held1.disk.length} files on disk (magic ${held1.disk.map((d) => d.magic?.slice(0, 8)).join(' ')})`}` : held1.bad.slice(0, 3).join(' | '), held1.bad.length === 0 && (FILES === null || held1.disk.length === held1.files.length));

    /* -- 8. Edycja: suggestions, accept some, A/B ------------------------------------------------------------------------------- */
    phase.name = 'edit';
    await tap('[data-ct="tab-edit"]');
    const te = Date.now();
    const editOpen = await b.until(`!!document.querySelector('[data-ct="mode-edit"] .ct-ed')`, 60000, 300);
    /* The overview opens first; the suggestions are the next panel's. */
    await b.until(`document.querySelector('[data-panel="sugg"]') !== null`, 20000);
    await tap('[data-panel="sugg"]');
    const suggs = await b.until(`document.querySelectorAll('[data-sugg]').length > 0`, 240000, 500);
    T.edit = (Date.now() - te) / 1000;
    const nSugg = await count('[data-sugg]');
    const kinds = await b.eval(`[...document.querySelectorAll('[data-kind]')].map((e) => e.dataset.kind).join(', ')`);
    const allSugg = await b.eval(`[...document.querySelectorAll('[data-sugg]')].map((e) => (e.closest('[data-kind]')?.dataset.kind ?? '?') + ': ' + (e.querySelector('.ct-ed-sg-text > span')?.textContent ?? '').trim())`);
    T.suggestions = allSugg;
    const firstTexts = (allSugg ?? []).slice(0, 4).map((x) => x.slice(0, 90));
    const editedTrack = await text('.ct-ed-track.is-on .ct-ed-track-name');
    await shot('09-edit');
    await layoutRow('transport bar (Editing)', '[data-ct="transport"]', '09-edit');
    await layoutRow('Editing screen', '[data-ct="mode-edit"]', '09-edit');
    r('Edycja: the analysis gives suggestions', nSugg ?? 0, 'suggestions', `≥ 1 within 240 s (${T.edit.toFixed(1)} s); track ${editedTrack}; kinds ${kinds}; ${firstTexts.join(' | ')}`, editOpen && suggs && nSugg > 0);
    /* Runs 2 and 5 showed the roll's box blank in the screenshot while the record screen's roll drew: the canvas's own pixels
       (toDataURL), apart from what the compositor put into the screenshot. */
    await sleep(1500);
    const roll = await b.eval(`(() => {
      const c = document.querySelector('.ct-ed-canvas');
      if (!c) return null;
      let ink = -1;
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0, k = 0;
        for (let i = 0; i < d.length; i += 4 * 7) { k += 1; if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) + Math.abs(d[i + 3] - d[3]) > 24) n += 1; }
        ink = n / Math.max(1, k);
      } catch (e) { ink = -2; }
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, cw: Math.round(r.width), ch: Math.round(r.height), frames: c.dataset.frames ?? null, ms: c.dataset.drawMs ?? null, ink, url: c.toDataURL('image/png') };
    })()`);
    if (typeof roll?.url === 'string' && roll.url.includes(',')) await writeFile(join(shots, '09b-roll-canvas.png'), Buffer.from(roll.url.split(',')[1], 'base64'));
    r('Edycja: the piano roll draws (the canvas pixels themselves)', roll == null ? 'no canvas' : `${(roll.ink * 100).toFixed(1)} % ink`, '',
      roll == null ? '' : `canvas ${roll.w}×${roll.h} (box ${roll.cw}×${roll.ch}); frames ${roll.frames}; last draw ${roll.ms} ms; pixels in 09b-roll-canvas.png`, roll != null && roll.ink > 0.005);
    const ids = ((await b.eval(`__e2e.attrs('[data-sugg]:not(.is-accepted):not(.is-rejected)', 'data-sugg')`)) ?? []).slice(0, 3);
    for (const sid of ids) { await b.eval(`__e2e.click('[data-sugg="${sid}"] .ct-ed-sg-act button')`); await sleep(500); }
    const acceptedOk = await b.until(`document.querySelectorAll('.ct-ed-sg-item.is-accepted').length >= ${ids.length} && !document.querySelector('[data-saving]')`, 30000, 300);
    const accepted = await count('.ct-ed-sg-item.is-accepted');
    await shot('10-edit-accepted');
    r('accept some suggestions (saved with the take)', accepted ?? 0, 'accepted', `${ids.length} clicked; saved (no “saving” left); ${say('edit')}`, acceptedOk && accepted === ids.length && ids.length > 0);
    phase.name = 'A/B';
    const ab0 = await b.eval(`__e2e.attr('[data-act="ab"]', 'data-side')`);
    await tap('[data-act="ab"] button:first-child');
    await sleep(300);
    const ab1 = await b.eval(`__e2e.attr('[data-act="ab"]', 'data-side')`);
    const abWord = await text('[data-act="ab"]');
    /* After recording the playhead stands where the take stopped (past its end): back to the start first, as a person does. */
    const clockEnd = clockOf(await text('.ct-clock-time'));
    await tap('[data-ct="transport"] .wk-icon-btn');
    await sleep(400);
    const clockA = clockOf(await text('.ct-clock-time'));
    await tap('[data-act="play"]');
    const playing = await b.until(`document.querySelector('[data-act="play"]')?.getAttribute('aria-pressed') === 'true'`, 10000);
    await sleep(2500);
    const clockB = clockOf(await text('.ct-clock-time'));
    await shot('11-ab-original');
    await tap('[data-act="ab"] button:nth-of-type(2)');
    await sleep(1500);
    const ab2 = await b.eval(`__e2e.attr('[data-act="ab"]', 'data-side')`);
    const abWord2 = await text('[data-act="ab"]');
    const clockC = clockOf(await text('.ct-clock-time'));
    await tap('[data-act="play"]');
    await sleep(500);
    r('A/B: original and corrected while playing', `${ab0}→${ab1}→${ab2}`, 'side', `b→a→b (“${abWord}” / “${abWord2}”); playhead after recording ${clockEnd.toFixed(1)} s, to the start ${clockA.toFixed(1)} s; playing ${playing}, clock ${clockA.toFixed(1)} → ${clockB.toFixed(1)} (A) → ${clockC.toFixed(1)} s (B, still playing); ${say('A/B')}`, ab0 === 'b' && ab1 === 'a' && ab2 === 'b' && playing && clockB > clockA && clockC > clockB && problemsOf('A/B').length === 0);

    /* -- 9. Miks, export a WAV ----------------------------------------------------------------------------------------------------- */
    phase.name = 'mix';
    await tap('[data-ct="tab-mix"]');
    const tm = Date.now();
    const mixed = await b.until(`!!document.querySelector('[data-ct-mx-loud][data-lufs]')`, 240000, 500);
    T.mix = (Date.now() - tm) / 1000;
    await b.until(`![...document.querySelectorAll('[data-ct-mx-state]')].some((e) => ['rendering', 'loading'].includes(e.dataset.ctMxState))`, 180000, 500);
    const lufs = Number(await b.eval(`__e2e.attr('[data-ct-mx-loud]', 'data-lufs')`));
    const tp = Number(await b.eval(`__e2e.attr('[data-ct-mx-loud]', 'data-tp')`));
    const strips = await b.eval(`[...document.querySelectorAll('[data-ct-mx-strip]')].map((s) => (s.querySelector('.ct-mx-strip-name')?.textContent ?? s.dataset.ctMxStrip) + ':' + (s.querySelector('[data-ct-mx-state]')?.dataset.ctMxState ?? '-')).join(' ')`);
    await shot('12-mix');
    await layoutRow('transport bar (Mix)', '[data-ct="transport"]', '12-mix');
    await layoutRow('Mix screen', '[data-ct="mode-mix"]', '12-mix');
    r('Miks: the first mix (open → loudness)', T.mix, 's', `${lufs} LUFS, ${tp} dBTP (demo: −14 / ≤ −1); strips ${strips}; ${say('mix')}`, mixed && Math.abs(lufs + 14) <= 0.6 && tp <= -0.9);
    phase.name = 'export';
    await tapText('[data-ct="mode-mix"] button[aria-haspopup="menu"]', 'File');
    await sleep(400);
    await b.eval(`__e2e.clickText('[role="menuitem"], button', 'Export…')`);
    const exOpen = await b.until(`!!document.querySelector('[data-ct-ex="demo-wav"]')`, 20000);
    const exKeys = await b.eval(`__e2e.attrs('[data-ct-ex]', 'data-ct-ex')`);
    await shot('13-exports');
    const tx = Date.now();
    await tap('[data-ct-ex="demo-wav"]');
    const caught = await b.until(`window.__e2eDownloads.length > 0`, 240000, 500);
    let file = null;
    for (const end = Date.now() + 60000; file === null && Date.now() < end;) {
      const names = (await readdir(downloads)).filter((x) => !x.endsWith('.crdownload') && !x.endsWith('.tmp'));
      if (names.length > 0) file = join(downloads, names[0]); else await sleep(500);
    }
    T.export = (Date.now() - tx) / 1000;
    const meta = await b.eval('window.__e2eDownloads[0]');
    let wavInfo = null;
    if (file !== null) {
      await sleep(500);
      const bytes = new Uint8Array(await readFile(file));
      try {
        const a = voice.m.decodeWav(bytes);
        const l = voice.m.measureLoudness(a.channels, a.sr);
        let peak = 0;
        for (const ch of a.channels) for (const v of ch) peak = Math.max(peak, Math.abs(v));
        wavInfo = { sr: a.sr, bits: a.bits, channels: a.channels.length, seconds: a.channels[0].length / a.sr, lufs: l.integrated, tp: voice.m.truePeakDb(a.channels), peakDb: 20 * Math.log10(Math.max(peak, 1e-12)), size: bytes.length };
        await copyFile(file, join(shots, 'export-demo.wav'));
      } catch (e) { wavInfo = { error: String(e?.message ?? e) }; }
    }
    r('export the demo WAV: the downloaded file', wavInfo?.lufs ?? 'no file', 'LUFS', `a WAV on disk (${meta?.name}, ${wavInfo?.size} B, ${T.export.toFixed(1)} s): ${wavInfo?.bits}-bit ${wavInfo?.sr} Hz ×${wavInfo?.channels}, ${wavInfo?.seconds?.toFixed(1)} s, ${wavInfo?.tp?.toFixed(2)} dBTP${wavInfo?.error ? ` (${wavInfo.error})` : ''}; exports offered: ${(exKeys ?? []).join(' ')}; ${say('export')}`,
      exOpen && caught && wavInfo !== null && wavInfo.error === undefined && Math.abs(wavInfo.lufs + 14) <= 0.6 && wavInfo.tp <= -0.9 && wavInfo.seconds > 5);

    /* -- 10. reload: everything still there ------------------------------------------------------------------------------------- */
    phase.name = 'reload';
    await b.open(recordUrl);
    const back = await b.until(`document.querySelectorAll('${lead} [data-ct="lane"]').length === 2`, 90000, 300);
    const lanes = await b.eval(`__e2e.attrs('${lead} [data-ct="lane"]', 'data-take')`);
    await tap('[data-ct="tab-edit"]');
    await b.until(`document.querySelector('[data-panel="sugg"]') !== null`, 60000);
    await tap('[data-panel="sugg"]');
    await b.until(`document.querySelectorAll('[data-sugg]').length > 0`, 180000, 500);
    await sleep(800);
    const acceptedBack = await count('.ct-ed-sg-item.is-accepted');
    const suggBack = await count('[data-sugg]');
    const panelBack = await b.eval(`document.querySelector('[data-panel][aria-selected="true"]')?.dataset.panel ?? 'none'`);
    const headBack = await text('.ct-ed-sg-head');
    await shot('13b-edit-after-reload');
    const editedBack = await text('.ct-ed-track.is-on .ct-ed-track-name');
    await tap('[data-ct="tab-mix"]');
    await b.until(`!!document.querySelector('[data-ct-mx-loud][data-lufs]')`, 240000, 500);
    const lufsBack = Number(await b.eval(`__e2e.attr('[data-ct-mx-loud]', 'data-lufs')`));
    await shot('14-after-reload');
    r('after a reload: both takes, the accepted suggestions and the mix are still there', `${lanes?.length ?? 0} takes / ${acceptedBack} accepted / ${lufsBack} LUFS`, '', `2 / ${accepted} / ${lufs} ± 0.2 (track ${editedBack}; panel ${panelBack}, ${suggBack} suggestions, “${headBack}”); ${say('reload')}`,
      back && (lanes ?? []).every((x) => takes.some((k) => k.id === x)) && acceptedBack === accepted && Math.abs(lufsBack - lufs) <= 0.2);

    /* On 2026-12-26 one run waited in vain for the suggestions after the reload: reload several times, and say what stood there. */
    phase.name = 'reloads';
    const RELOADS = Number(process.env.CANTORIUM_RELOADS ?? 3);
    const seen = [];
    for (let i = 0; i < RELOADS; i += 1) {
      await b.open(recordUrl);
      await b.until(`document.querySelectorAll('${lead} [data-ct="lane"]').length === 2`, 90000, 100);
      await tap('[data-ct="tab-edit"]');
      await b.until(`document.querySelector('[data-panel="sugg"]') !== null`, 30000, 50);
      const y0 = await b.eval(`document.querySelector('[data-panel="sugg"]').getBoundingClientRect().top`);
      const t0 = Date.now();
      await tap('[data-panel="sugg"]');
      const got = await b.until(`document.querySelectorAll('.ct-ed-sg-item.is-accepted').length === ${accepted}`, 25000, 100);
      const st = await b.eval(`({ panel: document.querySelector('[data-panel][aria-selected="true"]')?.dataset.panel ?? 'none', n: document.querySelectorAll('[data-sugg]').length, text: (document.querySelector('[data-ct="mode-edit"]')?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 400) })`);
      await sleep(1500);
      const moved = Math.round((await b.eval(`document.querySelector('[data-panel="sugg"]').getBoundingClientRect().top`)) - y0);
      seen.push({ got, s: (Date.now() - t0) / 1000, moved, ...st });
      if (!got) await shot(`14b-reload-${i + 1}`);
    }
    const missed = seen.filter((x) => !x.got);
    r('several reloads: the accepted suggestions stand there each time', `${seen.length - missed.length} of ${seen.length}`, '', `tabs moved ${seen.map((x) => x.moved).join(' ')} px${missed.map((x) => ` | panel ${x.panel}, ${x.n} suggestions: ${x.text}`).join('')}; ${say('reloads')}`, missed.length === 0);

    /* -- 11. the tab killed while recording → offered on the next start ---------------------------------------------------------- */
    const k3 = await recordTake(3, 5, { crash: true });
    await b.crash();
    phase.name = 'recovery';
    const tr = Date.now();
    await b.open(`${APP_URL}${studioHash}`);
    await b.until(appReady, 60000);
    let offered = false;
    for (const end = Date.now() + 60000; !offered && Date.now() < end;) {
      offered = (await has('[data-ct="recovery"]')) === true;
      if (!offered) { await b.eval(`window.dispatchEvent(new Event('focus'))`); await sleep(2000); }
    }
    const offerText = ((await text('[data-ct="recovery"]')) ?? '').replace(/\s+/g, ' ').slice(0, 220);
    await shot('15-recovery-offered');
    r('renderer killed 5 s into a take → the studio home offers it', offered ? 'offered' : 'not offered', '', `offered within 60 s (${((Date.now() - tr) / 1000).toFixed(1)} s): “${offerText}”; killed at ${k3.at.toFixed(1)} s (${(k3.armed ?? '').trim()}, began ${k3.startS.toFixed(1)} s after the tap)`, offered);
    let recovered = false;
    if (offered) {
      await tap('[data-ct="recovery"] button.ui-work');
      recovered = await b.until(`!document.querySelector('[data-ct="recovery"]')`, 180000, 500);
      await shot('16-recovered');
      await b.open(recordUrl);
      await b.until(`document.querySelectorAll('${lead} [data-ct="lane"]').length >= 3`, 90000, 300);
      const lanes3 = (await b.eval(`__e2e.attrs('${lead} [data-ct="lane"]', 'data-take')`)) ?? [];
      const id3 = lanes3.find((x) => !takes.some((k) => k.id === x));
      const meta3 = id3 === undefined ? '' : (await text(`${lead} [data-ct="lane"][data-take="${id3}"] .ct-lane-meta`)) ?? '';
      const l3 = `${lead} [data-ct="lane"][data-take="${id3}"]`;
      const an3 = id3 !== undefined && await b.until(`!document.querySelector('${l3} .ct-analysis[data-state="queued"], ${l3} .ct-analysis[data-state="running"]')`, 300000, 500);
      const st3 = id3 === undefined ? 'none' : ((await b.eval(`__e2e.attr('${l3} .ct-analysis', 'data-state')`)) ?? 'done');
      await shot('17-three-takes');
      r('the recovered take saved into the lead\'s lane', lanes3.length, 'takes', `3; recovered lane “${meta3}” (≥ ${(k3.at - 1).toFixed(1)} s of music kept); analysis ${st3}; ${say('recovery')}`, recovered && lanes3.length === 3 && an3 && st3 !== 'failed');
    }

    /* -- 12. the database at the end ------------------------------------------------------------------------------------------- */
    phase.name = 'database';
    const held = await studioRows(sql, studioId, FILES, words);
    const kindsEnd = Object.entries(held.kinds).map(([k, v]) => `${k} ${v.n} (${v.bytes} B)`).join(', ');
    r('at the end the local database holds', kindsEnd, '', `${held.versions} versions; ${held.files.length} files, ${held.files.reduce((s, f) => s + f.size, 0)} B${FILES === null ? '' : `; on disk: ${held.disk.map((d) => `${d.disk} B H=${d.entropy?.toFixed(3)}`).join(', ')}`}; min entropy of sealed docs ≥ 1 KB: ${held.minH.toFixed(3)} bit/B`, (held.kinds.take?.n ?? 0) >= 3);
    r('ciphertext only at the end', held.bad.length, 'readable', held.bad.length === 0 ? 'none' : held.bad.slice(0, 3).join(' | '), held.bad.length === 0);
    T.held = held;

    /* -- the record ---------------------------------------------------------------------------------------------------------------- */
    const allProblems = b.problems.map((p) => `[${p.phase}] ${p.text}`);
    r('console errors in the whole run', allProblems.length, '', allProblems.length === 0 ? 'none' : allProblems.slice(0, 4).join(' | ').slice(0, 600), allProblems.length === 0);
    const reqs = b.failed.filter((f) => !(f.phase === 'register' && f.status === 401));
    r('requests that failed (not counting the 401 before signing in)', reqs.length, '', reqs.length === 0 ? 'none' : reqs.slice(0, 4).map((f) => `[${f.phase}] ${f.method} ${f.url} → ${f.status} ${f.body}`).join(' | ').slice(0, 600), reqs.length === 0);
    noteLoad('end');
    r('timings and load', `register ${T.register?.toFixed(1)} s, studio ${T.studio?.toFixed(1)} s, session ${T.session?.toFixed(1)} s, takes saved ${takes.map((k) => k.savedS.toFixed(1)).join('/')} s, analysis ${takes.map((k) => k.analysisS.toFixed(1)).join('/')} s, edit ${T.edit?.toFixed(1)} s, mix ${T.mix?.toFixed(1)} s, export ${T.export?.toFixed(1)} s`, '', `CPU ${load.join(', ')}; account ${login}; screenshots ${shots}`, null);
    if (process.env.CANTORIUM_E2E_DUMP !== undefined) await writeFile(process.env.CANTORIUM_E2E_DUMP, JSON.stringify({ login, studioId, sessionId, takes, T: { ...T, held: undefined }, held: { ...held, disk: held.disk }, problems: b.problems, failed: b.failed, load }, null, 2));
  } catch (e) {
    r(`the run stopped at “${phase.name}”`, 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
    if (b !== null) {
      await b.shot(join(shots, `broken-${phase.name.replace(/\W+/g, '-')}.png`)).catch(() => undefined);
      const allProblems = b.problems.map((p) => `[${p.phase}] ${p.text}`);
      r('console errors before it stopped', allProblems.length, '', allProblems.slice(-4).join(' | ').slice(0, 600), allProblems.length === 0);
      r('requests that failed before it stopped', b.failed.length, '', b.failed.slice(-4).map((f) => `[${f.phase}] ${f.method} ${f.url} → ${f.status} ${f.body}`).join(' | ').slice(0, 600), null);
      if (process.env.CANTORIUM_E2E_DUMP !== undefined) await writeFile(process.env.CANTORIUM_E2E_DUMP, JSON.stringify({ login, phase: phase.name, T, problems: b.problems, failed: b.failed, load }, null, 2)).catch(() => undefined);
    }
  } finally {
    if (b !== null) await b.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    await rm(profile, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
