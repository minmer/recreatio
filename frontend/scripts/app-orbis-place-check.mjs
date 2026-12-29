/**
 * ORBIS — PLACES ON THE MAP (`orbis/place/`): nothing overlaps, nothing that has a place ever moves, the same input gives the same
 * places, subregions lie in their region, a full region gets a further circle, a base may grow beneath an upper layer, and
 * 100,000 towers are done in seconds.   `--picture [folder] [towers]`: also draws a sample world as SVG.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-place-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['world/stack', 'place/place', 'place/shapes'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { const at = performance.now(); try { const more = fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''} (${Math.round(performance.now() - at)} ms)`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };
let seed = 0;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n);

/** One author's layer, as the import would keep it: it asks for places once and stores them. */
class Author {
  constructor(id, below = []) { this.id = id; this.below = below; this.regions = new Map(); this.over = new Map(); this.rows = new Map(); this.state = 1; }
  get open() {
    const under = this.below[this.below.length - 1];
    return {
      id: this.id, chunks: [], skeleton: Object.fromEntries([...this.rows].map(([r, list]) => [r, list])),
      world: { v: 1, handle: this.id, title: this.id, language: 'en', audience: '', viewpoint: '', shelves: [], state: this.state, next: { tower: 1, region: 1 }, ...(under ? { base: { library: under.id, state: under.state } } : {}) },
      regions: [
        ...[...this.regions].map(([, r]) => ({ v: 1, own: { name: `r${r.n}`, title: '', question: '', chunk: '', ...r }, towers: 0, packs: [], uses: [] })),
        ...[...this.over].map(([region, land]) => ({ v: 1, over: { region, land }, towers: 0, packs: [], uses: [] }))
      ]
    };
  }
  get world() { return M.mergeWorld([...this.below, this].map((a) => a.open)); }
  /** regions: [n, parent], towers: [n, region, needs] */
  add(regions, towers, gone) {
    const id = (n) => (typeof n === 'number' ? `${this.id}:${n}` : n);
    const things = { regions: regions.map(([n, parent]) => ({ id: id(n), parent: parent === null ? null : id(parent) })), towers: towers.map(([n, region, needs = []]) => ({ id: id(n), region: id(region), needs: needs.map(id) })), gone };
    const places = M.placeNew(this.world, things);
    regions.forEach(([n, parent], order) => this.regions.set(id(n), { n, parent: parent === null ? null : id(parent), order: this.regions.size + order, land: [] }));
    for (const [region, land] of places.land) {
      const own = this.regions.get(region);
      if (own) own.land = [...own.land, ...land]; else this.over.set(region, [...(this.over.get(region) ?? []), ...land]);
    }
    for (const t of things.towers) {
      if (!this.regions.has(t.region) && !this.over.has(t.region)) this.over.set(t.region, []);
      const p = places.towers.get(t.id);
      const row = { id: t.id, name: t.id, title: '', ways: [[1, ...t.needs]], groups: [1], x: p.x, y: p.y, height: 0, minutes: 5 };
      this.rows.set(t.region, [...(this.rows.get(t.region) ?? []), row]);
    }
    this.state += 1;
    return places;
  }
}

/** Everything that has to hold in a world as it is shown. */
function audit(world) {
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const grid = new Map();
  for (const r of world.regions.values()) {
    assert.ok(r.land.length > 0, `${r.id} has no land`);
    for (const c of r.land) assert.ok(Number.isInteger(c.x) && Number.isInteger(c.y) && Number.isInteger(c.r), 'whole numbers');
    if (r.parent !== null) for (const c of r.land) assert.ok(world.regions.get(r.parent).land.some((p) => far(p, c) + c.r <= p.r + 1e-6), `${r.id} leaves ${r.parent}`);
  }
  const apart = (ids) => {
    const boxes = ids.map((id) => { const { land } = world.regions.get(id); return { id, land, a: Math.min(...land.map((c) => c.x - c.r)), b: Math.max(...land.map((c) => c.x + c.r)) }; }).sort((p, q) => p.a - q.a);
    boxes.forEach((p, i) => { for (let j = i + 1; j < boxes.length && boxes[j].a < p.b; j += 1) for (const c of p.land) for (const d of boxes[j].land) assert.ok(far(c, d) >= c.r + d.r, `${p.id} and ${boxes[j].id} overlap`); });
  };
  apart(world.top);
  for (const r of world.regions.values()) apart(r.regions);
  for (const t of world.towers.values()) {
    const r = world.regions.get(t.region);
    assert.ok(r.land.some((c) => far(c, t) + M.SHORE <= c.r + 1e-6), `${t.id} is not in ${r.id}`);
    for (const k of r.regions) for (const c of world.regions.get(k).land) assert.ok(far(c, t) >= c.r + M.SHORE - 1e-6, `${t.id} stands in ${k}`);
    const [i, j] = [Math.floor(t.x / M.TOWER_GAP), Math.floor(t.y / M.TOWER_GAP)];
    for (let a = i - 1; a <= i + 1; a += 1) for (let b = j - 1; b <= j + 1; b += 1) for (const o of grid.get(`${a},${b}`) ?? []) assert.ok(far(o, t) >= M.TOWER_GAP - 1e-6, `${o.id} and ${t.id} are too near`);
    const key = `${i},${j}`;
    if (grid.has(key)) grid.get(key).push(t); else grid.set(key, [t]);
  }
}
const places = (world) => ({ land: new Map([...world.regions].map(([id, r]) => [id, r.land])), at: new Map([...world.towers].map(([id, t]) => [id, `${t.x},${t.y}`])) });
/** Whatever stood there stands there still; land may only have become more. */
function unmoved(before, world) {
  for (const [id, at] of before.at) { const t = world.towers.get(id); if (t) assert.equal(`${t.x},${t.y}`, at, `${id} moved`); }
  for (const [id, land] of before.land) { const r = world.regions.get(id); if (r) assert.deepEqual(r.land.slice(0, land.length), land, `${id} changed its land`); }
}

/** A tree of regions down to leaves with about `leaf` towers; needs mostly near by, some in the region before. */
function sample(count, continents, leaf = 25) {
  const regions = [];
  const towers = [];
  let n = 0;
  let last = [];
  const grow = (parent, towersHere) => {
    const id = regions.length + 1;
    regions.push([id, parent]);
    const split = towersHere > leaf * 1.6;
    const direct = split ? (rnd() < 0.5 ? int(8) : 0) : towersHere;
    const mine = [];
    for (let k = 0; k < direct; k += 1) {
      n += 1;
      const needs = new Set();
      if (mine.length > 0) for (let w = int(3); w > 0; w -= 1) needs.add(mine[Math.max(0, mine.length - 1 - int(8))]);
      if (last.length > 0 && rnd() < 0.15) needs.add(last[int(last.length)]);
      towers.push([n, id, [...needs]]);
      mine.push(n);
    }
    if (mine.length > 0) last = mine;
    if (!split) return;
    let rest = towersHere - direct;
    const parts = Math.min(3 + int(9), Math.ceil(rest / leaf));
    for (let k = parts; k > 0; k -= 1) { const some = k === 1 ? rest : Math.max(3, Math.round((rest / k) * (0.5 + rnd()))); grow(id, Math.min(some, rest)); rest -= Math.min(some, rest); if (rest <= 0) break; }
  };
  for (let c = 0; c < continents; c += 1) grow(null, Math.round((count / continents) * (0.6 + 0.8 * rnd())));
  return { regions, towers };
}

try {
  check('a world of its own: everything in its place, twice the same', () => {
    seed = 1;
    const s = sample(3000, 5);
    const one = new Author('a'); one.add(s.regions, s.towers);
    const two = new Author('a'); two.add(s.regions, s.towers);
    audit(one.world);
    assert.deepEqual(places(one.world), places(two.world));
    const circles = [...one.regions.values()].reduce((n, r) => n + r.land.length, 0);
    return `${s.towers.length} towers, ${s.regions.length} regions, ${circles} circles`;
  });

  check('forty further imports: new continents, regions, towers, full regions; nothing moves', () => {
    seed = 2;
    const a = new Author('a');
    let r = 0;
    let t = 0;
    let most = 0;
    for (let step = 0; step < 40; step += 1) {
      const before = places(a.world);
      const regions = [];
      for (let k = 1 + int(4); k > 0; k -= 1) { r += 1; regions.push([r, r < 3 || rnd() < 0.08 ? null : 1 + int(r - 1)]); }
      const towers = [];
      const into = 1 + int(r);
      for (let k = int(60); k > 0; k -= 1) { t += 1; towers.push([t, rnd() < 0.6 ? into : 1 + int(r), t > 1 && rnd() < 0.7 ? [1 + int(t - 1)] : []]); }
      a.add(regions, towers);
      unmoved(before, a.world);
    }
    audit(a.world);
    for (const x of a.regions.values()) most = Math.max(most, x.land.length);
    return `${t} towers in ${r} regions, at most ${most} circles in one`;
  });

  check('empty regions first, their towers one document after the other: they fit without new land', () => {
    seed = 3;
    const s = sample(1200, 3, 18);
    const a = new Author('a');
    a.add(s.regions, []);
    const circles = () => [...a.regions.values()].reduce((n, x) => n + x.land.length, 0);
    const before = circles();
    for (const [id] of s.regions) { const mine = s.towers.filter((x) => x[1] === id); if (mine.length > 0) a.add([], mine); }
    audit(a.world);
    const grown = circles() - before;
    assert.ok(grown < s.regions.length * 0.35, `${grown} new circles for ${s.regions.length} regions`);
    return `${s.regions.length} regions, ${grown} further circles`;
  });

  check('one tower after the other into one region between others: 400 of them', () => {
    const a = new Author('a');
    a.add([[1, null], ...Array.from({ length: 12 }, (_, i) => [i + 2, 1])], []);
    const before = places(a.world);
    for (let n = 1; n <= 400; n += 1) a.add([], [[n, 5, n > 1 ? [n - 1] : []]]);
    unmoved(before, a.world);
    audit(a.world);
    return `${a.regions.get('a:5').land.length} circles`;
  });

  check('a deleted tower leaves its place to others, a region that moves gets new land', () => {
    seed = 4;
    const s = sample(300, 2);
    const a = new Author('a');
    a.add(s.regions, s.towers);
    const [n, region] = s.towers[5];
    const row = a.rows.get(`a:${region}`).find((x) => x.id === `a:${n}`);
    a.rows.set(`a:${region}`, a.rows.get(`a:${region}`).filter((x) => x !== row));
    const target = s.regions.find(([id, parent]) => parent === null && id !== 1)[0];
    const leaf = s.regions.filter(([id, parent]) => parent !== null && a.rows.has(`a:${id}`) && !s.regions.some(([, p]) => p === id)).find(([id]) => id < target);
    const before = places(a.world);
    const towers = s.towers.filter((x) => x[1] === leaf[0] && x[0] !== n);
    const gone = { regions: new Set([`a:${leaf[0]}`]), towers: new Set(towers.map((x) => `a:${x[0]}`)) };
    const got = M.placeNew(a.world, { regions: [{ id: `a:${leaf[0]}`, parent: `a:${target}` }], towers: towers.map(([k, , needs]) => ({ id: `a:${k}`, region: `a:${leaf[0]}`, needs: needs.map((x) => `a:${x}`) })), gone });
    a.regions.set(`a:${leaf[0]}`, { ...a.regions.get(`a:${leaf[0]}`), parent: `a:${target}`, land: [...got.land.get(`a:${leaf[0]}`)] });
    for (const [id, land] of got.land) if (id !== `a:${leaf[0]}`) a.regions.get(id).land.push(...land);
    a.rows.set(`a:${leaf[0]}`, a.rows.get(`a:${leaf[0]}`).map((x) => ({ ...x, ...got.towers.get(x.id) })));
    for (const id of gone.towers) before.at.delete(id);
    for (const id of gone.regions) before.land.delete(id);
    unmoved(before, a.world);
    audit(a.world);
  });

  check('an upper layer adds towers and regions to a base, also where it is full; the base stays as it is', () => {
    seed = 5;
    const s = sample(600, 3);
    const base = new Author('b');
    base.add(s.regions, s.towers);
    const alone = places(base.world);
    const up = new Author('u', [base]);
    const leaf = `b:${s.towers[40][1]}`;
    up.add([[1, 'b:1'], [2, 1], [3, null], [4, leaf]], [...Array.from({ length: 90 }, (_, i) => [i + 1, leaf, i ? [i] : ['b:3']]), ...Array.from({ length: 30 }, (_, i) => [i + 200, 2]), ...Array.from({ length: 12 }, (_, i) => [i + 300, 3])]);
    audit(up.world);
    unmoved(alone, up.world);
    assert.deepEqual(places(base.world), alone);
    assert.ok(up.over.get(leaf).length > 0, 'the further land lies with the upper layer');
    assert.ok([...up.world.regions.values()].every((r) => r.aside === undefined), 'nothing had to move aside');
  });

  check('the base grows beneath two layers that do not know each other: the base wins, the others move aside only in their own view', () => {
    seed = 6;
    const s = sample(400, 2);
    const base = new Author('b');
    base.add(s.regions, s.towers);
    const leaf = s.towers[30][1];
    const make = (id, below) => {
      const u = new Author(id, below);
      u.add([[1, 'b:1'], [2, 1], [3, null], [4, `b:${leaf}`]], [...Array.from({ length: 40 }, (_, i) => [i + 1, `b:${leaf}`]), ...Array.from({ length: 20 }, (_, i) => [i + 100, 2]), ...Array.from({ length: 6 }, (_, i) => [i + 200, 'b:1'])]);
      return u;
    };
    const one = make('u', [base]);
    const other = make('w', [base]);
    const third = new Author('x', [base, one]);
    third.add([[1, 'u:2'], [2, 'b:1']], Array.from({ length: 25 }, (_, i) => [i + 1, i % 2 ? 'u:2' : 1]));
    audit(third.world);
    const stored = JSON.stringify([one.open, other.open, third.open]);
    let r = s.regions.length;
    let t = 10_000;
    let moved = 0;
    for (let step = 0; step < 8; step += 1) {
      const before = places(base.world);
      const mine = Array.from({ length: 25 }, () => { t += 1; return [t, rnd() < 0.5 ? leaf : 1]; });
      base.add([[r + 1, 1], [r + 2, null]], [...mine, ...Array.from({ length: 10 }, () => { t += 1; return [t, r + 1]; })]);
      r += 2;
      unmoved(before, base.world);
      const now = places(base.world);
      for (const u of [one, other, third]) {
        const world = u.world;
        audit(world);
        unmoved(now, world);
        assert.deepEqual(places(u.world), places(world), 'the same every time');
      }
    }
    for (const x of one.world.regions.values()) if (x.aside) moved += 1;
    assert.ok(moved > 0, 'something had to move aside');
    assert.equal(JSON.stringify([one.open, other.open, third.open]).replace(/"state":\d+/g, ''), stored.replace(/"state":\d+/g, ''), 'nothing was stored');
    /* An author goes on in a world in which his region is shown elsewhere. */
    third.add([[3, 1]], Array.from({ length: 30 }, (_, i) => [i + 100, i % 3 ? 3 : 'u:2']));
    one.add([[9, 2]], [[900, 9], [901, 2], [902, 'b:1']]);
    audit(one.world);
    audit(third.world);
    return `${moved} regions of the first one aside`;
  });

  check('broken land and places in an upper layer: shown somewhere, never a crash, the base untouched', () => {
    seed = 7;
    const s = sample(200, 2);
    const base = new Author('b');
    base.add(s.regions, s.towers);
    const alone = places(base.world);
    const bad = new Author('u', [base]);
    const land = [[], [{ x: NaN, y: 0, r: 5 }], [{ x: 0, y: 0, r: 1e300 }], [{ x: 0, y: 0, r: 50_000 }], [{ x: 0, y: 0, r: -4 }]];
    land.forEach((l, i) => bad.regions.set(`u:${i + 1}`, { n: i + 1, parent: i % 2 ? null : 'b:1', order: i, land: l }));
    bad.over.set('b:2', [{ x: 0, y: 0, r: 40_000 }]);
    bad.rows.set('b:2', [Infinity, NaN, 1e200, 0, 0, 0].map((x, i) => ({ id: `u:${i + 1}`, name: '', title: '', ways: [[1]], groups: [1], x, y: 0, height: 0, minutes: 0 })));
    const w = bad.world;
    unmoved(alone, w);
    assert.equal([...w.towers.keys()].filter((id) => id.startsWith('u:')).length, 6);
    for (const t of w.towers.values()) assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
  });

  check('100,000 towers in six continents', () => {
    seed = 8;
    const s = sample(119_000, 6);
    assert.ok(s.towers.length >= 100_000, `${s.towers.length} towers`);
    const a = new Author('a');
    let world = a.world;
    const start = performance.now();
    const things = { regions: s.regions.map(([n, p]) => ({ id: `a:${n}`, parent: p === null ? null : `a:${p}` })), towers: s.towers.map(([n, r, needs]) => ({ id: `a:${n}`, region: `a:${r}`, needs: needs.map((x) => `a:${x}`) })) };
    const got = M.placeNew(world, things);
    const first = performance.now() - start;
    s.regions.forEach(([n, p], order) => a.regions.set(`a:${n}`, { n, parent: p === null ? null : `a:${p}`, order, land: got.land.get(`a:${n}`) }));
    for (const t of things.towers) { const row = { id: t.id, name: '', title: '', ways: [[1, ...t.needs]], groups: [1], ...got.towers.get(t.id), height: 0, minutes: 5 }; if (a.rows.has(t.region)) a.rows.get(t.region).push(row); else a.rows.set(t.region, [row]); }
    world = a.world;
    audit(world);
    const full = [...a.rows].sort((p, q) => q[1].length - p[1].length)[0][0];
    let worst = 0;
    for (let i = 0; i < 30; i += 1) { const at = performance.now(); M.placeNew(world, { regions: [], towers: [{ id: `a:${900_000 + i}`, region: i % 2 ? full : `a:${s.towers[i * 1000][1]}`, needs: [] }] }); if (i > 2) worst = Math.max(worst, performance.now() - at); }
    const circles = [...a.regions.values()].map((r) => r.land.length);
    const span = Math.max(...[...world.regions.values()].flatMap((r) => r.land.map((c) => Math.abs(c.x) + c.r)));
    assert.ok(first < 25_000, `${Math.round(first)} ms`);
    assert.ok(worst < 100, `one tower: ${worst} ms`);
    return `${s.towers.length} towers, ${s.regions.length} regions: ${Math.round(first)} ms; one more tower at most ${worst.toFixed(1)} ms; ${circles.reduce((x, y) => x + y, 0)} circles, at most ${Math.max(...circles)} in one region; ${span} units from the middle to the edge`;
  });

  const at = process.argv.indexOf('--picture');
  if (at > 0) {
    seed = 11;
    const s = sample(Number(process.argv[at + 2] ?? 4000), 6);
    const base = new Author('a');
    base.add(s.regions, s.towers);
    const to = join(process.argv[at + 1] ?? tmpdir(), 'orbis-place.svg');
    await writeFile(to, picture(base.world));
    console.log(`picture: ${to}`);
  }
} finally { await rm(workspace, { recursive: true, force: true }); }

function picture(world) {
  const all = world.top.flatMap((id) => world.regions.get(id).land);
  const [x0, x1] = [Math.min(...all.map((c) => c.x - c.r)) - 500, Math.max(...all.map((c) => c.x + c.r)) + 500];
  const [y0, y1] = [Math.min(...all.map((c) => c.y - c.r)) - 500, Math.max(...all.map((c) => c.y + c.r)) + 500];
  const depth = (r) => (r.parent === null ? 0 : 1 + depth(world.regions.get(r.parent)));
  const colour = ['#cfe3b4', '#b9d69a', '#a3c983', '#8dbb6d', '#7aad5b'];
  const out = [...world.regions.values()].map((r) => [depth(r), r]).sort((a, b) => a[0] - b[0]).map(([d, r]) => `<g fill="${colour[Math.min(d, 4)]}">${r.land.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}"/>`).join('')}</g>`);
  const lines = [...world.towers.values()].flatMap((t) => t.entrances.flatMap((e) => e.needs.map((n) => { const o = world.towers.get(n); return `M${t.x} ${t.y}L${o.x} ${o.y}`; }))).join('');
  const towers = [...world.towers.values()].map((t) => `<circle cx="${t.x}" cy="${t.y}" r="28"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" width="1600" height="${Math.round((1600 * (y1 - y0)) / (x1 - x0))}"><rect x="${x0}" y="${y0}" width="100%" height="100%" fill="#a9cfe4"/>${out.join('')}<path d="${lines}" stroke="#556" stroke-width="8" fill="none" opacity=".35"/><g fill="#333">${towers}</g></svg>`;
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
