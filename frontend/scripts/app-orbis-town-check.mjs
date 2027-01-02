/**
 * ORBIS TOWN — THE PURE HALF (`orbis/ui/town/`), without a browser: which regions are a city and where they lie, where everything in a
 * city lies, which house a tower is and how it stands, the land of the whole world, who is on the way and what says its name. With invented towers, and an invented world (`orbis-map-world.mjs`).
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeWorld } from './orbis-map-world.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-town-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['ui/town/plan', 'ui/town/houses', 'ui/town/cities', 'ui/town/kept', 'ui/town/country', 'ui/town/cover', 'ui/town/life', 'ui/town/camera', 'ui/town/names', 'ui/map/model', 'place/place'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(workspace, 'entry.mjs'), logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')] });
const M = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { const at = performance.now(); try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''} (${Math.round(performance.now() - at)} ms)`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };
/* All that is wrong in one message: how often, and the first few. */
const none = (bad, what) => assert.equal(bad.length, 0, `${bad.length} ${what}: ${bad.slice(0, 6).join('; ')}`);
const f1 = (v) => v.toFixed(1);

/* -- Invented towers ------------------------------------------------------------------------------------------------- */

/** The same numbers at every run. */
const random = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

/** Needs on earlier towers of the quarter, some on the quarter before; the height is the longest chain of needs. */
function invent(sizes, seed) {
  const dice = random(seed);
  const pick = (list) => list[Math.floor(dice() * list.length)];
  const all = new Map();
  let n = 1000;
  let before = [];
  const quarters = sizes.map((size, q) => {
    const mine = [];
    for (let k = 0; k < size; k += 1) {
      const needs = new Set();
      if (mine.length > 0 && dice() < 0.85) needs.add(pick(mine.slice(-4)).id);
      if (mine.length > 2 && dice() < 0.3) needs.add(pick(mine).id);
      if (before.length > 0 && dice() < 0.12) needs.add(pick(before).id);
      const t = { id: `w:${(n += 1)}`, needs: [...needs], height: 1 + Math.max(0, ...[...needs].map((id) => all.get(id).height)), above: 0 };
      for (const id of needs) all.get(id).above += 1;
      all.set(t.id, t);
      mine.push(t);
    }
    before = mine;
    const around = [[0, 0], [900, 120], [420, 820], [-700, 500], [-650, -520], [300, -860]];
    return { id: `w:${q + 1}`, x: around[q][0], y: around[q][1], towers: mine };
  });
  return quarters;
}

const SETS = [
  ['one quarter of 3', invent([3], 11)],
  ['one quarter of 50', invent([50], 23)],
  ['three quarters (22, 17, 26)', invent([22, 17, 26], 37)],
  ['six small quarters', invent([4, 6, 3, 7, 5, 4], 41)]
];
const plans = new Map();
for (const [name, quarters] of SETS) {
  const at = performance.now();
  try { plans.set(name, { quarters, plan: M.layTown(quarters) }); console.log(`     laid ${name} (${Math.round(performance.now() - at)} ms)`); }
  catch (e) { failed += 1; console.log(`FAIL layTown of ${name}: ${e.stack}`); }
}
const planOf = (name) => { const p = plans.get(name); assert.ok(p, `no plan of ${name}`); return p; };
const each = (f) => { for (const [name, { quarters, plan }] of plans) f(name, quarters, plan); };

/* -- Measures -------------------------------------------------------------------------------------------------------- */

const json = (plan) => JSON.stringify({ ...plan, at: [...plan.at] });
const toLine = (x, y, a, b) => {
  const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (y - a[1]) * vy) / Math.max(1e-9, vx * vx + vy * vy)));
  return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t);
};
const toLane = (lane, x, y) => { let d = Infinity; for (let i = 1; i < lane.line.length; i += 1) d = Math.min(d, toLine(x, y, lane.line[i - 1], lane.line[i])); return d; };
/** How deep two four-cornered grounds lie in each other (separating axes); 0 or less: apart. */
function depth(a, b) {
  let least = Infinity;
  for (const p of [a, b]) for (let i = 0; i < 4; i += 1) {
    const q = p[(i + 1) % 4], l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), nx = -(q[1] - p[i][1]) / l, ny = (q[0] - p[i][0]) / l;
    const pa = a.map(([x, y]) => x * nx + y * ny), pb = b.map(([x, y]) => x * nx + y * ny);
    least = Math.min(least, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)));
    if (least <= 0) return least;
  }
  return least;
}
/** The nearest distance between two grounds. */
function apart(a, b) {
  if (depth(a, b) > 0) return 0;
  let d = Infinity;
  for (const [p, q] of [[a, b], [b, a]]) for (const [x, y] of p) for (let i = 0; i < 4; i += 1) d = Math.min(d, toLine(x, y, q[i], q[(i + 1) % 4]));
  return d;
}
const door = (p) => [p.x + p.dx * (p.d / 2 + 1), p.y + p.dy * (p.d / 2 + 1)];

/* -- 1 to 4: the plan ------------------------------------------------------------------------------------------------- */

check('the same input gives exactly the same plan', () => {
  const bad = [];
  each((name, quarters, plan) => { if (json(M.layTown(structuredClone(quarters))) !== json(plan)) bad.push(name); });
  none(bad, 'sets differ at the second time');
});

check('the same plan after two unrelated entries of the world are put into its maps in the other order', () => {
  const world = makeWorld(M.placeNew, { towers: 60, continents: 2, subs: 3, rich: true });
  const swapped = (map) => { const e = [...map]; [e[1], e[e.length - 2]] = [e[e.length - 2], e[1]]; return new Map(e); };
  const other = { ...world, regions: swapped(world.regions), towers: swapped(world.towers), above: swapped(world.above) };
  const a = M.layTown(M.townWorldOf(M.mapIndex(world), 1).cities[0].quarters), b = M.layTown(M.townWorldOf(M.mapIndex(other), 1).cities[0].quarters);
  assert.ok(json(a) === json(b), 'the two plans differ');
  return `${a.plots.length} plots`;
});

check('every tower has a plot of its own in its own quarter', () => {
  const bad = [];
  each((name, quarters, plan) => {
    const used = new Map();
    quarters.forEach((q, i) => q.towers.forEach((t) => {
      const k = plan.at.get(t.id);
      if (k === undefined) { bad.push(`${name}: ${t.id} without plot (quarter ${i} has ${plan.plots.filter((p) => p.quarter === i).length} plots for ${q.towers.length})`); return; }
      if (used.has(k)) bad.push(`${name}: plot ${k} has ${used.get(k)} and ${t.id}`);
      used.set(k, t.id);
      if (plan.plots[k].quarter !== i) bad.push(`${name}: ${t.id} of quarter ${i} on plot ${k} of quarter ${plan.plots[k].quarter}`);
      if (plan.plots[k].tower !== t.id) bad.push(`${name}: plot ${k} says ${plan.plots[k].tower}, at says ${t.id}`);
    }));
  });
  none(bad, 'faults');
});

check('no two plots overlap (more than 1 unit)', () => {
  const bad = [];
  each((name, _q, plan) => {
    const c = plan.plots.map((p) => M.plotCorners(p));
    for (let i = 0; i < c.length; i += 1) for (let j = 0; j < i; j += 1) { const d = depth(c[i], c[j]); if (d > 1) bad.push(`${name}: plots ${j}/${i} by ${f1(d)}`); }
  });
  none(bad, 'pairs');
});

check('no plot lies on a market', () => {
  const bad = [];
  each((name, _q, plan) => plan.plots.forEach((p, i) => plan.quarters.forEach((q, m) => {
    const inside = [...M.plotCorners(p), [p.x, p.y]].filter(([x, y]) => M.marketHas(q.market, x, y)).length;
    if (inside > 0) bad.push(`${name}: plot ${i} has ${inside} of 5 points in market ${m}`);
  })));
  none(bad, 'plots');
});

check('no plot centre lies on a lane', () => {
  const bad = [];
  each((name, _q, plan) => plan.plots.forEach((p, i) => plan.lanes.forEach((l, k) => {
    const d = toLane(l, p.x, p.y);
    if (!(d > l.half + 4)) bad.push(`${name}: plot ${i} is ${f1(d)} from ${l.kind} ${k} of half ${l.half}`);
  })));
  none(bad, 'plot/lane pairs');
});

check('every house reaches the market of its quarter through the lanes', () => {
  const bad = [];
  each((name, _q, plan) => {
    const net = new M.Net(plan);
    for (const [id, k] of plan.at) { const p = plan.plots[k]; if (net.way(net.near(...door(p)), net.middle(p.quarter, 0.3)) === null) bad.push(`${name}: ${id} on plot ${k}, quarter ${p.quarter}`); }
  });
  none(bad, 'houses cut off');
});

check('quarters with 15 or more towers have 1.1 to 1.6 plots per tower', () => {
  const bad = [], said = [];
  each((name, quarters, plan) => quarters.forEach((q, i) => {
    if (q.towers.length < 15) return;
    const r = plan.plots.filter((p) => p.quarter === i).length / q.towers.length;
    said.push(r.toFixed(2));
    if (r < 1.1 || r > 1.6) bad.push(`${name}: quarter ${i} (${q.towers.length} towers) ${r.toFixed(2)}`);
  }));
  none(bad, 'quarters');
  return said.join(', ');
});

/* -- 5 to 7: how the town looks ---------------------------------------------------------------------------------------- */

check('three quarters stand without a gap where they share a street', () => {
  const { plan } = planOf('three quarters (22, 17, 26)');
  const pairs = new Set(plan.lanes.filter((l) => l.kind === 'street').flatMap((l) => l.between.flatMap((a) => l.between.filter((b) => b > a).map((b) => `${a}|${b}`))));
  const said = [], bad = [];
  for (const pair of pairs) {
    const [a, b] = pair.split('|').map(Number);
    let least = Infinity;
    for (const p of plan.plots) if (p.quarter === a) for (const q of plan.plots) if (q.quarter === b) least = Math.min(least, apart(M.plotCorners(p), M.plotCorners(q)));
    said.push(`${pair}: ${f1(least)}`);
    if (!(least < 60)) bad.push(`${pair}: ${f1(least)}`);
  }
  assert.ok(pairs.size >= 2, `only ${pairs.size} pairs share a street (${said.join(', ')})`);
  none(bad, 'pairs 60 or more apart');
  return said.join(', ');
});

check('ten new towers go into the gardens and nobody moves', () => {
  const { quarters, plan } = planOf('one quarter of 50');
  const grown = (n) => {
    const own = quarters[0].towers;
    const added = Array.from({ length: n }, (_, k) => ({ id: `w:${5001 + k}`, needs: [own[(k * 7) % own.length].id], height: own[(k * 7) % own.length].height + 1, above: 0 }));
    return { added, next: M.addTowers(plan, [{ ...quarters[0], towers: [...own, ...added] }]) };
  };
  const gardens = plan.plots.length - plan.at.size;
  const moved = (next) => [...plan.at].filter(([id, k]) => next.at.get(id) !== k).map(([id, k]) => `${id} ${k}→${next.at.get(id)}`);
  const ten = grown(10);
  none(moved(ten.next), 'old towers moved');
  const places = ten.added.map((t) => ten.next.at.get(t.id));
  const homeless = ten.added.filter((t, i) => places[i] === undefined).map((t) => t.id);
  none(homeless, `new towers without a plot (${gardens} gardens)`);
  const taken = new Set(plan.at.values());
  none(places.filter((k, i) => taken.has(k) || places.indexOf(k) !== i || !ten.added.some((t) => ten.next.plots[k].tower === t.id)), 'new places not free');
  const many = grown(gardens + 7);
  none(moved(many.next), 'old towers moved when more came than there are gardens');
  assert.equal(many.added.filter((t) => many.next.at.has(t.id)).length, gardens, `of ${gardens + 7} new ones, as many as gardens get a place`);
  assert.equal(new Set(many.next.at.values()).size, many.next.at.size, 'a plot is given twice');
  return `${gardens} gardens`;
});

check('neither a grid nor rings', () => {
  const { plan } = planOf('one quarter of 50');
  const houses = plan.plots.filter((p) => p.tower !== null);
  const bins = new Array(9).fill(0);
  for (const p of houses) { const a = ((Math.atan2(p.dy, p.dx) * 180) / Math.PI + 360) % 90; bins[Math.min(8, Math.floor(a / 10))] += 1; }
  const m = plan.quarters[0].market, far = houses.map((p) => Math.hypot(p.x - m.x, p.y - m.y));
  const mean = far.reduce((a, b) => a + b, 0) / far.length, dev = Math.sqrt(far.reduce((a, b) => a + (b - mean) ** 2, 0) / far.length);
  assert.ok(Math.max(...bins) <= 0.4 * houses.length, `directions in bins of 10°: ${bins.join(',')} of ${houses.length}`);
  assert.ok(dev > 0.2 * mean, `distances from the market: mean ${f1(mean)}, deviation ${f1(dev)}`);
  return `bins ${bins.join(',')}; deviation ${Math.round((dev / mean) * 100)} % of mean`;
});

/* -- 8: the houses ---------------------------------------------------------------------------------------------------- */

check('pretend: as many won as asked, in the order of needs', () => {
  const dice = random(5);
  const towers = invent([22, 17, 26], 37).flatMap((q) => q.towers).map((t) => ({ id: t.id, needs: t.needs, groups: Math.floor(dice() * 7), far: dice() * 300 }));
  const here = new Set(towers.map((t) => t.id));
  const had = (s) => s.stage === 'won' || s.stage === 'quiet' || s.stage === 'shut';
  for (const share of [0, 0.3, 0.7, 1]) {
    const out = M.pretend(towers, share), got = towers.filter((t) => had(out.get(t.id)));
    assert.equal(out.size, towers.length, `share ${share}: ${out.size} states for ${towers.length} towers`);
    assert.equal(got.length, Math.round(towers.length * share), `share ${share}: ${got.length} won, quiet or shut`);
    if (share === 1) assert.equal(towers.filter((t) => out.get(t.id).stage === 'won').length, towers.length, 'share 1: not all won');
    none(got.filter((t) => t.needs.some((n) => here.has(n) && !had(out.get(n)))).map((t) => t.id), `share ${share}: won without what they need`);
    none(towers.filter((t) => out.get(t.id).panes.length < Math.max(1, t.groups)).map((t) => t.id), `share ${share}: fewer panes than groups`);
    assert.deepEqual([...M.pretend(towers, share)], [...out], `share ${share}: another result the second time`);
  }
  return `${towers.length} towers`;
});

check('stateOf and paneOf say what the session says', () => {
  const look = (level, care = 0) => ({ level, care });
  const s = (l, free, groups) => { const r = M.stateOf(l, free, groups); assert.equal(r.panes.length, groups.length, 'panes and groups differ in number'); return r; };
  assert.equal(s(look(0), false, [null, null, null]).stage, 'meadow');
  assert.equal(s(look(0), true, [null, null, null]).stage, 'land');
  const begun = s(look(0), false, [0.5, null, 0.2, 0.05]);
  assert.equal(begun.stage, 'begun');
  assert.equal(begun.built, 0.5);
  assert.equal(s(look(2, 0), false, [1, 1]).stage, 'won');
  assert.equal(s(look(2, 1), false, [1, 1]).stage, 'quiet');
  assert.equal(s(look(-1), true, [null]).stage, 'shut');
  assert.deepEqual([0.05, 0.2, 0.5, null].map(M.paneOf), [0, 1, 2, 0]);
});

check('no house tells at once what its questions are like: every kind of tower lives in many kinds of houses, some a little more often', () => {
  const plain = { needs: 2, abroad: 0, above: 1, groups: 3, height: 3, minutes: 4, out: 0.45 }, said = [];
  for (const [what, facts, kind] of [['needs nothing', { needs: 0, height: 1 }, 'inn'], ['carries many', { above: 9 }, 'guild'], ['many groups', { groups: 12 }, 'scriptorium'], ['takes long', { minutes: 14 }, 'workshop'], ['at the edge', { above: 0, out: 0.95 }, 'mill']]) {
    const share = (f) => { const all = Array.from({ length: 1500 }, (_, k) => M.kindOf({ ...plain, ...f, id: `k:${k}` })), n = {}; for (const k of all) n[k] = (n[k] ?? 0) + 1; return n; };
    const own = share(facts), usual = share({});
    assert.ok((own[kind] ?? 0) > (usual[kind] ?? 0) * 1.3, `${what}: ${kind} no more often (${own[kind]} and ${usual[kind]})`);
    assert.ok(Math.max(...Object.values(own)) < 1500 * 0.45, `${what}: too plain, ${JSON.stringify(own)}`); said.push(`${what} ${Math.round((own[kind] / 1500) * 100)} % ${kind}`);
  }
  return said.join(', ');
});

check('kindOf gives at least 9 kinds, always the same', () => {
  const dice = random(9), int = (n) => Math.floor(dice() * n);
  const facts = Array.from({ length: 200 }, (_, k) => ({ id: `w:${2000 + k}`, needs: int(7), abroad: dice() < 0.2 ? 1 + int(2) : 0, above: dice() < 0.4 ? 0 : int(8), groups: int(10), height: 1 + int(9), minutes: 3 + int(9), out: dice() }));
  const kinds = facts.map(M.kindOf);
  assert.deepEqual(facts.map(M.kindOf), kinds, 'another kind the second time');
  const n = new Set(kinds).size;
  assert.ok(n >= 9, `only ${n} kinds`);
  return `${n} kinds`;
});

/* -- 9: the whole world -------------------------------------------------------------------------------------------------- */

const big = makeWorld(M.placeNew, { towers: 420, continents: 3, subs: 5, rich: true }), bigIndex = M.mapIndex(big);
/* In the made world no tower needs one of another city: some do here. */
{
  const first = M.townWorldOf(bigIndex, 2);
  for (const top of new Set(first.cities.map((c) => c.top))) {
    const all = first.cities.filter((c) => c.top === top);
    all.slice(1).forEach((c, i) => c.quarters[0].towers.slice(0, 1 + 3 * i).forEach((t) => { const o = big.towers.get(t.id); big.towers.set(t.id, { ...o, entrances: [...o.entrances, { ...o.entrances[0], needs: [all[i].quarters[0].towers[0].id] }] }); }));
  }
}
const ground = M.townWorldOf(bigIndex, 2), country = M.countryOf(ground);
const at = (c) => (x, y) => c.at(x, y);
/* Two of its cities, laid where they belong. */
const towns = ground.cities.slice(0, 2).map((c) => ({ c, plan: M.planFor(M.askFor(ground, c.n, null, 0)) }));
/** Plots of different cities that lie over each other, and how many stand close across a border. */
const across = (plans) => {
  const cells = new Map(), bad = []; let near = 0;
  for (const [n, plan] of plans) for (const p of plan.plots) { const k = `${Math.floor(p.x / 60)},${Math.floor(p.y / 60)}`; cells.set(k, [...(cells.get(k) ?? []), [n, p]]); }
  for (const [n, plan] of plans) for (const p of plan.plots) for (let i = -1; i < 2; i += 1) for (let k = -1; k < 2; k += 1) for (const [m, q] of cells.get(`${Math.floor(p.x / 60) + i},${Math.floor(p.y / 60) + k}`) ?? []) if (m > n && Math.hypot(p.x - q.x, p.y - q.y) < 60) { near += 1; const d = depth(M.plotCorners(p), M.plotCorners(q)); if (d > 1) bad.push(`cities ${n} and ${m} by ${f1(d)}`); }
  return { bad, near };
};

check('cities: every tower in exactly one, for every level; at most 12 quarters; the same every time', () => {
  const facts = M.levelsOf(big);
  for (const { level, cities } of facts) {
    const w = M.townWorldOf(bigIndex, level), ids = w.cities.flatMap((c) => c.quarters.flatMap((q) => q.towers.map((t) => t.id)));
    assert.equal(w.cities.length, cities, `level ${level}: ${w.cities.length} cities, said ${cities}`);
    assert.equal(ids.length, big.towers.size, `level ${level}: ${ids.length} towers of ${big.towers.size}`);
    assert.equal(new Set(ids).size, ids.length, `level ${level}: a tower twice`);
    none(w.cities.filter((c) => c.quarters.length > 12 || c.quarters.length === 0).map((c) => c.id), 'cities with no or too many quarters');
    assert.deepEqual(M.townWorldOf(bigIndex, level), w, `level ${level}: another result the second time`);
  }
  return facts.map((f) => `level ${f.level}: ${f.cities}`).join(', ');
});

check('cities of one land grow together into one: they touch, no house stands on another one over a border, every tower has its house', () => {
  const said = [];
  for (const level of [1, 2]) {
    const w = level === 2 ? ground : M.townWorldOf(bigIndex, level), bad = []; assert.equal(w.cities.filter((c) => c.rank === 2).length, 1);
    w.cities.forEach((p) => w.cities.forEach((q) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (q.n > p.n && d < (p.body + q.body) * 0.86) bad.push(`level ${level}: ${p.id} and ${q.id}`); })); none(bad, 'lie in each other');
    /* From one city one comes to all others without leaving the houses. */
    const seen = new Set([0]); for (const n of seen) w.cities.forEach((o) => { if (M.touch(w.cities[n], o)) seen.add(o.n); }); assert.equal(seen.size, w.cities.length, `level ${level}: only ${seen.size} of ${w.cities.length} cities hang together`);
    const plans = new Map(w.cities.map((c) => [c.n, M.planFor(M.askFor(w, c.n, null, 0))])), over = across(plans); none(over.bad, 'plots over each other');
    for (const c of w.cities) { const plan = plans.get(c.n); assert.equal(plan.at.size, c.houses, `${c.id}: ${plan.at.size} of ${c.houses} houses`); for (const p of plan.plots) if (Math.hypot(p.x - c.x, p.y - c.y) > c.r + 60) bad.push(`a plot of ${c.id} lies ${Math.round(Math.hypot(p.x - c.x, p.y - c.y))} out, room for ${c.r}`); }
    none(bad, 'too far out'); assert.ok(over.near > 0, 'no neighbours over a border'); said.push(`${w.cities.length} cities, ${over.near} neighbours over a border`);
  }
  return said.join('; ');
});

check('a world that says its level gets it, unless a city would be too large', () => {
  const facts = M.levelsOf(big);
  for (const f of facts) { const level = M.levelOf(big, f.level, facts); assert.ok(f.fits ? level === f.level : level > f.level || level === facts.length, `said ${f.level}, got ${level}`); }
  assert.ok(facts[M.levelOf(big, null, facts) - 1].largest <= M.GOOD);
});

check('the land is the same the second time, however it is asked', () => {
  const again = M.countryOf(ground), c = ground.cities[0], ask = country.near(c.x - 900, c.y - 900, c.x + 900, c.y + 900), one = M.here(), dice = random(5);
  for (let i = 0; i < 400; i += 1) { const x = c.x + (dice() - 0.5) * 1800, y = c.y + (dice() - 0.5) * 1800, h = ask(x, y, one).h; assert.equal(h, country.at(x, y), 'asked for a piece and for a point'); assert.equal(h, again.at(x, y), 'another land the second time'); }
  /* Out to the islands too, where no city is near. */
  for (let i = 0; i < 300; i += 1) { const x0 = ground.x + (dice() - 0.5) * (ground.r * 3 + 3000), y0 = ground.y + (dice() - 0.5) * (ground.r * 3 + 3000), piece = country.near(x0, y0, x0 + 300, y0 + 300); for (let k = 0; k < 4; k += 1) { const x = x0 + dice() * 300, y = y0 + dice() * 300; assert.equal(piece(x, y, one).h, country.at(x, y), 'another coast for a piece'); } }
  assert.deepEqual(again.brooks, country.brooks); assert.deepEqual(again.ways, country.ways);
});

check('pieces of land meet: the same heights on a shared edge, and a coarser one lies where the finer one goes over into it', () => {
  const c = ground.cities[0], x0 = Math.round(c.x / 256) * 256, y0 = Math.round(c.y / 256) * 256, p = M.pieceOf(country, x0, y0, 256, []), q = M.pieceOf(country, x0 + 256, y0, 256, []), w = M.pieceOf(country, x0, y0, 512, []), n = M.SIDE;
  for (let j = 0; j < n; j += 1) assert.equal(p.h[j * n + n - 1], q.h[j * n], `row ${j}`);
  for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) assert.equal(p.coarse[j * n + i], w.h[(j / 2) * n + i / 2], `point ${i},${j}`);
});

check('under every plot the ground is dry (above 2) and nearly level (under 16)', () => {
  const low = [], steep = []; let count = 0;
  for (const { c, plan } of towns) plan.plots.forEach((p, i) => {
    const corners = M.plotCorners(p).map(([x, y]) => country.at(x, y)), least = Math.min(country.at(p.x, p.y), ...corners), diff = Math.max(...corners) - Math.min(...corners); count += 1;
    if (!(least > 2)) low.push(`${c.id}: plot ${i} at ${f1(least)}`);
    if (!(diff < 16)) steep.push(`${c.id}: plot ${i} differs by ${f1(diff)}`);
  });
  none([...low, ...steep], `plots (${low.length} low, ${steep.length} steep)`);
  return `${count} plots`;
});

check('trees stand on land, off lanes, markets, roads and brooks', () => {
  const bad = [], wet = M.wetNear(country); let trees = 0;
  for (const { c, plan } of towns) {
    for (const t of M.treesOf(plan, at(country), (x, y) => country.at(x, y) > 2, false)) {
      trees += 1; const where = `${c.id}: tree of kind ${t.kind} at ${Math.round(t.x)},${Math.round(t.y)}`;
      if (!(country.at(t.x, t.y) > 0)) bad.push(`${where} in water`);
      for (const l of plan.lanes) if (toLane(l, t.x, t.y) < l.half) { bad.push(`${where} on a ${l.kind}`); break; }
      if (plan.quarters.some((q) => M.marketHas(q.market, t.x, t.y))) bad.push(`${where} on a market`);
    }
    const x0 = Math.round((c.x + c.r) / 256) * 256, y0 = Math.round(c.y / 256) * 256;
    for (let i = -2; i < 3; i += 1) for (const t of M.stemsOf(M.pieceOf(country, x0, y0 + i * 256, 256, []), wet)) {
      trees += 1; if (!(country.at(t.x, t.y) > 0)) bad.push(`tree at ${Math.round(t.x)},${Math.round(t.y)} in the sea`); if (wet(t.x, t.y)) bad.push(`tree at ${Math.round(t.x)},${Math.round(t.y)} in a brook`);
      if (country.ways.some((w) => toLane(w, t.x, t.y) < w.half)) bad.push(`tree at ${Math.round(t.x)},${Math.round(t.y)} on a road`);
    }
  }
  none(bad, `trees of ${trees}`);
  return `${trees} trees`;
});

check('brooks only run down and through no city; roads only where towers need each other, and through no third city', () => {
  const bad = [];
  country.brooks.forEach((b, k) => b.line.forEach((p, i) => { if (i > 0 && p[2] - b.line[i - 1][2] > 0.6) bad.push(`brook ${k} rises at ${i} by ${(p[2] - b.line[i - 1][2]).toFixed(2)}`); if (ground.cities.some((c) => Math.hypot(c.x - p[0], c.y - p[1]) < c.r)) bad.push(`brook ${k} runs through a city`); }));
  for (const w of country.ways) { assert.ok(w.needs > 0 || M.touch(ground.cities[w.a], ground.cities[w.b])); if (w.line.some(([x, y]) => ground.cities.some((c) => c.n !== w.a && c.n !== w.b && Math.hypot(c.x - x, c.y - y) < c.r * 0.9))) bad.push(`road ${w.a}-${w.b} runs through a third city`); }
  none(bad, 'things'); assert.ok(country.ways.length > 0, `${country.brooks.length} brooks, ${country.ways.length} roads`);
  return `${country.brooks.length} brooks, ${country.ways.length} roads, ${country.bridges.length} bridges`;
});

check('from afar the lands say their names, nearer the cities, then the quarters; never nobody, never twice', () => {
  const kids = M.kidsOf(ground), plans = new Map(towns.map(({ c, plan }) => [c.n, plan])), c = towns[0].c, size = { w: 1100, h: 760 }, ranks = [];
  for (const dist of [ground.r * 4, 9000, 5000, 2600, 1400, 800]) {
    const e = M.eyeOf({ x: dist > 9000 ? ground.x : c.x, y: dist > 9000 ? ground.y : c.y, dist, turn: 0, lean: 0 }, size, country.at), names = M.namesOf(e, ground, kids, plans, country.at);
    assert.ok(names.some((n) => n.says > 0.45), `nobody at ${Math.round(dist)}`);
    assert.equal(new Set(names.map((n) => `${n.rank}${n.id}`)).size, names.length); ranks.push(names[0].rank);
  }
  assert.equal(ranks[0], 'land'); assert.ok(ranks.includes('city'), ranks.join()); assert.equal(ranks.at(-1), towns[0].plan.quarters.length > 1 ? 'quarter' : 'city');
  return ranks.join(', ');
});

/* -- Places that are kept ------------------------------------------------------------------------------------------------- */

const planned = (index, level, kept = null, variant = 0) => { const town = M.townWorldOf(index, level, kept); return { town, plans: new Map(town.cities.map((c) => [c.n, M.planFor(M.askFor(town, c.n, kept, variant))])) }; };
const placesOf = (kept) => new Map([...kept.cities.values()].flatMap((c) => [...c.plan.at].map(([id, i]) => [id, [c.plan.plots[i].x, c.plan.plots[i].y].join()])));
const small = makeWorld(M.placeNew, { towers: 130, continents: 2, subs: 4, rich: true });
/** More towers in a region: beside others on the map, each on one that is there. */
const added = (world, region, n, from) => { const towers = new Map(world.towers), regions = new Map(world.regions), r = regions.get(region), model = towers.get([...towers.keys()][0]), ids = Array.from({ length: n }, (_, k) => `w:${from + k}`); for (const [k, id] of ids.entries()) towers.set(id, { ...model, id, region, x: (r.land[0]?.x ?? 0) + k * 9, y: r.land[0]?.y ?? 0, entrances: [{ ...model.entrances[0], needs: r.towers.length > 0 ? [r.towers[k % r.towers.length]] : [] }] }); regions.set(region, { ...r, towers: [...r.towers, ...ids] }); return { ...world, towers, regions }; };
let kept = null;

check('what is kept comes back from its text just as it was', () => {
  const { town, plans } = planned(M.mapIndex(small), 2), now = M.keptFrom(town, plans, 0, () => 'shop'), { head, parts } = M.pack(now), back = M.unpack({ ...head, at: '', parts: [] }, parts.map((p) => JSON.parse(p)));
  assert.ok(back !== null); assert.deepEqual(placesOf(back), placesOf(now)); assert.equal(back.cities.size, now.cities.size);
  for (const [id, c] of now.cities) { const b = back.cities.get(id); assert.deepEqual(b.plan.plots, c.plan.plots.map(({ kind, ...p }) => (kind === undefined ? p : { ...p, kind }))); assert.deepEqual(b.plan.lanes.map((l) => l.line), c.plan.lanes.map((l) => l.line)); assert.deepEqual(b.of, c.of); }
  assert.ok(M.complete(small, back, M.townWorldOf(M.mapIndex(small), 2, back))); assert.equal(M.changeOf(now, back).moved, 0); kept = back;
  assert.equal(M.unpack({ ...head, parts: [] }, [{ v: 1, layers: [], cities: [{ id: 'x' }] }]), null);
  return `${small.towers.size} houses, ${Math.round(parts.reduce((a, p) => a + p.length, 0) / small.towers.size)} characters each`;
});

check('a kept town grows: nobody moves, and everybody new gets a place that is free — in gardens, in a suburb, in a new region, in a new city', () => {
  const first = kept.cities.values().next().value, region = first.of.flat()[0], parent = small.regions.get(region).parent, before = placesOf(kept), gardens = first.plan.plots.filter((p) => p.tower === null).length, said = [];
  let world = added(small, region, gardens + 12, 7001);
  /* A new region inside that city, one beside it that is a city of its own. */
  const like = (id, over) => { const regions = new Map(world.regions), r = regions.get(region); regions.set(id, { ...r, id, regions: [], towers: [], land: r.land.map((c) => ({ ...c, x: c.x + 260 })), ...over }); const p = over.parent ?? null; if (p !== null) regions.set(p, { ...regions.get(p), regions: [...regions.get(p).regions, id] }); world = { ...world, regions }; };
  like('w:9001', { parent: region }); world = added(world, 'w:9001', 6, 7201); like('w:9002', { parent }); world = added(world, 'w:9002', 9, 7301);
  const index = M.mapIndex(world), { town, plans } = planned(index, 2, kept), now = M.keptFrom(town, plans, 0, () => 'mill'), after = placesOf(now);
  none([...before].filter(([id, at]) => after.get(id) !== at).map(([id, at]) => `${id} ${at} → ${after.get(id)}`), 'houses moved');
  none([...world.towers.keys()].filter((id) => !after.has(id)), 'towers without a place'); assert.equal(new Set(after.values()).size, after.size, 'a place given twice');
  for (const c of now.cities.values()) {
    const corners = c.plan.plots.map((p) => M.plotCorners(p)), bad = []; for (let i = 0; i < corners.length; i += 1) for (let k = 0; k < i; k += 1) if (Math.hypot(c.plan.plots[i].x - c.plan.plots[k].x, c.plan.plots[i].y - c.plan.plots[k].y) < 50 && depth(corners[i], corners[k]) > 1.2) bad.push(`${c.id}: ${i} and ${k} by ${f1(depth(corners[i], corners[k]))} of ${corners.length}, before ${kept.cities.get(c.id)?.plan.plots.length}`);
    none(bad, 'plots over each other'); const net = new M.Net(c.plan); none([...c.plan.at].filter(([, i]) => net.way(net.near(...door(c.plan.plots[i])), net.middle(c.plan.quarters[c.main] === undefined ? 0 : c.main, 0.3)) === null).map(([id]) => id), 'houses without a way to the market');
    said.push(c.plan.quarters.length);
  }
  none(across(plans).bad, 'plots of two cities over each other');
  const city = now.cities.get(first.id); assert.ok(city.plan.quarters.some((q) => q.home !== undefined), 'no suburb'); assert.ok(now.cities.has('w:9002'), 'no new city');
  assert.equal(city.plan.plots.find((p) => p.tower === [...before.keys()][0]).kind, 'shop', 'a house has become another one');
  /* And once more: the text, then one tower more, then some fewer. */
  const packed = M.pack(now), again = M.unpack({ ...packed.head, parts: [] }, packed.parts.map((p) => JSON.parse(p))), more = added(world, region, 3, 7401), third = planned(M.mapIndex(more), 2, again), last = placesOf(M.keptFrom(third.town, third.plans, 0, () => 'mill'));
  none([...after].filter(([id, at]) => last.get(id) !== at).map(([id]) => id), 'houses moved the second time'); assert.equal(last.size, more.towers.size);
  const less = planned(M.mapIndex(small), 2, again), left = placesOf(M.keptFrom(less.town, less.plans, 0, () => 'mill')); assert.deepEqual([...left].sort(), [...before].sort(), 'after an import is taken back');
  return `${gardens} gardens, then ${said.join('/')} quarters`;
});

check('laid out anew: the same again without a change, another arrangement with another number, the cities stay', () => {
  const index = M.mapIndex(small), of = (v) => { const { town, plans } = planned(index, 2, null, v); return M.keptFrom(town, plans, v, () => 'shop'); }, same = of(0), other = of(1);
  assert.deepEqual(M.changeOf(kept, same), { houses: small.towers.size, moved: 0 }); const c = M.changeOf(kept, other); assert.ok(c.moved > c.houses * 0.7, `only ${c.moved} of ${c.houses} elsewhere`);
  for (const [id, a] of same.cities) { const b = other.cities.get(id); assert.deepEqual([a.x, a.y], [b.x, b.y]); assert.equal(b.plan.at.size, a.plan.at.size); }
  return `${c.moved} of ${c.houses} elsewhere`;
});

/* -- 10: who is on the way --------------------------------------------------------------------------------------------- */

const livesIn = (quarters, takes, most) => {
  const needs = new Map(quarters.flatMap((q) => q.towers.map((t) => [t.id, t.needs])));
  const homes = new Set(quarters.flatMap((q, i) => q.towers.filter((_, k) => takes(i, k)).map((t) => t.id)));
  return { homes, stand: homes, needs: (id) => needs.get(id) ?? [], most };
};
/** The markets a walk halts at: where the same place stands twice. */
const halts = (plan, walk) => walk.line.flatMap((a, i) => { const b = walk.line[i + 1]; if (b === undefined || a[0] !== b[0] || a[1] !== b[1] || b[2] - a[2] < 1) return []; return [plan.quarters.findIndex((q) => Math.hypot(q.market.x - a[0], q.market.y - a[1]) < q.market.r * 1.4)]; });

check('no more walk than allowed, only from homes, and a cart only between homes', () => {
  let walks = 0, carts = 0;
  each((name, quarters, plan) => {
    const net = new M.Net(plan);
    for (const [what, takes, most] of [['every other house', (_i, k) => k % 2 === 0, 40], ['all, at most 7', () => true, 7], ['first quarter only', (i) => i === 0, 40], ['nobody', () => false, 40]]) {
      const lives = livesIn(quarters, takes, most), out = M.walksOf(plan, net, lives);
      walks += out.length;
      assert.ok(out.length <= most, `${name}, ${what}: ${out.length} walks, most ${most}`);
      none(out.filter((w) => w.tower !== null && !lives.homes.has(w.tower)).map((w) => w.tower), `${name}, ${what}: walk without a home`);
      const lived = new Set([...lives.homes].map((id) => plan.plots[plan.at.get(id)]?.quarter));
      for (const cart of out.filter((w) => w.tower === null)) {
        carts += 1;
        const at = halts(plan, cart);
        assert.ok(at.length >= 2 && at.every((q) => lived.has(q)), `${name}, ${what}: a cart halts at markets ${at.join(',')}, lived quarters ${[...lived].join(',')}`);
      }
    }
  });
  return `${walks} walks, ${carts} carts`;
});

check('a resident goes only to what his tower needs and what stands; without that he stays at home', () => {
  let seen = 0, home = 0;
  each((name, quarters, plan) => {
    const net = new M.Net(plan), lives = livesIn(quarters, (_i, k) => k % 3 !== 0, 1e6), walks = M.walksOf(plan, net, lives).filter((w) => w.tower !== null), going = new Set(walks.map((w) => w.tower));
    const doorAt = new Map([...plan.at].map(([id, i]) => { const [x, y] = door(plan.plots[i]); return [id, [x, y]]; }));
    for (const w of walks) {
      const stops = w.line.flatMap((a, i) => { const b = w.line[i + 1]; return b !== undefined && a[0] === b[0] && a[1] === b[1] && b[2] - a[2] >= 1 ? [a] : []; }), may = lives.needs(w.tower).filter((n) => lives.stand.has(n));
      assert.ok(may.length > 0 && stops.length >= 2, `${name}: ${w.tower} walks without a goal`);
      for (const [x, y] of stops.slice(1)) { seen += 1; assert.ok(may.some((n) => Math.hypot(doorAt.get(n)[0] - x, doorAt.get(n)[1] - y) < 4), `${name}: ${w.tower} halts where nothing is needed`); }
    }
    for (const id of lives.homes) if (!lives.needs(id).some((n) => lives.stand.has(n))) { home += 1; assert.ok(!going.has(id), `${name}: ${id} walks without a need that stands`); }
  });
  return `${seen} visits, ${home} stay at home`;
});

check('the same moment, the same place; nobody leaves the ways', () => {
  const bad = [];
  let sampled = 0, farthest = 0;
  each((name, quarters, plan) => {
    const net = new M.Net(plan), walks = M.walksOf(plan, net, livesIn(quarters, () => true, 60)), dice = random(13);
    assert.ok(walks.length > 0, `${name}: nobody walks`);
    const doors = plan.plots.map(door);
    for (let s = 0; s < 200; s += 1) {
      const clock = dice() * 1e5;
      for (const walk of walks) {
        const a = M.standAt(walk, clock), b = M.standAt(walk, clock);
        assert.ok(a.x === b.x && a.y === b.y && a.dx === b.dx && a.dy === b.dy && a.gone === b.gone, `${name}: two places at the same moment`);
        sampled += 1;
        let d = Infinity;
        for (const l of plan.lanes) { d = Math.min(d, toLane(l, a.x, a.y)); if (d <= 14) break; }
        if (d > 14) for (const q of plan.quarters) d = Math.min(d, M.marketFar(q.market, a.x, a.y));
        if (d > 14) for (const [x, y] of doors) d = Math.min(d, Math.hypot(x - a.x, y - a.y));
        farthest = Math.max(farthest, d);
        if (!(d <= 14)) bad.push(`${name}: ${walk.tower ?? 'cart'} at ${Math.round(a.x)},${Math.round(a.y)} is ${f1(d)} away`);
      }
    }
  });
  none(bad, `of ${sampled} places further than 14 (farthest ${f1(farthest)})`);
  return `${sampled} places`;
});

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
