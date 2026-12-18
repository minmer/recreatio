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
 *   8. labels: never overlapping, dropped by priority; labs inside their region, never at its rim or on a name;
 *   9. the scene for the classic pillars: only the region's towers, the plain look, no classic marks;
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
  graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, state: `${W}wmState.ts`, fx: `${W}wmFixtures.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [SH, H, RG, LN, SC, G, L, S, F] = await Promise.all(Object.keys(entries).map(load));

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
  truth('order: the region next to Start is one most others build on', outW(nearest.key) === Math.max(...m250.regions.map((r) => outW(r.key))), nearest.key);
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

/* -- 8. Labels, labs --------------------------------------------------------------------------------------------------------------- */
{
  const items = [
    { id: 'rest1', x: 0, y: 0, w: 40, h: 10, prio: 3 },
    { id: 'chosen', x: 10, y: 2, w: 40, h: 10, prio: 0 },
    { id: 'fading', x: 100, y: 0, w: 40, h: 10, prio: 2 },
    { id: 'next', x: 110, y: 4, w: 40, h: 10, prio: 1 },
    { id: 'free', x: 300, y: 0, w: 40, h: 10, prio: 3 },
    { id: 'underName', x: 500, y: 0, w: 40, h: 10, prio: 0 }
  ];
  const kept = SC.planLabels(items, [[480, -10, 520, 10]]);
  check('labels: overlapping ones dropped by priority (chosen › next › fading › rest), none on a blocked box', [...kept].sort(), ['chosen', 'free', 'next']);
  const boxes = items.filter((i) => kept.has(i.id)).map((l) => [l.x - l.w / 2, l.y - l.h / 2, l.x + l.w / 2, l.y + l.h / 2]);
  check('labels: the kept ones never overlap', boxes.some((a, i) => boxes.some((b, j) => i < j && SC.overlaps(a, b))), false);
  check('labels: priority order', ['a', 'b', 'c', 'd'].map((id) => SC.towerPrio(id, { chosen: 'a', next: 'b', fading: new Set(['c']) })), [0, 1, 2, 3]);
  /* Labs: a lab per tower of the largest leaf (more labs than free inner cells: some get none). */
  /* Nine labs / episodes spread over the world (like a real base), plus a stress case of 40 on the first towers. */
  const labs = [...m250.towers.values()].filter((_, i) => i % 27 === 0).slice(0, 9).map((t, i) => ({ id: `lab${i}`, tower: t.id }));
  { const many = RG.labSpots(m250, [...m250.towers.values()].slice(0, 40).map((t, i) => ({ id: `x${i}`, tower: t.id }))); console.log(`info labs stress: ${[...many.values()].filter((x) => x !== null).length}/40 of 40 labs on the first 40 towers found a free cell`); }
  const spots = RG.labSpots(m250, labs);
  const leafOfCell = new Map(m250.cells.map((c) => [`${c.q},${c.r}`, c.path[c.path.length - 1]]));
  const towerCells = new Set([...m250.towers.values()].map((t) => `${t.q},${t.r}`));
  const nameCells = new Set([...m250.nodes.values()].flatMap((n) => { const k = cellOfXY(n.centre[0], n.centre[1]).split(',').map(Number); return [-1, 0, 1].map((d) => `${k[0] + d},${k[1]}`); }));
  let placed = 0, bad = 0, rims = 0;
  const used = new Set();
  for (const lab of labs) {
    const sp = spots.get(lab.id);
    if (sp === null) continue;
    placed += 1;
    const id = `${sp.q},${sp.r}`;
    const leaf = m250.towers.get(lab.tower).leaf;
    if (DIRS.some(([dq, dr]) => leafOfCell.get(`${sp.q + dq},${sp.r + dr}`) !== leaf)) rims += 1;
    if (leafOfCell.get(id) !== leaf || towerCells.has(id) || nameCells.has(id) || used.has(id)) bad += 1;
    used.add(id);
  }
  console.log(`info labs: ${placed}/${labs.length} placed, ${rims} of them on a rim cell (no inner cell left)`);
  check('labs: inside their tower\'s deepest region (inner cells first), never on a tower, a name anchor or another lab', bad, 0);
  check('labs: nine spread labs all find a place', placed, labs.length);
}

/* -- 9. The scene for the classic pillars ------------------------------------------------------------------------------------- */
{
  const lines = L.linesOf(w250, F.generatedWorld({ places: 250, stories: 10, seed: 7 }).flows);
  const state = S.stateOf(w250, lines, F.fakeLearner({ knowness: Object.fromEntries([...w250.cards.keys()].slice(0, 300).map((k) => [k, 3])) }));
  const looks = new Map([...m250.towers.keys()].map((id) => [id, LN.towerLook(state.places.get(id), 0)]));
  truth('look: a learner with some known cards has conquered and new towers', [...looks.values()].includes('conquered') && [...looks.values()].includes('new'), [...new Set(looks.values())].join(','));
  const leaf = leaves(m250).find((n) => n.towers.some((id) => looks.get(id) === 'conquered')) ?? leaves(m250)[0];
  const labels = new Set(leaf.towers.slice(0, 3));
  const ls = SC.leafScene({ world: w250, lines, state, map: m250, leaf: leaf.key, colour: [42, 120, 214], look: (id) => looks.get(id), short: (id) => SH.shortName(w250.places.get(id).label), labels, levels: 0, labs: [{ x: 1, y: 2 }], neighbourName: (k) => k });
  check('scene: exactly the towers of the region, at their layout positions', [ls.scene.places.map((p) => p.id).sort(), ls.scene.places.every((p) => p.x === m250.towers.get(p.id).x && p.y === m250.towers.get(p.id).y)], [[...leaf.towers].sort(), true]);
  check('scene: no lines, junctions, links, blocks or Start of the classic map', [ls.scene.lanes.length, ls.scene.junctions.length, ls.scene.links.length, ls.scene.blocks.length, ls.scene.home], [0, 0, 0, 0, null]);
  check('scene: no classic marks (rings, stars, due flags, discs, dots, placement/implied rings)', ls.scene.places.filter((p) => p.levels !== 0 || p.perfect || p.due || p.discs.length > 0 || p.dot !== null || p.placed || p.implied || p.knowledge.known + p.knowledge.learning + p.knowledge.faded > 0).length, 0);
  check('scene: names only on the kept towers', ls.scene.places.filter((p) => p.label !== '').map((p) => p.id).sort(), [...labels].sort());
  check('scene: flags on the conquered, outlines on the met', [[...ls.plain.flags].sort(), [...ls.plain.outlined].sort()], [leaf.towers.filter((id) => looks.get(id) === 'conquered').sort(), leaf.towers.filter((id) => looks.get(id) === 'met').sort()]);
  const hs = ls.scene.places.map((p) => [looks.get(p.id), Math.round(6 + 3.6 * Math.sqrt(p.own))]);
  truth('scene: height shows the level reached (conquered towers stand higher than not-started ones)', hs.filter(([l]) => l === 'conquered').every(([, h]) => h > 6) && hs.filter(([l]) => l === 'new').every(([, h]) => h <= 7), JSON.stringify(hs.slice(0, 4)));
  const sides = [...ls.plain.sides.keys()];
  check('scene: a mark at the foot of every border tower, towards the region it faces', sides.sort(), leaf.towers.filter((id) => m250.towers.get(id).role === 'border').sort());
  truth('scene: neighbours as closed outlines with names', ls.outlines.length > 0 && ls.outlines.every((o) => o.points.length >= 12 && o.name !== ''), `${ls.outlines.length} neighbours`);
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
