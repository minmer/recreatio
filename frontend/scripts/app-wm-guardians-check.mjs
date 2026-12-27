/**
 * 2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — THE GUARDIANS' AND THE PEOPLE'S PICTURE, pure parts, without a browser:
 *   1. the life over a guardian (2026-12-25, owner: dots): light red dots for what he still holds, light green for what is taken —
 *      the two colours defined once, their contrast; one row that comes closer, then 2–3 rows; the maps' canvas draws the same;
 *   1b. lives side by side (the gathered circle) give way to each other in proportion, never below FIT_MIN, never cross on one row;
 *   2. growth: a wrong answer makes him a little bigger, never more than GROW_CAP steps; 2026-12-25 (owner): white while his tower
 *      was never conquered, green … yellow … orange … red once conquered (guardianTone: how well it is known now), a continuous gradient;
 *   3. the gathering: a loose circle round the centre, nobody on another, all looking outwards, the order round the centre kept, never
 *      two starting at once, everybody there within about 3 s;
 *   4. the light on the paths follows the lanes' points (Dijkstra over the towers), straight over the ground only where no path leads;
 *   5. moments: reduced motion and a tap (skip) give the end state at once — gathered, the light arrived, gone (his tower sunk,
 *      flowers up); full motion starts on the tower; a frame allocates no new poses;
 *   6. lights fading and growth eased between inputs (GuardianTrack), at once without motion;
 *   7. the people: a bubble always, a lock only inside her story's region, close up or by the mouse; her story's region; the walkers
 *      carry their sign (no initials any more);
 *   8. from the layer: only the towers here, the 3D input carries the guardians (not in the station look) and the people's signs.
 *   9. picking: while they gather or stand gathered a guardian goes before the region names (`guardiansFirst`).
 *   10. 2026-12-26 — a guardian at EVERY tower by how close one is (nobody on the whole world, a dot, a figure), never won / won / fallen
 *      (dots, banner in his hand, full red), who comes to a chosen tower and to a chosen centre, one row of circles round a full one;
 *   11. 2026-12-26 — the knowledge circle: its angles, its order, its colours (the same in the map and in the box);
 *   12. 2026-12-26, 08:55 — to the chosen thing and back: nobody by a zoom, nobody in two places, on to the next chosen thing from where he
 *      is, home when the choice ends, never a jump; the star over the banner: gold, empty, none.
 *
 *   node scripts/app-wm-guardians-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-guardians-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as G from './map3d/m3Guardians';
export * as C from './model';
export { GuardianFrame, TRAIL_N } from './map3d/m3GuardianFrame';
export * as K from './map3d/m3Circle';
export { starOf } from './map3d/m3Banner';
export * as Cam from './map3d/m3Camera';
export { challengeNeed } from './play/challengeBox';
export { boxOver } from './regions/boxAnchor';
export { walkersOf, BADGE_R, BADGE_UP, WALKER_CARD_GAP } from './map3d/m3Walkers';
export { map3DInputOf, guardiansFor, storyHere } from './map3d/m3FromRegions';
export { APEX } from './map3d/gl/models/tower';
export { drawLights, drawRunLight, RUN_LIGHT } from './regions/rgGuardians';
export { personSpheres, personSpheresInto } from './map3d/gl/models/figure';
import { generatedWorld, fakeLearner } from './wmFixtures';
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { stateOf } from './wmState';
import { sceneOf } from './wmScene';
import { oklch } from './wmColors';
import { mapPalette } from './wmDaylight';
import { dueOf, readyNow } from './wmViews';
import { rgInputOf } from './regions/rgBuild';
import { islandOf } from './regions/rgIsland';
import { islandAnchors, islandExtent, regionLayerOf, topIndexOf, viewScene } from './regions/rgView';
import { layersOf, routesInput } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';
/** A small regions world (as the 3D check's): generated towers in a "structure: up" area tree, one story. */
export function synthetic(NP) {
  const raw = generatedWorld({ places: NP, stories: 6, seed: 5 });
  const subs = ['Gazy', 'Woda', 'Kwasy', 'Sole', 'Tlenki', 'Skały'];
  const areas = [
    { id: 'dz/nieorg', kinds: ['dziedzina'], label: 'Nieorganiczne', refs: [] },
    { id: 'dz/org', kinds: ['dziedzina'], label: 'Budowa materii', refs: [] },
    ...subs.map((name, i) => ({ id: 'dz/s' + i, kinds: ['dziedzina'], label: name, refs: [{ field: 'nad', to: 'dz/nieorg', structure: 'up' }] }))
  ];
  const entries = raw.entries.map((e) => {
    if (!/^p\\d+$/.test(e.id)) return e;
    const i = Number(e.id.slice(1));
    const cut = Math.round(NP * 2 / 3); const to = i < cut ? 'dz/s' + Math.min(5, Math.floor(i / (cut / 6))) : 'dz/org';
    return { ...e, label: 'Wieża ' + i, refs: [...e.refs, { field: 'dziedzina', to, structure: 'up' }] };
  });
  const input = { ...raw, entries: [...entries, ...areas] };
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const known = Object.fromEntries([...world.cards.keys()].slice(0, 900).map((k, i) => [k, i % 7 === 0 ? 0.6 : 3]));
  const state = stateOf(world, lines, fakeLearner({ knowness: known }), { levels: 3, knownShare: 0.8 });
  const last = Math.max(3, NP - 1);
  const layerInput = {
    hints: readMapHints({ labs: [] }),
    isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [],
    episodes: [{ id: 'ep1', name: 'Odcinek 1', parts: [{ id: 'a', name: 'A', towers: ['p1', 'p2', 'p5'] }], checkpoints: [], towers: [] }],
    labs: [], lessons: []
  };
  void last;
  const uni = routesInput(layerInput);
  const layers = layersOf({ ...uni.input, conquered: (id) => state.places.get(id)?.conquered === true });
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, layerInput.hints), islandAnchors(layersOf(uni.input)));
  const map = island.map;
  const topIndex = topIndexOf(map);
  const hue = () => [120, 140, 160];
  const looks = new Map([...map.towers.keys()].map((id) => [id, towerLook(state.places.get(id), dueOf(state, id).length)]));
  const look = (id) => looks.get(id) ?? 'new';
  const conquered = (id) => state.places.get(id)?.conquered === true;
  const extent = islandExtent(island);
  const base = sceneOf(world, lines, state, island.geometry, { placeColour: hue, lineColour: new Map(), fallback: oklch(0.5, 0.05, 250) });
  const order = new Map(world.order.map((id, i) => [id, i]));
  const view = (at, tower) => {
    const scene = viewScene(base, island, extent, lines, tower);
    const layer = regionLayerOf({
      island, lines, at, tower, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item: null, conquered, topIndex, hue, order,
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: (id) => readyNow(state, id), towerLabel: (id) => id,
      needsOf: (id) => world.places.get(id)?.needs ?? [], buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new'
    });
    return { scene, layer };
  };
  return { world, island, map, view, palette: mapPalette('light', 12) };
}
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'guardians-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'g.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'g.js')).href);
const { G, C, K, Cam, GuardianFrame } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

/* -- 1 The life over his head ------------------------------------------------------------------------------------------------------ */
/* 2026-12-25 (owner: "always there should be the dots … light green and light red … make it coherent for all") — dots, never a line
   or a bar. Before: up to 7 single lights, from 8 one line (LINE_CAP), warm ones at the right end, kept layouts. */
{
  const lum = (c) => { const f = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const R = (c) => c.map(Math.round).join(',');
  check('life: two colours, defined once — lifeColour(0) light red (a life he has), lifeColour(1) light green (taken)', R(G.lifeColour(0)) === R(G.LIFE_LEFT) && R(G.lifeColour(1)) === R(G.LIFE_TAKEN) && G.LIFE_LEFT[0] > G.LIFE_LEFT[1] && G.LIFE_TAKEN[1] > G.LIFE_TAKEN[0], `${R(G.LIFE_LEFT)} / ${R(G.LIFE_TAKEN)}`);
  const mid = G.lifeColour(0.5);
  check('life: a partly right answer between them (orange … yellow: red and green both high, blue low), cached', mid[0] > mid[2] + 60 && mid[1] > mid[2] + 40 && G.lifeColour(0.5) === mid, R(mid));
  const rr = ratio(G.LIFE_LEFT, G.LIFE_TAKEN), rd = [ratio(G.LIFE_LEFT, G.LIFE_RING_DAY), ratio(G.LIFE_TAKEN, G.LIFE_RING_DAY)], rn = [ratio(G.LIFE_LEFT, G.LIFE_RING_NIGHT), ratio(G.LIFE_TAKEN, G.LIFE_RING_NIGHT)];
  check('life: contrast — red and green differ in lightness too (≥ 1.5 : 1); each fill against its ring ≥ 4.5 : 1 by day and at night', rr >= 1.5 && [...rd, ...rn].every((x) => x >= 4.5), `red/green ${rr.toFixed(2)}, day ${rd.map((x) => x.toFixed(2)).join('/')}, night ${rn.map((x) => x.toFixed(2)).join('/')}`);
  check('life: the ring by day is dark, at night darker still (lifeRing)', R(G.lifeRing(false)) === R(G.LIFE_RING_DAY) && R(G.lifeRing(true)) === R(G.LIFE_RING_NIGHT) && lum(G.LIFE_RING_DAY) < 0.08 && lum(G.LIFE_RING_NIGHT) < lum(G.LIFE_RING_DAY));
  const g7 = G.livesGrid(7, 100, 5);
  check('life: one row while it fits (7 dots at their own pitch, the width of 6.8 pitches)', g7.rows === 1 && g7.perRow === 7 && near(g7.pitch, 5) && near(g7.w, (6 + G.LIFE_DISC) * 5), JSON.stringify(g7));
  const g12 = G.livesGrid(12, 50, 5);
  check('life: too wide — the dots come closer first (12 in 50: one row, a closer pitch, never below LIFE_PITCH_MIN)', g12.rows === 1 && g12.pitch < 5 && g12.pitch >= G.LIFE_PITCH_MIN * 5 - 1e-9 && g12.w <= 50 + 1e-9, JSON.stringify(g12));
  const g20 = G.livesGrid(20, 40, 5);
  check('life: then rows at the closest pitch, evened out (20 in 40 → 2 rows of 10), never wider than the room', g20.rows === 2 && g20.perRow === 10 && near(g20.pitch, G.LIFE_PITCH_MIN * 5) && g20.w <= 40 + 1e-9, JSON.stringify(g20));
  const g99 = G.livesGrid(99, 40, 5);
  check('life: at most three rows (LIFE_ROWS_MAX); beyond, the dots get smaller', g99.rows === G.LIFE_ROWS_MAX && g99.pitch < G.LIFE_PITCH_MIN * 5 && g99.w <= 40 + 1e-9, JSON.stringify(g99));
  check('life: none when nothing is missing', G.livesGrid(0, 40, 5).rows === 0 && G.lightsWidth(0, 5) === 0 && G.lightsTop(0, 5) === 0);
  const P = (Gd, i) => { const o = { x: 0, y: 0 }; G.lifeAt(Gd, i, o); return o; };
  const row3 = [0, 1, 2].map((i) => P(G.livesGrid(3, 100, 5), i));
  check('life: dots centred, the first (the taken ones) from the left in the bottom row', near(row3[0].x + row3[2].x, 0) && row3[0].x < row3[1].x && row3.every((p) => p.y === 0));
  check('life: rows go up, each row centred (21 in 25: 3 rows of 7)', (() => { const Gd = G.livesGrid(21, 25, 5); const a = P(Gd, 0), b = P(Gd, 6), c = P(Gd, 7), d = P(Gd, 20); return Gd.rows === 3 && near(a.x + b.x, 0) && c.y > a.y && d.y > c.y; })());
  check('life: another guardian on the same grid keeps its pitch and its dots per row (livesGridAs: one size in an arena)', (() => { const Gd = G.livesGrid(20, 40, 5), H = G.livesGridAs(Gd, 4); return H.pitch === Gd.pitch && H.perRow === Gd.perRow && H.rows === 1; })());
  const w20 = G.lightsWidth(20, 5), w7 = G.lightsWidth(7, 5);
  check('life on the map: a natural row, never wider than LIGHTS_MAX_PX — 20 questions wrap into two rows of ten; close up (larger dots) the row grows with them', w7 < w20 && w20 <= G.LIGHTS_MAX_PX && G.lightsWidth(99, 5) <= G.LIGHTS_MAX_PX && G.mapLives(20, 5).rows === 2 && G.mapLives(20, 5).perRow === 10
    && G.lightsMax(3) === G.LIGHTS_MAX_PX && near(G.lightsMax(8), G.LIGHTS_MAX_PX * 1.6) && G.mapLives(20, 8).rows === 2 && G.mapLives(20, 8).w <= G.lightsMax(8) + 1e-9, `${w7} / ${w20} px, max ${G.LIGHTS_MAX_PX}`);
  check('life on the map: a second row reaches higher (lightsTop)', G.lightsTop(20, 5) > G.lightsTop(7, 5) && G.lightsTop(7, 5) > 0);
  check('life: the light unit is readable (3 … 8 px) at any figure size, and grows with him', [0, 4, 10, 16, 40, 400].every((h, i, a) => G.lightUnit(h) >= 3 && G.lightUnit(h) <= G.LIGHT_UNIT_MAX && (i === 0 || G.lightUnit(h) >= G.lightUnit(a[i - 1]))) && G.LIGHT_UNIT_MAX === 8);
  check('life: W4 (the owner\'s change) — a turning dot grows to LIFE_PEAK at 30 % and settles back to 1, never below', [0, 0.3, 1].map(G.lifeTurnScale).map((x) => Math.round(x * 100)).join(',') === '100,140,100' && Array.from({ length: 21 }, (_, i) => G.lifeTurnScale(i / 20)).every((x) => x >= 1 && x <= G.LIFE_PEAK + 1e-9) && G.LIFE_PEAK === 1.4 && G.LIFE_NEW === 0.6);
  /* The maps' canvas draws the same dots: one ring and one fill per life (night: a faint glow too), light green ones first. */
  const fake = () => { const ops = []; let fill = ''; return { ops, ctx: { set fillStyle(v) { fill = v; }, get fillStyle() { return fill; }, globalAlpha: 1, beginPath() {}, arc(x, y, r) { ops.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r, fill }); }, fill() {}, moveTo() {}, lineTo() {}, stroke() {}, rect() {} } }; };
  const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
  const day = fake();
  X.drawLights(day.ctx, 0, 0, 5, 3, 5, 1, 0, false);
  const fills = day.ops.filter((o, i) => i % 2 === 1).map((o) => o.fill);
  check('map canvas: 5 lives, 2 taken — five dots in one row (no line, no bar), 2 light green first, 3 light red, each in the day ring',
    day.ops.length === 10 && fills.join('|') === [css(G.LIFE_TAKEN), css(G.LIFE_TAKEN), css(G.LIFE_LEFT), css(G.LIFE_LEFT), css(G.LIFE_LEFT)].join('|') && day.ops.filter((o, i) => i % 2 === 0).every((o) => o.fill === css(G.LIFE_RING_DAY)) && new Set(day.ops.map((o) => o.y)).size === 1, JSON.stringify(day.ops.slice(0, 4)));
  const night = fake();
  X.drawLights(night.ctx, 0, 0, 5, 3, 5, 1, 0, true);
  check('map canvas at night: a faint glow, the night ring, the same fills', night.ops.length === 15 && night.ops[1].fill === css(G.LIFE_RING_NIGHT) && night.ops[2].fill === css(G.LIFE_TAKEN));
  const half = fake();
  X.drawLights(half.ctx, 0, 0, 5, 2.5, 5, 1, 0, false);
  check('map canvas: a dot turning (2.5 of 5 held) is between red and green and larger (W4)', half.ops.length === 10 && half.ops[5].fill !== css(G.LIFE_TAKEN) && half.ops[5].fill !== css(G.LIFE_LEFT) && half.ops[4].r > half.ops[0].r);
  check('map canvas: the light on the paths is light green (RUN_LIGHT)', R(X.RUN_LIGHT) === R(G.LIFE_TAKEN));
}

/* -- 1b Lives side by side never cross (the gathered circle) ------------------------------------------------------------------------ */
{
  const spot = (x, y, n, u = 5) => ({ x, y, u, w: G.lightsWidth(n, u), fit: -1 });
  const far = [spot(0, 0, 20), spot(200, 0, 20)];
  G.fitLives(far, 2);
  check('fit: far apart, every life keeps its width', far.every((s) => s.fit === s.w));
  const close = [spot(0, 0, 20), spot(40, 2, 3)];
  G.fitLives(close, 2);
  const [a, b] = close;
  check('fit: two close on one row share the room in proportion to their widths', a.fit / 2 + b.fit / 2 <= 40 - G.FIT_GAP + 1e-9 && near(a.fit / a.w, b.fit / b.w, 1e-9) && a.fit < a.w,
    `${a.fit.toFixed(1)}/${a.w.toFixed(1)} and ${b.fit.toFixed(1)}/${b.w.toFixed(1)}`);
  const rows = [spot(0, 0, 20), spot(10, 30, 20)];
  G.fitLives(rows, 2);
  check('fit: one above the other (different rows) both keep their width', rows.every((s) => s.fit === s.w));
  const same = [spot(0, 0, 20), spot(1, 0, 20)];
  G.fitLives(same, 2);
  check('fit: never below FIT_MIN of its own (the exact number is in the box)', same.every((s) => near(s.fit, G.FIT_MIN * s.w, 1e-9)));
  const empty = [spot(0, 0, 20), { x: 5, y: 0, u: 5, w: 0, fit: -1 }];
  G.fitLives(empty, 2);
  check('fit: a guardian without lights takes no room', empty[0].fit === empty[0].w && empty[1].fit === 0);
  /* random crowds: fits never grow, never drop below the floor, and two on a row overlap only where one sits on its floor */
  let ok = true, worst = '';
  for (let t = 0; t < 300 && ok; t += 1) {
    const n = 2 + Math.floor(rnd() * 14), S = Array.from({ length: n }, () => spot(rnd() * 260, rnd() * 40, Math.floor(rnd() * 26), 3 + rnd() * 2));
    G.fitLives(S, n);
    for (let i = 0; i < n && ok; i += 1) {
      const p = S[i];
      if (p.fit > p.w + 1e-9 || p.fit < G.FIT_MIN * p.w - 1e-9) { ok = false; worst = `fit ${p.fit} of ${p.w}`; }
      for (let j = i + 1; j < n && ok; j += 1) {
        const q = S[j];
        if (p.w <= 0 || q.w <= 0 || Math.abs(p.y - q.y) >= 1.2 * (p.u + q.u)) continue;
        const cross = (p.fit + q.fit) / 2 > Math.abs(p.x - q.x) - G.FIT_GAP + 1e-6;
        if (cross && !(near(p.fit, G.FIT_MIN * p.w, 1e-6) || near(q.fit, G.FIT_MIN * q.w, 1e-6))) { ok = false; worst = `pair ${i},${j}: ${p.fit.toFixed(1)}+${q.fit.toFixed(1)} over ${Math.abs(p.x - q.x).toFixed(1)}`; }
      }
    }
  }
  check('fit: random crowds (300) — within [FIT_MIN·w, w], two on a row cross only at the floor', ok, worst);
  /* the gathered circle of 12 with 20 questions each, seen from above at a phone's scale: after fitting the row neighbours keep clear */
  const members = Array.from({ length: 12 }, (_, i) => ({ tower: 'g' + i, x: Math.cos(i * 0.52) * 300, y: Math.sin(i * 0.52) * 300, r: 28, h: 40 }));
  const slots = G.gatherSlots(0, 0, members, 30, G.GUARD_H_MAX * 0.45);
  const ring = slots.map((s) => spot(s.x * 0.8, s.y * 0.36 - 30, 20, 4));
  G.fitLives(ring, ring.length);
  let crossing = 0;
  for (let i = 0; i < ring.length; i += 1) for (let j = i + 1; j < ring.length; j += 1) {
    const p = ring[i], q = ring[j];
    if (Math.abs(p.y - q.y) < 1.2 * (p.u + q.u) && (p.fit + q.fit) / 2 > Math.abs(p.x - q.x) - G.FIT_GAP + 1e-6 && !near(p.fit, G.FIT_MIN * p.w, 1e-6)) crossing += 1;
  }
  check('fit: the gathered circle of 12 (20 questions each): no two lives cross unless at their floor', crossing === 0, `${crossing} crossings`);
}

/* -- 2 Growth and colours ----------------------------------------------------------------------------------------------------------- */
{
  const g = [0, 1, 2, 3, 4, 5, 9, 100, -3, Number.NaN].map((k) => G.growthOf(k));
  check('growth: 1 at the start, a little more per wrong answer', near(g[0], 1) && g[1] > g[0] && g[2] > g[1] && g[4] > g[3]);
  /* 2026-12-24 (MOTION-ORDER W5): 13 % per mistake, at most 160 % */
  check('growth: 13 % per wrong answer, never more than 160 % (W5)', near(g[1], 1.13) && near(g[4], 1.52) && near(g[5], 1.6) && near(g[6], 1.6) && near(g[7], 1.6) && G.GROW_LIMIT === 1.6, g.map((x) => x.toFixed(2)).join(' '));
  check('growth: nothing below 1 (negative, NaN)', near(g[8], 1) && near(g[9], 1));
  /* 2026-12-25 (owner: "normally they are white … when I had conquered them he gets a colour … green, yellow, orange or red, every
     gradient between"): not conquered = WHITE (light and dark ground); before: quiet blue … violet. */
  const whiteOk = [0, 0.13, 0.5, 0.77, 1].every((h) => [false, true].every((dark) => { const c = G.guardianColour(h, dark); return Math.min(...c.body) >= 218 && Math.max(...c.body) - Math.min(...c.body) <= 20; }));
  check('colours: a guardian not conquered yet is white (no tone; light and dark)', whiteOk, JSON.stringify([G.guardianColour(0.5, false).body, G.guardianColour(0.5, true).body]));
  const spread = new Set(Array.from({ length: 40 }, (_, i) => G.guardianColour(G.hueOf({ tower: 'p' + i, hue: Number.NaN }), false).body.join(',')));
  check('colours: a little different from tower to tower (a breath of tint in the white)', spread.size >= 6, `${spread.size} tones`);
  check('colours: the host\'s hue wins', G.hueOf({ tower: 'x', hue: 0.25 }) === 0.25 && G.hueOf({ tower: 'x', hue: Number.NaN }) === G.hashOf('x'));
  check('colours: kept (the same object per tone)', G.guardianColour(0.3, true) === G.guardianColour(0.3, true) && G.guardianColour(0.3, false, 0.5) === G.guardianColour(0.9, false, 0.5));
  const tc = (tone) => G.guardianColour(0.4, false, tone).body;
  const [r0, r33, r62, r1] = [tc(0), tc(0.33), tc(0.62), tc(1)];
  check('colours: conquered — green (well known, tone 1), yellow, orange, red (fading, tone 0)',
    r1[1] > r1[0] && r1[1] > r1[2] && r0[0] > r0[1] + 40 && r33[0] > r33[1] && r33[1] > r33[2] && r62[0] > r62[2] + 60 && r62[1] > r62[2] + 60 && Math.abs(r62[0] - r62[1]) < 50,
    JSON.stringify([r0, r33, r62, r1]));
  let jump = 0;
  for (let i = 1; i <= 31; i += 1) { const a = tc((i - 1) / 31), b = tc(i / 31); jump = Math.max(jump, Math.max(...a.map((v, k) => Math.abs(v - b[k])))); }
  check('colours: the gradient is continuous (32 steps, no step jumps more than 24 of 255)', jump <= 24, `${jump}`);
  check('colours: the tone ignores the tower\'s hue (every conquered tower of a tone has one colour); no tone = white', G.guardianColour(0.1, false, 0.7) === G.guardianColour(0.8, false, 0.7) && G.guardianColour(0.1, false, null) !== G.guardianColour(0.1, false, 0.7));
  /* The measure (model/towers.ts toneOf, 2026-12-26): white while never won; won: how well its questions are known, from 1 (just won) to
     0 (all of them near 10 %), without steps; fallen: 0. */
  {
    const now = 1_800_000_000_000, H = 3_600_000;
    const groups = [0, 1, 2, 3].map((i) => 'g' + i);
    const mw = C.buildModelWorld({ towers: [{ id: 'A', needs: [], groups }, { id: 'E', needs: [], groups: [] }], cardGroup: new Map(groups.map((g) => ['c' + g, g])) });
    const tone = (known, hoursAgo, id = 'A') => C.guardianTone(C.buildModel(mw, groups.slice(0, known).map((g) => ({ key: 'c' + g, at: now - hoursAgo * H, correctness: 1, via: 'rev' })), now).towers.get(id), now);
    const tones = [C.guardianTone(undefined, now), tone(0, 0), tone(2, 0), tone(3, 0), tone(4, 0.2), tone(4, 0, 'E'), tone(4, 28)];
    check('tone: never / partly known → white; just won (three or four of four) → 1, a tower without questions 1; fallen → 0', JSON.stringify(tones) === JSON.stringify([null, null, null, 1, 1, 1, 0]), JSON.stringify(tones));
    const sinks = [1, 2, 4, 8, 12, 20, 27].map((h) => tone(4, h));
    check('tone: sinks without steps to nearly 0 just before the fall', sinks.every((x, i) => x > 0 && x < 1 && (i === 0 || x < sinks[i - 1])) && sinks[6] < 0.02, sinks.map((x) => x.toFixed(3)).join(' '));
  }
  check('size: he stands on the crown\'s apex (GUARD_STAND = tower APEX)', G.GUARD_STAND === X.APEX, `${G.GUARD_STAND} vs ${X.APEX}`);
  const sp = X.personSpheresInto(-1, new Array(24).fill(0)), ref = X.personSpheres(-1).flat();
  check('size: the guardian\'s four round forms are the people\'s (standing), his head\'s top at GUARD_TOP', sp.every((v, i) => near(v, ref[i])) && near(sp[18] + sp[20], G.GUARD_TOP));
  const size = [1, 5, 20, 100].map((u) => G.guardHeight(u, 'phone'));
  check('size: a small person (GUARD_H … GUARD_H_MAX)', size.every((h) => h >= G.GUARD_H && h <= G.GUARD_H_MAX), size.join(' '));
}

/* -- 3 The gathering ---------------------------------------------------------------------------------------------------------------- */
{
  const figW = G.GUARD_H * 0.55;
  let looseOk = true, outOk = true, orderOk = true, delayOk = true, endOk = true, minOk = true, nearOk = true, rings = 0, detail = '';
  for (const n of [1, 2, 3, 5, 8, 12, 20, 30]) for (let rep = 0; rep < 6; rep += 1) {
    const cx = (rnd() - 0.5) * 400, cy = (rnd() - 0.5) * 400, minR = 20 + rnd() * 60;
    const ms = Array.from({ length: n }, (_, i) => { const a = rnd() * Math.PI * 2, d = 120 + rnd() * 500; return { tower: `t${rep}-${i}`, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: 28, h: 30 + rnd() * 90 }; });
    const S = G.gatherSlots(cx, cy, ms, minR, figW);
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
      const d = Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y);
      if (d < figW) { looseOk = false; detail = `n ${n}: ${d.toFixed(2)} < ${figW}`; }
    }
    for (const s of S) {
      const r = Math.hypot(s.x - cx, s.y - cy);
      if (r < minR * 0.93) minOk = false;
      const ox = Math.sin(s.yaw), oy = Math.cos(s.yaw);
      if ((ox * (s.x - cx) + oy * (s.y - cy)) / r < 0.999) outOk = false;
    }
    if (n >= 3) {
      const byA = (p) => Math.atan2(p.y - cy, p.x - cx);
      const m = ms.map((q, i) => ({ i, a: byA(q) })).sort((p, q) => p.a - q.a).map((q) => q.i);
      const s = S.map((q, i) => ({ i, a: byA(q) })).sort((p, q) => p.a - q.a).map((q) => q.i);
      const k = s.indexOf(m[0]);
      const one = (n * figW * 1.9) / (2 * Math.PI) <= Math.max(minR * G.ONE_RING_K, 60);
      if (one) { if (!m.every((id, j) => s[(k + j) % n] === id)) orderOk = false; }
      else {
        /* 2026-12-26 — more than one circle: the nearest towers' in the inner one, the order kept in each. */
        rings += 1;
        const ringOf = (q) => Math.round((Math.hypot(q.x - cx, q.y - cy) - minR) / (figW * G.RING_GAP)), by = new Map();
        S.forEach((q, i) => { const r = ringOf(q); by.set(r, [...(by.get(r) ?? []), i]); });
        let far = -1;
        for (const r of [...by.keys()].sort((a, b) => a - b)) {
          const L = by.get(r), d = L.map((i) => Math.hypot(ms[i].x - cx, ms[i].y - cy));
          if (Math.min(...d) < far - 1e-9) nearOk = false;
          far = Math.max(...d);
          const a = m.filter((i) => L.includes(i)), b = s.filter((i) => L.includes(i)), k0 = b.indexOf(a[0]);
          if (!a.every((id, j) => b[(k0 + j) % b.length] === id)) orderOk = false;
        }
        const out = Math.max(...S.map((q) => Math.hypot(q.x - cx, q.y - cy)));
        if (out > (n * figW * 1.9) / (2 * Math.PI) * 1.06) nearOk = false;
      }
    }
    if (n <= 12 && new Set(S.map((s) => s.delay)).size !== n) delayOk = false;
    if (S.some((s) => s.delay < 0 || s.delay > G.DELAY_MAX)) delayOk = false;
    if (G.gatherEnd(S) > G.GATHER_MS) endOk = false;
  }
  check('gathering: nobody stands on another (≥ one person apart)', looseOk, detail);
  check('gathering: at least minR from what stands at the centre', minOk);
  check('gathering: each looks outwards', outOk);
  check('gathering: the order round the centre is kept (no crossing ways), in every circle', orderOk);
  check('gathering: more than fit into one circle stand in several, the nearest inside — closer than one wide circle would be', nearOk && rings > 5, `${rings} gatherings of several circles`);
  check('gathering: never two starting at once, all within DELAY_MAX', delayOk);
  check('gathering: everybody stands within about 3 s', endOk);
  const one = G.gatherSlots(0, 0, [{ tower: 'solo', x: 0, y: 300, r: 28, h: 40 }], 50, figW)[0];
  check('gathering: one alone stands in front (towards the south)', near(one.x, 0, 1e-6) && one.y < 0 && near(Math.hypot(one.x, one.y), 50, 4));
  const ring = G.gatherSlots(0, 0, Array.from({ length: 12 }, (_, i) => ({ tower: 'r' + i, x: Math.cos(i) * 300, y: Math.sin(i) * 300, r: 28, h: 40 })), 44, figW);
  const rr = ring.map((s) => Math.hypot(s.x, s.y)), mean = rr.reduce((a, b) => a + b, 0) / rr.length;
  check('gathering: a loose circle (radii within ±7 %)', rr.every((r) => Math.abs(r / mean - 1) <= 0.07), rr.map((r) => r.toFixed(1)).join(' '));
}

/* -- 4 The light on the paths ------------------------------------------------------------------------------------------------------- */
const segDist = (pts, x, y) => {
  let best = Infinity;
  for (let i = 2; i + 1 < pts.length; i += 2) {
    const ax = pts[i - 2], ay = pts[i - 1], bx = pts[i], by = pts[i + 1], l2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const u = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
    best = Math.min(best, Math.hypot(x - ax - u * (bx - ax), y - ay - u * (by - ay)));
  }
  return best;
};
{
  const P = { A: [0, 0], B: [200, 0], C: [200, 200], D: [900, 900], E: [0, 200] };
  const lanes = [
    { fromId: 'A', toId: 'B', points: [30, 0, 100, 20, 170, 0] },
    { fromId: 'C', toId: 'B', points: [200, 170, 230, 100, 200, 30] },
    { fromId: 'A', toId: 'E', points: [0, 30, 0, 170] },
    { fromId: 'E', toId: 'C', points: [30, 200, 100, 260, 170, 200] }
  ];
  const pos = (id) => P[id] ?? null;
  const R = G.runPaths(lanes, pos, 'A', ['C', 'D', 'A']);
  const toC = R.find((r) => r.to === 'C'), toD = R.find((r) => r.to === 'D');
  check('light: one way per tower (not to itself)', R.length === 2 && toC !== undefined && toD !== undefined);
  check('light: along the paths where they lead (the shortest of two)', toC.onPaths && toC.points.length > 4 && [100, 20].every((v, i) => toC.points.includes(v)) && !toC.points.includes(260), toC.points.join(','));
  const lanePts = lanes.flatMap((l) => [l.points]);
  let onLane = true;
  const xy = [0, 0];
  for (let t = 0; t < G.RUN_MS; t += 37) { const a = G.runAt(toC, t, xy); if (a === null) continue; if (segDist(toC.points, xy[0], xy[1]) > 1e-6) onLane = false; }
  check('light: every point of its run lies on its way', onLane);
  /* The way itself: the lanes' points and the towers' middles between them, in order. */
  const flat = [0, 0, 30, 0, 100, 20, 170, 0, 200, 0, 200, 30, 230, 100, 200, 170, 200, 200];
  check('light: its way is the lanes\' points through the towers\' middles (a lane walked backwards too)', JSON.stringify(toC.points) === JSON.stringify(flat), toC.points.join(','));
  void lanePts;
  check('light: straight over the ground where no path leads', !toD.onPaths && toD.points.length === 4);
  const a0 = G.runAt(toC, 0, xy), x0 = [...xy], a1 = G.runAt(toC, G.RUN_MS - 1, xy), x1 = [...xy];
  check('light: starts at the tower, arrives at the other (1 s for every path, MOTION-ORDER W3), fading in and out', a0 === 0 && near(x0[0], 0) && Math.hypot(x1[0] - 200, x1[1] - 200) < 1 && a1 < 0.01 && G.runAt(toC, G.RUN_MS, xy) === null && G.runAt(toC, -5, xy) === null && G.RUN_MS === 1000);
  const mid = G.runAt(toC, G.RUN_MS / 2, xy);
  check('light: soft (never more than 1, full in the middle)', mid === 1);
  check('light: the graph is kept per lanes', G.runPaths(lanes, pos, 'B', ['E'])[0].onPaths);
}

/* -- 5 Moments: full, reduced, a tap ------------------------------------------------------------------------------------------------ */
{
  const towers = { a: { x: 0, y: 0, r: 28, h: 60 }, b: { x: 300, y: 0, r: 28, h: 80 }, c: { x: 0, y: 300, r: 28, h: 40 } };
  const lanes = [{ fromId: 'a', toId: 'b', points: [30, 0, 270, 0] }];
  const T0 = 10000;
  const mark = (tower, lights, state = 'stand') => ({ tower, lights, warm: 0, grown: 0, faded: false, hue: Number.NaN, state });
  const layer = { guardians: [mark('a', 3, 'gathering'), mark('b', 9, 'gathering'), mark('c', 2)], gather: { x: 150, y: 150, members: ['a', 'b'], since: T0 }, lightRun: { from: 'a', to: ['b'], since: T0 }, gaveWay: [{ tower: 'c', since: T0 }] };
  const g = G.guardiansOf(layer, (id) => towers[id] ?? null, lanes, () => 40);
  const top = (id) => (towers[id] === undefined ? null : { id, x: towers[id].x, y: towers[id].y, top: towers[id].h });
  const ground = () => 0;
  const F = new GuardianFrame();
  F.input(g, T0, 'reduced');
  F.frame(g, T0, 'reduced', top, ground);
  const at = (id) => { for (let i = 0; i < F.n; i += 1) if (F.towers[i] === id) return F.poses[i]; return null; };
  const sa = g.gather.slots.find((s) => s.tower === 'a');
  check('reduced motion: gathered at once (at his place, on the ground, looking outwards)', at('a') !== null && near(at('a').x, sa.x) && near(at('a').y, sa.y) && at('a').foot === 0 && near(at('a').yaw, sa.yaw) && !at('a').onTop);
  check('reduced motion: who gave way is gone at once, his tower sunk, the flowers up', at('c') === null && near(F.sink.get('c'), G.SINK_K) && F.nFlowers === G.FLOWERS_N && F.flowers.slice(0, F.nFlowers).every((f) => f.k === 1));
  check('reduced motion: no light running (it has arrived)', F.nRuns === 0);
  check('reduced motion: no frames needed', F.until(g, 'reduced') === 0);
  const F2 = new GuardianFrame();
  F2.input(g, T0, 'full');
  F2.frame(g, T0 + 1, 'full', top, ground);
  const pa = (() => { for (let i = 0; i < F2.n; i += 1) if (F2.towers[i] === 'a') return F2.poses[i]; return null; })();
  /* MOTION-ORDER §1.2 / W2: the first one steps down at once — a millisecond in he is still at his tower's top */
  check('full motion: he starts on his tower (at its top, stepping down at once)', pa !== null && pa.foot === 60 && Math.hypot(pa.x, pa.y) < 0.01, JSON.stringify(pa));
  check('full motion: the light starts at its tower (with a short trail)', F2.nRuns >= 1 && Math.hypot(F2.runs[0].x, F2.runs[0].y) < 5);
  check('full motion: frames until the last moment ends', F2.until(g, 'full') >= T0 + G.gatherEnd(g.gather.slots) && F2.until(g, 'full') >= T0 + G.FLOWER_MS);
  const poses = F2.poses.slice();
  const poseOf = (id) => { for (let i = 0; i < F2.n; i += 1) if (F2.towers[i] === id) return { ...F2.poses[i] }; return null; };
  /* W6: the bow in the first BOW_MS, then he fades until GO_MS (800 ms) */
  F2.frame(g, T0 + G.BOW_MS - 50, 'full', top, ground);
  const bowing = poseOf('c');
  F2.frame(g, T0 + (G.BOW_MS + G.GO_MS) / 2, 'full', top, ground);
  const going = poseOf('c');
  F2.frame(g, T0 + 900, 'full', top, ground);
  check('a frame reuses its poses (no allocation once grown)', F2.poses.length === poses.length && F2.poses.every((p, i) => p === poses[i]));
  check('full motion: who gives way bows first, then goes (gone after GO_MS)', bowing !== null && bowing.bow > 0 && bowing.here === 1 && going !== null && going.here > 0 && going.here < 1 && poseOf('c') === null, JSON.stringify({ bowing, going }));
  F2.skip(T0 + 1000);
  F2.frame(g, T0 + 1001, 'full', top, ground);
  const sk = (() => { for (let i = 0; i < F2.n; i += 1) if (F2.towers[i] === 'a') return F2.poses[i]; return null; })();
  check('a tap: everything stands at its end (gathered, the light arrived, gone)', sk !== null && near(sk.x, sa.x) && near(sk.y, sa.y) && F2.nRuns === 0 && near(F2.sink.get('c'), G.SINK_K) && F2.flowers.slice(0, F2.nFlowers).every((f) => f.k === 1));
  /* A right answer: the host counts the lights out and starts the light in ONE layer — the covered guardian's light goes out on arrival. */
  {
    const T1 = 50000, base = { gather: { x: 150, y: 150, members: ['a', 'b'], since: T0 } };
    const g0 = G.guardiansOf({ ...base, guardians: [mark('a', 3, 'gathered'), mark('b', 9, 'gathered')] }, (id) => towers[id] ?? null, lanes, () => 40);
    const g1 = G.guardiansOf({ ...base, guardians: [mark('a', 2, 'gathered'), mark('b', 8, 'gathered')], lightRun: { from: 'a', to: ['b'], since: T1 } }, (id) => towers[id] ?? null, lanes, () => 40);
    const F4 = new GuardianFrame();
    F4.input(g0, T1 - 10, 'full');
    F4.input(g1, T1, 'full');
    const lb = (now) => { F4.frame(g1, now, 'full', top, ground); for (let i = 0; i < F4.n; i += 1) if (F4.towers[i] === 'b') return F4.lights[i]; return -1; };
    const la = (now) => { F4.frame(g1, now, 'full', top, ground); for (let i = 0; i < F4.n; i += 1) if (F4.towers[i] === 'a') return F4.lights[i]; return -1; };
    check('a right answer: the asking guardian\'s light goes out at once, the covered one\'s when the light on the paths arrives',
      la(T1 + G.LIGHT_FADE_MS) === 2 && lb(T1 + G.RUN_MS - 20) === 9 && lb(T1 + G.RUN_MS + G.LIGHT_FADE_MS) === 8, `a ${la(T1 + G.LIGHT_FADE_MS)}, b ${lb(T1 + G.RUN_MS - 20)} → ${lb(T1 + G.RUN_MS + G.LIGHT_FADE_MS)}`);
  }
  /* Walking: never through the centre, out from the top's edge. */
  const sb = g.gather.slots.find((s) => s.tower === 'b');
  let edgeOk = true;
  for (let t = 0; t < G.GATHER_MS; t += 40) {
    const p = G.poseOf(G.newPose(), { id: 'b', x: 300, y: 0, top: 80 }, sb, t, null, 0, ground);
    if (p.foot > 80 + 1e-6 || p.foot < -1e-6) edgeOk = false;
  }
  check('stepping down: his feet go from the top to the ground, never above or below', edgeOk);
  const end = G.poseOf(G.newPose(), { id: 'b', x: 300, y: 0, top: 80 }, sb, Infinity, null, 0, ground);
  check('poseOf at Infinity is the gathering\'s end', near(end.x, sb.x) && near(end.y, sb.y) && end.step === -1);
  /* 2026-12-26 (the owner: "fallen: full red, not half transparent") */
  check('every standing guardian is solid (a fallen tower\'s too); grown a little bigger', (() => { const q = G.poseOf(G.newPose(), { id: 'a', x: 0, y: 0, top: 10 }, null, 0, null, 2, ground); return q.alpha === 1 && near(q.scale, G.growthOf(2)); })());
  check('momentT: reduced / off / tapped → Infinity, full → the time since', G.momentT(0, 100, 'reduced', -Infinity) === Infinity && G.momentT(0, 100, 'off', -Infinity) === Infinity && G.momentT(0, 100, 'full', 50) === Infinity && G.momentT(0, 100, 'full', -Infinity) === 100);
  /* Random inputs never break a frame. */
  let robust = true;
  const F3 = new GuardianFrame();
  for (let k = 0; k < 300; k += 1) {
    const ids = ['a', 'b', 'c', 'zz'];
    const L = { guardians: ids.filter(() => rnd() < 0.7).map((id) => ({ ...mark(id, Math.floor(rnd() * 25)), warm: Math.floor(rnd() * 4), grown: Math.floor(rnd() * 9) - 1, faded: rnd() < 0.2 })),
      gather: rnd() < 0.5 ? { x: rnd() * 300, y: rnd() * 300, members: ids.filter(() => rnd() < 0.6), since: T0 + k * 100 } : null,
      lightRun: rnd() < 0.4 ? { from: ids[Math.floor(rnd() * 4)], to: ids.filter(() => rnd() < 0.5), since: T0 + k * 100 } : null,
      gaveWay: ids.filter(() => rnd() < 0.2).map((id) => ({ tower: id, since: T0 + k * 100 })) };
    const gg = G.guardiansOf(L, (id) => towers[id] ?? null, lanes, () => 40);
    const motion = ['full', 'reduced', 'off'][k % 3];
    try {
      F3.input(gg, T0 + k * 100, motion);
      for (const dt of [0, 300, 1200, 4000]) {
        F3.frame(gg, T0 + k * 100 + dt, motion, top, ground);
        for (let i = 0; i < F3.n; i += 1) { const p = F3.poses[i]; if (![p.x, p.y, p.foot, p.yaw, p.alpha, p.scale].every(Number.isFinite) || F3.lights[i] < 0) robust = false; }
      }
    } catch (e) { robust = false; console.error(e); }
  }
  check('random inputs: every frame finite, never negative lights, never a throw', robust);
}

/* -- 6 Lights fading and growth between inputs --------------------------------------------------------------------------------------- */
{
  const T = new G.GuardianTrack();
  const m = (lights, grown) => [{ tower: 'a', lights, warm: 0, grown, faded: false, hue: 0, state: 'stand' }];
  T.update(m(5, 0), 1000, 'full');
  check('track: a new guardian has his lights at once', T.lightsAt('a', 1000) === 5);
  T.update(m(4, 1), 2000, 'full');
  check('track: a light going out fades (5 → 4 in LIGHT_FADE_MS)', T.lightsAt('a', 2000) === 5 && T.lightsAt('a', 2000 + G.LIGHT_FADE_MS / 2) < 5 && T.lightsAt('a', 2000 + G.LIGHT_FADE_MS / 2) > 4 && T.lightsAt('a', 2000 + G.LIGHT_FADE_MS) === 4);
  check('track: growth eased, frames until both end', T.grownAt('a', 2000 + G.GROW_MS) === 1 && T.until() === 2000 + Math.max(G.LIGHT_FADE_MS, G.GROW_MS));
  T.update(m(2, 99), 3000, 'reduced');
  check('track: without motion at once; growth capped', T.lightsAt('a', 3000) === 2 && T.grownAt('a', 3000) === G.GROW_CAP);
  T.update(m(6, 0), 4000, 'full');
  T.skip();
  check('track: a tap ends the change', T.lightsAt('a', 4000) === 6 && T.until() === 0);
  T.update([], 5000, 'full');
  check('track: a guardian no longer there is forgotten', T.lightsAt('a', 5000) === 0);
  /* the light on the paths: the guardians it runs to lose their lights when it arrives, not when the host counts them out */
  const A = new G.GuardianTrack(), two = (a, b) => [{ tower: 'a', lights: a, warm: 0, grown: 0, faded: false, hue: 0, state: 'gathered' }, { tower: 'b', lights: b, warm: 0, grown: 0, faded: false, hue: 0, state: 'gathered' }];
  A.update(two(3, 4), 1000, 'full');
  A.update(two(2, 3), 2000, 'full', new Map([['b', 2000 + G.RUN_MS]]));
  check('track: the asking guardian\'s light goes out at once, the covered one\'s when the light arrives',
    A.lightsAt('a', 2000 + G.LIGHT_FADE_MS) === 2 && A.lightsAt('b', 2000 + G.RUN_MS - 1) === 4 && A.lightsAt('b', 2000 + G.RUN_MS + G.LIGHT_FADE_MS) === 3 && A.until() === 2000 + G.RUN_MS + G.LIGHT_FADE_MS);
  A.update(two(2, 4), 3000, 'full', new Map([['b', 9000]]));
  check('track: a light that comes (a wrong answer) never waits for the light on the paths', A.lightsAt('b', 3000 + G.LIGHT_FADE_MS) === 4);
  A.update(two(2, 1), 4000, 'reduced', new Map([['b', 9000]]));
  check('track: without motion the arrival is not waited for', A.lightsAt('b', 4000) === 1);
}

/* -- 7 The people: bubble and lock ------------------------------------------------------------------------------------------------- */
{
  check('people: the bubble always shows', G.talkShown('bubble', false, 4, false));
  check('people: the lock inside her story\'s region', G.talkShown('lock', true, 4, false));
  check('people: the lock close up or by the mouse', G.talkShown('lock', false, G.LOCK_NEAR_PX, false) && G.talkShown('lock', false, 4, true));
  check('people: the lock is not shown far away outside her region', !G.talkShown('lock', false, G.LOCK_NEAR_PX - 1, false) && !G.talkShown(undefined, true, 99, true));
  const parent = { leafA: 'mid', leafB: 'mid', mid: 'top', leafC: 'top2', top: null, top2: null };
  const leaf = { t1: 'leafA', t2: 'leafB', t3: 'leafA', t4: 'leafC' };
  check('people: her story\'s region is the smallest holding all her towers', G.storyRegion(['t1', 't3'], (t) => leaf[t], (k) => parent[k]) === 'leafA' && G.storyRegion(['t1', 't2'], (t) => leaf[t], (k) => parent[k]) === 'mid');
  check('people: none when her towers lie in different top regions', G.storyRegion(['t1', 't4'], (t) => leaf[t], (k) => parent[k]) === null && G.storyRegion([], (t) => leaf[t], (k) => parent[k]) === null);
  const routes = [
    { id: 's1', kind: 'story', colour: [1, 2, 3], points: [0, 0, 100, 0, 200, 0], talk: 'lock' },
    { id: 's2', kind: 'story', colour: [1, 2, 3], points: [0, 0, 100, 0], talk: 'bubble' },
    { id: 's3', kind: 'story', colour: [1, 2, 3], points: [0, 0, 100, 0] }
  ];
  const W = X.walkersOf(routes, () => true, null, 'desktop', (id) => id === 's1' || id === 's2');
  const by = (id) => W.find((w) => w.id === id);
  check('people: the walkers carry their sign, no initials', by('s1').talk === 'lock' && by('s2').talk === 'bubble' && by('s3').talk === undefined && W.every((w) => !('mark' in w)));
  check('people: "here" only for a lock (a bubble always shows)', by('s1').here === true && by('s2').here === undefined && by('s3').here === undefined);
  check('people: the sign\'s size keeps the card gap', X.BADGE_R === G.TALK_H / 2 && X.BADGE_UP === G.TALK_UP && X.WALKER_CARD_GAP === 38 + G.TALK_H);
}

/* -- 8 From the layer: the 3D input ---------------------------------------------------------------------------------------------------- */
{
  const s = X.synthetic(86);
  const leafKey = [...s.map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null)?.key ?? null;
  const v = s.view(leafKey, null);
  const here = s.map.nodes.get(leafKey).towers.filter((id) => v.scene.byId.has(id));
  const marks = here.map((id, i) => ({ tower: id, lights: 1 + (i % 9), warm: i % 3, grown: 0, faded: i % 5 === 0, hue: Number.NaN, state: 'stand' }));
  const T0 = 5000;
  /* The light from a tower with paths to two others of the region (a tower without a path would only show the fallback). */
  const hs = new Set(here), lane0 = v.scene.lanes.find((l) => hs.has(l.fromId) && hs.has(l.toId)), runFrom = lane0?.fromId ?? here[0];
  const runTo = [lane0?.toId ?? here[1], ...here.filter((id) => id !== runFrom && id !== lane0?.toId).slice(0, 2)];
  const layer = { ...v.layer, guardians: [...marks, { tower: 'nowhere', lights: 3, warm: 0, grown: 0, faded: false, hue: 0, state: 'stand' }],
    gather: { x: v.scene.byId.get(here[0]).x, y: v.scene.byId.get(here[0]).y, members: here.slice(0, 6), since: T0 },
    lightRun: { from: runFrom, to: runTo, since: T0 }, gaveWay: [{ tower: here[1], since: T0 }],
    wanderers: (v.layer.wanderers ?? v.layer.routes).map((r, i) => ({ ...r, talk: i % 2 === 0 ? 'bubble' : 'lock' })) };
  const inp = X.map3DInputOf({ island: s.island, layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: leafKey, chosen: null, goal: null });
  const gd = inp.guardians;
  check('layer → 3D: the guardians of the towers here (one per mark, none for a tower not here)', gd !== undefined && gd.marks.length === marks.length && !gd.marks.some((m) => m.tower === 'nowhere'), `${gd?.marks.length} of ${marks.length}`);
  const tw = new Map(inp.towers.map((t) => [t.id, t]));
  const c0 = tw.get(here[0]);
  check('layer → 3D: a gathering round a tower keeps clear of it', gd.gather !== null && gd.gather.slots.length === Math.min(6, here.length) && gd.gather.slots.every((q) => Math.hypot(q.x - c0.x, q.y - c0.y) >= c0.r * 1.5 * 0.93));
  let onLanes = true;
  const xy = [0, 0];
  for (const p of gd.run.paths) for (let t = 0; t < 1500; t += 50) {
    if (G.runAt(p, t, xy) === null) continue;
    const dl = Math.min(...v.scene.lanes.map((l) => segDist(l.points, xy[0], xy[1])));
    const dt = Math.min(...inp.towers.map((q) => Math.hypot(q.x - xy[0], q.y - xy[1]) - q.r));
    if (p.onPaths && dl > 1 && dt > 40) onLanes = false;
  }
  check('layer → 3D: the light runs on the region\'s lanes (or across a tower to the next)', gd.run !== null && gd.run.paths.length === runTo.length && gd.run.paths.some((p) => p.onPaths) && onLanes, `${gd.run?.paths.map((p) => `${p.to}:${p.onPaths}`).join(' ')}`);
  check('layer → 3D: who gave way has his flowers', (gd.flowers.get(here[1]) ?? []).length === G.FLOWERS_N);
  check('layer → 3D: the key changes with a light', G.guardiansOf({ ...layer, guardians: marks.map((m, i) => (i === 0 ? { ...m, lights: m.lights - 1 } : m)) }, (id) => { const t = tw.get(id); return t === undefined ? null : { x: t.x, y: t.y, r: t.r, h: t.height }; }, v.scene.lanes, () => 34).key !== gd.key);
  console.log(`     (${here.length} towers here, ${gd.run.paths.length} light ways, on paths: ${gd.run.paths.filter((p) => p.onPaths).length}, ${(inp.walkers ?? []).length} people)`);
  check('layer → 3D: the people carry their sign', (inp.walkers ?? []).length > 0 && (inp.walkers ?? []).every((w) => w.talk === 'bubble' || w.talk === 'lock'), `${(inp.walkers ?? []).map((w) => w.talk).join(' ')}`);
  const none = X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: leafKey, chosen: null, goal: null });
  check('layer → 3D: no guardians in the layer, none drawn', none.guardians === undefined);
  const station = X.map3DInputOf({ island: { ...s.island, look: 'station' }, layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: leafKey, chosen: null, goal: null });
  check('layer → 3D: none in the station look', station.guardians === undefined);
  /* The region of her story: a lock is "here" when the focus lies inside it. */
  const rt = { id: 'st', kind: 'story', colour: [1, 1, 1], points: [], region: leafKey, talk: 'lock' };
  const h1 = X.storyHere({ ...v.layer, wanderers: [rt] }, v.scene, undefined, leafKey)('st'), h2 = X.storyHere({ ...v.layer, wanderers: [rt] }, v.scene, undefined, null)('st');
  check('people: inside her region (the host\'s region) the lock is "here"; at the island not', h1 === true && h2 === false);
  /* 30 towers and more: the life stays small for every one (no crowd of lights). */
  const many = G.guardiansOf({ guardians: Array.from({ length: 30 }, (_, i) => ({ tower: 'q' + i, lights: 20, warm: 2, grown: 4, faded: false, hue: Number.NaN, state: 'stand' })) },
    (id) => ({ x: Number(id.slice(1)) * 194, y: 0, r: 28, h: 60 }), [], () => 34);
  const uMax = G.lightUnit(G.GUARD_H_MAX * G.growthOf(4)), width = G.lightsWidth(20, uMax);
  /* 2026-12-25 (owner: dots) — 20 questions are two rows of ten dots within LIGHTS_MAX_PX. Before: one line of at most 62 px. */
  check('30 towers with 20 questions each: every life within its room (64 px at 5 px a dot, wider only as the dots grow close up), two rows of ten dots', many.marks.length === 30 && width <= G.lightsMax(uMax) && G.mapLives(20, uMax).rows === 2 && G.mapLives(20, uMax).w <= G.lightsMax(uMax) + 1e-9, `${width.toFixed(1)} px`);
  /* 2026-12-24 (browser check) — gathered round a region's middle, where its name stands: a tap on a guardian goes before the name. */
  const mk = (state) => ({ tower: 'q', lights: 2, warm: 0, grown: 0, faded: false, hue: Number.NaN, state });
  check('picking: gathering / gathered guardians go before the region names, standing ones and none do not',
    G.guardiansFirst([mk('stand'), mk('gathered')]) && G.guardiansFirst([mk('gathering')]) && !G.guardiansFirst([mk('stand'), mk('gaveWay')]) && !G.guardiansFirst(undefined) && !G.guardiansFirst([]));
}

/* -- 10 A guardian at every tower (2026-12-26) -------------------------------------------------------------------------------------- */
{
  /* How much of him shows: by his tower's size on the screen, and nobody on the overview of the whole world. */
  check('zoom: the whole world in the picture — nobody, however large the towers are', [1, 5, 20, 200].every((px) => G.guardLod(px, true) === 0));
  check('zoom: closer — too small nothing, then a dot of his colour, then the figure', [1, 3.9].every((px) => G.guardLod(px, false) === 0) && [4, 8.9].every((px) => G.guardLod(px, false) === 1) && [9, 30, 300].every((px) => G.guardLod(px, false) === 2) && G.guardLod(Number.NaN, false) === 0);
  check('zoom: who has come down to what is chosen is a figure as soon as there is anything to see, on the whole world too', G.guardLod(4, false, true) === 2 && G.guardLod(6, true, true) === 2 && G.guardLod(3.9, false, true) === 0);
  check('zoom: the dot is never larger than his tower and at most 5.5 px', [4, 5, 7, 8.9].every((px) => G.guardDotPx(px) >= 3 && G.guardDotPx(px) <= Math.min(5.5, px)));
  check('zoom: "the whole world" is the opening view and farther, never inside a region of towers', G.wholeWorld(0, 1) && G.wholeWorld(1, 0.6) && !G.wholeWorld(0, 1.3) && !G.wholeWorld(1, 2) && !G.wholeWorld(2, 0.9));
  /* The camera of the 3D map: opened (fitCam at the opening yaw) = whole on every screen; twice as close = not. */
  const s = X.synthetic(86);
  const v = s.view(null, null);
  const inp = X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: null, chosen: null, goal: null });
  const pts = inp.towers.map((q) => [q.x, q.y]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), box = [Math.min(...xs) - 60, Math.min(...ys) - 60, Math.max(...xs) + 60, Math.max(...ys) + 60];
  const ks = [[390, 844], [844, 390], [360, 740], [1280, 800]].map(([w, h]) => {
    const lim = Cam.limitsOf(box, { w, h }, undefined, pts);
    return lim.islandDist / lim.wholeDist;
  });
  check('zoom: the distance that shows all towers is known per screen (never farther than the whole island\'s)', ks.every((k) => k >= 1 - 1e-9 && k < 3), ks.map((k) => k.toFixed(2)).join(' '));

  /* The box of a chosen centre hangs over the gathered; on a narrow picture never between the round buttons in the corners. */
  check('box: over the gathered; never out of the picture; beside the corner buttons just under them; never lower than its thing', X.boxOver(640, 400, 340, 200, 200, 1280) === 340 && X.boxOver(640, 260, 180, 200, 200, 1280) === 224 && X.boxOver(180, 330, 250, 240, 200, 360) === 62 + 200 + 16 && X.boxOver(180, 260, 200, 240, 200, 360) === 260 && X.boxOver(180, 330, 340, 240, 200, 360) === 330 && X.boxOver(180, 400, 320, 240, 200, 360) === 320);

  /* Every tower of the map has one, whatever its state: never won, won, fallen. */
  const now = 1_800_000_000_000, H = 3_600_000;
  const groups = (id, n) => Array.from({ length: n }, (_, i) => `${id}-${i}`);
  const T = [
    { id: 'base', needs: [], groups: groups('base', 4) }, { id: 'mid', needs: ['base'], groups: groups('mid', 4) }, { id: 'side', needs: [], groups: groups('side', 4) },
    { id: 'top', needs: ['mid', 'side'], groups: groups('top', 4) }, { id: 'fell', needs: [], groups: groups('fell', 4) }, { id: 'far', needs: ['fell'], groups: groups('far', 4) }, { id: 'none', needs: [], groups: [] }
  ];
  const mw = C.buildModelWorld({ towers: T, cardGroup: new Map(T.flatMap((q) => q.groups.map((g) => ['c' + g, g]))) });
  const ev = (id, n, hoursAgo) => groups(id, n).map((g) => ({ key: 'c' + g, at: now - hoursAgo * H, correctness: 1, via: 'rev' }));
  const st = C.buildModel(mw, [...ev('side', 4, 0.5), ...ev('mid', 2, 0.5), ...ev('fell', 4, 200)], now);
  const cw = C.challengeWorldOf(mw);
  const marks = C.guardiansOf(cw, st, T.map((q) => q.id)).map(G.guardianMarkOf), of = (id) => marks.find((m) => m.tower === id);
  check('every tower: one guardian at each that has questions — never won, won and fallen, nothing chosen', JSON.stringify(marks.map((m) => m.tower)) === JSON.stringify(['base', 'mid', 'side', 'top', 'fell', 'far']), marks.map((m) => m.tower).join(' '));
  check('never won: pale, his dots green (known) and red (the rest), no banner', of('mid').tone === null && of('mid').taken === 2 && of('mid').lights === 2 && of('mid').banner === undefined && of('base').lights === 4 && of('base').taken === 0, JSON.stringify(of('mid')));
  check('won: he holds the banner in his tone, no dots over him', of('side').banner === true && of('side').tone > 0.9 && of('side').lights === 0 && (of('side').taken ?? 0) === 0, JSON.stringify(of('side')));
  check('fallen: full red, all his dots red, no banner', of('fell').tone === 0 && of('fell').lights === 4 && of('fell').taken === 0 && of('fell').banner === undefined, JSON.stringify(of('fell')));

  /* Who comes to a chosen tower: beneath it, through what is not won — a won one stays at home; to a centre: all who are not won. */
  const beneath = X.challengeNeed(cw, st, { kind: 'foundation', tower: 'top' }).towers.filter((id) => id !== 'top');
  check('a tower chosen: the guardians beneath it that are not won come to help, a won one stays', [...beneath].sort().join(' ') === 'base mid', beneath.join(' '));
  check('a tower on a fallen one: the fallen one comes', X.challengeNeed(cw, st, { kind: 'foundation', tower: 'far' }).towers.includes('fell'));
  check('a centre chosen: everybody of the region who is not won', C.standingGuardians(cw, st, T.map((q) => q.id)).map((q) => q.tower).join(' ') === 'base mid top fell far');

  /* In the frame: figure, dot and nothing by the look; the banner in his hand; he stands behind the circle; no banner while a dot. */
  const at = { side: { x: 0, y: 0, r: 28, h: 60 }, mid: { x: 300, y: 0, r: 28, h: 40 }, base: { x: 600, y: 0, r: 28, h: 40 } };
  const g = G.guardiansOf({ guardians: marks }, (id) => at[id] ?? null, [], () => 40);
  const top = (id) => (at[id] === undefined ? null : { id, x: at[id].x, y: at[id].y, top: at[id].h, r: at[id].r });
  const F = new GuardianFrame();
  F.input(g, 0, 'full');
  F.frame(g, 1000, 'full', top, () => 0);
  const idx = (id) => { for (let i = 0; i < F.n; i += 1) if (F.towers[i] === id) return i; return -1; };
  const hand = F.bannerAt('side', 40, { x: 0, y: 0, base: 0, P: 0 });
  check('frame: the won one holds the pole beside him, on his feet\'s height; nobody else holds one', F.n === 3 && F.nFigures === 3 && F.carries('side') && !F.carries('mid') && hand !== null && hand.x > 0 && hand.x < 28 && hand.base === 60 && hand.P > 40, JSON.stringify(hand));
  check('frame: on his won tower he stands in the middle of the knowledge circle, as the others in the middle of theirs', F.poses[idx('side')].x === 0 && F.poses[idx('side')].y === 0 && F.poses[idx('mid')].y === 0 && F.poses[idx('mid')].x === 300);
  F.frame(g, 1000, 'full', top, () => 0, (p) => (p.x < 100 ? 1 : p.x < 400 ? 2 : 0));
  check('frame: a dot, a figure, nothing — who is nothing costs nothing, who is a dot leaves the banner to his tower', F.n === 2 && F.nFigures === 1 && F.lods[idx('side')] === 1 && F.lods[idx('mid')] === 2 && idx('base') === -1 && !F.carries('side') && F.bannerAt('side', 40, { x: 0, y: 0, base: 0, P: 0 }) === null);
  /* 2026-12-27 (the owner): only on a tower standing at its full height — who has come down to what is chosen is seen all the same. */
  const low = (id) => (top(id) === null ? null : { ...top(id), small: id !== 'mid' });
  F.frame(g, 1000, 'full', low, () => 0);
  check('frame: nobody stands on a tower that is not at its full height, and it leaves no banner in a hand', F.n === 1 && idx('mid') === 0 && !F.carries('side'));
  const gg = G.guardiansOf({ guardians: marks.map((q) => (q.tower === 'base' ? { ...q, state: 'gathered' } : q)), gather: { x: 300, y: 0, members: ['base'], since: 0 } }, (id) => at[id] ?? null, [], () => 40);
  F.input(gg, 2000, 'full'); F.skip(3000); F.frame(gg, 3000, 'full', low, () => 0);
  check('… who has come down to what is chosen stands there though his tower is small', F.n === 2 && idx('base') >= 0 && !F.poses[idx('base')].onTop && idx('side') === -1);
  F.input(g, 4000, 'full'); F.skip(5000); F.frame(g, 5000, 'full', top, () => 0);
  check('at rest: standing guardians need no frames', F.until(g, 'full') === 0);
}

/* -- 12 To the chosen thing and back (2026-12-26, 08:55) --------------------------------------------------------------------------- */
{
  /* Six towers in a row; three of them come to A, then two others and one of the first to B, then the choice ends. */
  const at = Object.fromEntries(['A', 'B', 'a', 'b', 'c', 'd'].map((id, i) => [id, { x: (i % 3) * 220, y: Math.floor(i / 3) * 220, r: 28, h: 50 + i * 8 }]));
  const marks = Object.keys(at).map((tower) => ({ tower, lights: 3, warm: 0, grown: 0, faded: false, hue: Number.NaN, state: 'stand' }));
  const top = (id) => ({ id, x: at[id].x, y: at[id].y, top: at[id].h, r: at[id].r }), ground = (x, y) => 0.01 * x - 0.02 * y;
  /* 2026-12-27 — with `walls`: they build round it. */
  let walls = false;
  const drawn = (gather) => G.guardiansOf({ guardians: marks, gather }, (id) => at[id] ?? null, [], () => 46, undefined, undefined, walls ? (x, y) => ({ r: 32, bars: Object.values(at).filter((q) => q.x !== x || q.y !== y).map((q) => [q.x, q.y, q.r]) }) : undefined);
  const to = (id, members, since) => drawn({ x: at[id].x, y: at[id].y, members, since });
  /* A story of choices: [when, what is chosen], frame by frame; the largest step of anybody between two frames, and who stands where at the end. */
  const play = (steps, end, motion = 'full', dt = 8) => {
    const F = new GuardianFrame(), last = new Map(), out = { jump: 0, twice: false, over: 0, until: 0, walls: [] };
    let g = drawn(null), k = 0;
    F.input(g, 0, motion);
    for (let t = 0; t <= end; t += dt) {
      while (k < steps.length && steps[k][0] <= t) { g = steps[k][1] === null ? drawn(null) : to(steps[k][1], steps[k][2], t); F.input(g, t, motion); k += 1; }
      F.frame(g, t, motion, top, ground);
      if (F.n !== marks.length || new Set(F.towers.slice(0, F.n)).size !== F.n) out.twice = true;
      for (let i = 0; i < F.n; i += 1) {
        const p = F.poses[i], was = last.get(F.towers[i]), now = [p.x, p.y, p.foot];
        if (was !== undefined) out.jump = Math.max(out.jump, Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]));
        last.set(F.towers[i], now);
      }
      if (F.until(g, motion) > t) out.until = t;
      if (walls) out.walls.push({ t, n: F.walls.length, built: F.walls.map((w) => w.built), height: F.walls.map((w) => w.height) });
    }
    out.home = (id) => { const i = F.towers.indexOf(id), p = F.poses[i]; return p.onTop && p.x === at[id].x && p.y === at[id].y && p.foot === at[id].h; };
    out.slot = (id, there) => { const s = F.standRound(at[there].x, at[there].y).find((q) => q.tower === id), p = F.poses[F.towers.indexOf(id)]; return s !== undefined && near(p.x, s.x) && near(p.y, s.y) && !p.onTop; };
    return out;
  };
  const go = play([[1000, 'A', ['a', 'b', 'c']]], 6000);
  check('chosen: the helpers leave their towers and stand round it, its own and the rest stay on theirs; nobody twice', !go.twice && ['a', 'b', 'c'].every((id) => go.slot(id, 'A') && !go.home(id)) && ['A', 'B', 'd'].every(go.home));
  const back = play([[1000, 'A', ['a', 'b', 'c']], [6000, null]], 11000);
  check('the choice ends: everybody walks home and stands on his own tower again; nobody twice', !back.twice && Object.keys(at).every(back.home));
  check('home within the time of W2, then no frames', back.until > 6000 && back.until <= 6000 + G.GATHER_MS + 60, String(back.until));
  /* 8 ms at the fastest walk (WALK_MAX) or on the steps: a few units; a jump would be tens. */
  const on = play([[1000, 'A', ['a', 'b', 'c']], [6000, 'B', ['c', 'd']], [12000, null]], 17000);
  check('another thing chosen: who is needed there too walks on from where he stands, who is not goes home', !on.twice && Object.keys(at).every(on.home) && play([[1000, 'A', ['a', 'b', 'c']], [6000, 'B', ['c', 'd']]], 11000).slot('c', 'B'));
  let worst = 0, all = true;
  for (let i = 0; i < 40; i += 1) {
    const T1 = 1000 + rnd() * 3500, T2 = T1 + rnd() * 3500, T3 = T2 + rnd() * 3500, some = () => ['a', 'b', 'c', 'd'].filter(() => rnd() < 0.6);
    const q = play([[1000, 'A', some()], [T1, 'B', some()], [T2, rnd() < 0.5 ? null : 'A', some()], [T3, null]], T3 + 4000);
    worst = Math.max(worst, q.jump); if (q.twice || !Object.keys(at).every(q.home)) all = false;
  }
  check('chosen, chosen anew, let go in the middle of a walk (40 times): never a jump, all home at the end', all && Math.max(go.jump, back.jump, on.jump, worst) < 6, `largest step in 8 ms: ${Math.max(go.jump, back.jump, on.jump, worst).toFixed(1)} units`);
  const still = play([[1000, 'A', ['a', 'b', 'c']], [2000, null]], 2100, 'reduced');
  check('reduced motion: there at once, home at once, no frames', still.until === 0 && Object.keys(at).every(still.home) && play([[1000, 'A', ['a']]], 1008, 'reduced').slot('a', 'A'));
  /* 2026-12-27 (the owner: "when they are coming to a tower, they should build a wall as it was described before"). */
  walls = true;
  const wg = play([[1000, 'A', ['a', 'b', 'c']]], 8000), end = wg.walls.at(-1), slots = to('A', ['a', 'b', 'c'], 0).gather.slots;
  const span = slots.map((s) => s.wall.a1 - s.wall.a0);
  check('wall: each builds his even part of a closed ring round the tower, standing just outside it and looking at it', wg.slot('a', 'A') && slots.length === 3 && near(span.reduce((s, x) => s + x, 0), 2 * Math.PI) && span.every((x) => near(x, span[0]))
    && slots.every((s) => { const d = Math.hypot(s.x - at.A.x, s.y - at.A.y); return d > s.wall.R + 4 && d < s.wall.R + 14 && near(Math.sin(s.yaw), (at.A.x - s.x) / d) && near(Math.cos(s.yaw), (at.A.y - s.y) / d); }), JSON.stringify(span));
  const first = wg.walls.find((w) => w.n > 0).t, arrive = Math.min(...slots.map((s) => s.delay + s.descend + s.walk));
  check('wall: nothing before the first is there, then it grows, whole at the end; no frames at rest', first >= 1000 + arrive && first <= 1000 + arrive + 40 && end.n === 3 && end.built.every((k) => k === 1) && wg.walls.every((w, i) => i === 0 || w.built.reduce((s, x) => s + x, 0) >= wg.walls[i - 1].built.reduce((s, x) => s + x, 0) - 1e-9) && wg.until < 1000 + G.GATHER_MS + 1700, String([first, arrive, wg.until]));
  const wb = play([[1000, 'A', ['a', 'b', 'c']], [6000, null]], 11000), down = wb.walls.filter((w) => w.t >= 6000 && w.n > 0);
  check('wall: let go it comes down first, then they walk home', Object.keys(at).every(wb.home) && !wb.twice && down.length > 0 && down.at(-1).t < 6700 && down.every((w, i) => i === 0 || w.height[0] <= down[i - 1].height[0]) && wb.jump < 6, String([down.at(-1)?.t, wb.jump]));
  const same = play([[1000, 'A', ['a', 'b', 'c']], [6000, 'A', ['a', 'b', 'c']]], 7000);
  check('wall: chosen again it stands, nobody moves', same.walls.filter((w) => w.t >= 6000).every((w) => w.n === 3 && w.height.every((h) => h === 1) && w.built.every((k) => k === 1)));
  const other = play([[1000, 'A', ['a', 'b', 'c']], [6000, 'B', ['c', 'd']]], 12000);
  check('wall: another tower chosen — the old one is gone, the new one stands', other.walls.at(-1).n === 2 && other.slot('c', 'B') && other.jump < 6, String(other.jump));
  let wWorst = 0, wAll = true;
  for (let i = 0; i < 40; i += 1) {
    const T1 = 1000 + rnd() * 5000, T2 = T1 + rnd() * 5000, T3 = T2 + rnd() * 5000, some = () => ['a', 'b', 'c', 'd'].filter(() => rnd() < 0.6);
    const q = play([[1000, 'A', some()], [T1, 'B', some()], [T2, rnd() < 0.5 ? null : 'A', some()], [T3, null]], T3 + 5000);
    wWorst = Math.max(wWorst, q.jump); if (q.twice || !Object.keys(at).every(q.home) || q.walls.at(-1).n !== 0) wAll = false;
  }
  check('wall: 40 changes of mind — never a jump, all home, no wall left', wAll && wWorst < 6, wWorst.toFixed(1));
  const stillW = play([[1000, 'A', ['a', 'b', 'c']]], 1008, 'reduced');
  check('wall: reduced motion — it stands at once, no frames', stillW.until === 0 && stillW.walls.at(-1).n === 3 && stillW.walls.at(-1).built.every((k) => k === 1));
  {
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`m${i}`, { x: 300 * Math.cos(i), y: 300 * Math.sin(i) + 3 * i, r: 32, h: 40 }]));
    const sl = G.builderSlots(0, 0, Object.entries(many).map(([tower, q]) => ({ tower, ...q })), { r: 32, bars: [] }, G.GUARD_H * 0.62, new Set(['m70', 'm71']), () => false);
    let close = Infinity;
    for (let i = 0; i < sl.length; i += 1) for (let j = 0; j < i; j += 1) close = Math.min(close, Math.hypot(sl[i].x - sl[j].x, sl[i].y - sl[j].y));
    check('wall: 80 of them — who is needed directly builds the innermost ring, nobody stands on another, all have a place', sl.length === 80 && new Set(sl.map((s) => s.tower)).size === 80 && ['m70', 'm71'].every((id) => sl.find((s) => s.tower === id).wall?.ring === 0) && close > G.GUARD_H * 0.62 * 0.6 && sl.some((s) => s.wall === undefined), close.toFixed(1));
  }
  walls = false;
  const star = (conquered, perfect, levels = 2, total = 4) => X.starOf({ conquered, perfect, levels, total });
  check('star: gold when fully won, empty when won only, none on a tower not won, without levels or without questions', star(true, true) === 'full' && star(true, false) === 'open' && star(false, false) === null && star(true, false, 0) === null && star(true, false, 2, 0) === null);
}

/* -- 11 The knowledge circle (2026-12-26) ------------------------------------------------------------------------------------------- */
{
  const full = 2 * Math.PI;
  const S = K.knowSectors({ firm: 5, due: 2, unknown: 1 });
  check('circle: green, orange, red in this order from the top clockwise, equal colours together', S.map((x) => x.part).join(' ') === 'firm due unknown' && S[0].a0 === 0 && near(S[0].a1, (5 / 8) * full) && near(S[1].a0, S[0].a1) && near(S[1].a1, (7 / 8) * full) && near(S[2].a0, S[1].a1) && near(S[2].a1, full), JSON.stringify(S));
  let ok = true;
  for (let i = 0; i < 400; i += 1) {
    const c = { firm: Math.floor(rnd() * 12), due: Math.floor(rnd() * 12), unknown: Math.floor(rnd() * 12) }, all = c.firm + c.due + c.unknown;
    const q = K.knowSectors(c), [t0, t1] = K.knowTurns(c);
    if (K.knowTotal(c) !== all) ok = false;
    if (all === 0) { if (q.length !== 0 || t0 !== 0 || t1 !== 0) ok = false; continue; }
    if (!near(q.reduce((a, x) => a + (x.a1 - x.a0), 0), full, 1e-9) || q.some((x) => !near((x.a1 - x.a0) / full, c[x.part] / all, 1e-9) || x.n !== c[x.part] || x.n === 0)) ok = false;
    if (q.some((x, j) => j > 0 && !near(x.a0, q[j - 1].a1, 1e-12))) ok = false;
    if (!near(t0, c.firm / all) || !near(t1, (c.firm + c.due) / all)) ok = false;
  }
  check('circle: 400 random towers — the whole circle is all question groups, each part its share, an empty part has none', ok);
  check('circle: broken numbers count as nothing', K.knowTotal({ firm: Number.NaN, due: -3, unknown: 2 }) === 2 && K.knowSectors({ firm: Number.NaN, due: -3, unknown: 2 }).length === 1);
  /* The model counts them (100 % and more · 10–100 % · below 10 %), all groups of the tower. */
  const now = 1_800_000_000_000, H = 3_600_000, gs = ['a', 'b', 'c', 'd'];
  const mw = C.buildModelWorld({ towers: [{ id: 'A', needs: [], groups: gs }], cardGroup: new Map(gs.map((g) => ['c' + g, g])) });
  const circle = (ago) => { const t = C.buildModel(mw, gs.map((g) => ({ key: 'c' + g, at: now - ago * H, correctness: 1, via: 'rev' })), now).towers.get('A'); return { ...t.circle, won: t.conquered }; };
  const fresh = circle(0), later = circle(12);
  check('circle: from the model — just answered all green; hours later orange; always all groups', fresh.firm === 4 && fresh.due === 0 && later.firm === 0 && later.due === 4 && later.won === true, JSON.stringify([fresh, later]));
  /* The box draws the same colours (regions.css). */
  const css = readFileSync(resolve(WM, 'regions/regions.css'), 'utf8');
  const hex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const rule = (dark) => css.split('\n').find((l) => l.includes('--rg-know-firm:') && l.includes("data-mode='dark'") === dark) ?? '';
  check('circle: the box has the map\'s colours (light and dark)', [false, true].every((dark) => K.KNOW_PARTS.every((part) => rule(dark).includes(`--rg-know-${part}: ${hex(K.knowColour(part, dark))}`))), JSON.stringify([false, true].map((dark) => K.KNOW_PARTS.map((part) => hex(K.knowColour(part, dark))))));
  const lum = (c) => { const f = (x) => { const y = x / 255; return y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const apart = [false, true].flatMap((dark) => [ratio(K.knowColour('firm', dark), K.knowColour('due', dark)), ratio(K.knowColour('due', dark), K.knowColour('unknown', dark)), ratio(K.knowColour('firm', dark), K.knowColour('unknown', dark))]);
  check('circle: the three colours differ in lightness too (≥ 1.5 : 1)', apart.every((x) => x >= 1.5), apart.map((x) => x.toFixed(2)).join(' '));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
