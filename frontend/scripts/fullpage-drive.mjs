/**
 * 2026-12-13 — NUR DER WEG, NICHTS VON DER APP (Eigentümer: „nach der Wahl nur die Karte / Opowieść / das Labor in der ganzen Seite,
 * die Seitenleiste nicht zu sehen") — im echten Browser (Edge/Chrome ohne Fenster, `mcp/cdp.mjs`, eigenes Profil, danach gelöscht):
 * <code>
 *   1  ein nachgebauter Rahmen der App (#root: Seitenleiste, Kopfleiste, Seite) mit dem Baustein „Wybór nauki" (Baza im Speicher)
 *   2  ein Weg geöffnet → die Bühne hängt im Portal an <body>, nicht im Baustein; an der Stelle der Seitenleiste und der Kopfleiste
 *      liegt die Bühne; #root ist inert, aria-hidden und unsichtbar; ein anderer Weg über die Leiste; „‹" → alles wie vorher
 *   3  `FullFrame` allein (der Knopf „Pełny ekran" von Spieler und Arkusz): ebenso; ein Dialog und eine Meldung aus ihm liegen darüber
 *   4  dasselbe auf einem Telefon (400 × 800)
 * </code>
 *   node scripts/fullpage-drive.mjs [bilder-ordner]
 * Endet mit 1, wenn etwas nicht stimmt. Kein Dienst, keine Datenbank. Nicht Teil von `app:check` (braucht einen Browser).
 */
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { Browser } from '../mcp/cdp.mjs';

const shots = process.argv[2] ?? null;
if (shots !== null) await mkdir(shots, { recursive: true });
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
const work = await mkdtemp(join(tmpdir(), 'fullpage-drive-'));
const out = join(work, 'out');
await writeFile(join(work, 'entry.tsx'), `
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChooseBody } from '${app}pages/parts/chooseViews';
import { chooseRead } from '${app}pages/parts/choose';
import { partSize } from '${app}pages/part';
import { memoryBase } from '${app}cogita/memoryBase';
import { FullFrame } from '${app}ui/FullFrame';
import { Modal } from '${app}ui/Modal';
import { UiHosts, toast } from '${app}ui/dialogs';
import '${app}app.css';
import '${app}ui/ui.css';
const question = (ref, prompt, about, more = {}) => ({ ref, kind: 'question', data: { form: 'one', prompt, options: ['a', 'b'], correct: [0], about, ...more } });
const base = {
  format: 'recreatio.cogita.course',
  kinds: [{ ref: '@c/k/temat', name: 'Temat', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }] }],
  entities: [{ ref: '@c/t1', kinds: ['@c/k/temat'], data: { nazwa: 'Wapień' } }, question('@c/q1', 'Z czego jest wapień?', ['@c/t1'], { group: 'wapien' })],
  episodes: [{ ref: '@c/ep/a', name: 'Wyprawa do jaskini', kind: 'story', segments: [{ id: 'a', name: 'Wejście', text: 'Tekst', links: { groups: ['wapien'] } }] }],
  worksheets: [{ ref: '@c/ws', name: 'Skały wokół nas', subject: 'geografia', phases: [{ id: 'p1', name: 'Rozgrzewka', purpose: 'review', tasks: [{ id: 't1', title: 'Wapień', final: '@c/q1' }] }] }]
};
function Inner() {
  const [open, setOpen] = useState(false);
  return h('div', null, h('p', null, 'Inhalt'), h('button', { id: 'openmodal', onClick: () => setOpen(true) }, 'modal'), h('button', { id: 'toast', onClick: () => toast('Hallo') }, 'toast'),
    open ? h(Modal, { title: 'Dialog', onClose: () => setOpen(false) }, h('p', { id: 'inmodal' }, 'im Dialog')) : null);
}
const made = await memoryBase(base);
const lib = made.lib;
const cards = await lib.cards();
const cg = { lib, name: 'P', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, sources: [], me: null, who: null, href: () => '#' };
const frame = new URLSearchParams(location.search).get('m') === 'frame';
const inner = frame ? h(FullFrame, { title: 'Ramka', button: true, what: 'probe' }, h(Inner))
  : h(ChooseBody, { config: chooseRead({ library: 'lib-1', items: JSON.stringify(['episode:@c/ep/a', 'worksheet:@c/ws']) }), ctx: { moduleId: 'm', size: partSize({ colSpan: 6, rowSpan: 3 }) }, lib, cg, learner: null, cards, line: null });
createRoot(document.getElementById('root')).render(h('div', { className: 'wk-root wk-app' },
  h('aside', { className: 'wk-side', 'data-probe-side': '' }, h('ul', { className: 'wk-nav' }, h('li', null, h('a', { className: 'wk-nav-item', href: '#' }, 'Menu')))),
  h('div', { className: 'wk-frame' }, h('header', { className: 'wk-bar', 'data-app-head': '' }, 'Top'), h('main', { className: 'wk-main' }, h('div', { className: 'wk-card', 'data-probe-card': '' }, inner))),
  h(UiHosts)));
`);
const files = ['woff2', 'woff', 'ttf', 'png', 'svg', 'jpg', 'gif', 'webp', 'mp3', 'ogg', 'wav', 'mp4', 'webm', 'wasm'];
await build({
  entryPoints: [join(work, 'entry.tsx')], bundle: true, format: 'esm', splitting: true, platform: 'browser', outdir: out, logLevel: 'error',
  nodePaths: [join(process.cwd(), 'node_modules')], jsx: 'automatic', loader: { ...Object.fromEntries(files.map((x) => [`.${x}`, 'file'])), '.worker.ts': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_APP_API: '', BASE_URL: '/' }), 'process.env.NODE_ENV': '"production"' }
});
await writeFile(join(out, 'index.html'), '<!doctype html><html lang="pl" data-mode="light" data-scheme="sand"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="entry.css"></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  try { const body = await readFile(join(out, p === '/' ? 'index.html' : p)); res.writeHead(200, { 'Content-Type': TYPES[p === '/' ? '.html' : extname(p)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}/`;

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const STATE = (width) => `(() => {
  const root = document.getElementById('root');
  const side = document.querySelector('[data-probe-side]').getBoundingClientRect();
  const what = (el) => !el ? 'nothing' : el.closest('[data-probe-side]') ? 'sidebar' : el.closest('[data-app-head]') ? 'app-bar' : el.closest('.cg-stage, .wk-fullframe') ? 'full' : 'other';
  const full = document.querySelector('.cg-stage, .wk-fullframe');
  const r = full ? full.getBoundingClientRect() : null;
  return JSON.stringify({
    side: side.width > 0 ? what(document.elementFromPoint(side.left + 20, side.top + 150)) : 'none', top: what(document.elementFromPoint(${width} - 30, 8)),
    full: r === null ? null : [Math.round(r.width), Math.round(r.height)], inBody: full === null ? null : full.parentElement.parentElement === document.body && !root.contains(full),
    inert: root.hasAttribute('inert'), hidden: root.getAttribute('aria-hidden'), visibility: getComputedStyle(root).visibility
  });
})()`;
const browser = await Browser.launch({});
try {
  for (const [name, width, height, mobile] of [['desktop', 1400, 900, false], ['phone', 400, 800, true]]) {
    const page = await browser.newPage({ width, height, mobile });
    const state = async () => JSON.parse(await page.evaluate(STATE(width)));
    const shot = async (n) => { if (shots !== null) await writeFile(join(shots, `${name}-${n}.png`), Buffer.from(await page.screenshot({}), 'base64')); };
    await page.navigate(`${origin}?m=choose`);
    await wait(2500);
    const closed = { side: mobile ? 'none' : 'sidebar', top: 'app-bar', full: null, inBody: null, inert: false, hidden: null, visibility: 'visible' };
    check(`${name}: before — the app with its menu`, await state(), closed);
    await page.evaluate(`document.querySelector('[data-way-go]').click()`);
    await wait(1200);
    const open = { side: mobile ? 'none' : 'full', top: 'full', full: [width, height], inBody: true, inert: true, hidden: 'true', visibility: 'hidden' };
    check(`${name}: a way opened — the stage over the whole window, in the portal at <body>, the app inert and invisible`, await state(), open);
    await shot('stage-episode');
    check(`${name}: the stage top bar is one slim row`, await page.evaluate(`getComputedStyle(document.querySelector('.cg-stage-top')).display + ':' + (document.querySelector('.cg-stage-top').getBoundingClientRect().height < 120)`), 'flex:true');
    await page.evaluate(`document.querySelectorAll('[data-stage-way]')[1].click()`);
    await wait(1000);
    check(`${name}: another way from the bar — still only the stage`, await state(), open);
    await shot('stage-worksheet');
    await page.evaluate(`document.querySelector('[data-stage-leave]').click()`);
    await wait(1000);
    check(`${name}: ‹ — back to the page, the app as before`, await state(), closed);
    await page.navigate(`${origin}?m=frame`);
    await wait(1500);
    await page.evaluate(`document.querySelector('[data-fullframe-open]').click()`);
    await wait(700);
    check(`${name}: FullFrame (the player's/worksheet's own button) — the same`, await state(), open);
    check(`${name}: FullFrame — the focus on its ‹`, await page.evaluate(`document.activeElement.hasAttribute('data-fullframe-back')`), true);
    await page.evaluate(`document.getElementById('openmodal').click()`);
    await wait(400);
    check(`${name}: a dialog opened inside lies above it`, await page.evaluate(`(() => { const m = document.getElementById('inmodal'); const r = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(r.left + 5, r.top + 5)); })()`), true);
    await shot('frame-dialog');
    await page.evaluate(`document.querySelector('.wk-modal .wk-modal-x').click()`);
    await page.evaluate(`document.getElementById('toast').click()`);
    await wait(400);
    check(`${name}: a toast from inside lies above it (and outside #root)`, await page.evaluate(`(() => { const m = document.querySelector('.ui-toast'); const r = m.getBoundingClientRect(); return [m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), document.getElementById('root').contains(m)]; })()`), [true, false]);
    await page.evaluate(`document.querySelector('[data-fullframe-back]').click()`);
    await wait(500);
    check(`${name}: FullFrame ‹ — the app as before`, await state(), closed);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
  await rm(work, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
