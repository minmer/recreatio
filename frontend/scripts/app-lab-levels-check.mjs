/**
 * 2026-12-26 (night order, part 2 points 15 and 16) — THE LEVELS OF A LABORATORY'S TASKS, DOING ONE AGAIN, AND THE TOOLS NEEDED NOW.
 * Pure, without a browser; the repeat on the screen is step 11 of `app-screen-check.mjs`.
 *
 *   1. a try: without anything 3; a wrong Check or a wrong answer 2; help asked for, or not one answer right 1; a method or a tower looked up is no help
 *   2. the first try is always counted, its level written with "done"; states of before read as done, never lower than what is known
 *   3. 24 hours: a repeat that begins earlier is practice (no line, the level stays); later it counts; the best stays, never a lower one
 *   4. two devices: lines united, nothing lost; a program of before reads the same done tasks, hints and answers
 *   5. what a repeat sees (`againPosition`): its task was never done, everything else as it is; the real place keeps all
 *   6. a repeat in a worksheet without a bench (`positionAfterAnswer`): a new round, its own level; the done task stays done
 *   7. the laboratory has the level of its weakest task; nothing before all are done; the map says the same (`labLevelFrom`)
 *   8. tools (`toolsNow`, `boxEntries`): only what an open task needs; gone with the last one; never the one in the hand; `from`; no open
 *      task or a task that does not say it: all tools
 *   9. what a tool does in one sentence (`toolAbout`): every tool of the app's kits, in en, de, pl; a kit's own sentence wins
 *  10. what lies ready (`layReady`) on a real text object: the right marks of the earlier task, none of the own old work, never a bench on
 *      which the task is already done; a scene as it stood when the task opened (`keepWas`)
 *
 *   node scripts/app-lab-levels-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { useLocale } from './i18n-node.mjs';
import { againSheet, benchTasksCourse } from './fixtures/bench-tasks.mjs';

await useLocale('pl');
const dir = await mkdtemp(join(tmpdir(), 'app-lab-levels-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(dir, 'entry.ts'), `
export * from '${app}cogita/workspace/taskLevels';
export * from '${app}cogita/worksheet/run/taskAgain';
export { levelWord, againSays, trySays } from '${app}cogita/worksheet/run/levelWords';
export * from '${app}cogita/worksheet/bench/priorWork';
export { toolsOfTask, needsOfLines } from '${app}cogita/worksheet/bench/taskTools';
export { needsOf, toolsNow } from '${app}pages/motion/bench/toolsNeeded';
export { aboutKey, eachAbout, toolAbout } from '${app}pages/motion/bench/toolAbout';
export { boxEntries, eachTool } from '${app}pages/motion/bench/ui/trayModel';
export { memoryBase } from '${app}cogita/memoryBase';
export { cardLookup } from '${app}cogita/worksheet/worksheetModel';
export { readWorkspace } from '${app}cogita/workspace/workspace';
export { planWorkspace } from '${app}cogita/workspace/workspacePlan';
export { readWorkspaceState, nextPosition, hintEvent, finishedTasks } from '${app}cogita/workspace/workspaceState';
export { goalEvent, goalKey } from '${app}cogita/workspace/workspaceEvidence';
export { positionAfterAnswer, itemLog } from '${app}cogita/worksheet/run/taskRunModel';
export { mergePosition } from '${app}cogita/learn';
export { sheetObjects } from '${app}cogita/worksheet/bench/benchSheet';
export { taskParts, sceneKitsOf } from '${app}cogita/worksheet/bench/sheetCheck';
export { makeObject } from '${app}cogita/worksheet/bench/sheetObjects';
export { benchKitsOfWorld, takeOriginals } from '${app}pages/motion/bench/worldKits';
export { benchWorld } from '${app}pages/motion/bench/useBench';
export { judge } from '${app}pages/motion/bench/verdict';
export { claimOf, paleOf, targetsRead } from '${app}pages/motion/bench/taskWorld';
export { t, loadT } from '${app}core/i18n';
`);
await build({
  entryPoints: [join(dir, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: dir, logLevel: 'error', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
}).catch(async (error) => { await rm(dir, { recursive: true, force: true }); throw error; });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(dir, 'entry.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const NOW = Date.UTC(2026, 11, 26, 12);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const J = { done: true, score: { points: 1, max: 1 }, lines: [], targets: new Map(), pieces: [] };
const place = (...chapters) => ({ flow: 'worksheet:x', step: '', visited: [], at: NOW, chapters });

/* four sentences, tasks that build on each other */
const course = benchTasksCourse();
course.worksheets.push(againSheet());

try {
  /* == 1. one try ==================================================================================================================== */
  const ev = (...lines) => M.levelOfTry(M.tryEvidence(place(...lines), 'a'));
  check('1 nothing asked for, nothing wrong: without help and without mistakes', ev(), 3);
  check('1 a wrong Check: without help', ev(M.tryEvent('a', NOW, 'wrong')), 2);
  check('1 a question answered wrong at first, then right: without help', ev(`ws:m|a|q1|${NOW}|w`, `ws:m|a|q1|${NOW + MIN}|a`), 2);
  check('1 two questions, one wrong: without help; not one right: done, no more (the card has shown the answer)', [ev(`ws:m|a|q1|${NOW}|w`, `ws:m|a|q2|${NOW + MIN}|i`), ev(`ws:m|a|q1|${NOW}|w`, `ws:m|a|q2|${NOW + MIN}|w`)], [2, 1]);
  check('1 help asked for, a hint opened, the first answer with help: done', [ev(M.tryEvent('a', NOW, 'help')), ev(M.hintEvent('a', 1)), ev(`ws:m|a|q1|${NOW}|a`)], [1, 1, 1]);
  check('1 help and a mistake: done; something of another task says nothing here', [ev(M.tryEvent('a', NOW, 'help'), M.tryEvent('a', NOW, 'wrong')), ev(M.tryEvent('b', NOW, 'help'))], [1, 3]);
  check('1 the three levels in words, in three languages, all different', await Promise.all(['en', 'de', 'pl'].map(async (l) => { const b = JSON.parse(await readFile(join(process.cwd(), `src/locales/${l}/bench.json`), 'utf8')); return new Set([1, 2, 3].map((n) => b.level[`l${n}`])).size; })), [3, 3, 3]);

  /* == the worksheet of the base ====================================================================================================== */
  const made = await M.memoryBase(course);
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const set = await lib.cards();
  const sheet = async (ref) => {
    const d = lib.docs('worksheet').find((x) => x.data._ref === ref);
    const ws = M.readWorkspace(d.id, d.data);
    return { ws, plan: M.planWorkspace(ws, M.cardLookup(lib, await lib.contextCards(d.id), set.cards)) };
  };
  const A = await sheet('bt/ws/again');
  const T = await sheet('bt/ws/text');
  const go = (S, had, change) => M.mergePosition(had, M.nextPosition(S.plan, had, change));

  /* == 2. the first try, and states of before ========================================================================================= */
  let pos = go(A, undefined, { events: [M.tryEvent('fire', NOW, 'wrong')], now: NOW });
  pos = go(A, pos, { finished: 'fire', events: [], now: NOW + MIN });
  const fire = { id: 'fire', judged: true };
  check('2 a task without any line of its own evidence keeps the old shape (an old worksheet writes no lines)', pos.chapters.some((x) => x.startsWith('ws:l|fire|')), A.plan.ws.extended);
  let first = go(A, undefined, { events: [M.tryEvent('fire', NOW, 'wrong')], finished: 'fire', now: NOW + MIN });
  check('2 done the first time: its level is written with it', first.chapters.filter((x) => x.startsWith('ws:l')), [M.levelEvent('fire', NOW + MIN, 2)]);
  check('2 …and read back', M.taskStanding(first, fire, true), { level: 2, last: NOW + MIN, kept: true });
  first = go(A, first, { finished: 'fire', events: [M.goalEvent('fire', J, NOW + 2 * MIN, null)], now: NOW + 2 * MIN });
  check('2 finished once more by the same bench: no second line', first.chapters.filter((x) => x.startsWith('ws:l')).length, 1);
  const old = { ...place('ws:d|fire', 'ws:d|q', `ws:m|q|k|${NOW}|i`, 'ws:d|h', M.hintEvent('h', 1)), visited: ['fire', 'q', 'h', 'v'] };
  check('2 a state of before: work Check judged — without help (a wrong Check left no line then); a question right at once — the highest; with a hint — done; only visited — done at least',
    [M.taskStanding(old, fire, true).level, M.taskStanding(old, { id: 'q' }, true).level, M.taskStanding(old, { id: 'h' }, true).level, M.taskStanding(old, { id: 'v', judged: true }, true).level >= 1], [2, 3, 1, true]);
  check('2 not done: no level, whatever lies there', M.taskStanding(old, { id: 'x' }, false), M.NOT_DONE);

  /* == 3. 24 hours, the best stays ==================================================================================================== */
  const had = place('ws:d|a', M.levelEvent('a', NOW, 2));
  const task = { id: 'a', judged: true };
  const repeat = (from, begin, lines = []) => M.repeatEnds({ ...from, chapters: [...from.chapters, ...lines] }, task, begin, begin + 5 * MIN);
  const early = repeat(had, NOW + 23 * HOUR);
  check('3 begun 23 hours later: practice — nothing written, the level stays', [early.level, early.counted, early.best, early.events], [3, false, 2, []]);
  const late = repeat(had, NOW + DAY);
  check('3 begun 24 hours later: counted, the higher level', [late.level, late.counted, late.best, late.events], [3, true, 3, [M.levelEvent('a', NOW + DAY + 5 * MIN, 3)]]);
  const worse = repeat(had, NOW + DAY, [M.tryEvent('a', NOW + DAY + MIN, 'help')]);
  const after = { ...had, chapters: [...had.chapters, M.tryEvent('a', NOW + DAY + MIN, 'help'), ...worse.events] };
  check('3 counted with help: the best stays, and the next one counts 24 hours after this one', [worse.level, worse.best, M.taskStanding(after, task, true).level, M.countsFrom(M.taskStanding(after, task, true)) - (NOW + 2 * DAY)], [1, 2, 2, 5 * MIN]);
  check('3 what happened in an earlier try says nothing of this one', repeat(place('ws:d|a', M.levelEvent('a', NOW, 1), M.hintEvent('a', 2), M.tryEvent('a', NOW - MIN, 'wrong')), NOW + DAY).level, 3);
  const oldDone = place('ws:d|a', M.hintEvent('a', 1));
  check('3 a task done before levels were kept: a repeat counts at once; its level of before is written when the repeat begins, once', [M.countsAt(M.taskStanding(oldDone, task, true), NOW), M.repeatBegins(oldDone, task), M.repeatBegins(had, task)], [true, [M.levelEvent('a', 0, 1)], []]);
  const says = (s, now) => M.againSays(s, now, M.t);
  check('3 said before it begins: practice with the time, counts, the highest is reached — three different sentences', new Set([says({ level: 2, last: NOW, kept: true }, NOW + HOUR), says({ level: 2, last: NOW, kept: true }, NOW + DAY), says({ level: 3, last: NOW, kept: true }, NOW + DAY)]).size, 3);

  /* == 4. two devices, and a program of before ======================================================================================== */
  const phone = { ...had, at: NOW + 3 * DAY, chapters: [...had.chapters, M.levelEvent('a', NOW + DAY, 3)] };
  const desk = { ...had, at: NOW + 4 * DAY, chapters: [...had.chapters, M.levelEvent('a', NOW + 2 * DAY, 1), M.tryEvent('a', NOW + 2 * DAY - MIN, 'help')] };
  const both = [M.mergePosition(phone, desk), M.mergePosition(desk, phone)];
  check('4 united either way: the best level, the last counted try, every line of both', both.map((p) => [M.taskStanding(p, task, true).level, M.taskStanding(p, task, true).last, new Set(p.chapters).size]), [[3, NOW + 2 * DAY, 5], [3, NOW + 2 * DAY, 5]]);
  const plain = (p) => { const s = M.readWorkspaceState(p); return JSON.stringify([[...s.done], [...s.hints], [...s.texts]]); };
  const without = (p) => ({ ...p, chapters: p.chapters.filter((x) => !x.startsWith('ws:l') && !x.startsWith('ws:e')) });
  check('4 what every program reads (done, hints, texts, answers) is the same with and without the new lines', [plain(both[0]) === plain(without(both[0])), [...M.itemLog(both[0], 'a')].length], [true, 0]);
  check('4 a program of before writes on: no line of the new kind is lost', (() => { const next = M.mergePosition(both[0], { ...both[0], at: NOW + 9 * DAY, chapters: ['ws:d|b'] }); return [both[0].chapters.every((x) => next.chapters.includes(x)), M.taskStanding(next, task, true).level]; })(), [true, 3]);

  /* == 5. what a repeat sees ========================================================================================================== */
  const goalLine = (record, at) => M.goalEvent(record, J, at, null);
  const lived = { ...place('ws:d|a', 'ws:d|b', M.hintEvent('a', 2), M.hintEvent('b', 1), `ws:m|a|k|${NOW}|i`, `ws:m|b|k|${NOW}|i`, goalLine('~goal:a', NOW), goalLine('~goal:b', NOW)), visited: ['a', 'b'] };
  const run = { task: 'a', since: NOW + DAY };
  const seen = M.readWorkspaceState(M.againPosition(lived, run, ['~goal:a']));
  check('5 its task was never done, no hint, no answer; the other one as it is', [seen.done.has('a'), seen.done.has('b'), seen.hints.get('a') ?? 0, seen.hints.get('b'), [...M.itemLog(M.againPosition(lived, run), 'a')].length, [...M.itemLog(M.againPosition(lived, run), 'b')].length], [false, true, 0, 1, 0, 1]);
  const keptGoals = (p) => (p.chapters ?? []).filter((x) => x.startsWith('ws:x')).length;
  check('5 its goal is reached anew, the other one\'s stays; the learner\'s place itself is untouched', [keptGoals(M.againPosition(lived, run, ['~goal:a'])), keptGoals(lived), lived.visited], [1, 2, ['a', 'b']]);
  const hinted = { ...lived, chapters: [...lived.chapters, M.tryEvent('a', NOW + DAY + MIN, 'hint')] };
  check('5 a hint opened in the repeat stands there, the ones of before do not', M.readWorkspaceState(M.againPosition(hinted, run)).hints.get('a'), 1);
  check('5 the run is kept as text and read back (a name with | too); nothing else is a run', [M.readAgain(M.againText({ task: 'a|b', since: NOW })), M.readAgain('-'), M.readAgain(null), M.readAgain('')], [{ since: NOW, task: 'a|b' }, null, null, null]);

  /* == 6. a repeat without a bench ==================================================================================================== */
  {
    const p = T.plan.tasks.find((x) => x.id === 't-tower');
    const item = p.items.find((c) => c.kind === 'question');
    const answer = (from, correct, now, since) => M.mergePosition(from, M.positionAfterAnswer(T.plan, from, { task: p.id, item, outcome: { correct, correctness: correct ? 1 : 0 }, given: {}, now, taskHints: 0, items: p.items, since }));
    const one = answer(undefined, true, NOW, 0);
    check('6 answered right at once: the highest level', M.taskStanding(one, { id: p.id }, true).level, 3);
    const poor = answer(undefined, false, NOW, 0);
    check('6 its only answer wrong: the task is done as before, and no more than done', [M.readWorkspaceState(poor).done.has(p.id), M.taskStanding(poor, { id: p.id }, true).level], [true, 1]);
    const again = answer(poor, true, NOW + 2 * DAY + MIN, NOW + 2 * DAY);
    check('6 done again two days later: its own round, counted, higher; done stays done', [M.taskStanding(again, { id: p.id }, true), M.readWorkspaceState(again).done.has(p.id), M.againResult(again, { task: p.id, since: NOW + 2 * DAY })], [{ level: 3, last: NOW + 2 * DAY + MIN, kept: true }, true, { level: 3, counted: true }]);
    const soon = answer(poor, true, NOW + HOUR + MIN, NOW + HOUR);
    check('6 done again an hour later: practice, the level stays', [M.taskStanding(soon, { id: p.id }, true).level, M.againResult(soon, { task: p.id, since: NOW + HOUR })], [1, { level: 3, counted: false }]);
  }

  /* == 7. the laboratory ============================================================================================================== */
  check('7 the weakest task; one not done: nothing yet; no task: nothing', [M.labLevel([3, 2, 3]), M.labLevel([3, 3]), M.labLevel([3, 0]), M.labLevel([])], [2, 3, 0, 0]);
  {
    const ids = A.plan.tasks.map((p) => p.id);
    let p;
    ids.forEach((id, i) => { p = go(A, p, { finished: id, events: id === 'cat' ? [M.tryEvent('cat', NOW, 'help')] : [M.goalEvent(id, J, NOW, null)], now: NOW + i }); });
    const s = M.planStandings(A.plan, p, M.readWorkspaceState(p).done);
    check('7 of a real worksheet: every task its level, the laboratory its weakest', [ids.map((id) => s.tasks.get(id).level), s.lab], [[3, 3, 1, 3], 1]);
    check('7 the map says the same as the bench', M.labLevelFrom(p, A.plan.tasks.map((x) => x.task), M.readWorkspaceState(p).done), 1);
    const part = M.planStandings(A.plan, p, new Set(ids.slice(0, 2)));
    check('7 two of four done: no level of the laboratory, on the map neither', [part.lab, M.labLevelFrom({ ...p, done: undefined }, A.plan.tasks.map((x) => x.task), new Set(ids.slice(0, 2)))], [0, 0]);
  }

  /* == 8. the tools =================================================================================================================== */
  const kitDocs = lib.docs('kit').map((d) => ({ id: d.id, data: d.data }));
  const kits = M.benchKitsOfWorld({ docs: kitDocs, sorts: ['text'], lang: 'pl' });
  const specs = M.sheetObjects(A.ws, A.plan);
  const sk = M.sceneKitsOf(kits);
  const partsOf = (id) => M.taskParts(A.ws, A.plan.tasks.find((p) => p.id === id), sk, () => null);
  const useOf = (id) => M.toolsOfTask(A.plan.tasks.find((p) => p.id === id), partsOf(id), specs);
  const list = (s) => (s === null ? null : [...s].sort());
  check('8 a task that finds places marks; one that counts links links (and marks what it links)', [list(useOf('fire')), list(useOf('say'))], [['mark'], ['link', 'mark']]);
  check('8 a line that says nothing of groups or links: not known; the calculator\'s own line needs nothing of the box',
    [list(M.needsOfLines([{ when: 'x >= 2', about: null, close: null }])), list(M.needsOfLines([{ when: 'appears(350, 5)', about: null, close: null }]))], [null, []]);
  const obj = M.makeObject(specs[0], '', kits, (d) => lib.withKits(d)).object;
  const order = ['fire', 'bread', 'cat', 'say'];
  const group = { id: 'g1', kind: [...kits.marks.keys()][0], name: 'Piec', color: 'accent', letter: 'P' };
  const box = (tasks, inHand = []) => M.boxEntries(kits.toolbox.categories, { kits, groups: [group], objects: [obj], layersOn: [], order, furthest: 99, now: M.toolsNow(tasks, inHand), words: { newGroup: (x) => x } })
    .filter((e) => e.kind !== 'heading' && e.kind !== 'missing').map((e) => (e.kind === 'new' ? 'new' : e.kind === 'each' ? `${e.each}:${Object.values(e.held.bound)[0]}` : e.held.tool.split('#').pop()));
  const use = new Map(order.map((id) => [id, useOf(id)]));
  const all = box({ order, open: [], done: order, use });
  const marks = box({ order, open: ['fire'], done: [], use });
  const links = box({ order, open: ['say'], done: ['fire', 'bread', 'cat'], use });
  const asks = box({ order, open: ['fire'], done: [], use: new Map([['fire', new Set()]]) });
  const isLink = (x) => x === 'connect' || x.startsWith('linkKinds:');
  check('8 only marking is asked for: groups and the new group stand there, nothing that links', [marks.includes('groups:g1'), marks.includes('new'), marks.some(isLink)], [true, true, false]);
  check('8 links are asked for: now they stand there', links.some(isLink), true);
  check('8 a task that only asks: no mark, no link; what looks and notes stays', [asks.some(isLink), asks.includes('groups:g1'), asks.includes('new'), asks.includes('find')], [false, false, false, true]);
  check('8 no open task (a workshop, everything done): every tool; a box without knowledge of the tasks: every tool', [all.some(isLink) && all.includes('new'), JSON.stringify(box({ order, open: ['fire'], done: [] })) === JSON.stringify(all)], [true, true]);
  check('8 one open task that does not say what it needs: every tool', JSON.stringify(box({ order, open: ['fire', 'cat'], done: [], use: new Map([['fire', use.get('fire')], ['cat', null]]) })), JSON.stringify(all));
  const kind = links.find((x) => x.startsWith('linkKinds:')).slice(10);
  const held = { tool: 'each:linkKinds', category: '', bound: { kind } };
  check('8 the one in the hand stays, and only that one', box({ order, open: ['fire'], done: ['say'], use }, [held]).filter(isLink), [`linkKinds:${kind}`]);
  check('8 "from": there while an open task stands at it or after it, gone after the last', [M.toolsNow({ order, open: ['fire'], done: [] }).has('cat'), M.toolsNow({ order, open: ['cat'], done: [] }).has('cat'), M.toolsNow({ order, open: ['say'], done: [] }).has('cat'), M.toolsNow({ order, open: ['fire'], done: ['cat', 'say'] }).has('cat'), M.toolsNow({ order, open: [], done: ['cat'] }).has('cat')], [false, true, true, false, true]);
  check('8 what a tool is for is read from its steps, never from its name', [['mark', { do: [{ mark: 'a', in: 'g' }], on: ['word'] }], ['connect', { do: [{ connect: ['a', 'b'], as: 'k' }], on: [] }], ['find', { do: [{ find: 'x' }], on: [] }], ['remove', { do: [{ remove: 'a' }], on: ['mark'] }], ['only', { do: [{ show: 'only', what: 'g' }], on: [] }], ['split', { do: [{ set: { 'a.split': 'at' } }], on: ['mark'] }]].map(([, tool]) => list(M.needsOf(tool))),
    [['mark'], ['link'], null, [], ['mark'], ['build', 'mark']]);

  /* == 9. the sentence of a tool ====================================================================================================== */
  const taken = M.takeOriginals([{ take: 'bench-text' }, { take: 'bench-scene' }, { take: 'bench-program' }], []).take ?? [];
  const everything = M.benchKitsOfWorld({ docs: taken.map((data, i) => ({ id: `k${i}`, data })), sorts: ['text', 'scene', 'program'], lang: 'pl' });
  for (const lang of ['en', 'de', 'pl']) {
    const about = JSON.parse(await readFile(join(process.cwd(), `src/locales/${lang}/bench.json`), 'utf8')).about;
    const word = (key) => about[key] ?? '';
    const none = [...everything.tools.values(), ...['groups', 'linkKinds', 'layers', 'stock'].map((e) => M.eachTool(e, '', '', []))].filter((x) => { const s = M.toolAbout(x, lang, word); return s.trim() === '' || !/[.!?]$/.test(s.trim()); }).map((x) => x.id);
    check(`9 ${lang}: every tool of the app's kits (${everything.tools.size}) and of the box says in a sentence what it does`, [none, word(M.eachAbout('new')) !== ''], [[], true]);
  }
  check('9 the kit\'s own sentence wins; a tool of the kit\'s own is described by its first step; another tool of a standard name is not taken for it',
    [M.toolAbout({ id: 'k#markIn', do: [{ mark: 'a', in: 'g' }], about: 'Własne.' }, 'pl', (k) => k), M.toolAbout({ id: 'k#moja', do: [{ connect: ['a', 'b'], as: 'k' }] }, 'pl', (k) => k), M.toolAbout({ id: 'k#split', do: [{ find: 'x', as: 'y' }] }, 'pl', (k) => k), M.aboutKey({ id: 'k#x', do: [{ say: 'x' }] })], ['Własne.', 'connect', 'find', null]);
  {
    /* a copy of an original taken into a world before the tools had sentences, and an original as it is now */
    const old = taken.map((d) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'about' ? undefined : v))));
    const setOf = (docs, lang) => M.benchKitsOfWorld({ docs: docs.map((data, i) => ({ id: `o${i}`, data })), sorts: ['text', 'scene', 'program'], lang });
    const lines = (set, lang) => [...set.tools.values()].map((x) => M.toolAbout(x, lang, (k) => `app:${k}`));
    check('9 a copy taken before there were sentences says the same as the original, in each language', ['en', 'de', 'pl'].map((l) => { const a = lines(setOf(old, l), l); return [a.length > 20, a.some((x) => x.startsWith('app:')), JSON.stringify(a) === JSON.stringify(lines(setOf(taken, l), l))]; }), [[true, false, true], [true, false, true], [true, false, true]]);
  }

  /* == 10. what lies ready ============================================================================================================ */
  {
    const written = { [obj.id]: M.shotOf([obj], []).objects[obj.id] };
    const given = M.givenWork([obj]);
    const mark = (a, b, who) => { if (!obj.perform({ mark: 'a', in: 'who' }, { a: [{ object: obj.id, at: { t: 'p', a, b } }], who })) throw new Error('no mark'); };
    const groups = ['g1', 'g2', 'g3'].map((id, i) => ({ ...group, id, name: id, letter: 'XYZ'[i] }));
    const judged = (id, on) => {
      const parts = partsOf(id);
      const j = parts.map((x) => M.judge({ lines: x.lines, targets: x.targets, world: { ...M.benchWorld({ objects: new Map([[obj.id, obj]]), groups: on }), calc: [] }, defaults: kits.defaults }));
      const read = M.targetsRead(parts.flatMap((x) => x.lines), parts.flatMap((x) => x.targets.map((g) => g.id)));
      return { claim: M.claimOf(j, read), holds: j.every((x) => x.done), right: new Set(j.flatMap((x) => x.pieces.filter((q) => q.verdict === 'right' && read.has(q.target)).map((q) => M.addressKey(q.at, q.group)))) };
    };
    const ready = (task, needed, shared, whole = true) => M.layReady({ objects: [obj], written, given, shared, needed, task, whole, built: () => undefined, judge: judged, links: () => [] });
    /* the words of the text, counted from 0: "rozpala piec" 3–4 are the target's, "niesie chleb" 6–7 */
    mark(2, 4, 'g1'); mark(6, 7, 'g2'); mark(10, 12, 'g3');
    const shared = M.shotOf([obj], groups);
    check('10 the bench of the learner: every task holds there', ['fire', 'bread', 'cat'].map((id) => judged(id, groups).holds), [true, true, true]);
    const r = ready('bread', ['fire'], shared);
    M.layShot([obj], r.shot, written);
    check('10 "bread" again: the marks of the task before it lie there, its own do not; nothing is missing', [judged('fire', r.shot.groups).holds, judged('bread', r.shot.groups).holds, obj.members().map((m) => m.group), r.missing], [true, false, ['g1'], []]);
    check('10 the groups of the earlier work only', r.shot.groups.map((g) => g.id), ['g1']);
    /* the group of the earlier task with a mark more: only its right pieces */
    M.layShot([obj], { objects: {}, groups: [] }, written);
    mark(2, 4, 'g1'); mark(14, 15, 'g1'); mark(6, 7, 'g2');
    const one = ready('bread', ['fire'], M.shotOf([obj], groups));
    M.layShot([obj], one.shot, written);
    check('10 a mark more in the group of the earlier task: only what is right for it lies there', [obj.members().map((m) => m.at.at.a), judged('fire', one.shot.groups).holds, one.missing], [[2], true, []]);
    /* what was taken off the bench later cannot lie ready: it is said */
    M.layShot([obj], { objects: {}, groups: [] }, written);
    mark(6, 7, 'g2');
    const lost = ready('bread', ['fire'], M.shotOf([obj], groups));
    M.layShot([obj], lost.shot, written);
    check('10 the earlier result is no longer on the bench: named, and the own old work does not lie there', [lost.missing, judged('bread', lost.shot.groups).holds], [['fire'], false]);
    check('10 a task that builds on nothing begins from nothing', [JSON.stringify(ready('cat', [], shared).shot), ready('cat', [], shared).missing], [JSON.stringify({ objects: written, groups: [] }), []]);
    check('10 what a task builds on, through all steps, in the order of the worksheet', [M.tasksBefore(A.ws, 'say'), M.tasksBefore(A.ws, 'fire')], [['fire', 'bread'], []]);
    check('10 never one that is already the solution, the first of equals', [M.bestReady([{ shot: 1, holds: 2, solved: true }, { shot: 2, holds: 1, solved: false }, { shot: 3, holds: 1, solved: false }])?.shot, M.bestReady([{ shot: 1, holds: 2, solved: true }])], [2, null]);
    /* a scene, as it stood when the task opened */
    const w1 = M.keepWas(null, 's', ['b'], { o1: { things: [1] } }, NOW);
    check('10 a scene is kept when a task opens, the first time only', [M.wasFor(w1, 'b'), M.wasFor(w1, 'c'), M.keepWas(w1, 's', ['b'], { o1: { things: [2] } }, NOW + 1)], [{ o1: { things: [1] } }, null, null]);
    const big = { o1: { things: 'x'.repeat(M.WAS_MAX * 0.7) } };
    const w3 = M.keepWas(M.keepWas(w1, 's', ['c'], big, NOW + 1), 's', ['d'], big, NOW + 2);
    check('10 the copies keep to their room: the oldest go first', [M.wasFor(w3, 'b'), M.wasFor(w3, 'c'), M.wasFor(w3, 'd') !== null, JSON.stringify(w3.objects.was).length <= M.WAS_MAX], [null, null, true, true]);
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
console.log(`\napp-lab-levels-check: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
