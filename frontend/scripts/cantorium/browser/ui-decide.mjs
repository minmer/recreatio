/**
 * 2026-12-27 — KEEP OR DISCARD IN THE BROWSER (area `browser`; documentation/CANTORIUM.md "Keep or discard"): the record mode over the studio in
 * memory of `ui-regie.mjs`, with a simulated microphone and the real recording folder of the browser. A take plays at once and is no
 * take until it is kept; the tab is closed before the answer; discarded and taken back; kept without a network; discarded and the
 * time is over. In all of them exactly what was decided is there, and an undecided recording was never sent. NO_BROWSER=1 skips it.
 */
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage, serve } from './ui-edit.mjs';
import { PAGE } from './ui-regie.mjs';

const AREA = 'browser';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function run(kit) {
  const rows = [], r = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, `ui-decide Edge: ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1' || findBrowser() === null) { r('keep or discard', 'skipped', '', 'needs Edge or Chrome', null); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-decide');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-decide-'));
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP), { record: true });
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 390, height: 844 });
    const b = browser;
    /* Every start is a new tab over the same device: the studio is built with the same ids, the recording folder stays. */
    const open = async (query = '', pre = '') => {
      await b.send('Page.navigate', { url: `${served.url}?same&lang=en${query}&n=${Math.random()}` });
      await b.until('window.__ready === true', 15000);
      if (pre !== '') await b.eval(pre);
      await b.eval('__t.setup()');
      await b.eval(`(location.hash = location.hash.replace(/\\/?$/, '/' + __t.words.record), true)`);
      await b.until(`document.querySelector('[data-ct="record-mode"]') !== null`, 8000);
      await sleep(1500);
      base = await b.eval('__t.sent()');
    };
    let base = 0;
    const sent = async () => (await b.eval('__t.sent()')) - base, takes = async () => (await b.eval('__t.takes()')).length;
    const states = async () => (await b.eval('__t.waiting()')).flatMap((g) => g.lanes).join(' '), recs = async () => (await b.eval('__t.recs()')).length;
    const click = (ct) => b.eval(`__t.click('[data-ct="${ct}"]')`);
    const record = async () => {
      /* A real finger: the browser lets sound begin only after one. */
      const p = await b.eval(`__t.rect('[data-ct="record"]')`);
      await b.touch('touchStart', [[p.x, p.y]]);
      await b.touch('touchEnd', []);
      if (!(await b.until(`__t.has('[data-ct="stop"]')`, 8000))) throw new Error('no recording: ' + await b.eval(`[...document.querySelectorAll('.wk-error, .ct-warn')].map((e) => e.textContent).join(' | ')`) + b.problems.slice(0, 3).join(' | '));
      await sleep(3500);
      await click('stop');
      return b.until(`__t.has('[data-ct="after-take"] [data-ct="rg-keep-take"]')`, 8000);
    };
    await b.size(390, 844, true);
    await open();
    if (await b.eval(`__t.has('[data-ct="room-tone"]')`)) await b.eval(`[...document.querySelectorAll('[data-ct="room-tone"] button')].at(-1).click()`);
    await sleep(300);
    const three = await takes();
    await b.eval(`document.querySelector('[data-ct="arm"]').click()`);
    const made = await record();
    const plays = await b.until(`__t.attr('[data-ct="after-take"] [data-ct="rg-play"]', 'aria-pressed') === 'true'`, 8000);
    const said = await b.until(`!['wait', null].includes(__t.attr('[data-ct="verdict"]', 'data-verdict'))`, 20000);
    await b.shot(join(shots, 'after-take-360.png'));
    r('after a take: it plays at once, with a verdict, and is no take yet', `${await b.eval(`__t.attr('[data-ct="verdict"]', 'data-verdict')`)}; ${await takes()} takes, ${await sent()} files sent`, '', `plays ${plays}; ${three} takes, 0 sent`, made && plays && said && await takes() === three && await sent() === 0);
    r('phone: nothing wider than the screen; the answers at least 48 px', `${await b.eval('__t.wide()')} px; ${(await b.eval('__t.small()')).join(' | ') || 'none smaller'}`, '', '0; none', (await b.eval('__t.wide()')) <= 0 && (await b.eval('__t.small()')).length === 0);

    await open();
    const back = await b.until(`__t.has('[data-ct="undecided"] [data-ct="rg-keep-take"]')`, 8000);
    await b.shot(join(shots, 'undecided.png'));
    r('the tab closed before the answer: it comes back as undecided', await states(), '', `open; ${await takes()} takes, ${await sent()} sent`, back && await states() === 'open' && await takes() === three && await sent() === 0);

    await click('rg-discard-take');
    await b.until(`__t.has('[data-ct="take-back"]')`, 8000);
    await sleep(500);
    await open();
    const still = await b.until(`__t.has('[data-ct="take-back"]')`, 8000), was = await states();
    await click('take-back');
    await b.until(`__t.has('[data-ct="undecided"] [data-ct="rg-keep-take"]')`, 8000);
    await sleep(500);
    r('discarded, the tab closed, and still taken back', `${was} → ${await states()}`, '', 'discarded → open, nothing sent', still && was === 'discarded' && await states() === 'open' && await sent() === 0);

    await b.eval('(window.__offline = true)');
    await click('rg-keep-take');
    await b.until(`__t.waiting().some((g) => g.lanes.includes('waiting'))`, 8000);
    const away = await states();
    await open('', 'window.__offlineNext = true');
    await b.until(`__t.waiting().some((g) => g.lanes.includes('waiting'))`, 8000);
    const away2 = await states(), none = await takes();
    await b.eval(`(window.__offline = false, dispatchEvent(new Event('online')), true)`);
    const there = await b.until(`__t.takes().length === ${three + 1}`, 15000);
    await sleep(800);
    r('kept without a network: kept on the device, a take as soon as there is one', `${away}, after a new start ${away2}; then ${await takes()} takes`, '', `waiting, waiting; ${three} → ${three + 1} takes; the folder is empty: ${await recs()}`, away === 'waiting' && away2 === 'waiting' && none === three && there && await recs() === 0);

    const again = await record();
    await click('rg-discard-take');
    await b.until(`__t.has('[data-ct="take-back"]')`, 8000);
    await sleep(500);
    const before = await recs();
    await open('&later=11');
    await sleep(2500);
    r('discarded and the time is over: nothing of it remains', `${before} → ${await recs()} recordings on the device; ${await states() || 'none waits'}`, '', `1 → 0; ${await takes()} takes, ${await sent()} sent`, again && before === 1 && await recs() === 0 && await states() === '' && await takes() === three && await sent() === 0);

    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 400), probs.length === 0);
  } catch (e) {
    r('keep or discard', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
