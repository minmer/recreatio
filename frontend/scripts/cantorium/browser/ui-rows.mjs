/**
 * 2026-12-27 — ONE WRITTEN VOICE, TWO ROWS (area `browser`; documentation/CANTORIUM.md "Rows"): the studio in memory of `ui-regie.mjs` with a
 * soprano sung by Anna as written and by Michał an octave lower, the same three takes each. Both rows are judged alike, the app puts
 * each together from its own takes only, the rows stand under their voice and fit a phone; a row chosen wrong is corrected with one
 * button. NO_BROWSER=1 skips it.
 */
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findBrowser, launch } from '../../harness/cdp.mjs';
import { buildPage, serve } from './ui-edit.mjs';
import { PAGE } from './ui-regie.mjs';

export async function run(kit) {
  const rows = [], r = (name, value, unit, limit, ok) => rows.push(kit.row('browser', `ui-rows Edge: ${name}`, value, unit, limit, ok));
  if (process.env.NO_BROWSER === '1' || findBrowser() === null) { r('rows', 'skipped', '', 'needs Edge or Chrome', null); return rows; }
  const shots = process.env.CANTORIUM_SHOTS ?? join(tmpdir(), 'cantorium-shots', 'ui-rows');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(join(tmpdir(), 'cantorium-ui-rows-'));
  let browser = null, server = null;
  try {
    await buildPage(kit, dir, PAGE(kit.APP), { record: true });
    const served = await serve(dir);
    server = served.server;
    browser = await launch({ page: join(dir, 'index.html'), width: 1280, height: 900 });
    const b = browser;
    const open = async (query) => { await b.send('Page.navigate', { url: `${served.url}?lang=en&${query}` }); await b.until('window.__ready === true', 30000); return b.eval('__t.setup()'); };
    const facts = async (id) => { await b.eval(`__t.go(__t.words.regie, '${id}')`); await b.until(`__t.facts()?.of === '${id}'`, 40000); const f = await b.eval('__t.facts()'); aspects.push(f.aspects); return f.phrases; };

    const aspects = [], ids = await open('rows');
    const high = await facts(ids.track), low = await facts(ids.low);
    /* The fifth place is sung badly on purpose (a semitone flat and sinking): there both must only say so. */
    const apart = Math.max(...high.flatMap((p, i) => (i === 4 ? [] : p.map((v, k) => Math.abs(v - low[i][k])))));
    const bad = [...high[4], ...low[4]];
    const keys = Object.keys(aspects[0][0][0]).map((k) => [k, Math.max(...aspects[0].flatMap((p, i) => p.map((x, j) => Math.abs(x[k] - aspects[1][i][j][k]))))]);
    r('the same three takes, as written and an octave lower: points of every place, largest difference', apart, 'of 100', `≤ 4; the bad place at most ${Math.max(...bad)} (≤ 60) in both; ${keys.map((x) => x.join(' ')).join(', ')}`, apart <= 4 && Math.max(...bad) <= 60);
    for (const id of [ids.low, ids.track]) {
      await facts(id);
      await b.until(`__t.attr('[data-ct="rg-step"]', 'data-step') === 'build'`, 20000);
      await b.eval(`__t.click('[data-ct="rg-next"]')`);
      await b.until(`__t.row('${id}').comp.length > 0`, 20000);
    }
    const A = await b.eval(`__t.row('${ids.track}')`), M = await b.eval(`__t.row('${ids.low}')`);
    r('each row put together from its own takes only', `${new Set(A.comp).size} and ${new Set(M.comp).size} takes`, '', 'none of the other row', A.comp.every((x) => A.takes.includes(x)) && M.comp.every((x) => M.takes.includes(x)));
    r('every take says who and where', `${M.sung.map((x) => `${x.who} ${x.by}`).join(', ')}`, '', 'Michał −12, three times; none lies elsewhere', M.sung.every((x) => x.who === 'Michał' && x.by === -12 && x.octave === 0) && A.sung.every((x) => x.octave === 0));
    const names = await b.eval(`(__t.go(__t.words.regie, '${ids.low}'), new Promise((r) => setTimeout(() => r([...document.querySelectorAll('.ct-rg-voice')].map((e) => e.textContent.trim())), 600)))`);
    r('the control room says whose the rows are', names.join(' | '), '', 'Anna, and Michał an octave lower', names.some((x) => x.includes('Anna')) && names.some((x) => x.includes('Michał') && x.includes('an octave lower')));
    await b.shot(join(shots, 'regie.png'));

    await b.eval('__t.go(__t.words.record)');
    await b.until(`document.querySelectorAll('[data-ct="track"]').length === 3`, 10000);
    await b.until(`document.querySelectorAll('[data-ct="voice-head"]').length === 2`, 10000);
    const heads = await b.eval(`[...document.querySelectorAll('[data-ct="voice-head"] h3')].map((e) => e.textContent)`);
    const on = await b.eval(`[...document.querySelectorAll('[data-ct="row-where"]')].map((e) => e.dataset.semitones)`);
    await b.eval(`document.querySelector('[data-ct="tracks"]').scrollIntoView()`);
    await b.shot(join(shots, 'record.png'));
    await b.size(360, 800, true);
    await new Promise((x) => setTimeout(x, 500));
    await b.eval(`document.querySelector('[data-ct="tracks"]').scrollIntoView()`);
    await b.shot(join(shots, 'record-360.png'));
    const wide = await b.eval(`[...document.querySelectorAll('#frame *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className).slice(0, 6).join(' / ')`);
    if (wide !== '') r('wider than the screen', wide, '', 'nothing', null);
    r('the rows stand under their written voice; 360 px: nothing wider', `${heads.join(', ')}; ${on.join(', ')}; ${await b.eval('__t.wide()')} px`, '', 'Sopran, Bas; 0, −12, 0; 0 px', heads.length === 2 && on.join() === '0,-12,0' && await b.eval('__t.wide()') <= 0);
    /* „Finish this voice" on the row: one file; the row says so, the other stays in work. */
    {
      const stands = `[...document.querySelectorAll('[data-ct="finished"]')].map((e) => e.dataset.state)`, before = await b.eval(stands), t0 = Date.now();
      await b.eval(`document.querySelectorAll('[data-ct="finish"]')[1].click()`);
      const done = await b.until(`${stands}[1] === 'finished'`, 60000), took = (Date.now() - t0) / 1000;
      await b.eval(`document.querySelector('[data-ct="tracks"]').scrollIntoView()`);
      await b.shot(join(shots, 'finished-360.png'));
      r('„Finish this voice" on the row', `${before.join(', ')} → ${(await b.eval(stands)).join(', ')} in ${took.toFixed(1)} s; ${await b.eval('__t.wide()')} px`, '', 'only the pressed row is finished; nothing wider at 360 px', done && before[1] === 'work' && (await b.eval(stands))[0] === 'work' && await b.eval('__t.wide()') <= 0);
    }
    /* Another octave on the row: the takes keep what they were sung as, and say so. */
    await b.eval(`document.querySelectorAll('[data-ct="row-where"]')[1].querySelectorAll('button')[0].click()`);
    await b.until(`__t.row('${ids.low}').transpose === 0`, 5000);
    const after = await b.eval(`__t.row('${ids.low}')`), told = await b.until(`__t.has('[data-ct="sung-otherwise"]')`, 5000);
    r('the row changed later: its takes keep theirs, with one sentence', `${after.sung.map((x) => x.by).join(', ')}; ${told}`, '', '−12 three times; true', told && after.sung.every((x) => x.by === -12));

    await b.size(1280, 900);
    const w = await open('rows=wrong');
    await facts(w.low);
    const says = await b.until(`__t.has('[data-ct="octave-note"]')`, 15000), sentence = await b.eval(`__t.text('[data-ct="octave-note"]')`);
    await b.shot(join(shots, 'octave-note.png'));
    await b.eval(`__t.click('[data-ct="octave-tell"]')`);
    await b.until(`__t.row('${w.low}').transpose === -12`, 5000);
    await b.until(`__t.row('${w.low}').sung.every((x) => x.octave === 0) && !__t.has('[data-ct="octave-note"]')`, 30000);
    const fixed = await b.eval(`__t.row('${w.low}')`);
    r('a choice that does not fit: one sentence, one button', sentence, '', 'then the row and its takes say −12', says && fixed.transpose === -12 && fixed.sung.every((x) => x.by === -12) && !(await b.eval(`__t.has('[data-ct="octave-note"]')`)));

    const probs = b.problems.filter((x) => !/favicon|ERR_FILE_NOT_FOUND|404|AudioContext was not allowed/.test(x));
    r('errors in the page', probs.length, '', probs.length === 0 ? 'none' : probs.slice(0, 2).join(' | ').slice(0, 400), probs.length === 0);
  } catch (e) {
    r('rows', 'broken', '', String(e?.stack ?? e).slice(0, 400), false);
  } finally {
    if (browser !== null) await browser.close();
    server?.close();
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
  return rows;
}
