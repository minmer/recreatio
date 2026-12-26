/**
 * 2026-12-24 (SCREEN §3, §8, §10.2) — THE TEXT ON THE BENCH, measured in a real browser (the page: scripts/fixtures/text/view.tsx — the
 * real text object and its real view over the fixture of the text lab, TEST WORDING). Checked, in Polish and German, at 390×844,
 * 1280×800, 360×740 and 844×390, light and dark:
 *   - the text starts beside / below the top-left circle (no word under it) and its end scrolls clear of the lower circles;
 *   - two UNMARKED words linked with a link tool by two taps (SCREEN §10.2) — one link, both pieces;
 *   - links are LINES: one per link with both ends here (no number), in the same line, across lines, several at one word side by side;
 *     no level piece of a line crosses a word, upright pieces only at their words or in the margin beside the text;
 *   - a tap on a line (hit area ≥ 24 px) chooses that link — with nothing in the hand and with a tool that does not work on links;
 *     the chosen line is drawn thicker; several links at one word are chosen one by one; `rectOf` knows words, marks and links;
 *   - the room for lines is there before the first link (nothing jumps when it comes);
 *   - more than twelve links in sight: numbers again; a link to another object: a number, its tap chooses it and goes to the other end;
 *   - `view.pale`: done marks and links pale.
 *
 * SHOTS=<dir> writes the pictures (default: documentation/cogita-workspaces/pictures/SCREEN). No browser: FAIL, unless NO_BROWSER=1.
 *   node scripts/app-text-view-check.mjs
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

/* Helpers inside the page: the geometry of the lines against the words. */
const HELPERS = `(() => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
  const root = () => document.querySelector('.txo');
  const word = (t, w) => document.querySelector('[data-tx="' + t + '"] [data-w="' + w + '"]');
  const rect = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  /* every line: its points in viewport px */
  const lines = () => [...document.querySelectorAll('.txo-link')].map((g) => {
    const svg = g.ownerSVGElement.getBoundingClientRect();
    const d = g.querySelector('.txo-link-line').getAttribute('d');
    const pts = [...d.matchAll(/[ML]([\\d.-]+) ([\\d.-]+)/g)].map((m) => [svg.left + Number(m[1]), svg.top + Number(m[2])]);
    return { id: g.getAttribute('data-line-of'), sheet: g.closest('.txo-sheet')?.dataset.sheet ?? null, pts, picked: g.classList.contains('is-picked'), pale: g.classList.contains('is-pale'), width: parseFloat(getComputedStyle(g.querySelector('.txo-link-line')).strokeWidth) };
  });
  /* pieces of lines that cross a word (level pieces anywhere, upright pieces except at their two ends' own words) */
  const crossings = () => {
    /* 2026-12-26: every text is a sheet that scrolls inside: a line of one sheet is cut at its edge, so only the words of that sheet count */
    const sheetOf = (e) => e.closest('.txo-sheet')?.dataset.sheet ?? null;
    const all = [...document.querySelectorAll('.txo [data-w]')].map((e) => ({ sheet: sheetOf(e), ...rect(e) }));
    const text = document.querySelector('.tx-text');
    const tr = text ? rect(text) : { l: 0, r: innerWidth };
    const out = [];
    for (const l of lines()) for (let i = 1; i < l.pts.length; i += 1) {
      const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]];
      const words = l.sheet === null ? all : all.filter((x) => x.sheet === l.sheet);
      const lo = { x: Math.min(x1, x2), y: Math.min(y1, y2) }; const hi = { x: Math.max(x1, x2), y: Math.max(y1, y2) };
      const endPiece = i === 1 || i === l.pts.length - 1;
      for (const w of words) {
        const level = Math.abs(y1 - y2) < 0.5;
        const hit = level ? (y1 > w.t + 1 && y1 < w.b - 1 && hi.x > w.l + 1 && lo.x < w.r - 1) : (x1 > w.l + 1 && x1 < w.r - 1 && hi.y > w.t + 1 && lo.y < w.b - 1);
        /* an end piece touches its own word at its edge only */
        if (hit && !(endPiece && !level && (Math.abs(lo.y - w.b) < 2 || Math.abs(hi.y - w.t) < 2 || Math.abs(hi.y - w.b) < 2 || Math.abs(lo.y - w.t) < 2))) out.push({ link: l.id, piece: i, x1, y1, x2, y2, w });
      }
      if (!endPiece && Math.abs(x1 - x2) < 0.5 && x1 > tr.l && x1 < tr.r) out.push({ link: l.id, piece: i, upright: 'inside the text', x1 });
    }
    return out;
  };
  /* 2026-12-26: a line stands beside the text: no piece of it inside the column of any text it passes */
  const inText = () => {
    const out = [];
    for (const l of lines()) for (const s of document.querySelectorAll('.tx-text')) {
      if (l.sheet !== null && l.sheet !== s.dataset.tx) continue;
      const b = rect(s);
      for (let i = 1; i < l.pts.length; i += 1) { const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]]; if (Math.max(x1, x2) > b.l && Math.min(x1, x2) < b.r && Math.max(y1, y2) > b.t && Math.min(y1, y2) < b.b) out.push([l.id, i, s.dataset.tx]); }
    }
    return out;
  };
  /* what stands at the ends of each link: its numbers beside the text and under the words (number, shape, colour, place) */
  const ends = () => [...document.querySelectorAll('.txo-link, .txo-tie')].flatMap((g) => [...g.querySelectorAll('.txo-badge')].map((b) => {
    const r = b.querySelector('path').getBoundingClientRect();
    return { id: g.dataset.lineOf ?? g.dataset.tieOf, at: g.matches('.txo-tie') ? 'words' : 'margin', n: b.textContent, look: [...b.classList].find((c) => c.startsWith('is-')).slice(3), colour: getComputedStyle(b.querySelector('path')).stroke, l: r.left, r: r.right, t: r.top, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, px: parseFloat(getComputedStyle(b.querySelector('text')).fontSize) };
  }));
  /* the middle of the longest piece of a line (where a finger taps it) */
  const tapPoint = (id) => {
    const l = lines().find((x) => x.id === id);
    let best = null;
    for (let i = 1; i < l.pts.length; i += 1) { const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]]; const len = Math.hypot(x2 - x1, y2 - y1); if (best === null || len > best.len) best = { len, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }; }
    return best;
  };
  window.__h = { frame, root, word, rect, lines, crossings, inText, ends, tapPoint };
})()`;

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-text-view-check: no browser (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-text-view-check: no Edge/Chrome found.');
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'text-view-'));
let browser = null;
try {
  const html = await buildPage(work);
  browser = await Browser.launch();
  const page = await browser.newPage({ width: 390, height: 844, mobile: true });
  const ev = (src) => page.evaluate(`(async () => { const h = __h; const run = __run; const o = __object; ${src} })()`);
  const open = async (params, [width, height]) => {
    await page.setViewport({ width, height, mobile: width < 900 });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: params.dark === '1' ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.navigate(`${pathToFileURL(html).href}?${new URLSearchParams(params)}`);
    await page.evaluate(HELPERS);
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 20000; const go = () => (window.__ready && document.querySelector(".txo [data-w]") ? r() : Date.now() > end ? no(new Error("no text")) : setTimeout(go, 30)); go(); })');
    await page.evaluate('__h.frame()');
  };
  const tap = async (x, y) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'mouse' });
    await page.evaluate('__h.frame()');
  };
  const tapWord = async (t, w) => { const c = await ev(`const e = h.word(${JSON.stringify(t)}, ${w}); e.scrollIntoView({ block: 'center' }); await h.frame(); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };`); await tap(c.x, c.y); };
  const shot = async (name) => writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot());

  for (const [lang, size, dark] of [['pl', [390, 844], '0'], ['de', [1280, 800], '0'], ['pl', [360, 740], '1'], ['de', [844, 390], '0'], ['pl', [1280, 800], '1']]) {
    const tag = `${lang} ${size.join('×')}${dark === '1' ? ' dark' : ''}`;
    const name = `text-${size.join('x')}-${lang}${dark === '1' ? '-dark' : ''}`;
    await open({ lang, dark }, size);

    /* the corners: no word under the top-left circle (72×72) */
    const under = await ev(`return [...document.querySelectorAll('.txo [data-w]')].map(h.rect).filter((r) => r.l < 72 && r.t < 72 && r.b > 0).length;`);
    ok(under === 0, `${tag}: no word under the top-left circle (${under})`);
    const lineHeightBefore = await ev(`return getComputedStyle(document.querySelector('.tx-v')).lineHeight;`);
    const firstTop = await ev(`return h.word('lk', 30).getBoundingClientRect().top + h.root().scrollTop;`);

    /* two unmarked words linked with the link tool by two taps (SCREEN §10.2) */
    await ev(`__set.hand('link');`);
    await page.evaluate('__h.frame()');
    await tapWord('lk', 1);
    await tapWord('lk', 6);
    const made = await ev(`return { links: run.state().links.length, segs: run.state().segs.map((g) => [g.a, g.b, g.cat]) };`);
    ok(made.links === 1 && made.segs.length === 2, `${tag}: two bare words linked by two taps (${JSON.stringify(made)})`);
    await ev(`__set.hand(null);`);

    /* more links: across lines, far away, several at one word */
    await ev(`
      const v = (i) => run.text('lk').verses[i];
      run.connect({ t: 'lk', a: 3, b: 3 }, { t: 'lk', a: v(1).start + 2, b: v(1).start + 2 }, 'mirror');
      const far = run.connect({ t: 'lk', a: 1, b: 1 }, { t: 'lk', a: v(4).start + 1, b: v(4).start + 2 }, 'citation');
      const m1 = run.mark('lk', v(2).start + 3, v(2).start + 5, 'act');
      run.connect(m1, { t: 'lk', a: v(3).start, b: v(3).start }, 'citation');
      run.connect(m1, { t: 'lk', a: v(2).start + 12, b: v(2).start + 12 }, 'mirror');
      await h.frame(); await h.frame();`);
    const lines = await ev(`return h.lines();`);
    const linkCount = await ev(`return run.state().links.length;`);
    ok(lines.length === linkCount, `${tag}: every link a line (${lines.length} of ${linkCount})`);
    ok(await ev(`return document.querySelectorAll('.txo .tx-num').length;`) === 0, `${tag}: no numbers while lines are drawn`);
    const cross = await ev(`return h.crossings();`);
    ok(cross.length === 0, `${tag}: no line across a word ${JSON.stringify(cross.slice(0, 3))}`);
    const inside = await ev(`return h.inText();`);
    ok(inside.length === 0, `${tag}: no piece of a line inside the text ${JSON.stringify(inside.slice(0, 3))}`);
    /* both ends of every link: the same number and colour, beside the text and under the words; nothing over anything else */
    const ends = await ev(`return h.ends();`);
    const by = (id) => ends.filter((x) => x.id === id);
    ok(lines.every((l) => by(l.id).filter((x) => x.at === 'margin').length === 2 && by(l.id).filter((x) => x.at === 'words').length === 2), `${tag}: every link has its number twice in the margin and under both passages`);
    ok(lines.every((l) => new Set(by(l.id).map((x) => x.colour)).size === 1 && new Set(by(l.id).map((x) => x.n.replace('?', ''))).size === 1), `${tag}: all numbers of a link are the same, in one colour`);
    ok(ends.every((x) => x.px >= 12), `${tag}: the numbers are at least 12 px`);
    const over = ends.flatMap((x, i) => ends.slice(i + 1).filter((y) => x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1).map((y) => [x.n, x.at, y.n, y.at]));
    ok(over.length === 0, `${tag}: no number over another ${JSON.stringify(over)}`);
    const far = await ev(`return h.ends().filter((x) => x.at === 'margin').flatMap((x) => { const w = run.state().links.find((l) => l.id === x.id); const mine = [w.a, w.b].map((id) => { const s = run.seg(id); const r = h.word(s.t, s.a).getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - x.y); }); return [Math.min(...mine)]; });`);
    ok(Math.max(...far) <= 36, `${tag}: the numbers stand at the height of their words (${far.map((x) => Math.round(x)).join(', ')} px away)`);
    /* what rests on what: a citation has one arrow, at the place touched second; a mirror none */
    const looks = await ev(`return run.state().links.map((l) => { const m = h.ends().filter((x) => x.id === l.id && x.at === 'margin'); const b = h.word('lk', run.seg(l.b).a).getBoundingClientRect(); const a = h.word('lk', run.seg(l.a).a).getBoundingClientRect(); const c = m.find((x) => x.look === 'carries'); const o = m.find((x) => x.look !== 'carries'); return { kind: l.kind, looks: m.map((x) => x.look).sort().join(), right: c === undefined ? null : Math.sign(c.y - o.y) === Math.sign(b.top - a.top) || Math.abs(b.top - a.top) < 2 }; });`);
    ok(looks.every((x) => (x.kind === 'mirror' ? x.looks === 'joined,joined' : x.looks === 'carries,rests' && x.right)), `${tag}: an arrow at the place that carries, none where equals are joined (${JSON.stringify(looks)})`);
    /* the numbers under the words keep clear of the next line's letters */
    const tight = await ev(`return h.ends().filter((x) => x.at === 'words').filter((x) => [...document.querySelectorAll('.txo [data-w]')].map((e) => ({ ...h.rect(e), fs: parseFloat(getComputedStyle(e).fontSize) })).some((w) => x.l < w.r && x.r > w.l && x.b > w.t + 0.35 * w.fs && x.t < w.b - 0.35 * w.fs)).length;`);
    ok(tight === 0, `${tag}: no number over a letter (${tight})`);
    ok(await ev(`return getComputedStyle(document.querySelector('.tx-v')).lineHeight;`) === lineHeightBefore
      && Math.abs(await ev(`return h.word('lk', 30).getBoundingClientRect().top + h.root().scrollTop;`) - firstTop) < 1, `${tag}: nothing moved when the links came`);
    await ev(`h.root().scrollTop = 0; await h.frame();`);
    await shot(`${name}-lines`);

    /* a tap on a line chooses it — with nothing in the hand, and with a tool that does not work on links */
    const ids = lines.map((l) => l.id);
    for (const [k, hand] of [[0, null], [3, 'mark'], [4, null]]) {
      await ev(`__set.hand(${JSON.stringify(hand)}); __set.selected([]);`);
      await page.evaluate('__h.frame()');
      const p = await ev(`const l = h.lines().find((x) => x.id === ${JSON.stringify(ids[k])}); const e = document.querySelector('[data-line="${ids[k]}"]'); const pt = h.tapPoint(${JSON.stringify(ids[k])}); if (pt.y < 80 || pt.y > innerHeight - 100) { h.root().scrollTop += pt.y - innerHeight / 2; await h.frame(); } return h.tapPoint(${JSON.stringify(ids[k])});`);
      /* beside the drawn line, inside its hit area, where no other line is nearer */
      const off = await ev(`const me = h.lines().find((x) => x.id === ${JSON.stringify(ids[k])}); const near = (x, y, l) => { let b = 1e9; for (let i = 1; i < l.pts.length; i += 1) { const [[x1, y1], [x2, y2]] = [l.pts[i - 1], l.pts[i]]; const dx = x2 - x1, dy = y2 - y1; const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / ((dx * dx + dy * dy) || 1))); b = Math.min(b, Math.hypot(x - x1 - t * dx, y - y1 - t * dy)); } return b; }; for (const d of [9, -9, 6, -6, 3, -3, 0]) { const y = ${p.y} + d; if (h.lines().every((l) => l.id === me.id || near(${p.x}, y, l) > Math.abs(d) + 1)) return d; } return 0;`);
      await tap(p.x, p.y + off);
      const sel = await ev(`return __selected.map((a) => a.at.link ?? null);`);
      ok(sel.length === 1 && sel[0] === ids[k], `${tag}: a tap ${off} px beside line ${ids[k]} chooses it (${hand ?? 'hand'}) → ${JSON.stringify(sel)}`);
      const picked = (await ev(`return h.lines();`)).find((l) => l.id === ids[k]);
      ok(picked?.picked === true && picked.width >= 4, `${tag}: the chosen line is thicker (${picked?.width})`);
      if (k === 0) await shot(`${name}-chosen`);
      if (k === 0) ok(await ev(`return parseFloat(getComputedStyle(document.querySelector('.txo-link-hit')).strokeWidth);`) >= 24, `${tag}: the hit area of a line is 24 px wide`);
    }
    await ev(`__set.hand(null);`);
    /* a tap on a number under the words chooses its link */
    await ev(`__set.selected([]); await h.frame();`);
    const tag3 = await ev(`document.querySelector('[data-tie-of="${ids[2]}"] .txo-badge').scrollIntoView({ block: 'center' }); await h.frame(); return h.ends().find((x) => x.id === ${JSON.stringify(ids[2])} && x.at === 'words');`);
    await tap(tag3.x, tag3.y);
    ok((await ev(`return __selected.map((a) => a.at.link ?? null);`)).join() === ids[2], `${tag}: a tap on a number under the words chooses its link`);
    /* rectOf: words, a mark, a link */
    const rects = await ev(`const m = run.state().segs.find((g) => g.cat === 'act'); return [o.rectOf({ object: o.id, at: { t: 'lk', a: 1, b: 2 } }), o.rectOf({ object: o.id, at: { mark: m.id } }), o.rectOf({ object: o.id, at: { link: ${JSON.stringify(ids[0])} } })];`);
    ok(rects.every((r) => r !== null && r.w > 0 && r.h > 0), `${tag}: rectOf for words, a mark and a link ${JSON.stringify(rects)}`);
    /* removed by its own address: only that line goes */
    await ev(`o.perform({ remove: 'a' }, { a: [{ object: o.id, at: { link: ${JSON.stringify(ids[3])} } }] }); await h.frame(); await h.frame();`);
    ok((await ev(`return h.lines().map((l) => l.id);`)).join() === ids.filter((x) => x !== ids[3]).join(), `${tag}: one link of a word taken away, the other stays`);
    /* pale */
    await ev(`__set.pale({ groups: ['act'], links: [{ object: o.id, at: { link: ${JSON.stringify(ids[0])} } }] }); await h.frame();`);
    ok(await ev(`return h.lines().find((l) => l.id === ${JSON.stringify(ids[0])}).pale && document.querySelector('.tx-seg.is-pale') !== null;`), `${tag}: done links and marks pale`);
    await ev(`h.root().scrollTop = 0; await h.frame();`);
    if (size[0] === 390) await shot(`${name}-pale`);
    await ev(`__set.pale(undefined);`);
    /* the end scrolls clear of the lower circles */
    const end = await ev(`const r = h.root(); r.scrollTop = r.scrollHeight; await h.frame(); const ws = [...document.querySelectorAll('.txo [data-w]')]; const last = ws[ws.length - 1].getBoundingClientRect(); return { last: last.bottom, h: innerHeight };`);
    ok(end.last < end.h - 64, `${tag}: the last word scrolls clear of the lower circles (${end.last.toFixed(0)} of ${end.h})`);
    if (size[0] === 390) await shot(`${name}-end`);
    /* too many: numbers again; a number chooses its link */
    await ev(`h.root().scrollTop = 0; for (let i = 0; i < 9; i += 1) run.connect({ t: 'lk', a: 60 + i, b: 60 + i }, { t: 'lk', a: 80 + i, b: 80 + i }, 'citation'); await h.frame(); await h.frame();`);
    const many = await ev(`return { lines: h.lines().length, nums: document.querySelectorAll('.txo .tx-num').length, links: run.state().links.length };`);
    ok(many.links > 12 && many.lines === 0 && many.nums >= many.links, `${tag}: more than twelve links: numbers (${JSON.stringify(many)})`);
    const num = await ev(`const e = document.querySelector('.txo .tx-num'); e.scrollIntoView({ block: 'center' }); await h.frame(); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, link: e.dataset.link };`);
    await tap(num.x, num.y);
    ok((await ev(`return __selected.map((a) => a.at.link ?? null);`))[0] === num.link, `${tag}: a tap on a number chooses its link`);
    if (size[0] === 390) await shot(`${name}-numbers`);
  }

  /* room for lines from the start: the same text with and without its first link has the same line height */
  {
    await open({ lang: 'pl' }, [390, 844]);
    const a = await ev(`return [getComputedStyle(document.querySelector('.tx-v')).lineHeight, h.word('lk', 40).getBoundingClientRect().top];`);
    await ev(`run.connect({ t: 'lk', a: 2, b: 2 }, { t: 'lk', a: 4, b: 4 }, 'citation'); await h.frame(); await h.frame();`);
    const b = await ev(`return [getComputedStyle(document.querySelector('.tx-v')).lineHeight, h.word('lk', 40).getBoundingClientRect().top];`);
    ok(a[0] === b[0] && Math.abs(a[1] - b[1]) < 1, `the first link moves nothing (${JSON.stringify(a)} → ${JSON.stringify(b)})`);
    /* zoom 2: one verse, its links as lines */
    await ev(`run.connect({ t: 'lk', a: 6, b: 6 }, { t: 'lk', a: 12, b: 13 }, 'mirror'); __set.zoom(2); await h.frame(); await h.frame();`);
    ok((await ev(`return h.lines().length;`)) === 2 && (await ev(`return h.crossings().length;`)) === 0, 'close zoom: the links of the verse as lines, across no word');
    ok((await ev(`return h.inText().length;`)) === 0, 'close zoom: the lines beside the text');
    await shot('text-390x844-pl-close');
    /* joined again the other way round: the arrow turns, the number stays */
    const turned = await ev(`const l = run.state().links[0]; const n = run.state().links.length; const was = h.ends().find((x) => x.id === l.id && x.look === 'carries' && x.at === 'words').x; run.connect(l.b, l.a, l.kind); await h.frame(); await h.frame(); const m = run.state().links.find((x) => x.id === l.id); return { same: m.n === l.n && run.state().links.length === n, turned: m.a === l.b && m.b === l.a, was, now: h.ends().find((x) => x.id === l.id && x.look === 'carries' && x.at === 'words').x };`);
    ok(turned.same && turned.turned && Math.abs(turned.was - turned.now) > 4, `joined the other way round: the arrow turns, the number stays (${JSON.stringify(turned)})`);
    /* a second object (one per text): a link into the other text keeps its number, its tap goes there */
    await open({ lang: 'pl', apart: '1' }, [390, 844]);
    await ev(`run.connect({ t: 'lk', a: 2, b: 2 }, { t: 'iz', a: 0, b: 1 }, 'citation'); run.connect({ t: 'lk', a: 5, b: 5 }, { t: 'lk', a: 9, b: 9 }, 'mirror'); await h.frame(); await h.frame();`);
    ok((await ev(`return [h.lines().length, document.querySelectorAll('.txo .tx-num').length];`)).join() === '1,1', 'apart: a line here, a number to the other text');
    await shot('text-390x844-pl-other-object');
  }
} catch (e) {
  fails.push(`crashed: ${e?.stack ?? e}`);
  console.log(e);
} finally {
  if (browser !== null) await browser.close().catch(() => {});
  try { rmSync(work, { recursive: true, force: true }); } catch { /* held */ }
}
console.log(fails.length === 0 ? `app-text-view-check: ${passed} checks passed (pictures: ${SHOTS})` : `app-text-view-check: ${fails.length} FAILED, ${passed} passed`);
process.exit(fails.length === 0 ? 0 : 1);
