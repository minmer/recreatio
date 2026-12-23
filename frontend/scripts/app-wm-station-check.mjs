/**
 * 2026-12-19 (map round 3, part B) — THE 3D MAP'S HUBS AND THE "STATION" LOOK, without a browser: the lazy GPU part (`map3d/gl/m3Gl`)
 * runs against a recording stand-in for three's WebGLRenderer (every mesh, instance count and triangle of the scene a frame would
 * draw — never pixels), fed by the real builder (`m3FromRegions`) and the real CPU model (`m3Model`). SYNTHETIC worlds only.
 *   1. landscape worlds (no look): hubs everywhere (owner 2026-12-19), no station meshes, deterministic, fingerprints pinned (re-taken
 *      after the owner reversed "hubs only when asked" and made heights constant — both change every world by design);
 *   2. hubs: per level the hubs the layer shows, each with its plaza, rings and core; satellites in the fixed slot order (labs, stories,
 *      paths, lessons, intro last) on the ring, labs on a hub the same house as every lab (2026-12-22, order C.8); hubs are picked where their region is a unit;
 *   3. station: no tree or figure mesh at any level, laboratories the same house as everywhere; hexagonal towers; sentinels and
 *      orbs instead of figures; traces only at 0 / 45 / 90 degrees; the light variant inverts the lightness of the ground;
 *   4. the triangle budget (300 000) holds with hubs at every level, desktop and phone, and the 600-tower world;
 *   5. the shield of an attack: N segments, a right answer breaks one (cyan shards), a wrong one flickers red and re-forms, a hint amber;
 *      the last one breaking makes the top ring solid;
 *   6. a story crossing regions routes hub to hub.
 *
 *   node scripts/app-wm-station-check.mjs            (UPDATE_BASE=1 prints the fingerprints instead of comparing them)
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-station-'));
const WM = resolve('src/app/cogita/worldmap');
const THREE = createRequire(resolve('package.json')).resolve('three').replace(/\\/g, '/').replace(/three\.cjs$/, 'three.module.js');

/* The recording renderer: three's own scene graph, no WebGL. `render` keeps the scene for the fingerprint. */
const shim = `
export * from ${JSON.stringify(THREE)};
export class WebGLRenderer {
  constructor() { this.info = { render: { calls: 0, triangles: 0 }, programs: [] }; this.debug = {}; this.capabilities = { getMaxAnisotropy: () => 8 }; }
  setPixelRatio() {} setSize() {} dispose() {} forceContextLoss() {}
  compileAsync() { return Promise.resolve(); }
  getContext() { return { drawingBufferWidth: 1, drawingBufferHeight: 1, readPixels() {}, isContextLost: () => false, getParameter: () => 4, SAMPLES: 0, RGBA: 0, UNSIGNED_BYTE: 0 }; }
  render(scene) { globalThis.__lastScene = scene; }
}
`;
await writeFile(join(workspace, 'three-shim.mjs'), shim);

const entry = `
export { createMap3DRenderer } from './map3d/gl/m3Gl';
export { map3DInputOf } from './map3d/m3FromRegions';
export * as Model from './map3d/m3Model';
export * as Cam from './map3d/m3Camera';
export * as Lod from './map3d/m3Lod';
export { M3Anim } from './map3d/m3Anim';
export * as Anim from './map3d/m3Anim';
export * as Hubs from './regions/rgHubs';
export * as Colors from './wmColors';
export { routesOf } from './regions/rgView';
import { generatedWorld, fakeLearner, chemiaShaped, gospelsShaped, chemiaHubs } from './wmFixtures';
export { chemiaHubs };
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { stateOf } from './wmState';
import { sceneOf } from './wmScene';
import { oklch } from './wmColors';
import { mapPalette } from './wmDaylight';
export { mapPalette };
import { dueOf, readyNow } from './wmViews';
import { rgInputOf } from './regions/rgBuild';
import { islandFresh } from './regions/rgIsland';
import { islandAnchors, islandExtent, regionLayerOf, topIndexOf, viewScene } from './regions/rgView';
import { layersOf, routesInput } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';
import { RG_COLOURS } from './regions/MapView';

/** Everything the map shows of a world: the island, the layers, a view per (focus, chosen tower). */
function worldOf(input, rawHints, things) {
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const known = Object.fromEntries([...world.cards.keys()].slice(0, Math.round(world.cards.size * 0.4)).map((k, i) => [k, i % 7 === 0 ? 0.6 : 3]));
  const state = stateOf(world, lines, fakeLearner({ knowness: known }), { levels: 3, knownShare: 0.8 });
  const hints = readMapHints(rawHints);
  const layerInput = { hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], lessons: [], ...things };
  const uni = routesInput(layerInput);
  const layers = layersOf({ ...uni.input, conquered: (id) => state.places.get(id)?.conquered === true });
  const island = islandFresh(world, lines, rgInputOf(world, () => undefined, hints), islandAnchors(layersOf(uni.input)));
  const map = island.map;
  const topIndex = topIndexOf(map);
  const hue = (key) => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length];
  const looks = new Map([...map.towers.keys()].map((id) => [id, towerLook(state.places.get(id), dueOf(state, id).length)]));
  const look = (id) => looks.get(id) ?? 'new';
  const conquered = (id) => state.places.get(id)?.conquered === true;
  const extent = islandExtent(island);
  const base = sceneOf(world, lines, state, island.geometry, { placeColour: hue, lineColour: new Map(), fallback: oklch(0.5, 0.05, 250) });
  const order = new Map(world.order.map((id, i) => [id, i]));
  const view = (at, tower, item = null) => {
    const scene = viewScene(base, island, extent, lines, tower);
    const layer = regionLayerOf({
      island, lines, at, tower, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item, conquered, topIndex, hue, order,
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: (id) => readyNow(state, id), towerLabel: (id) => id,
      needsOf: (id) => world.places.get(id)?.needs ?? [], buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new', wayOnGround: true
    });
    return { scene, layer };
  };
  return { world, island, map, view, layers, state };
}

/** The generated world of the 3D check (6 regions of towers under two tops, labs, an episode). */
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
  const last = Math.max(3, NP - 1);
  return worldOf({ ...raw, entries: [...entries, ...areas] }, { labs: [{ of: 'ws0', needs: ['p0', 'p' + Math.min(last, 40)], uses: ['p1'], open: 'all', method: 'M' }] }, {
    episodes: [{ id: 'ep1', name: 'Odcinek 1', parts: [{ id: 'a', name: 'A', towers: ['p1', 'p2', 'p5'] }], checkpoints: [], towers: [] }],
    labs: [0, 25, 47].map((i, n) => ({ id: 'ws' + n, name: 'Lab ' + (n + 1), towers: ['p' + Math.min(last, i), 'p' + Math.min(last, i + 1)], review: [], methods: [] }))
  });
}
export const shaped = (kind) => { const c = kind === 'chemia' ? chemiaShaped({ hints: true }) : gospelsShaped(); return worldOf(c.world, c.mapHints, {}); };
export const hubbed = (look) => { const c = chemiaHubs({ look }); return { ...worldOf(c.world, c.mapHints, { labs: c.labs, episodes: c.episodes }), fixture: c }; };
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'station-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'st.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  plugins: [{ name: 'three-shim', setup(b) {
    b.onResolve({ filter: /^three$/ }, (a) => (a.importer.endsWith('three-shim.mjs') ? undefined : { path: join(workspace, 'three-shim.mjs') }));
  } }]
});
const X = await import(pathToFileURL(join(workspace, 'st.js')).href);
const { Model, Cam, Lod } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);

/* -- The recording frame --------------------------------------------------------------------------------------------------------- */

const VP = { w: 1280, h: 800, dpr: 1 };
const KITS = new Set(['blobs', 'towers', 'labs', 'buildings', 'trees', 'figures', 'hubs', 'station']);
/** One frame of an input (motion off: every animation at its end), the camera fitted to the focus; the scene's meshes. */
function compose(input, tier = 'desktop', o = {}) {
  const m = Model.modelOf(input, tier, null);
  const a = new X.M3Anim();
  const now = 1000;
  a.setReveal(input.focus, input.focusBox, now, 'off', null);
  a.setOwn(input.own?.key ?? '', now, 'off');
  a.setHeights(input.towers.map((tw) => ({ id: tw.id, to: tw.height, disc: tw.discH, discs: tw.discs, conquered: tw.conquered })), now, 'off', 120);
  a.setLabs(input.labs, now, 'off');
  a.setAmp(input.reliefAmp, now, 'off');
  a.setFigures(input.gather, input.figures, now, 'off');
  if (typeof a.setShields === 'function') a.setShields(input.shields ?? [], now, o.motion ?? 'off');
  const L = Cam.limitsOf(input.box, VP, m.typical);
  const cam = Cam.fitCam(input.focusBox ?? input.box, VP, 0, Cam.TILT_DEFAULT, 30);
  const M = Cam.matricesOf(cam, VP, m.span);
  const detail = Lod.detailOf(cam.dist / L.islandDist, input.level);
  const canvas = { addEventListener() {}, removeEventListener() {} };
  const r = X.createMap3DRenderer(canvas, tier, () => {});
  globalThis.__lastScene = null;
  r.frame({ model: m, anim: a, now: o.at ?? now + 5000, cam: M, yaw: cam.yaw, vp: VP, detail, motion: o.motion ?? 'off', ripple: false, highlight: null, sharp: false, focus: { x: cam.x, y: cam.y, dist: cam.dist } });
  const meshes = [];
  globalThis.__lastScene.traverseVisible((ob) => {
    if (!ob.isMesh && !ob.isPoints) return;
    const g = ob.geometry;
    const tris = g.index !== null ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
    const count = ob.isInstancedMesh ? ob.count : 1;
    if (count === 0) return;
    let kit = ''; for (let q = ob.parent; q !== null && q !== undefined; q = q.parent) if (KITS.has(q.name)) { kit = q.name; break; }
    meshes.push({ kit, name: ob.name ?? '', tris: Math.round(tris), count, total: Math.round(tris) * count, attrs: Object.keys(g.attributes).sort().join(',') });
  });
  r.dispose();
  return { m, meshes, triangles: meshes.reduce((s, x) => s + x.total, 0), calls: meshes.length };
}
const fingerprint = (c) => c.meshes.map((x) => `${x.attrs}|${x.tris}x${x.count}`).sort().join(' ; ');
const at = (w, focus, tower = null, item = null) => { const v = w.view(focus, tower, item); return X.map3DInputOf({ island: w.island, layer: v.layer, scene: v.scene, palette: X.mapPalette('light', 12), heightScale: 1, pillarWidth: 1, focus, chosen: tower, goal: null }); };
const levelsOf = (w) => {
  const leaf = [...w.map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null)?.key ?? [...w.map.nodes.values()][0].key;
  const top = [...w.map.nodes.values()].find((n) => n.parent === null && n.children.length > 0)?.key ?? null;
  return { island: at(w, null), top: at(w, top), leaf: at(w, leaf), tower: at(w, leaf, w.map.nodes.get(leaf).towers[1] ?? w.map.nodes.get(leaf).towers[0]) };
};

/* -- 1. Landscape worlds (no look): no station meshes; their composition deterministic and pinned --------------------------------
   Was "additive" (a world without hub / look composes exactly the scene before part B). Owner 2026-12-19 reversed two things in
   every world: hubs everywhere and constant heights (every tower full at every level, one relief amplitude) — the composition of
   every landscape world changed by design. Now: hubs present, no station meshes, two builds identical, fingerprints pinned
   (re-taken 2026-12-19 after those changes; UPDATE_BASE=1 re-takes them). */
const kitTotal = (c, kit) => c.meshes.filter((x) => x.kit === kit).reduce((s, x) => s + x.count, 0);
const plain = { s86: X.synthetic(86), s600: X.synthetic(600), chemia: X.shaped('chemia'), gospels: X.shaped('gospels') };
const prints = {};
for (const [name, w] of Object.entries(plain)) for (const [lv, inp] of Object.entries(levelsOf(w))) {
  const c = compose(inp);
  check(`landscape ${name}/${lv}: hubs shown (${inp.hubs.length}), no look, no shields, no station meshes`, inp.hubs.length > 0 && inp.look === undefined && (inp.shields ?? []).length === 0 && kitTotal(c, 'station') === 0);
  prints[`${name}/${lv}`] = fingerprint(c);
  if (lv === 'island') same(`landscape ${name}/${lv}: deterministic (two builds, the same composition)`, fingerprint(compose(levelsOf(w).island)), prints[`${name}/${lv}`]);
}
const BASE = JSON.parse(process.env.UPDATE_BASE === '1' ? '{}' : (await import('node:fs')).readFileSync(new URL('./app-wm-station-base.json', import.meta.url), 'utf8'));
if (process.env.UPDATE_BASE === '1') {
  (await import('node:fs')).writeFileSync(new URL('./app-wm-station-base.json', import.meta.url), JSON.stringify(prints, null, 1) + '\n');
  console.log('fingerprints written');
} else for (const k of Object.keys(BASE)) { const g = (prints[k] ?? '').split(' ; '), w = BASE[k].split(' ; '); check(`landscape ${k}: the scene's composition (meshes, instances, triangles) as pinned`, prints[k] === BASE[k], `${g.filter((x) => !w.includes(x)).length} entries new, ${w.filter((x) => !g.includes(x)).length} gone (UPDATE_BASE=1 re-takes)`); }

/* -- 2. Hubs: per level, satellites in the fixed slot order, labs on hubs as modules, hubs pickable --------------------------------- */
const hubW = X.hubbed(null);
{
  const fx = hubW.fixture;
  const ids = new Set(hubW.world.places.keys());
  const named = [...fx.labs.flatMap((l) => l.towers), ...fx.episodes.flatMap((e) => e.parts.flatMap((p) => p.towers))];
  check(`fixture: every tower the hub world's labs and episodes name exists in the read world (${named.length})`, named.every((id) => ids.has(id)), named.filter((id) => !ids.has(id)).join(' '));
  const ORDER = [...X.Hubs.HUB_KINDS, 'intro'];
  const bad = [];
  for (const h of hubW.island.hubs.values()) {
    const ks = h.slots.map((s) => ORDER.indexOf(s.kind));
    if (ks.some((k, i) => k < 0 || (i > 0 && k < ks[i - 1]))) bad.push(h.key);
  }
  check(`hubs: every hub's satellites in the fixed slot order (labs, stories, paths, lessons, intro last) — ${hubW.island.hubs.size} hubs`, bad.length === 0, bad.join(' '));
  const lv = levelsOf(hubW);
  for (const [name, inp] of Object.entries(lv)) {
    const c = compose(inp);
    const m = Model.modelOf(inp, 'desktop', null);
    const px = Model.proxiesOf(m, (t) => t.height, inp.reliefAmp).index.items.filter((p) => p.target.kind === 'hub' || p.target.kind === 'start').map((p) => (p.target.kind === 'start' ? '~start' : p.target.key)).sort();
    const want = inp.hubs.filter((h) => h.pick).map((h) => h.key).sort();
    check(`hubs ${name}: ${inp.hubs.length} shown, drawn (${kitTotal(c, 'hubs')} instances), every shown hub pickable (${px.length})`, inp.hubs.length > 0 && kitTotal(c, 'hubs') > 0 && JSON.stringify(px) === JSON.stringify(want));
    const onHub = inp.labs.filter((l) => l.hub !== undefined).length, free = inp.labs.length - onHub;
    /* 2026-12-22 (order C.8): every lab, on a hub's ring or free, is the same house of the lab kit (the hub kit draws none). */
    check(`hubs ${name}: every lab is the same house, on a hub's ring as well (${onHub} on hubs, ${free} free, ${kitTotal(c, 'labs')} house pieces)`, inp.labs.length === 0 || kitTotal(c, 'labs') > 0);
  }
}

/* -- 3. Station: no trees, no figures, labs the same house; hexagonal glass towers; circuit traces; the light variant -------------- */
const stW = X.hubbed('station');
const stAt = (focus, tower = null, dark = true) => { const v = stW.view(focus, tower, null); return X.map3DInputOf({ island: stW.island, layer: v.layer, scene: v.scene, palette: X.mapPalette('light', 12), heightScale: 1, pillarWidth: 1, focus, chosen: tower, goal: null, stationDark: dark }); };
const stLv = (() => {
  const w = stW;
  const leaf = [...w.map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null).key;
  const top = [...w.map.nodes.values()].find((n) => n.parent === null && n.children.length > 0).key;
  return { island: stAt(null), top: stAt(top), leaf: stAt(leaf), tower: stAt(leaf, w.map.nodes.get(leaf).towers[0]) };
})();
for (const [name, inp] of Object.entries(stLv)) {
  const c = compose(inp);
  check(`station ${name}: no tree or figure mesh drawn, no trees in the input; labs the same house as everywhere (order C.8)`, inp.look === 'station' && kitTotal(c, 'trees') === 0 && kitTotal(c, 'figures') === 0 && (inp.labs.length === 0 || kitTotal(c, 'labs') > 0) && inp.trees.length === 0,
    `trees ${kitTotal(c, 'trees')} figures ${kitTotal(c, 'figures')} labs ${kitTotal(c, 'labs')} input trees ${inp.trees.length}`);
  check(`station ${name}: every tower carries its light state (unexplored · discovered · conquered · fading)`, inp.towers.every((t) => ['unexplored', 'discovered', 'conquered', 'fading'].includes(t.light)));
  let off = 0, segs = 0;
  for (const r of inp.ribbons) {
    if (r.key.startsWith('spoke:')) continue;
    for (let i = 0; i + 3 < r.points.length; i += 2) {
      const dx = r.points[i + 2] - r.points[i], dy = r.points[i + 3] - r.points[i + 1];
      if (Math.hypot(dx, dy) < 1e-6) continue;
      segs += 1;
      const a = Math.atan2(dy, dx) / (Math.PI / 4);
      if (Math.abs(a - Math.round(a)) > 0.01) off += 1;
    }
  }
  check(`station ${name}: traces only at 0 / 45 / 90° (${segs} segments, ${off} off)`, off === 0);
}
{
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const d = stAt(null, null, true), l = stAt(null, null, false);
  check(`station light variant (lab mode): the ground's lightness inverted (dark land ${lum(d.palette.land).toFixed(0)}, light land ${lum(l.palette.land).toFixed(0)}), the same towers`, lum(d.palette.land) < 90 && lum(l.palette.land) > 160 && d.towers.length === l.towers.length);
}

/* -- 4. The triangle budget with hubs (desktop 300 000 at 600 towers; phone too) -------------------------------------------------- */
{
  const rows = [];
  for (const [name, w] of [['s600', plain.s600], ['station', stW]]) for (const [lv, inp] of Object.entries(name === 'station' ? stLv : levelsOf(w))) for (const tier of ['desktop', 'phone']) {
    const c = compose(inp, tier);
    rows.push(`${name}/${lv}/${tier} ${c.triangles}`);
    check(`budget ${name}/${lv}/${tier}: ${c.triangles} triangles in ${c.calls} meshes (≤ 300 000), hubs ${kitTotal(c, 'hubs')} instances`, c.triangles <= 300000);
  }
  console.log(`info triangles: ${rows.join(' · ')}`);
  if (process.env.BUDGET_DETAIL === '1') { const c = compose(levelsOf(plain.s600).leaf); const by = {}; for (const x of c.meshes) by[x.kit] = (by[x.kit] ?? 0) + x.total; console.log(Object.entries(by).sort((p, q) => q[1] - p[1]).slice(0, 12)); }
}

/* -- 5. The shield of an attack ------------------------------------------------------------------------------------------------ */
{
  const A = X.Anim;
  const sh = { key: 'k', tower: 't', segments: 3, events: ['right', 'wrong', 'hint', 'right', 'right'], won: true };
  const tAfter = (i) => A.SHIELD_LEAD + i * A.SHIELD_STEP + 10;
  const up = (s) => s.seg.filter((x) => x.up).length;
  const s0 = A.shieldState(sh, 0), s1 = A.shieldState(sh, tAfter(0)), s2 = A.shieldState(sh, tAfter(1)), s3 = A.shieldState(sh, tAfter(2)), sEnd = A.shieldState(sh, Infinity);
  same('shield: 3 segments stand; a right answer breaks one (a shard burst); a wrong one flickers red, a hint amber (none breaks); the last right makes the ring solid',
    [up(s0), up(s1), s1.bursts.length > 0, up(s2), s2.seg.some((x) => x.flick === 'wrong'), up(s3), s3.seg.some((x) => x.flick === 'hint'), up(sEnd), sEnd.solid],
    [3, 2, true, 2, true, 2, true, 0, true]);
  const lost = A.shieldState({ ...sh, events: ['right', 'wrong'], won: false }, Infinity);
  check('shield: an attack not won keeps the last segment (no solid ring)', up(lost) >= 1 && !lost.solid);
  const inp = { ...stLv.leaf, shields: [{ ...sh, tower: stLv.leaf.towers[0].id }] };
  const c = compose(inp, 'desktop', { motion: 'full', at: 1000 + tAfter(0) });
  check(`shield: drawn on the station map during an attack (${kitTotal(c, 'station')} marker instances)`, kitTotal(c, 'station') > 0);
}

/* -- 6. A story crossing regions routes hub to hub ------------------------------------------------------------------------------ */
{
  const isl = hubW.island;
  const routes = X.routesOf(isl, hubW.layers, null);
  const hubAt = (x, y) => [...isl.hubs.values()].find((h) => Math.hypot(h.x - x, h.y - y) < 0.5)?.key ?? null;
  const towerAt = (x, y) => [...isl.pos].find(([, p]) => Math.hypot(p[0] - x, p[1] - y) < 0.5)?.[0] ?? null;
  let crossings = 0, viaHub = 0;
  const bad = [];
  for (const rt of routes.filter((r) => r.kind === 'story')) {
    let lastLeaf = null, hubsSince = new Set();
    for (let k = 0; k < rt.points.length / 2; k += 1) {
      const x = rt.points[2 * k], y = rt.points[2 * k + 1];
      const hk = hubAt(x, y);
      if (hk !== null) { hubsSince.add(hk); continue; }
      const id = towerAt(x, y);
      if (id === null) continue;
      const leaf = isl.map.leafOf.get(id);
      if (lastLeaf !== null && leaf !== lastLeaf) {
        crossings += 1;
        if (hubsSince.has(lastLeaf) && hubsSince.has(leaf)) viaHub += 1; else bad.push(`${rt.id}:${lastLeaf}→${leaf}`);
      }
      lastLeaf = leaf; hubsSince = new Set();
    }
  }
  check(`routes: a story crossing regions runs hub to hub (${viaHub} of ${crossings} crossings through the leaving and the entering region's hub)`, crossings > 0 && viaHub === crossings, bad.slice(0, 6).join(' '));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
