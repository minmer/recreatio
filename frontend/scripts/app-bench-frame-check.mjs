/**
 * 2026-12-22 — THE FRAME OF THE BENCH, measured in a real browser. 2026-12-24 — rewritten to THE NEW SCREEN (SCREEN-ORDER §3–§9, §11):
 * one circle at the top left (tasks), Undo/Run bottom left, the tool circle bottom right, ONE box over the lower edge, the message line
 * the only row, five states on the root (`data-bn-mode` hand/box/tool/pick/tasks).
 *
 * The page (scripts/fixtures/bench/frame.tsx) is the real controller (`useBench`), the real frame (`Workbench`), the real kits
 * (`readBenchKits` over the shipped originals plus three fixture kits) and the real runner, with two small fake objects. Checked
 * (each old intent kept, changed or replaced — "SCREEN: was X, now Y"):
 *   - F3 SCREEN: was "the object with its header ≥ 85 % at 390×844 and 1280×800", now: the object ≥ 90 % of the height with nothing
 *     open at 390×844, 844×390, 1280×800 and 360×740; the message line is the only row; nothing but the circles lies on the object;
 *     the task circle 56 px top left (48 on its side), the tool circle 64 px bottom right (56 on its side), no Undo while nothing to undo
 *   - F3/T2/F8 SCREEN: was "≥ objectMin with a tray, the properties, an ask, the shelf or the task list open; a tray ≤ 40 %; one panel",
 *     now: every kind of the one box (tools, props, ask, shelf, group, newGroup) lies OVER the object (its size does not change), takes
 *     at most `boxMax` (45 %, the kits' default) of the height, and only one is open at a time (the shelf replaces the tools); the task
 *     panel covers the whole bench (state tasks: no tool circle, no Undo, "Back to the bench" where the message line was)
 *     2026-12-24 (MAP-USE-ORDER §3 "the same in the laboratory") — was "every kind of the box lies over the object", now: the box of a
 *     CHOSEN THING (props, group) hangs ABOVE that thing (`.wk-above`, ui/above.ts): its bottom stands the pointer's gap above the
 *     thing's top, its middle over the thing's middle, the object keeps its size and the circles stay where they are; it may leave the
 *     work (never clamped), so "inside the object" holds only for the boxes over the lower edge (tools, shelf, newGroup, ask)
 *   - A1–A7 NEW (MAP-USE-ORDER §3, §4 "Finger and mouse") at 390×844 (touch) and 1280×800 (mouse): the box above a word follows the text
 *     when it is scrolled and zoomed (Ctrl+wheel) and leaves the view with its word (never clamped); a labelled dialog, Escape closes;
 *     every button in it ≥ 44 × 44 px with ≥ 8 px between them; a click whose press did not begin on the box is swallowed (the finger
 *     that opened it never presses a button), a real tap on the box acts exactly once (no second click from imitated mouse events);
 *     after a touch no hover (`data-bn-touch`), a real mouse clears it; a drag that starts on the box scrolls the text below;
 *     a finger scrolling the text chooses no word
 *   - F2 nothing beside the object at 390×844, 844×390, 1280×800, 360×740, 768×1024 (nothing open / the box / the tasks) — kept.
 *     F4 SCREEN: was "on its side the task line and the toolbox share one row, the task one line", now: on its side (layout land) the
 *     message line is one line of text and the object keeps ≥ 90 %
 *   - F4b SCREEN: was "the task line: Help is its icon alone on a narrow line, the task cut at a word", there is no task line and no
 *     current task; replaced by THE MESSAGE LINE — pl, de, en at 360, pl at 390, on its side and wide: the state as icon AND word (in the
 *     state Hand below 26rem the word is only for screen readers), the calm sentence as a live region (role=status), its one action
 *     ("Help" from the host) inside the line, a 44 px target (on its side the line is 36 px high by the design, so the object keeps
 *     nine tenths), the text gets its room (≥ 100 px at 360/390) and is never clipped sideways. `wordCut` (still exported) in node.
 *   - T11 SCREEN: was "the category words fit at 360 px", now: the box's category HEADINGS (h3) and every tile word fit at 360 px in
 *     en, de, pl for the text, scene, program and the foreign kit; tiles ≥ 72 px high; every target ≥ 44 px (the small pane chips by
 *     their hit area), in the states hand, box and tasks; the search field only with more than `searchFrom` tools; the zoom chip steps
 *     through the three levels
 *   - T6 SCREEN: was "the tool visible in two places (the hand chip, the lit category)", now: the held tool FILLS the tool circle (its
 *     icon or the group's swatch), the message line names it with the state "Tool" and offers "Put away"; the cursor changes
 *   - T2 SCREEN: was "a low tray stays, a high one closes when something is taken", now: one tap on a tile takes the tool and closes the
 *     box — for every usable tile of the foreign kit, two taps from the hand (circle + tile), and in the scene kit
 *   - T10 one undo reverts a whole tool run of several steps — kept; SCREEN: redo was a button, now the message line's action "Redo"
 *     after an undo in the state Hand (and Ctrl+Z / Ctrl+Y)
 *   - T1/F9 SCREEN: was "the categories and the tray's entries stand at the same x", now: the tiles of the box keep the kit's order and
 *     stand at the same place before and after use
 *   - T5 Esc SCREEN: was "outwards one level (tray, hand, selection)", now: Esc leaves ONE state at a time back to Hand — a thing chosen
 *     while a tool is held → the tool → the Hand; the box → the Hand; the tasks → the Hand; "Put away" in the message line drops the tool;
 *     opening the tasks puts the tool away; a task done drops it (`dropWhenDone`); all five states named in the message line with the
 *     way out in the same place (Close / Put away / Back to the bench)
 *   - keys SCREEN: was "1–5 open categories, / the first category's search", now: keys 1–9 take the first nine tools directly (one that
 *     cannot be used says why), `/` opens the box with its search focused, X takes the previous tool again
 *   - T3 SCREEN: was "a group of tools opens as a third level with ‹", now: a sub-group of the kit is a small heading directly in the box,
 *     its tools under it, no level below
 *   - T9 unusable tools stay visible, pale, and say why; a tool applied where it does not work says why and stays — kept
 *   - NEW (SCREEN §7): with only ONE usable tool the circle takes it with one tap (and puts it away with the next), no box
 *   - F1 a change of task changes nothing on the bench — kept. T12 SCREEN: was "a later category keeps its place, hidden", now: a later
 *     category (`from`) is left out of the box until its task is reached; then the tiles before it stand where they stood among the tiles (a search
 *     field that comes with it, past `searchFrom`, may stand above them)
 *   - S4 SCREEN: was "the task list over the bench, ≤ half its height, list and tree, the present one unfolded, a tap on the object
 *     closes it", now THE TASK PANEL: the circle's ring (one segment per task, done/open/locked, "1/3"), a tap covers the bench, the
 *     circle becomes ×; views List · Tree · Materials; nothing unfolded at first, ONE task unfolded at a time with its goal lines, what
 *     comes before, a locked one says why, the actions that apply (Show on the bench, Check, Help); the tree with a line per
 *     prerequisite, a node unfolds its task; materials open one at a time; the last rows "Leave the laboratory" (and "Full screen" where
 *     the browser can); the circle, "Back to the bench" and Esc close it; "Show on the bench" closes it and pulses the place
 *   - S1 two objects below on an upright phone and beside on a wide screen, the divider (drag, double tap = half), a third replaces the
 *     second — kept. SCREEN: was "the second object has its own header with ×", now: a small × in its corner, its name in the label, no
 *     header row. S2 a link number brings the other object along — kept. S3 SCREEN: was "zoom buttons + and −", now: the zoom chip of
 *     each pane steps through three levels, each object by itself
 *   - F7 the keyboard (a fake `visualViewport`) never covers the field being typed into, and the object stays visible — kept
 *   - T4 SCREEN: was "each category brings back its last tool; recently used in front of a deep tray" (gone: everything is visible),
 *     replaced by: no "recently used" in the box; T7 a tool with a second thing connects two words, the message line asks for the second
 *     — kept; "Link to …" from the box of a chosen thing takes the link tool with this thing as the first
 *   - T7/T8 SCREEN: was "a touched mark's options in the properties behind a chip", now: one tap on the thing opens the box with
 *     everything about it at once (state pick, the line names it), an action closes the box, one undo takes it back; Delete removes the
 *     chosen thing; a tap on another thing changes the box, on empty ground closes it; a value of a part changed three times in a row
 *     with three taps, the box stays open
 *   - the real program object (package PROGRAM): SCREEN: run/pause was in its header, now the Run circle beside Undo; a value place asked
 *     in the one box (one undo, redo from the line), its snapshot kept with the bench and laid on again — kept
 *   - a run that ends by itself shows ▶ again; a number asked from an expression over the touched thing — kept
 *   - groups the author prepared stand in the registry and as tiles in the box from the start; the object's own zoom gesture — kept
 *   - an object's own tools (`tools()`) beside the kits' (a name of the kits stays theirs), the thing just laid is chosen (`lastMade`,
 *     its box opens), SCREEN: its value from the box is now a row of tiles in its own box (was an ask), the tool is the hand on the object
 *     while a place is asked, each object opens at its own zoom level — kept
 *   - G4/G5 one registry of groups over several objects: the same name, colour and letter in the text, on the board and (SCREEN: was the
 *     hand chip) in the filled tool circle; renamed, recoloured and removed from the box of a chosen mark, each one entry of undo
 *   - S6 the bench as a verdict reads it (benchWorld, benchGiven, stateSign) — kept
 *   - world kits (`benchKitsOfWorld`, package KITS): a tool of the world's copy runs, SCREEN: offered as a tile in the box — kept
 *   - R1 the real calculator (package CALC): SCREEN: its button was in the task line, now in the message line; beside a number the bench
 *     asks; its dock covers nothing of the frame and takes at most half; while it is open the asked number is its answer slot and the
 *     box gives way (was: "the ask's row and the toolbox wait"); the object keeps `objectMinCalc` of the WHOLE height at 390×844 and
 *     360×740; its result is set by the runner; closed, the ask comes back in the box
 *   - nothing the learner built is lost (WB-FRAME-27/28, B3–B11): a state handed in later is laid on when nothing was done here; after
 *     a change the younger stays and the other is one step of undo away; its own state coming back is no news; another sign empties
 *     the registry, the tasks done and undo and lays each object's own start; objects that come later get their snapshot, objects not
 *     on the bench keep theirs, a snapshot that cannot be opened stays as stored (its object not changed), one that fails too, never
 *     more than 16; emptying asks when there is work and is one step of undo; version 2 has places of its own (an old reader never
 *     writes over it, what it built later stands as its one object), the progress keeps them whole, a clock behind still ranks by
 *     the stamp it was kept with — kept (redo now from the message line)
 *   - the stored state of a bench (benchStore.tsx): v2 kept per bench, an old `{sign, shot}` read as one object, the old API intact — kept
 *   - the check leaves nothing open behind it: it ends by itself, 0 when everything passed, 1 otherwise; its browser is ended for
 *     certain first, also one that does not answer and whose id is unknown (WB-FRAME-30, part 3b) — kept
 *
 * SHOTS=<dir> writes the pictures (Polish; nothing open at 390×844, 844×390, 1280×800, 360×740, 768×1024; the box and the tasks; the
 * five states; the tiles at 360×740 per kit; the calculator open at 390×844 and 360×740; the question before emptying). No browser:
 * FAIL, unless NO_BROWSER=1 (SKIP). VERBOSE=1 prints every check that passed too (with what it measured).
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
  /* 2026-12-24 (MOTION-ORDER M2): the fading copy of a closed box (inert, 140 ms, ui/above.ts leaveAbove) is not a box: never found */
  const qa = (s) => [...document.querySelectorAll(s)].filter((e) => !e.closest('[inert]'));
  const q = (s) => qa(s)[0] || null;
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
  const click = async (s) => { const e = typeof s === 'string' ? q(s) : s; if (!e) throw new Error('nothing at ' + s); e.click(); await frame(); };
  const key = async (k, o = {}) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })); await frame(); };
  const lang = new URLSearchParams(location.search).get('lang') || 'pl';
  /* a word of the frame in the page's language (locales/<lang>/bench.json) */
  const W = (k) => k.split('.').reduce((a, b) => (a == null ? a : a[b]), window.__recreatioI18n.dicts[lang].bench);
  /* what lies open over the object: the one box, the task panel, what rises */
  const boxes = () => qa('.bn-box, .bn-cover, .bn-rise:not([hidden])').filter(vis).length;
  /* the box rises in (140 ms; MOTION-ORDER M2: the inner .mo-above grows, so the box's subtree): measured where it stands */
  const settle = () => { for (const e of qa('.bn-box, .bn-rise')) for (const a of e.getAnimations({ subtree: true })) a.finish(); };
  /* a box above its thing follows it frame by frame (the picture may glide once when it opens): wait until it stands still */
  const steady = async () => { let was = ''; for (let i = 0; i < 40; i += 1) { const b = q('.bn-box'); const now = b ? b.style.transform + '|' + JSON.stringify(R(b)) : ''; if (now === was) return; was = now; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20))); } };
  const m = () => {
    settle();
    const root = q('.bn'), work = q('.bn-work');
    const r = (s) => (vis(q(s)) ? R(q(s)) : null);
    return { root: R(root), work: R(work), line: r('.bn-line'), box: r('.bn-box'), cover: r('.bn-cover'), ring: r('[data-bn-ring]'), toolc: r('[data-bn-toolc]'), undo: r('[data-bn-undo]'),
      layout: root.dataset.bnLayout, mode: root.dataset.bnMode, panel: root.dataset.bnPanel, boxKind: q('.bn-box') ? q('.bn-box').dataset.bnBox : '' };
  };
  const line = () => { const way = q('.bn-line [data-bn-way]'); const act = q('.bn-line-act');
    return { mode: q('[data-bn-line-mode]') ? q('[data-bn-line-mode]').dataset.bnLineMode : '', word: q('.bn-line-mode-word') ? q('.bn-line-mode-word').textContent : '',
      text: q('.bn-line-text') ? q('.bn-line-text').textContent : '', way: way ? way.textContent.trim() : '', act: act ? act.textContent.trim() : '' }; };
  const word = (i, obj = 'text') => q('[data-demo="' + obj + '"] [data-w="' + i + '"]');
  const openTools = async () => { if (!q('.bn-box[data-bn-box="tools"]')) await click('[data-bn-toolc]'); if (!q('.bn-box[data-bn-box="tools"]')) throw new Error('the box of tools did not open'); settle(); };
  /* two taps: the tool circle, then the tile */
  const take = async (sel) => { await openTools(); const e = q('.bn-box [data-bn-entry' + sel + ']'); if (!e) throw new Error('no tile ' + sel); await click(e); };
  const groupTile = (name) => qa('.bn-box [data-bn-entry="each:groups"]').find((e) => e.textContent.includes(name));
  const takeGroup = async (name) => { await openTools(); const e = groupTile(name); if (!e) throw new Error('no tile of the group ' + name); await click(e); };
  /* redo: the message line's action after an undo */
  const redo = async () => { const a = qa('.bn-line-act').find((e) => !e.hasAttribute('data-bn-way')); if (!a || a.textContent.trim() !== W('redo')) throw new Error('no Redo in the message line'); await click(a); };
  const toHand = async () => { for (let i = 0; i < 5 && q('.bn').dataset.bnMode !== 'hand'; i += 1) await key('Escape'); };
  window.__h = { R, vis, q, qa, frame, steady, click, key, W, boxes, m, line, word, openTools, take, groupTile, takeGroup, redo, toHand };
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
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 20000; const go = () => (document.querySelector(".bn") && window.__bench ? r() : Date.now() > end ? no(new Error("the bench did not appear")) : setTimeout(go, 30)); go(); })');
    await page.evaluate('__h.frame()');
  };
  const ev = (src) => page.evaluate(`(async () => { const h = __h; const B = () => window.__bench; ${src} })()`);
  const shot = async (name) => { if (SHOTS !== null) writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot()); };

  const pct = (x) => `${(x * 100).toFixed(1)} %`;

  /* ---- F3 (SCREEN §3): the object ≥ 90 % with nothing open, the message line the only row, nothing but the circles on it ---- */
  for (const size of [[390, 844], [844, 390], [1280, 800], [360, 740]]) {
    await open({ lang: 'pl', kit: 'text' }, size);
    const tag = size.join('×');
    const r = await ev(`await h.frame(); const x = h.m();
      const rows = [...h.q('.bn').children].filter((c) => h.vis(c) && getComputedStyle(c).position !== 'absolute').map((c) => c.className.split(' ')[0]);
      const on = [...h.q('.bn-work').children].filter((c) => h.vis(c) && !c.classList.contains('bn-lift'))
        .map((c) => (c.dataset.bnRing !== undefined ? 'ring' : c.dataset.bnToolc !== undefined ? 'toolc' : c.dataset.bnLowLeft !== undefined ? 'low' : c.className));
      return { share: x.work.h / x.root.h, rows, on, mode: x.mode, panel: x.panel, ring: x.ring, toolc: x.toolc, root: x.root, work: x.work, undo: x.undo, boxes: h.boxes(), layout: x.layout };`);
    const land = r.layout === 'land';
    ok(r.share >= 0.9 - 1e-9, `F3 ${tag}: the object takes ${pct(r.share)} of the height with nothing open (≥ 90 %)`);
    ok(r.rows.join() === 'bn-work,bn-line', `F3 ${tag}: the message line is the only row below the object (${r.rows.join(', ')})`);
    ok(r.boxes === 0 && r.on.every((x) => x === 'ring' || x === 'toolc' || x === 'low'), `F3 ${tag}: nothing but the circles lies on the object (${r.on.join(', ')})`);
    ok(r.mode === 'hand' && r.panel === '', `SCREEN §4 ${tag}: it starts in the state Hand (${r.mode})`);
    ok(r.ring !== null && r.ring.x - r.work.x <= 12 && r.ring.y - r.work.y <= 12 && Math.abs(r.ring.w - (land ? 48 : 56)) < 1 && Math.abs(r.ring.h - r.ring.w) < 1,
      `SCREEN §3 ${tag}: the task circle at the top left, ${r.ring && Math.round(r.ring.w)} px`);
    ok(r.toolc !== null && r.work.r - r.toolc.r <= 12 && r.work.b - r.toolc.b <= 12 && Math.abs(r.toolc.w - (land ? 56 : 64)) < 1,
      `SCREEN §7 ${tag}: the tool circle at the bottom right, ${r.toolc && Math.round(r.toolc.w)} px`);
    ok(r.undo === null, `SCREEN §3 ${tag}: no Undo while there is nothing to undo`);
    await shot(`pl-${size.join('x')}-plain`);
  }

  /* ---- F3/T2/F8: every kind of the one box lies over the object (it keeps its size), ≤ boxMax, one at a time; the tasks cover it ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', kit: 'text' }, size);
    const tag = size.join('×');
    const p = await ev(`
      const out = {}; const base = h.m();
      const look = () => { const x = h.m(); const b = h.q('.bn-box'); const w1 = h.R(h.word(1));
        /* a box above its thing: where its anchor is (data-above-*, in the work), and the thing it belongs to (the first word touched) */
        const ab = b && b.classList.contains('wk-above') && b.dataset.aboveOn === '1' ? { x: x.work.x + Number(b.dataset.aboveX), y: x.work.y + Number(b.dataset.aboveY) } : null;
        return { kind: x.boxKind, mode: x.mode, n: h.boxes(), share: x.box ? x.box.h / x.root.h : 0,
        same: Math.abs(x.work.h - base.work.h) < 0.5 && Math.abs(x.work.y - base.work.y) < 0.5, inside: x.box !== null && x.box.b <= x.work.b + 0.5 && x.box.y >= x.work.y - 0.5,
        above: ab !== null && x.box !== null && Math.abs(ab.y - w1.y) <= 1.5 && ab.x >= w1.x - 1 && Math.abs(x.box.b + 16 - ab.y) <= 1.5 && Math.abs(x.box.x + (parseFloat(b.style.getPropertyValue('--wk-above-tip')) || x.box.w / 2) - ab.x) <= 1.5,
        circles: x.toolc !== null && base.toolc !== null && Math.abs(x.toolc.y - base.toolc.y) < 0.5 && Math.abs(x.toolc.x - base.toolc.x) < 0.5 }; };
      await h.click('[data-bn-toolc]'); out.tools = look();
      await h.click('[data-bn-name="text"]'); out.shelf = look();
      await h.key('Escape'); out.afterShelf = h.m().mode;
      B().changeGroups((g) => g.add('bench-base#group', 'A')); await h.frame();
      await h.takeGroup('A'); await h.click(h.word(1)); await h.click(h.word(2));
      out.members = window.__objects[0].members().length;
      await h.key('Escape');
      await h.click(h.word(1)); await h.steady(); out.props = look();
      const ge = h.q('.bn-box [data-bn-group-edit]'); if (ge) await h.click(ge); await h.steady(); out.group = look();
      await h.toHand();
      await h.openTools(); const nw = h.q('.bn-box [data-bn-entry^="new:"]'); if (nw) await h.click(nw); out.newGroup = look();
      await h.toHand();
      await h.take('$="#same"'); await h.click(h.word(5)); out.ask = look();
      await h.toHand();
      await h.click('[data-bn-ring]');
      const x = h.m();
      out.tasks = { mode: x.mode, n: h.boxes(), cover: x.cover !== null && Math.abs(x.cover.h - x.work.h) < 1 && Math.abs(x.cover.w - x.work.w) < 1 && Math.abs(x.cover.y - x.work.y) < 1,
        toolc: x.toolc !== null, undo: x.undo !== null, back: h.vis(h.q('.bn-line-back[data-bn-way]')), text: !!h.q('.bn-line-text') };
      await h.key('Escape');
      out.max = B().kits.defaults.boxMax ?? 0.45; out.end = h.m().mode;
      return out;`);
    const want = { tools: ['tools', 'box'], shelf: ['shelf', 'box'], props: ['props', 'pick'], group: ['group', 'pick'], newGroup: ['newGroup', 'box'], ask: ['ask', 'tool'] };
    ok(p.members >= 2, `T7 ${tag}: a group's tile marks words (${p.members})`);
    for (const [k, [kind, mode]] of Object.entries(want)) {
      const s = p[k];
      ok(s.kind === kind && s.mode === mode && s.n === 1, `F8 ${tag}: the box "${kind}" opens alone, in the state ${mode} (${s.kind}, ${s.mode}, ${s.n} open)`);
      if (kind === 'props' || kind === 'group') ok(s.same && s.above && s.circles, `F3 ${tag}: the box "${kind}" hangs above the chosen thing (MAP-USE-ORDER §3); the object keeps its size, the circles stay`);
      else ok(s.same && s.inside, `F3 ${tag}: the box "${kind}" lies over the object, which keeps its size`);
      ok(s.share <= p.max + 0.005, `T2 ${tag}: the box "${kind}" takes ${pct(s.share)} of the height (≤ ${pct(p.max)})`);
    }
    ok(p.afterShelf === 'hand', `T5 ${tag}: Esc closes the shelf back to the Hand (${p.afterShelf})`);
    ok(p.tasks.mode === 'tasks' && p.tasks.n === 1 && p.tasks.cover && !p.tasks.toolc && !p.tasks.undo && p.tasks.back && !p.tasks.text,
      `S4 ${tag}: the task panel covers the whole bench, without tool circle, Undo or message, "Back to the bench" in the line (${JSON.stringify(p.tasks)})`);
    ok(p.end === 'hand', `T5 ${tag}: Esc closes the tasks back to the Hand`);
  }

  /* ---- F2 + F4: nothing beside the object, at every size; the phone on its side ---- */
  for (const size of [[390, 844], [844, 390], [1280, 800], [360, 740], [768, 1024]]) {
    for (const panel of ['none', 'box', 'tasks']) {
      await open({ lang: 'pl', kit: 'text' }, size);
      if (panel === 'box') await ev(`await h.click('[data-bn-toolc]');`);
      if (panel === 'tasks') await ev(`await h.click('[data-bn-ring]');`);
      const r = await ev(`const x = h.m(); const bad = [];
        if (x.work.w < x.root.w - 2) bad.push('work ' + Math.round(x.work.w) + ' of ' + Math.round(x.root.w));
        if (x.line && x.line.y < x.work.b - 1) bad.push('line beside the object');
        if (x.box && (x.box.b > x.work.b + 1 || x.box.x < x.root.x - 1 || x.box.r > x.root.r + 1)) bad.push('box outside the object');
        if (x.cover && (Math.abs(x.cover.w - x.work.w) > 1 || Math.abs(x.cover.h - x.work.h) > 1)) bad.push('the panel does not cover the bench');
        const t = h.q('.bn-line-text');
        const lineRows = t ? Math.round(t.getBoundingClientRect().height / (parseFloat(getComputedStyle(t).lineHeight) || 20)) : 0;
        return { bad, layout: x.layout, lineRows, share: x.work.h / x.root.h };`);
      ok(r.bad.length === 0, `F2 ${size.join('×')} (${panel}): nothing beside the object ${r.bad.join('; ')}`);
      if (size[0] === 844 && panel === 'none') {
        ok(r.layout === 'land' && r.share >= 0.9, `F4 844×390: on its side (${r.layout}) the object keeps ${pct(r.share)}`);
        ok(r.lineRows <= 1, `F4 844×390: the message line is one line of text (${r.lineRows})`);
      }
      if (panel !== 'none') await shot(`pl-${size.join('x')}-${panel}`);
      else if (size[0] === 768) await shot('pl-768x1024-plain');
    }
  }

  /* ---- F4b → the message line: the state as icon and word, a live sentence, its one action inside, room for the text ---- */
  for (const [lang, size] of [['pl', [360, 740]], ['pl', [390, 844]], ['de', [360, 740]], ['en', [360, 740]], ['pl', [844, 390]], ['pl', [1280, 800]]]) {
    await open({ lang, kit: 'text' }, size);
    const r = await ev(`await h.frame();
      const line = h.q('.bn-line'); const text = h.q('.bn-line-text'); const chip = h.q('[data-bn-line-mode]'); const word = h.q('.bn-line-mode-word'); const act = h.q('.bn-line-act');
      const lr = line.getBoundingClientRect(); const tr = text.getBoundingClientRect(); const wr = word.getBoundingClientRect(); const ar = act ? act.getBoundingClientRect() : null;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      return { role: text.getAttribute('role'), live: !!h.q('.bn-live[aria-live]'), mode: chip.dataset.bnLineMode, icon: !!chip.querySelector('svg'), word: word.textContent, wordSeen: wr.width > 1,
        narrow: h.q('.bn').getBoundingClientRect().width < 26 * rem, act: act ? act.textContent.trim() : '', actIn: ar !== null && ar.left >= lr.left - 0.5 && ar.right <= lr.right + 0.5 && ar.top >= lr.top - 0.5 && ar.bottom <= lr.bottom + 0.5,
        actSize: ar === null ? [0, 0] : [Math.round(ar.width), Math.round(ar.height)], room: Math.round(tr.width), fits: text.scrollWidth <= text.clientWidth + 1,
        rows: Math.round(tr.height / (parseFloat(getComputedStyle(text).lineHeight) || 20)), calm: text.textContent, want: h.W('line.hand'), wantWord: h.W('mode.hand'), layout: h.q('.bn').dataset.bnLayout };`);
    const tag = `${lang} ${size.join('×')}`;
    ok(r.mode === 'hand' && r.icon && r.word === r.wantWord, `F4b ${tag}: the line names the state with icon and word ("${r.word}")`);
    ok(r.narrow ? !r.wordSeen : r.wordSeen, `F4b ${tag}: the state's word ${r.narrow ? 'is only for screen readers on a narrow line' : 'stands where there is room'}`);
    ok(r.role === 'status' && r.live && r.calm === r.want && r.fits, `F4b ${tag}: the calm sentence of the Hand, a live region, not clipped sideways ("${r.calm}")`);
    ok(r.act === 'Help' && r.actIn && r.actSize[1] >= (r.layout === 'land' ? 35.5 : 43.5) && r.actSize[0] >= 43.5, `F4b ${tag}: its one action ("${r.act}", ${r.actSize.join('×')}) inside the line`);
    if (size[0] <= 390) ok(r.room >= 100, `F4b ${tag}: the sentence gets ${r.room} px`);
    ok(r.rows <= (r.layout === 'land' ? 1 : 2), `F4b ${tag}: the sentence takes ${r.rows} line(s)`);
  }

  /* ---- T11: the headings and tiles of the box fit at 360 px; tiles ≥ 72 px; every target ≥ 44 px; search above searchFrom; zoom ---- */
  for (const lang of ['en', 'de', 'pl']) {
    for (const kit of ['text', 'scene', 'program', 'foreign']) {
      await open({ lang, kit }, [360, 740]);
      const r = await ev(`const cut = []; const small = [];
        const check = (where) => { for (const b of h.qa('.bn button, .bn [role=separator], .bn input')) { if (!h.vis(b) || b.closest('[data-bn-area]')) continue;
          const r = b.getBoundingClientRect(); let w = r.width, hh = r.height;
          if (b.classList.contains('bn-chip-s') || b.classList.contains('bn-measures')) { const a = getComputedStyle(b, '::after');
            w += -(parseFloat(a.left) || 0) - (parseFloat(a.right) || 0); hh += -(parseFloat(a.top) || 0) - (parseFloat(a.bottom) || 0); }
          if (w < 43.5 || hh < 43.5) small.push(where + ' ' + (b.className.split(' ')[0] || b.tagName) + ' ' + Math.round(w) + '×' + Math.round(hh)); } };
        check('hand');
        await h.openTools();
        const box = h.R(h.q('.bn-box'));
        const heads = h.qa('.bn-box h3.bn-tiles-heading');
        for (const e of heads) { const r = h.R(e); if (e.scrollWidth > e.clientWidth + 1) cut.push('heading ' + e.textContent); if (r.x < box.x - 0.5 || r.r > box.r + 0.5) cut.push(e.textContent + ' (outside)'); }
        const tiles = h.qa('.bn-box .bn-tile');
        for (const e of tiles) { const r = h.R(e); const w = e.querySelector('.bn-tile-word');
          if (r.x < box.x - 0.5 || r.r > box.r + 0.5) cut.push(e.textContent + ' (outside)');
          if (w && (w.scrollWidth > w.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) cut.push(w.textContent);
          if (r.h < 71.5) small.push('tile ' + e.textContent.trim() + ' ' + Math.round(r.h) + ' high'); }
        check('box');
        const n = { heads: heads.length, tiles: tiles.length, search: !!h.q('.bn-box [data-bn-search]'), from: B().kits.defaults.searchFrom, count: Number(h.q('[data-bn-tools]').dataset.bnTools) };
        await h.key('Escape');
        await h.click('[data-bn-ring]'); check('tasks'); await h.key('Escape');
        const cycle = h.q('[data-bn-object] [data-bn-zoom]');
        if (cycle) { const z0 = B().viewOf(B().shown[0]).zoom; const seen = []; for (let i = 0; i < 3; i += 1) { await h.click('[data-bn-object] [data-bn-zoom]'); seen.push(B().viewOf(B().shown[0]).zoom); }
          const want = [1, 2, 3].map((k) => (z0 + k) % 3).join(); if (seen.join() !== want) cut.push('zoom steps ' + seen.join() + ' from ' + z0); } else cut.push('no zoom chip');
        return { cut, small: [...new Set(small)], ...n };`);
      ok(r.heads >= 1 && r.tiles >= 2 && r.cut.length === 0, `T11 360 ${lang} ${kit}: ${r.heads} headings and ${r.tiles} tiles fit ${r.cut.join(', ')}`);
      ok(r.small.length === 0, `T11 360 ${lang} ${kit}: every target ≥ 44 px, every tile ≥ 72 px high ${r.small.join('; ')}`);
      ok(r.search === r.count > r.from, `SCREEN §7 360 ${lang} ${kit}: a search field only with more than ${r.from} tools (${r.count} tools, search ${r.search})`);
      if (lang === 'pl') {
        await ev(`await h.openTools();`);
        await shot(`pl-360x740-${kit}-tools`);
      }
    }
  }

  /* ---- T6, T10, T1/F9: the tool fills the circle; one undo for a whole run, redo from the line; the tiles never move ---- */
  await open({ lang: 'en', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      B().changeGroups((g) => g.add('bench-base#group', 'River')); await h.frame();
      const at = () => { h.m(); const box = h.R(h.q('.bn-box')); const body = h.q('.bn-box').scrollTop;
        return h.qa('.bn-box [data-bn-entry]').map((e) => { const r = h.R(e); return e.dataset.bnEntry + (e.dataset.bnBound ? '=' + e.dataset.bnBound : '') + '@' + Math.round(r.x - box.x) + ',' + Math.round(r.y - box.y + body); }); };
      await h.openTools();
      const tilesBefore = at();
      const same = h.q('.bn-box [data-bn-entry$="#same"]');
      await h.click(same);
      const c = h.q('[data-bn-toolc]');
      const held = { tool: B().hand.held && B().hand.held.tool, closed: !h.q('.bn-box'), mode: h.m().mode, filled: c.classList.contains('is-held') && !!c.querySelector('svg'), circle: c.dataset.bnToolc,
        line: h.line(), label: B().held ? B().held.label : '', cursor: getComputedStyle(h.q('[data-bn-area="text"]')).cursor };
      /* "the" stands several times: one run marks all of them */
      await h.click(h.word(0));
      const asked = h.m().boxKind === 'ask';
      const choice = h.q('[data-bn-choice]'); if (choice) await h.click(choice);
      const marked = window.__objects[0].members().length;
      await h.key('Escape');
      await h.click('[data-bn-undo]');
      const afterUndo = window.__objects[0].members().length;
      const undoLine = h.line();
      await h.redo();
      const afterRedo = window.__objects[0].members().length;
      await h.key('z', { ctrlKey: true }); const ctrlZ = window.__objects[0].members().length;
      await h.key('y', { ctrlKey: true }); const ctrlY = window.__objects[0].members().length;
      await h.openTools();
      const tilesAfter = at();
      await h.key('Escape');
      return { held, asked, marked, afterUndo, afterRedo, undoLine, ctrlZ, ctrlY, same: JSON.stringify(tilesBefore) === JSON.stringify(tilesAfter), tilesBefore, tilesAfter };`);
    ok(String(r.held.tool).endsWith('#same') && r.held.closed && r.held.mode === 'tool', `T2 one tap on a tile takes the tool and closes the box (${r.held.tool}, ${r.held.mode})`);
    ok(r.held.filled && String(r.held.circle).endsWith('#same'), 'T6 the held tool fills the tool circle with its icon');
    ok(r.held.line.mode === 'tool' && r.held.line.text.includes(r.held.label) && r.held.line.way === 'Put away', `T6 the message line names the tool and offers "Put away" (${JSON.stringify(r.held.line)})`);
    ok(r.held.cursor === 'crosshair', `T6 the cursor changes over the object (${r.held.cursor})`);
    ok(r.asked && r.marked >= 3, `T10 one run of "all the same words" marks ${r.marked} words after asking the group in the box`);
    ok(r.afterUndo === 0 && r.afterRedo === r.marked, `T10 one undo takes the whole run back (${r.afterUndo}), the line's Redo brings it again (${r.afterRedo})`);
    ok(r.undoLine.act === 'Redo', `T10 after an undo the message line offers "Redo" (${JSON.stringify(r.undoLine)})`);
    ok(r.ctrlZ === 0 && r.ctrlY === r.marked, `T10 Ctrl+Z and Ctrl+Y (${r.ctrlZ}, ${r.ctrlY})`);
    ok(r.same && r.tilesBefore.length > 3, `T1 F9 the tiles keep the kit's order and their place before and after use (${r.tilesBefore.length} tiles)`);
  }

  /* ---- T5: the five states, each with its way out in the same place; Esc one state at a time back to the Hand ---- */
  await open({ lang: 'en', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`
      const state = () => ({ mode: h.m().mode, held: !!B().hand.held, sel: B().selection.length, line: h.line() });
      const out = {};
      B().changeGroups((g) => g.add('bench-base#group', 'River')); await h.frame();
      out.hand = state();
      await h.click('[data-bn-toolc]'); out.box = state();
      await h.key('Escape'); out.boxOut = state();
      await h.takeGroup('River'); out.tool = state();
      B().onSelect({ object: 'text', at: { t: 'text', a: 7, b: 7 } }); await h.frame(); out.pick = state();
      await h.key('Escape'); out.pickOut = state();
      await h.key('Escape'); out.toolOut = state();
      out.nothing = await (async () => { const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); window.dispatchEvent(ev); await h.frame(); return ev.defaultPrevented; })();
      await h.takeGroup('River'); await h.click('.bn-line [data-bn-way]'); out.putAway = state();
      await h.takeGroup('River'); await h.click('[data-bn-ring]'); out.tasks = state();
      out.tasksBack = h.q('.bn-line-back[data-bn-way]') ? h.q('.bn-line-back[data-bn-way]').textContent.trim() : '';
      await h.click('.bn-line-back[data-bn-way]'); out.tasksOut = state();
      await h.takeGroup('River'); B().setDone(['t2']); await h.frame(); out.done = state();
      return out;`);
    const s = (x) => `${x.mode}${x.held ? '+H' : ''}${x.sel > 0 ? '+S' : ''}`;
    ok(r.hand.mode === 'hand' && r.hand.line.way === '' && r.hand.line.word === 'Hand', `T5 Hand: no way out needed ("${r.hand.line.word}")`);
    ok(r.box.mode === 'box' && r.box.line.word === 'Tools' && r.box.line.way === 'Close', `T5 the box: "${r.box.line.word}", the way out "${r.box.line.way}"`);
    ok(r.tool.mode === 'tool' && r.tool.line.word === 'Tool' && r.tool.line.way === 'Put away', `T5 a tool: "${r.tool.line.word}", the way out "${r.tool.line.way}"`);
    ok(r.pick.mode === 'pick' && r.pick.held && r.pick.line.word === 'Chosen' && r.pick.line.way === 'Close', `T5 a thing chosen while a tool is held keeps the tool: "${r.pick.line.word}", "${r.pick.line.way}"`);
    ok(r.tasks.mode === 'tasks' && !r.tasks.held && r.tasksBack === 'Back to the bench', `T5 the tasks put the tool away; their way out "${r.tasksBack}"`);
    ok(r.boxOut.mode === 'hand' && s(r.pickOut) === 'tool+H' && s(r.toolOut) === 'hand' && r.nothing === false,
      `T5 Esc leaves one state at a time: box → ${s(r.boxOut)}; pick → ${s(r.pickOut)} → ${s(r.toolOut)}; in the Hand Esc does nothing`);
    ok(s(r.putAway) === 'hand' && s(r.tasksOut) === 'hand', `T5 "Put away" drops the tool (${s(r.putAway)}); back from the tasks is the Hand (${s(r.tasksOut)})`);
    ok(s(r.done) === 'hand', `T5 a task done puts the tool away (dropWhenDone: ${s(r.done)})`);
  }
  if (SHOTS !== null) {
    /* the five states, as pictures */
    await open({ lang: 'pl', kit: 'text' }, [390, 844]);
    await ev(`B().changeGroups((g) => g.add('bench-base#group', 'Rzeka')); await h.frame();`);
    await shot('state-1-hand');
    await ev(`await h.click('[data-bn-toolc]');`); await shot('state-2-box');
    await ev(`await h.key('Escape'); await h.takeGroup('Rzeka'); await h.click(h.word(3));`); await shot('state-3-tool');
    await ev(`await h.key('Escape'); await h.click(h.word(3));`); await shot('state-4-pick');
    await ev(`await h.key('Escape'); await h.click('[data-bn-ring]');`); await shot('state-5-tasks');
  }

  /* ---- keys 1–9, /, X; T3 a sub-group as a heading; T9 why ---- */
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`const tool = () => B().hand.held && B().hand.held.tool;
      const order = h.qa('[data-bn-entry]').length;
      await h.key('1'); const one = tool(); const oneBox = !h.q('.bn-box');
      await h.key('2'); const two = tool(); const twoSaid = B().message && B().message.text;
      await h.key('3'); const three = tool();
      await h.key('5'); const five = tool();
      await h.key('x'); const swapped = tool();
      await h.toHand();
      await h.key('/'); await h.frame(); const searchFocus = !!document.activeElement && document.activeElement.matches('.bn-box [data-bn-search]');
      const slash = h.m().boxKind;
      document.activeElement && document.activeElement.blur();
      const seq = h.qa('.bn-box h3.bn-tiles-heading, .bn-box [data-bn-entry]').map((e) => (e.tagName === 'H3' ? '#' + e.textContent : e.dataset.bnEntry.replace(/^.*#/, '')));
      const back = !!h.q('[data-bn-tray-back]');
      const off = h.q('.bn-box [data-bn-entry$="#count"]');
      const why = off.dataset.bnWhy; const disabled = off.getAttribute('aria-disabled') === 'true' && off.classList.contains('is-off');
      await h.click(off);
      const said = B().message && B().message.text; const stays = h.vis(h.q('.bn-box [data-bn-entry$="#count"]'));
      await h.toHand();
      await h.take('$="#cut"'); const cutHeld = !!B().hand.held;
      await h.click(h.word(4));
      return { order, one, oneBox, two, twoSaid, three, five, swapped, searchFocus, slash, seq, back, why, disabled, said, stays, cutHeld, applyWhy: B().message && B().message.text, heldAfter: !!B().hand.held };`);
    ok(String(r.one).endsWith('#look') && r.oneBox && String(r.three).endsWith('#cut') && String(r.five).endsWith('#sew'), `keys 1, 3, 5 take the first, third, fifth tool directly (${r.one}, ${r.three}, ${r.five})`);
    ok(String(r.two).endsWith('#look') && r.twoSaid === r.why, `keys: 2 is a tool that cannot be used now — it says why and the hand keeps its tool ("${r.twoSaid}")`);
    ok(String(r.swapped).endsWith('#cut'), `T5 X takes the previous tool again (${r.five} → ${r.swapped})`);
    ok(r.slash === 'tools' && r.searchFocus === true, `T12 "/" opens the box with its search (${r.slash}, focus ${r.searchFocus})`);
    ok(r.seq.join() === '#Look,look,count,#Cut,cut,tag2,#Sew,sew,#More seams,stitch' && !r.back, `T3 a sub-group is a small heading in the box, its tools directly under it, no level below (${r.seq.join(' ')})`);
    ok(r.disabled && r.stays && r.why && r.said === r.why, `T9 an unusable tool stays visible, pale, and says why ("${r.why}")`);
    ok(r.cutHeld && r.applyWhy && r.applyWhy !== r.why && r.heldAfter, `T9 a tool applied where it does not work says why and stays in the hand ("${r.applyWhy}")`);
  }

  /* ---- T2 / two taps: every usable tile of the foreign kit is taken with the circle + the tile, and the box closes; no "recently used" ---- */
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`const bad = []; let n = 0;
      await h.openTools(); const keys = h.qa('.bn-box [data-bn-entry]').filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.dataset.bnEntry);
      const recent = !!h.q('[data-bn-recent]');
      await h.key('Escape');
      for (const k of keys) { await h.toHand(); await h.click('[data-bn-toolc]'); await h.click(h.q('.bn-box [data-bn-entry="' + k + '"]')); n += 1;
        if (!B().hand.held || B().hand.held.tool !== k || h.q('.bn-box')) bad.push(k); }
      return { bad, n, recent };`);
    ok(r.n >= 4 && r.bad.length === 0, `T2 every one of ${r.n} tools is two taps from the Hand, and the box closes ${r.bad.join(', ')}`);
    ok(!r.recent, 'T4 no "recently used" in the box: everything is visible');
  }
  await open({ lang: 'en', kit: 'scene' }, [390, 844]);
  {
    const r = await ev(`await h.openTools();
      const e = h.qa('.bn-box [data-bn-entry]').find((x) => x.getAttribute('aria-disabled') !== 'true');
      await h.click(e);
      return { held: !!B().hand.held, closed: !h.q('.bn-box'), mode: h.m().mode };`);
    ok(r.held && r.closed && r.mode === 'tool', `T2 the scene kit: a tile taken closes the box (${r.mode})`);
  }

  /* ---- SCREEN §7: one usable tool — the circle takes it with one tap, and puts it away with the next ---- */
  await open({ lang: 'en', kit: 'one' }, [390, 844]);
  {
    const r = await ev(`await h.click('[data-bn-toolc]');
      const first = { tool: B().hand.held && B().hand.held.tool, box: !!h.q('.bn-box'), mode: h.m().mode, filled: h.q('[data-bn-toolc]').classList.contains('is-held') };
      await h.click('[data-bn-toolc]');
      return { first, after: { held: B().hand.held, box: !!h.q('.bn-box'), mode: h.m().mode } };`);
    ok(String(r.first.tool).endsWith('dot') && !r.first.box && r.first.mode === 'tool' && r.first.filled, `SCREEN §7 one usable tool: one tap on the circle takes it, no box (${r.first.tool})`);
    ok(r.after.held === null && !r.after.box && r.after.mode === 'hand', 'SCREEN §7 one usable tool: the next tap puts it away');
  }

  /* ---- F1: a change of task changes nothing on the bench; T12 a later category appears in its place ---- */
  await open({ lang: 'en', kit: 'from' }, [390, 844]);
  {
    const r = await ev(`
      B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame();
      await h.takeGroup('One'); await h.click(h.word(3)); B().zoom('text', 1); await h.frame();
      const tiles = () => { B().openPanel({ kind: 'box' }); return h.frame().then(() => { h.m(); const box = h.R(h.q('.bn-box .bn-tiles'));
        const list = h.qa('.bn-box h3.bn-tiles-heading, .bn-box [data-bn-entry]').map((e) => { const r = h.R(e); return (e.tagName === 'H3' ? '#' + e.textContent : e.dataset.bnEntry + (e.dataset.bnBound || '')) + '@' + Math.round(r.x - box.x) + ',' + Math.round(r.y - box.y); });
        B().openPanel(null); return h.frame().then(() => list); }); };
      const look = () => JSON.stringify({ snap: window.__objects[0].snapshot(), groups: B().groups, hand: B().hand.held, zoom: B().viewOf('text').zoom, shown: B().shown });
      const noteWord = B().kits.toolbox.categories.find((c) => c.id === 'note').label;
      const tBefore = await tiles(); const before = look();
      window.__setTask('t3', ['t1', 't2']); await h.frame(); await h.frame();
      const after = look(); const tAfter = await tiles();
      const at = tAfter.findIndex((x) => x.startsWith('#' + noteWord + '@'));
      return { same: before === after, noteBefore: tBefore.some((x) => x.startsWith('#' + noteWord + '@')), noteAfter: at >= 0,
        prefix: at >= 0 && JSON.stringify(tAfter.slice(0, at)) === JSON.stringify(tBefore.slice(0, at)), order: JSON.stringify(tBefore.map((x) => x.split('@')[0])) === JSON.stringify(tAfter.map((x) => x.split('@')[0]).filter((x) => tBefore.some((y) => y.split('@')[0] === x))), noteWord, at };`);
    ok(r.same, 'F1 a change of task leaves marks, groups, hand, zoom and objects as they were');
    ok(!r.noteBefore && r.noteAfter, `T12 a later category ("${r.noteWord}") is left out of the box until its task is reached, then it appears`);
    ok(r.prefix && r.order, `T12 F9 when it appears, the tiles before it stand where they stood and none changes its order (at ${r.at})`);
  }

  /* ---- S4 → the task panel: ring, list, one unfolded, tree, materials, last rows, ways out, Show on the bench ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', kit: 'text' }, size);
    const tag = size.join('×');
    const r = await ev(`const out = {};
      const ring = h.q('[data-bn-ring]');
      out.ring = { n: ring.dataset.bnRing, segs: h.qa('[data-bn-ring-task]').map((e) => e.dataset.bnRingTask + ':' + [...e.classList].filter((c) => c.startsWith('is-')).join('.')), label: ring.getAttribute('aria-label') };
      await h.click('[data-bn-ring]');
      out.open = { mode: h.m().mode, x: !h.q('[data-bn-ring] .bn-ring-svg') && !!h.q('[data-bn-ring] svg') && h.q('[data-bn-ring]').getAttribute('aria-expanded') === 'true', tabs: h.qa('[data-bn-task-view]').map((e) => e.dataset.bnTaskView).join(),
        rows: h.qa('[data-bn-task]').length, unfolded: h.qa('[data-bn-task-open]').length, brief: !!h.q('[data-bn-brief]') };
      const row = (id) => h.q('[data-bn-task="' + id + '"] .bn-task-row');
      await h.click(row('t3'));
      out.t3 = { open: h.qa('[data-bn-task-open]').map((e) => e.dataset.bnTaskOpen).join(), why: h.q('[data-bn-task-open="t3"] .bn-task-why') ? h.q('[data-bn-task-open="t3"] .bn-task-why').textContent : '' };
      await h.click(row('t2'));
      const t2 = h.q('[data-bn-task-open="t2"]');
      out.t2 = { open: h.qa('[data-bn-task-open]').map((e) => e.dataset.bnTaskOpen).join(), goals: t2 ? t2.querySelectorAll('[data-bn-goal]').length : 0, before: t2 ? t2.textContent.includes(window.__model.tasks[0].title) : false,
        acts: ['show', 'check', 'help', 'answer', 'empty'].filter((a) => h.q('[data-bn-task-' + a + '="t2"]')).join() };
      await h.click('[data-bn-task-check="t2"]'); out.checked = window.__said.includes('check:t2');
      await h.click('[data-bn-task-view="tree"]');
      out.tree = { nodes: h.qa('[data-bn-tree-node]').length, edges: h.qa('[data-bn-edge]').map((e) => e.dataset.bnEdge).sort().join() };
      await h.click('[data-bn-tree-node="t3"]');
      out.fromTree = { view: h.q('[data-bn-tasks]').dataset.bnTasks, open: h.qa('[data-bn-task-open]').map((e) => e.dataset.bnTaskOpen).join() };
      await h.click('[data-bn-task-view="materials"]');
      out.materials = h.qa('[data-bn-material-open]').map((e) => e.dataset.bnMaterialOpen).join();
      await h.click('[data-bn-material-open="notebook"]'); out.material = !!h.q('[data-bn-material="notebook"] [data-fx-material]');
      return out;`);
    await shot(`pl-${size.join('x')}-tasks-materials`);
    const r2 = await ev(`const out = {};
      await h.click('[data-bn-material-back]'); out.back = !!h.q('[data-bn-material-open]');
      out.leave = !!h.q('[data-bn-leave]'); out.full = !!h.q('[data-bn-full]') === (typeof document.documentElement.requestFullscreen === 'function');
      await h.click('[data-bn-leave]'); out.left = window.__said.includes('leave');
      await h.click('[data-bn-ring]'); out.byRing = h.m().mode;
      await h.click('[data-bn-ring]'); await h.key('Escape'); out.byEsc = h.m().mode;
      await h.click('[data-bn-ring]'); await h.click('.bn-line-back'); out.byBack = h.m().mode;
      await h.click('[data-bn-ring]'); await h.click(h.q('[data-bn-task="t2"] .bn-task-row'));
      const n0 = B().pulse ? B().pulse.n : 0;
      await h.click('[data-bn-task-show="t2"]'); out.show = { mode: h.m().mode, pulse: (B().pulse ? B().pulse.n : 0) === n0 + 1 };
      return out;`);
    ok(r.ring.n === '1/3' && r.ring.segs.join() === 't1:is-done,t2:is-open,t3:is-locked' && /1/.test(r.ring.label) && /3/.test(r.ring.label), `S4 ${tag}: the ring has one segment per task (${r.ring.segs.join(', ')}), "${r.ring.label}"`);
    ok(r.open.mode === 'tasks' && r.open.x && r.open.tabs === 'list,tree,materials', `S4 ${tag}: a tap opens the panel, the circle becomes ×, views ${r.open.tabs}`);
    ok(r.open.rows === 3 && r.open.unfolded === 0 && r.open.brief, `S4 ${tag}: the list shows 3 tasks and the brief, nothing unfolded at first`);
    ok(r.t3.open === 't3' && r.t3.why !== '', `S4 ${tag}: a locked task unfolds and says why ("${r.t3.why}")`);
    ok(r.t2.open === 't2' && r.t2.goals === 2 && r.t2.before && r.t2.acts === 'show,check,help', `S4 ${tag}: ONE task unfolded at a time, with its goal lines, what comes before and its actions (${r.t2.acts})`);
    ok(r.checked, `S4 ${tag}: Check of an unfolded task reaches the one who laid the tasks`);
    ok(r.tree.nodes === 3 && r.tree.edges === 't1>t2,t2>t3', `S4 ${tag}: the tree shows the same tasks with a line per prerequisite (${r.tree.edges})`);
    ok(r.fromTree.view === 'list' && r.fromTree.open === 't3', `S4 ${tag}: a node of the tree unfolds its task (${JSON.stringify(r.fromTree)})`);
    ok(r.materials === 'notebook' && r.material && r2.back, `S4 ${tag}: materials open one at a time, and back`);
    ok(r2.leave && r2.left && r2.full, `S4 ${tag}: the last rows: "Leave the laboratory" (and "Full screen" where the browser can)`);
    ok(r2.byRing === 'hand' && r2.byEsc === 'hand' && r2.byBack === 'hand', `S4 ${tag}: the circle, Esc and "Back to the bench" close it (${r2.byRing}, ${r2.byEsc}, ${r2.byBack})`);
    ok(r2.show.mode === 'hand' && r2.show.pulse, `S4 ${tag}: "Show on the bench" closes the panel and pulses the place`);
  }

  /* ---- S1, S2, S3: two objects, the divider, a third replaces the second; follow; zoom ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', kit: 'text', two: '1' }, size);
    const r = await ev(`const a = h.R(h.q('[data-bn-object="text"]')), b = h.R(h.q('[data-bn-object="board"]'));
      const x = h.q('[data-bn-object="board"] [data-bn-close-second]'); const xr = x ? h.R(x) : null;
      return { below: b.y >= a.b - 1, beside: b.x >= a.r - 1, close: !!x, corner: xr !== null && b.r - xr.r <= 16 && xr.y - b.y <= 16, label: x ? x.getAttribute('aria-label') : '', name: window.__objects[1].name,
        heads: h.qa('[data-bn-head], .bn-head').length };`);
    if (size[0] === 390) ok(r.below, 'S1 390×844: the second object lies below');
    else ok(r.beside, 'S1 1280×800: the second object lies beside');
    ok(r.close && r.corner && r.label.includes(r.name) && r.heads === 0, `S1 ${size.join('×')}: the second object has a small × in its corner ("${r.label}"), no header row`);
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
    const zoom = await ev(`const z = []; const px = [];
      for (let i = 0; i < 3; i += 1) { await h.click('[data-bn-object="text"] [data-bn-zoom]'); z.push(B().viewOf('text').zoom); px.push(parseFloat(getComputedStyle(h.word(0)).fontSize)); }
      return { z, px, other: B().viewOf('notes').zoom, level: h.q('[data-bn-object="text"] [data-bn-zoom]').dataset.bnZoom };`);
    ok(zoom.z.join() === '2,0,1' && zoom.px[0] > zoom.px[2] && zoom.px[2] > zoom.px[1] && zoom.level === '1', `S3 the zoom chip steps through three levels (${zoom.z}; ${zoom.px.join(' → ')} px)`);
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
    const r = await ev(`await h.take('$="#find"');
      const input = h.q('.bn-box [data-bn-text]');
      if (!input) return null;
      input.focus(); window.__kb = 330; window.visualViewport.dispatchEvent(new Event('resize')); await h.frame(); await h.frame();
      const ir = input.getBoundingClientRect(); const top = innerHeight - window.__kb;
      const w = h.m().work;
      return { box: h.m().boxKind, typing: h.q('.bn').classList.contains('is-typing'), fieldAbove: ir.bottom <= top + 0.5 && ir.top >= 0, objectSeen: Math.min(w.b, top) - Math.max(w.y, 0) };`);
    ok(r !== null && r.box === 'ask' && r.typing && r.fieldAbove, `F7 the keyboard does not cover the field (${JSON.stringify(r)})`);
    ok(r !== null && r.objectSeen >= 120, `F7 the object stays visible above the keyboard (${r && Math.round(r.objectSeen)} px)`);
    await shot('pl-390x844-keyboard');
  }

  /* ---- T7: a tool with a second thing; "Link to …" from the box of a chosen thing ---- */
  await open({ lang: 'en', kit: 'foreign' }, [390, 844]);
  {
    const r = await ev(`await h.take('$="#sew"');
      await h.click(h.word(1));
      const asked = { text: h.line().text, waiting: B().waitingSecond, mode: h.m().mode, want: h.W('say.second') };
      await h.click(h.word(3));
      const after = { waiting: B().waitingSecond, linked: window.__objects[0].drawn.length };
      await h.toHand();
      await h.click(h.word(5));
      const box = h.m().boxKind; const links = h.qa('.bn-box [data-bn-link-to]').map((e) => e.dataset.bnLinkTo.replace(/^.*#/, ''));
      const sew = h.q('.bn-box [data-bn-link-to$="#sew"]'); if (sew) await h.click(sew);
      const linkTo = { mode: h.m().mode, waiting: B().waitingSecond, box: !!h.q('.bn-box') };
      await h.click(h.word(7));
      const l = window.__objects[0].drawn[1];
      return { asked, after, box, links, linkTo, linked: window.__objects[0].drawn.length, ends: l ? [l.a.at.a, l.b.at.a].join() : '' };`);
    ok(r.asked.waiting && r.asked.mode === 'tool' && r.asked.text === r.asked.want, `T7 after the first thing the message line asks for the second ("${r.asked.text}")`);
    ok(!r.after.waiting && r.after.linked === 1, `T7 a tool with a second thing connects two words (${r.after.linked})`);
    ok(r.box === 'props' && r.links.includes('sew') && r.links.includes('stitch'), `T7 the box of a chosen word offers "Link to …" (${r.links.join(', ')})`);
    ok(r.linkTo.mode === 'tool' && r.linkTo.waiting && !r.linkTo.box && r.linked === 2 && r.ends === '5,7', `T7 "Link to …" takes the link tool with this thing as the first (${r.ends})`);
  }

  /* ---- T7, T8: thing first — one tap opens everything about it; an action closes; Delete; another thing; empty ground ---- */
  await open({ lang: 'en', kit: 'text' }, [390, 844]);
  {
    const r = await ev(`B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame();
      await h.takeGroup('One'); await h.click(h.word(4)); await h.click(h.word(9));
      await h.toHand();
      const members = () => window.__objects[0].members().length;
      const before = members();
      await h.click(h.word(4));
      const opened = { mode: h.m().mode, box: h.m().boxKind, title: h.q('.bn-box .bn-box-title') ? h.q('.bn-box .bn-box-title').textContent : '', line: h.line(), chip: B().props() ? B().props().chip : '' };
      const options = h.qa('.bn-box [data-bn-option]').map((e) => e.dataset.bnOption);
      const remove = h.qa('.bn-box [data-bn-option]').find((e) => /#remove$/.test(e.dataset.bnOption));
      if (remove) await h.click(remove);
      const after = { n: members(), mode: h.m().mode, box: !!h.q('.bn-box') };
      await h.click('[data-bn-undo]');
      const undone = members();
      await h.click(h.word(9)); const t1 = h.q('.bn-box .bn-box-title').textContent;
      await h.click(h.word(4)); const t2 = h.q('.bn-box .bn-box-title').textContent; const still = h.m().boxKind;
      await h.key('Delete');
      const del = { n: members(), mode: h.m().mode };
      await h.click('[data-bn-undo]');
      return { before, opened, options, after, undone, t1, t2, still, del, back: members() };`);
    ok(r.before === 2 && r.opened.mode === 'pick' && r.opened.box === 'props' && r.opened.title === r.opened.chip && r.opened.line.text === r.opened.chip && r.opened.chip !== '',
      `T8 one tap on a mark opens its box at once, the message line names it ("${r.opened.chip}")`);
    ok(r.options.length >= 2 && r.options.some((o) => /#remove$/.test(o)), `T8 the box shows its options (${r.options.join(', ')})`);
    ok(r.after.n === 1 && r.after.mode === 'hand' && !r.after.box && r.undone === 2, `T7 an action closes the box, one undo takes it back (${r.after.n}, ${r.undone})`);
    ok(r.t1 !== r.t2 && r.still === 'props', `T8 a tap on another thing changes the box to that thing ("${r.t1}" → "${r.t2}")`);
    ok(r.del.n === 1 && r.del.mode === 'hand' && r.back === 2, `T7 Delete removes the chosen thing, one undo brings it back (${r.del.n}, ${r.back})`);
  }

  /* ---- A1–A7 (MAP-USE-ORDER §3, §4): the box above the touched word — follows scroll and zoom, leaves with it; finger and mouse ---- */
  for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'en', kit: 'text', long: '1' }, size);
    const tag = size.join('×');
    const touch = size[0] < 900;
    const N = 60;
    /* where the box stands against its word */
    const AT = `const at = (i) => { const b = h.q('.bn-box'); if (!b) return null; const w = h.R(h.word(i)); const R = h.R(b); const wk = h.R(h.q('.bn-work'));
        return { above: b.classList.contains('wk-above'), shown: b.style.visibility !== 'hidden', gap: Math.round((w.y - R.b) * 10) / 10, dx: Math.round((R.x + (parseFloat(b.style.getPropertyValue('--wk-above-tip')) || R.w / 2) - (w.x + w.w / 2)) * 10) / 10, inX: R.x >= wk.x + 7.5 && R.r <= wk.r - 7.5,
          b: Math.round(R.b), workTop: Math.round(wk.y), wordY: Math.round(w.y) }; };`;
    /* one tap or click with real input (CDP), at a point of the screen */
    const tapAt = async (x, y) => {
      if (touch) {
        await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      }
      await ev('await h.frame();');
    };
    const dragFrom = async (x, y, dy) => {
      if (touch) {
        await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let k = 1; k <= 8; k += 1) await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * k) / 8 }] });
        await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        for (let k = 1; k <= 8; k += 1) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + (dy * k) / 8, button: 'left', buttons: 1 });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y + dy, button: 'left', clickCount: 1 });
      }
      await ev('await h.frame();');
    };
    const pt = (sel) => ev(`const e = ${sel}; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];`);

    /* A7: a finger scrolling the text chooses no word */
    await ev(`h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame();`);
    const [wx, wy] = await pt(`h.word(${N})`);
    if (touch) {
      await dragFrom(wx, wy, -60);
      const s = await ev(`return { mode: h.m().mode, box: !!h.q('.bn-box') };`);
      ok(s.mode === 'hand' && !s.box, `A7 ${tag}: a finger scrolling the text chooses no word (${JSON.stringify(s)})`);
      await ev(`h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame();`);
    }

    /* the word is marked (a group's mark has options and its group: buttons in the box) */
    await ev(`B().changeGroups((g) => g.add('bench-base#group', 'One')); await h.frame(); await h.takeGroup('One'); h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame(); await h.click(h.word(${N})); await h.toHand(); h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame();`);
    /* A1: one real tap on the word: the box above it, not under the finger */
    const [tx, ty] = await pt(`h.word(${N})`);
    await tapAt(tx, ty);
    const a = await ev(`${AT} await h.steady(); const x = h.m(); const b = h.q('.bn-box');
      return { kind: x.boxKind, mode: x.mode, at: at(${N}), role: b && b.getAttribute('role'), label: b && b.getAttribute('aria-label'), touchMark: h.q('.bn').hasAttribute('data-bn-touch') };`);
    ok(a.kind === 'props' && a.mode === 'pick' && a.at !== null && a.at.above && a.at.shown && Math.abs(a.at.gap - 16) <= 1.5 && Math.abs(a.at.dx) <= 1.5,
      `A1 ${tag}: one ${touch ? 'tap' : 'click'} on a word opens its box ABOVE it, its pointer on the word (gap ${a.at && a.at.gap} px, pointer off by ${a.at && a.at.dx} px)`);
    ok(a.at !== null && a.at.inX, `A1 ${tag}: a text never moves sideways — the box stays inside the work sideways while its word is (the pointer moves along)`);
    /* the box never covers the word the finger is on (where the word stands after the one glide that may bring the box into view) */
    ok(a.at !== null && a.at.b < a.at.wordY, `A1 ${tag}: the box does not open over the ${touch ? 'finger' : 'pointer'}'s word (box bottom ${a.at && a.at.b} < word top ${a.at && a.at.wordY})`);
    ok(a.role === 'dialog' && typeof a.label === 'string' && a.label !== '', `A1 ${tag}: the box is a labelled dialog ("${a.label}")`);
    ok(a.touchMark === touch, `A6 ${tag}: ${touch ? 'after a touch the hover rules are off (data-bn-touch)' : 'a mouse keeps its hover'}`);
    await shot(`en-${size.join('x')}-above-open`);

    /* A3: buttons ≥ 44 × 44, ≥ 8 px apart */
    const sz = await ev(`const bs = h.qa('.bn-box button').filter(h.vis).map(h.R);
      let gap = Infinity;
      for (const p of bs) for (const q of bs) { if (p === q) continue;
        const ov = Math.min(p.b, q.b) - Math.max(p.y, q.y); const oh = Math.min(p.r, q.r) - Math.max(p.x, q.x);
        if (ov > 0 && q.x >= p.r - 0.5) gap = Math.min(gap, q.x - p.r);
        if (oh > 0 && q.y >= p.b - 0.5) gap = Math.min(gap, q.y - p.b); }
      return { n: bs.length, small: bs.filter((b) => b.w < 43.5 || b.h < 43.5).map((b) => Math.round(b.w) + '×' + Math.round(b.h)), gap: Number.isFinite(gap) ? Math.round(gap * 10) / 10 : null };`);
    ok(sz.n > 0 && sz.small.length === 0, `A3 ${tag}: every button of the box ≥ 44 × 44 px (${sz.n}; too small: ${sz.small.join(', ') || 'none'})`);
    ok(sz.gap === null || sz.gap >= 7.5, `A3 ${tag}: ≥ 8 px between the buttons of the box (${sz.gap} px)`);

    /* A2: scrolled, it follows; scrolled far, it leaves with its word; zoomed, it follows */
    const f = await ev(`${AT} const T = h.q('[data-demo="text"]'); const s0 = T.scrollTop; const out = {};
      T.scrollTop = s0 + 60; await h.frame(); await h.steady(); out.scrolled = at(${N});
      T.scrollTop = s0 + 4000; await h.frame(); await h.steady(); out.far = at(${N});
      T.scrollTop = s0; await h.frame(); await h.steady(); out.back = at(${N});
      T.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })); await h.frame(); await h.frame();
      h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame(); await h.frame();
      out.zoomed = at(${N}); out.zoom = h.q('[data-bn-zoom]') ? h.q('[data-bn-zoom]').dataset.bnZoom : '';
      return out;`);
    const follows = (x) => x !== null && x.above && Math.abs(x.gap - 16) <= 1.5 && Math.abs(x.dx) <= 1.5;
    ok(follows(f.scrolled), `A2 ${tag}: the text scrolled, the box moves with its word (${JSON.stringify(f.scrolled)})`);
    ok(f.far !== null && f.far.b < f.far.workTop && Math.abs(f.far.gap - 16) <= 1.5, `A2 ${tag}: the word scrolled out of the view, the box leaves with it — never held at the edge (box bottom ${f.far && f.far.b}, work top ${f.far && f.far.workTop})`);
    ok(follows(f.back), `A2 ${tag}: scrolled back, the box stands above its word again`);
    ok(f.zoom === '2' && follows(f.zoomed), `A2 ${tag}: zoomed in (level ${f.zoom}), the box stands above its word (${JSON.stringify(f.zoomed)})`);
    await shot(`en-${size.join('x')}-above-zoomed`);

    /* A4: a click whose press did not begin on the box is swallowed; a real tap on a box button acts exactly once */
    const g = await ev(`const b = h.q('.bn-box'); const btn = h.qa('.bn-box button').filter(h.vis)[0]; window.__hit = 0;
      btn.addEventListener('click', () => { window.__hit += 1; });
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); await h.frame();
      const r = btn.getBoundingClientRect(); btn.setAttribute('data-a4', '');
      return { swallowed: window.__hit === 0 && !!h.q('.bn-box'), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };`);
    ok(g.swallowed, `A4 ${tag}: a click whose press began elsewhere (the gesture that opened the box) presses nothing`);
    await tapAt(g.x, g.y);
    const hits = await ev('return window.__hit;');
    ok(hits === 1, `A4 ${tag}: a real ${touch ? 'tap' : 'click'} on a button of the box acts exactly once (${hits}) — no second click from imitated mouse events`);

    /* A5: a drag that starts on the box (its head, not a button) scrolls the text below; Esc closes */
    await ev(`await h.toHand(); h.word(${N}).scrollIntoView({ block: 'center' }); await h.frame(); h.word(${N}).click(); await h.frame();`);
    const hd = await ev(`const e = h.q('.bn-box .bn-box-head'); if (!e) return null; const r = e.getBoundingClientRect(); const X = Math.round((Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2), Y = Math.round(r.top + r.height / 2); return { x: X, y: Y, top: h.q('[data-demo="text"]').scrollTop };`);
    if (hd !== null) {
      /* the text scrolls the way it can: up when it stands at its top, else down */
      const dy = hd.top < 40 ? -80 : 80;
      await dragFrom(hd.x, hd.y, dy);
      const d = await ev(`${AT} await h.steady(); return { top: h.q('[data-demo="text"]').scrollTop, at: at(${N}), mode: h.m().mode };`);
      ok((dy < 0 ? d.top > hd.top + 40 : d.top < hd.top - 40) && follows(d.at), `A5 ${tag}: a drag that starts on the box (its head) scrolls the text below, the box with its word (${hd.top} → ${d.top})`);
    } else ok(false, `A5 ${tag}: the box has a head to drag`);
    const esc = await ev(`await h.key('Escape'); return { box: !!h.q('.bn-box'), mode: h.m().mode };`);
    ok(!esc.box && esc.mode === 'hand', `A1 ${tag}: Escape closes the box (${JSON.stringify(esc)})`);
    if (!touch) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 20, y: 300 });
      const clear = await ev(`return !h.q('.bn').hasAttribute('data-bn-touch');`);
      ok(clear, `A6 ${tag}: a real mouse moving keeps (or brings back) the hover`);
    }
  }

  /* ---- the real program object (package PROGRAM): the Run circle, a value place asked in the box (one undo), its snapshot kept ---- */
  await open({ lang: 'pl', kit: 'program' }, [390, 844]);
  {
    const r = await ev(`
      const p = window.__objects[0];
      await p.settled();
      const out = {};
      const run = h.q('.bn-low-left [data-bn-run="program"]');
      out.run = !!run;
      if (run) {
        out.size = Math.round(h.R(run).w);
        await h.click(run); out.playing = p.playback().playing; out.pressed = h.q('[data-bn-run="program"]').getAttribute('aria-pressed');
        await h.click('[data-bn-run="program"]'); out.paused = !p.playback().playing; out.pressedAfter = h.q('[data-bn-run="program"]').getAttribute('aria-pressed');
      }
      /* a tool in the hand stays there while the object asks */
      await h.openTools();
      const take = h.qa('.bn-box [data-bn-entry]').find((e) => e.getAttribute('aria-disabled') !== 'true');
      if (take) await h.click(take);
      const heldBefore = B().hand.held && B().hand.held.tool;
      const s2 = () => p.state().lines.find((l) => l.id === 'l2').v.s;
      out.start = s2();
      B().onAsk({ object: 'program', at: { line: 'l2' } }, { id: 'place:s', label: 'Sekundy', icon: 'clock', on: [], with: null, when: null, why: '', keep: false, say: '', kit: '',
        ask: [{ name: 'v', label: 'Sekundy', number: true, unit: 's', min: 0, max: 600, step: 0.5, value: s2() }], do: [{ set: { 'a.s': 'v' } }] });
      await h.frame();
      out.askOpen = h.m().boxKind === 'ask' && !!h.q('.bn-box [data-bn-ask]') && h.boxes() === 1;
      out.shownValue = h.q('[data-bn-number]') && h.q('[data-bn-number]').value;
      await h.click('[data-bn-more]');
      await h.click('[data-bn-number-ok]');
      out.after = s2(); out.askClosed = !h.q('[data-bn-ask]'); out.canUndo = B().canUndo;
      out.heldKept = (B().hand.held && B().hand.held.tool) === heldBefore; out.heldBefore = heldBefore;
      out.recent = (B().hand.recent || []).some((x) => x.tool.startsWith('ask:'));
      out.stored = !!window.__stored && JSON.stringify(window.__stored.objects.program) === JSON.stringify(p.snapshot());
      const kept = JSON.parse(JSON.stringify(window.__stored));
      await h.toHand();
      await h.click('[data-bn-undo]'); out.undone = s2();
      await h.redo(); out.redone = s2();
      p.load(null); await h.frame(); out.forgot = s2();
      const state = window.__readBenchState(kept, kept.sign, 'program');
      window.__restore(state); await h.frame(); await h.frame();
      out.restored = s2();
      return out;`);
    ok(r.run && r.size >= 44 && r.playing === true && r.pressed === 'true' && r.paused && r.pressedAfter === 'false', `P2 a program that runs has the Run circle beside Undo (${JSON.stringify([r.size, r.playing, r.pressed, r.paused, r.pressedAfter])})`);
    ok(r.askOpen && r.shownValue !== null && String(r.shownValue).startsWith(String(r.start).replace('.', ',')), `P4 a value place is asked in the one box, starting at its value ("${r.shownValue}" for ${r.start})`);
    ok(r.after === r.start + 0.5 && r.askClosed && r.canUndo, `P4 the answer is set by the runner (${r.start} → ${r.after})`);
    ok(r.undone === r.start && r.redone === r.after, `T10 one undo of the bench takes the asked value back (${r.undone}), the line's Redo again (${r.redone})`);
    ok(r.heldKept && !r.recent && r.heldBefore !== null, 'T5 the tool in the hand stays while the object asks, and the object\'s own choice is never remembered as a tool');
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
    ok(r.on === 'true' && r.off === 'false' && r.again === 'true', `P2 the Run circle follows the object: ⏸ while it runs, ▶ when it stopped by itself (${JSON.stringify([r.on, r.off, r.again])})`);
    ok(r.shown === '10 u' && r.value === 11, `T8 a number asked starts at the thing's value worked out by the kits (\`a.value\`: "${r.shown}"), + and set: ${r.value}`);
  }

  /* ---- groups the author prepared stand in the registry from the start; a zoom asked by the object's own gesture ---- */
  await open({ lang: 'en', kit: 'text', prepared: '1' }, [390, 844]);
  {
    const r = await ev(`const g = B().groups.find((x) => x.id === 'cat-people');
      await h.openTools();
      const tile = g ? h.groupTile(g.name) : null;
      const entry = !!tile && !!tile.querySelector('.bn-swatch');
      if (tile) await h.click(tile);
      await h.click(h.word(2));
      const marked = window.__objects[0].members().some((m) => m.group === 'cat-people');
      await h.toHand();
      const z0 = B().viewOf('text').zoom;
      h.q('[data-demo="text"]').dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })); await h.frame();
      return { prepared: g ? g.prepared === true : false, entry, marked, z0, z1: B().viewOf('text').zoom };`);
    ok(r.prepared && r.entry, 'S1 a group the author prepared in the object\'s kit stands in the registry and as a tile in the box from the start');
    ok(r.marked, 'T7 the prepared group marks like any other (its kind unknown to the kits: the first kind of mark)');
    ok(r.z0 === 1 && r.z1 === 2, `S3 the object's own gesture asks the bench for a zoom level (${r.z0} → ${r.z1})`);
  }

  /* ---- an object's own tools, the thing just laid, values as tiles, the hand while a place is asked, the zoom an object opens at ---- */
  await open({ lang: 'en', kit: 'scene' }, [390, 844]);
  {
    const r = await ev(`const out = {};
      out.zoomBoard = B().viewOf('board').zoom; out.zoomText = B().viewOf('text').zoom;
      await h.openTools();
      const item = h.qa('.bn-box [data-bn-entry="each:stock"]').find((e) => e.querySelector('.bn-tile-word').textContent === 'R');
      await h.click(item);
      out.choices = h.q('[data-demo="board"]').dataset.demoChoices;
      await h.click('[data-demo="board"] [data-slot="2"]');
      out.made = B().selection.map((a) => a.at.part).join(',');
      out.box = h.m().boxKind; out.mode = h.m().mode;
      out.title = h.q('.bn-box .bn-box-title') ? h.q('.bn-box .bn-box-title').textContent : null;
      { const b = h.q('.bn-box'); const slot = h.q('[data-demo="board"] .demo-slot.has-part'); const R = b && h.R(b); const S = slot && h.R(slot);
        out.above = !!(b && S && b.classList.contains('wk-above') && Math.abs(S.y - R.b - 16) <= 1.5 && Math.abs(R.x + (parseFloat(b.style.getPropertyValue('--wk-above-tip')) || R.w / 2) - (S.x + S.w / 2)) <= 1.5); }
      out.options = h.qa('.bn-box [data-bn-option]').map((e) => e.dataset.bnOption);
      out.controls = h.qa('.bn-box [data-bn-control]').map((e) => e.dataset.bnControl);
      const rm = h.qa('.bn-box [data-bn-option]').find((e) => e.dataset.bnOption === 'bench-base#remove');
      out.removeLabel = rm ? rm.textContent : '';
      const part = () => window.__objects[0].parts.find((p) => p.id === out.made);
      const tiles = '.bn-box [data-bn-control="demo-board#value.r.value"] [data-bn-value]';
      out.tiles = h.qa(tiles).length;
      out.pressed0 = h.qa(tiles).filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.dataset.bnValue).join();
      out.values = [];
      for (const v of ['22', '47', '10']) { await h.click(h.q(tiles.replace('[data-bn-value]', '[data-bn-value="' + v + '"]'))); out.values.push(part().value + (h.m().boxKind === 'props' ? '' : '!closed')); }
      out.pressed = h.qa(tiles).filter((e) => e.getAttribute('aria-pressed') === 'true').map((e) => e.dataset.bnValue).join();
      await h.click('.bn-box [data-bn-option="demo-board#move"]');
      out.placeAsk = !!h.q('.bn-box [data-bn-ask-place]'); out.heldNone = B().hand.held === null; out.handOn = B().handOn ? B().handOn.tool.id : null;
      out.lit = h.qa('[data-demo="board"] .demo-slot.is-lit').length;
      out.cursor = getComputedStyle(h.q('[data-bn-area="board"]')).cursor;
      await h.click('[data-demo="board"] [data-slot="5"]');
      out.slot = part().slot; out.askGone = !h.q('[data-bn-ask]'); out.handAfter = B().handOn;
      await h.click('[data-bn-undo]');
      out.undone = part().slot;
      B().onSelect({ object: 'board', at: { part: out.made } }); await h.frame();
      out.reopened = h.m().boxKind;
      await h.click('[data-demo="board"] [data-slot="9"]');
      out.ground = { mode: h.m().mode, box: !!h.q('.bn-box') };
      return out;`);
    ok(r.zoomBoard === 0 && r.zoomText === 1, `S3 each object opens at its own level (board ${r.zoomBoard}, text ${r.zoomText})`);
    ok(r.choices === 'r', `T6 the object hears what the tool in the hand is bound to ("${r.choices}")`);
    ok(r.made === 'p1' && r.box === 'props' && r.mode === 'pick' && r.title !== null && r.title.includes('R1'), `T7 thing first after laying a part: the part just made is chosen and its box opens (${r.made}, "${r.title}")`);
    ok(r.above, 'MAP-USE-ORDER §3: the box of the part hangs above that part on the board, its pointer on it');
    await shot('en-390x844-above-part');
    ok(r.controls.includes('demo-board#value.r.value') && r.options.includes('demo-board#move'), `T8 the object's own tools stand in its box (values ${r.controls.join(', ')}; options ${r.options.join(', ')})`);
    ok(r.removeLabel !== '' && !r.removeLabel.includes('NOT THE KITS'), `T8 a name the kits have stays the kits' tool ("${r.removeLabel}")`);
    ok(r.tiles === 3 && r.pressed0 === '10', `T8 few possible values are tiles, the present one filled (${r.tiles}, "${r.pressed0}")`);
    ok(r.values.join() === '22,47,10' && r.pressed === '10', `T8 a value changed three times with three taps, the box stays open (${r.values.join(' → ')})`);
    ok(r.placeAsk && r.heldNone && r.handOn === 'demo-board#move' && r.lit > 0 && r.cursor === 'crosshair', `T6 while a place is asked the tool is the hand on the object (${r.handOn}, ${r.lit} places lit, ${r.cursor})`);
    ok(r.slot === 5 && r.askGone && r.handAfter === null && r.undone === 2, `T10 the part goes to the place tapped (${r.slot}), one undo takes it back (${r.undone})`);
    ok(r.reopened === 'props' && r.ground.mode === 'hand' && !r.ground.box, `T8 a tap on empty ground closes the box (${JSON.stringify(r.ground)})`);
  }

  /* ---- G4, G5: one registry over several objects; renamed, recoloured, removed from the box of a chosen mark ---- */
  await open({ lang: 'pl', kit: 'text', two: '1' }, [390, 844]);
  {
    const r = await ev(`const out = {};
      window.__objects[1].perform({ insert: 'k', at: 'a' }, { k: 'r', a: [{ object: 'board', at: { slot: 0 } }] }); await h.frame();
      B().changeGroups((g) => g.add('bench-base#group', 'Rzeka')); await h.frame();
      const g = B().groups[B().groups.length - 1];
      await h.takeGroup('Rzeka');
      await h.click(h.word(1));
      await h.click('[data-demo="board"] [data-slot="0"]');
      const looks = () => {
        const sw = h.q('[data-bn-toolc] .bn-swatch');
        return { letters: h.qa('[data-bn-object] .demo-letter').map((e) => [e.closest('[data-demo]').dataset.demo, e.textContent, getComputedStyle(e).backgroundColor]),
          swatch: sw ? [sw.textContent, getComputedStyle(sw).backgroundColor] : null };
      };
      out.objects = [...new Set(B().viewOf('text').members.filter((m) => m.group === g.id).map((m) => m.at.object))].sort().join(',');
      out.before = looks();
      /* the mark chosen while the group's tool is held: its box offers the group */
      const seg = window.__objects[0].segs.find((s) => s.group === g.id);
      B().onSelect({ object: 'text', at: { mark: seg.id } }); await h.frame();
      await h.click('.bn-box [data-bn-group-edit]');
      out.panel = !!h.q('.bn-box [data-bn-group-panel]');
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
      if (!h.q('[data-bn-group-remove]')) await h.click('.bn-box [data-bn-group-edit]');
      await h.click('[data-bn-group-remove]');
      out.removed = { groups: B().groups.some((x) => x.id === g.id), members: window.__objects[0].members().length + window.__objects[1].members().length, held: B().hand.held, parts: window.__objects[1].parts.length, words: window.__objects[0].tokens.length };
      await h.click('[data-bn-undo]');
      out.back = { groups: B().groups.some((x) => x.id === g.id), members: window.__objects[0].members().length + window.__objects[1].members().length };
      return out;`);
    const same = (l) => l.letters.length === 2 && l.swatch !== null && l.letters.every(([, letter, colour]) => letter === l.swatch[0] && colour === l.swatch[1]);
    ok(r.objects === 'board,text', `G5 one group has members in two objects (${r.objects})`);
    ok(same(r.before), `G5 the same letter and colour in the text, on the board and in the filled tool circle (${JSON.stringify(r.before)})`);
    ok(r.panel && r.renamed.name === 'Młyn' && r.renamed.letter === 'M' && same(r.afterName) && r.afterName.swatch[0] === 'M', `G4 renamed with a new letter from the box, in every object (${JSON.stringify(r.afterName.letters)})`);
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
      await h.take('$="#sew"');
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
      await h.openTools();
      const entry = h.q('.bn-box [data-bn-entry$="#same"]');
      out.entry = entry ? entry.textContent : '';
      if (entry) await h.click(entry);
      await h.click(h.word(0));
      const choice = h.q('[data-bn-choice]'); if (choice) await h.click(choice);
      out.marked = window.__objects[0].members().length;
      out.said = B().message ? B().message.text : '';
      out.undo = B().canUndo;
      return out;`);
    ok(r.fallback === false && r.label !== '' && r.label !== r.origLabel, `world kits: the bench reads the kits of its world (benchKitsOfWorld) — "same" is the world's ("${r.label}"; the original: "${r.origLabel}")`);
    ok(r.entry.includes(r.label), `world kits: the box offers the world's tool ("${r.entry}")`);
    ok(r.marked === 1 && r.said === 'Marked as this world does it.' && r.undo, `world kits: running it runs the world's steps (ToolContext.kits): one word marked, where the original marks every "the"; its sentence said ("${r.said}")`);
  }

  /* ---- R1: the real calculator for a number the bench asks. While it is open, the asked number is its answer slot and the box gives
   *      way, and on a phone the object keeps a third of the WHOLE height (order §10.4; WB-FRAME-25). Opened from the ask's own button
   *      at 390×844 and from the message line's while the ask stands at 360×740. ---- */
  for (const [size, from] of [[[390, 844], 'ask'], [[360, 740], 'line']]) {
    await open({ lang: 'pl', kit: 'program' }, size);
    const tag = size.join('×');
    const r = await ev(`const p = window.__objects[0]; await p.settled();
      const out = {};
      out.lineCalc = !!h.q('.bn-line .bn-line-calc [data-calc-open]');
      const s2 = () => p.state().lines.find((l) => l.id === 'l2').v.s;
      B().onAsk({ object: 'program', at: { line: 'l2' } }, { id: 'place:s', label: 'Sekundy', icon: 'clock', on: [], with: null, when: null, why: '', keep: false, say: '', kit: '',
        ask: [{ name: 'v', label: 'Sekundy', number: true, unit: 's', min: 0, max: 600, step: 0.5, value: s2() }], do: [{ set: { 'a.s': 'v' } }] });
      await h.frame();
      out.askCalc = !!h.q('[data-bn-ask] [data-calc-open]');
      const field = h.q('[data-bn-number]');
      out.field = field ? field.dataset.field || '' : '';
      out.askText = field ? field.value : '';
      out.boxBefore = h.m().boxKind === 'ask';
      const btn = h.q(${JSON.stringify(from === 'ask' ? '[data-bn-ask] [data-calc-open]' : '.bn-line-calc [data-calc-open]')});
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
    ok(r.lineCalc, `R1 ${tag}: the calculator's button stands in the message line`);
    ok(r.askCalc && r.field !== '', `R1 ${tag}: a number the bench asks has the calculator beside it (useCalcField)`);
    ok(r.dock && r.docked && r.workAbove && r.lineAbove, `R1 ${tag}: the dock opens from the bottom and covers nothing of the frame (object above: ${r.workAbove}, message line above: ${r.lineAbove})`);
    ok(r.dockShare <= 0.5 + 0.005, `R1 ${tag}: the calculator takes at most half of the height (${pct(r.dockShare)})`);
    ok(r.active === r.field && r.slot === r.askText && r.slotName === 'Sekundy', `R1 ${tag}: opened from the ${from === 'ask' ? 'ask' : 'message line'}, the asked number is the dock's answer slot ("${r.slotName}" "${r.slot}")`);
    ok(r.boxBefore && !r.boxShown && !r.askShown, `R1 ${tag}: while it is open the box gives way (box ${r.boxShown}, ask row ${r.askShown})`);
    ok(Math.abs(r.full[0] - r.full[1]) <= 1 && r.share >= r.min - 0.005, `F3 ${tag}: with the calculator open the object keeps ${pct(r.share)} of the whole height ${r.full[0]} px (≥ ${pct(r.min)})`);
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
        const x = h.m();
        return { text, word, after, canUndo, askGone, undocked: !h.q('.bn').classList.contains('is-docked'), noAsk: !h.q('[data-bn-ask]'), share: x.work.h / x.root.h };`);
      ok(r2.text === '7,5' && r2.after === 7.5 && r2.canUndo && r2.askGone, `R1 ${tag}: the calculator's result is set by the dock's own action, through the runner ("${r2.text}" → ${r2.after})`);
      ok(r2.undocked && r2.noAsk && r2.share >= 0.9, `R1 ${tag}: the frame takes its height back when the calculator closes (${pct(r2.share)}), no ask left behind`);
      /* the dock's action says what the ask's row says: the field names it (`submitLabel`, package CALC, 2026-12-23) */
      const want = 'Ustaw';
      ok(r2.word.trim() === want, `R1 ${tag}: the dock's action says "${r2.word.trim()}", as the ask's row ("${want}")`);
    } else {
      const r2 = await ev(`window.__calcHub.close(); await h.frame(); await h.frame();
        const out = { undocked: !h.q('.bn').classList.contains('is-docked'), askBack: h.vis(h.q('.bn-box [data-bn-ask]')) && h.vis(h.q('[data-bn-number]')) };
        B().back(); await h.frame();
        out.closed = B().asking === null;
        return out;`);
      ok(r2.undocked && r2.askBack && r2.closed, `R1 ${tag}: closed, the calculator gives the ask its place in the box back`);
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
      await h.redo(); out.tookRedo = segs();
      mark(7, 'gB'); await h.frame();
      const ours = segs(); const oursAt = window.__stored.at;
      window.__arrive(state(oursAt, [seg(9, 9, 'gA')], [gA])); await h.frame();
      out.kept = segs() === ours; out.keptSaid = B().message ? B().message.text : ''; out.keptAgain = window.__stored.at > oursAt;
      await h.click('[data-bn-undo]'); out.keptUndo = segs(); out.keptUndoGroups = ids();
      await h.redo(); out.keptRedo = segs() === ours;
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
