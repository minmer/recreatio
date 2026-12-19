/**
 * 2026-12-18 (r8, Part 2) — WHERE THE TOWERS STAND ON THE ISLAND (`regions/rgPlace.ts`, used by `regions/rgIsland.ts`), on
 * SYNTHETIC worlds only (`wmFixtures.ts`: chemiaShaped with and without hints, generatedWorld 600 in an area tree and without):
 *   1. spacing: no two towers closer than NEAR_D (a direct prerequisite) / FAR_D (any other pair);
 *   2. territory: every tower inside its deepest region's rings, at least MARGIN from the border; every region of every level
 *      holds all its towers (the 80 % rule kept with room: 100 %);
 *   3. no rows: the directions to the two nearest neighbours (mod 60°) do not pile up at multiples of 60° — the share within ±5°
 *      stays under twice the uniform share (1/6); no run of ≥ 4 towers in a line at equal spacing (±6°, ±6 %). The hex slots
 *      (the old places) are measured too, as the "before";
 *   4. determinism: two fresh builds give the same places; the hash is 'rg-island-5' (round 4);
 *   5. stability: five towers added → the old towers move little (median and maximum reported; with and without `previous`);
 *   6. time: the placement for 86 and 600 towers (well under 100 ms for 600).
 *
 *   node scripts/app-wm-spacing-check.mjs
 */
globalThis.BroadcastChannel = undefined;
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-spacing-'));
const W = 'src/app/cogita/worldmap/';
const entries = {
  rg: `${W}regions/rgBuild.ts`, island: `${W}regions/rgIsland.ts`, place: `${W}regions/rgPlace.ts`, hints: `${W}regions/rgHints.ts`,
  graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, fx: `${W}wmFixtures.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [RG, IS, PL, H, G, L, F] = await Promise.all(Object.keys(entries).map(load));

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, ok, info = '') => check(`${name}${info === '' ? '' : ` (${info})`}`, ok, true);

/* -- Worlds ---------------------------------------------------------------------------------------------------------------------- */
function chemia(hints, extra = 0) {
  const c = F.chemiaShaped({ hints });
  let input = c.world;
  if (extra > 0) {
    /* New towers on top of existing ones (in their subregion, through the "structure: up" area) — a world that grows. */
    const add = [];
    for (let k = 0; k < extra; k += 1) {
      const on = `c${(k * 17 + 5) % 86}`;
      const area = input.entries.find((e) => e.id === on).refs.find((r) => r.field === 'dziedzina').to;
      const id = `new${k}`;
      add.push({ id, kinds: ['topic'], label: `Nowa ${k}`, refs: [{ field: 'wymaga', to: on, prerequisite: 'up' }, { field: 'dziedzina', to: area, structure: 'up' }] });
      add.push({ id: `q/${id}`, kinds: ['question'], label: `q/${id}`, refs: [{ field: 'about', to: id }] });
    }
    input = { ...input, entries: [...input.entries, ...add], cards: [...input.cards, ...add.filter((e) => e.id.startsWith('q/')).map((e) => ({ key: e.id, question: e.id, about: [e.id.slice(2)] }))] };
  }
  const world = G.readWorld(input);
  const lines = L.linesOf(world, input.flows);
  const rin = RG.rgInputOf(world, () => undefined, hints ? H.readMapHints(c.mapHints) : H.NO_HINTS);
  return { world, lines, rin };
}
function generated(n, tree) {
  const raw = F.generatedWorld({ places: n, stories: 6, seed: 5 });
  let input = raw;
  if (tree) {
    const subs = ['Gazy', 'Woda', 'Kwasy', 'Sole', 'Tlenki', 'Skały'];
    const areas = [
      { id: 'dz/nieorg', kinds: ['dziedzina'], label: 'Nieorganiczne', refs: [] }, { id: 'dz/org', kinds: ['dziedzina'], label: 'Budowa materii', refs: [] },
      ...subs.map((name, i) => ({ id: 'dz/s' + i, kinds: ['dziedzina'], label: name, refs: [{ field: 'nad', to: 'dz/nieorg', structure: 'up' }] }))
    ];
    const ents = raw.entries.map((e) => {
      if (!/^p\d+$/.test(e.id)) return e;
      const i = Number(e.id.slice(1));
      const cut = Math.round(n * 2 / 3); const to = i < cut ? 'dz/s' + Math.min(5, Math.floor(i / (cut / 6))) : 'dz/org';
      return { ...e, refs: [...e.refs, { field: 'dziedzina', to, structure: 'up' }] };
    });
    input = { ...raw, entries: [...ents, ...areas] };
  }
  const world = G.readWorld(input);
  const lines = L.linesOf(world, input.flows);
  return { world, lines, rin: RG.rgInputOf(world, () => undefined, H.NO_HINTS) };
}

/* -- Measures -------------------------------------------------------------------------------------------------------------------- */
const inRings = (x, y, rings) => { let inside = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) inside = !inside; } return inside; };
const ringDist = (x, y, rings) => {
  let best = Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = r[j], ay = r[j + 1], bx = r[i], by = r[i + 1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * k, y - ay - dy * k));
  }
  return best;
};
/** Neighbours of every point by distance (brute force, fine for ≤ 700). */
const neighbours = (pts) => pts.map((p, i) => pts.map((q, j) => [j, Math.hypot(q[0] - p[0], q[1] - p[1])]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]));
/** Share of nearest-neighbour directions (two nearest per tower, each pair once) within ±5° of a multiple of 60°. */
function rowShare(pts) {
  const nb = neighbours(pts);
  const seen = new Set();
  let near = 0, all = 0;
  nb.forEach((list, i) => {
    for (const [j] of list.slice(0, 2)) {
      const k = i < j ? `${i}|${j}` : `${j}|${i}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const a = ((Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]) * 180) / Math.PI + 360) % 60;
      if (a < 5 || a > 55) near += 1;
      all += 1;
    }
  });
  return all === 0 ? 0 : near / all;
}
/** Runs of ≥ 4 towers in a line at equal spacing: each step among the 6 nearest, turning ≤ 6°, length within ±6 %. */
function rowRuns(pts) {
  const nb = neighbours(pts).map((l) => l.slice(0, 6));
  let runs = 0;
  const ang = (i, j) => Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]);
  const turn = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d; };
  for (let a = 0; a < pts.length; a += 1) for (const [b, dab] of nb[a]) {
    if (b < a) continue;
    const ext = (p, q, d0, dir) => nb[q].find(([r, d]) => r !== p && Math.abs(d - d0) <= 0.06 * d0 && turn(ang(q, r), dir) <= (6 * Math.PI) / 180)?.[0];
    const c = ext(a, b, dab, ang(a, b));
    if (c === undefined) continue;
    const d = ext(b, c, dab, ang(a, b));
    if (d !== undefined) { runs += 1; if (process.env.SPACING_DIAG === '1') console.log('diag run', [a, b, c, d].map((k) => pts[k].map(Math.round).join(',')).join(' → '), 'step', dab.toFixed(1)); }
  }
  return runs;
}
const minPair = (pts, ids, related) => {
  let near = Infinity, far = Infinity;
  for (let i = 0; i < pts.length; i += 1) for (let j = i + 1; j < pts.length; j += 1) {
    const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    if (related.has(`${ids[i]}|${ids[j]}`) || related.has(`${ids[j]}|${ids[i]}`)) near = Math.min(near, d); else far = Math.min(far, d);
  }
  return { near, far };
};
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]; };

function measure(tag, w) {
  const isl = IS.islandFresh(w.world, w.lines, w.rin, []);
  const ids = [...isl.pos.keys()].sort();
  const pts = ids.map((id) => isl.pos.get(id));
  const slots = ids.map((id) => { const t = isl.map.towers.get(id); return [t.x * IS.SCALE, t.y * IS.SCALE]; });
  const related = new Set(isl.map.edges.map(([a, b]) => `${a}|${b}`));
  const mp = minPair(pts, ids, related);
  truth(`${tag}: spacing — no direct prerequisite nearer than NEAR_D ${PL.NEAR_D.toFixed(1)}, no other pair nearer than FAR_D ${PL.FAR_D.toFixed(1)}`,
    mp.near >= PL.NEAR_D - 0.5 && mp.far >= PL.FAR_D - 0.5, `closest prerequisite pair ${mp.near.toFixed(1)}, closest other pair ${mp.far.toFixed(1)}; before (hex slots) ${minPair(slots, ids, related).far.toFixed(1)}`);
  let outside = 0, minMargin = Infinity;
  for (const id of ids) {
    const [x, y] = isl.pos.get(id);
    const rings = isl.areas.get(isl.map.towers.get(id).leaf).rings;
    if (!inRings(x, y, rings)) outside += 1;
    minMargin = Math.min(minMargin, ringDist(x, y, rings));
  }
  truth(`${tag}: territory — every tower inside its deepest region, at least one tower radius (${IS.TOWER_R}) from its border`, outside === 0 && minMargin >= IS.TOWER_R, `outside ${outside}, smallest margin ${minMargin.toFixed(1)}; placement residue ${JSON.stringify(isl.placement)}`);
  /* Every region of every level holds its towers: a tower inside its leaf is inside every region above it (the cells nest). */
  let held = 0, total = 0;
  for (const n of isl.map.nodes.values()) for (const id of n.towers) {
    total += 1;
    const [x, y] = isl.pos.get(id);
    const leafs = [...isl.map.nodes.values()].filter((m) => m.children.length === 0 && RG.pathTo(isl.map, m.key).includes(n.key));
    if (leafs.some((m) => inRings(x, y, isl.areas.get(m.key).rings))) held += 1;
  }
  truth(`${tag}: regions of every level hold their towers (≥ 80 % each; measured over all)`, held === total, `${held}/${total}`);
  const shareAfter = rowShare(pts), shareBefore = rowShare(slots);
  truth(`${tag}: no rows — nearest-neighbour directions within ±5° of a multiple of 60° under 2 × uniform (${(2 / 6).toFixed(3)})`, shareAfter < 2 / 6, `after ${shareAfter.toFixed(3)}, before (hex slots) ${shareBefore.toFixed(3)}, uniform ${(1 / 6).toFixed(3)}`);
  const runsAfter = rowRuns(pts), runsBefore = rowRuns(slots);
  truth(`${tag}: no runs of ≥ 4 towers in a line at equal spacing`, runsAfter === 0, `after ${runsAfter}, before (hex slots) ${runsBefore}`);
  /* Spacing varies: within a region, direct prerequisites stand nearer each other than unrelated pairs (median); free spots are clearings. */
  const nbs = neighbours(pts);
  const relD = [], unrelD = [];
  for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) {
    if (isl.map.towers.get(ids[i]).leaf !== isl.map.towers.get(ids[j]).leaf) continue;
    const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    if (related.has(`${ids[i]}|${ids[j]}`) || related.has(`${ids[j]}|${ids[i]}`)) relD.push(d); else unrelD.push(d);
  }
  truth(`${tag}: spacing varies — in a region, direct prerequisites stand nearer each other than unrelated pairs (median); free spots left as clearings`,
    median(relD) < median(unrelD) * 0.85 && isl.placement.sites > ids.length, `prerequisite pairs median ${median(relD).toFixed(0)}, unrelated pairs median ${median(unrelD).toFixed(0)}; ${isl.placement.sites - ids.length} of ${isl.placement.sites} spots free`);
  const nn = nbs.map((l) => l[0][1]);
  console.log(`info ${tag}: ${ids.length} towers; nearest neighbour min ${Math.min(...nn).toFixed(0)} / median ${median(nn).toFixed(0)} / max ${Math.max(...nn).toFixed(0)}; island box ${isl.box.map((v) => Math.round(v)).join(',')}; ${isl.map.cells.length} cells`);
  return isl;
}

/* -- 1.–3. Spacing, territory, rows ------------------------------------------------------------------------------------------------- */
const cH = chemia(true), cN = chemia(false);
const iH = measure('chemia (hints)', cH);
measure('chemia (no hints)', cN);
const g600 = generated(600, true);
const i600 = measure('600 (area tree)', g600);
measure('600 (no hierarchy)', generated(600, false));

/* -- 4. Determinism -------------------------------------------------------------------------------------------------------------------- */
const pack = (i) => JSON.stringify([...i.pos].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
check('determinism: two fresh builds → the same places (86 and 600)', [pack(IS.islandFresh(cH.world, cH.lines, cH.rin, [])) === pack(iH), pack(IS.islandFresh(g600.world, g600.lines, g600.rin, [])) === pack(i600)], [true, true]);
{
  /* The input order of towers, edges and regions does not matter (sorted inside). */
  const S = IS.SCALE;
  const leafList = [...iH.map.nodes.values()].filter((nd) => nd.children.length === 0);
  const leafOf = (list) => new Map(list.map((nd) => [nd.key, {
    key: nd.key, rings: iH.areas.get(nd.key).placeRings, entry: [nd.entry[0] * S, nd.entry[1] * S], deep: iH.areas.get(nd.key).at,
    cells: iH.map.cells.filter((c) => c.path[c.path.length - 1] === nd.key).map((c) => { const [x, y] = RG.cellXY(c.q, c.r); return [x * S, y * S]; })
  }]));
  const depth = new Map(cH.rin.towers.map((t) => [t.id, t.depth]));
  const towers = [...iH.map.towers.values()].map((t) => ({ id: t.id, leaf: t.leaf, depth: depth.get(t.id) }));
  const cellR = RG.CELL * S * 0.95;
  /* Round 3: the island passes its hub clearings (every world has hubs); the same clearings here, in both orders. */
  const clearings = [...iH.hubs.values()].map((h) => ({ x: h.x, y: h.y, r: h.clear }));
  const a = PL.placeTowers({ towers, edges: iH.map.edges, leaves: leafOf(leafList), cellR, clearings });
  const b = PL.placeTowers({ towers: [...towers].reverse(), edges: [...iH.map.edges].reverse(), leaves: leafOf([...leafList].reverse()), cellR, clearings: [...clearings].reverse() });
  const packP = (r) => JSON.stringify([...r.pos].sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  check('determinism: the placement does not depend on the order of its input (and equals the island\'s)', [packP(a) === packP(b), packP(a) === pack(iH)], [true, true]);
}
check('hash: bumped (rg-island-5 since round 4: fields; old caches never return hex places or fieldless islands)', [IS.islandHash(cH.rin, cH.lines, []) === iH.hash, (() => { const h = IS.islandHash(cH.rin, cH.lines, []); return typeof h === 'string' && h.length === 16; })()], [true, true]);

/* -- 5. Stability: five towers added ------------------------------------------------------------------------------------------------- */
{
  const grown = chemia(true, 5);
  const moves = (isl) => [...iH.pos].map(([id, p]) => { const q = isl.pos.get(id); return Math.hypot(p[0] - q[0], p[1] - q[1]); });
  const plain = IS.islandFresh(grown.world, grown.lines, grown.rin, []);
  const kept = IS.islandFresh(grown.world, grown.lines, grown.rin, [], iH.pos);
  const m1 = moves(plain), m2 = moves(kept);
  const still = (m) => m.filter((d) => d < 1).length;
  const far = 4 * RG.CELL * IS.SCALE;
  const farOf = (m) => m.filter((d) => d > far).length;
  /* The territories themselves (rgBuild: quotas in steps of 6 cells, regions grown round robin) may change with the world. */
  const cellsA = new Map(iH.map.cells.map((c) => [`${c.q},${c.r}`, c.path.join('/')]));
  const cellsChanged = plain.map.cells.filter((c) => cellsA.get(`${c.q},${c.r}`) !== c.path.join('/')).length;
  console.log(`info stability (86 + 5): territory cells changed ${cellsChanged}/${plain.map.cells.length}; hash only — median move ${median(m1).toFixed(1)}, max ${Math.max(...m1).toFixed(1)}, unmoved ${still(m1)}/${m1.length}, more than 4 cells ${farOf(m1)}; with previous — median ${median(m2).toFixed(1)}, max ${Math.max(...m2).toFixed(1)}, unmoved ${still(m2)}/${m2.length}, more than 4 cells ${farOf(m2)}`);
  if (process.env.SPACING_DIAG === '1') {
    const S = IS.SCALE, cellR = RG.CELL * S * 0.95;
    const inputOf = (isl, w, clear) => {
      const leaves = new Map([...isl.map.nodes.values()].filter((nd) => nd.children.length === 0).map((nd) => [nd.key, { key: nd.key, rings: isl.areas.get(nd.key).placeRings, entry: [nd.entry[0] * S, nd.entry[1] * S], deep: isl.areas.get(nd.key).at,
        cells: isl.map.cells.filter((c) => c.path[c.path.length - 1] === nd.key).map((c) => { const [x, y] = RG.cellXY(c.q, c.r); return [x * S, y * S]; }) }]));
      const depth = new Map(w.rin.towers.map((t) => [t.id, t.depth]));
      return { towers: [...isl.map.towers.values()].map((t) => ({ id: t.id, leaf: t.leaf, depth: depth.get(t.id) })), edges: isl.map.edges, leaves, cellR, ...(clear ? { clearings: [...isl.hubs.values()].map((h) => ({ x: h.x, y: h.y, r: h.clear })) } : {}) };
    };
    for (const clear of [false, true]) {
      const p0 = PL.placeTowers(inputOf(iH, cH, clear)), p1 = PL.placeTowers(inputOf(plain, grown, clear));
      const mm = [...iH.pos.keys()].map((id) => Math.hypot(p0.pos.get(id)[0] - p1.pos.get(id)[0], p0.pos.get(id)[1] - p1.pos.get(id)[1]));
      console.log(`diag clearings=${clear}: far ${farOf(mm)}/${mm.length}`);
    }
    const hm = [...iH.hubs].map(([k, h]) => { const u = plain.hubs.get(k); return u === undefined ? -1 : Math.hypot(h.x - u.x, h.y - u.y); });
    console.log('diag hubs moved > 4 cells', hm.filter((d) => d > far).length, '/', hm.length, 'missing', hm.filter((d) => d < 0).length, 'clear r', [...iH.hubs.values()].map((h) => Math.round(h.clear)).join(','));
  }
  const slotFar = [...iH.map.towers].filter(([id, t]) => { const u = plain.map.towers.get(id); return Math.hypot(t.x - u.x, t.y - u.y) * IS.SCALE > far; }).length;
  truth('stability (island, hash only): five towers added — the placement adds little to the territories\' own change (towers moved more than 4 cells ≤ the hex slots\' + 10 %)',
    farOf(m1) <= slotFar + Math.ceil(m1.length / 10), `${farOf(m1)}/${m1.length} placed, ${slotFar}/${m1.length} hex slots (rgBuild, unchanged)`);
  /* With previous places: a tower whose old place is still inside its (new) territory stays near it. */
  const keptIn = [...iH.pos].filter(([id, p]) => { const t = kept.map.towers.get(id); return t !== undefined && inRings(p[0], p[1], kept.areas.get(t.leaf).rings) && ringDist(p[0], p[1], kept.areas.get(t.leaf).rings) >= PL.MARGIN; });
  const mk = keptIn.map(([id, p]) => Math.hypot(p[0] - kept.pos.get(id)[0], p[1] - kept.pos.get(id)[1]));
  truth('stability (island, with previous): towers whose old place is still in their territory stay within half a tower radius (median) and one radius (90 %)', median(mk) < IS.TOWER_R / 2 && [...mk].sort((a, b) => a - b)[Math.floor(mk.length * 0.9)] < IS.TOWER_R, `${mk.length}/${m2.length} still inside; median ${median(mk).toFixed(1)}, 90 % ${[...mk].sort((a, b) => a - b)[Math.floor(mk.length * 0.9)]?.toFixed(1)}, max ${Math.max(...mk).toFixed(1)}`);
  const rule = (i) => [i.placement.closePairs, i.placement.outside];
  check('stability: the grown island keeps the rules (no close pairs, none outside; with and without previous)', [rule(kept), rule(plain)], [[0, 0], [0, 0]]);
}
{
  /* The placement alone, on unchanged territories: five towers added to the regions of the 600 world (hash only). */
  const S = IS.SCALE;
  const leafOf = new Map([...i600.map.nodes.values()].filter((nd) => nd.children.length === 0).map((nd) => [nd.key, {
    key: nd.key, rings: i600.areas.get(nd.key).rings, entry: [nd.entry[0] * S, nd.entry[1] * S], deep: i600.areas.get(nd.key).at,
    cells: i600.map.cells.filter((c) => c.path[c.path.length - 1] === nd.key).map((c) => { const [x, y] = RG.cellXY(c.q, c.r); return [x * S, y * S]; })
  }]));
  const depth = new Map(g600.rin.towers.map((t) => [t.id, t.depth]));
  const towers = [...i600.map.towers.values()].map((t) => ({ id: t.id, leaf: t.leaf, depth: depth.get(t.id) }));
  const cellR = RG.CELL * S * 0.95;
  const base = PL.placeTowers({ towers, edges: i600.map.edges, leaves: leafOf, cellR });
  const on = ['p40', 'p120', 'p200', 'p333', 'p480'];
  const more = [...towers, ...on.map((p, k) => ({ id: `zz${k}`, leaf: i600.map.towers.get(p).leaf, depth: depth.get(p) + 1 }))];
  const grown = PL.placeTowers({ towers: more, edges: [...i600.map.edges, ...on.map((p, k) => [p, `zz${k}`])], leaves: leafOf, cellR });
  const mv = towers.map((t) => Math.hypot(base.pos.get(t.id)[0] - grown.pos.get(t.id)[0], base.pos.get(t.id)[1] - grown.pos.get(t.id)[1]));
  const moved = mv.filter((d) => d >= 1).length;
  truth('stability (placement, same territories): five towers added to 600 — at most 10 % of the old towers move at all, median 0', moved <= towers.length / 10 && median(mv) < 1,
    `${moved}/${towers.length} moved, median ${median(mv).toFixed(1)}, max ${Math.max(...mv).toFixed(1)}; rules ${grown.closePairs}/${grown.outside}`);
}

/* -- 6. Time ---------------------------------------------------------------------------------------------------------------------------- */
for (const [tag, w, limit] of [['86', cH, 30], ['600', g600, 100]]) {
  const runs = [];
  let last = null;
  for (let k = 0; k < 5; k += 1) { last = IS.islandFresh(w.world, w.lines, w.rin, []); runs.push(last.ms.place); }
  const med = median(runs);
  truth(`time: the placement of ${tag} towers stays fast (median under ${limit} ms)`, med < limit, `median ${med.toFixed(1)} ms, runs ${runs.map((x) => x.toFixed(1)).join(' ')}; island total ${last.ms.total.toFixed(0)} ms`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
