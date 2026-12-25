/**
 * 2026-12-25 (owner: "if I have all the tries, it should be green, all the dots. If I'm getting lower, then they become red, and the
 * dots … are all the time visible, but the active dots that I can use are colored, and the dots I had already used are grayed out")
 * — THE TRIES AT THE FOOT OF THE ARENA (`play/TriesBar.tsx`, `regions/regions.css` .rg-tries) in a real browser, light and dark:
 *   · every try stands (as many dots as tries up to TRIES_DOTS; more: one bar with "left of all");
 *   · all left: green (the tone ramp's end, hue 146); fewer: the hue falls monotonically to red (27) at none;
 *   · the ones left share one colour; a spent one is grey (no chroma of its own), never hollow or gone;
 *   · the coloured dot's edge stands ≥ 3:1 against the pill;
 *   · a spent try: the light that goes out plays (W4 ghost) in the colour the tries had, then it is removed.
 * Screens (SHOTS=<dir>, default the scratch folder): tries-light.png, tries-dark.png.
 */
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = join(import.meta.dirname, '..');
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass += 1; else { fail += 1; console.log('FAIL', name); } };

if (findBrowser() === null) { console.log('app-wm-tries-check: no browser — skipped'); process.exit(0); }
const work = mkdtempSync(join(tmpdir(), 'wm-tries-'));
const SHOTS = process.env.SHOTS ?? 'C:/Users/AKM.LAPTOP-AKM/AppData/Local/Temp/claude/s/408688534574/scratchpad/tries';
mkdirSync(SHOTS, { recursive: true });
const page = await buildPage(work, 'tries', join(FE, 'scripts/harness/tries.tsx'), { body: 'margin:0;padding:0' });

/* In the page: each row's state — dots on/out with their computed colours, the hue, the pill's background. */
const READ = `(() => {
  const lum = (c) => { const m = c.match(/[\\d.]+/g); if (!m) return null; const [r, g, b] = m.slice(0, 3).map((x) => { const v = Number(x) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cvs = document.createElement('canvas').getContext('2d');
  const rgb = (c) => { cvs.clearRect(0, 0, 1, 1); cvs.fillStyle = '#000'; cvs.fillStyle = c; cvs.fillRect(0, 0, 1, 1); const d = cvs.getImageData(0, 0, 1, 1).data; return 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')'; };
  const chroma = (c) => { const m = rgb(c).match(/\\d+/g).map(Number); return Math.max(...m) - Math.min(...m); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  return [...document.querySelectorAll('[data-row]')].map((row) => {
    const t = row.querySelector('[data-rg-tries]');
    const pill = rgb(getComputedStyle(t).backgroundColor);
    const on = [...t.querySelectorAll('[data-rg-try="on"]')], out = [...t.querySelectorAll('[data-rg-try="out"]')], bar = t.querySelector('[data-rg-try="bar"]');
    const bg = (el) => getComputedStyle(el).backgroundColor;
    const onC = on.map((e) => rgb(bg(e))), outC = out.map((e) => bg(e));
    return {
      left: Number(t.dataset.rgTries), all: Number(t.dataset.rgTriesOf), hue: Number(t.dataset.rgTriesHue), dots: on.length + out.length, bar: bar !== null,
      sameOn: new Set(onC).size <= 1, onChroma: onC.length ? chroma(onC[0]) : null, outChroma: outC.length ? chroma(outC[0]) : null,
      outVisible: out.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 8 && r.height >= 8 && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'; }),
      edge: on.length ? ratio(rgb(getComputedStyle(on[0]).borderTopColor), pill) : null,
      barFill: bar ? rgb(bg(bar)) : null, count: t.querySelector('.rg-tries-count')?.textContent ?? null
    };
  });
})()`;

for (const dark of [false, true]) {
  const tag = dark ? 'dark' : 'light';
  const api = await launch({ page, width: 420, height: 640 });
  try {
    await api.open(`dark=${dark ? 1 : 0}`, 1200);
    const rows = await api.eval(READ);
    ok(Array.isArray(rows) && rows.length === 11, `${tag}: the page shows 11 rows of tries`);
    if (!Array.isArray(rows)) continue;
    const small = rows.filter((r) => !r.bar);
    ok(small.every((r) => r.dots === r.all), `${tag}: every try stands as a dot (${small.map((r) => `${r.dots}/${r.all}`).join(' ')})`);
    ok(small.every((r) => r.outVisible), `${tag}: a spent try stays visible (≥ 8 px, filled)`);
    ok(rows[0].hue >= 140 && rows[7].hue >= 140 && rows[8].hue >= 140, `${tag}: all tries left = green (hue ${rows[0].hue}, ${rows[7].hue}, ${rows[8].hue})`);
    const six = rows.slice(0, 7).map((r) => r.hue);
    ok(six.every((h, i) => i === 0 || h < six[i - 1]), `${tag}: fewer tries left, the hue falls towards red (${six.join(' → ')})`);
    ok(six[6] <= 30 && six[5] < 50, `${tag}: one or none left = red (${six[5]}, ${six[6]})`);
    ok(small.every((r) => r.sameOn), `${tag}: the tries left share one colour`);
    ok(small.filter((r) => r.left > 0).every((r) => r.onChroma >= 40), `${tag}: the tries left are coloured (${small.map((r) => r.onChroma).join(' ')})`);
    ok(small.filter((r) => r.left < r.all).every((r) => r.outChroma !== null && r.outChroma <= 25), `${tag}: a spent try is grey — the theme's ink, no colour of its own (${small.map((r) => r.outChroma).join(' ')})`);
    ok(small.filter((r) => r.edge !== null).every((r) => r.edge >= 3), `${tag}: the coloured dot's edge stands ≥ 3:1 on the pill (${small.map((r) => r.edge?.toFixed(1)).join(' ')})`);
    const bars = rows.filter((r) => r.bar);
    ok(bars.length === 3 && bars.every((r) => r.count !== null && r.count.includes(String(r.left)) && r.count.includes(String(r.all))), `${tag}: many tries = one bar with "left of all" beside it`);
    ok(bars[0].hue > bars[1].hue && bars[1].hue > bars[2].hue && bars[0].barFill !== bars[2].barFill, `${tag}: the bar follows the same colours (${bars.map((r) => r.hue).join(' → ')})`);
    await api.shot(join(SHOTS, `tries-${tag}.png`));
    /* A spent try: the ghost of the light plays and goes. */
    await api.eval('window.__t.spend()');
    await api.sleep(60);
    const ghost = await api.eval(`(() => { const g = document.querySelector('[data-row="0"] .rg-try-ghost'); return g ? getComputedStyle(g).backgroundColor : null; })()`);
    ok(ghost !== null, `${tag}: a spent try — the light that goes out plays (W4)`);
    await api.shot(join(SHOTS, `tries-${tag}-spend.png`));
    await api.sleep(900);
    ok(await api.eval(`document.querySelector('[data-row="0"] .rg-try-ghost') === null && document.querySelector('[data-row="0"] [data-rg-tries]').dataset.rgTries === '5'`), `${tag}: then the ghost is gone, 5 of 6 left`);
    ok(api.problems.length === 0, `${tag}: no console errors${api.problems.length ? ' — ' + api.problems.join(' | ') : ''}`);
  } finally { await api.close(); }
}
try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
console.log(`app-wm-tries-check: ${pass} passed, ${fail} failed · screens in ${SHOTS}`);
process.exit(fail === 0 ? 0 : 1);
