/**
 * THE WEIGHT OF THE FIRST LOAD. A build is served by a small server (gzip, as the live site) with a stand-in for the
 * service, and three addresses are opened in the headless browser with an empty profile, always the same way: the
 * processor four times slower, the network of a slow phone (150 ms, 1.6 Mbit/s down).
 *
 *   public     a simple public page (Polish)
 *   sign-in    the sign-in page
 *   workspace  the start of the workspace, signed in (the stand-in knows one invented account)
 *
 * Counted: every request answered until the page stands (and, beside it, until nothing more is asked), the gzip bytes by
 * kind, and the time until the page stands. It fails when the bytes until the page stands pass the fixed limit.
 *
 *   node scripts/app-weight-check.mjs [build folder] [--build=<folder to build into>] [--shots=<folder>] [--json=<file>]
 *
 * Without a build folder it builds into a temporary one first (about two minutes). Nothing is written into docs/.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { findBrowser, launch } from './harness/cdp.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

/*
 * The targets of the order, in kB (1000 bytes) of gzip until the page stands, and the limits the check holds: what the build
 * weighed when the words and the views were first cut (2026-12-29), with a little air. A limit goes DOWN with every cut until it
 * meets its target; it is never raised to let something in. They stand 3 % above what was reached (sign-in: one font file
 * more or less depends on the moment, so it has that much room). Run: `npm run app:weight`.
 */
const TARGET = { public: 500, 'sign-in': 500, workspace: 1000 };
const LIMIT = { public: 463, 'sign-in': 420, workspace: 910 };

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP (no browser)'); process.exit(0); }
  console.error('FAIL no browser (NO_BROWSER=1 to skip)');
  process.exit(1);
}

let dir = args.find((a) => !a.startsWith('--'));
let made = null;
if (dir === undefined) {
  dir = flag('build') ?? (made = mkdtempSync(join(tmpdir(), 'app-weight-')));
  console.log(`building into ${dir} …`);
  const built = spawnSync(process.execPath, [join(HERE, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', resolve(dir), '--emptyOutDir', '--logLevel', 'error'], { cwd: HERE, stdio: 'inherit' });
  if (built.status !== 0) { console.error('FAIL the build'); process.exit(1); }
}
dir = resolve(dir);
if (!existsSync(join(dir, 'index.html'))) { console.error(`FAIL no build in ${dir}`); process.exit(1); }

/* -- The stand-in for the service: invented content only ---------------------------------------------------------------- */

const ACCOUNT = '01900000-0000-7000-8000-000000000001';
const ROLE = '01900000-0000-7000-8000-000000000002';
const part = (n, kind, config, row) => ({ id: `01900000-0000-7000-8000-0000000001${String(n).padStart(2, '0')}`, moduleId: null, kind, layout: JSON.stringify({ desktop: { position: { row, col: 1 }, size: { colSpan: 6, rowSpan: 3 } } }), config: JSON.stringify(config) });
const PAGE = {
  path: 'parafia-probna', title: 'Parafia próbna', lead: 'Ogłoszenia i godziny Mszy', updatedAt: '2026-01-01T10:00:00Z', editable: false, mode: 'page', theme: null, menu: null, logic: null,
  parts: [
    part(1, 'text', { title: 'Ogłoszenia', body: 'W niedzielę zbiórka po Mszy.\nSpotkanie w **piątek** o 18:00.' }, 1),
    part(2, 'text', { title: 'Godziny', body: 'Niedziela 8:00, 10:00, 12:00\nDni powszednie 18:00' }, 4)
  ]
};
const who = { accountId: ACCOUNT, loginId: 'proba', masterKeySealed: null, ownMasterSealed: null, ownKeys: false, mayMove: false, keyKeeping: 'tab' };
const desk = { roles: [{ id: ACCOUNT, kind: 'account', isPersonal: true, depth: 0 }, { id: ROLE, kind: 'person', isPersonal: false, depth: 1 }], pages: [], open: [] };

function service(path, signedIn) {
  if (path === '/session') return signedIn ? [200, who] : [401, { error: 'none' }];
  if (path === `/page/${PAGE.path}`) return [200, PAGE];
  if (!signedIn) return [404, { error: 'none' }];
  if (path === '/workspace') return [200, desk];
  return [404, { error: 'none' }];
}

/* -- The server ------------------------------------------------------------------------------------------------------- */

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const zipped = new Map(); // path -> gzip body
const sizes = new Map(); // path -> bytes on the wire
const asked = [];
let signedIn = false;

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = decodeURIComponent(url.pathname);
  if (path.startsWith('/api/')) {
    const [status, body] = req.method === 'GET' ? service(path.slice(4), signedIn) : [404, { error: 'none' }];
    asked.push(`${req.method} ${path.slice(4)} ${status}`);
    const out = gzipSync(JSON.stringify(body));
    sizes.set(path, out.length);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Content-Length': out.length, 'Cache-Control': 'no-store' });
    res.end(out);
    return;
  }
  const file = join(dir, path === '/' ? 'index.html' : path);
  if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  const packed = !/\.(png|woff2|jpg|webp)$/.test(file);
  let out = zipped.get(file);
  if (out === undefined) { const raw = readFileSync(file); out = packed ? gzipSync(raw) : raw; zipped.set(file, out); }
  sizes.set(path === '/' ? '/' : path, out.length);
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': out.length, ...(packed ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'max-age=600' });
  res.end(out);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
/* `localhost`, not 127.0.0.1: the app then asks its service under /api of the same origin, and WebCrypto is there. */
const origin = `http://localhost:${server.address().port}`;

/* -- The three cases ---------------------------------------------------------------------------------------------------- */

const BUSY = `[...document.querySelectorAll('.ui-load:not(.is-leaving), [class*="ui-ph-"], .wk-loading, [aria-busy="true"]:not(.is-leaving)')].some((e) => e.getClientRects().length > 0)`;
const CASES = [
  { name: 'public', hash: `#/${PAGE.path}`, signedIn: false, stands: `document.body.innerText.includes('Spotkanie w') && !(${BUSY})` },
  { name: 'sign-in', hash: '#/workspace', signedIn: false, stands: `document.querySelector('input[type=password]') !== null && !(${BUSY})` },
  { name: 'workspace', hash: '#/workspace', signedIn: true, stands: `document.querySelector('.wk-main h1, .wk-main h2') !== null && !(${BUSY})` }
];

const kindOf = (path) => {
  if (path.startsWith('/api/')) return 'service';
  if (/\/assets\/(bundle-(en|de|pl)|words)[-_.][^/]*\.(js|json)$/.test(path)) return 'texts';
  if (path.endsWith('.js') || path.endsWith('.mjs') || path.endsWith('.wasm')) return 'program';
  if (path.endsWith('.css')) return 'styles';
  if (path.endsWith('.woff2')) return 'fonts';
  return 'other';
};
const KINDS = ['program', 'texts', 'styles', 'fonts', 'other', 'service'];
const sum = (paths) => {
  const out = { requests: paths.length, total: 0 };
  for (const k of KINDS) out[k] = 0;
  for (const p of paths) { const n = sizes.get(p) ?? 0; out[kindOf(p)] += n; out.total += n; }
  return out;
};

const results = {};
const problems = [];
const shots = flag('shots');
if (shots !== undefined) mkdirSync(shots, { recursive: true });
try {
  for (const one of CASES) {
    signedIn = one.signedIn;
    asked.length = 0;
    const api = await launch({ page: join(dir, 'index.html'), width: 390, height: 844, touch: true });
    try {
      await api.send('Network.enable');
      await api.send('Network.setCacheDisabled', { cacheDisabled: false });
      await api.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
      await api.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await api.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        try { localStorage.setItem('recreatio.lang', 'pl'); } catch {}
        performance.setResourceTimingBufferSize(2000);
        const look = () => {
          try { if (document.body && (${one.stands})) { window.__stands ??= performance.now(); return; } } catch {}
          setTimeout(look, 50);
        };
        look();` });
      await api.send('Page.navigate', { url: `${origin}/${one.hash}` });
      const stood = await api.until('window.__stands !== undefined', 60000);
      /* Idle: nothing new asked for two seconds. */
      let had = -1;
      for (let i = 0; i < 40; i += 1) {
        const n = await api.eval(`performance.getEntriesByType('resource').length`);
        if (n === had) break;
        had = n;
        await api.sleep(2000);
      }
      const seen = JSON.parse(await api.eval(`JSON.stringify({ stands: window.__stands ?? null, all: performance.getEntriesByType('resource').map((e) => [new URL(e.name).pathname, e.responseEnd]) })`));
      const before = ['/', ...seen.all.filter(([, end]) => seen.stands !== null && end <= seen.stands).map(([p]) => p)];
      const all = ['/', ...seen.all.map(([p]) => p)];
      results[one.name] = { stands: stood ? Math.round(seen.stands) : null, until: sum(before), idle: sum(all), files: before, later: all.filter((p) => !before.includes(p)), service: [...asked] };
      if (!stood) problems.push(`${one.name}: the page never stood: ${await api.eval('document.body.innerText.slice(0, 300)')} ${api.problems.slice(0, 3).join(' | ')}`);
      if (api.problems.some((p) => p.startsWith('exception'))) problems.push(`${one.name}: ${api.problems.find((p) => p.startsWith('exception'))}`);
      /* A text asked for before its words were there (`core/i18n.tsx` notes them): none may be. */
      const misses = JSON.parse(await api.eval(`JSON.stringify([...(window.__recreatioMisses ?? [])])`));
      if (misses.length > 0) problems.push(`${one.name}: keys without words: ${misses.slice(0, 12).join(', ')}`);
      if (shots !== undefined) await api.shot(join(shots, `${one.name}.png`));
    } finally {
      await api.close();
    }
  }
} finally {
  server.close();
  if (made !== null) rmSync(made, { recursive: true, force: true });
}

const kb = (n) => (n / 1000).toFixed(0).padStart(5);
console.log(`\ngzip kB          req  total ${KINDS.map((k) => k.padStart(8)).join('')}   stands (4× CPU, slow network)`);
for (const [name, r] of Object.entries(results)) {
  for (const [label, x] of [['until it stands', r.until], ['until idle', r.idle]]) {
    console.log(`${(label === 'until idle' ? '  until idle' : name).padEnd(14)} ${String(x.requests).padStart(5)}  ${kb(x.total)} ${KINDS.map((k) => `   ${kb(x[k])}`).join('')}${label === 'until it stands' ? `   ${r.stands === null ? 'never' : `${(r.stands / 1000).toFixed(1)} s`}` : ''}`);
  }
}
console.log('');
if (flag('json') !== undefined) writeFileSync(flag('json'), JSON.stringify(results, null, 2));

let failed = problems.length;
for (const p of problems) console.error(`FAIL ${p}`);
for (const [name, r] of Object.entries(results)) {
  const ok = r.until.total <= LIMIT[name] * 1000;
  if (!ok) failed += 1;
  console[ok ? 'log' : 'error'](`${ok ? 'ok  ' : 'FAIL'} ${name}: ${(r.until.total / 1000).toFixed(0)} kB, limit ${LIMIT[name]} kB (target ${TARGET[name]} kB${r.until.total <= TARGET[name] * 1000 ? ', met' : ''})`);
}
process.exit(failed === 0 ? 0 : 1);
