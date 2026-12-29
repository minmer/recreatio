/**
 * 2026-12-29 — WHILE A SOUND IS ON ITS WAY (area `browser`; documentation/CANTORIUM.md "Control room", "What is heard first"): the cards of the
 * control room when every file comes slowly and nothing is decoded yet — what is heard first and after how long, what the button says
 * meanwhile, the way on to the next card, a file that does not come, the other voices, and an analysis that runs beside. Uses the page of
 * `ui-regie.mjs`. NO_BROWSER=1 skips it.
 */
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage, press, serve } from './ui-edit.mjs';
import { PAGE } from './ui-regie.mjs';

const AREA = 'browser';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A take is this long on its way, a kept render and the other voice longer (ms). */
const TAKE = 1200, RENDER = 4000, OTHER = 5000;

export async function run(kit) {
  const rows = [], r = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, `ui-wait Edge: ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1') { r('waiting for a sound', 'skipped', '', 'NO_BROWSER=1', null); return rows; }
  if (findBrowser() === null) { r('a browser', 'none', '', 'Edge or Chrome (BROWSER_EXE), or NO_BROWSER=1', false); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-wait');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-wait-'));
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP), { record: true });
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1280, height: 900 });
    const b = browser;
    const shot = (name) => b.shot(join(shots, `${name}.png`));
    const click = (ct) => b.eval(`__t.click('[data-ct="${ct}"]')`);
    const card = () => b.eval(`__t.attr('[data-ct="rg-card"]', 'data-card')`);
    const step = () => b.eval(`__t.text('[data-ct="rg-steps-count"]')`);
    const button = () => b.eval(`(() => { const e = document.querySelector('[data-ct="rg-card"] [data-ct="rg-play"]'); return e === null ? null : { pressed: e.getAttribute('aria-pressed'), waits: e.dataset.waits ?? null, busy: e.getAttribute('aria-busy') === 'true', words: [...e.querySelectorAll('.is-shown')].map((x) => x.textContent).join('') || e.textContent }; })()`);
    const slow = (take, render, other) => b.eval(`(window.__slow = (ref) => ({ take: ${take}, render: ${render}, bass: ${other} })[__t.named(ref.file)] ?? 0, true)`);
    /** From now to the next sound that begins, s. */
    const heard = async (from, ms = 10000) => ((await b.until(`__t.sounds.some((x) => x > ${from})`, ms)) ? (await b.eval(`__t.sounds.find((x) => x > ${from})`) - from) / 1000 : Infinity);
    const now = () => b.eval('performance.now()');

    const pick = (name) => b.eval(`(() => { const e = [...document.querySelectorAll('.ct-rg-bar button')].find((x) => x.textContent.trim() === '${name}'); if (e === undefined) return false; e.click(); return true; })()`);
    /** Out of the control room, everything decoded forgotten, and in again at the cards; answers the time of the last step. */
    let had = '';
    const afresh = async (take, render, other) => {
      await slow(0, 0, 0);
      await b.eval(`__t.go('nagrywanie')`);
      if (!(await b.until(`!__t.has('[data-ct="regie"]')`, 8000))) throw new Error('the control room was not left');
      await sleep(500);
      await b.eval('__t.forget()');
      await slow(take, render, other);
      had = await b.eval('__t.here()');
      const t = await now();
      await b.eval(`__t.go('rezyserka', __t.track(), 'uwagi')`);
      await b.until(`__t.has('[data-ct="rg-card"]')`, 8000);
      return t;
    };

    /* -- the voice put together, three marks, and nothing decoded; nobody has touched the page yet --------------------------------- */
    await b.size(1280, 900);
    await b.send('Page.navigate', { url: `${served.url}?lang=pl` });
    await b.until('window.__ready === true', 30000);
    await b.eval('__t.setup()');
    await b.until(`__t.has('[data-ct="rg-step"]')`, 60000);
    await b.eval('__t.bass()');
    await sleep(400);
    await b.eval('__t.build()');
    await b.until(`__t.attr('[data-ct="rg-step"]', 'data-step') !== 'build'`, 30000);
    const marks = await b.eval('__t.mark(2.3, 9.5, 13.5)');
    r('three marks', marks, '', '3', marks === 3);

    /* -- 1. a page nobody has touched: the browser allows no sound, and the button does not claim one ------------------------------- */
    await afresh(0, 0, 0);
    await b.until(`(() => { const e = document.querySelector('[data-ct="rg-remedy"]'); return e !== null && !e.disabled; })()`, 15000);
    await sleep(1500);
    const untouched = await button(), silent = await b.eval('__t.sounds.length');
    let t0 = await now();
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    const one = await heard(t0, 5000), after1 = await button();
    r('a page nobody has touched: the button does not say that it plays; one press and it does', `${untouched?.pressed}, ${silent} sounds; ${one.toFixed(1)} s, ${after1?.pressed}`, '', 'false, 0 sounds; under 1.5 s, true', untouched?.pressed === 'false' && silent === 0 && one < 1.5 && after1?.pressed === 'true');

    /* -- 2. what is heard first ----------------------------------------------------------------------------------------------------- */
    t0 = await afresh(TAKE, RENDER, OTHER);
    await sleep(700);
    const said = await button();
    await shot('waiting');
    const first = await heard(t0);
    r('the first card is heard after its own take, not after the render and the other voice', first.toFixed(1), 's', `under ${(TAKE / 1000 + 2).toFixed(1)}; a take is ${TAKE / 1000} s on its way, a render ${RENDER / 1000}, the other voice ${OTHER / 1000}`, first < TAKE / 1000 + 2);
    r('until then the button says what it waits for', said?.words ?? 'nothing', '', `busy: ${said?.busy}`, said?.busy === true && said.pressed !== 'true');
    const both = await b.until(`(() => { const e = document.querySelector('[data-ct="rg-remedy"]'); return e !== null && !e.disabled; })()`, 15000);
    await sleep(300);
    const playing = await button();
    await shot('playing');
    r('then it plays, and the remedy can be heard', `${playing?.pressed}, ${playing?.busy}, ${both}`, '', 'true, false, true', playing?.pressed === 'true' && !playing.busy && both);

    /* -- 3. the card behind is ready before anybody goes there ----------------------------------------------------------------------- */
    await sleep(TAKE + 1500);
    t0 = await now();
    await click('rg-step-next');
    const second = await heard(t0);
    r('the next card was made ready meanwhile', second.toFixed(2), 's', 'under 0.8', second < 0.8);

    /* -- 4. a file that does not come ------------------------------------------------------------------------------------------------ */
    await afresh(-1, -1, -1);
    await b.until(`__t.has('[data-ct="rg-play"][data-failed]')`, 8000);
    await sleep(300);
    const broken = await button();
    await shot('failed');
    await slow(0, 0, 0);
    t0 = await now();
    await click('rg-play');
    const again = await heard(t0, 8000);
    r('a file that does not come: the button offers another try, and it works', `${broken?.words}; ${again.toFixed(1)} s`, '', 'under 2 s', broken !== null && !broken.busy && again < 2);

    /* -- 5. with the other voices ---------------------------------------------------------------------------------------------------- */
    const toChoir = await pick('Z innymi głosami');
    /* The switch fetches the others at once: that ends before everything is forgotten, or its result would be there again. */
    await sleep(2500);
    await afresh(0, 0, OTHER);
    await sleep(1500);
    const choir = await button(), then = await b.eval("__t.here()");
    await shot('others');
    t0 = await now();
    const toAlone = await pick('Sam ten głos');
    const alone = await heard(t0, 8000);
    r('with the others it waits for them and says so; whoever switches to the voice alone hears it at once', `${choir?.words}; ${alone.toFixed(1)} s; decoded before: ${had || "nothing"}, then: ${then || "nothing"}; playing: ${choir?.pressed}`, '', `waits: others, under 0.8 s${toChoir && toAlone ? '' : ' (no switch)'}`, choir?.waits === 'others' && alone < 0.8);

    /* -- 6. an analysis runs beside -------------------------------------------------------------------------------------------------- */
    await b.eval('__t.analyse()');
    await b.until('__t.running()', 5000);
    t0 = await afresh(300, 300, 300);
    const beside = await heard(t0, 12000), still = await b.eval('__t.running()');
    await b.until('window.__analysis !== null', 60000);
    const took = await b.eval('window.__analysis');
    r('a card is heard while a whole analysis runs', `${beside.toFixed(1)} s, still running: ${still}`, '', `under 3 s; the analysis took ${typeof took === 'number' ? (took / 1000).toFixed(1) + ' s' : took}`, beside < 3 && still === true && typeof took === 'number');

    /* -- 7. on without waiting and without deciding ---------------------------------------------------------------------------------- */
    await afresh(20000, 20000, 20000);
    const way = [[await card(), await step()]];
    for (const ct of ['rg-step-next', 'rg-step-next', 'rg-step-next', 'rg-step-back']) { await click(ct); await sleep(150); way.push([await card(), await step()]); }
    const ids = way.map((x) => x[0]), left = await b.eval('Object.values(__t.review().marks).filter((x) => x.state === "open" || x.state === undefined).length');
    r('while everything loads: on to the next card, round, and back', way.map((x) => x[1]).join(' · '), '', '1 z 3 · 2 z 3 · 3 z 3 · 1 z 3 · 3 z 3', new Set(ids).size === 3 && ids[0] === ids[3] && ids[2] === ids[4] && way.map((x) => x[1][0]).join('') === '12313');
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 });
    await sleep(150);
    r('Page Down goes on too, and every mark is still open', `${await step()}, ${left}`, '', '1 z 3, 3', (await step())?.startsWith('1') && left === 3);
    await sleep(4300);
    r('after a while a note says that nobody has to wait', await b.eval(`__t.text('[data-ct="rg-wait-note"]') ?? 'nothing'`), '', 'a note', await b.eval(`__t.has('[data-ct="rg-wait-note"]')`));
    await shot('long');

    /* -- 8. a phone, and the other languages ----------------------------------------------------------------------------------------- */
    await b.size(390, 844);
    await afresh(20000, 20000, 20000);
    await sleep(900);
    const small = await b.eval('__t.small()'), wide = await b.eval('__t.wide()');
    await shot('phone');
    r('390 px: every target 48 px, nothing wider than the screen', `${small.join(', ') || 'none smaller'}; ${wide}`, '', 'none smaller; 0', small.length === 0 && wide <= 0);
    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 400), probs.length === 0);
  } catch (e) {
    r('waiting for a sound', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
