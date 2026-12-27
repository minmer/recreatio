/**
 * 2026-12-25 (the owner: "the highlighting of the path or the tower, that is one step, should be more clear … a blinking red. And there
 * should be an arrow showing to the home base, and clicking on the home base, there should be a short information with 3 possibilities
 * … selecting to conquer to learn a whole region should give me such a path where really all of the towers are known after that") —
 * THE HOUSE, THE RED STEP, THE ARROW HOME, A REGION LEARNED WHOLE (documentation/world-map/WAYS.md, MAP-USE-ORDER.md §7, COGITA.md W8).
 *
 *   PURE (bundled with esbuild):
 *     D1 `model/advice.ts` wholeOf — a region with sub-regions: every unconquered tower with questions, foundation first; conquered
 *        ones, towers without questions and the towers of other regions left out;
 *     D2 `wmPlan.ts` plan(…, { all }) on the 86-tower world: every tower of `all` is conquered on the way, each after the towers it
 *        stands on; a conquered one is not planned again; without `all` the way ends at the target;
 *     D3 the saved way keeps `all` (wmWays round trip; another `all` differs);
 *     B1 the red line, its dark edge and its white halo: red/edge and edge/halo ≥ 4:1, and edge or halo ≥ 3:1 against land, sand,
 *        water, trees and the floor in every map light (day by the hour, light, dark); at its low point (60 % over its edge) the core
 *        is still plainly red (hue within 20° of red, saturation ≥ 0.6) — red leads in every phase.
 *   IN A REAL BROWSER (headless Edge/Chrome; the overlay harness `?w=hubs` — stories and laboratories; the way harness `?way=deep` — a
 *   running way), at 1280×800 with a mouse and 390×844 with touch:
 *     A  the house box holds only its choices (1–3 rows in the order learn · listen · lab, one filled, each with its thing's name; no
 *        line, no tooltip), stacked one under the other at full width, nothing cut (also at 360×640); each leads there in one tap
 *        (Learn: the tower's way or the whole region; Listen: the story; Lab: the lab); Enter on a row works the same;
 *     A2 accepted ways (way harness `?saved=…`): the best leads Learn („your way: <goal> · next: <step>"), up to two more stand as rows
 *        under it, and a tap on one opens that way at its next step;
 *     B  the house blinks while no way runs (W8 .mo-glow on the red core only: 0.6 s each way, 60 % ↔ 100 %), the map draws no frame
 *        meanwhile; steady and fully there with Animacje "reduced" and "off"; a running way's next step blinks instead (its path or
 *        its tower), the house does not, and no invitation stands over the map;
 *     B2 a step picked in the strip (way harness `?w=hubs`: a story step and a tower step) is what blinks — a story its path, a tower a
 *        ring at it — and it names itself: kind and full name above its buttons (wrapping, never cut), its short name held on the map at
 *        the thing; „Accept this way" stands among its buttons;
 *     C  the house out of the picture: the arrow at the edge (≥ 44 px, inside the stage, never over the box or the corner buttons); a
 *        tap — and Enter — brings the house back with its choices open, and the arrow goes;
 *     D4 a region's „Get to know": every unconquered tower of it with questions, foundation first.
 *
 * No browser found: the browser part FAILS — unless NO_BROWSER=1 (then it is skipped). SHOTS=<dir> writes PNGs.
 *   node scripts/app-wm-home-check.mjs
 */
import { build } from 'esbuild';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildOverlay, buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

const FE = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
let passed = 0;
const fails = [];
const ok = (cond, name, detail) => { if (cond) passed += 1; else fails.push(detail === undefined ? name : `${name} — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}`); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

/* -- PURE -------------------------------------------------------------------------------------------------------------------------- */
const work = mkdtempSync(join(tmpdir(), 'wm-home-'));
await build({
  stdin: {
    contents: [
      `export { wholeOf, trainingOf } from '${FE}/src/app/cogita/worldmap/model/advice';`,
      `export { buildModelWorld, ROOT } from '${FE}/src/app/cogita/worldmap/model/world';`,
      `export { plan } from '${FE}/src/app/cogita/worldmap/wmPlan';`,
      `export { stateOf } from '${FE}/src/app/cogita/worldmap/wmState';`,
      `export { readWorld } from '${FE}/src/app/cogita/worldmap/wmGraph';`,
      `export { linesOf } from '${FE}/src/app/cogita/worldmap/wmLines';`,
      `export { chemiaShaped, fakeLearner } from '${FE}/src/app/cogita/worldmap/wmFixtures';`,
      `export { readWays, waysValue, wayOfNav, navOfWay, wayDiffers } from '${FE}/src/app/cogita/worldmap/wmWays';`,
      `export { mapPalette, contrast } from '${FE}/src/app/cogita/worldmap/wmDaylight';`
    ].join('\n'),
    resolveDir: FE, loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'home.mjs'), logLevel: 'error',
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }
});
const M = await import(pathToFileURL(join(work, 'home.mjs')).href);

/* D1 — a region with sub-regions: R = R1 (a, b) + R2 (c, d, f); S (e) beside it. a is conquered, f has no questions. */
{
  const T = (id, needs, groups = [`g:${id}`]) => ({ id, needs, groups });
  const world = M.buildModelWorld({
    towers: [T('a', []), T('b', ['a']), T('d', ['a']), T('c', ['b']), T('e', []), T('f', ['c'], [])],
    regions: [{ key: 'R', parent: null, towers: ['a', 'b', 'c', 'd', 'f'] }, { key: 'R1', parent: 'R', towers: ['a', 'b'] }, { key: 'R2', parent: 'R', towers: ['c', 'd', 'f'] }, { key: 'S', parent: null, towers: ['e'] }]
  });
  const st = (won) => ({ towers: new Map(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => [id, { conquered: won.includes(id) }])) });
  const w = M.wholeOf(world, st(['a']), 'R');
  same(w.towers, ['b', 'd', 'c'], 'D1 a region learned whole: every unconquered tower of it and its sub-regions, foundation first (depth, then the order)');
  ok(w.to === null && w.region === 'R' && w.effort === 3 && w.paths.size === 3, 'D1 no rank aimed at; the effort of those towers; each with its paths', w);
  same(M.wholeOf(world, st(['a', 'b', 'c', 'd']), 'R').towers, [], 'D1 a conquered region: nothing left (the tower without questions never counts)');
  same(M.wholeOf(world, st([]), 'R2').towers, ['d', 'c'], 'D1 a sub-region alone: only its own towers');
  same(M.wholeOf(world, st([]), 'nowhere').towers, [], 'D1 an unknown region: nothing');
}

/* D2 — the planner with `all` on the 86-tower world (the first 30 % of the order known). */
{
  const chem = M.chemiaShaped({ hints: true });
  const world = M.readWorld(chem.world);
  const lines = M.linesOf(world, chem.world.flows);
  const known = world.order.slice(0, Math.round(world.order.length * 0.3));
  const state = M.stateOf(world, lines, M.fakeLearner({ knowness: {}, levels: Object.fromEntries(known.map((id) => [id, 2])) }), { levels: 2, knownShare: 0.8 });
  const open = world.order.filter((id) => state.places.get(id)?.conquered === false);
  /* four towers far apart in the order, foundation first, and one already conquered among them */
  const pick = [open[2], open[Math.floor(open.length / 3)], open[Math.floor(open.length / 2)], open[open.length - 3]].filter((x, i, a) => x !== undefined && a.indexOf(x) === i);
  const won = known[known.length - 1];
  const all = [won, ...pick];
  const target = pick[pick.length - 1];
  const with_ = M.plan(state, target, { all });
  const without = M.plan(state, target);
  ok(pick.every((id) => with_.places.includes(id)), 'D2 with `all`: every tower of it is conquered on the way', { pick, places: with_.places });
  ok(!with_.places.includes(won), 'D2 a conquered tower of `all` is not planned again', { won, places: with_.places });
  const base = (id) => [...world.base(id)];
  const at = new Map(with_.places.map((id, i) => [id, i]));
  const late = with_.places.filter((id) => base(id).some((b) => at.has(b) && at.get(b) > at.get(id)));
  ok(late.length === 0, 'D2 each tower comes after the towers it stands on', late);
  ok(with_.places[with_.places.length - 1] === target || with_.places.includes(target), 'D2 the target is on the way', with_.places.slice(-3));
  ok(pick.slice(0, -1).some((id) => !without.places.includes(id)), 'D2 without `all` the way only leads to the target (the others are not all on it)', { without: without.places.length, with: with_.places.length });
  ok(with_.steps.length >= without.steps.length, 'D2 the whole way has at least the steps of the target\'s way', { with: with_.steps.length, without: without.steps.length });
}

/* D3 — a saved way keeps `all`. */
{
  const nav = { target: 't', choices: new Map([['p', 's']]), all: ['a', 'b', 't'] };
  const w = M.wayOfNav(nav, 100);
  same(w.all, ['a', 'b', 't'], 'D3 a running way saved: its `all` kept');
  same(M.readWays(M.waysValue([w]))[0].all, ['a', 'b', 't'], 'D3 what is kept reads back with `all`');
  same(M.navOfWay(w).all, ['a', 'b', 't'], 'D3 the saved way runs again with `all`');
  ok(!M.wayDiffers(w, nav) && M.wayDiffers(w, { ...nav, all: ['a', 't'] }) && M.wayDiffers(w, { target: 't', choices: nav.choices }), 'D3 another `all` (or none) is another way');
  same(M.readWays(M.waysValue([M.wayOfNav({ target: 'x', choices: new Map() }, 5)]))[0].all, undefined, 'D3 a way without `all` stays without it');
}

/* B1 — the red, its dark edge and its white halo against every ground of every light. */
{
  const css = readFileSync(join(FE, 'src/app/cogita/worldmap/regions/regions.css'), 'utf8');
  const hex = (name) => { const m = css.match(new RegExp(`${name}:\\s*#([0-9a-fA-F]{6})`)); return m === null ? null : [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); };
  const red = hex('--rg-blink-red'), edge = hex('--rg-blink-edge'), halo = hex('--rg-blink-halo');
  ok(red !== null && edge !== null && halo !== null, 'B1 the red, its edge and its halo are set in regions.css', { red, edge, halo });
  if (red !== null && edge !== null && halo !== null) {
    ok(M.contrast(red, edge) >= 4 && M.contrast(edge, halo) >= 4, `B1 red against its dark edge ${M.contrast(red, edge).toFixed(2)}:1, the edge against the white halo ${M.contrast(edge, halo).toFixed(2)}:1 (≥ 4)`);
    const lights = [...Array.from({ length: 24 }, (_, h) => ['day', h]), ['light', 12], ['dark', 12]];
    let worst = { k: Infinity, at: '' };
    for (const [l, h] of lights) {
      const pal = M.mapPalette(l, h);
      for (const g of ['land', 'sand', 'water', 'tree', 'floor']) {
        const c = pal[g];
        if (!Array.isArray(c)) continue;
        const k = Math.max(M.contrast(edge, c), M.contrast(halo, c));
        if (k < worst.k) worst = { k, at: `${l}${l === 'day' ? ` ${h}:00` : ''} ${g}` };
      }
    }
    ok(worst.k >= 3, `B1 the trace stands out on every ground in every light (edge or halo; weakest ${worst.k.toFixed(2)}:1 at ${worst.at}; ≥ 3)`);
    const moves = readFileSync(join(FE, 'src/app/ui/moves.css'), 'utf8');
    const low = Number((/@keyframes mo-glow \{ from \{ opacity: ([0-9.]+);/.exec(moves) ?? [])[1] ?? NaN);
    const mix = red.map((c, i) => c * low + edge[i] * (1 - low));
    const [r, g, bl] = mix.map((c) => c / 255), mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn;
    const hue = d === 0 ? 0 : mx === r ? (60 * ((g - bl) / d) + 360) % 360 : mx === g ? 60 * ((bl - r) / d) + 120 : 60 * ((r - g) / d) + 240;
    const sat = mx + mn === 0 ? 0 : d / (1 - Math.abs(mx + mn - 1));
    ok(low >= 0.6 && (hue <= 20 || hue >= 340) && sat >= 0.6, `B1 at its low point (${low * 100} % over the edge) the core is still red: rgb(${mix.map((c) => Math.round(c)).join(', ')}), hue ${hue.toFixed(0)}°, saturation ${sat.toFixed(2)}`);
  }
}
rmSync(work, { recursive: true, force: true });
console.log(`pure: ${passed} passed, ${fails.length} failed`);

/* -- IN A REAL BROWSER ------------------------------------------------------------------------------------------------------------- */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('SKIP the browser part of app-wm-home-check: no browser found (NO_BROWSER=1)');
  else fails.push('no Edge/Chrome found: install one, set BROWSER_EXE, or run with NO_BROWSER=1 to skip the browser part');
} else {
  const SHOTS = process.env.SHOTS ?? null;
  if (SHOTS !== null) mkdirSync(SHOTS, { recursive: true });
  const outO = mkdtempSync(join(tmpdir(), 'wm-home-ov-')), outW = mkdtempSync(join(tmpdir(), 'wm-home-way-'));
  const overlay = await buildOverlay(outO);
  const pre = `(function(){try{localStorage.removeItem("cg-wm-power");}catch(e){}window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const wayPage = await buildPage(outW, 'way', `${FE}/scripts/harness/way.tsx`, { alias: [[/worksheet\/LayerLinks$/, `${FE}/scripts/harness/stubLayers.ts`]], pre, body: 'margin:0;padding:0' });
  const J = async (b, expr) => JSON.parse((await b.eval(`JSON.stringify(${expr})`)) ?? 'null');
  const R = (sel) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; })()`;
  const RAF = `(() => { if (!window.__rafN) { window.__rafN = { n: 0 }; const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.__rafN.n += 1; return o(f); }; } return 1; })()`;
  /* frames at rest: first let the map settle from loading (software GL is slow: its last flight and the one sharp frame after it
     can come late), up to 10 s until a whole second passes without a frame; then count. */
  const frames = async (b, ms) => {
    await b.eval(RAF);
    for (let i = 0; i < 10; i += 1) { await b.eval('window.__rafN.n = 0'); await b.sleep(1000); if ((await b.eval('window.__rafN.n')) === 0) break; }
    await b.eval('window.__rafN.n = 0'); await b.sleep(ms); return b.eval('window.__rafN.n');
  };
  /* a box follows its thing while the camera glides: press it once it stands still (the same place twice, 200 ms apart)
     and the camera has arrived (2026-12-26: under load two software-GL frames lie further apart than that) */
  const still = async (b, sel) => {
    let was = null;
    for (let i = 0; i < 40; i += 1) {
      const r = await b.eval(`window.__m3?.busy?.() === true`) ? null : await b.eval(R(sel));
      if (r !== null && was !== null && Math.abs(r.l - was.l) < 0.5 && Math.abs(r.t - was.t) < 0.5) return true;
      was = r;
      await b.sleep(200);
    }
    return false;
  };
  const press = async (b, sel, touch) => {
    await still(b, sel);
    const r = await b.eval(R(sel));
    if (r === null) return false;
    const x = r.l + r.w / 2, y = r.t + r.h / 2;
    if (touch) { await b.touch('touchStart', [[x, y]]); await b.sleep(50); await b.touch('touchEnd', []); } else await b.click(x, y);
    return true;
  };
  const enter = async (b) => { await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); };
  const BLINK = `(() => { const e = document.querySelector('[data-rg-blink]'); if (!e) return null; const line = e.querySelector('.rg-blink-line'), halo = e.querySelector('.rg-blink-halo'), cs = getComputedStyle(line); return { key: e.dataset.rgBlink, home: e.dataset.rgBlinkHome, shown: e.dataset.rgBlinkShown ?? '', anim: cs.animationName, dur: cs.animationDuration, iter: cs.animationIterationCount, dir: cs.animationDirection, opacity: cs.opacity, d: (line.getAttribute('d') ?? '').length, same: line.getAttribute('d') === halo.getAttribute('d'), red: getComputedStyle(line).stroke, halo: getComputedStyle(halo).stroke, haloOn: halo.getAnimations().length, svgOn: e.querySelector('svg').getAnimations().length }; })()`;
  /* the 44 px are measured as laid out (offsetWidth/Height): the box may still be growing (M2 scales it) */
  const HOUSE = `(() => { const b = document.querySelector('[data-rg-house]'); if (!b) return null; const tiles = [...b.querySelectorAll('[data-rg-home-choice]')]; return { kinds: tiles.map((e) => e.dataset.rgHomeChoice), to: tiles.map((e) => e.dataset.rgHomeTo), filled: tiles.filter((e) => !e.classList.contains('wk-btn-line')).length, subs: tiles.map((e) => e.querySelector('.rg-tile-sub')?.textContent ?? ''), titled: tiles.filter((e) => e.hasAttribute('title')).length, cut: tiles.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).length, stacked: tiles.every((e, i) => i === 0 || e.getBoundingClientRect().top >= tiles[i - 1].getBoundingClientRect().bottom - 1) && tiles.every((e) => e.getBoundingClientRect().width >= b.querySelector('.rg-box-tiles').getBoundingClientRect().width - 2), line: !!b.querySelector('[data-rg-box-line]'), rows: b.querySelectorAll('.rg-box-rows, [data-world-home-ways], .rg-row:not([data-rg-home-more]), .rg-box-list').length, other: [...b.querySelectorAll('.wk-above-actions > button')].filter((e) => !e.dataset.rgHomeChoice).length, small: tiles.filter((e) => e.offsetWidth < 44 || e.offsetHeight < 44).length }; })()`;
  let b = null;
  const shot = async (name) => { if (SHOTS !== null) await b.shot(join(SHOTS, `${name}.png`)); };
  const openOv = async (query, w, h, touch, motion = 'full') => {
    await b.size(w, h, touch);
    await b.open('blank=1', 300);
    await b.eval(`(() => { try { localStorage.setItem('rc-motion', ${JSON.stringify(motion)}); } catch (e) {} return 1; })()`);
    await b.open(query, 900);
    const up = await b.until(`!!(window.__h && window.__h.map && window.__h.map.current && document.querySelector('.rg-stage') && document.querySelector('canvas') && window.__h.model && window.__h.model.ready)`, 20000);
    await b.sleep(3000);
    const err = await b.eval(`document.getElementById('err')?.textContent ?? null`);
    if (err) fails.push(`${query}: the page broke: ${err.slice(0, 400)}`);
    return up && !err;
  };
  const openHouse = async (touch) => {
    if (await b.eval(`!!document.querySelector('[data-rg-house]')`)) return true;
    if (!(await press(b, '[data-rg-next-invite]', touch))) return false;
    const up = await b.until(`!!document.querySelector('[data-rg-house] [data-rg-home-choice]')`, 4000);
    /* the box grows (M2) and the camera may glide once to make room for it: press its tiles where they stand then */
    await b.sleep(1300);
    return up;
  };
  try {
    b = await launch({ page: overlay, width: 1280, height: 800 });
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      for (const light of ['day', 'dark']) {
        const tag = `${w}x${h} ${light}`;
        if (!(await openOv(`w=hubs&light=${light}`, w, h, touch))) { fails.push(`${tag}: page not ready`); continue; }
        /* B — the house blinks, the map stands still */
        const inv = await J(b, `({ next: document.querySelector('.rg-stage').dataset.rgNext, invite: !!document.querySelector('[data-rg-next-invite]') })`);
        ok(inv.next === 'start' && inv.invite, `${tag}: B no way runs — the invitation stands at the house`, inv);
        const bl = await J(b, BLINK);
        ok(bl !== null && bl.home === '1' && bl.key.startsWith('ring:'), `${tag}: B the house blinks (a ring at its foot)`, bl);
        ok(bl !== null && bl.anim === 'mo-glow' && bl.dur === '0.6s' && bl.iter === 'infinite' && bl.dir === 'alternate' && bl.haloOn === 0 && bl.svgOn === 0, `${tag}: B its red core blinks by W8 (.mo-glow, 0.6 s each way, alternate, endless); edge and halo stay`, bl);
        ok(bl !== null && bl.shown === '1' && bl.d > 20 && bl.same && bl.red === 'rgb(255, 26, 46)' && bl.halo === 'rgb(255, 255, 255)', `${tag}: B the ring is drawn — red, with its dark edge and white halo`, bl);
        const kf = await J(b, `(() => { const r = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch (e) { return []; } }).find((x) => x.type === 7 && x.name === 'mo-glow'); return r ? [...r.cssRules].map((k) => [k.keyText, k.style.opacity]) : null; })()`);
        same(kf, [['0%', '0.6'], ['100%', '1']], `${tag}: B from 60 % to 100 % (red leads in every phase)`);
        const fr = await frames(b, 2000);
        const busy = await b.eval(`window.__m3?.busy?.() === true`);
        ok(fr === 0 && !busy, `${tag}: B while it blinks the map draws no frame (${fr} in 2 s, 3D busy ${busy})`);
        await shot(`home-blink-${w}x${h}-${light}`);
        /* A — the house's choices */
        ok(await openHouse(touch), `${tag}: A the invitation opens the house`);
        const hb = await J(b, HOUSE);
        const order = ['learn', 'listen', 'lab', 'repeat'];
        /* 2026-12-26 (owner: "it is enough to show the two things") — learn and listen; the laboratory only where one of them has nothing.
           2026-12-27 (owner) — and the repetition as its own choice, while something is due */
        ok(hb !== null && hb.kinds.length >= 1 && hb.kinds.filter((k) => k !== 'repeat').length <= 2 && hb.kinds.every((k, i) => i === 0 || order.indexOf(k) > order.indexOf(hb.kinds[i - 1])), `${tag}: A the house holds at most two choices, learn · listen, and the repetition last (${hb?.kinds.join(' · ')})`, hb);
        ok(hb !== null && hb.filled === 1 && hb.subs.every((s) => s.length > 0) && hb.small === 0, `${tag}: A one choice is the house's own pick (filled), each names its thing, each at least 44 px`, hb);
        ok(hb !== null && !hb.line && hb.rows === 0 && hb.other === 0 && hb.titled === 0, `${tag}: A no text line, no lists, no other buttons, no native tooltip`, hb);
        ok(hb !== null && hb.stacked && hb.cut === 0, `${tag}: A the parts stand one under the other at full width, nothing cut`, hb);
        const blOpen = await J(b, BLINK);
        ok(blOpen === null, `${tag}: B with its box open the house does not blink`, blOpen);
        await shot(`home-house-${w}x${h}-${light}`);
        /* 2026-12-26 (owner) — the button at the top: everything possible now, in groups, an empty one left out; again: the two */
        ok(await press(b, '[data-rg-home-more]', touch), `${tag}: A3 the button at the top can be pressed`);
        await b.sleep(900);
        const all = await J(b, `(() => { const x = document.querySelector('[data-rg-house]'), list = x?.querySelector('[data-rg-home-all]'), st = document.querySelector('.rg-stage').getBoundingClientRect(), r = x.getBoundingClientRect(); if (!list) return null; const gs = [...list.querySelectorAll('[data-rg-home-group]')]; const btn = x.querySelector('[data-rg-home-more]'); return { groups: gs.map((g) => [g.dataset.rgHomeGroup, g.querySelectorAll('button').length, g.querySelector('h4').textContent]), open: btn.getAttribute('aria-expanded'), first: btn.getBoundingClientRect().top < list.getBoundingClientRect().top, small: [...x.querySelectorAll('button')].filter((e) => e.offsetWidth < 44 || e.offsetHeight < 44).length, wide: list.scrollWidth - list.clientWidth, out: [r.left < st.left - 1, r.right > st.right + 1, r.top < st.top - 1, r.bottom > st.bottom + 1], twice: (() => { const to = [...list.querySelectorAll('[data-rg-home-to]')].map((e) => e.dataset.rgHomeTo); return to.length - new Set(to).size; })() }; })()`);
        const groupOrder = ['learn', 'listen', 'labs', 'repeat']; // 2026-12-26 08:55 (owner): "learn, listen, after that the laboratory and the repetition"
        ok(all !== null && all.open === 'true' && all.first && all.groups.length >= 2 && all.groups.every(([k, n, w1], i) => n > 0 && w1 !== '' && (i === 0 || groupOrder.indexOf(k) > groupOrder.indexOf(all.groups[i - 1][0]))), `${tag}: A3 everything possible now in groups, none empty (${all?.groups.map((g) => `${g[0]} ${g[1]}`).join(' · ')})`, all);
        ok(all !== null && all.small === 0 && all.wide <= 1 && all.out.every((x) => !x) && all.twice === 0, `${tag}: A3 each at least 44 px, nothing twice, the box inside the map`, all);
        await shot(`home-all-${w}x${h}-${light}`);
        await press(b, '[data-rg-home-more]', touch);
        await b.sleep(700);
        same((await J(b, HOUSE))?.kinds, hb?.kinds, `${tag}: A3 pressed again: the two`);
        if (light === 'dark') continue;
        /* each choice in one tap (the page again for each) */
        for (const [i, kind] of (hb?.kinds ?? []).entries()) {
          if (i > 0) { if (!(await openOv(`w=hubs&light=${light}`, w, h, touch))) { fails.push(`${tag}: page not ready`); break; } ok(await openHouse(touch), `${tag}: A the house opens again`); }
          await b.eval(`(() => { delete window.__h.tapped; delete window.__h.trained; return 1; })()`);
          const to = await b.eval(`document.querySelector('[data-rg-home-choice=${kind}]')?.dataset.rgHomeTo ?? ''`);
          const useKeys = kind === 'learn' && !touch;
          if (useKeys) { await b.eval(`document.querySelector('[data-rg-home-choice=learn]').focus()`); await b.sleep(100); await enter(b); } else ok(await press(b, `[data-rg-home-choice=${kind}]`, touch), `${tag}: A ${kind} can be pressed`);
          await b.sleep(1600);
          const after = await J(b, `({ house: !!document.querySelector('[data-rg-house]'), open: document.querySelector('.rg-stage').dataset.rgOpen ?? '', tapped: window.__h.tapped ?? null, trained: window.__h.trained ?? null, duel: !!document.querySelector('.rg-duel, .rg-run') })`);
          const led = kind === 'learn' ? (to.startsWith('place:') ? after.tapped === to.slice(6) : after.tapped !== null) || (Array.isArray(after.trained) && after.trained.length > 0) || after.duel
            : kind === 'repeat' ? after.duel : after.open === to;
          ok(!after.house && led, `${tag}: A „${kind}"${useKeys ? ' (Enter)' : ''} leads there in one go (${to} → ${after.open || after.tapped || (after.trained ? `trained ${after.trained.length}` : '') || (after.duel ? 'the arena' : '?')})`, { to, after });
        }
        /* C — the house out of the picture: the arrow at the edge */
        if (!(await openOv(`w=hubs&light=${light}`, w, h, touch))) { fails.push(`${tag}: page not ready`); continue; }
        const leaves = await J(b, `window.__h.d.nodes.filter((r) => r.children.length === 0 && r.towers.length >= 2).map((r) => r.key).reverse()`);
        let edge = null;
        for (const k of leaves.slice(0, 6)) {
          await b.eval(`window.__h.map.current.show('region', ${JSON.stringify(k)})`);
          await b.sleep(2200);
          await b.key('Escape');
          await b.sleep(900);
          edge = await J(b, `(() => { const e = document.querySelector('[data-rg-home-edge]'); if (!e || e.dataset.rgHomeEdge !== 'on') return null; const r = e.getBoundingClientRect(), s = document.querySelector('.rg-stage').getBoundingClientRect(); const over = [...document.querySelectorAll('.rg-stage > .rg-box, .rg-stage > .rg-ring, .rg-stage > .rg-help, .rg-stage > .rg-under')].some((o) => { const q = o.getBoundingClientRect(); return q.width > 0 && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }); return { w: r.width, h: r.height, inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1, over, a: getComputedStyle(e).getPropertyValue('--rg-he-a'), label: e.getAttribute('aria-label'), tab: e.tabIndex, home: !!window.__h.map.current.spot('home', '') }; })()`);
          if (edge !== null) break;
        }
        ok(edge !== null, `${tag}: C the house out of the picture — the arrow stands at the edge`, edge);
        if (edge !== null) {
          ok(edge.w >= 44 && edge.h >= 44 && edge.inside && !edge.over && edge.label !== '' && edge.tab === 0 && !edge.home, `${tag}: C it is ≥ 44 px, inside the stage, over nothing, named, reachable by Tab`, edge);
          await shot(`home-edge-${w}x${h}-${light}`);
          if (touch) ok(await press(b, '[data-rg-home-edge]', touch), `${tag}: C the arrow can be tapped`);
          else { await b.eval(`document.querySelector('[data-rg-home-edge]').focus()`); await b.sleep(80); ok(await b.eval(`document.activeElement?.dataset?.rgHomeEdge === 'on'`), `${tag}: C the arrow takes the focus`); await enter(b); }
          await b.until(`document.querySelector('.rg-stage').dataset.rgOpen === 'start'`, 4000);
          await b.sleep(2600);
          const back = await J(b, `({ open: document.querySelector('.rg-stage').dataset.rgOpen, home: !!window.__h.map.current.spot('home', ''), edge: document.querySelector('[data-rg-home-edge]')?.dataset.rgHomeEdge ?? 'none', tiles: document.querySelectorAll('[data-rg-house] [data-rg-home-choice]').length })`);
          ok(back.open === 'start' && back.home && back.edge !== 'on' && back.tiles >= 1, `${tag}: C ${touch ? 'a tap' : 'Enter'} brings the house back with its choices open; the arrow goes`, back);
        }
        /* D4 — a region's „Get to know": the whole region */
        if (!(await openOv(`w=hubs&light=${light}`, w, h, touch))) { fails.push(`${tag}: page not ready`); continue; }
        const reg = await J(b, `(() => { const m = window.__h.model, st = m.state, mw = m.world; const nodes = window.__h.d.nodes.filter((r) => mw.regions.has(r.key)); const want = (k) => mw.regions.get(k).towers.filter((id) => st.towers.get(id)?.conquered !== true && (mw.towers.get(id)?.groups.length ?? 0) > 0); const r = nodes.filter((x) => x.children.length > 0).find((x) => want(x.key).length >= 3) ?? nodes.find((x) => want(x.key).length >= 3); return r ? { key: r.key, want: want(r.key), kids: r.children.length } : null; })()`);
        ok(reg !== null, `${tag}: D4 the world has a region with unconquered towers`, reg);
        if (reg !== null) {
          await b.eval(`(() => { delete window.__h.trained; window.__h.map.current.show('region', ${JSON.stringify(reg.key)}); return 1; })()`);
          await b.until(`!!document.querySelector('[data-rg-region-box] [data-rg-train]')`, 6000);
          await b.sleep(1200);
          ok(await press(b, '[data-rg-region-box] [data-rg-train]', touch), `${tag}: D4 the region's „Get to know" can be pressed`);
          await b.sleep(800);
          const tr = await J(b, `window.__h.trained ?? null`);
          const deep = await J(b, `(() => { const mw = window.__h.model.world, o = mw.order; const t = window.__h.trained ?? []; return t.every((id, i) => i === 0 || (mw.towers.get(t[i - 1]).depth < mw.towers.get(id).depth) || (mw.towers.get(t[i - 1]).depth === mw.towers.get(id).depth && o.indexOf(t[i - 1]) < o.indexOf(id))); })()`);
          ok(Array.isArray(tr) && tr.length === reg.want.length && reg.want.every((id) => tr.includes(id)), `${tag}: D4 „Get to know" ${reg.key}${reg.kids > 0 ? ` (${reg.kids} sub-regions)` : ''}: all ${reg.want.length} unconquered towers (got ${tr?.length ?? 0})`, { want: reg.want, got: tr });
          ok(deep, `${tag}: D4 foundation first (depth, then the world's order)`);
        }
      }
    }
    /* A — at 360×640 the stacked house still holds (inside the stage, nothing cut) */
    if (await openOv('w=hubs&light=day', 360, 640, true)) {
      ok(await openHouse(true), '360x640: A the invitation opens the house');
      const hb = await J(b, HOUSE);
      const fit = await J(b, `(() => { const x = document.querySelector('[data-rg-house]').getBoundingClientRect(), s = document.querySelector('.rg-stage').getBoundingClientRect(); return x.left >= s.left - 1 && x.right <= s.right + 1 && x.top >= s.top - 1 && x.bottom <= s.bottom + 1; })()`);
      ok(hb !== null && hb.stacked && hb.cut === 0 && hb.small === 0 && fit, `360x640: A the house holds — ${hb?.kinds.join(' · ')} stacked, nothing cut, ≥ 44 px, inside the stage`, hb);
      await shot('start-360x640-day');
    } else fails.push('360x640: page not ready');
    /* B — reduced and off: steady */
    for (const motion of ['reduced', 'off']) {
      if (!(await openOv('w=hubs', 1280, 800, false, motion))) { fails.push(`${motion}: page not ready`); continue; }
      const bl = await J(b, BLINK);
      ok(bl !== null && bl.anim === 'none' && bl.opacity === '1', `B Animacje „${motion}": the house is steady red, fully there`, bl);
    }
    await b.close();
    b = null;
    /* B — a running way: its step blinks, not the house */
    b = await launch({ page: wayPage, width: 1280, height: 800 });
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      for (const light of ['day', 'dark']) {
        const tag = `way ${w}x${h} ${light}`;
        await b.size(w, h, touch);
        await b.open(`way=deep&light=${light}`, 1500);
        const up = await b.until(`!!document.querySelector('[data-rg-map]') && !!window.__h && typeof window.__h.deep === 'string' && window.__h.deep !== '' && !!window.__h.tt`, 20000);
        if (!up) { fails.push(`${tag}: page not ready`); continue; }
        await b.sleep(5000);
        const first = await b.eval(`window.__h.tt.upcoming[0]`);
        const bl = await J(b, BLINK);
        /* 2026-12-27 (the owner: "when I select the path, itself should be shown"): a travel step is its path and the ring at the tower it leads to. */
        ok(bl !== null && bl.home === '' && bl.key.startsWith(first.startsWith('travel') ? 'path:' : 'ring:') && bl.key.includes('ring:'), `${tag}: B the way's next step blinks (${first} → ${bl?.key})`, bl);
        ok(await b.eval(`!document.querySelector('[data-rg-next-invite]') && document.querySelectorAll('[data-rg-blink]').length === 1`), `${tag}: B one thing blinks; no invitation over the map`);
        const fr = await frames(b, 2000);
        ok(fr === 0, `${tag}: B while the step blinks the map draws no frame (${fr} in 2 s)`);
        await shot(`way-step-${w}x${h}-${light}`);
      }
    }
    /* B2 — a picked step blinks and names itself (a story step and a tower step; the world with story lines) */
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      for (const light of ['day', 'dark']) {
        const tag = `pick ${w}x${h} ${light}`;
        await b.size(w, h, touch);
        await b.open(`way=deep&w=hubs&light=${light}`, 1500);
        if (!(await b.until(`!!document.querySelector('[data-rg-map]') && !!window.__h && typeof window.__h.deep === 'string' && window.__h.deep !== '' && !!window.__h.tt`, 20000))) { fails.push(`${tag}: page not ready`); continue; }
        await b.sleep(3500);
        const story = await J(b, `Object.keys(window.__h.names).find((id) => window.__h.planOf(id).slice(1).some((k) => k.startsWith('travel:'))) ?? null`);
        ok(story !== null, `${tag}: B2 a way with a story step exists`, story);
        if (story === null) continue;
        await b.eval(`window.__h.lead(${JSON.stringify(story)})`);
        await b.sleep(2500);
        for (const kind of ['travel', 'run']) {
          const key = await J(b, `[...document.querySelectorAll('[data-world-way-show]')].map((e) => e.dataset.worldWayShow).find((k) => k.startsWith('${kind}:')) ?? null`);
          ok(key !== null, `${tag}: B2 the strip has a ${kind} step`, key);
          if (key === null) continue;
          await b.eval(`document.querySelector('[data-world-way-show=${JSON.stringify(key)}]').scrollIntoView({ inline: 'center' })`);
          await b.sleep(300);
          ok(await press(b, `[data-world-way-show=${JSON.stringify(key)}]`, touch), `${tag}: B2 the ${kind} step can be picked`);
          await b.until(`document.querySelector('[data-world-picked-name]')?.dataset.worldPickedName === ${JSON.stringify(key)}`, 4000);
          await b.sleep(2500);
          const got = await J(b, `(() => { const bl = document.querySelector('[data-rg-blink]'), nm = document.querySelector('[data-world-picked-name]'), chip = document.querySelector('[data-rg-name-chip="pick"]'), acc = document.querySelector('[data-world-picked] [data-world-way-home]'); const r = (e) => e === null ? null : e.getBoundingClientRect(), st = r(document.querySelector('.rg-stage')), c = r(chip); return { picked: window.__h.picked, blink: bl?.dataset.rgBlink ?? null, blinks: document.querySelectorAll('[data-rg-blink]').length, name: nm?.textContent ?? '', nameCut: nm === null ? true : nm.scrollWidth > nm.clientWidth + 1, chip: chip?.textContent ?? '', chipOn: c !== null && st !== null && c.width > 0 && c.left >= st.left - 1 && c.right <= st.right + 1 && c.top >= st.top - 1, accept: acc?.textContent ?? '' }; })()`);
          ok(got.picked === key && got.blinks === 1 && got.blink?.startsWith(kind === 'travel' ? 'path:' : 'ring:') === true && got.blink.includes('ring:'), `${tag}: B2 the picked ${kind} step is what blinks (${got.blink})`, { got, key });
          ok(got.name.length > 8 && !got.nameCut, `${tag}: B2 its kind and full name above its buttons ("${got.name}")`, got);
          ok(got.chip.length > 0 && got.chipOn, `${tag}: B2 its name held on the map at the thing ("${got.chip}")`, got);
          ok(/Przyjmij|Accept|übernehmen/.test(got.accept), `${tag}: B2 „Accept this way" among its buttons ("${got.accept}")`, got);
          if (SHOTS !== null) {
            for (const [phase, ms] of [['low', 0], ['high', 600]]) {
              await b.eval(`(() => { for (const el of document.querySelectorAll('.rg-blink *')) for (const a of el.getAnimations()) { a.pause(); a.currentTime = ${ms}; } return 1; })()`);
              await b.sleep(150);
              await shot(`pick-${kind}-${phase}-${w}x${h}-${light}`);
            }
          }
          await b.key('Escape');
          await b.sleep(400);
        }
      }
    }
    /* A2 — accepted ways in Start: the best leads Learn, two more as rows under it; a row opens its way at its next step */
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      for (const light of ['day', 'dark']) {
        const tag = `accepted ${w}x${h} ${light}`;
        await b.size(w, h, touch);
        await b.open(`saved=deep,p59,p63&w=hubs&seed=0.6&light=${light}`, 1500);
        if (!(await b.until(`!!document.querySelector('[data-rg-map]') && !!window.__h && typeof window.__h.deep === 'string' && window.__h.deep !== '' && window.__h.ways().length === 3`, 20000))) { fails.push(`${tag}: page not ready`); continue; }
        await b.sleep(3500);
        ok(await openHouse(touch), `${tag}: A2 the invitation opens the house`);
        /* 2026-12-26 — the other accepted ways stand under "To learn" of the unfolded house */
        await press(b, '[data-rg-home-more]', touch);
        await b.sleep(900);
        const hb = await J(b, `(() => { const x = document.querySelector('[data-rg-house]'); if (!x) return null; const all = [...x.querySelectorAll('[data-rg-home-group=learn] :is([data-rg-home-choice], [data-rg-home-sub])')]; return { order: all.map((e) => e.dataset.rgHomeChoice ?? 'way:' + e.dataset.rgHomeSub), learn: x.querySelector('[data-rg-home-choice=learn]')?.textContent ?? '', says: x.querySelector('[data-rg-home-choice=learn]')?.dataset.rgHomeSays ?? '', subs: [...x.querySelectorAll('[data-rg-home-sub]')].map((e) => ({ target: e.dataset.rgHomeSub, text: e.textContent, left: e.getBoundingClientRect().left })), learnLeft: x.querySelector('[data-rg-home-choice=learn]')?.getBoundingClientRect().left ?? 0, titled: all.filter((e) => e.hasAttribute('title')).length, cut: all.filter((e) => e.scrollWidth > e.clientWidth + 1).length }; })()`);
        ok(hb !== null && hb.says === 'way' && !/dalej|next|Nächstes/.test(hb.learn), `${tag}: A2 the best accepted way leads Learn: only its goal, nothing of the road ("${hb?.learn}")`, hb);
        ok(hb !== null && hb.subs.length === 2 && hb.order[0] === 'learn' && hb.order[1].startsWith('way:') && hb.order[2].startsWith('way:') && hb.subs.every((x) => x.left > hb.learnLeft + 4), `${tag}: A2 two more accepted ways stand as rows under Learn (${hb?.order.join(' · ')})`, hb);
        ok(hb !== null && hb.titled === 0 && hb.cut === 0, `${tag}: A2 full text, no native tooltip`, hb);
        await shot(`start-accepted-${w}x${h}-${light}`);
        if (light === 'dark' || hb === null || hb.subs.length === 0) continue;
        const target = hb.subs[0].target;
        ok(await press(b, `[data-rg-home-sub=${JSON.stringify(target)}]`, touch), `${tag}: A2 the row of ${target} can be pressed`);
        await b.sleep(1500);
        const after = await J(b, `({ target: window.__h.nav()?.target ?? null, sheet: window.__h.sheet, house: !!document.querySelector('[data-rg-house]') })`);
        const first = await J(b, `window.__h.planOf(${JSON.stringify(target)})[0] ?? null`);
        ok(after.target === target && after.sheet === first && !after.house, `${tag}: A2 the row opens that way at its next step (${after.target} · ${after.sheet})`, { after, first });
      }
    }
    const bad = b.problems.filter((x) => !/favicon|Failed to load resource/.test(x));
    ok(bad.length === 0, 'no page errors', bad.slice(0, 3));
  } catch (e) {
    fails.push('crashed: ' + (e?.stack ?? e));
  } finally {
    if (b !== null) await b.close();
    for (const d of [outO, outW]) { try { rmSync(d, { recursive: true, force: true }); } catch { /* temp */ } }
  }
}

console.log(`${passed} passed, ${fails.length} failed`);
if (fails.length > 0) { for (const f of fails) console.log('FAIL', f); process.exit(1); }
console.log('ok app-wm-home-check');
