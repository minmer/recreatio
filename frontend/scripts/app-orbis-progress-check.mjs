/**
 * 2026-12-30 — A LEARNER'S PROGRESS COMES ALONG FROM AN EARLIER WORLD (`orbis/transfer/progress.ts`, `orbis/run/brought.ts`, DECISIONS D85):
 * an invented earlier world, built by the app's own import and taken into Orbis by the app's own transfer, and invented learners. What was
 * before is computed by the earlier world's own engine, what is after by the session as the screens get it.
 *
 *   1  many learners who did many things: every group and every tower, now and over a year
 *   2  the same learners: twice, taken back, once more; the earlier store byte for byte
 *   3  with an account: the trial writes nothing, one sealed record that no area can open; other devices; without a network; learning on
 *   4  with a personal link; without an account, and then signed in
 *   5  the earlier world cannot be opened any more
 *   6  what does not come along is named; nobody is asked who learned nothing
 *   7  an older program of the app: loses nothing, breaks nothing (only with OLDER=<src/app of a checkout from before 2026-12-30>)
 *
 *   node scripts/app-orbis-progress-check.mjs            LEARNERS=300 for many more of them
 */
import { randomUUID } from 'node:crypto';

globalThis.__orbisKitMore = (app) => `
export * as keep from '${app}orbis/transfer/keep';
export { readEarlier } from '${app}orbis/transfer/read';
export { draft, orbisSpacing } from '${app}orbis/transfer/map';
export * as origin from '${app}orbis/transfer/origin';
export * as progress from '${app}orbis/transfer/progress';
export * as carried from '${app}orbis/store/carried';
export { openAside } from '${app}cogita/worlds';
export { openPageBase } from '${app}cogita/pageBase';
export { memoryBase } from '${app}cogita/memoryBase';
export { Learner, holderKey } from '${app}cogita/learn';
export { PictureKeeper } from '${app}cogita/worlds/pictureKeeper';
export { gatherBeside, besideOf } from '${app}cogita/worlds/beside';
export { learnerModel } from '${app}cogita/worldmap/learnerTowers';
export { effectiveWorldFor } from '${app}cogita/worldmap/wmReview';
export { inputOnce, linesOnce, worldOnce } from '${app}cogita/worldmap/mapCore';
export { Knowing } from '${app}orbis/core/knowing';
export { stateOf } from '${app}cogita/knowness';
export { sealEntry } from '${app}library/library';
export { learnerChosen, whoLearns } from '${app}orbis/run/whoHere';
`;
globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible', documentElement: { dataset: {}, style: {}, lang: 'en' } });
const kit = await import('./orbis-session-kit.mjs');
const { anna, check, imports, DAY, disks, HOME, pause, PUBLIC, score, seeded, service, signedIn, tidy, visiting } = kit;

/* -- An invented earlier world: regions of towers that stand on each other, groups, proofs, questions about two towers ------------- */
const TOWERS = 24, rand = seeded(20261230), pick = (n) => Math.floor(rand.next() * n);
const AREAS = ['Shore', 'Meadow', 'Hill'];
const world = () => {
  const entities = AREAS.map((name, i) => ({ ref: `@iw/a/${i}`, kind: '@iw/k/area', data: { name } }));
  const asked = [];
  for (let t = 0; t < TOWERS; t += 1) {
    const requires = t < 3 ? [] : [...new Set([pick(t), pick(t)])].slice(0, 1 + pick(2)).map((n) => `@iw/t/${n}`);
    entities.push({ ref: `@iw/t/${t}`, kind: '@iw/k/topic', data: { name: `Tower ${t}`, area: `@iw/a/${t % 3}`, ...(requires.length === 0 ? {} : { requires }), ...(t === 20 ? {} : { text: `What tower ${t} is about.` }) } });
    const groups = 2 + pick(4);
    for (let g = 0; g < groups; g += 1) {
      const n = 1 + pick(3);
      for (let q = 0; q < n; q += 1) {
        const ref = `@iw/q/${t}-${g}-${q}`, before = asked.filter((x) => x.t < t);
        const covers = before.length > 0 && rand.next() < 0.3 ? [...new Set([before[pick(before.length)].ref, before[pick(before.length)].ref])] : [];
        /* A group without a name of its own, a question about two towers, one that Orbis cannot ask. */
        const alone = g === 0 && t % 5 === 1, two = t > 3 && g === 1 && q === 0 && t % 4 === 0;
        entities.push({ ref, kind: 'question', data: {
          ...(t % 7 === 3 && g === 1 ? { form: 'flash', prompt: `Say it: ${t} ${g} ${q}`, back: ['So it is.'] } : { form: 'number', prompt: `What is ${t} + ${g} + ${q}?`, answers: [String(t + g + q)] }),
          about: [`@iw/t/${t}`, ...(two ? [`@iw/t/${t - 1}`] : [])], ...(alone ? {} : { group: `iw/g${t}-${g}` }), ...(covers.length === 0 ? {} : { covers }) } });
        asked.push({ ref, t });
      }
    }
  }
  return {
    format: 'recreatio.cogita.course', version: 3, name: 'Invented island', description: 'Nobody lives there.',
    kinds: [
      { ref: '@iw/k/topic', name: 'Topic', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }, { key: 'requires', label: 'Requires', type: 'ref', multi: true, prerequisite: 'up' }, { key: 'area', label: 'Area', type: 'ref', part: 'up' }, { key: 'text', label: 'Text', type: 'markup' }] },
      { ref: '@iw/k/area', name: 'Area', label: '{name}', fields: [{ key: 'name', label: 'Name', type: 'line' }] }
    ],
    entities, settings: { handle: 'invented-island', language: 'en', mapHints: { regions: AREAS.map((name, i) => ({ name, question: 'What is here?', areas: [`@iw/a/${i}`] })) } }
  };
};
const OLD = randomUUID();
const iso = (ms) => new Date(ms).toISOString();
const stored = (library) => JSON.stringify([[...library.entries.values()], [...library.files.keys()]]);

/** Worst cases that were seen, each with its place. */
const worst = { up: { by: 0 }, down: { by: 0 } };
const seen = (by, where) => { const side = by > 0 ? 'up' : 'down'; if (Math.abs(by) > Math.abs(worst[side].by)) worst[side] = { by: Math.round(by * 1e6) / 1e6, ...where }; };

try {
  const A = await signedIn('pc'), { M } = A;
  const { readFile } = await import('node:fs/promises');
  const doc = world(), example = JSON.parse(await readFile(new URL('./fixtures/orbis-earlier-world.json', import.meta.url), 'utf8'));
  const made = await M.memoryBase({ ...doc, format: example.format, version: example.version }, { libraryId: OLD, areaId: PUBLIC });
  if (made.error !== undefined) throw new Error(made.error);
  {
    const at = service.now(), entries = new Map(), key = service.areas.get(PUBLIC).keys.get(1);
    for (const e of made.lib.store.all()) entries.set(e.id, { entryId: e.id, kind: e.kind, epoch: 1, sealed: await M.sealEntry(key, { v: 1, id: e.id, kind: e.kind, ...(e.key === undefined ? {} : { key: e.key }), data: e.data }), version: 1, createdAt: iso(at), at, deletedAt: null, publishedAt: null, publishedAs: null });
    service.libraries.set(OLD, { id: OLD, area: PUBLIC, kind: 'knowledge', nameSealed: '', epoch: 1, entries, files: new Map(), staged: new Map() });
  }
  const oldBytes = stored(service.libraries.get(OLD));
  const { lib } = await M.openAside({ ring: A.ring }, OLD);
  const draft = M.draft(await M.readEarlier(lib, 'Invented island'), { onlyComplete: true });
  const moved = await M.keep.transfer(A.ring, { draft, areaId: PUBLIC, name: 'Invented island', bytesOf: async () => null });
  if (!moved.ok) throw new Error(moved.message);
  const NEW = moved.layer.library;
  const cards = (await lib.cards('learn')).cards;
  if (process.env.SHOW) console.log(JSON.stringify(draft.report, null, 1).slice(0, 4000));

  let clock = Date.now();
  const now = () => clock;
  const open = async (who, library = NEW) => {
    service.as = who.ring === null ? null : 'anna';
    const got = await who.M.session.openSession(who.ring, library, { holder: who.holder, now, random: seeded(7) });
    if ('trouble' in got) throw new Error(got.trouble.text);
    await got.session.quiet();
    return got.session;
  };

  /* -- Invented learners ------------------------------------------------------------------------------------------------------------------ */
  const VIAS = ['', '', 'review', 'placement', 'challenge:r1', 'repeat:x', 'attack:r:1', 'battle:t:2', 'talk:s:3', 'some-path'];
  /** What a learner did in the earlier world: some know a lot, some little, some long ago. `null`: nothing. */
  const lifeOf = (seed) => {
    const r = seeded(seed), n = (k) => Math.floor(r.next() * k), good = 0.5 + r.next() / 2, days = 5 + n(400), reach = 0.2 + r.next() * 0.8;
    const mine = cards.filter(() => r.next() < reach), answers = [];
    for (const card of mine) {
      let at = clock - days * DAY * r.next();
      for (let k = 1 + n(6); k > 0 && at < clock; k -= 1) {
        const x = r.next(), correctness = x < good ? 1 : x < good + 0.1 ? 0.5 : 0;
        answers.push({ id: `${String(seed).padStart(8, '0')}-0000-4000-8000-${String(answers.length).padStart(12, '0')}`, key: card.key, question: card.question, direction: card.direction, fingerprint: card.fingerprint, at: Math.floor(at), correctness, via: VIAS[n(VIAS.length)] });
        at += DAY * (0.01 + r.next() * r.next() * 60);
      }
    }
    /* Some chose a spacing of their own; some opened the map long ago, under the rules of today, and some never did. */
    const values = { ...(seed % 3 === 0 ? { '~spacing.first': (1 + n(5)) * DAY, '~spacing.growth': 1.5 + n(4) } : {}), ...(seed % 2 === 0 ? { '~rules.measure': clock - Math.floor(r.next() * days * DAY) } : {}) };
    return { answers, suspended: seed % 6 === 0 ? mine.slice(0, 3).map((c) => c.key) : [], values };
  };

  /* ══ 1 and 2. Many learners ═══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  const V = await visiting('many');
  const LEARNERS = Number(process.env.LEARNERS ?? 40), START = clock, WHEN = [0, 3, 10, 30, 60, 90, 150, 250, 365];
  const count = { groups: 0, towers: 0, stood: 0, won: 0, fallen: 0 };
  const wrongLevels = [], wrongFalls = [], wrongPreview = [], doubled = [], notBack = [], again = [], asks = [], touched = [];
  for (let n = 1; n <= LEARNERS; n += 1) {
    clock = START;
    const holder = { kind: 'local', id: `learner-${n}` }, who = { M: V.M, ring: null, holder }, life = lifeOf(n);
    const place = `progress|local:${OLD}:l:learner-${n}`;
    disks.get('many')?.set(place, life) ?? disks.set('many', new Map([[place, life]]));
    const bytes = JSON.stringify(life);
    let s = await open(who);
    await s.brought.look();
    if (!s.brought.asks) asks.push(n);
    const trial = await s.brought.trial();
    if (typeof trial === 'string') { wrongPreview.push(`${n}: ${trial}`); continue; }
    s.brought.take(trial);
    await s.quiet();
    for (const row of trial.rows) if (s.look(row.tower).level !== row.after.level) wrongPreview.push(`${n} ${row.tower}: said ${row.after.level}, is ${s.look(row.tower).level}`);
    const groups = Object.entries(trial.record.towers).flatMap(([, t]) => Object.entries(t.groups));
    const firstLook = JSON.stringify([...s.world.towers.keys()].map((t) => [s.look(t).level, s.world.towers.get(t).groups.map((g) => s.group(g))]));
    /* Once more: nothing counts twice. */
    const twice = await s.brought.trial();
    s.brought.take(twice);
    await s.quiet();
    if (JSON.stringify([...s.world.towers.keys()].map((t) => [s.look(t).level, s.world.towers.get(t).groups.map((g) => s.group(g))])) !== firstLook) doubled.push(n);
    s.close();
    /* Over a year: the earlier engine and the new one, each asked at that day. */
    const learner = new V.M.Learner(OLD, holder, null);
    await learner.loadWhole();
    learner.areaSpacing = lib.settings().spacing;
    for (const day of WHEN) {
      clock = START + day * DAY;
      const old = await V.M.progress.stood(lib, learner, cards, clock);
      s = await open(who);
      const back = new Map(Object.entries(moved.origin?.towers ?? (await V.M.keep.originOf(moved.layer)).towers).map(([a, b]) => [b, a]));
      for (const [g, held] of groups) {
        const was = V.M.progress.knownIn(held, clock), is = Math.min(1, s.group(g) ?? 0);
        count.groups += 1;
        if (Math.abs(is - was) > 1e-9) seen(is - was, { n, day, g });
      }
      for (const t of s.world.towers.keys()) {
        const before = old.towers.get(back.get(t));
        if (before === undefined) continue;
        count.towers += 1;
        const is = s.look(t).level;
        if (before.level > 0) count.stood += 1;
        if (before.level === -1) count.fallen += 1;
        if (is !== before.level) wrongLevels.push(`learner ${n} day ${day} ${before.label}: ${before.level} → ${is}`);
      }
      if (day === 365) {
        s.brought.back();
        await s.quiet();
        const left = [...s.world.towers.keys()].filter((t) => s.look(t).level !== 0 || s.world.towers.get(t).groups.some((g) => (s.group(g) ?? 0) > 0));
        if (left.length > 0 || s.brought.asks || s.brought.state !== 'offer') notBack.push(`${n}: ${left.length} ${s.brought.state}`);
        clock = START + 366 * DAY;
        const later = await s.brought.trial();
        s.brought.take(later);
        await s.quiet();
        const afresh = new V.M.Learner(OLD, holder, null);
        await afresh.loadWhole();
        afresh.areaSpacing = lib.settings().spacing;
        const old366 = await V.M.progress.stood(lib, afresh, cards, clock);
        for (const t of s.world.towers.keys()) { const b = old366.towers.get(back.get(t)); if (b !== undefined && b.level !== s.look(t).level) again.push(`${n} ${b.label}: ${b.level} → ${s.look(t).level}`); }
      }
      s.close();
    }
    if (JSON.stringify(disks.get('many').get(place)) !== bytes) touched.push(n);
  }
  clock = START;
  console.log(`     ${LEARNERS} learners, ${count.groups} looks at groups, ${count.towers} at towers (${count.stood} standing, ${count.fallen} fallen)`);
  console.log(`     largest difference of a group: better ${JSON.stringify(worst.up)}, worse ${JSON.stringify(worst.down)}`);
  check('1 whoever learned there is asked', asks, []);
  check('1 the trial says what then is', wrongPreview.slice(0, 8), []);
  check('1 every group fades as it did there, over a year', [worst.up.by < 1e-6, worst.down.by > -1e-6], [true, true]);
  check('1 every tower stands, falls and is fallen as there, over a year', [wrongLevels.length, wrongLevels.slice(0, 8)], [0, []]);
  check('2 taking it along twice counts nothing twice', doubled, []);
  check('2 taken back: nothing of it is left, and nobody is asked by itself', notBack, []);
  check('2 … and taken along once more', again.slice(0, 8), []);
  check('2 what the browser keeps of the earlier world is the same, byte for byte', touched, []);
  check('2 the earlier world too', stored(service.libraries.get(OLD)) === oldBytes, true);

  /* -- What several of the next ones need ------------------------------------------------------------------------------------------------- */
  const origin = await M.keep.originOf(moved.layer);
  /** The groups of the new world, how well each is known: here, or there at the same moment. */
  const here = (s) => new Map([...s.world.towers.values()].flatMap((t) => t.groups.map((g) => [g, Math.min(1, s.group(g) ?? 0)])));
  const levels = (s) => [...s.world.towers.keys()].map((t) => s.look(t).level);
  const there = async (s, holder, tab = M) => {
    const learner = new tab.Learner(OLD, holder, null);
    await learner.loadWhole();
    learner.areaSpacing = lib.settings().spacing;
    const before = await tab.progress.stood(lib, learner, cards, clock);
    const { towers } = tab.progress.carriedFrom(before, origin, { tower: (id) => s.world.towers.has(id), group: (id) => s.world.towers.get(id.split('#')[0])?.groups.includes(id) === true });
    return { groups: new Map([...s.world.towers.values()].flatMap((t) => t.groups.map((g) => [g, tab.progress.knownIn(towers[t.id]?.groups[g], clock)]))), levels: [...s.world.towers.keys()].map((t) => towers[t]?.level ?? 0) };
  };
  /** The moment of falling is searched in steps, there and here: equal to a millionth of the time until then. */
  const sameDay = (a, b) => a === b || (a !== null && b !== null && Math.abs(a - b) <= 1000 + Math.abs(a - clock) * 1e-6);
  const apart = (a, b) => { let most = 0; for (const [g, v] of a) most = Math.max(most, Math.abs(v - (b.get(g) ?? 0))); return most < 1e-9 ? 0 : most; };
  const put = (device, id, life) => { const disk = disks.get(device) ?? new Map(); disks.set(device, disk); disk.set(`progress|local:${OLD}:l:${id}`, structuredClone(life)); };
  const byLibrary = (id) => service.batches.filter((b) => b.libraryId === id);
  const taking = async (s) => { await s.brought.look(); const trial = await s.brought.trial(); if (typeof trial === 'string') throw new Error(trial); s.brought.take(trial); await s.quiet(); return trial; };
  const mostKnown = (seed) => { let best = null; for (let k = seed; k < seed + 12; k += 1) { const life = lifeOf(k); if (life.suspended.length === 0 && life.values['~spacing.first'] === undefined && (best === null || life.answers.length > best.answers.length)) best = life; } return best; };

  /* ══ 4. Without an account, and then signed in ═════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const life = mostKnown(500), V2 = await visiting('home', 'guest');
    put('home', 'guest', life);
    let s = await open(V2);
    await taking(s);
    const known = here(s), stood = levels(s), same = await there(s, V2.holder, V2.M);
    check('4 without an account: as there', [apart(known, same.groups), JSON.stringify(stood) === JSON.stringify(same.levels), stood.some((l) => l > 0)], [0, true, true]);
    await s.end();
    const H = await signedIn('home');
    s = await open(H);
    await pause(60);
    check('4 … signed in on the same browser: offered, although only brought progress lies here', s.here > 0, true);
    await s.takeAlong();
    await s.quiet();
    check('4 … taken along into the account: the same', [apart(here(s), known), JSON.stringify(levels(s)) === JSON.stringify(stood), s.here], [0, true, 0]);
    await s.end();
    const P = await signedIn('other');
    s = await open(P);
    check('4 … and on another device of the account', [apart(here(s), known), JSON.stringify(levels(s)) === JSON.stringify(stood)], [0, true]);
    s.brought.back();
    await s.end();
    s = await open(H);
    await s.brought.look();
    check('4 … taken back there: on this one too, and nobody asks again by itself', [Math.max(...here(s).values()), Math.max(...levels(s)), s.brought.asks], [0, 0, false]);
    await s.end();

    /* Only who belongs to the area gets the entry with the names; for everybody else there is a way with ids only, and a later import keeps it. */
    const { handle } = moved.layer.world.data;
    service.as = 'anna';
    await imports(A, NEW, [{ format: 'recreatio/orbis-world', version: 1, part: 'orbis', collection: handle, world: { audience: 'Everybody' } }]);
    const nobody = await visiting('reader', 'reader');
    const outside = await nobody.M.stack.openStack(null, NEW), top = outside.stack.top, way = await nobody.M.origin.originOf(top);
    check('4 a visitor gets the way with ids only, no name from the earlier world', [top.raw.size > 0, [...top.raw.values()].some((e) => e.kind === 'orbis-origin'), Object.keys(way.questions).length > 0, Object.keys(way.groups).length, Object.keys(way.prints).length, /iw\/|Tower|Say it/.test(JSON.stringify(way))], [true, false, true, 0, 0, false]);

    /* Learned there without an account, signed in, and only then into the new world: nothing has to be done in the earlier world first. */
    const alone = mostKnown(560), kept = structuredClone(alone);
    put('later', 'later', alone);
    const L = await signedIn('later');
    s = await open(L);
    await s.brought.look();
    check('4 learned there without an account, then signed in: asked whether it was them', [s.brought.state, s.brought.about.kind], ['offer', 'browser']);
    const seen = await s.brought.trial(), as = await there(s, { kind: 'local', id: 'later' }, L.M);
    s.brought.take(seen);
    await s.quiet();
    await s.sync?.();
    await pause(80);
    const took = here(s);
    check('4 … taken along: as there', [apart(took, as.groups), JSON.stringify(levels(s)) === JSON.stringify(as.levels), s.brought.state], [0, true, 'taken']);
    check('4 … and what this browser keeps of the earlier world is the same', JSON.stringify(disks.get('later').get(`progress|local:${OLD}:l:later`)) === JSON.stringify(kept), true);
    await s.end();
    s = await open(await signedIn('later-2'));
    check('4 … it is in the account', [apart(here(s), took), s.brought.takenAt !== null], [0, true]);
    s.brought.back();
    await s.end();
  }

  /* ══ 3. With an account ════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    service.as = 'anna';
    const life = mostKnown(700), byKey = new Map(cards.map((c) => [c.key, c]));
    const learner = new M.Learner(OLD, anna, { areaId: HOME, intake: null });
    for (const a of life.answers) learner.record(byKey.get(a.key), a.correctness, { via: a.via }, a.at);
    await learner.flush();
    /* What the earlier world still sends by itself is on its way out before anything is compared. */
    for (let n = -1; n !== service.batches.length;) { n = service.batches.length; await pause(400); }
    /* As if the account had never taken anything back. */
    service.batches = service.batches.filter((b) => b.libraryId !== NEW);
    const oldOnes = JSON.stringify(byLibrary(OLD)), before = JSON.stringify(service.batches);
    localStorage.clear();
    let s = await open(A);
    await s.brought.look();
    check('3 whoever learned there is asked', [s.brought.state, s.brought.asks], ['offer', true]);
    const trial = await s.brought.trial();
    await s.quiet();
    if (process.env.SHOW) { const had = new Set(JSON.parse(before).map((b) => b.batchId)); console.log('NEW BATCHES', service.batches.filter((b) => !had.has(b.batchId)).map((b) => [b.kind, b.libraryId === OLD, b.sealed.length])); }
    check('3 the trial writes nothing, here or there', [JSON.stringify(service.batches) === before, Math.max(...here(s).values()), s.brought.state], [true, 0, 'offer']);
    if (process.env.SHOW) console.log(trial.rows.filter((r) => r.before.level !== r.after.level || !sameDay(r.before.falls, r.after.falls) || Math.abs(r.before.share - r.after.share) > 1e-9).map((r) => JSON.stringify(r)));
    check('3 the trial: per tower before and after, the same', [trial.rows.length > 5, trial.partly, trial.rows.filter((r) => r.before.level !== r.after.level || !sameDay(r.before.falls, r.after.falls) || Math.abs(r.before.share - r.after.share) > 1e-9).length, trial.rows.some((r) => r.after.level > 0)], [true, false, 0, true]);
    s.brought.take(trial);
    await s.quiet();
    await s.sync?.();
    await pause(80);
    const known = here(s), stood = levels(s), same = await there(s, anna);
    check('3 taken along: as there', [apart(known, same.groups), JSON.stringify(stood) === JSON.stringify(same.levels), s.brought.state, s.brought.asks], [0, true, 'taken', false]);
    await s.end();
    const news = byLibrary(NEW).filter((b) => !before.includes(b.batchId));
    check('3 one batch of the learner, in their own area, with no key for anybody else', [news.length, news.every((b) => b.areaId === HOME && b.holderRoleId === anna.roleId && (b.keyForArea ?? null) === null && typeof b.keyForHolder === 'string'), news.some((b) => /carried|tower|holds/.test(JSON.stringify(b)))], [1, true, false]);
    check('3 the earlier answers at the service are the same, byte for byte', JSON.stringify(byLibrary(OLD)) === oldOnes, true);

    /* Two devices, each without the other, in the other order of time. */
    const X = await signedIn('x'), Y = await signedIn('y');
    let x = await open(X), y = await open(Y);
    check('3 another device has it without doing anything', [apart(here(x), known), x.brought.state], [0, 'taken']);
    const tx = await x.brought.trial(), ty = await y.brought.trial();
    service.off = true;
    y.brought.take(ty);
    await y.quiet();
    check('3 without a network it is there at once', [apart(here(y), known), JSON.stringify(levels(y)) === JSON.stringify(stood)], [0, true]);
    x.brought.take(tx);
    await x.quiet();
    x.brought.back();
    await x.quiet();
    check('3 … and can be taken back', Math.max(...here(x).values()), 0);
    await y.end();
    await x.end();
    service.off = false;
    x = await open(X); await x.end();
    y = await open(Y); await y.end();
    const states = [];
    for (const who of [X, Y, A, await signedIn('z')]) { const one = await open(who); states.push(JSON.stringify([[...here(one).values()], levels(one), one.brought.takenAt !== null])); await one.end(); }
    check('3 both came to the service: every device says the same', new Set(states).size, 1);

    s = await open(A);
    if (s.brought.takenAt === null) await taking(s);
    check('3 … and once more: as there', [apart(here(s), known), JSON.stringify(levels(s)) === JSON.stringify(stood)], [0, true]);
    /* Learning on there. */
    clock += 5 * DAY;
    const some = life.answers.slice(0, 1).map((a) => byKey.get(a.key)).concat(cards.slice(0, 12));
    for (const card of some) learner.record(card, 1, { via: 'repeat:late' }, clock - 1000);
    await learner.flush();
    await s.brought.look();
    check('3 learned on there since: said, and offered once', [s.brought.state, s.brought.asks], ['newer', true]);
    const old = here(s);
    await taking(s);
    const now3 = await there(s, anna);
    check('3 … taken along: the newer state counts, nothing twice', [apart(here(s), now3.groups), JSON.stringify(levels(s)) === JSON.stringify(now3.levels), [...here(s)].every(([g, v]) => v >= old.get(g) - 1e-9), s.brought.state], [0, true, true, 'taken']);
    /* Learning on here, then once more from there: what was learned here stays. */
    clock += DAY;
    const t1 = [...s.world.towers.keys()][2], run = await s.startTower(t1);
    for (;;) { const turn = await run.next(); if (turn === null) break; await run.answer(turn, { right: 1 }); clock += 20_000; }
    await s.quiet();
    const mine = here(s), lv = s.look(t1).level;
    await taking(s);
    check('3 … after learning here: nothing learned here is lost', [apart(here(s), mine) < 0.001, s.look(t1).level >= lv, lv], [true, true, 3]);
    s.brought.back();
    await s.quiet();
    check('3 … taken back: what was learned here stays', [s.look(t1).level, s.world.towers.get(t1).groups.every((g) => s.group(g) > 0.9), [...s.world.towers.keys()].filter((t) => t !== t1 && s.look(t).level > 0).length === 0 || 'covers'], [3, true, true]);
    await s.end();
  }

  /* ══ 1c. The same learner on two ways: the better of the two, never their sum (days until it is due, not shares cut off at 100 percent) ═══ */
  {
    const D = DAY, T0 = Date.UTC(2026, 0, 1), g = `${NEW}:1#g`, q = `${NEW}:1?1`, at = (d) => T0 + d * D, marks = (list) => list.map(([d, r]) => ({ at: at(d), correctness: r }));
    const seed = (id, list) => { const s = M.stateOf(marks(list)), wrong = list.filter(([, r]) => r < 0.5).at(-1); return { id, at: s.at, interval: s.interval, taken: at(60), real: { best: s.best, q: s.q, lapsed: s.lapsed, wrong: wrong === undefined ? null : at(wrong[0]) } }; };
    const knows = (answers, seeds) => {
      const k = new M.Knowing(() => ({ direct: [g], mistakes: [], reach: [] }));
      for (const [i, [d, r]] of answers.entries()) k.add({ id: `x${i}`, question: q, at: at(d), right: r, place: { way: 'tower' } });
      for (const [i, list] of seeds.entries()) k.sow(g, seed(`s${i}`, list));
      return k;
    };
    const dueIn = (k) => { const { due } = k.dates(g); return due === null ? null : Math.round(((due - T0) / D) * 100) / 100; }, days = (k) => Math.round((k.asked(g).interval / D) * 100) / 100;
    const right = (...list) => list.map((d) => [d, 1]), often = right(0, 2, 4, 6, 8, 10), alone = knows([], [often]);
    check('1 due and interval are the ones of the earlier world', [days(alone), dueIn(alone)], [Math.round(M.stateOf(marks(often)).interval / D * 100) / 100, Math.round((M.stateOf(marks(often)).at + M.stateOf(marks(often)).interval - T0) / D * 100) / 100]);
    check('1 one answer here, repetitions there: due as there, not later', [days(knows(right(1), [often])), dueIn(knows(right(1), [often]))], [days(alone), dueIn(alone)]);
    check('1 the same answers without an account and in the account: due as once', [[often.slice(0, 1), often], [often.slice(0, 3), often], [often, often]].map((two) => [days(knows([], two)), dueIn(knows([], two))]), Array(3).fill([days(alone), dueIn(alone)]));
    const strong = right(0, 1, 5, 20), here1 = knows(strong, []);
    check('1 well known here, asked for the first time there: the interval from here', [days(knows(strong, [right(22)])), dueIn(knows(strong, [right(22)]))], [days(here1), Math.round((22 + days(here1)) * 100) / 100]);
    check('1 a mistake there after it: only what came after the mistake counts', days(knows(strong, [[[21, 0], [22, 1]]])), days(knows([], [[[21, 0], [22, 1]]])));
    check('1 the last answer there was wrong: due at once', [days(knows(strong, [[[22, 0]]])), knows(strong, [[[22, 0]]]).value(g, at(22))], [days(knows([], [[[22, 0]]])), 0]);
    /* Several groups became one: never better than any of them, whenever one looks. */
    const r = seeded(77), group = () => ({ ...(r.next() < 0.8 ? { real: [at(r.next() * 30), (0.1 + r.next() * 60) * D, r.next() * 40 * D, r.next() < 0.7 ? 1 : 0.5 + r.next() * 0.5, 0, 0] } : { extra: [at(r.next() * 30), (1 + r.next() * 60) * D] }), ...(r.next() < 0.3 ? { extra: [at(r.next() * 30), (1 + r.next() * 60) * D] } : {}) });
    let above = 0, lost = 0;
    for (let n = 0; n < 2000; n += 1) {
      const parts = Array.from({ length: 2 + Math.floor(r.next() * 2) }, group), one = M.progress.weakestOf(parts, at(31)), least = (t) => Math.min(...parts.map((p) => M.progress.knownIn(p, t)));
      for (const d of [31, 40, 70, 150, 400]) above = Math.max(above, M.progress.knownIn(one, at(d)) - least(at(d)));
      if (parts.every((p) => p.extra === undefined && p.real[3] === 1)) lost = Math.max(lost, least(at(31)) - M.progress.knownIn(one, at(31)));
    }
    check('1 joined groups: never above the weakest, now and later; now as strong as it', [above < 1e-9 || above, lost < 1e-9 || lost], [true, true]);
    const two = (a, b) => M.progress.weakestOf([{ real: [at(19.99), a * D, 0, 1, 0, 0] }, { real: [at(19.99), b * D, 0, 1, 0, 0] }], at(20)).real[1] / D;
    check('1 … the shorter interval, in whatever order', [two(200, 1), two(1, 200)], [1, 1]);
  }

  /* ══ 1b. Learning on after it, in both worlds the same ════════════════════════════════════════════════════════════════════════════════════ */
  {
    const more = { up: 0, down: 0, looks: 0 }, all = { up: 0, down: 0 };
    /* What another question proves counts here by the shares of Orbis, not by those of the earlier world: only groups that nothing else reaches are compared. */
    const groupOf = new Map(doc.entities.filter((e) => e.kind === 'question').map((e) => [e.ref, e.data.group])), proved = new Set(doc.entities.flatMap((e) => (e.data.covers ?? []).map((q) => groupOf.get(q))));
    const alone = new Set(Object.entries(origin.groups).filter(([k]) => { const name = k.slice(k.indexOf('/') + 1); return !name.startsWith('~') && !proved.has(name); }).map(([, g]) => g));
    check('1 groups that nothing else reaches', alone.size > 10, true);
    for (let n = 1; n <= Math.max(6, LEARNERS / 5); n += 1) {
      clock = START;
      const holder = { kind: 'local', id: `on-${n}` }, who = { M: V.M, ring: null, holder }, r = seeded(9000 + n);
      put('many', holder.id, lifeOf(n * 7));
      let s = await open(who);
      await taking(s);
      const learner = new V.M.Learner(OLD, holder, null);
      await learner.loadWhole();
      learner.areaSpacing = lib.settings().spacing;
      /* The same questions with the same outcome; only groups that nothing else reaches, here or there, can be compared. */
      const byGroup = new Map();
      for (const card of cards) { const to = origin.questions[card.question.split(':')[0]]; if (to !== undefined && card.group !== undefined) byGroup.set(card.group, [...(byGroup.get(card.group) ?? []), { card, to }]); }
      for (let round = 0; round < 3; round += 1) {
        clock += Math.floor((1 + r.next() * 20) * DAY);
        for (const [, list] of byGroup) {
          if (r.next() < 0.5) continue;
          const { card, to } = list[Math.floor(r.next() * list.length)], right = r.next() < 0.8 ? 1 : 0;
          clock += 1000;
          learner.record(card, right, { via: 'repeat:on' }, clock);
          await s.practise(to.split('?')[0], { question: to, content: await s.question(to), seed: 'x', place: { way: 'repeat', at: null }, influence: 0, groups: [] }, right === 1 ? { right: 1 } : { right: 0, key: '9' });
        }
      }
      await s.end();
      await learner.flush();
      for (const day of [0, 20, 60, 150]) {
        const at = clock;
        clock += day * DAY;
        s = await open(who);
        const a = here(s), b = await there(s, holder, V.M);
        for (const [g, v] of a) { for (const one of alone.has(g) ? [all, more] : [all]) { one.up = Math.max(one.up, v - b.groups.get(g)); one.down = Math.max(one.down, b.groups.get(g) - v); } if (alone.has(g)) more.looks += 1; }
        await s.end();
        clock = at;
      }
    }
    clock = START;
    console.log(`     learning on in both, ${more.looks} looks: better by at most ${more.up.toFixed(6)}, worse by at most ${more.down.toFixed(6)}; also where something else proves it: ${all.up.toFixed(2)}, ${all.down.toFixed(2)}`);
    check('1 the next answer steps on from what was brought, as it would have there', [more.up < 1e-6, more.down < 1e-6], [true, true]);
  }

  /* ══ 4b. With a personal link ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    localStorage.clear();
    const token = 'tok', link = await kit.newSeat(token, 'Ida Invented'), S = await visiting('seat'), life = mostKnown(900), byKey = new Map(cards.map((c) => [c.key, c]));
    link.hold(S.M);
    /* As a page of the earlier world does it: there the person of the link records as themselves. */
    const holder = await S.M.holderOfKeptSeat(token);
    const learner = new S.M.Learner(OLD, holder, { areaId: PUBLIC, intake: null });
    for (const a of life.answers) learner.record(byKey.get(a.key), a.correctness, { via: a.via }, a.at);
    /* The map keeps a picture of the towers. */
    const eff = S.M.effectiveWorldFor(lib, learner), input = S.M.inputOnce(lib, cards, []), w = S.M.worldOnce(input);
    const beside = S.M.gatherBeside(lib, learner, null);
    await beside.ready;
    const { model, state } = S.M.learnerModel(lib, { world: w, lines: S.M.linesOnce(w, input, 'self') }, cards, learner, eff, clock);
    await new S.M.PictureKeeper().look({ lib, learner, beside: S.M.besideOf(learner), world: model, state, part: false, now: clock });
    beside.stop();
    await learner.sendPositions?.();
    await learner.flush();
    /* Nobody hands the learner in: the session finds them, although the world is public and opens without the link. */
    const who = { M: S.M, ring: null };
    let s = await open(who);
    check('4 a public world, a held link that learned in the earlier one: the learner is the person of the link', [s.learner.holder.kind, s.learner.holder.seatId], ['seat', holder.seatId]);
    await s.brought.look();
    check('4 … and is asked under their name', [s.brought.asks, s.brought.about.kind, s.brought.linkName, s.brought.byLink], [true, 'me', 'Ida Invented', true]);
    const trial = await taking(s);
    const same = await there(s, holder, S.M), known = here(s), stood = levels(s);
    check('4 with a personal link: as there', [trial.partly, apart(known, same.groups), JSON.stringify(stood) === JSON.stringify(same.levels), stood.some((l) => l > 0)], [false, 0, true, true]);
    await s.end();
    check('4 … nothing of it lies open in this browser', [...disks.get('seat').keys()].filter((k) => k.includes(NEW) && /local|:l:/.test(k)), []);
    const batch = byLibrary(NEW).filter((b) => b.holderSeatId === holder.seatId);
    check('4 … sealed for the link alone', [batch.length > 0, batch.every((b) => (b.keyForArea ?? null) === null)], [true, true]);
    const S2 = await visiting('seat2');
    s = await open({ M: S2.M, ring: null });
    check('4 … and on another device with the same link', [apart(here(s), known), JSON.stringify(levels(s)) === JSON.stringify(stood)], [0, true]);
    s.brought.back();
    await s.end();

    /* The same person signs in to an account in the browser that holds the link. */
    const others = service.batches;
    service.batches = others.filter((b) => b.holderRoleId === undefined);
    const own = await signedIn('seat-account');
    s = await open(own);
    await s.brought.look();
    check('4 with a personal link, then an account: asked by name whether it was them', [s.brought.state, s.brought.about.kind, s.brought.about.name], ['offer', 'link', 'Ida Invented']);
    s.brought.take(await s.brought.trial());
    await s.quiet();
    check('4 … taken along: as there', [apart(here(s), known), JSON.stringify(levels(s)) === JSON.stringify(stood), s.brought.state], [0, true, 'taken']);
    await s.end();
    service.batches = others.filter((b) => b.holderRoleId === undefined);

    /* Somebody else learned in this browser, too. One of them does not stand in the way of the other. */
    put('several', 'guest', mostKnown(930));
    const V3 = await signedIn('several');
    s = await open(V3);
    await s.brought.look();
    check('4 two others learned here: both to choose from', [s.brought.choices.map((c) => [c.kind, c.state]), s.brought.about.kind], [[['browser', 'offer'], ['link', 'offer']], 'browser']);
    s.brought.notMe();
    check('4 that was not me: the other one is asked about', [s.brought.choices.map((c) => c.kind), s.brought.asks, s.brought.about.kind, s.brought.notMine], [['link'], true, 'link', 1]);
    s.brought.notMe();
    check('4 … neither: nobody asks any more', [s.brought.asks, s.brought.state, s.brought.choices.length], [false, 'nothing', 0]);
    await s.end();
    s = await open(V3);
    await s.brought.look();
    check('4 … also the next time', [s.brought.asks, s.brought.notMine], [false, 2]);
    s.brought.mineAfterAll();
    await s.brought.look();
    s.brought.choose(s.brought.choices.find((c) => c.kind === 'link').line);
    const chosen = await s.brought.trial();
    check('4 said by mistake: back, and the chosen one is compared', [s.brought.choices.length, chosen.record.line, s.brought.about.takenAt], [2, `s:${holder.seatId}`, null]);
    s.brought.take(chosen);
    check('4 … taken along, and the other can still be', [s.brought.choices.map((c) => [c.kind, c.state])], [[['browser', 'offer'], ['link', 'taken']]]);
    await s.quiet();
    await s.end();
    service.batches = others;

    /* Not them: the learner of this browser is somebody else, and stays apart. */
    service.as = null;
    s = await open({ M: (await visiting('seat')).M, ring: null });
    check('4 the person of the link says it was not them: the world has to be opened anew', [s.learner.holder.kind, s.brought.notMe()], ['seat', true]);
    await s.end();
    s = await open({ M: (await visiting('seat')).M, ring: null });
    await s.brought.look();
    check('4 … then nobody is known here, and the link is not offered in the open place', [s.learner.holder.kind, s.brought.state, s.brought.choices.length], ['local', 'nothing', 0]);
    check('4 … said by mistake: the next opening is theirs again', [s.brought.notMine, s.brought.mineAfterAll()], [1, true]);
    await s.end();
    s = await open({ M: (await visiting('seat')).M, ring: null });
    check('4 … and it is', s.learner.holder.kind, 'seat');
    await s.end();

    /* The same one as last time, or nobody: never quietly the open place, only because something fails. */
    {
      const usual = globalThis.fetch, bare = async (M) => M.session.openSession(null, NEW, { now, random: seeded(7) });
      const seats = (what) => { globalThis.fetch = (input, init) => (new URL(String(input)).pathname.startsWith('/seat/') ? what() : usual(input, init)); };
      const failing = () => Promise.resolve(new Response('{"error":"busy"}', { status: 503, headers: { 'Content-Type': 'application/json' } }));
      seats(failing);
      const { M: R } = await visiting('seat-r');
      let got = await bare(R);
      check('4 the link cannot be read now: who learned here last is not taken for somebody else', [got.trouble?.again, got.session === undefined], [true, true]);
      globalThis.fetch = usual;
      got = await bare(R);
      check('4 … and the same page tries again with success', [got.session?.learner.holder.seatId, got.session?.byLink], [holder.seatId, { name: 'Ida Invented' }]);
      got.session?.close();
      seats(() => new Promise(() => undefined));
      let from = performance.now();
      got = await bare((await visiting('seat-r')).M);
      const waited = performance.now() - from;
      localStorage.removeItem(`recreatio.orbis.learner:${NEW}`);
      from = performance.now();
      const other = await bare((await visiting('seat-r')).M);
      check('4 … an answer that never comes: the world does not wait for it without end, and says so, whether somebody learned here before or not', [got.trouble?.again, waited < 16_000, other.trouble?.again, other.session === undefined, performance.now() - from < 16_000], [true, true, true, true, true]);
      other.session?.close();
      globalThis.fetch = usual;

      /* What the open place holds is not for a link to take. */
      const L = await visiting('seat-l', 'guest'), alone7 = await open(L), run7 = await alone7.startTower([...alone7.world.towers.keys()][0]);
      await run7.answer(await run7.next(), { right: 1 });
      await alone7.end();
      got = await bare((await visiting('seat-l')).M);
      await got.session.quiet();
      await pause(60);
      const offered = got.session.here;
      await got.session.takeAlong();
      check('4 what lies in the open place is not offered to the person of a link, and never taken', [got.session.learner.holder.kind, offered, (await L.M.learner.learnedHere()).map((x) => x.answers)], ['seat', 0, [1]]);
      await got.session.brought.look();
      got.session.close();
      await pause(60);
      /* Two links that both learned there. */
      const second = await kit.newSeat('tok2', 'Uma Invented');
      second.hold(R);
      const { M: B } = await visiting('seat-b'), theirs = await B.holderOfKeptSeat('tok2'), learner2 = new B.Learner(OLD, theirs, { areaId: PUBLIC, intake: null });
      localStorage.setItem(`recreatio.orbis.carry-none:${OLD}:s:${theirs.seatId}`, String(clock));
      learner2.record(cards[0], 1, {}, clock - DAY);
      await learner2.flush();
      check('4 the first answer in the earlier world takes "nothing there" back at once', localStorage.getItem(`recreatio.orbis.carry-none:${OLD}:s:${theirs.seatId}`), null);
      got = await bare(B);
      check('4 … the one who learned here last goes on, without a question', got.session?.learner.holder.seatId, holder.seatId);
      got.session?.close();
      localStorage.removeItem(`recreatio.orbis.learner:${NEW}`);
      got = await bare(B);
      check('4 two people with a link learned: the world asks who it is', got.whose?.map((w) => w.name).sort(), ['Ida Invented', 'Uma Invented']);
      B.whoLearns(NEW, got.whose, got.whose.find((w) => w.name === 'Uma Invented').line);
      got = await bare(B);
      check('4 … and then it is them', [got.session?.learner.holder.seatId, got.session?.byLink], [second.seatId, { name: 'Uma Invented' }]);
      got.session.close();
      got = await bare((await visiting('seat-b')).M);
      check('4 … also the next time, without a question', got.session?.learner.holder.seatId, second.seatId);
      got.session.notMe();
      got.session.close();
      got = await bare(B);
      check('4 … that is not me: the other one, the question is answered', got.session?.learner.holder.seatId, holder.seatId);
      got.session.notMe();
      got.session.close();
      got = await bare(B);
      check('4 … neither of them: the open place', [got.session?.learner.holder.kind, got.session?.byLink], ['local', null]);
      got.session?.close();
    }
    localStorage.clear();

    /* A link that never learned: opening a world makes nothing at the service, also where it is the only way in. */
    const fresh = await kit.newSeat('fresh', 'Otto Invented', [PUBLIC]), F = await visiting('fresh');
    fresh.hold(F.M);
    s = await open({ M: F.M, ring: null });
    await s.brought.look();
    /* 2026-12-30 (D92): the link was given for this world, so what is learned from now on is kept for its person, also where everybody may read it. */
    check('4 a held link that never learned, a public world it was given for: its person learns, and nothing is made by looking', [s.learner.holder.kind, fresh.made, fresh.identity], ['seat', 0, null]);
    await s.end();
    service.areas.get(PUBLIC).open = false;
    const wrote = service.batches.length;
    s = await open({ M: (await visiting('fresh')).M, ring: null });
    await s.brought.look();
    s.keepPlace('somewhere');
    await pause(60);
    await s.end();
    check('4 … a world only the link reads: its person learns, looking makes nothing', [s.learner.holder.kind, fresh.made, service.batches.length - wrote], ['seat', 0, 0]);
    s = await open({ M: (await visiting('fresh')).M, ring: null });
    const first = await s.startTower([...s.world.towers.keys()][0]), turn = await first.next();
    {
      const usual = globalThis.fetch;
      globalThis.fetch = (input, init) => (new URL(String(input)).pathname.endsWith('/identity') ? Promise.resolve(new Response('{"error":"busy"}', { status: 503, headers: { 'Content-Type': 'application/json' } })) : usual(input, init));
      await first.answer(turn, { right: 1 });
      await s.learner.flush();
      check('4 … the service is busy with the very first answer: it is still there to be sent', [s.learner.unsent, fresh.made], [1, 0]);
      globalThis.fetch = usual;
    }
    await s.learner.flush();
    const kept4 = here(s);
    await s.end();
    check('4 … with the first answer it is made once, and the answer arrives', [fresh.made, service.batches.filter((b) => b.holderSeatId === fresh.seatId && b.kind === 'answers').length], [1, 1]);
    s = await open({ M: (await visiting('fresh-2')).M, ring: null });
    check('4 … and is there on another device with the link', [apart(here(s), kept4), Math.max(...kept4.values()) > 0.9], [0, true]);
    await s.end();
    service.areas.get(PUBLIC).open = true;
    localStorage.clear();

    /* ══ 5. The earlier world cannot be opened any more ═════════════════════════════════════════════════════════════════════════════════════════ */
    const gone = service.libraries.get(OLD);
    service.libraries.delete(OLD);
    const S3 = await visiting('seat3');
    s = await open({ M: S3.M, ring: null, holder });
    await s.brought.look();
    const partly = await s.brought.trial();
    s.brought.take(partly);
    await s.quiet();
    const now5 = here(s), better = [...now5].filter(([g, v]) => v > known.get(g) + 1e-9).length;
    check('5 the earlier world is closed: from the answers alone, never better than it was, and it says so', [partly.partly, better, [...now5.values()].filter((v) => v > 0.1).length > 5], [true, 0, true]);
    check('5 … every tower that stood keeps standing', levels(s).map((l, i) => (stood[i] > 0) === (l > 0)).every(Boolean), true);
    await s.end();
    put('closed', 'left', mostKnown(950));
    const L = await visiting('closed', 'left');
    s = await open(L);
    await s.brought.look();
    const asLocal = await s.brought.trial();
    check('5 … without an account too', [s.brought.state, asLocal.partly, asLocal.rows.length > 3], ['offer', true, true]);
    await s.end();
    service.libraries.set(OLD, gone);
  }

  /* ══ 6. What stays, and nobody is troubled ═════════════════════════════════════════════════════════════════════════════════════════════════════ */
  {
    const N = await visiting('nobody', 'new');
    let s = await open(N);
    await s.brought.look();
    check('6 whoever learned nothing there: nothing is shown', [s.brought.state, s.brought.asks], ['nothing', false]);
    await s.end();
    put('stays', 'all', { answers: cards.map((card, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, key: card.key, question: card.question, direction: card.direction, fingerprint: card.fingerprint, at: clock - DAY + i * 1000, correctness: 1, via: 'review' })) });
    const W = await visiting('stays', 'all');
    s = await open(W);
    await s.brought.look();
    const { stays, rows } = await s.brought.trial();
    check('6 a tower that is not in the new world is named', stays.towers, ['Tower 20']);
    const ids = Object.fromEntries([['t', { label: 'Here', level: 0, holds: null, groups: ['a', 'b', 'c'] }]]), least = { real: [clock - 9000 * DAY, DAY, 0, 1, 0, 0] }, well = { real: [clock, DAY, 0, 1, 0, 0] };
    const left = W.M.progress.carriedFrom({ from: 'world', at: clock, towers: new Map(Object.entries(ids)), groups: new Map([['a', { label: 'A', held: well }], ['b', { label: 'B', held: least }], ['c', { label: '', held: well }]]), spacing: null, seen: { count: 3, last: 0 }, aside: 0, whole: true, lost: 4 }, { towers: { t: 'x:1' }, groups: {}, questions: {} }, { tower: () => true, group: () => false }).stays;
    check('6 hardly known, without a name, or without a counterpart: counted, never as an id', [left.groups, left.rest], [[{ tower: 'Here', name: 'A' }], 6]);
    check('6 groups without a place are named with their tower', [stays.groups.length > 0, stays.groups.every((g) => g.tower !== '' && g.name !== '')], [true, true]);
    if (process.env.SHOW) console.log(stays, cards.filter((c) => /Say it/.test(JSON.stringify(c))).map((c) => [c.group, origin.questions[c.question]]), Object.keys(origin.groups).filter((k) => /g(3|10|17)-1/.test(k)));
    s.brought.putOff();
    check('6 later: not asked again, still there to be found', [s.brought.asks, s.brought.state, rows.every((r) => r.after.level > 0)], [false, 'offer', true]);
    await s.end();
    s = await open(W);
    await s.brought.look();
    check('6 … also the next time', [s.brought.asks, s.brought.state], [false, 'offer']);
    await s.end();
    service.as = 'anna';
    const plainWorld = await A.M.layer.createLayer(A.ring, PUBLIC, { handle: 'plain', title: 'Plain', language: 'en', audience: '', viewpoint: '' });
    await imports(A, plainWorld, [{ format: 'recreatio/orbis-world', version: 1, part: 'orbis', collection: 'plain', world: { title: 'Plain', language: 'en', audience: 'x', viewpoint: 'y' }, regions: [{ name: 'only', in: null, title: 'Only', question: '?' }] }]);
    s = await open(A, plainWorld);
    check('6 a world that came from nowhere has nothing of this', s.brought, null);
    await s.end();
  }
  /* ══ 7. Somebody still has the older program open ═══════════════════════════════════════════════════════════════════════════════════════ */
  if (process.env.OLDER) {
    const older = await kit.versionOf(process.env.OLDER.replace(/\\/g, '/').replace(/\/*$/, '/'));
    const learns = async (s) => {
      const run = await s.startTower([...s.world.towers.keys()][1]), turn = await run.next();
      if (turn !== null) await run.answer(turn, { right: 1 });
      return turn === null ? 0 : 1;
    };
    for (const kind of ['with an account', 'without an account']) {
      const own = kind === 'with an account';
      if (!own) put('older', 'older', mostKnown(900));
      const now7 = async (device) => (own ? signedIn(device) : visiting('older', 'older'));
      let s = await open(await now7('older'));
      if (s.brought.takenAt === null) await taking(s);
      const known = here(s), stood = levels(s), count = service.batches.length;
      check(`7 ${kind}: something was taken along`, Math.max(...known.values()) > 0, true);
      await s.end();
      s = await open(own ? await signedIn('older', older) : await visiting('older', 'older', older));
      const less = [...known].every(([g, v]) => Math.min(1, s.group(g) ?? 0) <= v + 1e-9), did = await learns(s);
      check(`7 ${kind}: the older program opens the world, shows less, never more, and goes on`, [less, did], [true, 1]);
      await s.quiet();
      await s.end();
      for (const device of own ? ['older', 'older-2'] : ['older']) {
        s = await open(await now7(device));
        const after = here(s);
        check(`7 ${kind}: afterwards everything is there again (${device})`, [[...known].every(([g, v]) => after.get(g) >= v - 1e-6), levels(s).every((l, i) => l >= stood[i]), own ? service.batches.length > count : true], [true, true, true]);
        await s.end();
      }
    }
  }
  check('  the earlier world was never written', stored(service.libraries.get(OLD)) === oldBytes, true);
  void wrongFalls;
} finally { await tidy(); }
console.log(`\n${score.passed} ok, ${score.failed} failed`);
process.exit(score.failed === 0 ? 0 : 1);
