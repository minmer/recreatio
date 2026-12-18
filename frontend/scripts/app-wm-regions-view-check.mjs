/**
 * 2026-12-17/18 — THE REGIONS VIEW ("regiony (test)", `src/app/cogita/worldmap/regions/`), without a browser and on SYNTHETIC worlds
 * only (`wmFixtures.ts` generatedWorld, own blocks/areas/hints) — never a real world:
 *   1. names: tower short names (whole words), region names wrapped into lines (never cut);
 *   2. `settings.mapHints`: read (also nested regions), unknown keys named at every depth;
 *   3. regions: every tower in exactly one region per level, 3–8 parts a level, towers only where a level holds ≤ 15;
 *      sources (hint › part › area › proposal), nested hints (the deepest listing wins), the `"structure": "up"` hierarchy;
 *   4. land: every region of every level ONE contiguous set of hex cells, inside its parent; each tower on its own cell;
 *   5. roles: border towers face the region they link to, core in the middle, edge at the rim;
 *   6. determinism and stability (a few added towers move few others — measured);
 *   7. lines: one connector per neighbouring pair with the right weight; lens and tower arcs only between towers of the region;
 *   8. round 3, ONE ISLAND: built once per input hash (cache, determinism); tower places identical for every focus / lens / tower;
 *      all towers always drawn, one ground (trees never within a tower or a building); Start has roads, every road ends at a
 *      tower / Start / building; heights and discs equal to the classic scene; every tower inside its territory, no border within
 *      a pillar; anchors placed; labels never overlap, ≤ 5 tower names a screen; continuous level of detail; few crossings;
 *      small worlds; stability; time of the island and of one frame's region overlay;
 *  10. import: nested mapHints pass the check, "@name" resolved at every depth;
 *  11. time: ~250 and ~600 generated towers.
 *
 *   node scripts/app-wm-regions-view-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-regions-view-'));
const W = 'src/app/cogita/worldmap/';
const entries = {
  short: `${W}regions/rgShort.ts`, hints: `${W}regions/rgHints.ts`, rg: `${W}regions/rgBuild.ts`, lens: `${W}regions/rgLenses.ts`, scene: `${W}regions/rgScene.ts`,
  graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, state: `${W}wmState.ts`, fx: `${W}wmFixtures.ts`,
  island: `${W}regions/rgIsland.ts`, view: `${W}regions/rgView.ts`, draw: `${W}regions/rgDraw.ts`, sceneOf: `${W}wmScene.ts`, geom: `${W}wmGeometry.ts`, wisl: `${W}wmIsland.ts`, cam: `${W}wmCamera.ts`,
  layers: `${W}regions/rgLayers.ts`, checks: `${W}regions/rgChecks.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [SH, H, RG, LN, SC, G, L, S, F, IS, V, RD, SN, GE, WI, CAM, LY, CK] = await Promise.all(Object.keys(entries).map(load));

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
  check('land (250): each tower on its own cell, inside its deepest region', [[...at.values()].filter((n) => n > 1).length, wrong], [0, 0]);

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
  const qp = LN.qpathLine({ id: 'q', title: 'Q', promise: '', steps: [{ kind: 'place', place: 'p3' }, { kind: 'place', place: 'nowhere' }], anchors: [], check: null, deeper: null }, lines, w250);
  check('lens paths: tower steps in order, unknown towers dropped', qp.stops, [{ tower: 'p3', mark: '1' }]);
  const ses = LN.sessionLine('s', 'Lekcja', [['p5', 'p6'], ['p6', 'p7']], w250);
  check('lens lesson: items in order, numbered', ses.stops.map((s) => `${s.tower}:${s.mark}`), ['p5:1', 'p6:1', 'p7:2']);
  /* Arcs only between towers of the shown region: lens lines and a chosen tower. */
  const leaf = leaves(m250).sort((a, b) => b.towers.length - a.towers.length)[0];
  const inLeaf = new Set(leaf.towers);
  const outside = [...w250.places.keys()].filter((id) => !inLeaf.has(id));
  const mixed = { id: 'mix', name: 'Mix', kind: 'qpath', stops: [leaf.towers[0], outside[0], leaf.towers[1], leaf.towers[2], 'unknown', outside[1], leaf.towers[3]].map((tower) => ({ tower })) };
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
  paths: [{ id: 'q1', name: 'Pytanie', promise: 'Zrozumiesz, skąd kamień.', steps: ['p150', 'p30'], anchors: [], check: { kind: 'questions', count: 3 } }],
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
  regionName: (key) => SH.wrapName(isl.map.nodes.get(key).name ?? `Region ${key}`), sub: (x) => `${x.pct} %`, anchorName: (id) => id, look: looksOf, ready: () => false,
  layers: o.layers === false ? null : layers250, item: o.item ?? null, conquered: conq250
});
const leafNodes = leaves(isl.map);
const bigLeaf = [...leafNodes].sort((a, b) => b.towers.length - a.towers.length)[0];
const storyLine = LN.storyLines(lines250, w250)[0];
const choices = [
  { name: 'world' }, ...isl.map.regions.map((r) => ({ name: `region ${r.key}`, at: r.key })), { name: 'leaf', at: bigLeaf.key },
  { name: 'tower', at: bigLeaf.key, tower: bigLeaf.towers[0] }, { name: 'tower far', tower: ids250[200] },
  { name: 'lens story', lens: 'stories', line: storyLine, flow: true }, { name: 'lens stage', lens: 'stage', stage: new Set(ids250.slice(0, 40)) },
  { name: 'item story', lens: 'stories', item: { kind: 'story', id: 'ep1' } }, { name: 'item story 2', lens: 'stories', item: { kind: 'story', id: 'ep2' } },
  { name: 'item lab', item: { kind: 'lab', id: 'ws1' } }, { name: 'item path', lens: 'paths', item: { kind: 'path', id: 'q1' } }, { name: 'item lesson', lens: 'lesson', item: { kind: 'lesson', id: 'les1' } },
  { name: 'item story in a region', at: isl.map.regions[0].key, item: { kind: 'story', id: 'ep1' } }
];
{
  const place = (s) => JSON.stringify(s.places.map((p) => [p.id, p.x, p.y]));
  const fixedLayer = (l) => JSON.stringify([l.areas.map((a) => [a.key, a.at, a.rings.length]), l.buildings.map((b) => [b.id, b.x, b.y]), l.roads, l.connectors.map((c) => [c.key, c.x, c.y]), l.edges.length]);
  const ref = { scene: place(V.viewScene(baseScene, isl, ext, lines250, null)), layer: fixedLayer(layerFor({})) };
  let samePlace = 0, sameLayer = 0, sameGround = 0, allTowers = 0;
  const dimmedCounts = [];
  for (const c of choices) {
    const sc = V.viewScene(baseScene, isl, ext, lines250, c.tower ?? null);
    const ly = layerFor(c);
    if (place(sc) === ref.scene) samePlace += 1;
    if (fixedLayer(ly) === ref.layer) sameLayer += 1;
    if (sc.ground === isl.ground && sc.extent === ext) sameGround += 1;
    if (sc.places.length === w250.places.size) allTowers += 1;
    dimmedCounts.push(`${c.name}:${ly.dimmed?.size ?? 0}`);
  }
  check(`fixed places: ${choices.length} choices (world, every top region, a leaf, towers, lenses, story/lab/path/lesson chosen) — tower positions identical`, samePlace, choices.length);
  check('fixed places: regions, name anchors, buildings, roads, connectors, borders identical for every choice', sameLayer, choices.length);
  check('one ground: the island\'s ground and extent for every choice (trees never move, never re-planted)', sameGround, choices.length);
  check('always towers: every choice draws all 250 towers (focus only dims, never replaces them with trees)', allTowers, choices.length);
  console.log(`info dimmed per choice: ${dimmedCounts.join(' ')}`);
  check('positions: the scene stands on the island\'s places', baseScene.places.every((p) => p.x === isl.pos.get(p.id)[0] && p.y === isl.pos.get(p.id)[1]), true);
  const r0 = isl.map.regions[0].key, r1 = isl.map.regions[1].key;
  const a = layerFor({ at: r0 }), b = layerFor({ at: r1 });
  check('another region: only what is strong changes (the dimmed set swaps), nothing is added or removed', [a.areas.length === b.areas.length, a.buildings.length === b.buildings.length, [...a.dimmed].every((id) => !isl.map.nodes.get(r0).towers.includes(id))], [true, true, true]);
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
  check('roads: every road from Start / a harbour ends at a real tower', isl.roads.filter((r) => !endOk(r.from) || !isl.pos.has(r.to)).map((r) => r.key), []);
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
    if ([...isl.pos.values()].some((p) => Math.hypot(p[0] - s.x, p[1] - s.y) < IS.TOWER_R + IS.BUILDING_R)) bad.push(`${s.id}:tower`);
    if (spots.some((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 2 * IS.BUILDING_R)) bad.push(`${s.id}:building`);
    if (s.form === 'building' && names.some((n) => Math.hypot(n[0] - s.x, n[1] - s.y) < S3 * 0.9)) bad.push(`${s.id}:name`);
    if (s.form === 'building' && s.leaf !== null && !inRings(s.x, s.y, isl.areas.get(s.leaf).rings)) bad.push(`${s.id}:outside`);
    if (s.form !== 'building' && s.tower !== null && !edgeIds.has(s.id)) { const p = isl.pos.get(s.tower); if (Math.hypot(p[0] - s.x, p[1] - s.y) > S3 * 3.5) bad.push(`${s.id}:far`); }
  }
  check(`anchors: every layer anchor placed (${anchors250.length} of ${anchors250.length}, from the layer model)`, spots.length, anchors250.length);
  check('anchors: buildings inside their region, off towers, names and each other; gates/harbours next to their first tower', bad, []);
  check('anchors: "at" decides the building\'s tower; labs/lessons are buildings, stories/paths gates or harbours', [isl.anchors.get('ws2').tower, spots.every((s) => (s.kind === 'lab' || s.kind === 'lesson') === (s.form === 'building'))], ['p90', true]);
  console.log(`info anchors: ${spots.map((s) => `${s.id}=${s.form}@${s.tower}`).join(' ')}`);
}

/* Labels on a screen: region names never overlap; at most five tower names, never on a region name or a building. */
const camAt = (cx, cy, s) => CAM.viewOf({ cx, cy, s, rot: -20, fore: Math.sin((50 * Math.PI) / 180) }, 390, 520);
{
  const ctx = fakeCtx();
  let overlapNames = 0, overlapTower = 0, maxTower = 0, shownLevels = [];
  const leafAt = isl.areas.get(bigLeaf.key).at;
  const ep1At = isl.pos.get(layers250.stories[0].stations[0].tower);
  for (const [cx, cy, item] of [[ext.cx, ext.cy, null], [...leafAt, null], [...ep1At, { kind: 'story', id: 'ep1' }], [...ep1At, { kind: 'lab', id: 'ws1' }]]) for (const s of [0.08, 0.15, 0.3, 0.6, 1.2, 2]) {
    const v = camAt(cx, cy, s);
    const layer = layerFor({ at: s >= 0.6 && item === null ? bigLeaf.key : null, item });
    const names = RD.planNames(ctx, v, layer, 390, 520);
    const shownArea = new Map(layer.areas.map((a) => [a.key, RD.nameShown(a, v.s)]));
    const bld = RD.drawMarks(ctx, v, layer, shownArea, ink, 390, 520);
    for (let i = 0; i < names.length; i += 1) for (let j = i + 1; j < names.length; j += 1) if (meets(names[i].box, names[j].box)) overlapNames += 1;
    const cands = [];
    for (const [id, p] of isl.pos) { const [x, y] = CAM.toScr(v, p[0], p[1], 20); if (x > 0 && y > 0 && x < 390 && y < 520 && 28 * s >= 12) cands.push({ id, box: [x - 30, y - 9, x + 30, y + 9] }); }
    const stopB = RD.stopBoxes(v, layer);
    const kept = RD.towerNameSet(cands, layer.namePrio, layer.nameBudget, [...names.map((n) => n.box), ...bld.map((b) => b.box), ...stopB], [195, 260]);
    maxTower = Math.max(maxTower, kept.size);
    const keptBoxes = cands.filter((c) => kept.has(c.id)).map((c) => c.box);
    for (let i = 0; i < keptBoxes.length; i += 1) { if ([...names.map((n) => n.box), ...bld.map((b) => b.box), ...stopB].some((b) => meets(b, keptBoxes[i]))) overlapTower += 1; for (let j = i + 1; j < keptBoxes.length; j += 1) if (meets(keptBoxes[i], keptBoxes[j])) overlapTower += 1; }
    shownLevels.push(`${s}:${names.length}n/${kept.size}t`);
  }
  check('labels: region names never overlap each other (24 cameras, far to near, with and without a chosen story/lab)', overlapNames, 0);
  check('labels: tower names never overlap each other, a region name, a building, a harbour/signpost or a role badge', overlapTower, 0);
  truth('labels: at most five tower names per screen', maxTower <= 5, `max ${maxTower}`);
  console.log(`info labels per camera (zoom: region names / tower names): ${shownLevels.join(' ')}`);
  /* Level of detail is continuous: a name fades in and out, never jumps (no zoom step changes it by more than 0.35). */
  let jump = 0;
  for (const a of isl.areas.values()) for (let s = 0.05; s < 3; s *= 1.08) if (Math.abs(RD.nameShown(a, s * 1.08) - RD.nameShown(a, s)) > 0.35) jump += 1;
  check('level of detail: region names fade continuously with the zoom (no jump)', jump, 0);
}

/* -- 8b. Layers as places and routes (round 3, phase 2) ---------------------------------------------------------------------- */
{
  const real = (x, y) => [...isl.pos.values()].some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.5) || [...isl.anchors.values()].some((s) => Math.hypot(s.x - x, s.y - y) < 0.5);
  const all = [null, { kind: 'story', id: 'ep1' }, { kind: 'lab', id: 'ws1' }, { kind: 'path', id: 'q1' }, { kind: 'lesson', id: 'les1' }];
  let routes = 0, badEnds = [];
  for (const item of all) for (const rt of layerFor({ item }).routes) {
    routes += 1;
    const n = rt.points.length / 2;
    if (n < 2) badEnds.push(`${rt.id}:short`);
    for (let k = 0; k < n; k += 1) if (!real(rt.points[2 * k], rt.points[2 * k + 1])) badEnds.push(`${rt.id}:${k}`);
    const spot = isl.anchors.get(rt.id);
    if (spot === undefined || spot.x !== rt.points[0] || spot.y !== rt.points[1]) badEnds.push(`${rt.id}:start`);
  }
  check(`routes: every route (stories, the chosen path and lesson — ${routes} drawn over 5 choices) starts at its harbour/gate/signpost/building and every point is a real tower`, badEnds, []);
  const quiet = layerFor({});
  check('routes: at the default lens the episodes are drawn (quiet), no path or lesson route', [quiet.routes.map((r) => `${r.id}:${r.kind}:${r.strong}`)], [['ep1:story:false', 'ep2:story:false']]);
  check('routes: choosing an item makes only its route strong; a path is a dotted trail, a lesson a full line', [
    layerFor({ item: { kind: 'story', id: 'ep1' } }).routes.filter((r) => r.strong).map((r) => r.id),
    layerFor({ item: { kind: 'path', id: 'q1' } }).routes.filter((r) => r.kind === 'path').map((r) => [r.strong, r.dotted]),
    layerFor({ item: { kind: 'lesson', id: 'les1' } }).routes.filter((r) => r.kind === 'lesson').map((r) => [r.strong, r.dotted])
  ], [['ep1'], [[true, true]], [[true, false]]]);
  const e1 = quiet.routes.find((r) => r.id === 'ep1'), e2 = quiet.routes.find((r) => r.id === 'ep2');
  check('routes: two episodes over the same stretch run side by side (metro lines: opposite slots)', [e1.offsets[1], e2.offsets[1]], [-0.5, 0.5]);
  check('routes: the episode from the edge starts at a harbour (on the coast), the other at a gate', [isl.anchors.get('ep1').form, isl.anchors.get('ep2').form === 'harbour' || isl.anchors.get('ep2').form === 'gate'], ['harbour', true]);
  const ep1L = layers250.stories.find((s) => s.id === 'ep1');
  check('routes: the checkpoint after part 1 stands between its last station and the next', layerFor({ item: { kind: 'story', id: 'ep1' } }).routes.find((r) => r.id === 'ep1').checkpoints.length, ep1L.checkpoints.length);

  /* Roles and missing prerequisites on the map (badges) — the same as in the panel. */
  const st = layerFor({ item: { kind: 'story', id: 'ep1' } }).stops;
  const at = (id) => { const p = isl.pos.get(id); return st.find((s) => s.x === p[0] && s.y === p[1]); };
  check('story: towers marked by role — required (missing: red), taught, refreshed, side knowledge', [at(notConq[0])?.role, at(notConq[0])?.missing, at('p3')?.role, at('p20')?.role, at('p4')?.role], ['required', true, 'taught', 'refreshed', 'story']);
  check('story: the model names the missing required tower (panel: "Uwaga: do zrozumienia potrzebujesz …")', ep1L.missing, [notConq[0]]);
  const lb = layerFor({ item: { kind: 'lab', id: 'ws1' } }).stops;
  const lAt = (id) => { const p = isl.pos.get(id); return lb.find((s) => s.x === p[0] && s.y === p[1]); };
  const ws1 = layers250.labs.find((l) => l.id === 'ws1');
  check('lab: needed towers (missing red) vs used ones on the map; closed while a needed tower is missing', [lAt(notConq[1])?.role, lAt(notConq[1])?.missing, lAt('p11')?.role, ws1.open, ws1.missing >= 1], ['need', true, 'use', false, true]);
  check('path: its steps numbered in order', layerFor({ item: { kind: 'path', id: 'q1' } }).stops.map((s) => s.mark), ['1', '2']);
  check('lesson: its items numbered (a tower of two items keeps its first)', layerFor({ item: { kind: 'lesson', id: 'les1' } }).stops.map((s) => s.mark), ['1', '1', '2', '2']);
  const dimOf = (item) => layerFor({ item }).dimmed;
  check('choosing an item: only its towers stay strong (the rest dimmed), buildings of other items dimmed', [dimOf({ kind: 'lab', id: 'ws1' }).has('p11'), dimOf({ kind: 'lab', id: 'ws1' }).has('p150'), layerFor({ item: { kind: 'lab', id: 'ws1' } }).buildings.filter((b) => !b.dim).map((b) => b.id)], [false, true, ['ws1']]);

  /* The far zoom: regions, not towers — pillars grow in continuously. */
  const L0 = quiet;
  const sc = (s) => RD.towerScale(L0, s);
  let jumps = 0;
  for (let s = 0.05; s < 3; s *= 1.08) if (Math.abs(sc(s * 1.08) - sc(s)) > 0.35) jumps += 1;
  check('zoom: no pillar at the far zoom (whole island), small ones in the middle, full near; continuous', [sc(0.1), sc(0.3) > 0 && sc(0.3) < 1, sc(0.6), jumps], [0, true, 1, 0]);
  const fitS = Math.min(390, 520) / (2 * ext.radius);
  const topNames = L0.areas.filter((a) => a.parent === null).map((a) => RD.nameShown(a, fitS));
  check(`zoom: the whole island (zoom ${fitS.toFixed(3)}) shows no tower and every top region's name`, [sc(fitS), topNames.every((x) => x > 0.5)], [0, true]);

  /* Layout inputs: the layers' anchors move things, learner state never. */
  const b0 = IS.islandBuilds();
  const otherLearner = S.stateOf(w250, lines250, F.fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const a2 = V.islandAnchors(LY.layersOf({ ...layerIn250, conquered: (id) => otherLearner.places.get(id)?.conquered === true, storyAt: () => ({ part: 's2' }) }));
  check('layout: another learner (conquered, story position) gives the same anchors → the cached island, no build', [IS.islandOf(w250, lines250, inputOf(w250), a2) === isl, IS.islandBuilds() - b0], [true, 0]);
  const noEdge = V.islandAnchors(LY.layersOf({ ...layerIn250, hints: H.readMapHints({ at: [{ of: 'ws2', tower: 'p90' }] }) }));
  const i3 = IS.islandOf(w250, lines250, inputOf(w250), noEdge);
  check('layout: other layer hints (a story no longer from the edge) → another hash, built again; towers stay where they were', [i3.hash !== isl.hash, IS.islandBuilds() - b0, [...isl.pos].every(([id, p]) => i3.pos.get(id)[0] === p[0] && i3.pos.get(id)[1] === p[1])], [true, 1, true]);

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
    if (v.s < layer.innerBelow && layer.innerLanes.has(l.section)) continue;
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
  check(`no hints, ${n} towers: every tower placed inside its region, Start with roads, land around`, [finite, i2.pos.size, outside, i2.roads.length + [...ln.sections.values()].filter((s) => s.from === HOME).length > 0, i2.ground.land.length > 0], [true, n, 0, true, true]);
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
  const radius = new Map(lay.areas.map((a) => [a.key, a.radius]));
  const parentR = lay.edges.map((x) => (x.parent === null ? Infinity : radius.get(x.parent) ?? Infinity));
  const boxes = lay.edges.map((x) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < x.points.length; i += 2) { x0 = Math.min(x0, x.points[i]); x1 = Math.max(x1, x.points[i]); y0 = Math.min(y0, x.points[i + 1]); y1 = Math.max(y1, x.points[i + 1]); } return [x0, y0, x1, y1]; });
  for (const s of [0.1, 0.3, 0.6, 1.2]) for (let k = 0; k < 5; k += 1) {
    const v = camAt(e.cx, e.cy, s);
    const t0 = performance.now();
    RD.drawBorders(ctx, v, lay, parentR, boxes, [-1e9, -1e9, 1e9, 1e9], ink);
    RD.drawRoads(ctx, v, lay, ink);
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
    `export { linesOf } from '${C}worldmap/wmLines';`, `export { readPath } from '${C}worldmap/wmPaths';`, `export { stateOf } from '${C}worldmap/wmState';`,
    `export { fakeLearner } from '${C}worldmap/wmFixtures';`, `export { regionsDataOf } from '${C}worldmap/regions/useRegionsData';`,
    `export { viewChecks } from '${C}worldmap/regions/rgChecks';`, `export { RegionsView } from '${C}worldmap/regions/RegionsView';`,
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
  const paths = lib.docs('qpath').map((d) => M.readPath(d.id, d.data));
  const data = M.regionsDataOf(lib, world, lines, cards, paths);
  const warns = M.viewChecks({ ...data.layerInput, ...data.checkInput });
  check('example (regions-example.json) through the layer model: 0 view warnings', warns.map((w) => w.message), []);
  const docs = { story: lib.docs('episode').length, lab: lib.docs('worksheet').length, path: paths.length, lesson: lib.docs('classsession').length };
  const placed = { story: data.layers.stories.length, lab: data.layers.labs.length, path: data.layers.paths.length, lesson: data.layers.lessons.length };
  check(`example: every layer placed (episodes ${docs.story}, labs ${docs.lab}, question paths ${docs.path}, lessons ${docs.lesson}) and every anchor on the island`, [placed, data.layers.anchors.every((a) => data.island.anchors.has(a.id))], [docs, true]);
  console.log(`info example: ${world.places.size} towers, ${data.map.regions.length} top regions (${data.map.sources.join(' › ')}), ${data.island.anchors.size} anchors: ${[...data.island.anchors.values()].map((s) => `${s.kind}=${s.form}`).join(' ')}`);
  const state = M.stateOf(world, lines, M.fakeLearner({ knowness: {} }), { levels: 3, knownShare: 0.8 });
  const nameOf = (id) => world.entries.get(id)?.label ?? id;
  const html = (initial, debug = false) => M.renderToStaticMarkup(M.createElement(M.RegionsView, {
    data, world, lines, state, t: M.t, nameOf, lineColour: new Map(), pillarWidth: 1, heightScale: 1, buttons: () => [], canLearn: true,
    act: { review: () => undefined }, explore: () => undefined, goal: null, levels: 3, debug, under: null, initial
  }));
  const story = data.layers.stories[0], lab = data.layers.labs[0], qp = data.layers.paths[0], les = data.layers.lessons[0];
  const panels = {
    story: story === undefined ? '' : html({ item: { kind: 'story', id: story.id } }),
    lab: lab === undefined ? '' : html({ item: { kind: 'lab', id: lab.id } }),
    path: qp === undefined ? '' : html({ item: { kind: 'path', id: qp.id } }),
    lesson: les === undefined ? '' : html({ item: { kind: 'lesson', id: les.id } }),
    station: html({ tower: story?.stations[0]?.tower ?? [...world.places.keys()][0] }),
    region: html({ at: data.map.regions.find((r) => r.children.length > 0)?.key ?? data.map.regions[0].key, regionPanel: true }),
    check: html({}, true)
  };
  check('panels: story, lab, question path, lesson, station, region and the view check each render (static markup)', Object.entries(panels).map(([k, h]) => `${k}:${/data-rg-panel="|data-rg-view-checks=/.test(h)}`), Object.keys(panels).map((k) => `${k}:true`));
  check('story panel: leading question, start, parts, towers by role; the missing-prerequisite warning when required towers are not conquered', [
    story.question === undefined || panels.story.includes('data-rg-question'), /data-rg-missing="\d+"/.test(panels.story) === (story.missing.length > 0), panels.story.includes(M.t('cogitaMapView.role.required')) === story.required.length > 0 || story.required.length === 0
  ], [true, true, true]);
  check('story panel: the warning reads "Note: to understand it you need …" naming the missing towers', story.missing.length === 0 || panels.story.includes('Note: to understand it you need'), true);
  check('lab panel: open or closed with how many towers are missing, needed vs used', [panels.lab.includes(`data-rg-lab-open="${lab.open ? 'yes' : 'no'}"`), lab.open || panels.lab.includes(M.t('cogitaMapView.lab.missing', { count: lab.missing }))], [true, true]);
  check('path panel: promise, steps and the closing check', [panels.path.includes(qp.promise.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')), panels.path.includes('data-rg-path-check=')], [true, true]);
  check('station panel: "Stopping here" first, rows that switch the lens and focus the item, then state and actions', [panels.station.indexOf(M.t('cogitaRegions.station.title')) < panels.station.indexOf('data-rg-lead='), /data-rg-station-row=""/.test(panels.station)], [true, true]);
  check('region panel: conquered/all, the items through it, its sub-regions, "Check the region" and "Win back the fading"', [/data-rg-done=/.test(panels.region), /data-rg-subregion=/.test(panels.region), /data-rg-check=""/.test(panels.region), /data-rg-review=/.test(panels.region)], [true, true, true, true]);
  check('view check (authors): the panel lists the warnings (none for the example)', panels.check.includes('data-rg-view-checks="0"'), true);
  /* Without any mapHints the same base still shows (proposal regions, layers at their towers). */
  const plain = await M.memoryBase({ ...example, settings: [] });
  if ('error' in plain) throw new Error(plain.error);
  const pc = (await plain.lib.cards()).cards;
  const pi = M.worldInputOf(plain.lib, pc);
  const pw = M.readWorld(pi), pl = M.linesOf(pw, pi.flows);
  const pd = M.regionsDataOf(plain.lib, pw, pl, pc, plain.lib.docs('qpath').map((d) => M.readPath(d.id, d.data)));
  check('no mapHints: the example still shows — regions, every tower placed, every layer anchored', [pd.map.regions.length >= 2, pd.island.pos.size === pw.places.size, pd.layers.anchors.every((a) => pd.island.anchors.has(a.id))], [true, true, true]);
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
