/**
 * 2026-12-24 (MOTION-ORDER §7, browser checks 1, 2, 6, 7, 8, 9; the owner's map feedback of the same day) — THE MOVEMENTS OF THE MAP
 * IN A REAL BROWSER (headless Edge/Chrome over the DevTools protocol, the overlay harness: MapView + a synthetic world + a fake
 * learner), at 390 x 844 with touch and 1280 x 800 with a mouse:
 *   1  M2: the box's animation stopped at 0, 60 and 219 ms — the tip of its pointer stands on its thing (≤ 1 px), also while the map
 *      is pushed
 *   2  five towers tapped quickly: always exactly one box (no fading copy from one thing to the next)
 *   6  M8: the search in the travel book's head takes the cursor in the same tap; "tluszcze" finds "Tłuszcze" in a world of 600
 *      towers; at most eight results; a result goes there and opens its box
 *   7  the order after a right answer: without a cover ≤ 1.5 s, with everything ≤ 5 s; with a tap in every step the same next
 *      question and the same learner values
 *   8  "ograniczone": the box only fades (no scale); "wyłączone": no animation and no fading copy
 *   9  the frames of the map at rest and during a question (requestAnimationFrame calls); at the island with story people: no frame,
 *      nobody moves in 3D (their clock is held), and in a region of towers they walk on from where they stood (no jump)
 *   P6 (owner): an answer's moment plays in the guardians' arena (play/arena); 2026-12-25 (owner, ARENA.md): the arena is the whole
 *      screen of the challenge — it stays the background of every question (the card in front); the order after a right answer is
 *      timed from "Dalej" (the answer waits on the card until it is tapped; nothing moves before)
 *   the owner: the box of a tower shows the ways as symbol tiles with "⋯" in its head; a chosen thing stays chosen while one zooms
 *   out and one tap beside it lets it go; close up the tower nearest the middle shows its name; the next step invites ("Here: …")
 *   and a tap on the invitation opens its box.
 *   W2 (2026-12-26): nobody comes by a zoom; the chosen centre's helpers come, each once, and go home when it is let go.
 *   ONLY=who runs that part alone; ONLY=five the five quick taps, three times.
 * No browser found: FAIL — unless NO_BROWSER=1 (then SKIP). SHOTS=<dir> writes PNGs.
 */
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOverlay } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') { console.log('SKIP app-wm-motion-check: no browser found (NO_BROWSER=1)'); process.exit(0); }
  console.error('FAIL app-wm-motion-check: no Edge/Chrome found. Install one, set BROWSER_EXE, or run with NO_BROWSER=1 to skip.');
  process.exit(1);
}
const SHOTS = process.env.SHOTS ?? null;
if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
const html = await buildOverlay(mkdtempSync(join(tmpdir(), 'wm-motion-build-')));

const fails = [];
let checks = 0;
const ok = (cond, label) => { checks += 1; console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${label}`); if (!cond) fails.push(label); };
const shot = async (api, name) => { if (SHOTS !== null) await api.shot(join(SHOTS, `${name}.png`)); };
const J = async (api, expr) => JSON.parse((await api.eval(`JSON.stringify(${expr})`)) ?? 'null');
const ready = (api) => api.until(`!!(window.__h && window.__h.map && window.__h.map.current && document.querySelector('.rg-stage') && document.querySelector('canvas'))`, 20000);
const tap = async (api, x, y, touch) => { if (touch) { await api.touch('touchStart', [[x, y]]); await api.sleep(30); await api.touch('touchEnd', []); } else await api.click(x, y); };
async function load(api, vp, query, motion = 'full') {
  const touch = vp[0] < 800;
  await api.size(vp[0], vp[1], touch);
  await api.open('blank=1', 300);
  await api.eval(`(() => { try { localStorage.setItem('rc-motion', ${JSON.stringify(motion)}); } catch (e) {} return 1; })()`);
  await api.open(query, 900);
  ok(await ready(api), `${vp.join('x')} ${query} ${motion}: page ready`);
  ok((await api.eval('document.documentElement.dataset.motion')) === motion, `${vp.join('x')}: Animacje = ${motion}`);
  return touch;
}
/** A deepest region with at least `n` towers (the towers level). */
const leafWith = (api, n) => J(api, `(window.__h.d.nodes.find((r) => r.children.length === 0 && r.towers.length >= ${n}) ?? null)`);

/* -- 1 + 8: the tip of the box's pointer, frozen in its animation ---------------------------------------------------------------- */
const PROBE = `(() => {
  const outer = document.querySelector('.rg-box:not([inert])'), inner = outer?.querySelector('.mo-above');
  if (!inner) return null;
  let d = inner.querySelector('[data-tip-probe]');
  /* a copy of the pointer (the box's ::after, its computed place and size): its lower end's middle is the tip */
  /* out of the flow BEFORE it goes in (else the box's grid grows by a row while the pointer's place is read) */
  if (!d) { d = document.createElement('i'); d.dataset.tipProbe = ''; d.style.cssText = 'position:absolute;visibility:hidden'; inner.appendChild(d); }
  const a = getComputedStyle(inner, '::after');
  d.style.cssText = 'position:absolute;pointer-events:none;visibility:hidden;left:' + a.left + ';top:' + a.top + ';width:' + a.width + ';height:' + a.height + ';margin-left:' + a.marginLeft;
  return true;
})()`;
const restartAt = (ms) => `(() => {
  const inner = document.querySelector('.rg-box:not([inert]) .mo-above');
  inner.style.animation = 'none'; void inner.offsetWidth; inner.style.animation = '';
  const a = inner.getAnimations()[0];
  if (!a) return { none: true, scale: getComputedStyle(inner).scale };
  a.pause(); a.currentTime = ${ms};
  return { none: false, scale: getComputedStyle(inner).scale, opacity: Number(getComputedStyle(inner).opacity) };
})()`;
const TIP_NOW = `(() => {
  const outer = document.querySelector('.rg-box:not([inert])'), inner = outer?.querySelector('.mo-above'), d = outer?.querySelector('[data-tip-probe]'), par = outer?.offsetParent;
  if (!d || !par || !inner) return null;
  /* the pointer as it stands now (on a narrow screen the box keeps inside the picture and its pointer moves along) */
  const a = getComputedStyle(inner, '::after');
  d.style.cssText = 'position:absolute;pointer-events:none;visibility:hidden;left:' + a.left + ';top:' + a.top + ';width:' + a.width + ';height:' + a.height + ';margin-left:' + a.marginLeft;
  /* the anchor counts from inside the stage's border (offsetParent coordinates) */
  const r = d.getBoundingClientRect(), p = par.getBoundingClientRect();
  return { x: r.left + r.width / 2 - p.left - par.clientLeft, y: r.bottom - p.top - par.clientTop, ax: Number(outer.dataset.aboveX), ay: Number(outer.dataset.aboveY) };
})()`;
async function tipCheck(api, tag, touch) {
  const leaf = await leafWith(api, 3);
  await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(leaf.key)})`);
  await api.sleep(1800);
  const id = leaf.towers[1];
  await api.eval(`window.__h.map.current.show('place', ${JSON.stringify(id)})`);
  ok(await api.until(`document.querySelector('.rg-box:not([inert])')?.dataset.rgBoxTower === ${JSON.stringify(id)}`, 6000), `${tag}: tower ${id} has its box`);
  await api.sleep(1500);
  await api.eval(PROBE);
  const at = [];
  for (const ms of [0, 60, 219]) {
    const st = await J(api, restartAt(ms));
    await api.sleep(60);
    const p = await J(api, TIP_NOW);
    at.push({ ms, scale: st.scale, x: p?.x, y: p?.y, dx: p === null ? 99 : Math.hypot(p.x - p.ax, p.y - p.ay) });
  }
  ok(at.every((a) => a.dx <= 1.2), `${tag}: M2 the tip stands on its thing at 0/60/219 ms (${at.map((a) => `${a.ms} ms: scale ${a.scale}, off ${a.dx.toFixed(2)} px`).join('; ')})`);
  ok(Math.max(...at.map((a) => a.x)) - Math.min(...at.map((a) => a.x)) <= 1 && Math.max(...at.map((a) => a.y)) - Math.min(...at.map((a) => a.y)) <= 1, `${tag}: M2 the tip at the same place each time`);
  /* while the map is pushed (frozen at 60 ms) */
  await J(api, restartAt(60));
  const st = await J(api, `(() => { const r = document.querySelector('.rg-stage').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.75 }; })()`);
  const offs = [];
  if (touch) await api.touch('touchStart', [[st.x, st.y]]); else { await api.mouse('mouseMoved', st.x, st.y); await api.mouse('mousePressed', st.x, st.y); }
  for (let i = 1; i <= 6; i += 1) {
    const y = st.y - i * 12, x = st.x + i * 6;
    if (touch) await api.touch('touchMove', [[x, y]]); else await api.mouse('mouseMoved', x, y, { buttons: 1, button: 'left' });
    await api.sleep(90);
    const p = await J(api, TIP_NOW);
    if (p !== null) offs.push(Math.hypot(p.x - p.ax, p.y - p.ay));
  }
  if (touch) await api.touch('touchEnd', []); else await api.mouse('mouseReleased', st.x + 36, st.y - 72);
  ok(offs.length >= 4 && offs.every((d) => d <= 1.2), `${tag}: M2 the tip stays on its thing while the map is pushed (${offs.map((d) => d.toFixed(2)).join(', ')} px)`);
  return id;
}

/* -- 2: five towers quickly ------------------------------------------------------------------------------------------------------- */
async function fiveTowers(api, tag, touch) {
  const leaf = await leafWith(api, 5);
  await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(leaf.key)})`);
  await api.sleep(2200);
  await api.key('Escape'); await api.sleep(400);
  const spots = await J(api, `${JSON.stringify(leaf.towers.slice(0, 5))}.map((id) => ({ id, s: window.__h.map.current.spot('place', id) })).filter((x) => x.s !== null)`);
  const counts = [];
  for (const { id } of spots) {
    /* where the tower stands NOW (the camera may have come closer after the last tap) */
    const s = await J(api, `window.__h.map.current.spot('place', ${JSON.stringify(id)})`);
    /* only a tower one can see: not under the open box or a control (a tap there is no tap on the tower) */
    if (s === null || !(await api.eval(`document.elementFromPoint(${s.x}, ${s.y})?.tagName === 'CANVAS'`))) continue;
    await tap(api, s.x, s.y, touch);
    await api.sleep(70);
    counts.push(await J(api, `({ real: document.querySelectorAll('.rg-box:not([inert])').length, ghost: document.querySelectorAll('.rg-box[inert]').length })`));
  }
  await api.sleep(500);
  const end = await J(api, `({ real: document.querySelectorAll('.rg-box:not([inert])').length, ghost: document.querySelectorAll('.rg-box[inert]').length })`);
  ok(spots.length >= 4, `${tag}: five towers of ${leaf.key} on the screen (${spots.length})`);
  ok(counts.length >= 3 && counts.every((c) => c.real <= 1 && c.ghost === 0) && end.real === 1 && end.ghost === 0, `${tag}: five quick taps, always one box (${counts.map((c) => `${c.real}+${c.ghost}`).join(' ')} → ${end.real}+${end.ghost})`);
}

/* -- the owner: tiles, the chosen thing stays while zooming, the centre's name, the invitation ------------------------------------------ */
async function ownerMap(api, tag, touch) {
  const leaf = await leafWith(api, 3);
  /* the next step's tower is never won yet: its box offers the ways */
  /* 2026-12-25: the invitation stands at the house (`start`) — then the world's first tower not won yet with questions (a won one has
     no tiles; the first towers region of the fixture is all won) */
  const nextKey = String(await api.eval(`document.querySelector('.rg-stage').dataset.rgNext ?? ''`));
  const nextTower = nextKey.startsWith('place:') ? nextKey.slice(6) : '';
  const openTower = await J(api, `(() => { const m = window.__h.model; if (!m) return null; return m.world.order.find((id) => m.state.towers.get(id)?.conquered !== true && (m.world.towers.get(id)?.groups.length ?? 0) > 0) ?? null; })()`);
  await api.eval(`window.__h.map.current.show('place', ${JSON.stringify(nextTower || openTower || leaf.towers[0])})`);
  await api.until(`!!document.querySelector('.rg-box:not([inert])')`, 5000);
  await api.sleep(800);
  const box = await J(api, `(() => { const b = document.querySelector('.rg-box:not([inert])'); return { tiles: [...b.querySelectorAll('.rg-tile')].map((e) => e.dataset.rgAction + ':' + (e.querySelector('[data-rg-tile-icon]')?.dataset.rgTileIcon ?? '')), more: !!b.querySelector('.wk-above-head [data-rg-action=more]'), words: [...b.querySelectorAll('.rg-tile-word')].map((e) => e.textContent) }; })()`);
  ok(box.tiles.length >= 2 && box.more, `${tag}: the tower box: tiles ${box.tiles.join(' ') || '(none: no challenge here)'} · "⋯" in the head ${box.more} · words ${box.words.join(' / ')}`);
  await shot(api, `${tag}-tiles`);
  const open0 = await api.eval(`document.querySelector('.rg-stage').dataset.rgOpen`);
  /* zoom out far, at rest: the chosen tower stays chosen */
  const st = await J(api, `(() => { const r = document.querySelector('.rg-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.8, w: r.width, h: r.height, l: r.left, t: r.top }; })()`);
  if (touch) {
    const mx = st.x, my = st.y - 80;
    await api.touch('touchStart', [[mx - 120, my], [mx + 120, my]]);
    for (let i = 1; i <= 8; i += 1) { await api.touch('touchMove', [[mx - 120 + i * 13, my], [mx + 120 - i * 13, my]]); await api.sleep(20); }
    await api.touch('touchEnd', []);
  } else for (let i = 0; i < 8; i += 1) await api.wheel(st.x, st.y - 80, 400);
  await api.sleep(1600);
  const lvl = await J(api, `({ open: document.querySelector('.rg-stage').dataset.rgOpen, level: document.querySelector('.rg-stage').dataset.rgLevel })`);
  ok(lvl.open === open0 && open0 !== '', `${tag}: zoomed out, the chosen tower stays chosen (${open0} → ${lvl.open}, level ${lvl.level})`);
  /* one tap beside it lets it go; then the zoom leads the level again */
  await tap(api, st.l + st.w - 8, st.t + st.h - 8, touch);
  await api.sleep(1600);
  const after = await J(api, `({ open: document.querySelector('.rg-stage').dataset.rgOpen, level: document.querySelector('.rg-stage').dataset.rgLevel })`);
  ok(after.open === '' || after.open === undefined, `${tag}: one tap beside it lets it go (open "${after.open}", level ${after.level})`);
  /* close up among towers, at rest, nothing chosen: the towers in the middle name themselves (2026-12-25: most of them, not one) */
  await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(leaf.key)})`);
  await api.sleep(1200);
  await api.key('Escape');
  if (touch) { await api.touchDrag(st.x, st.y - 160, st.y - 100); } else { await api.wheel(st.x, st.y - 200, -60); }
  await api.sleep(1600);
  const name = await J(api, `(() => { const vis = [...document.querySelectorAll('[data-rg-name-chip]')].filter((e) => e.style.visibility === 'visible').map((e) => { const r = e.firstElementChild.getBoundingClientRect(); return { key: e.dataset.rgNameChip, text: e.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom }; }); const cross = vis.some((a, i) => vis.some((b, j) => j > i && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t)); return { towers: vis.filter((v) => v.key.startsWith('place:')).map((v) => v.text), cross }; })()`);
  ok(name.towers.length >= 2 && !name.cross, `${tag}: close up, the towers in the middle name themselves, none covering another (${JSON.stringify(name)})`);
  await shot(api, `${tag}-centre-name`);
  if (touch) {
    const mx = st.x, my = st.y - 80;
    for (let k = 0; k < 3; k += 1) { await api.touch('touchStart', [[mx - 140, my], [mx + 140, my]]); for (let i = 1; i <= 8; i += 1) { await api.touch('touchMove', [[mx - 140 + i * 16, my], [mx + 140 - i * 16, my]]); await api.sleep(20); } await api.touch('touchEnd', []); await api.sleep(200); }
  } else for (let i = 0; i < 16; i += 1) await api.wheel(st.x, st.y - 80, 400);
  await api.sleep(1800);
  const far = await J(api, `(() => { const vis = [...document.querySelectorAll('[data-rg-name-chip]')].filter((e) => e.style.visibility === 'visible').map((e) => { const r = e.firstElementChild.getBoundingClientRect(); return { key: e.dataset.rgNameChip, text: e.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom }; }); const cross = vis.some((a, i) => vis.some((b, j) => j > i && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t)); const inv = document.querySelector('[data-rg-next-invite]')?.getBoundingClientRect(); const onInvite = inv !== undefined && vis.some((v) => v.l < inv.right && v.r > inv.left && v.t < inv.bottom && v.b > inv.top); return { towers: vis.filter((v) => v.key.startsWith('place:')).length, regions: vis.filter((v) => v.key.startsWith('region:')).map((v) => v.text), listed: document.querySelectorAll('[data-rg-name-chip^="region:"]').length, cross, onInvite, level: document.querySelector('.rg-stage').dataset.rgLevel }; })()`);
  /* far out on a phone the island is small: a region name that would cover the invitation (or a nearer name) waits hidden */
  ok(far.towers === 0 && far.listed >= 1 && !far.cross && !far.onInvite, `${tag}: zoomed out, the regions in the middle name themselves instead of the towers, never over the invitation (${JSON.stringify(far)})`);
  /* the invitation of the next step */
  const inv = await J(api, `(() => { const b = document.querySelector('[data-rg-next-invite]'); return b === null ? null : { kind: b.dataset.rgNextInvite, text: b.textContent.trim(), light: !!document.querySelector('[data-rg-blink-home="1"] .mo-glow'), next: document.querySelector('.rg-stage').dataset.rgNext }; })()`);
  ok(inv !== null && inv.text.length > 3 && inv.light, `${tag}: the next step invites (${JSON.stringify(inv)})`);
  await shot(api, `${tag}-invite`);
  if (inv !== null) {
    await api.eval(`document.querySelector('[data-rg-next-invite]').click()`);
    await api.sleep(900);
    const open = await api.eval(`document.querySelector('.rg-stage').dataset.rgOpen`);
    ok(open === inv.next, `${tag}: a tap on the invitation opens its box (${inv.next} → ${open})`);
  }
}

/* -- 6: M8 ------------------------------------------------------------------------------------------------------------------------- */
async function search(api, tag, touch) {
  await api.eval(`document.querySelector('.rg-ring').click()`);
  ok(await api.until(`!!document.querySelector('[data-rg-book] [data-rg-find-open]')`, 4000), `${tag}: the book has the magnifying glass in its head`);
  await api.sleep(400);
  const g = await J(api, `(() => { const r = document.querySelector('[data-rg-find-open]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await tap(api, g.x, g.y, touch);
  await api.sleep(30);
  ok(await api.eval(`document.activeElement?.matches('[data-rg-find-input]') === true`), `${tag}: M8 the cursor is in the field after the one tap`);
  const clip = await J(api, `(() => { const f = document.querySelector('.rg-find-field'); return { cls: f.className, vis: getComputedStyle(f).visibility }; })()`);
  ok(!clip.cls.includes('is-shut') && clip.vis === 'visible', `${tag}: M8 the field is open (${clip.cls})`);
  await api.send('Input.insertText', { text: 'tluszcze' });
  await api.sleep(300);
  const hits = await J(api, `[...document.querySelectorAll('[data-rg-find-hit]')].map((e) => e.querySelector('.rg-find-name').textContent)`);
  ok(hits.some((h) => h === 'Tłuszcze'), `${tag}: M8 "tluszcze" finds "Tłuszcze" (${hits.join(', ')})`);
  await api.eval(`(() => { const i = document.querySelector('[data-rg-find-input]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  await api.send('Input.insertText', { text: 'temat 1' });
  await api.sleep(300);
  const many = await api.eval(`document.querySelectorAll('[data-rg-find-hit]').length`);
  ok(many === 8, `${tag}: M8 at most eight results ("temat 1": ${many})`);
  await shot(api, `${tag}-search`);
  const first = await J(api, `document.querySelector('[data-rg-find-hit]')?.dataset.rgFindHit ?? null`);
  await api.eval(`document.querySelector('[data-rg-find-hit]').click()`);
  await api.sleep(1500);
  const after = await J(api, `({ book: !!document.querySelector('[data-rg-book]'), open: document.querySelector('.rg-stage').dataset.rgOpen })`);
  ok(!after.book && first !== null && after.open === first.replace(/^tower:/, 'place:'), `${tag}: M8 a result goes there and opens its box (${first} → ${after.open})`);
}

/* -- 9: frames ---------------------------------------------------------------------------------------------------------------------- */
const RAF = `(() => { if (!window.__rafN) { window.__rafN = { n: 0 }; const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__rafN.n += 1; return o(f); }; } return 1; })()`;
async function frames(api, ms) { await api.eval(RAF); await api.eval('window.__rafN.n = 0'); await api.sleep(ms); return api.eval('window.__rafN.n'); }
/* 2026-12-26 — at rest begins after the one sharp frame that follows every movement (Map3D `scheduleSharp`: 180 ms later; on a machine
   that draws the first 3D frames in software several seconds later): no frame asked for in 1.5 s. A map that never rests is not waited for. */
async function settled(api) { await api.eval(RAF); for (let i = 0, still = 0; i < 40 && still < 3; i += 1) { const n = await api.eval('window.__rafN.n'); await api.sleep(500); still = (await api.eval('window.__rafN.n')) === n ? still + 1 : 0; } }

/* -- 9 at the island with people (2026-12-25, the owner: "a single person hasn't to be animated" in the full view of the island; "if
   I'm zooming in and zooming out, nothing changes") — worlds with story people (`w=hubs`: one walks, one sits; `n=600&eps=8`: two walk,
   six sit). At the island: no frame in 2 s, and in 3D nobody moves (their clock is held). A region of towers: they walk on from the
   spot where they stood — no step between two looks longer than her pace allows. ------------------------------------------------ */
async function islandRest(api, vp, gfx, world) {
  const g3 = gfx === 'full';
  const tag = `${vp.join('x')} ${g3 ? '3D' : '2D'} ${world.slice(1)}`;
  /* 3D: `wmdebug=1` gives `__m3` (the people's spots and clock); its readout is hidden */
  await load(api, vp, `gfx=${gfx}${g3 ? `&tier=${vp[0] < 800 ? 'phone' : 'desktop'}&wmdebug=1` : ''}${world}`);
  if (g3) {
    ok(await api.until(`!!window.__m3 && window.__m3.stats().status === 'ready' && !window.__m3.busy()`, 60000), `${tag}: the 3D map is ready`);
    await api.eval(`(() => { const s = document.createElement('style'); s.textContent = '.cg-wm-debug{display:none!important}'; document.head.appendChild(s); return 1; })()`);
  }
  await api.sleep(2500);
  await settled(api);
  const look = () => J(api, `({ t: performance.now(), w: ${g3 ? '(window.__m3?.walkers() ?? []).filter((p) => !p.led)' : '[]'} })`);
  const a = await look();
  const rest = await frames(api, 2000);
  const b = await look();
  ok(rest === 0, `${tag}: 9 frames at the island with people at rest: ${rest} in 2 s`);
  if (!g3) return;
  const moved = Math.max(0, ...a.w.map((p) => { const q = b.w.find((x) => x.id === p.id); return q === undefined ? Infinity : Math.hypot(p.x - q.x, p.y - q.y); }));
  const held = await J(api, 'window.__m3.walkClock().still');
  ok(a.w.length > 0 && moved === 0 && held, `${tag}: 9 at the island ${a.w.length} people stand (moved ${moved} u in 2 s; their clock held: ${held})`);
  const leaf = await leafWith(api, 3);
  await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(leaf.key)})`);
  /* her pace is 7 units a second (m3Walkers WALKER_SPEED); positions are rounded to whole units */
  let prev = b, jump = 0, walked = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 3500) {
    await api.sleep(60);
    const c = await look();
    for (const p of c.w) {
      const q = prev.w.find((x) => x.id === p.id);
      if (q === undefined) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      jump = Math.max(jump, d - (7 * (c.t - prev.t)) / 1000);
      walked += d;
    }
    prev = c;
  }
  const runs = !(await J(api, 'window.__m3.walkClock().still'));
  ok(runs && walked > 1 && jump <= 2, `${tag}: 9 a region of towers: they walk on (${Math.round(walked)} u, clock runs: ${runs}) from where they stood (largest step beyond her pace ${Math.round(jump * 10) / 10} u)`);
}

/* -- 7 + 9: the order after a right answer, the frames during a question ----------------------------------------------------------------- */
/* -- W2 on the map (2026-12-26, 08:55, the owner: "only after touching or clicking, not by zooming into a region") — zoomed in until a
   region of towers is the current one, nothing chosen: nobody comes, nobody leaves his tower, no wall. Its centre chosen: the guardians
   who may help stand round it, nobody stands on their towers meanwhile, and none of the small men comes too. Let go: all at home. No
   frame at rest in any of the three. ------------------------------------------------------------------------------------------------ */
async function whoComes(api, vp, gfx) {
  const g3 = gfx === 'full', tag = `${vp.join('x')} ${g3 ? '3D' : '2D'} who comes`;
  const touch = await load(api, vp, `gfx=${gfx}${g3 ? `&tier=${touchOf(vp)}&wmdebug=1` : ''}&n=86&seed=0.45&mix=1`);
  if (g3) await api.until(`!!window.__m3 && window.__m3.stats().status === 'ready' && !window.__m3.busy()`, 60000);
  await settled(api);
  const st = await J(api, `(() => { const r = document.querySelector('.rg-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  const now = () => J(api, `(() => { const L = window.__h.layer, G = ${g3 ? 'window.__m3.guardians()' : '[]'}; return { level: document.querySelector('.rg-stage').dataset.rgFocusLevel, open: document.querySelector('.rg-stage').dataset.rgOpen ?? '',
    gather: L.gather?.members ?? [], men: (L.muster?.helpers.length ?? 0) + (L.chain?.helpers.length ?? 0), away: G.filter((g) => !g.onTop).map((g) => g.tower), twice: new Set(G.map((g) => g.tower)).size !== G.length }; })()`);
  let z = await now();
  for (let i = 0; i < 24 && z.level !== '2'; i += 1) { await api.wheel(st.x, st.y, -240); await api.sleep(700); z = await now(); }
  await settled(api);
  z = await now();
  ok(z.level === '2' && z.open === '' && z.gather.length === 0 && z.men === 0 && z.away.length === 0, `${tag}: zoomed into a region of towers, nothing chosen — nobody comes (${JSON.stringify(z)})`);
  const r0 = await frames(api, 2000);
  const key = await api.eval(`(() => { const m = window.__h.model, n = window.__h.d.nodes.find((r) => r.children.length === 0 && r.towers.filter((t) => m.state.towers.get(t)?.conquered !== true && (m.world.towers.get(t)?.groups.length ?? 0) > 0).length >= 2); if (!n) return null; window.__h.map.current.show('region', n.key); return n.key; })()`);
  await api.sleep(1500);
  await settled(api);
  const c = await now();
  ok(key !== null && c.gather.length >= 2 && c.men === 0 && !c.twice && (!g3 || (c.away.length > 0 && c.away.every((id) => c.gather.includes(id)))), `${tag}: its centre chosen — the guardians come, each once (${JSON.stringify({ ...c, key })})`);
  const r1 = await frames(api, 2000);
  await shot(api, `who-${vp[0]}-${gfx}`);
  await api.key('Escape');
  await api.sleep(1200);
  await settled(api);
  const h = await now();
  ok(h.open === '' && h.gather.length === 0 && h.men === 0 && h.away.length === 0 && !h.twice, `${tag}: let go — everybody is on his tower again (${JSON.stringify(h)})`);
  const r2 = await frames(api, 2000);
  ok(r0 === 0 && r1 === 0 && r2 === 0, `${tag}: no frame at rest: ${r0} · ${r1} · ${r2} in 2 s`);
  return touch;
}
const touchOf = (vp) => (vp[0] < 800 ? 'phone' : 'desktop');

async function rightOrder(api, vp, query, tap, motion = 'full') {
  const touch = await load(api, vp, query, motion);
  await api.eval(`window.__h.map.current.show('region', 'h:0')`);
  await api.until(`!!document.querySelector('.rg-box [data-rg-action=challenge]')`, 8000);
  await api.eval(`document.querySelector('.rg-box [data-rg-action=challenge]').click()`);
  await api.until(`!!document.querySelector('[data-ch-moment=gather]')`, 4000);
  await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`);
  await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`, 8000);
  await api.sleep(600);
  const during = await frames(api, 1500);
  const asked = [], spans = [], kinds = [];
  /* P6: the answer's moment in the arena (samples with the arena shown / all samples of an answer's moment) */
  const arena = { shown: 0, of: 0, early: 0 };
  for (let k = 0; k < 4; k += 1) {
    const card = await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')?.dataset.card ?? null`);
    if (card === null) break;
    asked.push(card);
    await api.eval(`[...document.querySelectorAll('[data-ch-screen]:not(.is-away) .cg-option')].find((b) => b.textContent.trim() === 'Ten dobry')?.click()`);
    /* 2026-12-25: the answer stays on the card until "Dalej"; nothing in the arena moves before it (no moment) */
    await api.until(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]')`, 3000);
    await api.sleep(200);
    if (await api.eval(`!!document.querySelector('[data-ch-moment]')`)) arena.early += 1;
    const t0 = Date.now();
    await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]')?.click()`);
    const seen = new Set();
    let t1 = 0;
    while (Date.now() - t0 < 9000) {
      const st = await J(api, `({ m: document.querySelector('[data-ch-moment]')?.dataset.chMoment ?? null, c: document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')?.dataset.card ?? null, end: !!document.querySelector('[data-ch-end]'), arena: !!document.querySelector('.rg-duel .rg-duel-arena .cg-arena') })`);
      if (st.m === 'right' || st.m === 'wrong' || st.m === 'gaveWay') { arena.of += 1; if (st.arena) arena.shown += 1; }
      /* the next stage's gathering is not part of the order after an answer: the span ends where it begins (then it is skipped) */
      if (st.m === 'gather') { if (t1 === 0) t1 = Date.now(); await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`); await api.sleep(80); continue; }
      if (st.m !== null) { seen.add(st.m); if (tap) await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`); }
      if (st.end || (st.m === null && st.c !== null && st.c !== card && seen.size > 0) || (st.m === null && st.c !== null && Date.now() - t0 > 2500 && seen.size === 0)) break;
      await api.sleep(tap ? 60 : 80);
    }
    spans.push((t1 || Date.now()) - t0); kinds.push([...seen].join('+'));
    if (await api.eval(`!!document.querySelector('[data-ch-end]')`)) break;
  }
  const values = await api.eval(`JSON.stringify(Object.keys(window.__h.learner.values).sort().map((k) => [k, window.__h.learner.values[k]]))`);
  const next = await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')?.dataset.card ?? (document.querySelector('[data-ch-end]') ? 'end' : null)`);
  await api.sleep(300);
  const arenaAtQuestion = await api.eval(`!!document.querySelector('.rg-duel .rg-duel-arena .cg-arena') && !!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`);
  return { during, asked, spans, kinds, values, next, touch, arena, arenaAtQuestion };
}

/* -- W6 end state (2026-12-25, the conquered look): a won challenge leaves the tower as the pale plaza with its banner ------------------ */
async function conquest(api, vp, gfx) {
  const touch = vp[0] < 800, tag = `${vp.join('x')} ${gfx === 'simple' ? '2D' : '3D'} W6`;
  console.log(tag);
  await load(api, vp, `gfx=${gfx}${gfx === 'full' ? `&wmdebug=1&tier=${touch ? 'phone' : 'desktop'}` : ''}`);
  if (gfx === 'full') ok(await api.until(`!!window.__m3 && window.__m3.stats().status === 'ready'`, 60000), `${tag}: the 3D map is ready`);
  const held = () => J(api, `[...window.__h.model.state.towers].filter(([, t]) => t.conquered).map(([id]) => id)`);
  const before = await held();
  /* the smallest deepest region with towers still to conquer whose box offers the challenge */
  const leaves = await J(api, `window.__h.d.nodes.filter((r) => r.children.length === 0 && r.towers.length >= 2).sort((a, b) => a.towers.length - b.towers.length).map((r) => r.key)`);
  let leaf = null;
  for (const key of leaves.slice(0, 10)) {
    await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(key)})`);
    if (await api.until(`!!document.querySelector('.rg-box [data-rg-action=challenge]')`, 2500)) { leaf = key; break; }
  }
  ok(leaf !== null, `${tag}: a region to conquer (${leaf})`);
  if (leaf === null) return;
  await api.eval(`document.querySelector('.rg-box [data-rg-action=challenge]').click()`);
  for (let i = 0; i < 400; i += 1) {
    if (await api.eval(`!!document.querySelector('[data-ch-end]')`)) break;
    if (await api.eval(`!!document.querySelector('[data-ch-moment]')`)) { await api.eval(`document.querySelector('[data-ch-moment] button')?.click()`); await api.sleep(120); continue; }
    if (await api.eval(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]')`)) { await api.eval(`document.querySelector('[data-ch-screen]:not(.is-away) [data-card-next]').click()`); await api.sleep(120); continue; }
    if (await api.eval(`!!document.querySelector('[data-ch-screen]:not(.is-away) [data-card]')`)) await api.eval(`[...document.querySelectorAll('[data-ch-screen]:not(.is-away) .cg-option')].find((b) => b.textContent.trim() === 'Ten dobry')?.click()`);
    await api.sleep(150);
  }
  ok(await api.until(`!!document.querySelector('[data-ch-end=done]')`, 6000), `${tag}: every guardian of ${leaf} gave way`);
  await api.eval(`document.querySelector('[data-ch=map]')?.click()`);
  const won = (await held()).filter((id) => !before.includes(id));
  ok(won.length >= 1, `${tag}: towers conquered (${won.join(' ')})`);
  /* W6: the tower sinks to the plaza (200 + 900 ms), then its banner rises (600 ms) — the end state: every won tower carries its banner */
  const ids = gfx === 'full' ? `(window.__m3.stats().bannerIds ?? [])` : `(document.querySelector('canvas[data-world-canvas]')?.dataset.wmBannerIds ?? '').split(' ')`;
  const done = await api.until(`(() => { const b = ${ids}; return ${JSON.stringify(won)}.every((id) => b.includes(id)) && (!window.__m3 || !window.__m3.busy()); })()`, 9000);
  const end = await J(api, gfx === 'full'
    ? `(() => { const s = window.__m3.stats(), m = window.__m3.model(); return { ids: s.bannerIds, px: s.bannerPx, towers: ${JSON.stringify(won)}.map((id) => { const t = m.input.towers.find((x) => x.id === id); return t ? { id, h: Math.round(t.height * 10) / 10, held: t.held } : null; }) }; })()`
    : `(() => { const c = document.querySelector('canvas[data-world-canvas]'); return { ids: c.dataset.wmBannerIds.split(' '), px: Number(c.dataset.wmBannerMin) }; })()`);
  ok(done, `${tag}: W6 ends in the conquered look — every won tower carries its banner (${won.filter((id) => end.ids.includes(id)).length}/${won.length}; shortest pole ${end.px} px)`);
  if (gfx === 'full') ok(end.towers.every((t) => t !== null && t.h <= 2.6 + 1e-6 && typeof t.held === 'number' && t.held > 0.9), `${tag}: the won towers are plazas (height ≤ 2.6) held fresh (${JSON.stringify(end.towers)})`);
  await shot(api, `w6-${vp[0]}-${gfx}`);
}

let api = null;
run: try {
  api = await launch({ page: html, width: 390, height: 844 });
  /* 2026-12-26 — who comes, and when */
  if (process.env.ONLY !== 'five') for (const [vp, gfx] of [[[390, 844], 'full'], [[390, 844], 'simple'], [[1280, 800], 'full']]) await whoComes(api, vp, gfx);
  if (process.env.ONLY === 'who') break run;
  if (process.env.ONLY === 'five') {
    for (let i = 0; i < 3; i += 1) for (const vp of [[390, 844], [1280, 800]]) {
      const touch = await load(api, vp, 'gfx=simple');
      await fiveTowers(api, `${vp.join('x')} 2D`, touch);
    }
    break run;
  }
  /* W6 end state (the conquered look) */
  for (const vp of [[390, 844], [1280, 800]]) for (const gfx of ['simple', 'full']) await conquest(api, vp, gfx);
  for (const vp of [[390, 844], [1280, 800]]) {
    for (const gfx of ['simple', 'full']) {
      const tag = `${vp.join('x')} ${gfx === 'simple' ? '2D' : '3D'}`;
      console.log(tag);
      const touch = await load(api, vp, `gfx=${gfx}${gfx === 'full' ? '&wmdebug=1' : ''}`);
      await api.sleep(2500);
      if (gfx === 'full') await api.until(`!!window.__m3 && window.__m3.stats().status === 'ready' && !window.__m3.busy()`, 60000);
      await settled(api);
      const rest = await frames(api, 2000);
      ok(rest === 0, `${tag}: 9 frames of the map at rest: ${rest} in 2 s`);
      for (const world of ['&w=hubs', '&n=600&eps=8']) await islandRest(api, vp, gfx, world);
      await load(api, vp, `gfx=${gfx}`);
      await api.sleep(1500);
      await tipCheck(api, tag, touch);
      if (gfx === 'full' && vp[0] > 800) continue;
      await load(api, vp, `gfx=${gfx}`);
      await fiveTowers(api, tag, touch);
      await load(api, vp, `gfx=${gfx}`);
      await ownerMap(api, tag, touch);
    }
    const tag = `${vp.join('x')} 2D n=600`;
    console.log(tag);
    const touch = await load(api, vp, 'gfx=simple&n=600');
    await search(api, tag, touch);
  }
  /* 7: the order after a right answer (no cover: ≤ 1.5 s; covers: ≤ 5 s); a tap in every step: the same end */
  for (const vp of [[390, 844], [1280, 800]]) {
    for (const covers of [false, true]) {
      const q = `gfx=simple${covers ? '&covers=1' : ''}`;
      const a = await rightOrder(api, vp, q, false);
      const b = await rightOrder(api, vp, q, true);
      const tag = `${vp.join('x')} ${covers ? 'covers' : 'no cover'}`;
      console.log(tag);
      ok(a.during === 0, `${tag}: 9 frames during a question: ${a.during} in 1.5 s`);
      ok(a.arena.of > 0 && a.arena.shown >= a.arena.of - 1 && a.arena.early === 0 && (a.next === 'end' || a.arenaAtQuestion), `${tag}: P6 the answers' moments play in the arena (${a.arena.shown}/${a.arena.of} samples), none before "Dalej" (${a.arena.early}); the arena stays behind the next question`);
      ok(a.spans.length > 0 && a.spans.every((ms, i) => ms <= (a.kinds[i].includes('gaveWay') || covers ? 5200 : 1700)), `${tag}: 7 the order after a right answer (${a.spans.map((ms, i) => `${ms} ms ${a.kinds[i]}`).join(' · ')})`);
      ok(b.spans.every((ms, i) => ms <= a.spans[i] + 150), `${tag}: 7 a tap in every step is never slower (${b.spans.join(', ')} ms)`);
      /* times (when a chapter was first seen: ms since 1970) differ between two runs by nature: not compared */
      const isTime = (v) => typeof v === 'number' && v > 1e12;
      const va = JSON.parse(a.values).filter(([, v]) => !isTime(v)), vb = new Map(JSON.parse(b.values).filter(([, v]) => !isTime(v)));
      const differ = [...va.filter(([k, v]) => JSON.stringify(vb.get(k)) !== JSON.stringify(v)).map(([k]) => k), ...[...vb.keys()].filter((k) => !va.some(([x]) => x === k))];
      ok(differ.length === 0 && a.next === b.next && JSON.stringify(a.asked) === JSON.stringify(b.asked), `${tag}: 7 the same end with and without taps (next ${a.next} / ${b.next}; asked ${a.asked.join(',')} / ${b.asked.join(',')}; values differ: ${differ.slice(0, 4).join(', ') || 'none'})`);
    }
  }
  /* 8: ograniczone and wyłączone */
  for (const motion of ['reduced', 'off']) {
    for (const vp of [[390, 844], [1280, 800]]) {
      const tag = `${vp.join('x')} ${motion}`;
      console.log(tag);
      await load(api, vp, 'gfx=simple', motion);
      const leaf = await leafWith(api, 3);
      await api.eval(`window.__h.map.current.show('region', ${JSON.stringify(leaf.key)})`);
      await api.sleep(1500);
      await api.eval(`window.__h.map.current.show('place', ${JSON.stringify(leaf.towers[0])})`);
      await api.until(`!!document.querySelector('.rg-box:not([inert]) .mo-above')`, 5000);
      const st = await J(api, restartAt(60));
      if (motion === 'reduced') ok(!st.none && (st.scale === 'none' || st.scale === '1') && st.opacity < 1, `${tag}: 8 the box only fades (scale ${st.scale}, opacity ${st.opacity?.toFixed(2)})`);
      else ok(st.none || st.scale === 'none' || st.scale === '1', `${tag}: 8 the box stands at once (${JSON.stringify(st)})`);
      await api.key('Escape');
      await api.sleep(40);
      const ghost = await api.eval(`document.querySelectorAll('.rg-box[inert]').length`);
      ok(motion === 'reduced' ? ghost <= 1 : ghost === 0, `${tag}: 8 closing: ${ghost} fading cop${ghost === 1 ? 'y' : 'ies'}`);
      await api.eval(`document.querySelector('.rg-ring').click()`);
      await api.sleep(40);
      const book = await J(api, `(() => { const b = document.querySelector('[data-rg-book]'); if (!b) return null; const a = b.getAnimations()[0]; return { anims: b.getAnimations().length, scale: getComputedStyle(b).scale, at: a ? a.currentTime : null }; })()`);
      ok(book !== null && (motion === 'off' ? book.anims === 0 || book.scale === 'none' || book.scale === '1' : book.scale === 'none' || book.scale === '1'), `${tag}: 8 M3 the book (${JSON.stringify(book)})`);
      const a = await rightOrder(api, vp, 'gfx=simple&covers=1', false, motion);
      ok(a.spans.length > 0 && a.spans.every((ms) => ms <= 2500), `${tag}: 7 after a right answer quickly (${a.spans.map((ms, i) => `${ms} ms ${a.kinds[i]}`).join(' · ')})`);
      await api.eval(`(() => { try { localStorage.setItem('rc-motion', 'full'); } catch (e) {} return 1; })()`);
    }
  }
  if (api.problems.length > 0) console.log('page problems:', api.problems.slice(0, 6));
} finally {
  if (api !== null) {
    await api.eval(`(() => { try { localStorage.removeItem('rc-motion'); } catch (e) {} return 1; })()`).catch(() => undefined);
    await api.close();
  }
}
console.log(`${checks - fails.length}/${checks} checks passed`);
if (fails.length > 0) { console.error(`FAIL app-wm-motion-check: ${fails.length}`); process.exit(1); }
console.log('app-wm-motion-check: ok');
