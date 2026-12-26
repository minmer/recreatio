/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F4, F5) — THE PUPILS' DEVICES IN A LESSON, AND THE CLASS ON ITS OWN, TOGETHER.
 *   1. without a browser: when a device says "Look to the front" and when it follows the big screen; what a run on their own opens (and what
 *      the website of before makes of it); the word a device sends about its place (at most every 5 s, the end at once, again after a
 *      failure, never an answer); the teacher's list (sorted, counted, away); which answers count for the pupil; what a teacher can choose;
 *   2. in a real browser: the big screen, two pupils and the desk over one service made here (`harness/ownTogether.tsx`: the real follow
 *      session, sealed events, real learners that keep their places) — a question comes by itself and goes away; an answer given without a
 *      network arrives once and counts; everybody alone in a story, "Back to the front", on where they were, also after a reload and after a
 *      phone was closed; a laboratory and a tower; the big screen on the own device, enlarged; nothing readable in what was sent.
 *
 *   node scripts/app-own-together-check.mjs       (OWN_SHOTS=<dir> keeps pictures; NO_BROWSER=1 leaves part 2 out)
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBrowser } from './harness/cdp.mjs';
import { ownWorld } from './harness/lessonWorld.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'app-own-together-'));
const app = join(process.cwd(), 'src/app/').split('\\').join('/');
let passed = 0;
let failed = 0;
const check = (name, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* == 1. Without a browser ========================================================================================================= */
await writeFile(join(workspace, 'entry.ts'), `
export * from '${app}cogita/follow/followModel';
export * from '${app}cogita/follow/pupilWhere';
export { countedBefore, votesToCount } from '${app}cogita/follow/keptVotes';
export { ownChoices, ownSteps, behindOwn } from '${app}cogita/lesson/desk/ownThings';
export { lessonNow, voteOpen } from '${app}cogita/lesson/lessonEvents';
export { memoryBase } from '${app}cogita/memoryBase';
`);
await build({
  entryPoints: [join(workspace, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$|\?url$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(workspace, 'entry.js')).href);

let seq = 0;
const T0 = Date.parse('2026-12-26T08:00:00Z');
const ev = (kind, body, at = T0 + seq * 1000) => ({ event: { kind, seq: ++seq, sessionId: 's', eventId: `e${seq}`, epoch: 1, sealed: null, plain: null, createdAt: new Date(at).toISOString() }, body });
const base = { title: 'Class 1a', follow: true, classArea: 'A', library: 'L' };
const fromDesk = ev('config', { ...base, parts: [{ flow: 'F' }] });
const older = ev('config', base);
const slide = ev('step', { at: 1, flow: 'F', step: 's1', kind: 'show', title: 'One', entity: null });
const map = ev('follow-map', { view: 'V', cam: null, chosen: null, mode: 'all', slice: [], at: 1 });

{ // -- "Look to the front"
  const screen = (on, at) => ev('big-screen', { screen: 'w1', on, at: 0 }, at);
  const show = (list, clock, asking = false, mine = false) => m.pupilView(m.followNow(list, false, clock), asking, mine);
  check('front: with a big screen a device is quiet between the questions', show([fromDesk, slide, screen(true, T0)], T0 + 1000), 'front');
  check('front: … a question comes by itself, and what was taken onto the device stays there', [show([fromDesk, slide, screen(true, T0)], T0 + 1000, true), show([fromDesk, slide, screen(true, T0)], T0 + 1000, false, true)], ['lesson', 'lesson']);
  check('front: without a big screen the device shows what the class sees', [show([fromDesk, slide], T0), show([fromDesk, slide, screen(true, T0), screen(false, T0 + 5000)], T0 + 6000)], ['lesson', 'lesson']);
  check('front: a big screen that is not heard for 2½ minutes is not there', [show([fromDesk, slide, screen(true, T0)], T0 + 149_000), show([fromDesk, slide, screen(true, T0)], T0 + 151_000)], ['front', 'lesson']);
  const said = (word) => [fromDesk, slide, screen(true, T0), ev('follow-pupils', { show: word })];
  check('front: what the teacher says goes before the big screen', [show(said('same'), T0), m.followNow(said('front'), false, T0 + 1e9).pupils, m.followNow(said('front')).pupilsSaid], ['lesson', 'front', 'front']);
  check('front: nothing was said — the desk may not write a word of its own into the lesson', m.followNow([fromDesk, slide, screen(true, T0)], false, T0).pupilsSaid, null);
  check('front: an older lesson, led on the map alone, stays as it was', [m.followNow([older, map, screen(true, T0)], false, T0).pupils, show([older, map, screen(true, T0)], T0)], ['same', 'map']);
}

const story = { flow: 'F', step: 's3', episode: 'E', resume: true, title: 'The gift' };
const focus = { view: 'V', cam: null, chosen: null, mode: 'all', slice: [], at: 9 };
const own = (run) => ev('follow-mode', { mode: 'path', focus, run, at: 77 });
{ // -- On their own: what is opened, and what a device with the website of before makes of it
  const f = m.followNow([fromDesk, slide, own(story)]);
  check('own: a story lies over everything', [f.content, m.pupilView(f, false, false), m.ownThingOf(f.run), f.run.title], ['own', 'own', { what: 'story', id: 'E' }, 'The gift']);
  const lab = m.followNow([fromDesk, own({ flow: 'worksheet:W', step: 'lab', lab: 'W', resume: true })]);
  const arena = m.followNow([fromDesk, own({ flow: 'arena:T', step: 'arena', arena: 'T', resume: true })]);
  const path = m.followNow([fromDesk, own({ flow: 'F', step: 's1', resume: true })]);
  check('own: a laboratory, a tower, a path', [lab, arena, path].map((x) => [x.content, m.ownThingOf(x.run)]), [['own', { what: 'lab', id: 'W' }], ['own', { what: 'arena', id: 'T' }], ['own', { what: 'path', id: 'F' }]]);
  const before = m.followNow([older, map, own({ flow: 'F', step: 's3' })]);
  check('own: "from here, alone" of the map stays what it was (the teacher\'s way on the pupil\'s map)', [before.content, before.mode, m.isOwnRun(before.run)], ['map', 'path', false]);
  const back = [fromDesk, slide, own(story), ev('follow-mode', { mode: 'mirror', focus: null, run: null, at: 80 })];
  check('own: back to the front, and the step sent once more is there', [m.followNow(back).content, m.followNow([...back, ev('step', { ...slide.body })]).content], ['none', 'slide']);
  check('own: "on their own again" finds what they did last', [m.lastOwnRun(back).episode, m.lastOwnRun([fromDesk, slide])], ['E', null]);
  /* The website of before reads a run like this: both words, or it is "explore the map" (`readRun` until 2026-12-26). */
  const oldRun = (r) => (typeof r.flow === 'string' && r.flow !== '' && typeof r.step === 'string' && r.step !== '' ? 'opens' : 'nothing');
  check('the website of before: every run names a way and a step', [story, lab.run, arena.run, path.run].map(oldRun), ['opens', 'opens', 'opens', 'opens']);
}

{ // -- The word about the place
  const out = [];
  let fail = false;
  const s = m.whereSender(async (w) => { if (fail) throw new Error('no network'); out.push(w.step + (w.state === 'done' ? '!' : '')); }, 60);
  const at = (step, state = 'here') => ({ step, done: 1, total: 9, state });
  s.tell(at('a')); await wait(15);
  s.tell(at('b')); s.tell(at('c')); s.tell(at('c'));
  check('place: the first at once, the next ones wait', out.join(' '), 'a');
  await wait(120);
  check('place: … and only the newest goes out', out.join(' '), 'a c');
  fail = true; await wait(70); s.tell(at('d')); await wait(30); fail = false; await wait(150);
  check('place: after a failure it is sent again', out.join(' '), 'a c d');
  s.tell(at('e', 'done')); await wait(10);
  check('place: the end goes at once', out.join(' '), 'a c d e!');
  s.tell(at('f')); s.stop(); await wait(10); s.tell(at('g')); await wait(100);
  check('place: closed, what still waits goes out, then nothing more', out.join(' '), 'a c d e! f');
  const sent = m.whereEvent('p', { what: 'lab', id: 'W' }, { step: 't1', done: 1.4, total: 2, state: 'here', given: 'an answer', text: 'more' }, 5);
  check('place: no answer and no other word can get into it', Object.keys(sent).sort(), ['at', 'done', 'id', 'participant', 'state', 'step', 'total', 'what']);
  const open = m.readWhere(m.whereEvent('p', { what: 'lab', id: 'W' }, { step: 't1', done: 1, total: 4, state: 'here', left: ['t2', 7, '', 't3'] }, 5));
  check('place: what is still open goes along, by id only; the desk has it', [open.left, m.ownRows([ev('join', { participant: 'p', name: 'Pia' }), ev('progress', open)], { what: 'lab', id: 'W' }, null, 0).map((r) => r.left)], [['t2', 't3'], [['t2', 't3']]]);
  check('place: the progress of a unit is not read as one', [m.readWhere({ participant: 'p', stage: 'x' }), m.readWhere({ ...sent, what: 'else' }), m.readWhere(sent).step], [null, null, 't1']);
}

{ // -- The teacher's list
  const thing = { what: 'story', id: 'E' };
  const join_ = (p, name) => ev('join', { participant: p, name });
  const place = (p, done, state = 'here', id = 'E') => ev('progress', { participant: p, what: 'story', id, step: `s${done}`, done, total: 4, state, at: 1 });
  const list = [join_('P1', 'Zoe'), join_('P2', 'Adam'), join_('P3', 'Mia'), join_('P4', 'Ben'), join_('P5', 'Eva'), place('p1', 2), place('p2', 4, 'done'), place('p3', 1), place('p4', 3, 'here', 'another'), place('p5', 1), place('p1', 3)];
  const rows = m.ownRows(list, thing, null, 0);
  check('list: not begun, then who is furthest back, the finished last; within that by name', rows.map((r) => `${r.name} ${r.group} ${r.done}`), ['Ben none 0', 'Eva here 1', 'Mia here 1', 'Zoe here 3', 'Adam done 4']);
  const clock = T0 + 1e7;
  const heard = m.lastHeard(list, [{ participant: 'p1', ago: 1000 }, { participant: 'p3', ago: 61_000 }], clock);
  const seen = m.ownRows(list, thing, heard, clock);
  check('list: away is who was not heard for a minute', seen.filter((r) => !r.away).map((r) => r.name), ['Zoe']);
  check('list: counted; who finished may go', m.ownCounts(seen), { done: 1, here: 3, none: 1, away: 3, total: 5 });
  check('list: without a room nobody counts as away', rows.some((r) => r.away), false);
}

{ // -- Which answers count for the pupil
  const card = (about) => ({ id: 'c', about, answer: { form: 'one', options: ['a', 'b'], correct: 1 } });
  const ask = (index, more = {}) => ev('question', { index, round: 1, flow: 'F', step: `q${index}`, ...more });
  const reveal = (index, about = ['T']) => ev('reveal', { index, card: card(about) });
  const list = [ask(0), reveal(0), ask(1, { round: 2 }), reveal(1), ask(2, { predict: true }), reveal(2), ask(3), reveal(3, []), ask(4), ev('poll', { index: 5 }), ev('pollend', { index: 5 })];
  const sent = new Map([[0, 1], [1, 1], [2, 0], [3, 1], [4, 1], [5, 0]]);
  const first = m.votesToCount(list, sent, new Set());
  check('counts: the first round of a question about a tower; not a second round, not a prediction, not a class question, not before it was shown', [first.count.map((c) => c.index), [...first.settled]], [[0], [0, 1, 2, 3, 5]]);
  check('counts: once', m.votesToCount(list, sent, new Set(first.settled)), { count: [], settled: [] });
  const known = [{ key: 'k', via: 's', at: 1000 }];
  check('counts: loaded again before it was put away — recognised by question, lesson and moment', [m.countedBefore(known, 'k', 's', 3000), m.countedBefore(known, 'k', 's', 60_000), m.countedBefore(known, 'k', 'other', 1000), m.countedBefore(known, 'x', 's', 1000)], [true, false, false, false]);
}

{ // -- What the teacher can choose
  const made = await m.memoryBase(ownWorld());
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const { cards } = await lib.cards();
  const flow = lib.byImportRef('m/f', 'flow').id;
  const c = m.ownChoices(lib, cards, { flow, step: 'tower' });
  check('choice: this story from here and from its beginning', c.story.map((x) => [x.how, x.run.step, x.run.resume]), [['here', 'tower', true], ['start', 'letter', true]]);
  check('choice: the laboratory and the towers of the step', [c.labs.map((x) => x.name), c.arenas.map((x) => x.name)], [['The purse'], ['Giving']]);
  check('choice: every run can be read by the website of before', [...c.story, ...c.labs, ...c.arenas, ...c.stories, ...c.otherLabs].every((x) => x.run.flow !== '' && x.run.step !== ''));
  check('choice: at the first step there is only one way into the story', m.ownChoices(lib, cards, { flow, step: 'letter' }).story.map((x) => x.how), ['start']);
  const lab = c.labs[0];
  const steps = m.ownSteps(lib, { what: 'lab', id: lab.run.lab }, lab.run, () => '');
  check('list: a task of a laboratory has its name', [steps.nameOf('t1'), steps.nameOf('nowhere')], ['Count the money', '']);
  check('behind it: a map of the base, for a device with the website of before', m.behindOwn(lib, null, lab.run) !== null);
}

/* == 2. In a real browser ========================================================================================================== */
if (findBrowser() === null) {
  if (process.env.NO_BROWSER === '1') console.log('skip part 2 (no browser)');
  else { failed += 1; console.error('FAIL no browser found (NO_BROWSER=1 leaves part 2 out)'); }
} else if (process.env.NO_BROWSER !== '1') {
  const { ownTogetherInBrowser } = await import('./harness/ownTogether.mjs');
  /* OWN_SHOTS=<folder>: pictures there; OWN_MORE='dark=1' or 'lang=pl': the same in the dark or in another language (pictures with that name). */
  await ownTogetherInBrowser(workspace, check, process.env.OWN_SHOTS ?? '', process.env.OWN_MORE ?? '');
}

await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
