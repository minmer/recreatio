/**
 * 2026-12-29 — ORBIS WITH 100,000 TOWERS (order section 10, point 5), over the real store and a made-up service in the memory: loading, the
 * map's data, one answer, the kept values, a repetition, the import of one region, and the memory. The times are printed; the limits are
 * wide, because this machine is not the one of the learner: they catch what grows with the size of the world.
 *
 *   node --expose-gc scripts/app-orbis-size-check.mjs        (without --expose-gc the memory figures are rough)
 */
globalThis.__orbisKitMore = (app) => `export { inSteps } from '${app}orbis/run/pieces';`;
const { anna, check, DAY, HOME, imports, score, seeded, service, signedIn, tidy } = await import('./orbis-session-kit.mjs');

const REGIONS = 4000, TOWERS = 25, GROUPS = 6;
const { next: rnd } = seeded(5);
const int = (n) => Math.floor(rnd() * n);
const ms = (from) => Math.round(performance.now() - from);
/** What the made-up devices hold, as text. */
const kept = () => { let n = 0; for (const d of globalThis.__disks.values()) for (const v of d.values()) n += JSON.stringify(v)?.length ?? 0; return Math.round(n / 1e6); };
const heap = () => { globalThis.gc?.(); return Math.round(process.memoryUsage().heapUsed / 1e6); };
/** Does it, and says how long the page would have stood still at most: the longest time in which no timer got its turn. */
const smooth = async (fn) => {
  let most = 0, last = performance.now(), on = true;
  const beat = () => { const at = performance.now(); most = Math.max(most, at - last); last = at; if (on) setImmediate(beat); };
  setImmediate(beat);
  const out = await fn();
  await new Promise((done) => { setTimeout(done, 5); });
  on = false;
  return [out, Math.round(most)];
};
const say = (what, value) => console.log(`     ${what.padEnd(66)} ${value}`);

try {
  const A = await signedIn('big');
  const { M, ring } = A;
  /* ══ The world, written as an import writes it ════════════════════════════════════════════════════════════════════════ */
  let from = performance.now();
  /* It lies on a small base, which changes at the end. */
  const ground = await M.layer.createLayer(ring, HOME, { handle: 'ground', title: 'Ground', language: 'en', audience: '', viewpoint: '' });
  const head = (kind) => ({ format: `recreatio/orbis-${kind}`, version: 1, part: 'orbis', collection: 'ground' });
  const plain = (name, needs, covers) => ({ name, title: name, groups: [{ name: 'g', title: 'g' }], entrances: [{ name: `in-${name}`, needs, slides: [{ name: `s-${name}`, text: name }] }], questions: [{ name: `q-${name}`, groups: ['g'], covers, ask: { form: 'number', prompt: `${name}?`, answers: ['1'] } }] });
  const lowest = await imports(A, ground, [{ ...head('world'), world: { title: 'Ground' }, regions: [{ name: 'soil', in: null, title: 'Soil' }] }, { ...head('region'), region: { name: 'soil' }, towers: [plain('stone', [], {}), plain('sand', ['stone'], { 'stone/g': 90 })] }]);
  const rowsBelow = ['stone', 'sand'].map((name) => [...lowest.skeleton.values()].flat().find((r) => r.name === name));
  const [stone, sand] = rowsBelow.map((r) => r.id), [ofStone, ofSand] = rowsBelow.map((r) => `${r.id}#${r.groups[0]}`);
  const states = { [ground.toLowerCase()]: lowest.world.data.state };
  const L = await M.layer.createLayer(ring, HOME, { handle: 'big', title: 'Big', language: 'en', audience: '', viewpoint: '', base: { library: ground, state: lowest.world.data.state } });
  const layer = (await M.layer.openLayer(ring, L)).layer;
  const files = new Map(), write = [];
  const region = (n, parent, extra) => ({ v: 1, own: { n, name: `r${n}`, parent, order: n, title: `Region ${n}`, question: `What about ${n}?`, land: [{ x: (n % 100) * 12, y: Math.floor(n / 100) * 12, r: 5 }], chunk: `chunk-${Math.floor(n / 200)}` }, towers: 0, packs: [], uses: [], ...extra });
  const chunks = new Map();
  const tops = 6, mids = 160;
  for (let n = 1; n <= tops + mids; n += 1) write.push({ kind: 'orbis-region', data: region(n, n <= tops ? null : `${L}:${1 + (n % tops)}`) });
  let t = 0, last = [], bytes = 0;
  /* Every hundredth region begins on the base. */
  const rooted = (r, k) => k === 0 && r % 100 === 0;
  const heights = new Map(), reachOf = new Map(), regionOf = new Map([[stone, `${ground}:1`], [sand, `${ground}:1`]]);
  for (let r = 0; r < REGIONS; r += 1) {
    const n = tops + mids + 1 + r, rid = `${L}:${n}`, rows = [], towers = [], reach = {}, common = {};
    const mine = [];
    for (let k = 0; k < TOWERS; k += 1) {
      const id = `${L}:${t += 1}`;
      const needs = rooted(r, k) ? [sand] : [...new Set([...(mine.length ? [mine[int(mine.length)]] : []), ...(k === 0 && last.length && rnd() < 0.3 ? [last[int(last.length)]] : [])])];
      heights.set(id, rooted(r, k) ? 2 : needs.length === 0 ? 0 : 1 + Math.max(...needs.map((x) => heights.get(x))));
      rows.push({ id, name: `t${t}`, title: `Tower ${t}`, ways: [[1, ...needs]], groups: Array.from({ length: GROUPS }, (_, g) => g + 1), x: (n % 100) * 12 + (k % 5), y: Math.floor(n / 100) * 12 + Math.floor(k / 5), height: heights.get(id), minutes: 5 });
      const below = needs[0];
      const questions = Array.from({ length: GROUPS }, (_, g) => {
        if (rooted(r, k)) {
          const list = [[ofSand, 0.6], [ofStone, 0.54]].sort((a, b) => (a[0] < b[0] ? -1 : 1));
          reach[`${id}?${11 + g}`] = list; common[`${id}#${1 + g}`] = list; reachOf.set(`${id}?${11 + g}`, list);
          return { n: 11 + g, name: `q${g}`, direct: [`${id}#${1 + g}`], covers: [[ofSand, 0.6]], mistakes: [], ask: { form: 'number', prompt: `How much is ${t} and ${g}?`, answers: [String(t + g)] } };
        }
        const covers = below === undefined ? [] : [[`${below}#${1 + g}`, 0.6]];
        /* Finished covers: what the question covers, and what that one's question covers, over the levels. */
        const list = below === undefined ? [] : [[`${below}#${1 + g}`, 0.6], ...(reachOf.get(`${below}?${11 + g}`) ?? []).map(([x, s]) => [x, Math.round(s * 0.6 * 1000) / 1000]).filter(([, s]) => s >= 0.05)];
        if (list.length > 0) { reach[`${id}?${11 + g}`] = list; common[`${id}#${1 + g}`] = list; reachOf.set(`${id}?${11 + g}`, list); }
        return { n: 11 + g, name: `q${g}`, direct: [`${id}#${1 + g}`], covers, mistakes: [{ answer: 'number:7', loss: { [`${id}#${1 + g}`]: 0.8 } }], ask: { form: 'number', prompt: `How much is ${t} and ${g}?`, answers: [String(t + g)] } };
      });
      towers.push({ id, slides: [{ n: 21, name: 's', text: `What tower ${t} is about, in a few plain words.` }], entrances: [{ n: 1, name: 'e', needs, slides: [] }], groups: Array.from({ length: GROUPS }, (_, g) => ({ n: 1 + g, name: `g${g}`, title: `Group ${g}` })), questions, bridges: [] });
      mine.push(id);
      regionOf.set(id, rid);
    }
    last = mine;
    const pack = JSON.stringify({ v: 1, towers }), said = JSON.stringify({ v: 1, reach, common });
    bytes += pack.length + said.length;
    files.set(`p${n}`, pack).set(`r${n}`, said);
    const chunk = `chunk-${Math.floor(n / 200)}`;
    if (!chunks.has(chunk)) chunks.set(chunk, {});
    chunks.get(chunk)[rid] = rows;
    write.push({ kind: 'orbis-region', data: region(n, `${L}:${tops + 1 + (r % mids)}`, { towers: TOWERS, uses: [...new Set(rows.flatMap((x) => x.ways[0].slice(1)).filter((x) => !mine.includes(x)).map((x) => regionOf.get(x)))], packs: [{ ...M.save.newFile(`p${n}`), towers: mine }], reach: M.save.newFile(`r${n}`) }) });
  }
  for (const [id, regions] of chunks) { files.set(id, JSON.stringify({ v: 1, regions })); write.push({ kind: 'orbis-chunk', id, data: { v: 1, ...M.save.newFile(id), regions: Object.keys(regions), towers: Object.values(regions).reduce((n, r) => n + r.length, 0) } }); }
  write.push({ kind: 'orbis-world', data: { ...layer.world.data, base: { ...layer.world.data.base, on: states }, next: { tower: t + 1, region: tops + mids + REGIONS + 1, inner: 100 } } });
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
  check('the whole world is there', [s.world.towers.size, s.region(null).towers, s.world.firm], [t + 2, t + 2, 2]);
  await s.quiet();

  /* ══ One answer ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  const all = [...s.world.towers.keys()];
  const deep = all.reduce((a, b) => (s.world.towers.get(b).height > s.world.towers.get(a).height ? b : a));
  const times = [];
  const RIGHT = { right: 1 };
  s.sight(all.slice(0, 800));
  from = performance.now();
  let run = await s.startTower(deep);
  say(`entering a tower (height ${s.world.towers.get(deep).height}), its region loaded`, `${ms(from)} ms`);
  for (let turn = await run.next(); turn !== null; turn = await run.next()) { const at = performance.now(); await run.answer(turn, RIGHT); times.push(performance.now() - at); clock += 1000; }
  await s.quiet();
  const below = s.world.towers.get(deep).entrances[0].needs[0];
  const reached = [1, 2, 3, 4, 5, 6].map((g) => s.group(`${below}#${g}`));

  from = performance.now();
  let arena = await s.startArena(s.world.regions.get(s.world.towers.get(deep).region).parent);
  const turn = await arena.next();
  say(`arena of a region with ${s.region(arena.at).towers} towers: until the first question`, `${ms(from)} ms`);
  for (let q = turn, n = 0; q !== null && n < 25; n += 1, q = await arena.next()) { const at = performance.now(); await arena.answer(q, RIGHT); times.push(performance.now() - at); clock += 1000; }

  from = performance.now();
  let world = await s.startArena(s.world.top[0]);
  await world.next();
  say(`arena of ${s.region(s.world.top[0]).towers} towers: until the first question`, `${ms(from)} ms`);

  /* ══ A learner who has answered a lot ══════════════════════════════════════════════════════════════════════════════════ */
  const many = [];
  for (let i = 0; i < 1500; i += 1) many.push(all[int(all.length)]);
  const learner = new M.learner.OrbisLearner(L, [ground, L], anna);
  let when = clock - 120 * DAY;
  for (const id of many) for (let g = 0; g < GROUPS; g += 1) learner.answer({ question: `${id}?${11 + g}`, at: when += 1000, right: rnd() < 0.85 ? 1 : 0, place: { way: 'tower', at: id } });
  await learner.flush();
  await s.end();
  run = arena = world = null; /* each of them holds its whole session */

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
  let some = await s.startTower(many[0]);
  for (let q = await some.next(); q !== null; q = await some.next()) { const a = performance.now(); await some.answer(q, RIGHT); times.push(performance.now() - a); clock += 1000; }

  from = performance.now();
  const count = await s.countRepeat(null);
  say(`what to repeat first of ${s.region(null).due + s.region(null).warn + s.region(null).fallen} due towers: ${count} questions`, `${ms(from)} ms`);
  from = performance.now();
  let repeat = await s.startRepeat(null);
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
  await s.quiet();
  const stood = s.region(null).won;
  await s.end();
  some = repeat = null;

  /* ══ The import of one region ══════════════════════════════════════════════════════════════════════════════════════════ */
  service.as = 'anna';
  /* What this step holds is let go before the next one is measured. */
  {
  const { stack } = await M.stack.openStack(ring, L);
  const target = stack.top.regions.get(s.world.towers.get(deep).region).data.own;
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
  say('… memory while the import is open', `${heap() - empty} MB`);
  }

  /* ══ The base changes, nobody has looked through the large world yet ═══════════════════════════════════════════════════ */
  s = null;
  say('… memory with everything closed (the devices of this check hold their files there)', `${heap() - empty} MB, of it devices ${kept()} MB`);
  await imports(A, ground, [{ ...head('tower'), tower: { name: 'sand', questions: [{ name: 'q-sand', covers: {} }] } }]);
  from = performance.now();
  s = await open(await signedIn('fresh'));
  say(`THE BASE CHANGED: opened with the values kept, first picture (${s.world.firm} of 2 layers hold)`, `${ms(from)} ms`);
  const seen = s.region(null);
  check('the base changed: at first the picture as it was, and it says that it is being computed', [seen.won, s.computing], [stood, true]);
  let lower = 0;
  const wasLevel = new Map(all.map((id) => [id, s.look(id).level]).filter(([, l]) => l >= 1));
  longest = 0; was = performance.now(); ticking = true;
  tick();
  s.sight(all.slice(0, 800));
  const early = performance.now();
  let hurry = await s.startTower(deep);
  const q1 = await hurry.next();
  say('… entering a tower meanwhile, everything beneath it computed', `${ms(early)} ms`);
  while (s.computing) { await new Promise((d) => setTimeout(d, 50)); if (s.computing) for (const [id, l] of wasLevel) if (s.look(id).level < l) { lower += 1; break; } }
  ticking = false;
  say(`… until all ${many.length * GROUPS} answers are computed anew with the present base, in the background`, `${ms(from)} ms`);
  say('… the longest the page had to wait meanwhile', `${Math.round(longest)} ms`);
  say('… memory', `${heap() - empty} MB`);
  check('… no tower was shown lower meanwhile', lower, 0);
  const roots = all.filter((id) => s.world.towers.get(id).entrances[0].needs[0] === sand);
  const list = async (id) => { const turn = await (await s.startTower(id)).next(); return turn.groups.filter((g) => g.tower === stone || g.tower === sand).map((g) => g.share); };
  check('… the finished lists follow the base', [roots.length, await list(roots[0]), q1.groups.some((g) => g.tower === stone)], [REGIONS / 100, [0.6], false]);
  await s.end();
  s = hurry = null;
  say('… memory after closing it', `${heap() - empty} MB, of it devices ${kept()} MB`);
  from = performance.now();
  s = await open(await signedIn('fresh'));
  const next = ms(from);
  await s.quiet();
  say(`… opened once more: first picture ${next} ms, nothing to compute`, `${ms(from)} ms`);
  check('… and it says so', s.computing, false);
  await s.end();

  service.as = 'anna';
  from = performance.now();
  await imports(A, L, null);
  say('the author looks through the large world (computed anew and saved)', `${ms(from)} ms`);
  s = await open(await signedIn('fresh'));
  check('… then all layers hold again', [s.world.firm, s.world.problems.length, await list(roots[0])], [2, 0, [0.6]]);
  await s.end();

  /* ══ 50 filters over it (ORBIS-FILTERS.md, section 8) ═══════════════════════════════════════════════════════════════════ */
  service.as = 'anna';
  const five = (n) => Array.from({ length: 5 }, (_, k) => k + n * 5);
  const filters = Array.from({ length: 50 }, (_, f) => {
    const step = f < 40 ? { curriculum: { name: 'pl', title: 'Curriculum' }, subject: { name: `s${f % 5}`, title: `Subject ${f % 5}` }, class: 1 + Math.floor(f / 5) } : {};
    const regions = Array.from({ length: f < 40 ? 60 : 8 }, (_, k) => `r${tops + mids + 1 + ((f * 97 + k * 41) % REGIONS)}`);
    return { name: `f${f}`, title: `Filter ${f}`, for: 'Somebody', ...step, regions, towers: five(f).map((n) => `t${2000 + n}`), groups: five(f).map((n) => `t${3000 + n}/g1`) };
  });
  from = performance.now();
  await imports(A, L, [{ format: 'recreatio/orbis-filter', version: 1, part: 'orbis', collection: 'big', filters }]);
  say('50 FILTERS: read, checked and saved', `${ms(from)} ms`);
  const reader = await signedIn('fresh');
  s = await open(reader, { choosing: false });
  /* The author has looked through the world since: what was answered is computed anew first, with or without a choice. */
  await s.quiet();
  const same = s.region(null);
  await s.end();
  service.log.length = 0;
  from = performance.now();
  const { inSteps } = reader.M, blocks = {};
  [s, blocks['opened, nothing chosen']] = await smooth(() => open(reader, { choosing: true }));
  const opening = ms(from);
  check('… nothing chosen: the world as without them', [s.region(null).towers, s.region(null).won, s.chosen.now], [same.towers, same.won, null]);
  from = performance.now();
  let laid = null;
  [laid, blocks['laid out at the start']] = await smooth(async () => inSteps(s.chosen.starting(2026)));
  const offered = ms(from), moves = [];
  let wide = null, block1 = 0;
  for (let k = 1; k <= 8; k += 1) {
    const at = performance.now();
    let block;
    [wide, block] = await smooth(async () => { const tried = await inSteps(s.chosen.trying({ ...laid, tracks: s.chosen.propose(k, 2026) })); s.chosen.viewTried(tried.scope); tried.sum(s.world.top[0]); return tried; });
    moves.push(performance.now() - at); block1 = Math.max(block1, block);
  }
  blocks['a move of a slider'] = block1;
  check('… there is a choice of 5 subjects and 10 things more, up to class 8', [s.chosen.offer.tracks.length, s.chosen.offer.extras.length, wide.extent.towers > 40000], [5, 10, true]);
  from = performance.now();
  [, blocks['the choice made']] = await smooth(async () => { s.chosen.set({ ...laid, tracks: s.chosen.propose(3, 2026) }); });
  const set = ms(from);
  await s.quiet();
  /* Never tried before: as when it comes from another device. */
  const { offer } = s.chosen, picked = s.chosen.now;
  [, blocks['another choice from elsewhere']] = await smooth(async () => { s.chosen.set({ ...picked, extras: offer.extras.slice(0, 7).map((f) => f.id), tracks: s.chosen.propose(6, 2026).map((t, i) => ({ ...t, class: 6 - (i % 3) })) }); await s.quiet(); });
  s.chosen.set(picked); await s.quiet(); await s.end();
  [s, blocks['opened with a choice']] = await smooth(() => open(reader, { choosing: true }));
  await s.quiet();
  check('… no content is read for any of it', service.log.filter((l) => l.includes('/file')).length, 0);
  check('… and the map holds exactly what the sentence said', s.region(null).towers + s.region(null).along.towers, s.chosen.try(s.chosen.now).extent.towers);
  say('… opened with the files of the device, until the first picture', `${opening} ms`);
  say('… what is laid out at the start: every class tried once', `${offered} ms`);
  say('… one move of a slider, with its map, reasons and sums: usual and longest', `${Math.round([...moves].sort((a, b) => a - b)[4])} and ${Math.round(Math.max(...moves))} ms`);
  say('… the choice made', `${set} ms`);
  say('… memory', `${heap() - empty} MB`);
  for (const [what, block] of Object.entries(blocks)) say(`… the page stands still at most: ${what}`, `${block} ms`);
  /* Reading a world of this size when it is opened stands still for longer, with and without a choice; that is not the work of the choice. */
  check('… choosing never for longer than 200 ms', Object.entries(blocks).filter(([what, n]) => n >= 200 && !what.startsWith('opened')), []);
  check('… a move of a slider takes less than a third of a second', [...moves].sort((a, b) => a - b)[4] < 330, true);
  await s.end();
} catch (e) { score.failed += 1; console.error(e); } finally { await tidy(); }
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
