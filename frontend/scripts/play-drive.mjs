/**
 * 2026-12-21 — DIE VORBEREITETE SITZUNG IM ECHTEN BROWSER (`cogita-play`), gegen einen Dienst mit einer PRIVATEN Datenbank (LocalDB,
 * nie die echte), in der die Zeilen aus `scripts/fixtures/play-seed.sql` stehen:
 * <code>
 *   1  allein: Fragen, Zeit, Punkte (auch halbe), das Ergebnis, noch einmal
 *   2  eine Gruppe ohne Konto: QR und Code, ein zweites Gerät mit dem Link, eines mit dem Code, der Gastgeber spielt mit; Start,
 *      Fragen, Aufdecken, Ergebnis
 *   3  der Gastgeber lädt neu und ist wieder drin; ein neues Spiel → neuer Code, das alte Gerät sieht das Ende
 *   4  beenden und löschen; auf einem Telefon läuft nichts über den Rand
 *   5  das Rennen
 *   6  der Editor schreibt die Einstellungen
 *   7  a bad line (2026-12-21): a phone without contact answers, goes on by itself and is counted afterwards; a pause waits for it
 *   8  (2026-12-21) a live session as one of the ways of learning (`cogita-choose`): alone every answer counts for the learner, a
 *      group can be invited; the editor: single towers, several, a region's towers, single questions
 * </code>
 *   PLAY_ONLY=ways: nur Teil 8.
 *   PLAY_API=http://localhost:50940 node scripts/play-drive.mjs [bilder-ordner]
 * Nicht Teil von `app:check` (braucht Browser, Dienst und Datenbank).
 */
import { build } from 'esbuild';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { Browser } from '../mcp/cdp.mjs';
import { readLang } from './i18n-node.mjs';

const api = new URL(process.env.PLAY_API ?? 'http://localhost:50940');
if (!['localhost', '127.0.0.1'].includes(api.hostname)) throw new Error('PLAY_API must be a local service');
const shots = process.argv[2] ?? null;
if (shots !== null) await mkdir(shots, { recursive: true });
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const work = await mkdtemp(join(tmpdir(), 'play-drive-'));
const out = join(work, 'out');
const LIB = 'a0000000-0000-4000-8000-000000000002';
const MODULE = 'a0000000-0000-4000-8000-000000000011';
const WAYS = 'a0000000-0000-4000-8000-000000000013';

const q = (ref, data) => ({ ref: `@p/${ref}`, kinds: ['question'], data });
const line1 = [{ key: 'n', label: 'N', type: 'line' }];
const tower = (ref, n, r) => ({ ref: `@p/${ref}`, kinds: ['@p/k/t'], data: { n, r: `@p/${r}` } });
const base = { format: 'recreatio.cogita.course', version: 1, name: 'Play drive', kinds: [{ ref: '@p/k/r', name: 'Region', label: '{n}', fields: line1 }, { ref: '@p/k/t', name: 'Tower', label: '{n}', fields: [...line1, { key: 'r', label: 'R', type: 'ref', of: ['@p/k/r'], part: 'up' }] }], views: [{ ref: '@p/map', name: 'Map', mode: 'landscape', steps: [{ type: 'source.kind', config: { kind: '@p/k/t' } }], landscape: { style: 'world' } }], entities: [
  { ref: '@p/r1', kinds: ['@p/k/r'], data: { n: 'Numbers' } }, { ref: '@p/r2', kinds: ['@p/k/r'], data: { n: 'Nature' } },
  tower('t1', 'Sums', 'r1'), tower('t2', 'Even', 'r1'), tower('t3', 'Water', 'r2'),
  q('one', { about: ['@p/t1'], form: 'one', prompt: 'Two and two?', options: ['4', '5', '6'], correct: [0] }),
  q('many', { about: ['@p/t2'], form: 'many', prompt: 'Which are even?', options: ['2', '4', '5', '7'], correct: [0, 1] }),
  q('true', { about: ['@p/t3'], form: 'truefalse', prompt: 'Is water wet?', value: true })
] };

await writeFile(join(work, 'entry.tsx'), `
import { createElement as h, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Play } from '${app}pages/parts/playViews';
import { PlayEditor } from '${app}pages/parts/playEditor';
import { playRead } from '${app}pages/parts/play';
import { ChooseBody } from '${app}pages/parts/chooseViews';
import { ChooseEditor } from '${app}pages/parts/chooseEditor';
import { chooseRead } from '${app}pages/parts/choose';
import { partSize } from '${app}pages/part';
import { memoryBase } from '${app}cogita/memoryBase';
import { ContestJoinPage } from '${app}cogita/contest/ContestPlay';
import { CogitaContext } from '${app}cogita/ui';
import { registerLang, setAppLang } from '${app}core/i18n';
import { UiHosts } from '${app}ui/dialogs';
import '${app}app.css';
import '${app}ui/ui.css';
import '${app}cogita/cogita.css';
registerLang('en', ${JSON.stringify(await readLang('en'))});
setAppLang('en', false);
/* Dieselben Kennungen bei jedem Laden, wie eine gespeicherte Baza sie hat. */
const real = crypto.getRandomValues.bind(crypto); const Then = Date; let n = 7;
crypto.getRandomValues = (a) => { for (let i = 0; i < a.length; i += 1) { n = (n * 1103515245 + 12345) % 2147483648; a[i] = n >> 16; } return a; };
globalThis.Date = class extends Then { constructor(...a) { super(...(a.length > 0 ? a : [1766300000000])); } };
const made = await memoryBase(${JSON.stringify(base)}, { libraryId: '${LIB}' });
crypto.getRandomValues = real; globalThis.Date = Then;
if ('error' in made) { document.body.textContent = 'BASE ERROR ' + made.error; throw new Error(made.error); }
const lib = made.lib;
globalThis.__lib = lib;
const cg = { lib, name: 'P', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' };
const RULES = JSON.stringify({ roundTimer: { enabled: true, seconds: 20 }, nextQuestion: { mode: 'manual' } });
const config = playRead({ title: 'Quiz', library: '${LIB}', count: '3', order: 'fixed', change: 'count,seconds', rules: RULES });
function Edit() { const [raw, setRaw] = useState({ library: '${LIB}', seconds: '45' }); window.__raw = raw; return h(PlayEditor, { raw, onSet: (p) => setRaw((w) => ({ ...w, ...p })), ctx: { path: null }, busy: false }); }
const LINE = JSON.stringify({ roundTimer: { enabled: true, seconds: 8 }, nextQuestion: { mode: 'timer', seconds: 4 }, firstAnswerAction: 'none', allAnsweredAction: 'reveal', scoring: { baseCorrect: 1000, firstBonusMode: 'first_correct', firstCorrectBonus: 500, wrongAnswerPenalty: 0, streakBaseBonus: 0 } });
const line = playRead({ title: 'Line', library: '${LIB}', count: '3', order: 'fixed', rules: LINE });
const race = playRead({ title: 'Race', library: '${LIB}', count: '3', order: 'fixed', mode: 'race', minutes: '5' });
/* Ein Lernender, der nur sammelt. */
const said = []; const heard = new Set();
window.__said = said;
const learner = { progress: { positions: new Map(), values: {} }, marks: (k) => said.filter((x) => x.key === k).map((x) => ({ at: x.at, correctness: x.correctness })), subscribe: (f) => { heard.add(f); return () => heard.delete(f); },
  record: (card, correctness, extras) => { said.push({ key: card.key, at: Date.now(), correctness, via: extras.via, given: extras.given }); for (const f of heard) f(); return {}; } };
const ways = chooseRead({ title: 'Ways', library: '${LIB}', items: JSON.stringify(['world', { item: 'session', title: 'Quiz', settings: { towers: ['@p/t1', '@p/t3'], count: 5, order: 'fixed', seconds: 0 } }]) });
function Ways() { const [cards, setCards] = useState(null); useEffect(() => { void lib.cards().then(setCards); }, []); return h(ChooseBody, { config: ways, ctx: { moduleId: '${WAYS}', size: partSize({ colSpan: 6, rowSpan: 3 }) }, lib, cg, learner, cards, line: null }); }
function EditWays() { const [raw, setRaw] = useState({ library: '${LIB}', items: '["world"]' }); window.__raw = raw; return h(ChooseEditor, { raw, onSet: (p) => setRaw((w) => ({ ...w, ...p })), ctx: { path: null }, busy: false }); }
const inner = location.search === '?ways' ? h(Ways) : location.search === '?editways' ? h(EditWays) : location.hash.startsWith('#/zawody') ? h(ContestJoinPage) : location.search === '?edit' ? h(Edit) : h(CogitaContext.Provider, { value: cg }, h(Play, { lib, config: location.search === '?race' ? race : location.search === '?line' ? line : config, moduleId: '${MODULE}' }));
createRoot(document.getElementById('root')).render(h('div', { className: 'wk-root wk-app' }, h('main', { className: 'wk-main' }, h('div', { className: 'wk-card' }, inner)), h(UiHosts)));
`);
const files = ['woff2', 'woff', 'ttf', 'png', 'svg', 'jpg', 'gif', 'webp', 'mp3', 'ogg', 'wav', 'mp4', 'webm', 'wasm'];
await build({
  entryPoints: [join(work, 'entry.tsx')], bundle: true, format: 'esm', splitting: true, platform: 'browser', outdir: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')], jsx: 'automatic', loader: { ...Object.fromEntries(files.map((x) => [`.${x}`, 'file'])), '.worker.ts': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_APP_API: '', BASE_URL: '/' }), 'process.env.NODE_ENV': '"production"' },
  /* Die Editoren öffnen die Baza selbst: hier bekommen sie die aus dem Speicher. */
  plugins: [{ name: 'memory-base', setup: (b) => { b.onLoad({ filter: /cogita[\\/]pageBase\.ts$/ }, async ({ path }) => ({ loader: 'ts', contents: (await readFile(path, 'utf8')).replace('export async function openPageBase(', 'export const openPageBase = async (_id: string): Promise<CogitaLibrary | null> => (globalThis as unknown as { __lib: CogitaLibrary }).__lib;\nasync function openTheReal(') })); } }]
});
await writeFile(join(out, 'index.html'), '<!doctype html><html lang="en" data-mode="light" data-scheme="sand"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="entry.css"></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>');

/* Dieser Server gibt das Bündel und reicht /api (auch den WebSocket) an den Dienst weiter. */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
/* The line of the guest (`localhost`): cut, every request of it breaks and its socket too. */
const guestLine = { cut: false, sockets: new Set() };
const ofGuest = (req) => (req.headers.host ?? '').startsWith('localhost');
const cutGuest = (cut) => { guestLine.cut = cut; if (cut) for (const x of guestLine.sockets) x.destroy(); };
const server = createServer(async (req, res) => {
  const url = req.url ?? '/';
  if (url.startsWith('/api/')) {
    if (guestLine.cut && ofGuest(req)) { req.socket.destroy(); return; }
    const on = request({ host: api.hostname, port: api.port, path: url.slice(4), method: req.method, headers: { ...req.headers, host: api.host } }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
    on.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(on);
    return;
  }
  const p = decodeURIComponent(url.split('?')[0]);
  try { const body = await readFile(join(out, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'Content-Type': TYPES[p === '/' ? '.html' : extname(p)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
server.on('upgrade', (req, socket, head) => {
  if (ofGuest(req)) { if (guestLine.cut) { socket.destroy(); return; } guestLine.sockets.add(socket); socket.on('close', () => guestLine.sockets.delete(socket)); }
  const up = connect(Number(api.port), api.hostname, () => {
    up.write(`${req.method} ${(req.url ?? '').slice(4)} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${k === 'host' ? api.host : v}`).join('\r\n')}\r\n\r\n`);
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
});
await new Promise((ok) => server.listen(0, ok));
/* Zwei Ursprünge = zwei Geräte (eigener Speicher): der Gastgeber und ein Mitspieler. */
const port = server.address().port;
const HOST = `http://127.0.0.1:${port}/`;
const GUEST = `http://localhost:${port}/`;

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const until = async (page, what, expr, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await page.evaluate(`Boolean(${expr})`)) return true; await new Promise((ok) => setTimeout(ok, 100)); }
  throw new Error(`waited for: ${what} — ${(await page.evaluate('document.body.innerText')).replace(/\s+/g, ' ').slice(0, 400)}`);
};
const click = (page, sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (el === null) return false; el.click(); return true; })()`);
const clickText = (page, scope, text) => page.evaluate(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} label`)})].find((b) => (b.innerText || '').trim() === ${JSON.stringify(text)} || (b.innerText || '').trim().split('\\n').pop() === ${JSON.stringify(text)}); if (el === undefined) return false; el.click(); return true; })()`);
const type = (page, sel, value) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const text = (page, sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
const attr = (page, sel, name) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(name)}) ?? null`);
const shot = async (page, name) => { if (shots !== null) await writeFile(join(shots, `${name}.png`), Buffer.from(await page.screenshot({}), 'base64')); };
const over = (page) => page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 || [...document.querySelectorAll('.cg-quiz-stage, .cg-quiz-control, .ct-stage, .ct-device, .ct-lobby, .ct-final')].some((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1)");
const yes = async (page) => { await until(page, 'the question asked', "document.querySelector('[data-ask-yes]')"); await click(page, '[data-ask-yes]'); };

const browser = await Browser.launch({});
const pages = [];
try {
  if (process.env.PLAY_ONLY !== 'ways') {
    /* 1 — allein */
    const host = await browser.newPage({ width: 1280, height: 800 });
    pages.push(host);
    await host.navigate(HOST);
    await until(host, 'the module', "document.querySelector('[data-play-alone]')");
    check('the module says what it is', await text(host, '[data-play-summary]'), '3 questions · 20 s each');
    await shot(host, 'module');
    await click(host, '[data-play-alone]');
    await until(host, 'the first question', "document.querySelector('[data-play-at=\"0\"]')");
    check('alone: right', await clickText(host, '[data-play-at]', '4'), true);
    await until(host, 'the points', "document.querySelector('[data-play-gain]')");
    const first = Number(await attr(host, '[data-play-gain]', 'data-play-gain'));
    check('alone: a right answer brings points (base, speed, series)', first >= 1000, true);
    await shot(host, 'alone-answer');
    await click(host, '[data-play-next]');
    await until(host, 'question 2', "document.querySelector('[data-play-at=\"1\"]')");
    await clickText(host, '[data-play-at]', '2');
    await clickText(host, '[data-play-at]', 'Check');
    await until(host, 'half points', "document.querySelector('[data-play-gain]')");
    const half = Number(await attr(host, '[data-play-gain]', 'data-play-gain'));
    check('alone: half right — its half of the points, minus half of the penalty (500 − 250, plus half of the speed)', half >= 250 && half <= 500, true);
    await click(host, '[data-play-next]');
    await until(host, 'question 3', "document.querySelector('[data-play-at=\"2\"]')");
    await host.evaluate("[...document.querySelectorAll('[data-play-at] button')].find((b) => /true|yes/i.test(b.innerText))?.click()");
    await until(host, 'the third result', "document.querySelector('[data-play-gain]')");
    await click(host, '[data-play-next]');
    await until(host, 'the end', "document.querySelector('[data-play-result]')");
    check('alone: the result adds up', Number(await attr(host, '[data-play-result]', 'data-play-result')) > first + half, true);
    await shot(host, 'alone-end');
    await click(host, '[data-play-again]');
    check('alone: once more from the first question', await until(host, 'again', "document.querySelector('[data-play-at=\"0\"]')"), true);
    await click(host, '[data-stage-back]');

    /* 2 — die Gruppe */
    await until(host, 'back on the page', "document.querySelector('[data-play-group]') && !document.querySelector('.wk-fullframe')");
    await click(host, '[data-play-group]');
    await until(host, 'the lobby with QR', "document.querySelector('[data-group-play=\"lobby\"] .ct-qr svg, [data-group-play=\"lobby\"] .ct-qr canvas, [data-group-play=\"lobby\"] .ct-qr img') && document.querySelector('[data-group-decides=\"true\"]')");
    const code = await text(host, '.ct-code');
    const link = await attr(host, '[data-group-copy]', 'data-group-copy');
    check('group: a code of six, the time left, no start without people', [code?.length, Number(await attr(host, '[data-group-left]', 'data-group-left')) > 7100, await host.evaluate("document.querySelector('[data-group-cmd=\"start\"]').disabled")], [6, true, true]);
    await shot(host, 'group-lobby');

    const guest = await browser.newPage({ width: 400, height: 800, mobile: true });
    pages.push(guest);
    await guest.navigate(link.replace('127.0.0.1', 'localhost'));
    await until(guest, 'the join form', "document.querySelector('[data-contest-name]')");
    await type(guest, '[data-contest-name]', 'Ala');
    await click(guest, '[data-contest-join-btn]');
    await until(guest, 'joined', "document.querySelector('[data-contest-play=\"lobby\"]')");
    /* Der Gastgeber spielt auf demselben Gerät mit. */
    await clickText(host, '.cg-quiz-control', 'I play too');
    await until(host, 'the own device', "document.querySelector('.cg-quiz-mine [data-contest-name]')");
    await type(host, '.cg-quiz-mine [data-contest-name]', 'Host');
    await click(host, '.cg-quiz-mine [data-contest-join-btn]');
    await until(host, 'the host joined', "document.querySelector('.cg-quiz-mine [data-contest-play]')");
    await clickText(host, '.cg-quiz-control', 'Screen');
    await until(host, 'both names', "document.querySelectorAll('.ct-names li').length === 2");
    await click(host, '[data-group-cmd="start"]');
    await until(guest, 'question 1 on the phone', "document.querySelector('[data-contest-q=\"0\"] button')", 25000);
    await shot(guest, 'guest-question');
    await shot(host, 'group-question');
    check('phone: nothing over the edge', await over(guest), false);
    await clickText(guest, '[data-contest-q="0"]', '4');
    await clickText(host, '.cg-quiz-control', 'I play too');
    await until(host, 'the question for the host', "document.querySelector('.cg-quiz-mine [data-contest-q=\"0\"] button')");
    await shot(host, 'group-mine');
    await clickText(host, '.cg-quiz-mine [data-contest-q="0"]', '5');
    check('all answered → revealed by itself', await until(guest, 'the result', "document.querySelector('[data-contest-result=\"right\"]')"), true);
    check('the host was wrong and pays for it', await until(host, 'the host result', "document.querySelector('.cg-quiz-mine [data-contest-result=\"wrong\"]')"), true);
    await until(host, 'the penalty', "/500/.test(document.querySelector('.cg-quiz-mine .ct-result-points')?.innerText ?? '')");
    await clickText(host, '.cg-quiz-control', 'Screen');
    await shot(host, 'group-reveal');

    /* 3 — der Gastgeber lädt neu */
    await host.navigate(`${HOST}?again`);
    await until(host, 'the module after the reload', "document.querySelector('[data-play-return]')");
    await shot(host, 'module-running');
    await click(host, '[data-play-return]');
    await until(host, 'back in the game, deciding again', "document.querySelector('[data-group-play=\"reveal\"][data-group-decides=\"true\"]')");
    await click(host, '[data-group-cmd="next"]');
    await until(guest, 'question 2', "document.querySelector('[data-contest-q=\"1\"] button')", 20000);
    await clickText(guest, '[data-contest-q="1"]', '2');
    await guest.evaluate("[...document.querySelectorAll('[data-contest-q=\"1\"] button')].find((b) => /send|check|done|ok/i.test(b.innerText))?.click()");
    await until(host, 'the answer arrived on the screen', "document.querySelector('[data-group-cmd=\"reveal\"]') && /1 of 2/.test(document.querySelector('.cg-quiz-screen').innerText)");
    await click(host, '[data-group-cmd="reveal"]');
    await until(guest, 'half right', "document.querySelector('[data-contest-result=\"partly\"]')");
    check('group: a partly right answer brings points', Number((await text(guest, '.ct-result-points'))?.replace(/[^-\d]/g, '') ?? 0) > 0, true);
    await shot(guest, 'guest-partly');

    await click(host, '[data-group-new]');
    await yes(host);
    check('a new game: a new code', await until(host, 'a new code', `document.querySelector('.ct-code') && document.querySelector('.ct-code').innerText !== ${JSON.stringify(code)}`), true);
    check('the old one is over at once on the phone', await until(guest, 'over', "document.querySelector('[data-contest-over]')", 8000), true);
    await shot(guest, 'guest-over');
    await guest.navigate(`${GUEST}?code#/zawody`);
    await until(guest, 'the code form', "document.querySelector('[data-contest-code-input]')");
    await type(guest, '[data-contest-code-input]', code);
    await click(guest, '[data-contest-code-form] button[type=submit]');
    check('the old code opens nothing', await until(guest, 'refused', "document.querySelector('[data-contest-code-form] .wk-error')"), true);
    const fresh = await text(host, '.ct-code');
    await type(guest, '[data-contest-code-input]', fresh);
    await click(guest, '[data-contest-code-form] button[type=submit]');
    await until(guest, 'the new one by code', "document.querySelector('[data-contest-name]')");
    await type(guest, '[data-contest-name]', 'Ala');
    await click(guest, '[data-contest-join-btn]');
    check('by code: the key arrives from the screen', await until(guest, 'the lobby', "document.querySelector('[data-contest-play=\"lobby\"]')"), true);

    /* 4 — ein Telefon als Gastgeber, dann Schluss */
    await host.setViewport({ width: 400, height: 800, mobile: true });
    await new Promise((ok) => setTimeout(ok, 400));
    await shot(host, 'group-phone-lobby');
    check('the host on a phone: nothing over the edge, the controls visible', [await over(host), await host.evaluate("document.querySelector('[data-group-cmd=\"start\"]').getBoundingClientRect().bottom <= innerHeight")], [false, true]);
    /* 4b — 2026-12-23: Ala's phone is gone; the host opens a QR only for her, a new device scans it and plays on as Ala. */
    await host.evaluate("[...document.querySelectorAll('.cg-quiz-control button')].find((b) => /People/.test(b.innerText))?.click()");
    await until(host, 'the people', "document.querySelector('[data-contest-rejoin]')");
    await click(host, '[data-contest-rejoin]');
    await until(host, 'the QR for Ala', "document.querySelector('[data-contest-rejoin-qr]')");
    const back = await attr(host, '[data-contest-rejoin-qr]', 'data-contest-rejoin-qr');
    await shot(host, 'rejoin-dialog');
    const third = await browser.newPage({ width: 400, height: 800, mobile: true });
    pages.push(third);
    /* Its own address = its own storage: a device that never saw this game. */
    await third.navigate(back.replace('127.0.0.1', '[::1]'));
    check('rejoin: the new device is Ala at once, without a form', await until(third, 'the lobby as Ala', "document.querySelector('[data-contest-play=\"lobby\"]') && /Ala/.test(document.body.innerText) && !document.querySelector('[data-contest-name]')", 20000), true);
    check('rejoin: the host sees that Ala is back; she is still one person, the device under her name', [await until(host, 'back', "document.querySelector('[data-contest-rejoin-dialog=\"back\"]')"), await host.evaluate("/People \\(1\\)/.test(document.querySelector('.cg-quiz-control').innerText) && /Ala plays as Ala/.test(document.body.innerText)")], [true, true]);
    await shot(host, 'rejoin-back');
    const fourth = await browser.newPage({ width: 400, height: 800, mobile: true });
    pages.push(fourth);
    await fourth.navigate(back);
    check('rejoin: the same QR a second time is refused — the name form with a note', await until(fourth, 'refused', "document.querySelector('[data-contest-rejoin-lost]') && document.querySelector('[data-contest-name]')", 20000), true);
    await shot(fourth, 'rejoin-lost');
    await host.evaluate("[...document.querySelectorAll('[role=dialog] button')].find((b) => /^Close$/.test(b.innerText.trim()))?.click()");
    await host.evaluate("[...document.querySelectorAll('.cg-quiz-control button')].find((b) => /Screen/.test(b.innerText))?.click()");
    await click(host, '[data-group-cmd="start"]');
    await until(guest, 'question on the phone', "document.querySelector('[data-contest-q=\"0\"] button')", 25000);
    check('the question on the phone of the host: nothing over the edge', await over(host), false);
    await until(third, 'the question on the new device', "document.querySelector('[data-contest-q=\"0\"] button')", 15000);
    await clickText(third, '[data-contest-q="0"]', '4');
    check('rejoin: the answer of the new device counts for Ala', await until(host, 'answered', "/1 of 1/.test(document.querySelector('.cg-quiz-screen')?.innerText ?? '') || document.querySelector('[data-group-play=\"reveal\"]')", 15000), true);
    await shot(host, 'group-phone-question');

    await click(host, '[data-contest-pause]');
    await until(host, 'the pause', "document.querySelector('[data-contest-resume]')");
    await shot(host, 'group-phone-pause');
    check('a pause: its curtain leaves the controls free', await host.evaluate("(() => { const b = document.querySelector('[data-contest-resume]'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && document.querySelector('.ct-curtain') !== null; })()"), true);
    await click(host, '[data-contest-resume]');
    await until(host, 'going on', "document.querySelector('[data-contest-pause]')");
    await click(host, '[data-group-cmd="end"]');
    await yes(host);
    check('finished early: the result on the screen and on the phone', [await until(host, 'finished', "document.querySelector('[data-group-play=\"finished\"]')"), await until(guest, 'finished on the phone', "/is over/.test(document.body.innerText)")], [true, true]);
    check('the end on the phone of the host: nothing over the edge, nothing over the way out', [await over(host), await host.evaluate("(() => { const r = document.querySelector('[data-stage-back]').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.cg-quiz-group') === null; })()")], [false, true]);
    await shot(host, 'group-phone-end');
    await shot(guest, 'guest-end');
    await click(host, '[data-group-end]');
    await yes(host);
    check('ended: the module is as before', await until(host, 'the module', "document.querySelector('[data-play-group]') && !document.querySelector('[data-play-running]') && !document.querySelector('.wk-fullframe')"), true);
    check('erased after the end: the phone keeps its result', await guest.evaluate("document.querySelector('[data-contest-over]') === null && /is over/.test(document.body.innerText)"), true);

    /* 5 — das Rennen: jede und jeder im eigenen Tempo, eine gemeinsame Uhr */
    await host.setViewport({ width: 1280, height: 800 });
    await host.navigate(`${HOST}?race`);
    await until(host, 'the race module', "document.querySelector('[data-play-group]')");
    await click(host, '[data-play-group]');
    await until(host, 'the lobby of the race', "document.querySelector('[data-group-play=\"lobby\"][data-group-decides=\"true\"]') && document.querySelector('[data-group-copy]')");
    await guest.navigate((await attr(host, '[data-group-copy]', 'data-group-copy')).replace('127.0.0.1', 'localhost').replace('/#', '/?race#'));
    await until(guest, 'the join form', "document.querySelector('[data-contest-name]')");
    await type(guest, '[data-contest-name]', 'Ala');
    await click(guest, '[data-contest-join-btn]');
    await until(guest, 'joined the race', "document.querySelector('[data-contest-play=\"lobby\"]')");
    await until(host, 'the start allowed', "!document.querySelector('[data-group-cmd=\"start\"]').disabled");
    await click(host, '[data-group-cmd="start"]');
    await until(guest, 'the first question of the race', "[...document.querySelectorAll('[data-contest-play] button')].some((b) => b.innerText.trim().split('\\n').pop() === '4')", 25000);
    await shot(guest, 'race-guest');
    await clickText(guest, '[data-contest-play]', '4');
    check('race: answered → the next one without waiting for anyone', await until(guest, 'the second of the race', "/Which are even/.test(document.body.innerText)", 20000), true);
    await shot(host, 'race-screen');
    await click(host, '[data-group-end]');
    await yes(host);
    await until(host, 'the race is erased', "document.querySelector('[data-play-group]') && !document.querySelector('.wk-fullframe')");
    check('erased while playing: over for the phone at once', await until(guest, 'over', "document.querySelector('[data-contest-over]')", 8000), true);

    /* 6 — der Editor */
    await host.setViewport({ width: 900, height: 1000 });
    await host.navigate(`${HOST}?edit`);
    await until(host, 'the editor', "document.querySelector('[data-play-edit]')");
    await host.evaluate("document.querySelector('[data-play-change=\"order\"]').click()");
    await host.evaluate("document.querySelector('[data-play-rules]').open = true");
    await host.evaluate("document.querySelector('[data-play-rules] [data-contest-react] input[type=checkbox]').click()");
    const raw = await host.evaluate('window.__raw');
    check('editor: what may change; a rule changed writes the rules and empties the short form', [raw.change, raw.seconds, JSON.parse(raw.rules).roundTimer.enabled, JSON.parse(raw.rules).roundTimer.seconds], ['order', '', false, 45]);
    await shot(host, 'editor');

    /* 7 — a bad line */
    await host.setViewport({ width: 1280, height: 800 });
    await host.navigate(`${HOST}?line`);
    await until(host, 'the module on a bad line', "document.querySelector('[data-play-group]')");
    await click(host, '[data-play-group]');
    await until(host, 'its lobby', "document.querySelector('[data-group-play=\"lobby\"][data-group-decides=\"true\"]') && document.querySelector('[data-group-copy]')");
    await guest.navigate((await attr(host, '[data-group-copy]', 'data-group-copy')).replace('127.0.0.1', 'localhost').replace('/#', '/?line#'));
    await until(guest, 'the join form', "document.querySelector('[data-contest-name]')");
    await type(guest, '[data-contest-name]', 'Ala');
    await click(guest, '[data-contest-join-btn]');
    await until(guest, 'joined', "document.querySelector('[data-contest-play=\"lobby\"]')");
    await clickText(host, '.cg-quiz-control', 'I play too');
    await until(host, 'the own device', "document.querySelector('.cg-quiz-mine [data-contest-name]')");
    await type(host, '.cg-quiz-mine [data-contest-name]', 'Host');
    await click(host, '.cg-quiz-mine [data-contest-join-btn]');
    await until(host, 'the start allowed', "document.querySelector('.cg-quiz-mine [data-contest-play]') && !document.querySelector('[data-group-cmd=\"start\"]').disabled");
    await click(host, '[data-group-cmd="start"]');
    await until(guest, 'question 1', "document.querySelector('[data-contest-q=\"0\"] button')", 25000);
    cutGuest(true);
    await clickText(guest, '[data-contest-q="0"]', '4');
    check('no contact: the answer is kept and being sent', await until(guest, 'sending', "document.querySelector('[data-contest-sending]')"), true);
    await until(host, 'question 1 here', "document.querySelector('.cg-quiz-mine [data-contest-q=\"0\"] button')");
    await new Promise((ok) => setTimeout(ok, 1500));
    await clickText(host, '.cg-quiz-mine [data-contest-q="0"]', '4');
    await until(host, 'the result here', "document.querySelector('.cg-quiz-mine [data-contest-result=\"right\"]')", 20000);
    await until(host, 'the first place counted', "/First/i.test(document.querySelector('.cg-quiz-mine [data-contest-result]').innerText)");
    await new Promise((ok) => setTimeout(ok, 1500));
    const points = (page, scope) => page.evaluate(`Number((document.querySelector('${scope} .ct-me-points')?.innerText ?? '').replace(/[^-\\d]/g, ''))`);
    const seemed = await points(host, '.cg-quiz-mine');
    check('no contact: the next question opens by itself', await until(guest, 'question 2 alone', "document.querySelector('[data-contest-q=\"1\"] button')", 25000), true);
    await shot(guest, 'line-alone');
    cutGuest(false);
    await until(host, 'question 2 here', "document.querySelector('.cg-quiz-mine [data-contest-q=\"1\"] button')", 20000);
    check('while people think nothing is counted again', await host.evaluate("document.querySelector('[data-contest-corrected]') === null"), true);
    check('the late answer is counted at the end of the round, both are told', [await until(host, 'the correction', "document.querySelector('[data-contest-corrected]')", 25000), await until(guest, 'the correction on the phone', "document.querySelector('[data-contest-corrected]')")], [true, true]);
    await new Promise((ok) => setTimeout(ok, 1500));
    await shot(host, 'line-corrected');
    await shot(guest, 'line-corrected-guest');
    const [ofHost, hers] = [await points(host, '.cg-quiz-mine'), await points(guest, '')];
    check('who was faster is first after all: 500 less for the one who seemed to be', [seemed - ofHost, hers > ofHost], [500, true]);

    /* the pause: with a phone out of contact it waits, then asks */
    await until(guest, 'question 3', "document.querySelector('[data-contest-q=\"2\"] button')", 25000);
    cutGuest(true);
    await click(host, '[data-contest-pause]');
    check('a pause waits for the phone out of contact', await until(host, 'waiting', "document.querySelector('[data-contest-hold=\"1/2\"]')"), true);
    check('after a few seconds it asks: now, or wait on', await until(host, 'asked', "document.querySelector('[data-contest-hold].wk-warn') && document.querySelector('[data-contest-pause-now]')", 8000), true);
    await shot(host, 'line-pause');
    await click(host, '[data-contest-pause-now]');
    check('paused now', await until(host, 'paused', "document.querySelector('[data-contest-resume]')"), true);
    cutGuest(false);
    check('the phone hears of it with the line', await until(guest, 'paused on the phone', "document.querySelector('[data-contest-paused]')", 15000), true);
    await click(host, '[data-contest-resume]');
    await until(guest, 'going on', "document.querySelector('[data-contest-q=\"2\"] button')");
    await click(host, '[data-contest-pause]');
    check('a good line: paused as soon as everybody knows, without asking', await until(host, 'paused by itself', "document.querySelector('[data-contest-resume]')", 4000), true);
    await click(host, '[data-contest-resume]');
  }

  /* 8 — ein Weg des Lernens */
  const one = await browser.newPage({ width: 1280, height: 860 });
  pages.push(one);
  await one.navigate(`${HOST}?ways`);
  await until(one, 'the two ways', "document.querySelector('[data-way=\"session:\"]')");
  await until(one, 'its questions counted', "/2 questions/.test(document.querySelector('[data-way=\"session:\"] .cg-way-foot').title)");
  await shot(one, 'ways');
  await click(one, '[data-way-go="session:"]');
  await until(one, 'the session on the stage', "document.querySelector('.cg-stage [data-play-alone]')");
  check('way: the questions of its two towers, no more than there are', await text(one, '[data-play-summary]'), '2 questions · no clock');
  await shot(one, 'ways-stage');
  await click(one, '[data-play-alone]');
  await until(one, 'the first question', "document.querySelector('.wk-fullframe [data-play-at=\"0\"]')");
  check('way: the game lies over the stage', await one.evaluate("(() => { const b = document.querySelector('[data-play-at] button'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()"), true);
  await clickText(one, '[data-play-at]', '4');
  await until(one, 'the points', "document.querySelector('[data-play-gain]')");
  await shot(one, 'ways-alone');
  await click(one, '[data-play-next]');
  await until(one, 'question 2', "document.querySelector('[data-play-at=\"1\"]')");
  check('way: the second question comes from the other tower', /water/i.test(await text(one, '[data-play-at]')), true);
  await one.evaluate("[...document.querySelectorAll('[data-play-at] button')].find((b) => /false|no/i.test(b.innerText))?.click()");
  await until(one, 'the second result', "document.querySelector('[data-play-gain]')");
  check('way: alone, both answers count for the learner', await one.evaluate('window.__said.map((x) => [x.correctness, x.via, x.given])'), [[1, `play:${WAYS}`, '"4"'], [0, `play:${WAYS}`, 'false']]);
  await one.evaluate("document.activeElement.blur(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))");
  check('way: Esc closes the game, the stage stays', await until(one, 'the stage again', "!document.querySelector('.wk-fullframe') && document.querySelector('.cg-stage [data-play-alone]')"), true);
  await new Promise((ok) => setTimeout(ok, 600));
  check('way: …and still stands a moment later', await one.evaluate("document.querySelector('.cg-stage') !== null"), true);
  await click(one, '[data-play-group]');
  check('way: a group is offered by the module "ways of learning" too', await until(one, 'the lobby', "document.querySelector('[data-group-play=\"lobby\"] .ct-qr') && document.querySelector('.ct-code')"), true);
  await shot(one, 'ways-group');
  await click(one, '[data-group-end]');
  await yes(one);
  await until(one, 'erased', "!document.querySelector('.wk-fullframe') && document.querySelector('.cg-stage')");
  await click(one, '[data-stage-back]');
  check('way: closed, nothing stays open below', await until(one, 'the page', "!document.querySelector('.cg-stage') && !document.querySelector('[data-way-dock]')"), true);
  check('way: started now — its state on the card', /%/.test(await one.evaluate("document.querySelector('[data-way=\"session:\"] .cg-way-foot').title")), true);

  await one.setViewport({ width: 900, height: 1200 });
  await one.navigate(`${HOST}?editways`);
  await until(one, 'the editor of the ways', "document.querySelector('[data-choose-edit-add=\"session\"]')");
  await click(one, '[data-choose-edit-add="session"]');
  await until(one, 'the editor of the session', "document.querySelector('[data-choose-edit-session] [data-play-source]')");
  await one.evaluate("(() => { const s = document.querySelector('[data-play-source] select'); s.value = 'picked'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await until(one, 'the regions', "document.querySelectorAll('[data-play-region]').length === 2");
  await click(one, '[data-play-region="Numbers"] .cg-src-region');
  await click(one, '[data-play-tower="@p/t1"] input');
  const items = async () => JSON.parse(await one.evaluate('window.__raw.items'));
  check('editor: one tower', await items(), ['world', { item: 'session', settings: { towers: ['@p/t1'] } }]);
  await click(one, '[data-play-tower="@p/t2"] input');
  await click(one, '[data-play-region="Nature"] .cg-src-region');
  await click(one, '[data-play-tower-open="@p/t3"]');
  await click(one, '[data-play-ask="@p/true"]');
  check('editor: several towers and a single question', (await items())[1].settings, { towers: ['@p/t1', '@p/t2'], questions: ['@p/true'] });
  check('editor: how many there are to draw from', await attr(one, '[data-play-from]', 'data-play-from'), '3');
  await shot(one, 'editor-towers');
  await click(one, '[data-play-tower="@p/t3"] input');
  check('editor: the whole tower takes its single question in', (await items())[1].settings, { towers: ['@p/t1', '@p/t2', '@p/t3'] });
  await click(one, '[data-play-none]');
  await type(one, '[data-play-find]', 'wat');
  await until(one, 'the search', "document.querySelectorAll('[data-play-tower]').length === 1");
  await click(one, '[data-play-all]');
  check('editor: all found by a search', (await items())[1].settings, { towers: ['@p/t3'] });
  await one.setViewport({ width: 400, height: 900, mobile: true });
  await new Promise((ok) => setTimeout(ok, 300));
  check('editor on a phone: nothing over the edge', await one.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), true);
  await shot(one, 'editor-phone');
} catch (e) {
  failed += 1;
  console.error(e);
  for (const [i, p] of pages.entries()) { console.error(`  page ${i}: ${(await p.evaluate('document.body.innerText').catch(() => '?')).replace(/\s+/g, ' ').slice(0, 500)}`); await shot(p, `failed-${i}`); }
} finally {
  await browser.close();
  server.closeAllConnections?.();
  server.close();
  await rm(work, { recursive: true, force: true }).catch(() => undefined);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
