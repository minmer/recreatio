/**
 * 2026-12-29 — THE LEARNING SESSION OF ORBIS (`orbis/run/`, order sections 4.3 to 4.7) over the real store, the real import and a made-up
 * service (`orbis-session-kit.mjs`): a small world of two layers.
 *
 *   base    ground: a, b · high: c (from a or from b; a bridge to b), d on c · far: f, g · side: e
 *           c covers a, d covers c: two levels · e covers all of f · a connecting question asks c and d
 *   upper   u on d (in the region high) · a further group and a further way in for c
 *
 *   1  opening: the first picture, nothing computed before it          5  the tree: 70 percent, explanation, second try, "I don't know"
 *   2  the four ways from the first question to the end               6  devices, no account, no network
 *   3  covers over two levels, a region never loaded, levels           7  the world changes
 *   4  time: warning, falling, repeating                               8  faults
 *
 *   node scripts/app-orbis-session-check.mjs
 */
import { check, DAY, disks, HOME, imports, listening, pause, PUBLIC, score, seeded, service, signedIn, tidy, visiting } from './orbis-session-kit.mjs';

const HEAD = (kind, collection) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection });
const ask = (prompt, answer = '5') => ({ form: 'number', prompt, answers: [answer] });
/** `q`: name → groups, covers. */
const questions = (list) => list.map(([name, groups, covers, mistakes]) => ({
  name, groups, ...(covers === undefined ? {} : { covers }), ask: ask(`What is ${name}?`), mistakes: mistakes ?? [{ answer: '7', loses: { [groups[0]]: 80 } }] }));
const way = (n) => n.join('-').replace(/:/g, '-') || 'start';
const tower = (name, needs, groups, list, more = {}) => ({
  name, title: name.toUpperCase(), minutes: 4, slides: [{ name: 's', text: `About ${name}.` }],
  entrances: needs.map((n) => ({ name: `by-${way(n)}`, needs: n, slides: [{ name: `i-${way(n)}`, text: `Into ${name}.` }] })),
  groups: groups.map((g) => ({ name: g, title: g })), questions: questions(list), ...more });

const BASE = [
  { ...HEAD('world', 'base'), world: { title: 'Base', language: 'en', audience: 'x', viewpoint: 'y' },
    regions: ['ground', 'high', 'far', 'side'].map((name) => ({ name, in: null, title: name, question: '?' })) },
  { ...HEAD('region', 'base'), region: { name: 'ground' }, towers: [
    tower('a', [[]], ['a1', 'a2'], [['qa1', ['a1']], ['qa1x', ['a1']], ['qa2', ['a2']]]),
    tower('b', [[]], ['b1', 'b2'], [['qb1', ['b1']], ['qb2', ['b2']]])] },
  { ...HEAD('region', 'base'), region: { name: 'high' }, towers: [
    tower('c', [['a'], ['b']], ['c1', 'c2'], [['qc1', ['c1'], { 'a/a1': 100 }], ['qc2', ['c2'], { 'a/a2': 100 }], ['qc2x', ['c2'], { 'a/a2': 100 }]],
      { bridges: [{ name: 'to-b', to: 'b', slides: [{ name: 'x', text: 'Beside.' }] }] }),
    tower('d', [['c']], ['d1', 'd2', 'd3'], [['qd1', ['d1'], { 'c/c1': 100 }], ['qd2', ['d2'], { 'c/c2': 100 }], ['qd3', ['d3']], ['qboth', ['d1', 'c/c1']]])] },
  { ...HEAD('region', 'base'), region: { name: 'far' }, towers: [
    tower('f', [[]], ['f1', 'f2'], [['qf1', ['f1']], ['qf2', ['f2']]]), tower('g', [['f']], ['g1'], [['qg1', ['g1']]])] },
  { ...HEAD('region', 'base'), region: { name: 'side' }, towers: [
    tower('e', [[]], ['e1', 'e2'], [['qe1', ['e1'], { 'far/f1': 100 }], ['qe2', ['e2'], { 'far/f2': 100 }]].map(([n, g, c]) => [n, g, Object.fromEntries(Object.entries(c).map(([k, v]) => [k.replace('far/', 'f/'), v]))]))] }
];
const UPPER = [
  { ...HEAD('world', 'upper'), world: { title: 'Upper', language: 'en', audience: 'x', viewpoint: 'y' } },
  { ...HEAD('region', 'upper'), region: { name: 'base:high' }, towers: [
    tower('u', [['base:d']], ['u1'], [['qu1', ['u1'], { 'base:d/d3': 100 }]]),
    { name: 'base:c', entrances: [{ name: 'free', needs: [], slides: [{ name: 'z', text: 'Straight in.' }] }], groups: [{ name: 'c3', title: 'c3' }], questions: questions([['qc3', ['c3']]]) }] }
];

const names = new Map();
let clock = Date.now() - 100 * DAY;
const now = () => clock;
const later = (ms) => { clock += ms; };
const closing = [];
const open = async (who, library, over = {}) => {
  service.as = who.ring === null ? null : 'anna';
  const got = await who.M.session.openSession(who.ring, library, { holder: who.holder, now, random: seeded(7), ...over });
  if ('trouble' in got) return { no: got.trouble };
  closing.push(got.session);
  return got.session;
};
const RIGHT = { right: 1 }, WRONG = { right: 0, key: '9' };
/** Answers until the end; `right(turn, n)`. */
const playing = async (run, right = () => true, most = 60) => {
  const asked = [], won = [];
  for (let n = 0; n < most; n += 1) {
    const turn = await run.next();
    if (turn === null) return { asked, won, over: true };
    asked.push(turn.content.name);
    const out = await run.answer(turn, right(turn, n) ? RIGHT : WRONG);
    won.push(...out.won.map((w) => `${names.get(w.tower)}${w.level}${w.by[0]}`));
    later(20_000);
  }
  return { asked, won, over: false };
};
const levels = (s) => Object.fromEntries([...s.world.towers.keys()].map((id) => [names.get(id), s.look(id).level]).filter(([, l]) => l !== 0).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
const must = (r) => { if (r.layer === undefined) throw new Error(JSON.stringify(r)); return r.layer; };
const sorted = (list) => [...list].sort();
/** Runs `asks` right, in a tower. */
const win = async (s, id) => playing(await s.startTower(id));

try {
  const A = await signedIn('pc');
  const base = await A.M.layer.createLayer(A.ring, PUBLIC, { handle: 'base', title: 'Base', language: 'en', audience: '', viewpoint: '' });
  const baseLayer = await imports(A, base, BASE);
  const upper = await A.M.layer.createLayer(A.ring, HOME, { handle: 'upper', title: 'Upper', language: 'en', audience: '', viewpoint: '', base: { library: base, state: baseLayer.world.data.state } });
  await imports(A, upper, UPPER);
  const id = {}, reg = {};
  {
    const s = await open(A, upper);
    for (const [k, t] of s.world.towers) { names.set(k, t.name); id[t.name] = k; }
    for (const [k, r] of s.world.regions) reg[r.name] = k;
    s.close();
  }

  /* ══ 1. Opening ═══════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const V = await visiting('empty');
    const hung = listening.count;
    const s = await open(V, base);
    check('1 a new learner: the whole world, nothing won, nothing due, nobody writes', [s.world.towers.size, s.region(null), s.look(id.a), s.writes, s.trouble, s.waiting], [7, { towers: 7, won: 0, due: 0, warn: 0, fallen: 0 }, { level: 0, care: 0 }, false, null, 0]);
    await s.quiet();
    check('1 … known: nothing is known', [s.group(`${id.a}#1`) !== undefined, await s.countRepeat(null), s.place(), s.goals], [true, 0, null, []]);
    await s.end();
    check('1 closed: nothing of it hangs on the page', listening.count, hung);
  }

  /* ══ 2. The four ways ═════════════════════════════════════════════════════════════════════════════════════════════════ */
  const s = await open(A, upper);
  await s.quiet();
  {
    const run = await s.startTower(id.a);
    check('2 tower: one question per group, all groups', [run.kind, run.left, run.standing()], ['tower', 2, [{ tower: id.a, right: 0, of: 2, level: 0 }]]);
    const turn = await run.next();
    check('2 … the same turn until it is answered', [(await run.next()) === turn, turn.place, turn.groups.length, turn.influence > 0.5], [true, { way: 'tower', at: id.a }, 1, true]);
    const twice = [run.answer(turn, RIGHT), run.answer(turn, RIGHT)];
    const [first, again] = await Promise.all(twice);
    check('2 … a double click counts once', [first === again, run.asked, run.left, first.groups.map((g) => [g.before, Math.round(g.after * 100)]), first.won], [true, 1, 1, [[0, 100]], []]);
    later(9000);
    const rest = await playing(run);
    check('2 … all right: won, level 3', [rest.asked.length, rest.won, rest.over, run.left, s.look(id.a), run.standing()[0].right], [1, ['a3m'], true, 0, { level: 3, care: 0 }, 2]);
    later(1000);
    const wrong = await playing(await s.startTower(id.b), (turn, n) => n !== 0);
    check('2 … a mistake is asked once more, then it is won', [wrong.asked.length, wrong.asked[2] === wrong.asked[0], wrong.over, s.look(id.b).level], [3, true, true, 3]);
  }
  {
    check('2 repetition: nothing is due yet', [await s.countRepeat(null), (await (await s.startRepeat(null)).next())], [0, null]);
    const page = await s.page(id.c);
    check('2 the page of a tower: the way in with nothing missing, the author’s first', [page.entrance.name, page.missing, page.slides.map((x) => x.name), page.groups.map((g) => g.name), page.bridges.map((b) => [b.name, b.seen]), page.practice.length], ['by-a', [], ['i-a', 's'], ['c1', 'c2', 'c3'], [['to-b', false]], 1]);
    check('2 … every slide says which layer it is of: its shelves are looked up there', [page.slides, page.bridges[0].slides].map((list) => list.every((x) => x.layer === id.c.split(':')[0])), [true, true]);
    s.seenBridge(page.bridges[0].id);
    check('2 … a bridge is seen once', (await s.page(id.c)).bridges.map((b) => b.seen), [true]);
    const turn = await s.practiceTurn(id.c, page.practice[0]);
    const out = await s.practise(id.c, turn, RIGHT);
    check('2 … a practice question counts for the values, never for winning', [turn.place, out.won, out.answer.place, s.group(out.groups[0].id) > 0.9], [{ way: 'path', at: id.c }, [], { way: 'path', at: id.c }, true]);
    /* As the screens do it: a turn of their own. */
    const plain = await s.practise(id.c, { question: page.practice[0], content: await s.question(page.practice[0]), seed: 'x', place: turn.place, influence: 0, groups: [] }, WRONG);
    check('2 … also with a turn the screen made itself', [plain.answer.right, plain.answer.key], [0, '9']);
    later(DAY);
  }
  {
    const run = await s.startArena(reg.high);
    const left = run.left;
    const first = await run.next();
    check('2 arena: the deepest first, although nothing beneath is won', [left > 0, first.place, ['qc1', 'qc2', 'qc2x', 'qd1', 'qd2', 'qd3', 'qboth', 'qu1', 'qc3'].includes(first.content.name), run.standing().length], [true, { way: 'arena', at: reg.high }, true, 3]);
    let falls = true, before = run.left;
    const got = await playing(run, () => { falls &&= run.left <= before; before = run.left; return true; });
    check('2 … to the end: every tower of the region won', [got.over, falls, run.left, levels(s).c, levels(s).d, levels(s).u, run.standing().every((t) => t.level > 0)], [true, true, 0, 3, 3, 3, true]);
  }
  {
    later(60 * DAY);
    const n = await s.countRepeat(null);
    const run = await s.startRepeat(null);
    const got = await playing(run);
    check('2 … when it is due: as many questions as it says, only what was asked before', [n > 0, run.kind, got.asked.length === n, got.over, got.asked.some((q) => q.startsWith('qf') || q.startsWith('qe')), await s.countRepeat(null)], [true, 'repeat', true, true, false, 0]);
    /* The values are computed beside the answers. */
    await s.quiet();
    check('2 … nothing is due any more', [s.region(null).due, s.region(null).warn, s.region(null).fallen], [0, 0, 0]);
  }

  /* ══ 3. Covers ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const V = await visiting('covers');
    const v = await open(V, base);
    v.sight([...v.world.towers.keys()]);
    const reads = () => [...disks.get('covers').keys()].filter((k) => k.startsWith('files|')).length;
    const run = await v.startTower(id.e);
    const loaded = service.log.filter((l) => l.startsWith(`GET /library/${base}/file/`)).length;
    const got = await playing(run);
    check('3 a tower won through covers, its region never loaded', [got.won.filter((w) => w.startsWith('f')), v.look(id.f).level, service.log.filter((l) => l.startsWith(`GET /library/${base}/file/`)).length === loaded, reads() >= 0], [['f3m'], 3, true, true]);
    check('3 … its region counts it', [v.region(reg.far), v.region(reg.side).won, v.region(null).won], [{ towers: 2, won: 1, due: 0, warn: 0, fallen: 0 }, 1, 2]);
    /* c is locked for a tower run of d? No: covers never lock. */
    const d = await v.startTower(id.d);
    const dGot = await playing(d);
    check('3 a tower without its prerequisites: covers never lock, the connecting question waits', [dGot.asked.includes('qboth'), dGot.over, v.look(id.d).level], [false, true, 3]);
    check('3 … over two levels: c, and a beneath it', [v.look(id.c).level, v.look(id.a).level], [3, 3]);
    await v.end();
  }

  /* ══ 4. Time ══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const V = await visiting('time');
    const v = await open(V, base);
    await win(v, id.b);
    const state = v.tower(id.b);
    check('4 the dates of a won tower come one after the other', [state.repeat < state.warn, state.warn < state.fall], [true, true]);
    clock = state.repeat + 1000;
    check('4 due for repetition', [v.look(id.b), v.region(reg.ground)], [{ level: 3, care: 1 }, { towers: 2, won: 1, due: 1, warn: 0, fallen: 0 }]);
    clock = state.warn + 6000;
    check('4 warning', [v.look(id.b), v.region(reg.ground)], [{ level: 3, care: 2 }, { towers: 2, won: 1, due: 0, warn: 1, fallen: 0 }]);
    clock = state.fall + 12_000;
    check('4 fallen', [v.look(id.b), v.region(reg.ground)], [{ level: -1, care: 1 }, { towers: 2, won: 0, due: 0, warn: 0, fallen: 1 }]);
    const got = await playing(await v.startRepeat(reg.ground, 'region'));
    check('4 a repetition wins it back', [got.over, v.look(id.b).level > 0, v.region(null).fallen], [true, true, 0]);
    await v.end();
    /* Opened again: the same without computing. */
    const again = await open(await visiting('time'), base);
    check('4 opened again: there at once', [again.look(id.b), again.region(null).won], [{ level: 3, care: 0 }, 1]);
    await again.end();
  }

  /* ══ 5. The tree ══════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const V = await visiting('tree');
    let v = await open(V, base);
    v.setGoals([{ kind: 'tower', id: id.d }, { kind: 'region', id: reg.far }]);
    let tree = await v.tree();
    check('5 two goals: what is missing, needs first', [tree.order.map((t) => names.get(t)), tree.goals.map((g) => g.missing)], [['a', 'c', 'd', 'f', 'g'], [3, 2]]);
    const visit = await v.visit(id.a);
    let step = await visit.step();
    check('5 a tower begins with a question', [step.do, step.turn.place, (await visit.step()) === step], ['ask', { way: 'tree', at: id.a }, true]);
    await visit.answer(step.turn, WRONG);
    step = await visit.step();
    check('5 … 70 percent out of reach: the explanation', [step.do, step.page.tower === id.a], ['explain', true]);
    visit.explained();
    const seen = [];
    for (step = await visit.step(); step.do === 'ask'; step = await visit.step()) { seen.push(step.turn.content.name); await visit.answer(step.turn, RIGHT); later(5000); }
    check('5 … once more, then on', [seen.length > 0, step], [true, { do: 'on', tower: id.a }]);
    const c = await v.visit(id.c);
    step = await c.step();
    c.unknown();
    check('5 "I don’t know this yet": straight to the explanation', (await c.step()).do, 'explain');
    c.explained();
    for (step = await c.step(); step.do === 'ask'; step = await c.step()) { await c.answer(step.turn, RIGHT); later(5000); }
    const d = await v.visit(id.d);
    let n = 0;
    for (step = await d.step(); step.do === 'ask'; step = await d.step()) { n += 1; await d.answer(step.turn, RIGHT); later(5000); }
    check('5 a tower of three groups: 70 percent are all three', [n <= 3, step.do, v.look(id.d).level], [true, 'on', 3]);
    tree = await v.tree();
    check('5 … the first goal is reached', [tree.goals[0].missing, tree.order.map((t) => names.get(t))], [0, ['f', 'g']]);
    check('5 nothing to repeat in the tree yet', [await v.treeRepeat(), v.timeForTreeRepeat], [null, false]);
    later(31 * 60_000);
    check('5 half an hour later it may ask again', v.timeForTreeRepeat, true);
    clock = v.tower(id.d).warn;
    const run = await v.treeRepeat();
    const left = run.left;
    const got = await playing(run);
    check('5 the repetition of the tree', [run.kind, left > 0, got.asked.length === left, got.over, await v.treeRepeat()], ['tree-repeat', true, true, true, null]);
    v.keepPlace('map:3');
    await v.end();
    v = await open(await visiting('tree'), base);
    check('5 goals and place are kept', [v.goals.map((g) => g.kind), v.place()], [['tower', 'region'], 'map:3']);
    await v.end();
  }

  /* ══ 6. Devices ═══════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    service.as = 'anna';
    s.setGoals([{ kind: 'tower', id: id.g }]);
    const was = levels(s);
    await s.end();
    {
      /* The service does not answer about answers: the first picture does not wait, and nothing is computed for it. */
      const F = await signedIn('pc');
      let let_go; const held = new Promise((r) => { let_go = r; });
      service.slow = (m, path) => (path === '/workspace/learn/batches' && m === 'GET' ? held : undefined);
      const f = await open(F, upper);
      const at = [levels(f), f.region(null).won, f.place()];
      service.slow = null;
      let_go();
      await f.quiet();
      check('6 the first picture stands before the service has said anything about answers', [at, levels(f)], [[was, Object.keys(was).length, null], was]);
      await f.end();
    }
    const B = await signedIn('phone');
    const p = await open(B, upper);
    await p.quiet();
    check('6 another device knows the same, from the answers alone', [levels(p), p.goals.map((g) => names.get(g.id)), p.waiting], [was, ['g'], 0]);
    await win(p, id.f);
    await p.end();
    const C = await signedIn('pc');
    const c = await open(C, upper);
    check('6 the first device: its kept values at once', levels(c), was);
    await c.quiet();
    check('6 … and then what the other one answered', levels(c), { a: 3, b: 3, c: 3, d: 3, f: 3, u: 3 });
    check('6 answers lie under the layer of their question, wins under the opened world', [new Set(service.batches.filter((b) => b.kind === 'answers').map((b) => b.libraryId)).size, service.batches.every((b) => b.areaId === HOME)], [2, true]);

    /* The base alone, by the same person: the answers count there too. */
    const alone = await open(C, base);
    await alone.quiet();
    check('6 the base alone: the same answers', [alone.look(id.f).level, alone.look(id.a).level, alone.world.towers.size], [3, 3, 7]);
    await alone.end();

    const e = await c.startTower(id.e);
    const turn = await e.next();
    service.off = true;
    const out = await e.answer(turn, RIGHT);
    await pause();
    check('6 the network goes: the run goes on', [out.groups.length > 0, c.waiting, (await e.next()) !== null], [true, 1, true]);
    await playing(e);
    check('6 … to its end, and it is won', [c.look(id.e).level, c.waiting], [3, 2]);
    await c.end();
    const off = await open(await signedIn('pc').catch(() => C), upper);
    check('6 opened again without a network', 'no' in off ? off.no : [off.look(id.e).level, off.trouble?.again ?? null], [3, null]);
    if (!('no' in off)) {
      service.off = false;
      await off.retry();
      check('6 the network is back: everything has gone out', off.waiting, 0);
      await off.end();
    }
    service.off = false;
    const D = await open(await signedIn('tablet'), upper);
    await D.quiet();
    check('6 … a third device sees it', D.look(id.e).level, 3);
    await D.end();
  }
  {
    /* Without an account, then with one. */
    const V = await visiting('shared');
    const v = await open(V, base);
    v.setGoals([{ kind: 'tower', id: id.b }]);
    await win(v, id.g);
    await v.end();
    const before = service.batches.length;
    const S = await signedIn('shared');
    const x = await open(S, base);
    await x.quiet();
    check('6 signing in on this device: what was learned here is offered', [x.here, x.look(id.g).level, service.batches.length === before], [1, 0, true]);
    await x.takeAlong();
    await x.quiet();
    check('6 … and taken along', [x.here, x.look(id.g).level > 0, x.goals.map((g) => names.get(g.id)), service.batches.length > before], [0, true, ['b'], true]);
    await x.end();
  }

  /* ══ 7. The world changes ═════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const U = await signedIn('pc');
    const pre = await open(U, upper);
    await pre.quiet();
    const was = levels(pre);
    await pre.end();
    /* The base: a covers less, b loses a question with its group, a new tower. */
    await imports(U, base, [{ ...HEAD('region', 'base'), region: { name: 'side' }, towers: [
      { name: 'e', questions: questions([['qe1', ['e1'], { 'f/f1': 40 }]]) }, tower('n', [['e']], ['n1'], [['qn1', ['n1']]])] },
      { ...HEAD('region', 'base'), region: { name: 'ground' }, towers: [{ name: 'b', remove: { questions: ['qb2'], groups: ['b2'] } }] }]);
    const from = service.log.length;
    const after = await open(U, upper);
    for (const [k, t] of after.world.towers) names.set(k, t.name);
    check('7 the base has changed: at once everything as it was', levels(after), was);
    await after.quiet();
    const read = service.log.slice(from).filter((l) => l.startsWith('GET') && l.includes('/file/')).length;
    check('7 … nobody loses a tower, the group that is gone does not count', [levels(after), after.world.towers.get(id.b).groups.length, after.look(id.b).level], [was, 1, 3]);
    check('7 … only the regions that changed are read again', read <= 6, true);
    check('7 … a group that is gone is nowhere asked', (await playing(await after.startTower(id.b))).asked, ['qb1']);
    await after.end();
    const twice = await open(U, upper);
    const log = service.log.length;
    await twice.quiet();
    check('7 opened once more: nothing is read or computed again', [service.log.slice(log).filter((l) => l.includes('/file/')).length, levels(twice)], [0, was]);
    await twice.end();
  }

  {
    /* A question of the upper layer falls away with the group below that it also asks: its own group has no question any more. */
    const U = await signedIn('pc');
    await imports(U, upper, null);
    await imports(U, upper, [{ ...HEAD('region', 'upper'), region: { name: 'base:high' }, towers: [
      { name: 'base:c', groups: [{ name: 'c4', title: 'c4' }], questions: questions([['qc4', ['c4', 'base:c/c2']]]) }] }]);
    const nobody = { kind: 'local', id: 'nobody' };
    await imports(U, base, [{ ...HEAD('region', 'base'), region: { name: 'high' }, towers: [
      { name: 'd', questions: questions([['qd2', ['d2'], {}]]).map((q) => ({ ...q, covers: {} })) }, { name: 'c', remove: { questions: ['qc2', 'qc2x'], groups: ['c2'] } }] }]);
    const N = await signedIn('silent');
    const n = await open({ ...N, holder: nobody }, upper);
    await n.quiet();
    const groups = n.world.towers.get(id.c).groups.length;
    const page = await n.page(id.c);
    const got = await playing(await n.startTower(id.c));
    check('7 a group whose only question fell away does not count', [groups, page.groups.map((g) => g.name), sorted(got.asked), n.look(id.c).level], [3, ['c1', 'c3'], ['qc1', 'qc3'], 3]);
    await n.end();
    const again = await open({ ...await signedIn('silent'), holder: nobody }, upper);
    await again.quiet();
    check('7 … also when it is opened again', again.look(id.c).level, 3);
    await again.end();
  }

  /* ══ 8. Faults ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const U = await signedIn('faults');
    const f = await open(U, upper);
    await f.quiet();
    const said = async (work) => work().then(() => 'fine', (e) => [e.name, e.text.length > 10, e.again]);
    check('8 what is not there is said', [await said(() => f.page('x:9')), await said(() => f.startArena('x:9')), await said(() => f.question(`${id.a}?99`))], [['SessionTrouble', true, false], ['SessionTrouble', true, false], ['SessionTrouble', true, false]]);
    await f.end();
    const G = await signedIn('gone');
    const g = await open(G, upper);
    await g.quiet();
    service.off = true;
    /* Regions with answers have been read for their facts; `far` was too. A picture was not. */
    check('8 without a network a picture says so, and that it may pass', await said(() => g.picture('nothing', 'image/png')), ['SessionTrouble', true, true]);
    service.off = false;
    service.as = 'anna';
    {
      /* A form a newer app may know: that question is left out, its group is asked with the other one, or not at all. */
      const odd = await A.M.layer.createLayer(A.ring, PUBLIC, { handle: 'odd', title: 'Odd', language: 'en', audience: '', viewpoint: '' });
      const layer = await imports(A, odd, [{ ...HEAD('world', 'odd'), world: { title: 'Odd', language: 'en', audience: 'x', viewpoint: 'y' }, regions: [{ name: 'r', in: null, title: 'r', question: '?' }] },
        { ...HEAD('region', 'odd'), region: { name: 'r' }, towers: [tower('o', [[]], ['o1', 'o2', 'o3', 'o4'], [['qo1', ['o1']], ['qo1x', ['o1']], ['qo2', ['o2']], ['qo3', ['o3']], ['qo4', ['o4']]])] }]);
      const [rid, entry] = [...layer.regions][0];
      const pack = JSON.parse((await A.M.files.readFile(layer.access, entry.data.packs[0])).text);
      for (const q of pack.towers[0].questions) if (['qo1', 'qo4'].includes(q.name)) q.ask = { form: 'hologram', prompt: 'x' };
      const saved = await A.M.save.commit(layer, { what: 'x', files: new Map([['p', JSON.stringify(pack)]]), write: [{ kind: 'orbis-region', id: entry.id, data: { ...entry.data, packs: [{ ...entry.data.packs[0], ...A.M.save.newFile('p') }] } }] });
      const o = await open(await signedIn('odd'), odd);
      const [only] = [...o.world.towers.keys()];
      names.set(only, 'o');
      const ways = [];
      for (const run of [await o.startTower(only), await o.startArena(rid)]) { const got = await playing(run, () => false, 40); ways.push([got.over || got.asked.length === 40, got.asked.some((q) => ['qo1', 'qo4'].includes(q))]); }
      const got = await playing(await o.startTower(only));
      const visit = await o.visit(only);
      check('8 a question that cannot be shown is left out in every way, never a dead end', [saved.ok, ways, sorted(got.asked), got.over, (await visit.step()).do], [true, [[true, false], [true, false]], ['qo1x', 'qo2', 'qo3'], true, 'on']);
      check('8 everything was read: nothing is said about files', o.unread, null);
      await o.end();
      /* Its files are gone from the service: the world opens, has no towers, and says why. */
      const kept = service.libraries.get(odd).files;
      service.libraries.get(odd).files = new Map();
      const bare = await open(await signedIn('bare'), odd);
      check('8 the files of a world are gone: it could not be loaded, it is not an empty world', [bare.world.towers.size, bare.unread?.text.length > 5, bare.unread?.again, bare.trouble], [0, true, false, null]);
      await bare.end();
      service.libraries.get(odd).files = kept;
    }
    check('8 a world that cannot be read: a sentence', Object.keys(await open(await visiting('stranger'), upper)), ['no']);
    await g.end();
  }

  /* ══ 9. By chance: whatever happened on three devices in whatever order, everybody sees what the answers alone say ════════ */
  {
    const chance = seeded(99);
    const say = (x) => [...x.world.towers.keys()].map((t) => { const q = x.tower(t); return [names.get(t), q.level, ...[q.repeat, q.warn, q.fall].map((d) => (d === null ? null : Math.min(4294967294, Math.floor(d / 1000))))]; });
    const wrong = [];
    for (let round = 0; round < 8; round += 1) {
      const live = [];
      for (const device of ['r1', 'r2', 'r3']) live.push(await open(await signedIn(device), upper, { random: seeded(round * 10 + live.length) }));
      for (let k = 0; k < 14; k += 1) {
        const x = live[Math.floor(chance.next() * 3)];
        const towers = [...x.world.towers.keys()], t = towers[Math.floor(chance.next() * towers.length)];
        service.off = chance.next() < 0.2;
        const kind = chance.next();
        try {
          const run = kind < 0.4 ? await x.startTower(t) : kind < 0.7 ? await x.startArena(x.world.towers.get(t).region) : await x.startRepeat(null);
          await playing(run, () => chance.next() < 0.75, 1 + Math.floor(chance.next() * 6));
        } catch (e) { if (e.name !== 'SessionTrouble') throw e; }
        service.off = false;
        later(chance.next() * chance.next() * 12 * DAY);
        if (chance.next() < 0.3) await live[Math.floor(chance.next() * 3)].retry();
      }
      for (let k = 0; k < 2; k += 1) for (const x of live) { await x.retry(); await x.quiet(); }
      for (const x of live) { await x.retry(); await x.quiet(); }
      const all = live.map((x) => JSON.stringify(say(x)));
      for (const x of live) await x.end();
      const kept = await open(await signedIn('r1'), upper);
      const first = JSON.stringify(say(kept));
      await kept.quiet();
      const fresh = await open(await signedIn(`new${round}`), upper);
      await fresh.quiet();
      const truth = JSON.stringify(say(fresh));
      const names_ = ['r1', 'r2', 'r3', 'kept at once', 'kept'];
      [...all, first, JSON.stringify(say(kept))].forEach((one, i) => { if (one !== truth) wrong.push([round, names_[i], ...JSON.parse(one).filter((row, j) => JSON.stringify(row) !== JSON.stringify(JSON.parse(truth)[j])).slice(0, 2), 'fresh', JSON.parse(truth).filter((row, j) => JSON.stringify(row) !== JSON.stringify(JSON.parse(one)[j])).slice(0, 2)]); });
      await kept.end();
      await fresh.end();
    }
    check('9 three devices by chance, with and without a network: all the same', wrong, []);
  }

  /* ══ 10. What an independent review found (2026-12-29) ═════════════════════════════════════════════════════════════════ */
  {
    const W = await signedIn('writer');
    const make = async (handle, on) => W.M.layer.createLayer(W.ring, PUBLIC, { handle, title: handle, language: 'en', audience: '', viewpoint: '', ...(on === undefined ? {} : { base: { library: on, state: 0 } }) });
    const world = (handle, towers) => [{ ...HEAD('world', handle), world: { title: handle }, regions: [{ name: `r${handle}`, in: null, title: 'r' }] }, { ...HEAD('region', handle), region: { name: `r${handle}` }, towers }];
    const one = (name, needs, covers, more = 1) => tower(name, [needs], ['g'], Array.from({ length: more }, (_, k) => [`q${name}${k}`, ['g'], covers]));
    const low = await make('low');
    await imports(W, low, world('low', [one('l1', [], {}, 2), one('l2', ['l1'], { 'l1/g': 90 })]));
    const mid = await make('mid', low);
    await imports(W, mid, world('mid', [one('m1', ['low:l2'], { 'low:l2/g': 100 })]));
    const top = await make('top', mid);
    await imports(W, top, world('top', [one('t1', ['mid:m1'], { 'mid:m1/g': 100 })]));
    const named = (s) => Object.fromEntries([...s.world.towers.values()].map((t) => [t.name, t.id]));
    const said = async (device) => {
      const s = await open(await visiting(device), top);
      service.as = 'anna';
      await s.quiet();
      const ids = named(s), run = await s.startTower(ids.t1), turn = await run.next();
      const got = [turn.groups.map((g) => `${s.world.towers.get(g.tower).name} ${g.share}`), s.world.towers.get(ids.t1).height, s.world.problems.map((p) => p.code), s.computing];
      const out = await run.answer(turn, RIGHT);
      return [...got, out.won.map((w) => s.world.towers.get(w.tower).name).sort()];
    };
    const start = await said('w1');
    check('10 three layers: what the top question shows, through all', start, [['t1 1', 'l1 0.9', 'l2 1', 'm1 1'], 3, [], false, ['l2', 'm1', 't1']]);
    /* The base alone changes; neither layer above has looked at it. */
    await imports(W, low, [{ ...HEAD('tower', 'low'), tower: { name: 'l2', questions: [{ name: 'ql20', covers: {} }], entrances: [{ name: 'by-start', needs: [] }] } }]);
    check('10 the base has changed and nobody above has looked: the right lists and heights all the same', await said('w2'), [['t1 1', 'l2 1', 'm1 1'], 2, ['base-changed', 'base-changed'], false, ['l2', 'm1', 't1']]);
    await imports(W, top, null);
    check('10 only the top one has looked, the one in the middle not: right, and stored right', await said('w3'), [['t1 1', 'l2 1', 'm1 1'], 2, ['base-changed'], false, ['l2', 'm1', 't1']]);
    await imports(W, mid, null);
    await imports(W, top, null);
    check('10 all have looked', await said('w4'), [['t1 1', 'l2 1', 'm1 1'], 2, [], false, ['l2', 'm1', 't1']]);

    /* The path of the tower itself: never a win, whatever the answer. */
    const V = await visiting('practice'), s = await open(V, low), ids = named(s);
    await win(s, ids.l1);
    const had = s.look(ids.l1).level;
    later(400 * DAY);
    s.region(null);
    const turn = await s.practiceTurn(ids.l1, (await s.page(ids.l1)).practice[0]);
    const wrong = await s.practise(ids.l1, turn, WRONG);
    const right = await s.practise(ids.l1, await s.practiceTurn(ids.l1, turn.question), RIGHT);
    await s.quiet();
    check('10 a tower won, fallen, practised wrong and right on its own path: not won again', [had, wrong.won, right.won, s.look(ids.l1).level], [3, [], [], -1]);

    /* How far apart repetitions lie. */
    await win(s, ids.l1);
    const due = () => Math.round((s.tower(ids.l1).repeat - now()) / DAY * 1000) / 1000;
    const before = [s.spacing.from, due()];
    s.setSpacing({ first: 10 * DAY, growth: 5 });
    check('10 another spacing: computed anew in the background, and it says so', [before[0], before[1] < 1, s.computing, s.spacing.from], ['default', true, true, 'own']);
    await s.quiet();
    const lighter = due();
    check('10 … then the dates are the new ones', [s.computing, lighter > 100 * before[1]], [false, true]);
    await s.end();
    const again = await open(await visiting('practice'), low);
    const at = Math.round((again.tower(ids.l1).repeat - now()) / DAY * 1000) / 1000;
    check('10 … it is kept with the learner, and the kept values belong to it', [again.spacing.from, at === lighter, again.computing], ['own', true, false]);
    again.setSpacing(null);
    await again.quiet();
    check('10 … taken back: as the app has it', [again.spacing.from, Math.round((again.tower(ids.l1).repeat - now()) / DAY) < 1], ['default', true]);
    await again.end();
    service.as = 'anna';
    const L = must(await W.M.layer.openLayer(W.ring, low));
    await W.M.save.commit(L, { what: 'spacing', write: [{ kind: 'orbis-world', data: { ...L.world.data, spacing: { first: DAY, growth: 3, locked: true } } }] });
    service.as = 'anna';
    const locked = await open(await visiting('locked'), low);
    check('10 … the author’s, locked', [locked.spacing.spacing, locked.spacing.from, locked.spacing.changeable], [{ first: DAY, growth: 3 }, 'area', false]);
  }

  /* ══ 11. After a restored backup (D84), here of the base beneath the opened world ══════════════════════════════════════ */
  {
    const S = await signedIn('restored');
    const l = service.libraries.get(base), s = await open(S, upper);
    await s.quiet();
    const had = levels(s), before = new Map(l.entries);
    await s.end();
    await pause();
    const newer = await imports(S, base, [{ ...HEAD('region', 'base'), region: { name: 'side' }, towers: [tower('late', [[]], ['l1'], [['ql1', ['l1']]])] }]);
    const seen = await open(await signedIn('restored'), upper);
    const late = [...seen.world.towers.values()].find((t) => t.name === 'late').id;
    names.set(late, 'late');
    const sent = [...service.batches];
    await win(seen, late);
    await seen.end();
    await pause();
    /* The answers sent since then are gone at the service too. */
    const lostBatches = service.batches.length - sent.length;
    service.batches = [...sent];
    l.entries = before;
    const R = await signedIn('restored'), r = await open(R, upper);
    await r.quiet();
    check('11 a base with an older state: it says so for that layer, learning goes on with the newer copy', [r.older.layers.filter((x) => x.older).map((x) => x.library === base), r.trouble, levels(r)], [[true], null, Object.fromEntries(Object.entries({ ...had, late: 3 }).sort((a, b) => (a[0] < b[0] ? -1 : 1)))]);
    for (let i = 0; i < 50 && service.batches.length === sent.length; i += 1) await pause();
    check('11 … and what was answered since the backup goes to the service again', [lostBatches > 0, service.batches.length > sent.length], [true, true]);
    const batches = service.batches.length, old = r.older.layers.find((x) => x.older);
    await r.end();
    await R.M.older.takeService(old.access, old.behind);
    const G = await signedIn('restored'), g = await open(G, upper);
    await g.quiet();
    check('11 the state of the service taken: the answers stay, what is gone is gone', [g.older, levels(g), service.batches.length >= batches, g.world.towers.has(late)], [null, had, true, false]);
    await g.end();
    const next = await imports(G, base, [{ ...HEAD('region', 'base'), region: { name: 'side' }, towers: [tower('late', [[]], ['l1'], [['ql1', ['l1']]])] }]);
    const n = await open(await signedIn('restored'), upper);
    await n.quiet();
    const anew = [...n.world.towers.values()].find((t) => t.name === 'late').id;
    check('11 the same tower imported again has a number of its own: old answers do not hang on it', [next.world.data.state > newer.world.data.state, anew !== late, n.look(anew).level], [true, true, 0]);
    await n.end();
  }
} catch (e) { score.failed += 1; console.error(e); } finally {
  service.off = false;
  await Promise.all(closing.map((s) => s.end?.()));
  await tidy();
}
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
