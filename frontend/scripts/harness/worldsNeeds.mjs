/**
 * 2026-12-26 — the pictures of `app-worlds-see-check.mjs --pictures` and the way there and back with real taps: harness/worldsNeeds.tsx in a
 * headless browser (`cdp.mjs`). Files: worlds-needs-<tower|page|story|lab|unknown|away|none>-<phone|desktop>-<light|dark>.png in `out`.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './build.mjs';
import { launch } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SIZES = { phone: [390, 844, true], desktop: [1280, 800, false] };

/** `only: 'away'`: just the pair away / none. */
export async function pictures({ ok, out, only = null }) {
  const dir = mkdtempSync(join(tmpdir(), 'worlds-needs-'));
  const page = await buildPage(dir, 'worldsNeeds', join(HERE, 'worldsNeeds.tsx'), { lang: 'en', body: 'margin:0;padding:0', alias: [[/[\\/]useBeside$/, join(HERE, 'worldsNeedsBeside.ts')]] });
  const b = await launch({ page, width: 390, height: 844, touch: true });
  const css = (s) => `document.querySelector(${JSON.stringify(s)})`;
  const need = '[data-outer-needs]';
  const id = (ref) => b.eval(`__needs.ids[${JSON.stringify(ref)}]`);
  const spot = (sel) => b.eval(`(() => { const e = ${css(sel)}; if (e === null) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  /** A tap where the thing stands still (the box hangs over the map, and the map may still glide). */
  const tap = async (sel) => {
    let at = await spot(sel);
    for (let i = 0; i < 40 && at !== null; i += 1) { await b.sleep(150); const now = await spot(sel); if (now !== null && Math.abs(now[0] - at[0]) + Math.abs(now[1] - at[1]) < 1) break; at = now; }
    if (at === null) return false;
    await b.click(at[0], at[1]);
    return true;
  };
  const say = (sel) => b.eval(`${css(sel)}?.textContent ?? null`);
  /** The map stands and the box of the thing is there. */
  const open = async (address, box) => { await b.eval(`__needs.go(${JSON.stringify(address)})`); const there = await b.until(`${css(box)} !== null && document.querySelector('[data-world-loading]') === null`, 45_000); await b.sleep(1400); return there && await b.eval(`${css(box)} !== null`); };
  const load = async (query) => { last = query; await b.open(query, 900); return b.until('globalThis.__needs?.picture !== undefined && document.querySelector("[data-harness]") !== null', 60_000); };
  /** Every thing on a base opened afresh: a second address of the SAME world, set by hand while its map is open, ends on the world's entrance (2026-12-26, reported). */
  let last = '';
  const afresh = () => load(last);
  const shot = (name, size, mode) => b.shot(join(out, `worlds-needs-${name}-${size}-${mode}.png`));
  const small = [];
  /* Everything that is a link here: 44 px high at least, 12 px letters at least, inside the box. */
  const measure = async (where) => {
    /* The box grows when the other world answers: the map glides once more, so that it is whole in the picture. */
    if (!where.startsWith('page') && !(await b.until(`(() => { const r = ${css('.rg-box')}?.getBoundingClientRect(); return r !== undefined && r.top >= 0 && r.left >= 0 && r.right <= innerWidth; })()`, 15_000))) small.push(`${where}: the box is not whole on the screen`);
    const bad = await b.eval(`[...document.querySelectorAll('${need} a')].filter((a) => { const r = a.getBoundingClientRect(); return r.height < 44 || r.right > innerWidth + 0.5 || r.left < -0.5 || a.scrollWidth > a.clientWidth + 1 || parseFloat(getComputedStyle(a).fontSize) < 12; }).length`);
    if (bad !== 0) small.push(`${where}: ${bad}`);
  };
  const boxes = {};
  try {
    for (const [size, [w, h, touch]] of only === 'away' ? [] : Object.entries(SIZES)) for (const mode of ['light', 'dark']) {
      await b.size(w, h, touch);
      if (!(await load(`lang=en${mode === 'dark' ? '&dark=1' : ''}`))) { ok(false, `P ${size} ${mode}: the page stands (${await say('#err')})`); continue; }
      /* (every load makes new ids) */
      const ids = async () => [await id('@wst/t/resistor'), await id('@wst/t/capacitor'), await id('@wst/ep'), await id('@wst/lab')];
      let [resistor, capacitor, story, lab] = await ids();
      const at = `${size} ${mode}`;
      const box = `[data-rg-box-tower="${resistor}"]`;
      ok(await open(`swiat/wieza/${resistor}`, `${box} ${need}`), `P ${at}: the tower's box names what it needs in the other world`);
      if (mode === 'light') ok(/you have 25 of the 100 towers there/.test(await say(need)) && /Fractions — .*and you have it/.test(await say(need)) && /Equations — .*go there and win it/.test(await say(need)), `P ${at}: ${await say(need)}`);
      await measure(`tower ${at}`);
      await shot('tower', size, mode);
      if (size === 'phone' && mode === 'light') {
        /* There and back, with taps. */
        const equations = await id('@math/t30');
        await tap(`${need} a[data-outer-state="lacks"]`);
        /* (the map stands on the stage, outside the page's own element) */
        ok(await b.until(`${css('[data-harness="math"]')} !== null && ${css(`[data-rg-box-tower="${equations}"]`)} !== null`, 45_000), 'P one tap leads to exactly that tower of the other world');
        await b.sleep(1200);
        await shot('there', size, mode);
        ok(await tap('[data-rg-out="back"]'), 'P the way back stands there on the map');
        ok(await b.until(`${css('[data-harness="here"]')} !== null && ${css(box)} !== null`, 45_000), `P … and one tap back to the same tower (${(await b.eval('location.hash')).slice(-60)})`);
        await b.sleep(1200);
      }
      if (await b.eval(`${css(`${box} .rg-box-more`)} !== null`)) { await tap(`${box} .rg-box-more`); await b.until(`${css('.rg-page [data-rg-prereq-row]')} !== null`, 20_000); await b.sleep(700); }
      await b.eval(`${css('.rg-page [data-rg-prereq-row]')}?.scrollIntoView({ block: 'center' })`);
      if (mode === 'light') ok(await b.eval(`${css('.rg-page [data-rg-prereq]')}?.dataset.rgPrereq`) === '1/3', `P ${at}: the tower's page counts them with its own needs (${await b.eval(`${css('.rg-page [data-rg-prereq]')}?.dataset.rgPrereq`)})`);
      await b.sleep(400); await measure(`page ${at}`); await shot('page', size, mode);
      await afresh(); [resistor, capacitor, story, lab] = await ids();
      ok(await open(`swiat/opowiesc/${story}/mapa`, `[data-rg-closed="story"] ${need}`), `P ${at}: the story's box names it`);
      if (mode === 'light') ok((await say('.rg-box') ?? '') !== '' && !(await b.eval(`[...document.querySelectorAll('.rg-box button')].some((x) => /^Listen$/.test(x.textContent.trim()))`)), `P ${at}: she waits — no "Listen"`);
      await measure(`story ${at}`); await shot('story', size, mode);
      await afresh(); [resistor, capacitor, story, lab] = await ids();
      ok(await open(`swiat/laboratorium/${lab}/mapa`, `[data-rg-lab-box] ${need}`), `P ${at}: the laboratory's box names it`);
      await measure(`lab ${at}`); await shot('lab', size, mode);
      if (mode === 'light') {
        await afresh(); [resistor, capacitor, story, lab] = await ids();
        const stands = await open(`swiat/wieza/${capacitor}`, `[data-rg-box-tower="${capacitor}"]`);
        ok(stands && await b.eval(`${css(`[data-rg-box-tower="${capacitor}"] ${need}`)} === null`), `P ${at}: nothing is missing for sure: the small box stays the name and the ways`);
        if (await b.eval(`${css('.rg-box-more')} !== null`)) { await tap('.rg-box-more'); await b.until(`${css(`.rg-page ${need}`)} !== null`, 20_000); }
        await b.eval(`${css(`.rg-page ${need}`)}?.scrollIntoView({ block: 'center' })`);
        await b.until(`/still being looked up/.test(${css(`.rg-page ${need}`)}?.textContent ?? '')`, 20_000); await b.sleep(600);
        ok(/still being looked up/.test(await say(`.rg-page ${need}`) ?? ''), `P ${at}: what is not looked at yet is said on its page (${await say(`.rg-page ${need}`)})`);
        await shot('unknown', size, mode);
      }
    }
    /* Not readable: the same page as that of a world that needs nothing outside. */
    await b.size(...SIZES.phone);
    for (const needs of ['none', 'away']) {
      await load(`lang=en&gfx=simple&needs=${needs}`);
      const ids = async () => [await id('@wst/t/resistor'), await id('@wst/ep'), await id('@wst/lab')];
      let [resistor, story, lab] = await ids();
      const texts = [];
      const strip = (s) => (s ?? '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID');
      await open(`swiat/wieza/${resistor}`, `[data-rg-box-tower="${resistor}"]`);
      await b.sleep(1500); await shot(needs, 'phone', 'light');
      texts.push(await say('.rg-box'));
      if (await b.eval(`${css('.rg-box-more')} !== null`)) { await tap('.rg-box-more'); await b.until(`${css('.rg-page [data-rg-prereq-row]')} !== null`, 20_000); }
      texts.push(await say('.rg-page')); await afresh(); [resistor, story, lab] = await ids();
      await open(`swiat/opowiesc/${story}/mapa`, `[data-rg-walker="${story}"]`);
      texts.push(await say('.rg-box')); await afresh(); [resistor, story, lab] = await ids();
      await open(`swiat/laboratorium/${lab}/mapa`, '[data-rg-lab-box]');
      texts.push(await say('.rg-box'));
      boxes[needs] = { texts: texts.map(strip), outer: await b.eval(`document.querySelectorAll('${need}').length`) };
    }
    ok(JSON.stringify(boxes.away) === JSON.stringify(boxes.none) && boxes.none.texts.every((x) => x.length > 0) && boxes.none.outer === 0, `P not readable: tower, its page, story and laboratory say to the letter what they say in a world that needs nothing outside (${boxes.none.texts.map((x) => x.length).join(', ')} characters)`);
    if (JSON.stringify(boxes.away) !== JSON.stringify(boxes.none)) writeFileSync(join(dir, 'boxes.json'), JSON.stringify(boxes, null, 1)), console.log(JSON.stringify(boxes).slice(0, 3000));
    ok(small.length === 0, `P every line is at least 44 px high, 12 px letters, inside the screen; every box whole in the picture${small.length === 0 ? '' : ` — ${small.join('; ')}`}`);
    const loud = b.problems.filter((x) => !/404|not here|Failed to load/.test(x));
    ok(loud.length === 0, `P no error on the pages${loud.length === 0 ? '' : ` — ${loud.slice(0, 3).join(' | ')}`}`);
  } finally { await b.close(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* locked: temp dir */ } }
}
