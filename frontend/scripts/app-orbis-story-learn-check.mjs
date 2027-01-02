/**
 * 2027-01-02 — A STORY OF ORBIS FOR A LEARNER (`orbis/run/stories.ts`) over the real store, the real seals, the real import of a ZIP and a made-up
 * service (`orbis-session-kit.mjs`).
 *
 *   1  a ZIP with a branching story and one MP3 per slide → saved → taken out as a ZIP → into an empty world: the same sounds, byte for byte
 *   2  walking: what should be known, the choice and the guess leave no answer, a question leaves one
 *   3  the answer counts for knowing and comes back for repetition, but does not win its tower in that moment
 *   4  going on where one was: the same device, another device, with the second of the sound; two devices at once
 *   5  again from the beginning; the story changed or gone; a place without a network
 *   6  a world without stories, and what was learned before, stay as they were
 *
 *   node scripts/app-orbis-story-learn-check.mjs
 */
globalThis.__orbisKitMore = (app) => `
export { unzip, zipOf } from '${app}orbis/import/zip';
export { bytesOf } from '${app}orbis/store/media';
export { exampleWorld, exampleRegion, exampleTower, exampleStory } from '${app}orbis/import/example';
export { go, begin, stepOf, optionsOf } from '${app}orbis/content/story';
export { zipStore } from '${app}phone/zipStore';
`;
const { check, DAY, HOME, score, seeded, service, signedIn, tidy } = await import('./orbis-session-kit.mjs');

let clock = Date.now() - 200 * DAY;
const now = () => clock;
const closing = [];
const open = async (who, library) => {
  service.as = 'anna';
  const got = await who.M.session.openSession(who.ring, library, { holder: who.holder, now, random: seeded(3) });
  if ('trouble' in got) throw new Error(JSON.stringify(got.trouble));
  closing.push(got.session);
  await got.session.quiet();
  return got.session;
};
const mp3 = (n, size) => new Blob([new Uint8Array([0xff, 0xfb, 0x90, n, ...new Uint8Array(size).map((_, i) => (i * 13 + n) % 251)])], { type: 'audio/mpeg' });
const plain = async (blob) => [...new Uint8Array(await blob.arrayBuffer())].join();
const json = (x) => new Blob([JSON.stringify(x)]);
/** An import of a ZIP, as the page of an author does it. */
const takeIn = async ({ M, ring }, library, zip) => {
  const { texts, media } = await M.unzip(zip), { stack } = await M.stack.openStack(ring, library);
  const p = await M.plan(texts.map((x) => x.text), M.planState(stack, new M.stack.Contents(stack)), { media });
  if (p.errors.length > 0) throw new Error(JSON.stringify(p.errors));
  if (p.change === null) return { p, layer: stack.top };
  const saved = await M.save.commit(stack.top, p.change);
  if (!saved.ok) throw new Error(JSON.stringify(saved));
  return { p, layer: saved.layer };
};
const takeOut = async ({ M, ring }, library) => {
  const { stack } = await M.stack.openStack(ring, library);
  return M.zipOf(M.planState(stack, new M.stack.Contents(stack)), async (file, mime) => { const got = await M.bytesOf(stack.top.access, file); return got instanceof Uint8Array ? new Blob([got], { type: mime }) : null; });
};

try {
  const A = await signedIn('pc'), { M } = A;
  const world = async (handle) => M.layer.createLayer(A.ring, HOME, { handle, title: handle, language: 'en', audience: '', viewpoint: '' });
  const library = await world('motion'), copy = await world('motion');
  const story = M.exampleStory();
  /* One MP3 for each slide: also for those the example leaves silent. */
  const files = { 'media/rink.mp3': mp3(1, 40_000), 'media/rink.png': new Blob([new Uint8Array([137, 80, 78, 71, 9])]) };
  for (const s of story.stories[0].steps) if (s.text !== undefined) { s.audio = `media/step-${s.name}.mp3`; files[s.audio] = mp3(Object.keys(files).length + 10, 1000 + s.name.length * 300); }
  story.stories[0].steps.find((s) => s.name === 'guess').predict = true;
  const pack = (docs, media) => M.zipStore([...Object.entries(docs).map(([name, d]) => ({ name, blob: json(d) })), ...Object.entries(media).map(([name, blob]) => ({ name, blob }))]);

  /* -- 1. The ZIP ------------------------------------------------------------------------------------------------------ */
  const towers = { 'world.json': M.exampleWorld(), 'regions/newton.json': M.exampleRegion(), 'towers/inertia.json': M.exampleTower() };
  await takeIn(A, library, await pack(towers, {}));
  const before = service.libraries.get(library).entries.size;
  const first = await takeIn(A, library, await pack({ 'stories.json': story }, files));
  check('1 a ZIP with a story and a sound for each slide', [first.p.warnings.map((w) => w.code), first.layer.stories.size, service.libraries.get(library).entries.size - before > 0], [[], 1, true]);
  const out = await takeOut(A, library);
  const there = await takeIn(A, copy, out.zip), back = await M.unzip((await takeOut(A, copy)).zip);
  check('1 … out and into an empty world: nothing is missing', [out.missing, there.layer.stories.size, back.media.size], [[], 1, Object.keys(files).length]);
  check('1 … and out of that again: every sound byte for byte', await Promise.all(Object.entries(files).map(async ([path, blob]) => (back.media.has(path) ? await plain(back.media.get(path)) === await plain(blob) : path))), Object.keys(files).map(() => true));
  check('1 … the same ZIP again changes nothing', (await takeIn(A, copy, out.zip)).p.empty, true);
  check('1 … the service sees no name and no word of it', JSON.stringify([...service.libraries.get(copy).entries.values()]).match(/night-rink|Grandfather|audio\/mpeg/g), null);

  /* -- 2. Walking ------------------------------------------------------------------------------------------------------- */
  const s = await open(A, library);
  const id = Object.fromEntries([...s.world.towers].map(([k, t]) => [t.name, k])), region = [...s.world.regions.keys()].find((r) => s.world.regions.get(r).name === 'newton');
  const card = () => s.stories.list[0], sid = card().story.id;
  check('2 it stands at its region and its tower, and is new', [s.stories.at('region', region).length, s.stories.at('tower', id.inertia).length, card().is], [1, 1, 'new']);
  check('2 it says what one should know before, and locks nothing', s.stories.missing(card().story), [id.friction]);
  const o = await s.stories.open(sid);
  let w = o.from.walk;
  const step = () => M.stepOf(o.file, w.at);
  const on = (exit, story_ = o) => { w = M.go(story_.file, w, exit, story_.facts); story_.keep(w); };
  check('2 it begins at the beginning, every slide has its sound', [w.at, o.from.second, o.file.steps.filter((x) => x.text !== undefined).every((x) => o.medium(x.audio) !== undefined)], ['rink', 0, true]);
  on('next'); on('next');
  check('2 on the way: begun', [w.at, card().is], ['ask-probe', 'open']);
  const turn = await o.turn(step());
  check('2 the question is the one of the tower', [turn.content.name, turn.place], ['no-force', { way: 'path', at: id.inertia, story: sid }]);

  /* -- 3. What an answer counts for -------------------------------------------------------------------------------------- */
  const got = await o.give(turn, { right: 1 });
  check('3 the answer makes its group known and wins nothing', [got.groups.every((g) => g.after > 0.9), got.won, s.look(id.inertia).level, got.answer.place], [true, [], 0, { way: 'path', at: id.inertia, story: sid }]);
  on('right'); on('next');
  check('3 the choice: nobody grades it', [w.at, M.optionsOf(step(), w, o.facts).map((x) => x.option.name)], ['what-now', ['wait', 'rough']]);
  on('wait'); on('next');
  check('3 … the way taken is crossed out, the other one leads on', M.optionsOf(step(), w, o.facts).map((x) => x.done), [true, false]);
  on('rough');
  const guess = await o.turn(step());
  check('3 a guess is the question of a tower too', [w.at, guess.content.name], ['guess', 'sledge']);
  on('wrong');
  check('3 a guess leaves no answer behind', s.group(guess.groups?.[0]?.id ?? guess.groups[0]) ?? 0, 0);
  check('3 the branch over the value that was added', w.at, 'long-night');
  const sure = [...new Set(got.groups.map((g) => g.id))];

  /* -- 4. Going on ------------------------------------------------------------------------------------------------------- */
  clock += 30_000;
  o.keep(w, 7.5);
  await s.end();
  {
    const again = await open(A, library), x = await again.stories.open(sid);
    check('4 the same device: the same step, the same second', [x.from.walk.at, x.from.walk.way.length, x.from.second, x.from.walk.values], ['long-night', w.way.length, 7.5, { patience: 1, rough: true }]);
    await again.end();
  }
  const B = await signedIn('phone');
  {
    const phone = await open(B, library), x = await phone.stories.open(sid);
    check('4 another device: there too, and what was known is known', [x.from.walk.at, x.from.second, sure.every((g) => phone.group(g) > 0.9)], ['long-night', 7.5, true]);
    clock += 60_000;
    let v = x.from.walk;
    for (let n = 0; n < 5 && v.at !== null; n += 1) { v = B.M.go(x.file, v, 'next', x.facts); x.keep(v); }
    check('4 to the end there', [v.at, phone.stories.list[0].is], [null, 'done']);
    await phone.end();
  }
  {
    const pc = await open(A, library);
    check('4 the end is known here as well', pc.stories.list[0].is, 'done');
    /* -- 5. Again ------------------------------------------------------------------------------------------------------ */
    const x = await pc.stories.open(sid);
    check('5 once more: from the beginning', [x.from.walk.at, x.from.walk.way, x.from.second], ['rink', [], 0]);
    clock += 1000;
    x.keep(x.from.walk);
    check('5 merely opened again: it stays told', pc.stories.list[0].is, 'done');
    const v = M.go(x.file, x.from.walk, 'next', x.facts);
    x.keep(v);
    check('5 … and a step further: begun', pc.stories.list[0].is, 'open');
    const later = [];
    for (let day = 1; day <= 120 && later.length === 0; day += 1) { clock += DAY; if (await pc.countRepeat(id.inertia, 'tower') > 0) later.push(day); }
    check('5 after a while the question of the story comes back for repetition', later.length, 1);
    await pc.end();
  }
  /* The step one stood on is gone. */
  await takeIn(A, library, await pack({ 'stories.json': { ...story, stories: [{ name: 'night-rink', steps: [{ name: 'rink', next: 'ask-probe' }], remove: { steps: ['lena'] } }] } }, {}));
  {
    const pc = await open(A, library), x = await pc.stories.open(sid);
    check('5 the story has become another one: one stands where the way still fits, and its sounds are there', [x.from.walk.at, x.from.second, typeof await x.url(x.medium('rink-noise'))], ['ask-probe', 0, 'string']);
    await pc.end();
  }
  {
    const C = await signedIn('tablet'), pc = await open(C, library), x = await pc.stories.open(sid);
    service.off = true;
    const far = x.file.steps.find((y) => y.name === 'end-slide');
    check('5 without a network a sound that was never here says so, and the story goes on', [await x.url(x.medium(far.audio)).then(() => 'there', () => 'not there'), C.M.go(x.file, x.from.walk, 'right', x.facts).at], ['not there', 'yes']);
    service.off = false;
    await pc.end();
  }
  await takeIn(A, library, await pack({ 'stories.json': { ...story, stories: undefined, remove: { stories: ['night-rink'] } } }, {}));
  {
    const pc = await open(A, library);
    check('5 the story is gone: what was learned in it stays', [pc.stories?.list ?? [], sure.every((g) => pc.group(g) > 0)], [[], true]);
    /* -- 6. As before ------------------------------------------------------------------------------------------------- */
    check('6 a world without stories has nothing of them', pc.stories, undefined);
    await pc.end();
  }

} catch (e) { score.failed += 1; console.error(e); }
for (const one of closing) { try { one.close(); } catch { /* closed already */ } }
await tidy();
console.log(`${score.failed === 0 ? 'Orbis stories for a learner: all' : 'FAILED:'} ${score.passed} ok${score.failed === 0 ? '' : `, ${score.failed} failed`}`);
process.exit(score.failed === 0 ? 0 : 1);
