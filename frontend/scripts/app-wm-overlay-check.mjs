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
 *       2026-12-24 (MAP-USE-ORDER): every control of the ONE box above the thing (Herausfordern, Kennenlernen, Mehr, the tower's actions, ×),
 *       the ring and fit/light lies inside the viewport, answers a hit test at its centre (`elementFromPoint`), the box's buttons
 *       and the ring are at least 44 x 44 px with 8 px between the buttons; only one box; no two overlays overlap (box, ring, way
 *       card, host menu, tabs, fit/light); a tower's box hangs above it and never covers it; the same tap (touch on phones, the
 *       mouse otherwise) closes it, one tap opens it; Escape and the sea close; "More" is a full page with one way back; the ring
 *       opens the travel book with six sections;
 *   - 2026-12-24 (GUARDIANS-ORDER §4–§6) a challenge in the full screen: one tap starts it (no prediction, no self-rating, no size
 *     page) -> the guardians gather (one line over the map, a tap skips) -> the question with the whole screen, no clock, "?" and the
 *     book hidden -> every guardian gives way -> the end inside the stage -> back to the map, the full view staying; 2026-12-25
 *     (owner) leaving at any time through "‹ Karte" (in place of the circle): straight back to the map, no end page, no warning;
 *   - changing the mode (embedded -> screen -> page -> embedded) never loses an open panel or a running challenge;
 *   - without the Fullscreen API (iPhone Safari) "screen" falls back to "page";
 *   - 3D (software GL) at 390x844 and 1366x768 besides the simple 2D drawing.
 *   - 2026-12-25 a repetition round (ARENA.md §4) at 390x844 and 1280x800: no entry while nothing is due; with due cards (?conq=1)
 *     a row under the tiles of a region's and a tower's box, the arena screen with its own line, tries = the due questions, all right
 *     → the end "everything due is repeated" inside the stage, back on the map.
 *
 * No browser found: FAIL — unless NO_BROWSER=1 (then SKIP is printed). SHOTS=<dir> also writes PNGs of the key moments.
 */
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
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

/* The page-side measuring function (one string, evaluated in the page): returns the list of problems at this moment.
   2026-12-24 (MAP-USE-ORDER §3/§4): one box above the thing (.rg-box), the ring top left, the More page, the travel book. */
const MEASURE = `(() => {
  const vw = innerWidth, vh = innerHeight, bad = [];
  /* 2026-12-24 (MOTION-ORDER M2): the fading copy of a closed box (inert, 140 ms) is not a box. */
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('[hidden]') && !e.closest('[inert]') && getComputedStyle(e).visibility !== 'hidden'; };
  const all = (sel) => [...document.querySelectorAll(sel)].filter(vis);
  const stage = document.querySelector('.rg-stage');
  const sr = stage.getBoundingClientRect();
  const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const name = (e) => (e.dataset.play || e.dataset.rgAction || (e.dataset.rgRing !== undefined && 'ring') || e.className.toString().split(' ')[0]) + '';
  /* the renderer fills the stage (the host's full-mode rules must not shrink it) */
  const inner = document.querySelector('.rg-stage .cg-wm-stage');
  if (inner && Math.abs(inner.getBoundingClientRect().height - sr.height) > 2) bad.push('renderer ' + Math.round(inner.getBoundingClientRect().height) + ' px high in a stage of ' + Math.round(sr.height));
  /* controls: inside the viewport and the stage, hit-testable; the box's buttons, its close and the ring at least 44 x 44 (§4) */
  const big = ['.rg-box [data-rg-action]', '.rg-box .rg-box-close', '.rg-ring', '.rg-help'];
  const sels = [...big, '.rg-more [data-rg-more-back]', '.cg-wm-fitbtn'];
  const controls = sels.flatMap((s) => all(s).map((e) => [s, e]));
  for (const [s, e] of controls) {
    const r = R(e);
    if (r.x < -1 || r.y < -1 || r.r > vw + 1 || r.b > vh + 1) bad.push('outside viewport: ' + name(e) + ' ' + [r.x, r.y, r.r, r.b].map(Math.round));
    if (r.x < sr.left - 1 || r.r > sr.right + 1 || r.y < sr.top - 1 || r.b > sr.bottom + 1) bad.push('outside stage: ' + name(e) + ' ' + [r.x, r.y, r.r, r.b].map(Math.round));
    if (big.includes(s) && (r.w < 43.5 || r.h < 43.5)) bad.push('smaller than 44 px: ' + name(e) + ' ' + Math.round(r.w) + 'x' + Math.round(r.h));
    const cx = Math.min(vw - 1, Math.max(0, r.x + r.w / 2)), cy = Math.min(vh - 1, Math.max(0, r.y + r.h / 2));
    const at = document.elementFromPoint(cx, cy);
    if (at === null || !(at === e || e.contains(at) || (at.closest && at.closest('button') === e))) bad.push('not hit-testable: ' + name(e) + ' covered by ' + (at ? at.tagName + '.' + at.className.toString().slice(0, 30) : 'nothing'));
  }
  /* the box's buttons stand at least 8 px apart */
  const bs = all('.rg-box .wk-above-actions [data-rg-action]').map(R);
  for (let i = 0; i + 1 < bs.length; i += 1) { const a = bs[i], b = bs[i + 1]; const gap = Math.abs(b.y - a.y) < 2 ? b.x - a.r : b.y - a.b; if (gap < 7.5) bad.push('buttons closer than 8 px: ' + Math.round(gap)); }
  /* only one box at a time */
  if (all('.rg-box').length > 1) bad.push('more than one box: ' + all('.rg-box').length);
  /* overlays: no two overlap */
  const ov = [];
  const add = (label, e) => { if (e && vis(e)) ov.push({ label, e, ...R(e) }); };
  for (const e of all('.rg-box')) add('box', e);
  for (const e of all('.rg-ring')) add('ring', e);
  for (const e of all('.rg-help')) add('help', e);
  for (const e of all('.rg-helppop')) add('helppop', e);
  for (const e of all('.rg-under')) add('under', e);
  for (const e of all('.cg-wm-controls .cg-wm-menubtn')) add('menu', e);
  for (const e of all('.cg-wm-fullbar')) add('fullbar', e);
  for (const e of all('.cg-wm-fitbtn')) add('fit', e);
  for (let i = 0; i < ov.length; i += 1) for (let j = i + 1; j < ov.length; j += 1) {
    const a = ov[i], b = ov[j];
    if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.x, b.x), h = Math.min(a.b, b.b) - Math.max(a.y, b.y);
    if (w > 2 && h > 2) bad.push('overlap: ' + a.label + ' x ' + b.label + ' (' + Math.round(w) + 'x' + Math.round(h) + ')');
  }
  return { bad, vw, vh, overlays: ov.map((o) => [o.label, Math.round(o.x), Math.round(o.y), Math.round(o.r), Math.round(o.b)]) };
})()`;

/* Is a point under an overlay? (the box must never cover its own thing) */
const UNDER = (x, y) => `(() => {
  const x = ${x}, y = ${y}, hit = [];
  for (const sel of ['.rg-box', '.rg-ring', '.rg-help', '.rg-under', '.cg-wm-controls .cg-wm-menubtn', '.cg-wm-fullbar', '.cg-wm-fitbtn']) for (const e of document.querySelectorAll(sel)) {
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
const boxKey = (api) => api.eval(`document.querySelector('.rg-box')?.dataset.rgBoxKey ?? null`);
const rect = async (api, sel) => JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; })())`));
/** One tap where a finger or the mouse would: touch on phones, a mouse click otherwise. */
const tap = async (api, x, y, touch) => { if (touch) { await api.touch('touchStart', [[x, y]]); await api.sleep(40); await api.touch('touchEnd', []); } else await api.click(x, y); };
async function enter(api, m) {
  if (m === 'embedded') return;
  await api.eval(`window.__h.enter(${JSON.stringify(m)})`);
  await api.sleep(500);
}

async function measure(api, tag) {
  await api.sleep(450);
  /* 2026-12-24 (MOTION-ORDER M2/M3): the final state is measured — a box, "?" or the book still growing (a slow software-GL frame) first ends. */
  await api.until(`![...document.querySelectorAll('.rg-box, .rg-helppop, .rg-book')].some((e) => e.getAnimations({ subtree: true }).some((a) => a.playState === 'running'))`, 4000);
  /* 2026-12-25 — and the camera has come to rest: a box that would stand above the stage glides clear once the flight ends (MapView
     "the camera may glide once"); with software GL that can take a few seconds. The box must stand still for 600 ms (at most 6 s). */
  { const where = `(() => { const b = document.querySelector('.rg-box:not([inert])'); if (!b) return ''; const q = b.getBoundingClientRect(); return Math.round(q.left) + ',' + Math.round(q.top) + (window.__m3 && window.__m3.busy() ? '*' : ''); })()`;
    let was = await api.eval(where), still = 0;
    for (let t = 0; t < 40 && still < 4; t += 1) { await api.sleep(150); const now = await api.eval(where); still = now === was && !String(now).endsWith('*') ? still + 1 : 0; was = now; } }
  const r = JSON.parse(await api.eval(`JSON.stringify(${MEASURE})`));
  for (const b of r.bad) ok(false, `${tag}: ${b}`);
  ok(true, `${tag}: measured`);
  return r;
}

async function scenario(api, vp, m, query, tag) {
  const touch = vp[0] < 800;
  await api.size(vp[0], vp[1], touch);
  await api.open(query, 800);
  ok(await ready(api), `${tag}: page ready (${JSON.stringify(api.problems.slice(0, 2))})`);
  await enter(api, m);
  ok((await mode(api)) === (m === 'embedded' ? '' : m), `${tag}: host mode is ${m} (got ${await mode(api)})`);
  /* GUARDIANS-ORDER §9: two buttons on the map — the circle (top left) and "?" (top right, closed at first); no fit / light / bars. */
  ok(await api.eval(`!document.querySelector('.rg-top') && document.querySelectorAll('.rg-ring').length === 1 && document.querySelectorAll('.rg-help').length === 1 && !document.querySelector('.rg-helppop') && !document.querySelector('.cg-wm-fitbtn')`), `${tag}: two buttons (circle and ?), ? closed, no fit or light button on the map`);
  /* The host's own bar (a class choice, a contest pick: here the stand-in menu) may float top left over the map: the circle then stands
     right beside it on wide screens (mapInset.placeOf) and below it on narrow ones — still the first thing at the top left. */
  { const r = await rect(api, '.rg-ring'), h = await rect(api, '.rg-help'), st = await rect(api, '.rg-stage'), c = await rect(api, '.cg-wm-controls .cg-wm-menubtn');
    const host = c !== null && c.x - st.x < 40 && c.y - st.y < 40 && c.b > st.y;
    const left = r !== null && st !== null && (r.x - st.x < 40 || (host && r.x >= c.r - 1 && r.x - c.r < 40));
    ok(r !== null && h !== null && st !== null && left && st.r - h.r < 40 && (Math.abs(r.y - h.y) < 2 || (host && r.y >= c.b - 1)), `${tag}: the circle at the top left (beside the host's bar if there is one), ? at the top right (${JSON.stringify({ ring: r && [r.x, r.y], help: h && [h.r, h.y], stage: st && [st.x, st.y, st.r], host: host ? [c.x, c.r, c.b] : null })})`); }
  await api.eval(`document.querySelector('.rg-help').click()`); await api.sleep(250);
  ok(await api.eval(`!!document.querySelector('.rg-helppop [data-rg-help-tour]')`), `${tag}: ? opens on a tap with "Start the introduction"`);
  await measure(api, `${tag} help`);
  await shot(api, `${tag}-help`);
  { const st = await rect(api, '.rg-stage'), hp = await rect(api, '.rg-helppop'); const y = hp !== null && hp.b < st.b - 30 ? (hp.b + st.b) / 2 : st.b - 12; await tap(api, st.x + 12, y, touch); await api.sleep(300); }
  ok(await api.eval(`!document.querySelector('.rg-helppop')`), `${tag}: a tap elsewhere closes ?`);
  /* 1. the region box: above its hub, Herausfordern + Kennenlernen + Mehr (GUARDIANS-ORDER §4) */
  await place(api, 'region', 'h:0');
  ok(await api.until(`!!document.querySelector('.rg-box.is-region [data-rg-action=challenge]') && !!document.querySelector('.rg-box.is-region [data-rg-action=getToKnow]') && !document.querySelector('.rg-box.is-region [data-rg-box-honest], .rg-box.is-region [data-rg-box-pale]')`, 6000), `${tag}: the region box has Herausfordern and Kennenlernen, and no text lines (owner 2026-12-25)`);
  await api.sleep(900);
  await measure(api, `${tag} region box`);
  await shot(api, `${tag}-region-box`);
  /* 2. Escape closes it, the full view stays */
  await api.key('Escape');
  await api.sleep(300);
  ok(await api.until(`!document.querySelector('.rg-box:not([inert])')`, 1500), `${tag}: Escape closes the box`);
  ok((await mode(api)) === (m === 'embedded' ? '' : m), `${tag}: Escape does not leave the full view`);
  /* 3. a tower: the box hangs above it (never over it), one tap on the tower again closes, one tap opens */
  const towers = JSON.parse(await api.eval(`JSON.stringify(window.__h.d.towers)`));
  for (const id of [towers[4], towers[Math.floor(towers.length / 2)]]) {
    await place(api, 'place', id);
    await api.sleep(1600);
    ok(await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxTower === ${JSON.stringify(id)}`, 5000), `${tag}: tower ${id} has its box`);
    await measure(api, `${tag} tower ${id}`);
    await api.until(`window.__h.map.current.spot('place', ${JSON.stringify(id)}) !== null`, 5000);
    const spot = JSON.parse(await api.eval(`JSON.stringify(window.__h.map.current.spot('place', ${JSON.stringify(id)}))`));
    const bx = await rect(api, '.rg-box');
    ok(spot !== null && bx !== null && bx.b <= spot.y + 2, `${tag}: tower ${id}'s box hangs above it (box bottom ${bx && Math.round(bx.b)}, tower ${spot && Math.round(spot.y)})`);
    if (spot !== null) {
      const under = JSON.parse(await api.eval(`JSON.stringify(${UNDER(spot.x, spot.y)})`));
      ok(under.length === 0, `${tag}: tower ${id} at (${Math.round(spot.x)},${Math.round(spot.y)}) is not under ${under.join(',')}`);
      await shot(api, `${tag}-tower`);
      await tap(api, spot.x, spot.y, touch);
      await api.sleep(500);
      ok((await boxKey(api)) !== `place:${id}`, `${tag}: the same tap on tower ${id} closes its box`);
      const s2 = JSON.parse(await api.eval(`JSON.stringify(window.__h.map.current.spot('place', ${JSON.stringify(id)}))`));
      if (s2 !== null) {
        await tap(api, s2.x, s2.y, touch);
        await api.sleep(500);
        ok((await boxKey(api)) === `place:${id}`, `${tag}: one tap on tower ${id} opens its box again (got ${await boxKey(api)})`);
      }
    }
  }
  /* 4. More: a full page with one way back; back returns to the box */
  if (await api.eval(`!!document.querySelector('.rg-box [data-rg-action=more]')`)) {
    await api.eval(`document.querySelector('.rg-box [data-rg-action=more]').click()`);
    /* 2026-12-25 — the page grows out of the box (300 ms; a busy 3D frame can start it late): measure it once it stands */
    await api.sleep(400);
    await api.until(`(() => { const p = document.querySelector('.rg-more'); return p !== null && p.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'); })()`, 3000);
    const pg = await rect(api, '.rg-more'), st = await rect(api, '.rg-stage');
    ok(pg !== null && st !== null && Math.abs(pg.w - st.w) <= 2 && Math.abs(pg.h - st.h) <= 2, `${tag}: "More" is a page over the whole stage`);
    await measure(api, `${tag} more`);
    await shot(api, `${tag}-more`);
    await api.eval(`document.querySelector('[data-rg-more-back]').click()`);
    /* the page shrinks back into the box first (240 ms) */
    ok(await api.until(`!document.querySelector('.rg-more') && !!document.querySelector('.rg-box')`, 3000), `${tag}: back leaves the page, the box stays`);
  }
  /* 5. the ring opens the travel book with its six sections (2026-12-27: the 2D/3D switch came first); Escape closes it */
  await api.eval(`document.querySelector('.rg-ring').click()`);
  await api.sleep(400);
  const secs = JSON.parse(await api.eval(`JSON.stringify([...document.querySelectorAll('[data-rg-book] [data-rg-book-sec]')].map((e) => e.dataset.rgBookSec))`));
  ok(secs.length === 6, `${tag}: the travel book has six sections (${secs.join(',')})`);
  await shot(api, `${tag}-book`);
  await api.key('Escape');
  await api.sleep(300);
  ok(await api.eval(`!document.querySelector('[data-rg-book]')`), `${tag}: Escape closes the travel book`);
  /* 6. a tap on the sea closes an open box (the focus stays) */
  await place(api, 'region', 'h:1');
  await api.sleep(900);
  ok(await api.eval(`!!document.querySelector('.rg-box')`), `${tag}: region h:1 has its box`);
  const sea = JSON.parse(await api.eval(`JSON.stringify((() => { const s = document.querySelector('.rg-stage').getBoundingClientRect(); return { x: s.right - 6, y: s.bottom - 6 }; })())`));
  await tap(api, sea.x, sea.y, touch);
  await api.sleep(500);
  ok(await api.eval(`!document.querySelector('.rg-box.is-region')`), `${tag}: a tap on the sea closes the region box`);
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
  /* gestures start on the bare map, never on a pill or a button above it (2026-12-25: the invitation stands at the house now,
     in the middle of the map at first): the first of a few spots where every finger lands on the canvas */
  const bare = async (pts) => api.eval(`${JSON.stringify(pts)}.every(([x, y]) => document.elementFromPoint(x, y)?.matches('canvas[data-world-canvas]') === true)`);
  const spot = async (k, fr, fingers) => { for (const [fx, fy] of fr) { const x = k.left + k.w * fx, y = k.top + k.h * fy; if (await bare(fingers(x, y))) return [x, y]; } return [k.left + k.w * fr[0][0], k.top + k.h * fr[0][1]]; };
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
  const [dx, dy] = await spot(k2, [[0.35, 0.4], [0.35, 0.62], [0.3, 0.25], [0.6, 0.7]], (x, y) => [[x, y], [x + 84, y + 24]]);
  await api.mouse('mouseMoved', dx, dy);
  await api.mouse('mousePressed', dx, dy, { modifiers: 2 });
  for (let i = 1; i <= 6; i += 1) await api.mouse('mouseMoved', dx + 14 * i, dy + 4 * i, { buttons: 1, button: 'left', modifiers: 2 });
  await api.mouse('mouseReleased', dx + 84, dy + 24, { modifiers: 2 });
  const k3 = await camNow();
  ok(Math.abs(k3.cam.rot - k2.cam.rot) > 10, `${tag}: Ctrl + drag turns the map (${k2.cam.rot.toFixed(1)} -> ${k3.cam.rot.toFixed(1)})`);
  ok(drift(k2, k3, dx, dy) <= 1, `${tag}: the turn keeps the point where the drag began (${drift(k2, k3, dx, dy).toFixed(2)} px)`);
  /* two fingers: twist and spread about their midpoint */
  const [mx, my] = await spot(k3, [[0.5, 0.45], [0.5, 0.62], [0.5, 0.28], [0.5, 0.72]], (x, y) => [[x - 50, y], [x + 50, y], [x - 82, y - 37], [x + 82, y + 37]]);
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

/* 2026-12-24 (GUARDIANS-ORDER §4–§6; 2026-12-25 the arena screen, "Dalej" after every answer) — a challenge of the guardians in the stage: the gathering, the question with the whole screen, no clock, "?" and the book hidden, every guardian gives way, a retreat through the circle. */
async function attack(api, vp, m, query, tag) {
  await api.size(vp[0], vp[1], vp[0] < 800);
  await api.open(query, 800);
  ok(await ready(api), `${tag}: page ready`);
  await enter(api, m);
  await place(api, 'region', 'h:0');
  await api.until(`!!document.querySelector('.rg-box [data-rg-action=challenge]')`, 6000);
  ok(await api.eval(`!document.querySelector('[data-play-predict], [data-play-self-pick], [data-play-battle-size]')`), `${tag}: no prediction, no self-rating, no size page`);
  await api.eval(`document.querySelector('.rg-box [data-rg-action=challenge]').click()`);
  /* 2026-12-25 (owner, ARENA.md): the map fades out, the arena fades in — the whole screen; the guardians step into it (one line); a tap skips it */
  ok(await api.until(`!!document.querySelector('.rg-stage .rg-duel [data-ch-moment=gather]')`, 3000), `${tag}: the arena screen opens; its guardians step in (one line)`);
  ok(await api.until(`!!document.querySelector('.rg-duel .rg-duel-arena .cg-arena')`, 6000), `${tag}: the arena stands behind it`);
  await shot(api, `${tag}-gather`);
  await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`);
  ok(await api.until(`!!document.querySelector('.rg-stage .rg-run [data-ch-screen]:not(.is-away)')`, 6000), `${tag}: the question lives inside .rg-stage`);
  ok(await api.eval(`!document.querySelector('[role=timer], progress, .cg-play-clock')`), `${tag}: no countdown`);
  ok(await api.eval(`(() => { const a = document.querySelector('.rg-duel .rg-duel-arena .cg-arena'); const r = a && a.getBoundingClientRect(); return !!r && r.width > 100 && r.height > 100 && !!document.querySelector('.rg-duel-foot [data-rg-tries]'); })()`), `${tag}: the arena stays the background of the question; the tries at its foot`);
  /* during a question "?" and the travel book are not visible (adapt the selectors to the two buttons) */
  ok(await api.eval(`![...document.querySelectorAll('[data-rg-ring], [data-rg-help]')].some((e) => { const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && (at === e || e.contains(at)); })`), `${tag}: "?" and the travel book are hidden during a question`);
  /* A top region: its sub-regions one by one (each a stage of at most ~12 guardians) — dozens of questions and their moments. */
  let n = 0, switched = false;
  for (let i = 0; i < 700; i += 1) {
    if (await api.eval(`!!document.querySelector('[data-ch-end]')`)) break;
    if (await api.eval(`!!document.querySelector('[data-ch-moment]')`)) { await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`); await api.sleep(150); continue; }
    /* 2026-12-25: every answer waits on the card for "Dalej" (right ones too) */
    if (await api.eval(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]')`)) { await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]').click()`); await api.sleep(150); continue; }
    const card = await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')?.dataset.card ?? null`);
    if (card === null) { await api.sleep(150); continue; }
    if (n === 0) {
      const r = JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-ch-screen]:not(.is-away) .cg-option'); const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: at === e || e.contains(at), top: r.top, bottom: r.bottom, vh: innerHeight, vw: innerWidth, right: r.right }; })())`));
      ok(r.ok && r.top >= 0 && r.bottom <= r.vh && r.right <= r.vw, `${tag}: the first answer is reachable (${JSON.stringify(r)})`);
      await shot(api, `${tag}-ask`);
    }
    if (n === 1 && !switched && m !== 'embedded') {
      switched = true;
      await api.eval(`window.__h.enter(${JSON.stringify(m === 'screen' ? 'page' : 'screen')})`);
      await api.sleep(500);
      const c2 = await api.eval(`document.querySelector('[data-ch-screen] [data-card]')?.dataset.card`);
      ok(c2 === card, `${tag}: the question survives a mode change (${card} → ${c2})`);
      await api.eval(`window.__h.enter(${JSON.stringify(m)})`);
      await api.sleep(500);
    }
    await api.eval(`[...document.querySelectorAll('[data-ch-screen]:not(.is-away) .cg-option')].find((b) => b.textContent.trim() === 'Ten dobry')?.click()`);
    n += 1;
    await api.sleep(250);
    ok(await api.eval(`!!document.querySelector('.cg-wm-host')`), `${tag}: the host stays`);
    if (m !== 'embedded') ok((await api.eval(`document.querySelector('[data-full-view]')?.dataset.fullView`)) === 'map', `${tag}: data-full-view stays during question ${n}`);
  }
  ok(await api.until(`!!document.querySelector('[data-ch-end=done]')`, 8000), `${tag}: every guardian gave way after ${n} questions`);
  ok(n >= 3, `${tag}: several questions answered (${n})`);
  await shot(api, `${tag}-result`);
  ok(await api.eval(`!!document.querySelector('.rg-stage [data-ch-end]')`), `${tag}: the end is shown inside the stage`);
  await measure(api, `${tag} result`);
  await api.eval(`document.querySelector('[data-ch=map]').click()`);
  await api.sleep(900);
  ok(await api.eval(`!document.querySelector('[data-ch-end], [data-ch-screen]') && document.querySelectorAll('.rg-box:not([inert])').length <= 1`), `${tag}: back on the map (at most the next step's box open)`);
  if (m !== 'embedded') ok((await api.eval(`document.querySelector('[data-full-view]')?.dataset.fullView`)) === 'map', `${tag}: still the full view after the challenge`);
  await measure(api, `${tag} after challenge`);
  await shot(api, `${tag}-after`);
  /* 2026-12-25 (owner: "instead of that there should be a back button to the map") — leaving at any time: "‹ Karte" → straight back
     to the map (no end page). Before: the circle → the map with all guardians → Zurückziehen → the end page → the map. */
  await place(api, 'region', 'h:1');
  if (await api.until(`!!document.querySelector('.rg-box [data-rg-action=challenge]')`, 6000)) {
    await api.eval(`document.querySelector('.rg-box [data-rg-action=challenge]').click()`);
    await api.until(`!!document.querySelector('[data-ch-moment]')`, 3000);
    await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`);
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away)')`, 5000);
    ok(await api.eval(`!document.querySelector('[data-ch-circle], .cg-ch-circle') && !!document.querySelector('[data-ch-screen]:not(.is-away) [data-ch-back]')`), `${tag}: the back button "‹ Karte" in place of the circle`);
    await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-ch-back]').click()`);
    ok(await api.until(`!document.querySelector('[data-ch-end], [data-ch-screen]')`, 3000), `${tag}: one tap and back on the map (no end page, no warning)`);
  }
}

/* 2026-12-25 (owner: "a repetition should be a contest with the guardians … only the guardians come who have something to repeat";
   documentation/world-map/ARENA.md §4) — a repetition round: the entry is a quiet row under the box's tiles, only while something is
   due there (?conq=1: every begun tower counts as conquered, its unknown cards are due); the same arena screen, its own words, tries =
   the due questions; all right → "everything due is repeated" inside the stage; back on the map. */
const PL = JSON.parse(readFileSync(new URL('../src/locales/pl/cogitaChallenge.json', import.meta.url), 'utf8'));
async function repetition(api, vp, tag) {
  const touch = vp[0] < 800;
  await api.size(vp[0], vp[1], touch);
  await api.open('gfx=simple', 800);
  ok(await ready(api), `${tag}: page ready`);
  /* a tower nobody has begun (level 0 in the model; the harness seeds the first 35 % of the world's order): nothing due there, no entry */
  const last = await api.eval(`[...window.__h.model.state.towers].find(([, tw]) => tw.level === 0)?.[0] ?? null`);
  await place(api, 'place', last);
  await api.until(`document.querySelector('.rg-box')?.dataset.rgBoxKey === ${JSON.stringify('place:' + last)}`, 6000);
  ok(await api.eval(`!!document.querySelector('.rg-box') && !document.querySelector('[data-rg-repeat]')`), `${tag}: nothing due — no repetition entry (${last})`);
  await api.open('gfx=simple&conq=1', 800);
  ok(await ready(api), `${tag}: page ready (due cards)`);
  await place(api, 'region', 'h:0');
  ok(await api.until(`!!document.querySelector('.rg-box [data-rg-repeat=region]')`, 6000), `${tag}: a region's box offers the repetition`);
  await measure(api, `${tag} region box with the repetition row`);
  const row = JSON.parse(await api.eval(`JSON.stringify((() => { const b = document.querySelector('.rg-box [data-rg-repeat=region]'), tiles = document.querySelector('.rg-box .wk-above-actions'); return { n: Number(b.dataset.rgRepeatCount), text: b.textContent, after: !!tiles && !!(tiles.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) }; })())`));
  ok(row.n > 0 && row.text.includes(String(row.n)) && row.after, `${tag}: the row names how many questions and stands under the tiles (${JSON.stringify(row)})`);
  await shot(api, `${tag}-region-box`);
  await api.eval(`document.querySelector('.rg-box [data-rg-repeat=region]').click()`);
  ok(await api.until(`document.querySelector('.rg-stage .rg-duel [data-ch-moment=gather]')?.textContent.includes(${JSON.stringify(PL.repeat.gather)}) === true`, 3000), `${tag}: the arena screen opens with the repetition's own line`);
  ok(await api.until(`!!document.querySelector('.rg-duel .rg-duel-arena .cg-arena')`, 6000), `${tag}: the same arena stands behind it`);
  const tries = await api.eval(`document.querySelector('.rg-duel-foot [data-rg-tries]')?.getAttribute('aria-label') ?? ''`);
  ok(tries.includes(` ${row.n} `) || tries.endsWith(` ${row.n}`), `${tag}: the tries are the due questions (${tries})`);
  let n = 0;
  for (let i = 0; i < 400; i += 1) {
    if (await api.eval(`!!document.querySelector('[data-ch-end]')`)) break;
    if (await api.eval(`!!document.querySelector('[data-ch-moment]')`)) { await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`); await api.sleep(120); continue; }
    if (await api.eval(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]')`)) { await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]').click()`); await api.sleep(120); continue; }
    if (await api.eval(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`)) {
      await api.eval(`[...document.querySelectorAll('[data-ch-screen]:not(.is-away) .cg-option')].find((b) => b.textContent.trim() === 'Ten dobry')?.click()`);
      n += 1;
    }
    await api.sleep(150);
  }
  ok(await api.until(`!!document.querySelector('.rg-stage [data-ch-end=done][data-ch-repeat]')`, 8000) && n >= 1 && n <= row.n, `${tag}: all right — no question twice (${n} answers for ${row.n} due; one may cover another), the end inside the stage`);
  ok(await api.eval(`document.querySelector('[data-ch-end]')?.textContent.includes(${JSON.stringify(PL.repeat.doneTitle)}) === true`), `${tag}: the end says everything due is repeated`);
  await shot(api, `${tag}-end`);
  await api.eval(`document.querySelector('[data-ch=map]').click()`);
  await api.sleep(900);
  ok(await api.eval(`!document.querySelector('[data-ch-end], [data-ch-screen], .rg-duel')`), `${tag}: back on the map`);
  /* a tower's box: the same row for that tower. 2026-12-26: at a won tower the measure says what is due (as its circle), and ?conq=1 sets only the
     map's own state (all was answered an hour ago) — so a learner whose answers really faded (?mix=1). */
  await api.open('gfx=simple&mix=1', 800);
  ok(await ready(api), `${tag}: page ready (faded answers)`);
  const towers = JSON.parse(await api.eval(`JSON.stringify(window.__h.d.towers.slice(0, 12))`));
  let found = null;
  for (const id of towers) {
    await place(api, 'place', id);
    await api.sleep(500);
    if (await api.eval(`!!document.querySelector('.rg-box [data-rg-repeat=tower]')`)) { found = id; break; }
  }
  ok(found !== null, `${tag}: a tower's box offers the repetition of that tower (${found})`);
  if (found !== null) await measure(api, `${tag} tower box with the repetition row`);
}

/* 2026-12-26 08:55 (the owner's seven pictures) — a won tower's box: its star in words, "Repeat (n)" wherever its circle has something due,
   "Conquer fully" while the star is empty, never a next step or a road; the same on its page. The box and the invitation ("Here", one
   word) stand above the rings of their thing. A scrolling panel says on which side there is more, and only there it fades. */
const RL = JSON.parse(readFileSync(new URL('../src/locales/pl/cogitaRegions.json', import.meta.url), 'utf8'));
async function wonBox(api, vp, gfx, tag) {
  await api.size(vp[0], vp[1], vp[0] < 800);
  await api.open(`gfx=${gfx}&mix=1&warn=1&seed=0.4&own=1&star=1&bar=0`, 900);
  ok(await ready(api), `${tag}: page ready`);
  await api.eval(`window.__h.enter('page')`);
  await api.sleep(900);
  /* the invitation: one word, its reason as its name, at least 44 px to tap, clear of the house's rings */
  const chip = JSON.parse(await api.eval(`JSON.stringify((() => { const e = document.querySelector('[data-rg-next-invite]'); if (!e) return null; const r = e.getBoundingClientRect(), h = window.__h.map.current.spot('home', ''), s = document.querySelector('.rg-stage').getBoundingClientRect(), hit = parseFloat(getComputedStyle(e, '::after').height); return { text: e.textContent, name: e.getAttribute('aria-label') ?? '', w: r.width, hit, gap: h ? s.top + h.y - r.bottom : null }; })())`));
  ok(chip !== null && chip.text === RL.invite.here && chip.name.length > 3 && chip.w >= 44 && chip.hit >= 44, `${tag}: the invitation says one word, its reason is its name (${JSON.stringify(chip)})`);
  const won = JSON.parse(await api.eval(`JSON.stringify([...window.__h.model.state.towers].filter(([, t]) => t.conquered && t.groups > 0).map(([id, t]) => [id, t.circle, !t.warns ? null : t.fallsAt !== null && t.fallsAt - window.__h.model.state.now < 864e5 ? 'day' : 'later']))`));
  const due = won.filter(([, c, warns]) => c.due > 0 && warns === null).slice(0, 2), firm = won.filter(([, c]) => c.due === 0 && c.unknown === 0).slice(0, 2);
  ok(due.length === 2 && firm.length === 2, `${tag}: the learner has won towers with and without something due`);
  /* a won tower that warns says so in words, with the repetition beside it; every other one does not */
  const fading = ['day', 'later'].flatMap((x) => won.filter(([, , warns]) => warns === x).slice(0, 1));
  ok(fading.length === 2, `${tag}: two won towers warn, one falls within a day`);
  const stars = new Set();
  for (const [id, c, warns] of [...due, ...firm, ...fading]) {
    await place(api, 'place', id);
    await api.until(`document.querySelector('.rg-box:not([inert])')?.dataset.rgBoxKey === ${JSON.stringify('place:' + id)}`, 6000);
    await api.sleep(1100);
    const box = JSON.parse(await api.eval(`JSON.stringify((() => { const b = document.querySelector('.rg-box:not([inert])'); return { repeat: Number(b.querySelector('[data-rg-repeat=tower]')?.dataset.rgRepeatCount ?? 0), star: b.querySelector('[data-rg-star]')?.dataset.rgStar ?? null, says: b.querySelector('[data-rg-star]')?.textContent ?? '', warns: b.querySelector('[data-rg-warns]')?.dataset.rgWarns ?? null, fades: b.querySelector('[data-rg-warns]')?.textContent ?? '', full: !!b.querySelector('[data-rg-action=full]'), road: !!b.querySelector('[data-rg-action^="r:"]'), buttons: b.querySelectorAll('.wk-above-actions button').length }; })())`));
    stars.add(box.star);
    ok(c.due > 0 ? box.repeat >= 1 : box.repeat === 0, `${tag}: ${id} "Repeat (n)" exactly where something is due (${JSON.stringify(c)}, ${JSON.stringify(box)})`);
    ok(box.says.includes(RL.know.star[box.star]) && box.full === (box.star === 'open') && !box.road, `${tag}: ${id} the star in words, "Conquer fully" while it is empty, no road (${JSON.stringify(box)})`);
    ok(box.warns === warns && (warns === null || (box.fades === RL.know.warns[warns] && box.repeat >= 1)), `${tag}: ${id} says in words that it warns, exactly when it does (${warns}; ${JSON.stringify(box)})`);
    await measure(api, `${tag} a won tower's box`);
    if (id === due[0][0]) {
      await shot(api, `${tag}-won`);
      await api.eval(`document.querySelector('.rg-box:not([inert]) [data-rg-action=more]')?.click()`);
      ok(await api.until(`!!document.querySelector('.rg-page [data-rg-station-won] [data-rg-repeat=tower]') && !document.querySelector('.rg-page [data-rg-station-won] [data-rg-action^="r:"]')`, 4000), `${tag}: ${id} its page offers the same repetition, no road among its own buttons`);
      const edge = `(() => { const p = document.querySelector('.rg-page-body.wk-edges'); if (!p) return null; return JSON.stringify({ edges: p.dataset.edges ?? '', more: p.scrollHeight - p.clientHeight > 1, mask: (getComputedStyle(p).maskImage || getComputedStyle(p).webkitMaskImage || 'none') !== 'none', top: getComputedStyle(p).getPropertyValue('--wk-over-top').trim() }); })()`;
      const e0 = JSON.parse(await api.eval(edge));
      ok(e0 !== null && (e0.more ? e0.edges === 'below' && e0.mask : e0.edges === '' && !e0.mask), `${tag}: at its top the page fades only below, and only when there is more (${JSON.stringify(e0)})`);
      if (e0?.more) {
        await api.eval(`(() => { const p = document.querySelector('.rg-page-body.wk-edges'); p.scrollTop = p.scrollHeight; })()`);
        await api.sleep(300);
        const e1 = JSON.parse(await api.eval(edge));
        ok(e1.edges === 'above' && e1.mask, `${tag}: at its end only above (${JSON.stringify(e1)})`);
      }
      await api.eval(`document.querySelector('.rg-page [data-rg-more-back]')?.click()`);
      await api.sleep(500);
    }
  }
  ok(stars.has('full') && stars.has('open'), `${tag}: both stars were seen (${[...stars].join(' · ')})`);
}

async function persistence(api, tag) {
  await api.size(390, 844, true);
  await api.open('gfx=simple', 800);
  ok(await ready(api), `${tag}: page ready`);
  await place(api, 'region', 'h:2');
  await api.until(`!!document.querySelector('.rg-box[data-rg-region-box]')`, 5000);
  for (const next of ['screen', 'page', 'embedded', 'screen']) {
    if (next === 'embedded') await api.eval(`window.__h.exit()`); else await api.eval(`window.__h.enter(${JSON.stringify(next)})`);
    await api.sleep(500);
    ok(await api.eval(`document.querySelector('.rg-box[data-rg-region-box]')?.dataset.rgRegionBox`) === 'h:2', `${tag}: the open box survives -> ${next}`);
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
  await api.eval(`document.querySelector('.rg-ring').click()`);
  await api.sleep(300);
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
      if (!want(tag)) continue;
      console.log(tag);
      await scenario(api, vp, m, vp[0] < 800 ? 'tier=phone' : 'tier=desktop', tag);
    }
  }
  for (const vp of [[360, 640], [390, 844], [1366, 768]]) {
    const tag = `${vp[0]}x${vp[1]} screen challenge`;
    if (!want(tag)) continue;
    console.log(tag);
    await attack(api, vp, 'screen', 'gfx=simple', tag);
  }
  if (want('390x844 page challenge')) await attack(api, [390, 844], 'page', 'gfx=simple', '390x844 page challenge');
  if (want('1366x768 embedded challenge')) await attack(api, [1366, 768], 'embedded', 'gfx=simple', '1366x768 embedded challenge');
  console.log('390x844 screen challenge 3D');
  if (want('390x844 screen challenge 3D')) await attack(api, [390, 844], 'screen', 'tier=phone', '390x844 screen challenge 3D');
  for (const vp of [[390, 844], [1280, 800]]) { const tag = `${vp[0]}x${vp[1]} repetition`; if (!want(tag)) continue; console.log(tag); await repetition(api, vp, tag); }
  for (const [vp, gfx] of [[[390, 844], 'full'], [[360, 740], 'simple'], [[1366, 768], 'full']]) { const tag = `${vp[0]}x${vp[1]} won tower ${gfx}`; if (!want(tag)) continue; console.log(tag); await wonBox(api, vp, gfx, tag); }
  for (const vp of [[1366, 768], [390, 844]]) { const tag = `${vp[0]}x${vp[1]} 2D gestures`; if (!want(tag)) continue; console.log(tag); await gestures2d(api, vp, tag); }
  if (want('mode changes')) await persistence(api, 'mode changes');
  if (want('no Fullscreen API')) await noFullscreen(api, 'no Fullscreen API');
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
