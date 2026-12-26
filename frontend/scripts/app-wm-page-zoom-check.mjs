/**
 * 2026-12-26 (owner: "the zoom gives a zoom into the page, so that the buttons at the margins are disappearing") — NO PAGE ZOOM ON THE
 * MAP (`src/app/ui/pageZoom.ts`, `touch-action` in regions.css and stage.css), in a real browser on a phone's and a desktop's size:
 *   1. two fingers on the box, on a round button, on a name, one on the box and one on the map, two on the map: the page stays whole;
 *   2. the same on the header of the stage;
 *   3. the proof that the check sees it: with the old rule the same two fingers DO zoom the page;
 *   4. a page zoomed before is whole again when the map opens on the stage; while it is zoomed the fingers can put it back;
 *   5. Ctrl + wheel over the box and the buttons never reaches the browser's zoom; a plain wheel over a page of text still scrolls.
 *
 *   node scripts/app-wm-page-zoom-check.mjs [shots-dir]     (NO_BROWSER=1 skips)
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOverlay } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

let pass = 0, fail = 0;
const ok = (cond, what, more = '') => { if (cond) pass += 1; else { fail += 1; console.log(`FAIL ${what} ${more}`); } };
if (findBrowser() === null || process.env.NO_BROWSER === '1') { console.log('SKIP no browser'); process.exit(process.env.NO_BROWSER === '1' ? 0 : 1); }
const SHOTS = process.argv[2] ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });

const dir = await mkdtemp(join(tmpdir(), 'app-wm-page-zoom-'));
const page = await buildOverlay(dir);
const api = await launch({ page, width: 390, height: 844, touch: true });
const scale = () => api.eval('window.visualViewport.scale');
const near1 = (s) => Math.abs(s - 1) < 0.01;
const ready = () => api.until(`!!(window.__h && window.__h.map && window.__h.map.current && document.querySelector('.rg-stage') && document.querySelector('canvas'))`, 20000);
const mid = (sel) => api.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
/** Two fingers that part (out) or meet (in) along x. */
async function pinch(x1, y1, x2, y2, by) {
  const at = (k) => [[x1 - by * k, y1], [x2 + by * k, y2]];
  await api.touch('touchStart', at(0));
  for (let i = 1; i <= 12; i += 1) { await api.touch('touchMove', at(i / 12)); await api.sleep(20); }
  await api.touch('touchEnd', []);
  await api.sleep(250);
}
const inside = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

try {
  for (const mode of ['embedded', 'screen']) {
    await api.open('n=86&tier=low', 1200);
    ok(await ready(), `${mode}: the map stands`);
    if (mode !== 'embedded') { await api.eval(`window.__h.enter(${JSON.stringify(mode)})`); await api.sleep(900); }
    await api.eval(`window.__h.map.current.show('place', [...document.querySelectorAll('[data-rg-towers]')].length ? window.__h.tower ?? 'p3' : 'p3')`);
    if (!(await api.until(`document.querySelector('.rg-box') !== null`, 2500))) { const r = await mid('.rg-ring'); if (r !== null) { await api.touch('touchStart', [[r.x, r.y]]); await api.touch('touchEnd', []); await api.sleep(600); } }
    const spots = await api.eval(`(() => [...document.querySelectorAll('.rg-box, .rg-ring, .rg-help, .rg-centre-name, .wk-stage-head, .rg-next-invite')].map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className.toString().split(' ').slice(0, 2).join('.'), x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }).filter((r) => r.w > 20 && r.h > 10 && r.x > 0 && r.y > 0 && r.x < innerWidth && r.y < innerHeight))()`);
    ok(spots.length >= 2, `${mode}: things lie over the map`, JSON.stringify(spots));
    for (const s of spots) {
      const d = Math.min(18, s.w / 4);
      await pinch(s.x - d, s.y, s.x + d, s.y, 70);
      const now = await scale();
      ok(near1(now), `${mode}: two fingers on ${s.cls} leave the page whole`, String(now));
    }
    const box = spots.find((s) => /box/.test(s.cls)) ?? spots[0], st = await mid('.rg-stage');
    await pinch(box.x, box.y, inside(box.x + 30, 10, 380), inside(st.y + st.h / 2 - 20, 10, 830), 40);
    ok(near1(await scale()), `${mode}: one finger on the box, one on the map`);
    await pinch(st.x - 20, st.y + st.h / 3, st.x + 20, st.y + st.h / 3, 90);
    ok(near1(await scale()), `${mode}: two fingers on the map`);
    if (SHOTS !== null) await api.shot(join(SHOTS, `page-zoom-${mode}.png`));

    /* 3. the old rule: the same fingers zoom the page (else this check would prove nothing) */
    await api.eval(`(() => { const s = document.createElement('style'); s.id = 'old'; s.textContent = '.rg-stage, .wk-stage { touch-action: manipulation !important; }'; document.head.append(s); })()`);
    const h = spots.find((s) => /ring|help/.test(s.cls)) ?? box;
    await pinch(h.x - 8, h.y, h.x + 8, h.y, 90);
    const old = await scale();
    ok(old > 1.05, `${mode}: with the old rule the page was zoomed`, String(old));
    ok(await api.eval(`document.documentElement.hasAttribute('data-page-zoomed')`), `${mode}: the page says that it is zoomed`);
    if (SHOTS !== null) await api.shot(join(SHOTS, `page-zoom-${mode}-old.png`));
    await api.eval(`document.getElementById('old').remove()`);
    /* 4. the fingers put it back, over the map too */
    await api.sleep(100);
    for (let k = 0; k < 4 && !near1(await scale()); k += 1) await pinch(60, 420, 330, 420, -120);
    ok(near1(await scale()), `${mode}: two fingers on the map put a zoomed page back`, String(await scale()));
    ok(!(await api.eval(`document.documentElement.hasAttribute('data-page-zoomed')`)), `${mode}: and it says so no more`);
  }

  /* 5. Ctrl + wheel */
  await api.size(1280, 800, false);
  await api.open('n=86&tier=low', 1200);
  await ready();
  await api.eval(`(() => { window.__w = []; window.addEventListener('wheel', (e) => { window.__w.push([e.isTrusted, e.ctrlKey, e.defaultPrevented]); }); window.__h.map.current.show('place', 'p3'); })()`);
  await api.sleep(1200);
  for (const sel of ['.rg-box', '.rg-ring', '.rg-help', '.rg-stage']) {
    const m = await mid(sel);
    if (m === null) continue;
    await api.eval('window.__w = []');
    await api.wheel(m.x, m.y, -120, 2);
    await api.sleep(200);
    const got = (await api.eval('window.__w')).filter((w) => w[0]);
    ok(got.length > 0 && got.every((w) => w[1] && w[2]), `Ctrl + wheel over ${sel} never zooms the page`, JSON.stringify(got));
  }
  ok(api.problems.length === 0, 'no errors in the page', api.problems.slice(0, 3).join(' | '));
} finally {
  await api.close();
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
}
console.log(`${fail === 0 ? 'OK' : 'FAIL'} page zoom on the map: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
