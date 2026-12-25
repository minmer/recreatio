/**
 * 2026-12-25 — MARKING WORDS WITH A FINGER, measured in a real browser with real touches (Chrome's own touch input over the page of
 * scripts/fixtures/text/view.tsx: the real text object and its real view, TEST WORDING). Checked at 390×844 (light, Polish) and 360×740
 * (dark, English), with the mouse at 1280×800:
 *   - with a tool that marks, one finger goes from the first word to the last in any direction (straight down, aslant) — nothing
 *     scrolls, every word between is taken; a drag ending between two lines or a tap between two words takes the nearest whole word;
 *     a slow tap is a tap (one word, no range);
 *   - two fingers scroll the text while a tool is held (no mark), and so does one finger beside the words; at the lower edge the text
 *     scrolls by itself and the end follows;
 *   - a window above the finger shows the word under it (the finger covers it); gone when the finger lifts;
 *   - a handle (≥ 44 px) pulled one word on, onto the next line, and past the other end (a range keeps one word);
 *   - a piece stretched into a piece of its own group becomes one piece;
 *   - the signs on the chosen piece (≥ 44 px): the join sign makes two neighbours one, the scissors cut it before the word, each one step
 *     of undo; keys S and J do the same;
 *   - without a tool a finger drag marks nothing.
 *
 * SHOTS=<dir> writes the pictures (default: documentation/cogita-workspaces/pictures/SCREEN). No browser: FAIL, unless NO_BROWSER=1.
 *   node scripts/app-text-select-check.mjs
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

/* Helpers inside the page: words and their boxes. */
const HELPERS = `(() => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
  const root = () => document.querySelector('.txo');
  const el = (w) => document.querySelector('[data-tx="lk"] [data-w="' + w + '"]');
  const box = (w) => { const e = el(w); const r = e.getBoundingClientRect(); return { w, x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, t: r.top, b: r.bottom, text: e.textContent }; };
  const words = () => [...document.querySelectorAll('[data-tx="lk"] [data-w]')].map((e) => box(Number(e.dataset.w)));
  /* the words of the line a word is on, and of the line after it */
  const lineOf = (w) => { const me = box(w); return words().filter((x) => Math.abs(x.y - me.y) < 4); };
  const nextLine = (w) => { const me = box(w); const below = words().filter((x) => x.y > me.y + 4); if (below.length === 0) return []; const y = Math.min(...below.map((x) => x.y)); return below.filter((x) => Math.abs(x.y - y) < 4); };
  const nearestX = (list, x) => list.slice().sort((p, q) => Math.abs((p.l + p.r) / 2 - x) - Math.abs((q.l + q.r) / 2 - x))[0];
  const segs = () => __run.state().segs.map((g) => [g.a, g.b, g.cat]);
  const sel = () => __selected.map((a) => a.at);
  const reset = async (hand) => { __run.load(null); __set.selected([]); __set.hand(hand); await frame(); root().scrollTop = 0; await frame(); };
  window.__h = { frame, root, el, box, words, lineOf, nextLine, nearestX, segs, sel, reset };
})()`;

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-text-select-check: no browser (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-text-select-check: no Edge/Chrome found.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'text-select-'));
let browser = null;
try {
  const html = await buildPage(work);
  browser = await Browser.launch();
  const page = await browser.newPage({ width: 390, height: 844, mobile: true });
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
  /** One finger (or several: `fingers` lists for each finger its points) along points, 16 px a step, 16 ms apart. */
  const touchPath = async (paths, { hold = 0, keep = false, step = 16 } = {}) => {
    const n = Math.max(1, ...paths.map((pts) => pts.slice(1).reduce((s, p, i) => s + Math.ceil(Math.hypot(p.x - pts[i].x, p.y - pts[i].y) / step), 0)));
    const at = (pts, k) => {
      /* the point a finger is at after k of n steps, evenly along its path */
      const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
      const total = lens.reduce((s, x) => s + x, 0);
      let d = total * k / n;
      for (let i = 0; i < lens.length; i += 1) { if (d <= lens[i] || i === lens.length - 1) { const f = lens[i] === 0 ? 1 : Math.min(1, d / lens[i]); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f }; } d -= lens[i]; }
      return pts[pts.length - 1];
    };
    const pointsAt = (k) => paths.map((pts, i) => ({ ...(pts.length === 1 ? pts[0] : at(pts, k)), id: i + 1, radiusX: 4, radiusY: 4 }));
    for (let i = 1; i <= paths.length; i += 1) await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pointsAt(0).slice(0, i) });
    if (paths.some((p) => p.length > 1)) for (let k = 1; k <= n; k += 1) { await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pointsAt(k) }); await wait(16); }
    if (hold > 0) await wait(hold);
    if (keep) return;
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await frame();
  };
  const touch = (pts, opts) => touchPath([pts], opts);
  const lift = async () => { await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await frame(); };
  const key = async (k) => {
    const code = `Key${k.toUpperCase()}`;
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, text: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
    await frame();
  };
  const shot = async (name) => writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot());
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  for (const [lang, size, dark] of [['pl', [390, 844], '0'], ['en', [360, 740], '1']]) {
    const tag = `${lang} ${size.join('×')}${dark === '1' ? ' dark' : ''}`;
    const name = `select-${size.join('x')}-${lang}${dark === '1' ? '-dark' : ''}`;
    await open({ lang, dark }, size);
    const lh = await ev(`return parseFloat(getComputedStyle(document.querySelector('.tx-v')).lineHeight);`);

    /* 1 — straight down, two lines: from a word to the word right below it */
    await ev(`await h.reset('mark');`);
    const a1 = await ev(`return h.box(30);`);
    const b1 = await ev(`const below = h.nextLine(h.nextLine(30)[0].w); return h.nearestX(below, ${a1.x});`);
    await touch([a1, b1]);
    let s = await ev(`return { segs: h.segs(), scroll: h.root().scrollTop };`);
    ok(same(s.segs, [[30, b1.w, 'act']]) && s.scroll === 0, `${tag}: straight down with a tool marks ${a1.text} … ${b1.text} and scrolls nothing (${JSON.stringify(s)})`);

    /* 2 — aslant: from a word to the first word two lines lower */
    await ev(`await h.reset('mark');`);
    const a2 = await ev(`return h.box(3);`);
    const b2 = await ev(`return h.nextLine(h.nextLine(3)[0].w)[0];`);
    await touch([a2, b2]);
    s = await ev(`return { segs: h.segs(), scroll: h.root().scrollTop };`);
    ok(same(s.segs, [[3, b2.w, 'act']]) && s.scroll === 0, `${tag}: aslant down-left marks 3 … ${b2.w} (${JSON.stringify(s)})`);

    /* 3 — sideways, then down into the gap between two lines: the nearest whole word, never a gap */
    await ev(`await h.reset('mark');`);
    const c3 = await ev(`return h.box(10);`);
    const gx = c3.x + 60;
    const gapY = await ev(`return h.nextLine(10)[0].t - 3;`);
    const may = await ev(`return [h.nearestX(h.lineOf(10), ${gx}).w, h.nearestX(h.nextLine(10), ${gx}).w];`);
    await touch([c3, { x: c3.x + 40, y: c3.y + 2 }, { x: gx, y: gapY }]);
    s = await ev(`return h.segs();`);
    ok(s.length === 1 && s[0][0] === 10 && may.includes(s[0][1]), `${tag}: a drag ending between two lines ends on the nearest word ${JSON.stringify(may)} (${JSON.stringify(s)})`);

    /* 4 — a tap in the gap between two words (nearer the right one): that word */
    await ev(`await h.reset('mark');`);
    const pair = await ev(`const ws = h.words(); for (let i = 20; i < 60; i += 1) { const p = ws.find((x) => x.w === i), q = ws.find((x) => x.w === i + 1); if (p && q && Math.abs(p.y - q.y) < 4 && q.l - p.r >= 3) return [p, q]; } return null;`);
    await touch([{ x: (pair[0].r + pair[1].l) / 2 + 1, y: pair[0].y }]);
    s = await ev(`return h.segs();`);
    ok(same(s, [[pair[1].w, pair[1].w, 'act']]), `${tag}: a tap between ${pair[0].text} | ${pair[1].text} takes the nearer word (${JSON.stringify(s)})`);

    /* 5 — a slow tap is a tap: one word, no range */
    await ev(`await h.reset('mark');`);
    const w5 = await ev(`return h.box(50);`);
    await touch([w5], { hold: 700 });
    s = await ev(`return h.segs();`);
    ok(same(s, [[50, 50, 'act']]), `${tag}: a slow tap with a tool takes one word (${JSON.stringify(s)})`);

    /* 6 — two fingers scroll the text while a tool is held: no mark */
    await ev(`await h.reset('mark');`);
    const mid = Math.round(size[1] * 0.6);
    await touchPath([[{ x: size[0] * 0.3, y: mid }, { x: size[0] * 0.3, y: mid - 220 }], [{ x: size[0] * 0.65, y: mid }, { x: size[0] * 0.65, y: mid - 220 }]]);
    await wait(400);
    s = await ev(`return { segs: h.segs(), scroll: h.root().scrollTop };`);
    ok(s.segs.length === 0 && s.scroll >= 150, `${tag}: two fingers scroll with a tool in the hand, nothing marked (${JSON.stringify(s)})`);

    /* 7 — one finger beside the words (the margin, or a verse number) scrolls by hand while a tool is held */
    await ev(`await h.reset('mark');`);
    const side = await ev(`
      const r = h.root().getBoundingClientRect();
      for (let y = Math.round(innerHeight * 0.45); y < innerHeight * 0.7; y += 6) for (let x = 2; x < 40; x += 2) {
        const e = document.elementFromPoint(x, y);
        if (e && e.closest('.txo') && !e.closest('[data-w]') && (!e.closest('.tx-text') || e.closest('[data-vn]'))) return { x, y, what: e.className };
      }
      return null;`);
    if (side === null) ok(false, `${tag}: a place beside the words to scroll from`);
    else {
      await touch([side, { x: side.x, y: side.y - 200 }]);
      await wait(300);
      s = await ev(`return { segs: h.segs(), scroll: h.root().scrollTop };`);
      ok(s.segs.length === 0 && s.scroll >= 120, `${tag}: one finger beside the words (${side.what}) scrolls, nothing marked (${JSON.stringify(s)})`);
    }

    /* 8 — at the lower edge the text scrolls by itself and the end follows */
    await ev(`await h.reset('mark');`);
    const a8 = await ev(`return h.box(30);`);
    const lastSeen = await ev(`return Math.max(...h.words().filter((x) => x.b < innerHeight).map((x) => x.w));`);
    await touch([a8, { x: size[0] / 2, y: size[1] - 14 }], { hold: 900 });
    s = await ev(`return { segs: h.segs(), scroll: h.root().scrollTop };`);
    ok(s.scroll > 40 && s.segs.length === 1 && s.segs[0][0] === 30 && s.segs[0][1] > lastSeen, `${tag}: at the lower edge the text scrolls and the end goes on past word ${lastSeen} (${JSON.stringify(s)})`);

    /* 9 — the window above the finger shows the word under it; gone when the finger lifts */
    await ev(`await h.reset('mark');`);
    const line = await ev(`return h.lineOf(40);`);
    const from9 = line[0]; const to9 = line[Math.min(3, line.length - 1)];
    await touch([from9, to9], { keep: true });
    const lens = await ev(`const e = document.querySelector('.txo-lens'); if (!e) return null; const r = e.getBoundingClientRect(); return { word: e.querySelector('b')?.textContent ?? '', all: e.textContent, t: r.top, b: r.bottom, l: r.left, r: r.right };`);
    ok(lens !== null && lens.word === to9.text && lens.b <= to9.y - 20 && lens.l >= 0 && lens.r <= size[0], `${tag}: the window above the finger shows «${to9.text}» (${JSON.stringify(lens)})`);
    await shot(`${name}-lens`);
    await lift();
    ok(await ev(`return document.querySelector('.txo-lens') === null;`), `${tag}: the window is gone when the finger lifts`);

    /* 10 — a handle: one word on, onto the next line, past the other end */
    const inLine = await ev(`const ws = h.words(); for (let i = 20; i < 70; i += 1) { const l = h.lineOf(i); if (l.length >= 4 && l[1].w === i && l[2].r - l[1].r >= 14) return i; } return 22;`);
    const handle = async (end) => ev(`const e = document.querySelector('.tx-h.is-${end}'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };`);
    const pull = async (end, from, to) => {
      const hb = await handle(end);
      const f = await ev(`return h.box(${from});`); const t = await ev(`return h.box(${to});`);
      const dx = end === 'b' ? t.r - f.r : t.l - f.l;
      await touch([hb, { x: hb.x + dx, y: hb.y + (t.y - f.y) }]);
    };
    await ev(`await h.reset(null); __set.selected([{ object: o.id, at: { t: 'lk', a: ${inLine}, b: ${inLine} } }]); await h.frame();`);
    const hb0 = await handle('b');
    ok(hb0.w >= 44 && hb0.h >= 44, `${tag}: a handle is a 44 px target (${hb0.w}×${hb0.h})`);
    await pull('b', inLine, inLine + 1);
    s = await ev(`return h.sel();`);
    ok(same(s, [{ t: 'lk', a: inLine, b: inLine + 1 }]), `${tag}: the right handle pulled one word on (${JSON.stringify(s)})`);
    const down = await ev(`return h.nearestX(h.nextLine(${inLine}), h.box(${inLine + 1}).r).w;`);
    await pull('b', inLine + 1, down);
    s = await ev(`return h.sel();`);
    ok(same(s, [{ t: 'lk', a: inLine, b: down }]), `${tag}: the right handle pulled onto the next line, word ${down} (${JSON.stringify(s)})`);
    await shot(`${name}-handle`);
    await pull('a', inLine, down + 2);
    s = await ev(`return h.sel();`);
    ok(same(s, [{ t: 'lk', a: down, b: down }]), `${tag}: the left handle pulled past the right end keeps one word (${JSON.stringify(s)})`);

    /* 11 — a piece stretched into a piece of its own group: one piece */
    await ev(`await h.reset(null); run.mark('lk', 20, 21, 'act'); run.mark('lk', 24, 25, 'act'); await h.frame();
      const g = run.state().segs.find((x) => x.a === 20); __set.selected([{ object: o.id, at: { mark: g.id, g: 'act', w: 21 } }]); await h.frame();`);
    await pull('b', 21, 24);
    s = await ev(`return h.segs();`);
    ok(same(s, [[20, 25, 'act']]), `${tag}: a piece stretched into its neighbour of the same group becomes one (${JSON.stringify(s)})`);

    /* 12 — the join sign: two neighbours of a group made one, one step of undo */
    await ev(`await h.reset(null); run.mark('lk', 30, 31, 'act'); run.mark('lk', 32, 33, 'act'); await h.frame();
      const g = run.state().segs.find((x) => x.a === 30); __set.selected([{ object: o.id, at: { mark: g.id, g: 'act', w: 30 } }]); await h.frame();`);
    const join = await ev(`const e = document.querySelector('.tx-cut.is-join'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, label: e.getAttribute('aria-label') };`);
    ok(join !== null && join.w >= 44 && join.h >= 44 && (join.label ?? '') !== '', `${tag}: the join sign is a named 44 px target (${JSON.stringify(join)})`);
    await ev(`h.root().scrollTop = Math.max(0, h.box(30).y - innerHeight / 3); await h.frame();`);
    await shot(`${name}-join`);
    if (join !== null) {
      const j = await ev(`const e = document.querySelector('.tx-cut.is-join'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };`);
      await touch([j]);
      s = await ev(`return { segs: h.segs(), sel: h.sel() };`);
      ok(same(s.segs, [[30, 33, 'act']]) && s.sel.length === 1 && typeof s.sel[0].mark === 'string', `${tag}: a tap on the join sign makes one piece, still chosen (${JSON.stringify(s)})`);
      await ev(`run.undo(); await h.frame();`);
      ok(same(await ev(`return h.segs();`), [[30, 31, 'act'], [32, 33, 'act']]), `${tag}: one step back: two pieces again`);
    }

    /* 13 — the scissors: the piece cut before the word, one step of undo */
    await ev(`await h.reset(null); run.mark('lk', 40, 43, 'act'); await h.frame();
      const g = run.state().segs[0]; __set.selected([{ object: o.id, at: { mark: g.id, g: 'act', w: 41 } }]); await h.frame();
      h.root().scrollTop = Math.max(0, h.box(40).y - innerHeight / 3); await h.frame();`);
    const cuts = await ev(`return [...document.querySelectorAll('.tx-cut.is-split')].map((e) => { const r = e.getBoundingClientRect(); return { before: Number(e.dataset.cutBefore), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });`);
    ok(same(cuts.map((c) => c.before).sort((p, q) => p - q), [41, 42]) && cuts.every((c) => c.w >= 44 && c.h >= 44), `${tag}: scissors on both sides of the word touched (${JSON.stringify(cuts.map((c) => [c.before, c.w, c.h]))})`);
    await shot(`${name}-split`);
    const at42 = cuts.find((c) => c.before === 42);
    if (at42 !== undefined) {
      await touch([at42]);
      s = await ev(`return { segs: h.segs(), sel: h.sel() };`);
      ok(same(s.segs, [[40, 41, 'act'], [42, 43, 'act']]), `${tag}: a tap on the scissors cuts the piece before word 42 (${JSON.stringify(s.segs)})`);
      ok(await ev(`const g = run.seg(__selected[0]?.at.mark); return g !== undefined && g.a === 40 && g.b === 41;`), `${tag}: the part with the word touched stays chosen`);
      await ev(`run.undo(); await h.frame();`);
      ok(same(await ev(`return h.segs();`), [[40, 43, 'act']]), `${tag}: one step back: one piece again`);
    }

    /* 14 — keys S and J: cut before the cursor's word, join again */
    await ev(`await h.reset(null); run.mark('lk', 40, 43, 'act'); await h.frame(); h.root().scrollTop = Math.max(0, h.box(40).y - innerHeight / 3); await h.frame();`);
    await touch([await ev(`return h.box(42);`)]);
    await ev(`h.root().focus(); await h.frame();`);
    await key('s');
    s = await ev(`return h.segs();`);
    ok(same(s, [[40, 41, 'act'], [42, 43, 'act']]), `${tag}: S cuts the chosen piece before the word of the cursor (${JSON.stringify(s)})`);
    await key('j');
    s = await ev(`return h.segs();`);
    ok(same(s, [[40, 43, 'act']]), `${tag}: J joins it with its neighbour again (${JSON.stringify(s)})`);

    /* 15 — without a tool, a finger drag marks nothing (it scrolls) */
    await ev(`await h.reset(null);`);
    const a15 = await ev(`return h.box(60);`);
    await touch([a15, { x: a15.x, y: a15.y - 200 }]);
    await wait(300);
    s = await ev(`return { segs: h.segs(), sel: h.sel(), scroll: h.root().scrollTop };`);
    ok(s.segs.length === 0 && s.sel.length === 0, `${tag}: without a tool a finger drag marks nothing (${JSON.stringify(s)})`);
  }

  /* the mouse at 1280: a drag from the first word to the last marks them; the chosen piece with its signs */
  {
    await open({ lang: 'de' }, [1280, 800]);
    await ev(`await h.reset('mark');`);
    const a = await ev(`return h.box(3);`); const b = await ev(`return h.box(9);`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y, button: 'none', buttons: 0, pointerType: 'mouse' });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'mouse' });
    for (let i = 1; i <= 12; i += 1) { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12, button: 'left', buttons: 1, pointerType: 'mouse' }); await wait(16); }
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'mouse' });
    await frame();
    const s = await ev(`return h.segs();`);
    ok(same(s, [[3, 9, 'act']]), `de 1280×800: a mouse drag marks 3 … 9 (${JSON.stringify(s)})`);
    await ev(`run.mark('lk', 10, 12, 'act'); __set.hand(null); await h.frame(); const g = run.state().segs.find((x) => x.a === 3); __set.selected([{ object: o.id, at: { mark: g.id, g: 'act', w: 5 } }]); await h.frame();`);
    await shot('select-1280x800-de');
  }
} catch (e) {
  fails.push(`crashed: ${e?.stack ?? e}`);
  console.log(e);
} finally {
  if (browser !== null) await browser.close().catch(() => {});
  try { rmSync(work, { recursive: true, force: true }); } catch { /* held */ }
}
console.log(fails.length === 0 ? `app-text-select-check: ${passed} checks passed (pictures: ${SHOTS})` : `app-text-select-check: ${fails.length} FAILED, ${passed} passed`);
process.exit(fails.length === 0 ? 0 : 1);
