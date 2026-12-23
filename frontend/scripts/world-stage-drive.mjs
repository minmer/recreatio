/**
 * 2026-12-22 — THE WORLD ON THE ONE STAGE, DRIVEN (WORKBENCH-ORDER.md C.6, ledger W20): the real world screen (`WorldScreen` →
 * `WorldLandscape`) is played through and recorded as a row of pictures, at 390×844, 844×390, 1280×800 and 360×780, in Polish.
 *
 * Part "loading" — the harness of `app-wm-loading-check`: a synthetic Gospels-shaped world from `wmFixtures`, an in-memory store, a
 * local learner of this page only — nothing of a real world, no network:
 * <code>
 *   1  the world opens on the stage at once (no question, no grey veil — M5), the map full screen with the one header
 *   2  a tower chosen → „Odkryj" → the way card → its first step: a story of the world runs as a place over the map
 *   3  the story is played (every „Dalej" until it ends or 12 steps) — the header names it and says where it lies
 *   4  coming out (‹): the map again, under the same camera, with what changed played back; ‹ again: out of the world
 * </code>
 *
 * Part "story" (2026-12-23, STORY: C.6 "the story that decides", ledger W6, W19, W20, L6) — the synthetic fixture
 * `fixtures/world-story.json` (towers Voltage, Current, Resistor, Capacitor; Mia's story: three scenes and one number question; a ruin
 * laboratory on her way) imported into memory by the app's own import (`fixtures/world-story-page.tsx`), on the 3D map:
 * <code>
 *   S1  the island over the whole screen, a small person by a tower (no question, no tutorial)
 *   S2  I touch her: the camera goes down to her, her first scene opens over the screen — one header, her sound and how far in the dock
 *   S3  „Dalej": the scene gives way, she walks on and the camera goes with her; the next scene stands at the next tower
 *   S4  her question stands where the picture was (no walking: the same place); its calculator opens in the dock below the place
 *       (W15); I answer (while she then walks over the map the drive only writes down whether the dock still holds it: the
 *       calculator shows itself while a field asks for it)
 *   S5  she walks on (the answered tower's light plays first); a tap ends the walk at once and is not also a click (W19)
 *   S6  the ruin: „Now you." (the author's words); the story's end offers itself; out: the camera stands where it stood, the
 *       laboratory's panel is open where she waits
 *   S7  going closer: the laboratory place opens by its address (approach, or soft by the setting — L6), the bench before me
 *   S8  a task of the laboratory finished (written as the worksheet writes it); stepping out, the building has grown (stage 0 → 5)
 *       and the camera stands where it stood before going closer (Z6: the approach is undone)
 * </code>
 * Full motion at every size; reduced motion (soft changes, cuts — with the soft way into the laboratory) and motion off (nothing moves,
 * nothing gives way) at 390×844. The bench's own steps (Help → the tower → back to the bench) are run when the bench offers them.
 *
 *   node scripts/world-stage-drive.mjs <shots-dir> [loading|story|all]      (STORY_RUNS=844x390,360x780: only these runs of "story")
 * Ends with 1 when a step does not hold.
 */
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './harness/cdp.mjs';
import { buildLoading, buildPage } from './harness/build.mjs';

const shots = process.argv[2] ?? join(tmpdir(), 'world-stage-drive');
const only = process.argv[3] ?? 'all';
/** STORY_RUNS=844x390,360x780 — only these runs of part "story" (by their tag); unset: all. */
const RUNS_WANTED = (process.env.STORY_RUNS ?? '').split(',').map((s) => s.trim()).filter((s) => s !== '');
mkdirSync(shots, { recursive: true });
let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const dir = await mkdtemp(join(tmpdir(), 'world-stage-drive-'));
try {
  if (only !== 'story') await loadingPart();
  if (only !== 'loading') await storyPart();
} finally {
  await rm(dir, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);

/* == Part "loading" ===================================================================================================================== */
async function loadingPart() {
  const page = await buildLoading(dir);
  const SIZES = [[390, 844, true], [844, 390, true], [1280, 800, false], [360, 780, true]];
  const api = await launch({ page, width: 390, height: 844 });
  const J = async (x) => JSON.parse(await api.eval(`JSON.stringify(${x})`));
  const top = () => J(`(() => { const l = [...document.querySelectorAll('[data-stage-layer]')].filter((x) => x.dataset.ready === '1' && x.getAttribute('aria-hidden') !== 'true').pop(); return l ? l.dataset.placeKind : null; })()`);
  const head = () => J(`[document.querySelector('[data-stage-name]')?.textContent ?? '', document.querySelector('[data-stage-where]')?.textContent ?? '']`);
  const settled = () => api.until(`[...document.querySelectorAll('[data-stage-layer]')].every((l) => l.dataset.ready === '1' && l.dataset.stageMoving === undefined)`, 8000);
  try {
    for (const [w, h, mobile] of SIZES) {
      const tag = `${w}x${h}`;
      await api.size(w, h, mobile);
      await api.open('w=gospels&store=0&cards=0&code=0&learner=0&gfx=simple', 400);
      const open = await api.until(`document.querySelector('[data-world-gate="open"]') !== null`, 60000);
      await settled();
      await sleep(600);
      check(`1 ${tag} the world opens on the stage at once: the map is the place, no invitation`, [open, await top(), await J(`document.querySelectorAll('[data-stage-root]').length`), await J(`document.querySelector('[data-world-invite]') !== null`)], [true, 'map', 1, false]);
      await api.shot(join(shots, `C6-1-map-${tag}.png`));
      const mapMark = await J(`(() => { const c = document.querySelector('[data-world-canvas]'); if (c) c.__driveMark = 1; return !!c; })()`);
      /* 2 — a tower, „Odkryj", the way card, the first step (a story of the world). */
      const tower = await J(`(() => { const s = document.querySelector('.cg-wm-list > summary'); s?.click(); return true; })()`);
      await sleep(200);
      const picked = await J(`(() => { const rows = [...document.querySelectorAll('[data-world-list-place] .cg-ref')]; const b = rows[1] ?? rows[0]; b?.click(); return b?.textContent ?? null; })()`);
      await sleep(900);
      const lead = await api.until(`(() => { const b = document.querySelector('[data-world-lead]'); if (!b) return false; b.click(); return true; })()`, 4000);
      await sleep(700);
      let started = false;
      for (let i = 0; i < 6 && !started; i += 1) {
        started = await J(`(() => { const s = document.querySelector('[data-world-sheet-start], .cg-wm-sheet [data-world-step-start]'); if (s) { s.click(); return true; } const g = document.querySelector('[data-world-nav-go], [data-world-next-go], [data-world-go]'); if (g) { g.click(); } return false; })()`);
        await sleep(500);
        if (await J(`!!document.querySelector('[data-world-running]')`)) started = true;
      }
      await settled();
      await sleep(500);
      const run = await J(`document.querySelector('[data-world-running]')?.dataset.worldRunning ?? null`);
      check(`2 ${tag} a tower chosen (${picked}), led there, its first step runs as a place over the map`, [tower && lead, run !== null, (await J(`[...document.querySelectorAll('[data-stage-layer]')].map((l) => l.dataset.placeKind)`)).length >= 2], [true, true, true]);
      const [name, where] = await head();
      check(`3 ${tag} the header names the place and says where it lies`, [name.length > 0, where.length > 0], [true, true]);
      await api.shot(join(shots, `C6-2-run-${tag}.png`));
      /* 3 — play it: „Dalej" (or the first answer) until it ends or 12 steps. */
      let steps = 0;
      for (; steps < 12; steps += 1) {
        const moved = await J(`(() => { const r = document.querySelector('[data-world-running]'); if (!r) return 'gone'; const b = [...r.querySelectorAll('button')].find((x) => !x.disabled && /^(Dalej|Rozpocznij|Zacznij|Start|Dobra odpowiedź|Sprawdź|Zakończ|Gotowe)/.test(x.textContent.trim())); if (!b) return 'none'; b.click(); return 'ok'; })()`);
        if (moved !== 'ok') break;
        await sleep(350);
        if (steps === 2) await api.shot(join(shots, `C6-3-playing-${tag}.png`));
      }
      console.log(`     ${tag}: ${steps} steps played`);
      /* 4 — out: the map with the same canvas; then out of the world. */
      if (await J(`!!document.querySelector('[data-world-running]')`)) { await api.eval(`document.querySelector('[data-stage-back]').click()`); }
      await api.until(`document.querySelector('[data-world-running]') === null`, 6000);
      await settled();
      await sleep(900);
      check(`4 ${tag} coming out: the map again, the same canvas (never drawn anew), playback may run`, [await top(), mapMark && await J(`document.querySelector('[data-world-canvas]')?.__driveMark === 1`)], ['map', true]);
      await api.shot(join(shots, `C6-4-back-${tag}.png`));
      /* 5 — the way goes on: its next steps (a story of the world among them, when the way has one), each played as a place over the map. */
      const kinds = [];
      for (let k = 0; k < 4; k += 1) {
        let go = false;
        for (let i = 0; i < 5 && !go; i += 1) {
          go = await J(`(() => { const s = document.querySelector('[data-world-sheet-start]'); if (s) { s.click(); return false; } const g = document.querySelector('[data-world-next-go]'); if (g) { g.click(); } return !!document.querySelector('[data-world-running]'); })()`);
          await sleep(600);
          if (await J(`!!document.querySelector('[data-world-running]')`)) go = true;
        }
        if (!go) break;
        await settled();
        const kind = await J(`document.querySelector('[data-world-running]')?.dataset.worldRunning ?? ''`);
        kinds.push(kind);
        if (kind === 'story') await api.shot(join(shots, `C6-5-story-${tag}.png`));
        for (let n = 0; n < 30; n += 1) {
          const moved = await J(`(() => { const r = document.querySelector('[data-world-running]'); if (!r) return 'gone'; const b = [...r.querySelectorAll('button')].find((x) => !x.disabled && x.offsetParent !== null && /^(Dalej|Rozpocznij|Zacznij|Start|Dobra odpowiedź|Sprawdź|Zakończ|Gotowe|Wróć do mapy)/.test(x.textContent.trim())); if (!b) return 'none'; b.click(); return 'ok'; })()`);
          if (moved !== 'ok') break;
          await sleep(300);
        }
        if (await J(`!!document.querySelector('[data-world-running]')`)) await api.eval(`document.querySelector('[data-stage-back]').click()`);
        await api.until(`document.querySelector('[data-world-running]') === null`, 6000);
        await settled();
        await sleep(700);
      }
      console.log(`     ${tag}: further way steps played: ${JSON.stringify(kinds)}`);
      check(`5 ${tag} the way goes on, step by step, each a place over the map, back on the map after each`, [kinds.length > 0, await top()], [true, 'map']);
      /* ‹ again and again: first the map's open panels (one per press), then out of the world — never two places at once. */
      const presses = [];
      for (let i = 0; i < 6; i += 1) {
        const before = await J(`document.querySelectorAll('[data-stage-layer]').length`);
        if (before === 0) break;
        await api.eval(`document.querySelector('[data-stage-back]')?.click()`);
        await sleep(700);
        presses.push([before, await J(`document.querySelectorAll('[data-stage-layer]').length`)]);
      }
      console.log(`     ${tag}: ‹ presses [places before, after]: ${JSON.stringify(presses)}`);
      check(`4 ${tag} ‹ from the map: its open panels first, then out of the world — one step per press, out only from the map`,
        [presses.every(([b, a]) => b - a <= 1), presses.length <= 5, await J(`document.querySelector('[data-stage-root]') === null`)], [true, true, true]);
    }
  } finally {
    await api.close();
  }
}

/* == Part "story" ======================================================================================================================= */
async function storyPart() {
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.clear();sessionStorage.clear();var g=q.get("gfx");if(g)localStorage.setItem("cg-wm-graphics",g);var m=q.get("motion");if(m)localStorage.setItem("rc-motion",m);var w=q.get("labway");if(w)localStorage.setItem("rc-lab-approach",w);}catch(e){}
window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const page = await buildPage(dir, 'world-story', join(process.cwd(), 'scripts/fixtures/world-story-page.tsx'), { pre, body: 'margin:0;padding:0' });
  /* [width, height, touch, motion, the way into a laboratory, how far] — "lab": into the laboratory and out again; "story": to the story's end. */
  const RUNS = [
    [390, 844, true, 'full', 'approach', 'lab'],
    [844, 390, true, 'full', 'approach', 'story'],
    [1280, 800, false, 'full', 'approach', 'lab'],
    [360, 780, true, 'full', 'approach', 'story'],
    [390, 844, true, 'reduced', 'soft', 'lab'],
    [390, 844, true, 'off', 'approach', 'story']
  ];
  const api = await launch({ page, width: 390, height: 844 });
  const J = async (x) => { const v = await api.eval(`JSON.stringify(${x})`); return v === undefined ? null : JSON.parse(v); };
  const RUN = '[data-world-running]';
  const top = () => J(`(() => { const l = [...document.querySelectorAll('[data-stage-layer]')].filter((x) => x.dataset.ready === '1' && x.getAttribute('aria-hidden') !== 'true' && x.dataset.stageAway === undefined).pop(); return l ? l.dataset.placeKind : null; })()`);
  const head = () => J(`[document.querySelector('[data-stage-name]')?.textContent ?? '', document.querySelector('[data-stage-where]')?.textContent ?? '']`);
  const settled = (ms = 40000) => api.until(`[...document.querySelectorAll('[data-stage-layer]')].every((l) => l.dataset.ready === '1' && l.dataset.stageMoving === undefined && l.dataset.stageAway === undefined)`, ms);
  const text = () => J(`(document.querySelector('${RUN}')?.innerText ?? '').replace(/\\s+/g, ' ')`);
  const press = (re) => J(`(() => { const r = document.querySelector('${RUN}'); if (!r) return 'gone'; const b = [...r.querySelectorAll('button')].find((x) => !x.disabled && x.offsetParent !== null && ${re}.test(x.textContent.trim())); if (!b) return 'none'; b.click(); return 'ok'; })()`);
  const cam = () => J(`(() => { const c = window.__m3?.cam(); return c ? { x: c.x, y: c.y, dist: c.dist } : null; })()`);
  const walkers = () => J(`window.__m3?.walkers() ?? []`);
  const labStage = () => J(`(window.__m3?.model()?.input?.labs ?? []).map((l) => l.stage)[0] ?? null`);
  /* What the stage did since the last mark: [ms, place, attribute, value, clipped (grows out of something), ms of the change]. */
  const moves = () => J(`window.__moves ?? []`);
  const markMoves = () => api.eval(`(() => { window.__moves = []; return true; })()`);
  const sawAway = (list) => list.some((m) => m[2] === 'data-stage-away' && m[3] !== null);
  const sawMoving = (list) => list.some((m) => m[2] === 'data-stage-moving' && m[3] !== null);
  const moved = (a, b) => a !== null && b !== null && Math.hypot(a.x - b.x, a.y - b.y) > Math.max(30, a.dist * 0.02);
  const same = (a, b) => a !== null && b !== null && Math.abs(a.x - b.x) <= a.dist * 0.04 && Math.abs(a.y - b.y) <= a.dist * 0.04 && Math.abs(a.dist - b.dist) <= a.dist * 0.04;
  try {
    for (const [w, h, touch, motion, labway, depth] of RUNS) {
      const tag = `${w}x${h}${motion === 'full' ? '' : `-${motion}`}`;
      if (RUNS_WANTED.length > 0 && !RUNS_WANTED.includes(tag)) continue;
      const pic = (n) => api.shot(join(shots, `C6S-${n}-${tag}.png`));
      const tap = async (x, y) => { if (touch) { await api.touch('touchStart', [[x, y]]); await sleep(30); await api.touch('touchEnd', []); } else { await api.click(x, y); } };
      await api.size(w, h, touch);
      await api.open(`gfx=full&motion=${motion}&labway=${labway}&wmdebug=1`, 400);
      const open = await api.until(`document.querySelector('[data-world-gate="open"]') !== null`, 90000);
      const ready = await api.until(`!!window.__m3 && window.__m3.walkers().length > 0 && !window.__m3.busy()`, 40000);
      /* The ?wmdebug=1 readout (it gives the camera and her place to this drive) is not part of the pictures. */
      await api.eval(`(() => { const s = document.createElement('style'); s.textContent = '.cg-wm-debug{display:none!important}'; document.head.appendChild(s);
        const t0 = performance.now(); window.__moves = [];
        new MutationObserver((list) => { for (const m of list) { const el = m.target; if (!(el instanceof HTMLElement) || el.dataset.stageLayer === undefined) continue; const v = el.getAttribute(m.attributeName); let clip = null, ms = null;
          if (m.attributeName === 'data-stage-moving' && v !== null) { const a = el.getAnimations()[0]; if (a) { clip = a.effect.getKeyframes().some((k) => typeof k.clipPath === 'string' && k.clipPath.startsWith('inset') && k.clipPath !== 'inset(0px round 0px)'); ms = Math.round(a.effect.getTiming().duration); } }
          window.__moves.push([Math.round(performance.now() - t0), el.dataset.placeKind, m.attributeName, v, clip, ms]); } })
          .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-stage-moving', 'data-stage-away'] });
        return true; })()`);
      await sleep(900);
      /* The legend that opens by itself at the first visit (left as it is: order part A) folds by itself — a tap on it would keep it open. */
      await api.until(`(document.querySelector('[data-rg-legend]')?.dataset.rgLegend ?? '') !== 'auto'`, 12000);
      /* S1 — the island, and her. */
      const her0 = await walkers();
      check(`S1 ${tag} the world opens on the island, a small person stands by a tower (no question, no tutorial)`, [open && ready, await top(), her0.length, her0[0]?.led ?? null], [true, 'map', 1, false]);
      await pic('1-map');
      /* S2 — I touch her. */
      const cam0 = await cam();
      const story = her0[0]?.id ?? '';
      for (let i = 0; i < 3 && !(await J(`!!document.querySelector('${RUN}')`)); i += 1) {
        const spot = await J(`window.__m3.walkerSpot(${JSON.stringify(story)})`);
        if (spot !== null) await tap(Math.round(spot.x), Math.round(spot.y));
        await api.until(`!!document.querySelector('${RUN}')`, 5000);
      }
      await settled();
      await sleep(500);
      const cam1 = await cam();
      check(`S2 ${tag} I touch her: the camera goes down to her and her story opens over the screen (its header: her story, where it lies)`,
        [await top(), (await head())[0], cam0 !== null && cam1 !== null && cam1.dist < cam0.dist * 0.75, (await walkers())[0]?.led ?? null, (await text()).includes('A battery on the table')],
        ['story', "Mia's circuit", true, true, true]);
      check(`S2 ${tag} one header (no own ‹, no crumbs repeating it); her sound and how far she is stand in the dock row`,
        [await J(`document.querySelectorAll('${RUN} [data-flow-close]').length`), await J(`document.querySelector('${RUN} [data-flow-crumbs]')?.dataset.flowCrumbs ?? null`), await J(`!!document.querySelector('.wk-stage-dock [data-ep-heard]')`), await J(`(document.querySelector('.wk-stage-dock')?.innerText ?? '').includes('Czytaj')`)],
        [0, '0', true, true]);
      await pic('2-scene1');
      /* S3 — „Dalej": she walks on, the camera with her. */
      await markMoves();
      const t3 = Date.now();
      await press('/^Dalej/');
      if (motion !== 'off') {
        const away = await api.until(`!!document.querySelector('[data-stage-layer][data-stage-away]')`, 15000);
        if (away && w === 390 && motion === 'full') await pic('3-walk');
        await api.until(`!document.querySelector('[data-stage-layer][data-stage-away]')`, 40000);
      } else await sleep(1200);
      await settled();
      const leg1 = Date.now() - t3;
      await sleep(400);
      const cam2 = await cam();
      const m3 = await moves();
      check(`S3 ${tag} Dalej: ${motion === 'off' ? 'nothing moves and nothing gives way — the next scene stands at once' : 'the scene gives way, she walks on and the camera goes with her'}, the next scene at the next tower`,
        [sawAway(m3), sawMoving(m3), moved(cam1, cam2), await top(), (await text()).includes('The wire gets warm')], [motion !== 'off', motion !== 'off', true, 'story', true]);
      console.log(`     ${tag}: leg 1 (Dalej → the next scene stands) ${leg1} ms`);
      await pic('4-scene2');
      /* S4 — her question stands where the picture was. */
      await markMoves();
      await press('/^Dalej/');
      await sleep(1500);
      await settled();
      const m4 = await moves();
      check(`S4 ${tag} her question stands where the picture was: the same place, nobody walks`, [sawAway(m4), (await text()).includes('How many amperes flow?'), moved(cam2, await cam())], [false, true, false]);
      /* W15 — the calculator beside her question opens in the dock: the learner's own row below the place, nothing of the place covered. */
      const calcAsked = await J(`(() => { const b = document.querySelector('${RUN} [data-calc-open]'); if (!b) return false; b.click(); return true; })()`);
      const docked = calcAsked && await api.until(`!!document.querySelector('.wk-stage-dock [data-calc-dock]')`, 5000);
      await sleep(400);
      const covers = await J(`(() => { const d = document.querySelector('.wk-stage-dock [data-calc-dock]'), p = document.querySelector('.wk-stage-places'); if (!d || !p) return null; return d.getBoundingClientRect().top < p.getBoundingClientRect().bottom - 1; })()`);
      check(`S4 ${tag} the calculator beside her question opens in the dock below the place (W15) — the place shrinks above it, nothing covered`, [calcAsked, docked, covers], [true, true, false]);
      if (depth === 'lab' || w === 844) await pic('5-calc');
      await J(`(() => { const f = document.querySelector('${RUN} .cg-answer input[type="text"]'); f?.focus(); return !!f; })()`);
      await api.send('Input.insertText', { text: '3' });
      await sleep(300);
      await press('/^Sprawdź$/');
      await sleep(900);
      check(`S4 ${tag} I answer`, (await text()).includes('✓'), true);
      if (depth === 'lab') await pic('5-question');
      /* S5 — she walks on; a tap ends the walk at once and is not also a click (W19). */
      await markMoves();
      await press('/^Dalej/');
      let skipMs = 0, atOnce = true;
      if (motion !== 'off') {
        await api.until(`!!document.querySelector('[data-stage-layer][data-stage-away]')`, 15000);
        /* W15 on the map: while she walks, the map stands over the dock — written down (not checked): the calculator's dock shows
           itself only while a field asks for it (cogita/calc). */
        if (depth === 'lab' && motion === 'full' && touch) {
          console.log(`     ${tag}: while she walks the calculator ${await J(`!!document.querySelector('.wk-stage-dock [data-calc-dock]')`) ? 'stays in the dock under the map' : 'is not in the dock'}`);
          await pic('6a-walk-calc');
        }
        /*
          W19 is measured in the page: from the moment the page gets the tap (its pointerdown) to the next scene standing (the layer
          no longer given way). The software renderer of this drive can hold a touch for seconds in the browser's own input queue
          before the page sees it — that wait is written down, it is not the app's. The mouse (1280×800) has no such wait and clicks
          at once, while she still walks: there the click itself must end her leg.
        */
        await api.eval(`(() => { const away = !!document.querySelector('[data-stage-layer][data-stage-away]'); const s = window.__s5 = { tap: performance.now(), away, handled: null, wait: null, gone: away ? null : 0, long: 0 };
          window.addEventListener('pointerdown', (ev) => { if (s.handled === null) { s.handled = Math.round(performance.now() - s.tap); s.wait = Math.round(performance.now() - ev.timeStamp); } }, { capture: true, once: true });
          const mo = new MutationObserver(() => { if (s.gone === null && !document.querySelector('[data-stage-layer][data-stage-away]')) { s.gone = Math.round(performance.now() - s.tap); mo.disconnect(); } });
          mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-stage-away'] });
          try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.startTime + e.duration >= s.tap) s.long += Math.round(e.duration); }).observe({ type: 'longtask' }); } catch { /* no Long Tasks */ }
          return true; })()`);
        const t5 = Date.now();
        await tap(Math.round(w / 2), Math.round(h * 0.3));
        await api.until(`!document.querySelector('[data-stage-layer][data-stage-away]')`, 40000);
        skipMs = Date.now() - t5;
        await sleep(100);
        const s5 = await J(`window.__s5`);
        /* At once: the scene stood at most 400 ms after the page got the tap — or (touch, held by the browser) her leg had already
           ended before it came. With the mouse she still walked when it clicked, and the click ended her leg. */
        const ended = s5 !== null && s5.gone !== null && s5.handled !== null && s5.gone < s5.handled;
        const byTap = s5 !== null && s5.away === true && s5.gone !== null && s5.handled !== null && s5.gone >= s5.handled && s5.gone - s5.handled <= 400;
        atOnce = touch ? byTap || ended : byTap;
        console.log(`     ${tag}: ${s5?.away ? 'she still walked when the drive tapped' : 'her leg had ended before the drive tapped'}; the tap reached the page after ${s5?.handled} ms (${s5?.wait} ms of it in the browser's input queue); the next scene stood after ${s5?.gone} ms — ${ended ? 'before the page got the tap' : `${(s5?.gone ?? 0) - (s5?.handled ?? 0)} ms after the page got it`}; long tasks ${s5?.long} ms; the drive saw it after ${skipMs} ms`);
      } else await sleep(1200);
      await settled();
      await sleep(400);
      const camLab = await cam();
      const at5 = await text();
      check(`S5 ${tag} the walk to the ruin${motion === 'off' ? ' is a cut' : ' — a tap ends it at once (≤ 400 ms after the page gets it)'}: the scene at the ruin stands, the tap did not also press anything`,
        [moved(cam2, camLab), at5.includes('Now you.'), at5.includes('Czy chcesz'), motion === 'off' || atOnce], [true, true, false, true]);
      await pic('6-nowyou');
      /* S6 — the end offers itself; out: the camera stands where it stood, the laboratory's panel where she waits. */
      await press('/^Dalej/');
      const endOffer = await api.until(`!!document.querySelector('${RUN} [data-ep-offer="end"]')`, 8000);
      if (depth === 'lab') await pic('7-end');
      await api.eval(`document.querySelector('${RUN} [data-ep-later]')?.click()`);
      const out = await api.until(`document.querySelector('${RUN}') === null`, 20000);
      await settled();
      await sleep(1500);
      const camBack = await cam();
      /* Where she waits: at the laboratory's door (its middle LAB.half 54 + her half step 22 away), not on her way through the towers. */
      const herToLab = await J(`(() => { const w = window.__m3.walkers()[0], l = (window.__m3.model()?.input?.labs ?? [])[0]; return w && l ? Math.round(Math.hypot(w.x - l.x, w.y - l.y)) : null; })()`);
      check(`S6 ${tag} the story's end offers itself (its questions or none); out: the map, the camera stands where it stood, the laboratory's panel open, she waits there`,
        [endOffer, out, await top(), same(camLab, camBack), await J(`[...document.querySelectorAll('[data-rg-lab-enter]')].some((b) => b.offsetParent !== null)`), (await walkers())[0]?.led ?? null, herToLab !== null && herToLab <= 110],
        [true, true, 'map', true, true, true, true]);
      console.log(`     ${tag}: she waits ${herToLab} units from the laboratory's middle`);
      if (!same(camLab, camBack)) console.log(`     ${tag}: camera at the ruin ${JSON.stringify(camLab)}, back ${JSON.stringify(camBack)}`);
      await pic('8-back');
      if (depth !== 'lab') continue;
      /* S7 — going closer: the laboratory place by its address, the bench before me. */
      const stage0 = await labStage();
      await markMoves();
      await api.eval(`document.querySelector('[data-rg-lab-enter]')?.click()`);
      if (w === 390) { await sleep(labway === 'approach' ? 650 : 90); await pic(`9-lab-${labway}`); }
      await api.until(`(() => { const l = [...document.querySelectorAll('[data-stage-layer]')].pop(); return !!l && l.dataset.placeKind === 'lab' && l.dataset.ready === '1'; })()`, 20000);
      await settled();
      await sleep(1500);
      const m7 = await moves();
      const grow = m7.find((m) => m[1] === 'lab' && m[2] === 'data-stage-moving' && m[3] === 'in');
      const [labName, labWhere] = await head();
      check(`S7 ${tag} going closer: the laboratory place opens (${labway === 'approach' ? 'the camera first, then it grows out of the building' : 'a soft change'}), its header says where it lies`,
        [await top(), labName, labWhere.startsWith('Laboratorium'), grow === undefined ? null : grow[4] === true],
        ['lab', 'The old workshop', true, motion === 'full' && labway === 'approach' ? true : motion === 'off' ? null : false]);
      const BENCH = '[data-place-kind="lab"] [data-wsb]';
      const bench = await J(`!!document.querySelector('${BENCH}')`);
      console.log(`     ${tag}: the bench of the laboratory (WORKSHEET) ${bench ? 'stands' : 'is not there'}${grow === undefined ? '' : `; change ${grow[5]} ms`}`);
      await pic('10-bench');
      /* The bench's own way to help (its Help → a hint's way "to the tower and back" → ‹ → the bench as it was): run when the bench offers it. */
      if (bench) {
        const task0 = await J(`document.querySelector('${BENCH}')?.dataset.wsbTask ?? null`);
        const help = await J(`(() => { const b = [...document.querySelectorAll('[data-place-kind="lab"] [data-bn-help], [data-place-kind="lab"] [data-bn-task-help]')].find((x) => x.offsetParent !== null); if (!b) return false; b.click(); return true; })()`);
        await api.until(`[...document.querySelectorAll('[data-place-kind="lab"] [data-wsb-way^="tower:"]')].some((x) => x.offsetParent !== null)`, 5000);
        const way = await J(`(() => { const b = [...document.querySelectorAll('[data-place-kind="lab"] [data-wsb-way^="tower:"]')].find((x) => x.offsetParent !== null); if (!b) return null; const s = b.textContent.trim(); b.click(); return s; })()`);
        await sleep(1500);
        await settled();
        await sleep(800);
        const kinds = await J(`[...document.querySelectorAll('[data-stage-layer]')].map((l) => l.dataset.placeKind)`);
        const detour = way !== null && kinds.length >= 3 && kinds[kinds.length - 2] === 'lab' && (await top()) !== 'lab';
        console.log(`     ${tag}: bench Help ${help ? 'pressed' : 'not offered'}; way ${JSON.stringify(way)} → places ${JSON.stringify(kinds)}`);
        check(`S7 ${tag} the bench's Help offers the way to the tower and back; it opens over the laboratory`, [help, way !== null, detour], [true, true, true]);
        if (detour) {
          await pic('11-help-tower');
          await api.eval(`document.querySelector('[data-stage-back]')?.click()`);
          await settled();
          await sleep(1000);
          check(`S7 ${tag} ‹ from the tower: back at the bench as it was`, [await top(), await J(`document.querySelector('${BENCH}')?.dataset.wsbTask ?? null`)], ['lab', task0]);
          await pic('11b-bench-again');
        }
        /* The help's own panel folds (its ↓), the bench stands. */
        await J(`(() => { const b = document.querySelector('[data-place-kind="lab"] [data-wsb-rise-close]'); b?.click(); return true; })()`);
        await sleep(500);
      }
      /* S8 — a task finished in the laboratory (written as the worksheet writes it: the line ws:d|<task>); stepping out, the building grows. */
      await api.eval(`(() => { const lab = window.__ws.base.lib.docs('worksheet')[0].id; void window.__ws.learner.keepPosition({ flow: 'worksheet:' + lab, step: 't2', visited: [], chapters: ['ws:d|t2'], at: Date.now() }); return true; })()`);
      await sleep(600);
      for (let i = 0; i < 3 && (await top()) !== 'map'; i += 1) { await api.eval(`document.querySelector('[data-stage-back]')?.click()`); await sleep(900); await settled(); }
      await sleep(2500);
      /* 2026-12-23 (Z6, C.5.1 "going out is the same way back", C.5.2) — and the camera stands where it stood before going closer. */
      const camOut = await cam();
      check(`S8 ${tag} stepping out of the laboratory: the map, the camera where it stood before going closer, and the building has grown by its new stage (0 → 5)`, [await top(), same(camBack, camOut), stage0, await labStage()], ['map', true, 0, 5]);
      if (!same(camBack, camOut)) console.log(`     ${tag}: camera before going closer ${JSON.stringify(camBack)}, after stepping out ${JSON.stringify(camOut)}`);
      await pic('12-built');
    }
  } finally {
    await api.close();
  }
}
