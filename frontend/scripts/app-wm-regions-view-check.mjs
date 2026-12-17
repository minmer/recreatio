/**
 * 2026-12-17 — THE REGIONS VIEW ("regiony (test)", `src/app/cogita/worldmap/regions/`), without a browser and on SYNTHETIC worlds
 * only (`wmFixtures.ts` generatedWorld, own blocks/parts/hints) — never a real world:
 *   1. short names: whole words only, never cut mid-word, a hint wins;
 *   2. `settings.mapHints`: read, unknown keys named;
 *   3. regions: every tower in exactly one region, sizes, the source order (hint › part › area › proposal);
 *   4. land: each region ONE contiguous set of hex cells, enough cells, each tower on its own cell of its own region;
 *   5. roles: border towers have a prerequisite across the border and stand on the side facing that region, core towers in the
 *      middle, edge towers (nobody needs them) at the rim;
 *   6. determinism (same input → identical layout) and stability (a few added towers move few others — measured);
 *   7. lenses and look (lines through towers, map edges, labels ≤ 5, tower looks);
 *   8. time: ~250 and ~600 generated towers.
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
  short: `${W}regions/rgShort.ts`, hints: `${W}regions/rgHints.ts`, rg: `${W}regions/rgBuild.ts`, lens: `${W}regions/rgLenses.ts`,
  graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, state: `${W}wmState.ts`, fx: `${W}wmFixtures.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [SH, H, RG, LN, G, L, S, F] = await Promise.all(Object.keys(entries).map(load));

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, ok, info = '') => check(`${name}${info === '' ? '' : ` (${info})`}`, ok, true);

/* -- 1. Short names ---------------------------------------------------------------------------------------------------------- */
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
    const prefix = parts.every((p, j) => p === original[j]);
    if (!prefix || (s.endsWith('…') && head.length > SH.SHORT_MAX && parts.length > 1)) bad += 1;
  }
  check('short: 400 generated labels — always a prefix of whole words, never over the limit unless one word', bad, 0);
}

/* -- 2. Hints ------------------------------------------------------------------------------------------------------------------ */
{
  const h = H.readMapHints({ regions: [{ name: 'A', towers: ['p1'] }, { name: 'empty' }], short: [{ of: 'p1', name: 'Eins' }], at: [{ of: 'ws1', tower: 'p2' }] });
  check('hints: read (an empty region dropped)', [h.regions.length, h.regions[0].name, h.short.get('p1'), h.at.get('ws1')], [1, 'A', 'Eins', 'p2']);
  check('hints: unknown keys named, known ones silent', H.mapHintsProblems({ regions: [{ name: 'A', towers: [], colour: 'red' }], extra: 1, short: [], at: [] }).map((p) => `${p.where}.${p.key}`), ['mapHints.extra', 'mapHints.regions[0].colour']);
  check('hints: a complete example has no problems', H.mapHintsProblems({ regions: [{ name: 'A', towers: ['@a'], areas: ['@b'] }], short: [{ of: '@a', name: 'A' }], at: [{ of: '@ws', tower: '@a' }] }), []);
}

/* -- Helpers ------------------------------------------------------------------------------------------------------------------- */
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const inputOf = (world, part = () => undefined, hints = H.NO_HINTS) => RG.rgInputOf(world, part, hints);
const contiguous = (map) => {
  const bad = [];
  for (const r of map.regions) {
    const cells = map.cells.filter((c) => c.region === r.key);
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
    if (seen.size !== set.size) bad.push(r.key);
  }
  return bad;
};
const cellOfXY = (x, y) => { const c = 28; const qf = (Math.sqrt(3) / 3 * x - y / 3) / c, rf = (2 / 3 * y) / c; return `${Math.round(qf)},${Math.round(rf)}`; };
const generated = (places, seed = 7) => G.readWorld(F.generatedWorld({ places, stories: Math.max(4, Math.round(places / 25)), seed }));

/* -- 3./4./5. A generated world of 250 towers ------------------------------------------------------------------------------- */
const w250 = generated(250);
const m250 = RG.regionMapOf(inputOf(w250));
{
  const all = m250.regions.flatMap((r) => r.towers);
  check('regions (250): every tower in exactly one region', [all.length, new Set(all).size, w250.places.size], [250, 250, 250]);
  const sizes = m250.regions.map((r) => r.towers.length);
  truth('regions (250): proposal sizes 30–60 (one smaller rest allowed)', sizes.filter((n) => n < RG.REGION_MIN || n > RG.REGION_MAX).length <= 1, `sizes ${sizes.join(',')}`);
  check('regions (250): source = proposal', m250.sources, ['proposal']);
  check('land (250): each region one contiguous area', contiguous(m250), []);
  const lacking = m250.regions.filter((r) => m250.cells.filter((c) => c.region === r.key).length < r.towers.length).map((r) => r.key);
  check('land (250): every region has at least as many cells as towers', lacking, []);
  const at = new Map();
  let wrong = 0;
  for (const t of m250.towers.values()) {
    const id = cellOfXY(t.x, t.y);
    at.set(id, (at.get(id) ?? 0) + 1);
    if (!m250.cells.some((c) => `${c.q},${c.r}` === id && c.region === t.region)) wrong += 1;
  }
  check('land (250): each tower on its own cell, inside its region', [[...at.values()].filter((n) => n > 1).length, wrong], [0, 0]);

  /* Roles. */
  const towers = [...m250.towers.values()];
  const borderOk = towers.filter((t) => t.role === 'border').every((t) => {
    const p = w250.places.get(t.id);
    return [...p.needs, ...p.builds].some((n) => m250.regionOf.get(n) === t.faces);
  });
  truth('roles: every border tower has a prerequisite edge to the region it faces', borderOk, `${towers.filter((t) => t.role === 'border').length} border towers`);
  /* Facing: a border tower is nearer to the faced region than the average tower of its region. */
  let facingGood = 0, facingAll = 0;
  for (const r of m250.regions) {
    const mine = towers.filter((t) => t.region === r.key);
    for (const t of mine.filter((x) => x.role === 'border')) {
      const f = m250.regions.find((x) => x.key === t.faces).centre;
      const dist = (x) => Math.hypot(x.x - f[0], x.y - f[1]);
      const mean = mine.reduce((s, x) => s + dist(x), 0) / mine.length;
      facingAll += 1;
      if (dist(t) <= mean) facingGood += 1;
    }
  }
  truth('roles: border towers stand on the side facing their region (≥ 90 % nearer than their region\'s average)', facingGood >= 0.9 * facingAll, `${facingGood}/${facingAll}`);
  const edgeOk = towers.filter((t) => t.role === 'edge').every((t) => w250.places.get(t.id).builds.length === 0);
  truth('roles: edge towers are needed by nobody', edgeOk, `${towers.filter((t) => t.role === 'edge').length} edge towers`);
  /* Core nearer to the region's centre than the average inner tower. */
  let coreGood = 0, coreAll = 0;
  for (const r of m250.regions) {
    const mine = towers.filter((t) => t.region === r.key);
    const d = (x) => Math.hypot(x.x - r.centre[0], x.y - r.centre[1]);
    const meanAll = mine.reduce((s, x) => s + d(x), 0) / mine.length;
    for (const t of mine.filter((x) => x.role === 'core')) { coreAll += 1; if (d(t) <= meanAll) coreGood += 1; }
  }
  truth('roles: core towers stand in the middle (nearer to the centre than the region\'s average)', coreAll === 0 || coreGood === coreAll, `${coreGood}/${coreAll}`);
  /* Edge towers at the rim: a neighbour cell that belongs to no region. */
  const owned = new Set(m250.cells.map((c) => `${c.q},${c.r}`));
  let rimGood = 0, rimAll = 0;
  for (const t of towers.filter((x) => x.role === 'edge')) {
    const [q, r] = cellOfXY(t.x, t.y).split(',').map(Number);
    rimAll += 1;
    if (DIRS.some(([dq, dr]) => !owned.has(`${q + dq},${r + dr}`))) rimGood += 1;
  }
  console.log(`info edge towers on the outer rim: ${rimGood}/${rimAll}`);
  truth('roles: most edge towers at the outer rim (≥ 60 %)', rimAll === 0 || rimGood >= 0.6 * rimAll, `${rimGood}/${rimAll}`);
  /* The foundation region next to Start. */
  const nearest = [...m250.regions].sort((a, b) => Math.hypot(...a.centre) - Math.hypot(...b.centre))[0];
  const outW = (k) => { let n = 0; for (const p of w250.places.values()) for (const x of p.needs) if (m250.regionOf.get(x) === k && m250.regionOf.get(p.id) !== k) n += 1; return n; };
  truth('order: the region next to Start is one most others build on', outW(nearest.key) === Math.max(...m250.regions.map((r) => outW(r.key))), nearest.key);
  check('stats: inside share in 0..1, pulling towers named for every region below 80 %', m250.regions.filter((r) => r.inside < 0 || r.inside > 1 || (RG.leaky(r) && r.pulling.length === 0)).map((r) => r.key), []);
  console.log(`info regions (250): ${m250.regions.map((r) => `${r.key}:${r.towers.length}/${Math.round(r.inside * 100)}%`).join(' ')}`);
}

/* -- 6. Determinism and stability -------------------------------------------------------------------------------------------- */
const pack = (m) => JSON.stringify([...m.towers.values()].map((t) => [t.id, t.region, Math.round(t.x), Math.round(t.y), t.role]));
check('determinism: the same world twice → the identical layout', pack(RG.regionMapOf(inputOf(generated(250)))) === pack(m250), true);
{
  /* Add three towers at the end that need existing towers. */
  const base = F.generatedWorld({ places: 250, stories: 10, seed: 7 });
  const extra = ['p40', 'p120', 'p200'].map((need, i) => ({ id: `extra${i}`, kinds: ['topic'], label: `Dodatek ${i}`, refs: [{ field: 'wymaga', to: need, prerequisite: 'up' }] }));
  const cards = extra.map((e) => ({ key: `q/${e.id}`, question: `q/${e.id}`, about: [e.id] }));
  const more = G.readWorld({ ...base, entries: [...base.entries, ...extra, ...cards.map((c) => ({ id: c.question, kinds: ['question'], label: c.question, refs: [] }))], cards: [...base.cards, ...cards] });
  const m2 = RG.regionMapOf(inputOf(more));
  let moved = 0, far = 0, regionChanged = 0;
  for (const [id, a] of m250.towers) {
    const b = m2.towers.get(id);
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 1) moved += 1;
    if (d > 28 * 4) far += 1;
    if ((m250.regions.find((r) => r.key === a.region)?.towers.length ?? 0) > 0 && !m2.regions.some((r) => r.towers.includes(id) && r.towers.includes(m250.regions.find((x) => x.key === a.region).towers[0]))) regionChanged += 1;
  }
  console.log(`info stability: +3 towers → ${moved}/250 towers moved at all, ${far}/250 moved more than 4 cells, ${regionChanged}/250 changed region company`);
  truth('stability: adding 3 towers leaves at least half of the towers exactly where they were', moved <= 125, `${moved} moved`);
  truth('stability: adding 3 towers moves at most 15 % of the towers further than 4 cells', far <= 37, `${far} far`);
  truth('stability: adding 3 towers changes the region company of at most 5 % of the towers', regionChanged <= 12, `${regionChanged}`);
}

/* -- Sources: part, area, hint ----------------------------------------------------------------------------------------------- */
{
  const w = generated(120, 11);
  const ids = [...w.places.keys()];
  const partOf = (id) => (Number(id.slice(1)) < 60 ? 'Teil A' : 'Teil B');
  const mp = RG.regionMapOf(inputOf(w, partOf));
  check('source: two parts → two regions named after them', [mp.sources, mp.regions.map((r) => r.name).sort()], [['part'], ['Teil A', 'Teil B']]);
  /* Areas: nested blocks, the top one counts. */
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
  /* A hint wins over the part, per tower and per area. */
  const hints = H.readMapHints({ regions: [{ name: 'Moje', towers: ['p1', 'p2', 'p3'] }] });
  const mh = RG.regionMapOf(inputOf(w, partOf, hints));
  check('source: a hint wins over the part (its towers form the first region)', [mh.sources, [...(mh.regions.find((r) => r.name === 'Moje')?.towers ?? [])].sort()], [['hint', 'part'], ['p1', 'p2', 'p3']]);
  const ha = RG.regionMapOf(inputOf(wa, () => undefined, H.readMapHints({ regions: [{ name: 'Przez dział', areas: ['blk/top1'] }] })));
  { const got = new Set(ha.regions.find((r) => r.name === 'Przez dział')?.towers ?? []); check('source: a hint per area takes all 70 towers below it (also of nested blocks; small left-over groups may join)', [...wa.places.keys()].filter((id) => Number(id.slice(1)) < 70).every((id) => got.has(id)), true); }
  check('land: part/area/hint maps are contiguous too', [contiguous(mp), contiguous(ma), contiguous(mh)], [[], [], []]);
  void ids;
}
{
  const small = RG.regionMapOf(inputOf(generated(18, 3)));
  check('small world (18 towers): one region', small.regions.length, 1);
}

/* -- 7. Lenses and look -------------------------------------------------------------------------------------------------------- */
{
  const lines = L.linesOf(w250, F.generatedWorld({ places: 250, stories: 10, seed: 7 }).flows);
  const stories = LN.storyLines(lines, w250);
  truth('lens stories: every story a line through existing towers', stories.length > 0 && stories.every((l) => l.stops.every((s) => w250.places.has(s.tower))), `${stories.length} lines`);
  const ep = LN.episodeLine({ id: 'e1', name: 'Odcinek', towers: ['p9'], segments: [{ links: { towers: ['p1', '@missing'] } }, { links: { towers: ['p2', 'p1'] } }] }, (r) => (w250.places.has(r) ? r : null));
  check('lens stories: an episode by segments (number marks), unknown refs dropped, no tower twice', ep.stops, [{ tower: 'p1', mark: '1' }, { tower: 'p2', mark: '2' }, { tower: 'p9' }]);
  const qp = LN.qpathLine({ id: 'q', title: 'Q', promise: '', steps: [{ kind: 'place', place: 'p3' }, { kind: 'place', place: 'nowhere' }], anchors: [], check: null, deeper: null }, lines, w250);
  check('lens paths: tower steps in order', qp.stops, [{ tower: 'p3', mark: '1' }]);
  const ses = LN.sessionLine('s', 'Lekcja', [['p5', 'p6'], ['p6', 'p7']], w250);
  check('lens lesson: items in order, numbered', ses.stops.map((s) => `${s.tower}:${s.mark}`), ['p5:1', 'p6:1', 'p7:2']);
  const r0 = m250.regions[0];
  const edges = LN.mapEdges(m250, w250, r0.key);
  truth('lens map: edges touch the region; crossing edges flagged', edges.every(([a, b, cross]) => (m250.regionOf.get(a) === r0.key || m250.regionOf.get(b) === r0.key) && cross === (m250.regionOf.get(a) !== m250.regionOf.get(b))), `${edges.length} edges`);
  check('look: conquered / fading / met / new', [
    LN.towerLook({ conquered: true, learning: 0, saturation: 'full' }, 0), LN.towerLook({ conquered: true, learning: 0, saturation: 'full' }, 2),
    LN.towerLook({ conquered: false, learning: 1, saturation: 'partly' }, 0), LN.towerLook({ conquered: false, learning: 0, saturation: 'never' }, 0)
  ], ['conquered', 'fading', 'met', 'new']);
  const lab = LN.labelled({ towers: r0.towers, goal: r0.towers[3], next: r0.towers[1], fading: r0.towers.slice(5, 9), stations: r0.towers.slice(10, 20) });
  check('labels: at most 5, the goal first, then the next tower, two fading', [lab.length, lab[0], lab[1], lab[2], lab[3]], [5, r0.towers[3], r0.towers[1], r0.towers[5], r0.towers[6]]);
  /* A state on the generated world: looks computed without errors. */
  const state = S.stateOf(w250, lines, F.fakeLearner({ knowness: Object.fromEntries([...w250.cards.keys()].slice(0, 300).map((k) => [k, 3])) }));
  const looks = [...m250.towers.keys()].map((id) => LN.towerLook(state.places.get(id), 0));
  truth('look: a learner with some known cards has conquered and new towers', looks.includes('conquered') && looks.includes('new'), [...new Set(looks)].join(','));
}

/* -- 9. Import: settings.mapHints passes the import check, "@name" resolved, unknown keys named -------------------------------- */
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
  const good = { regions: [{ name: 'Atomy', towers: ['@rg/wlasciwosci'], areas: ['@rg/dzial-atom'] }], short: [{ of: '@rg/wlasciwosci', name: 'Właściwości' }], at: [] };
  const ok = await M.checkKnowledge(course(good));
  check('import check: the documented mapHints example — no error, no warning about it', [ok.errors ?? [], (ok.warnings ?? []).filter((w) => /mapHints|map hints|unknown/i.test(w))], [[], []]);
  const bad = await M.checkKnowledge(course({ ...good, colours: ['red'], regions: [{ name: 'X', towers: ['@rg/atom'], colour: 'red' }] }));
  check('import check: unknown keys inside mapHints are named', (bad.warnings ?? []).filter((w) => /Map hints: unknown key/.test(w)).length, 2);
  const made = await M.memoryBase(course(good));
  if ('error' in made) throw new Error(made.error);
  const stored = made.lib.settingsEntry()?.data.mapHints;
  const atomId = made.lib.byImportRef('rg/atom', 'entity')?.id, wlId = made.lib.byImportRef('rg/wlasciwosci', 'entity')?.id, areaId = made.lib.byImportRef('rg/dzial-atom', 'entity')?.id;
  check('import: "@name" references inside mapHints are stored as entry ids', [stored?.regions?.[0]?.towers?.[0] === wlId, stored?.regions?.[0]?.areas?.[0] === areaId, stored?.short?.[0]?.of === wlId, typeof atomId], [true, true, true, 'string']);
}

/* -- 8. Time ------------------------------------------------------------------------------------------------------------------- */
for (const n of [250, 600]) {
  const w = generated(n);
  const input = inputOf(w);
  RG.regionMapOf(input);
  const runs = [];
  let last = null;
  for (let i = 0; i < 5; i += 1) { const t0 = performance.now(); last = RG.regionMapOf(input); runs.push(performance.now() - t0); }
  runs.sort((a, b) => a - b);
  const med = runs[2];
  console.log(`info time ${n} towers: median ${med.toFixed(1)} ms (regions ${last.ms.regions.toFixed(1)} ms, layout ${last.ms.layout.toFixed(1)} ms), ${last.regions.length} regions, ${last.cells.length} cells`);
  check(`land (${n}): contiguous`, contiguous(last), []);
  truth(`time: ${n} towers under ${n <= 250 ? 150 : 600} ms on this machine`, med < (n <= 250 ? 150 : 600), `${med.toFixed(1)} ms`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
