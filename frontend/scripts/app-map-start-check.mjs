/**
 * 2026-12-25 (owner: "If there is a map as a part of a module, as a part of the page, there should be start the map. It shouldn't be
 * automatically opening. The only situation where it's automatically opening is in the one module part. But this is for every module
 * in this one module page.") — A WORLD MAP IN A PAGE MODULE STARTS ON A TAP (`pages/mapStart.ts`, `cogita/worldmap/WorldStart.tsx`).
 *
 * In a real browser (headless Edge/Chrome, `harness/cdp.mjs`), on `harness/mapStart.tsx` — the real `PageParts` / `PageSlides` /
 * `PageWhole` with the real modules Widok and Krajobraz wiedzy over a synthetic world (no network), and the class and the choice as
 * their views render around the map:
 *   S1 grid: every world-map module shows its start card and NO running map (no map host, no canvas, no stage) — also after waiting;
 *      in slides the same; a class module (`MapStartsFull` inside) too
 *   S2 the tap (mouse, Enter on the focused button, a finger) opens the map as the game on the whole page: on the stage, and not one
 *      frame with the running map inside a module (neither going nor leaving); leaving it (Esc, the browser's Back, the travel book's
 *      "close" — the map's game has no ‹ of its own) unmounts it, the start card stands again, the focus on its button
 *   S3 the whole page (`PageWhole`, `ctx.fill`): the map opens at once without a tap for Widok, Krajobraz wiedzy and the class; no card
 *      2026-12-27 (owner) — Widok and Krajobraz are then the page itself: no "Back to the page" on the map, no ‹, nothing in its menu that
 *      leaves it, Esc changes nothing, the browser's Back goes to where one was before; under the class's map lies its page: the way back stays.
 *      The menu begins with 3D · 2D
 *   S4 Wybór nauki: nothing runs before the choice; the chosen world opens at once (never a start card); leaving goes back to the list
 *   S5 360×740 dark with a finger and 390×844 light: nothing overflows, the card and its button stay inside, the button ≥ 44 px high
 *      (also with a mouse at 1280×800), its words not cut
 *
 *   node scripts/app-map-start-check.mjs [shots-dir]      (NO_BROWSER=1: the browser part is skipped)
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const SHOTS = process.argv[2] ?? process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
let passed = 0;
const fails = [];
const ok = (cond, name, detail) => { if (cond) passed += 1; else fails.push(detail === undefined ? name : `${name} — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${cond || detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`); };

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('SKIP app-map-start-check: no browser found (NO_BROWSER=1)');
  else fails.push('no Edge/Chrome found: install one, set BROWSER_EXE, or run with NO_BROWSER=1 to skip the browser part');
} else {
  /* -- The page: the real renderers and modules; the base, the learner, the rewards and the world's input stubbed ------------------ */
  const work = mkdtempSync(join(tmpdir(), 'map-start-'));
  const real = (p) => JSON.stringify(`${FE}/src/app/${p}`);
  writeFileSync(join(work, 'wmInputStub.ts'), `export * from ${real('cogita/worldmap/wmInput.ts')};\nexport const worldInputOf = () => (globalThis as any).__wmInput;\n`);
  writeFileSync(join(work, 'pageBaseStub.ts'), `export * from ${real('cogita/pageBase.ts')};\nexport function usePageBase() { return (globalThis as any).__pageBase; }\n`);
  writeFileSync(join(work, 'pageLearnerStub.ts'), `export * from ${real('cogita/pageLearner.tsx')};\nexport function usePageLearner() { return { learner: null, as: 'local', ready: true, name: null, link: null, introduced: () => undefined }; }\nexport function LearnerLine() { return null; }\n`);
  writeFileSync(join(work, 'pageRewardsStub.ts'), `export * from ${real('cogita/pageRewards.ts')};\nexport function usePageRewards() { return null; }\n`);
  const pre = `(function(){try{localStorage.clear();sessionStorage.clear();localStorage.setItem("cg-wm-invite","0");}catch(e){}window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const page = await buildPage(join(work, 'out'), 'mapstart', `${FE}/scripts/harness/mapStart.tsx`, {
    alias: [
      [/^\.\/wmInput$/, join(work, 'wmInputStub.ts')],
      [/worksheet\/LayerLinks$/, `${FE}/scripts/harness/stubLayers.ts`],
      [/(^|\/)pageBase$/, join(work, 'pageBaseStub.ts')],
      [/(^|\/)pageLearner$/, join(work, 'pageLearnerStub.ts')],
      [/(^|\/)pageRewards$/, join(work, 'pageRewardsStub.ts')]
    ],
    pre, body: 'margin:0;padding:0'
  });

  const b = await launch({ page, width: 1280, height: 800 });
  const J = async (expr) => JSON.parse((await b.eval(`JSON.stringify(${expr})`)) ?? 'null');
  const STATE = `(() => ({
    starts: [...document.querySelectorAll('[data-world-start]')].map((e) => e.dataset.worldStart),
    hosts: document.querySelectorAll('.cg-wm-host').length,
    inModule: document.querySelectorAll('article .cg-wm-host, .wk-page-whole .cg-wm-host').length,
    onStage: document.querySelectorAll('.wk-stage-layer .cg-wm-host').length,
    full: [...document.querySelectorAll('[data-world-full-mode]')].map((e) => e.dataset.worldFullMode),
    canvases: document.querySelectorAll('canvas').length,
    layers: document.querySelectorAll('.wk-stage-layer').length,
    err: document.getElementById('err')?.textContent?.slice(0, 600) ?? null,
    frames: window.__ms?.frames ?? null
  }))()`;
  const ON_STAGE = `document.querySelector('.wk-stage-layer .cg-wm-host[data-world-full-mode="page"]') !== null`;
  const GONE = `document.querySelectorAll('.cg-wm-host').length === 0 && document.querySelectorAll('.wk-stage-layer').length === 0`;
  const rect = (sel, i = 0) => J(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${i}]; if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; })()`);
  const press = async (sel, i = 0, touch = false) => {
    await b.eval(`document.querySelectorAll(${JSON.stringify(sel)})[${i}]?.scrollIntoView({ block: 'center' })`);
    await b.sleep(150);
    const r = await rect(sel, i);
    if (r === null) return false;
    const x = r.l + r.w / 2, y = r.t + r.h / 2;
    if (touch) { await b.touch('touchStart', [[x, y]]); await b.sleep(50); await b.touch('touchEnd', []); } else await b.click(x, y);
    return true;
  };
  const enterKey = async () => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); };
  const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, name)); };
  const open = async (query) => { await b.open(query, 400); await b.until(`document.querySelector('[data-world-start], [data-harness-choose], .cg-wm-host, #err') !== null`, 15000); await b.sleep(300); };
  /* The game on the stage and back: the stage at once, never a frame with the running map in a module; back → the card, focus on it. */
  const playAndLeave = async (label, how, leave, i = 0) => {
    const before = await J('window.__ms.frames.inModule');
    if (how === 'enter') { await b.eval(`document.querySelectorAll('[data-world-start-go]')[${i}].focus()`); await enterKey(); }
    else await press('[data-world-start-go]', i, how === 'touch');
    const staged = await b.until(ON_STAGE, 8000);
    ok(staged, `S2 ${label}: the tap (${how}) opens the map as the game on the whole page (on the stage)`, staged ? undefined : await J(STATE));
    const loaded = staged && await b.until(`document.querySelector('.wk-stage-layer [data-world-gate="open"]') !== null`, 30000);
    const s = await J(STATE);
    ok(s.frames.inModule === before && s.inModule === 0, `S2 ${label}: not one frame with the running map inside a module (${s.frames.n} frames looked at)`, s);
    ok(s.starts.length > 0 && s.starts[i] === 'on', `S2 ${label}: the start card stays under the stage (nothing moves on the page)`, s.starts);
    return { staged, loaded, leave: async () => {
      /* The ways out of the map's game: Esc, the browser's Back (a phone's back), or its travel book's "close" (the map has no ‹). */
      if (leave === 'esc') await b.key('Escape');
      else if (leave === 'back') await b.eval('history.back()');
      else {
        const touch = leave === 'book-touch';
        await press('[data-rg-ring]', 0, touch);
        const item = await b.until(`(document.querySelector('[data-world-menu-full="exit"]')?.getBoundingClientRect().height ?? 0) > 0`, 4000);
        await b.sleep(400);
        if (item) await press('[data-world-menu-full="exit"]', 0, touch);
        else ok(false, `S2 ${label}: the travel book offers "close"`, await J(STATE));
      }
      const gone = await b.until(`${GONE} && document.querySelectorAll('[data-world-start]')[${i}]?.dataset.worldStart === 'ready'`, 8000);
      const after = await J(STATE);
      ok(gone && after.starts[i] === 'ready', `S2 ${label}: leaving (${leave}) unmounts the map; the start card stands again`, after);
      ok(after.frames.inModule === before, `S2 ${label}: leaving, the map never lands in the module (not one frame)`, after.frames);
      const focus = await J(`(() => { const a = document.activeElement; return a === null ? null : { go: a.matches('[data-world-start-go]'), index: [...document.querySelectorAll('[data-world-start-go]')].indexOf(a) }; })()`);
      ok(focus !== null && focus.go && focus.index === i, `S2 ${label}: the focus is back on its start button`, focus);
    } };
  };

  try {
    /* ONLY=S6: only the two fingers (a quick look at `ui/pageZoom.ts`) */
    if (process.env.ONLY !== 'S6') {
    /* -- S1 / S2: the grid at 1280×800 with a mouse --------------------------------------------------------------------------------- */
    console.log('grid · Widok (block + tall) · 1280×800');
    await open('mode=grid&kind=view');
    let s = await J(STATE);
    ok(s.err === null, 'the page draws', s.err);
    ok(s.starts.length === 2 && s.starts.every((x) => x === 'ready'), 'S1 grid: both world-map modules (block, tall) show the start card', s.starts);
    await b.sleep(2500);
    s = await J(STATE);
    ok(s.hosts === 0 && s.canvases === 0 && s.layers === 0 && s.frames.inModule === 0, 'S1 grid: no map runs by itself (no map host, no canvas, no stage), also after 2.5 s', s);
    const btn = await rect('[data-world-start-go]');
    ok(btn !== null && btn.h >= 44, `S5 1280×800, mouse: the button is ≥ 44 px high (${btn?.h})`, btn);
    const card = await J(`(() => { const c = document.querySelector('[data-world-start]'); const a = c.closest('article'); const go = c.querySelector('[data-world-start-go]'); return { inside: c.getBoundingClientRect().right <= a.getBoundingClientRect().right + 0.5, kind: go.tagName, type: go.type, text: go.textContent, tab: go.tabIndex }; })()`);
    ok(card.inside && card.kind === 'BUTTON' && card.type === 'button' && card.tab === 0 && card.text.length > 0, 'S1 the start card stands inside its module; ONE real button (focusable)', card);
    await shot('grid-1280x800.png');
    let run = await playAndLeave('grid block (mouse)', 'mouse', 'esc', 0);
    if (run.loaded) await shot('grid-stage-1280x800.png');
    await run.leave();
    run = await playAndLeave('grid tall (Enter)', 'enter', 'book-mouse', 1);
    await run.leave();

    console.log('grid · Krajobraz wiedzy');
    await open('mode=grid&kind=landscape');
    s = await J(STATE);
    ok(s.starts.length === 1 && s.starts[0] === 'ready' && s.hosts === 0 && s.canvases === 0, 'S1 grid: a Krajobraz wiedzy with a world map shows the start card, nothing runs', s);
    run = await playAndLeave('grid Krajobraz', 'mouse', 'back', 0);
    await run.leave();

    console.log('grid · a class (MapStartsFull inside, as ClassPage)');
    await open('mode=grid&kind=class');
    await b.sleep(1500);
    s = await J(STATE);
    ok(s.starts.length === 1 && s.starts[0] === 'ready' && s.hosts === 0 && s.layers === 0, 'S1 grid: a class module (its map would open at once on the class page) shows the start card, nothing runs', s);
    run = await playAndLeave('grid class', 'mouse', 'esc', 0);
    await run.leave();

    console.log('grid · Wybór nauki');
    await open('mode=grid&kind=choose');
    s = await J(STATE);
    ok(s.starts.length === 0 && s.hosts === 0 && s.layers === 0, 'S4 Wybór nauki: before the choice nothing runs and no start card stands', s);
    await press('[data-harness-choose]');
    const chosen = await b.until(ON_STAGE, 15000);
    s = await J(STATE);
    ok(chosen && s.starts.length === 0, 'S4 the chosen world opens at once as the game (never a start card)', s);
    await b.key('Escape');
    const back = await b.until(`${GONE} && (window.__ms.left ?? 0) === 1`, 8000);
    ok(back, 'S4 leaving the chosen world goes back to the list (MapFullLeave)', await J(STATE));

    console.log('slides · Widok');
    await open('mode=slides&kind=view');
    await b.sleep(1500);
    s = await J(STATE);
    ok(s.starts.length >= 1 && s.starts.every((x) => x === 'ready') && s.hosts === 0 && s.canvases === 0, 'S1 slides: the world-map slide shows the start card, nothing runs', s);
    await b.eval(`document.querySelector('[data-world-start]')?.scrollIntoView({ block: 'center' })`);
    await b.sleep(900);
    await shot('slides-1280x800.png');
    run = await playAndLeave('slides', 'mouse', 'esc', 0);
    await run.leave();

    /* -- S3: the whole page opens the map at once, for every kind that holds one ---------------------------------------------------- */
    for (const kind of ['view', 'landscape', 'class']) {
      console.log(`whole · ${kind}`);
      await open(`mode=whole&kind=${kind}`);
      const staged = await b.until(ON_STAGE, 15000);
      s = await J(STATE);
      ok(staged && s.starts.length === 0 && s.err === null, `S3 the whole page (${kind}): the map opens at once as the game, without a tap and without a start card`, s);
      await b.until(`document.querySelector('.wk-stage-layer [data-world-gate="open"]') !== null`, 30000);
      await b.sleep(600);
      if (kind === 'view') await shot('whole-view-1280x800.png');
      const out = await J(`({ out: document.querySelectorAll('[data-rg-out]').length, back: [...document.querySelectorAll('[data-stage-back]')].length })`);
      if (kind === 'class') { ok(out.out === 1, 'S3 the whole page (class): the way back to the page of the class stands on the map', out); continue; }
      ok(out.out === 0 && out.back === 0, `S3 the whole page (${kind}): no "Back to the page" and no ‹ — there is no page behind the map`, out);
      await b.key('Escape');
      await b.sleep(700);
      ok(await b.eval(ON_STAGE), `S3 the whole page (${kind}): Esc leaves the map where it is`, await J(STATE));
      await press('[data-rg-ring]');
      await b.until("(document.querySelector('[data-world-graphics-pick]')?.getBoundingClientRect().height ?? 0) > 0", 4000);
      const book = await J(`({ leave: document.querySelectorAll('[data-rg-book-leave], [data-world-menu-full="exit"]').length, picks: [...document.querySelectorAll('[data-world-graphics-pick]')].map((e) => e.textContent), first: document.querySelector('.rg-book-sec')?.querySelector('[data-world-graphics]') != null })`);
      ok(book.leave === 0 && book.first === true && book.picks[0] === '3D' && book.picks[1] === '2D', `S3 the whole page (${kind}): its menu has no way out and begins with 3D · 2D`, book);
      await b.sleep(300);
      if (kind === 'view') {
        await shot('whole-view-menu-1280x800.png');
        await b.size(390, 844, true); await b.sleep(500);
        const row = await J("(() => { const l = [...document.querySelectorAll('[data-world-graphics-pick]')].map((e) => { const r = e.getBoundingClientRect(); return { right: r.right, bottom: r.bottom, /* not scaled by the menu still arriving */ height: e.offsetHeight }; }); return { h: Math.min(...l.map((r) => r.height)), r: Math.max(...l.map((r) => r.right)), b: Math.max(...l.map((r) => r.bottom)) }; })()");
        ok(row.h >= 44 && row.r <= 390 && row.b <= 844, 'S3 390×844: 3D · 2D stands at the top of the menu, at least 44 px high, without scrolling', row);
        await shot('whole-view-menu-390x844.png');
        await b.size(1280, 800, false); await b.sleep(500);
      }
      await press('[data-world-graphics-pick="simple"]');
      ok(await b.until("document.querySelector('.wk-stage-layer canvas[data-wm-graphics=\"simple\"]') !== null", 8000), `S3 the whole page (${kind}): "2D" shows the 2D map at once`, await J(STATE));
      await b.sleep(400);
      const url = await b.eval('window.__here = 1, history.length');
      await b.eval('history.back()');
      await b.sleep(1500);
      ok(url > 1 && (await b.eval('window.__here ?? 0')) === 0, `S3 the whole page (${kind}): the browser's Back leaves the page, never to the map in the module`, { url, state: await J(STATE) });
    }

    /* -- S5: phone sizes, dark and light, with a finger ----------------------------------------------------------------------------- */
    const phone = async (w, h, dark, name) => {
      console.log(`grid · ${w}×${h} ${dark ? 'dark' : 'light'} · touch`);
      await b.size(w, h, true);
      await open(`mode=grid&kind=view${dark ? '&dark=1' : ''}`);
      const m = await J(`(() => {
        const vw = document.documentElement.clientWidth;
        const cards = [...document.querySelectorAll('[data-world-start]')].map((c) => { const r = c.getBoundingClientRect(), a = c.closest('article').getBoundingClientRect(), go = c.querySelector('[data-world-start-go]'), g = go.getBoundingClientRect();
          return { l: r.left, r: r.right, al: a.left, ar: a.right, cut: c.scrollWidth > c.clientWidth + 1, goH: g.height, goW: g.width, goL: g.left, goR: g.right, goCut: go.scrollWidth > go.clientWidth + 1 || go.scrollHeight > go.clientHeight + 1 }; });
        return { vw, docW: document.documentElement.scrollWidth, mode: document.documentElement.dataset.mode, cards };
      })()`);
      ok(m.docW <= m.vw, `S5 ${w}×${h}: the page does not scroll sideways (${m.docW} ≤ ${m.vw})`, m);
      ok(m.cards.length === 2 && m.cards.every((c) => c.l >= c.al - 0.5 && c.r <= c.ar + 0.5 && c.r <= m.vw && !c.cut), `S5 ${w}×${h}: each start card inside its module and the screen, nothing cut`, m.cards);
      ok(m.cards.every((c) => c.goH >= 44 && c.goL >= 0 && c.goR <= m.vw && !c.goCut), `S5 ${w}×${h}: the button ≥ 44 px high (${m.cards.map((c) => c.goH).join(', ')}), inside, its words whole`, m.cards);
      ok(m.mode === (dark ? 'dark' : 'light'), `S5 ${w}×${h}: ${dark ? 'dark' : 'light'} mode`, m.mode);
      await shot(name);
      const r = await playAndLeave(`${w}×${h} (finger)`, 'touch', 'back', 0);
      if (r.loaded) await shot(name.replace('.png', '-stage.png'));
      await r.leave();
    };
    await phone(360, 740, true, 'grid-dark-360x740.png');
    await phone(390, 844, false, 'grid-light-390x844.png');

    }
    /* -- S6 (2026-12-26, owner): a page zoomed with two fingers is whole again when the map opens; on the stage nothing zooms it ------- */
    console.log('grid · 390×844 · two fingers (ui/pageZoom.ts)');
    await b.size(390, 844, true);
    await open('mode=grid&kind=view');
    const scale = () => b.eval('window.visualViewport.scale');
    const pinch = async (x, y, by = 90) => {
      await b.touch('touchStart', [[x - 8, y], [x + 8, y]]);
      for (let i = 1; i <= 12; i += 1) { await b.touch('touchMove', [[x - 8 - (by * i) / 12, y], [x + 8 + (by * i) / 12, y]]); await b.sleep(20); }
      await b.touch('touchEnd', []);
      await b.sleep(250);
    };
    await pinch(195, 420);
    const zoomed = await scale();
    ok(zoomed > 1.2, 'S6: on the page itself two fingers still zoom (it is only a page there)', zoomed);
    await b.eval(`document.querySelector('[data-world-start-go]').focus()`);
    await b.key('Enter');
    await b.eval(`document.querySelector('.wk-stage-layer .cg-wm-host') ?? document.querySelector('[data-world-start-go]').click()`);
    const there = await b.until(`${ON_STAGE} && document.querySelector('.wk-stage-layer [data-world-gate="open"]') !== null`, 30000);
    await b.sleep(700);
    ok(there && Math.abs((await scale()) - 1) < 0.01, 'S6: the map opens on a whole page', await scale());
    ok(await b.eval(`document.querySelector('meta[name="viewport"]').content.includes('maximum-scale') === false`), 'S6: the page may be zoomed again elsewhere (the viewport line is as it was)');
    for (const sel of ['.rg-ring', '.rg-help', '.wk-stage-dock', '.rg-stage']) {
      const m = await J(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width < 20 || r.height < 10 ? null : { x: Math.max(30, Math.min(360, r.left + r.width / 2)), y: r.top + r.height / 2 }; })()`);
      if (m === null) continue;
      await pinch(m.x, m.y, 60);
      ok(Math.abs((await scale()) - 1) < 0.01, `S6: two fingers on ${sel} of the stage leave the page whole`, await scale());
    }

    const problems = b.problems.filter((p) => p.startsWith('exception') || p.startsWith('eval'));
    ok(problems.length === 0, 'no exception on the page', problems.slice(0, 5));
    if (b.problems.length > 0) console.log(`  (console errors: ${b.problems.length}; first: ${b.problems[0]?.slice(0, 200)})`);
  } finally {
    await b.close();
    try { rmSync(work, { recursive: true, force: true }); } catch { /* still locked: temp dir */ }
  }
}

console.log(`\napp-map-start-check: ${passed} passed, ${fails.length} failed`);
if (fails.length > 0) { for (const f of fails) console.error(`FAIL ${f}`); process.exit(1); }
