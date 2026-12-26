/**
 * 2026-12-26 — SEVERAL TEXTS AS SHEETS ON A TABLE (pages/motion/text/TextView.tsx, textTable.ts, TextSheet.tsx), measured in a real
 * browser with a real mouse and real touches over the page of scripts/fixtures/text/view.tsx (TEST WORDING, `?texts=4`):
 *   - 1900×950: three columns, every head in sight; a long text scrolls inside its sheet; marking there, also past its edge; more and
 *     less room; folded with its marks; moved by the grip, by keys, by buttons; all folded; a place shown unfolds its sheet;
 *     Ctrl+wheel zooms smoothly around the word under the pointer; links from sheet to sheet over no word, following a scroll
 *   - 1280×800: the table comes back in the session and is no part of the work
 *   - 390×844 and 360×740: one column; one finger marks in a scrolled sheet, two scroll it, apart they zoom; the grip and its buttons
 *
 * SHOTS=<dir> writes the pictures (default: documentation/cogita-workspaces/pictures/SCREEN). No browser: FAIL, unless NO_BROWSER=1.
 *   node scripts/app-text-table-check.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Browser, findBrowser } from '../mcp/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const SHOTS = process.env.SHOTS ?? join(FE, '..', 'documentation', 'cogita-workspaces', 'pictures', 'SCREEN');
mkdirSync(SHOTS, { recursive: true });

const fails = [];
let passed = 0;
const ok = (cond, label) => { if (cond) { passed += 1; if (process.env.VERBOSE === '1') console.log('  ok  ', label); } else { fails.push(label); console.log('  FAIL', label); } };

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
  writeFileSync(join(out, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'fixtures/text/view.tsx'))};\n`);
  await build({
    entryPoints: { view: join(out, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(out, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')],
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const html = join(out, 'view.html');
  writeFileSync(html, `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="out/view.css"></head><body><div id="root"></div><script src="out/view.js"></script></body></html>`);
  return html;
}

/* Helpers inside the page: sheets, words, boxes. */
const HELPERS = `(() => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
  const root = () => document.querySelector('.txo');
  const sheet = (t) => document.querySelector('[data-sheet="' + t + '"]');
  const body = (t) => sheet(t).querySelector('.txo-sheet-body');
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
  const word = (t, w) => { const e = document.querySelector('.tx-text[data-tx="' + t + '"] [data-w="' + w + '"]'); return { ...R(e), word: w, text: e.textContent }; };
  const words = (t) => [...document.querySelectorAll('.tx-text[data-tx="' + t + '"] [data-w]')].map((e) => ({ ...R(e), word: Number(e.dataset.w) }));
  /* the words of a sheet one sees now */
  const seen = (t) => { const b = R(body(t)); return words(t).filter((x) => x.t >= b.t && x.b <= Math.min(b.b, innerHeight)); };
  const columns = () => [...document.querySelectorAll('.txo-column')].map((c) => [...c.querySelectorAll('.txo-sheet')].map((s) => s.dataset.sheet));
  const click = async (sel) => { document.querySelector(sel).click(); await frame(); };
  const segs = () => __run.state().segs.map((g) => [g.t, g.a, g.b]);
  const lines = () => [...document.querySelectorAll('.txo-link')].map((g) => { const o = g.ownerSVGElement.getBoundingClientRect(); return { id: g.getAttribute('data-line-of'), inSheet: g.closest('.txo-sheet') !== null, pts: [...g.querySelector('.txo-link-line').getAttribute('d').matchAll(/[ML]([\\d.-]+) ([\\d.-]+)/g)].map((m) => [o.left + Number(m[1]), o.top + Number(m[2])]) }; });
  const crossings = () => { const out = []; const ws = [...document.querySelectorAll('.txo [data-w]')].filter((e) => { const b = R(e.closest('.txo-sheet-body')); const r = R(e); return r.t >= b.t && r.b <= b.b; }).map(R);
    for (const l of lines()) for (let i = 1; i < l.pts.length; i += 1) { const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]]; for (const w of ws) if (Math.max(x1, x2) > w.l + 1 && Math.min(x1, x2) < w.r - 1 && Math.max(y1, y2) > w.t + 2 && Math.min(y1, y2) < w.b - 2) out.push([l.id, i, w.x, w.y]); }
    return out; };
  /* 2026-12-26: a line stands beside the texts: no piece of it inside the column of a text (what is seen of it) */
  const inText = () => { const out = [];
    for (const l of lines()) for (const e of document.querySelectorAll('.txo-sheet-body .tx-text')) { const c = R(e.closest('.txo-sheet-body')); const x = R(e); const b = { l: x.l, r: x.r, t: Math.max(x.t, c.t), b: Math.min(x.b, c.b) };
      for (let i = 1; i < l.pts.length; i += 1) { const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]]; if (Math.max(x1, x2) > b.l && Math.min(x1, x2) < b.r && Math.max(y1, y2) > b.t && Math.min(y1, y2) < b.b) out.push([l.id, i]); } }
    return out; };
  /* the numbers of the links: beside the text and under the words */
  const ends = () => [...document.querySelectorAll('.txo-link, .txo-tie')].flatMap((g) => [...g.querySelectorAll('.txo-badge')].map((b) => ({ id: g.dataset.lineOf ?? g.dataset.tieOf, at: g.matches('.txo-tie') ? 'words' : 'margin', sheet: g.closest('.txo-sheet')?.dataset.sheet ?? null, n: b.textContent, look: [...b.classList].find((c) => c.startsWith('is-')).slice(3), colour: getComputedStyle(b.querySelector('path')).stroke, ...R(b.querySelector('path')) })));
  /* what lies over something else it should not */
  const faults = () => { const out = [];
    for (const e of document.querySelectorAll('.txo button')) { const r = R(e); if (r.w < 43.5 || r.h < 43.5) out.push('small ' + (e.getAttribute('aria-label') || e.textContent) + ' ' + Math.round(r.w) + 'x' + Math.round(r.h)); }
    for (const e of document.querySelectorAll('.txo-sheet-title')) if (e.scrollHeight > e.clientHeight + 1) out.push('cut ' + e.textContent);
    if (root().scrollWidth > root().clientWidth + 1) out.push('sideways ' + root().scrollWidth);
    for (const b of document.querySelectorAll('.txo-sheet-body')) if (b.scrollWidth > b.clientWidth + 1) out.push('sheet sideways');
    const c = { l: 8, r: 64, t: 8, b: 64 };
    for (const e of document.querySelectorAll('.txo-sheet-head, .txo-all')) { const r = R(e); if (r.l < c.r && r.r > c.l && r.t < c.b && r.b > c.t) out.push('under the circle: ' + e.textContent); }
    return out; };
  window.__h = { frame, root, sheet, body, R, word, words, seen, columns, click, segs, lines, crossings, inText, ends, faults, px: () => parseFloat(getComputedStyle(document.querySelector('.tx-text')).fontSize) };
})()`;

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-text-table-check: no browser (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-text-table-check: no Edge/Chrome found.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'text-table-'));
let browser = null;
try {
  const html = await buildPage(work);
  browser = await Browser.launch();
  const page = await browser.newPage({ width: 1900, height: 950, mobile: false });
  const ev = (src) => page.evaluate(`(async () => { const h = __h; const run = __run; const o = __object; ${src} })()`);
  const frame = () => page.evaluate('__h.frame()');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const open = async (params, [width, height]) => {
    await page.setViewport({ width, height, mobile: width < 900 });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: params.dark === '1' ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.navigate(`${pathToFileURL(html).href}?${new URLSearchParams(params)}`);
    await page.evaluate(HELPERS);
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 20000; const go = () => (window.__ready && document.querySelector(".txo [data-w]") ? r() : Date.now() > end ? no(new Error("no text")) : setTimeout(go, 30)); go(); })');
    await frame();
  };
  const mouse = (type, p, buttons) => page.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: buttons || type !== 'mouseMoved' ? 'left' : 'none', buttons, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  const drag = async (a, b, { hold = 0, look = null } = {}) => {
    await mouse('mouseMoved', a, 0); await mouse('mousePressed', a, 1);
    for (let i = 1; i <= 12; i += 1) { await mouse('mouseMoved', { x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12 }, 1); await wait(16); }
    if (hold > 0) await wait(hold);
    if (look !== null) await look();
    await mouse('mouseReleased', b, 0);
    await frame();
  };
  /** Fingers along their paths (each from its first to its last point), 16 steps. */
  const touch = async (paths, { hold = 0 } = {}) => {
    const at = (k) => paths.map(([a, b], i) => ({ x: a.x + (b.x - a.x) * k / 16, y: a.y + (b.y - a.y) * k / 16, id: i + 1, radiusX: 4, radiusY: 4 }));
    for (let i = 1; i <= paths.length; i += 1) await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0).slice(0, i) });
    for (let k = 1; k <= 16; k += 1) { await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) }); await wait(16); }
    if (hold > 0) await wait(hold);
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(60); await frame();
  };
  const press = async (key) => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key }); await frame(); };
  const shot = async (name) => writeFileSync(join(SHOTS, `table-${name}.png`), await page.screenshot());
  const J = JSON.stringify;
  let s;

  /* ---- 1900×950: four texts ---- */
  {
    const tag = '1900×950';
    await open({ lang: 'de', texts: '4', verses: '4' }, [1900, 950]);
    s = await ev(`return { columns: h.columns(), heads: [...document.querySelectorAll('.txo-sheet-head')].filter((e) => h.R(e).b < innerHeight).length, inner: h.body('s1').scrollHeight > h.body('s1').clientHeight + 40, faults: h.faults() };`);
    ok(J(s.columns) === J([['s1', 's4'], ['s2'], ['s3']]) && s.heads === 4, `${tag}: four texts in three columns, every head in sight (${J(s)})`);
    ok(s.inner && s.faults.length === 0, `${tag}: a long text scrolls inside its sheet; nothing too small, cut, sideways or under the circle (${J(s.faults)})`);
    await shot('1900-open');

    /* marking in a sheet scrolled inside: from word to word, and past its lower edge */
    await ev(`__set.hand('mark'); h.body('s1').scrollTop = 300; await h.frame();`);
    let ws = await ev(`return h.seen('s1');`);
    await drag(ws[3], ws[9]);
    s = await ev(`return { segs: h.segs(), top: h.body('s1').scrollTop };`);
    ok(J(s.segs) === J([['s1', ws[3].word, ws[9].word]]) && s.top === 300, `${tag}: a drag in a scrolled sheet marks from its first word to its last (${J(s)})`);
    await ev(`run.load(null); await h.frame();`);
    ws = await ev(`return h.seen('s1');`);
    const low = await ev(`const b = h.R(h.body('s1')); return { x: b.x, y: b.b - 6 };`);
    await drag(ws[3], low, { hold: 700 });
    s = await ev(`return { segs: h.segs(), top: h.body('s1').scrollTop, table: h.root().scrollTop };`);
    ok(s.top > 340 && s.table === 0 && s.segs.length === 1 && s.segs[0][2] > ws[ws.length - 1].word, `${tag}: at the sheet's lower edge the sheet scrolls and the end goes on (${J(s)}, last seen ${ws[ws.length - 1].word})`);
    await ev(`run.load(null); __set.hand(null); await h.frame();`);

    /* fold one: its head with its marks; the other of its column gets the room */
    await ev(`run.mark('s4', 3, 4, 'act'); run.mark('s4', 8, 8, 'act'); await h.frame();`);
    const five = await ev(`return h.R(h.sheet('s1')).h;`);
    await ev(`await h.click('[data-sheet="s4"] [data-sheet-fold]');`);
    s = await ev(`return { h: h.R(h.sheet('s4')).h, body: h.sheet('s4').querySelector('.txo-sheet-body') !== null, text: h.sheet('s4').textContent, expanded: h.sheet('s4').querySelector('[data-sheet-fold]').getAttribute('aria-expanded'), five: h.R(h.sheet('s1')).h, segs: h.segs().length };`);
    ok(s.h < 60 && !s.body && s.text.includes('2 Markierungen') && s.expanded === 'false' && s.segs === 2, `${tag}: folded, a sheet is only its head with its marks (${J(s)})`);
    ok(s.five > five * 1.3, `${tag}: the sheet above it takes the room (${Math.round(five)} → ${Math.round(s.five)} px)`);
    await ev(`run.load(null); await h.click('[data-sheet="s4"] [data-sheet-fold]');`);

    /* more room, less room */
    const before = await ev(`return { ...h.R(h.sheet('s1')), top: h.body('s1').scrollTop };`);
    await ev(`await h.click('[data-sheet="s1"] [data-sheet-size="1"]');`);
    s = await ev(`return { ...h.R(h.sheet('s1')), top: h.body('s1').scrollTop, inner: h.body('s1').scrollHeight > h.body('s1').clientHeight, faults: h.faults() };`);
    ok(s.h > before.h * 1.6 && s.w > before.w * 1.3 && s.inner && Math.abs(s.top - before.top) < 200, `${tag}: more room — taller and wider, still scrolls inside (${Math.round(before.w)}×${Math.round(before.h)} → ${Math.round(s.w)}×${Math.round(s.h)}, ${J(s.faults)})`);
    await shot('1900-large');
    await ev(`await h.click('[data-sheet="s1"] [data-sheet-size="-1"]'); await h.click('[data-sheet="s1"] [data-sheet-size="-1"]');`);
    s = await ev(`return { ...h.R(h.sheet('s1')), smaller: document.querySelector('[data-sheet="s1"] [data-sheet-size="-1"]').disabled };`);
    ok(s.h < before.h && s.smaller, `${tag}: less room, down to the smallest (${Math.round(s.h)} px)`);

    /* move: with the grip, with keys, with buttons */
    const grip = (t) => ev(`return h.R(h.sheet('${t}').querySelector('[data-sheet-grip]'));`);
    const to = await ev(`const r = h.R(h.sheet('s3')); return { x: r.x, y: r.t + 20 };`);
    await drag(await grip('s1'), to, { look: () => shot('1900-moving') });
    s = await ev(`return h.columns();`);
    ok(J(s) === J([['s4'], ['s2'], ['s1', 's3']]), `${tag}: a sheet pulled by its grip lies above the other (${J(s)})`);
    ok(await ev(`return h.sheet('s1').querySelector('.txo-sheet-ways') === null;`), `${tag}: the pull is no tap (no buttons open)`);
    await ev(`h.sheet('s1').querySelector('[data-sheet-grip]').focus();`);
    await press('ArrowDown'); await press('ArrowLeft');
    s = await ev(`return { c: h.columns(), focus: document.activeElement.closest('.txo-sheet')?.dataset.sheet, grip: document.activeElement.matches('[data-sheet-grip]') };`);
    ok(J(s.c) === J([['s4'], ['s2', 's1'], ['s3']]) && s.focus === 's1' && s.grip, `${tag}: arrow keys on the grip move it, the focus goes along (${J(s)})`);
    await ev(`await h.click('[data-sheet="s1"] [data-sheet-grip]'); await h.click('[data-sheet="s1"] [data-sheet-way="right"]'); await h.click('[data-sheet="s1"] [data-sheet-way="up"]');`);
    s = await ev(`return { c: h.columns(), up: document.querySelector('[data-sheet="s1"] [data-sheet-way="up"]').disabled };`);
    ok(J(s.c) === J([['s4'], ['s2'], ['s1', 's3']]) && s.up, `${tag}: a tap on the grip opens buttons that move it (${J(s)})`);
    ok((await ev(`return h.faults();`)).length === 0, `${tag}: still nothing cut or covered`);

    /* all */
    await ev(`await h.click('[data-txo-all]');`);
    s = await ev(`return { open: document.querySelectorAll('.txo-sheet-body').length, all: document.querySelector('[data-txo-all]').dataset.txoAll };`);
    ok(s.open === 0 && s.all === 'unfold', `${tag}: all folded (${J(s)})`);
    await shot('1900-folded');
    await ev(`o.reveal({ object: o.id, at: { t: 's3', a: 90, b: 90 } }); await h.frame(); await h.frame();`);
    s = await ev(`const w = h.word('s3', 90), b = h.R(h.body('s3')); return { open: document.querySelectorAll('.txo-sheet-body').length, seen: w.t >= b.t && w.b <= b.b };`);
    ok(s.open === 1 && s.seen, `${tag}: a place shown in a folded sheet unfolds it and is in sight (${J(s)})`);
    await ev(`await h.click('[data-txo-all]'); await h.click('[data-txo-all]');`);

    /* smooth zoom around the pointer */
    await ev(`h.body('s3').scrollTop = 200; await h.frame();`);
    ws = await ev(`return h.seen('s3');`);
    const mid = ws[Math.floor(ws.length / 2)];
    const px0 = await ev(`return h.px();`);
    const sizes = [];
    for (let i = 0; i < 4; i += 1) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 0, deltaY: -30, modifiers: 2 }); await wait(30); sizes.push(await ev(`return h.px();`)); }
    await wait(250);
    s = await ev(`return { w: h.word('s3', ${mid.word}), scale: o.look().scale };`);
    ok(sizes.every((x, i) => x > (sizes[i - 1] ?? px0) && x < (sizes[i - 1] ?? px0) * 1.12), `${tag}: Ctrl+wheel makes the letters larger in small steps (${[px0, ...sizes].map((x) => x.toFixed(1)).join(' → ')})`);
    ok(Math.abs(s.w.t - mid.t) < 12 && s.scale > 1.2, `${tag}: the word under the pointer stays there (${Math.round(mid.t)} → ${Math.round(s.w.t)}, scale ${s.scale})`);
    await ev(`o.zooms.by(-1); await h.frame();`);
    ok(await ev(`return h.px();`) < sizes[3], `${tag}: − makes them smaller`);
    ok((await ev(`return h.faults();`)).length === 0, `${tag}: enlarged, nothing sideways or cut`);
    await shot('1900-zoomed');
  }

  /* ---- links between sheets ---- */
  {
    const tag = '1900×950 links';
    await open({ lang: 'pl', texts: '4', verses: '4' }, [1900, 950]);
    await ev(`run.connect({ t: 's1', a: 12, b: 13 }, { t: 's2', a: 20, b: 20 }, 'citation'); run.connect({ t: 's1', a: 5, b: 5 }, { t: 's4', a: 3, b: 3 }, 'mirror'); run.connect({ t: 's1', a: 8, b: 8 }, { t: 's3', a: 6, b: 6 }, 'citation'); run.connect({ t: 's3', a: 2, b: 2 }, { t: 's3', a: 30, b: 30 }, 'mirror'); await h.frame(); await h.frame();`);
    s = await ev(`return { lines: h.lines().map((l) => l.inSheet), nums: document.querySelectorAll('.txo .tx-num').length, cross: [...h.crossings(), ...h.inText()] };`);
    ok(s.lines.filter((x) => !x).length === 2 && s.lines.filter((x) => x).length === 1 && s.nums === 2 && s.cross.length === 0, `${tag}: beside and below each other a line, with a column between numbers, one inside its sheet — none over a word or inside a text (${J(s)})`);
    s = await ev(`const l = run.state().links.find((x) => x.kind === 'citation' && run.seg(x.b).t === 's2'); const e = h.ends().filter((x) => x.id === l.id); return { n: e.map((x) => x.n.replace('?', '')), colour: [...new Set(e.map((x) => x.colour))].length, words: e.filter((x) => x.at === 'words').map((x) => [x.sheet, x.look]), margin: e.filter((x) => x.at === 'margin').map((x) => x.look), left: e.find((x) => x.at === 'margin' && x.look === 'rests').x < e.find((x) => x.at === 'margin' && x.look === 'carries').x };`);
    ok(s.n.length === 4 && new Set(s.n).size === 1 && s.colour === 1 && J(s.words.sort()) === J([['s1', 'rests'], ['s2', 'carries']]) && J(s.margin) === J(['rests', 'carries']) && s.left, `${tag}: the same number and colour at both passages and at both ends of the line, the arrow at the text it rests on (${J(s)})`);
    s = await ev(`run.connect({ t: 's2', a: 2, b: 2 }, { t: 's1', a: 2, b: 2 }, 'citation'); await h.frame(); await h.frame(); const l = run.state().links.at(-1); const e = h.ends().filter((x) => x.id === l.id && x.at === 'words').map((x) => [x.sheet, x.look]); const said = o.words({ object: o.id, at: { link: l.id } }); run.unlink(l.id); await h.frame(); await h.frame(); return { e: e.sort(), said };`);
    ok(J(s.e) === J([['s1', 'rests'], ['s2', 'carries']]) && s.said.includes('opiera się na'), `${tag}: touched the other way round, the earlier listed text still rests on the later one, also in words (${J(s)})`);
    await shot('1900-links');
    const y0 = await ev(`return h.word('s1', 12).b;`);
    await ev(`h.body('s1').scrollTop = 30; await h.frame(); await h.frame();`);
    s = await ev(`const l = h.lines().filter((x) => !x.inSheet); const w = h.word('s1', 12); return { ends: l.flatMap((x) => [x.pts[0], x.pts[x.pts.length - 1]]), y: w.y, b: w.b };`);
    ok(s.b < y0 - 20 && s.ends.some(([, y]) => Math.abs(y - s.y) < 3), `${tag}: scrolled inside, the line follows its word (${J(s)})`);
    await ev(`h.body('s1').scrollTop = 9999; await h.frame(); await h.frame();`);
    s = await ev(`const b = h.R(h.body('s1')); return { top: b.t, ends: h.lines().filter((x) => !x.inSheet).flatMap((x) => [x.pts[0], x.pts[x.pts.length - 1]]), cross: h.crossings().length };`);
    ok(s.ends.filter(([, y]) => y > s.top && y - s.top < 12).length === 2 && s.cross === 0, `${tag}: its words scrolled out, a line ends at the sheet's edge (${J(s)})`);
    await ev(`await h.click('[data-sheet="s2"] [data-sheet-fold]'); await h.frame();`);
    s = await ev(`const r = h.R(h.sheet('s2')); return { ends: h.lines().filter((x) => !x.inSheet).flatMap((x) => [x.pts[0], x.pts[x.pts.length - 1]]), y: r.y, lines: h.lines().length };`);
    ok(s.ends.some(([, y]) => Math.abs(y - s.y) < 3), `${tag}: a folded sheet keeps the line at its head (${J(s)})`);
    await shot('1900-links-folded');
  }

  /* ---- links on the phone, light and dark: the strip beside the one column ---- */
  for (const [lang, size, dark] of [['pl', [390, 844], '0'], ['de', [390, 844], '1'], ['en', [360, 740], '0']]) {
    const tag = `${size.join('×')} links${dark === '1' ? ' dark' : ''}`;
    await open({ lang, texts: '4', verses: '1', dark }, size);
    await ev(`const go = (t, a, b, u, c, d, k) => run.connect({ t, a, b }, { t: u, a: c, b: d }, k); go('s1', 1, 1, 's2', 3, 4, 'citation'); go('s1', 14, 15, 's2', 12, 12, 'citation'); go('s1', 5, 5, 's4', 3, 3, 'mirror'); go('s1', 2, 2, 's1', 18, 18, 'citation'); go('s2', 6, 6, 's2', 20, 20, 'mirror'); for (const x of ['s1', 's2']) await h.click('[data-sheet="' + x + '"] [data-sheet-size="-1"]'); await h.frame(); await h.frame();`);
    s = await ev(`return { lines: h.lines().length, nums: document.querySelectorAll('.txo .tx-num').length, cross: [...h.crossings(), ...h.inText()], faults: h.faults(), out: h.ends().filter((x) => x.l < 0 || x.r > innerWidth).length };`);
    ok(s.lines === 5 && s.nums === 0 && s.cross.length === 0 && s.faults.length === 0 && s.out === 0, `${tag}: every link a line beside the texts, nothing cut (${J(s)})`);
    s = await ev(`const e = h.ends().filter((x) => x.at === 'margin'); return e.flatMap((x, i) => e.slice(i + 1).filter((y) => x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1).map((y) => [x.n, y.n]));`);
    ok(s.length === 0, `${tag}: no number over another (${J(s)})`);
    await shot(`${size[0]}-links-${lang}${dark === '1' ? '-dark' : ''}`);
    await ev(`__set.selected([{ object: o.id, at: { link: run.state().links[0].id } }]); h.body('s1').scrollTop = 9999; await h.click('[data-sheet="s4"] [data-sheet-fold]'); await h.frame(); await h.frame();`);
    s = await ev(`return { cross: [...h.crossings(), ...h.inText()].length, dim: [...document.querySelectorAll('.txo-link:not(.is-picked)')].every((e) => getComputedStyle(e).opacity < 0.5), picked: document.querySelectorAll('.txo-link.is-picked').length, faults: h.faults() };`);
    ok(s.cross === 0 && s.dim && s.picked === 1 && s.faults.length === 0, `${tag}: scrolled and folded still beside the texts; the chosen link stands out (${J(s)})`);
    await shot(`${size[0]}-links-chosen-${lang}${dark === '1' ? '-dark' : ''}`);
  }

  /* ---- kept for the session ---- */
  {
    await open({ lang: 'de' }, [1280, 800]);
    const dealt = await ev(`return [...document.querySelectorAll('.txo-column')].map((c) => c.querySelectorAll('.txo-sheet').length);`);
    ok(dealt.join() === '1,2', `a long text keeps its column to itself, the short ones share the other (${dealt})`);
    await shot('1280-dealt');
    await open({ lang: 'en', texts: '4', keep: '1' }, [1280, 800]);
    ok((await ev(`return h.columns().length;`)) === 2, '1280×800: two columns');
    await ev(`await h.click('[data-sheet="s3"] [data-sheet-fold]'); await h.click('[data-sheet="s1"] [data-sheet-grip]'); await h.click('[data-sheet="s1"] [data-sheet-way="right"]'); o.zooms.by(1); await h.frame();`);
    const was = await ev(`return { c: h.columns(), px: h.px(), folded: document.querySelectorAll('.is-folded').length, work: JSON.stringify(o.snapshot()) };`);
    await shot('1280');
    await open({ lang: 'en', texts: '4', keep: '1' }, [1280, 800]);
    s = await ev(`return { c: h.columns(), px: h.px(), folded: document.querySelectorAll('.is-folded').length, work: JSON.stringify(o.snapshot()) };`);
    ok(J(s) === J(was) && s.folded === 1 && !/folded|scale|places/.test(s.work), `the table as it was left, and nothing of it in the work (${J(s.c)}, ${s.px} px)`);
    await ev(`sessionStorage.clear();`);
  }

  /* ---- the phone ---- */
  for (const [lang, size, dark] of [['de', [390, 844], '0'], ['pl', [360, 740], '1']]) {
    const tag = size.join('×');
    await open({ lang, texts: '4', verses: '2', dark }, size);
    s = await ev(`return { c: h.columns(), faults: h.faults() };`);
    ok(s.c.length === 1 && s.c[0].length === 4 && s.faults.length === 0, `${tag}: one column, nothing too small, cut or under the circle (${J(s)})`);
    await shot(`${size[0]}-open`);
    await ev(`h.root().scrollTop = 500; await h.frame();`);
    s = await ev(`const a = h.R(document.querySelector('.txo-bar')), b = h.R(h.sheet('s1').querySelector('.txo-sheet-head')); return { bar: a.t, head: b.t - a.b, faults: h.faults() };`);
    ok(s.bar === 0 && Math.abs(s.head) < 1 && s.faults.length === 0, `${tag}: scrolled, the bar and the head of the text stay in sight (${J(s)})`);
    await ev(`h.root().scrollTop = 0; await h.click('[data-sheet="s1"] [data-sheet-size="-1"]');`);
    s = await ev(`const b = h.body('s1'); return { inner: b.scrollHeight > b.clientHeight + 40, next: h.R(h.sheet('s2')).t < innerHeight };`);
    ok(s.inner, `${tag}: less room: the text scrolls inside (${J(s)})`);

    /* with a tool: one finger marks in the sheet, two scroll it, apart they zoom */
    await ev(`h.root().scrollTop = 0; __set.hand('mark'); h.body('s1').scrollTop = 120; await h.frame();`);
    let ws = await ev(`return h.seen('s1');`);
    await touch([[ws[2], ws[11]]]);
    s = await ev(`return { segs: h.segs(), top: h.body('s1').scrollTop };`);
    ok(J(s.segs) === J([['s1', ws[2].word, ws[11].word]]) && s.top === 120, `${tag}: a finger marks in the scrolled sheet (${J(s)})`);
    await ev(`run.load(null); await h.frame();`);
    const c = await ev(`return h.R(h.body('s1'));`);
    const px = await ev(`return h.px();`);
    await touch([[{ x: c.x - 60, y: c.y + 40 }, { x: c.x - 60, y: c.y - 40 }], [{ x: c.x + 60, y: c.y + 40 }, { x: c.x + 63, y: c.y - 40 }]]);
    await wait(400);
    s = await ev(`return { top: h.body('s1').scrollTop, px: h.px(), segs: h.segs().length };`);
    ok(s.top > 160 && s.px === px && s.segs === 0, `${tag}: two fingers side by side scroll the sheet and zoom nothing (${J(s)})`);
    await ev(`h.body('s1').scrollTop = 120; await h.frame();`);
    ws = await ev(`return h.seen('s1');`);
    /* the fingers around the middle of a word, so it is clear which word the view holds (between two lines it may take either) */
    const held = ws.slice().sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
    await touch([[{ x: held.x - 40, y: held.y }, { x: held.x - 75, y: held.y }], [{ x: held.x + 40, y: held.y }, { x: held.x + 75, y: held.y }]]);
    s = await ev(`return { px: h.px(), w: h.word('s1', ${held.word}).t, segs: h.segs().length, scale: o.look().scale, faults: h.faults() };`);
    ok(s.px > px * 1.25 && s.px < px * 1.9 && Math.abs(s.w - held.t) < 33 && s.segs === 0 && s.faults.length === 0, `${tag}: two fingers apart: larger letters, the word stays under them (${px} → ${s.px}, ${Math.round(held.t)} → ${Math.round(s.w)}, ${J(s.faults)})`);
    await shot(`${size[0]}-zoomed`);

    /* move with a finger, and with the buttons */
    await ev(`__set.hand(null); o.setLook({ ...o.look(), scale: 1 }); await h.click('[data-txo-all]'); h.root().scrollTop = 0; await h.frame();`);
    await shot(`${size[0]}-folded`);
    const g1 = await ev(`return h.R(h.sheet('s1').querySelector('[data-sheet-grip]'));`);
    const g3 = await ev(`const r = h.R(h.sheet('s3')); return { x: ${size[0]} - 60, y: r.b - 6 };`);
    await touch([[g1, g3]]);
    s = await ev(`return h.columns();`);
    ok(J(s) === J([['s2', 's3', 's1', 's4']]), `${tag}: a finger on the grip moves the sheet (${J(s)})`);
    await touch([[await ev(`return h.R(h.sheet('s1').querySelector('[data-sheet-grip]'));`), await ev(`return h.R(h.sheet('s1').querySelector('[data-sheet-grip]'));`)]]);
    s = await ev(`return [...h.sheet('s1').querySelectorAll('[data-sheet-way]')].map((b) => b.dataset.sheetWay);`);
    ok(J(s) === J(['up', 'down']), `${tag}: a tap on the grip shows up and down (${J(s)})`);
    await shot(`${size[0]}-ways`);
    await ev(`await h.click('[data-sheet="s1"] [data-sheet-way="up"]'); await h.click('[data-sheet="s1"] [data-sheet-way="up"]');`);
    ok(J(await ev(`return h.columns();`)) === J([['s1', 's2', 's3', 's4']]), `${tag}: up twice: first again`);
  }
} catch (e) {
  fails.push(`crashed: ${e?.stack ?? e}`);
  console.log(e);
} finally {
  if (browser !== null) await browser.close().catch(() => {});
  try { rmSync(work, { recursive: true, force: true }); } catch { /* held */ }
}
console.log(fails.length === 0 ? `app-text-table-check: ${passed} checks passed (pictures: ${SHOTS})` : `app-text-table-check: ${fails.length} FAILED, ${passed} passed`);
process.exit(fails.length === 0 ? 0 : 1);
