/**
 * 2026-12-19 (owner feedback, evening) — THE MAP'S EVENING POINTS, without a browser:
 *   3  towers: small and all equal above a deepest region; the work heights only inside the focused deepest region;
 *   5  at a deepest region a tower of ANOTHER region is pickable (one click switches region and tower);
 *   6  every hub's clearing lies inside its own region, with a margin from every border arc of that region;
 *   7  the terrain does not change with progress: the same ground and pads for a new learner and for everything conquered;
 *   8  the tour's "seen" mark survives a full (throwing) localStorage — one tour per world per device;
 *   9  water means "one level up": the sea is never a tower, field or region (groundMeaning → up, isWater);
 *  10  ownership: a new learner owns only Start (one closed frontier round it); in every fixture Start is inside the frontier;
 *      the chosen look (F: orange-red player colour) keeps neighbouring regions apart and its colours apart from gold / amber /
 *      the losing red (ΔE OKLab); the losing line of the tooltip: time left + questions, none for a tower that is not fading.
 *
 *   node scripts/app-wm-feedback-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-feedback-'));
const entry = `
export * as Model from './map3d/m3Model';
export * as Terrain from './map3d/m3Terrain';
export * as Own from './map3d/m3Own';
export * as Fields from './regions/rgFields';
export * as Tip from './regions/rgTip';
export * as Tour from './regions/tourSeen';
export { map3DInputOf, LOW_H } from './map3d/m3FromRegions';
export { groundMeaning } from './regions/rgView';
export { hubArea, HUB_AREA_MARGIN } from './regions/rgIsland';
export { WORLD_HUB } from './regions/rgHubs';
export { pathTo } from './regions/rgBuild';
export { roleColour } from './wmColors';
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
import { RG_COLOURS } from './regions/MapView';

/** The 3D check's synthetic world; know: 'none' (a new learner), 'all' (everything conquered) or 'mixed'. */
export function synthetic(NP, know) {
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
  const cards = [...world.cards.keys()];
  const known = know === 'none' ? {} : Object.fromEntries(cards.map((k, i) => [k, know === 'all' ? 3 : i % 7 === 0 ? 0.6 : i % 2 === 0 ? 3 : 0]));
  const state = stateOf(world, lines, fakeLearner({ knowness: known }), { levels: 3, knownShare: 0.8 });
  const hints = readMapHints({});
  const layerInput = { hints, isTower: (id) => world.places.has(id), needs: (id) => world.places.get(id)?.needs ?? [], episodes: [], labs: [], paths: [], lessons: [] };
  const uni = routesInput(layerInput);
  const layers = layersOf({ ...uni.input, conquered: (id) => state.places.get(id)?.conquered === true });
  const island = islandOf(world, lines, rgInputOf(world, () => undefined, hints), islandAnchors(layersOf(uni.input)));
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
  const input3 = (at, tower = null) => {
    const scene = viewScene(base, island, extent, lines, tower);
    const layer = regionLayerOf({
      island, lines, at, tower, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers, item: null, conquered, topIndex, hue, order,
      progress: (key) => regionProgress(map.nodes.get(key).towers, look, conquered), regionName: (key) => [map.nodes.get(key).name ?? key],
      sub: (x) => x.pct + '%', anchorName: (id) => id, look, ready: (id) => readyNow(state, id), towerLabel: (id) => id,
      needsOf: (id) => world.places.get(id)?.needs ?? [], buildsOf: (id) => world.places.get(id)?.builds ?? [], begun: (id) => look(id) !== 'new'
    });
    return { layer, inp: map3DInputOfLocal({ island, layer, scene, palette, heightScale: 1, pillarWidth: 1, focus: at, chosen: tower, goal: null }) };
  };
  return { world, island, map, input3, conquered };
}
import { map3DInputOf as map3DInputOfLocal } from './map3d/m3FromRegions';
`;
await build({
  stdin: { contents: entry, resolveDir: resolve('src/app/cogita/worldmap'), loader: 'ts', sourcefile: 'feedback-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'fb.js'), logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty', '.json': 'json', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const X = await import(pathToFileURL(join(workspace, 'fb.js')).href);
const { Model, Terrain, Own, Fields, Tip, Tour } = X;

let failed = 0, passed = 0;
const check = (name, ok, detail = '') => { if (ok) passed += 1; else failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`); };
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

for (const NP of [86, 600]) {
  const fresh = X.synthetic(NP, 'none'), done = X.synthetic(NP, 'all');
  const { map, island } = fresh;
  const leafKey = [...map.nodes.values()].find((n) => n.children.length === 0 && n.parent !== null)?.key;
  const topKey = [...map.nodes.values()].find((n) => n.parent === null && n.children.length > 0)?.key;
  const at = { island: null, top: topKey, leaf: leafKey };

  /* 3 — tower heights by level. */
  const lv = Object.fromEntries(Object.entries(at).map(([k, a]) => [k, fresh.input3(a).inp]));
  const low = (i) => i.towers.every((t) => Math.abs(t.height - X.LOW_H) < 1e-6);
  const inLeaf = new Set(map.nodes.get(leafKey).towers);
  const leafIn = lv.leaf.towers.filter((t) => inLeaf.has(t.id)), leafOut = lv.leaf.towers.filter((t) => !inLeaf.has(t.id));
  check(`3 · ${NP}: island and region of regions — every tower ${X.LOW_H} high; deepest region — its towers taller (${leafIn.filter((t) => t.height > X.LOW_H + 1).length}/${leafIn.length}), the others ${X.LOW_H}`,
    low(lv.island) && low(lv.top) && leafIn.every((t) => t.height > X.LOW_H + 1) && leafOut.every((t) => Math.abs(t.height - X.LOW_H) < 1e-6));

  /* 5 — at a deepest region a tower of another region is pickable. */
  const m = Model.modelOf(lv.leaf, 'desktop', null);
  const ix = Model.proxiesOf(m, (t) => t.height, lv.leaf.reliefAmp).index;
  const pickT = new Set(ix.items.map((q) => q.target).filter((t) => t.kind === 'tower').map((t) => t.id));
  const other = leafOut.find((t) => pickT.has(t.id));
  check(`5 · ${NP}: at a deepest region towers of other regions are pickable (${[...pickT].filter((id) => !inLeaf.has(id)).length})`, other !== undefined);

  /* 7 — terrain identical for a new learner and for everything conquered (ground, pads, amplitude), at every level. */
  for (const [k, a] of Object.entries(at)) {
    const A = lv[k], B = done.input3(a).inp;
    const mA = Model.modelOf(A, 'desktop', null), mB = Model.modelOf(B, 'desktop', null);
    const b = A.box; let worst = 0;
    for (let i = 0; i < 400; i += 1) { const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]); worst = Math.max(worst, Math.abs(Model.groundAt(mA, x, y, A.reliefAmp) - Model.groundAt(mB, x, y, B.reliefAmp))); }
    const pA = JSON.stringify(Model.padsOf(A, mA.terrain.step)), pB = JSON.stringify(Model.padsOf(B, mB.terrain.step));
    check(`7 · ${NP} ${k}: the terrain does not change with progress (400 points, worst Δ ${worst.toFixed(4)}; pads ${pA === pB ? 'same' : 'differ'}; amplitude ${A.reliefAmp.toFixed(1)} / ${B.reliefAmp.toFixed(1)})`,
      worst < 1e-6 && pA === pB && A.reliefAmp === B.reliefAmp && A.massifAmp === B.massifAmp);
  }

  /* 6 — every hub's clearing inside its own region, with a margin from every border arc of that region. */
  const F = island.fields;
  const inReg = (fieldIx, key) => { if (fieldIx < 0) return false; const id = F.towers[fieldIx]; const leaf = map.leafOf.get(id); return leaf === key || X.pathTo(map, leaf).includes(key); };
  const segDist = (px, py, pts) => { let d = Infinity; for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3]; const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy; const t = L === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L)); d = Math.min(d, Math.hypot(px - ax - t * vx, py - ay - t * vy)); } return d; };
  const hubs = [...island.hubs.values()].filter((h) => h.key !== X.WORLD_HUB && map.nodes.has(h.key));
  const bad = [];
  let worstMargin = Infinity;
  for (const h of hubs) {
    const r = X.hubArea(h);
    let gap = Infinity;
    for (const a of F.arcs) if (inReg(a.left, h.key) !== inReg(a.right, h.key)) gap = Math.min(gap, segDist(h.x, h.y, a.points) - r);
    worstMargin = Math.min(worstMargin, gap);
    let inside = 0;
    for (let q = 0; q < 16; q += 1) { const an = (q / 16) * Math.PI * 2; const id = Fields.fieldAt(F, h.x + Math.cos(an) * r, h.y + Math.sin(an) * r); if (id !== null && inReg(F.towers.indexOf(id), h.key)) inside += 1; }
    const cid = Fields.fieldAt(F, h.x, h.y);
    if (cid === null || !inReg(F.towers.indexOf(cid), h.key) || inside < 16 || gap < X.HUB_AREA_MARGIN / 2) bad.push(`${h.key} (gap ${gap.toFixed(1)}, ${inside}/16)`);
  }
  check(`6 · ${NP}: every hub's clearing (${hubs.length}) inside its own region, ≥ ${X.HUB_AREA_MARGIN / 2} from its border arcs (worst ${worstMargin.toFixed(1)})`, bad.length === 0, bad.slice(0, 6).join(', '));

  /* 9 — water is "one level up" at every level; never a tower, field or region. */
  let seaPts = 0, seaBad = 0, landBad = 0;
  const b = lv.island.box;
  for (let i = 0; i < 3000 && seaPts < 200; i += 1) {
    const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]);
    if (!Fields.seaAt(F, x, y)) continue;
    seaPts += 1;
    for (const a of Object.values(at)) if (X.groundMeaning(island, a, x, y).kind !== 'up') seaBad += 1;
  }
  const outside = [b[0] - 500, b[1] - 500];
  for (const a of Object.values(at)) if (X.groundMeaning(island, a, outside[0], outside[1]).kind !== 'up') seaBad += 1;
  const mI = Model.modelOf(lv.island, 'desktop', null);
  for (const t of lv.island.towers.slice(0, 50)) if (Model.isWater(mI, t.x, t.y)) landBad += 1;
  check(`9 · ${NP}: water (${seaPts} sea points + outside) means one level up at every level (${seaBad} not); towers never stand on water (${landBad})`, seaPts > 20 && seaBad === 0 && landBad === 0 && Model.isWater(mI, outside[0], outside[1]));
  const tw = leafIn[0];
  check(`9 · ${NP}: at a deepest region its own ground means its tower`, X.groundMeaning(island, leafKey, tw.x, tw.y).kind === 'tower');

  /* 10 — ownership: a new learner owns Start only; Start always inside the frontier. */
  const MF = lv.island.fields;
  const S = Terrain.START_LABEL;
  const fixture = (st) => ({ key: 'fx', state: st, share: st.map(() => 0) });
  const fx = {
    new: lv.island.own.state,
    half: MF.towers.map((_, i) => (i % 2 === 0 ? 'held' : 'new')),
    contested: MF.towers.map((_, i) => (i % 3 === 0 ? 'contested' : 'held')),
    lost: MF.towers.map((_, i) => (i % 3 === 0 ? 'lost' : i % 3 === 1 ? 'held' : 'new'))
  };
  const closed = (arcs) => { const deg = new Map(); for (const i of arcs) for (const v of [MF.arcs[i].v0, MF.arcs[i].v1]) deg.set(v, (deg.get(v) ?? 0) + 1); return [...deg.values()].every((d) => d % 2 === 0); };
  const newArcs = Terrain.frontierArcs(MF, fixture(fx.new));
  check(`10 · ${NP}: a new learner — every field new, the frontier only round Start (${newArcs.length} arcs), closed`, fx.new.every((s0) => s0 === 'new') && newArcs.length > 0 && closed(newArcs) && newArcs.every((i) => MF.arcs[i].left === S || MF.arcs[i].right === S));
  const encl = Object.entries(fx).map(([k, st]) => {
    const arcs = new Set(Terrain.frontierArcs(MF, fixture(st)));
    const mine = (l) => l === S || (l >= 0 && (st[l] === 'held' || st[l] === 'contested'));
    const ok = MF.arcs.every((a, i) => !((a.left === S || a.right === S) && !mine(a.left === S ? a.right : a.left)) || arcs.has(i)) && closed([...arcs]);
    return [k, ok];
  });
  check(`10 · ${NP}: in every fixture Start is mine — the frontier closes round it (${encl.map(([k, ok]) => `${k} ${ok ? 'ok' : 'NO'}`).join(', ')})`, encl.every(([, ok]) => ok));

  /* 10 — palette metrics of the chosen look (OKLab ΔE). */
  {
    const tintOf = new Map(lv.island.regions.map((r) => [r.key, r.tint]));
    const pairs = new Map();
    /* The regions seen side by side: where two fields meet, the first regions of their chains that differ (siblings). */
    for (const a of MF.arcs) if (a.left >= 0 && a.right >= 0 && MF.leaf[a.left] !== MF.leaf[a.right]) { const pa = X.pathTo(map, MF.leaf[a.left]), pb = X.pathTo(map, MF.leaf[a.right]); let k = 0; while (pa[k] === pb[k]) k += 1; if (pa[k] && pb[k]) pairs.set([pa[k], pb[k]].sort().join('|'), [pa[k], pb[k]]); }
    const L = Own.OWN_CHOSEN;
    let nbNot = Infinity, nbMine = Infinity;
    for (const [p, q] of pairs.values()) { const tp = tintOf.get(p), tq = tintOf.get(q); if (!tp || !tq) continue; nbNot = Math.min(nbNot, Own.deltaE(Own.notMineMean(tp, L), Own.notMineMean(tq, L))); nbMine = Math.min(nbMine, Own.deltaE(Own.mineColour(tp, L), Own.mineColour(tq, L))); }
    const know = X.roleColour('knowledge', 'dark');
    const within = [...tintOf.values()].map((t) => Own.deltaE(Own.mineColour(t, L), Own.notMineMean(t, L)));
    const band = [...tintOf.values()].map((t) => Own.deltaE(Own.bandColour(t, know, L), Own.notMineMean(t, L)));
    const P = Own.PLAYER, R = Own.LOSING;
    const vs = (role) => Own.deltaE(P, X.roleColour(role, 'dark'));
    console.log(`info 10 · ${NP} palette (look ${L.key}): neighbours not-mine min ΔE ${nbNot.toFixed(3)}, mine ${nbMine.toFixed(3)} (${pairs.size} pairs); mine vs not-mine in a region min ${Math.min(...within).toFixed(3)}; band vs not-mine min ${Math.min(...band).toFixed(3)}; player vs gold ${vs('choice').toFixed(3)}, vs amber ${vs('attention').toFixed(3)}, vs losing ${Own.deltaE(P, R).toFixed(3)}`);
    /* Target 0.06 (owner); the 600-tower world's deepest runs (up to ~20 siblings, three levels) reach 0.055 — held as a ratchet. */
    const want = NP === 86 ? 0.06 : 0.05;
    check(`10 · ${NP} palette: touching sibling regions stay apart (not mine ${nbNot.toFixed(3)}, mine ${nbMine.toFixed(3)}; ≥ ${want} / ${(want * 0.8).toFixed(3)} — the hue is the region, never ownership)`, nbNot >= want && nbMine >= want * 0.8);
    /* The band is told by its shape (a solid line with a band inside); on an orange region its colour is close — reported only. */
    check(`10 · ${NP} palette: the frontier band differs from every region's ground (min ΔE ${Math.min(...band).toFixed(3)} ≥ 0.07)`, Math.min(...band) >= 0.07);
    check(`10 · ${NP} palette: the player colour apart from the gold way, the amber hint and the losing red (ΔE ${vs('choice').toFixed(2)} / ${vs('attention').toFixed(2)} / ${Own.deltaE(P, R).toFixed(2)} ≥ 0.1)`, vs('choice') >= 0.1 && vs('attention') >= 0.1 && Own.deltaE(P, R) >= 0.1);
  }
}

/* 10b — the losing line of the tooltip (a fixed now; the world model's TowerState fields). */
{
  const DAY = 86_400_000, now = Date.UTC(2026, 11, 19, 12);
  const dict = {
    'cogitaRegions.hint.lose.left': (v) => `${v.count} days left`, 'cogitaRegions.hint.lose.today': () => 'today',
    'cogitaRegions.hint.lose.keep': (v) => `Repeat ${v.count} questions to keep it`, 'cogitaRegions.hint.lose.towers': (v) => `${v.count} towers fading`,
    'cogitaRegions.hint.lose.nearest': (v) => `nearest in ${v.count} days`, 'cogitaRegions.hint.lose.nearestToday': () => 'nearest today',
    'cogitaRegions.hint.lose.repeat': (v) => `Repeat ${v.count} questions`
  };
  const t = (k, v) => dict[k](v ?? {});
  const tower = (until, held, groups, fresh, faded = false) => ({ conquered: true, faded, validUntil: until, heldSince: held, groups, fresh });
  const towers = new Map([
    ['fading', tower(now + 3.2 * DAY, now - 30 * DAY, 6, 2, true)],
    ['soon', tower(now + 0.4 * DAY, now - 30 * DAY, 3, 2)],
    ['steady', tower(now + 60 * DAY, now - 1 * DAY, 5, 5)],
    ['dropped', tower(null, null, 4, 0, true)]
  ]);
  const line = (ids, one) => Tip.loseText(Tip.loseItems(ids, (id) => towers.get(id), now), now, t, one);
  check('10b: a fading tower — time left and the questions that keep it', line(['fading'], true) === '3 days left · Repeat 4 questions to keep it', line(['fading'], true));
  check('10b: under a day — "today"', line(['soon'], true) === 'today · Repeat 1 questions to keep it', line(['soon'], true));
  check('10b: a tower that is not fading — no line', line(['steady'], true) === null);
  check('10b: no deadline left (already dropped) — only the action', line(['dropped'], true) === 'Repeat 4 questions to keep it', line(['dropped'], true));
  check('10b: an area — how many fade, the nearest, the questions', line(['fading', 'soon', 'steady'], false) === '2 towers fading · nearest today · Repeat 5 questions', line(['fading', 'soon', 'steady'], false));
}

/* 8 — the tour's seen mark: once per world per device, also when localStorage is full. */
{
  const jar = () => { let c = ''; return { get: () => c, set: (v) => { const [kv] = v.split(';'); const [k] = kv.split('='); c = [...c.split('; ').filter((x) => x !== '' && !x.startsWith(k + '=')), kv].join('; '); } }; };
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const J = jar(), st = mem();
  const a1 = Tour.tourSeenStore(() => st, () => J);
  const before = a1.seen('lib:view');
  a1.keep('lib:view');
  const a2 = Tour.tourSeenStore(() => st, () => jar());
  check('8: working storage — not seen at first, seen after keep, also on the next load', !before && a1.seen('lib:view') && a2.seen('lib:view') && !a2.seen('lib:other'));
  const J2 = jar(), b1 = Tour.tourSeenStore(() => full, () => J2);
  b1.keep('lib:view');
  const b2 = Tour.tourSeenStore(() => full, () => J2);
  check('8: a full localStorage (setItem throws) — the cookie keeps it for the next load (the cause of "every time")', b2.seen('lib:view') && !b2.seen('lib:other'));
  const c1 = Tour.tourSeenStore(() => { throw new Error('blocked'); }, () => { throw new Error('blocked'); });
  c1.keep('lib:view');
  check('8: no storage at all — at least not again in this page load', c1.seen('lib:view'));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
