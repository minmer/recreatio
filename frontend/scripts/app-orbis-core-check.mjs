/**
 * ORBIS — THE RULES (documentation/orbis/ORBIS-ORDER.md, 4.1 to 4.6), each with an example computed by hand, and the fast
 * ways against the slow ones on random worlds: incremental = all at once. The curves: `app-orbis-curves-check.mjs`.
 */
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { play } from './harness/orbisNaive.mjs';
import { useLocale } from './i18n-node.mjs';

await useLocale('en');
const workspace = await mkdtemp(join(tmpdir(), 'app-orbis-core-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(workspace, 'entry.ts'), ['types', 'ids', 'correctness', 'curves', 'covers', 'graph', 'knowing', 'wins', 'outlook', 'choose', 'tree'].map((f) => `export * from '${app}orbis/core/${f}';\n`).join('') + `export { step, knownessAt } from '${app}cogita/knowness';\n`);
await build({ entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', loader: { '.css': 'empty' } });
const M = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let passed = 0;
let failed = 0;
const check = (name, fn) => { const from = Date.now(); try { const more = fn(); passed += 1; const took = Date.now() - from; console.log(`ok   ${name}${more ? ` — ${more}` : ''}${took > 1000 ? ` (${(took / 1000).toFixed(1)} s)` : ''}`); } catch (e) { failed += 1; console.log(`FAIL ${name}: ${e.message}`); } };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

const random = (start) => { let s = start; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rnd = random(20261229);
const dice = (n) => Math.floor(rnd() * n);
const RANDOM = { next: rnd };
const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);

const t = (n) => `L:${n}`;
const g = (tower, n) => `L:${tower}#${n}`;
const tower = (n, groups, ...ways) => ({ id: t(n), region: 'L:1', groups: Array.from({ length: groups }, (_, i) => g(n, i + 1)), entrances: (ways.length > 0 ? ways : [[]]).map((needs, i) => ({ id: `${i + 1}`, needs: needs.map(t) })) });
const q = (id, direct, covers = [], mistakes = []) => ({ id, direct, covers: covers.map(([group, share]) => ({ group, share })), mistakes });
const list = (reach) => reach.map((c) => [c.group, c.share]);

let ids = 0;
const ans = (question, at, right = 1, more = {}) => ({ id: `a${String((ids += 1)).padStart(6, '0')}`, question, at, right, place: { way: 'arena' }, ...more });

/** Questions with finished lists → the facts of the learner, the questions as choosing sees them. */
const world = (questions) => {
  const out = M.finishCovers({ questions });
  assert.equal(out.circle, null);
  const facts = new Map(questions.map((x) => [x.id, { direct: x.direct, mistakes: x.mistakes, reach: out.reach.get(x.id) }]));
  return { factsOf: (id) => facts.get(id), asks: questions.map((x) => ({ id: x.id, direct: x.direct, reach: out.reach.get(x.id) })), ...out };
};

try {
  check('ids: build and read, short and long form', () => {
    assert.equal(M.groupId(t(3), 4), 'L:3#4');
    assert.equal(M.questionId(t(3), 4, 'U'), 'L:3?U:4');
    assert.deepEqual(M.readInnerId('L:3?U:4'), { tower: 'L:3', kind: 'question', layer: 'U', n: 4 });
    assert.deepEqual(M.readInnerId('L:3#4'), { tower: 'L:3', kind: 'group', layer: 'L', n: 4 });
    assert.equal(M.towerOf('L:3#U:4'), 'L:3');
    assert.equal(M.readInnerId('L:3'), null);
  });

  /* -- 4.2 ------------------------------------------------------------------------------------------------ */
  check('correctness: known mistake by its table, unknown one min(1, 2/n), partly right its share of that', () => {
    const three = q('q', [g(1, 1), g(1, 2), g(1, 3)], [], [{ answer: 'x', loss: { [g(1, 1)]: 1, [g(1, 2)]: 0.4 } }]);
    const of = (answer, group) => M.correctnessFor(three, answer, g(1, group));
    assert.deepEqual([1, 2, 3].map((n) => of({ right: 0, key: 'x' }, n)), [0, 0.6, 1]);
    near(of({ right: 0, key: 'other' }, 1), 1 / 3);
    near(of({ right: 0.5 }, 1), 1 - 2 / 3 / 2);
    assert.equal(of({ right: 0.9 }, 1), 1);
    assert.equal(M.correctnessFor(q('q', [g(1, 1)]), { right: 0 }, g(1, 1)), 0);
    assert.equal(M.correctnessFor(q('q', [g(1, 1), g(1, 2)]), { right: 0 }, g(1, 1)), 0);
  });
  check('covers across levels: shares multiplied, only what all independent questions have in common, smallest share', () => {
    /* C is covered by both questions of B (80 and 50 percent), D only by one of them. */
    const questions = [q('b1', [g(2, 1)], [[g(1, 1), 0.8], [g(1, 2), 0.9]]), q('b2', [g(2, 1)], [[g(1, 1), 0.5]]), q('a', [g(3, 1)], [[g(2, 1), 0.6]]), q('c', [g(1, 1)]), q('d', [g(1, 2)])];
    const w = world(questions);
    assert.deepEqual(list(w.common.get(g(2, 1))), [[g(1, 1), 0.5]]);
    assert.deepEqual(list(w.reach.get('a')), [[g(1, 1), 0.3], [g(2, 1), 0.6]]);
    /* A question across towers does not take part: it would leave nothing in common. */
    const across = world([...questions, q('x', [g(2, 1), g(4, 1)])]);
    assert.deepEqual(list(across.common.get(g(2, 1))), [[g(1, 1), 0.5]]);
    /* Several paths: the largest share (0.6 × 0.5 = 0.3 against 0.2 and 0.4). */
    assert.equal(world([...questions, q('p', [g(4, 1)], [[g(2, 1), 0.6], [g(1, 1), 0.2]])]).reach.get('p')[0].share, 0.3);
    assert.equal(world([...questions, q('p', [g(4, 1)], [[g(2, 1), 0.6], [g(1, 1), 0.4]])]).reach.get('p')[0].share, 0.4);
  });
  check('covers: a long chain ends where a share falls below a tenth of a percent; a small one of the author stays', () => {
    const w = world([...Array.from({ length: 60 }, (_, i) => q(`c${i}`, [g(i, 1)], i === 0 ? [] : [[g(i - 1, 1), 0.8]])), q('small', [g(60, 1)], [[g(0, 1), 0.0005]])]);
    assert.equal(w.reach.get('c59').length, 30); /* 0.8³⁰ = 0.0012 */
    assert.deepEqual(list(w.reach.get('small')), [[g(0, 1), 0.0005]]);
  });
  check('covers: a circle is found and named, also through a question across towers and on itself', () => {
    const circle = M.finishCovers({ questions: [q('1', [g(1, 1)], [[g(2, 1), 0.5]]), q('2', [g(2, 1)], [[g(3, 1), 0.5]]), q('3', [g(3, 1), g(4, 1)], [[g(1, 1), 0.5]]), q('0', [g(5, 1)], [[g(1, 1), 1]])] }).circle;
    assert.deepEqual([...circle].sort(), [g(1, 1), g(2, 1), g(3, 1)]);
    assert.deepEqual(M.finishCovers({ questions: [q('1', [g(1, 1)], [[g(1, 1), 0.5]])] }).circle, [g(1, 1)]);
    const next = { a: ['b'], b: ['c'], c: ['b'] };
    assert.deepEqual(M.coverCircle(['a'], (x) => next[x] ?? []), ['b', 'c']);
  });
  check('thirds written as 33.3 percent are thirds; 33, 30 and 12.5 stay', () => {
    near(3 * M.evenShare(0.333), 1); near(3 * M.evenShare(0.3333), 1); near(M.evenShare(0.667), 2 / 3); near(6 * M.evenShare(0.167), 1);
    assert.deepEqual([0.33, 0.3, 0.125, 1].map(M.evenShare), [0.33, 0.3, 0.125, 1]);
  });

  /** A random world: towers with 1 to 4 groups, questions covering only towers beneath. */
  const randomQuestions = (towers) => {
    const out = [];
    const groupsIn = Array.from({ length: towers }, () => 1 + dice(4));
    const covers = (n) => (n === 0 ? [] : [...new Map(Array.from({ length: dice(4) }, () => { const to = Math.max(0, n - 1 - dice(8)); return [g(to, 1 + dice(groupsIn[to])), (1 + dice(20)) / 20]; }))]);
    for (let n = 0; n < towers; n += 1) for (let k = 1; k <= groupsIn[n]; k += 1) for (let i = 0; i <= dice(3); i += 1) {
      const direct = new Set([g(n, k)]);
      if (rnd() < 0.3) direct.add(g(n, 1 + dice(groupsIn[n])));
      /* Now and then across two towers; then its covers lie beneath both. */
      let lowest = n;
      if (i > 0 && n > 0 && rnd() < 0.2) { lowest = dice(n); direct.add(g(lowest, 1)); }
      out.push(q(`L:${n}?${k}${i}`, [...direct], covers(lowest), rnd() < 0.3 ? [{ answer: 'x', loss: { [g(n, k)]: dice(11) / 10 } }] : []));
    }
    return out;
  };
  check('covers: computing only what changed, wave by wave, gives the same lists as everything at once', () => {
    let waves = 0;
    for (let round = 0; round < 40; round += 1) {
      const questions = new Map(randomQuestions(40).map((x) => [x.id, x]));
      const start = M.finishCovers({ questions: questions.values() });
      const reach = new Map(start.reach);
      const common = new Map(start.common);
      /* One question gets other covers, one goes, one comes. */
      const all = [...questions.values()];
      const [a, b] = [all[dice(all.length)], all[dice(all.length)]];
      const n = Number(M.readInnerId(a.id).tower.slice(2));
      const beneath = all.filter((x) => Number(M.readInnerId(x.id).tower.slice(2)) < n);
      const changed = { ...a, covers: beneath.slice(0, 2).map((x) => ({ group: x.direct[0], share: 0.35 })) };
      questions.delete(b.id); reach.delete(b.id);
      questions.set(changed.id, changed);
      const extra = q('L:new', [a.direct[0]], beneath.slice(1, 2).map((x) => [x.direct[0], 0.75]));
      questions.set(extra.id, extra);
      let groups = new Set([...a.direct, ...b.direct]);
      let more = [];
      while (groups.size > 0 || more.length > 0) {
        const its = [...questions.values()].filter((x) => more.includes(x.id) || x.direct.some((d) => groups.has(d)));
        /* `common` anew for every group whose question is computed anew. */
        const anew = new Set([...groups, ...its.flatMap((x) => x.direct)]);
        const full = [...questions.values()].filter((x) => x.direct.some((d) => anew.has(d)));
        const out = M.finishCovers({ questions: full, groups: anew, commonOf: (x) => common.get(x) });
        for (const [k, v] of out.reach) reach.set(k, v);
        for (const [k, v] of out.common) common.set(k, v);
        more = [...questions.values()].filter((x) => x.covers.some((c) => out.changed.includes(c.group))).map((x) => x.id);
        groups = new Set();
        waves += 1;
      }
      const whole = M.finishCovers({ questions: questions.values() });
      for (const [k, v] of whole.reach) assert.deepEqual(reach.get(k), v);
      for (const [k, v] of whole.common) assert.deepEqual(common.get(k), v);
    }
    return `40 worlds, ${waves} waves`;
  });

  /* -- 4.1 ------------------------------------------------------------------------------------------------ */
  check('height: different towers, shared ones once; of several entrances the smallest set', () => {
    /* 1 ← 2, 1 ← 3, {2,3} ← 4: 4 needs 1, 2, 3 = 3 towers. 5 can go over 4 (4 towers) or over 2 (2 towers). */
    const out = M.heights([tower(5, 1, [4], [2]), tower(4, 1, [2, 3]), tower(3, 1, [1]), tower(2, 1, [1]), tower(1, 1), tower(6, 1, [5, 3])]);
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => out.of.get(t(n)).height), [0, 1, 1, 3, 2, 4]);
    assert.equal(out.of.get(t(5)).entrance, '2');
  });
  check('a circle across all entrances is named in order, although each tower has a way without it', () => {
    const out = M.heights([tower(1, 1, [], [3]), tower(2, 1, [1]), tower(3, 1, [2]), tower(4, 1, [3])]);
    const names = out.circle.map((x) => x);
    assert.equal(names.length, 3);
    const needs = { [t(1)]: t(3), [t(2)]: t(1), [t(3)]: t(2) };
    names.forEach((x, i) => assert.equal(needs[x], names[(i + 1) % 3]));
  });
  const naive = (towers) => {
    const by = new Map(towers.map((x) => [x.id, x]));
    const sets = new Map();
    const of = (id) => {
      if (sets.has(id)) return sets.get(id);
      let best = null;
      for (const e of by.get(id).entrances) {
        const set = new Set();
        for (const n of e.needs) if (by.has(n)) { set.add(n); for (const x of of(n).set) set.add(x); }
        if (best === null || set.size < best.set.size) best = { set, entrance: e.id };
      }
      sets.set(id, best);
      return best;
    };
    for (const x of towers) of(x.id);
    return sets;
  };
  const randomTowers = (n, reach = 12) => Array.from({ length: n }, (_, i) => tower(i, 1, ...Array.from({ length: 1 + dice(3) }, () => (i === 0 ? [] : [...new Set(Array.from({ length: dice(4) }, () => Math.max(0, i - 1 - dice(reach))))]))));
  check('height = the slow way with whole sets; after changes only what stands on them is computed, with the same result', () => {
    let anew = 0;
    for (let round = 0; round < 60; round += 1) {
      const towers = randomTowers(120);
      const start = M.heights(towers);
      for (const [id, s] of naive(towers)) assert.deepEqual(start.of.get(id), { height: s.set.size, entrance: s.entrance });
      const changed = new Set();
      for (let k = 0; k < 3; k += 1) { const i = 20 + dice(100); towers[i] = tower(i, 1, [dice(i), dice(i)], [dice(i)]); changed.add(t(i)); }
      const gone = 5 + dice(100);
      const left = towers.filter((x) => x.id !== t(gone));
      changed.add(t(gone));
      const after = M.heights(left, { of: start.of, changed });
      for (const [id, s] of naive(left)) assert.deepEqual(after.of.get(id), { height: s.set.size, entrance: s.entrance });
      for (const x of left) assert.equal(after.changed.includes(x.id), JSON.stringify(start.of.get(x.id)) !== JSON.stringify(after.of.get(x.id)));
      anew += after.changed.length;
    }
    return `60 worlds, ${anew} heights moved`;
  });
  check('100,000 towers', () => {
    const N = 100_000;
    const time = (name, towers) => {
      const cpu = () => { const u = process.cpuUsage(); return Math.round((u.user + u.system) / 1000); }; /* the time of this process: the machine may be busy with other things */
      const before = cpu();
      const out = M.heights(towers);
      const whole = cpu() - before;
      assert.equal(out.of.size, N);
      const i = N - 200;
      const again = cpu();
      const next = towers.slice();
      next[i] = tower(i, 1, [i - 1]);
      M.heights(next, { of: out.of, changed: new Set([t(i)]) });
      const highest = Math.max(...[...out.of.values()].slice(-1000).map((s) => s.height));
      assert.ok(whole < 8000, `${name}: ${whole} ms`);
      return `${name} ${whole} ms (after a change ${cpu() - again} ms, height up to ${highest})`;
    };
    const chain = Array.from({ length: N }, (_, i) => tower(i, 1, i === 0 ? [] : [i - 1]));
    /* 400 regions of 250: needs mostly in the same region, sometimes in an earlier one. */
    const regions = Array.from({ length: N }, (_, i) => {
      const base = i - (i % 250);
      const need = () => (rnd() < 0.1 && base > 0 ? dice(base) : base + dice(Math.max(1, i - base)));
      return tower(i, 1, ...(i === 0 ? [[]] : Array.from({ length: 1 + (rnd() < 0.3 ? 1 : 0) }, () => (i === base && rnd() < 0.5 ? [] : [...new Set([need(), need()])].filter((x) => x < i)))));
    });
    const dense = Array.from({ length: N }, (_, i) => tower(i, 1, i === 0 ? [] : [...new Set([1, 2, 3].map(() => Math.max(0, i - 1 - dice(300))))], ...(i % 3 === 0 && i > 0 ? [[i - 1]] : [])));
    return [time('one chain', chain), time('regions', regions), time('dense', dense)].join('; ');
  });

  /* -- 4.3 ------------------------------------------------------------------------------------------------ */
  check('a group: 60 + 40 percent; a cover of 30 stays 30; three direct groups and an unknown mistake give 33, not 105', () => {
    const w = world([q('a', [g(2, 1)], [[g(1, 1), 0.6]]), q('b', [g(3, 1)], [[g(1, 1), 0.4]]), q('c', [g(4, 1)], [[g(1, 2), 0.3]]), q('d', [g(5, 1), g(5, 2), g(5, 3)])]);
    const k = new M.Knowing(w.factsOf);
    k.add(ans('a', T0)); k.add(ans('b', T0)); k.add(ans('b', T0 + 15 * MIN));
    const now = T0 + 15 * MIN;
    assert.equal(k.value(g(1, 1), now), 1);
    near(k.dates(g(1, 1)).due, now, 1); /* the first of the two falls 15 minutes after its answer */
    k.add(ans('c', T0));
    near(k.value(g(1, 2), T0), 0.3);
    const touched = k.add(ans('d', T0, 0));
    assert.deepEqual(touched, [g(5, 1), g(5, 2), g(5, 3)]);
    near(k.value(g(5, 2), T0), 1 / 3);
  });
  check('a wrong covering question takes only its contribution; a wrong direct one lowers the group, and 0.4 comes back', () => {
    const w = world([q('own', [g(1, 1)]), q('cover', [g(2, 1)], [[g(1, 1), 0.6]])]);
    const k = new M.Knowing(w.factsOf);
    k.add(ans('own', T0)); k.add(ans('own', T0 + DAY)); k.add(ans('cover', T0 + DAY));
    assert.equal(k.terms(g(1, 1)).length, 2);
    k.add(ans('cover', T0 + DAY + 1, 0));
    assert.equal(k.value(g(1, 1), T0 + DAY + 1), 1);
    near(k.dates(g(1, 1)).due, T0 + 4 * DAY, 10);
    k.add(ans('own', T0 + 2 * DAY, 0));
    assert.equal(k.value(g(1, 1), T0 + 2 * DAY), 0);
    assert.deepEqual(k.dates(g(1, 1)), { due: null, warn: null, gone: null });
    k.add(ans('own', T0 + 2 * DAY + MIN));
    near(k.dates(g(1, 1)).due - (T0 + 2 * DAY + MIN), 0.4 * 3 * DAY, 10);
  });

  /** Random histories in a random world. */
  const story = (questions, n, days = 60) => {
    let at = T0;
    return Array.from({ length: n }, () => {
      at += rnd() < 0.7 ? dice(20 * MIN) : dice(days * DAY / n * 6);
      const x = questions[dice(questions.length)];
      const right = rnd() < 0.75 ? 1 : rnd() < 0.6 ? 0 : rnd();
      const place = rnd() < 0.2 ? { way: 'path', at: M.towerOf(rnd() < 0.7 ? x.id : questions[dice(questions.length)].id) } : { way: 'arena' };
      return ans(x.id, at, right, { place, ...(right < 0.9 && rnd() < 0.5 ? { key: 'x' } : {}) });
    });
  };
  const allGroups = (questions) => [...new Set(questions.flatMap((x) => [...x.direct, ...x.covers.map((c) => c.group)]))];
  const same = (a, b, groups, end) => {
    for (const x of groups) {
      assert.deepEqual(a.state(x), b.state(x));
      assert.equal(a.value(x, end, M.towerOf(x)), b.value(x, end, M.towerOf(x)));
      assert.deepEqual(a.asked(x), b.asked(x));
    }
  };
  check('knowing: step by step = sorted at once = shuffled and doubled, also without the own path', () => {
    for (let round = 0; round < 25; round += 1) {
      const questions = randomQuestions(12);
      const { factsOf } = world(questions);
      const answers = story(questions, 200);
      const one = new M.Knowing(factsOf);
      for (const a of answers) one.add(a);
      const two = new M.Knowing(factsOf);
      for (const a of M.shuffled([...answers, ...answers.slice(0, 50)], RANDOM)) two.add(a);
      const end = answers[answers.length - 1].at + DAY;
      same(one, two, allGroups(questions), end);
      /* `without` = a learner who never gave these answers. */
      const tid = M.towerOf(questions[dice(questions.length)].id);
      const three = new M.Knowing(factsOf);
      three.addAll(answers.filter((a) => !(a.place.way === 'path' && a.place.at === tid)));
      for (const x of allGroups(questions)) assert.equal(one.value(x, end, tid), three.value(x, end));
      assert.deepEqual(one.add(answers[7]), []);
    }
  });

  /* -- 4.4 ------------------------------------------------------------------------------------------------ */
  check('the table: 70, 90 and all, corrections; 70 percent of 6 are 5, a tower without groups is never won', () => {
    assert.equal(M.atLeast(0.7, 6), 5); assert.equal(M.atLeast(0.7, 10), 7); assert.equal(M.atLeast(0.7, 1), 1);
    const arena = (n, right, first, corrections) => M.arenaLevel({ n, right, first, corrections });
    assert.deepEqual([arena(10, 6, 6, 0), arena(10, 7, 0, 7), arena(10, 9, 8, 1), arena(10, 10, 9, 1), arena(10, 10, 8, 2), arena(10, 10, 10, 0), arena(0, 0, 0, 0)], [0, 1, 2, 2, 1, 3, 0]);
    assert.deepEqual([6, 7, 8, 9, 10].map((n) => M.momentLevel(10, n)), [0, 1, 1, 2, 3]);
  });
  const tenTower = tower(1, 10);
  const singles = tenTower.groups.map((x, i) => q(`s${i + 1}`, [x]));
  const setUp = (questions, towers) => { const w = world(questions); return { w, book: new M.Towers(w.factsOf, (id) => towers.find((x) => x.id === id)?.groups) }; };
  const inRound = (book, w, round, x, a) => { round.answer(w.factsOf(a.question), a); const by = book.add(a); return { moment: by.wins, arena: book.arena(round, x, a.at) }; };
  check('arena over a long time: it counts how it was answered, although groups have sunk; 3 without, 2 with one correction', () => {
    for (const [mistakes, level] of [[0, 3], [1, 2], [2, 2]]) {
      const { w, book } = setUp(singles, [tenTower]);
      const round = new M.Round([tenTower], book.knowing, T0);
      let at = T0;
      for (let i = 1; i <= 10; i += 1) {
        at += 10 * MIN; /* the first ones stand below 100 long before the last */
        if (i <= mistakes) inRound(book, w, round, tenTower, ans(`s${i}`, at, 0));
        else inRound(book, w, round, tenTower, ans(`s${i}`, at));
      }
      if (mistakes === 2) assert.equal(book.level(t(1), at), 1); /* 8 of 10 */
      for (let i = 1; i <= mistakes; i += 1) inRound(book, w, round, tenTower, ans(`s${i}`, (at += MIN)));
      /* With two mistakes nine groups are right after the FIRST correction: that is level 2, and it stays. */
      assert.equal(book.level(t(1), at), level);
      if (mistakes === 2) assert.deepEqual(round.went(tenTower), { n: 10, right: 10, first: 8, corrections: 2 });
    }
  });
  check('a mistake that hits two groups is one correction; a group at 100 percent at the start counts as right until missed', () => {
    const { w, book } = setUp([...singles, q('two', [g(1, 1), g(1, 2)])], [tenTower]);
    for (let i = 3; i <= 10; i += 1) book.add(ans(`s${i}`, T0));
    const round = new M.Round([tenTower], book.knowing, T0);
    assert.deepEqual(round.went(tenTower), { n: 10, right: 8, first: 8, corrections: 0 });
    for (const a of [ans('two', T0 + 1, 0), ans('two', T0 + 2)]) round.answer(w.factsOf('two'), a);
    assert.deepEqual(round.went(tenTower), { n: 10, right: 10, first: 8, corrections: 1 });
    assert.equal(round.level(tenTower), 2);
    round.answer(w.factsOf('s5'), ans('s5', T0 + 3, 0));
    assert.equal(round.went(tenTower).right, 9);
  });
  check('a wrong answer on the own path wins nothing, also not by what was known before; nothing is won while all groups are gone', () => {
    const one = tower(1, 1);
    const path = { place: { way: 'path', at: t(1) } };
    const { book } = setUp([q('a', [g(1, 1)]), q('b', [g(1, 1)])], [one]);
    assert.equal(book.add(ans('a', T0)).wins.length, 1);
    assert.deepEqual([book.add(ans('a', T0 + MIN, 0, path)).wins, book.level(t(1), T0 + MIN)], [[], -1]);
    /* Right on the own path: still no win, but the next answer elsewhere counts again. */
    assert.deepEqual([book.add(ans('b', T0 + 2 * MIN, 1, path)).wins, book.add(ans('b', T0 + 3 * MIN)).wins.map((w) => w.level)], [[], [3]]);
  });
  check('an unknown mistake is never right for winning, however many groups share the loss; a known one counts as its table says', () => {
    const many = Array.from({ length: 20 }, (_, i) => tower(i + 1, 1)), direct = many.map((x) => x.groups[0]);
    const { w, book } = setUp([q('all', direct, [], [{ answer: 'x', loss: { [direct[0]]: 0.05, [direct[1]]: 1 } }])], many);
    const answerWith = (a) => { const round = new M.Round(many, book.knowing, a.at); round.answer(w.factsOf('all'), a); return [book.add(a).wins.length, many.filter((x) => round.level(x) > 0).length, M.isShown(book.knowing, direct[0], a.at), M.isShown(book.knowing, direct[1], a.at)]; };
    assert.deepEqual(answerWith(ans('all', T0, 0)), [0, 0, false, false]);
    assert.equal(book.knowing.value(direct[0], T0), 1); /* knowness itself stays as the order says */
    assert.deepEqual(answerWith(ans('all', T0 + MIN, 0.5)), [0, 0, false, false]);
    assert.deepEqual(answerWith(ans('all', T0 + 2 * MIN, 0, { key: 'x' })), [19, 19, true, false]);
  });
  check('the rules read slowly a second time say the same: covers, values, dates, falls, levels, rounds, influence', () => {
    const { compared, bad } = play(M, random(71), 60);
    assert.deepEqual(bad.slice(0, 5), []);
    return `${compared.value} values, ${compared.level} levels`;
  });
  check('one moment: levels 1, 2, 3 as groups reach 100 together; too slowly it is none; a tower never entered is won by covers', () => {
    const { book } = setUp(singles, [tenTower]);
    const got = [];
    for (let i = 1; i <= 10; i += 1) got.push(...book.add(ans(`s${i}`, T0 + i * 1000)).wins.map((x) => [i, x.level, x.by]));
    assert.deepEqual(got, [[7, 1, 'moment'], [9, 2, 'moment'], [10, 3, 'moment']]);
    const slow = setUp(singles, [tenTower]).book;
    for (let i = 1; i <= 10; i += 1) assert.equal(slow.add(ans(`s${i}`, T0 + i * 10 * MIN)).wins.length, 0);
    const above = [tower(1, 2), tower(2, 1, [1]), tower(3, 1, [1])];
    const covers = setUp([q('a', [g(2, 1)], [[g(1, 1), 0.6], [g(1, 2), 1]]), q('b', [g(3, 1)], [[g(1, 1), 0.4]])], above).book;
    /* A single connecting question makes nobody a specialist. */
    assert.deepEqual(covers.add(ans('a', T0)).wins.map((x) => x.tower), [t(2)]);
    assert.deepEqual(covers.add(ans('b', T0 + 1)).wins.map((x) => [x.tower, x.level]), [[t(3), 3], [t(1), 3]]);
  });
  check('answers on the own learning path do not win the tower, but another one', () => {
    const towers = [tower(1, 1), tower(2, 1)];
    const { book } = setUp([q('a', [g(1, 1)], [[g(2, 1), 1]])], towers);
    assert.deepEqual(book.add(ans('a', T0, 1, { place: { way: 'path', at: t(1) } })).wins.map((x) => x.tower), [t(2)]);
    assert.equal(book.knowing.value(g(1, 1), T0), 1);
    assert.deepEqual(book.add(ans('a', T0 + 1)).wins.map((x) => x.tower), [t(1)]);
  });
  check('dates of a tower; it rises only while it stands, falls when all are below 10 percent, and can be won again', () => {
    const two = tower(1, 2);
    const { w, book } = setUp([q('a', [two.groups[0]]), q('b', [two.groups[1]])], [two]);
    book.add(ans('a', T0)); book.add(ans('b', T0 + MIN));
    const s = book.state(t(1));
    assert.equal(s.level, 3);
    near(s.repeat, T0 + 15 * MIN, 1);
    near(s.warn, T0 + MIN + 15 * MIN * (10 / 0.09 - 1) / 9, 10);
    near(s.fall, T0 + MIN + 15 * MIN * 111, 10);
    /* A mistake does not lower the level; the other group still stands. */
    book.add(ans('b', T0 + 2 * MIN, 0));
    assert.equal(book.level(t(1), T0 + 2 * MIN), 3);
    const now = book.state(t(1));
    near(now.fall, T0 + 15 * MIN * 111, 10);
    assert.equal(M.levelNow(now, now.fall), 3);
    assert.equal(M.levelNow(now, now.fall + 1), -1);
    assert.equal(book.level(t(1), now.fall), 3);
    assert.equal(book.level(t(1), now.fall + 1), -1);
    /* Conquered again, on a lower level: one of two groups is not enough, both with a correction are level 2. */
    const later = now.fall + DAY;
    const round = new M.Round([two], book.knowing, later);
    inRound(book, w, round, two, ans('a', later, 0));
    assert.equal(book.level(t(1), later), -1);
    inRound(book, w, round, two, ans('a', later + 1));
    assert.equal(book.level(t(1), later + 1), -1);
    const last = inRound(book, w, round, two, ans('b', later + 30 * MIN));
    assert.deepEqual([last.moment.length, last.arena.level, last.arena.by], [0, 2, 'arena']);
    assert.equal(book.level(t(1), later + 30 * MIN), 2);
    /* Both wrong: fallen at once. */
    book.add(ans('a', later + DAY, 0)); book.add(ans('b', later + DAY, 0));
    assert.equal(book.level(t(1), later + DAY), -1);
  });
  check('a stored win survives another computation until the date it had, but not a wrong answer', () => {
    const one = tower(1, 1);
    const before = setUp([q('a', [g(2, 1)], [[g(1, 1), 1]])], [one]).book;
    const a = ans('a', T0);
    const [win] = before.add(a).wins;
    near(win.holds, T0 + 15 * MIN * 111, 10);
    /* The author takes the cover down to 5 percent. */
    const after = setUp([q('a', [g(2, 1)], [[g(1, 1), 0.05]]), q('b', [g(1, 1)])], [one]).book;
    after.load([a], [win]);
    assert.equal(after.state(t(1)).fall, win.holds);
    assert.equal(after.level(t(1), win.holds), 3);
    assert.equal(after.level(t(1), win.holds + 1), -1);
    after.add(ans('b', T0 + MIN, 0));
    assert.equal(after.level(t(1), T0 + MIN), -1);
  });
  /** Slow and plain: a new book for every answer, falls by date. */
  check('replay on a new device and merging two devices = living through it, on random histories', () => {
    let wins = 0;
    let falls = 0;
    for (let round = 0; round < 30; round += 1) {
      const questions = randomQuestions(10);
      const { factsOf } = world(questions);
      const groups = new Map();
      for (const x of allGroups(questions)) { const id = M.towerOf(x); groups.set(id, [...(groups.get(id) ?? []), x]); }
      const answers = story(questions, 150, 400);
      const live = new M.Towers(factsOf, (id) => groups.get(id));
      const stored = [];
      const level = new Map();
      for (const a of answers) {
        /* The date says before every answer what the replay finds out by looking. */
        for (const id of groups.keys()) assert.equal(M.levelNow(live.state(id), a.at), live.level(id, a.at));
        const out = live.add(a);
        stored.push(...out.wins);
        for (const id of groups.keys()) {
          const now = live.level(id, a.at);
          const old = level.get(id) ?? 0;
          assert.ok(now >= old || now === -1, 'a level sank without a fall');
          if (now === -1 && old >= 1) falls += 1;
          level.set(id, now);
        }
      }
      wins += stored.length;
      const end = answers[answers.length - 1].at;
      const fresh = new M.Towers(factsOf, (id) => groups.get(id));
      fresh.load(M.shuffled([...answers, ...answers.slice(0, 20)], RANDOM), M.shuffled([...stored, ...stored], RANDOM));
      const merged = new M.Towers(factsOf, (id) => groups.get(id));
      const late = answers.filter((_, i) => i % 5 === 2);
      merged.load(answers.filter((_, i) => i % 5 !== 2), stored.filter((_, i) => i % 3 !== 0));
      for (const x of stored.filter((_, i) => i % 3 === 0)) merged.win(x);
      for (const a of M.shuffled(late, RANDOM)) merged.add(a);
      for (const id of groups.keys()) {
        assert.deepEqual(fresh.state(id), live.state(id));
        /* On the way two halves may have shown a moment of their own; never less than what was lived. */
        assert.ok(merged.level(id, end) >= live.level(id, end));
      }
      same(merged.knowing, live.knowing, allGroups(questions), end);
    }
    assert.ok(wins > 100 && falls > 20);
    return `${wins} wins, ${falls} falls`;
  });

  /* -- 4.5 ------------------------------------------------------------------------------------------------ */
  check('who may be asked: every direct tower chosen or won; covers never lock', () => {
    const ask = { direct: [g(1, 1), g(2, 1)], reach: [{ group: g(9, 1), share: 1 }] };
    const inside = (x) => x === t(1);
    assert.deepEqual([-1, 0, 1, 3].map((l) => M.mayAsk(ask, inside, (x) => (x === t(2) ? l : 0))), [false, false, true, true]);
  });
  check('influence: up to 100 percent per group, less after every answer', () => {
    const w = world([q('a', [g(2, 1)], [[g(1, 1), 0.6]]), q('b', [g(3, 1)], [[g(1, 1), 0.7]])]);
    const k = new M.Knowing(w.factsOf);
    const [a, b] = w.asks;
    near(new M.Outlook(k, T0).influence(a), 1.6);
    k.add(ans('b', T0));
    near(new M.Outlook(k, T0).influence(a), 1.3);
    near(new M.Outlook(k, T0).influence(b), 0);
    const view = new M.Outlook(k, T0);
    view.right(a);
    near(view.influence(a), 0);
  });
  check('tower: every group once, at random, one to one', () => {
    /* `both` tests two groups; group 2 has nothing else, so group 1 has to take `one`. */
    const w = world([q('both', [g(1, 1), g(1, 2)]), q('one', [g(1, 1)]), q('three', [g(1, 3)]), q('more', [g(1, 3), g(1, 1)])]);
    const orders = new Set();
    for (let i = 0; i < 60; i += 1) {
      const order = M.towerOrder(tower(1, 3).groups, w.asks, RANDOM);
      assert.deepEqual(order.flatMap((x) => x.groups).sort(), tower(1, 3).groups);
      assert.equal(new Set(order.map((x) => x.ask.id)).size, 3);
      orders.add(order.map((x) => x.groups[0]).join());
    }
    assert.equal(orders.size, 6);
    const shared = M.towerOrder(tower(1, 2).groups, w.asks.slice(0, 1), RANDOM);
    assert.deepEqual([shared.length, shared[0].groups.length], [1, 2]);
    assert.equal(M.another(g(1, 1), w.asks, new Map([['both', 1], ['one', 2]]), RANDOM).id, 'more');
  });
  /** A region: towers in storeys, every question covers what lies beneath. */
  const region = (n) => {
    const towers = Array.from({ length: n }, (_, i) => tower(i, 2, ...(i < 4 ? [[]] : [[i - 4, i - 3]])));
    const questions = towers.flatMap((x, i) => x.groups.map((d, j) => q(`r${i}-${j}`, [d], i < 4 ? [] : [[g(i - 4, 1 + j), 0.7], [g(i - 3, 1 + j), 0.7]])));
    const w = world(questions);
    const { of } = M.heights(towers);
    return { towers, w, height: (id) => of.get(id).height };
  };
  const playArena = (r, rightly) => {
    const book = new M.Towers(r.w.factsOf, (id) => r.towers.find((x) => x.id === id)?.groups);
    const round = new M.Round(r.towers, book.knowing, T0);
    const arena = new M.Arena(round, r.w.asks, r.height, () => true, (id) => book.level(id, T0));
    const picks = [];
    for (let i = 0; i < 5000; i += 1) {
      const at = T0 + i * 30_000;
      const pick = arena.next(book.knowing, at);
      if (pick === null) return { picks, round, book, at };
      const right = rightly(pick);
      const a = ans(pick.ask.id, at, right ? 1 : 0);
      inRound(book, r.w, round, r.towers.find((x) => x.id === M.towerOf(pick.ask.direct[0])), a);
      arena.went(right);
      picks.push({ ...pick, height: r.height(M.towerOf(pick.ask.direct[0])), right });
    }
    throw new Error('the arena does not end');
  };
  check('arena: from the bottom quickly upwards with growing influence, everything shown in the end with fewer questions', () => {
    const r = region(80);
    const { picks, round, book, at } = playArena(r, () => true);
    assert.equal(picks[0].height, 0);
    let climbs = 1;
    for (let i = 1; i < picks.length; i += 1) {
      if (picks[i].height > picks[i - 1].height) assert.ok(picks[i].influence > picks[i - 1].influence);
      else climbs += 1;
    }
    for (const x of r.towers) for (const d of x.groups) assert.ok(round.right(d) || book.knowing.secure(d, at) || book.level(x.id, at) >= 1);
    assert.ok(picks.length < 160 * 0.8, `${picks.length} questions`);
    /* Seven questions up to a height of 70. */
    assert.ok(picks.findIndex((p) => p.height >= 0.9 * Math.max(...r.towers.map((x) => r.height(x.id)))) < 8, `too slow: ${picks.slice(0, 8).map((p) => p.height)}`);
    /* With mistakes: a missed group waits until none with fewer mistakes is left. */
    const luck = random(5);
    const hard = playArena(r, () => luck() < 0.6);
    for (const x of r.towers) for (const d of x.groups) assert.ok(hard.round.right(d) || hard.book.knowing.secure(d, hard.at) || hard.book.level(x.id, hard.at) >= 1);
    return `${picks.length} questions for 160 groups in ${climbs} climbs; ${hard.picks.length} with 40 % mistakes`;
  });
  check('repetition: only groups asked before, largest effect first, the higher one if equal, back at 100 at the end', () => {
    const r = region(40);
    const k = new M.Knowing(r.w.factsOf);
    const first = r.w.asks.slice(0, 50);
    for (const x of first) k.add(ans(x.id, T0));
    const now = T0 + 20 * DAY;
    const groups = M.groupsOf(r.towers);
    const make = () => M.repetition(groups, r.w.asks, r.height, k, now);
    const picks = make().through();
    assert.equal(M.lengthOf(make()), picks.length);
    const known = new Set(first.map((x) => x.id));
    for (const p of picks) assert.ok(known.has(p.ask.id));
    assert.ok(picks.length < 50 && r.height(M.towerOf(picks[0].ask.direct[0])) > 5);
    const real = new M.Knowing(r.w.factsOf);
    for (const x of first) real.add(ans(x.id, T0));
    /* The one who really answers gets the same questions, computed anew after every answer. */
    for (const p of picks) {
      assert.equal(M.repetition(groups, r.w.asks, r.height, real, now).next().ask.id, p.ask.id);
      real.add(ans(p.ask.id, now));
    }
    assert.equal(M.repetition(groups, r.w.asks, r.height, real, now).next(), null);
    for (const x of first) assert.ok(real.secure(x.direct[0], now));
    /* Answered wrong: not the same one again at once. */
    const wrong = picks[0].ask.id;
    k.add(ans(wrong, now, 0));
    assert.notEqual(M.repetition(groups, r.w.asks, r.height, k, now, { times: new Map([[wrong, 1]]), last: wrong }).next().ask.id, wrong);
    return `${picks.length} questions for 50 groups`;
  });

  /* -- 4.6 ------------------------------------------------------------------------------------------------ */
  const forest = (towers, regions = {}) => ({ tower: (id) => towers.find((x) => x.id === id), towersIn: (id) => regions[id] ?? [] });
  const NONE = { done: false, shown: 0, asked: false };
  check('tree: several goals, every tower once, the entrance with the least missing, states, what is missing', () => {
    /* 1 ← 2 ← 4, 1 ← 3 ← 5; 6 over {4,5} or over {7}; 7 over 1; 8 beneath 3 is not won, but 3 is. */
    const towers = [tower(1, 1), tower(2, 1, [1]), tower(8, 1), tower(3, 1, [1, 8]), tower(4, 1, [2]), tower(5, 1, [3]), tower(6, 1, [4, 5], [7]), tower(7, 1, [1])];
    const f = forest(towers, { R: [t(4), t(5), t(3)] });
    const done = new Set([t(1), t(3)]);
    const progress = (x) => (done.has(x.id) ? { done: true, shown: 1, asked: true } : { ...NONE, asked: x.id === t(4) });
    const tree = M.buildTree(f, [{ kind: 'tower', id: t(6) }, { kind: 'region', id: 'R' }], progress);
    const node = (n) => tree.nodes.get(t(n));
    assert.deepEqual([...tree.nodes.keys()].sort(), [1, 2, 3, 4, 5, 6, 7].map(t));
    assert.deepEqual([node(6).entrance, node(6).missing, node(6).state], ['2', 1, 'unchecked']);
    assert.deepEqual([1, 2, 3, 4, 5, 7].map((n) => node(n).state), ['done', 'now', 'done', 'later', 'now', 'now']);
    assert.deepEqual([...node(1).above].sort(), [t(2), t(3), t(7)]);
    assert.deepEqual(tree.goals.map((x) => [x.done, x.towers, x.missing]), [[0, 1, 2], [1, 3, 3]]);
    assert.deepEqual(tree.order, [t(7), t(6), t(2), t(4), t(5)]);
    /* One branch: after 2 comes 4, not 7. */
    assert.equal(M.suggest(tree), t(7));
    done.add(t(2));
    const next = M.buildTree(f, [{ kind: 'tower', id: t(6) }, { kind: 'region', id: 'R' }], progress);
    assert.equal(M.suggest(next, t(2)), t(4));
    for (const x of towers) done.add(x.id);
    assert.equal(M.suggest(M.buildTree(f, [{ kind: 'tower', id: t(6) }], progress), t(6)), null);
  });
  check('one tower: with six groups after two mistakes the explanation, then only what is missing, with other questions', () => {
    const six = tower(1, 6);
    const w = world(six.groups.flatMap((x, i) => [q(`x${i}`, [x]), q(`y${i}`, [x])]));
    const k = new M.Knowing(w.factsOf);
    const visit = new M.Visit(six, w.asks, (x) => x === t(1), () => 0, RANDOM);
    let at = T0;
    const answer = (right) => {
      const s = visit.step(k, (at += 1000));
      assert.equal(s.do, 'ask');
      k.add(ans(s.ask.id, at, right ? 1 : 0, { place: { way: 'tree', at: t(1) } }));
      visit.went(s.ask, () => right);
      return s;
    };
    const wrong = [answer(false)];
    answer(true); answer(true);
    wrong.push(answer(false));
    assert.equal(visit.step(k, at).do, 'explain');
    /* The learning path shows nothing by itself. */
    k.add(ans(wrong[0].ask.id, (at += 1000), 1, { place: { way: 'path', at: t(1) } }));
    assert.equal(M.isShown(k, wrong[0].group, at), false);
    visit.explained();
    const again = [answer(true), answer(true), answer(true)];
    assert.equal(visit.step(k, at).do, 'on');
    for (const s of again) assert.ok(!wrong.some((x) => x.ask.id === s.ask.id));
    assert.equal(M.progressOf(six, 0, k, at).done, true);
    assert.equal(M.progressOf(six, 0, k, at + 60 * DAY).done, false);
    const other = new M.Visit(six, w.asks, () => true, () => 0, RANDOM);
    other.unknown();
    assert.equal(other.step(new M.Knowing(w.factsOf), T0).do, 'explain');
    assert.equal(new M.Visit(six, w.asks, () => true, () => 1, RANDOM).step(new M.Knowing(w.factsOf), T0).do, 'on');
  });
  check('a tower that has nothing left to ask neither falls nor is due, whatever was lost before', () => {
    const w = world([q('a', [g(1, 1)])]);
    let groups = [g(1, 1)];
    const book = new M.Towers(w.factsOf, () => groups);
    const [win] = book.add(ans('a', T0)).wins;
    assert.equal(book.level(t(1), T0 + 4000 * DAY), -1);
    groups = [];
    const quiet = new M.Towers(w.factsOf, () => groups);
    quiet.load([ans('a', T0), ans('a', T0 + 3000 * DAY, 0)], [win]);
    assert.deepEqual([quiet.level(t(1), T0 + 4000 * DAY), quiet.state(t(1))], [3, { level: 3, repeat: null, warn: null, fall: null }]);
  });
  check('repetition in the tree: only done towers under 70 percent, back to 70 and no further, many at once first', () => {
    /* `wide` stands above and covers three groups of tower 1 and three of tower 2 completely. */
    const towers = [tower(1, 5), tower(2, 5), tower(3, 1, [1, 2]), tower(4, 3)];
    const own = towers.flatMap((x) => x.groups.map((d) => q(`o${d}`, [d])));
    const wide = q('wide', [g(3, 1)], [1, 2, 3].flatMap((n) => [[g(1, n), 1], [g(2, n), 1]]));
    const w = world([...own.filter((x) => x.direct[0] !== g(3, 1)), wide]);
    const f = forest(towers);
    const k = new M.Knowing(w.factsOf);
    for (const x of w.asks) k.add(ans(x.id, T0));
    const now = T0 + DAY;
    for (const n of [1, 2]) k.add(ans(`o${g(4, n)}`, now)); /* 2 of 3 are not 70 percent */
    k.add(ans(`o${g(4, 3)}`, now));
    const tree = M.buildTree(f, [{ kind: 'tower', id: t(3) }, { kind: 'tower', id: t(4) }], () => ({ done: true, shown: 1, asked: true }));
    const due = M.dueInTree(tree, f, k, now);
    assert.deepEqual([...due].sort(), [t(1), t(2), t(3)]);
    const { of } = M.heights(towers);
    const picks = M.treeRepetition(due, f, w.asks, (id) => of.get(id).height, k, now).through();
    /* 4 of 5 are needed: wide brings three each, then one single question for each of the two. */
    assert.equal(picks[0].ask.id, 'wide');
    assert.equal(picks.length, 3);
    for (const p of picks) k.add(ans(p.ask.id, now));
    assert.deepEqual(M.dueInTree(tree, f, k, now), []);
    assert.deepEqual([M.offersRepetition(T0, T0 + 29 * MIN, true, 3), M.offersRepetition(T0, T0 + 30 * MIN, false, 3), M.offersRepetition(T0, T0 + 30 * MIN, true, 0), M.offersRepetition(T0, T0 + 30 * MIN, true, 3)], [false, false, false, true]);
  });
} finally {
  await rm(workspace, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
