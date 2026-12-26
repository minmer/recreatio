/**
 * 2026-12-26 (owner: "clicking on the Weltkarte shouldn't open the world immediately, because after that I am not able to return to the
 * workspace … there should be also the possibility of an X to go out from the world map … a button to return") — INTO THE WORLD AND OUT
 * AGAIN, on the real world screen (`WorldScreen` over the synthetic world of `fixtures/world-story-page.tsx`, `?calm=1`), in a real
 * browser at 390×844 (touch), 360×740 (touch) and 1280×800:
 *   1  the tab shows a calm card: one button that opens the map (beside it the next step, COGITA.md §14.1a), no map, no stage
 *   2  its button opens the map on the stage; × with where it leads stands beside "?", ≥ 44 px, over no other circle
 *   3  ×, the browser's Back, Esc and × from deep in the map (a tower's box open) all end on the card, the hand on its button
 *   4  under an open travel book × waits (the book has its own way out)
 * SHOTS=<dir> writes pictures.
 */
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
let passed = 0;
const fails = [];
const ok = (c, name, got) => { if (c) { passed += 1; console.log(`  ok   ${name}`); } else { fails.push(name); console.log(`  FAIL ${name}`, got === undefined ? '' : JSON.stringify(got)); } };

const dir = await mkdtemp(join(tmpdir(), 'wm-way-out-'));
const pre = `(function(){try{localStorage.clear();localStorage.setItem("cg-wm-graphics","simple");}catch(e){}Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
const page = await buildPage(dir, 'way-out', join(HERE, 'fixtures/world-story-page.tsx').replace(/\\/g, '/'), { pre, body: 'margin:0;padding:0' });
const b = await launch({ page, width: 390, height: 844, touch: true });
const J = async (x) => JSON.parse(await b.eval(`JSON.stringify(${x}) ?? 'null'`));
const STATE = `(() => { const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }; const out = document.querySelector('[data-rg-out]');
  return { card: document.querySelector('[data-world-start]')?.dataset.worldStart ?? null, buttons: document.querySelectorAll('[data-world-start-go]').length, stage: document.querySelectorAll('[data-stage-layer]').length, map: !!document.querySelector('[data-rg-map]'),
    out: out?.innerText.replace(/\\s+/g, ' ') ?? null, cut: out ? out.querySelector('.rg-out-word').scrollWidth - out.querySelector('.rg-out-word').clientWidth : 0, outAt: box('[data-rg-out]'), ring: box('.rg-ring'), help: box('.rg-help'), focus: document.activeElement?.dataset?.worldStartGo !== undefined, W: innerWidth }; })()`;
const apart = (a, c) => a.r <= c.l || c.r <= a.l || a.b <= c.t || c.b <= a.t;
try {
  for (const [w, h, touch] of [[390, 844, true], [360, 740, true], [1280, 800, false]]) {
    const tag = `${w}x${h}`;
    await b.size(w, h, touch);
    await b.open('gfx=simple&motion=full&levels=1&calm=1', 400);
    await b.until(`!!document.querySelector('[data-world-start]')`, 20000);
    await b.sleep(400);
    const card = await J(STATE);
    ok(card.card === 'ready' && card.buttons === 1 && card.stage === 0 && !card.map, `${tag}: 1 the tab shows a calm card with one button for the map, no map`, card);
    if (SHOTS !== null) await b.shot(join(SHOTS, `way-out-${tag}-card.png`));
    for (const how of ['x', 'back', 'esc', 'deep']) {
      await b.eval(`document.querySelector('[data-world-start-go]').click()`);
      const up = await b.until(`document.querySelector('[data-world-gate="open"]') !== null && !!document.querySelector('[data-rg-out]')`, 40000);
      await b.sleep(1200);
      if (how === 'x') {
        const s = await J(STATE);
        ok(up && s.stage === 1 && s.out !== null && s.outAt.h >= 44 && s.outAt.w >= 44 && s.outAt.r <= s.W && apart(s.outAt, s.ring) && apart(s.outAt, s.help) && s.cut <= 1, `${tag}: 2 the open map: × „${s.out}" beside "?", whole, over nothing`, s);
        if (SHOTS !== null) await b.shot(join(SHOTS, `way-out-${tag}-map.png`));
        await b.eval(`document.querySelector('.rg-ring').click()`); await b.sleep(500);
        ok(await J(`!!document.querySelector('[data-rg-book-leave]') && !document.querySelector('[data-rg-out]')`), `${tag}: 4 the travel book open: its own way out, × waits`);
        await b.eval(`document.querySelector('.rg-ring').click()`); await b.sleep(500);
      }
      if (how === 'deep') {
        await b.eval(`document.querySelector('.cg-wm-list > summary')?.click()`); await b.sleep(250);
        await b.eval(`document.querySelector('[data-world-list-place] .cg-ref')?.click()`);
        ok(await b.until(`!!document.querySelector('.rg-box')`, 5000), `${tag}: 3 a tower's box is open`);
        await b.sleep(700);
      }
      if (how === 'back') await b.eval('history.back()'); else if (how === 'esc') await b.key('Escape'); else await b.eval(`document.querySelector('[data-rg-out]').click()`);
      const home = await b.until(`!!document.querySelector('[data-world-start-go]') && document.querySelectorAll('[data-stage-layer]').length === 0`, 5000);
      await b.sleep(400);
      const s = await J(STATE);
      ok(home && !s.map && s.focus, `${tag}: 3 ${how === 'x' ? '×' : how === 'deep' ? '× from deep in the map' : how === 'back' ? 'Back' : 'Esc'} ends on the card, the hand on its button`, s);
      if (!home) break;
    }
  }
  const bad = b.problems.filter((x) => !/favicon|Failed to load resource/.test(x));
  ok(bad.length === 0, 'no page errors', bad.slice(0, 3));
} catch (e) { fails.push('crashed'); console.log('  CRASH', e?.stack ?? e); } finally { await b.close(); await rm(dir, { recursive: true, force: true }); }
console.log(`${passed} passed, ${fails.length} failed`);
process.exit(fails.length === 0 ? 0 : 1);
