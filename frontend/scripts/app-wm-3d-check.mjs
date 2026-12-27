/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S PURE PARTS (`src/app/cogita/worldmap/map3d/`), without a browser:
 *   1. the camera's matrices are three.js's (a PerspectiveCamera at the same eye, target and fov projects every point the same);
 *   2. camera limits: tilt 30°–65°, distance between its bounds, the target on the island, the eye above the ground and outside towers;
 *      gestures keep the ground point under the finger / pointer; flights start and end where they should, reduced motion cuts;
 *   3. levels: a flight to the island, a top region, a deepest region and a tower's surroundings ends at levels 0, 1, 2, 3;
 *   4. projection and occlusion: a tower top in the open is seen, a point under the ground or behind a tower is hidden;
 *   5. CPU raycast picking: the grid index finds what a brute force finds; the ray through a visible tower's projected middle hits it;
 *   6. label layout: never overlapping, on the screen, the budget kept, the chosen first, hidden tower names left out;
 *   7. LOD and tiers: trees grow with the zoom, deeper borders by level, phone/desktop tier, DPR caps, the budget numbers;
 *   8. the terrain: CPU heights are the mesh's, continuous; the region raster finds the regions; borders exist between neighbours;
 *   9. the builder from synthetic worlds (86 and 600 towers, regions as in the regions view): what stands at each level, colours,
 *      the ways on the grass (2026-12-26: every way at every level, one state each, no gap, no strip laid over the ground), labs; the
 *      CPU model (trees never on a tower);
 *  10. three.js stays in the lazy chunk: Map3D's own bundle has no WebGLRenderer; the GL part is a separate chunk.
 *  13. 2026-12-25 the conquered look: the banner's colour follows the held tone (the guardians' hues); its pole never shorter than
 *      BANNER_MIN_PX at the farthest zoom (measured by projecting the kit's instance matrices); a conquered tower differs from a stub
 *      or a locked drum in colour (its pale top) and in silhouette (plaza, banner, no crown).
 *
 *   node scripts/app-wm-3d-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-3d-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as Cam from './map3d/m3Camera';
export * as Pick from './map3d/m3Pick';
export * as Labels from './map3d/m3Labels';
export * as Lod from './map3d/m3Lod';
export * as Terrain from './map3d/m3Terrain';
export * as Anim from './map3d/m3Anim';
export * as Wall from './map3d/m3Wall';
export * as Model from './map3d/m3Model';
export * as Gesture from './map3d/m3Gesture';
export * as Relief from './map3d/m3Relief';
export { map3DInputOf, ownOf, LOW_H } from './map3d/m3FromRegions';
export * as Ways from './map3d/m3Ways';
export * as Fields from './regions/rgFields';
export { pathTo } from './regions/rgBuild';
export * as Tower from './map3d/gl/models/tower';
export * as Banner from './map3d/m3Banner';
export { toneHue } from './map3d/m3Guardians';
export { lightUniforms } from './map3d/gl/m3Kit';
export { Group, Matrix4, Vector3 as V3 } from 'three';
export { PerspectiveCamera, Vector3 } from 'three';
import { generatedWorld, fakeLearner, chemiaShaped, gospelsShaped } from './wmFixtures';
import { islandFresh } from './regions/rgIsland';
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { stateOf } from './wmState';
import { sceneOf } from './wmScene';
import { oklch } from './wmColors';
import { mapPalette } from './wmDaylight';
export { mapPalette };
import { dueOf, readyNow } from './wmViews';
import { rgInputOf } from './regions/rgBuild';
import { islandOf } from './regions/rgIsland';
import { islandAnchors, islandExtent, regionLayerOf, topIndexOf, viewScene } from './regions/rgView';
import { layersOf, routesInput } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';
import { RG_COLOURS } from './regions/MapView';

/** Round 4: the island of a shaped fixture (Chemia-like 86 or Gospels-like 117 towers), built fresh. */
export function shapedIsland(kind) {
  const c = kind === 'chemia' ? chemiaShaped({ hints: true }) : gospelsShaped();
  const world = readWorld(c.world);
  const lines = linesOf(world, c.world.flows);
  return { island: islandFresh(world, lines, rgInputOf(world, () => undefined, readMapHints(c.mapHints)), []), world };
}

/** The regions view's world of the r6/r7 harness: generated towers in a "structure: up" area tree, labs, episodes. */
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
    hints: readMapHints({ labs: [{ of: 'ws0', needs: ['p0', 'p' + Math.min(last, 40)], uses: ['p1'], open: 'all', method: 'M' }] }),
    isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [],
    episodes: [{ id: 'ep1', name: 'Odcinek 1', parts: [{ id: 'a', name: 'A', towers: ['p1', 'p2', 'p5'] }], checkpoints: [], towers: [] }],
    labs: [0, 25, 47].map((i, n) => ({ id: 'ws' + n, name: 'Lab ' + (n + 1), towers: ['p' + Math.min(last, i), 'p' + Math.min(last, i + 1)], review: [], methods: [] })),
    lessons: []
  };
  const uni = routesInput(layerInput);
  const layers = layersOf({ ...uni.input, conquered: (id) => state.places.get(id)?.conquered === true });
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, layerInput.hints), islandAnchors(layersOf(uni.input)));
  const map = island.map;
  const topIndex = topIndexOf(map);
  const hue = (key) => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length];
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
  const palette = mapPalette('light', 12);
  return { world, island, map, view, palette, state };
}
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'm3check-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'm3.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'm3.js')).href);
const { Cam, Pick, Labels, Lod, Terrain, Anim, Wall, Model, Gesture, Relief } = X;

let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
let seed = 11;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const DEG = Math.PI / 180;

/* -- 1. The camera's matrices are three.js's ------------------------------------------------------------------------------------- */
{
  let worst = 0, worstInv = 0;
  for (let k = 0; k < 120; k += 1) {
    const c = { x: 600 * rnd() - 300, y: 600 * rnd() - 300, dist: 80 + 3000 * rnd(), yaw: (rnd() * 2 - 1) * Math.PI, tilt: Cam.TILT_MIN + rnd() * (Cam.TILT_MAX - Cam.TILT_MIN) };
    const vp = { w: 300 + Math.round(900 * rnd()), h: 300 + Math.round(700 * rnd()) };
    const M = Cam.matricesOf(c, vp, 2000);
    const cam = new X.PerspectiveCamera(Cam.FOV, vp.w / vp.h, M.near, M.far);
    cam.position.set(...M.eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(...Cam.to3(c.x, c.y, Cam.AIM_H));
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    for (let i = 0; i < 6; i += 1) {
      const p = Cam.to3(c.x + (rnd() - 0.5) * c.dist, c.y + (rnd() - 0.5) * c.dist, 80 * rnd());
      const a = Cam.projectM(M, vp, p);
      if (a.w <= 0) continue;
      const v = new X.Vector3(...p).project(cam);
      const bx = (v.x * 0.5 + 0.5) * vp.w, by = (0.5 - v.y * 0.5) * vp.h;
      worst = Math.max(worst, Math.hypot(a.x - bx, a.y - by), Math.abs(a.z - v.z) * 1000);
      /* The ray through the projected point passes through the point. */
      const r = Cam.rayAt(M, vp, a.x, a.y);
      const to = [p[0] - r.o[0], p[1] - r.o[1], p[2] - r.o[2]];
      const L = Math.hypot(...to);
      worstInv = Math.max(worstInv, Math.hypot(to[0] / L - r.d[0], to[1] / L - r.d[1], to[2] / L - r.d[2]));
    }
  }
  check('projection = three.js PerspectiveCamera (120 cameras, px and depth)', worst < 1e-3, `worst ${worst}`);
  check('rayAt is the inverse of the projection', worstInv < 1e-6, `worst ${worstInv}`);
  const c0 = { x: 0, y: 0, dist: 500, yaw: 0, tilt: Cam.TILT_DEFAULT };
  const e = Cam.eyeGround(c0);
  check('yaw 0 looks north (the eye south of the target)', Math.abs(e[0]) < 1e-9 && e[1] < 0);
  const M0 = Cam.matricesOf(c0, { w: 400, h: 400 }, 2000);
  const east = Cam.projectGround(M0, { w: 400, h: 400 }, 50, 0, Cam.AIM_H), north = Cam.projectGround(M0, { w: 400, h: 400 }, 0, 50, Cam.AIM_H);
  check('east is right, north is up on the screen at yaw 0', east.x > 200 && Math.abs(east.y - 200) < 1 && north.y < 200 && Math.abs(north.x - 200) < 1e-6);
}

/* -- 9 (first: later sections use it). The builder from synthetic worlds ------------------------------------------------------- */
const worlds = {};
for (const NP of [86, 600]) {
  const s = X.synthetic(NP);
  const t0 = performance.now();
  const levels = {};
  const leafKey = [...s.map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null)?.key ?? null;
  const topKey = [...s.map.nodes.values()].find((n) => n.parent === null && n.children.length > 0)?.key ?? null;
  for (const [name, at, tower] of [['island', null, null], ['top', topKey, null], ['leaf', leafKey, null], ['tower', leafKey, s.map.nodes.get(leafKey).towers[0]]]) {
    const v = s.view(at, tower);
    levels[name] = X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: at, chosen: tower, goal: null });
  }
  const ms = (performance.now() - t0) / 4;
  worlds[NP] = { s, levels, leafKey, topKey };
  const isl = levels.island, leaf = levels.leaf;
  check(`builder ${NP}: one tower per place, inside the island box`, isl.towers.length === s.island.pos.size && isl.towers.every((t) => t.x >= isl.box[0] && t.x <= isl.box[2] && t.y >= isl.box[1] && t.y <= isl.box[3]), `${isl.towers.length} vs ${s.island.pos.size}`);
  check(`builder ${NP}: levels 0 / 1 / 2 / 3 by focus and choice`, isl.level === 0 && levels.top.level === 1 && leaf.level === 2 && levels.tower.level === 3, `${isl.level} ${levels.top.level} ${leaf.level} ${levels.tower.level}`);
  /* Owner 2026-12-19 (evening, point 3): above a deepest region every tower is small and all equal (LOW_H); the work heights stand only
     inside the focused deepest region (the terrain stays the same at every level — `heights` below). */
  const lowAll = (i) => i.towers.every((t) => Math.abs(t.height - X.LOW_H) < 1e-6 && t.discs === 0);
  check(`builder ${NP}: at the island and a region of regions every tower is small and equal (${X.LOW_H})`, lowAll(isl) && lowAll(levels.top));
  /* 2026-12-27 (the owner: the guardian and the flag "only shown when the tower is displayed fully"): exactly the small towers are marked so. */
  check(`builder ${NP}: above a deepest region every tower is marked small (no guardian, no banner); in one exactly its own are not`,
    [isl, levels.top].every((i) => i.towers.every((t) => t.small === true)) && leaf.towers.filter((t) => t.small !== true).map((t) => t.id).sort().join(' ') === [...s.map.nodes.get(leafKey).towers].sort().join(' '));
  /* Owner 2026-12-19: nothing tappable above a deepest region; evening (point 5): in a deepest region EVERY tower answers (a tower of
     another region switches region and tower in one click). */
  check(`builder ${NP}: nothing is tappable at the island or a region of regions; in a deepest region every tower`, isl.towers.every((t) => !t.pick) && levels.top.towers.every((t) => !t.pick) && leaf.towers.every((t) => t.pick));
  const focusTowers = new Set(s.map.nodes.get(worlds[NP].leafKey).towers);
  const fullIn = leaf.towers.filter((t) => focusTowers.has(t.id) && !t.conquered);
  check(`builder ${NP}: in the focused region towers stand at full height (own part + discs)`, fullIn.length > 0 && fullIn.every((t) => t.height >= t.discs * t.discH - 1e-6 && t.height > 2.6), `${fullIn.length}`);
  check(`builder ${NP}: a conquered tower is a low plinth with its band, washed towers keep 0–1`, leaf.towers.every((t) => !t.conquered || t.height <= 2.6 + 1e-6) && leaf.towers.every((t) => t.wash >= 0 && t.wash <= 1 && t.band.length === 3));
  check(`builder ${NP}: deepest regions have rings, every region a tint`, isl.regions.filter((r) => r.leaf).every((r) => r.rings.length > 0 && r.rings.every((g) => g.length >= 6 && g.length % 2 === 0)) && isl.regions.every((r) => r.tint.length === 3));
  /* 2026-12-26 (the owner: "all the paths are staying for all time. It isn't changing. The only thing, if a path is selected to get to a
     tower, then it's shown"; replaces: ribbons from the region level on, trodden / paved, gold edges) — no strip lies on the grass of the
     landscape; every way of the island is there at the island, a region, a deepest region and with a tower chosen: the same strands, the
     same walked ones, none coloured; only a chosen way (the route, a picked path) is lit — and changes nothing else. */
  check(`builder ${NP}: nothing is laid over the ground (no ribbon at any level, with a tower chosen too)`, [isl, levels.top, leaf, levels.tower].every((i) => i.ribbons.length === 0));
  {
    const ins = [isl, levels.top, leaf, levels.tower];
    check(`builder ${NP}: roles and hubs handed over, no look without the hints`, ins.every((i) => i.roles !== undefined && Array.isArray(i.hubs) && i.hubs.length > 0 && i.look === undefined));
    check(`builder ${NP}: every way at every level, the same whatever is focused or chosen (${isl.ways.strands.length} strands)`, isl.ways.strands.length > 0 && ins.every((i) => i.ways.strands === isl.ways.strands && i.ways.key === isl.ways.key && i.ways.lit.every((x) => x === 0)));
    const v = s.view(leafKey, null), T = v.scene.trails;
    const of = (l, i) => isl.ways.strands.flatMap((st, n) => (st.members.includes(T.laneTrail[i]) ? [n] : []));
    const byLane = v.scene.lanes.map((l, i) => ({ l, on: of(l, i) }));
    const walkedOk = byLane.every(({ l, on }) => on.length > 0 && (l.style !== 'walked' || on.every((n) => isl.ways.walked[n] === 1)));
    const roads = new Set(v.layer.roads.filter((r) => r.walked === true).flatMap((r) => isl.ways.strands.flatMap((st, n) => (st.members.includes(r.trail) ? [n] : []))));
    const gone = new Set(byLane.filter(({ l }) => l.style === 'walked').flatMap(({ on }) => on));
    check(`builder ${NP}: a way is worn exactly where the learner has walked (a lane, or a conquered tower's road)`, walkedOk && [...isl.ways.walked].every((w, n) => (w === 1) === (gone.has(n) || roads.has(n))), `${gone.size} by lanes, ${roads.size} by roads`);
    const pickL = byLane[Math.floor(byLane.length / 2)], input = (more) => X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: leafKey, chosen: null, goal: null, ...more });
    const lit = input({ route: [pickL.l.section] }), one = input({ layer: { ...v.layer, chosenPath: pickL.l.section } });
    const litOk = (w) => w.strands === isl.ways.strands && [...w.walked].join('') === [...isl.ways.walked].join('') && [...w.lit].every((x, n) => (x === 1) === pickL.on.includes(n));
    check(`builder ${NP}: a chosen way (the route, a path picked from its tower) is coloured on its own strands (${pickL.on.length}) and nothing else changes`, litOk(lit.ways) && litOk(one.ways));
    /* No gap: along every lane and road the ground's own lookup (the shader's twin) finds a way right there, on every kind of ground. */
    const f = X.Ways.wayFieldOf(isl.ways.strands), lines = [...v.scene.lanes.map((l) => l.points), ...v.layer.roads.map((r) => r.points)];
    let holes = 0, asked = 0, wrong = 0;
    const seg = (x, y, p, k) => { const dx = p[k] - p[k - 2], dy = p[k + 1] - p[k - 1], L2 = dx * dx + dy * dy, u = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - p[k - 2]) * dx + (y - p[k - 1]) * dy) / L2)); return Math.hypot(x - p[k - 2] - dx * u, y - p[k - 1] - dy * u); };
    for (const p of lines) for (let k = 2; k + 1 < p.length; k += 2) {
      const L = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
      for (let d = 0; d <= L; d += 4) { const u = L === 0 ? 0 : d / L, q = X.Ways.wayAt(f, p[k - 2] + (p[k] - p[k - 2]) * u, p[k - 1] + (p[k + 1] - p[k - 1]) * u); asked += 1; if (q === null || q.d > 2.5) holes += 1; }
    }
    /* … and beside the ways it finds the nearest of all of them, up to its reach. */
    for (let k = 0; k < 400; k += 1) {
      const st = isl.ways.strands[Math.floor(rnd() * isl.ways.strands.length)].points, i = 2 * Math.floor(rnd() * (st.length / 2)), x = st[i] + (rnd() - 0.5) * 2.4 * f.reach, y = st[i + 1] + (rnd() - 0.5) * 2.4 * f.reach;
      let d = Infinity;
      for (const { points: p } of isl.ways.strands) for (let j = 2; j + 1 < p.length; j += 2) d = Math.min(d, seg(x, y, p, j));
      const q = X.Ways.wayAt(f, x, y);
      if (Math.abs((q === null ? f.reach : q.d) - Math.min(d, f.reach)) > 0.65) wrong += 1;
    }
    const cells = [...f.cells].filter((_, i) => i % 4 === 3), busy = cells.filter((n) => n > 0);
    check(`builder ${NP}: no gap in any way (${asked} points along ${lines.length} lanes and roads), the lookup finds the nearest way`, holes === 0 && wrong === 0, `${holes} holes, ${wrong} of 400 wrong`);
    check(`builder ${NP}: the ways cost the ground little (cells with a way ${busy.length} of ${cells.length}, ${(f.entries / Math.max(1, busy.length)).toFixed(1)} pieces each, at most ${Math.max(...busy)})`, busy.length / cells.length < 0.75 && f.entries / busy.length < 12 && Math.max(...busy) <= X.Ways.WAY_MAX);
  }
  const allLabs = [isl, levels.top, leaf, levels.tower].flatMap((i) => i.labs);
  /* 2026-12-22 (order C.8): a lab is the same house at a stage 0–10 — no seals, no defenders (without `labStages` every lab stands at 0). */
  check(`builder ${NP}: labs from the layer, each at stage 0 without labStages, none with seals or defenders`, allLabs.length > 0 && allLabs.every((l) => l.stage === 0 && !('seals' in l) && !('defenders' in l) && !('broken' in l)), `${allLabs.length}`);
  /* Owner 2026-12-19: ONE amplitude per world (was r8 Part 3: a higher massif and calmer hills at the island) — hills and massif at the
     reference A for every focus. */
  const am = (i) => Relief.massifAmp(i.reliefAmp, i.relief.ampRef);
  check(`builder ${NP}: the relief — one amplitude for every focus: hills and massif 1 × A (A = ${isl.relief.ampRef.toFixed(0)} = ${Relief.AMP_K} × spacing ${isl.relief.spacing.toFixed(0)}; evening: a little higher, was 0.75)`, isl.relief !== null && [isl, levels.top, leaf, levels.tower].every((i) => Math.abs(i.reliefAmp - isl.relief.ampRef) < 1e-6 && Math.abs(am(i) - isl.relief.ampRef) < 1e-6) && Math.abs(isl.relief.ampRef - Relief.AMP_K * isl.relief.spacing) < 1e-6 && Relief.AMP_K > 0.75);
  /* Owner 2026-12-19: the ground at fixed world points is identical for focus = null, a group, a region, a leaf; evening (point 3): the
     towers are small and equal above a deepest region, so their heights are compared between the non-leaf levels only. */
  {
    const focusInputs = [['island', isl], ['group', levels.top], ['leaf', leaf]];
    const reg = s.map.regions.find((r) => r.parent !== null && r.children.length > 0) ?? s.map.regions.find((r) => r.parent !== null);
    if (reg !== undefined) { const v = s.view(reg.key, null); focusInputs.push(['region', X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: reg.key, chosen: null, goal: null })]); }
    const b = isl.box, pts = [];
    for (let i = 1; i < 6; i += 1) for (let j = 1; j < 6; j += 1) pts.push([b[0] + ((b[2] - b[0]) * i) / 6, b[1] + ((b[3] - b[1]) * j) / 6]);
    const sig = (inp) => { const mm = Model.modelOf(inp, 'desktop', null); return { g: pts.map(([x, y]) => Model.groundAt(mm, x, y, inp.reliefAmp)), h: new Map(inp.towers.map((t) => [t.id, t.height])) }; };
    const sigs = focusInputs.filter(([k]) => k !== 'leaf').map(([k, inp]) => [k, sig(inp)]);
    const leafG = sig(leaf).g;
    const [, s0] = sigs[0];
    let worstG = 0, towerDiff = 0;
    for (const [, si] of sigs.slice(1)) {
      si.g.forEach((g, k) => { worstG = Math.max(worstG, Math.abs(g - s0.g[k])); });
      for (const [id, h] of si.h) if (Math.abs(h - (s0.h.get(id) ?? -1)) > 1e-6) towerDiff += 1;
    }
    leafG.forEach((g, k) => { worstG = Math.max(worstG, Math.abs(g - s0.g[k])); });
    check(`heights ${NP}: ground constant for focus ${sigs.map(([k]) => k).join(' / ')} / leaf at ${pts.length} fixed points (worst Δ ${worstG.toFixed(3)}); towers equal above a deepest region (${towerDiff} differ)`, worstG < 1e-3 && towerDiff === 0);
  }
  check(`builder ${NP}: the focused region's box contains its towers`, leaf.focusBox !== null && [...focusTowers].every((id) => { const t = leaf.towers.find((q) => q.id === id); return t.x >= leaf.focusBox[0] - 1 && t.x <= leaf.focusBox[2] + 1 && t.y >= leaf.focusBox[1] - 1 && t.y <= leaf.focusBox[3] + 1; }));
  check(`builder ${NP}: fast enough (${ms.toFixed(1)} ms per input)`, ms < 400);
  const m = Model.modelOf(leaf, 'desktop', null);
  worlds[NP].model = m;
  const near = m.trees.filter((tr) => leaf.towers.some((t) => Math.hypot(tr[0] - t.x, tr[1] - t.y) < t.r + 2));
  check(`model ${NP}: no tree stands on a tower`, near.length === 0, `${near.length}`);
  const m2 = Model.modelOf({ ...leaf, towers: leaf.towers.map((t) => ({ ...t, height: t.height + 1 })) }, 'desktop', m);
  check(`model ${NP}: the layout's grid and raster are reused for the same hash`, m2.grid === m.grid && m2.raster === m.raster && m2.terrain === m.terrain);
}

/* -- 2. Limits, gestures, flights -------------------------------------------------------------------------------------------- */
{
  const { model: m } = worlds[86];
  const vp = { w: 390, h: 640 };
  const L = Cam.limitsOf(m.input.box, vp, m.typical);
  const amp = m.input.reliefAmp;
  const solids = m.input.towers.map((t) => ({ x: t.x, y: t.y, r: t.r, top: Model.groundAt(m, t.x, t.y, amp) + t.height + 1 }));
  const ground = (x, y) => Model.groundAt(m, x, y, amp);
  const aim = (x, y) => Model.aimHeight(m, x, y, amp);
  /* r8 (owner): more freedom — tilt 12°–88°, closer than before (22), out to 2.4 × the island, the target a little past the edge. */
  check('limits (r8): tilt 12°–88°, distance 22 … 2.4 × the island fit, compass back to 52°', Math.abs(Cam.TILT_MIN - 12 * DEG) < 1e-9 && Math.abs(Cam.TILT_MAX - 88 * DEG) < 1e-9 && L.minDist === 22 && Math.abs(L.maxDist / L.islandDist - 2.4) < 1e-9 && Math.abs(Cam.compassOf({ x: 0, y: 0, dist: 100, yaw: 1, tilt: 0.3 }).tilt - 52 * DEG) < 1e-9);
  let bad = 0, inside = 0, offIsland = 0;
  const wFit = Math.max(L.box[2] - L.box[0], L.box[3] - L.box[1]);
  for (let k = 0; k < 400; k += 1) {
    const c = { x: m.input.box[0] - 800 + rnd() * 3000, y: m.input.box[1] - 800 + rnd() * 3000, dist: rnd() * L.maxDist * 2, yaw: rnd() * 7 - 3.5, tilt: rnd() * Math.PI / 2, h: rnd() * 200 - 50 };
    const o = Cam.clampCam(c, L, ground, solids, aim);
    const [ex, ey, eh] = Cam.eyeGround(o);
    const over = Cam.overshootOf(L, o.dist);
    if (o.tilt < Cam.TILT_MIN - 1e-9 || o.tilt > Cam.TILT_MAX + 1e-9 || o.dist < L.minDist - 1e-9 || o.dist > L.maxDist + 1e-9) bad += 1;
    if (o.x < L.box[0] - over - 1e-6 || o.x > L.box[2] + over + 1e-6 || o.y < L.box[1] - over - 1e-6 || o.y > L.box[3] + over + 1e-6) bad += 1;
    if (over > 0.5 * wFit + 1e-6 || over > 0.3 * o.dist + 1e-6) offIsland += 1;
    if (o.dist < L.maxDist - 1e-6 && eh < ground(ex, ey) + 8 - 1e-6) bad += 1;
    if (o.dist < L.maxDist - 1e-6 && solids.some((s) => Math.hypot(ex - s.x, ey - s.y) < s.r && eh < s.top)) inside += 1;
  }
  check('clampCam: tilt 12°–88°, distance bounds, target on the island or a little past it, eye above the ground (400 cameras, aimed)', bad === 0, `${bad}`);
  check('clampCam: the target leaves the island by at most half its side and 0.3 × the distance (the island stays in the picture)', offIsland === 0, `${offIsland}`);
  check('clampCam: the eye never inside a tower', inside === 0, `${inside}`);
  /* The new extremes: tilt 12° close to the highest hill, 88° straight down onto a tower, from the closest distance. */
  {
    let hx = 0, hy = 0, hh = -Infinity;
    for (let k = 0; k < 3000; k += 1) { const x = m.input.box[0] + rnd() * (m.input.box[2] - m.input.box[0]), y = m.input.box[1] + rnd() * (m.input.box[3] - m.input.box[1]); const h = ground(x, y); if (h > hh) { hh = h; hx = x; hy = y; } }
    let worst = Infinity, inT = 0;
    for (const yaw of [0, 1.3, 2.6, -2]) for (const off of [-140, -70, 0, 70]) {
      const lo = Cam.clampCam({ x: hx + Math.sin(yaw) * off, y: hy + Math.cos(yaw) * off, dist: 22, yaw, tilt: 12 * DEG }, L, ground, solids, aim);
      const e = Cam.eyeGround(lo);
      worst = Math.min(worst, e[2] - ground(e[0], e[1]));
      const t = m.input.towers[Math.floor(rnd() * m.input.towers.length)];
      const top = Cam.clampCam({ x: t.x, y: t.y, dist: 22, yaw, tilt: 88 * DEG }, L, ground, solids, aim);
      const f = Cam.eyeGround(top);
      if (solids.some((s) => Math.hypot(f[0] - s.x, f[1] - s.y) < s.r && f[2] < s.top)) inT += 1;
      worst = Math.min(worst, f[2] - ground(f[0], f[1]));
    }
    check(`extremes: tilt 12° beside the highest hill (${hh.toFixed(0)}) and 88° over towers at the closest distance — the eye stays ≥ 8 above the ground, never inside a tower`, worst >= 8 - 1e-6 && inT === 0, `lowest ${worst.toFixed(2)}, inside ${inT}`);
  }
  /* reaim: the same picture with the target on the ground. */
  {
    let worst = 0, onGround = 0;
    for (let k = 0; k < 60; k += 1) {
      const c = { x: m.input.box[0] + rnd() * (m.input.box[2] - m.input.box[0]), y: m.input.box[1] + rnd() * (m.input.box[3] - m.input.box[1]), dist: 200 + rnd() * 2000, yaw: rnd() * 6 - 3, tilt: (15 + rnd() * 70) * DEG };
      const r = Cam.reaim(c, aim);
      const A = Cam.matricesOf(c, vp, m.span), B = Cam.matricesOf(r, vp, m.span);
      for (let i = 0; i < 5; i += 1) {
        const p = Cam.to3(c.x + (rnd() - 0.5) * 400, c.y + (rnd() - 0.5) * 400, rnd() * 80);
        const a = Cam.projectM(A, vp, p), b = Cam.projectM(B, vp, p);
        if (a.w > 0) worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y));
      }
      /* Evening 2026-12-19: higher staircase terrain — a random low eye may stand inside a hill (then nothing changes, by design). */
      const E0 = Cam.eyeGround(c);
      if (Math.abs(Cam.aimOf(r) - aim(r.x, r.y)) < 0.5 || E0[2] <= aim(E0[0], E0[1])) onGround += 1;
    }
    check('reaim: the picture does not move (60 cameras, < 1e-6 px) and the target lands on the aim height', worst < 1e-6 && onGround >= 58, `${worst} px, ${onGround}/60`);
  }
  let panErr = 0, zoomErr = 0;
  for (let k = 0; k < 60; k += 1) {
    const c = Cam.clampCam({ x: rnd() * 200, y: rnd() * 200 - 400, dist: 300 + rnd() * 1500, yaw: rnd() * 6 - 3, tilt: 30 * DEG + rnd() * 0.5 }, L, ground, solids, aim);
    const fx = 100 + rnd() * 190, fy = 300 + rnd() * 300, tx = fx + rnd() * 80 - 40, ty = fy + rnd() * 80 - 40;
    const g0 = Cam.groundUnder(Cam.matricesOf(c, vp, m.span), vp, fx, fy, Cam.aimOf(c));
    const p = Cam.panCam(c, vp, m.span, fx, fy, tx, ty);
    const g1 = Cam.groundUnder(Cam.matricesOf(p, vp, m.span), vp, tx, ty, Cam.aimOf(c));
    if (g0 !== null && g1 !== null) panErr = Math.max(panErr, Math.hypot(g0[0] - g1[0], g0[1] - g1[1]));
    const z = Cam.zoomCam(c, vp, m.span, L, 1.3, fx, fy);
    const h1 = Cam.groundUnder(Cam.matricesOf(z, vp, m.span), vp, fx, fy, Cam.aimOf(c));
    if (g0 !== null && h1 !== null) zoomErr = Math.max(zoomErr, Math.hypot(g0[0] - h1[0], g0[1] - h1[1]));
  }
  check('pan keeps the ground point under the finger', panErr < 1e-6, `${panErr}`);
  check('zoom keeps the ground point under the pointer', zoomErr < 1e-6, `${zoomErr}`);
  /* r8: the pivot — turning, tilting and pinching about a ground point keep it where it is on the screen (mouse and two fingers). */
  {
    let worst = 0, n = 0;
    for (let k = 0; k < 80; k += 1) {
      const c = Cam.clampCam({ x: rnd() * 400 - 200, y: rnd() * 400 - 600, dist: 150 + rnd() * 1500, yaw: rnd() * 6 - 3, tilt: (20 + rnd() * 60) * DEG }, L, ground, solids, aim);
      const sx = 40 + rnd() * (vp.w - 80), sy = 60 + rnd() * (vp.h - 120);
      const M0 = Cam.matricesOf(c, vp, m.span), r = Cam.rayAt(M0, vp, sx, sy);
      const t = Pick.rayGround(m.terrain, amp, r.o, r.d, M0.far, Model.groundTop(m, amp) + 1);
      if (t === null) continue;
      const P = [r.o[0] + r.d[0] * t, -(r.o[2] + r.d[2] * t), r.o[1] + r.d[1] * t];
      const dx = rnd() * 300 - 150, dy = rnd() * 200 - 100;
      const o = Gesture.mouseOrbit(c, P, dx, dy);
      const tilted = Math.abs(o.tilt - c.tilt - dy * Gesture.ORBIT_TILT) > 1e-9; // reached a tilt limit: still a rigid turn
      const after = Cam.clampCam(o, { ...L, minDist: 1, maxDist: 1e9 }, () => -1e9, [], aim);
      const q = Cam.projectM(Cam.matricesOf(after, vp, m.span), vp, Cam.to3(P[0], P[1], P[2]));
      worst = Math.max(worst, Math.hypot(q.x - sx, q.y - sy)); n += 1;
      void tilted;
      const f0 = [{ x: sx - 40, y: sy }, { x: sx + 40, y: sy }], tw = rnd() - 0.5, sc = 0.7 + rnd() * 0.6;
      const f1 = [{ x: sx - 40 * sc * Math.cos(tw), y: sy - 40 * sc * Math.sin(tw) }, { x: sx + 40 * sc * Math.cos(tw), y: sy + 40 * sc * Math.sin(tw) }];
      const two = Cam.clampCam(Gesture.twoFinger(c, vp, m.span, { ...L, minDist: 1, maxDist: 1e9 }, P, f0[0], f0[1], f1[0], f1[1]), { ...L, minDist: 1, maxDist: 1e9 }, () => -1e9, [], aim);
      const q2 = Cam.projectM(Cam.matricesOf(two, vp, m.span), vp, Cam.to3(P[0], P[1], P[2]));
      worst = Math.max(worst, Math.hypot(q2.x - sx, q2.y - sy));
    }
    check(`pivot: a mouse orbit and a two-finger turn + pinch keep the ground point under the cursor / fingers (${n} gestures, < 1 px)`, n > 50 && worst < 1, `${worst.toFixed(4)} px`);
  }
  /* r8: directions — one rule for mouse and touch. */
  {
    const c = Cam.clampCam({ x: 0, y: -300, dist: 700, yaw: 0.4, tilt: 45 * DEG }, L, ground, solids, aim);
    const P = [c.x, c.y, Cam.aimOf(c)];
    const down = Gesture.mouseOrbit(c, P, 0, 60), up = Gesture.mouseOrbit(c, P, 0, -60);
    const a0 = { x: 150, y: 300 }, b0 = { x: 250, y: 300 };
    const tdown = Gesture.twoFinger(c, vp, m.span, L, P, a0, b0, { x: 150, y: 340 }, { x: 250, y: 341 });
    check('direction: drag DOWN looks more from above, drag UP more from the side — mouse and two fingers alike', down.tilt > c.tilt && up.tilt < c.tilt && tdown.tilt > c.tilt);
    const M0 = Cam.matricesOf(c, vp, m.span);
    const pv = Cam.projectM(M0, vp, Cam.to3(...P));
    /* A ground point below the pivot on the screen (the near side): a drag to the right moves it to the right. */
    const near = Cam.groundUnder(M0, vp, pv.x, pv.y + 120, P[2]);
    const right = Gesture.mouseOrbit(c, P, 40, 0);
    const nb = Cam.projectM(Cam.matricesOf(right, vp, m.span), vp, Cam.to3(near[0], near[1], P[2]));
    check('direction: a mouse orbit drag to the right moves the near side of the ground to the right (grabbing a turntable at its near rim)', nb.x > pv.x + 5, `${(nb.x - pv.x).toFixed(1)} px`);
    /* Twist clockwise on the screen (y down): a point right of the fingers' middle moves down — the picture turns with the fingers. */
    const side = Cam.groundUnder(M0, vp, pv.x + 100, pv.y, P[2]);
    const f0 = [{ x: pv.x - 50, y: pv.y }, { x: pv.x + 50, y: pv.y }], k = 0.3;
    const f1 = [{ x: pv.x - 50 * Math.cos(k), y: pv.y - 50 * Math.sin(k) }, { x: pv.x + 50 * Math.cos(k), y: pv.y + 50 * Math.sin(k) }];
    const tw = Gesture.twoFinger(c, vp, m.span, L, P, f0[0], f0[1], f1[0], f1[1]);
    const sb = Cam.projectM(Cam.matricesOf(tw, vp, m.span), vp, Cam.to3(side[0], side[1], P[2]));
    check('direction: a clockwise twist turns the picture clockwise (the map follows the fingers)', sb.y > pv.y + 5, `${(sb.y - pv.y).toFixed(1)} px`);
    check('two fingers: a twist about the middle only turns (no tilt)', Math.abs(tw.tilt - c.tilt) < 1e-9);
    /* 2026-12-26 (owner: "the double touch should give rotation and tilting at once") */
    const at = Gesture.twoFinger(c, vp, m.span, L, P, f0[0], f0[1], { x: f1[0].x, y: f1[0].y - 60 }, { x: f1[1].x, y: f1[1].y - 60 });
    check('two fingers: a twist while both go up turns AND tilts at once', Math.abs(at.yaw - c.yaw) > 0.1 && at.tilt < c.tilt - 0.05, `yaw ${(at.yaw - c.yaw).toFixed(2)}, tilt ${(at.tilt - c.tilt).toFixed(2)}`);
    const pinch = Gesture.twoFinger(c, vp, m.span, L, P, f0[0], f0[1], { x: pv.x - 80, y: pv.y }, { x: pv.x + 80, y: pv.y });
    check('two fingers: spreading them zooms in towards the point between them', pinch.dist < c.dist * 0.7);
  }
  const o = Cam.orbitCam({ x: 0, y: 0, dist: 500, yaw: 3, tilt: 1 }, 0.5, 2);
  check('orbit wraps the yaw and clamps the tilt', o.tilt === Cam.TILT_MAX && o.yaw > -Math.PI && o.yaw < Math.PI);
  const a = { x: 0, y: 0, dist: 2000, yaw: 3, tilt: 0.6 }, b = { x: 500, y: 300, dist: 200, yaw: -3, tilt: 1.0 };
  const f = { from: a, to: b, t0: 1000, ms: Cam.flightMs(a, b, 'full') };
  const mid = Cam.flightAt(f, 1000 + f.ms / 2);
  check('flight: starts at the start, ends at the end, 450–1000 ms', JSON.stringify(Cam.flightAt(f, 1000)) === JSON.stringify({ ...a, yaw: a.yaw, dist: a.dist }) || Math.abs(Cam.flightAt(f, 1000).dist - a.dist) < 1e-6);
  check('flight: ends exactly at the target', Cam.flightAt(f, 1000 + f.ms) === b && f.ms >= 450 && f.ms <= 1000, `${f.ms}`);
  check('flight: turns the short way (3 → −3 rad passes π)', Math.abs(mid.yaw) > 3 - 1e-9 || Math.abs(Math.abs(mid.yaw) - Math.PI) < 0.4);
  check('flight: reduced motion and off are cuts', Cam.flightMs(a, b, 'reduced') === 0 && Cam.flightMs(a, b, 'off') === 0 && Cam.flightAt({ ...f, ms: 0 }, 1000) === b);
  check('compass: north up, default tilt', Cam.compassOf({ x: 1, y: 2, dist: 3, yaw: 2, tilt: 0.6 }).yaw === 0 && Cam.compassOf({ x: 1, y: 2, dist: 3, yaw: 2, tilt: 0.6 }).tilt === Cam.TILT_DEFAULT);
}

/* -- 3. Levels: flights end at the level of what they show ------------------------------------------------------------------- */
for (const NP of [86, 600]) {
  const { model: m } = worlds[NP];
  for (const vp of [{ w: 390, h: 640 }, { w: 1280, h: 800 }]) {
    const L = Cam.limitsOf(m.input.box, vp, m.typical);
    const lv = (box) => Cam.levelOf(Cam.clampCam(Cam.fitCam(box, vp, 0, Cam.TILT_DEFAULT, 30), L).dist, L.steps);
    const t = m.input.towers[0];
    const got = [lv(m.input.box), Model.typicalBoxes(m.input.regions).tops.map(lv), Model.typicalBoxes(m.input.regions).leaves.map(lv), lv([t.x - 150, t.y - 150, t.x + 150, t.y + 150])];
    const share = (arr, want) => arr.filter((x) => x === want).length / Math.max(1, arr.length);
    check(`levels ${NP} ${vp.w}×${vp.h}: island 0, top regions 1, deepest regions 2, a tower's surroundings 3`, got[0] === 0 && share(got[1], 1) >= 0.5 && share(got[2], 2) >= 0.5 && got[3] === 3, JSON.stringify(got));
  }
}

/* -- 4 + 5. Projection, occlusion, raycast picking ----------------------------------------------------------------------------- */
for (const NP of [86, 600]) {
  const { model: m } = worlds[NP];
  const amp = m.input.reliefAmp;
  const { index, hMax } = Model.proxiesOf(m, (t) => t.height, amp);
  /* Grid vs brute force. */
  let diff = 0, tests = 0;
  const vp = { w: 390, h: 640 };
  const L = Cam.limitsOf(m.input.box, vp, m.typical);
  const fb = m.input.focusBox ?? m.input.box;
  const cams = [];
  for (const yaw of [0, 0.8, -2.2, 3]) for (const tilt of [30, 45, 65]) cams.push(Cam.clampCam({ ...Cam.fitCam(fb, vp, yaw, tilt * DEG, 30), yaw, tilt: tilt * DEG }, L));
  for (const c of cams) {
    const M = Cam.matricesOf(c, vp, m.span);
    for (let k = 0; k < 40; k += 1) {
      const r = Cam.rayAt(M, vp, rnd() * vp.w, rnd() * vp.h);
      const a = Pick.rayProxies(index, r.o, r.d, M.far);
      let best = null;
      index.items.forEach((p, i) => { const t = p.kind === 'cyl' ? Pick.hitCyl(r.o, r.d, p) : Pick.hitBox(r.o, r.d, p); if (t !== null && (best === null || t < best.t)) best = { k: i, t }; });
      tests += 1;
      if ((a === null) !== (best === null) || (a !== null && best !== null && Math.abs(a.t - best.t) > 1e-6)) diff += 1;
    }
  }
  check(`picking ${NP}: the grid index finds what a brute force finds (${tests} rays)`, diff === 0, `${diff}`);
  let hits = 0, total = 0, occl = 0;
  const miss = [];
  for (const c of cams) {
    const M = Cam.matricesOf(c, vp, m.span);
    for (const t of m.input.towers) {
      if (!t.pick) continue;
      const foot = Model.groundAt(m, t.x, t.y, amp);
      const pt = Cam.to3(t.x, t.y, foot + (t.height + Model.TOWER_CAP) * 0.6);
      const p = Cam.projectM(M, vp, pt);
      if (p.w <= 0 || p.x < 10 || p.y < 10 || p.x > vp.w - 10 || p.y > vp.h - 10) continue;
      if (Pick.occluded(index, m.terrain, amp, hMax, M.eye, pt, (q) => q.target.kind === 'tower' && q.target.id === t.id)) { occl += 1; continue; }
      total += 1;
      const r = Cam.rayAt(M, vp, p.x, p.y);
      const h = Pick.raycast(index, m.terrain, amp, hMax, r.o, r.d, M.far);
      if (h?.kind === 'proxy' && h.proxy.target.kind === 'tower' && h.proxy.target.id === t.id) hits += 1; else miss.push(t.id);
    }
  }
  check(`picking ${NP}: the ray through a visible tower's projected middle hits it (12 cameras: 4 turns × tilt 30/45/65)`, total > 50 && hits === total, `${hits}/${total} (hidden ${occl}) ${miss.slice(0, 5).join(' ')}`);
  /* Occlusion (the last 3 % of the way are not tested: a label's anchor sits on its own surface): deep under the ground is hidden; a high point above the island is seen; a tower's foot behind another tower is hidden. */
  const c = cams[1], M = Cam.matricesOf(c, vp, m.span);
  const t0 = m.input.towers.find((t) => t.pick);
  /* Deeper than the untested last 3 % of the way can drop (r8: the cameras stand farther out). */
  const gu = Model.groundAt(m, t0.x + t0.r * 3, t0.y, amp);
  const under = Cam.to3(t0.x + t0.r * 3, t0.y, gu - Math.max(60, 0.08 * Math.hypot(M.eye[0] - t0.x, M.eye[1] - gu, M.eye[2] + t0.y)));
  check(`occlusion ${NP}: a point under the ground is hidden`, Pick.occluded(index, m.terrain, amp, hMax, M.eye, under));
  const sky = Cam.to3(c.x, c.y, hMax + 300);
  check(`occlusion ${NP}: a point high over the target is seen`, !Pick.occluded(index, m.terrain, amp, hMax, M.eye, sky));
  /* A point straight behind a tower (on the far side, half its height) is hidden by it. */
  const [ex, ey] = Cam.eyeGround(c);
  const tw = m.input.towers.filter((t) => t.height > 20).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
  if (tw !== undefined) {
    const d = Math.hypot(tw.x - ex, tw.y - ey), ux = (tw.x - ex) / d, uy = (tw.y - ey) / d;
    const foot = Model.groundAt(m, tw.x, tw.y, amp);
    const eh = M.eye[1];
    /* Beyond the untested last 3 % of the way. */
    const s = (d + tw.r) / 0.95 + 2, hb = eh + ((foot + tw.height * 0.5) - eh) * (s / d);
    const behind = Cam.to3(ex + ux * s, ey + uy * s, hb);
    const v = [behind[0] - M.eye[0], behind[1] - M.eye[1], behind[2] - M.eye[2]], Lb = Math.hypot(...v);
    const hitT = Pick.rayProxies(index, M.eye, v.map((q) => q / Lb), Lb);
    check(`occlusion ${NP}: a point right behind a tower is hidden by it (the ray meets that tower first)`, Pick.occluded(index, m.terrain, amp, hMax, M.eye, behind) && hitT !== null && index.items[hitT.k].target.id === tw.id);
  }
}

/* -- 6. Labels ---------------------------------------------------------------------------------------------------------------- */
{
  let overlaps = 0, outside = 0, budgetBad = 0, chosenOut = 0, hiddenShown = 0;
  for (let round = 0; round < 200; round += 1) {
    const W = 360 + Math.round(rnd() * 900), H = 400 + Math.round(rnd() * 500), budget = Math.round(rnd() * 12);
    const cands = [];
    const n = 10 + Math.round(rnd() * 80);
    for (let i = 0; i < n; i += 1) {
      const prio = i === 0 ? Labels.PRIO.chosen : [Labels.PRIO.region, Labels.PRIO.attackable, Labels.PRIO.rest][Math.floor(rnd() * 3)];
      const w = 30 + rnd() * 90, h = 14 + rnd() * 20;
      cands.push({ key: `k${i}`, prio, x: i === 0 ? W / 2 : rnd() * W, y: i === 0 ? H / 2 : rnd() * H, lift: prio === Labels.PRIO.region ? 0 : 6, variants: prio === Labels.PRIO.region ? [{ w: w + 20, h: h + 10 }, { w, h }] : [{ w, h }], roam: prio === Labels.PRIO.region && rnd() < 0.3, hidden: rnd() < 0.15, dimHidden: prio === Labels.PRIO.region, budgeted: prio >= Labels.PRIO.attackable });
    }
    cands[0] = { ...cands[0], hidden: false };
    const out = Labels.layoutLabels(cands, W, H, budget);
    if (!Labels.overlapFree(out)) overlaps += 1;
    if (out.some((l) => l.box[0] < 0 || l.box[1] < 0 || l.box[2] > W || l.box[3] > H)) outside += 1;
    if (out.filter((l) => cands.find((c) => c.key === l.key).budgeted).length > budget) budgetBad += 1;
    if (!out.some((l) => l.key === 'k0')) chosenOut += 1;
    if (out.some((l) => { const c = cands.find((q) => q.key === l.key); return c.hidden && !c.dimHidden; })) hiddenShown += 1;
  }
  check('labels: never overlapping (200 random screens)', overlaps === 0, `${overlaps}`);
  check('labels: always inside the screen', outside === 0, `${outside}`);
  check('labels: the tower-name budget is kept', budgetBad === 0, `${budgetBad}`);
  check('labels: the chosen tower is always named', chosenOut === 0, `${chosenOut}`);
  check('labels: hidden tower names are left out (region names dim instead)', hiddenShown === 0, `${hiddenShown}`);
  const a = Labels.layoutLabels([{ key: 'r', prio: 2, x: 100, y: 100, lift: 0, variants: [{ w: 80, h: 30 }], roam: false, hidden: false, dimHidden: true, budgeted: false }, { key: 't', prio: 4, x: 100, y: 100, lift: 0, variants: [{ w: 40, h: 14 }], roam: false, hidden: false, dimHidden: false, budgeted: true }], 400, 400, 5);
  check('labels: a region name wins its place over a tower name', a.length === 1 && a[0].key === 'r');
}

/* -- 7. LOD and tiers ------------------------------------------------------------------------------------------------------------ */
{
  const r = [1.3, 1, 0.7, 0.4, 0.2, 0.08].map((x) => Lod.detailOf(x, 1).trees);
  check('LOD: trees grow with the zoom (never fewer closer)', r.every((v, i) => i === 0 || v >= r[i - 1]) && r[r.length - 1] === 1, r.join(' '));
  check('LOD: deeper borders always below the island level, fading in at the island', Lod.detailOf(1, 1).subBorders === 1 && Lod.detailOf(1, 0).subBorders === 0 && Lod.detailOf(0.3, 0).subBorders === 1);
  check('LOD: figures only close up', !Lod.detailOf(1, 0).figures && Lod.detailOf(0.2, 2).figures);
  check('tiers: a coarse small screen is a phone, a desktop is a desktop, little memory is a phone', Lod.tierOf({ coarse: true, minSide: 390 }) === 'phone' && Lod.tierOf({ coarse: false, minSide: 900, memory: 8, cores: 8 }) === 'desktop' && Lod.tierOf({ coarse: false, minSide: 900, memory: 2 }) === 'phone');
  check('tiers (r8 Part 4): the frame at rest at the device DPR (phone ≤ 2, desktop ≤ 3), moving frames lower (phone ≤ 1.25, desktop ≤ 1.5), never above rest', Lod.dprOf('phone', 3) === 2 && Lod.dprOf('desktop', 2.5) === 2.5 && Lod.dprOf('desktop', 4) === 3 && Lod.dprOf('phone', 1) === 1 && Lod.dprMoving('phone', 2) === 1.25 && Lod.dprMoving('desktop', 2.5) === 1.5 && Lod.dprMoving('desktop', 1) === 1);
  check('tiers (r8 Part 4): why a tier — small touch screen, little memory, few cores with touch, else desktop', Lod.tierWhy({ coarse: true, minSide: 400 }) === 'touch' && Lod.tierWhy({ coarse: false, minSide: 1080, memory: 4 }) === 'memory' && Lod.tierWhy({ coarse: true, minSide: 1200, cores: 4 }) === 'cores' && Lod.tierWhy({ coarse: false, minSide: 1080, memory: 8, cores: 8 }) === 'default' && Lod.tierOf({ coarse: false, minSide: 1080, memory: 8, cores: 16 }) === 'desktop');
  check('tiers: the budget is 150 draw calls and 300 000 triangles', Lod.BUDGET.calls === 150 && Lod.BUDGET.triangles === 300000);
}

/* -- 8. The terrain ------------------------------------------------------------------------------------------------------------ */
for (const NP of [86, 600]) {
  const { model: m, s } = worlds[NP];
  const T = m.terrain;
  let vErr = 0, jump = 0;
  for (let k = 0; k < 400; k += 1) {
    const i = Math.floor(rnd() * (T.nx - 1)), j = Math.floor(rnd() * (T.ny - 1)), amp = rnd() * 20;
    const v = T.base[j * T.nx + i] + T.relief[j * T.nx + i] * amp + T.massif[j * T.nx + i] * Relief.massifAmp(amp, T.ampRef);
    vErr = Math.max(vErr, Math.abs(Terrain.heightAt(T, T.x0 + i * T.step, T.y0 + j * T.step, amp) - v));
    const x = T.x0 + rnd() * (T.nx - 1) * T.step, y = T.y0 + rnd() * (T.ny - 1) * T.step;
    jump = Math.max(jump, Math.abs(Terrain.heightAt(T, x, y, amp) - Terrain.heightAt(T, x + 0.01, y + 0.01, amp)));
  }
  check(`terrain ${NP}: CPU heights are the mesh's vertices`, vErr < 1e-4, `${vErr}`);
  check(`terrain ${NP}: continuous (no jumps between triangles)`, jump < 0.2, `${jump}`);
  const towersOnLand = m.input.towers.filter((t) => Terrain.landDepth(T, t.x, t.y) > 0).length;
  check(`terrain ${NP}: every tower stands on land`, towersOnLand === m.input.towers.length, `${towersOnLand}/${m.input.towers.length}`);
  const R = m.raster;
  let found = 0, tried = 0;
  for (const rg of m.input.regions) {
    if (!rg.leaf) continue;
    const ts = m.input.towers.filter((t) => { const k = Terrain.regionAt(R, t.x, t.y); return k === rg.key; });
    tried += 1;
    if (ts.length > 0) found += 1;
  }
  check(`terrain ${NP}: the region raster finds towers in (nearly) every deepest region`, found >= tried * 0.8, `${found}/${tried}`);
  check(`terrain ${NP}: borders between neighbouring regions are found`, R.segments.sub + R.segments.top > 0, JSON.stringify(R.segments));
  check(`terrain ${NP}: under the vertex budget`, T.nx * T.ny <= Lod.terrainTarget('desktop') * 1.15, `${T.nx * T.ny}`);
  /* r8 Part 3 — the relief is real and means effort; pads; the coast. */
  {
    const amp = m.input.reliefAmp, S = m.input.relief.spacing;
    const land = [];
    for (let k = 0; k < T.relief.length; k += 1) if (T.depth[k] > 0) land.push(T.base[k] + T.relief[k] * amp + T.massif[k] * Relief.massifAmp(amp, T.ampRef));
    land.sort((a, b) => a - b);
    const lo = land[Math.floor(land.length * 0.05)], hi = land[Math.floor(land.length * 0.95)];
    /* Evening 2026-12-19 (owner): the staircase of prerequisites (STEP_K × spacing per step, √ beyond depth 8) — deep worlds span more (was 0.3–1.2). */
    check(`relief ${NP}: hills are real at the region level — 5–95 % of the land spans ${(hi - lo).toFixed(0)} = ${((hi - lo) / S).toFixed(2)} × the tower spacing (0.3–3)`, (hi - lo) / S >= 0.3 && (hi - lo) / S <= 3);
    /* Round 4 (§4, 2026-12-19): RELIEF = PREREQUISITES. Replaces round 8's "relief = effort" (Spearman ρ ≥ 0.9 of the ground under
     * towers against their full height): the ground is static now, the same for every learner, and the effort is only a lens
     * (`reliefBy: 'effort'`). The ground under a tower rises with its field's elevation (ρ ≥ 0.8), and along every prerequisite the
     * later tower's ground is seldom lower (the blur may dip it a little: at most 0.15 × A, on at most 10 % of the prerequisites). */
    const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); o.forEach(([, i], k) => { r[i] = k; }); return r; };
    const spearman = (pairs) => {
      const ra = rank(pairs.map((p) => p[0])), rb = rank(pairs.map((p) => p[1]));
      const n = pairs.length, mean = (n - 1) / 2;
      let sab = 0, saa = 0, sbb = 0;
      for (let i = 0; i < n; i += 1) { sab += (ra[i] - mean) * (rb[i] - mean); saa += (ra[i] - mean) ** 2; sbb += (rb[i] - mean) ** 2; }
      return sab / Math.sqrt(saa * sbb || 1);
    };
    const FF = m.input.fields;
    const elev = new Map(FF.towers.map((id, i) => [id, FF.elevation[i]]));
    const ground = new Map(m.input.towers.map((t) => [t.id, Model.groundAt(m, t.x, t.y, amp)]));
    const rho = spearman(m.input.towers.map((t) => [elev.get(t.id) ?? 0, ground.get(t.id)]));
    check(`relief ${NP}: relief = prerequisites — the ground under towers rises with their field's elevation (Spearman ρ = ${rho.toFixed(2)}, ≥ 0.8; replaces round 8's relief = effort)`, rho >= 0.8);
    let pre = 0, dips = 0, worstDip = 0;
    for (const t of m.input.towers) for (const p of s.world.places.get(t.id)?.needs ?? []) {
      if (!ground.has(p)) continue;
      pre += 1;
      const d = ground.get(p) - ground.get(t.id);
      if (d > 0.15 * T.ampRef) dips += 1;
      worstDip = Math.max(worstDip, d);
    }
    check(`relief ${NP}: along the prerequisites the ground does not fall — ${dips} of ${pre} prerequisites stand more than 0.15 × A above the tower that needs them (≤ 10 %; worst ${(worstDip / T.ampRef).toFixed(2)} × A)`, dips <= pre * 0.1);
    /* No dome per tower: the ground under a tower is seldom the top of its neighbourhood (towers on slopes and shoulders too). */
    let summits = 0;
    for (const t of m.input.towers) {
      const c = Model.groundAt(m, t.x, t.y, amp);
      let higher = false;
      for (let q = 0; q < 8 && !higher; q += 1) { const an = (q / 8) * Math.PI * 2, rr = 0.6 * S; if (Model.groundAt(m, t.x + Math.cos(an) * rr, t.y + Math.sin(an) * rr, amp) > c + 0.5) higher = true; }
      if (!higher) summits += 1;
    }
    check(`relief ${NP}: one landscape, not a dome per tower — ${summits} of ${m.input.towers.length} towers stand on a local top (≤ 60 %)`, summits <= m.input.towers.length * 0.6);
    /* Pads: around every tower, laboratory and building the ground is flat over its flat radius at every amplitude (nothing tilts or floats). */
    let worst = 0;
    for (const p of Model.padsOf(m.input, T.step)) for (const a of [0, amp * 0.3, amp, amp * 1.3]) {
      const c = Terrain.heightAt(T, p[0], p[1], a);
      for (let q = 0; q < 12; q += 1) { const an = (q / 12) * Math.PI * 2, r = p[4]; const dv = Math.abs(Terrain.heightAt(T, p[0] + Math.cos(an) * r, p[1] + Math.sin(an) * r, a) - c); if (process.env.PADS_DIAG === '1' && dv > 0.05 && a === amp) console.log('diag pad', p.map((v) => Math.round(v)).join(','), 'a', a.toFixed(1), 'q', q, 'dv', dv.toFixed(2), 'box', T.x0, T.y0, T.x0 + (T.nx - 1) * T.step, T.y0 + (T.ny - 1) * T.step, 'step', T.step); worst = Math.max(worst, dv); }
    }
    check(`pads ${NP}: flat under every footprint (plate, walls, building) at every amplitude (worst step ${worst.toFixed(2)} world units = ${((worst * 7) / T.step).toFixed(2)} px where this grid is the nearest drawn, < 1.5; close up the fine patch is exact)`, (worst * 7) / T.step < 1.5);
    /* The coast has thickness: the ground rises a bank behind the beach (≥ 0.05 × A at the region level). */
    let bank = Infinity;
    for (let k = 0; k < T.depth.length; k += 1) if (T.depth[k] > 18 && T.depth[k] < 22) bank = Math.min(bank, T.base[k] + T.massif[k] * Relief.massifAmp(amp, T.ampRef) + T.relief[k] * amp);
    /* Evening 2026-12-19: the relief grew (AMP_K 0.75 → 1), the bank did not need to — measured against the old amplitude. */
    check(`coast ${NP}: a bank behind the beach (lowest ground 20 inland ${bank.toFixed(1)}, sea 0)`, bank > 0.05 * (0.75 / Relief.AMP_K) * T.ampRef);
    check(`relief ${NP}: built fast (${T.reliefMs.toFixed(0)} ms incl. pads, light and aim)`, T.reliefMs < 400);
  }
  /* 2026-12-19 (the natural island) — the coast of the land grid (marching squares → polylines resampled at 0.75 grid steps, the
   * tangent from ±3 samples): its direction histogram mod 60° (12 bins of 5°, length-weighted; bin 0 = multiples of 60°, where the
   * hex rows ran) has no peak (peak / mean < 1.5), and the longest straight run (tangent within a 15° window) is reported. Against
   * the round-3 land (every territory cell a land disc) on the same towers, for comparison. Footprints on land, seeded. */
  {
    const coastStats = (g) => {
      const { nx, ny, step, x0, y0, depth } = g;
      const at = (i, j) => depth[j * nx + i];
      const P = (i, j, i2, j2) => { const a = at(i, j), b = at(i2, j2), t = a / (a - b); return [x0 + (i + (i2 - i) * t) * step, y0 + (j + (j2 - j) * t) * step]; };
      const segs = [];
      for (let j = 0; j < ny - 1; j += 1) for (let i = 0; i < nx - 1; i += 1) {
        const a = at(i, j) > 0, b = at(i + 1, j) > 0, c = at(i + 1, j + 1) > 0, d = at(i, j + 1) > 0, e = [];
        if (a !== b) e.push(P(i, j, i + 1, j)); if (b !== c) e.push(P(i + 1, j, i + 1, j + 1)); if (c !== d) e.push(P(i, j + 1, i + 1, j + 1)); if (d !== a) e.push(P(i, j, i, j + 1));
        if (e.length >= 2) segs.push([e[0], e[1]]); if (e.length === 4) segs.push([e[2], e[3]]);
      }
      const key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
      const ends = new Map();
      segs.forEach((s, k) => { for (const p of s) { const kk = key(p); const l = ends.get(kk) ?? []; l.push(k); ends.set(kk, l); } });
      const used = new Uint8Array(segs.length), bins = new Float64Array(12), ds = Math.max(4, step * 0.75), W = 3, tol = (15 * Math.PI) / 180;
      let longest = 0;
      for (let k = 0; k < segs.length; k += 1) {
        if (used[k]) continue;
        used[k] = 1;
        const line = [segs[k][0], segs[k][1]];
        for (const dir of [1, 0]) for (;;) {
          const tip = dir === 1 ? line[line.length - 1] : line[0];
          const nb = (ends.get(key(tip)) ?? []).find((q) => !used[q]);
          if (nb === undefined) break;
          used[nb] = 1;
          const nxt = key(segs[nb][0]) === key(tip) ? segs[nb][1] : segs[nb][0];
          if (dir === 1) line.push(nxt); else line.unshift(nxt);
        }
        const pts = [line[0]];
        let carry = 0;
        for (let i = 1; i < line.length; i += 1) {
          const a = line[i - 1], b = line[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          let t = ds - carry;
          while (t <= L) { pts.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += ds; }
          carry = L - (t - ds);
        }
        if (pts.length < 2 * W + 3) continue;
        const th = [];
        for (let i = W; i < pts.length - W; i += 1) th.push(Math.atan2(pts[i + W][1] - pts[i - W][1], pts[i + W][0] - pts[i - W][0]));
        for (let i = 1; i < th.length; i += 1) { while (th[i] - th[i - 1] > Math.PI) th[i] -= 2 * Math.PI; while (th[i] - th[i - 1] < -Math.PI) th[i] += 2 * Math.PI; }
        for (const t of th) { const deg = (((t * 180) / Math.PI) % 60 + 60) % 60; bins[Math.floor(((deg + 2.5) % 60) / 5)] += ds; }
        const mx = [], mn = [];
        let s = 0;
        for (let e = 0; e < th.length; e += 1) {
          while (mx.length && th[mx[mx.length - 1]] <= th[e]) mx.pop(); mx.push(e);
          while (mn.length && th[mn[mn.length - 1]] >= th[e]) mn.pop(); mn.push(e);
          while (th[mx[0]] - th[mn[0]] > tol) { s += 1; if (mx[0] < s) mx.shift(); if (mn[0] < s) mn.shift(); }
          longest = Math.max(longest, (e - s) * ds);
        }
      }
      const mean = bins.reduce((a, b) => a + b, 0) / 12 || 1;
      return { peak: bins[0] / mean, at30: bins[6] / mean, max: Math.max(...bins) / mean, longest };
    };
    const sp = m.input.relief.spacing;
    const tb = performance.now();
    const now = coastStats(m.grid);
    const hexLand = [...m.input.land, ...(m.input.territory ?? []).map((d) => [d[0], d[1], d[2] * 1.08])];
    const old = coastStats(Terrain.landGridOf({ box: m.input.box, land: hexLand, beach: m.input.beach, target: Lod.terrainTarget('desktop'), smooth: 0.4 * sp, seed: Relief.seedOf(m.input.hash), keep: [] }));
    check(`coast ${NP}: no hex directions — tangent histogram peak / mean at multiples of 60° ${now.peak.toFixed(2)} (< 1.5; 30°: ${now.at30.toFixed(2)}, highest bin ${now.max.toFixed(2)}); the round-3 land of territory cells: ${old.peak.toFixed(2)} (30°: ${old.at30.toFixed(2)})`, m.input.territory !== undefined && now.peak < 1.5 && now.max < 1.5);
    console.log(`info coast ${NP}: longest straight run (tangent within 15°) ${now.longest.toFixed(0)} = ${(now.longest / sp).toFixed(2)} tower spacings (round-3 land ${(old.longest / sp).toFixed(2)}); measured in ${(performance.now() - tb).toFixed(0)} ms`);
    check(`coast ${NP}: no straight coast run longer than 3 tower spacings (the towerless margin rounds bays and capes; was 2 before it) (${(now.longest / sp).toFixed(2)})`, now.longest <= 3 * sp);
    const kept = Model.padsOf(m.input, T.step).every((p) => Terrain.landDepth(m.grid, p[0], p[1]) >= p[4] + m.input.beach * 0.9);
    check(`coast ${NP}: every tower, laboratory and building keeps its footprint and the beach on land`, kept);
    const opts = { box: m.input.box, land: m.input.land, beach: m.input.beach, target: Lod.terrainTarget('desktop'), smooth: 0.4 * m.input.relief.spacing, seed: Relief.seedOf(m.input.hash), keep: [], ...Model.softOf(m.input) };
    const g1 = Terrain.landGridOf(opts), g2 = Terrain.landGridOf(opts);
    check(`coast ${NP}: the same island gives the same coast (seeded by its hash)`, g1.depth.length === g2.depth.length && g1.depth.every((v, k) => v === g2.depth[k]));
  }
  /* r8 Part 4 — the finer patch near the camera: its heights are its mesh's vertices, heightAt reads it, no crack at its edge,
   * pads stay flat, and it goes away again. */
  {
    const amp = m.input.reliefAmp, t0 = m.input.towers[Math.floor(m.input.towers.length / 2)];
    const want = Model.fineWant(m, t0.x, t0.y, 350, 768, Cam.FOV);
    check(`fine ${NP}: a resting camera close up wants a finer patch (${want === null ? 'none' : `k ${want.k}, ${(want.i1 - want.i0) * want.k + 1} × ${(want.j1 - want.j0) * want.k + 1}`}), a far one none`, want !== null && Model.fineWant(m, t0.x, t0.y, 6000, 768, Cam.FOV) === null);
    if (want !== null) {
      const tb = performance.now();
      Model.applyFine(m, want);
      const ms = performance.now() - tb;
      const F = T.fine, FT = F.t, am = Relief.massifAmp(amp, T.ampRef);
      let vErr = 0, seam = 0, inside = 0;
      for (let k = 0; k < 300; k += 1) {
        const i = Math.floor(rnd() * FT.nx), j = Math.floor(rnd() * FT.ny), o = j * FT.nx + i;
        const v = FT.base[o] + FT.relief[o] * amp + FT.massif[o] * am;
        vErr = Math.max(vErr, Math.abs(Terrain.heightAt(T, FT.x0 + i * FT.step, FT.y0 + j * FT.step, amp) - v));
        /* Along the edge: just inside (the patch) and just outside (the coarse mesh) meet. */
        const u = rnd(), side = Math.floor(rnd() * 4), e = 0.02;
        const [x, y] = side === 0 ? [F.box[0], F.box[1] + u * (F.box[3] - F.box[1])] : side === 1 ? [F.box[2], F.box[1] + u * (F.box[3] - F.box[1])] : side === 2 ? [F.box[0] + u * (F.box[2] - F.box[0]), F.box[1]] : [F.box[0] + u * (F.box[2] - F.box[0]), F.box[3]];
        const nx = side === 0 ? -e : side === 1 ? e : 0, ny = side === 2 ? -e : side === 3 ? e : 0;
        seam = Math.max(seam, Math.abs(Terrain.heightAt(T, x - nx, y - ny, amp) - Terrain.heightAt(T, x + nx, y + ny, amp)));
        if (Terrain.heightAt(T, F.box[0] + rnd() * (F.box[2] - F.box[0]), F.box[1] + rnd() * (F.box[3] - F.box[1]), amp) !== undefined) inside += 1;
      }
      check(`fine ${NP}: its heights are its mesh's vertices (heightAt reads the patch)`, vErr < 1e-4, `${vErr}`);
      /* Evening 2026-12-19: the tolerance grows with the relief (AMP_K 0.75 → 1). */
      check(`fine ${NP}: no crack or step at the patch's edge (${seam.toFixed(3)} world units)`, seam < 0.25);
      let worst = 0;
      for (const p of Model.padsOf(m.input, T.step)) {
        if (p[0] < F.box[0] + p[3] || p[0] > F.box[2] - p[3] || p[1] < F.box[1] + p[3] || p[1] > F.box[3] - p[3]) continue;
        const c = Terrain.heightAt(T, p[0], p[1], amp);
        for (let q = 0; q < 12; q += 1) { const an = (q / 12) * Math.PI * 2; worst = Math.max(worst, Math.abs(Terrain.heightAt(T, p[0] + Math.cos(an) * p[4], p[1] + Math.sin(an) * p[4], amp) - c)); }
      }
      check(`fine ${NP}: pads flat inside the patch too (worst ${worst.toFixed(3)} world units, < 0.5)`, worst < 0.5);
      /* Owner 2026-12-20: what lies on a tower's height is about as wide as the tower itself. */
      const tp = Model.padsOf(m.input, FT.step)[0], tr = m.input.towers[0].r;
      check(`fine ${NP}: the level ground round a tower has about its own radius (${(tp[2] / tr).toFixed(2)} x)`, tp[2] / tr <= 1.25);
      check(`fine ${NP}: built at rest in ${ms.toFixed(0)} ms (< 250)`, ms < 250);
      const v0 = T.fineV;
      Model.applyFine(m, null);
      check(`fine ${NP}: taken away again (heightAt back on the coarse mesh)`, T.fine === null && T.fineV === v0 + 1 && inside === 300);
    }
    /* The finer region raster close up: the same leaves (index for index) as the island's raster. */
    const box = [t0.x - 400, t0.y - 400, t0.x + 400, t0.y + 400];
    const tf = performance.now();
    /* Round 4: the island's raster is a field raster (ids = fields); the finer one close up is built the same way. */
    const FR = m.input.fields ? Terrain.fieldRaster(m.input.regions, m.input.fields, box, 1024, false) : Terrain.regionRaster(m.input.regions, box, 1024);
    const fms = performance.now() - tf;
    let same = 0, n = 0;
    for (let k = 0; k < 400; k += 1) {
      const x = box[0] + rnd() * 800, y = box[1] + rnd() * 800;
      const a = Terrain.regionAt(m.raster, x, y), b2 = Terrain.regionAt(FR, x, y);
      if (a === null || b2 === null) continue;
      n += 1; if (a === b2) same += 1;
    }
    check(`fine ${NP}: the finer region raster names the same regions (${same}/${n}) with the same leaf order, built in ${fms.toFixed(0)} ms`, FR.leaves.join('|') === m.raster.leaves.join('|') && same >= n * 0.97 && fms < 400);
  }
}

/* -- 8b. Map round 4 (2026-12-19): fields, ONE graph of border arcs, height from prerequisites, ownership — SYNTHETIC worlds only --
 * On the two worlds above (86 and 600 generated towers) and on the Chemia-shaped (86) and Gospels-shaped (117) fixtures:
 *   fields    one ring per field, its seat inside it, the field under the seat is its tower, a larger weight (more questions) gives
 *             a larger field (rank correlation reported)
 *   arcs      every arc exists once (no segment in two arcs), every pair of labels that touch on the grid has an arc, and arcs =
 *             touching pairs + the coast (an extra arc only where two fields touch twice)
 *   shared    fills and lines share their vertices: every ring point is a point of an arc, every arc's points are on its sides' rings
 *   height    no field lower than any of its prerequisites (cycles cut, counted), a laboratory's no lower than the towers it needs
 *             (2026-12-23: its own field after the towers'); a region's height = the mean of its towers' fields
 *   same      the same world gives the same arcs (deterministic)
 *   time      the build of the fields per world (ms)
 * On the 3D model: the fields cover the land, names/buildings/hubs stand in their own region, the ownership fixtures (all new, half,
 * all contested, all lost) give closed frontiers, and the ownership texture is built only when what is mine changes. */
{
  const ringHas = (ring, x, y) => { let inside = false; for (let i = 0, j = ring.length / 2 - 1; i < ring.length / 2; j = i, i += 1) { const xi = ring[i * 2], yi = ring[i * 2 + 1], xj = ring[j * 2], yj = ring[j * 2 + 1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
  const ptKey = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
  const shaped = [['chemia', X.shapedIsland('chemia')], ['gospels', X.shapedIsland('gospels')]];
  const r4 = [['86', worlds[86].s.island, worlds[86].s.world], ['600', worlds[600].s.island, worlds[600].s.world], ...shaped.map(([k, o]) => [k, o.island, o.world])];
  const times = [], areaRanks = [];
  for (const [name, island, world] of r4) {
    const F = island.fields;
    const n = F.towers.length;
    times.push(`${name} (${n} towers): ${F.ms.toFixed(0)} ms`);
    /* Fields. */
    const oneRing = F.rings.filter((r) => r.length === 1).length;
    const seatIn = F.seat.filter((s, i) => F.rings[i].some((r) => ringHas(r, s[0], s[1])) && X.Fields.fieldAt(F, s[0], s[1]) === F.towers[i]).length;
    /* 2026-12-23 (owner: a laboratory stands like a tower): after the towers' fields (`firstLab`) one field per laboratory of the map. */
    const lab0 = F.firstLab ?? n;
    const labIds = [...(island.anchors?.values() ?? [])].filter((a) => a.kind === 'lab').map((a) => a.id).sort(), labFields = F.towers.slice(lab0).sort();
    check(`fields ${name}: one ring per field (${oneRing}/${n}), every seat inside its own field (${seatIn}/${n}), a field per tower and one per laboratory after them (${island.pos.size} + ${n - lab0})`, oneRing === n && seatIn === n && lab0 === island.pos.size && JSON.stringify(labFields) === JSON.stringify(labIds));
    const inner = new Set(F.towers.map((_, i) => i));
    for (const a of F.arcs) if (a.kind === 'coast' || a.kind === 'start') { inner.delete(a.left); inner.delete(a.right); }
    const areaRank = (() => { const pairs = [...inner].map((i) => [F.weight[i], F.rings[i].reduce((a, r) => a + Math.abs(X.Fields.ringArea(r)), 0)]); const n = pairs.length; const rk = (a) => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); o.forEach(([, i], k) => { r[i] = k; }); return r; }; const ra = rk(pairs.map((p) => p[0])), rb = rk(pairs.map((p) => p[1])), mn = (n - 1) / 2; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i += 1) { ab += (ra[i] - mn) * (rb[i] - mn); aa += (ra[i] - mn) ** 2; bb += (rb[i] - mn) ** 2; } return ab / Math.sqrt(aa * bb || 1); })();
    const spread = new Set(F.weight).size;
    check(`fields ${name}: more questions, a larger field (Spearman ρ of questions and area over ${inner.size} inland fields ${areaRank.toFixed(2)}${spread < 2 ? ', all weights equal' : ''})`, spread < 2 || areaRank > 0.1);
    if (spread >= 2) areaRanks.push(areaRank);
    /* Arcs: each once. */
    const segs = new Map();
    let dupSeg = 0, selfArc = 0;
    for (const a of F.arcs) {
      if (a.left === a.right) selfArc += 1;
      for (let k = 0; k + 3 < a.points.length; k += 2) {
        const p = ptKey(a.points[k], a.points[k + 1]), q = ptKey(a.points[k + 2], a.points[k + 3]);
        if (p === q) continue;
        const key = p < q ? `${p}|${q}` : `${q}|${p}`;
        if (segs.has(key)) dupSeg += 1; else segs.set(key, 1);
      }
    }
    const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
    const gridPairs = new Set();
    const G = F.grid;
    for (let j = 0; j < G.ny; j += 1) for (let i = 0; i < G.nx; i += 1) {
      const l = G.label[j * G.nx + i];
      if (i + 1 < G.nx && G.label[j * G.nx + i + 1] !== l) gridPairs.add(pairKey(l, G.label[j * G.nx + i + 1]));
      if (j + 1 < G.ny && G.label[(j + 1) * G.nx + i] !== l) gridPairs.add(pairKey(l, G.label[(j + 1) * G.nx + i]));
    }
    const arcPairs = new Set(F.arcs.map((a) => pairKey(a.left, a.right)));
    const missing = [...gridPairs].filter((p) => !arcPairs.has(p)).length, stray = [...arcPairs].filter((p) => !gridPairs.has(p)).length;
    const coast = F.arcs.filter((a) => a.kind === 'coast').length;
    check(`arcs ${name}: every arc exists once (${F.arcs.length} arcs, ${dupSeg} segments twice, ${selfArc} with one label on both sides)`, dupSeg === 0 && selfArc === 0);
    check(`arcs ${name}: arcs = touching pairs + coast — ${gridPairs.size} pairs touch on the grid, ${arcPairs.size} have arcs (${missing} missing, ${stray} without contact), ${coast} coast arcs, ${F.arcs.length - arcPairs.size} extra where two touch twice`, missing === 0 && stray === 0 && F.arcs.length >= arcPairs.size);
    /* Fills and lines share their vertices. */
    const arcPts = new Set();
    for (const a of F.arcs) for (let k = 0; k + 1 < a.points.length; k += 2) arcPts.add(ptKey(a.points[k], a.points[k + 1]));
    let ringPts = 0, ringOff = 0;
    const ringSets = F.rings.map((rs) => { const s = new Set(); for (const r of rs) for (let k = 0; k + 1 < r.length; k += 2) { const key = ptKey(r[k], r[k + 1]); s.add(key); ringPts += 1; if (!arcPts.has(key)) ringOff += 1; } return s; });
    let arcOff = 0;
    for (const a of F.arcs) for (const side of [a.left, a.right]) { if (side < 0) continue; for (let k = 0; k + 1 < a.points.length; k += 2) if (!ringSets[side].has(ptKey(a.points[k], a.points[k + 1]))) arcOff += 1; }
    check(`shared ${name}: fills and lines share their vertices (${ringPts} ring points, ${ringOff} not on an arc; ${arcOff} arc points not on their fields' rings)`, ringOff === 0 && arcOff === 0);
    /* Height from prerequisites. */
    const idx = new Map(F.towers.map((id, i) => [id, i]));
    let edges = 0, lower = 0;
    F.towers.forEach((id, i) => { for (const p of world.places.get(id)?.needs ?? []) { const j = idx.get(p); if (j === undefined || j === i) continue; edges += 1; if (F.elevation[i] < F.elevation[j]) lower += 1; } });
    check(`height ${name}: no field lower than its prerequisites (${lower} of ${edges} prerequisites higher than the field that needs them; ${F.stats.cycles} cut in cycles)`, lower <= F.stats.cycles);
    let regBad = 0;
    for (const [key, h] of F.regionElevation) { const own = F.towers.map((_, i) => i).filter((i) => i < lab0 && island.map.nodes.get(F.leaf[i]) !== undefined && (F.leaf[i] === key || X.pathTo(island.map, F.leaf[i]).includes(key))); const mean = own.reduce((a, i) => a + F.elevation[i], 0) / (own.length || 1); if (own.length > 0 && Math.abs(mean - h) > 1e-9) regBad += 1; }
    check(`height ${name}: a region's height is the mean of its towers' fields — a laboratory's never moves it (${F.regionElevation.size} regions, ${regBad} off)`, regBad === 0 && F.regionElevation.size > 0);
    let labNeeds = 0, labLower = 0;
    for (let i = lab0; i < n; i += 1) for (const j of F.needs[i] ?? []) { labNeeds += 1; if (F.elevation[i] < F.elevation[j]) labLower += 1; }
    check(`height ${name}: a laboratory's field is no lower than the towers it needs, as a tower's (${n - lab0} laboratories, ${labLower} of ${labNeeds} needed towers higher)`, labLower === 0);
  }
  /* Deterministic: the same world, the same arcs. */
  const again = X.shapedIsland('gospels').island.fields;
  check('fields: the same world gives the same arcs (Gospels-shaped, built twice)', JSON.stringify(again.arcs) === JSON.stringify(shaped[1][1].island.fields.arcs) && JSON.stringify(again.elevation) === JSON.stringify(shaped[1][1].island.fields.elevation));
  /* One world alone says little (some fifty inland fields: ±0.14 by chance), so each only has to point the right way and the mean has to say it. */
  const meanRank = areaRanks.reduce((s, x) => s + x, 0) / areaRanks.length;
  check(`fields: more questions, a larger field — over the ${areaRanks.length} worlds together (mean ρ ${meanRank.toFixed(2)} > 0.2)`, meanRank > 0.2);
  console.log(`info fields: built in ${times.join(', ')}`);
  /* Alone about 50–90 ms (≤ 120 towers) and 220–300 ms (600); the bounds leave room for the parallel suite (about 2× slower). */
  check('fields: built fast (< 400 ms up to 120 towers, < 1500 ms for 600)', r4.every(([name, island]) => island.fields.ms < (name === '600' ? 1500 : 400)), times.join(', '));

  for (const NP of [86, 600]) {
    const { model: m, s, levels } = worlds[NP];
    const F = m.input.fields, R = m.raster;
    /* The fields cover the land (the terrain's coast is the visible one; inside it every point is some field). */
    let land = 0, covered = 0;
    const g = m.grid;
    for (let k = 0; k < 3000; k += 1) {
      const x = g.x0 + rnd() * (g.nx - 1) * g.step, y = g.y0 + rnd() * (g.ny - 1) * g.step;
      /* The coastal margin (point 10, 2026-12-19) is land without fields on purpose: only what lies inside it must be covered. */
      const wideAt = g.wide?.[Math.round((y - g.y0) / g.step) * g.nx + Math.round((x - g.x0) / g.step)] ?? 0;
      if (Terrain.landDepth(g, x, y) - wideAt <= m.input.beach) continue;
      land += 1;
      const G = F.grid, gl = G.label[Math.round((y - G.y0) / G.step) * G.nx + Math.round((x - G.x0) / G.step)];
      if (Terrain.fieldAtRaster(R, x, y) !== null || gl === X.Fields.START) covered += 1;
    }
    check(`cover ${NP}: the fields cover the land the terrain draws (${covered}/${land} land points inside some field or Start, ≥ 98 %)`, covered >= land * 0.98);
    /* Names, buildings and hubs stand in their own region's fields (2026-12-23: a laboratory on its own field, after the towers', in its region). */
    const isl = s.island;
    const inRegion = (x, y, key) => { const id = X.Fields.fieldAt(isl.fields, x, y); if (id === null) return false; const leaf = isl.map.leafOf.get(id) ?? isl.fields.leaf[isl.fields.towers.indexOf(id)]; return leaf === key || X.pathTo(isl.map, leaf).includes(key); };
    const spots = [...isl.anchors.values()].filter((a) => a.leaf !== null);
    const spotsIn = spots.filter((a) => inRegion(a.x, a.y, a.leaf)).length;
    const names = [...isl.areas.values()].filter((a) => a.leaf);
    const namesIn = names.filter((a) => inRegion(a.at[0], a.at[1], a.key)).length;
    const hubs = [...isl.hubs.values()].filter((h) => isl.map.nodes.has(h.key));
    const hubsIn = hubs.filter((h) => inRegion(h.x, h.y, h.key)).length;
    console.log(`info fields ${NP}: buildings and gates in their deepest region ${spotsIn}/${spots.length}, names of deepest regions inside them ${namesIn}/${names.length}, hubs ${hubsIn}/${hubs.length}`);
    check(`fields ${NP}: buildings and gates stand in their own region's fields (${spotsIn}/${spots.length}, ≥ 90 %)`, spotsIn >= spots.length * 0.9);
    /* Ownership fixtures: the frontier = arcs with one side mine; always closed curves (every vertex of an even degree). */
    const fixtures = {
      'all new': F.towers.map(() => 'new'),
      half: F.towers.map((_, i) => (i < F.towers.length / 2 ? 'held' : 'new')),
      contested: F.towers.map(() => 'contested'),
      lost: F.towers.map((_, i) => (i % 3 === 0 ? 'lost' : i % 3 === 1 ? 'held' : 'new')),
      'all lost': F.towers.map(() => 'lost')
    };
    const res = {};
    for (const [fx, state] of Object.entries(fixtures)) {
      const own = { key: fx, state, share: state.map(() => 0) };
      const arcs = Terrain.frontierArcs(F, own);
      const deg = new Map();
      for (const i of arcs) { const a = F.arcs[i]; deg.set(a.v0, (deg.get(a.v0) ?? 0) + 1); deg.set(a.v1, (deg.get(a.v1) ?? 0) + 1); }
      const odd = [...deg.values()].filter((d) => d % 2 === 1).length;
      const raster = Terrain.ownRaster(R, F, own);
      let marked = 0;
      for (let o = 0; o < raster.w * raster.h; o += 1) if (raster.data[o * 4] < 255) marked += 1;
      res[fx] = { arcs: arcs.length, odd, marked };
    }
    const sum = Object.entries(res).map(([k, v]) => `${k}: ${v.arcs} arcs, ${v.odd} odd`).join('; ');
    check(`own ${NP}: the frontier is closed curves in every fixture (${sum})`, Object.values(res).every((v) => v.odd === 0));
    /* Evening 2026-12-19 (point 10): Start is always mine — all new / all lost: the frontier is exactly round Start. */
    const startOnly = (fx) => Terrain.frontierArcs(F, { key: fx, state: fixtures[fx], share: [] }).every((i) => F.arcs[i].left === Terrain.START_LABEL || F.arcs[i].right === Terrain.START_LABEL);
    check(`own ${NP}: all new and all lost — the frontier only round Start; half and mixed — more; all contested — round the whole land (still mine)`, res['all new'].arcs > 0 && startOnly('all new') && res['all lost'].arcs > 0 && startOnly('all lost') && res.half.arcs > 0 && res.half.marked > 0 && res.lost.arcs > 0 && res.contested.arcs > 0 && F.arcs.filter((a, i) => Terrain.frontierArcs(F, { key: '', state: fixtures.contested, share: [] }).includes(i)).every((a) => a.left < 0 || a.right < 0));
    /* The view's word: RegionLayer.owner decides each field's state (from the world model), else the classic state. */
    const v = s.view(worlds[NP].leafKey, null);
    const own4 = ['held', 'contested', 'lost', 'new'];
    const fromLayer = X.map3DInputOf({ island: s.island, layer: { ...v.layer, owner: (id) => own4[(F.towers.indexOf(id)) % 4] }, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: worlds[NP].leafKey, chosen: null, goal: null });
    check(`own ${NP}: the four states come from the view (held / contested / lost / new), one per tower's field, a laboratory's from its stage (none given: new), a key for the texture`, fromLayer.own !== undefined && fromLayer.own.state.every((st, i) => st === (i < (F.firstLab ?? Infinity) ? own4[i % 4] : 'new')) && fromLayer.own.state.length === F.towers.length && typeof fromLayer.own.key === 'string');
    check(`own ${NP}: without the view's word — conquered held, else new; the plot of a new field = the share of its questions mastered (0–1)`, levels.leaf.own !== undefined && levels.leaf.own.share.every((x, i) => x >= 0 && x <= 1 && (levels.leaf.own.state[i] === 'new' || levels.leaf.own.state[i] === 'lost' || x === 1)));
    /* The texture: built only when what is mine changes — never per frame, never for the same ownership. */
    const b0 = Terrain.ownRasterBuilds();
    const mA = Model.modelOf(fromLayer, 'desktop', m);
    const b1 = Terrain.ownRasterBuilds();
    const mB = Model.modelOf({ ...fromLayer, towers: fromLayer.towers.map((t) => ({ ...t, height: t.height + 1 })) }, 'desktop', mA);
    for (let k = 0; k < 30; k += 1) Model.modelOf(fromLayer, 'desktop', mB);
    const b2 = Terrain.ownRasterBuilds();
    const shareOnly = { ...fromLayer, own: { ...fromLayer.own, key: fromLayer.own.key + '~', share: fromLayer.own.share.map((x) => Math.min(1, x + 0.05)) } };
    Model.modelOf(shareOnly, 'desktop', mB);
    const b3 = Terrain.ownRasterBuilds();
    const flipped = { ...fromLayer, own: { ...fromLayer.own, key: 'flip', state: fromLayer.own.state.map((st) => (st === 'new' ? 'held' : st)) } };
    const mC = Model.modelOf(flipped, 'desktop', mB);
    const b4 = Terrain.ownRasterBuilds();
    check(`own ${NP}: the ownership texture is built only when what is mine changes (first ${b1 - b0}, 31 more models of the same ${b2 - b1}, only plots changed ${b3 - b2}, a field won ${b4 - b3})`, b1 - b0 <= 1 && b2 - b1 === 0 && b3 - b2 === 0 && b4 - b3 === 1 && mC.own !== mB.own && mB.own === mA.own);
    console.log(`info own ${NP}: the ownership texture ${mA.own.w} × ${mA.own.h} built in ${mA.own.ms.toFixed(1)} ms (${mA.own.frontier} frontier arcs); the field raster in ${m.raster.ms.toFixed(0)} ms`);
  }
  /* Owner 2026-12-19: towers and lines (lanes, routes, path signs) are picked on the map only inside a focused deepest region; above it
   * a tap drills into the child region (the ground decides). At every non-leaf level no pick target is a tower or a line. */
  for (const NP of [86, 600]) {
    const { levels } = worlds[NP];
    const lineT = (t) => t !== null && (t.kind === 'lane' || t.kind === 'route');
    const targets = (inp) => {
      const m = Model.modelOf(inp, 'desktop', null);
      const ix = Model.proxiesOf(m, (t) => t.height, inp.reliefAmp).index;
      return [...ix.items.map((q) => q.target), ...inp.ribbons.map((r) => r.target).filter((t) => t !== null)];
    };
    const bad = ['island', 'top'].map((k) => targets(levels[k]).filter((t) => t.kind === 'tower' || lineT(t)).length);
    const leafT = targets(levels.leaf);
    const leafKey = worlds[NP].leafKey, leafTowers = new Set(worlds[NP].s.map.nodes.get(leafKey).towers);
    const leafTowersT = leafT.filter((t) => t.kind === 'tower');
    /* Evening 2026-12-19 (point 5): in a deepest region also the towers of other regions (one click switches region and tower). */
    const others = leafTowersT.filter((t) => !leafTowers.has(t.id)).length;
    check(`pick ${NP}: at the island and a region of regions no tower and no line can be picked (${bad.join(' / ')}); in a deepest region every tower (${leafTowersT.length}, ${others} of other regions), no line lies over the ground`,
      bad.every((x) => x === 0) && leafTowersT.length === levels.leaf.towers.length && others > 0 && !leafT.some(lineT));
    /* 2026-12-24 (MAP-USE-ORDER §5): only the chosen tower's own paths (`pathPick`) answer a tap. 2026-12-26: the ways are ground — the
       picture finds the tapped one along its own line (`laneLines`, Map3D), so every lane must have one. */
    const vLeaf = worlds[NP].s.view(worlds[NP].leafKey, null);
    check(`pick ${NP}: every lane has its own line for a tap, a name and a walker (${levels.leaf.laneLines.size})`, vLeaf.scene.lanes.length > 0 && vLeaf.scene.lanes.every((l) => (levels.leaf.laneLines.get(l.section)?.length ?? 0) >= 4));
  }
  /* The legend explains ownership and the three border levels, in all three languages. */
  const legendKeys = ['ownHeld', 'ownContested', 'ownLost', 'ownNew', 'frontier', 'borderGroup', 'borderRegion', 'borderField', 'relief'];
  const langs = ['en', 'de', 'pl'].map((l) => [l, JSON.parse(readFileSync(resolve(`src/locales/${l}/cogitaRegions.json`), 'utf8')).legend ?? {}]);
  const missingLegend = langs.flatMap(([l, lg]) => legendKeys.filter((k) => typeof lg[k] !== 'string' || lg[k].trim() === '').map((k) => `${l}:${k}`));
  check(`legend: ownership, frontier and border levels explained in en / de / pl (${legendKeys.length} lines each)`, missingLegend.length === 0, missingLegend.join(', '));
}

/* -- Animation (towers, labs, relief, figures) --------------------------------------------------------------------------------- */
{
  const a = new Anim.M3Anim();
  a.setHeights([{ id: 'a', to: 50, disc: 7, discs: 3, conquered: false }], 0, 'full');
  check('anim: the first targets stand at once', a.heightAt('a', 0) === 50 && !a.busy(0));
  a.setHeights([{ id: 'a', to: 10, disc: 7, discs: 1, conquered: true }], 1000, 'full');
  check('anim: a change grows from where it stands and ends at the target; a newly conquered flag rises', a.heightAt('a', 1000) === 50 && a.heightAt('a', 5000) === 10 && a.flagAt('a', 1000) === 0 && a.flagAt('a', 5000) === 1 && a.busy(1100));
  const b = new Anim.M3Anim();
  b.setHeights([{ id: 'a', to: 50, disc: 7, discs: 3, conquered: false }], 0, 'reduced');
  b.setHeights([{ id: 'a', to: 10, disc: 7, discs: 1, conquered: true }], 1000, 'reduced');
  check('anim: reduced motion shows the end at once', b.heightAt('a', 1000) === 10 && !b.busy(1000));
  const c = new Anim.M3Anim();
  c.settle();
  /* 2026-12-22 (order C.8): a lab's new stages are built one after the other (2 → 5: three stages, STAGE_MS each); reduced motion
     and a lower number stand at once. */
  const lab = (stage) => [{ id: 'l', x: 0, y: 0, name: '', stage, dim: false, pick: true, big: true }];
  c.setLabs(lab(2), 0, 'full');
  c.setLabs(lab(5), 100, 'full');
  const mid = c.labStageAt('l', 100 + 1.5 * Anim.STAGE_MS);
  check('anim: new stages of a lab are built one after the other (2 → 5), then stand', c.labStageAt('l', 100) === 2 && mid > 3 && mid < 4 && c.labStageAt('l', 100 + 3 * Anim.STAGE_MS) === 5 && c.until >= 100 + 3 * Anim.STAGE_MS, `mid ${mid}`);
  c.setLabs(lab(7), 9000, 'reduced');
  check('anim: with reduced motion a new stage stands at once', c.labStageAt('l', 9000) === 7);
  {
    /* The same men: home h → a → b → c (chosen c), then d beyond a (needed there), then nothing chosen. */
    const w = new Anim.M3Anim(), P = { h: [0, 0], a: [800, 0], b: [800, 800], c: [1600, 800], d: [800, -800], z: [0, 400] };
    const fg = (home, ...ids) => ({ key: ids.at(-1) + home, home, state: 'full', path: [home, ...ids].flatMap((k) => P[k]), delay: 0, post: Wall.wallOf({ x: P[ids.at(-1)][0], y: P[ids.at(-1)][1], r: 28 }, [{ x: P[home][0], y: P[home][1], near: ids.length === 1, state: 'hollow' }])[0] });
    const run = (t0, t1) => { let top = 0, p = w.figuresAt(t0).find((x) => x.fig.home === 'h'); for (let t = t0 + 10; t <= t1; t += 10) { const q = w.figuresAt(t).find((x) => x.fig.home === 'h'); if (q === undefined) break; top = Math.max(top, Math.hypot(q.x - p.x, q.y - p.y)); p = q; } return { top, p }; };
    w.figuresAt(0);
    w.setFigures('c', [fg('h', 'a', 'b', 'c'), fg('z', 'c')], 0, 'full');
    const go = run(0, 12000);
    const before = w.figuresAt(12000).find((x) => x.fig.home === 'h');
    w.setFigures('d', [fg('h', 'a', 'd')], 12000, 'full');
    const after = w.figuresAt(12000).find((x) => x.fig.home === 'h'), zed = w.figuresAt(12000).find((x) => x.fig.home === 'z');
    const turn = run(12000, 60000), atD = turn.p;
    const zGone = !w.figuresAt(60000).some((x) => x.fig.home === 'z');
    w.setFigures(null, [], 60000, 'full');
    const mid = w.figuresAt(60000 + 10000)[0], home = run(60000, 60000 + 19300), end = w.figuresAt(90000).length;
    check('figures: the same man goes on to the next chosen tower from where he is, without a jump (a step of 10 ms: ' + [go.top, turn.top, home.top].map((x) => x.toFixed(1)).join(', ') + ' units); who is not needed walks home',
      Math.hypot(before.x - after.x, before.y - after.y) < 1e-6 && zed.home && zGone && Math.max(go.top, turn.top, home.top) < 16 && Math.hypot(atD.x - 800, atD.y + 800) < 80 && !atD.moving && mid.home && mid.moving && Math.hypot(home.p.x, home.p.y) < 90 && end === 0);
    check('figures: neighbours in about 1.5 s, the longest way in at most a minute; the walk does not hold the map busy', Anim.walkMs(120) === 1500 && Anim.walkMs(1e5) === 60000 && !w.busy(60300));
    const q = new Anim.M3Anim(); q.setFigures('c', [fg('h', 'a', 'b', 'c')], 0, 'off'); q.setFigures('d', [fg('h', 'a', 'd')], 10, 'off');
    const r = q.figuresAt(10);
    check('figures: without motion they stand at the chosen tower at once', r.length === 1 && Math.hypot(r[0].x - 800, r[0].y + 800) < 80 && r[0].here === 1 && !q.walking(10));
  }
  {
    const T = { x: 0, y: 0, r: 28 }, M = (a, d, state = 'hollow') => ({ x: Math.cos(a) * d, y: Math.sin(a) * d, near: d < 200, state });
    const p0 = (list) => list[0].wall;
    const ringOf = (n, per) => Wall.wallOf(T, Array(n).fill(0).map((_, k) => M(k * 0.37, k < 9 ? 130 : 400, k % 2 ? 'half' : 'hollow')), per);
    const apart = (ps) => ps.every((p, a) => ps.every((q, b) => b <= a || Math.hypot(p.x - q.x, p.y - q.y) > 12));
    let bad = [];
    for (let n = 1; n <= 24; n += 1) {
      const ps = ringOf(n), by = [0, 1, 2].map((g) => ps.filter((p) => p.wall.ring === g));
      const want = [Math.min(n, 6), Math.min(Math.max(0, n - 6), 8), Math.max(0, n - 14)];
      by.forEach((list, g) => {
        if (list.length !== want[g]) bad.push(`${n}: ring ${g} has ${list.length}`);
        if (list.length === 0) return;
        const parts = list.map((p) => p.wall.a1 - p.wall.a0), full = parts.reduce((x, y) => x + y, 0), high = list.length >= 5 ? 3 : list.length >= 3 ? 2 : 1;
        if (Math.abs(full - 2 * Math.PI) > 1e-9 || Math.max(...parts) - Math.min(...parts) > 1e-9) bad.push(`${n}: ring ${g} not a full circle in equal parts`);
        if (list.some((p) => p.wall.courses !== high)) bad.push(`${n}: ring ${g} not ${high} high`);
        /* The circle is closed: along the lowest course no two neighbouring bricks leave more than a joint. */
        const an = list.flatMap((p) => Wall.bricksOf(p.wall, 1)).filter((b) => !b.post && b.course === 0).map((b) => [Math.atan2(b.y, b.x), b.len / p0(list).R]).sort((x, y) => x[0] - y[0]);
        an.forEach((b, k) => { const c = an[(k + 1) % an.length], gap = (c[0] - b[0] + 4 * Math.PI) % (2 * Math.PI) - (b[1] + c[1]) / 2; if (an.length > 1 && gap * p0(list).R > 1) bad.push(`${n}: ring ${g} open by ${(gap * p0(list).R).toFixed(1)}`); });
      });
      if (!apart(ps) || ps.some((p) => Math.hypot(p.x, p.y) < 28 + 16)) bad.push(`${n}: men on each other`);
    }
    check('wall: 1 to 24 men: every ring a closed circle in equal parts (up to 6, 8, 10 men), 1-2 men one course, 3-4 two, 5 or more three; nobody on another', bad.length === 0, bad.slice(0, 4).join('; '));
    const nine = ringOf(9);
    check('wall: needed directly inside; a begun tower builds in pale stone; a post between two men, none for one', ringOf(12).slice(0, 6).every((p) => p.wall.ring === 0) && nine.every((p, k) => p.wall.begun === (k % 2 === 1) && p.wall.post) && !ringOf(1)[0].wall.post);
    const one = Wall.wallOf(T, [M(2, 130)])[0], thick = Wall.wallOf(T, [M(2, 130)], 3)[0];
    check('wall: one man stands exactly towards his home; his bricks go up one after another; one man for several towers: a thicker wall', Math.abs(Math.atan2(one.y, one.x) - 2) < 1e-9 && Wall.bricksOf(one.wall, 0).length === 0 && Wall.bricksOf(one.wall, 0.3).length < Wall.bricksOf(one.wall, 1).length && Wall.bricksOf(one.wall, 1).every((b) => b.up === 1) && thick.wall.thick > one.wall.thick);
    const bar = [60, 0, 28], beside = Wall.wallOf(T, [M(0, 400)], 1, [bar])[0];
    check('wall: a neighbouring tower in its way: no brick inside it, the man beside it', Math.hypot(beside.x - 60, beside.y) > 34 && Wall.bricksOf(beside.wall, 1).every((b) => Math.hypot(b.x - 60, b.y) > 28));
    const w = new Anim.M3Anim(), f = { key: 'k', home: 'h', state: 'hollow', path: [400, 0, 0, 0], delay: 0, post: Wall.wallOf(T, [M(0, 400)])[0] };
    w.setFigures('t', [f], 0, 'full');
    const go = w.figuresAt(1000)[0], there = w.figuresAt(20000)[0];
    w.setFigures(null, [], 20000, 'full');
    const falls = w.figuresAt(20300)[0], walks = w.figuresAt(22000)[0];
    check('wall: built when he has come, it comes down before he goes home', go.walls.length === 0 && there.walls[0].built === 1 && !there.moving && falls.walls[0].height > 0.3 && falls.walls[0].height < 0.7 && Math.hypot(falls.x - there.x, falls.y - there.y) < 1e-6 && walks.walls.length === 0 && walks.moving);
  }
}

/* -- 10. three.js only in the lazy chunk -------------------------------------------------------------------------------------- */
{
  const out = join(workspace, 'split');
  await build({
    entryPoints: { map3d: 'src/app/cogita/worldmap/map3d/Map3D.tsx' }, bundle: true, splitting: true, format: 'esm', platform: 'browser', outdir: out, logLevel: 'error',
    jsx: 'automatic', external: ['react', 'react-dom', 'react/jsx-runtime'], loader: { '.css': 'css', '.json': 'json' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
  });
  const files = (await readdir(out)).filter((f) => f.endsWith('.js'));
  const main = await readFile(join(out, 'map3d.js'), 'utf8');
  let lazy = 0;
  for (const f of files) if (f !== 'map3d.js' && (await readFile(join(out, f), 'utf8')).includes('WebGLRenderer')) lazy += 1;
  check('three.js is not in the Map3D bundle, only in a lazy chunk', !main.includes('WebGLRenderer') && lazy === 1, `${files.join(' ')}`);
  const src = await readFile('src/app/cogita/worldmap/map3d/Map3D.tsx', 'utf8');
  const pure = ['m3Types', 'm3Camera', 'm3Pick', 'm3Labels', 'm3Lod', 'm3Terrain', 'm3Anim', 'm3Helpers', 'm3Wall', 'm3Glide', 'm3Walkers', 'm3Model', 'm3FromRegions'];
  let three = 0;
  for (const p of pure) if (/from 'three'/.test(await readFile(`src/app/cogita/worldmap/map3d/${p}.ts`, 'utf8'))) three += 1;
  check('the pure files never import three; Map3D imports the GL part only as a type or with import()', three === 0 && !/import \{[^}]*\} from '\.\/gl\//.test(src) && /import\('\.\/gl\/m3Gl'\)/.test(src));
}

/* -- 11. r8 Part 5: the tower's colours — bodies stand out from the ground, the crown is the body's own deeper tone, the ring reads on it ------- */
{
  const T = X.Tower;
  const pals = [['dark', 12], ['light', 12], ['day', 7], ['day', 12], ['day', 19], ['day', 23]].map(([l, h]) => [`${l}@${h}`, X.mapPalette(l, h)]);
  const ids = (c) => c.map(Math.round).join(',');
  for (const [name, pal] of pals) {
    const K = T.lightOn(pal), seen = (c, k) => [c[0] * k[0], c[1] * k[1], c[2] * k[2]], ground = seen(pal.land, K.top);
    /* Every tower colour the builder makes in the 86 and the 600 world (states: region hues, washed, dimmed to grey), at the island and in a region. */
    const colours = new Map();
    for (const NP of [86, 600]) for (const lvl of ['island', 'leaf']) for (const t of X.map3DInputOf({ island: worlds[NP].s.island, layer: worlds[NP].s.view(lvl === 'island' ? null : worlds[NP].leafKey, null).layer, scene: worlds[NP].s.view(lvl === 'island' ? null : worlds[NP].leafKey, null).scene, palette: pal, heightScale: 1, pillarWidth: 1, focus: lvl === 'island' ? null : worlds[NP].leafKey, chosen: null, goal: null }).towers) colours.set(ids(t.colour), t.colour);
    const tones = [...colours.values()].map((c) => [c, T.towerTones(c, pal)]);
    const worstLit = Math.min(...tones.map(([, o]) => T.contrastOf(seen(o.body, K.lit), ground)));
    const worstShade = Math.min(...tones.map(([, o]) => T.contrastOf(seen(o.body, K.shade), ground)));
    const ringFaint = Math.min(...tones.map(([, o]) => T.contrastOf(seen(T.ringFaint(pal), K.ring), seen(o.crown, K.top))));
    const ringLit = Math.min(...tones.map(([, o]) => T.contrastOf(seen(pal.lit, K.ring), seen(o.crown, K.top))));
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    console.log(`     ${name}: ${tones.length} colours, body vs ground lit ${worstLit.toFixed(2)} shade ${worstShade.toFixed(2)}, ring on crown faint ${ringFaint.toFixed(2)} lit ${ringLit.toFixed(2)}`);
    check(`tower colours ${name}: body vs ground >= ${T.CONTRAST.bodyLit}:1 on the lit wall, >= ${T.CONTRAST.bodyShade}:1 in shade (every state colour of the 86 and 600 worlds)`, worstLit >= T.CONTRAST.bodyLit - 1e-9 && worstShade >= T.CONTRAST.bodyShade - 1e-9, `${worstLit} ${worstShade}`);
    check(`tower colours ${name}: the level ring (unlit part and lit part) reads on the crown, >= ${T.CONTRAST.ring}:1`, ringFaint >= T.CONTRAST.ring && ringLit >= T.CONTRAST.ring, `${ringFaint} ${ringLit}`);
    check(`tower colours ${name}: the crown is the body's own deeper tone (it follows the state colours: at least 4 different ones, not one grey)`, tones.every(([, o]) => lum(o.crown) < lum(o.body)) && new Set(tones.map(([, o]) => ids(o.crown))).size >= 4);
  }
}

/* -- 12. r9: paths on the ground, whole foundation, own colours per part, no connectors, the reveal ------------------------------ */
{
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const NP of [86, 600]) {
    const W = worlds[NP], L = W.levels;
    check(`r9 ${NP}: no connectors and no outline strip round the focus`, [L.island, L.top, L.leaf, L.tower].every((i) => i.connectors.length === 0 && !i.ribbons.some((r) => r.kind === 'focus')));
    /* The whole foundation of a chosen tower whose prerequisites reach beyond its region: its towers stand. 2026-12-26: no link is laid over
       the grass for it (the owner: choosing a tower changes nothing about the ways). */
    const s = W.s, needs = (id) => s.world.places.get(id)?.needs ?? [];
    const below = (t) => { const seen = new Set(), st = [t]; while (st.length > 0) { const a = st.pop(); for (const n of needs(a)) if (!seen.has(n)) { seen.add(n); st.push(n); } } return seen; };
    const leafOf = (id) => s.map.regionOf.get(id);
    const pick = [...s.map.towers.keys()].map((id) => [id, below(id)]).filter(([id, b]) => [...b].some((n) => leafOf(n) !== leafOf(id))).sort((a, b) => b[1].size - a[1].size)[0];
    if (pick !== undefined) {
      const [tid, bl] = pick;
      const v = s.view(leafOf(tid), tid);
      const inp = X.map3DInputOf({ island: s.island, layer: v.layer, scene: v.scene, palette: s.palette, heightScale: 1, pillarWidth: 1, focus: leafOf(tid), chosen: tid, goal: null });
      const outside = [...bl].filter((id) => leafOf(id) !== leafOf(tid));
      const stand = outside.every((id) => inp.towers.find((t) => t.id === id).height > 2.6 * 1.5);
      check(`r9 ${NP}: the towers a chosen tower stands on stand up, also outside its region (${outside.length}); no line is drawn for it`, stand && inp.ribbons.length === 0 && inp.ways.key === L.top.ways.key, `stand ${stand}`);
    }
    /* Own colours: siblings told apart (OKLab distance between their hues), inside the focus the tints stronger than outside it. */
    const regs = L.top.regions;
    const sibs = new Map();
    for (const r of regs) { const l = sibs.get(r.parent) ?? []; l.push(r); sibs.set(r.parent, l); }
    let worst = Infinity;
    for (const [p, l] of sibs) if (p !== null) for (let i = 0; i < l.length; i += 1) for (let j = i + 1; j < l.length; j += 1) worst = Math.min(worst, dist(l[i].hue, l[j].hue));
    /* Revised (owner, evening): ONE family colour per top region — siblings stay close (the hover reveals a part); never a rainbow. */
    let widest = 0;
    /* The chosen region's own parts are told apart on purpose (phone feedback, point 3; app-wm-feedback2-check holds their family). */
    for (const [p, l] of sibs) if (p !== null && !l[0].inFocus) for (let i = 0; i < l.length; i += 1) for (let j = i + 1; j < l.length; j += 1) widest = Math.max(widest, dist(l[i].hue, l[j].hue));
    check(`r9 ${NP}: sibling parts outside the chosen region share their family colour (up to ${widest.toFixed(0)} apart in sRGB, ≤ 40)`, widest <= 40, `${widest}`);
    const pal = L.top.palette;
    const inF = regs.filter((r) => r.inFocus && r.leaf), outF = regs.filter((r) => !r.inFocus && r.leaf && !r.dim);
    const sat = (r) => dist(r.tint, pal.land);
    check(`r9 ${NP}: inside the focused region the parts stand out (tint further from the land than outside)`, inF.length > 0 && Math.min(...inF.map(sat)) > (outF.length === 0 ? 0 : Math.max(...outF.map(sat)) * 0.9), `${inF.length} ${outF.length}`);
  }
  /* The reveal: a new focus runs a scan (motion full), none at the first input, reduced motion or the same focus. */
  const a = new Anim.M3Anim();
  a.setReveal('x', [0, 0, 100, 100], 1000, 'full');
  const first = a.revealAt(1000).k;
  a.settle();
  a.setReveal('y', [0, 0, 200, 100], 2000, 'full');
  const mid = a.revealAt(2000 + Anim.REVEAL_MS / 2), end = a.revealAt(2000 + Anim.REVEAL_MS), at = a.revealAt(2000);
  a.setReveal('y', [0, 0, 200, 100], 2500, 'full');
  const same = a.revealAt(2500).k;
  const b = new Anim.M3Anim(); b.settle(); b.setReveal('z', [0, 0, 10, 10], 10, 'reduced');
  check('r9 reveal: a newly focused region is scanned from its centre over its reach; none at the first input, with reduced motion or for the same focus',
    first === 1 && Math.abs(mid.k - 0.5) < 1e-9 && end.k === 1 && at.x === 100 && at.y === 50 && Math.abs(at.r - Math.hypot(200, 100) / 2) < 1e-9 && a.busy(2000 + Anim.REVEAL_MS - 1) && same > 0.4 && b.revealAt(10).k === 1);
}

/* -- 13. 2026-12-25 — the conquered look (`m3Banner.ts`, `gl/models/tower.ts`): the banner, its tone, its size, the plaza ---------- */
{
  const T = X.Tower, B = X.Banner;
  /* (a) The banner's colour follows the held tone: its OKLCh hue is the guardians' hue of that tone (`toneHue`), by day and in the dark look. */
  const okHue = (c) => {
    const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
    const [r, g, b] = c.map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return ((Math.atan2(Bb, A) * 180) / Math.PI + 360) % 360;
  };
  const angle = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  let worstHue = 0;
  for (const dark of [false, true]) for (let k = 0; k <= 28; k += 1) { const tone = 0.3 + (0.7 * k) / 28; worstHue = Math.max(worstHue, angle(okHue(B.bannerColour(tone, dark)), X.toneHue(tone))); }
  const fresh = okHue(B.bannerColour(1, false)), half = okHue(B.bannerColour(0.65, false)), late = okHue(B.bannerColour(0.3, false));
  check(`conquered look: the banner's colour follows the held tone — the guardians' hue (toneHue) within 6° (worst ${worstHue.toFixed(1)}°): just won green ${fresh.toFixed(0)}°, half held yellow ${half.toFixed(0)}°, near its end orange ${late.toFixed(0)}°`,
    worstHue <= 6 && fresh >= 125 && half >= 70 && half > late && late <= 62);
  /* The builder hands the tone over: the host's (`RegionLayer.held`, MapView: guardianTone) when given, else the scene's (`heldOfPlace`). */
  {
    /* (the synthetic world conquers nothing: every third place is made conquered, in turn fresh, soon due and with a few / some / many cards due) */
    const W = worlds[86], v0 = W.s.view(null, null), kinds = [[false, 0, 'green'], [false, 0, 'yellow'], [true, 0.1, 'orange'], [true, 0.3, 'orange'], [true, 0.7, 'orange']];
    const places = v0.scene.places.map((p, i) => (i % 3 === 0 ? { ...p, conquered: true, due: kinds[(i / 3) % 5][0], dueShare: kinds[(i / 3) % 5][1], dot: kinds[(i / 3) % 5][2] } : { ...p, conquered: false }));
    const v = { layer: v0.layer, scene: { ...v0.scene, places, byId: new Map(places.map((p) => [p.id, p])) } };
    const towersOf = (layer) => X.map3DInputOf({ island: W.s.island, layer, scene: v.scene, palette: W.s.palette, heightScale: 1, pillarWidth: 1, focus: null, chosen: null, goal: null }).towers;
    const plain = towersOf(v.layer), conq = plain.filter((t) => t.conquered);
    const given = towersOf({ ...v.layer, held: new Map(conq.map((t, i) => [t.id, i % 2 === 0 ? 0.42 : 0.9])) }).filter((t) => t.conquered);
    check(`conquered look: the builder hands the held tone over — the host's when given (${given.length} towers), else the scene's (${[...new Set(conq.map((t) => t.held))].join(', ')}); none on a tower not conquered`,
      conq.length > 10 && new Set(conq.map((t) => t.held)).size === 5 && plain.every((t) => (t.conquered ? [1, 0.65, 0.55, 0.42, 0.3].includes(t.held) : t.held === undefined)) && given.every((t, i) => t.held === (i % 2 === 0 ? 0.42 : 0.9)));
  }

  /* (b) Never smaller than BANNER_MIN_PX at the farthest zoom: the kit fed every third tower of the island as conquered, its banners'
     instance matrices projected with the camera (pole: the translation up by the y scale). */
  for (const NP of [86, 600]) {
    const W = worlds[NP], m = W.model, isl = W.levels.island;
    const list = isl.towers.map((t, i) => ({ t: i % 3 === 0 ? { ...t, conquered: true, attackable: false, held: 0.3 + (0.7 * ((i * 7) % 10)) / 9, perfect: i % 9 === 0, ...(i % 9 === 0 ? {} : { starOpen: true }) } : t, foot: 0, h: t.height, flag: 1 }));
    const want = list.filter((d) => d.t.conquered).length, stars = list.filter((d) => d.t.conquered && d.t.perfect).length;
    const span = Math.max(m.input.box[2] - m.input.box[0], m.input.box[3] - m.input.box[1]);
    for (const [tier, vp] of [['phone', { w: 390, h: 844 }], ['desktop', { w: 1280, h: 800 }]]) {
      const L = Cam.limitsOf(m.input.box, vp, m.typical);
      const kit = T.createTowers(new X.Group(), X.lightUniforms(), tier);
      for (const [far, dist] of [['island', L.islandDist], ['farthest', L.maxDist]]) {
        const c = { ...Cam.fitCam(m.input.box, vp, 0, Cam.TILT_DEFAULT), dist };
        const M = Cam.matricesOf(c, vp, span), pxK = (2 * Math.tan((Cam.FOV * DEG) / 2)) / vp.h;
        kit.update(list, isl.palette, 0, { eye: M.eye, pxK });
        const dr = kit.drawn(), mesh = kit.bannerMeshes().banner, mat = new X.Matrix4(), e = mat.elements;
        let min = Infinity, shown = 0;
        for (let i = 0; i < mesh.count; i += 1) {
          mesh.getMatrixAt(i, mat);
          const len = Math.hypot(e[4], e[5], e[6]);
          const a = Cam.projectM(M, vp, [e[12], e[13], e[14]]), b = Cam.projectM(M, vp, [e[12], e[13] + len, e[14]]);
          if (a.w > 0 && a.x >= 0 && a.x <= vp.w && a.y >= 0 && a.y <= vp.h) { shown += 1; min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y)); }
        }
        check(`conquered look ${NP} ${tier} at the ${far} zoom (${dist.toFixed(0)} u): every conquered tower carries its banner (${dr.banners}/${want}, ★ ${dr.stars}/${stars}); the shortest pole on the screen ${min.toFixed(1)} px ≥ ${B.BANNER_MIN_PX[tier]} px (${shown} measured; the kit's estimate ${dr.minPx.toFixed(1)})`,
          dr.banners === want && mesh.count === want && dr.stars === stars && shown > want * 0.5 && min >= B.BANNER_MIN_PX[tier] - 0.5);
      }
      /* 2026-12-26 — won, not fully yet: an empty ★ close up (no view: any size), none where the pole is a speck. */
      const farOpen = kit.drawn().open;
      kit.update(list, isl.palette, 0);
      check(`conquered look ${NP} ${tier}: an empty ★ over every banner won but not fully (${kit.drawn().open}/${want - stars}), beside the gold ones (${kit.drawn().stars}/${stars}); none at the farthest zoom (${farOpen})`,
        kit.drawn().open === want - stars && kit.drawn().stars === stars && farOpen === 0);
      kit.dispose();
    }
  }

  /* (c) It differs from a stub and a locked drum — in colour: the plaza's pale top against every other tower's body and crown (seen
     from above, as the light makes them) and against the land; in silhouette: wider than any tower, a pole above, no crown; a stub
     (narrow, low) and a locked drum (plates, crown) carry no banner. */
  for (const [name, pal] of [['dark', 12], ['light', 12], ['day', 7], ['day', 12], ['day', 19]].map(([l, h]) => [`${l}@${h}`, X.mapPalette(l, h)])) {
    const K = T.lightOn(pal), seen = (c, k) => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
    const stone = seen(B.stoneOf(pal.dark), K.top), ground = seen(pal.land, K.top);
    const others = new Map();
    for (const NP of [86, 600]) for (const lvl of ['island', 'leaf']) {
      const v = worlds[NP].s.view(lvl === 'island' ? null : worlds[NP].leafKey, null);
      for (const t of X.map3DInputOf({ island: worlds[NP].s.island, layer: v.layer, scene: v.scene, palette: pal, heightScale: 1, pillarWidth: 1, focus: lvl === 'island' ? null : worlds[NP].leafKey, chosen: null, goal: null }).towers) {
        if (t.conquered) continue;
        const o = T.towerTones(t.colour, pal);
        others.set(`b${t.colour.map(Math.round)}`, seen(o.body, K.top)); others.set(`c${t.colour.map(Math.round)}`, seen(o.crown, K.top));
      }
    }
    /* On a pale land (the light look at noon) the pale top alone does not part from the land: its fully lit ring outlines it. */
    const worst = Math.min(...[...others.values()].map((c) => T.contrastOf(stone, c))), onLand = T.contrastOf(stone, ground);
    const ring = seen(pal.lit, K.ring), ringLand = T.contrastOf(ring, ground), parts = Math.max(onLand, ringLand);
    console.log(`     ${name}: plaza top vs ${others.size} body/crown tones worst ${worst.toFixed(2)}:1, vs the land ${onLand.toFixed(2)}:1; its lit ring vs the land ${ringLand.toFixed(2)}:1, vs its top ${T.contrastOf(ring, stone).toFixed(2)}:1`);
    check(`conquered look ${name}: the plaza's pale top stands apart from every other tower's body and crown (≥ 1.4:1, worst ${worst.toFixed(2)}); the plaza parts from the land by its top or its fully lit ring (≥ 1.6:1, ${parts.toFixed(2)})`, worst >= 1.4 && parts >= 1.6);
  }
  {
    const base = worlds[86].levels.leaf.towers.find((t) => !t.conquered && t.levels > 0);
    const conq = { ...base, id: 'conq', conquered: true, attackable: false, held: 1, discs: 0, height: 2 };
    const stub = { ...base, id: 'stub', x: base.x + 40, conquered: false, attackable: false, discs: 0, height: 0.4 };
    const locked = { ...base, id: 'locked', x: base.x - 40, conquered: false, attackable: false, discs: 2, height: 2 * base.discH + 6 };
    const kit = T.createTowers(new X.Group(), X.lightUniforms(), 'desktop');
    kit.update([conq, stub, locked].map((t) => ({ t, foot: 0, h: t.height, flag: 1 })), worlds[86].levels.leaf.palette, 2);
    check(`conquered look: silhouette — the plaza ${B.PLAZA_R} r wide (a tower 1, a stub ${T.STUB_R}, plates ${T.PLATE_R}), its pole ${B.BANNER_POLE} r high over it, no crown; only the conquered tower carries a banner (${JSON.stringify(kit.drawn().ids)})`,
      B.PLAZA_R > 1 && B.PLAZA_R >= T.PLATE_R && T.STUB_R < 0.7 && B.BANNER_POLE >= 1.2 && JSON.stringify(kit.drawn().ids) === '["conq"]');
    kit.dispose();
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
