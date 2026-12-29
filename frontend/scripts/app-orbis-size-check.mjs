/**
 * 2026-12-29 — ORBIS WITH 100,000 TOWERS (order section 10, point 5), over the real store and a made-up service in the memory: loading, the
 * map's data, one answer, the kept values, a repetition, the import of one region, and the memory. The times are printed; the limits are
 * wide, because this machine is not the one of the learner: they catch what grows with the size of the world.
 *
 *   node --expose-gc scripts/app-orbis-size-check.mjs        (without --expose-gc the memory figures are rough)
 */
import { anna, check, DAY, HOME, score, seeded, service, signedIn, tidy } from './orbis-session-kit.mjs';

const REGIONS = 4000, TOWERS = 25, GROUPS = 6;
const { next: rnd } = seeded(5);
const int = (n) => Math.floor(rnd() * n);
const ms = (from) => Math.round(performance.now() - from);
const heap = () => { globalThis.gc?.(); return Math.round(process.memoryUsage().heapUsed / 1e6); };
const say = (what, value) => console.log(`     ${what.padEnd(66)} ${value}`);

try {
  const A = await signedIn('big');
  const { M, ring } = A;
  /* ══ The world, written as an import writes it ════════════════════════════════════════════════════════════════════════ */
  let from = performance.now();
  const L = await M.layer.createLayer(ring, HOME, { handle: 'big', title: 'Big', language: 'en', audience: '', viewpoint: '' });
  const layer = (await M.layer.openLayer(ring, L)).layer;
  const files = new Map(), write = [];
  const region = (n, parent, extra) => ({ v: 1, own: { n, name: `r${n}`, parent, order: n, title: `Region ${n}`, question: `What about ${n}?`, land: [{ x: (n % 100) * 12, y: Math.floor(n / 100) * 12, r: 5 }], chunk: `chunk-${Math.floor(n / 200)}` }, towers: 0, packs: [], uses: [], ...extra });
  const chunks = new Map();
  const tops = 6, mids = 160;
  for (let n = 1; n <= tops + mids; n += 1) write.push({ kind: 'orbis-region', data: region(n, n <= tops ? null : `${L}:${1 + (n % tops)}`) });
  let t = 0, last = [], bytes = 0;
  const heights = new Map(), reachOf = new Map();
  for (let r = 0; r < REGIONS; r += 1) {
    const n = tops + mids + 1 + r, rid = `${L}:${n}`, rows = [], towers = [], reach = {}, common = {};
    const mine = [];
    for (let k = 0; k < TOWERS; k += 1) {
      const id = `${L}:${t += 1}`;
      const needs = [...new Set([...(mine.length ? [mine[int(mine.length)]] : []), ...(k === 0 && last.length && rnd() < 0.3 ? [last[int(last.length)]] : [])])];
      heights.set(id, needs.length === 0 ? 0 : 1 + Math.max(...needs.map((x) => heights.get(x))));
      rows.push({ id, name: `t${t}`, title: `Tower ${t}`, ways: [[1, ...needs]], groups: Array.from({ length: GROUPS }, (_, g) => g + 1), x: (n % 100) * 12 + (k % 5), y: Math.floor(n / 100) * 12 + Math.floor(k / 5), height: heights.get(id), minutes: 5 });
      const below = needs[0];
      const questions = Array.from({ length: GROUPS }, (_, g) => {
        const covers = below === undefined ? [] : [[`${below}#${1 + g}`, 0.6]];
        /* Finished covers: what the question covers, and what that one's question covers, over the levels. */
        const list = below === undefined ? [] : [[`${below}#${1 + g}`, 0.6], ...(reachOf.get(`${below}?${11 + g}`) ?? []).map(([x, s]) => [x, Math.round(s * 0.6 * 1000) / 1000]).filter(([, s]) => s >= 0.05)];
        if (list.length > 0) { reach[`${id}?${11 + g}`] = list; common[`${id}#${1 + g}`] = list; reachOf.set(`${id}?${11 + g}`, list); }
        return { n: 11 + g, name: `q${g}`, direct: [`${id}#${1 + g}`], covers, mistakes: [{ answer: 'number:7', loss: { [`${id}#${1 + g}`]: 0.8 } }], ask: { form: 'number', prompt: `How much is ${t} and ${g}?`, answers: [String(t + g)] } };
      });
      towers.push({ id, slides: [{ n: 21, name: 's', text: `What tower ${t} is about, in a few plain words.` }], entrances: [{ n: 1, name: 'e', needs, slides: [] }], groups: Array.from({ length: GROUPS }, (_, g) => ({ n: 1 + g, name: `g${g}`, title: `Group ${g}` })), questions, bridges: [] });
      mine.push(id);
    }
    last = mine;
    const pack = JSON.stringify({ v: 1, towers }), said = JSON.stringify({ v: 1, reach, common });
    bytes += pack.length + said.length;
    files.set(`p${n}`, pack).set(`r${n}`, said);
    const chunk = `chunk-${Math.floor(n / 200)}`;
    if (!chunks.has(chunk)) chunks.set(chunk, {});
    chunks.get(chunk)[rid] = rows;
    write.push({ kind: 'orbis-region', data: region(n, `${L}:${tops + 1 + (r % mids)}`, { towers: TOWERS, packs: [{ ...M.save.newFile(`p${n}`), towers: mine }], reach: M.save.newFile(`r${n}`) }) });
  }
  for (const [id, regions] of chunks) { files.set(id, JSON.stringify({ v: 1, regions })); write.push({ kind: 'orbis-chunk', id, data: { v: 1, ...M.save.newFile(id), regions: Object.keys(regions), towers: Object.values(regions).reduce((n, r) => n + r.length, 0) } }); }
  write.push({ kind: 'orbis-world', data: { ...layer.world.data, next: { tower: t + 1, region: tops + mids + REGIONS + 1, inner: 100 } } });
  const saved = await M.save.commit(layer, { what: 'big', write, files });
  if (!saved.ok) throw new Error(JSON.stringify(saved));
  files.clear(); reachOf.clear();
  say(`${(t).toLocaleString('en')} towers in ${REGIONS + tops + mids} regions, ${(bytes / 1e6).toFixed(0)} MB of content, made and saved`, `${ms(from)} ms`);

  /* ══ Loading ═══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  let clock = Date.now() - 200 * DAY;
  const now = () => clock;
  const open = async (who, over = {}) => { const got = await who.M.session.openSession(who.ring, L, { holder: anna, now, random: seeded(3), ...over }); if ('trouble' in got) throw new Error(got.trouble.text); return got.session; };
  const other = await signedIn('learner');
  const empty = heap();
  from = performance.now();
  let s = await open(other);
  const cold = ms(from);
  const inside = heap() - empty;
  from = performance.now();
  for (const id of s.world.towers.keys()) s.look(id);
  for (const id of s.world.regions.keys()) s.region(id);
  const map = ms(from);
  say('opened for the first time on this device, until the first picture', `${cold} ms`);
  say('the map’s data: the look of every tower and the sums of every region', `${map} ms`);
  say('memory of the opened world', `${inside} MB`);
  check('the whole world is there', [s.world.towers.size, s.region(null).towers], [t, t]);
  await s.quiet();

  /* ══ One answer ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  const all = [...s.world.towers.keys()];
  const deep = all.reduce((a, b) => (s.world.towers.get(b).height > s.world.towers.get(a).height ? b : a));
  const times = [];
  const RIGHT = { right: 1 };
  s.sight(all.slice(0, 800));
  from = performance.now();
  const run = await s.startTower(deep);
  say(`entering a tower (height ${s.world.towers.get(deep).height}), its region loaded`, `${ms(from)} ms`);
  for (let turn = await run.next(); turn !== null; turn = await run.next()) { const at = performance.now(); await run.answer(turn, RIGHT); times.push(performance.now() - at); clock += 1000; }
  await s.quiet();
  const below = s.world.towers.get(deep).entrances[0].needs[0];
  const reached = [1, 2, 3, 4, 5, 6].map((g) => s.group(`${below}#${g}`));

  from = performance.now();
  const arena = await s.startArena(s.world.regions.get(s.world.towers.get(deep).region).parent);
  const turn = await arena.next();
  say(`arena of a region with ${s.region(arena.at).towers} towers: until the first question`, `${ms(from)} ms`);
  for (let q = turn, n = 0; q !== null && n < 25; n += 1, q = await arena.next()) { const at = performance.now(); await arena.answer(q, RIGHT); times.push(performance.now() - at); clock += 1000; }

  from = performance.now();
  const world = await s.startArena(s.world.top[0]);
  await world.next();
  say(`arena of ${s.region(s.world.top[0]).towers} towers: until the first question`, `${ms(from)} ms`);

  /* ══ A learner who has answered a lot ══════════════════════════════════════════════════════════════════════════════════ */
  const many = [];
  for (let i = 0; i < 1500; i += 1) many.push(all[int(all.length)]);
  const learner = new M.learner.OrbisLearner(L, [L], anna);
  let when = clock - 120 * DAY;
  for (const id of many) for (let g = 0; g < GROUPS; g += 1) learner.answer({ question: `${id}?${11 + g}`, at: when += 1000, right: rnd() < 0.85 ? 1 : 0, place: { way: 'tower', at: id } });
  await learner.flush();
  await s.end();

  const fresh = await signedIn('fresh');
  from = performance.now();
  s = await open(fresh);
  const first = ms(from);
  let longest = 0, was = performance.now(), ticking = true;
  const tick = () => { const at = performance.now(); longest = Math.max(longest, at - was); if (process.env.GAPS && at - was > 40) console.log('gap', Math.round(at - was), 'at', Math.round(at - from)); was = at; if (ticking) setTimeout(tick, 0); };
  tick();
  await s.quiet();
  ticking = false;
  say(`a new device, ${s.region(null).won.toLocaleString('en')} towers won, ${(many.length * GROUPS).toLocaleString('en')} answers in ${new Set(many.map((id) => s.world.towers.get(id).region)).size} regions: first picture`, `${first} ms`);
  say('… until everything is computed from the answers, in the background', `${ms(from)} ms`);
  say('… the longest the page had to wait meanwhile', `${Math.round(longest)} ms`);
  const won = s.region(null);
  await s.end();

  const back = await signedIn('fresh');
  from = performance.now();
  s = await open(back);
  say('opened again on this device: first picture with the kept values', `${ms(from)} ms`);
  const at = s.region(null);
  check('opened again: the same picture at once', at, won);
  from = performance.now();
  await s.quiet();
  say('… until it is known that nothing has to be computed', `${ms(from)} ms`);
  s.sight(all.slice(0, 800));
  const some = await s.startTower(many[0]);
  for (let q = await some.next(); q !== null; q = await some.next()) { const a = performance.now(); await some.answer(q, RIGHT); times.push(performance.now() - a); clock += 1000; }

  from = performance.now();
  const count = await s.countRepeat(null);
  say(`what to repeat first of ${s.region(null).due + s.region(null).warn + s.region(null).fallen} due towers: ${count} questions`, `${ms(from)} ms`);
  from = performance.now();
  const repeat = await s.startRepeat(null);
  let q = await repeat.next();
  say('a repetition: until the first question', `${ms(from)} ms`);
  const steps = [];
  for (let n = 0; q !== null && n < 20; n += 1) { const a = performance.now(); await repeat.answer(q, n % 4 === 0 ? { right: 0 } : RIGHT); times.push(performance.now() - a); clock += 1000; const b = performance.now(); q = await repeat.next(); steps.push(performance.now() - b); }
  say('… the next question after an answer, the longest', `${Math.round(Math.max(...steps))} ms`);
  times.sort((a, b) => a - b);
  say(`one answer: stored, counted, the towers in sight computed (${times.length} answers)`, `${times[Math.floor(times.length / 2)].toFixed(1)} ms, at most ${times[times.length - 1].toFixed(1)} ms`);
  say('memory with all this', `${heap() - empty} MB`);
  check('one answer in less than 30 ms', times[Math.floor(times.length * 0.9)] < 30, true);
  check('winning a deep tower reaches the one beneath it', reached.every((v) => v > 0.5), true);
  await s.end();

  /* ══ The import of one region ══════════════════════════════════════════════════════════════════════════════════════════ */
  service.as = 'anna';
  const { stack } = await M.stack.openStack(ring, L);
  const target = stack.layers[0].regions.get(s.world.towers.get(deep).region).data.own;
  const names = s.world.regions.get(s.world.towers.get(deep).region).towers.map((id) => s.world.towers.get(id).name);
  const document = { format: 'recreatio/orbis-region', version: 1, part: 'orbis', collection: 'big', region: { name: target.name },
    towers: names.slice(0, 20).map((name, i) => ({ name, title: `${name} again`, slides: [{ name: 's', text: `Another text ${i}.` }], questions: [{ name: 'q1', groups: ['g1'], ask: { form: 'number', prompt: `Asked anew ${i}?`, answers: ['3'] } }] })) };
  from = performance.now();
  const plan = await M.plan([document], M.planState(stack, new M.stack.Contents(stack)));
  const planned = ms(from);
  check('the import of one region has no errors', plan.errors, []);
  from = performance.now();
  const done = await M.save.commit(stack.top, plan.change);
  say(`import of one region (20 towers): the plan ${planned} ms, saved`, `${ms(from)} ms`);
  check('… and is saved', done.ok, true);
} catch (e) { score.failed += 1; console.error(e); } finally { await tidy(); }
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
