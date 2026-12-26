/**
 * 2026-12-23 — A LABORATORY STANDS LIKE A TOWER (owner: "the ruins of the laboratories should be a similar size like the towers, and
 * they have the same dependencies as the towers, so their place should be calculated by their dependencies, and the height the same
 * thing"; workbench order C.8, ledger L2, L8, L9). Synthetic worlds only (the chemistry fixture with hubs, the generated world):
 *   1. place      no laboratory on a hub's ring or in a hub's clearing (its plot kept out as a tower's disc is); each in the region
 *                 of its needs (the top region holding most of them, ties: the key — where the view moves the focus —; there the
 *                 deepest region holding most), NEAR_D from every tower it needs, FAR_D from every other tower and laboratory, inside its region;
 *                 as near its needs as towers stand to their prerequisites; the towers' own placement as good as without laboratories
 *   2. height     its field after the towers' (`firstLab`): chain = 1 + the longest of its needs', below = all of theirs — exactly the
 *                 field a tower with the same prerequisites gets (a probe tower in the same world), the same staircase level; its
 *                 plot flat; the towers' scale (`belowMax`) unchanged
 *   3. size       one size for every laboratory: the house's walls within ±15 % of a tower's width, its ridge within ±15 % of an
 *                 ordinary tower's height (the median of a new learner's towers at work height); the flat map's mark a tower's size
 *   4. roads      a road from every tower it needs (`lab:<lab>:<tower>`), from that tower to the laboratory, overgrown while the tower
 *                 is not conquered; the same at every level (2026-12-26); the island's hash changes with a laboratory's needs
 *
 *   node scripts/app-wm-lab-place-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-lab-place-'));
const WM = resolve('src/app/cogita/worldmap');
const THREE = createRequire(resolve('package.json')).resolve('three').replace(/\\/g, '/').replace(/three\.cjs$/, 'three.module.js');
await writeFile(join(workspace, 'three-shim.mjs'), `export * from ${JSON.stringify(THREE)};
export class WebGLRenderer { constructor() { this.info = { render: { calls: 0, triangles: 0 }, programs: [] }; this.debug = {}; this.capabilities = { getMaxAnisotropy: () => 8 }; }
  setPixelRatio() {} setSize() {} dispose() {} forceContextLoss() {} compileAsync() { return Promise.resolve(); }
  getContext() { return { drawingBufferWidth: 1, drawingBufferHeight: 1, readPixels() {}, isContextLost: () => false, getParameter: () => 4, SAMPLES: 0, RGBA: 0, UNSIGNED_BYTE: 0 }; }
  render() {} }`);
const entry = `
export { map3DInputOf } from './map3d/m3FromRegions';
export { LAB, modelOf, groundAt } from './map3d/m3Model';
export { APEX } from './map3d/gl/models/tower';
export { HOUSE, PLOT, ruinPieces } from './map3d/gl/models/ruin';
export { STEP_K, BELOW_K, standUnits } from './map3d/m3Relief';
export { NEAR_D, FAR_D, PLACE_R } from './regions/rgPlace';
export { islandHash, LAB_NODE } from './regions/rgIsland';
export { drawLabMarks } from './labMark';
import { generatedWorld, fakeLearner, chemiaHubs } from './wmFixtures';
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
export { homeRegionOf } from './regions/rgView';
import { layersOf, routesInput } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';
import { RG_COLOURS } from './regions/MapView';

export function worldOf(input, rawHints, things, held = []) {
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const state = stateOf(world, lines, fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const heldSet = new Set(held);
  const hints = readMapHints(rawHints);
  const layerInput = { hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], lessons: [], ...things };
  const uni = routesInput(layerInput);
  const conquered = (id) => heldSet.has(id) || state.places.get(id)?.conquered === true;
  const layers = layersOf({ ...uni.input, conquered });
  const anchors = islandAnchors(layersOf(uni.input));
  const rgIn = rgInputOf(world, () => undefined, hints);
  const island = islandFresh(world, lines, rgIn, anchors);
  const map = island.map;
  const topIndex = topIndexOf(map);
  const hue = (key) => RG_COLOURS[(topIndex.get(key) ?? 0) % RG_COLOURS.length];
  const looks = new Map([...map.towers.keys()].map((id) => [id, towerLook(state.places.get(id), dueOf(state, id).length)]));
  const look = (id) => looks.get(id) ?? 'new';
  const extent = islandExtent(island);
  const base = sceneOf(world, lines, state, island.geometry, { placeColour: hue, lineColour: new Map(), fallback: oklch(0.5, 0.05, 250) });
  const order = new Map(world.order.map((id, i) => [id, i]));
  const view = (at, tower = null) => {
    const scene = viewScene(base, island, extent, lines, tower);
    const layer = regionLayerOf({
      island, lines, at, tower, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item: null, conquered, topIndex, hue, order,
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: (id) => readyNow(state, id), towerLabel: (id) => id,
      needsOf: (id) => world.places.get(id)?.needs ?? [], buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new', wayOnGround: true
    });
    return { scene, layer };
  };
  return { world, lines, island, map, view, layers, anchors, rgIn, conquered };
}
export const hubbed = (o = {}) => { const c = chemiaHubs({ look: o.look ?? null }); const w = { ...c.world, entries: [...c.world.entries, ...(o.extra ?? [])], cards: [...(c.world.cards ?? []), ...(o.extraCards ?? [])] };
  const hints = o.hints === undefined ? c.mapHints : o.hints(c.mapHints);
  return { ...worldOf(w, hints, { labs: o.labs === undefined ? c.labs : o.labs(c.labs), episodes: c.episodes }, o.held ?? []), fixture: c }; };
export function generated(NP) {
  const raw = generatedWorld({ places: NP, stories: 6, seed: 5 });
  const last = NP - 1;
  return worldOf(raw, {}, { labs: [0, 25, 47].map((i, n) => ({ id: 'ws' + n, name: 'Lab ' + (n + 1), towers: ['p' + Math.min(last, i), 'p' + Math.min(last, i + 1), 'p' + Math.min(last, i + 7)], review: ['p' + Math.min(last, i), 'p' + Math.min(last, i + 1)], methods: [] })) });
}
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'lab-place-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'x.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) },
  plugins: [{ name: 'three-shim', setup(b) { b.onResolve({ filter: /^three$/ }, (a) => (a.importer.endsWith('three-shim.mjs') ? undefined : { path: join(workspace, 'three-shim.mjs') })); } }]
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'x.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.log(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const med = (a) => { const s = [...a].sort((p, q) => p - q); return s.length === 0 ? NaN : s[Math.floor(s.length / 2)]; };
const q90 = (a) => { const s = [...a].sort((p, q) => p - q); return s.length === 0 ? NaN : s[Math.floor(s.length * 0.9)]; };

const H = X.hubbed();
const G = X.generated(86);
const worlds = [['chemistry with hubs', H], ['generated (86)', G]];

/* -- 1. Place ------------------------------------------------------------------------------------------------------------------- */
for (const [name, w] of worlds) {
  const isl = w.island;
  const labs = w.layers.labs;
  const spots = labs.map((l) => isl.anchors.get(l.id));
  check(`${name}: every laboratory (${labs.length}) stands on the island at its own place, none at a hub`, labs.length > 0 && spots.every((s) => s !== undefined && s.hub === undefined && s.form === 'building' && s.leaf !== null));
  const slots = [...isl.hubs.values()].flatMap((h) => h.slots.filter((x) => x.kind === 'lab').map((x) => `${h.key}:${x.id}`));
  const inClear = spots.flatMap((s, i) => [...isl.hubs.values()].filter((h) => dist([s.x, s.y], [h.x, h.y]) < h.clear + X.PLACE_R - 0.5).map((h) => `${labs[i].id}@${h.key}`));
  check(`${name}: no laboratory on a hub's ring or in a hub's clearing (its plot, a tower's radius wider than a tower's disc, kept out as far)`, slots.length === 0 && inClear.length === 0, `slots ${slots.join(', ')} · clearings ${inClear.join(', ')}`);
  /* Its region: the one holding most of its needs (ties: the most advanced need's — the highest field). */
  const F = isl.fields;
  const fieldOf = new Map(F.towers.map((id, i) => [id, i]));
  const wrongLeaf = [], wrongFocus = [];
  for (const l of labs) {
    const need = l.needs.filter((t) => isl.pos.has(t));
    if (need.length === 0) continue;
    const perTop = new Map();
    for (const t of need) { const r = isl.map.regionOf.get(t); perTop.set(r, (perTop.get(r) ?? 0) + 1); }
    const home = [...perTop].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))[0][0];
    const count = new Map();
    for (const t of need) { if (isl.map.regionOf.get(t) !== home) continue; const lf = isl.map.towers.get(t).leaf; count.set(lf, (count.get(lf) ?? 0) + 1); }
    const most = Math.max(...count.values());
    const cands = [...count].filter(([, c]) => c === most).map(([k]) => k);
    const leaf = isl.anchors.get(l.id).leaf;
    if (!cands.includes(leaf)) wrongLeaf.push(`${l.id}:${leaf}`);
    /* Opening it moves the focus to the top region it stands in (the view's `homeRegionOf`). */
    const focus = X.homeRegionOf(isl.map, w.layers, { kind: 'lab', id: l.id });
    let top = leaf; while (isl.map.nodes.get(top)?.parent != null) top = isl.map.nodes.get(top).parent;
    if (focus !== top) wrongFocus.push(`${l.id}: focus ${focus}, stands in ${top}`);
  }
  check(`${name}: each laboratory stands in the region of the towers it needs (the top region holding most, there the deepest region holding most)`, wrongLeaf.length === 0, wrongLeaf.join(', '));
  check(`${name}: opening a laboratory moves the focus to the top region it stands in`, wrongFocus.length === 0, wrongFocus.join(', '));
  /* The distances: NEAR_D from a needed tower, FAR_D from every other tower and laboratory — as between towers. */
  const close = [];
  for (const l of labs) {
    const s = isl.anchors.get(l.id), p = [s.x, s.y];
    for (const [t, q] of isl.pos) { const want = l.needs.includes(t) ? X.NEAR_D : X.FAR_D; if (dist(p, q) < want - 0.6) close.push(`${l.id}~${t} ${dist(p, q).toFixed(0)}<${want.toFixed(0)}`); }
    for (const o of labs) if (o.id > l.id) { const so = isl.anchors.get(o.id); if (dist(p, [so.x, so.y]) < X.FAR_D - 0.6) close.push(`${l.id}~${o.id}`); }
  }
  check(`${name}: NEAR_D (${X.NEAR_D.toFixed(0)}) from every tower it needs, FAR_D (${X.FAR_D}) from every other tower and laboratory`, close.length === 0, close.slice(0, 6).join(' · '));
  check(`${name}: what the laboratories' placement could not satisfy is nothing (pairs too close, outside, in a clearing)`, isl.placement.labs.closePairs === 0 && isl.placement.labs.outside === 0 && isl.placement.labs.inClearings === 0, JSON.stringify(isl.placement.labs));
  /* Near its needs: as near as towers stand to their own prerequisites (the 90th percentile of the towers' nearest one in their region). */
  const towerNear = [];
  for (const t of isl.map.towers.values()) {
    const ds = isl.map.edges.filter((e) => e[1] === t.id && isl.map.towers.get(e[0])?.leaf === t.leaf).map((e) => dist(isl.pos.get(e[0]), isl.pos.get(t.id)));
    if (ds.length > 0) towerNear.push(Math.min(...ds));
  }
  const labNear = labs.map((l) => { const s = isl.anchors.get(l.id); const ds = l.needs.filter((t) => isl.pos.has(t) && isl.map.towers.get(t).leaf === s.leaf).map((t) => dist([s.x, s.y], isl.pos.get(t))); return ds.length === 0 ? null : Math.min(...ds); }).filter((d) => d !== null);
  check(`${name}: near its needs as a tower is near its prerequisites (nearest need: median ${med(labNear).toFixed(0)}, max ${Math.max(...labNear).toFixed(0)}; towers: median ${med(towerNear).toFixed(0)}, 90 % ${q90(towerNear).toFixed(0)})`,
    labNear.length > 0 && Math.max(...labNear) <= Math.max(q90(towerNear), 2.4 * X.NEAR_D) && med(labNear) <= Math.max(med(towerNear) * 1.15, 1.6 * X.NEAR_D));
}
{
  /* The towers' own placement is as good without as with laboratories (their sites are chosen before any laboratory's). */
  const bare = X.hubbed({ labs: () => [] });
  const a = H.island.placement, b = bare.island.placement;
  check('the towers: as many fallbacks, no pair too close, none outside or in a clearing — with laboratories as without', a.fallback === b.fallback && a.closePairs === 0 && a.outside === 0 && a.inClearings === 0 && b.closePairs === 0, `${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  const moved = [...bare.island.pos].map(([id, p]) => dist(p, H.island.pos.get(id)));
  check(`the towers make room only near the laboratories: most stay where they were (median ${med(moved).toFixed(1)}, ${moved.filter((d) => d < 1).length}/${moved.length} unmoved)`, med(moved) < 40);
  check('the island without laboratories has no laboratory field, no laboratory road (as before)', bare.island.fields.firstLab === undefined && !bare.island.roads.some((r) => r.key.startsWith('lab:')));
}

/* -- 2. Height ------------------------------------------------------------------------------------------------------------------ */
{
  const isl = H.island, F = isl.fields;
  const fieldOf = new Map(F.towers.map((id, i) => [id, i]));
  const n0 = F.firstLab;
  check(`the laboratories' fields come after every tower's (firstLab ${n0}, ${F.towers.length - n0} laboratories)`, n0 === isl.map.towers.size && F.towers.length - n0 === H.layers.labs.filter((l) => isl.anchors.get(l.id)?.leaf != null).length);
  /* chain = 1 + the longest chain of its needs, below = all of their prerequisites and themselves. */
  const bad = [];
  for (const l of H.layers.labs) {
    const f = fieldOf.get(l.id); if (f === undefined) continue;
    const need = l.needs.filter((t) => fieldOf.has(t)).map((t) => fieldOf.get(t));
    const all = new Set();
    const walk = (i) => { for (const j of F.needs[i]) if (!all.has(j)) { all.add(j); walk(j); } };
    for (const j of need) { all.add(j); walk(j); }
    const chain = need.length === 0 ? 0 : 1 + Math.max(...need.map((j) => F.chain[j]));
    if (F.chain[f] !== chain || F.below[f] !== all.size) bad.push(`${l.id}: ${F.chain[f]}/${F.below[f]} ≠ ${chain}/${all.size}`);
  }
  check('each laboratory\'s field: chain 1 + the longest of its needs\', below all of theirs (the staircase\'s inputs)', bad.length === 0, bad.join(' · '));
  /* A probe TOWER with the same prerequisites in the same world gets exactly the same field height. */
  const lab = H.layers.labs.find((l) => l.id === 'lab-woda');
  const leafName = 'Woda i roztwory';
  const P = X.hubbed({
    extra: [{ id: 'probe', kinds: ['topic'], label: 'Probe', refs: lab.needs.map((t) => ({ field: 'wymaga', to: t, prerequisite: 'up', structure: 'up' })) }, { id: 's/probe', kinds: ['slide'], label: 'Probe', refs: [{ field: 'o_czym', to: 'probe' }] }],
    extraCards: [{ key: 'q/probe/0', question: 'q/probe/0', about: ['probe'] }],
    hints: (h) => ({ ...h, regions: h.regions.map((g) => ({ ...g, regions: g.regions.map((r) => (r.name === leafName ? { ...r, towers: [...r.towers, 'probe'] } : r)) })) })
  });
  const PF = P.island.fields, pf = PF.towers.indexOf('probe'), lf = fieldOf.get('lab-woda');
  const level = (FF, i) => X.STEP_K * (X.standUnits(FF.chain[i], FF.below[i]) + X.BELOW_K * FF.below[i] / (FF.belowMax ?? Math.max(1, ...FF.below)));
  check(`a probe tower with the same needs as lab-woda gets the same field: chain ${PF.chain[pf]}/${F.chain[lf]}, below ${PF.below[pf]}/${F.below[lf]}, level ${level(PF, pf).toFixed(4)}/${level(F, lf).toFixed(4)}`,
    pf >= 0 && lf !== undefined && PF.chain[pf] === F.chain[lf] && PF.below[pf] === F.below[lf] && Math.abs(level(PF, pf) - level(F, lf)) < 1e-9);
  /* The towers' scale is the towers' own: the staircase of every tower is what it is without laboratories. */
  const bare = X.hubbed({ labs: () => [] });
  const BF = bare.island.fields;
  const sameScale = F.belowMax === Math.max(1, ...BF.below) && isl.map.towers.size === BF.towers.length && BF.towers.every((id, i) => F.chain[fieldOf.get(id)] === BF.chain[i] && F.below[fieldOf.get(id)] === BF.below[i]);
  check('every tower\'s field stands as high as without laboratories (chain, below and the scale belowMax the same)', sameScale);
  /* The ground (the 3D terrain with its pads): flat over the whole plot, as a tower's over its own disc. */
  const at = (w, focus) => { const v = w.view(focus); return X.map3DInputOf({ island: w.island, layer: v.layer, scene: v.scene, palette: X.mapPalette('light', 12), heightScale: 1, pillarWidth: 1, focus, chosen: null, goal: null }); };
  const flatBad = [], towerSpread = [];
  const spread = (M, amp, x, y, r) => { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 24; k += 1) for (const f of [0, 0.5, 0.9]) { const a2 = (k / 24) * Math.PI * 2; const v = X.groundAt(M, x + Math.cos(a2) * r * f, y + Math.sin(a2) * r * f, amp); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  for (const leaf of [...new Set(H.layers.labs.map((l) => isl.anchors.get(l.id)?.leaf).filter((x) => x != null))]) {
    const inp = at(H, leaf);
    const M = X.modelOf(inp, 'desktop', null);
    for (const l of inp.labs) { if (isl.anchors.get(l.id)?.leaf !== leaf) continue; const d = spread(M, inp.reliefAmp, l.x, l.y, X.LAB.flat); if (d > 1.5) flatBad.push(`${l.id}: ${d.toFixed(2)}`); }
    for (const t of inp.towers.slice(0, 6)) towerSpread.push(spread(M, inp.reliefAmp, t.x, t.y, t.r));
  }
  check(`every laboratory's plot lies flat on its terrace (the ground within its pad varies < 1.5; a tower's disc: up to ${Math.max(...towerSpread).toFixed(2)})`, flatBad.length === 0, flatBad.join(' · '));
}

/* -- 3. Size -------------------------------------------------------------------------------------------------------------------- */
{
  const towersH = [];
  for (const lf of [...H.map.nodes.values()].filter((x) => x.children.length === 0)) {
    const v = H.view(lf.key);
    const inp = X.map3DInputOf({ island: H.island, layer: v.layer, scene: v.scene, palette: X.mapPalette('light', 12), heightScale: 1, pillarWidth: 1, focus: lf.key, chosen: null, goal: null });
    for (const t of inp.towers) if (lf.towers.includes(t.id)) towersH.push(t.height + X.APEX * t.r);
  }
  const ordinary = med(towersH), width = 2 * X.PLACE_R;
  const sorted = [...towersH].sort((p, q) => p - q), p25 = sorted[Math.floor(sorted.length * 0.25)], p75 = sorted[Math.floor(sorted.length * 0.75)];
  const walls = 2 * X.HOUSE.A * X.LAB.half, ridge = (X.HOUSE.P + X.HOUSE.H + X.HOUSE.R) * X.LAB.half;
  check(`the house's walls (${walls.toFixed(1)}) within ±15 % of a tower's width (${width})`, Math.abs(walls / width - 1) <= 0.15);
  const top = Math.max(...X.ruinPieces(10).map((p) => p.y + (p.shape === 'puff' ? p.sy * 0.5 : p.sy))) * X.LAB.half;
  check(`the finished house's overall height (${top.toFixed(1)}, the flag's top) within ±15 % of an ordinary tower's (the median of a new learner's towers at work height, crown included: ${ordinary.toFixed(1)})`, Math.abs(top / ordinary - 1) <= 0.15);
  check(`its ridge (${ridge.toFixed(1)}) among the middle half of the towers' heights (${p25.toFixed(1)} … ${p75.toFixed(1)})`, ridge >= p25 && ridge <= p75);
  check(`its highest point at 10 (${top.toFixed(1)}) stays within LAB.top (${(X.LAB.top * X.LAB.half).toFixed(1)}); the plot (${(2 * X.PLOT.X * X.LAB.half).toFixed(0)} × ${(2 * X.PLOT.Z * X.LAB.half).toFixed(0)}) inside the flat pad (r ${X.LAB.flat})`,
    top <= X.LAB.top * X.LAB.half + 0.5 && Math.hypot(X.PLOT.X, X.PLOT.Z + X.PLOT.S) * X.LAB.half <= X.LAB.flat);
  /* One size for every laboratory: the 3D input has no size of its own per laboratory, at every level. */
  const levels = [null, H.island.anchors.get('lab-woda').leaf];
  const sizes = levels.map((f) => { const v = H.view(f); return X.map3DInputOf({ island: H.island, layer: v.layer, scene: v.scene, palette: X.mapPalette('light', 12), heightScale: 1, pillarWidth: 1, focus: f, chosen: null, goal: null }).labs; });
  check(`laboratories drawn at every level, all of one size (island: ${sizes[0].length}, a region: ${sizes[1].length})`, sizes.every((l) => l.length === H.layers.labs.length) && sizes.flat().every((l) => !('big' in l) && !('hub' in l)));
  /* The flat map: the mark on the ground has a tower's radius on the screen. */
  const boxes = [];
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  for (const s of [0.4, 0.8]) {
    const v = { ca: 1, sa: 0, fore: 0.8, lift: 0.6, s, ox: 400, oy: 300, cx: 0, cy: 0 };
    const out = X.drawLabMarks(ctx, v, [{ id: 'a', kind: 'lab', x: 0, y: 0, low3d: false, dim: false, pick: true, name: 'a' }], new Map(), X.mapPalette('light', 12), 800, 600);
    if (out[0] !== undefined) boxes.push([s, (out[0].box[2] - out[0].box[0] - 6) / 2]);
  }
  check(`the flat map's mark has a tower's radius on the screen (${boxes.map(([s, r]) => `${(X.PLACE_R * s).toFixed(1)} → ${r.toFixed(1)}`).join(', ')})`, boxes.length === 2 && boxes.every(([s, r]) => Math.abs(r / (X.PLACE_R * s) - 1) <= 0.15));
}

/* -- 4. Roads ------------------------------------------------------------------------------------------------------------------- */
{
  const isl = H.island;
  const missing = [], wrongEnds = [];
  for (const l of H.layers.labs) {
    const s = isl.anchors.get(l.id);
    if (s === undefined || s.leaf === null) continue;
    for (const t of l.needs.filter((x) => isl.pos.has(x))) {
      const r = isl.roads.find((x) => x.key === `lab:${l.id}:${t}`);
      if (r === undefined) { missing.push(`${l.id}:${t}`); continue; }
      const p = isl.pos.get(t), a = [r.points[0], r.points[1]], b = [r.points.at(-2), r.points.at(-1)];
      if (r.from !== t || r.to !== l.id || dist(a, p) > 2 * X.PLACE_R + 8 || dist(b, [s.x, s.y]) > 2 * X.PLACE_R + 8) wrongEnds.push(`${l.id}:${t}`);
    }
  }
  check(`a road from every tower a laboratory needs to it (${isl.roads.filter((r) => r.key.startsWith('lab:')).length} roads)`, missing.length === 0, missing.join(', '));
  check('each road starts at the needed tower and ends at the laboratory (routed by the track router between them)', wrongEnds.length === 0, wrongEnds.join(', '));
  check('the roads are routed: none crosses a tower that is not one of its ends (a radius off every other tower)', isl.roads.filter((r) => r.key.startsWith('lab:')).every((r) => {
    for (const [t, p] of isl.pos) { if (t === r.from) continue; for (let i = 0; i + 1 < r.points.length; i += 2) if (dist([r.points[i], r.points[i + 1]], p) < X.PLACE_R * 0.5) return false; }
    return true;
  }));
  const leaf = isl.anchors.get('lab-woda').leaf;
  const L2 = H.view(leaf).layer, L0 = H.view(null).layer;
  const woda = L2.roads.filter((r) => r.key.startsWith('lab:lab-woda:'));
  check('in its region the roads are shown, overgrown while the needed tower is not conquered (a new learner: all of them)', woda.length > 0 && woda.every((r) => r.overgrown === true));
  /* 2026-12-26 (the owner: "all the paths are staying for all time"; was: none at the island level). */
  check('the same roads at the island level (as Start\'s roads)', L0.roads.length === L2.roads.length && L0.roads.every((r, i) => r.key === L2.roads[i].key && r.overgrown === L2.roads[i].overgrown && r.walked === L2.roads[i].walked));
  const C = X.hubbed({ held: [H.layers.labs.find((l) => l.id === 'lab-woda').needs[0]] });
  const cw = C.view(C.island.anchors.get('lab-woda').leaf).layer.roads.filter((r) => r.key.startsWith('lab:lab-woda:'));
  const need = C.layers.labs.find((l) => l.id === 'lab-woda').needs;
  check('a road from a conquered tower is clear, from one still to conquer overgrown', cw.length === need.length && need.length > 1 && cw.every((r) => (r.overgrown === true) === !C.conquered(r.from ?? r.key.split(':')[2])) && cw.some((r) => r.overgrown !== true) && cw.some((r) => r.overgrown === true));
  /* The island's hash knows a laboratory's needs: other needs, another island. */
  const h1 = X.islandHash(H.rgIn, H.lines, H.anchors);
  const h2 = X.islandHash(H.rgIn, H.lines, H.anchors.map((a) => (a.id === 'lab-woda' ? { ...a, core: [...(a.core ?? []), H.anchors.find((b) => b.id === 'lab-amfo').core[0]] } : a)));
  check('the island\'s hash changes with a laboratory\'s needs (its place, field and roads are cached by it)', h1 !== h2);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
