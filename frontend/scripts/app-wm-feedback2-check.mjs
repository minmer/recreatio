/**
 * Feedback 2026-12-19 (phone) — THE MAP'S PHONE POINTS, without a browser:
 *   1  two-finger tilt: fingers UP tilt towards the horizon, DOWN back to top-down; a vertical parallel drag is told as tilt even
 *      when the fingers' events come one at a time; a pinch, a twist or one finger alone are not;
 *   3  sub-region variants: the chosen region's children differ from every neighbouring child (OKLab ΔE ≥ VARIANT_DE) and stay in
 *      the family (hue within a few degrees);
 *   5  the touch tooltip is pinned: a finger moving never moves its anchor, the tapped thing's place does; the mouse is followed;
 *   6  the prerequisites bar: conquered / all direct prerequisites, the same numbers as the world;
 *   7  a turning gem on every hub: one per hub in the drawn kit, the hub's pick proxy reaching its top with the hub's own radius;
 *   8  tower walkers start only from towers not yet conquered; the four-sphere person moves its feet while walking;
 *   9  story walkers: through the towers of their story, on their way at any time, standing at the first tower with reduced motion,
 *      at most WALKER_MAX per device;
 *  10  the coastal margin: no tower, hub, pad or line in it, a tap there is the water's (one level up), soft and cliff stretches
 *      both present (from the island's seed), the island's growth from the margin stated;
 *  11  slope strips: no slope steeper than 45° within a tower's footprint + 4 units (a third of the terrain grid's step); the spacing
 *      rule (NEAR_D / FAR_D) holds as without the slope room, the mean neighbour distance within 2 %; the growth of the island's own land (gospelsShaped, 86 towers) stated.
 *
 *   node scripts/app-wm-feedback2-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-feedback2-'));
const entry = `
export * as Model from './map3d/m3Model';
export * as Cam from './map3d/m3Camera';
export * as Gesture from './map3d/m3Gesture';
export * as Relief from './map3d/m3Relief';
export * as Terrain from './map3d/m3Terrain';
export * as Walkers from './map3d/m3Walkers';
export * as AnimM from './map3d/m3Anim';
export * as GlideM from './map3d/m3Glide';
export { grassColour } from './map3d/m3Grass';
export { mapPalette, RG_COLOURS };
export * as Tip from './regions/rgTip';
export * as Effort from './regions/rgEffort';
export * as From from './map3d/m3FromRegions';
export * as Place from './regions/rgPlace';
export { createHubs } from './map3d/gl/models/hub';
export { personSpheres } from './map3d/gl/models/figure';
export { Group } from 'three';
import { broadWorld, generatedWorld, fakeLearner, gospelsShaped } from './wmFixtures';
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { stateOf } from './wmState';
import { sceneOf } from './wmScene';
import { oklch } from './wmColors';
import { mapPalette } from './wmDaylight';
import { dueOf, readyNow } from './wmViews';
import { rgInputOf } from './regions/rgBuild';
import { islandOf, islandFresh } from './regions/rgIsland';
import { islandAnchors, islandExtent, regionLayerOf, topIndexOf, viewScene } from './regions/rgView';
import { layersOf, routesInput } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';
import { RG_COLOURS } from './regions/MapView';
import { map3DInputOf } from './map3d/m3FromRegions';

/** The gospels-shaped fixture's island, built fresh (with or without the slope room, by globalThis.__rgSlopes). */
export function gospelsIsland() {
  const c = gospelsShaped();
  const world = readWorld(c.world);
  const lines = linesOf(world, c.world.flows);
  return islandFresh(world, lines, rgInputOf(world, () => undefined, readMapHints(c.mapHints)), []);
}

/** The synthetic world of the 3D checks with stories (episodes) through several towers; know: 'none' | 'mixed'. */
export function synthetic(NP, know, fresh = false, broad = false) {
  const raw = (broad ? broadWorld : generatedWorld)({ places: NP, stories: 6, seed: 5 });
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
  /* 'mixed': every tower but each third fully known (conquered), the rest untouched. */
  const known = {}, levels = {};
  if (know !== 'none') [...world.places.values()].forEach((p, i) => { if (i % 3 !== 2) { levels[p.id] = 3; for (const c of p.cards ?? []) known[c] = 3; } });
  const state = stateOf(world, lines, fakeLearner({ knowness: known, levels }), { levels: 3, knownShare: 0.8 });
  const hints = readMapHints({});
  const P = (i) => 'p' + Math.min(NP - 1, i);
  const episodes = [0, 1, 2, 3, 4, 5].map((s) => ({ id: 'ep' + s, name: 'Opowieść ' + s, parts: [{ id: 'a', name: 'A', towers: [P(s * 9 + 1), P(s * 9 + 2), P(s * 9 + 4), P(s * 9 + 7)] }], checkpoints: [], towers: [] }));
  const layerInput = { hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [], episodes, labs: [], lessons: [] };
  const uni = routesInput(layerInput);
  const layers = layersOf({ ...uni.input, conquered: (id) => state.places.get(id)?.conquered === true });
  const island = (fresh ? islandFresh : islandOf)(world, lines, rgInputOf(world, () => undefined, hints), islandAnchors(layersOf(uni.input)));
  const map = island.map;
  const topIndex = topIndexOf(map);
  const hue = (key) => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length];
  const looks = new Map([...map.towers.keys()].map((id) => [id, towerLook(state.places.get(id), dueOf(state, id).length)]));
  const look = (id) => looks.get(id) ?? 'new';
  const conquered = (id) => state.places.get(id)?.conquered === true;
  const extent = islandExtent(island);
  const base = sceneOf(world, lines, state, island.geometry, { placeColour: hue, lineColour: new Map(), fallback: oklch(0.5, 0.05, 250) });
  const order = new Map(world.order.map((id, i) => [id, i]));
  const palette = mapPalette('light', 12);
  const needsOf = (id) => world.places.get(id)?.needs ?? [];
  const input3 = (at, tower = null, told = null, lookAt = null) => {
    const scene = viewScene(base, island, extent, lines, tower);
    const layer = regionLayerOf({
      island, lines, at, tower, lookAt, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item: null, told, conquered, topIndex, hue, order,
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: (id) => readyNow(state, id), towerLabel: (id) => id,
      needsOf, buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new'
    });
    return { layer, inp: map3DInputOf({ island, layer, scene, palette, heightScale: 1, pillarWidth: 1, focus: at, chosen: tower, goal: null }) };
  };
  return { world, island, map, input3, conquered, needsOf, layers };
}
`;
await build({
  stdin: { contents: entry, resolveDir: resolve('src/app/cogita/worldmap'), loader: 'ts', sourcefile: 'feedback2-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'fb2.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'fb2.js')).href);
const { AnimM, GlideM, Model, Gesture, Terrain, Walkers, Tip, Effort, From } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => { if (ok) passed += 1; else failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`); };
const info = (s) => console.log(`info ${s}`);
const f = (x, y) => ({ x, y });

/* -- 1: two-finger tilt ------------------------------------------------------------------------------------------------------- */
{
  const a0 = f(300, 500), b0 = f(500, 500);
  const cam = { x: 0, y: 0, h: 0, dist: 800, yaw: 0, tilt: 0.9 };
  const P = [0, 0, 0], vp = { w: 800, h: 600, dpr: 1 }, L = { minDist: 50, maxDist: 5000, islandDist: 2000, minTilt: 0.2, maxTilt: 1.5 };
  const two = (a1, b1) => Gesture.twoFinger(cam, vp, 1000, L, P, a0, b0, a1, b1);
  /* 2026-12-26 (owner: rotation and tilting at once) — no movement is chosen beforehand; pointer events come one finger at a time. */
  const rest = Gesture.twoStarted(a0, b0, f(303, 498), b0), one = two(f(300, 470), b0), slanted = two(f(303, 460), f(497, 462));
  const pinch = two(f(260, 500), f(540, 500)), twist = two(f(300, 540), f(500, 460)), pan = two(f(330, 500), f(530, 500)), both = two(f(300, 480), f(500, 400));
  const tilted = (c) => Math.abs(c.tilt - cam.tilt) > 1e-6, turned = (c) => Math.abs(c.yaw - cam.yaw) > 1e-6;
  check('1 · two fingers: resting ones do nothing; one finger alone, a pinch, a twist and a pan never tilt; both up tilt; both up while twisting turn and tilt',
    !rest && !tilted(one) && !tilted(pinch) && !turned(pinch) && pinch.dist < cam.dist && turned(twist) && !tilted(twist) && !tilted(pan) && !turned(pan) && tilted(slanted) && !turned(slanted) && tilted(both) && turned(both));
  const up = Gesture.twoFinger(cam, vp, 1000, L, P, a0, b0, f(300, 440), f(500, 440));
  const down = Gesture.twoFinger(cam, vp, 1000, L, P, a0, b0, f(300, 560), f(500, 560));
  check(`1 · direction (Google Maps): fingers up → towards the horizon (tilt ${cam.tilt.toFixed(2)} → ${up.tilt.toFixed(2)}), down → towards top-down (${down.tilt.toFixed(2)})`, up.tilt < cam.tilt && down.tilt > cam.tilt);
}

/* -- 5: the touch tooltip's anchor --------------------------------------------------------------------------------------------- */
{
  let p = Tip.tipPointer(null, { kind: 'down', x: 100, y: 100, touch: true });
  const afterDown = p;
  p = Tip.tipPointer(p, { kind: 'move', x: 180, y: 140, touch: true });
  const afterPan = p;
  p = Tip.tipPointer(p, { kind: 'pin', x: 160, y: 130, touch: true });
  const afterPin = p;
  let q = Tip.tipPointer(null, { kind: 'move', x: 50, y: 60, touch: false });
  q = Tip.tipPointer(q, { kind: 'pin', x: 300, y: 300, touch: true });
  check(`5 · tooltip anchor: a finger down sets it (${afterDown.x},${afterDown.y}); its pan leaves it (${afterPan.x},${afterPan.y}); the tapped thing's place moves it (${afterPin.x},${afterPin.y}); the mouse is followed and a pin never moves a mouse tooltip (${q.x},${q.y})`,
    afterDown.x === 100 && afterPan.x === 100 && afterPan.y === 100 && afterPin.x === 160 && afterPin.y === 130 && q.x === 50 && q.y === 60);
}

for (const NP of [86, 600]) {
  const S = X.synthetic(NP, 'mixed');
  const { map, island, conquered, needsOf } = S;
  const leafKey = [...map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null)?.key;

  /* -- 3: variants ----------------------------------------------------------------------------------------------------------- */
  {
    let pairs = 0, bad = 0, minDE = Infinity, maxHue = 0, focuses = 0;
    const why = [];
    for (const n of map.nodes.values()) {
      if (n.children.length < 2) continue;
      focuses += 1;
      const { inp } = S.input3(n.key);
      const byKey = new Map(inp.regions.map((r) => [r.key, r]));
      const childOf = (leaf) => { let k = leaf; for (let g = 0; g < 16 && k != null; g += 1) { const up = map.nodes.get(k)?.parent ?? null; if (up === n.key) return k; k = up; } return null; };
      const near = From.childNeighbours(inp.fields, childOf);
      const fam = From.toOklch(byKey.get(n.key).hue)[2];
      for (const c of n.children) {
        const h = From.toOklch(byKey.get(c).hue)[2];
        maxHue = Math.max(maxHue, Math.abs(((h - fam + 540) % 360) - 180));
        for (const o of near.get(c) ?? []) {
          if (o < c) continue;
          pairs += 1;
          const d = From.deltaE(byKey.get(c).tint, byKey.get(o).tint);
          minDE = Math.min(minDE, d);
          if (d < From.VARIANT_DE - 1e-9) { bad += 1; why.push(`${c}/${o} ${d.toFixed(3)}`); }
        }
      }
    }
    check(`3 · ${NP}: chosen region → neighbouring children differ (${pairs} pairs over ${focuses} regions, min ΔE ${minDE.toFixed(3)} ≥ ${From.VARIANT_DE}); every child in its family (hue within ${maxHue.toFixed(1)}° of the region's)`, pairs > 0 && bad === 0 && maxHue <= 16, why.slice(0, 5).join('; '));
  }

  /* -- 6: prerequisites bar -------------------------------------------------------------------------------------------------- */
  {
    let ok = true, sample = '';
    for (const id of [...map.towers.keys()].slice(0, 60)) {
      const p = Effort.prereqOf(needsOf(id), conquered);
      const want = new Set(needsOf(id));
      const done = [...want].filter((x) => conquered(x)).length;
      if (p.total !== want.size || p.done !== done || p.done > p.total) ok = false;
      if (sample === '' && p.total > 1 && p.done > 0) sample = `${id}: ${p.done}/${p.total}`;
    }
    check(`6 · ${NP}: the prerequisites bar counts the direct prerequisites conquered / all (e.g. ${sample})`, ok && sample !== '');
  }

  /* -- 8: walkers only from towers not conquered ------------------------------------------------------------------------------ */
  {
    let figs = 0, bad = 0, towers = 0, withConqueredBelow = 0;
    for (const id of [...map.towers.keys()].filter((t) => !conquered(t)).slice(0, 40)) {
      const { inp } = S.input3(map.leafOf.get(id), id);
      if (inp.figures.length === 0) continue;
      towers += 1;
      const ids = inp.figures.map((x) => x.key.split(':')[1]);
      if (needsOf(id).some((x) => conquered(x))) withConqueredBelow += 1;
      figs += ids.length;
      bad += ids.filter((x) => conquered(x)).length;
    }
    check(`8 · ${NP}: tower walkers start only at towers not conquered (${figs} walkers to ${towers} chosen towers, ${withConqueredBelow} of them with conquered towers below; ${bad} from a conquered one)`, figs > 0 && bad === 0);
  }

  /* -- 8: the helpers' way: link by link along the dependencies, round the towers, at one slow pace ------------------------------ */
  {
    let long = null, bad = 0, n = 0;
    const at = new Map([...map.towers.keys()].map((id) => [S.island.pos.get(id)?.join(), id]));
    for (const id of [...map.towers.keys()].filter((t) => !conquered(t))) {
      const { inp } = S.input3(map.leafOf.get(id), id);
      for (const fg of inp.figures) {
        n += 1;
        const ids = []; for (let i = 0; i + 1 < fg.path.length; i += 2) ids.push(at.get([fg.path[i], fg.path[i + 1]].join()));
        if (ids.at(-1) !== id || ids.some((x, i) => i > 0 && !needsOf(x).includes(ids[i - 1]))) bad += 1;
        if (long === null || Walkers.lengthOf(fg.path) > Walkers.lengthOf(long.path)) long = fg;
      }
      if (n > 400) break;
    }
    const L = Walkers.lengthOf(long.path), ms = AnimM.walkMs(L);
    let top = 0, near = Infinity;
    for (let t = 0; t < ms; t += 100) {
      top = Math.max(top, ((AnimM.walkShare(t + 100, ms) - AnimM.walkShare(t, ms)) * L) / 0.1);
      const d = AnimM.walkShare(t, ms) * L, p = Walkers.wayPoint(long.path, d, L);
      for (let i = 0; i + 1 < long.path.length; i += 2) near = Math.min(near, Math.hypot(p[0] - long.path[i], p[1] - long.path[i + 1]));
    }
    check(`8 · ${NP}: every helper goes link by link along the dependencies to the chosen tower (${n} ways, ${bad} not); the longest (${Math.round(L)} units) takes ${Math.round(ms / 1000)} s, neighbours (120 units) ${AnimM.walkMs(120) / 1000} s, never faster than ${top.toFixed(0)} units/s, round the towers (${near.toFixed(0)} from their middle)`,
      n > 0 && bad === 0 && ms <= 60000 && AnimM.walkMs(120) >= 1000 && AnimM.walkMs(120) <= 2000 && AnimM.walkMs(160) <= 2000 && near > 28 && AnimM.walkShare(0, ms) === 0 && Math.abs(AnimM.walkShare(ms, ms) - 1) < 1e-9);
  }

  /* -- 7: a gem per hub ------------------------------------------------------------------------------------------------------- */
  {
    const { inp } = S.input3(null);
    const m = Model.modelOf(inp, 'desktop', null);
    const amp = inp.reliefAmp;
    const ix = Model.proxiesOf(m, () => 4, amp).index;
    let bad = 0;
    for (const h of inp.hubs.filter((x) => x.pick)) {
      const q = ix.items.find((it) => it.target.kind === h.target.kind && (it.target.key ?? '') === (h.target.key ?? ''));
      const foot = Model.groundAt(m, h.x, h.y, amp);
      if (q === undefined || q.r !== h.r || q.h1 < foot + Model.hubGemBase(h) + Model.hubGemH(h) - 1e-6) bad += 1;
    }
    const leafKey = [...map.nodes.values()].find((x) => x.children.length === 0 && x.parent !== null).key, li = S.input3(leafKey).inp, way = [];
    for (let k = leafKey; k !== null; k = map.nodes.get(k).parent) way.push(k);
    const lifted = new Map(li.hubs.filter((h) => h.lift).map((h) => [h.key, h]));
    check(`7 · ${NP}: the selected region's gem and those above it (${way.length} + Start) are larger, higher and in full colour, no other`, lifted.size === way.length + 1 && lifted.get(leafKey)?.lift === 2 && way.slice(1).every((k) => lifted.get(k)?.lift === 1) && lifted.get('~start')?.lift === 1 && way.every((k) => lifted.get(k).gem !== undefined) && Model.hubGemH({ lift: 2 }) > 2 * Model.hubGemH({}));
    const g = new X.Group();
    const kit = X.createHubs(g, { uSun: { value: [0, 1, 0] } }, 'desktop');
    const R = inp.roles;
    kit.update(inp.hubs.map((h) => ({ h, foot: 0 })), [], () => 0, inp.palette, R, false, 1.3);
    /* The gem: the octahedron 0 … 1 high, 0.62 wide (the satellites' diamond is taller than wide on its own scale, 0.62 … 1.24). */
    let gems = -1;
    kit.group.traverse((o) => { if (!o.isInstancedMesh || o.geometry.attributes.position.count !== 24) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; if (Math.abs(b.min.y) < 1e-6 && Math.abs(b.max.y - 1) < 1e-6 && Math.abs(b.max.x - 0.62) < 1e-6) gems = o.count; });
    check(`7 · ${NP}: a gem on every hub (${gems} drawn for ${inp.hubs.length} hubs), each hub's pick proxy reaches the gem's top with the hub's own radius (${bad} not)`, gems === inp.hubs.length && bad === 0);
  }

  /* -- 9: story walkers ------------------------------------------------------------------------------------------------------- */
  {
    let shown = 0, bad = 0, views = 0, nearest = Infinity;
    const why = [];
    for (const n of [{ key: null }, ...[...map.nodes.values()].filter((x) => x.parent !== null)]) {
      const { inp, layer } = S.input3(n.key);
      const ws = inp.walkers ?? [];
      if (ws.length === 0) { bad += 1; why.push(`no walker in ${n.key}`); continue; }
      if (n.key === null) {
        const w0 = ws[0], st0 = S.layers.stories.find((x) => x.id === w0.id), hit = S.input3(null, null, w0.id);
        const want = new Set([...st0.required, ...st0.stations.map((x) => x.tower)].filter((t) => island.pos.has(t))).size;
        const quiet = layer.routes.length === 0 && layer.stops.length === 0;
        check(`9 · ${NP}: at the island no way is drawn; a click on a walker shows its story's whole way and its ${want} towers numbered`, quiet && hit.layer.routes.length === 1 && hit.layer.routes[0].strong && hit.layer.stops.length === want && hit.layer.stops.filter((x) => x.mark !== undefined).map((x) => x.mark).join() === [...new Set(st0.stations.map((x) => x.tower))].map((_, k) => k + 1).join());
      }
      views += 1; shown += ws.length;
      if (ws.length > Walkers.WALKER_MAX.desktop || Walkers.walkersShown(ws, 'phone').length > Walkers.WALKER_MAX.phone) { bad += 1; why.push('too many'); }
      const towerAtKey = new Map([...island.pos].map(([id, p]) => [`${Math.round(p[0])},${Math.round(p[1])}`, id]));
      for (const w of ws) {
        const st = S.layers.stories.find((x) => x.id === w.id);
        const towers = new Set(st.stations.map((x) => x.tower));
        const isOwn = (x, y) => [...towers].some((t) => { const p = island.pos.get(t); return p !== undefined && Math.hypot(p[0] - x, p[1] - y) < 1; });
        const isHub = (x, y) => [...island.hubs.values()].some((h) => Math.hypot(h.x - x, h.y - y) < 1);
        if (!isOwn(w.points[0], w.points[1]) || !isOwn(w.points.at(-2), w.points.at(-1))) { bad += 1; why.push(`${w.id} does not start and end at its towers`); }
        /* 2026-12-25 (PATHS.md §5): the way is a gentle curve between its places (bundled with the other stories) — a point of it that
           is a tower is one of its own (was: every point its tower or a hub; the map check: its stations lie on it). */
        for (let i = 0; i + 1 < w.points.length; i += 2) {
          const tw = towerAtKey.get(`${Math.round(w.points[i])},${Math.round(w.points[i + 1])}`);
          if (tw !== undefined && !towers.has(tw) && !isHub(w.points[i], w.points[i + 1])) { bad += 1; why.push(`${w.id} point ${i / 2} is a tower not of its story`); break; }
        }
        const still = Walkers.walkerAt(w, 12345, 'reduced');
        if (Math.abs(Math.hypot(still.x - w.points[0], still.y - w.points[1]) - Walkers.WALKER_SIDE) > 1e-6 || still.step !== (w.waits === undefined ? -1 : Walkers.SITS)) { bad += 1; why.push('reduced motion: not standing at its first tower'); }
        for (let t = 0; t < 120000; t += 1500) {
          const p = Walkers.walkerAt(w, t, 'full');
          let dmin = Infinity;
          for (let i = 2; i + 1 < w.points.length; i += 2) {
            const ax = w.points[i - 2], ay = w.points[i - 1], bx = w.points[i], by = w.points[i + 1];
            const L2 = (bx - ax) ** 2 + (by - ay) ** 2, u = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / L2));
            dmin = Math.min(dmin, Math.hypot(p.x - (ax + u * (bx - ax)), p.y - (ay + u * (by - ay))));
          }
          for (const id of towers) { const q = island.pos.get(id); if (q !== undefined) nearest = Math.min(nearest, Math.hypot(p.x - q[0], p.y - q[1])); }
          if (dmin > 2 * Walkers.WALKER_SIDE) { bad += 1; why.push(`${w.id} off its way by ${dmin.toFixed(2)}`); break; }
        }
      }
    }
    check('9 · the story man is grey; the mouse coming near makes him blink orange shortly, then grey again; with the mouse over him he is orange all the time; no blinking without motion', JSON.stringify([[false, null, 'full'], [false, Walkers.WALKER_BLINK_MS / 2, 'full'], [false, Walkers.WALKER_BLINK_MS * 2.5, 'full'], [false, Walkers.WALKER_BLINK_MS / 2, 'off'], [true, 0, 'full'], [true, 5000, 'full'], [true, 0, 'off']].map((a) => Walkers.walkerColour(...a))) === JSON.stringify([0, 1, 0, 0, 1, 1, 1].map((k) => (k === 1 ? Walkers.WALKER_ORANGE : Walkers.WALKER_GREY))) && Walkers.WALKER_BLINK_MS * Walkers.WALKER_BLINKS <= 1000);
    const a = Walkers.walkerAt({ key: 'k', id: 'k', colour: [0, 0, 0], points: [0, 0, 100, 0] }, 1000, 'full'), b = Walkers.walkerAt({ key: 'k', id: 'k', colour: [0, 0, 0], points: [0, 0, 100, 0] }, 2000, 'full');
    const speed = Math.abs(b.x - a.x);
    /* Owner 2026-12-20: two kinds of story men — his story can be understood now (walks), or something is missing (sits). */
    {
      const all = S.input3(null).inp.walkers ?? [], lackOf = (id) => S.layers.stories.find((x) => x.id === id).required.filter((t) => !S.conquered(t)).length;
      const sit = all.filter((w) => w.waits !== undefined), go = all.filter((w) => w.waits === undefined);
      check(`9 · ${NP}: who walks lacks no required tower (${go.length}), who sits does (${sit.length}), with the numbers of his story; walking ones come first`, all.length > 0 && sit.length > 0 && go.every((w) => lackOf(w.id) === 0)
        && sit.every((w) => w.waits.total - w.waits.done === lackOf(w.id) && lackOf(w.id) > 0) && all.every((w, i) => i === 0 || all[i - 1].waits === undefined || w.waits !== undefined));
      const here = (w, t, m = 'full') => Walkers.walkerAt(w, t, m), far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
      const w = sit[0], up = { ...w, waits: undefined }, T = 50000;
      const [rose] = Walkers.keepWalkers([w], [up], T), [down] = Walkers.keepWalkers([rose], [w], T + 9000), [same] = Walkers.keepWalkers([rose], [{ ...up }], T + 4000);
      check(`9 · ${NP}: a waiting man sits still (with and without motion); when his story is ready he stands up where he is and goes on, and sits down where he is`,
        far(here(w, 0), here(w, 90000)) === 0 && here(w, 0).step === Walkers.SITS && here(w, 0, 'reduced').step === Walkers.SITS
        && far(here(w, T), here(rose, T)) < 1e-6 && here(rose, T).step >= 0 && Math.max(far(here(rose, T), here(rose, T + 2500)), far(here(rose, T), here(rose, T + 5000))) > 5 /* 2026-12-25: two looks — at a turn of his way (a hub left the way he came) 5 s may bring him back near where he rose */
        && far(here(rose, T + 9000), here(down, T + 9000)) < 1e-6 && far(here(down, T + 9000), here(down, T + 99000)) < 1e-6 && far(here(same, T + 7000), here(rose, T + 7000)) < 1e-6);
      check(`9 · ${NP}: a waiting man is never orange; with the mouse over him only lighter`, [null, 0, Walkers.WALKER_BLINK_MS / 2].every((ms) => Walkers.walkerColour(false, ms, 'full', true) === Walkers.WALKER_GREY) && Walkers.walkerColour(true, 0, 'full', true) === Walkers.WALKER_LIGHT);
      const sits = X.personSpheres(Walkers.SITS), top = (l) => Math.max(...l.map((q) => q[0] + q[2]));
      check(`9 · ${NP}: sitting is another shape: lower (${top(sits).toFixed(2)} of ${top(X.personSpheres(-1)).toFixed(2)}), the feet stretched forward`, Math.abs(top(sits) - Walkers.SIT_H) < 0.03 && sits[0][5] > 0.2 && sits[1][5] > 0.2 && sits.length === 4);
    }
    check(`9 · ${NP}: story walkers in ${views} views (${shown} in all), each on its story's way through its own towers, never more than ${Walkers.WALKER_MAX.desktop} (phone ${Walkers.WALKER_MAX.phone}), standing at the first tower with reduced motion; slow (${speed.toFixed(1)} units/s)`,
      views > 0 && bad === 0 && speed <= 10, why.slice(0, 5).join('; '));
    check(`9 · ${NP}: walkers pass beside their towers, never through one (nearest ${nearest.toFixed(1)} > radius 28)`, nearest > 28);
  }

  /* -- 10 + 11: margin, slopes ------------------------------------------------------------------------------------------------ */
  {
    const { inp } = S.input3(leafKey);
    const m = Model.modelOf(inp, 'desktop', null);
    const t = m.terrain, amp = inp.reliefAmp, Sp = inp.relief.spacing;
    /* 10: nothing stands or runs in the margin. */
    const inMargin = (x, y) => Terrain.innerDepth(t, x, y) < 0;
    const badT = inp.towers.filter((q) => inMargin(q.x, q.y)).length;
    const badH = inp.hubs.filter((h) => inMargin(h.x, h.y)).length;
    const badP = (inp.padsAt ?? []).filter((p) => inMargin(p.x, p.y)).length;
    let badL = 0;
    for (const r of inp.ribbons) for (let i = 0; i + 1 < r.points.length; i += 2) if (Terrain.innerDepth(t, r.points[i], r.points[i + 1]) < -2) { badL += 1; break; }
    /* A tap in the margin is the water's (Map3D.pickAt: isShore → water → one level up). */
    let shoreN = 0, shoreOk = 0, landOk = 0, landN = 0, soft = 0, cliff = 0, coastN = 0, landCells = 0, innerCells = 0;
    const ch = Terrain.coastCharacter(t.coastSeed ?? 0, Sp);
    for (let j = 0; j < t.ny; j += 1) for (let i = 0; i < t.nx; i += 1) {
      const k = j * t.nx + i, x = t.x0 + i * t.step, y = t.y0 + j * t.step, d = t.depth[k], w = t.wide?.[k] ?? t.margin ?? 0, inner = d - w;
      if (d > 0) landCells += 1;
      if (inner > 0) innerCells += 1;
      if (d > 4 && inner < -4) { shoreN += 1; if (Model.isShore(m, x, y)) shoreOk += 1; }
      if (inner > 4 && (i + j) % 7 === 0) { landN += 1; if (!Model.isShore(m, x, y)) landOk += 1; }
      if (Math.abs(inner) < t.step * 0.6) {
        coastN += 1;
        const sc = ch(x, y) * (1 - Terrain.smooth((t.margin ?? 0) * 1.02, (t.margin ?? 0) * 1.5, w));
        if (sc < 0.3) soft += 1; else if (sc > 0.7) cliff += 1;
      }
    }
    check(`10 · ${NP}: the coastal margin (${(t.margin ?? 0).toFixed(0)} units, soft stretches up to ${(Terrain.SOFT_MAX_K * Sp).toFixed(0)}) holds no tower (${badT}), hub (${badH}), pad (${badP}) or line (${badL})`, badT === 0 && badH === 0 && badP === 0 && badL === 0);
    check(`10 · ${NP}: a tap in the margin is the water's (${shoreOk}/${shoreN} shore points), on the island's own land never (${landOk}/${landN} land)`, shoreN > 0 && shoreOk === shoreN && landOk === landN);
    check(`10 · ${NP}: the coast is varied: soft ${(100 * soft / coastN).toFixed(0)} %, cliff ${(100 * cliff / coastN).toFixed(0)} %, between ${(100 * (coastN - soft - cliff) / coastN).toFixed(0)} % of ${coastN} coast points (both ≥ 10 %)`, soft / coastN >= 0.1 && cliff / coastN >= 0.1);
    info(`10 · ${NP}: the margin adds ${(100 * (landCells - innerCells) / innerCells).toFixed(0)} % land round the island's own (${innerCells} → ${landCells} cells)`);
    /* Static: the same terrain for a new learner (heights never follow progress). */
    const fresh = X.synthetic(NP, 'none').input3(leafKey).inp;
    const m2 = Model.modelOf(fresh, 'desktop', null);
    let diff = 0;
    for (let k = 0; k < t.relief.length; k += 7) diff = Math.max(diff, Math.abs(t.relief[k] - m2.terrain.relief[k]), Math.abs(t.depth[k] - m2.terrain.depth[k]));
    check(`10/11 · ${NP}: margin and slopes are static (max difference new learner vs progress ${diff.toFixed(6)})`, diff < 1e-6);
    /* Owner 2026-12-20 ("every tower has an area that is completely flat around"): the ground flows — outside the footprints little of the
       land is level (slope < 3 %), while the towers keep the height of the staircase (within a third of a step). */
    {
      const r = inp.relief;
      const box = [r.x0, r.y0, r.x0 + (r.nx - 1) * r.cell, r.y0 + (r.ny - 1) * r.cell];
      const keep = [...inp.fields.seat.map((p) => [p[0], p[1], 28 * X.Relief.TOWER_FLAT]), ...(inp.padsAt ?? []).map((p) => [p.x, p.y, (p.r ?? 8) + 26])];
      const stair = X.Relief.reliefFromFields({ ...inp.fields, keep }, box, r.ampRef / Sp / X.Relief.AMP_K, 1, false);
      const mS = Model.modelOf({ ...inp, relief: stair }, 'desktop', null);
      const pads = Model.padsOf(inp, t.step);
      const level = (tt) => {
        const a2 = X.Relief.massifAmp(amp, tt.ampRef);
        let flat = 0, all = 0;
        for (let j = 1; j < tt.ny - 1; j += 2) for (let i = 1; i < tt.nx - 1; i += 2) {
          const k = j * tt.nx + i, x = tt.x0 + i * tt.step, y = tt.y0 + j * tt.step;
          if (tt.depth[k] - (tt.wide?.[k] ?? 0) < 10 || pads.some((p) => Math.hypot(x - p[0], y - p[1]) < p[2])) continue;
          all += 1;
          if (Math.hypot(tt.grad[k * 6] + tt.grad[k * 6 + 2] * amp + tt.grad[k * 6 + 4] * a2, tt.grad[k * 6 + 1] + tt.grad[k * 6 + 3] * amp + tt.grad[k * 6 + 5] * a2) < 0.03) flat += 1;
        }
        return flat / all;
      };
      const now = level(t), was = level(mS.terrain);
      const off = inp.fields.seat.map(([x, y]) => Math.abs(Terrain.reliefSample(r, x, y, 'h') - Terrain.reliefSample(stair, x, y, 'h')) / X.Relief.STEP_K).sort((p, q) => p - q);
      check(`11 · ${NP}: flowing ground — ${(100 * now).toFixed(0)} % of the open land is level (as terraces ${(100 * was).toFixed(0)} %); towers keep their height (95 %: ${off[Math.floor(off.length * 0.95)].toFixed(2)} of a step off, most ${off[off.length - 1].toFixed(2)})`, now < 0.13 && now < was * 0.75 && off[Math.floor(off.length * 0.95)] < 0.34);
    }
    /* Owner 2026-12-20: a selected region or group: its men (one per tower not conquered, at most 24) come to its centre and build there. */
    {
      const why = [];
      let seen = 0;
      for (const n of S.map.nodes.values()) {
        const { layer, inp: q } = S.input3(n.key), open = n.towers.filter((id) => !S.conquered(id)), hub = S.island.hubs.get(n.key);
        if (open.length === 0) { if (q.figures.length > 0) why.push(n.key + ': men though all is conquered'); continue; }
        seen += 1;
        if (q.gather !== 'hub:' + n.key || q.figures.length !== Math.min(open.length, q.figures.length) || q.figures.length > 24 || (open.length <= 24 && q.figures.length !== open.length)) why.push(`${n.key}: ${q.figures.length} men for ${open.length} towers`);
        for (const g of q.figures) {
          if (!open.includes(g.home)) why.push(n.key + ': a man from ' + g.home);
          if (g.path.at(-2) !== hub.x || g.path.at(-1) !== hub.y) why.push(n.key + ': a way that ends elsewhere');
          if (q.towers.some((t) => Math.hypot(t.x - g.post.x, t.y - g.post.y) < t.r + 4)) why.push(n.key + ': a man inside a tower');
        }
      }
      check(`wall · ${NP}: every selected region or group (${seen}) gathers its towers not conquered yet at its centre, nobody inside a tower`, seen > 3 && why.length === 0, why.slice(0, 4).join('; '));
      check(`wall · ${NP}: nothing selected: nobody gathers`, S.input3(null).inp.figures.length === 0);
    }
    /* 2026-12-25 (the owner: "when I'm only focused on a part because I'm going through it, the persons aren't traveling to this tower
       or to the center") — a tower zoomed onto, nothing chosen (`lookAt`): the same men come as when it is chosen, round it, but
       without its foundation drawn; when nobody would come to it, the region's centre keeps them. */
    {
      const why = [];
      let same = 0, back = 0;
      for (const id of [...map.towers.keys()].slice(0, 60)) {
        const leaf = map.leafOf.get(id);
        const chosen = S.input3(leaf, id).inp, looked = S.input3(leaf, null, null, id), region = S.input3(leaf).inp;
        const homes = (q) => q.figures.map((f) => f.home).sort().join(' ');
        if (looked.layer.chain != null) why.push(id + ': its foundation drawn though only looked at');
        if (chosen.figures.length > 0) {
          same += 1;
          if (looked.inp.gather !== id || homes(looked.inp) !== homes(chosen)) why.push(`${id}: looked at ${looked.inp.gather} (${looked.inp.figures.length}), chosen ${chosen.gather} (${chosen.figures.length})`);
        } else {
          back += 1;
          if (looked.inp.gather !== region.gather || homes(looked.inp) !== homes(region)) why.push(`${id}: nobody comes to it, yet the region's men left (${looked.inp.gather})`);
        }
      }
      check(`look · ${NP}: a tower zoomed onto draws the same men as when chosen (${same}), without its foundation; nobody for it: the centre keeps them (${back})`, same > 3 && why.length === 0, why.slice(0, 4).join('; '));
    }
    /* 11: no slope above 45° within a tower's footprint + 4 units. */
    const am = X.Relief.massifAmp(amp, t.ampRef);
    const steep = [];
    for (let j = 0; j < t.ny; j += 1) for (let i = 0; i < t.nx; i += 1) {
      const k = j * t.nx + i;
      if (t.depth[k] < 2) continue;
      const gx = t.grad[k * 6] + t.grad[k * 6 + 2] * amp + t.grad[k * 6 + 4] * am, gy = t.grad[k * 6 + 1] + t.grad[k * 6 + 3] * amp + t.grad[k * 6 + 5] * am;
      if (Math.hypot(gx, gy) > 1) steep.push([t.x0 + i * t.step, t.y0 + j * t.step]);
    }
    let worst = Infinity, worstId = '', near = 0;
    for (const q of inp.towers) {
      let d = Infinity;
      for (const s of steep) { const e = Math.hypot(s[0] - q.x, s[1] - q.y); if (e < d) d = e; }
      const room = d - q.r;
      if (room < worst) { worst = room; worstId = q.id; }
      if (room < 4) near += 1;
    }
    check(`11 · ${NP}: no slope above 45° (tan > 1) within a tower's footprint + 4 units (closest: ${worst.toFixed(1)} units past ${worstId}'s footprint; ${near} towers closer; ${steep.length} steep cells in all)`, near === 0);
    /* The owner's second word (screenshot 150): no spikes. Near every tower, hub, satellite and Start no vertex differs from a neighbour
       by more than 45°; nowhere on land does a vertex stand above all its neighbours by more than 0.4 of a grid step. */
    const H = new Float32Array(t.nx * t.ny);
    for (let k = 0; k < H.length; k += 1) H[k] = t.base[k] + t.relief[k] * amp + t.massif[k] * am;
    const things = [...inp.towers.map((q) => [q.id, q.x, q.y, q.r]), ...inp.hubs.map((h) => ['hub ' + h.key, h.x, h.y, 20]), ...(inp.padsAt ?? []).map((p) => [p.kind, p.x, p.y, p.r ?? 10]), ['Start', 0, 0, 20]];
    let peaks = 0, peakMax = 0, tooSteep = 0, steepMax = 0, steepAt = '', inland = 0;
    for (let j = 1; j < t.ny - 1; j += 1) for (let i = 1; i < t.nx - 1; i += 1) {
      const k = j * t.nx + i, x = t.x0 + i * t.step, y = t.y0 + j * t.step;
      if (t.depth[k] < 2) continue;
      let hi = -Infinity, sl = 0;
      for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) if (di !== 0 || dj !== 0) { const q = H[k + dj * t.nx + di]; hi = Math.max(hi, q); sl = Math.max(sl, Math.abs(H[k] - q) / (Math.hypot(di, dj) * t.step)); }
      peakMax = Math.max(peakMax, H[k] - hi);
      if (H[k] - hi > 0.4 * t.step) peaks += 1;
      if (t.depth[k] - (t.wide?.[k] ?? 0) > 0) inland = Math.max(inland, sl);
      if (sl <= steepMax && sl <= 1) continue;
      for (const th of things) if (Math.hypot(x - th[1], y - th[2]) - th[3] < Sp * 0.25) { if (sl > 1) tooSteep += 1; if (sl > steepMax) { steepMax = sl; steepAt = th[0]; } break; }
    }
    check(`11 · ${NP}: no vertex near a tower, hub, satellite or Start differs from a neighbour by more than 45° (steepest ${steepMax.toFixed(2)} near ${steepAt}; ${tooSteep} over; steepest anywhere inland ${inland.toFixed(2)})`, tooSteep === 0 && steepMax > 0);
    check(`11 · ${NP}: no isolated peak on the island (highest vertex above all its neighbours: ${peakMax.toFixed(1)} units, grid step ${t.step.toFixed(1)})`, peaks === 0);
    check(`149 · ${NP}: no fire mark in the map (${inp.buildings.length} buildings)`, inp.buildings.every((b) => b.kind !== 'campfire' && !b.id.startsWith('~fire')));
  }
}

/* -- 12 (owner 2026-12-21, screenshot: towers with some twenty prerequisites on flat land) ------------------------------------------- */
{
  const S = X.synthetic(86, 'none', true, true), { inp } = S.input3(null);
  const F = inp.fields, amp = inp.reliefAmp, r = inp.relief;
  const z = F.seat.map(([x, y]) => Terrain.reliefSample(r, x, y, 'h') * amp);
  const many = F.towers.map((_, i) => i).filter((i) => F.below[i] >= 14), none = F.towers.map((_, i) => i).filter((i) => F.below[i] === 0);
  const mean = (l) => l.reduce((s, i) => s + z[i], 0) / l.length;
  const idx = new Map(F.towers.map((id, i) => [id, i]));
  const falls = F.towers.flatMap((id, i) => S.needsOf(id).map((n) => z[idx.get(n)] - z[i]));
  check(`12 · a mixed region: ${many.length} towers with 14 and more prerequisites (longest chain 1) stand ${mean(many).toFixed(0)} units high, ${none.length} foundations ${mean(none).toFixed(0)} (at least 25 between them; it was 12), no prerequisite more than a step above (${Math.max(...falls).toFixed(1)} of ${(X.Relief.STEP_K * amp).toFixed(0)})`,
    many.length > 10 && mean(many) - mean(none) >= 25 && Math.max(...falls) <= X.Relief.STEP_K * amp * 1.1);
  /* The coast under high ground: how steeply it climbs from one grid step to the next (world units per unit), over the whole margin. */
  const t = Model.modelOf(inp, 'desktop', null).terrain, steep = [];
  for (let j = 1; j < t.ny - 1; j += 1) for (let i = 1; i < t.nx - 1; i += 1) {
    const k = j * t.nx + i;
    if (!(t.depth[k] > 0) || t.depth[k] > (t.wide?.[k] ?? t.margin ?? 0)) continue;
    steep.push((Math.hypot(t.relief[k + 1] - t.relief[k - 1], t.relief[k + t.nx] - t.relief[k - t.nx]) * amp) / (2 * t.step));
  }
  steep.sort((a, b) => a - b);
  const p95 = steep[Math.floor(steep.length * 0.95)], top = steep[steep.length - 1];
  check(`12 · a high coast comes down as a slope, not as a wall: 95 % of the margin climbs at most ${p95.toFixed(2)} per unit, the steepest single point ${top.toFixed(2)} (grid step ${t.step.toFixed(1)}; it was 2.15 and 4.62)`, p95 <= 1.7 && top <= 4);
  check('12 · the height of a field: chain or number, whichever says more', X.Relief.standUnits(8, 8) === 8 && X.Relief.standUnits(1, 22) > 8 && X.Relief.standUnits(0, 0) === 0);
}

/* -- 11: the slope room's price: neighbouring towers' distance and the island's own land (with / without the room) -------------- */
{
  /* Nearest neighbours; a direct prerequisite pair may stand NEAR_D apart, any other pair FAR_D (rgPlace: the same rule before and after). */
  const nearest = (island) => {
    const ids = [...island.pos.keys()], P = ids.map((id) => island.pos.get(id));
    const edges = new Set(island.map.edges.map(([a, b]) => a < b ? a + '|' + b : b + '|' + a));
    const rel = (a, b) => edges.has(a < b ? a + '|' + b : b + '|' + a);
    let minRel = Infinity, minFar = Infinity;
    const ds = P.map((p, i) => { let d = Infinity; P.forEach((q, j) => { if (i === j) return; const e = Math.hypot(p[0] - q[0], p[1] - q[1]); d = Math.min(d, e); if (rel(ids[i], ids[j])) minRel = Math.min(minRel, e); else minFar = Math.min(minFar, e); }); return d; });
    return { min: Math.min(...ds), mean: ds.reduce((s, x) => s + x, 0) / ds.length, minRel, minFar };
  };
  const area = (island) => {
    const F = island.fields, g = F.grid;
    let n = 0;
    for (let k = 0; k < g.label.length; k += 1) if (g.label[k] >= 0 || g.label[k] === -2) n += 1;
    return n * g.step * g.step;
  };
  for (const [name, make] of [['gospelsShaped', () => X.gospelsIsland()], ['86 towers', () => X.synthetic(86, 'none', true).island]]) {
    globalThis.__rgSlopes = false;
    const before = make();
    globalThis.__rgSlopes = undefined;
    const after = make();
    const a = nearest(before), b = nearest(after);
    const A0 = area(before), A1 = area(after);
    info(`11 · ${name}: nearest-neighbour distance min ${a.min.toFixed(1)} → ${b.min.toFixed(1)}, mean ${a.mean.toFixed(1)} → ${b.mean.toFixed(1)}; closest prerequisite pair ${a.minRel.toFixed(1)} → ${b.minRel.toFixed(1)}, closest other pair ${a.minFar.toFixed(1)} → ${b.minFar.toFixed(1)}; the island's own land ${(A0 / 1e6).toFixed(2)} → ${(A1 / 1e6).toFixed(2)} M units² (${(100 * (A1 / A0 - 1)).toFixed(1)} %)`);
    check(`11 · ${name}: the spacing rule holds as before (prerequisite pairs ≥ NEAR_D ${X.Place.NEAR_D.toFixed(1)}: ${b.minRel.toFixed(1)}, other pairs ≥ FAR_D ${X.Place.FAR_D.toFixed(1)}: ${b.minFar.toFixed(1)}; mean neighbour distance within 2 %: ${b.mean.toFixed(1)} vs ${a.mean.toFixed(1)}) and the island not much larger (${(100 * (A1 / A0 - 1)).toFixed(1)} % ≤ 25 %)`,
      b.minRel >= X.Place.NEAR_D - 0.5 && b.minFar >= X.Place.FAR_D - 0.5 && b.mean >= 0.98 * a.mean && A1 / A0 <= 1.25);
  }
}

/* -- Green regions stand apart from the grass ---------------------------------------------------------------------------------------- */
{
  let least = Infinity, rgb = Infinity, worst = '';
  for (const [light, hour] of [['light', 12], ['dark', 12], ['day', 7], ['day', 12], ['day', 19], ['day', 23]]) {
    const p = X.mapPalette(light, hour), grass = X.grassColour(p.land, p.dark);
    for (const c of X.RG_COLOURS) for (const v of From.VARIANTS) {
      const hue = From.variantOf(c, v), t = From.groundTint(hue, p.land, p.dark, 0.16), d = From.deltaE(t, grass);
      if (d < least) { least = d; worst = `${c} ${light} ${hour}`; }
      rgb = Math.min(rgb, Math.hypot(...t.map((x, i) => x - grass[i])) / 255);
    }
  }
  const greens = X.RG_COLOURS.filter((c) => From.greenness(c) > 0.5).length;
  check(`green: every region colour and variant stands apart from the grass, by day and night (least ΔE ${least.toFixed(3)} at ${worst}; rgb ${rgb.toFixed(2)} > 0.1, the shader's plain ground); ${greens} of ${X.RG_COLOURS.length} families treated as green`, least >= 0.06 && rgb > 0.1 && greens === 2);
}

/* -- What a selection changes glides --------------------------------------------------------------------------------------------- */
{
  const g = new GlideM.Glide(), at = (v, t, on = true) => g.to('k', [v], t, on)[0];
  const first = at(0, 0), start = at(10, 100), mid = at(10, 100 + GlideM.GLIDE_MS / 2), back = at(0, 100 + GlideM.GLIDE_MS / 2), end = at(0, 5000);
  const L = (key, strength) => ({ key, kind: 'chain', points: [0, 0, 9, 9], colour: [1, 2, 3], width: 2, style: 'solid', strength, casing: false, rank: 1, target: null });
  const sp = GlideM.splitRibbons([L('a', 1), L('b', 1), L('c', 1)], [L('a', 1), L('b', 0.5), L('d', 1)]), ks = (l) => l.map((r) => r.key).join('');
  check('selection: values move evenly, turn round from where they are, stand at once without motion; only lines that changed fade', first === 0 && start === 0 && Math.abs(mid - 5) < 1e-9 && Math.abs(back - 5) < 1e-9 && end === 0 && at(7, 5001, false) === 7 && ks(sp.kept) === 'a' && ks(sp.come) === 'bd' && ks(sp.gone) === 'bc');
}

/* -- 8: the person's feet step -------------------------------------------------------------------------------------------------- */
{
  const s0 = X.personSpheres(0.25), s1 = X.personSpheres(0.75), st = X.personSpheres(-1);
  {
    const W = Walkers;
    check(`9 · size: close up as high as the trees (${W.walkerHeight(0.1, 'desktop')}, trees 17 to 30), from afar at most twice that (${W.walkerHeight(9, 'desktop')}, phone ${W.walkerHeight(9, 'phone')}); the reach stays wide (${W.WALKER_REACH.mouse} px, touch ${W.WALKER_REACH.touch} px)`, W.walkerHeight(0.1, 'desktop') >= 17 && W.walkerHeight(0.1, 'phone') <= 30 && W.walkerHeight(9, 'desktop') <= 48 && W.walkerHeight(9, 'phone') <= 48 && W.WALKER_REACH.mouse >= 30 && W.WALKER_REACH.touch >= 40);
    const foot = { x: 100, y: 100 }, head = { x: 100, y: 60 };
    const v = { w: 800, h: 600 }, no = { left: 0, right: 0, top: 0, bottom: 0 }, cw = 200, ch = 90;
    const card = (x, y) => W.cardOverWalker({ x, y: y + 40 }, { x, y }, cw, ch, v, no);
    const path = [...Array(41)].map((_, i) => [200 + i * 10, 300 + i * 5]);
    check('9 · card: it goes with the walking man, centred over his head and clear of the arrow; under him at the top edge; always inside the map', path.every(([x, y]) => { const [l, t] = card(x, y); return l + cw / 2 === x && t + ch === y - W.WALKER_CARD_GAP; })
      && card(400, 60)[1] > 100 && [[-900, 300], [2000, 300], [400, -500], [400, 1500]].every(([x, y]) => { const [l, t] = card(x, y); return l >= 0 && t >= 0 && l + cw <= v.w && t + ch <= v.h; }));
    check('9 · click: the whole body counts (feet, middle, head: 0 px away; 10 px beside: 10)', [100, 80, 60].every((y) => W.walkerPxDistance(foot, head, 100, y) === 0) && W.walkerPxDistance(foot, head, 110, 80) === 10);
    check('9 · arrow: none far away or without a mouse, full when near, always on touch', W.arrowAt(200, false) === 0 && W.arrowAt(null, false) === 0 && W.arrowAt(60, false) === 1 && W.arrowAt(null, true) === 1);
  }
  check(`8 · the walker is four spheres (${s0.length}); walking, its feet swing in turn (left foot forward ${s0[0][5].toFixed(2)} → ${s1[0][5].toFixed(2)}), standing they rest side by side (${st[0][5]}, ${st[1][5]})`,
    s0.length === 4 && s0[0][5] > 0 && s1[0][5] < 0 && s0[1][5] < 0 && st[0][5] === 0 && st[1][5] === 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
