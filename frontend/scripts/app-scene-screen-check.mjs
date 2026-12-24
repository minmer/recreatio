/**
 * 2026-12-24 — A SCENE ON THE NEW SCREEN OF THE BENCH (order SCREEN §3, §8, §9; `bench/objects/sceneObject.ts`, `LiveDrawing.tsx` in object
 * mode, `scene/wires.ts`), measured in a real browser at 390×844 and 1280×800 (the page: scripts/fixtures/scene/screen.tsx):
 *
 *   1. around the corners: with the corners a bench covers, no part of a neutral circuit (battery, switch, resistor, LED, a second
 *      resistor) starts under one of them, and the drawing is at least as large as with plain top/bottom margins; without corners it
 *      fills its place as before
 *   2. no measuring panel and no note over the scene (no `.so-layers`, `.so-readouts`, `.so-say` in it) — also on the blinker of the fixture
 *   3. a wire the learner draws goes around a part that stands between its ends, never through a part; the router alone (`corners`)
 *      finds a way around two walls where none of its quick tries does
 *   4. a tap on a wire selects it (`onSelect({ link })`) with an empty hand AND with the connecting tool in the hand, also 11 px beside
 *      the line (hit ≥ 24 px); the chosen wire is drawn thicker; the next tap with the tool on a terminal still applies the tool
 *   5. `rectOf` for a part, a terminal and a wire (inside the stage); `links()` gives the learner's wire with its own address only
 *   6. `view.pale`: the wire listed is pale
 *   7. `measures()`: the readouts with units; `MeasureView`: a table with the same rows and the graph; `notice()`: a short circuit is
 *      danger (and the listeners heard it), without it no danger
 *
 * SHOTS=<dir> writes the pictures (scene-*.png). No browser: FAIL, unless NO_BROWSER=1 (SKIP). VERBOSE=1 prints every check.
 *
 *   node scripts/app-scene-screen-check.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Browser, findBrowser } from '../mcp/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..');
const SHOTS = process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
const VERBOSE = process.env.VERBOSE === '1';
const fails = [];
let passed = 0;
const ok = (cond, label) => { if (cond) { passed += 1; if (VERBOSE) console.log('  ok  ', label); } else { fails.push(label); console.log('  FAIL', label); } };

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
  writeFileSync(join(out, 'entry.ts'), `import './dicts';\nimport ${lit(join(HERE, 'fixtures/scene/screen.tsx'))};\n`);
  await build({
    entryPoints: { screen: join(out, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(out, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')],
    loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const html = join(out, 'screen.html');
  writeFileSync(html, `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="out/screen.css"></head><body><div id="root"></div><script src="out/screen.js"></script></body></html>`);
  return html;
}

/* -- the router alone (pure) --------------------------------------------------------------------------------------------------------- */
{
  const work = mkdtempSync(join(tmpdir(), 'scene-wires-'));
  try {
    await build({ entryPoints: [join(FE, 'src/app/pages/motion/scene/wires.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'wires.mjs'), logLevel: 'error' });
    const { corners } = await import(pathToFileURL(join(work, 'wires.mjs')).href);
    const through = ([x1, y1], [x2, y2], b) => Math.max(x1, x2) > b.x + 1 && Math.min(x1, x2) < b.x + b.w - 1 && Math.max(y1, y2) > b.y + 1 && Math.min(y1, y2) < b.y + b.h - 1;
    const clear = (way, boxes) => way.every((p, i) => i === 0 || boxes.every((b) => !through(way[i - 1], p, b)));
    const A = { x: -30, y: -10, w: 30, h: 20 };
    const B = { x: 300, y: -10, w: 30, h: 20 };
    const walls = [{ x: 100, y: -100, w: 20, h: 200 }, { x: 200, y: -150, w: 20, h: 140 }, { x: 200, y: 10, w: 20, h: 140 }];
    const way = corners([0, 0], [1, 0], [300, 0], [-1, 0], [A, B, ...walls]);
    ok(clear(way, [A, B, ...walls]) && way[0][0] === 0 && way[way.length - 1][0] === 300, `router: around two walls and through the gap (${JSON.stringify(way)})`);
    ok(way.slice(1).every((p, i) => p[0] === way[i][0] || p[1] === way[i][1]), 'router: at right angles only');
    const simple = corners([0, 0], [1, 0], [200, 0], [-1, 0], [A, { x: 200, y: -10, w: 30, h: 20 }, { x: 80, y: -20, w: 40, h: 40 }]);
    ok(clear(simple, [{ x: 80, y: -20, w: 40, h: 40 }]) && simple.length === 4, `router: one part between the ends — two corners around it (${JSON.stringify(simple)})`);
    const t0 = performance.now();
    for (let i = 0; i < 50; i += 1) corners([0, 0], [1, 0], [300, i], [-1, 0], [A, B, ...walls]);
    ok((performance.now() - t0) / 50 < 8, `router: a way around in ${((performance.now() - t0) / 50).toFixed(2)} ms (< 8 ms)`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}

/* -- the browser --------------------------------------------------------------------------------------------------------------------- */

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-scene-screen-check: no browser found (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-scene-screen-check: no Edge/Chrome found (BROWSER_EXE), or NO_BROWSER=1 to skip.');
  process.exit(1);
}

const HELPERS = `(() => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const meet = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
  /* the parts as drawn (the elements of the scene, not the connections), in viewport px */
  const parts = () => [...document.querySelectorAll('.lv.is-object [data-thing]')].filter((g) => !g.classList.contains('is-link')).map((g) => ({ id: g.dataset.thing, ...R(g) })).filter((r) => r.w > 0);
  const corners = () => [...document.querySelectorAll('.ss-corner')].map(R);
  /* a point on a wire (its middle), and a point beside it at a right angle */
  const onWire = (id, beside = 0) => {
    const path = document.querySelector('[data-thing="' + id + '"] .sc-link');
    const len = path.getTotalLength();
    const m = path.getScreenCTM();
    const at = (l) => { const p = path.getPointAtLength(l); return [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]; };
    /* half way along (far from the terminals at its ends), and the direction of the wire there */
    const p = at(len / 2), a = at(len / 2 - 1), b = at(len / 2 + 1);
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    return [p[0] - (dy / n) * beside, p[1] + (dx / n) * beside];
  };
  window.__h = { frame, R, meet, parts, corners, onWire };
})()`;

const work = mkdtempSync(join(tmpdir(), 'scene-screen-'));
let browser = null;
try {
  const html = await buildPage(work);
  if (process.env.ONLY_BUILD === '1') { console.log(pathToFileURL(html).href); process.exit(0); }
  const url = (params) => `${pathToFileURL(html).href}?${new URLSearchParams(params)}`;
  browser = await Browser.launch();
  const page = await browser.newPage({ width: 390, height: 844, mobile: true });
  let mobile = true;
  const open = async (params, size) => {
    mobile = size[0] < 900;
    await page.setViewport({ width: size[0], height: size[1], mobile });
    await page.navigate(url(params));
    await page.evaluate(HELPERS);
    await page.evaluate('new Promise((r, no) => { const end = Date.now() + 20000; const go = () => (document.querySelector(".lv.is-object [data-thing]") && window.__scene ? r() : Date.now() > end ? no(new Error("the scene did not appear")) : setTimeout(go, 30)); go(); })');
    await page.evaluate('__h.frame().then(__h.frame)');
  };
  const ev = (src) => page.evaluate(`(async () => { const h = __h; const S = () => window.__scene; ${src} })()`);
  const shot = async (name) => { if (SHOTS !== null) writeFileSync(join(SHOTS, `${name}.png`), await page.screenshot()); };
  /* a real tap: a finger on a phone, the mouse on a computer */
  const tap = async ([x, y]) => {
    if (mobile) {
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
    await page.evaluate('__h.frame()');
    /* two taps in a row would zoom: wait it out */
    await new Promise((r) => setTimeout(r, 380));
  };

  for (const size of [[390, 844], [1280, 800]]) {
    const tag = size.join('x');
    /* -- 1. around the corners ----------------------------------------------------------------------------------------------- */
    await open({ case: 'neutral', corners: '0' }, size);
    const plain = await ev(`const p = h.parts(); const xs = p.flatMap((r) => [r.x, r.x + r.w]), ys = p.flatMap((r) => [r.y, r.y + r.h]); const vb = document.querySelector('.lv.is-object .lv-stage').viewBox.baseVal; const st = h.R(document.querySelector('.lv.is-object .lv-stage')); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), dw: vb.width, dh: vb.height, W: st.w, H: st.h };`);
    await open({ case: 'neutral' }, size);
    const fit = await ev(`const p = h.parts(), c = h.corners(); const xs = p.flatMap((r) => [r.x, r.x + r.w]), ys = p.flatMap((r) => [r.y, r.y + r.h]);
      return { under: p.filter((r) => c.some((k) => h.meet(r, k))).map((r) => r.id), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), work: h.R(document.querySelector('.ss-work')), tl: c[0], bl: c[2], br: c[3] };`);
    ok(fit.under.length === 0, `${tag}: no part under a corner (${fit.under.join(' ') || 'none'})`);
    /* at least as large as with a margin of the top corner above and of the larger lower one below (the simple fit) */
    /* the simple fit: a margin of the top-left corner above, of the larger lower one below */
    const simpleK = Math.min(plain.W / plain.dw, (plain.H - fit.tl.h - Math.max(fit.bl.h, fit.br.h) - 12) / plain.dh) / Math.min(plain.W / plain.dw, plain.H / plain.dh);
    ok(fit.w >= plain.w * simpleK - 2, `${tag}: around the corners the drawing is at least as large as with the simple fit (${(simpleK * 100).toFixed(0)} %): `
      + `${tag}: the drawing keeps its size around the corners (${fit.w.toFixed(0)} px wide, without corners ${plain.w.toFixed(0)})`);
    await shot(`scene-${tag}-corners`);

    /* -- 2. nothing laid over the scene -------------------------------------------------------------------------------------- */
    const over = await ev(`return document.querySelectorAll('.lv.is-object .so-layers, .lv.is-object .so-readouts, .lv.is-object .so-say, .lv.is-object .lv-say, .lv.is-object .sc-scopes').length;`);
    ok(over === 0, `${tag}: no measuring panel and no note over the scene (${over})`);

    /* -- 3. the learner's wire around the part between ------------------------------------------------------------------------- */
    const routed = await ev(`
      const o = S().object;
      const done = S().connect({ object: 'scene', at: { part: 'led', port: 'cathode' } }, { object: 'scene', at: { part: 'bat', port: 'minus' } });
      await h.frame();
      const scene = o.program.world.scene;
      const wire = o.program.world.ordered().find((t) => t.ends !== null && t.ends.includes('led.cathode') && t.ends.includes('bat.minus'));
      const way = wire === undefined ? [] : scene.route(wire);
      const boxes = scene.elements().filter((t) => t.place === null && t.kind.spec.name !== 'joint').map((t) => { const [w, hh] = scene.sizeOf(t); return { id: t.id, x: t.env.x - w / 2, y: t.env.y - hh / 2, w, h: hh }; });
      const through = ([x1, y1], [x2, y2], b) => Math.max(x1, x2) > b.x + 1 && Math.min(x1, x2) < b.x + b.w - 1 && Math.max(y1, y2) > b.y + 1 && Math.min(y1, y2) < b.y + b.h - 1;
      const hit = boxes.filter((b) => way.some((p, i) => i > 0 && through(way[i - 1], p, b))).map((b) => b.id);
      const r2 = boxes.find((b) => b.id === 'r2');
      /* does the way pass the second resistor (it stands between the ends: a straight or a one-corner way would run through it)? */
      return { done, id: wire?.id ?? null, way, hit, around: r2 !== undefined && way.some((p) => p[1] < r2.y || p[1] > r2.y + r2.h) };`);
    ok(routed.done && routed.id !== null, `${tag}: the learner's wire is drawn`);
    ok(routed.hit.length === 0, `${tag}: it runs through no part (${routed.hit.join(' ') || 'none'}; ${JSON.stringify(routed.way)})`);
    await shot(`scene-${tag}-routed`);

    /* -- 5. links(), rectOf ----------------------------------------------------------------------------------------------------- */
    const lr = await ev(`
      const o = S().object;
      const links = o.links();
      const stage = h.R(document.querySelector('.lv.is-object .lv-stage'));
      const inside = (r) => r !== null && r.x >= stage.x - 1 && r.y >= stage.y - 1 && r.x + r.w <= stage.x + stage.w + 1 && r.y + r.h <= stage.y + stage.h + 1;
      const part = o.rectOf({ object: 'scene', at: { part: 'r' } }), port = o.rectOf({ object: 'scene', at: { part: 'led', port: 'cathode' } }), wire = o.rectOf({ object: 'scene', at: { link: '${routed.id}' } });
      return { n: links.length, at: links[0]?.at ?? null, a: links[0]?.a ?? null, kind: links[0]?.kind, part: inside(part), port: inside(port) && port.w < 40, wire: inside(wire), none: o.rectOf({ object: 'scene', at: { part: 'nobody' } }) };`);
    ok(lr.n === 1 && lr.at?.at?.link === routed.id && lr.kind === 'wire' && lr.a?.at?.part !== undefined, `${tag}: links() gives the learner's wire only, with its own address (${JSON.stringify(lr.at)})`);
    ok(lr.part && lr.port && lr.wire && lr.none === null, `${tag}: rectOf a part, a terminal, a wire (inside the stage), nothing for what is not there (${JSON.stringify(lr)})`);

    /* -- 4. a tap on the wire selects it, empty hand and with the tool ------------------------------------------------------------- */
    const mid = await ev(`return h.onWire('${routed.id}');`);
    await tap(mid);
    let sel = await ev(`const l = S().log; return { last: l[l.length - 1] ?? null, picked: document.querySelectorAll('.so-link-picked').length, thick: (() => { const p = document.querySelector('.so-link-picked'); return p ? parseFloat(getComputedStyle(p).strokeWidth) : 0; })() };`);
    ok(sel.last?.kind === 'select' && sel.last.at?.at?.link === routed.id, `${tag}: a tap on the wire with an empty hand selects it (${JSON.stringify(sel.last)})`);
    ok(sel.picked === 1 && sel.thick >= 5, `${tag}: the chosen wire is drawn thicker (${sel.thick}px)`);
    await shot(`scene-${tag}-selected`);
    await ev(`S().setHand(true); await h.frame();`);
    const beside = await ev(`return h.onWire('${routed.id}', 11);`);
    await tap(beside);
    sel = await ev(`const l = S().log; return { last: l[l.length - 1] ?? null };`);
    ok(sel.last?.kind === 'select' && sel.last.at?.at?.link === routed.id, `${tag}: with the connecting tool in the hand, a tap 11 px beside the wire selects it, not the tool (${JSON.stringify(sel.last)})`);
    const term = await ev(`const r = S().object.rectOf({ object: 'scene', at: { part: 'r2', port: 'a' } }); return [r.x + r.w / 2, r.y + r.h / 2];`);
    await tap(term);
    sel = await ev(`const l = S().log; return { last: l[l.length - 1] ?? null };`);
    ok((sel.last?.kind === 'apply' || sel.last?.kind === 'second') && sel.last.at?.at?.part === 'r2', `${tag}: the tool stays: a tap on a terminal applies it (${JSON.stringify(sel.last)})`);
    await ev(`S().setHand(false); await h.frame();`);

    /* -- 6. pale ------------------------------------------------------------------------------------------------------------------ */
    const pale = await ev(`S().setPale([{ object: 'scene', at: { link: 'w2' } }], []); await h.frame(); await new Promise((r) => setTimeout(r, 450)); const g = document.querySelector('[data-thing="w2"]'); const r = g.classList.contains('is-pale') && parseFloat(getComputedStyle(g).opacity) < 0.5; S().setPale([], []); await h.frame(); return r;`);
    ok(pale, `${tag}: a link listed in view.pale is drawn pale`);

    /* -- 7. measures, MeasureView, notice -------------------------------------------------------------------------------------------- */
    const ms = await ev(`
      const o = S().object;
      const m = o.measures();
      S().setMeasure(true); await h.frame(); await h.frame();
      const rows = [...document.querySelectorAll('.ss-box [data-so-measure]')].map((r) => r.dataset.soMeasure);
      const graph = document.querySelectorAll('.ss-box .sc-scope').length;
      return { m, rows, graph };`);
    ok(ms.m.length === 2 && ms.m.every((v) => /mA|V/.test(v.value) && v.label.length > 0), `${tag}: measures() — the readouts with their units (${ms.m.map((v) => v.label + ' ' + v.value).join(', ')})`);
    ok(ms.rows.length === ms.m.length && ms.graph >= 1, `${tag}: MeasureView — the table with the same rows and the graph (${ms.rows.length} rows, ${ms.graph} graph)`);
    await shot(`scene-${tag}-measures`);
    const nt = await ev(`
      const o = S().object;
      let heard = 0; const off = o.subscribe(() => { heard += 1; });
      const before = o.notice();
      const snap = JSON.parse(JSON.stringify(o.snapshot()));
      S().setMeasure(false);
      S().connect({ object: 'scene', at: { part: 'sw', port: 'a' } }, { object: 'scene', at: { part: 'bat', port: 'minus' } });
      await h.frame(); await new Promise((r) => setTimeout(r, 160));
      const short = o.notice();
      await h.frame();
      const line = document.querySelector('[data-ss-notice]').dataset.ssNotice;
      return { before, short, heard, line, snap };`);
    ok(nt.before === null || nt.before.danger === false, `${tag}: notice() — without a short circuit no danger (${JSON.stringify(nt.before)})`);
    ok(nt.short?.danger === true && nt.short.text.length > 0 && nt.heard > 0, `${tag}: notice() — a short circuit is danger, the listeners heard it (${JSON.stringify(nt.short)})`);
    await shot(`scene-${tag}-short`);
    await ev(`S().object.load(${JSON.stringify(nt.snap)}); await h.frame();`);
    const back = await ev(`return S().object.notice();`);
    ok(back === null || back.danger === false, `${tag}: back without the short circuit: no danger`);

    /* -- 2b. the blinker: nothing over it ----------------------------------------------------------------------------------------------- */
    await open({ case: 'blinker' }, size);
    const bl = await ev(`const p = h.parts(), c = h.corners(); return { over: document.querySelectorAll('.lv.is-object .so-layers, .lv.is-object .so-readouts, .lv.is-object .so-say, .lv.is-object .sc-scopes').length, under: p.filter((r) => c.some((k) => h.meet(r, k))).map((r) => r.id), m: S().object.measures().map((v) => v.label) };`);
    ok(bl.over === 0, `${tag}: the blinker: no panel over it`);
    ok(bl.under.length === 0, `${tag}: the blinker: no part under a corner (${bl.under.join(' ') || 'none'})`);
    ok(bl.m.length === 2, `${tag}: the blinker's two readouts are its measurements (${bl.m.join(', ')})`);
    await shot(`scene-${tag}-blinker`);
    await open({ case: 'blinker', measure: '1' }, size);
    await shot(`scene-${tag}-blinker-measures`);
    await open({ case: 'neutral', dark: '1' }, size);
    await ev(`S().connect({ object: 'scene', at: { part: 'led', port: 'cathode' } }, { object: 'scene', at: { part: 'bat', port: 'minus' } }); await h.frame();`);
    const midDark = await ev(`const id = S().object.links()[0].at.at.link; return h.onWire(id);`);
    await tap(midDark);
    await shot(`scene-${tag}-dark-selected`);
  }
  const errors = page.console.filter((c) => c.level === 'exception' || c.level === 'error');
  ok(errors.length === 0, `no errors in the page (${errors.map((e) => e.text).join(' | ').slice(0, 400)})`);
} catch (e) {
  fails.push(`the check itself: ${e instanceof Error ? e.stack : e}`);
  console.log('  FAIL', e);
} finally {
  await browser?.close().catch(() => {});
  rmSync(work, { recursive: true, force: true });
}

if (fails.length > 0) { console.log(`FAIL app-scene-screen-check: ${fails.length} failed, ${passed} passed`); process.exit(1); }
console.log(`ok   app-scene-screen-check: ${passed} checks`);
process.exit(0);
