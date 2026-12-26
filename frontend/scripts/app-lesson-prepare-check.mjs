/**
 * 2026-12-26 (documentation/COGITA-ORDER.md E, F7) — LESSONS AND THEIR PREPARATION.
 *   1. without a browser: what a teacher chooses beforehand (stories, order, beginning, steps left out) and that a saved one reads back the
 *      same; whether a lesson is ready; what can be taught in a base; a note written while preparing; the order of options on paper;
 *   2. in a real browser at 390×844, with taps (`harness/lessonPrepare.tsx`): from the page "Lessons" to a prepared lesson; the whole
 *      lesson gone through beforehand with both sides of every step and every question tried, and nothing sent; saved, changed, and started
 *      with ONE tap on another device, where the desk begins as prepared; two lessons in one class; both sheets of paper; the plans of
 *      before; a teacher who may only read the base. The service (this page) never sees a word of it, the pupils never a word of the notes.
 *
 *   node scripts/app-lesson-prepare-check.mjs        (PREPARE_SHOTS=<dir> keeps pictures; NO_BROWSER=1 leaves part 2 out)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { room } from './harness/lessonPage.mjs';
import { buildPreparePage } from './harness/lessonPreparePage.mjs';
import { lessonWorld, MARKER } from './harness/lessonWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-lesson-prepare-'));
const app = join(process.cwd(), 'src/app/').split('\\').join('/');
let passed = 0;
let failed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

/* == 1. Without a browser ========================================================================================================= */
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/lesson/prepare/prepModel';
export * from '${app}cogita/lesson/prepare/ready';
export * from '${app}cogita/lesson/prepare/stories';
export { withNote, storedNote } from '${app}cogita/lesson/prepare/notesSave';
export { sheetOrder } from '${app}cogita/lesson/prepare/LessonSheet';
export { isOldPlan } from '${app}cogita/lesson/lessonApi';
export { readLessonConfig } from '${app}cogita/lesson/lessonTally';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$|\?url$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

{ // -- what is prepared
  const a = { flow: 'fa', episode: 'ea' }, b = { flow: 'fb' };
  let p = m.newPrep(' The gift ', a, 'class-1');
  p = m.addPart(p, b);
  p = m.leaveOut(m.leaveOut(p, 'fa:shop', true), 'fb:talk', true);
  p = m.beginWith(p, 'fa', 'comb');
  check('prepare: where a story begins', [m.beginsAt(p, 'fa'), m.beginsAt(p, 'fb')], ['comb', null]);
  const want = { episode: 'ea', flow: 'fa', start: { step: 'comb' } };
  const back = m.prepOf({ areaId: 'class-1', config: m.readLessonConfig(JSON.parse(JSON.stringify(m.lessonOf(p)))) });
  check('prepare: a saved one reads back as it was', [back.title, { ...want, ...back.parts[0] }, back.parts.length, back.skipped, m.samePrep(back, { ...p, title: 'The gift', thresholds: back.thresholds })], ['The gift', want, 2, ['fa:shop', 'fb:talk'], true]);
  check('prepare: moved up, and no further than the top', [m.movePart(p, 1, -1).parts.map((x) => x.flow), m.movePart(p, 0, -1) === p], [['fb', 'fa'], true]);
  check('prepare: a story taken away takes its left-out steps with it', m.dropPart(p, 0).skipped, ['fb:talk']);
  check('prepare: put back, and from the beginning again', [m.leaveOut(p, 'fa:shop', false).skipped, m.beginWith(p, 'fa', null).parts[0]], [['fb:talk'], a]);
  check('prepare: another title, another class are something to save', [m.samePrep(p, p), m.samePrep(p, { ...p, title: 'x' }), m.samePrep(p, { ...p, areaId: 'class-2' })], [true, false, false]);
  check('prepare: what the pupils\' devices show — said, or by itself', [m.lessonOf(m.showPupils(p, 'front')).pupils, 'pupils' in m.lessonOf(m.showPupils(m.showPupils(p, 'same'), null))], ['front', false]);
  check('prepare: its address', [m.addressOf([a]), m.addressOf([b]), m.addressOf([])], ['ea', 'fb', 'lekcja']);
  check('older: a plan of the old planner is told apart', [m.isOldPlan({ config: { plan: {} } }), m.isOldPlan({ config: {} })], [true, false]);
}

{ // -- is it ready?
  const s = (key, kind, more = {}) => ({ key, name: key, kind, entry: true, media: true, chars: 100, noted: true, left: false, ...more });
  const klass = { own: false, pupils: 12, world: true };
  const codes = (f) => m.lessonReady({ steps: [s('a', 'slide')], empty: [], klass, needs: [], ...f }).map((l) => `${l.weight}:${l.code}`);
  check('ready: nothing to say', codes({}), []);
  check('ready: no steps, nobody chosen', codes({ steps: [], klass: null }), ['must:noFlow', 'must:whom']);
  check('ready: a question and a slide without their entry', codes({ steps: [s('a', 'question', { entry: false }), s('b', 'vote', { entry: false }), s('c', 'slide', { entry: false })] }), ['must:question', 'must:slide']);
  check('ready: … a step that is left out needs nothing', codes({ steps: [s('a', 'slide'), s('b', 'slide', { entry: false, media: false, left: true })] }), []);
  check('ready: a picture without its file, a slide too long for the last row', codes({ steps: [s('a', 'slide', { media: false }), s('b', 'slide', { chars: m.LONG_SLIDE + 1 })] }), ['should:media', 'should:long']);
  check('ready: an empty class, a class that sees no world', codes({ klass: { own: false, pupils: 0, world: false } }), ['should:nobody', 'should:noWorld']);
  check('ready: … not known yet is not empty; with a code there is no class', [codes({ klass: { own: false, pupils: null, world: true } }), codes({ klass: { own: true, pupils: null, world: false } })], [[], []]);
  check('ready: steps without notes are named only when others have some', [codes({ steps: [s('a', 'slide'), s('b', 'slide', { noted: false }), s('c', 'other', { noted: false })] }), codes({ steps: [s('b', 'slide', { noted: false })] })], [['info:noNotes'], []]);
  check('ready: what the stories build on', codes({ needs: ['Giving'] }), ['info:needs']);
}

{ // -- what can be taught; a note written while preparing; the order on paper
  const { writer: lib } = await m.memoryBase(lessonWorld());
  const list = m.teachStories(lib);
  check('stories: the story, and the lesson that no story carries', list.map((s) => [s.name, s.lessonOnly, s.part?.episode !== undefined]), [['The gift of the Magi', false, true], ['After the story', true, false]]);
  check('stories: each opens at its own address', list.every((s) => m.teachStory(lib, s.id)?.name === s.name));
  check('stories: nothing at an address that is not there', m.teachStory(lib, 'nowhere'), null);
  const data = lib.byImportRef('m/f', 'flow').data;
  const noted = m.withNote(data, 'shop', { say: 'New.' });
  check('notes: written into the step, and only there', [m.storedNote(noted, 'shop'), JSON.stringify(m.withNote(noted, 'shop', undefined)) === JSON.stringify(data), m.storedNote(noted, 'comb') === m.storedNote(data, 'comb')], [{ say: 'New.' }, true, true]);
  check('notes: for the whole lesson', m.storedNote(m.withNote(data, '', 'All of it'), ''), 'All of it');
  check('notes: a step that comes from a template has no place for one', m.withNote(data, 'not-here', 'x'), null);
  const order = m.sheetOrder({ key: 'k1' }, 5);
  check('paper: every option once, the same order every time', [[...order].sort(), m.sheetOrder({ key: 'k1' }, 5)], [[0, 1, 2, 3, 4], order]);
  check('paper: the first is not always the first', new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => m.sheetOrder({ key: k }, 4)[0])).size > 1);
}

/* == 2. In a real browser ========================================================================================================= */
const SHOTS = process.env.PREPARE_SHOTS ?? '';
if (process.env.NO_BROWSER === '1') console.log('SKIP the browser part (NO_BROWSER=1)');
else if (findBrowser() === null) { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 leaves this part out)'); }
else {
  const page = await buildPreparePage(workspace, lessonWorld());
  const shot = async (b, name) => { if (SHOTS !== '') await b.shot(join(SHOTS, `${name}.png`)); };
  const b = await launch({ page, width: 390, height: 844, touch: true });
  try {
    const r = room(b);
    /* A page is longer than the phone: what stands below is scrolled to first. */
    const tapThere = r.tap;
    r.tap = async (sel) => { await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const at = e?.getBoundingClientRect(); if (at !== undefined && (at.top < 0 || at.bottom > innerHeight)) e.scrollIntoView({ block: 'center' }); })()`); return tapThere(sel); };
    const json = async (expr) => JSON.parse(await b.eval(`(async () => JSON.stringify(await (${expr}) ?? null))()`));
    const here = (sel, ms = 8000) => b.until(`document.querySelector(${JSON.stringify(sel)}) !== null`, ms);
    const gone = (sel, ms = 8000) => b.until(`document.querySelector(${JSON.stringify(sel)}) === null`, ms);
    const pick = (sel, value) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(e.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`);
    const lines = () => json(`[...document.querySelectorAll('[data-prep-line]')].map((e) => e.dataset.prepWeight + ':' + e.dataset.prepLine)`);
    const hash = () => b.eval('location.hash.slice(1)');
    const open = async (query, at) => { await b.open(`${query}#${at}`, 600); return b.until('window.__ready === true || window.__error !== undefined', 90000); };
    /** Everything to tap is big enough, no text under 12 px, nothing wider than the phone. */
    const fits = async (where) => { await b.sleep(300); /* a button that was just pressed is a little smaller for a moment */ return check(`${where}: buttons ≥ 44 px, text ≥ 12 px, nothing wider than the phone`, await json(`(() => {
      const out = [], quiet = (e) => e.closest('.cg-desk-view') !== null || !e.checkVisibility();
      for (const e of document.querySelectorAll('button, summary, select, input, a[href]')) { if (quiet(e)) continue; const r = e.getBoundingClientRect(); if (r.width === 0) continue; if (r.width < 43.5 || r.height < 43.5) out.push((e.className || e.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); if (r.right > innerWidth + 1 || r.left < -1) out.push('wide ' + e.className); }
      for (const e of document.querySelectorAll('body *')) { if (quiet(e) || e.childElementCount > 0 || e.textContent.trim() === '' || e.getClientRects().length === 0) continue; if (parseFloat(getComputedStyle(e).fontSize) < 12) out.push('small ' + (e.className || e.tagName)); }
      if (document.documentElement.scrollWidth > innerWidth) out.push('page wider: ' + document.documentElement.scrollWidth);
      return [...new Set(out)]; })()`), []); };

    /* -- 2a. The page, and a new preparation. -- */
    check('the page "Lessons" opens', [await open('', 'lekcje'), await b.eval('window.__error ?? null'), await here('[data-lessons-prepared="0"]', 20000)], [true, null, true]);
    check('it offers what can be taught', await json(`[...document.querySelectorAll('[data-lessons-story] strong')].map((e) => e.innerText)`), ['The gift of the Magi', 'After the story']);
    check('nothing old, nothing running: nothing is said about it', [await r.has('[data-lessons-older]'), await r.has('[data-lessons-now]')], [false, false]);
    await fits('Lessons, empty');
    await shot(b, 'teach-lessons-390-empty');
    await r.tap('[data-lessons-prepare]');
    check('a tap on a story prepares it', [await here('[data-prepare]'), (await hash()).startsWith('lekcje/'), await b.eval(`document.querySelector('[data-prep-title]').value`)], [true, true, 'The gift of the Magi']);
    await here('[data-prep-ready]');
    check('nobody chosen yet: it says so, and cannot be started or saved', [await lines(), await b.eval(`document.querySelector('[data-prep-start]').disabled && document.querySelector('[data-prep-save]').disabled`)], [['must:whom', 'info:noNotes'], true]);
    check('for whom: the classes, and a lesson with a code', await json(`[...document.querySelectorAll('[data-prep-whom] option')].map((e) => e.value)`), ['', 'class-5a', 'class-empty', 'podglad-obszaru']);
    await pick('[data-prep-whom]', 'class-empty');
    check('an empty class is told', [await b.until(`document.querySelector('[data-prep-line="nobody"]') !== null`), await lines()], [true, ['should:nobody', 'info:noNotes']]);
    await pick('[data-prep-whom]', 'class-5a');
    check('a class with pupils', [await gone('[data-prep-line="nobody"]'), await lines()], [true, ['info:noNotes']]);
    check('… and which step has no notes', await json(`[...document.querySelectorAll('[data-prep-line="noNotes"] [data-prep-line-step]')].map((e) => e.innerText)`), ['The shop']);
    await fits('Prepare');
    await shot(b, 'teach-prepare-390-light');
    const notesOut = () => json(`[...document.querySelectorAll('.cg-desk-view')].map((e) => e.innerText).join(' ').includes(${JSON.stringify(MARKER)})`);

    /* -- 2b. Going through the whole lesson: both sides, every question tried, nothing sent. -- */
    /** The step in the list of the desk (the page of the preparation behind it has the same list). */
    const step = (id) => `[data-prep-go] [data-desk-step$=":${id}"]`;
    const goTo = async (id) => { await r.tap(`${step(id)} .cg-desk-go`); return r.arrive(id); };
    const before = await b.eval('window.__room.given().length');
    await r.tap('[data-prep-walk]');
    check('going through it begins with the first step', [await here('[data-prep-go]', 20000), await r.arrive('letter', 20000)], [true, true]);
    check('both sides of the step', [(await r.text('[data-desk-pic="screen"]')).includes('eighty-seven cents'), (await r.text('[data-desk-pic="pupils"]')).includes('eighty-seven cents')], [true, true]);
    check('… and the notes', (await r.text('.cg-desk-say')).includes(`${MARKER} Read the letter aloud`));
    const seen = [await notesOut()];
    await fits('Going through it');
    await shot(b, 'teach-prepare-390-walk');
    /** A question is tried as a pupil: an option, the button that sends it, then the result. */
    const tryIt = async (options) => {
      if (!await here('.cg-prep-device .cg-option:not(:disabled)')) return 'nothing to try';
      for (const o of options) await r.tap(`.cg-prep-device .cg-option:nth-of-type(${o + 1})`);
      if (options.length > 1) await r.tap('.cg-prep-device .wk-btn:not(:disabled)');
      return await here('[data-prep-tried="1"]', 5000) ? 'tried' : 'not tried';
    };
    check('the vote', await r.next('vote'));
    check('… is tried', await tryIt([1]), 'tried');
    seen.push(await notesOut());
    await fits('A question to try');
    await shot(b, 'teach-prepare-390-try');
    await r.tap('[data-desk-close]');
    check('… and shows its result as in class', [await here('[data-prep-closed="1"]'), (await r.text('[data-desk-pic="screen"]')).includes('100')], [true, true]);
    seen.push(await notesOut());
    await r.tap('[data-prep-begin="on"]');
    check('the story is to begin here', await here('[data-prep-begin="off"]'));
    check('the comb', await r.next('comb'));
    seen.push(await notesOut());
    await r.tap(`${step('shop')} .cg-desk-leave`);
    check('a step is left out: Next walks past it', [await b.until(`document.querySelector(${JSON.stringify(step('shop'))}).dataset.deskState === 'left'`), await r.next('way')], [true, true]);
    seen.push(await notesOut());
    await here('[data-desk-choose="o0"]');
    await fits('A choice of ways');
    await r.tap('[data-desk-choose="o0"]');
    check('one way of the choice', await r.arrive('della'));
    seen.push(await notesOut());
    await r.tap('[data-desk-back]');
    await r.arrive('way'); await here('[data-desk-choose="o1"]');
    await r.tap('[data-desk-choose="o1"]');
    check('… and the other one, without beginning anew', await r.arrive('jim'));
    seen.push(await notesOut());
    check('the question of the tower: several', [await r.next('tower'), await tryIt([0, 1])], [true, 'tried']);
    await r.tap('[data-desk-close]'); await here('[data-prep-closed="1"]');
    seen.push(await notesOut());
    check('the question of the story', [await r.next('own'), await tryIt([1])], [true, 'tried']);
    await r.tap('[data-desk-close]'); await here('[data-prep-closed="1"]');
    seen.push(await notesOut());
    check('straight to a step', await goTo('shop'));

    /* A note, written while going through. */
    await r.tap('[data-prep-notes-write="shop"]');
    await here('[data-prep-notes-edit="shop"] textarea');
    await b.eval(`(() => { const e = document.querySelector('[data-prep-notes-edit="shop"] textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(`${MARKER} Hold up the comb.`)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await fits('Writing a note');
    await shot(b, 'teach-prepare-390-notes');
    await r.tap('[data-prep-notes-done]');
    check('a note is written while going through', [await b.until(`JSON.stringify(window.__room.note('shop') ?? '').includes('Hold up the comb')`), (await r.text('.cg-desk-say')).includes('Hold up the comb'), await r.at()], [true, true, 'shop']);
    await b.sleep(400);
    check('… and the lesson stays where it is', [await r.at(), await b.eval(`document.querySelector('[data-desk]').dataset.deskSynced`)], ['shop', '1']);
    check('straight to the last step', [await goTo('end'), await r.next('end')], [true, true]);
    check('at the end there is a way out', await here('[data-prep-finish]'));
    seen.push(await notesOut());
    await r.tap('[data-prep-finish]');
    check('back at the preparation', [await gone('[data-prep-go]'), await here('[data-prepare]')], [true, true]);
    check('not one word of the notes on the big screen or a pupil\'s device, at any step', seen.every((x) => x === false) && seen.length > 8);
    check('nothing was sent while going through it', await b.eval('window.__room.given().length'), before);
    check('what was decided on the way stands in the preparation', [await b.eval(`document.querySelector('[data-desk-step$=":shop"]').dataset.deskState`), await r.has('[data-prep-from-first]')], ['left', true]);
    check('the step that has a note now is no longer named', await gone('[data-prep-line="noNotes"]'));

    /* -- 2c. Saved, changed, and started with one tap on another device. -- */
    check('not saved yet', await b.eval(`document.querySelector('[data-prepare]').dataset.prepSaved`), 'no');
    await r.tap('[data-prep-save]');
    check('saved: it has an address of its own', [await here('[data-prep-saved="yes"]'), (await hash()).split('/').length], [true, 3]);
    const plan = (await json('window.__room.rows()'))[0];
    check('… a paused session of the class, without a code', [plan.areaId, plan.kind, plan.state, plan.joinCode, plan.joinable], ['class-5a', 'lesson', 'paused', null, false]);
    await pick('[data-prep-title]', 'Gifts, on Friday');
    check('a change is kept by itself', [await here('[data-prep-saved="late"]', 2000), await here('[data-prep-saved="yes"]', 6000), await json(`window.__room.configs(${JSON.stringify(plan.sessionId)})`), (await json('window.__room.rows()')).length], [true, true, 2, 1]);
    const keyOf = (step) => b.eval(`window.__room.keyOf('${step}')`);
    const kept = await json(`window.__room.config(${JSON.stringify(plan.sessionId)})`);
    check('… title, beginning and the step left out are in it', [kept.read.title, kept.read.parts[0].start, kept.read.skipped, kept.follow ?? null], ['Gifts, on Friday', { step: 'vote' }, [await keyOf('shop')], null]);
    await b.eval(`window.__room.otherDevice('lekcje')`);
    check('another device has it', [await here('[data-lessons-prepared="1"]', 20000), (await r.text('[data-lessons-plan]')).includes('Gifts, on Friday')], [true, true]);
    await fits('Lessons, one prepared');
    await shot(b, 'teach-lessons-390-prepared');
    await r.tap('[data-lessons-start]');
    check('ONE tap: the desk stands, at the step it was to begin with', [await b.until(`document.querySelector('[data-desk]:not([data-prep-go])') !== null`, 20000), await r.arrive('vote', 20000)], [true, true]);
    await shot(b, 'teach-prepare-390-started');
    const lesson = (await json('window.__room.rows()')).at(-1);
    const run = await json(`window.__room.config(${JSON.stringify(lesson.sessionId)})`);
    check('… a lesson of the class, as prepared', [lesson.areaId, lesson.state, run.follow, run.read.title, run.read.skipped], ['class-5a', 'running', true, 'Gifts, on Friday', [await keyOf('shop')]]);
    await here('[data-desk-close]'); await r.tap('[data-desk-close]'); await gone('[data-desk-close]');
    check('… and Next walks past the step left out', [await r.next('comb'), await r.next('way')], [true, true]);

    /* -- 2d. A second lesson in the same class; go on with the first. -- */
    await b.eval(`window.__room.otherDevice('lekcje')`);
    check('what runs stands first, by the step it stands at; the preparation is still there', [await here('[data-lessons-lesson][data-lessons-state="running"]', 20000), await b.until(`document.querySelector('[data-lessons-goon]').innerText.includes('Whose loss')`), await r.has('[data-lessons-prepared="1"]')], [true, true, true]);
    await fits('Lessons, one running');
    await shot(b, 'teach-lessons-390-running');
    const states = async () => (await json('window.__room.rows()')).filter((x) => x.sessionId !== plan.sessionId).map((x) => x.state);
    await r.tap('[data-lessons-start]');
    check('while one runs, the teacher is asked', [await b.until(`document.querySelector('[role="dialog"], dialog[open]') !== null`), await states()], [true, ['running']]);
    await shot(b, 'teach-lessons-390-ask');
    const answer = (word) => b.eval(`[...document.querySelectorAll('[role="dialog"] button, dialog[open] button')].find((e) => e.innerText.trim() === ${JSON.stringify(word)})?.click()`);
    await answer('Cancel'); await b.sleep(300);
    check('"Cancel" starts nothing', [await states(), await hash()], [['running'], 'lekcje']);
    await r.tap('[data-lessons-start]'); await b.until(`document.querySelector('[role="dialog"], dialog[open]') !== null`);
    await answer('Start');
    check('"Start": the first one is stopped where it stands', [await r.arrive('vote', 20000), await states()], [true, ['paused', 'running']]);
    await b.eval(`window.__room.otherDevice('karte')`);
    check('the card of the class: go on, or start what is prepared', [await here('[data-class-go-on]', 20000), (await r.text('[data-class-start-plan]')).includes('Gifts, on Friday')], [true, true]);
    await fits('The card of the class');
    await b.eval(`window.__room.otherDevice('lekcje')`);
    await here('[data-lessons-state="paused"]', 20000);
    await r.tap('[data-lessons-state="paused"] [data-lessons-goon]');
    check('gone on with the first: it stands where it was, and the second is stopped', [await r.arrive('way', 20000), await states()], [true, ['running', 'paused']]);
    await b.eval(`window.__room.otherDevice('lekcje')`);
    await here('[data-lessons-state="paused"]', 20000);
    await r.tap('[data-lessons-state="paused"] [data-lessons-end]'); await b.until(`document.querySelector('[role="dialog"], dialog[open]') !== null`);
    await answer('End it');
    check('ended: it is gone from the list', [await gone('[data-lessons-state="paused"]'), await states()], [true, ['running', 'finished']]);

    /* -- 2d'. A lesson with a code (no class): the code in view while the pupils come; stopped halfway it is found again here, and waits for them once more. -- */
    await b.eval(`window.__room.otherDevice('lekcje/' + window.__room.episode)`);
    await here('[data-prep-whom]', 20000);
    await pick('[data-prep-whom]', await b.eval(`[...document.querySelectorAll('[data-prep-whom] option')].find((o) => o.textContent.includes('with a code')).value`));
    await b.until(`document.querySelector('[data-prep-start]').disabled === false`); await r.tap('[data-prep-start]');
    const stateOf = async () => (await json('window.__room.rows()')).at(-1).state;
    check('with a code: the desk waits, and the code is in view without a menu', [await here('[data-desk-session="lobby"]', 20000), (await r.text('[data-desk-extra="join"]')).includes('ABC234')], [true, true]);
    await r.tap('[data-desk-go-on]'); await r.arrive('letter', 20000);
    check('… begun: the code steps back under "More"', [await stateOf(), await r.has('[data-desk-extra="join"]')], ['running', false]);
    await r.next('vote');
    await r.tap('.cg-desk-more'); await b.sleep(250);
    await b.eval(`[...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"], .wk-menu button')].find((e) => e.innerText.trim() === 'Stop here')?.click()`);
    await here('[data-desk-session="paused"]');
    await b.eval(`window.__room.otherDevice('lekcje')`);
    check('stopped halfway: the page "Lessons" has it', [await here('[data-lessons-state="paused"]', 20000), (await r.text('[data-lessons-state="paused"]')).includes('with a code'), (await states()).filter((s) => s === 'running').length], [true, true, 1]);
    await fits('Lessons, one with a code stopped');
    await r.tap('[data-lessons-state="paused"] [data-lessons-goon]');
    check('gone on with: first the code again, for the pupils have to join', [await here('[data-desk-session="paused"] [data-desk-go-on]', 20000), await stateOf(), (await r.text('[data-desk-extra="join"]')).includes('ABC234'), (await states()).filter((s) => s === 'running').length], [true, 'paused', true, 1]);
    await r.tap('[data-desk-go-on]');
    check('… then the step where it stood', [await r.arrive('vote', 20000), await stateOf()], [true, 'running']);
    await b.eval(`window.__room.otherDevice('lekcje')`); await here('[data-lessons-prepared="1"]', 20000);

    /* -- 2e. On paper. -- */
    await r.tap('[data-lessons-open]');
    check('the saved one opens again', [await here('[data-prep-saved="yes"]', 20000), await b.eval(`document.querySelector('[data-prep-title]').value`)], [true, 'Gifts, on Friday']);
    const sheet = async (of) => {
      /* The list of steps comes with the questions, and moves what stands below it. */
      await here('[data-prep-steps]', 20000); await here('[data-prep-ready]'); await b.sleep(200);
      await r.tap(`[data-prep-sheet="${of}"]`); await here(`[data-sheet="${of}"]`); await b.sleep(300);
      return { text: await r.text(`[data-sheet="${of}"]`), steps: await json(`[...document.querySelectorAll('[data-sheet-step]')].map((e) => e.dataset.sheetStep.split(':').pop())`), options: await json(`[...document.querySelectorAll('.cg-sheet-options li')].map((e) => e.innerText.replace('✓', '').trim())`), right: await b.eval(`document.querySelectorAll('.cg-sheet-right, .cg-sheet-answer').length`) };
    };
    const forTeacher = await sheet('teacher');
    await fits('The sheet for the teacher');
    await shot(b, 'teach-prepare-390-sheet-teacher');
    await r.tap('[data-sheet-print]');
    check('it prints', await b.eval('window.__printed'), 1);
    await r.tap('[data-sheet-back]'); await here('[data-prep-sheet]');
    const forPupils = await sheet('pupils');
    await fits('The sheet for the pupils');
    await shot(b, 'teach-prepare-390-sheet-pupils');
    check('for the teacher: notes and right answers', [forTeacher.text.includes(`${MARKER} Hair grows.`), forTeacher.text.includes('The whole lesson'), forTeacher.right > 0], [true, true, true]);
    check('for the pupils: neither', [forPupils.text.includes(MARKER), await b.eval(`document.getElementById('root').innerHTML.includes(${JSON.stringify(MARKER)})`), forPupils.right], [false, false, 0]);
    check('the same steps and the same letters on both, the step left out on neither', [forPupils.steps, forPupils.options, forPupils.steps.includes('shop')], [forTeacher.steps, forTeacher.options, false]);

    check('no error on the way', b.problems, []);

    /* -- 2f. What the service and the class were given. -- */
    const service = await b.eval('window.__room.given()');
    check('the service was given nothing of a lesson that can be read', [MARKER, 'Gifts', 'Magi', 'Della', 'comb', 'watch', 'Class 5a'].filter((w) => service.includes(w)), []);
    const all = [];
    for (const x of await json('window.__room.rows()')) all.push(JSON.stringify(await json(`window.__room.opened(${JSON.stringify(x.sessionId)})`)));
    check('… and the devices of the class not one note', [all.length, all.join('').includes(MARKER), all.join('').includes('Gifts, on Friday')], [4, false, true]);

    /* -- 2g. What was planned before; a teacher who may only read. -- */
    await open('old=1&dark=1', 'lekcje');
    check('a plan of the old planner stands under "Older", not among the prepared', [await here('[data-lessons-older]', 20000), await here('[data-lessons-prepared="0"]', 20000)], [true, true]);
    await r.tap('[data-lessons-older] summary');
    check('… with the ways to the plans and the units', await json(`[...document.querySelectorAll('[data-lessons-older] a')].map((e) => e.getAttribute('href'))`), ['#klasy/class-5a/plan', '#klasy/class-5a/jednostki', '#klasy/class-empty/jednostki']);
    await b.eval(`document.querySelector('[data-lessons-older]').scrollIntoView()`);
    await fits('Older');
    await shot(b, 'teach-lessons-390-dark');
    await b.eval(`window.__room.otherDevice('lekcje/' + window.__room.episode)`);
    await here('[data-prep-whom]', 20000); await pick('[data-prep-whom]', 'podglad-obszaru');
    await b.sleep(300);
    await shot(b, 'teach-prepare-390-dark');
    await sheet('teacher');
    check('paper is dark on white, also when the app is dark', await json(`(() => {
      const light = (c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, bl] = x.getImageData(0, 0, 1, 1).data; return (r * 0.3 + g * 0.6 + bl * 0.1) / 255; };
      const paper = document.querySelector('[data-sheet]');
      return [light(getComputedStyle(paper).backgroundColor) > 0.95, [...new Set([...paper.querySelectorAll('*')].filter((e) => e.childElementCount === 0 && e.textContent.trim() !== '' && light(getComputedStyle(e).color) > 0.5).map((e) => e.className || e.tagName))]]; })()`), [true, []]);
    await shot(b, 'teach-prepare-390-dark-sheet');
    await r.tap('[data-sheet-back]'); await here('[data-prep-start]');
    await r.tap('[data-prep-start]');
    const last = async () => { const { areaId, joinCode, state } = (await json('window.__room.rows()')).at(-1); return [areaId, joinCode, state]; };
    check('for a code: a lesson of the base that people can join; it waits for them', [await here('[data-desk-go-on]', 20000), await last()], [true, ['podglad-obszaru', 'ABC234', 'lobby']]);
    await r.tap('[data-desk-go-on]');
    check('… and begins with one more tap', [await r.arrive('letter', 20000), await b.until(`document.querySelector('[data-desk-session="running"]') !== null`), await last()], [true, true, ['podglad-obszaru', 'ABC234', 'running']]);
    await open('reads=1', 'lekcje');
    await here('[data-lessons-prepare]', 20000); await r.tap('[data-lessons-prepare]');
    await here('[data-prep-whom]');
    check('who only reads the base prepares for a class', await json(`[...document.querySelectorAll('[data-prep-whom] option')].map((e) => e.value)`), ['', 'class-5a', 'class-empty']);
    await pick('[data-prep-whom]', 'class-5a');
    await b.until(`!document.querySelector('[data-prep-walk]').disabled`); await r.tap('[data-prep-walk]');
    check('… goes through it and reads the notes, but writes none', [await r.arrive('letter', 20000), (await r.text('.cg-desk-say')).includes(MARKER), await r.has('[data-prep-notes-write]')], [true, true, false]);
    await b.eval(`window.__room.otherDevice('lekcje/' + window.__room.episode)`);
    await here('[data-prep-whom]', 20000); await pick('[data-prep-whom]', 'class-5a'); await b.sleep(200);
    await r.tap('[data-prep-start]');
    check('… and starts it in the class', [await r.arrive('letter', 20000), (await json('window.__room.rows()')).at(-1).areaId], [true, 'class-5a']);
    await b.eval(`window.__room.otherDevice('sesje')`);
    await here('[data-sess-new] summary', 20000); await r.tap('[data-sess-new] summary');
    check('… and has the form for a session, only for their classes', await json(`[...document.querySelectorAll('[data-sess-class] option')].map((e) => e.value)`), ['class-5a', 'class-empty']);
    const many = (await json('window.__room.rows()')).length;
    await r.tap('[data-sess-create]');
    check('… which lies in the area of the class', [await b.until(`window.__room.rows().length === ${many + 1}`), (await json('window.__room.rows()')).at(-1).areaId], [true, 'class-5a']);
    check('no error here either', b.problems, []);

    /* -- 2h. At a computer (pictures, and nothing wider than the window). -- */
    await b.size(1280, 800);
    await open('old=1', 'lekcje'); await here('[data-lessons-prepared]', 20000); await b.sleep(300);
    await shot(b, 'teach-lessons-desktop');
    await b.eval(`window.__room.otherDevice('lekcje/' + window.__room.episode)`);
    await here('[data-prep-whom]', 20000); await pick('[data-prep-whom]', 'class-5a'); await b.sleep(400);
    await shot(b, 'teach-prepare-desktop');
    await b.eval(`document.querySelector('[data-prep-walk]').click()`);
    check('at a computer: it goes through as well, nothing is wider than the window', [await r.arrive('letter', 20000), await b.eval('document.documentElement.scrollWidth <= innerWidth')], [true, true]);
    await b.sleep(400);
    await shot(b, 'teach-prepare-desktop-walk');
  } catch (e) { failed += 1; console.error(`FAIL the browser: ${e instanceof Error ? e.message : e}`, b.problems); await shot(b, 'failed'); } finally { await b.close(); }
}

await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
