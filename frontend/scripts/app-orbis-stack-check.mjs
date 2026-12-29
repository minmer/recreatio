/**
 * ORBIS — A STACK OF LAYERS AS ONE WORLD (`orbis/world/`): merging, what is missing below, broken data, what an import computes
 * anew (the same as everything from scratch, on random worlds of four layers), who builds on what, and 100,000 towers.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { beneath as slowSets, covering } from './harness/orbisNaive.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-stack-'));
const app = join(process.cwd(), 'src/app/orbis/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['world/stack', 'world/firm', 'world/afresh', 'world/derive', 'world/uses', 'core/covers', 'core/graph', 'core/ids'].map((f) => `export * from '${app}${f}';\n`).join(''));
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = async (name, fn) => { const at = performance.now(); try { const more = await fn(); passed += 1; console.log(`ok   ${name}${more ? ` — ${more}` : ''} (${Math.round(performance.now() - at)} ms)`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}\n${String(e.stack).split('\n').filter((l) => l.includes('app-orbis-stack-check')).slice(0, 4).join('\n')}`); } };
let seed = 0;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n);
const pick = (list) => list[int(list.length)];

/* -- One author's layer, kept as the import keeps it ------------------------------------------------------ */

class Author {
  constructor(id, under = null) { this.id = id; this.under = under; this.state = 1; this.look(); this.n = { region: 1, tower: 1 }; this.data = { regions: {}, rows: {}, packs: {}, reach: {}, uses: {} }; }
  /** It computes with the present state of everything beneath. */
  look() { this.on = Object.fromEntries((this.under?.stack ?? []).map((a) => [a.id, a.state])); }
  get old() { return (this.under?.stack ?? []).some((a) => this.on[a.id] !== a.state); }
  get stack() { return [...(this.under?.stack ?? []), this]; }
  get entries() {
    const { regions, rows, packs, uses } = this.data;
    const base = (region) => ({ v: 1, towers: 0, uses: uses[region] ?? [], packs: Object.keys(packs[region] ?? {}).length ? [{ file: `${this.id}/${region}`, hash: '', bytes: 0, towers: Object.keys(packs[region]) }] : [] });
    const foreign = [...new Set([...Object.keys(rows), ...Object.keys(packs), ...Object.keys(this.data.reach)])].filter((r) => !regions[r] && (Object.keys(rows[r] ?? {}).length || Object.keys(packs[r] ?? {}).length || this.data.reach[r]));
    return [...Object.entries(regions).map(([id, r]) => ({ ...base(id), own: { name: id, title: id, question: '', chunk: '', land: [], order: 0, ...r } })), ...foreign.map((id) => ({ ...base(id), over: { region: id } }))];
  }
  get open() {
    return {
      id: this.id, chunks: [], regions: this.entries, skeleton: Object.fromEntries(Object.entries(this.data.rows).map(([r, rows]) => [r, Object.values(rows)])),
      world: { v: 1, handle: this.id, title: this.id, language: 'en', audience: '', viewpoint: '', shelves: [], state: this.state, next: { tower: 1, region: 1 }, ...(this.under ? { base: { library: this.under.id, state: this.on[this.under.id], on: this.on } } : {}) }
    };
  }
  get world() { return M.mergeWorld(this.stack.map((a) => a.open)); }
  region(parent = null) { const n = this.n.region++; this.data.regions[`${this.id}:${n}`] = { n, parent, order: n }; return `${this.id}:${n}`; }
  row(region, id) { return ((this.data.rows[region] ??= {})[id] ??= { id, name: id, title: '', ways: [], groups: [], x: 0, y: 0, height: 0, minutes: 0 }); }
  part(region, id) { return ((this.data.packs[region] ??= {})[id] ??= { id, slides: [], entrances: [], groups: [], questions: [], bridges: [], next: { group: 1, question: 1, slide: 1, entrance: 1, bridge: 1 } }); }
  way(region, id, needs) { const p = this.part(region, id); const n = p.next.entrance++; this.row(region, id).ways.push([n, ...needs]); p.entrances.push({ n, name: `e${n}`, needs, slides: [] }); return n; }
  /** A group with its own question. */
  group(region, id, covers = []) { const p = this.part(region, id); const n = p.next.group++; this.row(region, id).groups.push(n); p.groups.push({ n, name: `g${n}`, title: '' }); const g = M.groupId(id, n, this.id); this.ask(region, id, [g], covers); return g; }
  ask(region, id, direct, covers = []) { const p = this.part(region, id); const n = p.next.question++; p.questions.push({ n, name: `q${n}`, direct, covers, mistakes: [{ answer: 'x', loss: { [direct[0]]: 0.5 } }], ask: { form: 'one' } }); return M.questionId(id, n, this.id); }
  tower(region, ways = [[]], groups = 1) { const id = `${this.id}:${this.n.tower++}`; for (const w of ways) this.way(region, id, w); for (let k = 0; k < groups; k += 1) this.group(region, id); return id; }
  dropTower(region, id) { delete this.data.rows[region]?.[id]; delete this.data.packs[region]?.[id]; }
  files(world) {
    const by = new Map(this.stack.map((a) => [a.id, a]));
    return (region) => M.partsOf(world, region).map(({ layer, entry }) => {
      const key = entry.own ? `${layer}:${entry.own.n}` : entry.over.region;
      const { packs, reach } = by.get(layer).data;
      return { layer, packs: [{ v: 1, towers: Object.values(packs[key] ?? {}) }], ...(reach[key] ? { reach: reach[key] } : {}) };
    });
  }
  content(region, world = this.world) { return M.mergeRegion(world, region, this.files(world)(region)); }
  /** What an import does after a change. `before: null`: everything anew. */
  async derive(before, changed, apply = true) {
    const noted = this.on;
    this.look();
    const world = this.world;
    const files = this.files(world);
    const opened = new Set();
    const got = await M.derive({ world, before, changed, load: async (region, what) => { if (what === 'packs') opened.add(region); return files(region).map((f) => (what === 'packs' ? { layer: f.layer, packs: f.packs } : { layer: f.layer, packs: [], reach: f.reach })); } });
    if (!apply || got.errors.length > 0) this.on = noted;
    if (apply) {
      for (const [id, { height, same }] of got.heights) {
        const { region } = world.towers.get(id);
        const row = this.row(region, id);
        row.height = height;
        if (same && row.ways.length === 0 && row.groups.length === 0) delete this.data.rows[region][id];
      }
      for (const [region, file] of got.reach) if (file === null) delete this.data.reach[region]; else this.data.reach[region] = JSON.parse(file);
      for (const [region, uses] of got.uses) this.data.uses[region] = [...uses];
    }
    return { ...got, opened };
  }
}

/** Everything computed from scratch by the core over the whole world, against what the layers have stored. */
function sameAsScratch(author, where) {
  const world = author.world;
  const heights = M.heights([...world.towers.values()]);
  assert.equal(heights.circle, null);
  for (const t of world.towers.values()) assert.equal(t.height, heights.of.get(t.id).height, `${where}: height of ${t.id} in ${author.id}`);
  const files = author.files(world);
  const contents = [...world.regions.keys()].map((r) => M.mergeRegion(world, r, files(r)));
  const all = contents.flatMap((c) => [...c.questions.values()]);
  const home = all.filter((q) => M.isIndependent(q));
  const own = M.finishCovers({ questions: home, groups: [...world.towers.values()].flatMap((t) => t.groups) });
  assert.equal(own.circle, null);
  const cross = M.finishCovers({ questions: all.filter((q) => !M.isIndependent(q)), groups: [], commonOf: (g) => own.common.get(g) });
  for (const q of all) assert.deepEqual(q.reach, own.reach.get(q.id) ?? cross.reach.get(q.id), `${where}: reach of ${q.id} in ${author.id}`);
  for (const r of world.regions.keys()) {
    const common = Object.assign({}, ...files(r).map((f) => f.reach?.common ?? {}));
    for (const t of world.regions.get(r).towers) for (const g of world.towers.get(t).groups) assert.deepEqual((common[g] ?? []).map(([group, share]) => ({ group, share })), own.common.get(g), `${where}: common of ${g} in ${author.id}`);
  }
  return all.length;
}

/**
 * WHAT A LEARNER READS, whether the layers have looked at each other or not: heights and finished covers against the slow second reading of
 * the order. `cut`: a circle that only a change beneath has closed; then the numbers are not compared. Returns how many questions were computed anew.
 */
async function asRead(author, where) {
  const world = author.world;
  const files = author.files(world);
  const asked = [];
  const afresh = new M.Afresh(world, async (r, what) => { asked.push(what); if (asked.length % 3 === 0) afresh.forget(); /* in the middle of computing: what it needs must stay */ return { files: files(r).map((f) => (what === 'packs' ? { layer: f.layer, packs: f.packs } : { layer: f.layer, packs: [], reach: f.reach })), faults: [] }; });
  assert.equal(afresh.affected.size > 0, world.firm < world.layers.length && afresh.affected.size > 0);
  const all = [];
  let anew = 0;
  for (const r of world.regions.keys()) {
    const now = afresh.affected.has(r) ? (await afresh.lists(r)).reach : undefined;
    const got = [...M.mergeRegion(world, r, files(r), now).questions.values()];
    if (now !== undefined) anew += got.length;
    all.push(...got);
  }
  afresh.forget();
  assert.equal(afresh.common.size, 0, `${where}: nothing is held any more`);
  const on = new Map();
  for (const q of all) for (const g of q.direct) on.set(g, [...(on.get(g) ?? []), ...(M.isIndependent(q) ? q.covers.map((c) => c.group) : [])]);
  if (M.coverCircle(on.keys(), (g) => on.get(g) ?? []) !== null) return { anew, circle: true };
  const { reach } = covering(all);
  for (const q of all) {
    const should = reach(q), is = Object.fromEntries(q.reach.map((c) => [c.group, c.share]));
    for (const g of new Set([...Object.keys(should), ...Object.keys(is)])) assert.ok(Math.abs((should[g] ?? 0) - (is[g] ?? 0)) < 1e-9, `${where}: ${q.id} shows ${is[g] ?? 0} of ${g} in ${author.id}, not ${should[g] ?? 0}`);
  }
  const below = slowSets(world.towers);
  for (const t of world.towers.values()) assert.equal(t.height, below(t.id).size, `${where}: height of ${t.id} in ${author.id}`);
  return { anew, circle: false };
}

/** A base with two regions: b:1 {t1 ← t2 ← t3}, b:2 {t4 needs t2}. */
function small() {
  const b = new Author('b');
  const [r1, r2] = [b.region(), b.region()];
  const t1 = b.tower(r1, [[]], 2);
  const t2 = b.tower(r1, [[t1]], 2);
  const t3 = b.tower(r1, [[t2]]);
  const t4 = b.tower(r2, [[t2]]);
  return { b, r1, r2, t1, t2, t3, t4 };
}
const codes = (world, layer) => world.problems.filter((p) => p.layer === layer && !p.follows).map((p) => `${p.code} ${p.at} ${p.target}`).sort();
const plain = (world) => JSON.stringify([[...world.towers], [...world.regions], world.top, [...world.above], world.problems]);
/** What the world says about the things of these layers. */
const only = (world, ids) => JSON.stringify([...world.towers.values()].filter((t) => ids.includes(t.layer)).map((t) => [t.id, t.region, t.name, t.x, t.y, t.entrances.filter((e) => !e.id.includes(':')), t.groups.filter((g) => ids.includes(M.readInnerId(g).layer))]));

try {
  await check('three layers and two siblings: additions of all sorts, own ones first; nothing of an upper layer is seen in the base', async () => {
    const { b, r1, r2, t1, t2 } = small();
    const alone = plain(b.world);
    const u = new Author('u', b);
    const w = new Author('w', b);
    const x = new Author('x', u);
    const ut = u.tower(r1, [[t1]]);
    const g = u.group(r1, t2);
    u.way(r1, t2, [ut]);
    u.part(r1, t2).slides.push({ n: 1, name: 's', text: 'more' });
    u.part(r1, t2).bridges.push({ n: 1, name: 'b', to: ut, slides: [] });
    u.part(r1, t2).rests = [{ on: 'lex:x' }];
    const inner = u.region(r2);
    u.tower(inner, [[t2, ut]]);
    w.group(r1, t2);
    x.group(r1, t2, [[g, 0.5]]);
    x.tower(inner, [[ut]]);
    const world = x.world;
    assert.deepEqual(world.towers.get(t2).groups, ['b:2#1', 'b:2#2', 'b:2#u:1', 'b:2#x:1']);
    assert.deepEqual(world.towers.get(t2).entrances, [{ id: '1', needs: [t1] }, { id: 'u:1', needs: [ut] }]);
    assert.deepEqual(world.regions.get(r2).regions, [inner]);
    assert.deepEqual(world.regions.get(r1).towers, ['b:1', 'b:2', 'b:3', ut]);
    assert.deepEqual(world.above.get(ut), [t2, 'u:2', 'x:1']);
    assert.deepEqual(world.problems, []);
    const c = x.content(r1, world).towers.get(t2);
    assert.deepEqual(c.groups.map((e) => [e.id, e.layer]), [['b:2#1', 'b'], ['b:2#2', 'b'], ['b:2#u:1', 'u'], ['b:2#x:1', 'x']]);
    assert.deepEqual(c.entrances.map((e) => e.id), ['1', 'u:1']);
    assert.deepEqual([c.slides[0].layer, c.bridges[0].layer, c.rests[0].layer], ['u', 'u', 'u']);
    assert.deepEqual(x.content(r1, world).questions.get('b:2?x:1').covers, [{ group: g, share: 0.5 }]);
    assert.equal(plain(b.world), alone);
    assert.ok(!plain(w.world).includes('u:') && !plain(w.world).includes('x:'), 'siblings know nothing of each other');
  });

  await check('everything that can be missing: region, tower, group, all entrances, through several steps', async () => {
    const { b, r1, r2, t1, t2, t3, t4 } = small();
    const u = new Author('u', b);
    const inThree = u.tower(r2);
    const sub = u.region(r2);
    const deep = u.region(sub);
    const lost = u.tower(deep);
    const onLost = u.tower(r1, [[lost], [t1]]);
    const only3 = u.tower(r1, [[t3]]);
    const chain = u.tower(r1, [[only3]]);
    const added = u.group(r1, t3);
    const group = u.group(r1, t2);
    const cover = u.ask(r1, t2, [group], [['b:1#2', 0.5], ['b:1#1', 0.3]]);
    const both = u.ask(r1, t2, [group, 'b:1#2']);
    u.part(r1, t2).bridges.push({ n: 1, name: 'x', to: t3, slides: [] });
    const whole = u.world;
    assert.deepEqual(whole.problems, []);
    const full = [plain(whole), JSON.stringify([...u.content(r1).questions])];
    const kept = structuredClone(b.data);
    /* The base deletes region 2 with tower 4, tower 3, and group 2 of tower 1. */
    delete b.data.regions[r2]; delete b.data.rows[r2]; delete b.data.packs[r2];
    b.dropTower(r1, t3);
    b.row(r1, t1).groups.splice(1, 1); const p = b.part(r1, t1); p.groups.splice(1, 1); p.questions.splice(1, 1);
    b.state += 1;
    const world = u.world;
    for (const id of [inThree, lost, only3, chain, t3, t4]) assert.equal(world.towers.has(id), false, `${id} is gone`);
    assert.deepEqual([...world.regions.keys()], [r1]);
    assert.deepEqual(world.towers.get(onLost).entrances.map((e) => e.id), ['2']);
    assert.deepEqual(codes(world, 'u'), ['base-changed u b', `missing-region ${r2} ${r2}`, `missing-region ${sub} ${r2}`, `missing-tower ${t3} ${t3}`, `missing-tower ${only3} ${t3}`]);
    assert.ok(world.problems.some((q) => q.code === 'no-entrance' && q.at === chain && q.follows));
    assert.ok(world.problems.some((q) => q.code === 'missing-region' && q.at === lost && q.follows));
    const c = u.content(r1);
    assert.equal(c.questions.has(both), false, 'a question directly on a missing group');
    assert.deepEqual(c.questions.get(cover).covers, [{ group: 'b:1#1', share: 0.3 }], 'a cover only falls out');
    assert.equal(c.towers.get(t2).bridges.length, 0);
    assert.deepEqual(c.problems.map((q) => `${q.code} ${q.at} ${q.target}`).sort(), [`missing-group ${both} b:1#2`, `missing-group ${cover} b:1#2`, `missing-tower ${t2} ${t3}`].sort());
    assert.ok(!plain(world).includes(added));
    assert.deepEqual(codes(b.world, 'b'), []);
    /* It comes back, and everything with it. */
    b.data = kept;
    u.look();
    assert.deepEqual([plain(u.world), JSON.stringify([...u.content(r1).questions])], full);
  });

  await check('the base moves a tower to another region, or needs a new one: additions follow; a circle that comes about below costs the upper entrance', async () => {
    const { b, r1, r2, t1, t2, t3 } = small();
    const u = new Author('u', b);
    const g = u.group(r1, t3);
    const ut = u.tower(r1, [[t3]]);
    u.way(r1, t1, [ut]);
    assert.deepEqual(codes(u.world, 'u').length, 1, 't1 ← t2 ← t3 ← ut ← t1');
    const ring = u.world.problems.find((p) => p.ring).ring;
    assert.equal(ring.length, 4);
    assert.deepEqual(u.world.towers.get(t1).entrances.length, 1);
    b.data.rows[r2][t3] = b.data.rows[r1][t3]; b.data.packs[r2][t3] = b.data.packs[r1][t3];
    b.dropTower(r1, t3);
    const world = u.world;
    assert.equal(world.towers.get(t3).region, r2);
    assert.ok(world.towers.has(ut), 'only the entrance that closes the circle goes');
    assert.deepEqual(world.elsewhere.get(r2), [{ layer: 'u', region: r1 }]);
    assert.ok(u.content(r2, world).questions.has('b:3?u:1'), 'its question is found where the tower stands now');
    assert.ok(u.content(r2, world).towers.get(t3).groups.some((x) => x.id === g));
    assert.equal(t2, 'b:2');
  });

  await check('broken and malicious data in an upper layer never crash and never touch what is below', async () => {
    const { b, r1, r2, t1, t2 } = small();
    const beneath = only(b.world, ['b']);
    const content = JSON.stringify([...b.content(r1).questions]);
    const u = new Author('u', b);
    const o = u.region('u:2'); u.region('u:1'); const self = u.region('u:3'); u.region('nowhere:1'); u.region('');
    assert.equal(self, 'u:3');
    u.tower(o); u.tower('u:99');
    /* Rows and packs that pretend to be the base's towers, others or nobody's. */
    Object.assign(u.row(r1, t1), { name: 'stolen', title: 'stolen', x: 9e9, y: NaN, ways: [[1], [1], [2, 'u:77']], groups: [1, 1, 2] });
    u.row(r2, 'z:5').ways.push([1]); u.row(r2, 'nonsense').ways.push([1]); u.row(r2, '').ways.push([1]);
    Object.assign(u.part(r1, t1), { name: 'stolen', title: 'stolen', groups: [{ n: 1, name: 'x', title: 'x' }] });
    u.ask(r1, t1, ['nonsense']); u.ask(r1, t1, []); u.ask(r1, t1, ['b:1#1', 'z:1#1']); u.ask(r1, t1, ['b:1#1'], [['b:1#1', 1], ['b:2#1', NaN], ['b:2#1', 7]]);
    const twice = u.tower(r1);
    u.data.rows[r2] = { ...u.data.rows[r2], [twice]: { ...u.row(r1, twice), x: 500 } };
    u.data.reach[r1] = { v: 1, reach: { 'b:1?1': [['b:1#1', 1], ['z:3#1', 1], ['b:2#1', 0.7]] }, common: {} };
    /* The base refers to something that only an upper layer has. */
    b.way(r1, t1, ['u:1']);
    b.ask(r1, t1, ['b:1#1', 'b:1#u:1']);
    const open = u.open;
    const layers = [b.open, { ...open, regions: [...open.regions, open.regions[0]] }, open];
    const world = M.mergeWorld(layers);
    assert.equal(only(world, ['b']), beneath);
    assert.equal(only(b.world, ['b']), beneath);
    assert.equal(world.towers.get(t1).name, 'b:1');
    assert.deepEqual(world.towers.get(t1).groups, ['b:1#1', 'b:1#2', 'b:1#u:1', 'b:1#u:2']);
    const got = codes(world, 'u');
    for (const code of ['circle u:1 u:2', 'circle u:2 u:1', 'circle u:3 u:3', 'twice u:3 u:3', 'twice u:1 u:1', 'missing-tower z:5 z:5']) assert.ok(got.includes(code), `${code} in ${got.join(', ')}`);
    assert.ok(![...world.regions.keys()].some((r) => r.startsWith('u:')));
    assert.equal(world.towers.get(twice).region, r1, 'the first one counts');
    const c = u.content(r1, u.world);
    const kept = [...c.questions.values()].filter((q) => q.id.includes('u:')).map((q) => q.id);
    assert.deepEqual(kept, ['b:1?u:4', `${twice}?1`]);
    assert.deepEqual(c.questions.get('b:1?u:4').covers, [{ group: 'b:2#1', share: 1 }]);
    assert.deepEqual(c.questions.get('b:1?1').reach, [{ group: 'b:2#1', share: 0.7 }]);
    assert.equal(JSON.stringify([...b.content(r1).questions]), content, 'the base alone keeps its own');
    assert.equal(M.mergeWorld([]).towers.size, 0);
    assert.deepEqual(M.mergeWorld([u.open]).problems.filter((p) => p.code === 'base-missing').length, 1);
    assert.equal(t2, 'b:2');
  });

  await check('an upper layer changes heights, reach and common only in its own world; the lists of the base stay', async () => {
    const { b, r1, r2, t1, t2, t3, t4 } = small();
    const far = b.group(r2, t4, [['b:3#1', 0.5]]);
    b.data.packs[r1][t3].questions[0].covers = [['b:2#1', 0.8]];
    b.data.packs[r1][t2].questions[0].covers = [['b:1#1', 0.5]];
    await b.derive(null, []);
    sameAsScratch(b, 'base');
    const before = JSON.stringify(b.data);
    const u = new Author('u', b);
    u.ask(r1, t2, ['b:2#1'], [['b:1#1', 0.25]]);
    u.way(r1, t2, []);
    const got = await u.derive(null, []);
    assert.deepEqual(got.errors, []);
    sameAsScratch(u, 'upper');
    assert.equal(u.world.towers.get(t4).height, 1, 'one tower less beneath it');
    assert.equal(b.world.towers.get(t4).height, 2);
    assert.deepEqual(u.content(r2).questions.get('b:4?2').reach, [{ group: 'b:1#1', share: 0.1 }, { group: 'b:2#1', share: 0.4 }, { group: 'b:3#1', share: 0.5 }]);
    assert.deepEqual(b.content(r2).questions.get('b:4?2').reach[0].share, 0.2);
    assert.deepEqual(Object.keys(u.data.reach[r2].reach), ['b:4?2'], 'only what is other than below');
    assert.equal(JSON.stringify(b.data), before);
    /* Taken back, nothing is left of it. */
    const was = u.world;
    u.dropTower(r1, t2);
    const back = await u.derive(was, [r1]);
    assert.deepEqual([...back.reach.values()], [null, null]);
    assert.deepEqual(u.entries, []);
    sameAsScratch(u, 'taken back');
    assert.equal(far, 'b:4#2');
    assert.equal(t1, 'b:1');
  });

  await check('errors by name: circles of towers, circles of groups across regions, a group without its own question, a stray question', async () => {
    const { b, r1, r2, t1, t2, t3, t4 } = small();
    await b.derive(null, []);
    const was = b.world;
    const data = structuredClone(b.data);
    b.way(r1, t1, [t3]);
    let got = await b.derive(was, [r1], false);
    assert.deepEqual(got.errors.map((e) => [e.code, [...e.towers].sort()]), [['need-circle', [t1, t2, t3]]]);
    assert.equal(got.reach.size + got.heights.size, 0);
    b.data = structuredClone(data);
    b.ask(r1, t1, ['b:1#1'], [['b:4#1', 0.5]]);
    b.ask(r2, t4, ['b:4#1'], [['b:3#1', 0.5]]);
    b.ask(r1, t3, ['b:3#1'], [['b:1#1', 0.1]]);
    got = await b.derive(was, [r1, r2], false);
    assert.deepEqual(got.errors.map((e) => [e.code, [...e.groups].sort()]), [['cover-circle', ['b:1#1', 'b:3#1', 'b:4#1']]]);
    b.data = structuredClone(data);
    b.row(r1, t1).groups.push(9);
    b.ask(r1, t1, ['b:1#9', 'b:2#1']);
    b.ask(r1, t1, ['b:2#1']);
    got = await b.derive(was, [r1], false);
    assert.deepEqual(got.errors, [{ code: 'stray-question', question: 'b:1?4', tower: t2 }, { code: 'no-own-question', group: 'b:1#9' }]);
    b.data = data;
    b.ask(r1, t1, ['b:1#1'], [['b:1#1', 0.5]]);
    got = await b.derive(was, [r1], false);
    assert.deepEqual(got.errors, [{ code: 'cover-circle', groups: ['b:1#1'] }]);
  });

  await check('computed after a change = everything from scratch: random changes in four layers', async () => {
    let steps = 0; let refused = 0; let opened = 0; let regions = 0; let questions = 0; let anew = 0; let read = 0; let over = 0; let circles = 0;
    for (let round = 0; round < 7; round += 1) {
      seed = 1000 + round;
      const b = new Author('b');
      const u = new Author('u', b);
      const layers = [b, u, new Author('w', b), new Author('x', u)];
      for (let k = 0; k < 6; k += 1) b.region(k > 2 ? `b:${1 + int(k)}` : null);
      for (let k = 0; k < 30; k += 1) b.tower(`b:${1 + int(6)}`, [[]], 1 + int(3));
      await b.derive(null, []);
      for (let step = 0; step < 45; step += 1) {
        const a = step < 15 ? b : pick(layers);
        /* Whoever has not looked since a layer beneath changed computes anew first. */
        /* Often only it does, while a layer in the middle is old still. */
        const alone = rnd() < 0.5;
        for (const l of a.stack) if (l.old && (l === a || !alone)) {
          const { errors } = await l.derive(null, []);
          assert.deepEqual(errors.filter((e) => !e.code.endsWith('circle')), []);
          if (errors.length > 0) { circles += 1; continue; }
          l.state += 1; anew += 1; if (l.under.old) over += 1;
          sameAsScratch(l, `round ${round} step ${step} anew`);
        }
        if (a.old) continue;
        const was = a.world;
        const saved = structuredClone([a.data, a.n]);
        const changed = new Set();
        for (let k = 1 + int(3); k > 0; k -= 1) mutate(a, was, changed);
        const got = await a.derive(was, changed, false);
        const circle = got.errors.some((e) => e.code.endsWith('circle'));
        assert.equal(circle, hasCircle(a), `round ${round} step ${step}: a circle is found exactly when there is one`);
        if (got.errors.length > 0) { [a.data, a.n] = saved; refused += 1; continue; }
        await a.derive(was, changed);
        a.state += 1;
        steps += 1; opened += got.opened.size; regions += a.world.regions.size;
        questions = Math.max(questions, sameAsScratch(a, `round ${round} step ${step}`));
        const again = await a.derive(null, [], false);
        assert.deepEqual([again.heights.size, again.reach.size, again.uses.size], [0, 0, 0], `round ${round} step ${step}: anew gives nothing new`);
        for (const l of layers) read += (await asRead(l, `round ${round} step ${step} read`)).anew;
      }
    }
    return `${steps} changes, ${refused} refused, ${anew} times anew, ${over} of them over a layer that was old itself (${circles} circles from beneath); ${read} lists computed on reading; up to ${questions} questions; ${(opened / steps).toFixed(1)} of ${(regions / steps).toFixed(1)} regions opened`;
  });

  await check('who builds on it: only the packs that may be concerned are opened', async () => {
    const { b, r1, r2, t1, t2, t3, t4 } = small();
    const lonely = b.region(); b.tower(lonely);
    const u = new Author('u', b);
    const w = new Author('w', b);
    const x = new Author('x', u);
    const other = new Author('o');
    const g = u.group(r1, t3);
    const home = u.region();
    const ut = u.tower(home, [[t3], [t1]]);
    const cover = u.ask(home, ut, [`${ut}#1`], [['b:3#1', 0.5]]);
    const cross = u.ask(home, ut, [`${ut}#1`, 'b:3#1']);
    const inner = u.region(r2);
    u.tower(inner);
    const wt = w.tower(r2, [[t4]]);
    const xt = x.tower(home, [[ut]]);
    x.part(home, xt).bridges.push({ n: 1, name: 'x', to: t3, slides: [] });
    x.region(lonely);
    other.tower(other.region());
    for (const a of [b, u, w, x, other]) await a.derive(null, []);
    const layers = [b, u, w, x, other];
    const ask = async (targets, open = layers.map((a) => (a === b ? a.open : { ...a.open, skeleton: {} }))) => {
      const seen = [];
      const list = await M.buildsOn(open, targets, async (layer, entry) => { const a = layers.find((l) => l.id === layer); const key = entry.own ? `${layer}:${entry.own.n}` : entry.over.region; seen.push(`${layer} ${key}`); return [{ v: 1, towers: Object.values(a.data.packs[key] ?? {}) }]; });
      return [list.map((h) => `${h.kind} ${h.at} → ${h.target}`).sort(), seen];
    };
    let [got, seen] = await ask({ towers: [t3] });
    assert.deepEqual(got, [`addition ${t3} → ${t3}`, `bridge ${xt} → ${t3}`, `cover ${cover} → ${t3}`, `entrance ${ut} → ${t3}`, `question ${cross} → ${t3}`]);
    [got, seen] = await ask({ groups: ['b:3#1'] });
    assert.deepEqual(got, [`cover ${cover} → b:3#1`, `question ${cross} → b:3#1`]);
    [got, seen] = await ask({ regions: [r2] });
    assert.deepEqual(got, [`entrance ${wt} → ${t4}`, `region ${inner} → ${r2}`, `tower ${wt} → ${r2}`]);
    assert.deepEqual(seen, [`w ${r2}`], 'one pack for the question about region 2');
    [got, seen] = await ask({ regions: [lonely] });
    assert.deepEqual([got, seen], [[`region x:1 → ${lonely}`], []]);
    [got] = await ask({ towers: [ut] });
    assert.deepEqual(got, [`entrance ${xt} → ${ut}`]);
    /* The base moved the tower meanwhile; the others have not looked since, so their index names the old region. */
    b.data.rows[lonely][t3] = b.data.rows[r1][t3]; b.data.packs[lonely][t3] = b.data.packs[r1][t3]; b.dropTower(r1, t3); b.state += 1;
    [got] = await ask({ towers: [t3] });
    assert.equal(got.length, 5);
    assert.equal(g, 'b:3#u:1');
    assert.equal(t2, 'b:2');
  });

  await check('100,000 towers: merging the base, a small layer on it, and one change', async () => {
    seed = 5;
    const b = new Author('0190c0de-0000-7000-8000-000000000001');
    const tops = Array.from({ length: 6 }, () => b.region());
    const mids = Array.from({ length: 160 }, (_, i) => b.region(tops[i % 6]));
    const leaves = Array.from({ length: 4000 }, (_, i) => b.region(mids[i % 160]));
    let last = [];
    let n = 0;
    for (const region of leaves) {
      const mine = [];
      for (let k = 0; k < 25; k += 1) {
        n += 1;
        const id = `${b.id}:${n}`;
        const needs = [...new Set([...(mine.length ? [mine[int(mine.length)]] : []), ...(mine.length && rnd() < 0.5 ? [mine[int(mine.length)]] : []), ...(k === 0 && last.length && rnd() < 0.35 ? [pick(last)] : [])])];
        b.row(region, id).ways.push([1, ...needs], ...(rnd() < 0.15 && last.length ? [[2, pick(last)]] : []));
        b.row(region, id).groups.push(1, 2, 3, 4, 5, 6);
        mine.push(id);
      }
      last = mine;
    }
    const open = b.open;
    let at = performance.now();
    const world = M.mergeWorld([open]);
    const base = performance.now() - at;
    assert.equal(world.towers.size, 100_000);
    at = performance.now();
    const h = M.heights([...world.towers.values()]);
    const scratch = performance.now() - at;
    for (const rows of Object.values(b.data.rows)) for (const row of Object.values(rows)) row.height = h.of.get(row.id).height;
    const u = new Author('0190c0de-0000-7000-8000-000000000002', b);
    for (let k = 0; k < 40; k += 1) { const region = pick(leaves); const t = u.tower(region, [[pick(world.regions.get(region).towers)]]); const to = pick(world.regions.get(region).towers); u.group(region, to, [[`${t}#1`, 0.5]]); }
    const layers = [open, u.open];
    at = performance.now();
    const two = M.mergeWorld(layers);
    const upper = performance.now() - at;
    assert.equal(two.towers.size, 100_040);
    assert.deepEqual(two.problems, []);
    const anew = performance.now();
    await u.derive(null, []);
    const whole = performance.now() - anew;
    /* One new tower high up in the base. */
    const was = b.world;
    const region = leaves[3990];
    const id = `${b.id}:${n + 1}`;
    b.row(region, id).ways.push([1, was.regions.get(region).towers[20]]);
    b.part(region, id);
    b.row(region, id).groups.push(1);
    b.ask(region, id, [`${id}#1`]);
    const next = b.world;
    const files = b.files(next);
    at = performance.now();
    const got = await M.derive({ world: next, before: was, changed: [region], load: async (r) => files(r) });
    const one = performance.now() - at;
    assert.deepEqual([...got.heights.keys()], [id]);
    assert.ok(base < 10_000, `merging took ${Math.round(base)} ms`);
    return `base ${Math.round(base)} ms, with a layer on it ${Math.round(upper)} ms; heights from scratch ${Math.round(scratch)} ms; the layer computed anew ${Math.round(whole)} ms; one more tower ${Math.round(one)} ms`;
  });
} finally { await rm(workspace, { recursive: true, force: true }); }

/** How often a tower names itself in its own pack. */
function own(a, x) { return JSON.stringify({ [x.id]: a.data.packs[x.region][x.id] }).split(`"${x.id}`).length - 1; }
/** One random change by the author `a`; what does not fit is left. */
function mutate(a, world, changed) {
  const regions = [...world.regions.keys()];
  const towers = [...world.towers.values()];
  const t = pick(towers);
  const { region } = t;
  const groups = towers.flatMap((x) => x.groups);
  const near = (m) => Array.from({ length: m }, () => [pick(groups), pick([1, 0.5, 0.3, 0.25, 0.8])]).filter(([g]) => M.towerOf(g) !== t.id);
  const mine = (r) => Object.values(a.data.packs[r] ?? {});
  const kind = int(12);
  if (kind === 0) { const r = a.region(rnd() < 0.3 ? null : pick(regions)); a.tower(r, [[pick(towers).id]]); changed.add(r); }
  else if (kind <= 3) { const r = pick(regions); const id = a.tower(r, rnd() < 0.3 ? [[pick(towers).id], [pick(towers).id, pick(towers).id]] : [[pick(towers).id]]); a.group(r, id, near(2)); changed.add(r); }
  else if (kind === 4) { a.way(region, t.id, rnd() < 0.2 ? [] : [pick(towers).id]); changed.add(region); }
  else if (kind === 5) { a.group(region, t.id, near(int(3))); changed.add(region); }
  else if (kind <= 7) { a.ask(region, t.id, [pick(t.groups)], near(int(4))); changed.add(region); }
  else if (kind === 8) { a.ask(region, t.id, [...new Set([pick(t.groups), pick(groups)])], near(int(3))); changed.add(region); }
  else if (kind === 9) { const p = pick(mine(region).filter((x) => x.questions.length > 1)); if (p) { p.questions.splice(int(p.questions.length), 1); changed.add(region); } }
  else if (kind === 10) { const p = pick(mine(region).filter((x) => x.questions.length > 0)); if (p) { const q = pick(p.questions); q.covers = near(int(4)).filter(([g]) => !q.direct.includes(g)); changed.add(region); } }
  else {
    /* A tower of its own on which nothing in this layer builds. */
    const said = JSON.stringify(a.data.packs);
    const free = towers.filter((x) => x.layer === a.id && !(world.above.get(x.id)?.some((o) => M.layerOf(o) === a.id)) && said.split(`"${x.id}`).length <= 1 + own(a, x));
    if (free.length > 0) { const x = pick(free); a.dropTower(x.region, x.id); changed.add(x.region); }
  }
}

/** Looked for in the plainest way, over everything of all layers. */
function hasCircle(a) {
  const world = a.world;
  if (world.problems.some((p) => p.ring)) return true;
  /* A question that covers what it tests is a circle of one. */
  if (Object.values(a.data.packs).some((p) => Object.values(p).some((t) => t.questions.some((q) => q.covers.some(([g]) => q.direct.includes(g)))))) return true;
  const files = a.files(world);
  const home = [...world.regions.keys()].flatMap((r) => [...M.mergeRegion(world, r, files(r)).questions.values()]).filter((q) => M.isIndependent(q));
  const next = new Map();
  for (const q of home) for (const g of q.direct) next.set(g, [...(next.get(g) ?? []), ...q.covers.map((c) => c.group)]);
  return M.coverCircle(next.keys(), (g) => next.get(g) ?? []) !== null;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
