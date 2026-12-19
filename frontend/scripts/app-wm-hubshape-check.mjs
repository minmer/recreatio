/**
 * 2026-12-19 — THE SHAPE OF A HUB BY ITS RANK (`src/app/cogita/worldmap/regions/hubShape.ts`), without a browser, SYNTHETIC worlds only:
 *   1. hubShape is deterministic, generates ranks 0–9 and the world without errors, finite numbers, outlines closed and sized;
 *   2. neighbouring ranks differ in the outline (sides) or in the number of tiers (rings); the world's shape differs from every rank;
 *   3. tiers step inward, the progress ring fits inside the innermost tier, plaza never larger than today's (sizeK ≤ 1);
 *   4. two synthetic worlds with nested map hints — depth 2 and depth 5: every island hub's rank = its region's subtree height (world:
 *      'world'), every HubMark of every level and every M3Hub carries that rank, and the 3D hub model draws each hub's tiers in the
 *      instanced mesh of its rank's outline (one instance per tier);
 *   5. the legend lists the ranks of the world's depth and the world.
 *
 *   node scripts/app-wm-hubshape-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-hubshape-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as HS from './regions/hubShape';
export { hubDepth, hubLegendRanks } from './regions/HubLegend';
export { createHubs } from './map3d/gl/models/hub';
export { map3DInputOf } from './map3d/m3FromRegions';
export { mapPalette } from './wmDaylight';
import { generatedWorld, fakeLearner } from './wmFixtures';
import { readWorld } from './wmGraph';
import { linesOf } from './wmLines';
import { stateOf } from './wmState';
import { sceneOf } from './wmScene';
import { oklch } from './wmColors';
import { rgInputOf } from './regions/rgBuild';
import { islandFresh } from './regions/rgIsland';
import { islandAnchors, islandExtent, regionLayerOf, topIndexOf, viewScene } from './regions/rgView';
import { layersOf } from './regions/rgLayers';
import { readMapHints } from './regions/rgHints';
import { regionProgress, towerLook } from './regions/rgLenses';

/** A generated world of n towers, its regions nested from the map hints; the island and a view per focus. */
export function worldOf(n, rawHints) {
  const input = generatedWorld({ places: n, stories: 4, seed: 13 });
  const world = readWorld(input);
  const lines = linesOf(world, input.flows);
  const state = stateOf(world, lines, fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const hints = readMapHints(rawHints);
  const layerInput = { hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], paths: [], lessons: [] };
  const layers = layersOf(layerInput);
  const island = islandFresh(world, lines, rgInputOf(world, () => undefined, hints), islandAnchors(layers));
  const map = island.map;
  const topIndex = topIndexOf(map);
  const look = (id) => towerLook(state.places.get(id), 0);
  const conquered = (id) => state.places.get(id)?.conquered === true;
  const base = sceneOf(world, lines, state, island.geometry, { placeColour: () => [90, 120, 150], lineColour: new Map(), fallback: oklch(0.5, 0.05, 250) });
  const extent = islandExtent(island);
  const view = (at) => {
    const scene = viewScene(base, island, extent, lines, null);
    const layer = regionLayerOf({
      island, lines, at, tower: null, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item: null, conquered, topIndex, hue: () => [90, 120, 150], order: new Map(),
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: () => false, towerLabel: (id) => id,
      needsOf: (id) => world.places.get(id)?.needs ?? [], buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new'
    });
    return { scene, layer };
  };
  return { world, island, map, view };
}
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'hubshape-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'hs.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const X = await import(pathToFileURL(join(workspace, 'hs.js')).href);
const { HS } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}${detail === '' ? '' : `\n  ${detail}`}`); }
};

/* -- 1. Deterministic, ranks 0–9 and the world --------------------------------------------------------------------------------- */
const RANKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'world'];
let errors = [];
const shapes = new Map();
for (const r of RANKS) {
  try {
    const s = HS.hubShape(r);
    const o = HS.hubOutline(s), t = HS.hubTiers(s), inner = HS.hubInner(s);
    const nums = [s.sides, s.rings, s.sizeK, s.plinthK, s.rotation, ...o, ...t, inner.progress, inner.core];
    if (!nums.every(Number.isFinite)) errors.push(`${r}: not finite`);
    if (o.length < 6 || o.length % 2 !== 0) errors.push(`${r}: outline ${o.length}`);
    if (t.length !== s.rings) errors.push(`${r}: ${t.length} tiers for ${s.rings} rings`);
    shapes.set(r, s);
  } catch (e) { errors.push(`${r}: ${e}`); }
}
check('ranks 0–9 and the world generate without errors (finite numbers, outlines, one tier per ring)', errors.length === 0, errors.join('; '));
check('deterministic: the same rank gives the same shape, outline and tiers', RANKS.every((r) => JSON.stringify([HS.hubShape(r), HS.hubOutline(HS.hubShape(r)), HS.hubTiers(HS.hubShape(r))]) === JSON.stringify([shapes.get(r), HS.hubOutline(shapes.get(r)), HS.hubTiers(shapes.get(r))])));
{
  const got = [0, 1, 2, 3, 4, 5, 6, 9].map((r) => shapes.get(r).sides);
  check('sides by rank: 3 4 5 6 7 8, circle from 6 on', JSON.stringify(got) === JSON.stringify([3, 4, 5, 6, 7, 8, 0, 0]), JSON.stringify(got));
}

/* -- 2. Neighbours differ ------------------------------------------------------------------------------------------------------ */
{
  const same = [];
  for (let r = 0; r < 9; r += 1) { const a = shapes.get(r), b = shapes.get(r + 1); if (a.sides === b.sides && a.rings === b.rings) same.push(`${r}/${r + 1}`); }
  check('neighbouring ranks differ in sides or rings (0–9)', same.length === 0, same.join(', '));
  const w = shapes.get('world');
  check('the world hub is its own shape (a star, unlike every rank)', w.star && RANKS.filter((r) => r !== 'world').every((r) => !shapes.get(r).star && shapes.get(r).key !== w.key));
  check('the plinth rises with the rank and the world is the highest', [0, 1, 2, 3, 4, 5].every((r) => shapes.get(r).plinthK < shapes.get(r + 1).plinthK) && RANKS.every((r) => r === 'world' || shapes.get(r).plinthK < w.plinthK));
  check('the drawn plaza grows with the rank but never past today\'s plaza (sizeK ≤ 1, clearings untouched)', RANKS.every((r) => shapes.get(r).sizeK <= 1 && shapes.get(r).sizeK > 0.9) && [0, 1].every((r) => shapes.get(r).sizeK < shapes.get(r + 1).sizeK));
}

/* -- 3. Tiers and the inner circle --------------------------------------------------------------------------------------------- */
{
  const bad = RANKS.filter((r) => {
    const s = shapes.get(r), t = HS.hubTiers(s), inner = HS.hubInner(s);
    const down = t.every((k, i) => i === 0 ? k === 1 : k < t[i - 1] - 0.03);
    return !down || inner.progress > t[t.length - 1] * HS.hubInradius(s) + 1e-9 || inner.progress < 0.3 || inner.core >= inner.progress;
  });
  check('tiers step inward (≥ 3 % apart), the progress ring fits in the innermost tier and stays ≥ 30 % of the plaza', bad.length === 0, bad.join(', '));
  check('a circle\'s outline has the corners asked for (3D: fewer on the phone)', HS.hubOutline(shapes.get(7), 20).length === 40 && HS.hubOutline(shapes.get(7)).length === 2 * HS.HUB_ROUND);
  check('ranks above 9 look like 9; negative and fractional ranks are floored into range', JSON.stringify(HS.hubShape(14)) === JSON.stringify({ ...shapes.get(9), rank: 9 }) && HS.hubShape(-2).sides === 3 && HS.hubShape(2.7).sides === 5);
  check('ranks from a tree: leaves 0, each parent one more than its highest part', JSON.stringify([...HS.hubRanks(['a', 'b', 'c', 'd', 'e'], (k) => ({ a: ['b', 'c'], b: ['d'], d: ['e'] })[k] ?? [])].sort()) === JSON.stringify([['a', 3], ['b', 2], ['c', 0], ['d', 1], ['e', 0]]));
}

/* -- 4. Two synthetic worlds: depth 2 and depth 5 ---------------------------------------------------------------------------------- */
/** Nested hints: `fan` parts per level, `depth` levels, the towers dealt to the leaves in order. */
const nested = (ids, depth, fan) => {
  const leaves = fan ** depth;
  const per = Math.floor(ids.length / leaves);
  let leaf = 0;
  const make = (level, name) => {
    if (level === depth) { const k = leaf++; return { name, towers: ids.slice(k * per, k === leaves - 1 ? ids.length : (k + 1) * per) }; }
    return { name, regions: Array.from({ length: fan }, (_, i) => make(level + 1, `${name}.${i + 1}`)) };
  };
  return { regions: Array.from({ length: fan }, (_, i) => make(1, `R${i + 1}`)) };
};
const height = (map, key) => { const n = map.nodes.get(key); return n.children.length === 0 ? 0 : 1 + Math.max(...n.children.map((c) => height(map, c))); };
const mkU = () => ({ uSun: { value: [0, 1, 0] } });

/* Depth 5: map hints hold at most 4 levels (rgHints HINT_DEPTH); 600 towers in 16 hinted leaves make the island split each leaf once more. */
for (const [depth, hintDepth, fan, towers] of [[2, 2, 3, 90], [5, 4, 2, 600]]) {
  const ids = Array.from({ length: towers }, (_, i) => `p${i}`);
  const W = X.worldOf(towers, nested(ids, hintDepth, fan));
  const { island, map } = W;
  const levels = Math.max(...[...map.nodes.values()].map((n) => n.level)) + 1;
  check(`depth ${depth}: the hints give ${depth} levels of regions and a hub for each region + Start`, levels === depth && island.hubs.size === map.nodes.size + 1, `levels ${levels}, hubs ${island.hubs.size}/${map.nodes.size + 1}`);
  const wrong = [...island.hubs.values()].filter((h) => h.key === '~start' ? h.rank !== 'world' : h.rank !== height(map, h.key)).map((h) => `${h.key}:${h.rank}`);
  check(`depth ${depth}: every hub's rank = its region's subtree height (Start 'world')`, wrong.length === 0, wrong.slice(0, 6).join(', '));
  const ranksSeen = [...new Set([...island.hubs.values()].map((h) => String(h.rank)))].sort();
  check(`depth ${depth}: ranks 0…${depth - 1} and the world all present`, JSON.stringify(ranksSeen) === JSON.stringify([...Array.from({ length: depth }, (_, k) => String(k)), 'world'].sort()), ranksSeen.join(','));
  /* Every level's view: the island, each region with parts, one region of towers. */
  const focuses = [null, ...[...map.nodes.values()].filter((n) => n.children.length > 0).map((n) => n.key), [...map.nodes.values()].find((n) => n.children.length === 0).key];
  let marks = 0, markBad = [], m3 = 0, m3Bad = [], drawBad = [];
  const pal = X.mapPalette('light', 12);
  for (const at of focuses) {
    const v = W.view(at);
    for (const hm of v.layer.hubs ?? []) { marks += 1; if (hm.rank !== island.hubs.get(hm.key).rank) markBad.push(`${at}:${hm.key}`); }
    const inp = X.map3DInputOf({ island, layer: v.layer, scene: v.scene, palette: pal, heightScale: 1, pillarWidth: 1, focus: at, chosen: null, goal: null });
    for (const h of inp.hubs) { m3 += 1; if (JSON.stringify(X.HS.hubShape(h.rank)) !== JSON.stringify(X.HS.hubShape(island.hubs.get(h.key).rank))) m3Bad.push(`${at}:${h.key}`); }
    /* The 3D model: one instance per tier in the mesh of the hub's outline. */
    const { Group } = await import('three');
    const parent = new Group();
    const kit = X.createHubs(parent, mkU(), 'desktop');
    kit.update(inp.hubs.map((h) => ({ h, foot: 0 })), [], [], () => 0, { land: [90, 110, 90], floor: [20, 30, 40], surface: [240, 240, 240] }, { ground: [10, 20, 30], structure: [60, 70, 80], knowledge: [40, 200, 230], obstacle: [200, 40, 40], path: [200, 200, 200], klass: [120, 80, 200], choice: [255, 194, 74] }, false);
    const want = new Map();
    for (const h of inp.hubs) { const s = X.HS.hubShape(h.rank); want.set(s.key, (want.get(s.key) ?? 0) + s.rings); }
    const counts = new Map();
    parent.traverse((o) => { if (o.isInstancedMesh && o.visible && o.count > 0) { const n = o.geometry.getAttribute('position').count; counts.set(n, (counts.get(n) ?? 0) + o.count); } });
    for (const [key, n] of want) {
      const s = [...RANKS.map((r) => X.HS.hubShape(r))].find((x) => x.key === key);
      const verts = X.HS.hubOutline(s, 32).length / 2 * 9;
      if ((counts.get(verts) ?? 0) < n) drawBad.push(`${at}:${key} ${counts.get(verts) ?? 0}/${n}`);
    }
    kit.dispose();
  }
  check(`depth ${depth}: every HubMark at every level carries its hub's rank (${marks} marks over ${focuses.length} views)`, marks > 0 && markBad.length === 0, markBad.slice(0, 6).join(', '));
  check(`depth ${depth}: every M3Hub carries the shape of its rank (${m3} hubs)`, m3 > 0 && m3Bad.length === 0, m3Bad.slice(0, 6).join(', '));
  check(`depth ${depth}: the 3D model draws each hub's tiers in its rank's outline mesh`, drawBad.length === 0, drawBad.slice(0, 6).join(', '));
  check(`depth ${depth}: the legend lists ranks 0…${depth - 1} and the world`, JSON.stringify(X.hubLegendRanks(X.hubDepth(island))) === JSON.stringify([...Array.from({ length: depth }, (_, k) => k), 'world']));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
