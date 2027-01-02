/**
 * 2027-01-02 — SOUNDS AND "ASK ME IN THREE HOURS" ON THE REAL PAGES, in a headless browser (`orbis-page-kit.mjs`):
 *
 *   tower    a slide with a sound: the player is there, silent until pressed, gone with the slide
 *   question played, answered, then its words; passed over; everything with sound passed over; asked now after all
 *   story    its voice waits while the sound of a question plays
 *   author   the tower read: the sounds, and which one is still missing
 *   screens  320 px, three languages, large buttons
 *
 *   node scripts/app-orbis-sound-play-check.mjs [folder for pictures]        (NO_BROWSER=1: skipped)
 */
globalThis.__orbisKitMore = (app) => `
export { unzip } from '${app}orbis/import/zip';
export { exampleWorld, exampleRegion } from '${app}orbis/import/example';
export { zipStore } from '${app}phone/zipStore';
`;
const { check, HOME, mp3, must, playing, service, signedIn, stage } = await import('./orbis-page-kit.mjs');

await playing('Orbis, sounds on the pages', async () => {
  const { M, ring } = await signedIn('tools');
  const library = await M.layer.createLayer(ring, HOME, { handle: 'motion', title: 'Motion', language: 'en', audience: '', viewpoint: '' });
  const json = (d) => new Blob([JSON.stringify(d)]), files = { 'media/echo.mp3': mp3(1, 4), 'media/near.mp3': mp3(2, 4), 'media/voice.mp3': mp3(3, 20) };
  const tower = {
    format: 'recreatio/orbis-tower', version: 1, part: 'orbis', collection: 'motion', region: 'newton',
    tower: {
      name: 'echo', title: 'Echo', minutes: 5, entrances: [{ name: 'start', needs: [] }], groups: [{ name: 'hears', title: 'Hears how near a wall is' }, { name: 'why', title: 'Knows why it echoes' }],
      slides: [{ name: 'hall', text: 'A hall gives the clap back.', audio: { package: 'media/echo.mp3', words: 'A clap, and the clap again' } }, { name: 'room', text: 'A small room does it at once.', audio: 'media/missing.mp3' }],
      questions: [
        { name: 'near', groups: ['hears'], audio: { package: 'media/near.mp3', words: 'Clap, clap' }, ask: { form: 'one', prompt: 'Is the wall near or far?', options: ['near', 'far'], correct: 0 } },
        { name: 'speed', groups: ['why'], ask: { form: 'one', prompt: 'What comes back in an echo?', options: ['the sound', 'the wind'], correct: 0 } }
      ]
    }
  };
  const story = { format: 'recreatio/orbis-story', version: 1, part: 'orbis', collection: 'motion', stories: [{ name: 'hall', title: 'In the hall', towers: ['echo'], start: 'ask', steps: [{ name: 'ask', question: 'echo/near', text: 'Listen.', audio: 'media/voice.mp3', next: 'end-slide' }, { name: 'end-slide', text: 'That was the hall.', next: 'end' }, { name: 'end', type: 'end' }] }] };
  const zip = await M.zipStore([['world.json', json(M.exampleWorld())], ['region.json', json(M.exampleRegion())], ['tower.json', json(tower)], ['story.json', json(story)], ...Object.entries(files)].map(([name, blob]) => ({ name, blob })));
  const { texts, media } = await M.unzip(zip), { stack } = await M.stack.openStack(ring, library);
  const p = await M.plan(texts.map((x) => x.text), M.planState(stack, new M.stack.Contents(stack)), { media });
  must('the world is there, one sound is still missing', [p.errors, p.warnings.filter((w) => w.code === 'soundWaits').map((w) => w.values.list)], [[], ['media/missing.mp3']]);
  await M.save.commit(stack.top, p.change);
  const now = await M.stack.openStack(ring, library), id = [...M.planState(now.stack, new M.stack.Contents(now.stack)).world.towers].find(([, t]) => t.name === 'echo')[0], sid = [...now.stack.top.stories.keys()][0];

  const { b, ev, Q, has, press, at, shot, text } = await stage();
  const answers = () => service.batches.filter((x) => x.kind !== 'values').length;
  const playsNow = () => ev("window.__heard.filter((a) => !a.paused && !a.ended).length");
  const play = async (s) => { await has(`${s} audio`); await ev(`${Q(`${s} audio`)}.play()`); return b.until(`${Q(`${s} audio`)}.currentTime > 0.1`, 5000); };
  const question = (name) => b.until(`${Q('[data-orl-question]')}?.innerText.includes(${JSON.stringify(name)})`, 9000);

  /* ══ A slide ══ */
  await at(`${library}/tower/${id}`);
  await press('[data-orl-main]');
  must('tower: the slide has a player, and it is silent', [await has('[data-orl-slides] [data-orbis-sound="there"] audio[controls]'), await playsNow()], [true, 0]);
  await shot('slide');
  check('tower: pressed, it plays; its words can be opened', [await play('[data-orl-slides]'), (await text('[data-orl-slides] .orbis-sound-words summary'))], [true, 'What is heard, as text']);
  await press('[data-orl-next]');
  check('tower: the next slide: silence, and nothing about a file that is missing', [await b.until("window.__heard.every((a) => a.paused)"), await ev("document.querySelector('[data-orbis-sound]') === null"), (await text()).includes('missing')], [true, true, false]);

  /* ══ A question ══ */
  await at(`${library}/tower/${id}/ask`);
  await has('[data-orl-question]');
  const hears = await ev("document.querySelector('[data-orl-question] audio') !== null || document.querySelector('[data-orbis-sound]') !== null");
  const before = answers();
  await press('[data-orl-later=""]');
  await has('[data-orl-question]');
  check('question: passed over, the other one comes', await b.until(`(${Q('[data-orbis-sound]')} !== null) === ${!hears}`, 9000), true);
  await press('[data-orl-later=""]');
  check('question: both passed over: the end says so and until when', [await has('[data-orl-end] [data-orl-putoff="2"]'), /2 questions are skipped on this device\. Until \d\d:\d\d/.test(await text('[data-orl-putoff]')), answers()], [true, true, before]);
  await shot('put-off');
  await at(`${library}/tower/${id}/ask`);
  check('question: loaded anew, still so', await has('[data-orl-end] [data-orl-putoff="2"]'), true);
  await press('[data-orl-asknow]');
  check('question: asked now: the note goes', await b.until("document.querySelector('[data-orl-putoff]') === null"), true);
  await at(`${library}/tower/${id}/ask`);
  await has('[data-orl-question]');
  if (!(await question('near or far'))) await press('[data-orl-later=""]');
  must('question: the one with a sound: it plays, and its words are not given away', [await question('near or far'), await play('[data-orl-question]'), (await text('[data-orl-question]')).includes('Clap, clap')], [true, true, false]);
  await shot('question');
  await ev("[...document.querySelectorAll('[data-orl-question] .cg-option')].find((e) => e.innerText.includes('far') && !e.innerText.includes('near')).click()");
  check('question: answered, they stand there', await b.until(`${Q('[data-orl-question]')}.innerText.includes('Clap, clap')`), true);
  await shot('answered');

  /* ══ Nothing with sound ══ */
  await at(`${library}/tower/${id}/ask`);
  if (await has('[data-orl-asknow]', 1500)) { await press('[data-orl-asknow]'); await at(`${library}/tower/${id}/ask`); }
  await has('[data-orl-question]');
  if (!(await question('near or far'))) await press('[data-orl-later=""]');
  await question('near or far');
  await press('[data-orl-later="sound"]');
  await b.until(`${Q('[data-orl-question]')} === null || ${Q('[data-orbis-sound]')} === null`);
  if (await ev("document.querySelector('[data-orl-question]') !== null")) await press('[data-orl-later=""]');
  check('no sound now: nothing with sound is asked, and the end says it', [await has('[data-orl-end] [data-orl-putoff]'), (await text('[data-orl-putoff]')).includes('Questions with sound are not asked here.')], [true, true]);

  /* ══ A story ══ */
  await at(`${library}/story/${sid}`);
  await press('[data-ors-begin]');
  must('story: its voice speaks, the question with a sound is asked all the same', [await has('[data-ors-play="playing"]'), await has('[data-orl-question] audio')], [true, true]);
  check('story: the sound of the question: the voice waits', [await play('[data-orl-question]'), await has('[data-ors-play="stopped"]'), await playsNow()], [true, true, 1]);
  await ev(`${Q('[data-orl-question] audio')}.pause()`);
  check('story: … and goes on after it', await has('[data-ors-play="playing"]'), true);
  await press('[data-orl-later=""]');
  check('story: passed over, it is told on', await b.until(`${Q('[data-ors-step]')}?.dataset.orsStep === 'end-slide'`), true);

  /* ══ The author ══ */
  await at(`${library}/author/tower/${id}`);
  check('author: the sounds, their words, and which one is missing', [await has('[data-aut-tower] [data-orbis-sound="there"]'), await has('[data-orbis-sound="missing"]'), (await text()).includes('media/missing.mp3'), (await text()).includes('Clap, clap'), (await text()).includes('The answer needs the sound.')], [true, true, true, true, true]);
  await shot('author');

  /* ══ Narrow ══ */
  await b.size(320, 640, true);
  for (const lang of ['en', 'de', 'pl']) {
    const more = `&lang=${lang}&mode=${lang === 'de' ? 'dark' : 'light'}`, wide = [], small = [], keys = [];
    const look = async (name) => {
      if (await ev('document.documentElement.scrollWidth') > 320) wide.push(name);
      small.push(...await ev("[...document.querySelectorAll('.orl button, .orl audio, .orl summary')].filter((e) => e.offsetParent !== null && !e.closest('.cg-markup, .cg-option')).map((e) => [e.innerText.slice(0, 20), e.getBoundingClientRect().height]).filter(([, h]) => h < 43).map(([x, h]) => x + ' ' + Math.round(h))"));
      keys.push(...((await text()).match(/\borbis[A-Z]\w+\.[\w.]+/g) ?? []));
      await shot(`phone-${lang}-${name}`);
    };
    await at(`${library}/tower/${id}/ask`, more);
    await has('[data-orl-question], [data-orl-putoff]');
    if (await ev(`${Q('[data-orl-putoff]')} !== null`)) { await look('put-off'); await press('[data-orl-asknow]'); }
    await at(`${library}/story/${sid}`, more);
    await press('[data-ors-fresh], [data-ors-begin="new"], [data-ors-begin="done"]');
    must(`${lang}: the question stands there`, await has('[data-orl-question] audio'), true);
    await look('question');
    await press('[data-orl-later="sound"]');
    await at(`${library}/tower/${id}`, more);
    check(`${lang}: nothing wider than a phone, every target large enough, no missing word`, [wide, [...new Set(small)], [...new Set(keys)]], [[], [], []]);
  }
  check('no errors in the pages', [...new Set(b.problems)], []);
});
