/**
 * 2027-01-02 — SOUNDS ON SLIDES AND QUESTIONS, AND "ASK ME IN THREE HOURS" (`orbis/run/later.ts`), over the real store, the real seals, the real import
 * of a ZIP and a made-up service (`orbis-session-kit.mjs`).
 *
 *   1  a ZIP with sounds on a slide, an entrance, a bridge and questions → saved → out → into an empty world: the same sounds; again: nothing changes
 *   2  parts alone: another text keeps its sound, new words, a new path, null; wrong files; a sound that is still missing
 *   3  a question whose sound is missing is not asked; one that is only read aloud is
 *   4  passing over in a tower: no answer, another question of the same group, not again for three hours, then again
 *   5  on this device only: another one asks at once; after loading anew it still holds; the service has nothing of it
 *   6  "I can't listen now": everything that needs hearing, and nothing else; asking now after all
 *   7  the arena, a repetition and its number, practice, the tree, a story
 *
 *   node scripts/app-orbis-sound-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export { unzip, zipOf } from '${app}orbis/import/zip';
export { bytesOf } from '${app}orbis/store/media';
export { exampleWorld, exampleRegion, exampleTower } from '${app}orbis/import/example';
export { needsEar } from '${app}orbis/content/content';
export { LATER_MS } from '${app}orbis/run/later';
export { stepOf } from '${app}orbis/content/story';
export { zipStore } from '${app}phone/zipStore';
`;
const { check, DAY, disks, HOME, score, seeded, service, signedIn, tidy } = await import('./orbis-session-kit.mjs');

const HOUR = 3_600_000;
let clock = Date.now() - 200 * DAY;
const now = () => clock;
const closing = [];
const open = async (who, library) => {
  service.as = 'anna';
  const got = await who.M.session.openSession(who.ring, library, { holder: who.holder, now, random: seeded(5) });
  if ('trouble' in got) throw new Error(JSON.stringify(got.trouble));
  closing.push(got.session);
  await got.session.quiet();
  return got.session;
};
const mp3 = (n, size = 900) => new Blob([new Uint8Array([0xff, 0xfb, 0x90, n, ...new Uint8Array(size).map((_, i) => (i * 11 + n) % 249)])], { type: 'audio/mpeg' });
const plain = async (blob) => [...new Uint8Array(await blob.arrayBuffer())].join();
const json = (x) => new Blob([JSON.stringify(x)]);
const planned = async ({ M, ring }, library, zip) => {
  const { texts, media } = await M.unzip(zip), { stack } = await M.stack.openStack(ring, library);
  return { stack, p: await M.plan(texts.map((x) => x.text), M.planState(stack, new M.stack.Contents(stack)), { media }) };
};
const takeIn = async (who, library, zip) => {
  const { stack, p } = await planned(who, library, zip);
  if (p.errors.length > 0) throw new Error(JSON.stringify(p.errors));
  if (p.change !== null) { const saved = await who.M.save.commit(stack.top, p.change); if (!saved.ok) throw new Error(JSON.stringify(saved)); }
  return p;
};
const takeOut = async ({ M, ring }, library) => {
  const { stack } = await M.stack.openStack(ring, library);
  return M.zipOf(M.planState(stack, new M.stack.Contents(stack)), async (file, mime) => { const got = await M.bytesOf(stack.top.access, file); return got instanceof Uint8Array ? new Blob([got], { type: mime }) : null; });
};
const codes = (list) => list.map((f) => f.code);

try {
  const A = await signedIn('pc'), { M } = A;
  const world = async () => M.layer.createLayer(A.ring, HOME, { handle: 'motion', title: 'Motion', language: 'en', audience: '', viewpoint: '' });
  const library = await world(), copy = await world();
  const pack = (docs, media = {}) => M.zipStore([...docs.map((d, i) => ({ name: `${i}.json`, blob: json(d) })), ...Object.entries(media).map(([name, blob]) => ({ name, blob }))]);
  const head = { format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', region: 'newton' };
  const part = (over) => ({ ...head, tower: { name: 'inertia', ...over } });
  const files = { 'media/law.mp3': mp3(1), 'media/way.mp3': mp3(2), 'media/bridge.mp3': mp3(3), 'media/brakes.mp3': mp3(4), 'media/engine.mp3': mp3(5), 'media/read.mp3': mp3(6) };
  const region = M.exampleRegion(), tower = M.exampleTower();
  tower.tower.slides[0].audio = { package: 'media/law.mp3', words: 'As long as no net force acts …' };
  tower.tower.entrances[0].slides[0].audio = 'media/way.mp3';
  tower.tower.bridges[0].slides[0].audio = 'media/bridge.mp3';
  tower.tower.questions.push(
    { name: 'brakes', groups: ['everyday'], audio: { package: 'media/brakes.mp3', words: 'Brakes, and somebody falling over' }, ask: { form: 'one', prompt: 'What happens in the bus you hear?', options: ['It brakes', 'It stands'], correct: 0 } },
    { name: 'engine', groups: ['law'], audio: 'media/engine.mp3', ask: { form: 'one', prompt: 'Is the engine on?', options: ['yes', 'no'], correct: 1 } });
  region.towers[0].questions[0].audio = { package: 'media/read.mp3', needed: false };

  /* -- 1. The ZIP ------------------------------------------------------------------------------------------------------ */
  const first = await takeIn(A, library, await pack([M.exampleWorld(), region, tower], files));
  check('1 a ZIP with sounds goes in, every file is used', codes(first.warnings).filter((c) => c !== 'libraryOpen' && /sound|media|ear/i.test(c)), []);
  const out = await takeOut(A, library);
  await takeIn(A, copy, out.zip);
  const back = await M.unzip((await takeOut(A, copy)).zip);
  check('1 … out, into an empty world and out again: the same sounds', [out.missing, await Promise.all(Object.entries(files).map(async ([path, blob]) => (back.media.has(path) ? await plain(back.media.get(path)) === await plain(blob) : path)))], [[], Object.keys(files).map(() => true)]);
  check('1 … the same ZIP again changes nothing', (await takeIn(A, copy, out.zip)).empty, true);
  check('1 … nor does the document without its files', (await takeIn(A, library, await pack([tower]))).empty, true);

  /* -- 2. Parts ---------------------------------------------------------------------------------------------------------- */
  const inertiaOf = async (who, lib) => (await M.unzip((await takeOut(who, lib)).zip)).texts.flatMap((x) => JSON.parse(x.text)).flatMap((d) => d.towers ?? (d.tower ? [d.tower] : [])).find((x) => x.name === 'inertia');
  const inertia = async (who = A, lib = copy) => { const s = await open(who, lib); const id = [...s.world.towers].find(([, t]) => t.name === 'inertia')[0]; return { s, id }; };
  const audioOf = async (name) => (await inertiaOf(A, copy)).questions.find((q) => q.name === name).audio;
  await takeIn(A, copy, await pack([part({ questions: [{ name: 'brakes', ask: { form: 'one', prompt: 'What do you hear?', options: ['Brakes', 'Nothing'], correct: 0 } }] })]));
  check('2 another wording keeps the sound', await audioOf('brakes'), { package: 'media/brakes.mp3', words: 'Brakes, and somebody falling over' });
  await takeIn(A, copy, await pack([part({ questions: [{ name: 'brakes', audio: { needed: false, words: null } }] })]));
  check('2 only whether it is needed, and its words away', await audioOf('brakes'), { package: 'media/brakes.mp3', needed: false });
  await takeIn(A, copy, await pack([part({ questions: [{ name: 'brakes', audio: { needed: true } }, { name: 'engine', audio: null }] })]));
  check('2 needed again; null takes one away', [await audioOf('brakes'), await audioOf('engine')], [{ package: 'media/brakes.mp3' }, undefined]);
  const wrong = (await planned(A, copy, await pack([part({ questions: [{ name: 'bus', audio: 'media/bus.png' }], slides: [{ name: 'law', audio: {} }] })], { 'media/bus.png': new Blob([new Uint8Array(4)]) }))).p;
  check('2 a picture is no sound', wrong.errors.map((f) => f.code).sort(), ['mediaKind']);
  const late = (await planned(A, copy, await pack([part({ questions: [{ name: 'bus', audio: 'media/late.mp3' }, { name: 'puck', audio: 'media/later.mp3' }] })]))).p;
  check('2 two that did not come along: one warning with both', [late.errors, late.warnings.filter((f) => f.code === 'soundWaits').map((f) => [f.values.count, f.values.list])], [[], [[2, 'media/late.mp3, media/later.mp3']]]);
  const deaf = (await planned(A, library, await pack([part({ remove: { questions: ['bus', 'puck'] }, questions: [{ name: 'brakes', audio: 'media/brakes.mp3' }] })]))).p;
  check('2 a group that can only be heard is said', deaf.warnings.filter((f) => f.code === 'onlyByEar').length, 1);

  /* -- 3. Missing ------------------------------------------------------------------------------------------------------------ */
  await takeIn(A, copy, await pack([part({ remove: { questions: ['bus', 'puck', 'no-force', 'engine'] }, questions: [{ name: 'brakes', audio: 'media/other.mp3' }, { name: 'aloud', groups: ['law'], audio: { package: 'media/aloud.mp3', needed: false }, ask: { form: 'one', prompt: 'What does a thing at rest do?', options: ['It stays at rest', 'It begins to move'], correct: 0 } }] })]));
  {
    const { s, id } = await inertia(), run = await s.startTower(id), names = [];
    for (let turn = await run.next(); turn !== null; turn = await run.next()) { names.push(turn.content.name); await run.answer(turn, { right: 1 }); }
    check('3 needs a sound that is missing: not asked; only read aloud: asked', names, ['aloud']);
    await s.end();
  }

  /* -- 4. Passing over --------------------------------------------------------------------------------------------------------- */
  const s = await open(A, library), id = Object.fromEntries([...s.world.towers].map(([k, t]) => [t.name, k])), at = s.world.towers.get(id.inertia).region;
  const answers = () => service.batches.filter((b) => b.kind !== 'values' && b.libraryId === library).length;
  /** Everything a run asks, without an answer: each one is passed over. */
  const asked = async (run, some = 40) => { const names = []; for (let n = 0; n < some; n += 1) { const turn = await run.next(); if (turn === null) break; names.push(turn.content.name); run.skip(turn); } return names; };
  const page = await s.page(id.inertia);
  check('4 the slides bring their sounds', [page.slides.map((x) => x.audio?.package), page.bridges[0].slides[0].audio?.package, typeof await s.picture(page.slides.at(-1).audio.file, 'audio/mpeg')], [['media/way.mp3', 'media/law.mp3'], 'media/bridge.mp3', 'string']);
  check('4 nothing is put off at the beginning', s.putOff, null);
  const run = await s.startTower(id.inertia), one = await run.next();
  run.skip(one);
  const two = await run.next();
  check('4 passed over: another question, and that it waits', [two.question === one.question, s.putOff.count, s.putOff.sound, s.putOff.until - clock], [false, 1, false, M.LATER_MS]);
  run.skip(one);
  check('4 the same press twice counts once, and not for the next question', [s.putOff.count, (await run.next()).question], [1, two.question]);
  const more = await asked(run);
  check('4 to the end: each once, nothing is known, won or lost by it', [new Set([one.content.name, ...more]).size === more.length + 1, run.asked, s.look(id.inertia).level, page.groups.every((g) => (s.group(g.id) ?? 0) === 0)], [true, 0, 0, true]);
  check('4 begun anew: nothing is left to ask', await asked(await s.startTower(id.inertia)), []);
  clock += 3 * HOUR - 1000;
  check('4 a moment before three hours: still nothing', await asked(await s.startTower(id.inertia)), []);
  clock += 2000;
  check('4 after three hours: the same questions', [s.putOff, (await (await s.startTower(id.inertia)).next()) !== null], [null, true]);

  /* -- 5. This device ----------------------------------------------------------------------------------------------------------- */
  await asked(await s.startTower(id.inertia));
  await s.end();
  check('5 nobody answered anything, and nothing of it is at the service', answers(), 0);
  const lies = [...disks.get('pc')].filter(([k]) => k.includes('orbis-later:'));
  check('5 on the device it lies sealed', [lies.length, /inertia|asks|\?\d/.test(String(lies[0]?.[1]))], [1, false]);
  const B = await signedIn('phone');
  {
    const pc = await open(A, library), phone = await open(B, library);
    check('5 loaded anew: still put off here; the other device asks at once', [pc.putOff?.count > 0, await asked(await pc.startTower(id.inertia)), phone.putOff, (await (await phone.startTower(id.inertia)).next()) !== null], [true, [], null, true]);
    pc.askNow();
    check('5 asked after all', [pc.putOff, (await (await pc.startTower(id.inertia)).next()) !== null], [null, true]);
    await pc.end(); await phone.end();
    check('5 … and nothing is left of it', [...disks.get('pc').keys()].filter((k) => k.includes('orbis-later:')), []);
  }

  /* -- 6. Not listening ------------------------------------------------------------------------------------------------------------ */
  {
    const pc = await open(A, library), ear = async () => { let found = null; for (let n = 0; n < 30 && found === null; n += 1) { const turn = await (await pc.startTower(id.inertia)).next(); if (M.needsEar(turn.content)) found = turn; } return found; };
    const heard = await ear();
    pc.skip(heard, true);
    const names = new Set();
    for (let n = 0; n < 12; n += 1) { const turn = await (await pc.startTower(id.inertia)).next(); names.add(turn.content.name); }
    check('6 nothing with sound is asked, the others are', [[...names].some((x) => x === 'brakes' || x === 'engine'), names.size > 1, pc.putOff], [false, true, { count: 0, sound: true, until: clock + M.LATER_MS }]);
    const plainOne = await (await pc.startTower(id['steady-motion'])).next();
    check('6 one that is only read aloud is asked', plainOne.content.groups !== null && [...await (async () => { const all = [plainOne.content.name]; const r = await pc.startTower(id['steady-motion']); all.push(...await asked(r)); pc.askNow(); return new Set(all); })()].includes('bike'), true);
    await pc.end();
  }

  /* -- 7. Everywhere ------------------------------------------------------------------------------------------------------------------ */
  {
    const pc = await open(A, library);
    const all = await asked(await pc.startArena(at));
    check('7 the arena: each once, then it is over', [all.length, new Set(all).size], [8, 8]);
    check('7 … and a tower of it has nothing left either', await asked(await pc.startTower(id.friction)), []);
    check('7 practice passes over what is put off', await pc.practiceTurn(id.inertia, page.practice[0]), null);
    pc.askNow();
    const turn = await pc.practiceTurn(id.inertia, page.practice[0]);
    pc.skip(turn);
    check('7 … and can put off itself', await pc.practiceTurn(id.inertia, page.practice[0]), null);
    pc.askNow();
    /* A repetition: everything is known, and a while has passed. */
    const r = await pc.startTower(id.friction), q = await r.next();
    await r.answer(q, { right: 1 });
    clock += 2 * DAY;
    const due = await pc.countRepeat(id.friction, 'tower'), rep = await pc.startRepeat(id.friction, 'tower'), its = await rep.next();
    rep.skip(its);
    check('7 a repetition: passed over, it is over, and its number says so', [due, await rep.next(), await pc.countRepeat(id.friction, 'tower'), rep.asked], [1, null, 0, 0]);
    clock += 3 * HOUR + 1;
    check('7 … three hours later it is due again', await pc.countRepeat(id.friction, 'tower'), 1);
    /* The tree. */
    pc.setGoals([{ kind: 'tower', id: id['steady-motion'] }]);
    const visit = await pc.visit(id['steady-motion']), seen = [];
    let step = await visit.step();
    for (let n = 0; n < 10 && step.do === 'ask'; n += 1) { seen.push(step.turn.content.name); visit.skip(step.turn); step = await visit.step(); }
    check('7 the tree: each passed over once, then on', [seen.sort(), step.do], [['bike', 'which-is-steady'], 'on']);
    check('7 … it does not suggest this tower again', [...(await pc.tree()).nodes.values()].find((x) => x.tower === id['steady-motion']).done, true);
    clock += 3 * HOUR + 1;
    check('7 … until its questions are asked again', [...(await pc.tree()).nodes.values()].find((x) => x.tower === id['steady-motion']).done, false);
    await pc.end();
  }
  {
    await takeIn(A, library, await pack([{ format: 'recreatio/orbis-story', version: 1, part: 'orbis', collection: 'motion', stories: [{ name: 'bus-ride', title: 'A bus ride', towers: ['inertia'], start: 'hear', steps: [{ name: 'hear', question: 'inertia/brakes', next: 'end' }, { name: 'end', type: 'end' }] }] }]));
    const pc = await open(A, library), o = await pc.stories.open(pc.stories.list[0].story.id), step = M.stepOf(o.file, 'hear'), turn = await o.turn(step);
    pc.skip(turn, true);
    pc.skip(turn);
    check('7 a story is told in one piece: it asks its question all the same', [(await o.turn(step))?.content.name, pc.putOff.count, pc.putOff.sound], ['brakes', 1, true]);
    await pc.end();
  }
  check('5 in the end the service has only real answers', service.batches.filter((b) => b.kind !== 'values' && b.libraryId === library).length > 0 && !JSON.stringify(service.batches).includes('later'), true);
} catch (e) { score.failed += 1; console.error(e); }
for (const one of closing) { try { one.close(); } catch { /* closed already */ } }
await tidy();
console.log(`${score.failed === 0 ? 'Orbis, sounds and passing over: all' : 'FAILED:'} ${score.passed} ok${score.failed === 0 ? '' : `, ${score.failed} failed`}`);
process.exit(score.failed === 0 ? 0 : 1);
