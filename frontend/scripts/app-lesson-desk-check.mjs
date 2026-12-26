/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F1–F4) — THE TEACHER'S DESK.
 *   1. without a browser: the letters of a vote; the `config` of a lesson with a class (read as a lesson AND as the follow session of a
 *      class; one from before is read as ever; a prepared lesson is told from a started one); the list of steps (ways under their choice,
 *      states from the stream, what may be left out, the step the class came from);
 *   2. in a real browser at 390×844, with taps (`harness/lessonDesk.tsx`, `lessonWorld.mjs`): one story of ten steps led from its first
 *      step to the end and into the next one — a picture, a vote with a letter-only device beside the big screen (A is A everywhere), a step
 *      left out, a choice, a question of a tower, a question bound to the story; a jump, back to where the class came from, stopped halfway
 *      and gone on on another device, begun again, the world map; every button at least 44 px, nothing wider than the phone.
 *
 *   node scripts/app-lesson-desk-check.mjs        (DESK_SHOTS=<dir> keeps pictures; NO_BROWSER=1 leaves part 2 out)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildLessonPage, room } from './harness/lessonPage.mjs';
import { lessonWorld } from './harness/lessonWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-lesson-desk-'));
const app = join(process.cwd(), 'src/app/').split('\\').join('/');
let passed = 0;
let failed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == 1. Without a browser ========================================================================================================= */
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/lesson/letters';
export * from '${app}cogita/lesson/desk/deskModel';
export { classLessonConfig, beforeFirstStep } from '${app}cogita/lesson/startClassLesson';
export { readLessonConfig, skipKey, DEFAULT_THRESHOLDS } from '${app}cogita/lesson/lessonTally';
export { isFollowConfig, followNow } from '${app}cogita/follow/followModel';
export { memoryBase } from '${app}cogita/memoryBase';
export { readFlow } from '${app}cogita/flow';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$|\?url$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

{ // -- letters
  const one = { answer: { form: 'one', options: ['a', 'b', 'c'], correct: 0 } };
  const many = { answer: { form: 'many', options: ['a', 'b', 'c'], correct: [0] } };
  check('letters: the third letter is the option that stands third', m.optionOfLetter(2, true, one, [2, 0, 1]), 1);
  check('letters: several, and "none of these" stays what it is', [m.optionOfLetter([0, 2], true, many, [2, 0, 1]), m.optionOfLetter([-1], true, many, [2, 0, 1])], [[2, 1], [-1]]);
  check('letters: an answer given by its words is not turned', m.optionOfLetter(2, undefined, one, [2, 0, 1]), 2);
  check('letters: without an order (asked by an older website) all is as before', [m.optionOfLetter(2, true, one, undefined), m.readOrder(one, [0, 0, 1]), m.readOrder(one, [0, 1])], [2, null, null]);
  check('letters: bars in the order of the vote, "none of these" last', m.inVoteOrder(many, [2, 0, 1], ['a', 'b', 'c', 'none']), ['c', 'a', 'b', 'none']);
}

const event = (kind, seq, body) => ({ event: { kind, seq, sessionId: 's', epoch: 1, createdAt: '' }, body });
{ // -- the config of a lesson
  const prep = { title: 'Magi', parts: [{ flow: 'f1', episode: 'e1' }], skipped: ['f1:shop'], pupils: 'same' };
  const config = JSON.parse(JSON.stringify(m.classLessonConfig(prep, { areaId: 'area' }, 'lib')));
  const read = m.readLessonConfig(config);
  check('config: read as a lesson', [read?.title, read?.parts, read?.skipped, read?.follow, read?.classArea], ['Magi', [{ flow: 'f1', episode: 'e1' }], ['f1:shop'], true, 'area']);
  check('config: read as the follow session of the class', m.isFollowConfig(config));
  const opened = [event('config', 1, config)];
  check('config: the devices of the class show the lesson, not the map', [m.followNow(opened).config !== null, m.followNow(opened).pupils], [true, 'same']);
  const old = { title: 'Old', parts: [{ flow: 'f1' }], showVotes: 'live', thresholds: { ...m.DEFAULT_THRESHOLDS } };
  const oldRead = m.readLessonConfig(old);
  check('config: one from before is read as ever', [oldRead?.title, oldRead?.parts, oldRead?.showVotes, oldRead?.follow === true, oldRead?.skipped ?? []], ['Old', [{ flow: 'f1' }], 'live', false, []]);
  check('config: … and is no follow session', m.isFollowConfig(old), false);
  check('config: an old follow session is no lesson', [m.isFollowConfig({ follow: true, classArea: 'area', library: 'lib' }), m.readLessonConfig({ follow: true, classArea: 'area', library: 'lib' })], [true, null]);
}

{ // -- the list of steps
  const made = await m.memoryBase(lessonWorld());
  if ('error' in made) throw new Error(made.error);
  const doc = made.lib.docs('flow').find((d) => d.data.name === 'The gift of the Magi');
  const flow = m.readFlow(doc.id, doc.data);
  const words = { step: (n) => n.id, way: (_n, exit) => exit };
  const list = (steps, skipped = []) => {
    const opened = steps.map((s, i) => event('step', i, typeof s === 'string' ? { at: i, flow: flow.id, step: s, kind: 'show', title: null, entity: null } : { at: i, title: null, entity: null, ...s }));
    const stream = m.passSteps(opened);
    const rows = m.deskRows([{ kind: 'flow', flow, name: flow.name }], { stream, skipped: new Set(skipped.map((s) => m.skipKey(flow.id, s))), noted: new Set(), inner: () => null }, words);
    return { rows, stream };
  };
  const all = list([]).rows;
  check('steps: every step once, the ways under their choice, what follows both ways after them', all.filter((r) => r.row !== 'part').map((r) => `${'·'.repeat(r.depth)}${r.row === 'step' ? r.step : `(${r.exit})`}`),
    ['letter', 'vote', 'comb', 'shop', 'way', '·(o0)', '··della', '·(o1)', '··jim', 'tower', 'own', 'end']);
  check('steps: kinds', Object.fromEntries(all.filter((r) => r.row === 'step').map((r) => [r.step, r.kind])),
    { letter: 'slide', vote: 'vote', comb: 'slide', shop: 'slide', way: 'choice', della: 'slide', jim: 'slide', tower: 'question', own: 'question', end: 'slide' });
  check('steps: a choice cannot be left out', all.filter((r) => r.row === 'step' && !r.canLeave).map((r) => r.step).includes('way'));
  const half = list(['letter', 'vote', 'comb', 'way', 'jim'], ['shop']);
  check('steps: done, now, left out, still to come', Object.fromEntries(half.rows.filter((r) => r.row === 'step').map((r) => [r.step, r.state])),
    { letter: 'done', vote: 'done', comb: 'done', shop: 'left', way: 'done', della: 'next', jim: 'now', tower: 'next', own: 'next', end: 'next' });
  check('steps: the way the class took', half.rows.filter((r) => r.row === 'branch').map((r) => `${r.exit} ${r.taken}`), ['o0 false', 'o1 true']);
  check('steps: the other way is closed until a tap', m.shownRows(half.rows, (b) => b.taken).filter((r) => r.row === 'step').map((r) => r.step).includes('della'), false);
  check('back: to where the class came from, not to the step before in the story', m.backOf(list(['letter', 'vote', 'tower']).stream)?.step, 'vote');
  check('back twice comes further back', m.backOf(list(['letter', 'vote', 'comb', 'vote']).stream)?.step, 'letter');
  const begun = list([ 'letter', 'vote', { ...m.beforeFirstStep(), at: 9 }]);
  check('begun again: what was done before counts as still to come', [begun.rows.filter((r) => r.row === 'step' && r.state !== 'next').length, m.backOf(begun.stream)], [0, null]);
}

/* == 2. In a real browser ========================================================================================================== */
const SHOTS = process.env.DESK_SHOTS ?? '';
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('skip part 2 (no browser)');
  else { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 leaves part 2 out)'); }
} else if (process.env.NO_BROWSER !== '1') {
  const { page, beside } = await buildLessonPage(workspace, lessonWorld(''));
  const shot = async (b, name) => { if (SHOTS !== '') await b.shot(join(SHOTS, `teach-desk-${name}.png`)); };

  /* -- 2a. The whole story on a phone. -- */
  const b = await launch({ page, width: 390, height: 844, touch: true });
  try {
    const r = room(b);
    /* Everything to tap is big enough, no text under 12 px, nothing wider than the phone. */
    const fits = async (where) => check(`${where}: buttons ≥ 44 px, text ≥ 12 px, nothing wider than the phone`, JSON.parse(await b.eval(`(() => {
      const out = [];
      for (const e of document.querySelectorAll('button, summary, a[href]')) { if (e.closest('.cg-desk-view') || e.closest('[hidden]')) continue; const r = e.getBoundingClientRect(); if (r.width === 0) continue; if (r.width < 43.5 || r.height < 43.5) out.push((e.className || e.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); if (r.right > innerWidth + 1 || r.left < -1) out.push('wide ' + e.className); }
      for (const e of document.querySelectorAll('.cg-desk *')) { if (e.closest('.cg-desk-view') || e.closest('[hidden]') || e.childElementCount > 0 || e.textContent.trim() === '') continue; if (parseFloat(getComputedStyle(e).fontSize) < 12) out.push('small ' + e.className); }
      if (document.documentElement.scrollWidth > innerWidth) out.push('page wider');
      return JSON.stringify([...new Set(out)]); })()`)), []);
    await b.open('view=desk', 800);
    check('the lesson begins with its first step', [await r.loaded(), await r.arrive('letter')], [true, true]);
    check('… and is published once', await r.steps(), ['letter']);
    check('what to say stands open', (await r.text('.cg-desk-say')).includes('Read the letter aloud'));
    check('two live pictures: the big screen and a pupil\'s device', [(await r.text('[data-desk-pic="screen"]')).includes('eighty-seven cents'), (await r.text('[data-desk-pic="pupils"]')).includes('eighty-seven cents'), (await r.text('[data-desk-pic="pupils"]')).includes('3')], [true, true, true]);
    await b.until(`document.querySelector('[data-desk-pic="screen"] img')?.complete === true`, 6000);
    check('the picture of the step is on the big screen', await r.has('[data-desk-pic="screen"] img'));
    await fits('a slide');
    await shot(b, '390-light');
    await r.tap('[data-desk-pic="screen"] .cg-desk-pic-tap');
    check('a tap makes a picture large', await b.eval(`document.querySelector('[data-desk-pics]').dataset.deskPics + '|' + document.querySelector('[data-desk-pics]').dataset.deskLarge`), 'screen|screen');
    await b.sleep(200);
    await shot(b, '390-large');
    await r.tap('[data-desk-pic="screen"] .cg-desk-pic-tap');
    check('… and another tap small again', await b.eval(`document.querySelector('[data-desk-pics]').dataset.deskPics`), 'screen pupils');

    check('Next: the vote', [await r.next('vote'), await r.asked()], [true, true]);
    const asked = await r.last('question');
    check('the question goes out without its answer, with the order of its options', [asked.card.answer.correct, [...asked.order].sort(), asked.predict], [-1, [0, 1, 2, 3], true]);
    check('nothing but the letters lies open', await r.last('slot'), { index: 0, form: 'one', count: 4 });
    await r.vote('p0', asked.order[1]); await r.vote('p1', 1, true); await r.vote('p2', asked.order[3]);
    check('three votes are counted', await r.counted(3));
    const bars = () => b.eval(`JSON.stringify([...document.querySelectorAll('[data-desk-vote] [data-lesson-bar]')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()))`).then(JSON.parse);
    const now = await bars();
    check('letters: two votes for B — one by its words, one by its letter', [now[1]?.startsWith('B '), now[1]?.includes('2 · 67'), now[1]?.includes(asked.card.answer.options[asked.order[1]])], [true, true, true]);
    await fits('a vote');
    await shot(b, '390-vote');
    check('closed and shown in one tap', [await r.close(), (await r.last('reveal'))?.tally?.votes], [true, 3]);
    check('… the same letters after it', (await bars())[1]?.startsWith(now[1].slice(0, 8)));
    check('… the right answer only now', typeof (await r.last('reveal')).card.answer.correct === 'number' && (await r.last('reveal')).card.answer.correct >= 0);

    check('Next: the comb', await r.next('comb'));
    await r.tap('[data-desk-step$=":shop"] .cg-desk-leave');
    check('a step is left out', await b.until(`document.querySelector('[data-desk-step$=":shop"]').dataset.deskState === 'left'`, 4000));
    await b.eval(`document.querySelector('[data-desk-step$=":comb"]').scrollIntoView({ block: 'center' })`);
    await shot(b, '390-steps');
    await fits('the steps');
    check('Next walks past it to the choice', [await r.next('way'), (await r.steps()).includes('shop')], [true, false]);
    check('the class votes on the way', await r.asked());
    await r.vote('p0', 0); await r.vote('p1', 0); await r.counted(2);
    await r.tap('[data-desk-choose="o1"]');
    check('the teacher takes the other way with one tap', await r.arrive('jim'));
    check('back goes to the choice', [await (async () => { await r.tap('[data-desk-back]'); return r.arrive('way'); })()], [true]);
    await b.until(`document.querySelector('[data-desk-choose="o0"]') !== null`, 4000);
    await r.tap('[data-desk-choose="o0"]');
    check('… and then the first way', await r.arrive('della'));

    check('Next: the question of the tower', [await r.next('tower'), await r.asked()], [true, true]);
    await r.vote('p0', [0, 1]); await r.vote('p1', [0]); await r.vote('p2', [-1]); await r.counted(3); await r.close();
    check('"none of these" has its bar', (await bars()).at(-1).includes('None of these'));
    check('Next: the question bound to this story is asked in it', [await r.next('own'), await r.asked(), (await r.last('question')).card.prompt[0].text], [true, true, 'Why does Jim laugh when he sees the combs?']);
    await r.vote('p0', 1); await r.close();

    /* A jump, and back to where the class came from. */
    check('a tap on a step jumps there', await r.go('comb'));
    await r.tap('[data-desk-back]');
    check('back leads to where the class came from', await r.arrive('own'));
    await b.sleep(400);
    check('… its vote is closed, no second one is opened', (await r.kinds()).filter((k) => k === 'question').length, 3);

    /* Stopped halfway, gone on on another device. */
    await r.tap('.cg-desk-more');
    await b.sleep(250);
    await b.eval(`[...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], .wk-menu button')].find((e) => e.innerText.trim() === 'Stop here')?.click()`);
    check('"Stop here" stops the lesson', await b.until(`window.__room.state() === 'paused'`, 4000));
    const before = (await r.steps()).length;
    await b.eval(`window.__room.remount()`);
    check('another device names the step it stands on', await b.until(`(document.querySelector('[data-desk-go-on]')?.innerText ?? '').includes('Why does Jim laugh')`, 8000));
    await shot(b, '390-halfway');
    await r.tap('[data-desk-go-on]');
    check('… and goes on there', [await b.until(`window.__room.state() === 'running'`, 4000), await r.arrive('own', 10000)], [true, true]);
    await b.sleep(500);
    check('… without showing another step in between', (await r.steps()).slice(before).every((s) => s === 'own'));
    /* The first moment in which "Next" can be tapped: the lesson has begun here, its player is still on its way to the step of the class. */
    const early = (await r.steps()).length;
    await b.eval(`(() => { const see = new MutationObserver(() => { const e = document.querySelector('[data-desk-next]'); if (e === null || e.disabled) return; see.disconnect(); window.__early = document.querySelector('[data-desk]').dataset.deskAt; e.click(); });
      see.observe(document.body, { subtree: true, childList: true, attributes: true }); window.__room.remount(); })()`);
    check('Next in the very first moment is not lost', [await r.arrive('end', 10000), (await b.eval('window.__early')).split(':').pop(), (await r.steps()).slice(early)], [true, 'own', ['end']]);
    await r.tap('[data-desk-back]');
    check('… and back again', await r.arrive('own'));
    check('… and the steps done are still done', (await r.marks()).filter((x) => /^(letter|vote|comb|way|della|tower) done$/.test(x)).length, 6);

    check('Next: the last slide', await r.next('end'));
    await r.tap('[data-desk-next]');
    check('the story is over', await r.arrive('end') && await b.until(`document.querySelector('[data-desk-end]') !== null`, 4000));
    check('… and the next one is offered by its name', (await r.text('[data-desk-next]')).includes('After the story'));
    await r.tap('[data-desk-next]');
    check('the second story begins', await r.arrive('talk'));
    await r.tap('[data-desk-next]');
    check('at the very end the button ends the lesson', await b.until(`document.querySelector('[data-desk-finish]') !== null`, 5000));
    check('no error on the way', b.problems, []);

    /* -- 2a. A lesson with a code waits for its pupils: how to join is there without a menu, at the desk and on the big screen. -- */
    await b.open('view=desk&state=lobby&joins=2', 800);
    check('waiting: the code and the QR code are in view at once', [await r.loaded(), await b.until(`document.querySelector('[data-join-qr] svg') !== null`, 5000), (await r.text('[data-desk-extra="join"]')).includes('K7PM2Q'),
      await b.eval(`(() => { const q = document.querySelector('[data-join-qr]').getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight; })()`)], [true, true, true, true]);
    check('waiting: nothing goes out yet', await r.steps(), []);
    await shot(b, '390-waiting');
    await fits('waiting');
    await b.eval(`window.__room.show('screen')`);
    check('waiting: the big screen shows how to join', [await b.until(`document.querySelector('.cg-projector [data-join-qr] svg') !== null`, 5000), (await r.text('.cg-projector')).includes('K7PM2Q')], [true, true]);
    await b.eval(`window.__room.show('desk')`);
    await r.loaded();
    await r.tap('[data-desk-go-on]');
    check('waiting is over: the first step, and the code is under "More"', [await r.arrive('letter', 10000), await r.has('[data-desk-extra="join"]')], [true, false]);
    await b.eval(`window.__room.show('screen')`);
    check('… and the big screen shows the step, not the code', [await b.until(`(document.querySelector('.cg-projector')?.innerText ?? '').includes('eighty-seven cents')`, 5000), await r.has('.cg-projector [data-join-qr]')], [true, false]);
    check('no error while waiting', b.problems, []);

    /* -- 2b. A lesson with a class: it begins, the map comes and goes, it begins again. -- */
    await b.open('view=desk&class=1&dark=1', 800);
    check('with a class: "begin again" stands before the first step, and the desk sends it', [await r.loaded() && await r.arrive('letter'), await r.steps()], [true, ['', 'letter']]);
    await shot(b, '390-dark');
    await r.next('vote'); await r.asked();
    await r.tap('[data-desk-map]');
    check('the map comes to the front', await b.until(`(window.__room.last('follow-show') ?? {}).kind === 'map' && document.querySelector('[data-desk-map]').getAttribute('aria-pressed') === 'true'`, 5000));
    await shot(b, '390-map');
    await r.tap('[data-desk-map]');
    check('… and a second tap brings the step back', await b.until(`document.querySelector('[data-desk-map]').getAttribute('aria-pressed') === 'false' && window.__room.steps().at(-1) === 'vote'`, 5000));
    check('… without a second vote', (await r.kinds()).filter((k) => k === 'question').length, 1);
    check('no error with a class', b.problems, []);
  } catch (e) { failed += 1; console.error(`FAIL the phone: ${e instanceof Error ? e.message : e}`, b.problems); await shot(b, 'failed'); } finally { await b.close(); }

  /* -- 2c. The desk beside the big screen, a pupil's device and one that joined by the code alone, over one stream. -- */
  const w = await launch({ page: beside, width: 2560, height: 900, touch: true });
  try {
    await w.open('views=desk,screen,code,play', 800);
    const desk = room(w, 'desk'), screen = room(w, 'screen'), code = room(w, 'code'), play = room(w, 'play');
    for (const f of [screen, code, play]) await f.loaded('#root > *');
    check('beside: the desk is ready', [await desk.loaded(), await desk.arrive('letter')], [true, true]);
    check('beside: the big screen shows the slide', await w.until(`(${screen.doc}.body?.innerText ?? '').includes('eighty-seven cents')`, 15000));
    await desk.next('vote'); await desk.asked();
    await w.until(`${code.doc}.querySelector('[data-lesson-option="2"]') !== null`, 5000);
    const letters = await w.eval(`JSON.stringify([...${screen.doc}.querySelectorAll('.cg-lesson-letters .cg-option-text')].map((e) => e.innerText.trim()))`).then(JSON.parse);
    check('beside: the device with the code alone sees letters only', [(await code.text()).includes('watch'), letters.some((x) => x.length > 3 && true), letters.length], [false, true, 4]);
    await w.eval(`${code.doc}.querySelector('[data-lesson-option="2"]').click()`);
    check('beside: its vote arrives', await desk.counted(1));
    const third = await w.eval(`[...${desk.doc}.querySelectorAll('[data-desk-vote] [data-lesson-bar]')].map((e) => e.innerText.replace(/\\s+/g, ' ')).find((x) => x.includes('100'))`);
    check('beside: C on the device is C on the big screen and C on the desk', third?.trim().startsWith(`C ${letters[2]}`));
    await w.sleep(300);
    await shot(w, 'beside');
    check('beside: no error', w.problems, []);
    void play;
  } catch (e) { failed += 1; console.error(`FAIL beside: ${e instanceof Error ? e.message : e}`, w.problems); await shot(w, 'beside-failed'); } finally { await w.close(); }
}

await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
