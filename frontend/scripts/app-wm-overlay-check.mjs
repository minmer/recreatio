/**
 * 2026-12-18 (r8, Part 1) — EVERY PLAY CONTROL OF THE WORLD MAP LIVES INSIDE THE MAP STAGE, in every mode.
 *
 * The owner's complaint: the panels (Trenuj / Atakuj, self-rating, attack, result, station, start, items, world) stood below the map in
 * normal flow — invisible in the full screen — and the situations bar above it. Now the stage is the screen and everything floats on it.
 *
 * This check drives a REAL browser (headless Edge/Chrome over the DevTools protocol; real pointer events, real layout) on a harness page
 * (scripts/harness/overlay.tsx: MapView + a synthetic Chemia-shaped world + a fake learner, inside the same host structure WorldLandscape
 * gives it) and measures:
 *   - viewports 360x640, 390x844, 768x1024, 1366x768, 1920x1080 x modes embedded / page / screen:
 *       every control (Trenuj, Atakuj, the sheet's handle and close, the situations chip, the crumbs, the lens chip, the tower's action
 *       buttons, fit/light) lies inside the viewport and answers a hit test at its centre (`elementFromPoint`);
 *       no two overlays overlap (top bar parts, sheet, way card, host menu, tabs, fit/light, tower actions);
 *       the focused tower stands in the free part of the stage (not under any overlay);
 *       the sheet expands (handle, drag) and folds (Escape, tap on the map);
 *   - an attack in the full screen: start -> predict -> every question answered -> result -> back to the map, with the full view
 *     staying (data-full-view) and the result shown in the sheet;
 *   - changing the mode (embedded -> screen -> page -> embedded) never loses an open panel or a running attack;
 *   - without the Fullscreen API (iPhone Safari) "screen" falls back to "page";
 *   - 3D (software GL) at 390x844 and 1366x768 besides the simple 2D drawing.
 *
 * No browser found: FAIL — unless NO_BROWSER=1 (then SKIP is printed). SHOTS=<dir> also writes PNGs of the key moments.
 */
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOverlay } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';

/* The pure camera of the 2D map (node strips the types): the check measures the real gestures against its own ground mapping. */
const CAM = await import(pathToFileURL(fileURLToPath(new URL('../src/app/cogita/worldmap/wmCamera.ts', import.meta.url))).href);

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-wm-overlay-check: no browser found (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-wm-overlay-check: no Edge/Chrome found. Install one, set BROWSER_EXE, or run with NO_BROWSER=1 to skip.');
  process.exit(1);
}

const SHOTS = process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'wm-overlay-build-'));
const html = await buildOverlay(work);

const fails = [];
let checks = 0;
const ok = (cond, label) => { checks += 1; if (!cond) { fails.push(label); console.log('  FAIL', label); } };

/* The page-side measuring function (one string, evaluated in the page): returns the list of problems at this moment. */
const MEASURE = `(() => {
  const vw = innerWidth, vh = innerHeight, bad = [];
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; };
  const all = (sel) => [...document.querySelectorAll(sel)].filter(vis);
  const stage = document.querySelector('.rg-stage');
  const sr = stage.getBoundingClientRect();
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const name = (e) => (e.dataset.play || e.dataset.rgAction || e.dataset.rgCrumb || e.dataset.rgLensChip !== undefined && 'lens' || e.className.toString().split(' ')[0]) + '';
  /* the renderer fills the stage (the host's full-mode rules must not shrink it) */
  const inner = document.querySelector('.rg-stage .cg-wm-stage');
  if (inner && Math.abs(inner.getBoundingClientRect().height - sr.height) > 2) bad.push('renderer ' + Math.round(inner.getBoundingClientRect().height) + ' px high in a stage of ' + Math.round(sr.height));
  /* controls: inside the viewport and the stage, hit-testable */
  const sels = ['.rg-sheet [data-play=train]', '.rg-sheet [data-play=attack]', '.rg-sheet-grip', '.rg-sheet .rg-close', '[data-play-more]', '.rg-crumb', '[data-rg-lens-chip]',
    '.cg-wm-towerbtns button', '.rg-sheet [data-rg-action]', '.cg-wm-fitbtn', '.rg-legendbtn', '.rg-top .cg-wm-fullbtn'];
  const controls = sels.flatMap((s) => all(s));
  for (const e of controls) {
    const r = R(e);
    if (r.x < -1 || r.y < -1 || r.r > vw + 1 || r.b > vh + 1) bad.push('outside viewport: ' + name(e) + ' ' + [r.x, r.y, r.r, r.b].map(Math.round));
    if (r.x < sr.left - 1 || r.r > sr.right + 1 || r.y < sr.top - 1 || r.b > sr.bottom + 1) bad.push('outside stage: ' + name(e) + ' ' + [r.x, r.y, r.r, r.b].map(Math.round));
    const cx = Math.min(vw - 1, Math.max(0, r.x + r.w / 2)), cy = Math.min(vh - 1, Math.max(0, r.y + r.h / 2));
    const at = document.elementFromPoint(cx, cy);
    if (at === null || !(at === e || e.contains(at) || (at.closest && at.closest('button') === e))) bad.push('not hit-testable: ' + name(e) + ' covered by ' + (at ? at.tagName + '.' + at.className.toString().slice(0, 30) : 'nothing'));
  }
  /* overlays: no two overlap */
  const ov = [];
  const add = (label, e) => { if (e && vis(e)) ov.push({ label, e, ...R(e) }); };
  for (const e of all('.rg-top > *')) add('top:' + name(e), e);
  for (const e of all('.rg-tools > *')) add('tool:' + name(e), e);
  for (const e of all('.rg-sheet:not(.is-run)')) add('sheet', e);
  for (const e of all('.rg-under')) add('under', e);
  for (const e of all('.cg-wm-controls .cg-wm-menubtn')) add('menu', e);
  for (const e of all('.cg-wm-fullbar')) add('fullbar', e);
  for (const e of all('.cg-wm-fitbtn')) add('fit', e);
  for (const e of all('.cg-wm-towerbtns')) add('towerbtns', e);
  for (const e of all('.rg-legend')) add('legend', e);
  for (let i = 0; i < ov.length; i += 1) for (let j = i + 1; j < ov.length; j += 1) {
    const a = ov[i], b = ov[j];
    if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.x, b.x), h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (w > 2 && h > 2) bad.push('overlap: ' + a.label + ' x ' + b.label + ' (' + Math.round(w) + 'x' + Math.round(h) + ')');
  }
  return { bad, vw, vh, overlays: ov.map((o) => [o.label, Math.round(o.x), Math.round(o.y), Math.round(o.r), Math.round(o.b)]) };
})()`;

/* Is a point under an overlay? (the focus rule) */
const UNDER = (x, y) => `(() => {
  const x = ${x}, y = ${y}, hit = [];
  for (const sel of ['.rg-top > *', '.rg-tools > *', '.rg-sheet', '.rg-under', '.cg-wm-controls .cg-wm-menubtn', '.cg-wm-fullbar', '.cg-wm-fitbtn']) for (const e of document.querySelectorAll(sel)) {
    if (e.closest('[hidden]')) continue;
    const r = e.getBoundingClientRect();
    if (r.width > 1 && r.height > 1 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) hit.push(sel);
  }
  return hit;
})()`;

const VIEWPORTS = [[360, 640], [390, 844], [768, 1024], [1366, 768], [1920, 1080]];
const MODES = ['embedded', 'page', 'screen'];

const shot = async (api, name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); };
const place = (api, kind, id) => api.eval(`window.__h.map.current.show(${JSON.stringify(kind)}, ${JSON.stringify(id)})`);
const mode = (api) => api.eval(`document.querySelector('.cg-wm-host').dataset.worldFullMode`);
const ready = (api) => api.until(`!!(window.__h && window.__h.map && window.__h.map.current && document.querySelector('.rg-stage') && document.querySelector('canvas'))`, 15000);
async function enter(api, m) {
  if (m === 'embedded') return;
  await api.eval(`window.__h.enter(${JSON.stringify(m)})`);
  await api.sleep(500);
}

async function measure(api, tag) {
  await api.sleep(450);
  const r = JSON.parse(await api.eval(`JSON.stringify(${MEASURE})`));
  for (const b of r.bad) ok(false, `${tag}: ${b}`);
  ok(true, `${tag}: measured`);
  return r;
}

async function scenario(api, vp, m, query, tag) {
  await api.size(vp[0], vp[1], vp[0] < 800);
  await api.open(query, 800);
  ok(await ready(api), `${tag}: page ready (${JSON.stringify(api.problems.slice(0, 2))})`);
  await enter(api, m);
  ok((await mode(api)) === (m === 'embedded' ? '' : m), `${tag}: host mode is ${m} (got ${await mode(api)})`);
  /* 1. the region sheet at rest (peek) */
  await place(api, 'region', 'h:0');
  ok(await api.until(`!!document.querySelector('.rg-sheet [data-play=attack]')`, 6000), `${tag}: Atakuj exists in the sheet`);
  await measure(api, `${tag} region peek`);
  await shot(api, `${tag}-region-peek`);
  /* 2. expand by the handle, measure, fold by Escape */
  await api.eval(`document.querySelector('[data-rg-grip]').click()`);
  await api.sleep(400);
  ok(await api.eval(`!!document.querySelector('.rg-sheet.is-open') && !document.querySelector('.rg-sheet-body').hidden`), `${tag}: the handle opens the sheet`);
  await measure(api, `${tag} region open`);
  await shot(api, `${tag}-region-open`);
  await api.key('Escape');
  await api.sleep(300);
  ok(await api.eval(`!!document.querySelector('.rg-sheet.is-peek')`), `${tag}: Escape folds the sheet`);
  ok((await mode(api)) === (m === 'embedded' ? '' : m), `${tag}: Escape does not leave the full view`);
  /* 2b. the middle state (phones): tap cycle peek -> half -> (full) -> peek; drag snaps; the focus stays visible at half */
  const narrow = await api.eval(`!!document.querySelector('.rg-sheet.is-narrow')`);
  if (narrow) await halfSheet(api, tag);
  /* 3. a station: its action buttons are clear of everything, the tower itself is not under an overlay */
  const towers = JSON.parse(await api.eval(`JSON.stringify(window.__h.d.towers)`));
  for (const id of [towers[4], towers[Math.floor(towers.length / 2)]]) {
    await place(api, 'place', id);
    await api.sleep(1400);
    ok(await api.eval(`!!document.querySelector('.rg-sheet[data-rg-panel]')`), `${tag}: station ${id} has its sheet`);
    await measure(api, `${tag} station ${id}`);
    await api.until(`window.__h.map.current.spot('place', ${JSON.stringify(id)}) !== null`, 5000);
    const spot = JSON.parse(await api.eval(`JSON.stringify(window.__h.map.current.spot('place', ${JSON.stringify(id)}))`));
    ok(spot !== null, `${tag}: station ${id} has a screen position`);
    if (spot !== null) {
      const under = JSON.parse(await api.eval(`JSON.stringify(${UNDER(spot.x, spot.y)})`));
      ok(under.length === 0, `${tag}: station ${id} at (${Math.round(spot.x)},${Math.round(spot.y)}) is not under ${under.join(',')}`);
    }
    await shot(api, `${tag}-station`);
  }
  /* 4. the tap on the map folds an open sheet (the focus stays) */
  await place(api, 'region', 'h:1');
  await api.sleep(900);
  await api.eval(`document.querySelector('[data-rg-grip]').click()`);
  await api.sleep(300);
  const free = JSON.parse(await api.eval(`JSON.stringify((() => { const s = document.querySelector('.rg-stage').getBoundingClientRect(); const top = Math.max(s.top, ...[...document.querySelectorAll('.rg-top > *, .rg-tools > *')].map((e) => e.getBoundingClientRect().bottom)); const sh = document.querySelector('.rg-sheet').getBoundingClientRect(); const narrow = sh.width > s.width * 0.6; const bottom = narrow ? sh.top : s.bottom; return { x: s.left + 14, y: (top + bottom) / 2 }; })())`));
  await api.click(free.x, free.y);
  await api.sleep(400);
  ok(await api.eval(`!document.querySelector('.rg-sheet.is-open')`), `${tag}: a tap on the map folds the open sheet`);
}

/** Heights of the sheet and the stage now. */
const heights = async (api) => JSON.parse(await api.eval(`JSON.stringify((() => { const s = document.querySelector('.rg-sheet'), g = document.querySelector('.rg-stage').getBoundingClientRect(); return { sheet: s.getBoundingClientRect().height, stage: g.height, state: s.dataset.rgSheet, half: s.classList.contains('is-half') }; })())`));

async function halfSheet(api, tag) {
  const grip = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-rg-grip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; })())`));
  const st = async () => (await heights(api));
  let h = await st();
  ok(h.state === 'peek', `${tag}: starts at peek (${h.state})`);
  /* taps: peek -> half */
  await api.eval(`document.querySelector('[data-rg-grip]').click()`); await api.sleep(350);
  h = await st();
  ok(h.state === 'half' && h.half, `${tag}: the first tap opens the half state (${h.state})`);
  ok(h.sheet <= h.stage * 0.5 + 2, `${tag}: half is at most half the stage (${Math.round(h.sheet)} of ${Math.round(h.stage)})`);
  ok(h.sheet >= 120, `${tag}: half is more than the peek (${Math.round(h.sheet)})`);
  await measure(api, `${tag} region half`);
  await shot(api, `${tag}-region-half`);
  const longer = await api.eval(`(() => { const e = document.querySelector('.rg-sheet-scroll'); return e.scrollHeight > e.clientHeight + 2; })()`);
  await api.eval(`document.querySelector('[data-rg-grip]').click()`); await api.sleep(350);
  h = await st();
  ok(longer ? h.state === 'open' : h.state === 'peek', `${tag}: the second tap goes to full only if the content is longer (longer=${longer}, state=${h.state})`);
  if (longer) { await api.eval(`document.querySelector('[data-rg-grip]').click()`); await api.sleep(350); h = await st(); ok(h.state === 'peek', `${tag}: the third tap folds (${h.state})`); }
  /* mouse drag: up a little -> half; up a lot -> the nearest above; down -> peek */
  let g = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-rg-grip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; })())`));
  h = await st();
  const mid = h.stage * 0.48;
  await api.drag(g.x, g.y, g.y - (mid - h.sheet));
  await api.sleep(450); h = await st();
  ok(h.state === 'half', `${tag}: a mouse drag up by the half height snaps to half (${h.state})`);
  g = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-rg-grip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; })())`));
  await api.drag(g.x, g.y, g.y + 400);
  await api.sleep(450); h = await st();
  ok(h.state === 'peek', `${tag}: a mouse drag down snaps to peek (${h.state})`);
  /* touch drag, once per scenario on phones */
  g = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-rg-grip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; })())`));
  h = await st();
  await api.touchDrag(g.x, g.y, g.y - (mid - h.sheet));
  await api.sleep(450); h = await st();
  ok(h.state === 'half', `${tag}: a touch drag up snaps to half (${h.state})`);
  g = JSON.parse(await api.eval(`JSON.stringify((() => { const r = document.querySelector('[data-rg-grip]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; })())`));
  await api.touchDrag(g.x, g.y, g.y + 400);
  await api.sleep(450); h = await st();
  ok(h.state === 'peek', `${tag}: a touch drag down snaps to peek (${h.state})`);
  /* the focus at half: a station stays visible above the sheet */
  const towers = JSON.parse(await api.eval(`JSON.stringify(window.__h.d.towers)`));
  for (const id of [towers[4], towers[Math.floor(towers.length / 2)]]) {
    await place(api, 'place', id);
    await api.until(`document.querySelector('.rg-sheet')?.dataset.rgPanel === 'station'`, 6000);
    await api.sleep(700);
    await api.eval(`document.querySelector('[data-rg-grip]').click()`);
    await api.sleep(1500);
    h = await st();
    ok(h.state === 'half', `${tag}: station ${id} at half (${h.state})`);
    const spot = JSON.parse(await api.eval(`JSON.stringify(window.__h.map.current.spot('place', ${JSON.stringify(id)}))`));
    const top = await api.eval(`document.querySelector('.rg-sheet').getBoundingClientRect().top`);
    ok(spot !== null && spot.y < top - 4, `${tag}: station ${id} stands above the half sheet (y=${spot && Math.round(spot.y)}, sheet top ${Math.round(top)})`);
    if (spot !== null) { const under = JSON.parse(await api.eval(`JSON.stringify(${UNDER(spot.x, spot.y)})`)); ok(under.length === 0, `${tag}: station ${id} at half not under ${under.join(',')}`); }
    await shot(api, `${tag}-station-half`);
    await api.key('Escape'); await api.sleep(300);
  }
}

/* The 2D map turns, tilts and zooms about the point under the cursor / the fingers: that ground point stays put (<= 1 px). */
async function gestures2d(api, vp, tag) {
  await api.size(vp[0], vp[1], true);
  await api.open('gfx=simple', 800);
  ok(await ready(api), `${tag}: page ready`);
  const camNow = async () => {
    await api.sleep(350);
    const r = JSON.parse(await api.eval(`JSON.stringify((() => { const c = document.querySelector('canvas[data-world-canvas]'); const b = c.getBoundingClientRect(); return { cam: c.dataset.wmCamFull, left: b.left, top: b.top, w: b.width, h: b.height }; })())`));
    const [cx, cy, rot, fore, s] = r.cam.split(',').map(Number);
    return { ...r, cam: { cx, cy, rot, fore, s } };
  };
  const ground = (k, x, y) => CAM.toGrd(CAM.viewOf(k.cam, k.w, k.h), x - k.left, y - k.top);
  const drift = (a, b, x, y) => { const g0 = ground(a, x, y), g1 = ground(b, x, y); return Math.hypot(g0[0] - g1[0], g0[1] - g1[1]) * b.cam.s; };
  const k0 = await camNow();
  const px = k0.left + k0.w * 0.35, py = k0.top + k0.h * 0.4;
  /* wheel in at the cursor */
  await api.mouse('mouseMoved', px, py);
  await api.wheel(px, py, -240);
  let k1 = await camNow();
  ok(k1.cam.s > k0.cam.s * 1.2, `${tag}: the wheel zooms in (${k0.cam.s.toFixed(3)} -> ${k1.cam.s.toFixed(3)})`);
  ok(drift(k0, k1, px, py) <= 1, `${tag}: wheel zoom keeps the point under the cursor (${drift(k0, k1, px, py).toFixed(2)} px)`);
  await api.wheel(px, py, 240);
  const k2 = await camNow();
  ok(drift(k1, k2, px, py) <= 1, `${tag}: wheel zoom out keeps the point under the cursor (${drift(k1, k2, px, py).toFixed(2)} px)`);
  /* Ctrl + drag turns (and tilts) about the point where it began */
  await api.mouse('mouseMoved', px, py);
  await api.mouse('mousePressed', px, py, { modifiers: 2 });
  for (let i = 1; i <= 6; i += 1) await api.mouse('mouseMoved', px + 14 * i, py + 4 * i, { buttons: 1, button: 'left', modifiers: 2 });
  await api.mouse('mouseReleased', px + 84, py + 24, { modifiers: 2 });
  const k3 = await camNow();
  ok(Math.abs(k3.cam.rot - k2.cam.rot) > 10, `${tag}: Ctrl + drag turns the map (${k2.cam.rot.toFixed(1)} -> ${k3.cam.rot.toFixed(1)})`);
  ok(drift(k2, k3, px, py) <= 1, `${tag}: the turn keeps the point where the drag began (${drift(k2, k3, px, py).toFixed(2)} px)`);
  /* two fingers: twist and spread about their midpoint */
  const mx = k3.left + k3.w * 0.5, my = k3.top + k3.h * 0.45;
  const pair = (d, a) => [[mx - Math.cos(a) * d, my - Math.sin(a) * d], [mx + Math.cos(a) * d, my + Math.sin(a) * d]];
  await api.touch('touchStart', pair(50, 0));
  for (let i = 1; i <= 8; i += 1) { await api.touch('touchMove', pair(50 + i * 5, (i * 3 * Math.PI) / 180)); await api.sleep(16); }
  const k4 = await camNow();
  ok(Math.abs(k4.cam.rot - k3.cam.rot) > 8 && k4.cam.s > k3.cam.s * 1.2, `${tag}: two fingers turn and zoom (rot ${k3.cam.rot.toFixed(1)} -> ${k4.cam.rot.toFixed(1)}, s x${(k4.cam.s / k3.cam.s).toFixed(2)})`);
  ok(drift(k3, k4, mx, my) <= 1, `${tag}: the pinch keeps the point between the fingers (${drift(k3, k4, mx, my).toFixed(2)} px)`);
  await api.touch('touchEnd', []);
  /* the limits are wider: far in and far out still hold together */
  for (let i = 0; i < 30; i += 1) await api.wheel(px, py, -400);
  const kin = await camNow();
  for (let i = 0; i < 60; i += 1) await api.wheel(px, py, 400);
  const kout = await camNow();
  ok(kin.cam.s / kout.cam.s > 20, `${tag}: wide zoom range (${kout.cam.s.toFixed(4)} .. ${kin.cam.s.toFixed(3)})`);
  await shot(api, `${tag}-zoomed`);
}

async function attack(api, vp, m, query, tag) {
  await api.size(vp[0], vp[1], vp[0] < 800);
  await api.open(query, 800);
  ok(await ready(api), `${tag}: page ready`);
  await enter(api, m);
  await place(api, 'region', 'h:0');
  await api.until(`!!document.querySelector('[data-play=attack]')`, 6000);
  await api.eval(`document.querySelector('[data-play=attack]').click()`);
  await api.sleep(500);
  if (await api.eval(`!!document.querySelector('[data-play-self-pick]')`)) { await shot(api, `${tag}-self`); await api.eval(`document.querySelector('[data-play-self-pick]').click()`); await api.sleep(400); }
  ok(await api.eval(`!!document.querySelector('[data-play-predict]')`), `${tag}: the attack starts inside the stage (prediction asked)`);
  const inside = await api.eval(`(() => { const s = document.querySelector('.rg-stage'); return !!s && !!s.querySelector('[data-play-run]'); })()`);
  ok(inside, `${tag}: the attack lives inside .rg-stage`);
  await shot(api, `${tag}-predict`);
  await api.eval(`document.querySelector('[data-play-predict="3"]').click()`);
  await api.sleep(500);
  /* the questions: answer all */
  let n = 0, switched = false;
  for (let i = 0; i < 40; i += 1) {
    const state = await api.eval(`(() => { const a = document.querySelector('[data-play-run=ask]'); if (a) return 'ask:' + a.dataset.playQ; return document.querySelector('[data-play-run=result]') ? 'result' : 'none'; })()`);
    if (state === 'result') break;
    if (!String(state).startsWith('ask:')) { await api.sleep(200); continue; }
    const q = Number(String(state).slice(4));
    if (n === 0) {
      const r = JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-play-run=ask] .cg-option'); const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: at === e || e.contains(at), top: r.top, bottom: r.bottom, vh: innerHeight, vw: innerWidth, right: r.right }; })())`));
      ok(r.ok && r.top >= 0 && r.bottom <= r.vh && r.right <= r.vw, `${tag}: the first answer is reachable (${JSON.stringify(r)})`);
      await shot(api, `${tag}-ask`);
    }
    /* switching the mode mid-run keeps the question */
    if (n === 1 && !switched && m !== 'embedded') {
      switched = true;
      await api.eval(`window.__h.enter(${JSON.stringify(m === 'screen' ? 'page' : 'screen')})`);
      await api.sleep(500);
      const q2 = await api.eval(`document.querySelector('[data-play-run=ask]')?.dataset.playQ`);
      ok(String(q2) === String(q), `${tag}: the question ${q} survives a mode change (now ${q2})`);
      await api.eval(`window.__h.enter(${JSON.stringify(m)})`);
      await api.sleep(500);
    }
    await api.eval(`document.querySelector('[data-play-run=ask] .cg-option').click()`);
    await api.sleep(250);
    const moved = await api.eval(`(() => { const a = document.querySelector('[data-play-run=ask]'); if (!a) return 'gone'; const b = [...a.querySelectorAll('button')].find((x) => !x.matches('.cg-option,.cg-face-stats,[data-play=abort]') && x.offsetParent !== null); if (!b) return 'nobutton'; b.click(); return 'next'; })()`);
    n += 1;
    if (moved === 'nobutton') await api.sleep(300);
    ok(await api.eval(`!!document.querySelector('.cg-wm-host')`), `${tag}: the host stays`);
    if (m !== 'embedded') ok((await api.eval(`document.querySelector('[data-full-view]')?.dataset.fullView`)) === 'map', `${tag}: data-full-view stays during question ${q}`);
  }
  ok(await api.until(`!!document.querySelector('[data-play-run=result]')`, 8000), `${tag}: the attack reaches its result after ${n} questions`);
  ok(n >= 3, `${tag}: several questions answered (${n})`);
  await shot(api, `${tag}-result`);
  ok(await api.eval(`!!document.querySelector('.rg-stage [data-play-run=result]')`), `${tag}: the result is shown inside the stage (sheet)`);
  await measure(api, `${tag} result`);
  await api.eval(`document.querySelector('[data-play=done]').click()`);
  await api.sleep(900);
  ok(await api.eval(`!document.querySelector('[data-play-run]') && !!document.querySelector('.rg-sheet [data-play=attack]')`), `${tag}: back on the map with the region's sheet`);
  if (m !== 'embedded') ok((await api.eval(`document.querySelector('[data-full-view]')?.dataset.fullView`)) === 'map', `${tag}: still the full view after the attack`);
  await measure(api, `${tag} after attack`);
  await shot(api, `${tag}-after`);
  /* leaving a run at any time */
  await api.eval(`document.querySelector('[data-play=attack]').click()`);
  await api.sleep(400);
  await api.eval(`document.querySelector('[data-play=abort]')?.click()`);
  await api.sleep(500);
  ok(await api.eval(`!document.querySelector('[data-play-run]')`), `${tag}: the abort button leaves the attack`);
}

async function persistence(api, tag) {
  await api.size(390, 844, true);
  await api.open('gfx=simple', 800);
  ok(await ready(api), `${tag}: page ready`);
  await place(api, 'region', 'h:2');
  await api.until(`!!document.querySelector('[data-rg-region-panel]')`, 5000);
  for (const next of ['screen', 'page', 'embedded', 'screen']) {
    if (next === 'embedded') await api.eval(`window.__h.exit()`); else await api.eval(`window.__h.enter(${JSON.stringify(next)})`);
    await api.sleep(500);
    ok(await api.eval(`document.querySelector('[data-rg-region-panel]')?.dataset.rgRegionPanel`) === 'h:2', `${tag}: the open panel survives -> ${next}`);
  }
  /* the canvas is the same element throughout (no remount) */
  await api.eval(`window.__keep = document.querySelector('.rg-stage')`);
  await api.eval(`window.__h.exit()`); await api.sleep(400);
  ok(await api.eval(`window.__keep === document.querySelector('.rg-stage')`), `${tag}: the stage element is never remounted by a mode change`);
}

async function noFullscreen(api, tag) {
  await api.size(390, 844, true);
  await api.open('gfx=simple&fs=0', 800);
  ok(await ready(api), `${tag}: page ready`);
  await api.eval(`document.querySelector('[data-world-full=screen]').click()`);
  await api.sleep(600);
  ok((await mode(api)) === 'page', `${tag}: without the Fullscreen API "screen" falls back to "page" (got ${await mode(api)})`);
}

const want = (tag) => !process.env.ONLY || new RegExp(process.env.ONLY).test(tag);
let api = null;
try {
  api = await launch({ page: html, width: 390, height: 844 });
  for (const vp of VIEWPORTS) {
    for (const m of MODES) {
      const tag = `${vp[0]}x${vp[1]} ${m} 2D`;
      if (!want(tag)) continue;
      console.log(tag);
      await scenario(api, vp, m, 'gfx=simple', tag);
    }
  }
  for (const vp of [[390, 844], [1366, 768]]) {
    for (const m of ['embedded', 'screen']) {
      const tag = `${vp[0]}x${vp[1]} ${m} 3D`;
      console.log(tag);
      await scenario(api, vp, m, vp[0] < 800 ? 'tier=phone' : 'tier=desktop', tag);
    }
  }
  for (const vp of [[360, 640], [390, 844], [1366, 768]]) {
    const tag = `${vp[0]}x${vp[1]} screen attack`;
    if (!want(tag)) continue;
    console.log(tag);
    await attack(api, vp, 'screen', 'gfx=simple', tag);
  }
  await attack(api, [390, 844], 'page', 'gfx=simple', '390x844 page attack');
  await attack(api, [1366, 768], 'embedded', 'gfx=simple', '1366x768 embedded attack');
  console.log('390x844 screen attack 3D');
  await attack(api, [390, 844], 'screen', 'tier=phone', '390x844 screen attack 3D');
  for (const vp of [[1366, 768], [390, 844]]) { const tag = `${vp[0]}x${vp[1]} 2D gestures`; if (!want(tag)) continue; console.log(tag); await gestures2d(api, vp, tag); }
  await persistence(api, 'mode changes');
  await noFullscreen(api, 'no Fullscreen API');
  const bad = api.problems.filter((p) => !/favicon|Failed to load resource/.test(p));
  ok(bad.length === 0, `page errors: ${JSON.stringify(bad.slice(0, 3))}`);
} catch (e) {
  fails.push('crashed: ' + (e?.stack ?? e));
  console.error(e);
} finally {
  if (api !== null) await api.close();
  try { rmSync(work, { recursive: true, force: true }); } catch { /* temp */ }
}

console.log(`${checks} checks, ${fails.length} failed`);
if (fails.length > 0) { for (const f of fails) console.log(' -', f); process.exit(1); }
console.log('ok app-wm-overlay-check');
process.exit(0);
