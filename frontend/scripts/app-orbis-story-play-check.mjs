/**
 * 2027-01-02 — A STORY OF ORBIS FROM ONE END TO THE OTHER, in a headless browser: the real pages (`ui/OrbisPage.tsx`), the real import, saving and
 * seals, a real sound; only the service is a map in the memory (`orbis-page-kit.mjs`).
 *
 *   author    a ZIP with a branching story and one MP3 per slide goes in through the import page · the story read as a whole · the ZIP taken out
 *   learner   what to know first · the sound starts, the words light up, pages turn by themselves, a question and a choice wait · left and gone on with ·
 *             wrong and right ways · back, silence, the keyboard · the end · again
 *   screens   320 px, three languages, light and dark, targets, no errors · a world without stories shows nothing of them
 *
 *   node scripts/app-orbis-story-play-check.mjs [folder for pictures]        (NO_BROWSER=1: skipped)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

globalThis.__orbisKitMore = (app) => `
export { unzip } from '${app}orbis/import/zip';
export { exampleWorld, exampleRegion, exampleTower, exampleStory } from '${app}orbis/import/example';
export { zipStore } from '${app}phone/zipStore';
`;
const { check, dir, HOME, mp3, must, playing, PNG, service, signedIn, stage } = await import('./orbis-page-kit.mjs');

await playing('Orbis stories played', async () => {
  const { M, ring } = await signedIn('tools');
  const world = (handle, title) => M.layer.createLayer(ring, HOME, { handle, title, language: 'en', audience: '', viewpoint: '' });
  const library = await world('motion', 'Motion'), copy = await world('motion', 'The copy');
  const story = M.exampleStory(), steps = story.stories[0].steps, files = { 'media/rink.mp3': mp3(1, 6), 'media/rink.png': new Blob([PNG]) };
  for (const s of steps) if (s.text !== undefined) { s.audio = `media/step-${s.name}.mp3`; files[s.audio] = mp3(Object.keys(files).length + 100, s.name === 'rink' ? 3.6 : 1.2); }
  const json = (d) => new Blob([JSON.stringify(d)]);
  const zip = await M.zipStore([['world.json', json(M.exampleWorld())], ['regions/newton.json', json(M.exampleRegion())], ['towers/inertia.json', json(M.exampleTower())], ['stories.json', json(story)], ...Object.entries(files)].map(([name, blob]) => ({ name, blob })));
  const path = join(dir, 'night.zip');
  writeFileSync(path, Buffer.from(await zip.arrayBuffer()));

  const { b, ev, Q, has, press, at, jump, shot, putIn, text } = await stage();
  const stepIs = (name, ms = 9000) => b.until(`${Q('[data-ors-step]')}?.dataset.orsStep === ${JSON.stringify(name)}`, ms);

  /* ══ The author ══ */
  await at(`${library}/author/import`);
  await putIn('[data-aut-files]', path);
  must('author: the ZIP is read, nothing is wrong, and there is something to save', [await has('[data-imp-save]'), await ev("document.body.textContent.includes('night-rink')")], [true, true]);
  await shot('author-import');
  await press('[data-imp-save]');
  must('author: saved', await has('[data-imp-orbis="saved"]', 20_000), true);
  await at(`${library}/author/stories`);
  await press('[data-aut-story="night-rink"]');
  check('author: the story read as a whole: every step, its sounds, where its ways lead', [await has('[data-aut-story-read]'), await ev("document.querySelectorAll('[data-aut-step]').length"), await ev("document.querySelectorAll('[data-aut-waits]').length"), (await text()).includes('Roughen the ice → guess')], [true, steps.length, 0, true]);
  await shot('author-story');
  await at(`${library}/author/export`);
  await press('[data-aut-zip]');
  must('author: the ZIP comes out', await b.until('window.__made.length > 0', 15_000), true);
  writeFileSync(join(dir, 'out.zip'), Buffer.from(await ev("window.__made[0].arrayBuffer().then((a) => { let s = ''; for (const x of new Uint8Array(a)) s += String.fromCharCode(x); return btoa(s); })"), 'base64'));
  await at(`${copy}/author/import`);
  await putIn('[data-aut-files]', join(dir, 'out.zip'));
  await press('[data-imp-save]');
  must('author: and goes into an empty world', await has('[data-imp-orbis="saved"]', 20_000), true);
  {
    const same = await M.unzip(new Blob([readFileSync(join(dir, 'out.zip'))])), plain = async (x) => Buffer.from(await x.arrayBuffer()).toString('base64');
    check('the sounds in it are those that went in', await Promise.all(Object.entries(files).map(async ([k, v]) => (same.media.has(k) ? await plain(same.media.get(k)) === await plain(v) : k))), Object.keys(files).map(() => true));
  }

  /* ══ The learner, in the copy ══ */
  await at(`${copy}/stories`);
  must('learner: the list of stories', [await has('[data-ors-story]'), await ev(`${Q('[data-ors-story]')}?.dataset.orsIs`)], [true, 'new']);
  await press('[data-ors-story]');
  check('learner: before it, what one should know, with the way there', [await has('[data-ors-front="new"]'), await ev(`${Q('.orl-missing button')}?.dataset.orsTower !== undefined`)], [true, true]);
  await shot('front');
  await press('[data-ors-begin]');
  must('the first slide, and it speaks by itself', [await stepIs('rink'), await has('[data-ors-play="playing"]')], [true, true]);
  check('the picture is there', await b.until("document.querySelector('.cg-stage-figure img')?.naturalWidth > 0"), true);
  check('the words that are spoken light up', await b.until("document.querySelector('.ors-scene .cg-karaoke-span.is-live') !== null", 3000), true);
  await shot('told');
  check('it goes on by itself', await stepIs('lena'), true);
  must('… and stops at a question, as long as it takes', [await stepIs('ask-probe'), await has('[data-orl-question]'), await (async () => { await b.sleep(3500); return ev(`${Q('[data-ors-step]')}.dataset.orsStep`); })()], [true, true, 'ask-probe']);
  check('only what belongs to it was heard: no sound twice at once', await ev("window.__heard.filter((a) => !a.paused && !a.ended).length <= 1"), true);
  await shot('question');
  /* A wrong answer. */
  const options = () => ev("[...document.querySelectorAll('[data-orl-question] .cg-option')].map((e) => e.innerText.trim())");
  const answer = async (right) => { const all = await options(); const n = await ev(`(() => { const e = [...document.querySelectorAll('[data-orl-question] .cg-option')]; return e.findIndex((x) => ${right} === ${JSON.stringify(rightOnes)}.some((w) => x.innerText.includes(w))); })()`); if (n < 0) throw new Error(`no such answer among ${JSON.stringify(all)}`); await ev(`document.querySelectorAll('[data-orl-question] .cg-option')[${n}].click()`); };
  const towersAsked = [...M.exampleRegion().towers ?? [], ...[M.exampleTower().tower]].flatMap((x) => x.questions ?? []);
  const rightOnes = towersAsked.filter((q) => q.ask?.options !== undefined).map((q) => q.ask.options[[q.ask.correct].flat()[0]]).map((o) => (typeof o === 'string' ? o : Object.values(o)[0]));
  const answers = () => service.batches.filter((x) => x.kind !== 'values' && x.libraryId === copy).length;
  await answer(false);
  await press('[data-orl-question] [data-card-next], [data-orl-question] [data-orl-next]');
  must('the wrong answer leads to its own slide, and the ways come together at the choice', [await stepIs('no'), await stepIs('what-now')], [true, true]);
  check('the choice waits; nothing in it is right or wrong', [await ev("document.querySelectorAll('[data-ors-option]').length"), await (async () => { await b.sleep(2500); return ev(`${Q('[data-ors-step]')}.dataset.orsStep`); })()], [2, 'what-now']);
  await shot('choice');
  await press('[data-ors-option="wait"]');
  check('one way, and back at the choice: it is crossed out', [await stepIs('waiting'), await stepIs('what-now'), await ev(`${Q('[data-ors-option="wait"]')}.disabled`)], [true, true, true]);

  /* Left, and gone on with after loading the page anew. */
  await press('[data-orl-back]');
  check('left: it offers to go on', await has('[data-ors-front="open"]'), true);
  await b.sleep(300);
  await at(`${copy}/stories`);
  check('loaded anew: still begun', await has('[data-ors-is="open"]'), true);
  await press('[data-ors-story]');
  await press('[data-ors-begin="open"]');
  must('it goes on at the same step, with the way already crossed out', [await stepIs('what-now'), await ev(`${Q('[data-ors-option="wait"]')}.disabled`)], [true, true]);
  await press('[data-ors-option="rough"]');
  check('the second question', [await stepIs('guess'), await has('[data-orl-question]')], [true, true]);
  const field = await ev("!!document.querySelector('[data-orl-question] input')");
  if (!field) await answer(true);
  await press('[data-orl-question] [data-card-next], [data-orl-question] [data-orl-next]');
  check('the branch nobody sees: because one has waited', await stepIs('long-night'), true);

  /* Silence. */
  await press('[data-ors-play="playing"]');
  const stands = await (async () => { await b.sleep(3200); return ev(`${Q('[data-ors-step]')}.dataset.orsStep`); })();
  check('❚❚: nothing turns by itself', stands, 'long-night');
  await ev(`${Q('.ors-player')}.focus()`); await b.key('ArrowRight');
  check('the keyboard turns the page, still in silence', [await stepIs('end-slide'), await ev("window.__heard.every((a) => a.paused || a.ended || a.loop)")], [true, true]);
  check('a good place to stop says so', await has('[data-ors-rest]'), true);
  await b.key('ArrowLeft');
  check('and back', await stepIs('long-night'), true);
  await press('[data-ors-play="stopped"]');
  check('▶: it speaks again and goes on', [await stepIs('end-slide'), await has('[data-ors-play="playing"]')], [true, true]);
  await b.sleep(2500);
  await press('[data-ors-next]');
  check('the end: what one can learn now', [await has('[data-ors-over]'), await ev(`${Q('[data-ors-over] .orl-missing button')}?.dataset.orsTower !== undefined`)], [true, true]);
  await shot('over');
  await press('[data-ors-again]');
  check('again: from the beginning', await stepIs('rink'), true);
  await press('[data-orl-back]');
  await b.sleep(200);
  check('the answers have reached the service, sealed', [await b.until('true') && answers() > 0], [true]);

  /* ══ On the map and at the tower ══ */
  const tower = await ev("(() => location.hash)()") && (await (async () => { await jump(`${copy}/stories`); await press('[data-ors-story]'); return ev(`${Q('[data-ors-over] [data-ors-tower], .orl-missing [data-ors-tower]')}?.dataset.orsTower`); })());
  check('a tower it asks for is one tap away', typeof tower, 'string');
  const { stack } = await M.stack.openStack(ring, copy), its = [...stack.top.stories.values()][0].data;
  for (const [kind, trail] of [['tower', `tower/${its.towers[0]}`], ['tower on the map', `at/${its.towers[0]}`], ['region on the map', `region/${its.regions[0]}`]]) {
    await at(`${copy}/${trail}`);
    check(`it stands at its ${kind}`, await has('[data-ors-story]', 15_000), true);
    await shot(`at-${kind.replaceAll(' ', '-')}`);
  }

  /* ══ Every screen narrow, in three languages ══ */
  await b.size(320, 640, true);
  for (const lang of ['en', 'de', 'pl']) {
    const wide = [], small = [], keys = [];
    const look = async (name) => {
      if (await ev('document.documentElement.scrollWidth') > 320) wide.push(name);
      small.push(...await ev("[...document.querySelectorAll('.orl button, .aut button')].filter((e) => e.offsetParent !== null && !e.classList.contains('ui-switch') && !e.closest('.cg-karaoke, .cg-markup, .cg-option')).map((e) => [e.innerText.slice(0, 20), e.getBoundingClientRect().height]).filter(([, h]) => h < 43).map(([x, h]) => x + ' ' + Math.round(h))"));
      keys.push(...((await text()).match(/\b(orbisStory|orbisAuthor|cogitaStory)\.[\w.]+/g) ?? []));
      await shot(`phone-${lang}-${name}`);
    };
    const more = `&lang=${lang}&mode=${lang === 'de' ? 'dark' : 'light'}`;
    await at(`${copy}/stories`, more); await has('[data-ors-story]'); await look('list');
    await press('[data-ors-story]'); await has('[data-ors-front]'); await look('front');
    await press('[data-ors-fresh], [data-ors-begin="new"], [data-ors-begin="done"]'); await stepIs('rink'); await b.sleep(400); await look('told');
    await stepIs('ask-probe', 12_000); await has('[data-orl-question]'); await look('question');
    await at(`${copy}/author/story/${[...stack.top.stories.keys()][0]}`, more); await has('[data-aut-story-read]'); await look('author');
    check(`${lang}: nothing wider than a phone, every button large enough, no missing word`, [wide, [...new Set(small)], [...new Set(keys)]], [[], [], []]);
  }

  /* ══ A world without stories ══ */
  await b.size(1000, 800);
  const bare = await world('bare', 'Without stories');
  {
    const opened = await M.stack.openStack(ring, bare), p = await M.plan([M.exampleWorld(), M.exampleRegion(), M.exampleTower()].map((d) => ({ ...d, collection: 'bare' })), M.planState(opened.stack, new M.stack.Contents(opened.stack)));
    if (p.errors.length > 0) throw new Error(JSON.stringify(p.errors));
    await M.save.commit(opened.stack.top, p.change);
    const again = await M.stack.openStack(ring, bare), t = [...M.planState(again.stack, new M.stack.Contents(again.stack)).world.towers.keys()][0];
    await at(`${bare}/tower/${t}`);
    check('a world without stories: its tower says nothing of them', [await has('[data-orl-main]'), await ev("document.querySelector('.ors-at') === null")], [true, true]);
    await at(`${bare}/story/nobody`);
    check('the address of a story that is gone says so', [await has('[data-orl="story"]'), (await text()).includes('not in the world any more')], [true, true]);
  }
  check('no errors in the pages', [...new Set(b.problems)], []);
});
