/**
 * THE REAL APP IN A HEADLESS BROWSER (documentation/orbis): website (vite dev) + local service + LocalDB.
 * Not part of `app:check` (needs a browser and a running service).
 *
 * The local service is NOT started here: start it by hand first, in the background, against LocalDB only (the one
 * command the LocalDB-only hook allows), listening on the address in ORBIS_API.
 *
 *   node scripts/orbis-drive.mjs register [name]      test account + area, kept in drive.json
 *   node scripts/orbis-drive.mjs page [name]          the same, and the account leads a page (full menu)
 *   node scripts/orbis-drive.mjs shots '#/workspace' '#/workspace/cogita/lexicon' [--lang=de] [--theme=dark]
 *        [--width=390] [--height=844] [--orbis] [--prefix=x-] [--full]
 *
 * Environment: ORBIS_SCRATCH (drive.json, shots/, vite cache), ORBIS_APP (the `frontend` folder whose website is shown),
 * ORBIS_API (default http://localhost:50981), ORBIS_SITE_PORT (default 5191), ORBIS_SQL and ORBIS_DB (LocalDB instance and database).
 *
 * As a module: start, registerOnce, pageOnce, signIn, open, shot, click, type, evaluate, waitFor, settle, errors, blocked, stop.
 * The browser can reach nothing but this computer (a dead proxy for every other address, and a recorded abort).
 */

import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRATCH = resolve(process.env.ORBIS_SCRATCH ?? 'C:/Users/AKM.LAPTOP-AKM/AppData/Local/Temp/claude/s/147349959165/scratchpad');
const APP = resolve(process.env.ORBIS_APP ?? join(HERE, '..'));
const API = process.env.ORBIS_API ?? 'http://localhost:50981';
const PORT = Number(process.env.ORBIS_SITE_PORT ?? 5191);
const SITE = `http://localhost:${PORT}`;
const DATA = join(SCRATCH, 'drive.json');
const SHOTS = join(SCRATCH, 'shots');

const local = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
if (!local(API)) throw new Error(`orbis-drive refuses: the service address is not localhost (${API})`);

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let server = null;
let browser = null;
let page = null;
let problems = [];
let outside = [];
let asked = [];
const inflight = new Map();
let quietSince = Date.now();

async function startSite() {
  /* Another run may already serve the site: it is used, and left running. */
  try { if ((await fetch(SITE, { signal: AbortSignal.timeout(2000) })).ok) return; } catch { /* none */ }
  process.env.VITE_APP_API_ORIGIN = API;
  delete process.env.VITE_APP_API;
  const vite = await import(pathToFileURL(join(APP, 'node_modules/vite/dist/node/index.js')).href);
  const was = process.cwd();
  process.chdir(APP);
  server = await vite.createServer({
    root: APP, configFile: join(APP, 'vite.config.ts'), cacheDir: join(SCRATCH, 'vite-cache'), logLevel: 'error',
    server: { port: PORT, strictPort: true, hmr: false, host: 'localhost' }
  });
  await server.listen();
  process.chdir(was);
  const target = server.config.server.proxy?.['/api']?.target;
  if (target === undefined || !local(target)) { await server.close(); throw new Error(`orbis-drive refuses: the website would talk to ${target}`); }
}

export async function start({ width = 1366, height = 860, lang = 'en', theme = 'light', orbis = false, app = true } = {}) {
  try {
    const health = await fetch(`${API}/health`, { signal: AbortSignal.timeout(5000) });
    if (!health.ok) throw new Error(`status ${health.status}`);
  } catch (e) { throw new Error(`The service does not answer at ${API} (start it first, see the head of this file): ${e.message}`); }
  if (app) await startSite();
  await mkdir(SHOTS, { recursive: true });
  const { Browser } = await import(pathToFileURL(join(APP, 'mcp/cdp.mjs')).href);
  /* Every address but this computer goes to a proxy that is not there (loopback never uses a proxy). */
  process.env.RECREATIO_PREVIEW_BROWSER_ARGS = '--proxy-server=127.0.0.1:9';
  browser = await Browser.launch();
  problems = []; outside = []; asked = []; inflight.clear();
  how = { width, height, lang, theme, orbis };
  await readyPage();
}

let how = null;
async function readyPage() {
  const { width, height, lang, theme, orbis } = how, phone = width < 700;
  page = await browser.newPage({ width, height, mobile: phone, dark: theme === 'dark' });

  const on = (method, handler) => page.listeners.set(method, [...(page.listeners.get(method) ?? []), handler]);
  const note = (kind, text) => problems.push({ kind, text, at: currentHash });
  on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') note('console', p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 500)); });
  on('Runtime.exceptionThrown', (p) => note('exception', (p.exceptionDetails.exception?.description ?? p.exceptionDetails.text ?? '').slice(0, 600)));
  on('Network.webSocketCreated', (p) => asked.push({ method: 'WS', url: p.url, body: '' }));
  /* What the left document still asked never says that it ended. */
  on('Runtime.executionContextsCleared', () => { inflight.clear(); quietSince = Date.now(); });
  on('Network.requestWillBeSent', (p) => { asked.push({ method: p.request.method, url: p.request.url, body: p.request.postData ?? '' }); inflight.set(p.requestId, p.request.url); quietSince = Date.now(); });
  on('Network.responseReceived', (p) => { if (p.response.status >= 400) note('http', `${p.response.status} ${p.response.url}`); });
  const done = (p) => { inflight.delete(p.requestId); quietSince = Date.now(); };
  on('Network.loadingFinished', done);
  on('Network.loadingFailed', (p) => { if (!p.canceled && p.errorText !== 'net::ERR_BLOCKED_BY_CLIENT') note('failed', `${p.errorText} ${inflight.get(p.requestId) ?? ''}`); done(p); });
  on('Fetch.requestPaused', (p) => {
    const url = p.request.url;
    const fine = /^(data|blob|about):/.test(url) || local(url);
    if (!fine) outside.push(url);
    page.send(fine ? 'Fetch.continueRequest' : 'Fetch.failRequest', fine ? { requestId: p.requestId } : { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  await page.send('Network.enable');
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

  const stored = {
    'recreatio.lang': lang,
    'recreatio.look': JSON.stringify({ mode: theme === 'dark' ? 'dark' : 'light', scheme: 'sand', hue: 210, tint: 1, contrast: 'normal', text: 'md', corners: 'normal' }),
    'recreatio.orbis': orbis ? 'on' : null
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { try {
      for (const [k, v] of Object.entries(${JSON.stringify(stored)})) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
      localStorage.setItem('recreatio.lang.at', JSON.stringify({ app: Date.now() }));
    } catch {}
    /* The terms of use hold since 2027-01-01: whoever writes for the first time reads them and accepts. So do the invented people here. */
    new MutationObserver(() => { const yes = document.querySelector('[data-agree-yes]:not([data-pressed])'); if (yes) { yes.dataset.pressed = ''; setTimeout(() => yes.click(), 50); } }).observe(document, { childList: true, subtree: true });
    })()`
  });
}

let currentHash = '';

export const evaluate = (expression) => page.evaluate(expression);

export async function waitFor(expression, timeout = 60000) {
  const from = Date.now();
  while (Date.now() - from < timeout) {
    try { if (await page.evaluate(`!!(${expression})`)) return true; } catch { /* between two documents */ }
    await sleep(150);
  }
  throw new Error(`Not there after ${timeout} ms: ${expression}`);
}

/** Until nothing has been asked for a moment. */
export async function settle(quiet = 900, timeout = 60000) {
  const from = Date.now(), before = asked.length;
  quietSince = Math.max(quietSince, Date.now());
  while (Date.now() - from < timeout) {
    const pending = [...inflight.values()].filter((url) => !/\/hub|\/api\/.*negotiate|^wss?:/.test(url));
    if (pending.length === 0 && Date.now() - quietSince >= quiet) return;
    await sleep(150);
  }
  console.log(`     not quiet after ${timeout} ms: ${asked.length - before} asked meanwhile; open: ${[...new Set(inflight.values())].slice(0, 5).join(' ')}`);
}

/** Closes the tab and opens a new one in the same browser: what the browser keeps stays, what the tab kept goes. */
export async function otherTab() {
  const old = page;
  await readyPage();
  await old.close();
  inflight.clear();
}

export async function open(hash) {
  currentHash = hash;
  const inside = await page.evaluate(`location.origin === ${JSON.stringify(SITE)}`);
  if (inside) await page.evaluate(`location.hash = ${JSON.stringify(hash)}; 0`);
  else await page.navigate(`${SITE}/${hash}`);
  await settle();
}

const finder = (target) => typeof target === 'string'
  ? `document.querySelector(${JSON.stringify(target)})`
  : `[...document.querySelectorAll(${JSON.stringify(target.selector ?? 'button,a,summary,[role=button],[role=menuitem]')})].find((e) => e.textContent.trim() === ${JSON.stringify(target.text)} && e.getClientRects().length > 0)`;

/** A CSS selector, or `{ text, selector? }`. A real pointer click in the middle of the element. */
export async function click(target, timeout = 30000) {
  await waitFor(finder(target), timeout);
  const at = await page.evaluate(`(() => { const e = ${finder(target)}; e.scrollIntoView({ block: 'center', inline: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  }
  await sleep(150);
}

export async function type(target, text) {
  await click(target);
  await page.evaluate(`(() => { const e = document.activeElement; if (e && e.select) e.select(); return 0; })()`);
  await page.send('Input.insertText', { text });
  await sleep(100);
}

export async function press(key, modifiers = 0) {
  const code = key.length === 1 ? `Key${key.toUpperCase()}` : key;
  const vk = { Escape: 27, Enter: 13, Tab: 9 }[key] ?? key.toUpperCase().charCodeAt(0);
  for (const t of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type: t, key, code, modifiers, windowsVirtualKeyCode: vk });
  await sleep(150);
}

export async function shot(name, { full = false } = {}) {
  await mkdir(SHOTS, { recursive: true });
  const file = join(SHOTS, `${name.replace(/[^\w.-]+/g, '_')}.png`);
  await writeFile(file, await page.screenshot({ beyond: full }));
  return file;
}

const read = async () => (existsSync(DATA) ? JSON.parse(await readFile(DATA, 'utf8')) : {});

/** Creates the test account (and its first person) and one area through the real pages, once; kept in drive.json. */
export async function registerOnce(name = 'main') {
  const all = await read();
  const have = all.accounts?.[name];
  if (have?.area !== undefined) return have;
  const account = have ?? { login: `orbis-${name}-${randomBytes(3).toString('hex')}`, password: randomBytes(12).toString('base64url'), person: 'Test Lantern' };
  if (have === undefined) {
    await open('#/workspace');
    await waitFor(`document.querySelector('.wk-signin .wk-swap .wk-link-btn')`);
    await click('.wk-signin .wk-swap .wk-link-btn');
    await type('input[autocomplete="username"]', account.login);
    await type('input[autocomplete="new-password"]', account.password);
    await type('input[autocomplete="nickname"]', account.person);
    await click('.wk-signin-go');
    await waitFor(`document.querySelector('.wk-app')`, 180000);
    all.accounts = { ...all.accounts, [name]: account };
    await writeFile(DATA, JSON.stringify(all, null, 2));
  } else {
    await signIn(account);
  }
  await settle(1500);
  await open('#/workspace/areas/new');
  await type('.wk-form input', 'Quiet Meadow School');
  await waitFor(`!document.querySelector('.wk-form button[type="submit"]').disabled`);
  await click('.wk-form button[type="submit"]');
  await settle(2500, 120000);
  account.area = 'Quiet Meadow School';
  all.accounts = { ...all.accounts, [name]: account };
  await writeFile(DATA, JSON.stringify(all, null, 2));
  return account;
}

/**
 * The account leads one page, so that the menu shows everything (without one it hides Bibliotheca, Scriptorium and
 * Cantorium). The address and its code are seeded in the LOCAL test database only, then taken over through the real form.
 */
export async function pageOnce(name = 'full') {
  const account = await registerOnce(name);
  await signIn(account);
  if (account.page !== undefined) return account;
  const path = `zz-orbis-${randomBytes(4).toString('hex')}`;
  const code = randomBytes(9).toString('hex');
  const hash = createHash('sha256').update(code, 'utf8').digest('hex');
  execFileSync('sqlcmd', ['-S', `(localdb)\\${process.env.ORBIS_SQL ?? 'rcorbis'}`, '-d', process.env.ORBIS_DB ?? 'rc_orbis', '-b', '-I', '-Q',
    `INSERT INTO app.slug (id, path, claim_code_sha256, created_at) VALUES (NEWID(), N'${path}', 0x${hash}, SYSDATETIMEOFFSET());`], { stdio: 'pipe' });
  await open('#/workspace/pages');
  await click('details.wk-fold summary');
  await type('details.wk-fold form label:nth-of-type(1) input', path);
  await type('details.wk-fold form label:nth-of-type(2) input', code);
  await waitFor(`!document.querySelector('details.wk-fold button[type="submit"]').disabled`);
  await click('details.wk-fold button[type="submit"]');
  await waitFor(`document.querySelector('details.wk-fold .wk-done') || document.querySelector('[data-page="${path}"]')`);
  account.page = path;
  const all = await read();
  all.accounts[name] = account;
  await writeFile(DATA, JSON.stringify(all, null, 2));
  return account;
}

export async function signIn(account) {
  const who = typeof account === 'object' ? account : (await read()).accounts?.[account ?? 'main'];
  if (who === undefined) throw new Error('No such account: registerOnce first');
  await open('#/workspace');
  await waitFor(`document.querySelector('.wk-signin') || document.querySelector('.wk-app')`);
  if (await page.evaluate(`!!document.querySelector('.wk-app')`)) return;
  await type('input[autocomplete="username"]', who.login);
  await type('input[autocomplete="current-password"]', who.password);
  await click('.wk-signin-go');
  await waitFor(`document.querySelector('.wk-app')`, 120000);
  await settle(1200);
}

/** Console errors, exceptions, answers of 400 and more, failed requests — with the address that was open. */
export function errors({ clear = false } = {}) {
  const out = [...problems];
  if (clear) problems.length = 0;
  return out;
}
/** Every request to the service since the start, or since the last `clear`: method, address, what was sent. The files of the website are left out. */
export function requests({ clear = false } = {}) {
  const out = asked.filter((r) => r.method !== 'GET' || /\/api\/|^wss?:/.test(r.url));
  if (clear) asked.length = 0;
  return out;
}
/** Requests to other computers, all aborted. */
export const blocked = () => [...outside];
export const send = (method, params) => page.send(method, params);

export async function stop() {
  if (browser !== null) await browser.close();
  if (server !== null) await server.close();
  browser = null; server = null; page = null;
}

/* -- Command line ------------------------------------------------------------------------------------------------------------ */

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
  const [command, ...rest] = args.filter((a) => !a.startsWith('--'));
  if (command !== 'shots' && command !== 'register' && command !== 'page') {
    console.log('usage: node orbis-drive.mjs register [name] | page [name] | shots <hash…> [--lang=en|de|pl] [--theme=light|dark] [--width=] [--height=] [--orbis] [--prefix=] [--full] [--account=main]');
    process.exit(2);
  }
  try {
    await start({ width: Number(flag('width', 1366)), height: Number(flag('height', 860)), lang: flag('lang', 'en'), theme: flag('theme', 'light'), orbis: args.includes('--orbis') });
    if (command === 'page') {
      const account = await pageOnce(rest[0] ?? 'full');
      console.log(`account ${account.login} leads the page ${account.page}`);
    } else if (command === 'register') {
      const account = await registerOnce(rest[0] ?? 'main');
      console.log(`account ${account.login} with area "${account.area}" kept in ${DATA}`);
    } else {
      const account = await registerOnce(flag('account', 'main'));
      await signIn(account);
      errors({ clear: true });
      /* Git Bash turns an argument `#/…` into `#C:/…/Git/…`: put it back. */
      for (const hash of rest.map((h) => h.replace(/^#[A-Za-z]:\/.*?\/Git(?=\/)/, '#'))) {
        await open(hash);
        console.log(hash, '->', await shot(`${flag('prefix', '')}${hash.replace(/^#\//, '')}`, { full: args.includes('--full') }));
      }
    }
    for (const e of errors()) console.log('PROBLEM', e.at, e.kind, e.text);
    for (const u of blocked()) console.log('BLOCKED', u);
  } finally {
    await stop();
  }
  process.exit(0);
}
