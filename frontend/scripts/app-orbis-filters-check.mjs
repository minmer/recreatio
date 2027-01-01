/**
 * ORBIS — FILTERS (documentation/orbis/ORBIS-FILTERS.md, section 8): what is on, there, along and waiting, against a slow calculation that
 * shares no code (`harness/orbisFilterNaive.mjs`), and examples worked out by hand.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { resolve, thereBy } from './harness/orbisFilterNaive.mjs';
import { slowPart } from './harness/orbisPartNaive.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-filters-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['filters', 'ids', 'covers', 'parts', 'wins', 'knowing'].map((f) => `export * from '${app}orbis/core/${f}';\n`).join('') + `export { step } from '${app}cogita/knowness';\n`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error' });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let failed = 0, passed = 0;
const check = (name, fn) => { const from = Date.now(); try { const more = fn(); passed += 1; const took = Date.now() - from; console.log(`ok   ${name}${more ? ` — ${more}` : ''}${took > 1000 ? ` (${(took / 1000).toFixed(1)} s)` : ''}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.stack.split('\n').slice(0, 6).join('\n')}`); } };
const random = (start) => { let s = start; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffled = (list, rnd) => list.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** The slow world as `core/filters.ts` wants it. */
const gridOf = (w) => ({
  regions: new Map(Object.entries(w.regions).map(([id, parent]) => [id, { parent }])),
  towers: new Map(Object.entries(w.towers).map(([id, t]) => [id, { region: t.region, groups: t.groups, entrances: t.ways.map((needs, i) => ({ id: String(i + 1), needs })) }]))
});
/** The computed lists of a filter, as the import makes them. */
const ready = (w, f) => {
  const there = thereBy(w, f);
  const plain = { ...f, more: [], less: [] };
  const named = new M.Filters(gridOf(w), [{ ...plain, curriculum: undefined, id: 'x' }]).choose({ tracks: [], extras: ['x'], single: [], own: [] });
  const all = Object.values(w.towers).flatMap((t) => t.groups);
  const on = (g) => named !== null && named.chose(M.towerOf(g)) && named.on(g);
  return { ...f, more: all.filter((g) => there.has(g) && !on(g)), less: all.filter((g) => !there.has(g) && on(g)) };
};
const things = (x = {}) => ({ regions: [], towers: [], groups: [], questions: [], ...x });
const filter = (id, step, has, except) => ({ id, ...(step === null ? {} : { curriculum: step[0], subject: step[1], class: step[2] }), ...things(has), except: things(except) });
const choice = (x) => ({ tracks: [], extras: [], single: [], own: [], ...x });
const at = (curriculum, subject, c) => ({ curriculum, subject, class: c });
/** Towers by name with their groups; each group has a question of its own `<tower>?<n>`. */
const small = (towers, regions = { r: null }) => {
  const w = { regions, towers: {}, questions: [] };
  for (const [name, { region = 'r', groups = 1, ways = [[]] }] of Object.entries(towers)) {
    w.towers[name] = { region, groups: Array.from({ length: groups }, (_, i) => `${name}#${i + 1}`), ways };
    w.towers[name].groups.forEach((g, i) => w.questions.push({ id: `${name}?${i + 1}`, tower: name, direct: [g], covers: [] }));
  }
  return w;
};
const open = (w, filters, c, rules) => new M.Filters(gridOf(w), filters.map((f) => ready(w, f))).choose(choice(c), rules);
const T = (n) => `L:${n}`;

check('nothing chosen, or only what is not there: no scope, so the world is whole', () => {
  const w = small({ [T(1)]: {} });
  const f = [filter('a', null, { regions: ['r'] })];
  assert.equal(open(w, f, {}), null);
  assert.equal(open(w, f, { extras: ['gone'], tracks: [at('p', 'maths', 5)] }), null);
  assert.equal(open(w, [filter('b', null, { towers: ['L:77'], groups: ['L:78#1'] })], { extras: ['b'] }), null);
  assert.notEqual(open(w, f, { extras: ['a'] }), null);
});

check('the narrower word counts: region, inner region, tower, group, question', () => {
  const w = small({ [T(1)]: { groups: 2 }, [T(2)]: { region: 'in', groups: 2 }, [T(3)]: { region: 'in', groups: 2 } }, { r: null, in: 'r' });
  const s = open(w, [filter('a', null, { regions: ['r'], towers: [T(3)], questions: ['L:2?1'] }, { regions: ['in'], groups: ['L:3#2'], questions: ['L:1?2'] })], { extras: ['a'] });
  assert.deepEqual(s.groupsOf(T(1)), ['L:1#1']);
  assert.deepEqual(s.groupsOf(T(2)), ['L:2#1']);
  assert.deepEqual(s.groupsOf(T(3)), ['L:3#1']);
  const asks = (id) => s.asks(w.questions.find((q) => q.id === id));
  assert.deepEqual(w.questions.filter((q) => asks(q.id)).map((q) => q.id), ['L:1?1', 'L:2?1', 'L:3?1']);
});

check('a question with two groups of its tower is on only when one filter names both; a second tower does not come in by it', () => {
  const w = small({ [T(1)]: { groups: 2 }, [T(2)]: {} });
  w.questions.push({ id: 'L:1?9', tower: T(1), direct: ['L:1#1', 'L:1#2'], covers: [] }, { id: 'L:1?8', tower: T(1), direct: ['L:1#1', 'L:2#1'], covers: [] });
  const both = w.questions.find((q) => q.id === 'L:1?9'), far = w.questions.find((q) => q.id === 'L:1?8');
  const f = [filter('a', null, { groups: ['L:1#1'] }), filter('b', null, { groups: ['L:1#2'] }), filter('c', null, { towers: [T(1)] })];
  const ab = open(w, f, { extras: ['a', 'b'] });
  assert.deepEqual(ab.groupsOf(T(1)), ['L:1#1', 'L:1#2']);
  assert.equal(ab.asks(both), false);
  assert.equal(ab.asks(far), true);
  assert.equal(ab.there(T(2)), false);
  assert.equal(open(w, f, { extras: ['c'] }).asks(both), true);
});

/* Order 4a, line by line: physics 7 (P) needs mathematics (M). */
const school = (mathsClass, more = {}) => {
  const w = small({ M: {}, P: { ways: [['M']] }, Q: { ways: [['P']] }, ...more });
  const f = [filter('phy7', ['c', 'physics', 7], { towers: ['P', 'Q'] }), filter('air', null, { towers: ['P'] })];
  if (mathsClass !== null) f.push(filter('mat', ['c', 'maths', mathsClass], { towers: ['M'] }));
  return { w, f };
};
check('4a: chosen; the same or a lower class comes along; a higher one makes it wait; an extra brings everything; no class comes along', () => {
  let { w, f } = school(6);
  let s = open(w, f, { tracks: [at('c', 'physics', 7), at('c', 'maths', 6)] });
  assert.deepEqual([s.chose('M'), s.waits('P')], [true, false]);
  s = open(w, f, { tracks: [at('c', 'physics', 7)] });
  assert.deepEqual([s.there('M'), s.chose('M'), s.waits('P'), s.cameFor('M')], [true, false, false, { by: 'P', top: 'P' }]);
  ({ w, f } = school(8));
  s = open(w, f, { tracks: [at('c', 'physics', 7), at('c', 'maths', 7)] });
  assert.deepEqual([s.there('M'), s.there('P'), s.waits('P'), s.waits('Q')], [false, true, true, true], 'what stands on a waiting tower waits too');
  assert.deepEqual(s.waitsFor('P'), [{ tower: 'M', step: at('c', 'maths', 8) }]);
  assert.deepEqual(s.waitsFor('Q'), [{ tower: 'M', step: at('c', 'maths', 8) }]);
  s = open(w, f, { tracks: [at('c', 'physics', 7), at('c', 'maths', 8)] });
  assert.deepEqual([s.waits('P'), s.waits('Q'), s.chose('M')], [false, false, true]);
  s = open(w, f, { tracks: [at('c', 'physics', 7)], single: ['M'] });
  assert.deepEqual([s.waits('P'), s.waits('Q')], [false, false], 'the missing tower alone is enough');
  s = open(w, f, { extras: ['air'] });
  assert.deepEqual([s.there('M'), s.waits('P'), s.there('Q')], [true, false, false]);
  s = open(w, f, { extras: ['air'], tracks: [at('c', 'physics', 7)] });
  assert.deepEqual([s.waits('P'), s.waits('Q')], [false, false], 'what came along for the aeroplanes is there for physics too');
  ({ w, f } = school(null));
  s = open(w, f, { tracks: [at('c', 'physics', 7)] });
  assert.deepEqual([s.there('M'), s.waits('P')], [true, false]);
});
check('4a decided the other way: with `higher: comes` nothing ever waits', () => {
  const { w, f } = school(8);
  const s = open(w, f, { tracks: [at('c', 'physics', 7)] }, { higher: 'comes' });
  assert.deepEqual([s.there('M'), s.waits('P'), s.waits('Q')], [true, false, false]);
});
check('two curricula: classes are compared only within one', () => {
  const { w, f } = school(null);
  f.push(filter('old', ['old', 'maths', 8], { towers: ['M'] }));
  const s = open(w, f, { tracks: [at('c', 'physics', 7)] });
  assert.deepEqual([s.there('M'), s.waits('P')], [true, false]);
});
check('a tower that comes along is there as at the class that needs it: what class 8 adds to it stays silent', () => {
  const { w, f } = school(6, { M: { groups: 3 } });
  f.find((x) => x.id === 'mat').towers = [];
  f.find((x) => x.id === 'mat').groups = ['M#1', 'M#2'];
  f.push(filter('mat8', ['c', 'maths', 8], { groups: ['M#3'] }));
  let s = open(w, f, { tracks: [at('c', 'physics', 7)] });
  assert.deepEqual(s.groupsOf('M'), ['M#1', 'M#2']);
  assert.deepEqual(s.restOf('M'), { coming: [], silent: ['M#3'] }, 'mathematics is not chosen: nothing is told of it');
  assert.equal(s.asks(w.questions.find((q) => q.id === 'M?3')), false);
  s = open(w, f, { tracks: [at('c', 'maths', 6)] });
  assert.deepEqual(s.restOf('M'), { coming: [{ group: 'M#3', step: at('c', 'maths', 8) }], silent: [] });
  assert.deepEqual(open(w, f, { extras: ['air'] }).groupsOf('M'), ['M#1', 'M#2', 'M#3'], 'for something without a class it is whole');
});
check('a needed tower that is chosen in part: its own filter never completes it (rule 13), another one that needs it keeps what it would bring alone (rules 2, 4)', () => {
  const { w, f } = school(6, { M: { groups: 3 } });
  Object.assign(f.find((x) => x.id === 'mat'), { towers: [], groups: ['M#1'] });
  f.push(filter('both', null, { towers: ['P'], groups: ['M#2'] }));
  const its = (c) => { const s = open(w, f, c); return [s.groupsOf('M'), s.waits('P'), s.chose('M')]; };
  assert.deepEqual(its({ extras: ['both'] }), [['M#2'], false, true]);
  assert.deepEqual(its({ extras: ['air'] }), [['M#1', 'M#2', 'M#3'], false, false]);
  assert.deepEqual(its({ extras: ['air'], tracks: [at('c', 'maths', 6)] }), [['M#1', 'M#2', 'M#3'], false, true]);
  assert.deepEqual(its({ tracks: [at('c', 'physics', 7), at('c', 'maths', 6)] }), [['M#1'], false, true], 'as at the class that needs it');
});
check('several entrances: one that needs nothing more, then the lightest way, then the order of the author', () => {
  const w = small({ A: {}, B: {}, C: { ways: [['B']] }, D: {}, X: { ways: [['C'], ['A']] }, Y: { ways: [['A'], ['D']] } });
  const f = [filter('x', null, { towers: ['X'] }), filter('y', null, { towers: ['Y'] }), filter('d', null, { towers: ['D'] }), filter('c', null, { towers: ['C', 'B'] })];
  const there = (extras) => [...open(w, f, { extras }).towers()].sort().join('');
  assert.equal(there(['x']), 'AX');
  assert.equal(there(['x', 'c']), 'ABCX', 'what came for X alone stays when C is chosen too');
  assert.equal(there(['y']), 'AY');
  assert.equal(there(['y', 'd']), 'ADY');
  f.push(filter('yd', null, { towers: ['Y', 'D'] }), filter('m5', ['c', 'maths', 5], { towers: ['D'] }), filter('m6', ['c', 'maths', 6], { towers: ['Y'] }));
  assert.equal(there(['yd']), 'DY', 'within one filter the entrance that needs nothing more');
  assert.equal([...open(w, f, { tracks: [at('c', 'maths', 6)] }).towers()].sort().join(''), 'DY', 'also over the steps of one subject');
});

check('4f: a question that needs what is neither there nor known waits, also of a lower class — but no group stays without any', () => {
  const q = (id, direct, covers = []) => ({ id, direct, covers });
  const all = [q('P?1', ['P#1']), q('P?2', ['P#1'], ['M#1']), q('P?3', ['P#2'], ['M#2']), q('P?4', ['P#2', 'M#1'])];
  const needs = (x) => [...x.direct, ...x.covers];
  const ask = (known, met = () => false) => M.waitsNot(all, needs, (g) => g.startsWith('P') || known.includes(g), met).map((x) => x.id);
  assert.deepEqual(ask([]), ['P?1', 'P?3'], 'group 2 has no other question of its own: it is asked all the same');
  assert.deepEqual(ask(['M#1']), ['P?1', 'P?2', 'P?3', 'P?4']);
  assert.deepEqual(ask(['M#2']), ['P?1', 'P?3']);
  assert.deepEqual(ask([], (id) => id === 'P?2'), ['P?1', 'P?2', 'P?3'], 'what was asked before is nothing new');
});

check('the proposal follows the class and the school year (4d)', () => {
  const w = small({ A: {}, B: {}, C: {}, D: {} });
  const f = [
    { ...filter('o4', ['2017', 'maths', 4], { towers: ['A'] }), since: 2017 }, { ...filter('o5', ['2017', 'maths', 5], { towers: ['B'] }), since: 2018 }, { ...filter('ob5', ['2017', 'biology', 5], { towers: ['D'] }), since: 2018 },
    { ...filter('n4', ['2026', 'maths', 4], { towers: ['A'] }), since: 2026 }, { ...filter('n5', ['2026', 'maths', 5], { towers: ['B'] }), since: 2027 }, { ...filter('nn4', ['2026', 'nature', 4], { towers: ['C'] }), since: 2026 }
  ];
  const all = new M.Filters(gridOf(w), f);
  const get = (c, y) => M.propose(all.offer, c, y, (x) => x.since).map((s) => `${s.curriculum} ${s.subject} ${s.class}`);
  assert.deepEqual(get(4, 2026), ['2026 maths 4', '2026 nature 4']);
  assert.deepEqual(get(5, 2026), ['2017 maths 5', '2017 biology 5']);
  assert.deepEqual(get(5, 2027), ['2026 maths 5', '2026 nature 4']);
  assert.deepEqual(get(9, 2027), []);
});

/* ══ Random worlds against the slow calculation ═══════════════════════════════════════════════════════════════════════════ */
function randomWorld(rnd, n) {
  const dice = (k) => Math.floor(rnd() * k);
  const w = { regions: { r1: null, r2: null, r3: 'r1', r4: 'r3' }, towers: {}, questions: [] };
  const ids = [];
  for (let i = 1; i <= n; i += 1) {
    const id = T(i), groups = Array.from({ length: 1 + dice(4) }, (_, k) => `${id}#${k + 1}`);
    const ways = Array.from({ length: 1 + (rnd() < 0.3 ? 1 + dice(2) : 0) }, () => [...new Set(Array.from({ length: ids.length === 0 ? 0 : dice(3) }, () => ids[dice(ids.length)]))]);
    w.towers[id] = { region: `r${1 + dice(4)}`, groups, ways };
    ids.push(id);
    let k = 0;
    const put = (direct) => w.questions.push({ id: `${id}?${(k += 1)}`, tower: id, direct, covers: [] });
    for (const g of groups) put(rnd() < 0.2 && groups.length > 1 ? [...new Set([g, groups[dice(groups.length)]])] : [g]);
    for (let m = dice(3); m > 0; m -= 1) put([groups[dice(groups.length)]]);
    if (rnd() < 0.3 && ids.length > 1) put([groups[0], w.towers[ids[dice(ids.length - 1)]].groups[0]]);
  }
  /* The order in which a world names its towers says nothing. */
  w.towers = Object.fromEntries(shuffled(Object.entries(w.towers), rnd));
  return w;
}
function randomFilter(rnd, w, id, step) {
  const dice = (k) => Math.floor(rnd() * k);
  const some = (list, n) => [...new Set(Array.from({ length: dice(n + 1) }, () => list[dice(list.length)]))];
  const ids = Object.keys(w.towers), groups = Object.values(w.towers).flatMap((t) => t.groups), questions = w.questions.map((q) => q.id), regions = Object.keys(w.regions);
  const take = (r, t, g, q) => ({ regions: some(regions, r), towers: some(ids, t), groups: some(groups, g), questions: some(questions, q) });
  const has = take(1, 4, 3, 2), not = take(1, 2, 3, 3);
  for (const k of Object.keys(not)) not[k] = not[k].filter((x) => !has[k].includes(x));
  return filter(id, step, has, not);
}
const CURRICULA = ['old', 'new'], SUBJECTS = ['maths', 'physics'];
const randomFilters = (rnd, w) => {
  const out = [];
  for (const c of CURRICULA) for (const s of SUBJECTS) for (let k = 4; k <= 8; k += 1) if (rnd() < 0.6) out.push(randomFilter(rnd, w, `${c}-${s}-${k}`, [c, s, k]));
  out.push(randomFilter(rnd, w, 'e1', null), randomFilter(rnd, w, 'e2', null));
  return out;
};
const randomChoice = (rnd, w) => {
  const dice = (k) => Math.floor(rnd() * k), ids = Object.keys(w.towers);
  const tracks = [];
  for (const c of CURRICULA) for (const s of SUBJECTS) if (rnd() < 0.4) tracks.push(at(c, s, 4 + dice(5)));
  return choice({ tracks, extras: ['e1', 'e2', 'mine'].filter(() => rnd() < 0.25), single: rnd() < 0.15 ? [ids[dice(ids.length)]] : [], own: rnd() < 0.3 ? [randomFilter(rnd, w, 'mine', null)] : [] });
};
const picture = (w, s) => (s === null ? 'whole' : JSON.stringify(Object.keys(w.towers).sort().map((t) => [t, s.there(t), s.chose(t), s.waits(t), [...s.groupsOf(t)].sort(), s.waitsFor(t).map((m) => m.tower).sort(), w.questions.filter((q) => q.tower === t && s.asks(q)).map((q) => q.id).sort()])));

/** The things a choice is made of, each alone. */
const pieces = (c) => [...c.tracks.map((s) => ({ ...c, tracks: [s], extras: [], single: [] })), ...c.extras.map((e) => ({ ...c, tracks: [], extras: [e], single: [] })), ...c.single.map((t) => ({ ...c, tracks: [], extras: [], single: [t] }))];
/** One thing more than `c`: a subject, a class higher, an extra, a tower. */
const plusOne = (rnd, w, c) => {
  const dice = (k) => Math.floor(rnd() * k), ids = Object.keys(w.towers), kind = dice(4), more = c.tracks.filter((t) => t.class < 8);
  if (kind === 0 && more.length > 0) { const t = more[dice(more.length)]; return { ...c, tracks: c.tracks.map((x) => (x === t ? { ...x, class: x.class + 1 + dice(8 - x.class) } : x)) }; }
  const free = CURRICULA.flatMap((x) => SUBJECTS.map((s) => at(x, s, 4 + dice(5)))).filter((x) => !c.tracks.some((t) => t.curriculum === x.curriculum && t.subject === x.subject));
  if (kind <= 1 && free.length > 0) return { ...c, tracks: [...c.tracks, free[dice(free.length)]] };
  const rest = ['e1', 'e2'].filter((e) => !c.extras.includes(e));
  if (kind === 2 && rest.length > 0) return { ...c, extras: [...c.extras, rest[dice(rest.length)]] };
  return { ...c, single: [...new Set([...c.single, ids[dice(ids.length)]])] };
};
const ADDED = 30_000;
check(`${ADDED} random worlds, one thing added to the choice: never a group, a question or a tower less, and no open tower waits`, () => {
  const seen = { groups: 0, opened: 0, waits: 0 };
  let worlds = null;
  for (let round = 0; round < ADDED; round += 1) {
    const rnd = random(400_000 + round);
    /* A world serves for a few choices, each from the start. */
    if (round % 5 === 0) { const w = randomWorld(rnd, 6 + Math.floor(rnd() * 16)), filters = randomFilters(rnd, w).map((f) => ready(w, f)); worlds = { w, all: new M.Filters(gridOf(w), filters) }; }
    const { w, all } = worlds, c = randomChoice(rnd, w);
    c.own = c.own.map((f) => ready(w, f));
    const s = all.choose(c), more = all.choose(plusOne(rnd, w, c));
    if (s === null) continue;
    const where = `round ${round}`;
    for (const t of Object.keys(w.towers)) {
      if (!s.there(t)) continue;
      assert.ok(more.there(t), `${where}: ${t} is gone`);
      for (const g of s.groupsOf(t)) assert.ok(more.on(g), `${where}: ${g} is gone`);
      for (const q of w.questions) if (q.tower === t && s.asks(q)) assert.ok(more.asks(q), `${where}: ${q.id} is gone`);
      if (!s.waits(t)) assert.ok(!more.waits(t), `${where}: ${t} waits now`); else if (more.waits(t)) seen.waits += 1; else seen.opened += 1;
      seen.groups += more.groupsOf(t).length - s.groupsOf(t).length;
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 100), JSON.stringify(seen));
  return JSON.stringify(seen);
});
check('a choice is what each of its things brings alone, together; more only where one opens what waits in another', () => {
  let same = 0;
  for (let round = 0; round < 1500; round += 1) {
    const rnd = random(900_000 + round), w = randomWorld(rnd, 6 + Math.floor(rnd() * 16)), all = new M.Filters(gridOf(w), randomFilters(rnd, w).map((f) => ready(w, f))), c = randomChoice(rnd, w);
    c.own = c.own.map((f) => ready(w, f));
    const s = all.choose(c), alone = pieces(c).map((x) => all.choose(x)).filter((x) => x !== null);
    if (s === null || alone.length < 2) continue;
    const extra = Object.keys(w.towers).some((t) => alone.some((x) => x.waits(t)) && !s.waits(t));
    for (const t of Object.keys(w.towers)) for (const g of w.towers[t].groups) { const on = alone.some((x) => x.on(g)); assert.ok(extra ? s.on(g) || !on : s.on(g) === on, `world ${round}: ${g}`); }
    if (!extra) same += 1;
  }
  assert.ok(same > 300, String(same));
  return `${same} choices`;
});

const ROUNDS = 1000;
check(`${ROUNDS} random worlds: on, there, along and waiting as the slow calculation says, whatever the order`, () => {
  const seen = { along: 0, waits: 0, part: 0, whole: 0, freed: 0, more: 0 };
  for (let round = 0; round < ROUNDS; round += 1) {
    const rnd = random(1000 + round);
    const w = randomWorld(rnd, 6 + Math.floor(rnd() * 16));
    const filters = randomFilters(rnd, w).map((f) => ready(w, f));
    const all = new M.Filters(gridOf(w), filters);
    for (let turn = 0; turn < 4; turn += 1) {
      const c = randomChoice(rnd, w);
      c.own = c.own.map((f) => ready(w, f));
      const s = all.choose(c), slow = resolve(w, filters, c);
      const where = `world ${round}, choice ${turn}`;
      assert.equal(s !== null, slow.any, where);
      if (s === null) { seen.whole += 1; continue; }
      const ids = Object.keys(w.towers);
      const good = new Set(ids.filter((t) => s.there(t) && !s.waits(t)));
      for (const t of ids) {
        const its = slow.reaches.get(t);
        assert.equal(s.chose(t), its !== undefined, `${where}: ${t} chosen`);
        if (its !== undefined) {
          const by = slow.byChoice(t), more = s.groupsOf(t).length > by.length;
          assert.ok(by.every((g) => s.on(g)), `${where}: groups of ${t}`);
          if (s.groupsOf(t).length < w.towers[t].groups.length) seen.part += 1;
          if (more) { seen.more += 1; assert.ok(ids.some((x) => w.towers[x].ways.some((needs) => needs.includes(t)) && good.has(x)), `${where}: nothing needs ${t}`); }
          const needed = ids.some((x) => good.has(x) && w.towers[x].ways.some((needs) => needs.includes(t)));
          for (const q of w.questions) if (q.tower === t) assert.ok(s.asks(q) === slow.questionOn(q) || (needed && s.asks(q)), `${where}: ${q.id}`);
          /* It waits exactly when nothing within its reach is enough, whatever else is there. */
          assert.equal(s.waits(t), !its.some((r) => slow.can(t, r, good)) && !good.has(t), `${where}: ${t} waits`);
          if (s.waits(t)) {
            seen.waits += 1;
            assert.equal(its.some((r) => slow.can(t, r, good)), false, `${where}: ${t} need not wait`);
            const missing = s.waitsFor(t);
            assert.ok(missing.length > 0, `${where}: ${t} waits for nothing`);
            for (const m of missing) assert.equal(slow.classIn(m.step.curriculum, m.tower), m.step.class, `${where}: step of ${m.tower}`);
            /* Taking what is named, once or a few times, frees it: nobody gets stuck. */
            let single = c.single, now = s;
            for (let n = 0; n < 30 && now.waits(t); n += 1) { single = [...single, ...now.waitsFor(t).map((m) => m.tower)]; now = all.choose({ ...c, single }); }
            assert.equal(now.waits(t), false, `${where}: ${t} never opens`);
            seen.freed += 1;
          }
        }
        if (!good.has(t)) continue;
        /* Nobody gets stuck: some entrance has all it needs, and none of it waits. */
        assert.ok(w.towers[t].ways.some((needs) => needs.every((n) => good.has(n))), `${where}: ${t} is closed`);
        if (s.chose(t)) continue;
        seen.along += 1;
        const { by, top } = s.cameFor(t);
        assert.ok(good.has(by) && s.chose(top) && w.towers[by].ways.some((needs) => needs.includes(t)), `${where}: ${t} came for ${by}`);
        /* It came because an entrance of `by` was needed, and `by` had no other one that was there already: judged where one thing alone is chosen. */
        const chosen = new Set(ids.filter((x) => s.chose(x) && !s.waits(x)));
        if (pieces(c).length === 1 && c.tracks.length === 0 && s.chose(by)) assert.ok(!w.towers[by].ways.some((needs) => needs.every((n) => chosen.has(n))), `${where}: ${t} was not needed`);
        /* Nothing of a higher class than anything that was chosen, unless something without a class asks for it. */
        if (![...slow.reaches.values()].flat().some((r) => r.c === null)) {
          const bound = Math.max(...[...slow.reaches.values()].flat().map((r) => r.k));
          const least = [...new Set([...slow.reaches.values()].flat().map((r) => r.c))].map((x) => slow.classIn(x, t));
          assert.ok(least.some((k) => k === null || k <= bound), `${where}: ${t} is too high`);
        }
        assert.ok(s.groupsOf(t).length > 0, `${where}: ${t} is empty`);
      }
      /* Neither the order of the filters nor of the choice says anything, nor what was chosen before. */
      all.choose(randomChoice(rnd, w));
      const other = new M.Filters(gridOf(w), shuffled(filters, rnd)).choose({ tracks: shuffled(c.tracks, rnd), extras: shuffled(c.extras, rnd), single: shuffled(c.single, rnd), own: c.own });
      assert.equal(picture(w, other), picture(w, s), `${where}: another order`);
      assert.equal(picture(w, all.choose(c)), picture(w, s), `${where}: chosen again`);
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 100), JSON.stringify(seen));
  return JSON.stringify(seen);
});

check('the lists of a filter are put right when a layer beneath has changed (`learn`)', () => {
  const w = small({ A: { groups: 2 } });
  w.questions.push({ id: 'A?3', tower: 'A', direct: ['A#2'], covers: [] });
  const f = ready(w, filter('f', null, { towers: ['A'] }, { questions: ['A?3'] }));
  const s = new M.Filters(gridOf(w), [f]).choose(choice({ extras: ['f'] }));
  assert.deepEqual([...s.groupsOf('A')], ['A#1', 'A#2']);
  assert.equal(s.learn('A', w.questions), false);
  assert.equal(s.learn('A', w.questions.filter((q) => q.id !== 'A?2')), true, 'the other question of group 2 is gone');
  assert.deepEqual([...s.groupsOf('A')], ['A#1']);
  assert.equal(s.learn('A', w.questions), true);
  assert.deepEqual([...s.groupsOf('A')], ['A#1', 'A#2']);
});

/* ══ A tower in part ═══════════════════════════════════════════════════════════════════════════════════════════════════════ */
const MIN = 60_000, DAY = 86_400_000, T0 = Date.UTC(2026, 0, 1);
const PARTS = 500;
check(`${PARTS} towers in part, chosen this way and that, answers in between, groups renamed, moved, divided and taken away: as the slow calculation says`, () => {
  const seen = { stands: 0, grown: 0, fallen: 0, none: 0, moments: 0, never: 0 };
  for (let round = 0; round < PARTS; round += 1) {
    const rnd = random(5000 + round), dice = (k) => Math.floor(rnd() * k);
    let groups = Array.from({ length: 1 + dice(6) }, (_, i) => `L:1#${i + 1}`);
    let questions = groups.flatMap((g, i) => Array.from({ length: 1 + dice(2) }, (_, k) => ({ id: `L:1?${10 * i + k}`, direct: rnd() < 0.2 ? [...new Set([g, groups[dice(groups.length)]])] : [g], reach: {} })));
    for (let k = 0; k < 3; k += 1) { const far = {}; for (let n = 1 + dice(2); n > 0; n -= 1) far[groups[dice(groups.length)]] = (1 + dice(10)) / 10; questions.push({ id: `L:2?${k}`, direct: ['L:2#1'], reach: far }); }
    const facts = (id) => { const q = questions.find((x) => x.id === id); return q === undefined ? undefined : { direct: q.direct, mistakes: [], reach: Object.entries(q.reach).map(([group, share]) => ({ group, share })) }; };
    const subset = () => { const some = groups.filter(() => rnd() < 0.6); return some.length === 0 ? [groups[dice(groups.length)]] : some; };
    let there = subset(), now = T0;
    const answers = [], wins = [];
    const fast = () => M.standPart({ tower: 'L:1', all: groups, there, facts, answers, wins });
    const compare = (when) => {
      const got = fast(), want = slowPart(M.step, questions, { tower: 'L:1', all: groups, there, answers, wins, now: when });
      const where = `tower ${round}, ${answers.length} answers`;
      assert.deepEqual([M.levelNow(got.covers, when), M.levelNow(got.any, when)], [want.covers, want.any], where);
      if (want.any >= 1) assert.equal(got.won, want.won, where);
      assert.deepEqual(got.moments.map((m) => [m.at, m.level]), want.moments, where);
      seen.moments += want.moments.length;
      seen[want.covers >= 1 ? 'stands' : want.any >= 1 ? 'grown' : want.covers === -1 ? 'fallen' : 'none'] += 1;
      /* Never more than it covered: without a moment, only wins that counted every group which is there now. */
      if (want.covers >= 1 && want.moments.length === 0) assert.ok(wins.some((w) => there.every((g) => w.of.includes(g))), where);
      return got;
    };
    for (let i = 0; i < 14; i += 1) {
      now += rnd() < 0.8 ? 1 + dice(5 * MIN) : 1 + dice([DAY, 200 * DAY][dice(2)]);
      const q = questions[dice(questions.length)], r = rnd();
      const a = { id: `a${i}`, question: q.id, at: now, right: r < 0.8 ? 1 : r < 0.9 ? 0 : rnd(), place: rnd() < 0.1 ? { way: 'path', at: 'L:1' } : { way: 'arena', at: 'r' } };
      answers.push(a);
      const got = compare(now);
      for (const m of got.moments) if (m.at === now) wins.push(m);
      /* A round in the arena over what is there. */
      if (rnd() < 0.15) wins.push({ tower: 'L:1', at: now, level: 1 + dice(3), by: 'arena', holds: now + dice(30 * DAY), of: [...there] });
      if (rnd() < 0.3) there = subset();
      if (rnd() < 0.12 && groups.length > 1) {
        /* The author takes a group away, or puts it into another tower, where it has another number: here it is gone. */
        const out = groups[dice(groups.length)];
        groups = groups.filter((g) => g !== out);
        questions = questions.filter((x) => !x.direct.includes(out)).map((x) => ({ ...x, reach: Object.fromEntries(Object.entries(x.reach).filter(([g]) => g !== out)) }));
        there = there.filter((g) => g !== out);
        if (there.length === 0) there = subset();
      } else if (rnd() < 0.12) {
        /* … or a new one comes, and what is named as a whole holds it at once (4i). */
        const g = `L:1#${50 + i}`;
        groups = [...groups, g];
        questions = [...questions, { id: `L:1?${500 + i}`, direct: [g], reach: {} }];
        if (rnd() < 0.7) { there = [...there, g]; if (!fast().moments.some((m) => m.of.includes(g))) { seen.never += 1; assert.equal(fast().covers.level < 1 || wins.some((w) => there.every((x) => w.of.includes(x))) || fast().moments.length > 0, true); } }
      }
      if (questions.length === 0) break;
      compare(now + dice(3 * DAY));
      compare(now + 1);
      /* The way to this choice says nothing: chosen back and forth, it is the same. */
      const keep = there, before = JSON.stringify(fast());
      there = subset();
      fast();
      there = keep;
      assert.equal(JSON.stringify(fast()), before);
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 60), JSON.stringify(seen));
  return JSON.stringify(seen);
});

check('100,000 towers with 50 filters', () => {
  const rnd = random(77), dice = (k) => Math.floor(rnd() * k);
  const N = 100_000, towers = new Map(), regions = new Map([['r', { parent: null }]]);
  for (let r = 0; r < 4000; r += 1) regions.set(`r${r}`, { parent: 'r' });
  for (let i = 0; i < N; i += 1) {
    const id = T(i + 1), door = () => Array.from({ length: i < 50 ? 0 : 1 + dice(2) }, () => T(1 + Math.max(0, i - 1 - dice(400))));
    towers.set(id, { region: `r${Math.floor(i / 25)}`, groups: Array.from({ length: 5 }, (_, k) => `${id}#${k + 1}`), entrances: [{ id: '1', needs: door() }, ...(rnd() < 0.3 ? [{ id: '2', needs: door() }] : [])] });
  }
  const filters = [];
  for (const c of CURRICULA) for (const s of ['maths', 'physics', 'nature', 'history']) for (let k = 4; k <= 8; k += 1) {
    filters.push(filter(`${c}-${s}-${k}`, [c, s, k], { regions: Array.from({ length: 200 }, () => `r${dice(4000)}`), towers: Array.from({ length: 100 }, () => T(1 + dice(N))), groups: Array.from({ length: 200 }, () => { const t = T(1 + dice(N)); return `${t}#${1 + dice(5)}`; }) }, { towers: Array.from({ length: 50 }, () => T(1 + dice(N))) }));
  }
  for (let e = 0; e < 10; e += 1) filters.push(filter(`e${e}`, null, { regions: Array.from({ length: 100 }, () => `r${dice(4000)}`) }));
  assert.equal(filters.length, 50);
  const time = (n, fn) => { const all = []; let out; for (let i = 0; i < n; i += 1) { const from = performance.now(); out = fn(i); all.push(performance.now() - from); } all.sort((a, b) => a - b); return [Math.round(all[n >> 1]), Math.round(all[n - 1]), out]; };
  /* Each step by itself: between two the browser has its turn (`run/pieces.ts`). */
  let longest = 0;
  const steps = (gen) => { for (;;) { const from = performance.now(), one = gen.next(); longest = Math.max(longest, performance.now() - from); if (one.done) return one.value; } };
  const [made, , all] = time(3, () => steps(M.Filters.of({ towers, regions }, filters)));
  const picks = (i) => choice({ tracks: ['maths', 'physics', 'nature', 'history'].map((x, k) => at('old', x, 4 + ((i + k) % 5))), extras: ['e1', `e${2 + (i % 7)}`] });
  const [half, most, s] = time(15, (i) => steps(all.choosing(picks(i))));
  const [again] = time(3, () => all.choose(picks(14)));
  let n = 0;
  for (const _ of s.towers()) n += 1;
  assert.ok(made < 2000 && half < 400 && longest < 200 && again < 20, `${made} ms, ${half} ms, the longest step ${Math.round(longest)} ms, once more ${again} ms`);
  return `once for the world ${made} ms; a choice ${half} ms (at most ${most}); the longest step ${Math.round(longest)} ms; ${n} towers there`;
});

await rm(workspace, { recursive: true, force: true });
console.log(`${passed} ok, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
