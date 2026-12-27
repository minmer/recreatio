/**
 * 2026-12-17/18 — THE MAP (the regions of the world, `src/app/cogita/worldmap/regions/`), without a browser and on SYNTHETIC worlds
 * only (`wmFixtures.ts` generatedWorld, own blocks/areas/hints) — never a real world:
 *   1. names: tower short names (whole words), region names wrapped into lines (never cut);
 *   2. `settings.mapHints`: read (also nested regions), unknown keys named at every depth;
 *   3. regions: every tower in exactly one region per level, 3–8 parts a level, towers only where a level holds ≤ 15;
 *      sources (hint › part › area › proposal), nested hints (the deepest listing wins), the `"structure": "up"` hierarchy;
 *   4. land: every region of every level ONE contiguous set of hex cells, inside its parent; each tower's slot on its own cell (r8: the
 *      island places towers freely inside their territory — app-wm-spacing-check.mjs);
 *   5. roles: border towers face the region they link to, core in the middle, edge at the rim;
 *   6. determinism and stability (a few added towers move few others — measured);
 *   7. lines: one connector per neighbouring pair with the right weight; lens and tower arcs only between towers of the region;
 *   8. round 3, ONE ISLAND: built once per input hash (cache, determinism); tower places identical for every focus / lens / tower;
 *      all towers always drawn, one ground (trees never within a tower or a building); Start has roads, every road ends at a
 *      tower / Start / building; heights and discs equal to the classic scene; every tower inside its territory, no border within
 *      a pillar; anchors placed; labels never overlap, ≤ 5 tower names a screen; continuous level of detail; few crossings;
 *      small worlds; stability; time of the island and of one frame's region overlay;
 *  10. import: nested mapHints pass the check, "@name" resolved at every depth;
 *  11. time: ~250 and ~600 generated towers;
 *  12. round 5: growth disc by disc, battle size, one-line hints (static render), legend rows, chain + the one way + helpers,
 *      relief per tower, ready towers, faint roads, route start signs;
 *  14. round 3 (2026-12-19): worlds without hub / look placed exactly as before (fingerprints), the default hub rule, a synthetic
 *      Chemia-like world (spec §6: 4 groups, 14 regions, 8 labs and a shared worksheet — since 2026-12-23 standing like towers in
 *      the regions of their needs, never on a hub —, „Sowa z rysą" at its region's hub, a story spanning two parts at their group
 *      hub, clearings kept), hubs per level, docking lines, the colour roles
 *      (contrast to the ground and between neighbouring roles — measured and reported).
 *  15. 2026-12-25 the conquered look in 2D: the held tone without the learner's model (`heldOfPlace`), the banner never shorter than
 *      BANNER_MIN_PX (`bannerPx`), the banner drawn filled in its tone and as quiet line art (`rgBanner.drawBanner`), the pillars draw
 *      it for every conquered tower (no more "due" flag there) with the ring fully lit.
 *
 *   node scripts/app-wm-map-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-map-'));
const W = 'src/app/cogita/worldmap/';
const entries = {
  short: `${W}regions/rgShort.ts`, hints: `${W}regions/rgHints.ts`, rg: `${W}regions/rgBuild.ts`, lens: `${W}regions/rgLenses.ts`, scene: `${W}regions/rgScene.ts`,
  graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, state: `${W}wmState.ts`, fx: `${W}wmFixtures.ts`,
  island: `${W}regions/rgIsland.ts`, view: `${W}regions/rgView.ts`, draw: `${W}regions/rgDraw.ts`, sceneOf: `${W}wmScene.ts`, geom: `${W}wmGeometry.ts`, wisl: `${W}wmIsland.ts`, cam: `${W}wmCamera.ts`,
  layers: `${W}regions/rgLayers.ts`, checks: `${W}regions/rgChecks.ts`, effort: `${W}regions/rgEffort.ts`,
  hubs: `${W}regions/rgHubs.ts`, colors: `${W}wmColors.ts`, labMark: `${W}labMark.ts`,
  banner: `${W}map3d/m3Banner.ts`, rgBanner: `${W}regions/rgBanner.ts`, ways: `${W}regions/rgWays.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [SH, H, RG, LN, SC, G, L, S, F, IS, V, RD, SN, GE, WI, CAM, LY, CK, EF, HB, CO, LM, BN, RB, WY] = await Promise.all(Object.keys(entries).map(load));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, ok, info = '') => check(`${name}${info === '' ? '' : ` (${info})`}`, ok, true);

/* -- 1. Names ------------------------------------------------------------------------------------------------------------------ */
check('short: whole words, "…" when something is left out, connector dropped, one long word whole', [
  SH.shortName('Właściwości substancji'), SH.shortName('Kwasy i zasady'), SH.shortName('Budowa atomu i układ okresowy'),
  SH.shortName('Elektronegatywność pierwiastków'), SH.shortName('Atom'), SH.shortName('Die Struktur der Materie'), SH.shortName('Anything', 'Own name')
], ['Właściwości…', 'Kwasy i zasady', 'Budowa atomu…', 'Elektronegatywność…', 'Atom', 'Die Struktur…', 'Own name']);
{
  const words = ['Reakcje', 'utleniania', 'i', 'redukcji', 'w', 'roztworach', 'wodnych', 'Stechiometria', 'mieszanin'];
  let bad = 0;
  for (let i = 0; i < 400; i += 1) {
    const label = Array.from({ length: 1 + (i % 6) }, (_, j) => words[(i * 7 + j * 3) % words.length]).join(' ');
    const s = SH.shortName(label);
    const head = s.endsWith('…') ? s.slice(0, -1) : s;
    const parts = head.split(' ');
    const original = label.split(' ');
    if (!parts.every((p, j) => p === original[j]) || (s.endsWith('…') && head.length > SH.SHORT_MAX && parts.length > 1)) bad += 1;
  }
  check('short: 400 generated labels — always a prefix of whole words, never over the limit unless one word', bad, 0);
}
check('region name: never cut — "Budowa materii i jej przemiany" in two lines, every word kept, "i" never ends a line', SH.wrapName('Budowa materii i jej przemiany'), ['Budowa materii', 'i jej przemiany']);
check('region name: short names stay one line; one long word gets its own line', [SH.wrapName('Gazy'), SH.wrapName('Elektrochemiczność roztworów')], [['Gazy'], ['Elektrochemiczność', 'roztworów']]);
{
  let bad = 0;
  for (const n of ['Związki nieorganiczne', 'Woda i roztwory wodne', 'Wodorotlenki, kwasy i zasady w praktyce laboratoryjnej', 'A']) {
    const l = SH.wrapName(n);
    if (l.join(' ') !== n.replace(/\s+/g, ' ') || l.some((x) => x.length > SH.NAME_LINE && x.includes(' '))) bad += 1;
  }
  check('region name: lines join back to the full name, none longer than the line unless one word', bad, 0);
}

/* -- 2. Hints ------------------------------------------------------------------------------------------------------------------ */
{
  const h = H.readMapHints({ regions: [{ name: 'A', towers: ['p1'] }, { name: 'empty' }], short: [{ of: 'p1', name: 'Eins' }], at: [{ of: 'ws1', tower: 'p2' }] });
  check('hints: read (an empty region dropped)', [h.regions.length, h.regions[0].name, h.short.get('p1'), h.at.get('ws1')], [1, 'A', 'Eins', 'p2']);
  check('hints: unknown keys named, known ones silent', H.mapHintsProblems({ regions: [{ name: 'A', towers: [], colour: 'red' }], extra: 1, short: [], at: [] }).map((p) => `${p.where}.${p.key}`), ['mapHints.extra', 'mapHints.regions[0].colour']);
  check('hints: a complete example has no problems', H.mapHintsProblems({ regions: [{ name: 'A', towers: ['@a'], areas: ['@b'], regions: [{ name: 'A1', towers: ['@c'] }] }], short: [{ of: '@a', name: 'A' }], at: [{ of: '@ws', tower: '@a' }] }), []);
  const n = H.readMapHints({ regions: [{ name: 'Nieorg', areas: ['top'], regions: [{ name: 'Gazy', towers: ['p1', 'p2'] }, { name: 'Woda', regions: [{ name: 'Roztwory', towers: ['p3'] }] }] }] });
  check('hints: nested regions read (a region with only sub-regions kept)', [n.regions[0].regions.length, n.regions[0].regions[1].name, n.regions[0].regions[1].regions[0].towers], [2, 'Woda', ['p3']]);
  check('hints: unknown keys inside nested regions named with their path', H.mapHintsProblems({ regions: [{ name: 'A', regions: [{ name: 'B', colour: 1, regions: [{ name: 'C', x: 2 }] }] }] }).map((p) => `${p.where}.${p.key}`),
    ['mapHints.regions[0].regions[0].colour', 'mapHints.regions[0].regions[0].regions[0].x']);
}

/* -- Helpers ------------------------------------------------------------------------------------------------------------------- */
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const inputOf = (world, part = () => undefined, hints = H.NO_HINTS) => RG.rgInputOf(world, part, hints);
const cellsOf = (map, key) => { const lv = map.nodes.get(key).level; return map.cells.filter((c) => c.path[lv] === key); };
const isContiguous = (cells) => {
  const set = new Set(cells.map((c) => `${c.q},${c.r}`));
  const seen = new Set();
  const stack = cells.length === 0 ? [] : [`${cells[0].q},${cells[0].r}`];
  while (stack.length > 0) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const [q, rr] = id.split(',').map(Number);
    for (const [dq, dr] of DIRS) { const n = `${q + dq},${rr + dr}`; if (set.has(n) && !seen.has(n)) stack.push(n); }
  }
  return seen.size === set.size;
};
/* Every region of every level contiguous and inside its parent. */
const landBad = (map) => [...map.nodes.values()].filter((n) => {
  const cs = cellsOf(map, n.key);
  if (!isContiguous(cs)) return true;
  if (n.parent !== null) { const lv = map.nodes.get(n.parent).level; if (cs.some((c) => c.path[lv] !== n.parent)) return true; }
  return false;
}).map((n) => n.key);
const levelsOf = (map) => {
  const out = [];
  const walk = (key) => { const kids = key === null ? map.regions.map((r) => r.key) : map.nodes.get(key).children; if (kids.length > 0) out.push([key, kids.length]); for (const k of kids) walk(k); };
  walk(null);
  return out;
};
const leaves = (map) => [...map.nodes.values()].filter((n) => n.children.length === 0);
const generated = (places, seed = 7) => G.readWorld(F.generatedWorld({ places, stories: Math.max(4, Math.round(places / 25)), seed }));
const cellOfXY = (x, y) => RG.cellAt(x, y);

/* -- 3./4./5. A generated world of 250 towers ------------------------------------------------------------------------------- */
const w250 = generated(250);
const m250 = RG.regionMapOf(inputOf(w250));
{
  const all = m250.regions.flatMap((r) => r.towers);
  check('regions (250): every tower in exactly one top region', [all.length, new Set(all).size, w250.places.size], [250, 250, 250]);
  const leafTowers = leaves(m250).flatMap((n) => n.towers);
  check('regions (250): every tower in exactly one deepest region', [leafTowers.length, new Set(leafTowers).size], [250, 250]);
  check('regions (250): source = proposal', m250.sources, ['proposal']);
  const lv = levelsOf(m250);
  truth('levels (250): every level shows 3–8 parts (a world without hierarchy: split by prerequisites)', lv.every(([, n]) => n >= 3 && n <= RG.PARTS_MAX), lv.map(([k, n]) => `${k ?? 'world'}:${n}`).join(' '));
  const ls = leaves(m250).map((n) => n.towers.length);
  truth('levels (250): towers appear only where a level holds at most 20 (15 when the world has its own hierarchy)', ls.every((n) => n <= RG.LEAF_SOFT), `leaf sizes ${Math.min(...ls)}–${Math.max(...ls)}, ${ls.length} leaves`);
  console.log(`info levels (250): ${m250.regions.length} top regions, depth ${Math.max(...[...m250.nodes.values()].map((n) => n.level)) + 1}, leaves ${ls.join(',')}`);
  check('land (250): every region of every level one contiguous area inside its parent', landBad(m250), []);
  const lacking = leaves(m250).filter((n) => cellsOf(m250, n.key).length < n.towers.length).map((n) => n.key);
  check('land (250): every deepest region has at least as many cells as towers', lacking, []);
  const at = new Map();
  let wrong = 0;
  for (const t of m250.towers.values()) {
    const id = `${t.q},${t.r}`;
    at.set(id, (at.get(id) ?? 0) + 1);
    if (cellOfXY(t.x, t.y) !== id || !m250.cells.some((c) => `${c.q},${c.r}` === id && c.path[c.path.length - 1] === t.leaf)) wrong += 1;
  }
  check('land (250): each tower\'s slot on its own cell, inside its deepest region (the island places the tower itself freely: app-wm-spacing-check)', [[...at.values()].filter((n) => n > 1).length, wrong], [0, 0]);

  /* Roles (in the deepest regions). */
  const towers = [...m250.towers.values()];
  const borderOk = towers.filter((t) => t.role === 'border').every((t) => {
    const p = w250.places.get(t.id);
    return [...p.needs, ...p.builds].some((n) => m250.leafOf.get(n) === t.faces);
  });
  truth('roles: every border tower has a prerequisite edge to the region it faces', borderOk, `${towers.filter((t) => t.role === 'border').length} border towers`);
  let facingGood = 0, facingAll = 0;
  for (const n of leaves(m250)) {
    const mine = towers.filter((t) => t.leaf === n.key);
    for (const t of mine.filter((x) => x.role === 'border')) {
      const f = m250.nodes.get(t.faces).centre;
      const dist = (x) => Math.hypot(x.x - f[0], x.y - f[1]);
      const mean = mine.reduce((s, x) => s + dist(x), 0) / mine.length;
      facingAll += 1;
      if (dist(t) <= mean + 1e-6) facingGood += 1;
    }
  }
  truth('roles: border towers stand on the side facing their region (≥ 80 % nearer than their region\'s average)', facingGood >= 0.8 * facingAll, `${facingGood}/${facingAll}`);
  truth('roles: edge towers are needed by nobody', towers.filter((t) => t.role === 'edge').every((t) => w250.places.get(t.id).builds.length === 0), `${towers.filter((t) => t.role === 'edge').length} edge towers`);
  const nearest = [...m250.regions].sort((a, b) => Math.hypot(...a.centre) - Math.hypot(...b.centre))[0];
  const outW = (k) => { let n = 0; for (const p of w250.places.values()) for (const x of p.needs) if (m250.regionOf.get(x) === k && m250.regionOf.get(p.id) !== k) n += 1; return n; };
  const most = [...m250.regions].sort((a, b) => outW(b.key) - outW(a.key))[0];
  const touchesStart = (k) => m250.cells.some((c) => c.path[0] === k && Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)) <= 2);
  truth('order: the region most others build on borders Start', touchesStart(most.key), `${most.key}; nearest centre ${nearest.key}`);
  check('stats: inside share in 0..1, pulling towers named for every region below 80 %', [...m250.nodes.values()].filter((r) => r.inside < 0 || r.inside > 1 || (RG.leaky(r) && r.pulling.length === 0)).map((r) => r.key), []);
}

/* -- 6. Determinism and stability -------------------------------------------------------------------------------------------- */
const pack = (m) => JSON.stringify([...m.towers.values()].map((t) => [t.id, t.leaf, Math.round(t.x), Math.round(t.y), t.role]));
check('determinism: the same world twice → the identical layout', pack(RG.regionMapOf(inputOf(generated(250)))) === pack(m250), true);
{
  const base = F.generatedWorld({ places: 250, stories: 10, seed: 7 });
  const extra = ['p40', 'p120', 'p200'].map((need, i) => ({ id: `extra${i}`, kinds: ['topic'], label: `Dodatek ${i}`, refs: [{ field: 'wymaga', to: need, prerequisite: 'up' }] }));
  const cards = extra.map((e) => ({ key: `q/${e.id}`, question: `q/${e.id}`, about: [e.id] }));
  const more = G.readWorld({ ...base, entries: [...base.entries, ...extra, ...cards.map((c) => ({ id: c.question, kinds: ['question'], label: c.question, refs: [] }))], cards: [...base.cards, ...cards] });
  const m2 = RG.regionMapOf(inputOf(more));
  let moved = 0, far = 0, topChanged = 0;
  for (const [id, a] of m250.towers) {
    const b = m2.towers.get(id);
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 1) moved += 1;
    if (d > 28 * 4) far += 1;
    const firstA = m250.nodes.get(a.region).towers[0];
    if (m2.regionOf.get(firstA) !== m2.regionOf.get(id)) topChanged += 1;
  }
  console.log(`info stability: +3 towers → ${moved}/250 towers moved at all, ${far}/250 moved more than 4 cells, ${topChanged}/250 changed top-region company`);
  truth('stability: adding 3 towers moves at most 25 % of the towers further than 4 cells', far <= 62, `${far} far`);
  truth('stability: adding 3 towers changes the top-region company of at most 5 % of the towers', topChanged <= 12, `${topChanged}`);
}

/* -- Sources: part, area, hint, nested hints, structure-up hierarchy --------------------------------------------------------- */
{
  const w = generated(120, 11);
  const partOf = (id) => (Number(id.slice(1)) < 60 ? 'Teil A' : 'Teil B');
  const mp = RG.regionMapOf(inputOf(w, partOf));
  check('source: two parts → two regions named after them', [mp.sources, mp.regions.map((r) => r.name).sort()], [['part'], ['Teil A', 'Teil B']]);
  const raw = F.generatedWorld({ places: 120, stories: 5, seed: 11 });
  const blocks = [
    { id: 'blk/top1', kinds: ['dzial'], label: 'Dział pierwszy', refs: [] },
    { id: 'blk/top2', kinds: ['dzial'], label: 'Dział drugi', refs: [] },
    { id: 'blk/sub1', kinds: ['dzial'], label: 'Rozdział', refs: [{ field: 'w', to: 'blk/top1', part: 'up' }] }
  ];
  const entries = raw.entries.map((e) => (/^p\d+$/.test(e.id) ? { ...e, refs: [...e.refs, { field: 'w', to: Number(e.id.slice(1)) < 40 ? 'blk/sub1' : Number(e.id.slice(1)) < 70 ? 'blk/top1' : 'blk/top2', part: 'up' }] } : e));
  const wa = G.readWorld({ ...raw, entries: [...entries, ...blocks] });
  const ma = RG.regionMapOf(inputOf(wa));
  check('source: top-level areas (a nested block counts for its top) → two regions', [ma.sources, ma.regions.map((r) => [r.name, r.towers.length]).sort()], [['area'], [['Dział drugi', 50], ['Dział pierwszy', 70]]]);
  const top1 = ma.regions.find((r) => r.name === 'Dział pierwszy');
  truth('nesting: inside "Dział pierwszy" the next block level ("Rozdział") is a part', top1.children.some((k) => ma.nodes.get(k).name === 'Rozdział'), top1.children.map((k) => ma.nodes.get(k).name ?? k).join(', '));
  const hints = H.readMapHints({ regions: [{ name: 'Moje', towers: ['p1', 'p2', 'p3'] }] });
  const mh = RG.regionMapOf(inputOf(w, partOf, hints));
  check('source: a hint wins over the part (its towers form the first region)', [mh.sources, [...(mh.regions.find((r) => r.name === 'Moje')?.towers ?? [])].sort()], [['hint', 'part'], ['p1', 'p2', 'p3']]);
  const ha = RG.regionMapOf(inputOf(wa, () => undefined, H.readMapHints({ regions: [{ name: 'Przez dział', areas: ['blk/top1'] }] })));
  { const got = new Set(ha.regions.find((r) => r.name === 'Przez dział')?.towers ?? []); check('source: a hint per area takes all 70 towers below it (also of nested blocks)', [...wa.places.keys()].filter((id) => Number(id.slice(1)) < 70).every((id) => got.has(id)), true); }
  check('land: part/area/hint maps are contiguous at every level', [landBad(mp), landBad(ma), landBad(mh)], [[], [], []]);
  /* 2026-12-19 — regions are thematic groups: prerequisites cross them both ways; the order of the list is only a tie-break hint. */
  {
    const ids = [...w.places.keys()];
    const even = ids.filter((id) => Number(id.slice(1)) % 2 === 0), odd = ids.filter((id) => Number(id.slice(1)) % 2 === 1);
    const both = (a, b) => [...w.places.values()].some((p) => a.includes(p.id) && p.needs.some((n) => b.includes(n)));
    const mutual = (list) => RG.regionMapOf(inputOf(w, () => undefined, H.readMapHints({ regions: list })));
    const r1 = mutual([{ name: 'Gerade', towers: even }, { name: 'Ungerade', towers: odd }]);
    const r2 = mutual([{ name: 'Ungerade', towers: odd }, { name: 'Gerade', towers: even }]);
    const members = (m) => m.regions.map((r) => `${r.name}:${[...r.towers].sort().join(',')}`).sort();
    const placedOnce = (m) => { const all = m.regions.flatMap((r) => r.towers); return all.length === ids.length && new Set(all).size === ids.length && m.towers.size === ids.length; };
    check('regions needing each other both ways: the world really has such prerequisites', [both(even, odd), both(odd, even)], [true, true]);
    check('regions needing each other both ways: laid out in either list order — every tower once, land contiguous, same members',
      [placedOnce(r1), placedOnce(r2), landBad(r1), landBad(r2), JSON.stringify(members(r1)) === JSON.stringify(members(r2))], [true, true, [], [], true]);
    check('regions needing each other both ways: no map check reports it', CK.viewChecks({ isTower: (id) => w.places.has(id), needs: (id) => w.places.get(id)?.needs ?? [], hints: H.readMapHints({ regions: [{ name: 'G', towers: even }, { name: 'U', towers: odd }] }) }).map((x) => x.code).filter((c) => c.startsWith('region')), []);
  }

  /* Nested hints: the deepest listing wins. */
  const nh = H.readMapHints({ regions: [
    { name: 'Góra', towers: ['p5'], regions: [{ name: 'Dół A', towers: ['p5', 'p6', 'p7'] }, { name: 'Dół B', towers: ['p8', 'p9'], regions: [{ name: 'Najgłębiej', towers: ['p9'] }] }] },
    { name: 'Druga', towers: ['p10', 'p11', 'p12'] }
  ] });
  const mn = RG.regionMapOf(inputOf(w, () => undefined, nh));
  const nameOfLeaf = (id) => mn.nodes.get(mn.leafOf.get(id))?.name;
  const pathNames = (id) => { const out = []; let k = mn.leafOf.get(id); while (k !== null && k !== undefined) { out.unshift(mn.nodes.get(k).name); k = mn.nodes.get(k).parent; } return out; };
  check('nested hints: p5 listed at the top and in "Dół A" → "Dół A" (deepest wins); p9 → "Najgłębiej"; p8 → "Dół B"', [nameOfLeaf('p5'), pathNames('p9'), nameOfLeaf('p8')], ['Dół A', ['Góra', 'Dół B', 'Najgłębiej'], 'Dół B']);
  check('nested hints: the map is contiguous at every level', landBad(mn), []);
}
/* The "structure": "up" hierarchy (an area kind like Chemia's "Dziedzina"): two top fields, the first with 6 sub-fields. */
const structureWorld = () => {
  const raw = F.generatedWorld({ places: 180, stories: 6, seed: 5 });
  const subs = ['Gazy', 'Woda i roztwory', 'Wodorotlenki i kwasy', 'Sole', 'Tlenki', 'Węgiel i skały'];
  const areas = [
    { id: 'dz/nieorg', kinds: ['dziedzina'], label: 'Związki nieorganiczne', refs: [] },
    { id: 'dz/org', kinds: ['dziedzina'], label: 'Związki organiczne', refs: [] },
    ...subs.map((name, i) => ({ id: `dz/s${i}`, kinds: ['dziedzina'], label: name, refs: [{ field: 'nad', to: 'dz/nieorg', structure: 'up' }] }))
  ];
  const entries = raw.entries.map((e) => {
    if (!/^p\d+$/.test(e.id)) return e;
    const i = Number(e.id.slice(1));
    const to = i < 120 ? `dz/s${Math.floor(i / 20)}` : 'dz/org';
    return { ...e, refs: [...e.refs, { field: 'dziedzina', to, structure: 'up' }] };
  });
  return G.readWorld({ ...raw, entries: [...entries, ...areas] });
};
{
  const ws = structureWorld();
  const ms = RG.regionMapOf(inputOf(ws));
  check('structure-up: two top fields become the top regions', [ms.sources, ms.regions.map((r) => r.name).sort()], [['area'], ['Związki nieorganiczne', 'Związki organiczne']]);
  const nie = ms.regions.find((r) => r.name === 'Związki nieorganiczne');
  check('structure-up: "Związki nieorganiczne" shows its 6 sub-fields as parts', nie.children.map((k) => ms.nodes.get(k).name).sort(), ['Gazy', 'Sole', 'Tlenki', 'Woda i roztwory', 'Wodorotlenki i kwasy', 'Węgiel i skały']);
  const lv = levelsOf(ms);
  truth('structure-up: every level shows 2–8 parts', lv.every(([, n]) => n >= 2 && n <= 8), lv.map(([k, n]) => `${k ?? 'world'}:${n}`).join(' '));
  truth('structure-up: towers only where a level holds at most 20', leaves(ms).every((n) => n.towers.length <= RG.LEAF_SOFT), leaves(ms).map((n) => n.towers.length).join(','));
  check('structure-up: contiguous at every level', landBad(ms), []);
  /* The prerequisite field also says "structure": "up" between towers — it never makes an area. */
  truth('structure-up: tower → tower references are not areas', [...inputOf(ws).towers].every((t) => t.areas.every((a) => !ws.places.has(a))), '');
}
check('small worlds: 12 towers → one region with its towers; 18 towers → still one screen of towers (no hierarchy, at most 20)', [12, 18].map((n) => { const m = RG.regionMapOf(inputOf(generated(n, 3))); return [m.regions.length, m.regions[0].children.length]; }), [[1, 0], [1, 0]]);

/* -- 7. Lines -------------------------------------------------------------------------------------------------------------------- */
{
  for (const at of [null, m250.regions[0].key]) {
    const cons = RG.connectorsAt(m250, at);
    const parts = RG.partsAt(m250, at);
    const partOf = new Map(parts.flatMap((p) => p.towers.map((id) => [id, p.key])));
    const want = new Map();
    for (const p of w250.places.values()) for (const n of p.needs) {
      const a = partOf.get(n), b = partOf.get(p.id);
      if (a === undefined || b === undefined || a === b) continue;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      want.set(k, (want.get(k) ?? 0) + 1);
    }
    const pairs = cons.map((c) => `${c.a}|${c.b}`);
    check(`connectors (${at ?? 'world'}): one per pair`, pairs.length, new Set(pairs).size);
    truth(`connectors (${at ?? 'world'}): weight = prerequisites crossing between the pair`, cons.every((c) => want.get(`${c.a}|${c.b}`) === c.weight), cons.map((c) => c.weight).join(','));
    /* Only neighbours: the connector stands on a border edge shared by both. */
    const part = new Map(m250.cells.map((c) => [`${c.q},${c.r}`, RG.partOfCell(m250, c, at)]));
    const onBorder = cons.every((c) => {
      const near = [...part.entries()].filter(([id]) => { const [q, r] = id.split(',').map(Number); const [x, y] = [28 * Math.sqrt(3) * (q + r / 2), 42 * r]; return Math.hypot(x - c.x, y - c.y) < 28; }).map(([, p]) => p);
      return near.includes(c.a) && near.includes(c.b);
    });
    truth(`connectors (${at ?? 'world'}): each on the border between its two parts (never into empty space)`, onBorder, `${cons.length} connectors`);
  }
  const lines = L.linesOf(w250, F.generatedWorld({ places: 250, stories: 10, seed: 7 }).flows);
  const stories = LN.storyLines(lines, w250);
  truth('lens stories: every story a line through existing towers', stories.length > 0 && stories.every((l) => l.stops.every((s) => w250.places.has(s.tower))), `${stories.length} lines`);
  const ep = LN.episodeLine({ id: 'e1', name: 'Odcinek', towers: ['p9'], segments: [{ links: { towers: ['p1', '@missing'] } }, { links: { towers: ['p2', 'p1'] } }] }, (r) => (w250.places.has(r) ? r : null));
  check('lens stories: an episode by segments (number marks), unknown refs dropped, no tower twice', ep.stops, [{ tower: 'p1', mark: '1' }, { tower: 'p2', mark: '2' }, { tower: 'p9' }]);
  const ses = LN.sessionLine('s', 'Lekcja', [['p5', 'p6'], ['p6', 'p7']], w250);
  check('lens lesson: items in order, numbered', ses.stops.map((s) => `${s.tower}:${s.mark}`), ['p5:1', 'p6:1', 'p7:2']);
  /* Arcs only between towers of the shown region: lens lines and a chosen tower. */
  const leaf = leaves(m250).sort((a, b) => b.towers.length - a.towers.length)[0];
  const inLeaf = new Set(leaf.towers);
  const outside = [...w250.places.keys()].filter((id) => !inLeaf.has(id));
  const mixed = { id: 'mix', name: 'Mix', kind: 'story', stops: [leaf.towers[0], outside[0], leaf.towers[1], leaf.towers[2], 'unknown', outside[1], leaf.towers[3]].map((tower) => ({ tower })) };
  const lf = SC.lineFocus(mixed, inLeaf);
  check('lens arcs: only between consecutive stops both in the region (no arc to Start, outside or unknown)', lf.arcs, [[leaf.towers[1], leaf.towers[2]]]);
  let badEnds = 0, arcsAll = 0;
  for (const st of stories) for (const n of leaves(m250)) { const s = new Set(n.towers); for (const [a, b] of SC.lineFocus(st, s).arcs) { arcsAll += 1; if (!s.has(a) || !s.has(b)) badEnds += 1; } }
  check(`lens arcs: every story in every region — every end at a tower of that region (${arcsAll} arcs)`, badEnds, 0);
  let towerBad = 0;
  for (const id of leaf.towers) { const f = SC.towerFocus(m250, inLeaf, id, true, new Map(w250.order.map((x, i) => [x, i]))); for (const [a, b] of f.arcs) if (!inLeaf.has(a) || !inLeaf.has(b)) towerBad += 1; for (const x of f.missing) if (!inLeaf.has(x)) towerBad += 1; }
  check('tower arcs: a chosen tower (with "the way here") — arcs and lit towers only inside the region', towerBad, 0);
  const t0 = leaf.towers.find((id) => w250.places.get(id).needs.some((n) => inLeaf.has(n)));
  if (t0 !== undefined) {
    const f = SC.towerFocus(m250, inLeaf, t0, false, new Map());
    const p = w250.places.get(t0);
    check('tower arcs: exactly its direct prerequisites and dependents inside the region', f.arcs.map((x) => x.join('>')).sort(), [...p.needs.filter((n) => inLeaf.has(n)).map((n) => `${n}>${t0}`), ...p.builds.filter((b) => inLeaf.has(b)).map((b) => `${t0}>${b}`)].sort());
  }
}

/* -- 8. ONE ISLAND (round 3): fixed places, one camera, the classic heights and discs ----------------------------------------- */
const HOME = '~home';
const ink = { land: [214, 205, 170], surface: [255, 255, 255], ink: [26, 24, 21], lit: [176, 120, 0], casing: [255, 255, 255], goal: [47, 127, 208], dark: false, floor: [243, 240, 234] };
globalThis.Path2D = class { moveTo() {} lineTo() {} };
/* A canvas that draws nothing and measures text as 7 px per character. */
const fakeCtx = () => {
  const o = { measureText: (s) => ({ width: String(s).length * 7 }) };
  return new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? (t[k] = () => undefined) : undefined), set: (t, k, v) => { t[k] = v; return true; } });
};
const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const segDist = (px, py, ax, ay, bx, by) => { const l2 = (bx - ax) ** 2 + (by - ay) ** 2; const k = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)); return Math.hypot(px - (ax + (bx - ax) * k), py - (ay + (by - ay) * k)); };
const lineDist = (x, y, pts) => { let d = Infinity; for (let i = 2; i < pts.length; i += 2) d = Math.min(d, segDist(x, y, pts[i - 2], pts[i - 1], pts[i], pts[i + 1])); return d; };
const inRings = (x, y, rings) => { let inside = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) inside = !inside; } return inside; };
const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };

const flows250 = F.generatedWorld({ places: 250, stories: 10, seed: 7 }).flows;
const lines250 = L.linesOf(w250, flows250);
const learner250 = F.fakeLearner({ knowness: Object.fromEntries([...w250.cards.keys()].slice(0, 500).map((k, i) => [k, i % 5 === 0 ? 0.6 : 3])) });
const state250 = S.stateOf(w250, lines250, learner250, { levels: 3, knownShare: 0.8 });
const ids250 = [...w250.places.keys()];
const needs250 = (id) => w250.places.get(id)?.needs ?? [];
const builds250 = (() => { const m = new Map(); for (const p of w250.places.values()) for (const n of p.needs) { if (!m.has(n)) m.set(n, []); m.get(n).push(p.id); } return (id) => m.get(id) ?? []; })();
/* The layers through the layer model (`rgLayers.ts`): two episodes sharing a stretch (one from the edge), three labs, a question
   path, a lesson; a required tower and a needed tower the learner has not conquered. */
const conq250 = (id) => state250.places.get(id)?.conquered === true;
const notConq = ids250.filter((id) => !conq250(id) && !['p3', 'p4', 'p20', 'p200', 'p10', 'p11', 'p12'].includes(id));
const layerIn250 = {
  hints: H.readMapHints({
    stories: [{ of: 'ep1', question: 'Dlaczego czajnik kamienieje?', colour: '#c0392b', start: 'edge', required: [notConq[0]], refreshed: ['p20'], story: ['p4'] }],
    labs: [{ of: 'ws1', needs: [notConq[1], 'p10'], uses: ['p11', 'p12'], open: 'all', method: 'Miareczkowanie' }],
    at: [{ of: 'ws2', tower: 'p90' }]
  }),
  isTower: (id) => w250.places.has(id), needs: (id) => w250.places.get(id)?.needs ?? [],
  episodes: [
    { id: 'ep1', name: 'Odcinek 1', parts: [{ id: 's1', name: 'Początek', towers: ['p3', 'p4'] }, { id: 's2', name: 'Dalej', towers: ['p20'] }], checkpoints: [{ id: 'c1', after: 's1' }], towers: [] },
    { id: 'ep2', name: 'Odcinek 2', parts: [{ id: 't1', name: 'Jedyna', towers: ['p3', 'p4', 'p200', 'p201'] }], checkpoints: [], towers: [] }
  ],
  labs: [
    { id: 'ws1', name: 'Lab 1', towers: ['p10', 'p11', 'p12'], review: [], methods: [] },
    { id: 'ws2', name: 'Lab 2', towers: ['p60', 'p90'], review: ['p60'], methods: [] },
    { id: 'ws3', name: 'Lab 3', towers: ['p140'], review: [], methods: [] }
  ],
  lessons: [{ id: 'les1', name: 'Lekcja', items: [{ id: 'i1', label: 'Wstęp', towers: ['p70', 'p71'] }, { id: 'i2', label: 'Dalej', towers: ['p72', 'p150'] }] }]
};
const layers250 = LY.layersOf({ ...layerIn250, conquered: conq250 });
const anchors250 = V.islandAnchors(LY.layersOf(layerIn250));
const edgeIds = new Set(anchors250.filter((a) => a.edge === true).map((a) => a.id));
const builds0 = IS.islandBuilds();
const isl = IS.islandOf(w250, lines250, inputOf(w250), anchors250);
{
  const again = IS.islandOf(generated(250), L.linesOf(generated(250), flows250), inputOf(generated(250)), anchors250.map((a) => ({ ...a })));
  check('cache: the same inputs (new but equal objects) → the cached island, built once', [again === isl, IS.islandBuilds() - builds0], [true, 1]);
  const other = IS.islandOf(w250, L.linesOf(w250, flows250.slice(1)), inputOf(w250), anchors250);
  check('cache: other flows → another hash, built again', [other.hash !== isl.hash, IS.islandBuilds() - builds0], [true, 2]);
  IS.islandOf(w250, lines250, inputOf(w250), anchors250);
  check('cache: back to the first inputs → no build (a learner\'s state is no input)', IS.islandBuilds() - builds0, 2);
  const fresh = IS.islandFresh(w250, lines250, inputOf(w250), anchors250);
  const posJson = (i) => JSON.stringify([...i.pos].map(([k, v]) => [k, v[0], v[1]]));
  check('determinism: built again past the cache → the same hash, places, anchors, borders', [fresh.hash === isl.hash, posJson(fresh) === posJson(isl), JSON.stringify([...fresh.anchors]) === JSON.stringify([...isl.anchors]), JSON.stringify(fresh.edges) === JSON.stringify(isl.edges)], [true, true, true, true]);
}

/* The view's scene and layer for many choices: positions never change, only strength and fading. */
const hue = (k) => [40 + (V.topIndexOf(isl.map).get(k) ?? 0) * 20, 120, 200];
const topIx = V.topIndexOf(isl.map);
const baseScene = SN.sceneOf(w250, lines250, state250, isl.geometry, { placeColour: (id) => hue(id), lineColour: new Map(), fallback: [9, 9, 9] });
const ext = V.islandExtent(isl);
const looksOf = (id) => LN.towerLook(state250.places.get(id), 0);
const layerFor = (o) => V.regionLayerOf({
  island: isl, lines: lines250, at: o.at ?? null, tower: o.tower ?? null, lens: o.lens ?? 'map', activeLine: o.line ?? null, isFlow: o.flow === true, stageSet: o.stage ?? null,
  topIndex: topIx, hue, order: new Map(w250.order.map((x, i) => [x, i])),
  progress: (key) => LN.regionProgress(isl.map.nodes.get(key).towers, looksOf, (id) => state250.places.get(id)?.conquered === true),
  regionName: (key) => SH.wrapName(isl.map.nodes.get(key).name ?? `Region ${key}`), sub: (x) => `${x.pct} %`, anchorName: (id) => id, look: looksOf, ready: o.ready ?? (() => false), ...(o.chain === true ? { needsOf: needs250, buildsOf: builds250, begun: () => false } : {}),
  layers: o.layers === false ? null : layers250, item: o.item ?? null, conquered: conq250, ...(o.today === undefined ? {} : { today: o.today })
});
/* Round 4: the top region holding most of an item's towers (where the view moves the focus when an item is opened) — the view's own
   rule (`homeRegionOf`; 2026-12-23: a laboratory's is the top region it stands in). */
const homeOf = (item) => V.homeRegionOf(isl.map, layers250, item);
const leafNodes = leaves(isl.map);
const bigLeaf = [...leafNodes].sort((a, b) => b.towers.length - a.towers.length)[0];
const storyLine = LN.storyLines(lines250, w250)[0];
const choices = [
  { name: 'world' }, ...isl.map.regions.map((r) => ({ name: `region ${r.key}`, at: r.key })), { name: 'leaf', at: bigLeaf.key },
  { name: 'tower', at: bigLeaf.key, tower: bigLeaf.towers[0] }, { name: 'tower far', tower: ids250[200] },
  { name: 'lens story', lens: 'stories', line: storyLine, flow: true }, { name: 'lens stage', lens: 'stage', stage: new Set(ids250.slice(0, 40)) },
  { name: 'item story', lens: 'stories', item: { kind: 'story', id: 'ep1' } }, { name: 'item story 2', lens: 'stories', item: { kind: 'story', id: 'ep2' } },
  { name: 'item lab', item: { kind: 'lab', id: 'ws1' } }, { name: 'item lesson', lens: 'lesson', item: { kind: 'lesson', id: 'les1' } },
  { name: 'item story in a region', at: isl.map.regions[0].key, item: { kind: 'story', id: 'ep1' } }
];
{
  const place = (s) => JSON.stringify(s.places.map((p) => [p.id, p.x, p.y]));
  /* Round 4: each focus level SHOWS other things (symbols, roads, connectors), but every shown thing stands where the island put it. */
  const fixedLayer = (l) => JSON.stringify([l.areas.map((a) => [a.key, a.at, a.rings.length]), l.edges.length]);
  const fromIsland = (l) => l.buildings.every((b) => { const s = isl.anchors.get(b.id); return s !== undefined && s.x === b.x && s.y === b.y; })
    && l.connectors.every((k) => { const s = isl.connectors.find((x) => x.key === k.key); return s !== undefined && s.x === k.x && s.y === k.y; })
    && l.roads.every((r) => isl.roads.some((x) => x.key === r.key && x.points === r.points));
  let fromIsl = 0;
  const ref = { scene: place(V.viewScene(baseScene, isl, ext, lines250, null)), layer: fixedLayer(layerFor({})) };
  let samePlace = 0, sameLayer = 0, sameGround = 0, allTowers = 0;
  const dimmedCounts = [];
  for (const c of choices) {
    const sc = V.viewScene(baseScene, isl, ext, lines250, c.tower ?? null);
    const ly = layerFor(c);
    if (place(sc) === ref.scene) samePlace += 1;
    if (fixedLayer(ly) === ref.layer) sameLayer += 1;
    if (fromIsland(ly)) fromIsl += 1;
    if (sc.ground === isl.ground && sc.extent === ext) sameGround += 1;
    if (sc.places.length === w250.places.size) allTowers += 1;
    dimmedCounts.push(`${c.name}:${ly.dimmed?.size ?? 0}`);
  }
  check(`fixed places: ${choices.length} choices (world, every top region, a leaf, towers, lenses, story/lab/path/lesson chosen) — tower positions identical`, samePlace, choices.length);
  check('fixed places: regions, name anchors and borders identical for every choice', sameLayer, choices.length);
  check('fixed places: the symbols, connectors and roads a level shows are the island\'s own, at the island\'s places, for every choice', fromIsl, choices.length);
  check('one ground: the island\'s ground and extent for every choice (trees never move, never re-planted)', sameGround, choices.length);
  check('always towers: every choice draws all 250 towers (focus only dims, never replaces them with trees)', allTowers, choices.length);
  console.log(`info dimmed per choice: ${dimmedCounts.join(' ')}`);
  check('positions: the scene stands on the island\'s places', baseScene.places.every((p) => p.x === isl.pos.get(p.id)[0] && p.y === isl.pos.get(p.id)[1]), true);
  const r0 = isl.map.regions[0].key, r1 = isl.map.regions[1].key;
  const a = layerFor({ at: r0 }), b = layerFor({ at: r1 });
  check('another region: the same regions, the dimmed set swaps (the focus only changes what is strong)', [a.areas.length === b.areas.length, [...a.dimmed].every((id) => !isl.map.nodes.get(r0).towers.includes(id))], [true, true]);
}

/* Decoration: trees never within a tower's or a building's radius — for every choice the same ground. */
{
  const trees = WI.islandOf(isl.ground).trees;
  let bad = 0;
  for (const [x, y] of trees) {
    for (const [, p] of isl.pos) if (Math.hypot(x - p[0], y - p[1]) < IS.TOWER_R) { bad += 1; break; }
    for (const s of isl.anchors.values()) if (Math.hypot(x - s.x, y - s.y) < IS.BUILDING_R) { bad += 1; break; }
  }
  check(`trees (${trees.length}): none within a tower's or a building's radius`, bad, 0);
}

/* Roads: Start has roads; every end is a tower, Start or a building. */
{
  const startRoads = isl.roads.filter((r) => r.from === HOME).length + [...lines250.sections.values()].filter((s) => s.from === HOME).length;
  truth('Start: has roads (its own to the entry towers, or flows starting there)', startRoads > 0, `${startRoads} roads`);
  const endOk = (id) => isl.pos.has(id) || id === HOME || isl.anchors.has(id);
  /* 2026-12-23 (owner): a laboratory's roads run from every tower it needs to the laboratory (`lab:<lab>:<tower>`). */
  const toOk = (r) => isl.pos.has(r.to) || (r.key.startsWith('lab:') && isl.pos.has(r.from) && isl.anchors.get(r.to)?.kind === 'lab');
  check('roads: every road from Start / a harbour ends at a real tower; a laboratory\'s from a tower it needs to the laboratory', isl.roads.filter((r) => !endOk(r.from) || !toOk(r)).map((r) => r.key), []);
  const sectionEnds = [...lines250.sections.values()].flatMap((s) => [V.endTower(lines250, s.from), V.endTower(lines250, s.to)]).filter((id) => !endOk(id));
  check('roads: every flow section ends (through its junctions) at a tower or Start', [...new Set(sectionEnds)], []);
  check('roads: every routed track has both ends placed', isl.geometry.tracks.filter((t) => isl.geometry.positions[t.a] === undefined || isl.geometry.positions[t.b] === undefined).length, 0);
  const startTo = isl.roads.filter((r) => r.from === HOME).map((r) => r.to);
  truth('Start roads go to entry towers (no prerequisites)', startTo.every((id) => w250.places.get(id).needs.length === 0), startTo.join(','));
  console.log(`info roads: ${isl.geometry.tracks.length} tracks, ${isl.roads.length} extra roads (${startTo.length} from Start), ${isl.geometry.noRoute.length} without a route`);
}

/* Heights and discs: exactly the classic scene's (the same learner → the same pillars). */
{
  const classicG = GE.geometryOf(GE.geometryInputOf(w250, lines250));
  const classic = SN.sceneOf(w250, lines250, state250, classicG, { placeColour: () => [1, 2, 3], lineColour: new Map(), fallback: [0, 0, 0] });
  const fields = (p) => JSON.stringify([p.missing, p.own, p.total, p.conquered, p.levels, p.level, p.discs, p.sat, p.dot, p.due, p.share, p.placed, p.implied, p.perfect, p.knowledge]);
  const cl = new Map(classic.places.map((p) => [p.id, fields(p)]));
  let diff = 0, withDiscs = 0, tall = 0;
  for (const c of [null, bigLeaf.towers[0]]) {
    for (const p of V.viewScene(baseScene, isl, ext, lines250, c).places) { if (cl.get(p.id) !== fields(p)) diff += 1; if (p.discs.length > 0) withDiscs += 1; if (p.missing > 0) tall += 1; }
  }
  check('heights and discs: every tower equal to the classic scene (missing/own/levels/discs/saturation/dots), with and without a chosen tower', diff, 0);
  truth('heights and discs: the fixture learner has towers with discs and with missing cards', withDiscs > 0 && tall > 0, `${withDiscs / 2} with discs, ${tall / 2} with missing cards`);
}

/* Territories: every tower inside its deepest region's area, no border within a pillar's radius. */
{
  let outside = 0, near = 0, minD = Infinity;
  for (const t of isl.map.towers.values()) {
    const [x, y] = isl.pos.get(t.id);
    if (!inRings(x, y, isl.areas.get(t.leaf).rings)) outside += 1;
    for (const e of isl.edges) { const d = lineDist(x, y, e.points); minD = Math.min(minD, d); if (d < IS.TOWER_R) { near += 1; break; } }
  }
  check('territory: every tower inside its deepest region\'s area', outside, 0);
  check(`territory: no border (or coast) within a pillar's radius of a tower (closest ${minD.toFixed(1)}, radius ${IS.TOWER_R})`, near, 0);
}

/* Anchors: buildings inside their region, never on a tower, a name or another building; gates near their first tower. */
{
  const S3 = IS.SCALE * RG.CELL;
  const names = [...isl.areas.values()].map((a) => a.at);
  let bad = [];
  const spots = [...isl.anchors.values()];
  for (const s of spots) {
    /* Owner 2026-12-19: hubs in every world — a thing on a hub stands on one of its hub's slots (the ring), not free. */
    if (s.hub !== undefined) {
      const hb = isl.hubs.get(s.hub);
      if (hb === undefined || !hb.slots.some((x) => x.id === s.id && Math.hypot(x.x - s.x, x.y - s.y) < 0.5)) bad.push(`${s.id}:slot`);
      if ([...isl.pos.values()].some((p) => Math.hypot(p[0] - s.x, p[1] - s.y) < IS.TOWER_R + IS.BUILDING_R)) bad.push(`${s.id}:tower`);
      continue;
    }
    if ([...isl.pos.values()].some((p) => Math.hypot(p[0] - s.x, p[1] - s.y) < IS.TOWER_R + IS.BUILDING_R)) bad.push(`${s.id}:tower`);
    if (spots.some((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 2 * IS.BUILDING_R)) bad.push(`${s.id}:building`);
    if (s.form === 'building' && names.some((n) => Math.hypot(n[0] - s.x, n[1] - s.y) < S3 * 0.9)) bad.push(`${s.id}:name`);
    if (s.form === 'building' && s.leaf !== null && !inRings(s.x, s.y, isl.areas.get(s.leaf).rings)) bad.push(`${s.id}:outside`);
    if (s.form !== 'building' && s.tower !== null && !edgeIds.has(s.id)) { const p = isl.pos.get(s.tower); if (Math.hypot(p[0] - s.x, p[1] - s.y) > S3 * 3.5) bad.push(`${s.id}:far`); }
  }
  check(`anchors: every layer anchor placed (${anchors250.length} of ${anchors250.length}, from the layer model)`, spots.length, anchors250.length);
  check('anchors: things on a hub stand on its slots, off towers; free buildings inside their region, off towers, names and each other; gates/harbours next to their first tower', bad, []);
  check('anchors: "at" decides the building\'s tower; labs/lessons are buildings, stories/paths gates or harbours', [isl.anchors.get('ws2').tower, spots.every((s) => (s.kind === 'lab' || s.kind === 'lesson') === (s.form === 'building'))], ['p90', true]);
  console.log(`info anchors: ${spots.map((s) => `${s.id}=${s.form}@${s.tower}`).join(' ')}`);
}

/* Labels on a screen: region names never overlap; at most five tower names, never on a region name or a building. */
const camAt = (cx, cy, s) => CAM.viewOf({ cx, cy, s, rot: -20, fore: Math.sin((50 * Math.PI) / 180) }, 390, 520);
{
  const ctx = fakeCtx();
  let overlapNames = 0, overlapTower = 0, maxTower = 0, maxTowerL1 = 0, shownLevels = [];
  const leafAt = isl.areas.get(bigLeaf.key).at;
  const ep1At = isl.pos.get(layers250.stories[0].stations[0].tower);
  for (const [cx, cy, item] of [[ext.cx, ext.cy, null], [...leafAt, null], [...ep1At, { kind: 'story', id: 'ep1' }], [...ep1At, { kind: 'lab', id: 'ws1' }]]) for (const s of [0.08, 0.15, 0.3, 0.6, 1.2, 2]) {
    const v = camAt(cx, cy, s);
    const layer = layerFor({ at: s >= 0.6 && item === null ? bigLeaf.key : item === null ? null : homeOf(item), item });
    const names = RD.planNames(ctx, v, layer, 390, 520);
    const shownArea = new Map(layer.areas.map((a) => [a.key, RD.nameShown(a, v.s)]));
    /* As `WorldPillars` draws them: the layer's marks, and the laboratories from their stage (`labMark.ts`; drawMarks skips them). */
    const bld = [...RD.drawMarks(ctx, v, layer, shownArea, ink, 390, 520), ...LM.drawLabMarks(ctx, v, layer.buildings.filter((b) => b.kind === 'lab'), undefined, ink, 390, 520)];
    for (let i = 0; i < names.length; i += 1) for (let j = i + 1; j < names.length; j += 1) if (meets(names[i].box, names[j].box)) overlapNames += 1;
    const cands = [];
    for (const [id, p] of isl.pos) { const [x, y] = CAM.toScr(v, p[0], p[1], 20); if (layer.nameable.has(id) && x > 0 && y > 0 && x < 390 && y < 520 && 28 * s >= 12) cands.push({ id, box: [x - 30, y - 9, x + 30, y + 9] }); }
    const stopB = RD.stopBoxes(v, layer);
    const kept = RD.towerNameSet(cands, layer.namePrio, layer.nameBudget, [...names.map((n) => n.box), ...bld.map((b) => b.box), ...stopB], [195, 260]);
    maxTower = Math.max(maxTower, kept.size);
    if (layer.level < 2) maxTowerL1 = Math.max(maxTowerL1, kept.size);
    const keptBoxes = cands.filter((c) => kept.has(c.id)).map((c) => c.box);
    for (let i = 0; i < keptBoxes.length; i += 1) { if ([...names.map((n) => n.box), ...bld.map((b) => b.box), ...stopB].some((b) => meets(b, keptBoxes[i]))) overlapTower += 1; for (let j = i + 1; j < keptBoxes.length; j += 1) if (meets(keptBoxes[i], keptBoxes[j])) overlapTower += 1; }
    shownLevels.push(`${s}:${names.length}n/${kept.size}t`);
  }
  check('labels: region names never overlap each other (24 cameras, far to near, with and without a chosen story/lab)', overlapNames, 0);
  check('labels: tower names never overlap each other, a region name, a building, a harbour/signpost or a role badge', overlapTower, 0);
  truth('labels: at most five tower names per screen at levels 0–1 (only the important ones), at most 12 in a region of towers', maxTowerL1 <= 5 && maxTower <= 12, `max ${maxTowerL1} / ${maxTower}`);
  console.log(`info labels per camera (zoom: region names / tower names): ${shownLevels.join(' ')}`);
  /* Level of detail is continuous: a name fades in and out, never jumps (no zoom step changes it by more than 0.35). */
  let jump = 0;
  for (const a of isl.areas.values()) for (let s = 0.05; s < 3; s *= 1.08) if (Math.abs(RD.nameShown(a, s * 1.08) - RD.nameShown(a, s)) > 0.35) jump += 1;
  check('level of detail: region names fade continuously with the zoom (no jump)', jump, 0);
}

/* -- 8b. Layers as places and routes (round 3, phase 2) ---------------------------------------------------------------------- */
{
  /* A route point is a tower, an anchor, or (owner 2026-12-19: hubs everywhere; a story crossing regions runs hub to hub) a hub. */
  const real = (x, y) => [...isl.pos.values()].some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.5) || [...isl.anchors.values()].some((s) => Math.hypot(s.x - x, s.y - y) < 0.5) || [...isl.hubs.values()].some((h) => Math.hypot(h.x - x, h.y - y) < 0.5);
  const all = [null, { kind: 'story', id: 'ep1' }, { kind: 'lab', id: 'ws1' }, { kind: 'lesson', id: 'les1' }];
  /* 2026-12-25 (PATHS.md §5): a route is a gentle curve between its places, bundled with the others — it starts at its anchor, ends at a
     real tower or hub, and every tower of its stations lies on its line (the points between are the curve's and the trunks'). */
  let routes = 0, badEnds = [];
  for (const item of all) for (const rt of layerFor({ item, at: item === null ? homeOf({ kind: 'story', id: 'ep1' }) : homeOf(item) }).routes) {
    routes += 1;
    const n = rt.points.length / 2;
    if (n < 2) badEnds.push(`${rt.id}:short`);
    if (!real(rt.points[2 * n - 2], rt.points[2 * n - 1])) badEnds.push(`${rt.id}:end`);
    const spot = isl.anchors.get(rt.id);
    if (spot === undefined || spot.x !== rt.points[0] || spot.y !== rt.points[1]) badEnds.push(`${rt.id}:start`);
    for (const stn of layers250.stories.find((s) => s.id === rt.id)?.stations ?? []) { const p = isl.pos.get(stn.tower); if (p !== undefined && lineDist(p[0], p[1], rt.points) > 1) badEnds.push(`${rt.id}:off:${stn.tower}`); }
  }
  check(`routes: every route (stories, the chosen lesson — ${routes} drawn over 4 choices) starts at its harbour/gate/building, ends at a real tower or hub, and runs through every tower of its stations`, [...new Set(badEnds)], []);
  const hEp = homeOf({ kind: 'story', id: 'ep1' });
  const quiet = layerFor({ at: hEp });
  const through = (id) => V.itemTowers(layers250, { kind: 'story', id }).some((t) => isl.map.nodes.get(hEp).towers.includes(t));
  /* 2026-12-26 (owner: "these paths connected to a story are visible … I hadn't selected a story") — only a chosen story draws its line. */
  check('routes: none at the island, none in a focused region (stories pass it, none is chosen)', [layerFor({}).routes.length, quiet.routes.length, ['ep1', 'ep2'].some(through)], [0, 0, true]);
  check('routes: choosing an item makes only its route strong; a lesson a full line', [
    layerFor({ at: hEp, item: { kind: 'story', id: 'ep1' } }).routes.filter((r) => r.strong).map((r) => r.id),
    layerFor({ at: homeOf({ kind: 'lesson', id: 'les1' }), item: { kind: 'lesson', id: 'les1' } }).routes.filter((r) => r.kind === 'lesson').map((r) => r.strong)
  ], [['ep1'], [true]]);
  check('routes: today\'s lesson (a writer marked it) is strong while nothing is chosen', layerFor({ at: hEp, today: 'ep1' }).routes.filter((r) => r.strong).map((r) => r.id), ['ep1']);
  /* 2026-12-25 (owner, map-decisions "not open yet"): which stories and laboratories are closed; a closed story's start sign only where it has no other sign here. */
  const LC = layerFor({ at: hEp });
  const wantClosed = [...layers250.stories.filter((s) => LY.storyWaits(s) !== null).map((s) => s.id), ...layers250.labs.filter((l) => !l.open).map((l) => l.id)].sort();
  const signedHere = new Set([...LC.buildings.map((b) => b.id), ...LC.routes.filter((r) => r.sign).map((r) => r.id)]);
  check('closed: the layer names the stories and laboratories not open yet (none when nobody learns); a story\'s start sign only where it has no other sign here', [[...LC.closed].sort(), V.closedOf(layers250, true).size, (LC.startSigns ?? []).every((sg) => !signedHere.has(sg.id) && layers250.stories.some((s) => s.id === sg.id))], [wantClosed, 0, true]);
  const ctxC = fakeCtx();
  const vC = camAt(ext.cx, ext.cy, 0.8), marksC = RD.drawMarks(ctxC, vC, { ...LC, closed: new Set(LC.buildings.map((b) => b.id)) }, new Map(), ink, 390, 520);
  check('closed: drawing the marks with every symbol closed still answers a tap on each (the lock is drawn beside, never instead)', marksC.map((m) => m.id).join(), RD.drawMarks(ctxC, vC, LC, new Map(), ink, 390, 520).map((m) => m.id).join());
  /* Round 4: one route kind — a class session read as a story; a "stories" hint may name it (colour, question, roles). */
  const rawU = { stories: [{ of: 'les1', question: 'Skąd lekcja?', colour: '#123456', required: ['p60'] }] };
  const uni = LY.routesInput({ ...layerIn250, hints: H.readMapHints(rawU) });
  const uniL = LY.layersOf({ ...uni.input, conquered: conq250 });
  const les = uniL.stories.find((s) => s.id === 'les1');
  check('one route kind: a lesson becomes a story (its items the parts), a "stories" hint naming it applies, no unknownRef; lessons list empty', [
    les?.parts.map((p) => p.name), les?.colour, les?.question, les?.required, [...uni.lessonIds], uniL.lessons.length,
    CK.viewChecks({ ...layerIn250, hints: H.readMapHints(rawU), rawHints: rawU }).filter((w) => w.code === 'unknownRef').length
  ], [['Wstęp', 'Dalej'], '#123456', 'Skąd lekcja?', ['p60'], ['les1'], 0, 0]);
  const allRoutes = V.routesOf(isl, layers250, null);
  const e1 = allRoutes.find((r) => r.id === 'ep1'), e2 = allRoutes.find((r) => r.id === 'ep2');
  /* 2026-12-25 (PATHS.md §5): two episodes over the same stretch share one trunk (was: side by side, opposite slots) — one net, a strand both run on, no offsets. */
  const both = e1.net === e2.net && e1.net !== undefined ? e1.net.strands.filter((st) => st.members.some((m) => e1.segs.includes(m)) && st.members.some((m) => e2.segs.includes(m))).length : 0;
  check('routes: two episodes over the same stretch share one trunk (one net, a strand both run on, no side-by-side offsets)', [both > 0, [...e1.offsets, ...e2.offsets].every((o) => o === 0)], [true, true]);
  /* Owner 2026-12-19 (hubs everywhere): the edge episode is a gate on the world hub (Start), the other a gate on its region's hub (was: harbour / gate). */
  check('routes: the episode from the edge stands on the world hub (Start), the other on its default hub (its towers span groups here: Start too), both as gates', [isl.anchors.get('ep1').hub, isl.anchors.get('ep2').hub !== undefined, isl.anchors.get('ep1').form, isl.anchors.get('ep2').form], ['~start', true, 'gate', 'gate']);
  const ep1L = layers250.stories.find((s) => s.id === 'ep1');
  check('routes: the checkpoint after part 1 stands between its last station and the next', layerFor({ at: hEp, item: { kind: 'story', id: 'ep1' } }).routes.find((r) => r.id === 'ep1').checkpoints.length, ep1L.checkpoints.length);

  /* Roles and missing prerequisites on the map (badges) — the same as in the panel. */
  const st = layerFor({ at: hEp, item: { kind: 'story', id: 'ep1' } }).stops;
  const at = (id) => { const p = isl.pos.get(id); return st.find((s) => s.x === p[0] && s.y === p[1]); };
  check('story: towers marked by role — required (missing: red), taught, refreshed, side knowledge', [at(notConq[0])?.role, at(notConq[0])?.missing, at('p3')?.role, at('p20')?.role, at('p4')?.role], ['required', true, 'taught', 'refreshed', 'story']);
  check('story: the model names the missing required tower (panel: "Uwaga: do zrozumienia potrzebujesz …")', ep1L.missing, [notConq[0]]);
  const lb = layerFor({ at: homeOf({ kind: 'lab', id: 'ws1' }), item: { kind: 'lab', id: 'ws1' } }).stops;
  const lAt = (id) => { const p = isl.pos.get(id); return lb.find((s) => s.x === p[0] && s.y === p[1]); };
  const ws1 = layers250.labs.find((l) => l.id === 'ws1');
  check('lab: needed towers (missing red) vs used ones on the map; closed while a needed tower is missing', [lAt(notConq[1])?.role, lAt(notConq[1])?.missing, lAt('p11')?.role, ws1.open, ws1.missing >= 1], ['need', true, 'use', false, true]);
  check('lesson: its items numbered (a tower of two items keeps its first)', layerFor({ at: homeOf({ kind: 'lesson', id: 'les1' }), item: { kind: 'lesson', id: 'les1' } }).stops.map((s) => s.mark), ['1', '1', '2', '2']);
  check('island (level 0): no stops even with an item chosen (an item is shown only inside a focused region)', layerFor({ item: { kind: 'story', id: 'ep1' } }).stops.length, 0);
  const dimOf = (item) => layerFor({ item }).dimmed;
  check('choosing an item: only its towers stay strong (the rest dimmed), symbols of other items dimmed', [dimOf({ kind: 'lab', id: 'ws1' }).has('p11'), dimOf({ kind: 'lab', id: 'ws1' }).has('p150'), layerFor({ at: homeOf({ kind: 'lab', id: 'ws1' }), item: { kind: 'lab', id: 'ws1' } }).buildings.filter((b) => !b.dim).map((b) => b.id)], [false, true, ['ws1']]);

  /* -- Round 4: three focus levels ------------------------------------------------------------------------------------------ */
  const L0 = layerFor({});
  const vals = (l, ids) => [...new Set(ids.map((id) => l.heights.get(id)))];
  const tops = isl.map.regions.filter((r) => r.parent === null).map((r) => r.key);
  /* Owner 2026-12-19: hubs in every world — the only symbols at the island are the satellites of the shown hubs (Start's, the top regions'). */
  /* Owner 2026-12-19 (evening, point 3): above a deepest region every tower is small and equal (FLAT); the work heights only inside the
     focused deepest region (was: every tower full at every level). The terrain stays constant (app-wm-3d-check). */
  /* 2026-12-23 (owner): a laboratory stands like a tower — drawn at the island as the towers are, and as little tappable. */
  /* 2026-12-26 (the owner: "all the paths are staying for all time. It isn't changing"): every road at every level, the island too (was: none there). */
  check('level 0 (island): towers small and equal, no lane coloured, no junctions / free symbols (only hub satellites, and the laboratories standing like towers: not tappable) / routes, every road there, nothing but regions and hubs tappable, no tower names', [
    L0.level, vals(L0, ids250), L0.lanesShown.size, L0.junctionsShown.size, L0.buildings.filter((b) => b.hub === undefined && b.kind !== 'lab').length, L0.buildings.filter((b) => b.kind === 'lab').map((b) => `${b.id}:${b.pick}`).sort(), L0.routes.length, L0.roads.length, L0.pickTowers, L0.pickRoads, L0.nameable.size
  ], [0, [RD.FLAT], 0, 0, 0, ['ws1:false', 'ws2:false', 'ws3:false'], 0, isl.roads.length, null, false, 0]);
  check('roads: the same at every level and for every choice; walked where the learner has conquered the tower they lead to (a laboratory\'s: come from)', choices.every((c) => { const l = layerFor(c); return l.roads.length === isl.roads.length && l.roads.every((r) => (r.walked === true) === conq250(r.key.startsWith('lab:') ? r.from : r.to)); }), true);
  /* r9: no connectors drawn (the arrows between regions did nothing); the island still computes them. */
  check('level 0: every top region named with a badge, no connector arrows drawn (the island still knows its connectors)', [L0.areas.filter((a) => a.force).map((a) => a.key).sort(), L0.areas.filter((a) => a.force).every((a) => a.badge !== null), L0.connectors.length, isl.connectors.filter((x) => x.parent === null).length > 0], [[...tops].sort(), true, 0, true]);
  const fitS = Math.min(390, 520) / (2 * ext.radius);
  const fitNames = RD.planNames(fakeCtx(), camAt(ext.cx, ext.cy, fitS), L0, 390, 520);
  check(`level 0: the whole island (zoom ${fitS.toFixed(3)}) names every top region, names never overlap`, [fitNames.map((n) => n.key).sort(), fitNames.every((n, i) => fitNames.every((m, j) => i === j || !meets(n.box, m.box)))], [[...tops].sort(), true]);
  /* Badges never collide: over level-0 and level-1 cameras (every region of regions, three zooms around its fit), 0 overlaps between
     names/badges and each other, the layer symbols, connectors and Start; badges sized to content; how many compact or dropped. */
  {
    const bctx = fakeCtx();
    let overl = 0, badges = 0, compact = 0, dropped = 0, unnamed = 0, cams = 0, maxW = 0;
    const cases = [{ at: null, c: [ext.cx, ext.cy], s0: fitS }, ...[...isl.map.nodes.values()].filter((n) => n.children.length > 0).map((n) => ({ at: n.key, c: isl.areas.get(n.key).at, s0: Math.min(390, 520) / (2.4 * isl.areas.get(n.key).radius) }))];
    for (const cs of cases) for (const k of [0.8, 1, 1.3]) {
      const v = camAt(cs.c[0], cs.c[1], cs.s0 * k);
      const lay = layerFor({ at: cs.at });
      const nm = RD.planNames(bctx, v, lay, 390, 520, (n) => `${n}%`);
      const obst = RD.nameObstacles(v, lay);
      cams += 1;
      for (let i = 0; i < nm.length; i += 1) {
        if (obst.some((b) => meets(b, nm[i].box))) overl += 1;
        for (let j = i + 1; j < nm.length; j += 1) if (meets(nm[i].box, nm[j].box)) overl += 1;
      }
      const forced = lay.areas.filter((a) => a.force && a.badge !== null).map((a) => a.key);
      for (const key of forced) {
        const n = nm.find((x) => x.key === key);
        if (n === undefined) { unnamed += 1; continue; }
        if (n.badge === null) { dropped += 1; continue; }
        badges += 1;
        if (n.compact) compact += 1;
        maxW = Math.max(maxW, n.badgeBox[2] - n.badgeBox[0]);
      }
    }
    console.log(`info badges: ${cams} cameras (levels 0–1), ${badges} badges placed (${compact} compact), ${dropped} dropped (name kept), ${unnamed} names off screen or unplaced, widest ${maxW.toFixed(0)} px`);
    check(`badges: over ${cams} level-0/1 cameras 0 overlaps between names, badges, symbols, connectors and Start`, overl, 0);
    truth('badges: sized to content (bar 72 px; a badge at most ~1.5 × the bar)', maxW <= RD.BADGE_BAR_W * 1.6 + 4, `widest ${maxW.toFixed(0)} px`);
  }
  const rParent = isl.map.regions.find((r) => r.children.length > 0);
  const L1 = layerFor({ at: rParent.key });
  const inR = new Set(rParent.towers);
  check(`level 1 (${rParent.key}, a region of regions): every tower small and equal; its sub-regions named with badges; symbols flat and tappable (a laboratory of another region faded like its towers); towers and roads not`, [
    L1.level, vals(L1, rParent.towers), vals(L1, ids250.filter((id) => !inR.has(id))), L1.areas.filter((a) => a.force).map((a) => a.key).sort(), L1.areas.filter((a) => a.force).every((a) => a.badge !== null),
    L1.buildings.every((b) => !b.low3d && (b.pick || (b.kind === 'lab' && b.dim))), L1.pickTowers, L1.pickRoads, L1.lanesShown.size, L1.nameable.size <= 5
  ], [1, [RD.FLAT], [RD.FLAT], [...rParent.children].sort(), true, true, null, false, 0, true]);
  const L2 = layerFor({ at: bigLeaf.key });
  const sib = new Set(bigLeaf.parent === null ? [] : isl.map.nodes.get(bigLeaf.parent).towers);
  const inLeaf = new Set(bigLeaf.towers);
  const laneTouches = [...L2.lanesShown].every((sid) => { const s = lines250.sections.get(sid); return inLeaf.has(V.endTower(lines250, s.from)) || inLeaf.has(V.endTower(lines250, s.to)); });
  check(`level 2 (${bigLeaf.key}, a region of ${bigLeaf.towers.length} towers): its towers full, all others small; no lane coloured (the ways lie there as everywhere) and tappable; every tower tappable (evening: another region's tower switches in one click); free labs low buildings (labs on hubs are satellites)`, [
    L2.level, vals(L2, bigLeaf.towers), vals(L2, [...sib].filter((id) => !inLeaf.has(id))), vals(L2, ids250.filter((id) => !sib.has(id) && !inLeaf.has(id))),
    L2.lanesShown.size === 0, laneTouches, L2.pickRoads, [...L2.pickTowers].sort(), L2.buildings.filter((b) => b.pick && b.hub === undefined).every((b) => b.low3d === (b.kind === 'lab'))
  ], [2, [RD.FULL], sib.size > inLeaf.size ? [RD.FLAT] : [], [RD.FLAT], true, true, true, [...ids250].sort(), true]);
  check('level 2: a junction shown only on the region\'s own roads; help loops only for the chosen tower', [[...L2.junctionsShown].every((j) => inLeaf.has(V.endTower(lines250, lines250.junctions.get(j).from))), V.viewScene(baseScene, isl, ext, lines250, null).loops.length], [true, 0]);
  check('levels: the stagger order runs outward from the focus (nearest first)', (() => { const ks = [...L2.heights.keys()]; const c = isl.areas.get(bigLeaf.key).at; const d = (id) => Math.hypot(isl.pos.get(id)[0] - c[0], isl.pos.get(id)[1] - c[1]); return d(ks[0]) <= d(ks[ks.length - 1]); })(), true);
  check('levels: a top region without sub-regions is level 2 at once; deeper nesting keeps the rule (children regions → 1, towers → 2)', [...isl.map.nodes.values()].every((n) => V.focusLevel(isl.map, n.key) === (n.children.length > 0 ? 1 : 2)), true);
  /* Badges: three shares summing to 100 at every level, counted from the looks. */
  let badBadges = 0, nBadges = 0;
  for (const l of [L0, L1, L2, layerFor({ at: hEp }), layerFor({ lens: 'stage', stage: new Set(ids250.slice(0, 40)) })]) for (const a of l.areas) {
    if (a.badge === null) continue;
    nBadges += 1;
    const s = a.badge.shares;
    const n = isl.map.nodes.get(a.key).towers;
    const done = n.filter(conq250).length;
    if (s[0] + s[1] + s[2] !== 100 || s.some((x) => x < 0) || Math.abs(s[2] - (done * 100) / n.length) > 1) badBadges += 1;
  }
  check(`badges: ${nBadges} badges over five layers — three shares summing to 100, the conquered share matching the towers`, badBadges, 0);
  check('badges: shares by largest remainder', [RD.sharesOf([1, 1, 1]), RD.sharesOf([0, 0, 0]), RD.sharesOf([2, 0, 1]), RD.sharesOf([0, 0, 7])], [[34, 33, 33], [0, 0, 0], [67, 0, 33], [0, 0, 100]]);
  const bEp = layerFor({}).areas.find((a) => a.key === hEp).badge;
  check('badges: situation symbols — routes and labs counted where they pass or stand, the stage share only with a stage lens', [bEp.routes >= 1, layerFor({ lens: 'stage', stage: new Set(ids250.slice(0, 40)) }).areas.find((a) => a.force).badge.stage !== null, bEp.stage], [true, true, null]);
  /* Positions identical at every level and selection (the layer's anchors and the scene's places never move). */
  const posL = (l) => JSON.stringify([l.areas.map((a) => a.at), [...l.heights.keys()].sort().map((id) => isl.pos.get(id))]);
  check('positions: identical at every level and selection (island, region, sub-region, tower, item)', new Set([L0, L1, L2, layerFor({ at: bigLeaf.key, tower: bigLeaf.towers[0] }), layerFor({ at: hEp, item: { kind: 'story', id: 'ep1' } })].map(posL)).size, 1);
  /* Grow animation (round 5): one height per tower per frame, disc by disc (rgEffort.stackHeight), staggered in one wave. */
  for (const n of [250, 600]) {
    const ids = Array.from({ length: n }, (_, i) => `t${i}`);
    const st = EF.staggerMs(n);
    const anim = new Map(ids.map((id, k) => [id, { from: 2.6, to: 40 + (k % 9) * 7, t0: k * st, ms: EF.growMs(40, 150), discs: k % 9 }]));
    const t0 = performance.now();
    let acc = 0;
    for (let f = 0; f < 60; f += 1) { const now = f * 16; for (const id of ids) { const e = anim.get(id); const u = Math.max(0, Math.min(1, (now - e.t0) / e.ms)); acc += EF.stackHeight(RD.ease(u), e.from, e.to, 7, e.discs); } }
    const per = (performance.now() - t0) / 60;
    const tH = performance.now();
    for (let k = 0; k < 20; k += 1) V.heightsOf(isl, k % 2 === 0 ? bigLeaf.key : null);
    const hMs = (performance.now() - tH) / 20;
    console.log(`info grow animation ${n} towers: ${per.toFixed(3)} ms per frame for the heights (sum ${acc.toFixed(0)}); heights of a focus (250 towers) ${hMs.toFixed(2)} ms per change; stagger ${st.toFixed(1)} ms, whole wave ≤ ${(st * n + 600).toFixed(0)} ms`);
    truth(`time: growing ${n} towers costs under 0.5 ms per frame (one height per tower)`, per < 0.5, `${per.toFixed(3)} ms`);
  }

  /* Layout inputs: the layers' anchors move things, learner state never. */
  const b0 = IS.islandBuilds();
  const otherLearner = S.stateOf(w250, lines250, F.fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const a2 = V.islandAnchors(LY.layersOf({ ...layerIn250, conquered: (id) => otherLearner.places.get(id)?.conquered === true, storyAt: () => ({ part: 's2' }) }));
  check('layout: another learner (conquered, story position) gives the same anchors → the cached island, no build', [IS.islandOf(w250, lines250, inputOf(w250), a2) === isl, IS.islandBuilds() - b0], [true, 0]);
  /* 2026-12-23: the laboratories' hints stay — a laboratory stands like a tower, its needs place it (the case below). */
  const noEdge = V.islandAnchors(LY.layersOf({ ...layerIn250, hints: { ...H.readMapHints({ at: [{ of: 'ws2', tower: 'p90' }] }), labs: layerIn250.hints.labs } }));
  const i3 = IS.islandOf(w250, lines250, inputOf(w250), noEdge);
  check('layout: other layer hints (a story no longer from the edge) → another hash, built again; towers stay where they were', [i3.hash !== isl.hash, IS.islandBuilds() - b0, [...isl.pos].every(([id, p]) => i3.pos.get(id)[0] === p[0] && i3.pos.get(id)[1] === p[1])], [true, 1, true]);
  /* 2026-12-23 (owner): a laboratory's needs are structure — another need moves the laboratory and its roads; the towers keep their
     places but for the little room it makes (it never takes a tower's site and takes most of every push itself). */
  {
    const hintsN = { ...layerIn250.hints, labs: new Map([['ws1', { ...layerIn250.hints.labs.get('ws1'), needs: ['p10'] }]]) };
    const i4 = IS.islandOf(w250, lines250, inputOf(w250), V.islandAnchors(LY.layersOf({ ...layerIn250, hints: hintsN })));
    const by = [...isl.pos].map(([id, p]) => Math.hypot(i4.pos.get(id)[0] - p[0], i4.pos.get(id)[1] - p[1])).sort((a, b) => a - b);
    console.log(`info layout: a laboratory's needs changed → ${by.filter((d) => d > 0.05).length} of ${by.length} towers moved (median ${by[by.length >> 1].toFixed(1)}, max ${by[by.length - 1].toFixed(1)})`);
    check('layout: a laboratory\'s needs changed → another hash, built again; its roads from its new need, in that need\'s region; most towers where they were', [i4.hash !== isl.hash, IS.islandBuilds() - b0, i4.roads.filter((r) => r.key.startsWith('lab:ws1:')).map((r) => r.from), i4.anchors.get('ws1').leaf === isl.map.leafOf.get('p10'), by[by.length >> 1] < 1], [true, 2, ['p10'], true, true]);
  }

  /* Time: the layer model and the overlay of routes and badges. */
  const t0 = performance.now();
  for (let i = 0; i < 20; i += 1) { LY.layersOf({ ...layerIn250, conquered: conq250 }); V.routesOf(isl, layers250, { kind: 'story', id: 'ep1' }); }
  const per = (performance.now() - t0) / 20;
  const ctx = fakeCtx();
  const ly = layerFor({ item: { kind: 'story', id: 'ep1' } });
  const t1 = performance.now();
  for (let i = 0; i < 50; i += 1) { const v = camAt(ext.cx, ext.cy, 0.3 + (i % 5) * 0.2); RD.drawRoutes(ctx, v, ly, ink); RD.drawStops(ctx, v, ly, ink); }
  const frame = (performance.now() - t1) / 50;
  console.log(`info layers: model + routes ${per.toFixed(2)} ms per change; routes and badges ${frame.toFixed(3)} ms per frame`);
  truth('time: the layers (model + routes) under 20 ms per change, routes and badges under 2 ms per frame', per < 20 && frame < 2, `${per.toFixed(2)} / ${frame.toFixed(3)} ms`);
}

/* Lines in a typical screen: the roads drawn at the default lens cross little. */
{
  const v = camAt(...isl.areas.get(bigLeaf.key).at, 0.6);
  const layer = layerFor({ at: bigLeaf.key });
  const segs = [];
  for (const l of baseScene.lanes) {
    if (!layer.lanesShown.has(l.section)) continue;
    const pts = [];
    for (let i = 0; i < l.points.length; i += 2) pts.push(CAM.toScr(v, l.points[i], l.points[i + 1], 0));
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1], b = pts[i];
      if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > 390 || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > 520) continue;
      segs.push({ a, b, lane: l.section, ends: [l.fromId, l.toId] });
    }
  }
  let crossings = 0;
  for (let i = 0; i < segs.length; i += 1) for (let j = i + 1; j < segs.length; j += 1) {
    const s1 = segs[i], s2 = segs[j];
    if (s1.lane === s2.lane || s1.ends.some((e) => s2.ends.includes(e))) continue;
    if (cross(s1.a, s1.b, s2.a, s2.b)) crossings += 1;
  }
  const lanesIn = new Set(segs.map((s) => s.lane)).size;
  console.log(`info crossings: ${crossings} crossings among ${lanesIn} roads in a 390×520 screen at the largest deepest region (zoom 0.6)`);
  truth('lines: few crossings in a typical screen (at most one per two roads)', crossings <= Math.max(4, lanesIn / 2), `${crossings} crossings, ${lanesIn} roads`);
}

/* Small worlds, no hints: a sane island. */
for (const n of [12, 40]) {
  const w = generated(n, 3);
  const ln = L.linesOf(w, F.generatedWorld({ places: n, stories: 4, seed: 3 }).flows);
  const i2 = IS.islandOf(w, ln, inputOf(w), []);
  const finite = [...i2.pos.values()].every(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const outside = [...i2.map.towers.values()].filter((t) => !inRings(...i2.pos.get(t.id), i2.areas.get(t.leaf).rings)).length;
  check(`no hints, ${n} towers: every tower placed inside its region, Start with roads, land around`, [finite, i2.pos.size, outside, i2.roads.length + [...ln.sections.values()].filter((s) => s.from === HOME).length > 0, (i2.ground.territory?.length ?? 0) > 0], [true, n, 0, true, true]);
}

/* Stability: three added towers move few others (seeded by stable hashes, the order of regions kept). */
{
  const base = F.generatedWorld({ places: 250, stories: 10, seed: 7 });
  const extra = ['p40', 'p120', 'p200'].map((need, i) => ({ id: `extra${i}`, kinds: ['topic'], label: `Dodatek ${i}`, refs: [{ field: 'wymaga', to: need, prerequisite: 'up' }] }));
  const cards = extra.map((e) => ({ key: `q/${e.id}`, question: `q/${e.id}`, about: [e.id] }));
  const more = G.readWorld({ ...base, entries: [...base.entries, ...extra, ...cards.map((c) => ({ id: c.question, kinds: ['question'], label: c.question, refs: [] }))], cards: [...base.cards, ...cards] });
  const i2 = IS.islandOf(more, L.linesOf(more, base.flows), inputOf(more), anchors250);
  const cellW = RG.CELL * IS.SCALE * Math.sqrt(3);
  let moved = 0, far = 0;
  for (const [id, a] of isl.pos) { const b = i2.pos.get(id); const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 1) moved += 1; if (d > cellW * 4 / Math.sqrt(3) * 1) far += 1; }
  const anchorsMoved = [...isl.anchors.values()].filter((s) => { const o = i2.anchors.get(s.id); return Math.hypot(o.x - s.x, o.y - s.y) > 1; }).length;
  console.log(`info island stability: +3 towers → ${moved}/250 towers moved at all, ${far}/250 more than 4 cells; ${anchorsMoved}/${anchors250.length} anchors moved`);
  truth('stability (island): adding 3 towers moves at most 25 % of the towers further than 4 cells', far <= 62, `${far} far`);
  /* The same edit on other generated worlds (the numbers vary: a top region that changes its place in the order moves whole). */
  const perSeed = [3, 11, 21, 31, 41].map((seed) => {
    const b0 = F.generatedWorld({ places: 250, stories: 10, seed });
    const w0 = G.readWorld(b0);
    const wx = G.readWorld({ ...b0, entries: [...b0.entries, ...extra, ...cards.map((c) => ({ id: c.question, kinds: ['question'], label: c.question, refs: [] }))], cards: [...b0.cards, ...cards] });
    const a0 = RG.regionMapOf(inputOf(w0)), a1 = RG.regionMapOf(inputOf(wx));
    let n = 0;
    for (const [id, t] of a0.towers) { const u = a1.towers.get(id); if (Math.hypot(t.x - u.x, t.y - u.y) > 28 * 4) n += 1; }
    return n;
  });
  console.log(`info stability on other worlds (seeds 3, 11, 21, 31, 41): ${perSeed.join(', ')} of 250 towers moved more than 4 cells`);
}

/* 2026-12-26 (the owner's pictures: ways that break off and go on a little further): in worlds with many stories a path changed from one trail
   straight to another with nothing laid between (8–29 places, up to 156 units). The strands of every path meet, and its line is theirs. */
for (const [places, stories, seed] of [[160, 40, 3], [300, 60, 7]]) {
  const b0 = F.generatedWorld({ places, stories, seed }), w0 = G.readWorld(b0), T = IS.islandFresh(w0, L.linesOf(w0, b0.flows), inputOf(w0), []).trails;
  const pt = (p, i) => `${p[i]},${p[i + 1]}`, laid = new Set();
  for (const { points: p } of T.strands) for (let i = 2; i + 1 < p.length; i += 2) { laid.add(`${pt(p, i - 2)}|${pt(p, i)}`); laid.add(`${pt(p, i)}|${pt(p, i - 2)}`); }
  let gaps = 0, own = 0;
  T.drawn.forEach((p, k) => {
    for (let i = 2; i + 1 < p.length; i += 2) if (Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) > 0.5 && !laid.has(`${pt(p, i - 2)}|${pt(p, i)}`)) gaps += 1;
    if (T.route[k].every((id) => T.strands[id].members.includes(k))) own += 1;
  });
  check(`trails: ${places} towers, ${stories} stories — every stretch of every path (${T.drawn.length}) is laid by a strand that knows the path`, [gaps, own], [0, T.drawn.length]);
}

/* Time: the island (built once per input) and the region overlay of one frame. */
for (const n of [250, 600]) {
  const w = generated(n);
  const ln = L.linesOf(w, F.generatedWorld({ places: n, stories: Math.max(4, Math.round(n / 25)), seed: 7 }).flows);
  const input = inputOf(w);
  const runs = [];
  let last = null;
  for (let i = 0; i < 3; i += 1) { const t0 = performance.now(); last = IS.islandFresh(w, ln, input, []); runs.push(performance.now() - t0); }
  runs.sort((a, b) => a - b);
  const st = S.stateOf(w, ln, F.fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const lay = V.regionLayerOf({ island: last, lines: ln, at: null, tower: null, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers: null, item: null, conquered: () => false, topIndex: V.topIndexOf(last.map), hue: () => [90, 120, 200], order: new Map(), progress: () => ({ done: 1, total: 3 }), regionName: (k) => [`Region ${k}`], sub: () => '33 %', anchorName: (id) => id, look: () => 'new', ready: () => false });
  void st;
  const ctx = fakeCtx();
  const e = V.islandExtent(last);
  const frame = [];
  const ways = WY.groundWaysOf({ lanes: [], trails: { strands: last.trails.strands, laneTrail: [] } }, lay.roads, new Set());
  const radius = new Map(lay.areas.map((a) => [a.key, a.radius]));
  const parentR = lay.edges.map((x) => (x.parent === null ? Infinity : radius.get(x.parent) ?? Infinity));
  const boxes = lay.edges.map((x) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < x.points.length; i += 2) { x0 = Math.min(x0, x.points[i]); x1 = Math.max(x1, x.points[i]); y0 = Math.min(y0, x.points[i + 1]); y1 = Math.max(y1, x.points[i + 1]); } return [x0, y0, x1, y1]; });
  for (const s of [0.1, 0.3, 0.6, 1.2]) for (let k = 0; k < 5; k += 1) {
    const v = camAt(e.cx, e.cy, s);
    const t0 = performance.now();
    RD.drawBorders(ctx, v, lay, parentR, boxes, [-1e9, -1e9, 1e9, 1e9], ink);
    RD.drawWays(ctx, v, ways, ink, { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 });
    RD.drawMarks(ctx, v, lay, new Map(lay.areas.map((a) => [a.key, RD.nameShown(a, s)])), ink, 390, 520);
    RD.planNames(ctx, v, lay, 390, 520);
    frame.push(performance.now() - t0);
  }
  frame.sort((a, b) => a - b);
  const fmed = frame[Math.floor(frame.length / 2)];
  console.log(`info island ${n} towers: median ${runs[1].toFixed(0)} ms (regions ${last.ms.regions.toFixed(0)}, layout ${last.ms.layout.toFixed(0)}, roads ${last.ms.geometry.toFixed(0)} ms), ${last.edges.length} border pieces, ${last.connectors.length} connectors; region overlay per frame median ${fmed.toFixed(2)} ms (max ${frame[frame.length - 1].toFixed(2)})`);
  truth(`time (island): ${n} towers built under ${n <= 250 ? 400 : 1500} ms (once per input hash)`, runs[1] < (n <= 250 ? 400 : 1500), `${runs[1].toFixed(0)} ms`);
  truth(`time (frame): the region overlay of ${n} towers under 6 ms per frame`, fmed < 6, `${fmed.toFixed(2)} ms`);
}

/* -- 10. Import: nested settings.mapHints pass the import check, "@name" resolved, unknown keys named -------------------------- */
{
  const { writeFile, rm } = await import('node:fs/promises');
  const dir = await mkdtemp(join(tmpdir(), 'app-wm-regions-import-'));
  const entry = join(dir, 'entry.ts');
  const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
  await writeFile(entry, `export { checkKnowledge } from '${app}importCheck/knowledge';\nexport { memoryBase } from '${app}cogita/memoryBase';\n`);
  await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
  const M = await import(pathToFileURL(join(dir, 'e.js')).href);
  await rm(dir, { recursive: true, force: true });
  const course = (hints) => ({
    format: 'recreatio.cogita.course',
    kinds: [
      { ref: '@rg/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'dzial', label: 'Dział', type: 'ref', part: 'up' }] },
      { ref: '@rg/k/dzial', name: 'Dział', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }
    ],
    entities: [
      { ref: '@rg/dzial-atom', kind: '@rg/k/dzial', data: { name: 'Budowa atomu' } },
      { ref: '@rg/atom', kind: '@rg/k/temat', data: { name: 'Atom', dzial: '@rg/dzial-atom' } },
      { ref: '@rg/wlasciwosci', kind: '@rg/k/temat', data: { name: 'Właściwości substancji', wymaga: ['@rg/atom'] } },
      { ref: '@rg/q/1', kind: 'question', data: { form: 'one', prompt: 'Z czego składa się atom?', options: ['jądro i elektrony', 'tylko protony'], correct: [0], about: ['@rg/atom'] } },
      { ref: '@rg/q/2', kind: 'question', data: { form: 'one', prompt: 'Co to jest gęstość?', options: ['masa / objętość', 'objętość / masa'], correct: [0], about: ['@rg/wlasciwosci'] } }
    ],
    settings: [{ mapHints: hints }]
  });
  const good = { regions: [{ name: 'Materia', areas: ['@rg/dzial-atom'], regions: [{ name: 'Atomy', towers: ['@rg/atom'] }, { name: 'Substancje', towers: ['@rg/wlasciwosci'] }] }], short: [{ of: '@rg/wlasciwosci', name: 'Właściwości' }], at: [] };
  const ok = await M.checkKnowledge(course(good));
  check('import check: the documented nested mapHints example — no error, no warning about it', [ok.errors ?? [], (ok.warnings ?? []).filter((w) => /mapHints|map hints|unknown/i.test(w))], [[], []]);
  const bad = await M.checkKnowledge(course({ ...good, colours: ['red'], regions: [{ name: 'X', towers: ['@rg/atom'], colour: 'red', regions: [{ name: 'Y', towers: ['@rg/atom'], size: 3 }] }] }));
  check('import check: unknown keys inside mapHints are named (also in nested regions)', (bad.warnings ?? []).filter((w) => /Map hints: unknown key/.test(w)).length, 3);
  const made = await M.memoryBase(course(good));
  if ('error' in made) throw new Error(made.error);
  const stored = made.lib.settingsEntry()?.data.mapHints;
  const atomId = made.lib.byImportRef('rg/atom', 'entity')?.id, wlId = made.lib.byImportRef('rg/wlasciwosci', 'entity')?.id, areaId = made.lib.byImportRef('rg/dzial-atom', 'entity')?.id;
  check('import: "@name" references inside mapHints are stored as entry ids (also in nested regions)', [stored?.regions?.[0]?.areas?.[0] === areaId, stored?.regions?.[0]?.regions?.[0]?.towers?.[0] === atomId, stored?.regions?.[0]?.regions?.[1]?.towers?.[0] === wlId, stored?.short?.[0]?.of === wlId], [true, true, true, true]);
}

/* -- 10b. The documented example through the view, and the panels rendered to static markup ---------------------------------- */
{
  const { writeFile, readFile, rm } = await import('node:fs/promises');
  const dir = await mkdtemp(join(tmpdir(), 'app-wm-regions-render-'));
  const entry = join(dir, 'entry.tsx');
  const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
  const C = `${app}cogita/`;
  await writeFile(entry, [
    `export { memoryBase } from '${C}memoryBase';`, `export { worldInputOf } from '${C}worldmap/wmInput';`, `export { readWorld } from '${C}worldmap/wmGraph';`,
    `export { linesOf } from '${C}worldmap/wmLines';`, `export { stateOf } from '${C}worldmap/wmState';`,
    `export { fakeLearner } from '${C}worldmap/wmFixtures';`, `export { mapDataOf } from '${C}worldmap/regions/useMapData';`,
    `export { viewChecks } from '${C}worldmap/regions/rgChecks';`, `export { MapView } from '${C}worldmap/regions/MapView';`,
    `export { t } from '${app}core/i18n';`, `export { createElement } from 'react';`, `export { renderToStaticMarkup } from 'react-dom/server';`
  ].join('\n'));
  const stub = { name: 'stub-layer-links', setup(b) { b.onResolve({ filter: /LayerLinks$/ }, () => ({ path: 'layer-links', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const TowerLayers = () => null;', loader: 'js' })); } };
  await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', plugins: [stub], nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
  const M = await import(pathToFileURL(join(dir, 'e.js')).href);
  await rm(dir, { recursive: true, force: true });
  const example = JSON.parse(await readFile('scripts/fixtures/regions-example.json', 'utf8'));
  const made = await M.memoryBase(example);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const cards = (await lib.cards()).cards;
  const input = M.worldInputOf(lib, cards);
  const world = M.readWorld(input);
  const lines = M.linesOf(world, input.flows);
  const data = M.mapDataOf(lib, world, lines, cards);
  const warns = M.viewChecks({ ...data.sourceInput, ...data.checkInput });
  check('example (regions-example.json) through the layer model: 0 view warnings', warns.map((w) => w.message), []);
  const docs = { story: lib.docs('episode').length, lab: lib.docs('worksheet').length, lesson: lib.docs('classsession').length };
  /* Round 4: lessons are read as stories (one route kind); `lessonIds` says which. */
  const placed = { story: data.layers.stories.filter((s) => !data.lessonIds.has(s.id)).length, lab: data.layers.labs.length, lesson: data.layers.stories.filter((s) => data.lessonIds.has(s.id)).length };
  check(`example: every layer placed (episodes ${docs.story}, labs ${docs.lab}, lessons ${docs.lesson}) and every anchor on the island`, [placed, data.layers.anchors.every((a) => data.island.anchors.has(a.id))], [docs, true]);
  console.log(`info example: ${world.places.size} towers, ${data.map.regions.length} top regions (${data.map.sources.join(' › ')}), ${data.island.anchors.size} anchors: ${[...data.island.anchors.values()].map((s) => `${s.kind}=${s.form}`).join(' ')}`);
  const state = M.stateOf(world, lines, M.fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const nameOf = (id) => world.entries.get(id)?.label ?? id;
  const html = (initial, mapCheck = false, more = {}) => M.renderToStaticMarkup(M.createElement(M.MapView, {
    ...more, data, world, lines, state, t: M.t, nameOf, lineColour: new Map(), pillarWidth: 1, heightScale: 1, buttons: () => [], canLearn: true,
    act: { review: () => undefined }, goal: null, levels: 3, mapCheck, under: null, initial, teacher: true,
    routeLink: (to, id, lesson) => (lesson ? (to === 'self' ? `#/zajecia/${id}/sam` : `#/zajecia/${id}`) : to === 'self' ? `#/odcinki/${id}` : null)
  }));
  const story = data.layers.stories.find((s) => !data.lessonIds.has(s.id)), lab = data.layers.labs[0], les = data.layers.stories.find((s) => data.lessonIds.has(s.id));
  /* 2026-12-24 (MAP-USE-ORDER §3): every thing opens ONE box above itself — a name, at most one line, at most three buttons —
     and its "More" is a full page with one way back (`initial.more` opens it in a static render). The old panels' content lives
     on that page; the author's view check lives in the travel book. */
  const boxOf = (h) => { const m = /<div class="wk-above rg-box is-([a-z]+)"[^>]*>([\s\S]*?)<\/div><\/div>/.exec(h); return m === null ? null : { kind: m[1], html: m[0], buttons: (m[2].match(/data-rg-action="/g) ?? []).length, lines: (m[2].match(/<p class="wk-above-line[^"]*" data-rg-box-line/g) ?? []).length }; };
  const at0 = { story: { item: { kind: 'story', id: story.id } }, lab: { item: { kind: 'lab', id: lab.id } }, lesson: { item: { kind: 'story', id: les.id } }, station: { tower: story?.stations[0]?.tower ?? [...world.places.keys()][0] }, region: { at: data.map.regions.find((r) => r.children.length > 0)?.key ?? data.map.regions[0].key, regionPanel: true } };
  const boxes = Object.fromEntries(Object.entries(at0).map(([k, i]) => [k, boxOf(html(i))]));
  const panels = { ...Object.fromEntries(Object.entries(at0).map(([k, i]) => [k, html({ ...i, more: true })])), check: html({ legend: true }, true) };
  const kindOf = { story: 'story', lab: 'lab', lesson: 'story', station: 'tower', region: 'region' };
  check('boxes: story, lab, lesson, tower and region each open ONE box above the thing of their kind — a name, at most one line, at most three buttons, a close ×', Object.entries(boxes).map(([k, b]) => `${k}:${b !== null && b.kind === kindOf[k] && b.buttons >= 1 && b.buttons <= 3 && b.lines <= 1 && /data-rg-box-close=/.test(b.html) && (html(at0[k]).match(/class="wk-above rg-box/g) ?? []).length === 1}`), Object.keys(boxes).map((k) => `${k}:true`));
  check('boxes: each "More" opens a full page with one way back (story, lab, lesson, station, region) and the view check is in the travel book', Object.entries(panels).map(([k, h]) => `${k}:${k === 'check' ? /data-rg-book=""/.test(h) && /data-rg-map-checks=/.test(h) : /class="rg-page rg-more"/.test(h) && (h.match(/data-rg-more-back=/g) ?? []).length === 1}`), Object.keys(panels).map((k) => `${k}:true`));
  /* GUARDIANS-ORDER §7: what a person still asks comes from the learner's model (app-wm-person-check, the browser drive); without a
     model nothing is asked: the leading question and "Listen". */
  check('person box (a story): the leading question as its one line and "Listen"; without a learner model nobody asks (open)', [story.question === undefined || boxes.story.html.includes(story.question), /data-rg-action="listen"/.test(boxes.story.html), /data-rg-talk="open"/.test(boxes.story.html)], [true, true, true]);
  check('story page: leading question, start, parts, towers by role; the missing-prerequisite warning when required towers are not conquered', [
    story.question === undefined || panels.story.includes('data-rg-question'), /data-rg-missing="\d+"/.test(panels.story) === (story.missing.length > 0), panels.story.includes(M.t('cogitaMapView.role.required')) === story.required.length > 0 || story.required.length === 0
  ], [true, true, true]);
  check('person box: no letters over the person any more (GUARDIANS-ORDER §7: a speech bubble or a lock on the map instead)', /rg-walker-badge|data-rg-walker-mark/.test(boxes.story.html), false);
  check('lab box and page: the box says what to conquer first when it is closed (2026-12-25: closed for now, the towers as rows), the page open or closed with how many towers are missing, needed vs used', [panels.lab.includes(`data-rg-lab-open="${lab.open ? 'yes' : 'no'}"`), lab.open || panels.lab.includes(M.t('cogitaMapView.lab.missing', { count: lab.missing })), lab.open || (/data-rg-closed="lab"/.test(boxes.lab.html) && /data-rg-closed-tower=/.test(boxes.lab.html))], [true, true, true]);
  check('story page: "Open to everyone" only for a story that needs nothing; what it needs is named', [panels.story.includes('data-rg-for-all'), story.required.length > 0], [story.required.length === 0, true]);
  /* 2026-12-25 (the owner: "THE BOX IS THE NAME AND THE WAYS … no line under it") — the tower box has no state line any more; what is
     missing and what comes first stand on the tower's page ("⋯"). */
  check('tower box and page: the box has no state line (only the name and the ways); the page has rows that switch the lens and focus the item, then the lead', [/data-rg-box-line=""/.test(boxes.station.html), /data-rg-station-row=""/.test(panels.station), panels.station.indexOf('data-rg-station-row') < panels.station.indexOf('data-rg-lead=')], [false, true, true]);
  check('region page: conquered/all, the items through it, its sub-regions, and no more the old "Check the region" / "Win back the fading" buttons (Herausfordern / Kennenlernen of the challenge take their place when the host gives the model)', [/data-rg-done=/.test(panels.region), /data-rg-subregion=/.test(panels.region), /data-rg-check=""/.test(panels.region), /data-rg-review=/.test(panels.region)], [true, true, false, false]);
  check('view check (authors): the travel book lists the warnings (none for the example)', panels.check.includes('data-rg-map-checks="0"'), true);
  /* Round 4: one route kind — the lesson opens the same route page; play alone / lead in class wired to the existing screens. */
  check('routes: a lesson opens the same route page as an episode, with "Play on my own" and "Lead the lesson" (a lesson leads itself)', [
    /data-rg-more="story"[^>]*data-rg-route-kind="lesson"/.test(panels.lesson), panels.lesson.includes(`href="#/zajecia/${les?.id}/sam"`), panels.lesson.includes(`href="#/zajecia/${les?.id}"`),
    /data-rg-more="story"[^>]*data-rg-route-kind="episode"/.test(panels.story), panels.story.includes(`href="#/odcinki/${story.id}"`), panels.story.includes('data-rg-lead-class') && (data.leadBy.has(story.id) || panels.story.includes('data-rg-lead-none'))
  ], [true, true, true, true, true, true]);
  { /* 2026-12-26 (COGITA-ORDER F5): while the map leads a class, a story offers "Teach this story" — a class session, which leads itself, does not. */
    const teach = { teachStory: () => undefined }, inBox = boxOf(html(at0.story, false, teach)), onPage = html({ ...at0.story, more: true }, false, teach);
    check('teach this story: in the box of a story (still at most three buttons) and on its page, not for a class session and not without leading', [inBox.html.includes(`data-rg-teach="${story.id}"`), inBox.buttons <= 3, onPage.includes(`data-rg-teach="${story.id}"`), onPage.includes('data-rg-lead-none'), [html(at0.lesson, false, teach), html({ ...at0.lesson, more: true }, false, teach), boxes.story.html, panels.story].some((h) => h.includes('data-rg-teach'))], [true, true, true, false, false]);
  }
  const homeR = data.map.regions.find((r) => r.towers.some((t) => les?.stations.some((x) => x.tower === t))) ?? data.map.regions[0];
  const rp = html({ at: homeR.key, regionPanel: true, more: true });
  check('region page: "Lessons and episodes" lists every route through it (one kind), a writer can mark today\'s lesson', [rp.includes(M.t('cogitaRegions.region.routes')), /data-rg-route-kind="lesson"/.test(rp), /data-rg-today=/.test(rp)], [true, true, true]);
  const bc = html({ at: data.map.regions[0].key, regionPanel: true, more: true });
  const shares = (/data-rg-badge-shares="(\d+),(\d+),(\d+)"/.exec(bc) ?? []).slice(1).map(Number);
  check('region page (round 5, was the badge card): the badge in words (conquered of all), shares summing to 100, ONE suggested action', [/data-rg-badge-card=/.test(bc), shares.length === 3 && shares[0] + shares[1] + shares[2] === 100, (bc.match(/data-rg-badge-action=/g) ?? []).length], [true, true, 1]);
  /* 2026-12-24 (§3): hovering shows only the name — no line, nothing to press (a tower inside its deepest region: above it a small tower answers as its region). */
  const hintOf = (initial) => { const m = /<div class="rg-hint"[^>]*data-rg-hint="([a-z]+)"[^>]*>(.*?)<\/div>/.exec(html(initial)); return m === null ? null : { kind: m[1], text: m[2].replace(/<[^>]+>/g, ''), button: /<button/.test(m[2]) }; };
  const exTower = [...data.island.pos.keys()].find((id) => world.places.has(id));
  const hints = [
    [hintOf({ hint: { kind: 'region', key: data.map.regions[0].key } }), null],
    [hintOf({ at: data.map.leafOf.get(exTower), hint: { kind: 'tower', id: exTower } }), nameOf(exTower)]
  ];
  check('hover: a region and a tower show only their name (a long one shortened) — no line, no button', hints.map(([h, name]) => h !== null && h.text.length > 0 && !h.button && (name === null || h.text === name || (h.text.endsWith('…') && name.startsWith(h.text.slice(0, -1))))), hints.map(() => true));
  check('tower page: the battle (questions, the smaller way; no minutes — the owner, 2026-12-26) and "Show the whole way"', [/data-rg-battle="(none|small|medium|large)"/.test(panels.station), !/\d+ (min\b|h\b|godz|Min\.|Std)/.test(panels.station), /data-rg-way=""/.test(panels.station)], [true, true, true]);
  /* 2026-12-24 (GUARDIANS-ORDER §9): the signs live in "?" (`initial.help` for a static render; `initial.legend` opens the travel book). */
  const lg = html({ help: true });
  const rows = [...lg.matchAll(/data-rg-legend-row="([a-zA-Z]+)"/g)].map((m) => m[1]);
  check('legend: opened, every row has a text (no key shown), the new symbols listed (heights by discs, the ready dot), no connector row (r9)', [/data-rg-legend="open"/.test(lg), rows.every((r) => !lg.includes(`cogitaRegions.legend.${r}`)), ['heightDiscs', 'ready'].every((k) => rows.includes(k)), rows.includes('connector')], [true, true, true, false]);
  /* Without any mapHints the same base still shows (proposal regions, layers at their towers). */
  const plain = await M.memoryBase({ ...example, settings: [] });
  if ('error' in plain) throw new Error(plain.error);
  const pc = (await plain.lib.cards()).cards;
  const pi = M.worldInputOf(plain.lib, pc);
  const pw = M.readWorld(pi), pl = M.linesOf(pw, pi.flows);
  const pd = M.mapDataOf(plain.lib, pw, pl, pc);
  check('no mapHints: the example still shows — regions, every tower placed, every layer anchored', [pd.map.regions.length >= 2, pd.island.pos.size === pw.places.size, pd.layers.anchors.every((a) => pd.island.anchors.has(a.id))], [true, true, true]);
}

/* -- 12. Round 5: effort, helpers, growth, the way ------------------------------------------------------------------------------- */
{
  /* Growth: disc by disc, no jump at the end, within the classic height. */
  const sh = (u) => EF.stackHeight(u, 2.6, 2.6 + 0 + 7 * 5 + 12, 7, 5);
  const us = Array.from({ length: 101 }, (_, i) => i / 100);
  const hs = us.map(sh);
  check('growth: from the stub to the full height — starts and ends exactly, never goes back, whole discs at their edges', [hs[0], Number(hs[100].toFixed(6)), hs.every((h, i) => i === 0 || h >= hs[i - 1] - 1e-9), EF.stackHeight(0.5, 0, 14, 7, 2) === 7], [2.6, 49.6, true, true]);
  check('growth: a change inside one disc stays smooth (no step at the end)', [EF.stackHeight(1, 0, 2.6, 7, 3), EF.stackHeight(0.5, 0, 2.6, 7, 3)], [2.6, 1.3]);
  check('growth: 300–600 ms each; the stagger one wave of at most 480 ms (2 ms each at least, so very many towers take longer)', [EF.growMs(0, 150), EF.growMs(1000, 150), EF.staggerMs(1), EF.staggerMs(5), EF.staggerMs(40) * 40 <= 480, EF.staggerMs(600)], [300, 600, 0, 24, true, 2]);
  /* Battle size and the one line. */
  const bt = EF.battleOf('a', { missing: (id) => ({ a: 10, b: 20 })[id] ?? 0, discs: ['b'], smaller: 1 });
  check('battle: questions of the tower and its discs, size', [bt.questions, bt.size, bt.smaller, EF.battleOf('x', { missing: () => 0, discs: [], smaller: 0 }).size], [30, 'medium', 1, 'none']);
  const long = EF.fitLine((n) => `${n}: duża bitwa, ok. 91 pytań`, 'Bardzo długa nazwa wieży o kwasach i zasadach w roztworach wodnych');
  check('one line: shortened to 60 characters with "…", short lines untouched', [long.length <= 60, long.includes('…'), EF.fitLine((n) => n, 'Tlen')], [true, true, 'Tlen']);
  /* The chain, the one way, the helpers. */
  const g = { a: ['b', 'c'], b: ['d'], c: [], d: [], e: ['a'] };
  const up = (id) => Object.keys(g).filter((k) => g[k].includes(id));
  const ch = EF.chainOf('a', (id) => g[id] ?? [], up);
  check('chain: the whole foundation (nearest first), the direct dependants, a helper\'s walk', [[...ch.below], [...ch.above], EF.walkOf(ch, 'd')], [['b', 'c', 'd'], ['e'], ['d', 'b', 'a']]);
  check('the whole way: ONE line through the deepest unconquered foundation, from Start — or from what is known', [EF.wayOf('a', (id) => g[id] ?? [], () => false), EF.wayOf('a', (id) => g[id] ?? [], (id) => id === 'd')], [{ ids: ['a', 'b', 'd'], fromStart: true }, { ids: ['a', 'b', 'd'], fromStart: false }]);
  const hf = EF.helperFigures([...Array(50).fill('hollow'), ...Array(30).fill('full'), ...Array(20).fill('half')]);
  check('helpers: full = conquered, half = begun, hollow = untouched; at most 24 figures, full first', [EF.helperOf(true, true), EF.helperOf(false, true), EF.helperOf(false, false), hf.figures.length <= EF.HELPERS_MAX, hf.per, hf.figures[0]], ['full', 'half', 'hollow', true, 5, 'full']);
  /* Relief: one hill per tower, as high as its classic height. */
  const rel = EF.reliefOf([{ x: 0, y: 0, h: 150 }, { x: 400, y: 0, h: 0 }, { x: 0, y: 400, h: 75 }], [-200, -200, 600, 600], 150, 120);
  check('relief: a hill per tower as high as its classic height (fixed reference), nothing where nothing is missing; the same input, the same key', [EF.reliefAt(rel, 0, 0) > 0.85, EF.reliefAt(rel, 400, 0) < 0.05, Math.abs(EF.reliefAt(rel, 0, 400) - 0.5) < 0.1, EF.reliefOf([{ x: 0, y: 0, h: 150 }, { x: 400, y: 0, h: 0 }, { x: 0, y: 400, h: 75 }], [-200, -200, 600, 600], 150, 120).key === rel.key], [true, true, true, true]);
  const pts = ids250.map((id) => { const p = isl.pos.get(id); const sc = baseScene.byId.get(id); return { x: p[0], y: p[1], h: sc === undefined ? 0 : sc.discs.length * 7 + (sc.conquered ? 0 : 10) }; });
  const tr = performance.now();
  for (let k = 0; k < 5; k += 1) EF.reliefOf(pts, isl.box, 150);
  const relMs = (performance.now() - tr) / 5;
  truth('time: the relief of 250 towers under 60 ms (computed once per learner state, painted into the ground)', relMs < 60, `${relMs.toFixed(1)} ms`);
  /* The layer: ready dots, faint roads, the chain mark, route start signs. */
  const deep = ids250.filter((id) => !conq250(id)).sort((a, b) => (baseScene.byId.get(b)?.discs.length ?? 0) - (baseScene.byId.get(a)?.discs.length ?? 0))[0];
  const leafOf = isl.map.regionOf.get(deep);
  const LT = layerFor({ at: leafOf ?? null, tower: deep, chain: true, ready: (id) => id === ids250[0] });
  const cm = LT.chain;
  const wayIds = EF.wayOf(deep, needs250, conq250);
  check('chosen tower: the chain mark — the whole foundation, its dependants, ONE way, helpers by state (≤ 36, counts = foundation)', [cm !== null, cm.links.filter((l) => l.up).length === builds250(deep).filter((id) => isl.pos.has(id)).length, cm.links.filter((l) => l.way).length === wayIds.ids.length - 1 + (wayIds.fromStart ? 1 : 0), cm.helpers.length <= EF.HELPERS_MAX, cm.counts.full + cm.counts.half + cm.counts.hollow === EF.chainOf(deep, needs250, builds250).below.filter((id) => isl.pos.has(id)).length], [true, true, true, true, true]);
  check('chosen tower: everything outside its chain and dependants fades; the tower and its foundation stay', [LT.dimmed.has(deep), EF.chainOf(deep, needs250, builds250).below.some((id) => LT.dimmed.has(id))], [false, false]);
  check('ready to attack: the layer marks exactly the ready towers', [...LT.attackable], [ids250[0]]);
  /* 2026-12-26: a way has no strength of its own any more — neither level, focus nor a chosen tower fades or colours one. */
  check('roads: nothing fades a way (no path fade in the landscape), a chosen tower colours none', [layerFor({}), layerFor({ at: isl.map.regions[0].key }), LT].map((l) => [l.pathFade === undefined, l.lanesShown.size, l.dimLanes]), [[true, 0, null], [true, 0, null], [true, 0, null]]);
  const LR = layerFor({ at: homeOf({ kind: 'story', id: 'ep1' }), item: { kind: 'story', id: 'ep1' } });
  check('routes: every coloured line knows whether it carries its own start sign (none twice where a harbour already stands)', [LR.routes.length > 0, LR.routes.every((r) => typeof r.sign === 'boolean')], [true, true]);
}

/* -- 11. Time ------------------------------------------------------------------------------------------------------------------- */
for (const n of [250, 600]) {
  const w = generated(n);
  const input = inputOf(w);
  RG.regionMapOf(input);
  const runs = [];
  let last = null;
  for (let i = 0; i < 5; i += 1) { const t0 = performance.now(); last = RG.regionMapOf(input); runs.push(performance.now() - t0); }
  runs.sort((a, b) => a - b);
  const med = runs[2];
  const lv = levelsOf(last);
  console.log(`info time ${n} towers: median ${med.toFixed(1)} ms (regions ${last.ms.regions.toFixed(1)} ms, layout ${last.ms.layout.toFixed(1)} ms), ${last.regions.length} top regions, ${last.nodes.size} regions in all, ${last.cells.length} cells; parts per level ${lv.map(([, k]) => k).join(',')}`);
  check(`land (${n}): contiguous at every level`, landBad(last), []);
  truth(`levels (${n}): 3–8 parts on every level, the top level too`, lv.every(([, k]) => k >= 3 && k <= RG.PARTS_MAX), lv.map(([, k]) => k).join(','));
  truth(`levels (${n}): deepest regions hold at most 20 towers`, leaves(last).every((x) => x.towers.length <= RG.LEAF_SOFT), '');
  truth(`time: ${n} towers under ${n <= 250 ? 150 : 600} ms on this machine`, med < (n <= 250 ? 150 : 600), `${med.toFixed(1)} ms`);
}

/* -- 14. round 3 of the map (2026-12-19): hubs, labs and stories around them, one colour system — SYNTHETIC worlds only ---------- */
{
  /* Measured 2026-12-19 on the spec values (reported to the owner, not changed): */
  const DARK_LOW = ['structure', 'chain'], LIGHT_LOW = ['structure', 'chain', 'knowledge', 'attention', 'story2'];
  const DARK_CLOSE = ['knowledge/choice', 'choice/attention', 'obstacle/klass', 'story/obstacle'], LIGHT_CLOSE = ['choice/attention', 'structure/chain', 'story/obstacle'];
  const { createHash } = await import('node:crypto');
  /* (a) Was "additive" (a world without "hub"/"look" placed exactly as before round 3). Owner 2026-12-19 reversed it: EVERY world
   * with regions has its hubs and clearings, so towers moved in every world (accepted). Now: hubs everywhere, and the placement is
   * deterministic — two fresh builds give the same fingerprint, and the fingerprints are pinned (re-taken 2026-12-19 after the change). */
  /* 2026-12-25: the roads by what they join (key, from, to) — their lines follow the bundled trails now (`rgTrails.ts`), checked below. */
  const fp = (i) => createHash('sha1').update(JSON.stringify([[...i.pos], [...i.anchors], [...i.areas].map(([k, a]) => [k, a.at]), i.roads.map((r) => [r.key, r.from, r.to])])).digest('hex').slice(0, 16);
  /* Round 4 (2026-12-19): the border edges now come from the field arcs (their count changed by design), so the fingerprint leaves
   * them out; places, anchors, names and roads were re-taken on the round-3 HEAD and are identical after round 4. */
  /* Re-taken 2026-12-19 (part B fixes): hub clearings take sites away only after the blue noise (stability), runs fixed after the final rounds too. */
  /* Re-taken 2026-12-21: the towers of a region stand in the order of their heights (`standUnits`), many needs weigh as two at most. */
  /* Re-taken 2026-12-23 (owner: a laboratory stands like a tower): checked entry by entry against the 2026-12-21 places — without the
     laboratory all four fingerprints identical; with it only the laboratory moved (off its hub's ring into the region of its needs),
     its hub slot freed, two roads from its needs added, at most 17 of the towers moved by the room it makes (by 70 at most), names unmoved. */
  /* Re-taken 2026-12-25 (the paths bundled into trails, `rgTrails.ts`): the roads now count by what they join (key, from, to), their
     lines follow the trails. Taken with the new fingerprint on the code before the trails and after them — identical: no place, anchor,
     name or road moved or changed by the bundling. */
  const before = { '250/7/nohints': '338ed4a0eee55157', '250/7/hints': '7a4a10196c9109cd', '120/11/nohints': 'a4312daea0cbb3bc', '120/11/hints': '76b42096a3c00a74' };
  const got = {};
  for (const [n, seed] of [[250, 7], [120, 11]]) {
    const raw = F.generatedWorld({ places: n, stories: Math.max(4, Math.round(n / 25)), seed });
    const w = G.readWorld(raw);
    const ln = L.linesOf(w, raw.flows);
    const ids = [...w.places.keys()];
    const third = Math.floor(ids.length / 3);
    const hints = H.readMapHints({ regions: [{ name: 'A', towers: ids.slice(0, third), regions: [{ name: 'A1', towers: ids.slice(0, 15) }, { name: 'A2', towers: ids.slice(15, 30) }] }, { name: 'B', towers: ids.slice(third, 2 * third) }, { name: 'C', towers: ids.slice(2 * third) }], labs: [{ of: 'ws1', needs: [ids[3], ids[20]] }] });
    const lin = { hints, isTower: (id) => w.places.has(id), needs: (id) => w.places.get(id)?.needs ?? [], episodes: [{ id: 'ep1', name: 'E', parts: [{ id: 's1', name: 'a', towers: [ids[5], ids[6]] }], checkpoints: [], towers: [] }], labs: [{ id: 'ws1', name: 'L', towers: [ids[3], ids[20], ids[40]], review: [], methods: [] }], lessons: [] };
    const anchors = V.islandAnchors(LY.layersOf(lin));
    for (const h of [H.NO_HINTS, hints]) {
      const i = IS.islandFresh(w, ln, RG.rgInputOf(w, () => undefined, h), anchors);
      got[`${n}/${seed}/${h === H.NO_HINTS ? 'nohints' : 'hints'}`] = fp(i);
      const again = fp(IS.islandFresh(w, ln, RG.rgInputOf(w, () => undefined, h), anchors));
      const want = i.map.nodes.size + 1;
      /* 2026-12-23 (owner): every anchor on a hub but the laboratories — they stand like towers, never on a hub. */
      truth(`hubs everywhere (${n}, ${h === H.NO_HINTS ? 'no hints' : 'hints without hub/look'}): a hub per region + Start, every anchor on a hub but the laboratories, deterministic`, i.hubs.size === want && i.hubs.has('~start') && [...i.anchors.values()].every((a) => (a.kind === 'lab') === (a.hub === undefined)) && again === fp(i), `${i.hubs.size}/${want} hubs, ${[...i.anchors.values()].filter((a) => (a.kind === 'lab') !== (a.hub === undefined)).length} anchors against the rule`);
    }
  }
  check('placement fingerprints (places, anchors, names, roads) as pinned after the laboratories stand like towers (2026-12-23)', got, before);

  /* (b) The default hub of a thing (rgHubs.defaultHub): majority leaf, else the lowest common region, else the world (Start). */
  {
    const nodes = new Map([['A', { parent: null }], ['A1', { parent: 'A' }], ['A2', { parent: 'A' }], ['B', { parent: null }]]);
    const leafOf = new Map([['a', 'A1'], ['b', 'A1'], ['c', 'A2'], ['d', 'B']]);
    const dh = (a) => HB.defaultHub({ nodes, leafOf }, { id: 'x', kind: 'lab', ...a });
    check('default hub: most in one leaf → that leaf; one each in two parts → the group; across groups → Start; a story\'s start tower and "edge" decide', [
      dh({ towers: ['a', 'b', 'c'] }), dh({ towers: ['a', 'c'] }), dh({ towers: ['a', 'd'] }), dh({ towers: [] }), dh({ towers: ['a', 'b', 'c'], core: ['c'] }),
      HB.defaultHub({ nodes, leafOf }, { id: 'e', kind: 'story', towers: ['a', 'b'], start: 'd' }), HB.defaultHub({ nodes, leafOf }, { id: 'e', kind: 'story', towers: ['a', 'b'], edge: true })
    ], ['A1', 'A', HB.WORLD_HUB, HB.WORLD_HUB, 'A2', 'B', HB.WORLD_HUB]);
  }

  /* (c) A Chemia-like world (spec §6, SYNTHETIC): 86 towers in 14 regions of 4 groups, 8 labs + a shared worksheet, the story „Sowa z rysą". */
  const raw = F.generatedWorld({ places: 86, stories: 4, seed: 19 });
  const w = G.readWorld(raw);
  const ln = L.linesOf(w, raw.flows);
  const ids = [...w.places.keys()];
  const groups = [
    ['Budowa i przemiany materii', ['Budowa materii', 'Substancje i mieszaniny', 'Reakcje chemiczne', 'Utlenianie i redukcja']],
    ['Powietrze, woda i skały', ['Tlen, wodór, powietrze', 'Woda i roztwory', 'Węgiel i skały']],
    ['Kwasy, zasady i sole', ['Wodorotlenki, kwasy, odczyn', 'Sole', 'Tlenki i amfoteryczność', 'Metale']],
    ['Chemia organiczna', ['Węglowodory', 'Pochodne węglowodorów', 'Związki w organizmach']]
  ];
  const leafNames = groups.flatMap(([, l]) => l);
  const per = Math.floor(ids.length / leafNames.length);
  const towersOf = new Map(leafNames.map((n, i) => [n, ids.slice(i * per, i === leafNames.length - 1 ? ids.length : (i + 1) * per)]));
  const keyOf = new Map();
  groups.forEach(([, l], g) => l.forEach((n, j) => keyOf.set(n, `h:${g}/h:${j}`)));
  const labAt = [['lab-spektro', 'Budowa materii'], ['lab-bilans', 'Substancje i mieszaniny'], ['lab-obieg', 'Tlen, wodór, powietrze'], ['lab-woda', 'Woda i roztwory'],
    ['lab-odczyn', 'Wodorotlenki, kwasy, odczyn'], ['lab-metale', 'Utlenianie i redukcja'], ['lab-amfo', 'Tlenki i amfoteryczność'], ['lab-mineraly', 'Węgiel i skały']];
  const T = (n, k) => towersOf.get(n)[k];
  const labs = [
    ...labAt.map(([id, n], i) => ({ id, name: id, towers: [T(n, 0), T(n, 1), T(leafNames[(i + 5) % 14], 2)], review: [T(n, 0), T(n, 1)], methods: [] })),
    { id: 'ark-wspolny', name: 'Arkusz wspólny', towers: [T('Budowa materii', 2), T('Sole', 2), T('Węglowodory', 2)], review: [T('Budowa materii', 2), T('Sole', 2), T('Węglowodory', 2)], methods: [] },
    { id: 'lab-span', name: 'Lab across two parts', towers: [T('Budowa materii', 3), T('Reakcje chemiczne', 3)], review: [T('Budowa materii', 3), T('Reakcje chemiczne', 3)], methods: [] }
  ];
  const sowa = towersOf.get('Węgiel i skały').slice(0, 5);
  const episodes = [
    { id: 'ep-sowa', name: 'Sowa z rysą', parts: [{ id: 's1', name: '1', towers: sowa.slice(0, 3) }, { id: 's2', name: '2', towers: sowa.slice(3) }], checkpoints: [], towers: [] },
    { id: 'ep-span', name: 'A story across two parts', parts: [{ id: 's1', name: '1', towers: [T('Sole', 4), T('Metale', 4)] }], checkpoints: [], towers: [] }
  ];
  const rawHints = {
    look: 'station',
    regions: groups.map(([name, l], g) => ({ name, regions: l.map((n) => ({ name: n, towers: towersOf.get(n), ...(n === 'Woda i roztwory' ? { hub: { things: ['lab-woda'], intro: 'flow-woda' } } : {}) })) }))
  };
  const hints = H.readMapHints(rawHints);
  const lin = { hints, isTower: (id) => w.places.has(id), needs: (id) => w.places.get(id)?.needs ?? [], episodes, labs, lessons: [] };
  const lay = LY.layersOf(lin);
  const isl = IS.islandFresh(w, ln, RG.rgInputOf(w, () => undefined, hints), V.islandAnchors(lay));
  const map = isl.map;
  check('chemia: 4 groups, 14 regions; a hub for every region and one for the world (Start)', [map.regions.length, [...map.nodes.values()].filter((n) => n.children.length === 0).length, isl.hubs.size, isl.hubs.get(HB.WORLD_HUB)?.x, isl.hubs.get(HB.WORLD_HUB)?.y, isl.look], [4, 14, 19, isl.home[0], isl.home[1], 'station']);
  /* 2026-12-23 (owner): a laboratory stands like a tower with its needs — in their region, never on a hub (was: on its region's hub). */
  check('chemia: every lab stands in the region of its needs (the region listed in spec §6), never on a hub', labAt.map(([id]) => [isl.anchors.get(id)?.leaf, isl.anchors.get(id)?.hub ?? null]), labAt.map(([, n]) => [keyOf.get(n), null]));
  check('chemia: the shared worksheet (a need in each of three groups) stands in the first of them by key, a lab spanning two parts of a group in one of them; neither on a hub', [isl.anchors.get('ark-wspolny')?.leaf, ['h:0/h:0', 'h:0/h:2'].includes(isl.anchors.get('lab-span')?.leaf), isl.anchors.get('ark-wspolny')?.hub ?? null, isl.anchors.get('lab-span')?.hub ?? null], ['h:0/h:0', true, null, null]);
  check('chemia: „Sowa z rysą" (all five towers in Węgiel i skały) has its gate on that hub; a story across two parts on its group hub', [isl.anchors.get('ep-sowa')?.hub, isl.anchors.get('ep-span')?.hub], [keyOf.get('Węgiel i skały'), 'h:2']);
  const hubOfW = isl.hubs.get(keyOf.get('Woda i roztwory'));
  /* 2026-12-23: a laboratory listed in a hub's things stands like a tower all the same; the hub keeps its intro. */
  check('chemia: an explicit hub lists its things and its intro (last slot), fixed order; a laboratory listed there stands in its region like a tower', [hubOfW.slots.map((x) => `${x.kind}:${x.id}`), isl.anchors.get('lab-woda')?.hub ?? null, isl.anchors.get('lab-woda')?.leaf], [['intro:flow-woda'], null, keyOf.get('Woda i roztwory')]);
  /* 2026-12-23 — the import check `hubLab`: a laboratory listed in a hub is told where it stands instead; the region it names is the
     island's (each of the eight labs), a tie (the shared worksheet across three groups, the lab across two parts) names none. */
  {
    const allHub = { ...rawHints, regions: rawHints.regions.map((g, i) => (i === 0 ? { ...g, hub: { things: labs.map((l) => l.id) } } : g)) };
    const hw = CK.viewChecks({ ...lin, hints: H.readMapHints(allHub), rawHints: allHub, label: (id) => id }).filter((x) => x.code === 'hubLab');
    const named = hw.map((x) => [x.ids[0], /in the region "([^"]+)"/.exec(x.message)?.[1] ?? null]);
    check('import check hubLab: a warning per listing (all labs at a group hub, lab-woda at its own); each named region is the island\'s; a tie names none',
      [hw.length, named.filter(([, n]) => n !== null).filter(([id, n]) => isl.anchors.get(id)?.leaf !== keyOf.get(n)).map(([id]) => id), [...new Set(named.filter(([, n]) => n === null).map(([id]) => id))].sort()],
      [labs.length + 1, [], ['ark-wspolny', 'lab-span']]);
  }
  let inClear = 0, minGap = Infinity;
  for (const h of isl.hubs.values()) for (const p of isl.pos.values()) { const d = Math.hypot(p[0] - h.x, p[1] - h.y); if (d < h.clear - 1) inClear += 1; minGap = Math.min(minGap, d - h.clear); }
  check('chemia: towers keep out of every hub clearing; placement clean (no close pairs, none outside)', [inClear, isl.placement.inClearings, isl.placement.closePairs, isl.placement.outside], [0, 0, 0, 0]);
  console.log(`info chemia: fallback ${isl.placement.fallback}, nearest tower to a clearing edge ${minGap.toFixed(1)} world units, island ${isl.ms.total.toFixed(0)} ms`);
  let tooNear = 0;
  for (const n of map.nodes.values()) for (const c of n.children) { const a = isl.hubs.get(n.key), b = isl.hubs.get(c); if (Math.hypot(a.x - b.x, a.y - b.y) < (a.clear + b.clear) * 0.7 - 1) tooNear += 1; }
  check('chemia: a group hub stands clear of its parts\' hubs (never on one of them)', tooNear, 0);
  check('chemia: every region\'s name stands on a plate below its hub', [...isl.areas.values()].every((a) => { const h = isl.hubs.get(a.key); return h !== undefined && a.at[0] === h.x && a.at[1] < h.y; }), true);
  /* The route of the story starts at its gate on the hub ring and runs through its towers in order. */
  const conqC = () => false;
  const layC = LY.layersOf({ ...lin, conquered: conqC });
  const routes = V.routesOf(isl, layC, null);
  const rs = routes.find((r) => r.id === 'ep-sowa');
  const gate = isl.anchors.get('ep-sowa');
  /* 2026-12-25: the line is curved now — its places are the points that are a tower or the gate (in order, each once). */
  const placesOn = (pts) => { const out = []; for (let k = 0; k < pts.length; k += 2) { const x = pts[k], y = pts[k + 1]; const id = Math.hypot(gate.x - x, gate.y - y) < 0.5 ? '~gate' : [...isl.pos].find(([, p]) => Math.hypot(p[0] - x, p[1] - y) < 0.5)?.[0]; if (id !== undefined && out[out.length - 1] !== id) out.push(id); } return out; };
  check('chemia: the story route starts at its gate and runs through its five towers; story palette (magenta, then lime)', [rs.points[0] === gate.x && rs.points[1] === gate.y, placesOn(rs.points).length, rs.colour, routes.find((r) => r.id === 'ep-span').colour, rs.role], [true, 6, CO.roleColour('story', 'dark'), CO.roleColour('story2', 'dark'), true]);
  /* The layer: hubs shown by level, satellites drawn at their hub, docking lines only for a chosen lab. */
  const L0 = (at, item = null) => V.regionLayerOf({ island: isl, lines: ln, at, tower: null, lens: 'map', activeLine: null, isFlow: false, stageSet: null, layers: layC, item, conquered: conqC, topIndex: V.topIndexOf(map), hue: () => [27, 42, 68], order: new Map(), progress: () => ({ done: 0, total: 1 }), regionName: (k) => [`R ${k}`], sub: () => '', anchorName: (id) => id, look: () => 'new', ready: () => false });
  const l0 = L0(null), l1 = L0('h:1'), l2 = L0(keyOf.get('Węgiel i skały'));
  /* Evening 2026-12-19 (owner, point 4): every hub at every level — the focused one most (emph 2), its path and children less (1), the
     rest quiet (0, dim); never hidden. */
  const emphOf = (l) => Object.fromEntries(l.hubs.map((h) => [h.key, h.emph]));
  check('layer: hubs shown — every hub at every level (never hidden); the island: Start most, the group hubs second; a group: itself most, Start and its 3 parts second; a region of towers: itself most (focused; its spokes only in the station look)', [
    l0.hubs.length === isl.hubs.size && l1.hubs.length === isl.hubs.size && l2.hubs.length === isl.hubs.size, emphOf(l0)[HB.WORLD_HUB], Object.entries(emphOf(l1)).filter(([, e]) => e >= 1).map(([k, e]) => k + ':' + e).sort(), emphOf(l2)[keyOf.get('Węgiel i skały')], l2.hubs.filter((h) => h.focused).map((h) => [h.key, h.spokes.length])
  ], [true, 2, [HB.WORLD_HUB + ':1', 'h:1:2', 'h:1/h:0:1', 'h:1/h:1:1', 'h:1/h:2:1'].sort(), 2, [[keyOf.get('Węgiel i skały'), 0]]]);
  check('layer: things at a shown hub are satellites at every level (the island: Start\'s and the group hubs\' things); the laboratories stand like towers at every level, tappable inside the focus (2026-12-23)', [l0.buildings.filter((b) => b.hub !== undefined).map((b) => b.id).sort(), l1.buildings.some((b) => b.id === 'lab-woda' && b.hub === undefined && b.pick && b.low3d === false), l0.buildings.filter((b) => b.kind === 'lab').length, l0.buildings.some((b) => b.kind === 'lab' && b.pick)], [[], true, labs.length, false]); // 2026-12-27 (owner): no story stands at a hub any more — its person is its one sign
  /* 2026-12-26: its roads lie on the grass for all time — no docking lines are laid over them in the landscape (the station look keeps them). */
  check('layer: no docking lines in the landscape, a chosen laboratory changes none of the ways', [l2.docks.length, L0(keyOf.get('Węgiel i skały'), { kind: 'lab', id: 'lab-mineraly' }).docks.length], [0, 0]);
  check('layer: region tints at most 14 % (GROUP_TINT_MAX), whatever the conquest', l0.areas.every((a) => a.strength <= CO.GROUP_TINT_MAX + 1e-9), true);

  /* (d) Colours: the role table — every line / ring role against the ground ≥ 3 : 1; neighbouring roles ≥ 25 % apart in luminance. */
  for (const theme of ['dark', 'light']) {
    const g = CO.roleColour('ground', theme);
    const lineRoles = ['structure', 'chain', 'knowledge', 'choice', 'attention', 'obstacle', 'klass', 'story', 'story2'];
    const ratio = Object.fromEntries(lineRoles.map((r) => [r, Math.round(CO.contrast(CO.roleColour(r, theme), g) * 100) / 100]));
    const low = lineRoles.filter((r) => ratio[r] < 3);
    console.log(`info colours ${theme}: contrast to the ground ${JSON.stringify(ratio)}`);
    /* Reported, not changed (spec): the quiet structure and chain greys are below 3 : 1 by design of their values. */
    check(`colours ${theme}: roles below 3 : 1 against the ground (reported, the spec values kept)`, low, theme === 'dark' ? DARK_LOW : LIGHT_LOW);
    const lum = (r) => CO.luminance(CO.roleColour(r, theme));
    const pairs = [['knowledge', 'choice'], ['choice', 'attention'], ['attention', 'obstacle'], ['story', 'story2'], ['obstacle', 'klass'], ['knowledge', 'klass'], ['structure', 'chain'], ['story', 'obstacle']];
    const diff = (a, b) => { const x = lum(a), y = lum(b); return Math.abs(x - y) / Math.max(x, y); };
    const close = pairs.filter(([a, b]) => diff(a, b) < 0.25).map(([a, b]) => `${a}/${b}`);
    console.log(`info colours ${theme}: luminance difference of neighbouring roles ${JSON.stringify(Object.fromEntries(pairs.map(([a, b]) => [`${a}/${b}`, Math.round(diff(a, b) * 100)])))} %`);
    check(`colours ${theme}: neighbouring role pairs under 25 % luminance difference (reported; told apart by shape: ring vs line vs hexagon)`, close, theme === 'dark' ? DARK_CLOSE : LIGHT_CLOSE);
  }
  check('colours: the light variant inverts lightness and keeps the hue', (() => { const d = CO.rgbToHsl(CO.roleColour('knowledge', 'dark')), l = CO.rgbToHsl(CO.roleColour('knowledge', 'light')); return [Math.abs(d[0] - l[0]) < 2, Math.abs(d[2] + l[2] - 1) < 0.01]; })(), [true, true]);
  check('colours: four group tints, desaturated (HSL saturation ≤ 0.5), parts of a group vary in lightness only', [CO.GROUP_TINT_HEX.length, CO.GROUP_TINT_HEX.every((h, i) => CO.rgbToHsl(CO.groupTint(i, 0, 'dark'))[1] <= 0.5), Math.abs(CO.rgbToHsl(CO.groupTint(2, -1, 'dark'))[0] - CO.rgbToHsl(CO.groupTint(2, 1, 'dark'))[0]) < 3], [4, true, true]);
}

/* -- 13. the map tour on the real map: seven steps, each with text in all three languages; started by itself once per world --------------- */
{
  const { readFile } = await import('node:fs/promises');
  /* Evening 2026-12-19: the seen mark lives in tourSeen.ts (storage + cookie + memory). */
  const tourSrc = (await readFile(`${W}regions/MapTour.tsx`, 'utf8')) + (await readFile(`${W}regions/tourSeen.ts`, 'utf8'));
  const steps = /TOUR_STEPS = \[([^\]]*)\]/.exec(tourSrc)?.[1].split(',').map((x) => x.trim().replace(/'/g, '')) ?? [];
  /* GUARDIANS-ORDER §9: the tour is extended by the guardians in three short steps (the guardian, the challenge, the people). */
  check('tour: seven steps — island, region, tower, guardian, challenge, person, legend', steps.join(','), 'island,region,tower,guardian,challenge,person,legend');
  const texts = {};
  for (const l of ['en', 'de', 'pl']) texts[l] = JSON.parse(await readFile(`src/locales/${l}/cogitaWorld.json`, 'utf8')).tour;
  truth('tour: every step has a title and a text in en, de and pl', ['en', 'de', 'pl'].every((l) => steps.every((k) => typeof texts[l].step?.[k]?.title === 'string' && typeof texts[l].step?.[k]?.text === 'string')), '');
  truth('tour: the seen mark is kept per world on this device (cg-wm-tour:<scope>) and the card closes with Esc', /'cg-wm-tour:'/.test(tourSrc) && /Escape/.test(tourSrc) && /role="dialog"/.test(tourSrc), '');
  const view = await readFile(`${W}regions/MapView.tsx`, 'utf8');
  /* 2026-12-22 (owner's order, part A): the tour never starts by itself — no `tour.auto`, no self-start; the house opens it
     (app-wm-tour-arrow-check proves the arrow and the house). */
  truth('view: one-region worlds open inside their region; the tour never starts by itself (no tour.auto, no tourWanted)', /map\.regions\.length === 1 \? map\.regions\[0\]!\.key/.test(view) && !/tour\.auto|tourWanted\(/.test(view), '');
}

/* -- 15. 2026-12-25 — the conquered look in 2D (`map3d/m3Banner.ts`, `regions/rgBanner.ts`, `WorldPillars.tsx`) -------------------------- */
{
  const place = (due, dueShare, dot) => ({ due, dueShare, dot });
  check('conquered look: without the learner\'s model the held tone comes from the scene — fresh 1, soon due 0.65, a few / some / many cards due 0.55 / 0.42 / 0.3',
    [BN.heldOfPlace(place(false, 0, 'green')), BN.heldOfPlace(place(false, 0, 'yellow')), BN.heldOfPlace(place(true, 0.1, 'orange')), BN.heldOfPlace(place(true, 0.3, 'orange')), BN.heldOfPlace(place(true, 0.7, 'orange'))], [1, 0.65, 0.55, 0.42, 0.3]);
  const px = [[0.5, 1], [4, 0.6], [30, 0.6], [80, 1]].map(([r, up]) => [BN.bannerPx(r, up, 'phone'), BN.bannerPx(r, up, 'desktop')]);
  truth('conquered look 2D: the banner\'s pole never shorter than BANNER_MIN_PX (phone 18, desktop 16), else BANNER_POLE tower radii upright', px[0][0] === 18 && px[0][1] === 16 && px[1][1] === 16 && Math.abs(px[2][1] - BN.BANNER_POLE * 30 * 0.6) < 1e-9 && Math.abs(px[3][0] - BN.BANNER_POLE * 80) < 1e-9, JSON.stringify(px));
  /* drawn on a recording canvas: filled in its tone; quiet = line art (no fill in a colour, the cloth's outline in its quiet colour) */
  const rec = () => {
    const calls = [], o = { fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', lineJoin: '' };
    const ctx = new Proxy(o, { get: (t, k) => (k in t ? t[k] : (...a) => { if (k === 'fill') calls.push(['fill', t.fillStyle]); if (k === 'stroke') calls.push(['stroke', t.strokeStyle]); void a; }), set: (t, k, v) => { t[k] = v; return true; } });
    return { ctx, calls };
  };
  const look = { dark: false, ink: [30, 30, 30] }, loud = rec(), quiet = rec();
  const top = RB.drawBanner(loud.ctx, 100, 100, 30, 0.3, false, look);
  RB.drawBanner(quiet.ctx, 100, 100, 30, 0.3, true, look);
  const tone = CO.rgbCss(BN.bannerColour(0.3, false)), soft = CO.rgbCss(BN.quietOf(BN.bannerColour(0.3, false), true)), rim = CO.rgbCss(BN.bannerRim(false));
  truth('conquered look 2D: the banner stands on the top\'s middle, its cloth filled in the held tone over the pale rim; quiet: line art only (the outline in its quiet colour)',
    top === 70 && loud.calls.some(([k, c]) => k === 'fill' && c === tone) && loud.calls.some(([k, c]) => k === 'stroke' && c === rim)
      && !quiet.calls.some(([k, c]) => k === 'fill' && c !== rim) && quiet.calls.some(([k, c]) => k === 'stroke' && c === soft), JSON.stringify({ loud: loud.calls.length, quiet: quiet.calls }));
  /* the pillars draw it from sprites: one small canvas per look, then one drawImage per banner */
  {
    let made = 0;
    const images = [];
    globalThis.OffscreenCanvas = class { constructor(w, h) { made += 1; this.width = w; this.height = h; } getContext() { return rec().ctx; } };
    const target = rec();
    target.ctx.getTransform = () => ({ a: 2, b: 0 });
    target.ctx.drawImage = (...a) => { images.push(a); };
    const tops = [[100, 0.8, false], [300, 0.8, false], [500, 0.8, false], [700, 0.8, true]].map(([x, tone, q]) => RB.drawBannerSprite(target.ctx, x, 200, 24, tone, q, look));
    delete globalThis.OffscreenCanvas;
    truth('conquered look 2D: from the sprite cache — one sprite per look (2 for 3 loud + 1 quiet banners), one drawImage per banner, the pole\'s top returned', made === 2 && images.length === 4 && tops.every((y) => y === 176), JSON.stringify({ made, images: images.length, tops }));
  }
  const { readFile } = await import('node:fs/promises');
  const pil = await readFile(`${W}WorldPillars.tsx`, 'utf8');
  truth('conquered look 2D: the pillars draw the banner for every conquered tower (tone from RegionLayer.held, else the scene), the due flag only on towers not drawn as conquered, the conquered ring fully lit',
    /if \(a\.conquered\) \{[^}]*drawBannerSprite\(ctx, X, Yt, pole, regions\.held\?\.get\(p\.id\) \?\? heldOfPlace\(p\)/.test(pil) && /if \(p\.due && !a\.conquered\)/.test(pil) && /band\(-Math\.PI \/ 2, Math\.PI \* 1\.5, rgbCss\(p\.perfect \? pal\.star : pal\.lit\), HELD_RING_IN\)/.test(pil));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
