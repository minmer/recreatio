/**
 * 2026-12-22 — THE FRAME OF THE BENCH (order §5, §6, §8, §9.1; ledger F1–F4, F7–F9, T1–T12, S1–S4), measured in a real browser.
 *
 * The page (scripts/fixtures/bench/frame.tsx) is the real controller (`useBench`), the real frame (`Workbench`), the real kits
 * (`readBenchKits` over the shipped originals plus two fixture kits) and the real runner, with two small fake objects. Checked:
 *   - the object (with its header) takes ≥ 85 % of the height with nothing unfolded, at 390×844 and 1280×800 (F3)
 *   - it keeps ≥ `objectMin` of the height with any tray, the properties, an ask, the shelf or the task list open; a tray ≤ 40 %
 *   - nothing stands beside the object at 390×844, 844×390, 1280×800, 360×740, 768×1024 (F2); the phone on its side puts the task
 *     line and the toolbox into one row, the task in one line (F4)
 *   - the category words fit at 360 px in en, de and pl for the text, scene, program and a foreign toolbox (T11); 44 px targets
 *   - tray, properties, task list and ask open one at a time (F8); Esc goes outwards one level at a time (T5, §6.5)
 *   - the tool in the hand is visible in two places (T6) and the cursor changes; one undo reverts a whole tool run of several
 *     steps (T10); the categories and the tray's entries stand at the same x before and after use (T1, F9)
 *   - a change of task changes nothing on the bench (F1); `from` keeps the place of a later category (T12)
 *   - the keyboard (a fake `visualViewport`) never covers the field being typed into, and the object stays visible (F7)
 *   - keys 1–5, `/`, X; a low tray stays, a high one closes when something is taken (T2); a third level with ‹ (T3)
 *   - two objects below on an upright phone and beside on a wide screen, the divider (drag, double tap = half), a third replaces the
 *     second; a link number brings the other object along (S1, S2); three zoom levels (S3)
 *   - the task list over the bench, at most half its height, as list and as tree, a locked task says why (S4)
 *   - unusable tools stay visible and say why (T9)
 *   - the stored state of a bench (benchStore.tsx): v2 kept per bench, an old `{sign, shot}` read as one object, the old API intact
 *   - an object's own tools (`tools()`) beside the kits' (a name of the kits stays theirs), the thing just laid is touched (`lastMade`),
 *     the tool is the hand on the object while a place is asked (with what it is bound to), each object opens at its own zoom level
 *   - one registry of groups over several objects: the same name, colour and letter in the text and on the board; renamed, recoloured
 *     and removed from the frame, each one entry of undo (G4, G5)
 *   - the real calculator (package CALC): its button in the task line and beside a number the bench asks; its dock covers nothing of
 *     the frame and takes at most half; while it is open the asked number is its answer slot, the ask's row and the toolbox wait, and
 *     the object keeps `objectMinCalc` (a third) of the WHOLE height at 390×844 and 360×740; its result is set by the runner (R1)
 *   - the kits of a world (`benchKitsOfWorld`, package KITS): a tool of the world's copy of a kit runs, not the app's original
 *   - nothing the learner built is lost (WB-FRAME-27/28, B3–B11): a state handed in later is laid on when nothing was done here; after
 *     a change the younger stays and the other is one step of undo away; its own state coming back is no news; another sign empties
 *     the registry, the tasks done and undo and lays each object's own start; objects that come later get their snapshot, objects not
 *     on the bench keep theirs, a snapshot that cannot be opened stays as stored (its object not changed), one that fails too, never
 *     more than 16; emptying asks when there is work and is one step of undo; version 2 has places of its own (an old reader never
 *     writes over it, what it built later stands as its one object), the progress keeps them whole, a clock behind still ranks by
 *     the stamp it was kept with
 *   - the task line on a phone (WB-FRAME-29, F4b): Help is its icon alone on a line narrower than 30rem (its word for screen readers,
 *     44 px), the task gets its room and is cut at a word without a comma before "…" — pl, de, en at 360 px, pl at 390, on its side
 *     and wide; the cut itself in node
 *   - the check leaves nothing open behind it: it ends by itself, 0 when everything passed, 1 otherwise; its browser is ended for
 *     certain first, also one that does not answer and whose id is unknown (WB-FRAME-30, part 3b)
 *
 * SHOTS=<dir> writes the pictures (Polish, 390×844, 844×390, 1280×800, 360×740; the calculator open at 390×844 and 360×740; the question
 * before emptying at 390×844 and 360×740). No browser: FAIL, unless NO_BROWSER=1 (SKIP).
 * VERBOSE=1 prints every check that passed too (with what it measured).
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Browser, findBrowser } from '../mcp/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const SHOTS = process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });

const fails = [];
let passed = 0;
const VERBOSE = process.env.VERBOSE === '1';
const ok = (cond, label) => {
  if (cond) { passed += 1; if (VERBOSE) console.log('  ok  ', label); } else { fails.push(label); console.log('  FAIL', label); }
};

/* -- 1. the page ------------------------------------------------------------------------------------------------------------------- */

const { build } = createRequire(join(FE, 'package.json'))('esbuild');
const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));

async function buildPage(out) {
  let dsrc = '';
  const parts = {};
  for (const lang of ['pl', 'en', 'de']) {
    parts[lang] = [];
    for (const f of readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json'))) {
      const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dsrc += `import ${id} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dsrc += `(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  writeFileSync(join(out, 'dicts.ts'), dsrc);
  writeFileSync(join(out, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'fixtures/bench/frame.tsx'))};\n`);
  await build({
    entryPoints: { frame: join(out, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(out, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')],
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  /* `?vv=1`: a visualViewport the check moves (the keyboard of a phone) */
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.clear();}catch(e){}
if(q.get('vv')==='1'){var t=new EventTarget();window.__kb=0;Object.defineProperty(t,'height',{get:function(){return innerHeight-window.__kb}});
Object.defineProperty(t,'width',{get:function(){return innerWidth}});Object.defineProperty(t,'offsetTop',{get:function(){return 0}});
Object.defineProperty(t,'offsetLeft',{get:function(){return 0}});Object.defineProperty(t,'scale',{get:function(){return 1}});
Object.defineProperty(window,'visualViewport',{value:t,configurable:true});}})()`;
  const html = join(out, 'frame.html');
  writeFileSync(html, `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="out/frame.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/frame.js"></script></body></html>`);
  return html;
}

/* The helpers inside the page. */
const HELPERS = `(() => {
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; };
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
  const click = async (s) => { const e = typeof s === 'string' ? q(s) : s; if (!e) throw new Error('nothing at ' + s); e.click(); await frame(); };
  const key = async (k, o = {}) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })); await frame(); };
  const panels = () => qa('.bn-panel, .bn-list').filter(vis).length;
  const m = () => {
    const root = q('.bn'), work = q('.bn-work');
    return { root: R(root), work: R(work), line: vis(q('.bn-line-wrap')) ? R(q('.bn-line-wrap')) : null, box: R(q('.bn-box-wrap')),
      panel: vis(q('.bn-panel')) ? R(q('.bn-panel')) : null, list: vis(q('.bn-list')) ? R(q('.bn-list')) : null, layout: root.dataset.bnLayout };
  };
  const word = (i, obj = 'text') => q('[data-demo="' + obj + '"] [data-w="' + i + '"]');
  window.__h = { R, vis, q, qa, frame, click, key, panels, m, word };
})()`;

/* -- 2. the browser ---------------------------------------------------------------------------------------------------------------- */

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-bench-frame-check: no browser found (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-bench-frame-check: no Edge/Chrome found (BROWSER_EXE), or NO_BROWSER=1 to skip.');
  process.exit(1);
}

/*
 * What kept node running after the last check: the store bundled in part 3 pulls in `core/session.ts`, which makes this process a
 * key giver on import (`keyring.serve` opens a `BroadcastChannel`, and an open channel keeps node alive). Every channel made in this
 * process is kept here and closed at the end, on failure too; whatever else stays open is named as a failure (part 4).
 */
const channels = [];
const RealChannel = globalThis.BroadcastChannel;
if (RealChannel !== undefined) {
  globalThis.BroadcastChannel = class KeptChannel extends RealChannel {
    constructor(name) { super(name); channels.push(this); }
  };
}

/*
 * The browser has ended before anything is counted (part 4). `Browser.close` (mcp/cdp.mjs) asks (5 s at most), kills what it knows and
 * waits half a second. On a busy machine (a type check beside it) that was not the end. Seen with VERBOSE: the question went unanswered,
 * and after waiting for the socket (3 s) and the started process (10 s) and killing that process, socket, process and pipe were all still
 * open — the browser itself lived on (Edge hands over from the started process; when the browser's own id was not learnt at the start, the
 * kill of `close()` misses it, and a browser killed alone leaves children that hold the pipe). So:
 *  - a missing id is asked again right after the start (30 s); the port the browser listens on names it as a last resort;
 *  - at the end the browser is asked, then its socket must close and the started process end (exit and pipe) — bounded;
 *  - what still lives is ended with its whole tree (taskkill /T /F on Windows), and only what is surely ours: the browser while its socket
 *    is open (it is the one listening on that port), the started process while node still holds it (its id cannot be taken by another);
 *  - a pipe still held after that by a child of a browser already gone is let go; the profile is removed (retried while files are held).
 * Part 3b proves it on a browser that does not answer and whose id is unknown.
 */
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const alive = (pid) => {
  if (pid === null || pid === undefined) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};
function endTree(pid) {
  if (!alive(pid)) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else process.kill(pid, 'SIGKILL');
  } catch { /* ended meanwhile */ }
}
/** Who listens on the DevTools port — the browser itself (Windows: netstat; elsewhere not needed, the started process is the browser). */
function listenerOf(url) {
  const port = /:(\d+)\//.exec(String(url ?? ''))?.[1];
  if (port === undefined || process.platform !== 'win32') return null;
  try {
    const out = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    /* the state word is in the language of Windows (LISTENING, ABHÖREN, NASŁUCHIWANIE): a listener is known by its empty far end */
    for (const line of out.split(/\r?\n/)) {
      const hit = /^\s*TCP\s+127\.0\.0\.1:(\d+)\s+0\.0\.0\.0:0\s+\S+\s+(\d+)\s*$/.exec(line);
      if (hit !== null && hit[1] === port) return Number(hit[2]);
    }
  } catch { /* no netstat */ }
  return null;
}
async function learnBrowserId(b) {
  if (b.pid !== null) return;
  try {
    const info = await b.send('SystemInfo.getProcessInfo', {}, undefined, 30000);
    b.pid = info.processInfo.find((one) => one.type === 'browser')?.id ?? null;
  } catch { /* the port names it at the end */ }
}
async function closeBrowser(b, patience = 5000) {
  const from = Date.now();
  const ws = b.ws;
  const child = b.child;
  const socketClosed = () => ws === undefined || ws.readyState === 3;
  const exited = () => child.exitCode !== null || child.signalCode !== null;
  const childEnded = () => exited() && (child.stderr === null || child.stderr.destroyed);
  const over = () => socketClosed() && childEnded();
  const waitOver = async (ms) => { const end = Date.now() + ms; while (Date.now() < end && !over()) await sleep(50); };
  if (!b.closed) await b.send('Browser.close', {}, undefined, patience).catch(() => {});
  await waitOver(patience);
  const asked = Date.now() - from;
  let how = 'by itself';
  if (!over()) {
    const pid = socketClosed() ? null : (b.pid ?? listenerOf(ws.url));
    how = `ended with its tree (socket ${socketClosed() ? 'closed' : `open, browser ${pid ?? 'not found'}`}, started process ${exited() ? 'exited' : 'running'})`;
    if (pid !== null) endTree(pid);
    if (!exited()) endTree(child.pid);
    if (!socketClosed()) { try { ws.close(); } catch { /* closing */ } }
    await waitOver(patience);
  }
  if (!childEnded() && exited() && child.stderr !== null && !child.stderr.destroyed) { child.stderr.destroy(); how += ', its pipe let go'; }
  /* `close()` of cdp is not called: it would kill `b.pid` once more — by now perhaps another process's id */
  for (let i = 0; i < 10 && existsSync(b.profile); i += 1) {
    try { rmSync(b.profile, { recursive: true, force: true }); } catch { await sleep(300); }
  }
  await sleep(20); /* a handle let go closes on the next turn */
  const end = { over: over(), how, profile: existsSync(b.profile) ? 'left' : 'removed', socket: socketClosed() ? 'closed' : 'open', started: childEnded() ? 'ended' : 'running' };
  if (VERBOSE) console.log(`  note  the browser closed: asked and waited ${asked} ms, then ${Date.now() - from - asked} ms more — ${how}; socket ${end.socket}, started process ${end.started}, profile ${end.profile}`);
  return end;
}

const work = mkdtempSync(join(tmpdir(), 'bench-frame-'));
let browser = null;
try {
  const html = await buildPage(work);
  const url = (params) => `${pathToFileURL(html).href}?${new URLSearchParams(params)}`;
  browser = await Browser.launch();
  await learnBrowserId(browser);
  const page = await browser.newPage({ width: 390, height: 844, mobile: true });
  const open = async (params, size = [390, 844]) => {
    await page.setViewport({ width: size[0], height: size[1], mobile: size[0] < 900 });
    await page.navigate(url(params));
    await page.evaluate(HELPERS);
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 20000; const go = () => (document.querySelector(".bn-box") && window.__bench ? r() : Date.now() > end ? no(new Error("the bench did not appear")) : setTimeout(go, 30)); go(); })');
    await page.evaluate('__h.frame()');
  };
  const ev = (src) => page.evaluate(`(async () => { const h = __h; const B = () => window.__bench; ${src} })()`);
  const shot = async (name) => { if (SHOTS !== null) writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot()); };

  /* ---- F3: 85 % with nothing unfolded; ≥ objectMin with anything open; a tray ≤ 40 % ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', kit: 'text' }, size);
    const r = await ev(`const x = h.m(); const d = B().kits.defaults; return { share: x.work.h / x.root.h, min: d.objectMin, max: d.trayMax, layout: x.layout };`);
    ok(r.share >= 0.85, `F3 ${size.join('×')}: the object takes ${(r.share * 100).toFixed(1)} % of the height with nothing open (≥ 85 %)`);
    await shot(`pl-${size.join('x')}-plain`);
    for (const cat of await ev(`return B().kits.toolbox.categories.slice(0, 5).map((c) => c.id);`)) {
      const s = await ev(`await h.click('[data-bn-cat="${cat}"]'); const x = h.m(); const res = { work: x.work.h / x.root.h, panel: x.panel ? x.panel.h / x.root.h : 0, n: h.panels() }; await h.click('[data-bn-cat="${cat}"]'); return res;`);
      ok(s.work >= r.min - 0.005, `F3 ${size.join('×')}: tray ${cat} open, the object keeps ${(s.work * 100).toFixed(1)} % (≥ ${r.min * 100} %)`);
      ok(s.panel <= r.max + 0.005, `T2 ${size.join('×')}: tray ${cat} takes ${(s.panel * 100).toFixed(1)} % (≤ ${r.max * 100} %)`);
      ok(s.n === 1, `F8 ${size.join('×')}: tray ${cat}: one panel open (${s.n})`);
    }
    /* the properties of a touched mark, an ask, the shelf, the task list */
    const p = await ev(`
      B().changeGroups((g) => g.add('bench-base#group', 'A')); await h.frame();
      const gid = B().groups[0].id;
      await h.click('[data-bn-cat="group"]'); await h.click('[data-bn-entry="' + 'markIn' + '"]').catch(() => {});
      const entry = h.qa('[data-bn-entry]').find((e) => e.dataset.bnEntry.startsWith('each:') || e.querySelector('.bn-swatch'));
      if (entry) await h.click(entry);
      await h.click(h.word(1)); await h.click(h.word(2));
      await h.key('Escape'); await h.key('Escape');
      await h.click(h.word(1));
      const out = {};
      const share = () => { const x = h.m(); return x.work.h / x.root.h; };
      await h.click('[data-bn-props-chip]'); out.props = [share(), h.panels(), !!h.q('[data-bn-props]')];
      await h.click('[data-bn-line-open]'); out.tasks = [share(), h.panels(), !!h.q('[data-bn-tasks]'), h.m().list ? h.m().list.h / h.m().root.h : 0];
      await h.click('[data-bn-name="text"]'); out.shelf = [share(), h.panels(), !!h.q('[data-bn-shelf]')];
      await h.key('Escape'); await h.key('Escape');
      return { ...out, members: window.__objects[0].members().length };`);
    ok(p.members >= 1, `T7 ${size.join('×')}: a group tool marked words (${p.members})`);
    ok(p.props[2] && p.props[0] >= r.min - 0.005 && p.props[1] === 1, `F8 ${size.join('×')}: properties open alone, the object keeps ${(p.props[0] * 100).toFixed(1)} %`);
    ok(p.tasks[2] && p.tasks[0] >= r.min - 0.005 && p.tasks[1] === 1, `S4 ${size.join('×')}: the task list opens alone, the object keeps ${(p.tasks[0] * 100).toFixed(1)} %`);
    ok(p.tasks[3] <= 0.5 + 0.005, `S4 ${size.join('×')}: the task list takes ${(p.tasks[3] * 100).toFixed(1)} % (≤ 50 %)`);
    ok(p.shelf[2] && p.shelf[1] === 1, `S1 ${size.join('×')}: the shelf opens from the name, alone`);
  }

  /* ---- F2 + F4: nothing beside the object, at every size; the phone on its side ---- */
  for (const size of [[390, 844], [844, 390], [1280, 800], [360, 740], [768, 1024]]) {
    for (const panel of ['none', 'tray', 'tasks']) {
      await open({ lang: 'pl', kit: 'text' }, size);
      if (panel === 'tray') await ev(`await h.click('[data-bn-cat="group"]');`);
      if (panel === 'tasks') await ev(`await h.click('[data-bn-line-open]');`);
      const r = await ev(`const x = h.m(); const bad = [];
        if (x.work.w < x.root.w - 2) bad.push('work ' + Math.round(x.work.w) + ' of ' + Math.round(x.root.w));
        for (const k of ['line', 'box', 'panel', 'list']) { const e = x[k]; if (!e) continue;
          if (k === 'list') { if (e.x > x.root.x + 2 && e.r < x.root.r - 2 && e.w < x.root.w * 0.5) bad.push('list beside'); continue; }
          if (!(e.b <= x.work.y + 1 || e.y >= x.work.b - 1)) bad.push(k + ' beside the object'); }
        const sideways = x.layout === 'land' && x.line && Math.abs(x.line.y - x.box.y) < 4;
        const lineRows = h.q('.bn-line-text') ? Math.round(h.q('.bn-line-text').getBoundingClientRect().height / parseFloat(getComputedStyle(h.q('.bn-line-text')).lineHeight || '20')) : 0;
        return { bad, layout: x.layout, sideways, lineRows, share: x.work.h / x.root.h };`);
      ok(r.bad.length === 0, `F2 ${size.join('×')} (${panel}): nothing beside the object ${r.bad.join('; ')}`);
      if (size[0] === 844 && panel === 'none') {
        ok(r.layout === 'land' && r.sideways, `F4 844×390: task line and toolbox share one row (${r.layout})`);
        ok(r.lineRows <= 1, `F4 844×390: the task is one line (${r.lineRows})`);
      }
      if (panel === 'none') await shot(`pl-${size.join('x')}-plain`);
      if (panel === 'tray') await shot(`pl-${size.join('x')}-tray`);
      if (panel === 'tasks') await shot(`pl-${size.join('x')}-tasks`);
    }
  }

  /* ---- F4b: the task gets its room on a narrow line (Help is its icon alone, its word for screen readers) and is cut at a word ---- */
  for (const [lang, size] of [['pl', [360, 740]], ['pl', [390, 844]], ['de', [360, 740]], ['en', [360, 740]], ['pl', [844, 390]], ['pl', [1280, 800]]]) {
    await open({ lang, kit: 'text' }, size);
    const r = await ev(`await h.frame(); await h.frame();
      const text = h.q('[data-bn-line-text]'); const help = h.q('[data-bn-help]'); const word = help.querySelector('.bn-line-word');
      const model = window.__model; const full = model.tasks.find((x) => x.id === model.current).text;
      const shown = text.textContent; const head = shown.endsWith('…') ? shown.slice(0, -1) : shown;
      const atWord = shown === full || (shown.endsWith('…') && full.startsWith(head) && /^[\\s,;:.!?…–—-]/u.test(full.slice(head.length)) && !/[\\s,;:.!?–—-]$/u.test(head));
      const fits = text.scrollHeight <= text.clientHeight + 1 && text.scrollWidth <= text.clientWidth + 1;
      const wrap = h.q('.bn-line-wrap'); const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const narrow = wrap.clientWidth < 30 * rem;
      const hb = help.getBoundingClientRect(); const wb = word.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(text).lineHeight) || 20;
      return { shown, full, atWord, fits, narrow, room: Math.round(text.getBoundingClientRect().width), lines: Math.round(text.getBoundingClientRect().height / lh),
        helpWord: word.textContent, wordSeen: wb.width > 1, helpSize: [Math.round(hb.width), Math.round(hb.height)], helpName: help.textContent.trim(),
        probeEmpty: h.q('.bn-line-probe').textContent === '' };`);
    const tag = `${lang} ${size.join('×')}`;
    ok(r.atWord && r.fits && r.probeEmpty, `F4b ${tag}: the task is cut at a word, without a comma before "…", and nothing more is clipped ("${r.shown}")`);
    ok(r.narrow ? !r.wordSeen : r.wordSeen, `F4b ${tag}: Help ${r.narrow ? 'is its icon alone on a narrow line' : 'shows its word where there is room'} (${r.helpSize.join('×')})`);
    ok(r.helpName === r.helpWord && r.helpWord.length > 0 && r.helpSize[0] >= 43.5 && r.helpSize[1] >= 43.5, `F4b ${tag}: Help keeps its word for screen readers ("${r.helpName}") and stays a 44 px target`);
    if (size[0] <= 390) ok(r.room >= 100, `F4b ${tag}: the task gets ${r.room} px (was about 70 at 360 px)`);
    if (size[0] === 844) ok(r.lines <= 1, `F4b ${tag}: on its side the task is one line (${r.lines})`);
  }

  /* ---- T11: the words of the categories fit at 360 px; 44 px targets ---- */
  for (const lang of ['en', 'de', 'pl']) {
    for (const kit of ['text', 'scene', 'program', 'foreign']) {
      await open({ lang, kit }, [360, 740]);
      const r = await ev(`const cut = []; const small = [];
        for (const c of h.qa('.bn-cat')) { const w = c.querySelector('.bn-cat-word'); if (!h.vis(c)) continue;
          if (w.scrollWidth > w.clientWidth + 1 || w.scrollHeight > w.clientHeight + 1) cut.push(w.textContent);
          const r = c.getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5) cut.push(w.textContent + ' (outside)'); }
        const check = () => { for (const b of h.qa('.bn button, .bn [role=separator], .bn input')) { if (!h.vis(b) || b.closest('[data-bn-area]')) continue;
          const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) small.push((b.dataset ? Object.keys(b.dataset).join(',') : '') + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); } };
        check();
        for (const c of h.qa('.bn-cat')) { if (!h.vis(c)) continue; await h.click(c); check(); await h.click(c); }
        const name = h.q('.bn-name-word'); if (name.scrollWidth > name.clientWidth + 1) cut.push('name ' + name.textContent);
        const cycle = h.q('[data-bn-zoom-cycle]');
        if (cycle) { const z0 = B().viewOf(B().shown[0]).zoom; const seen = []; for (let i = 0; i < 3; i += 1) { await h.click(cycle); seen.push(B().viewOf(B().shown[0]).zoom); }
          const want = [1, 2, 3].map((k) => (z0 + k) % 3).join(); if (seen.join() !== want) cut.push('zoom steps ' + seen.join() + ' from ' + z0); }
        return { cut, small: [...new Set(small)], n: h.qa('.bn-cat').length };`);
      ok(r.n >= 3 && r.cut.length === 0, `T11 360 ${lang} ${kit}: ${r.n} category words fit ${r.cut.join(', ')}`);
      ok(r.small.length === 0, `T11 360 ${lang} ${kit}: every target ≥ 44 px ${r.small.join('; ')}`);
      if (lang === 'pl') await shot(`pl-360x740-${kit}`);
    }
  }

  /* ---- T6, T10, Esc ladder, T1/F9 same x, T2 low stays ---- */
  await open({ lang: 'en', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      const xs = () => h.qa('.bn-cat').map((c) => Math.round(c.getBoundingClientRect().left));
      const before = xs();
      B().changeGroups((g) => g.add('bench-base#group', 'River')); await h.frame();
      await h.click('[data-bn-cat="find"]');
      const entryXs = () => h.qa('.bn-tray-list [data-bn-entry]').map((e) => e.dataset.bnEntry + '@' + Math.round(e.getBoundingClientRect().left));
      const trayBefore = entryXs();
      await h.click('[data-bn-entry$="#same"]');
      const held = { tool: B().hand.held && B().hand.held.tool, chip: h.q('[data-bn-hand]') && h.q('[data-bn-hand]').textContent, lit: !!h.q('[data-bn-lit]'),
        cursor: getComputedStyle(h.word(0)).cursor, trayStays: !!h.q('[data-bn-tray="find"]') };
      /* "the" stands several times: one run marks all of them */
      await h.click(h.word(0));
      const asked = !!h.q('[data-bn-ask]');
      const choice = h.q('[data-bn-choice]'); if (choice) await h.click(choice);
      const marked = window.__objects[0].members().length;
      await h.click('[data-bn-undo]');
      const afterUndo = window.__objects[0].members().length;
      await h.click('[data-bn-redo]');
      const afterRedo = window.__objects[0].members().length;
      const after = xs();
      await h.click('[data-bn-cat="find"]'); if (!h.q('[data-bn-tray="find"]')) await h.click('[data-bn-cat="find"]');
      const trayAfter = entryXs();
      return { held, asked, marked, afterUndo, afterRedo, same: JSON.stringify(before) === JSON.stringify(after), traySame: JSON.stringify(trayBefore) === JSON.stringify(trayAfter), before, after, trayBefore, trayAfter };`);
    ok(r.held.tool === 'same' || String(r.held.tool).endsWith('#same'), `T6 the tool goes into the hand (${r.held.tool})`);
    ok(r.held.chip !== null && r.held.chip.length > 0 && r.held.lit, `T6 the hand is visible in two places: the chip at the edge ("${r.held.chip}") and the lit category`);
    ok(r.held.cursor === 'crosshair', `T6 the cursor changes over the object (${r.held.cursor})`);
    ok(r.held.trayStays, 'T2 a low tray stays open while the tool is in the hand');
    ok(r.asked && r.marked >= 3, `T10 one run of "all the same words" marks ${r.marked} words after asking the group`);
    ok(r.afterUndo === 0 && r.afterRedo === r.marked, `T10 one undo takes the whole run back (${r.afterUndo}), one redo brings it again (${r.afterRedo})`);
    ok(r.same, `T1 F9 the categories stand at the same x before and after use ${r.before} / ${r.after}`);
    ok(r.traySame, `F9 the tray's entries stand at the same x before and after use ${r.trayBefore} / ${r.trayAfter}`);
  }
  {
    const r = await ev(`
      await h.key('Escape'); await h.key('Escape'); await h.key('Escape'); await h.key('Escape');
      const steps = [];
      await h.click('[data-bn-cat="group"]');
      const g = h.qa('[data-bn-entry]').find((e) => e.querySelector('.bn-swatch')); if (g) await h.click(g);
      await h.click(h.word(5));
      const state = () => ({ held: !!B().hand.held, sel: B().selection.length, panel: B().panel ? B().panel.kind : null });
      await h.click(h.word(5)); /* touch the marked word: hand applies again; then select it by thing-first */
      B().onSelect({ object: 'text', at: { t: 'text', a: 7, b: 7 } }); await h.frame();
      steps.push(state());
      for (let i = 0; i < 4; i += 1) { await h.key('Escape'); steps.push(state()); }
      return steps;`);
    const want = r.map((s) => `${s.held ? 'H' : '-'}${s.sel > 0 ? 'S' : '-'}${s.panel ?? '-'}`).join(' → ');
    ok(r[0].held && r[1].held === false && r[1].sel > 0 && r[2].sel === 0 && r[3].panel === null, `T5 Esc goes outwards one level at a time: ${want}`);
  }

  /* ---- keys 1–5, /, X, swap; T3 third level; T9 why ---- */
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`
      await h.key('2'); const two = B().panel && B().panel.category;
      await h.key('3'); const three = B().panel && B().panel.category;
      const deep = h.qa('[data-bn-entry]').find((e) => e.dataset.bnEntry === 'group:deep');
      if (deep) await h.click(deep);
      const inDeep = !!h.q('[data-bn-tray-back]') && h.q('[data-bn-tray]').dataset.bnDepth === '1';
      await h.key('Escape'); const backOut = B().panel && B().panel.kind === 'tray' && B().panel.path.length === 0;
      await h.click('[data-bn-entry$="#sew"]'); const first = B().hand.held && B().hand.held.tool;
      await h.click('[data-bn-cat="look"]'); await h.click('[data-bn-entry$="#look"]');
      await h.key('x'); const swapped = B().hand.held && B().hand.held.tool;
      await h.key('Escape'); await h.key('Escape'); await h.key('Escape');
      await h.key('/'); await h.frame(); const searchFocus = document.activeElement && document.activeElement.matches('[data-bn-search]');
      const slash = B().panel && B().panel.category;
      document.activeElement && document.activeElement.blur(); await h.key('Escape');
      await h.click('[data-bn-cat="cut"]');
      const off = h.q('[data-bn-entry$="#cut"]');
      const why = off && off.getAttribute('aria-disabled') === 'true' ? off.dataset.bnWhy : null;
      return { two, three, inDeep, backOut, first, swapped, searchFocus, slash, why, visible: off ? h.vis(off) : false };`);
    ok(r.two === 'cut' && r.three === 'sew', `T11 keys 2 and 3 open their categories (${r.two}, ${r.three})`);
    ok(r.inDeep && r.backOut, 'T3 a group of tools opens as a third level with ‹, Esc goes back one level');
    ok(String(r.swapped).includes('sew') && !String(r.first).includes('look'), `T5 X takes the previous tool again (${r.first} → ${r.swapped})`);
    ok(r.slash === 'look' && r.searchFocus === true, `T12 "/" opens the first category's search (${r.slash}, focus ${r.searchFocus})`);
  }
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-cat="look"]');
      const off = h.q('[data-bn-entry$="#count"]');
      const disabled = off.getAttribute('aria-disabled') === 'true';
      const why = off.dataset.bnWhy; await h.click(off);
      const out = { disabled, why, visible: h.vis(off), said: B().message && B().message.text, words: off.textContent };
      await h.click('[data-bn-cat="cut"]'); await h.click('[data-bn-entry$="#cut"]');
      const held = !!B().hand.held;
      await h.click(h.word(4));
      out.applyWhy = B().message && B().message.text; out.heldAfter = !!B().hand.held; out.cutHeld = held;
      return out;`);
    ok(r.disabled && r.visible && r.why && r.said === r.why, `T9 an unusable tool stays visible and says why ("${r.why}")`);
    ok(r.cutHeld && r.applyWhy && r.applyWhy !== r.why && r.heldAfter, `T9 a tool applied where it does not work says why and stays in the hand ("${r.applyWhy}")`);
  }

  /* ---- T2: a high tray closes when something is taken ---- */
  await open({ lang: 'en', kit: 'scene' }, [390, 844]);
  {
    const r = await ev(`const cats = B().kits.toolbox.categories.map((c) => c.id);
      for (const c of cats) { await h.click('[data-bn-cat="' + c + '"]'); const t = h.q('[data-bn-tray]');
        if (t && t.dataset.bnTrayHeight === 'high') {
          const e = h.qa('.bn-tray-list [data-bn-entry]').find((x) => x.getAttribute('aria-disabled') !== 'true' && !x.dataset.bnEntry.startsWith('group:'));
          if (!e) continue; await h.click(e);
          return { cat: c, held: !!B().hand.held, closed: !h.q('[data-bn-tray]') };
        }
        await h.click('[data-bn-cat="' + c + '"]'); }
      return null;`);
    ok(r !== null && r.held && r.closed, `T2 a high tray closes when a tool is taken (${r && r.cat})`);
  }

  /* ---- F1: a change of task changes nothing on the bench; T12 from keeps the place ---- */
  await open({ lang: 'en', kit: 'from' }, [390, 844]);
  {
    const r = await ev(`
      B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame();
      await h.click('[data-bn-cat="group"]'); const g = h.qa('[data-bn-entry]').find((e) => e.querySelector('.bn-swatch')); if (g) await h.click(g);
      await h.click(h.word(3)); B().zoom('text', 1); await h.frame();
      const note = h.q('[data-bn-cat="note"]');
      const xs = () => h.qa('.bn-cat').map((c) => Math.round(c.getBoundingClientRect().left));
      const look = () => JSON.stringify({ snap: window.__objects[0].snapshot(), groups: B().groups, hand: B().hand.held, zoom: B().viewOf('text').zoom, shown: B().shown });
      const before = look(); const xBefore = xs(); const later = { hidden: getComputedStyle(note).visibility === 'hidden', w: note.getBoundingClientRect().width };
      window.__setTask('t3', ['t1', 't2']); await h.frame(); await h.frame();
      const after = look(); const xAfter = xs();
      return { same: before === after, later, shownNow: getComputedStyle(note).visibility !== 'hidden', xSame: JSON.stringify(xBefore) === JSON.stringify(xAfter), xBefore, xAfter };`);
    ok(r.same, 'F1 a change of task leaves marks, groups, hand, zoom and objects as they were');
    ok(r.later.hidden && r.later.w > 40 && r.shownNow, `T12 a later category keeps its place (${Math.round(r.later.w)} px) and appears with its task`);
    ok(r.xSame, `T12 F9 no category moves when a later one appears ${r.xBefore} / ${r.xAfter}`);
  }

  /* ---- S4: list and tree, locked says why ---- */
  await open({ lang: 'pl', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-line-open]');
      const list = { rows: h.qa('[data-bn-task]').length, why: h.q('[data-bn-task-why]') && h.q('[data-bn-task-why]').textContent, unfolded: !!h.q('[data-bn-task-unfolded]') };
      await h.click('[data-bn-tasks-tree]');
      const depth = h.qa('[data-bn-task]').map((e) => getComputedStyle(e).getPropertyValue('--bn-depth') || e.dataset.bnDepth || '0');
      const tree = { rows: h.qa('[data-bn-task]').length, depth };
      return { list, tree };`);
    ok(r.list.rows === 3 && r.list.why && r.list.unfolded, `S4 the task list shows 3 tasks, the present one unfolded, the locked one says why ("${r.list.why}")`);
    ok(r.tree.rows === 3, `S4 the tree shows the same tasks (${r.tree.depth.join(',')})`);
    await shot('pl-390x844-tasklist');
    const closes = await ev(`h.q('[data-bn-work]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await h.frame(); return !h.q('[data-bn-tasks]');`);
    ok(closes, 'S4 a tap on the object closes the task list');
  }

  /* ---- S1, S2, S3: two objects, the divider, a third replaces the second; follow; zoom ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', kit: 'text', two: '1' }, size);
    const r = await ev(`const a = h.R(h.q('[data-bn-object="text"]')), b = h.R(h.q('[data-bn-object="board"]'));
      return { below: b.y >= a.b - 1, beside: b.x >= a.r - 1, close: !!h.q('[data-bn-object="board"] [data-bn-close-second]'), heads: h.qa('[data-bn-head]').length };`);
    if (size[0] === 390) ok(r.below, 'S1 390×844: the second object lies below');
    else ok(r.beside, 'S1 1280×800: the second object lies beside');
    ok(r.close && r.heads === 2, `S1 ${size.join('×')}: the second object has its own header with ×`);
    await shot(`pl-${size.join('x')}-two`);
  }
  {
    /* the divider: a drag moves it, a double tap makes it half and half (real pointer) */
    const d = await ev(`const r = h.R(h.q('[data-bn-divider]')); return { x: r.x + r.w / 2, y: r.y + r.h / 2 };`);
    const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await mouse('mousePressed', d.x, d.y); await mouse('mouseMoved', d.x - 250, d.y); await mouse('mouseReleased', d.x - 250, d.y);
    const moved = await ev('await h.frame(); return B().split;');
    const d2 = await ev(`const r = h.R(h.q('[data-bn-divider]')); return { x: r.x + r.w / 2, y: r.y + r.h / 2 };`);
    await mouse('mousePressed', d2.x, d2.y); await mouse('mouseReleased', d2.x, d2.y);
    await mouse('mousePressed', d2.x, d2.y); await mouse('mouseReleased', d2.x, d2.y);
    const half = await ev('await h.frame(); return B().split;');
    ok(moved < 0.45, `S1 a drag moves the divider (${moved.toFixed(2)})`);
    ok(Math.abs(half - 0.5) < 0.001, `S1 a double tap makes it half and half (${half})`);
    const third = await ev(`B().lay('notes', 1); await h.frame(); return B().shown;`);
    ok(third.length === 2 && third[1] === 'notes', `S1 a third object replaces the second (${third.join(', ')})`);
    const zoom = await ev(`const z = []; for (let i = 0; i < 3; i += 1) { await h.click('[data-bn-object="text"] [data-bn-zoom-in]'); z.push(B().viewOf('text').zoom); }
      const sizeOf = () => parseFloat(getComputedStyle(h.word(0)).fontSize);
      const big = sizeOf(); await h.click('[data-bn-object="text"] [data-bn-zoom-out]'); await h.click('[data-bn-object="text"] [data-bn-zoom-out]');
      const other = B().viewOf('notes').zoom;
      return { z, big, small: sizeOf(), other, levels: h.q('[data-bn-object="text"] [data-bn-zoom]').dataset.bnZoom };`);
    ok(JSON.stringify(zoom.z) === '[2,2,2]' && zoom.big > zoom.small && zoom.levels === '0', `S3 three zoom levels (${zoom.z}, ${zoom.small}→${zoom.big} px)`);
    ok(zoom.other === 1, 'S2 each object zooms by itself');
  }
  await open({ lang: 'pl', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`B().onFollow({ object: 'notes', at: { t: 'notes', a: 2, b: 2 } }); await h.frame(); return B().shown;`);
    ok(r.includes('notes') && r[0] === 'text', `S2 a link number brings the other object along (${r.join(', ')})`);
  }

  /* ---- F7: the keyboard never covers the field, the object stays visible ---- */
  await open({ lang: 'pl', kit: 'text', vv: '1' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-cat="find"]'); await h.click('[data-bn-entry$="#find"]');
      const input = h.q('[data-bn-ask] input, [data-bn-text] input, [data-bn-text]');
      if (!input) return null;
      input.focus(); window.__kb = 330; window.visualViewport.dispatchEvent(new Event('resize')); await h.frame(); await h.frame();
      const ir = input.getBoundingClientRect(); const top = innerHeight - window.__kb;
      const w = h.m().work;
      const res = { typing: h.q('.bn').classList.contains('is-typing'), fieldAbove: ir.bottom <= top + 0.5 && ir.top >= 0, objectSeen: Math.min(w.b, top) - Math.max(w.y, 0),
        boxHidden: !h.vis(h.q('.bn-box')) || h.R(h.q('.bn-box')).y >= top - 0.5 };
      return res;`);
    ok(r !== null && r.typing && r.fieldAbove, `F7 the keyboard does not cover the field (${JSON.stringify(r)})`);
    ok(r !== null && r.objectSeen >= 120, `F7 the object stays visible above the keyboard (${r && Math.round(r.objectSeen)} px)`);
    await shot('pl-390x844-keyboard');
  }

  /* ---- T4: each category brings back its last tool; "recently used" in a deep tray ---- */
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-cat="sew"]'); await h.click('[data-bn-entry$="#sew"]');
      await h.click(h.word(1)); await h.frame(); await h.frame();
      const asked = h.q('[data-bn-say]')?.textContent ?? '';
      await h.click(h.word(3)); await h.frame(); await h.frame();
      const after = h.q('[data-bn-say]')?.textContent ?? '';
      const linked = window.__objects[0].drawn.length;
      await h.click('[data-bn-cat="look"]'); await h.click('[data-bn-entry$="#look"]');
      const look = B().hand.held && B().hand.held.tool;
      await h.click('[data-bn-cat="sew"]');
      const back = B().hand.held && B().hand.held.tool;
      const recent = !!h.q('[data-bn-recent] [data-bn-entry$="#sew"]');
      return { linked, look, back, recent, asked, after };`);
    ok(r.linked === 1, `T7 a tool with a second thing connects two words (${r.linked})`);
    ok(r.asked !== '' && r.after !== r.asked, `T7 the bench asks for the second thing, and takes it back once it is given (Z6: ${JSON.stringify([r.asked, r.after])})`);
    ok(String(r.look).endsWith('#look') && String(r.back).endsWith('#sew'), `T4 a category brings back its last tool (${r.look} → ${r.back})`);
    ok(r.recent, 'T4 "recently used" stands in front of a deep tray');
  }

  /* ---- T7, T8: thing first — the touched mark's options from its kind, in the properties; one undo ---- */
  await open({ lang: 'en', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame();
      await h.click('[data-bn-cat="group"]'); await h.click(h.qa('[data-bn-entry]').find((e) => e.querySelector('.bn-swatch')));
      await h.click(h.word(4));
      await h.key('Escape'); await h.key('Escape');
      const members = () => window.__objects[0].members().length;
      const before = members();
      await h.click(h.word(4));
      const chip = !!h.q('[data-bn-props-chip]');
      await h.click('[data-bn-props-chip]');
      const options = h.qa('[data-bn-option]').map((e) => e.dataset.bnOption);
      let remove = h.qa('[data-bn-option]').find((e) => e.dataset.bnOption.endsWith('#remove'));
      if (!remove && h.q('[data-bn-more-options]')) { await h.click('[data-bn-more-options]'); remove = h.qa('[data-bn-option]').find((e) => e.dataset.bnOption.endsWith('#remove')); }
      if (remove) await h.click(remove);
      const after = members();
      await h.click('[data-bn-undo]');
      return { before, chip, options, after, undone: members() };`);
    ok(r.before === 1 && r.chip && r.options.length >= 2, `T8 a touched mark shows its options in the properties (${r.options.join(', ')})`);
    ok(r.after === 0 && r.undone === 1, `T7 thing first: an option runs on the touched thing, one undo takes it back (${r.after}, ${r.undone})`);
  }

  /* ---- the real program object (package PROGRAM): run/pause in its header, a value place asked through the bench (one undo),
   *      its snapshot kept with the bench and laid on it again ---- */
  await open({ lang: 'pl', kit: 'program' }, [390, 844]);
  {
    const r = await ev(`
      const p = window.__objects[0];
      await p.settled();
      const out = {};
      const run = h.q('[data-bn-run="program"]');
      out.run = !!run;
      if (run) {
        await h.click(run); out.playing = p.playback().playing; out.pressed = h.q('[data-bn-run="program"]').getAttribute('aria-pressed');
        await h.click('[data-bn-run="program"]'); out.paused = !p.playback().playing; out.pressedAfter = h.q('[data-bn-run="program"]').getAttribute('aria-pressed');
      }
      /* a tool in the hand stays there while the object asks */
      await h.click('[data-bn-cat="' + B().kits.toolbox.categories[0].id + '"]');
      const take = h.qa('.bn-tray-list [data-bn-entry]').find((e) => e.getAttribute('aria-disabled') !== 'true' && !e.dataset.bnEntry.startsWith('group:'));
      if (take) await h.click(take);
      const heldBefore = B().hand.held && B().hand.held.tool;
      const s2 = () => p.state().lines.find((l) => l.id === 'l2').v.s;
      out.start = s2();
      B().onAsk({ object: 'program', at: { line: 'l2' } }, { id: 'place:s', label: 'Sekundy', icon: 'clock', on: [], with: null, when: null, why: '', keep: false, say: '', kit: '',
        ask: [{ name: 'v', label: 'Sekundy', number: true, unit: 's', min: 0, max: 600, step: 0.5, value: s2() }], do: [{ set: { 'a.s': 'v' } }] });
      await h.frame();
      out.askOpen = !!h.q('[data-bn-ask]') && h.panels() === 1;
      out.shownValue = h.q('[data-bn-number]') && h.q('[data-bn-number]').value;
      await h.click('[data-bn-more]');
      await h.click('[data-bn-number-ok]');
      out.after = s2(); out.askClosed = !h.q('[data-bn-ask]'); out.canUndo = B().canUndo;
      out.heldKept = (B().hand.held && B().hand.held.tool) === heldBefore; out.heldBefore = heldBefore;
      out.recent = B().hand.recent.some((x) => x.tool.startsWith('ask:'));
      out.stored = !!window.__stored && JSON.stringify(window.__stored.objects.program) === JSON.stringify(p.snapshot());
      const kept = JSON.parse(JSON.stringify(window.__stored));
      await h.click('[data-bn-undo]'); out.undone = s2();
      await h.click('[data-bn-redo]'); out.redone = s2();
      p.load(null); await h.frame(); out.forgot = s2();
      const state = window.__readBenchState(kept, kept.sign, 'program');
      window.__restore(state); await h.frame(); await h.frame();
      out.restored = s2();
      return out;`);
    ok(r.run && r.playing === true && r.pressed === 'true' && r.paused && r.pressedAfter === 'false', `P2 a program that runs has run/pause in its header (${JSON.stringify([r.playing, r.pressed, r.paused, r.pressedAfter])})`);
    ok(r.askOpen && r.shownValue !== null && String(r.shownValue).startsWith(String(r.start).replace('.', ',')), `P4 a value place is asked in the bench's one ask row, starting at its value ("${r.shownValue}" for ${r.start})`);
    ok(r.after === r.start + 0.5 && r.askClosed && r.canUndo, `P4 the answer is set by the runner (${r.start} → ${r.after})`);
    ok(r.undone === r.start && r.redone === r.after, `T10 one undo of the bench takes the asked value back (${r.undone}), redo again (${r.redone})`);
    ok(r.heldKept && !r.recent && r.heldBefore !== null, 'T5 the tool in the hand stays, and the object\'s own choice never stands in "recently used"');
    ok(r.stored && r.forgot !== r.after && r.restored === r.after, `Z1 the program's snapshot is kept with the bench (v2) and laid on it again (${r.forgot} → ${r.restored})`);
    await shot('pl-390x844-program');
  }

  /* ---- a run that ends by itself shows ▶ again (`running()`) ---- */
  await open({ lang: 'en', kit: 'scene' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-run="board"]');
      const on = h.q('[data-bn-run="board"]').getAttribute('aria-pressed');
      await new Promise((res) => setTimeout(res, 700)); await h.frame();
      const off = h.q('[data-bn-run="board"]').getAttribute('aria-pressed');
      await h.click('[data-bn-run="board"]'); const again = h.q('[data-bn-run="board"]').getAttribute('aria-pressed');
      /* a value asked with an expression over the touched thing (\`a.value\`, as a kit writes it) */
      await h.click('[data-bn-run="board"]');
      window.__objects[0].perform({ insert: 'k', at: 'a' }, { k: 'r', a: [{ object: 'board', at: { slot: 0 } }] }); await h.frame();
      const part = window.__objects[0].parts[0].id;
      B().onAsk({ object: 'board', at: { part } }, { id: 'value', label: 'Value', icon: 'gauge', on: [], with: null, when: null, why: '', keep: false, say: '', kit: '',
        ask: [{ name: 'v', label: 'Value', number: true, unit: 'u', min: 0, max: 100, step: 1, value: 'a.value' }], do: [{ set: { 'a.value': 'v' } }] });
      await h.frame();
      const shown = h.q('[data-bn-number]') && h.q('[data-bn-number]').value;
      await h.click('[data-bn-more]'); await h.click('[data-bn-number-ok]');
      return { on, off, again, shown, value: window.__objects[0].parts[0].value };`);
    ok(r.on === 'true' && r.off === 'false' && r.again === 'true', `P2 the header follows the object: ⏸ while it runs, ▶ when it stopped by itself (${JSON.stringify([r.on, r.off, r.again])})`);
    ok(r.shown === '10 u' && r.value === 11, `T8 a number asked starts at the thing's value worked out by the kits (\`a.value\`: "${r.shown}"), + and set: ${r.value}`);
  }

  /* ---- groups the author prepared stand in the registry from the start; a zoom asked by the object's own gesture ---- */
  await open({ lang: 'en', kit: 'text', prepared: '1' }, [390, 844]);
  {
    const r = await ev(`const g = B().groups.find((x) => x.id === 'cat-people');
      await h.click('[data-bn-cat="group"]');
      const entry = !!h.qa('[data-bn-entry]').find((e) => e.textContent.includes(g ? g.name : '???'));
      if (entry) await h.click(h.qa('[data-bn-entry]').find((e) => e.textContent.includes(g.name)));
      await h.click(h.word(2));
      const marked = window.__objects[0].members().some((m) => m.group === 'cat-people');
      const z0 = B().viewOf('text').zoom;
      h.q('[data-demo="text"]').dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })); await h.frame();
      return { prepared: g ? g.prepared === true : false, entry, marked, z0, z1: B().viewOf('text').zoom, undoFirst: B().canUndo };`);
    ok(r.prepared && r.entry, 'S1 a group the author prepared in the object\'s kit stands in the registry and in the Group tray from the start');
    ok(r.marked, 'T7 the prepared group marks like any other (its kind unknown to the kits: the first kind of mark)');
    ok(r.z0 === 1 && r.z1 === 2, `S3 the object's own gesture asks the bench for a zoom level (${r.z0} → ${r.z1})`);
  }

  /* ---- an object's own tools, the thing just laid, the hand while a place is asked, the zoom an object opens at (SCENE's needs) ---- */
  await open({ lang: 'en', kit: 'scene' }, [390, 844]);
  {
    const r = await ev(`const out = {};
      out.zoomBoard = B().viewOf('board').zoom; out.zoomText = B().viewOf('text').zoom;
      await h.click('[data-bn-cat="parts"]');
      const item = h.qa('[data-bn-entry="each:stock"]').find((e) => e.textContent.includes('R'));
      await h.click(item);
      out.choices = h.q('[data-demo="board"]').dataset.demoChoices;
      await h.click('[data-demo="board"] [data-slot="2"]');
      out.made = B().selection.map((a) => a.at.part).join(',');
      out.chip = h.q('[data-bn-props-chip]') ? h.q('[data-bn-props-chip]').textContent : null;
      const options = async () => { if (!h.q('[data-bn-props]')) await h.click('[data-bn-props-chip]'); if (h.q('[data-bn-more-options]')) await h.click('[data-bn-more-options]'); return h.qa('[data-bn-option]').map((e) => e.dataset.bnOption); };
      out.options = await options();
      const rm = h.qa('[data-bn-option]').find((e) => e.dataset.bnOption === 'bench-base#remove');
      out.removeLabel = rm ? rm.textContent : '';
      await h.click('[data-bn-option="demo-board#value.r.value"]');
      out.asked = h.q('[data-bn-ask]') ? h.qa('[data-bn-choice]').length : 0;
      await h.click('[data-bn-choice="22"]');
      const part = () => window.__objects[0].parts.find((p) => p.id === out.made);
      out.value = part().value;
      B().onSelect({ object: 'board', at: { part: out.made } }); await h.frame();
      await options();
      await h.click('[data-bn-option="demo-board#move"]');
      out.placeAsk = !!h.q('[data-bn-ask-place]'); out.heldNone = B().hand.held === null; out.handOn = B().handOn ? B().handOn.tool.id : null;
      out.lit = h.qa('[data-demo="board"] .demo-slot.is-lit').length;
      out.cursor = getComputedStyle(h.q('[data-bn-area="board"]')).cursor;
      await h.click('[data-demo="board"] [data-slot="5"]');
      out.slot = part().slot; out.askGone = !h.q('[data-bn-ask]'); out.handAfter = B().handOn;
      await h.click('[data-bn-undo]');
      out.undone = part().slot;
      return out;`);
    ok(r.zoomBoard === 0 && r.zoomText === 1, `S3 each object opens at its own level (board ${r.zoomBoard}, text ${r.zoomText})`);
    ok(r.choices === 'r', `T6 the object hears what the tool in the hand is bound to ("${r.choices}")`);
    ok(r.made === 'p1' && r.chip !== null && r.chip.includes('R1'), `T7 thing first after laying a part: the part just made is touched (${r.made}, "${r.chip}")`);
    ok(r.options.includes('demo-board#value.r.value') && r.options.includes('demo-board#move'), `T8 the object's own tools stand in its properties (${r.options.join(', ')})`);
    ok(r.removeLabel !== '' && !r.removeLabel.includes('NOT THE KITS'), `T8 a name the kits have stays the kits' tool ("${r.removeLabel}")`);
    ok(r.asked === 3 && r.value === 22, `T8 a value from the box is asked and set by the runner (${r.asked} choices → ${r.value})`);
    ok(r.placeAsk && r.heldNone && r.handOn === 'demo-board#move' && r.lit > 0 && r.cursor === 'crosshair', `T6 while a place is asked the tool is the hand on the object (${r.handOn}, ${r.lit} places lit, ${r.cursor})`);
    ok(r.slot === 5 && r.askGone && r.handAfter === null && r.undone === 2, `T10 the part goes to the place tapped (${r.slot}), one undo takes it back (${r.undone})`);
  }

  /* ---- G4, G5: one registry over several objects; renamed, recoloured, removed from the frame ---- */
  await open({ lang: 'pl', kit: 'text', two: '1' }, [390, 844]);
  {
    const r = await ev(`const out = {};
      window.__objects[1].perform({ insert: 'k', at: 'a' }, { k: 'r', a: [{ object: 'board', at: { slot: 0 } }] }); await h.frame();
      B().changeGroups((g) => g.add('bench-base#group', 'Rzeka')); await h.frame();
      const g = B().groups[B().groups.length - 1];
      await h.click('[data-bn-cat="group"]');
      await h.click(h.qa('[data-bn-entry]').find((e) => e.textContent.includes('Rzeka')));
      await h.click(h.word(1));
      await h.click('[data-demo="board"] [data-slot="0"]');
      const looks = () => {
        const sw = h.q('[data-bn-hand] .bn-swatch');
        return { letters: h.qa('[data-bn-object] .demo-letter').map((e) => [e.closest('[data-demo]').dataset.demo, e.textContent, getComputedStyle(e).backgroundColor]),
          swatch: sw ? [sw.textContent, getComputedStyle(sw).backgroundColor] : null };
      };
      out.objects = [...new Set(B().viewOf('text').members.filter((m) => m.group === g.id).map((m) => m.at.object))].sort().join(',');
      out.before = looks();
      await h.click('[data-bn-group-edit]');
      out.panel = !!h.q('[data-bn-group-panel]');
      const type = (sel, v) => { const el = h.q(sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      type('[data-bn-group-name]', 'Młyn'); type('[data-bn-group-letter]', 'M'); await h.frame();
      await h.click('[data-bn-group-save]');
      out.renamed = B().groups.find((x) => x.id === g.id);
      out.afterName = looks();
      await h.click('[data-bn-color="v4"]');
      out.recoloured = B().groups.find((x) => x.id === g.id).color;
      out.afterColour = looks();
      await h.click('[data-bn-undo]');
      out.colourUndone = B().groups.find((x) => x.id === g.id).color;
      await h.click('[data-bn-group-edit]');
      await h.click('[data-bn-group-remove]');
      out.removed = { groups: B().groups.some((x) => x.id === g.id), members: window.__objects[0].members().length + window.__objects[1].members().length, held: B().hand.held, parts: window.__objects[1].parts.length, words: window.__objects[0].tokens.length };
      await h.click('[data-bn-undo]');
      out.back = { groups: B().groups.some((x) => x.id === g.id), members: window.__objects[0].members().length + window.__objects[1].members().length };
      return out;`);
    const same = (l) => l.letters.length === 2 && l.swatch !== null && l.letters.every(([, letter, colour]) => letter === l.swatch[0] && colour === l.swatch[1]);
    ok(r.objects === 'board,text', `G5 one group has members in two objects (${r.objects})`);
    ok(same(r.before), `G5 the same letter and colour in the text, on the board and in the hand (${JSON.stringify(r.before)})`);
    ok(r.panel && r.renamed.name === 'Młyn' && r.renamed.letter === 'M' && same(r.afterName) && r.afterName.swatch[0] === 'M', `G4 renamed with a new letter from the frame, in every object (${JSON.stringify(r.afterName.letters)})`);
    ok(r.recoloured === 'v4' && same(r.afterColour) && r.afterColour.swatch[1] !== r.before.swatch[1] && r.colourUndone !== 'v4', `G4 recoloured in every object, one undo takes it back (${r.recoloured} → ${r.colourUndone})`);
    ok(!r.removed.groups && r.removed.members === 0 && r.removed.held === null && r.removed.parts === 1 && r.back.groups && r.back.members === 2, `G4 removed with its marks in both objects (never the part they were on), one undo brings all back (${JSON.stringify(r.removed)} / ${JSON.stringify(r.back)})`);
  }

  /* ---- the bench as a verdict reads it (benchWorld, benchGiven): what is judged at a Check, and the state's sign ---- */
  await open({ lang: 'en', kit: 'foreign', two: '1' }, [390, 844]);
  {
    const r = await ev(`const V = window.__verdict; const out = {};
      const lines = V.readGoalLines([{ id: 'g1', label: 'A part', when: 'parts >= 1' }, { id: 'g2', label: 'A group', when: 'len(groups()) >= 1' }]);
      const judged = () => { const w = V.benchWorld(B()); const j = V.judge({ lines, targets: [], world: { ...w, calc: [] } }); return { sign: V.stateSign({ ...w, calc: [] }), verdicts: j.lines.map((l) => l.verdict), w }; };
      const first = judged();
      out.first = first.verdicts; out.names = [first.w.names.words, first.w.names.parts];
      window.__objects[1].perform({ insert: 'k', at: 'a' }, { k: 'r', a: [{ object: 'board', at: { slot: 0 } }] }); await h.frame();
      B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame();
      window.__objects[0].perform({ mark: 'a', in: 'g' }, { a: [{ object: 'text', at: { t: 'text', a: 5, b: 5 } }], g: B().groups[0].id });
      await h.click('[data-bn-cat="sew"]'); await h.click('[data-bn-entry$="#sew"]');
      await h.click(h.word(1)); await h.click(h.word(3));
      const second = judged();
      out.second = second.verdicts; out.changed = second.sign !== first.sign; out.same = judged().sign === second.sign;
      out.links = second.w.links.map((l) => l.kind + ':' + l.a.object + '>' + l.b.object);
      const given = V.benchGiven(B());
      out.given = [given.groups.length, given.members.length, given.links.length];
      return out;`);
    ok(r.names[0] > 0 && r.names[1] === 0, `S6 the objects' names merged for a goal line, the first object's name first (words ${r.names[0]}, parts ${r.names[1]})`);
    ok(r.first.every((v) => v !== 'right') && r.second.every((v) => v === 'right'), `S6 goal lines judged on the live bench (${r.first} → ${r.second})`);
    ok(r.changed && r.same, 'S6 the state\'s sign follows every change of the bench and stays while nothing changes (a verdict goes grey after a change)');
    ok(r.links.join() === 'seam:text>text' && r.given.join() === '1,1,1', `S6 the links and the answer's bench part: groups, members, links (${r.links}, ${r.given})`);
  }

  /* ---- the world's kits (package KITS, `benchKitsOfWorld`): the bench runs the tool of the world's copy, not the app's original ---- */
  await open({ lang: 'en', kit: 'world' }, [390, 844]);
  {
    const r = await ev(`
      const out = {};
      const mine = B().kits.tools.get('bench-text#same');
      const orig = window.__original('bench-text').kits.find((p) => p.kind === 'tools').tools.find((t) => t.id === 'same');
      out.fallback = window.__kits.fallback;
      out.label = mine ? mine.label : '';
      out.origLabel = orig ? orig.label.en : '';
      B().changeGroups((g) => g.add('bench-base#group', 'River')); await h.frame();
      await h.click('[data-bn-cat="find"]');
      const entry = h.q('[data-bn-entry$="#same"]');
      out.entry = entry ? entry.textContent : '';
      if (entry) await h.click(entry);
      await h.click(h.word(0));
      const choice = h.q('[data-bn-choice]'); if (choice) await h.click(choice);
      out.marked = window.__objects[0].members().length;
      out.said = B().message ? B().message.text : '';
      out.undo = B().canUndo;
      return out;`);
    ok(r.fallback === false && r.label !== '' && r.label !== r.origLabel, `world kits: the bench reads the kits of its world (benchKitsOfWorld) — "same" is the world's ("${r.label}"; the original: "${r.origLabel}")`);
    ok(r.entry.includes(r.label), `world kits: the tray offers the world's tool ("${r.entry}")`);
    ok(r.marked === 1 && r.said === 'Marked as this world does it.' && r.undo, `world kits: running it runs the world's steps (ToolContext.kits): one word marked, where the original marks every "the"; its sentence said ("${r.said}")`);
  }

  /* ---- R1: the real calculator for a number the bench asks. While it is open, the asked number is its answer slot (the ask's own
   *      row waits), the toolbox waits, and on a phone the object keeps a third of the WHOLE height (order §10.4; WB-FRAME-25). Opened
   *      from the ask's own button at 390×844 and from the task line's while the ask stands at 360×740. ---- */
  for (const [size, from] of [[[390, 844], 'ask'], [[360, 740], 'line']]) {
    await open({ lang: 'pl', kit: 'program' }, size);
    const tag = size.join('×');
    const r = await ev(`const p = window.__objects[0]; await p.settled();
      const out = {};
      out.lineCalc = !!h.q('[data-bn-calc-slot] [data-calc-open]');
      const s2 = () => p.state().lines.find((l) => l.id === 'l2').v.s;
      B().onAsk({ object: 'program', at: { line: 'l2' } }, { id: 'place:s', label: 'Sekundy', icon: 'clock', on: [], with: null, when: null, why: '', keep: false, say: '', kit: '',
        ask: [{ name: 'v', label: 'Sekundy', number: true, unit: 's', min: 0, max: 600, step: 0.5, value: s2() }], do: [{ set: { 'a.s': 'v' } }] });
      await h.frame();
      out.askCalc = !!h.q('[data-bn-ask] [data-calc-open]');
      const field = h.q('[data-bn-number]');
      out.field = field ? field.dataset.field || '' : '';
      out.askText = field ? field.value : '';
      out.boxBefore = h.vis(h.q('.bn-box'));
      const btn = h.q(${JSON.stringify(from === 'ask' ? '[data-bn-ask] [data-calc-open]' : '[data-bn-calc-slot] [data-calc-open]')});
      if (btn) await h.click(btn);
      await h.frame(); await h.frame();
      const dock = h.q('[data-calc-dock]');
      out.dock = !!dock && h.vis(dock);
      const dr = dock ? dock.getBoundingClientRect() : null;
      const x = h.m();
      out.docked = h.q('.bn').classList.contains('is-docked');
      const slot = h.q('.calc-answer-row [data-calc-answer]');
      out.slot = slot ? slot.value : null;
      out.slotName = h.q('.calc-answer-row .calc-q') ? h.q('.calc-answer-row .calc-q').textContent : '';
      out.active = window.__calcHub.view().active?.id ?? '';
      out.askShown = h.vis(h.q('[data-bn-ask]'));
      out.boxShown = h.vis(h.q('.bn-box'));
      out.full = [x.root.h, window.innerHeight];
      out.share = x.work.h / Math.max(1, x.root.h);
      out.dockShare = dr !== null ? dr.height / Math.max(1, window.innerHeight) : 1;
      out.workAbove = dr !== null && x.work.b <= dr.top + 1;
      out.lineAbove = dr !== null && (x.line === null || x.line.b <= dr.top + 1);
      out.min = B().kits.defaults.objectMinCalc;
      return out;`);
    await shot(`pl-${size.join('x')}-calc`);
    ok(r.lineCalc, `R1 ${tag}: the calculator's button stands in the task line`);
    ok(r.askCalc && r.field !== '', `R1 ${tag}: a number the bench asks has the calculator beside it (useCalcField)`);
    ok(r.dock && r.docked && r.workAbove && r.lineAbove, `R1 ${tag}: the dock opens from the bottom and covers nothing of the frame (object above: ${r.workAbove}, task line above: ${r.lineAbove})`);
    ok(r.dockShare <= 0.5 + 0.005, `R1 ${tag}: the calculator takes at most half of the height (${(r.dockShare * 100).toFixed(1)} %)`);
    ok(r.active === r.field && r.slot === r.askText && r.slotName === 'Sekundy', `R1 ${tag}: opened from the ${from === 'ask' ? 'ask' : 'task line'}, the asked number is the dock's answer slot ("${r.slotName}" "${r.slot}")`);
    ok(r.boxBefore && !r.boxShown && !r.askShown, `R1 ${tag}: while it is open the toolbox and the ask's own row wait (toolbox ${r.boxShown}, ask row ${r.askShown})`);
    ok(Math.abs(r.full[0] - r.full[1]) <= 1 && r.share >= r.min - 0.005, `F3 ${tag}: with the calculator open the object keeps ${(r.share * 100).toFixed(1)} % of the whole height ${r.full[0]} px (≥ ${(r.min * 100).toFixed(1)} %)`);
    if (from === 'ask') {
      const r2 = await ev(`const p = window.__objects[0]; const s2 = () => p.state().lines.find((l) => l.id === 'l2').v.s;
        const field = h.q('[data-bn-number]');
        window.__calcHub.intoField(field.dataset.field, { value: 7.5 }); await h.frame();
        const slot = h.q('.calc-answer-row [data-calc-answer]');
        const text = slot ? slot.value : null;
        const act = h.q('.calc-answer-row .calc-check');
        const word = act ? act.textContent : '';
        if (act) await h.click(act);
        const after = s2(); const canUndo = B().canUndo; const askGone = B().asking === null;
        window.__calcHub.close(); await h.frame(); await h.frame();
        return { text, word, after, canUndo, askGone, undocked: !h.q('.bn').classList.contains('is-docked'), boxBack: h.vis(h.q('.bn-box')) };`);
      ok(r2.text === '7,5' && r2.after === 7.5 && r2.canUndo && r2.askGone, `R1 ${tag}: the calculator's result is set by the dock's own action, through the runner ("${r2.text}" → ${r2.after})`);
      ok(r2.undocked && r2.boxBack, `R1 ${tag}: the frame takes its height and its toolbox back when the calculator closes`);
      /* the dock's action says what the ask's row says: the field names it (`submitLabel`, package CALC, 2026-12-23) */
      const want = 'Ustaw';
      ok(r2.word.trim() === want, `R1 ${tag}: the dock's action says "${r2.word.trim()}", as the ask's row ("${want}")`);
    } else {
      const r2 = await ev(`window.__calcHub.close(); await h.frame(); await h.frame();
        const out = { undocked: !h.q('.bn').classList.contains('is-docked'), askBack: h.vis(h.q('[data-bn-ask]')) && h.vis(h.q('[data-bn-number]')), boxBack: h.vis(h.q('.bn-box')) };
        B().back(); await h.frame();
        out.closed = B().asking === null;
        return out;`);
      ok(r2.undocked && r2.askBack && r2.boxBack && r2.closed, `R1 ${tag}: closed, the calculator gives the ask its row back and the toolbox comes back`);
    }
  }

  /* ---- WB-FRAME-27 (the reviewer's 3): a state handed in later for the same bench — laid on when nothing was done here; after a
   *      change the younger stays and the other is ONE step of undo away (the learner told); the bench's own state back is no news ---- */
  await open({ lang: 'pl', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      const out = {};
      const text = () => window.__objects.find((x) => x.id === 'text');
      const segs = () => text().snapshot().segs.map((s) => s.a + ':' + s.group).join(' ');
      const ids = () => B().groups.map((g) => g.id).join();
      const gA = { id: 'gA', kind: '', name: 'Alfa', color: 'v1', letter: 'A' };
      const gB = { id: 'gB', kind: '', name: 'Beta', color: 'v2', letter: 'B' };
      const seg = (n, a, g) => ({ id: 's' + n, group: g, a: a, b: a });
      const state = (at, list, groups) => ({ v: 2, sign: 'frame-demo', at: at, objects: { text: { segs: list, links: [], notes: {}, n: list.length } }, groups: groups });
      const mark = (a, g) => B().onDirect(() => text().perform({ mark: 'a', in: 'g' }, { a: [{ object: 'text', at: { t: 'text', a: a, b: a } }], g: g }));
      const said = () => (B().message ? B().message.n : 0);
      const n0 = said();
      window.__arrive(state(1000, [seg(1, 0, 'gA')], [gA])); await h.frame();
      out.late = segs(); out.lateGroups = ids(); out.lateUndo = B().canUndo; out.lateSaid = said() !== n0;
      mark(2, 'gA'); await h.frame();
      out.mine = segs(); out.mineAt = window.__stored.at;
      const mineState = JSON.parse(JSON.stringify(window.__stored));
      const far = Date.now() + 60000;
      window.__arrive(state(far, [seg(1, 0, 'gA'), seg(2, 3, 'gB'), seg(3, 5, 'gB')], [gA, gB])); await h.frame();
      out.took = segs(); out.tookGroups = ids(); out.tookSaid = B().message ? B().message.text : '';
      out.tookStored = window.__stored.objects.text.segs.length; out.tookAt = window.__stored.at > far;
      const n1 = said();
      window.__arrive({ ...mineState, at: far + 100 }); await h.frame();
      out.ownOld = segs() === out.took && said() === n1;
      await h.click('[data-bn-undo]'); out.tookUndo = segs(); out.tookUndoGroups = ids();
      await h.click('[data-bn-redo]'); out.tookRedo = segs();
      mark(7, 'gB'); await h.frame();
      const ours = segs(); const oursAt = window.__stored.at;
      window.__arrive(state(oursAt, [seg(9, 9, 'gA')], [gA])); await h.frame();
      out.kept = segs() === ours; out.keptSaid = B().message ? B().message.text : ''; out.keptAgain = window.__stored.at > oursAt;
      await h.click('[data-bn-undo]'); out.keptUndo = segs(); out.keptUndoGroups = ids();
      await h.click('[data-bn-redo]'); out.keptRedo = segs() === ours;
      const saves = window.__saves(); const n2 = said();
      window.__arrive({ ...window.__stored, at: window.__stored.at + 5 }); await h.frame();
      out.echo = segs() === ours && window.__saves() === saves && said() === n2;
      return out;`);
    ok(r.late === '0:gA' && r.lateGroups === 'gA' && !r.lateUndo && !r.lateSaid, `B3 a state handed in after the first picture is laid on when nothing was done here: no step of undo, nothing said (${r.late})`);
    ok(r.mine === '0:gA 2:gA' && r.mineAt > 1000, `B3 a change here is stamped after the state it stands on (${r.mineAt})`);
    ok(r.took === '0:gA 3:gB 5:gB' && r.tookGroups === 'gA,gB' && /nowsza/.test(r.tookSaid) && r.tookStored === 3 && r.tookAt, `B3 a younger state from another device is laid on and written anew after it; the learner is told ("${r.tookSaid}")`);
    ok(r.ownOld, 'B3 one of the bench\'s own earlier states coming back (a store that lags) is no news');
    ok(r.tookUndo === '0:gA 2:gA' && r.tookUndoGroups === 'gA' && r.tookRedo === '0:gA 3:gB 5:gB', `B3 the work that was here is ONE step of undo away (${r.tookUndo}); redo lays the younger on again`);
    ok(r.kept && /starsza/.test(r.keptSaid) && r.keptAgain, `B3 an older state after a change here: the work here stays and is written again after it ("${r.keptSaid}")`);
    ok(r.keptUndo === '9:gA' && r.keptUndoGroups === 'gA' && r.keptRedo, `B3 the older one is ONE step of undo away (${r.keptUndo}); redo brings the work here back`);
    ok(r.echo, 'B3 the bench\'s own state coming back is no news: nothing laid on, nothing written, nothing said');
  }

  /* ---- WB-FRAME-27 (the reviewer's 3), as a host keeps it: a younger state kept by another tab reaches the bench, and the change made
   *      here is kept after it (`deviceBench` + `useKeptBenchState` + `useStoredBenchState` + `useBench`) ---- */
  await open({ lang: 'pl', kit: 'text', store: '1' }, [390, 844]);
  {
    const r = await ev(`
      const text = () => window.__objects.find((x) => x.id === 'text');
      const segs = () => text().snapshot().segs.map((s) => s.a + ':' + s.group).join(' ');
      const slot = 'sc-bench2:fx|ws|frame';
      const younger = { v: 2, sign: 'frame-demo', at: Date.now() + 1000, objects: { text: { segs: [{ id: 's1', group: 'gA', a: 4, b: 4 }], links: [], notes: {}, n: 1 } },
        groups: [{ id: 'gA', kind: '', name: 'Alfa', color: 'v1', letter: 'A' }] };
      localStorage.setItem(slot, JSON.stringify(younger));
      window.dispatchEvent(new StorageEvent('storage', { key: slot }));
      await h.frame(); await h.frame();
      const out = { laid: segs(), undo: B().canUndo };
      B().onDirect(() => text().perform({ mark: 'a', in: 'g' }, { a: [{ object: 'text', at: { t: 'text', a: 6, b: 6 } }], g: 'gA' }));
      await new Promise((res) => setTimeout(res, 800));
      const kept = JSON.parse(localStorage.getItem(slot) || 'null');
      out.kept = kept === null ? 'none' : kept.objects.text.segs.map((s) => s.a).join() + (kept.at > younger.at ? ' younger' : ' older');
      return out;`);
    ok(r.laid === '4:gA' && !r.undo, `B3 a younger state kept by another tab reaches the bench through the store (${r.laid})`);
    ok(r.kept === '4,6 younger', `B3 the change made here is kept a moment later, after it (${r.kept})`);
  }

  /* ---- WB-FRAME-27 (the reviewer's 9): another sign is another bench — registry, tasks done and undo go; each object's own start ---- */
  await open({ lang: 'pl', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      const out = {};
      const text = () => window.__objects.find((x) => x.id === 'text');
      const mark = (a, g) => B().onDirect(() => text().perform({ mark: 'a', in: 'g' }, { a: [{ object: 'text', at: { t: 'text', a: a, b: a } }], g: g }));
      const now = () => [B().groups.length, B().done.length, B().canUndo, text().snapshot().segs.length].join();
      const g = B().newGroup('', 'Alfa', ''); await h.frame();
      mark(1, g.id); B().setDone(['t2']); await h.frame();
      out.before = now();
      window.__sign('frame-other', null); await h.frame(); await h.frame();
      out.same = now();
      mark(2, 'x'); await h.frame();
      window.__newBench('frame-third', 1); await h.frame(); await h.frame();
      out.fresh = now();
      mark(4, 'y'); await h.frame();
      const asking = B().clear(); await h.frame();
      const yes = h.q('[data-ask-yes]'); out.asked = !!yes;
      if (yes) await h.click(yes);
      out.cleared = await asking;
      out.afterClear = text().snapshot().segs.map((s) => s.a).join();
      return out;`);
    ok(r.before === '1,1,true,1', `B9 the first bench has a group, a task done, undo and a mark (${r.before})`);
    ok(r.same === '0,0,false,0', `B9 another sign with nothing stored: the work on the same objects, the registry, the tasks done and undo all go (${r.same})`);
    ok(r.fresh === '0,0,false,1', `B9 new objects of another bench start as THEY are written, with nothing of the first bench (${r.fresh})`);
    ok(r.asked && r.cleared === true && r.afterClear === '0', `B9 emptying lays the new objects' own start on them, not the first bench's (${r.afterClear})`);
  }

  /* ---- WB-FRAME-27 (the reviewer's 10): objects that come later, objects not on the bench, a snapshot that cannot be opened or fails,
   *      never more than a store reads ---- */
  await open({ lang: 'pl', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      const out = {};
      const get = (id) => window.__objects.find((x) => x.id === id);
      const mark = (id, a, g) => B().onDirect(() => get(id).perform({ mark: 'a', in: 'g' }, { a: [{ object: id, at: { t: id, a: a, b: a } }], g: g }));
      const seg = (n, a, g) => ({ id: 's' + n, group: g, a: a, b: a });
      const shot = (list) => ({ segs: list, links: [], notes: {}, n: list.length });
      const said = () => (B().message ? B().message.n : 0);
      window.__arrive({ v: 2, sign: 'frame-demo', at: 1000, objects: { text: shot([seg(1, 0, 'gA')]), late: shot([seg(1, 2, 'gA')]), notes: { format: 'future', lines: 3 } },
        groups: [{ id: 'gA', kind: '', name: 'Alfa', color: 'v1', letter: 'A' }] });
      await h.frame();
      out.unreadSaid = B().message ? B().message.text : '';
      window.__addLate('late'); await h.frame(); await h.frame();
      out.late = get('late') ? get('late').snapshot().segs.map((s) => s.a).join() : 'none';
      const n0 = said();
      mark('notes', 0, 'gA'); await h.frame();
      out.notesKept = get('notes').snapshot().segs.length === 0 && said() > n0 && /nie da się otworzyć/.test(B().message.text);
      mark('text', 4, 'gA'); await h.frame();
      out.notesStored = JSON.stringify(window.__stored.objects.notes);
      window.__dropObject('late'); await h.frame();
      mark('text', 6, 'gA'); await h.frame();
      out.ghost = window.__stored.objects.late ? window.__stored.objects.late.segs.map((s) => s.a).join() : 'gone';
      const was = JSON.stringify(window.__stored.objects.text);
      get('text').failSnapshot = true;
      B().setDone(['t3']); await h.frame();
      out.failKept = JSON.stringify(window.__stored.objects.text) === was && (window.__stored.done || []).includes('t3');
      get('text').failSnapshot = false;
      window.__addMany(20); await h.frame(); await h.frame();
      mark('text', 8, 'gA'); await h.frame();
      const ids = Object.keys(window.__stored.objects);
      out.many = ids.length; out.first = ids.slice(0, 3).join();
      return out;`);
    ok(/Notatki/.test(r.unreadSaid) && /nie da się otworzyć/.test(r.unreadSaid), `B10 a stored snapshot this version cannot open: the learner hears it ("${r.unreadSaid}")`);
    ok(r.late === '2', `B10 an object that comes later gets its stored snapshot (${r.late})`);
    ok(r.notesKept, 'B10 work on an object whose stored snapshot cannot be opened is not done here (and the learner hears why)');
    ok(r.notesStored === JSON.stringify({ format: 'future', lines: 3 }), `B10 that snapshot is written again as it was stored (${r.notesStored})`);
    ok(r.ghost === '2', `B10 an object not on the bench now keeps what was stored of it when the bench is written (${r.ghost})`);
    ok(r.failKept, 'B10 a snapshot that fails: what was stored of the object stays (never null)');
    ok(r.many === 16 && r.first === 'text,board,notes', `B10 never more objects written than a store reads (${r.many}), those on the bench first (${r.first})`);
  }

  /* ---- WB-FRAME-27 (the reviewer's 11): emptying asks first when there is work, and is ONE step of undo ---- */
  for (const size of [[390, 844], [360, 740]]) {
    await open({ lang: 'pl', kit: 'text' }, size);
    const tag = `${size[0]}x${size[1]}`;
    const r = await ev(`
      const out = {};
      const text = () => window.__objects.find((x) => x.id === 'text');
      out.emptyNoAsk = (await B().clear()) === true && !h.q('[data-ask-yes]');
      B().onDirect(() => text().perform({ mark: 'a', in: 'g' }, { a: [{ object: 'text', at: { t: 'text', a: 1, b: 1 } }], g: 'gA' })); await h.frame();
      out.saves = window.__saves();
      window.__asking = B().clear(); await h.frame();
      /* the question rises in (0.16 s): the picture shows it standing */
      await new Promise((res) => setTimeout(res, 350));
      const dialog = h.q('.wk-modal');
      out.asked = h.vis(h.q('[data-ask-yes]')); out.title = dialog ? dialog.querySelector('h2').textContent : '';
      out.yesWord = h.q('[data-ask-yes]') ? h.q('[data-ask-yes]').textContent : '';
      out.fits = !!dialog && h.R(dialog).x >= 0 && h.R(dialog).r <= innerWidth + 0.5;
      return out;`);
    await shot(`pl-${tag}-clear-ask`);
    const r2 = await ev(`
      const out = {};
      const text = () => window.__objects.find((x) => x.id === 'text');
      const no = h.qa('.wk-modal .wk-btn').find((b) => !b.hasAttribute('data-ask-yes'));
      if (no) await h.click(no);
      out.no = (await window.__asking) === false && text().snapshot().segs.length === 1 && window.__saves() === ${r.saves ?? -1};
      window.__asking = B().clear(); await h.frame();
      await h.click('[data-ask-yes]');
      out.yes = (await window.__asking) === true && text().snapshot().segs.length === 0 && B().canUndo && window.__stored.objects.text.segs.length === 0;
      out.said = B().message ? B().message.text : '';
      await h.click('[data-bn-undo]');
      out.undone = text().snapshot().segs.length === 1 && window.__stored.objects.text.segs.length === 1;
      return out;`);
    ok(r.emptyNoAsk, `B11 ${tag}: an empty bench is emptied without a question`);
    ok(r.asked && r.title === 'Wyczyścić stół roboczy?' && r.yesWord === 'Wyczyść' && r.fits, `B11 ${tag}: with work on it the learner is asked first ("${r.title}" / "${r.yesWord}"), the question fits the screen`);
    ok(r2.no, `B11 ${tag}: "no" keeps everything, nothing written`);
    ok(r2.yes && /Cofnij/.test(r2.said), `B11 ${tag}: "yes" empties it as ONE step of undo, written, and says so ("${r2.said}")`);
    ok(r2.undone, `B11 ${tag}: undo brings the work back, written again`);
  }

  /* ---- 3. the stored state (benchStore.tsx) in node, bundled ---- */
  {
    const out = join(work, 'store.mjs');
    await build({
      stdin: { contents: `export * from ${lit(join(FE, 'src/app/cogita/benchStore.tsx'))};\nexport { absorb, mergePosition, placesToSend, EMPTY_PROGRESS } from ${lit(join(FE, 'src/app/cogita/learn.ts'))};\nexport { wordCut } from ${lit(join(FE, 'src/app/pages/motion/bench/ui/taskModel.ts'))};`, resolveDir: FE, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error',
      jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.css': 'empty' },
      define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
    });
    const mem = new Map();
    globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear() };
    const S = await import(pathToFileURL(out).href);
    {
      /* F4b the cut of the task line (ui/taskModel.ts wordCut), with room counted in letters */
      const room = (n) => (s) => s.length <= n;
      const task = 'Zaznacz wszystkich, którzy coś robią w tekście, każdego w osobnej grupie, i nazwij grupy.';
      const cuts = [S.wordCut(task, room(20)), S.wordCut(task, room(29)), S.wordCut(task, room(999)), S.wordCut(task, room(5)), S.wordCut('Połącz\u00a0A i B', room(9)), S.wordCut('Krok 1 — potem dalej', room(9))];
      ok(cuts[0] === 'Zaznacz wszystkich…' && cuts[1] === 'Zaznacz wszystkich, którzy…', `F4b the task is cut at a word and no comma hangs before "…" (${cuts.slice(0, 2).join(' | ')})`);
      ok(cuts[2] === task && cuts[3] === task, 'F4b the whole task when it fits; the whole task (for the clamp) when not even its first word fits');
      ok(cuts[4] === 'Połącz\u00a0A…' && cuts[5] === 'Krok 1…', `F4b a no-break space keeps its words together, a dash does not hang before "…" (${cuts[4]} | ${cuts[5]})`);
    }
    const v2 = { v: 2, sign: 's1', at: 5, objects: { text: { segs: [1] }, board: { parts: [] } }, groups: [{ id: 'g1', kind: 'k', name: 'A', color: 'v1', letter: 'A' }] };
    ok(JSON.stringify(S.readBenchState(v2, 's1', 'text', 0)) === JSON.stringify(v2), 'Z1 a v2 state is read as it was');
    ok(S.readBenchState(v2, 'other', 'text', 0) === null, 'Z1 a v2 state of another sign is not taken over');
    const thing = { id: 'r1', kind: 'r', props: { x: 2 } };
    const old = S.readBenchState({ sign: 's1', shot: { things: [thing] } }, 's1', 'scene', 7);
    ok(old !== null && old.v === 2 && old.objects.scene.things[0].id === 'r1' && old.groups.length === 0, 'Z1 an old {sign, shot} is read as one object of the bench');
    const kept = S.benchStateOfPosition({ bench: { sign: 's1', shot: v2 } }, 's1', 'text');
    ok(kept !== null && kept.groups.length === 1, 'Z1 a v2 state stored in the progress is read back');
    const oldApi = S.benchOfPosition ? S.benchOfPosition({ bench: { sign: 's1', shot: v2 } }, 's1') : 'absent';
    ok(oldApi === null || oldApi === 'absent', 'Z1 the old reader ignores a v2 state (no stale shot is handed to an old scene)');
    const dev = S.deviceBench('who');
    dev.write('ws', 'lab', 's0', { things: [thing] });
    const fromOld = dev.readState('ws', 'lab', 's0', 'scene');
    ok(fromOld !== null && fromOld.objects.scene.things[0].props.x === 2, 'Z1 a bench kept by the old API on this device is read as one object');
    dev.writeState('ws', 'lab', 's1', v2);
    ok(JSON.stringify(dev.readState('ws', 'lab', 's1', 'text')) === JSON.stringify(v2), 'Z1 a v2 state kept on this device is read back');
    const win = S.windowBench();
    win.writeState('ws', 'lab', 's1', v2);
    ok(win.readState('ws', 'lab', 's1', 'text')?.groups.length === 1 && win.readState('ws', 'lab', 'zz', 'text') === null, 'Z1 a window keeps v2 per sign');

    /* a learner as the store sees it: positions merged as `learn.ts` merges them, listeners told */
    const fakeLearner = () => {
      const listeners = new Set();
      const L = {
        progress: { ...S.EMPTY_PROGRESS, positions: new Map() }, sent: 0,
        keepPosition: async (p) => { L.progress = S.absorb(L.progress, { kind: 'position', positions: [p] }); for (const l of listeners) l(); },
        sendPositions: async () => { L.sent += 1; },
        subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; }
      };
      return L;
    };
    const realNow = Date.now;

    /* WB-FRAME-28 (the reviewer's 6): version 2 has places of its own — an old reader never finds it, so it never writes over it */
    {
      mem.clear();
      const L = fakeLearner();
      const st = S.learnerBench(L, 'w6');
      const r1 = { id: 'r1', kind: 'r', props: { x: 1 } };
      const r9 = { id: 'r9', kind: 'r', props: { x: 9 } };
      try { Date.now = () => realNow() - 5000; st.writeState('ws', 'lab', 's6', { v: 2, sign: 's6', at: 1, objects: { scene: { things: [r1] }, text: { segs: [1] } }, groups: [] }, true); } finally { Date.now = realNow; }
      const flows = [...L.progress.positions.keys()];
      ok(flows.includes('bench:v2|ws|lab') && !flows.includes('bench:ws|lab') && mem.has('sc-bench2:w6|ws|lab') && !mem.has('sc-bench:w6|ws|lab'),
        `B6 a state of version 2 has places of its own, apart from version 1's (${flows.join(', ')})`);
      ok(st.read('ws', 'lab', 's6') === null, 'B6 a reader of version 1 (a cached tab, an old shell, InteractiveAnswer) finds nothing there: it never takes it for its own');
      st.write('ws', 'lab', 's6', { things: [r9] }, true);
      const mixed = st.readState('ws', 'lab', 's6', 'scene');
      ok(mixed?.objects.text?.segs?.[0] === 1 && mixed.objects.scene.things[0].id === 'r9',
        'B6 what an old reader built later never replaces the state of version 2: it stands as its one object, the rest untouched');
      st.write('ws', 'lab', 's6', null, true);
      const after = st.readState('ws', 'lab', 's6', 'scene');
      ok(after?.objects.text?.segs?.[0] === 1 && after.objects.scene.things[0].id === 'r1', 'B6 an old reader that empties its bench never empties the state of version 2');
      const pos = L.progress.positions.get('bench:v2|ws|lab');
      const merged = S.mergePosition({ flow: pos.flow, step: 'bench', visited: [], at: pos.at - 1 }, pos);
      const sent = S.placesToSend([...L.progress.positions.values()]);
      const other = S.absorb({ ...S.EMPTY_PROGRESS, positions: new Map() }, { kind: 'position', positions: JSON.parse(JSON.stringify(sent)) });
      ok(merged.bench?.shot?.v === 2 && sent.some((p) => p.flow === 'bench:v2|ws|lab') && other.positions.get('bench:v2|ws|lab')?.bench?.shot?.objects?.text?.segs?.[0] === 1,
        'B6 the learner\'s progress keeps the place of version 2 whole: merged, sent and read on another device');
      const L2 = fakeLearner();
      const st2 = S.learnerBench(L2, 'w6b');
      st2.write('ws', 'lab', 's6', { things: [r1] }, true);
      ok(st2.readState('ws', 'lab', 's6', 'scene')?.objects.scene.things[0].id === 'r1', 'B6 where version 2 has nothing, what version 1 kept is read as one object');
      st2.writeState('ws', 'lab', 's6', null, true);
      const gone = st2.readState('ws', 'lab', 's6', 'scene');
      ok(gone !== null && Object.keys(gone.objects).length === 0, 'B6 an emptied bench of version 2 stays empty: the older state of version 1 does not come back in its place');
    }

    /* WB-FRAME-27 (the reviewer's 8): a state counts with the stamp it was kept with — a writer whose clock is behind still ranks by it */
    {
      mem.clear();
      const inner = S.benchStateOfPosition({ flow: 'f', step: 'bench', visited: [], at: 500, bench: { sign: 's8', shot: { v: 2, sign: 's8', at: 7, objects: {}, groups: [] } } }, 's8', 'x');
      ok(inner?.at === 500, `B8 a state in the progress counts with the progress's stamp when its own is older (${inner?.at})`);
      const LA = fakeLearner();
      const LB = fakeLearner();
      const A = S.learnerBench(LA, 'a8');
      const Bd = S.learnerBench(LB, 'b8');
      const P = realNow() - 300000;
      try {
        Date.now = () => P;
        A.writeState('ws', 'lab', 's8', { v: 2, sign: 's8', at: P, objects: { text: { n: 1 } }, groups: [] }, true);
        LB.progress = S.absorb(LB.progress, { kind: 'position', positions: [...LA.progress.positions.values()] });
        /* B's clock is an hour behind */
        Date.now = () => realNow() - 3600000;
        Bd.writeState('ws', 'lab', 's8', { v: 2, sign: 's8', at: Date.now(), objects: { text: { n: 2 } }, groups: [] }, true);
      } finally { Date.now = realNow; }
      LA.progress = S.absorb(LA.progress, { kind: 'position', positions: [...LB.progress.positions.values()] });
      const seen = A.readState('ws', 'lab', 's8', 'text');
      ok(seen?.objects.text.n === 2 && seen.at > P, `B8 a fresh state from a device whose clock is behind is stamped after what it had seen and counts as the younger (+${(seen?.at ?? 0) - P} ms)`);
      let told = 0;
      const off = A.subscribe(() => { told += 1; });
      void LA.keepPosition({ flow: 'other', step: 'x', visited: [], at: realNow() });
      off();
      void LA.keepPosition({ flow: 'other', step: 'y', visited: [], at: realNow() + 1 });
      ok(told === 1, 'B3 the store tells when the learner\'s progress changes, so the stored state is read again (useStoredBenchState)');
    }
  }
} catch (e) {
  fails.push(`crashed: ${e?.stack ?? e}`);
  console.log('  CRASH', e?.stack ?? e);
} finally {
  if (browser !== null) await closeBrowser(browser);
  for (const channel of channels.splice(0)) { try { channel.close(); } catch { /* closed */ } }
  if (RealChannel !== undefined) globalThis.BroadcastChannel = RealChannel;
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
}

/* -- 3b. the browser ends even when it does not answer and its id is unknown (the flake on a busy machine, made on purpose) ------ */
{
  let stuck = null;
  try {
    stuck = await Browser.launch();
    const send = stuck.send.bind(stuck);
    stuck.send = (method, params, sessionId, timeout) => (method === 'Browser.close'
      ? sleep(100).then(() => { throw new Error('Browser.close: no answer'); })
      : send(method, params, sessionId, timeout));
    stuck.pid = null;
    const end = await closeBrowser(stuck, 2000);
    stuck = null;
    ok(end.over && end.profile === 'removed' && end.how.startsWith('ended with its tree'),
      `a browser that does not answer and whose id is unknown is still ended, with its tree; its socket closed, its process and pipe gone, its profile removed (${end.how}; socket ${end.socket}, started process ${end.started}, profile ${end.profile})`);
  } catch (e) {
    fails.push(`3b crashed: ${e?.stack ?? e}`);
    console.log('  CRASH', e?.stack ?? e);
  } finally {
    if (stuck !== null) await closeBrowser(stuck).catch(() => {});
  }
}

/* -- 4. nothing stays open: the process ends by itself, 0 when everything passed, 1 otherwise ----------------------------------- */
{
  const stdio = new Set([process.stdin, process.stdout, process.stderr]);
  const handles = process._getActiveHandles().filter((one) => !stdio.has(one)).map((one) => one?.constructor?.name ?? typeof one);
  const timers = process.getActiveResourcesInfo().filter((one) => one === 'Timeout' || one === 'Immediate');
  const left = [...handles, ...timers];
  ok(left.length === 0, `the check leaves nothing open behind it (${left.length === 0 ? 'nothing' : left.join(', ')})`);
}

const code = fails.length > 0 ? 1 : 0;
if (code === 1) console.error(`app-bench-frame-check: ${fails.length} failed, ${passed} passed`);
else console.log(`app-bench-frame-check: ${passed} passed`);
process.exitCode = code;
/* Ends by itself when nothing is open; should something new be left open (named above as a failure), it ends anyway. */
setTimeout(() => process.exit(code), 3000).unref();
