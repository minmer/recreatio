/**
 * 2026-12-22 — CONSTRAINTS: FREE TO SELECT, HONEST TO JUDGE (order §7, ledger V1–V11, R11, the judging side of S6) — pure, no browser.
 *
 *   1. every row of "Cases for the constraints" (order §12) on a small neutral text written for this check (six short verses about a
 *      baker, a miller and the children of a village — test wording, no course): exactly · with or without the full stop · a word or
 *      two more · one word less of five · half · the whole verse · named differently · one more not mentioned · one from `not` ·
 *      split in two groups · nothing · everything but the bonus · Check twice without a change · a change after a ✓;
 *   2. V3 groups matched by content (names swapped), the exact assignment; V4 levels and points (bonus outside the denominator,
 *      `never` blocks, `should` does not, close = half or `closePoints`); V5 `live` defaults; V6 one message, help one step further
 *      only after a change, the author's `say`; V7 never the words of the solution; V8 the default sentences in en/de/pl;
 *   3. V9 points reach the criteria (`{ goal, line }`, `{ goal, points }`, `{ goal }` in `Condition`, `workspaceEvidence.ts`);
 *   4. V10 a `checks` kit (`checks-base`, used by name with params and margins; a world's own kit by lasting name) and `samples`
 *      replayed through the grader, with the three warnings;
 *   5. R11 the calculator's lines: an intermediate result, a consequential error recognised, or the reason why not;
 *   6. the whole way through the real grader (`checkInteractive`): a text-lab question with targets graded line by line, its `solved`
 *      at the full score, a half answer partly; an old goal (`[{ when, label }]`) graded exactly as before; the checklist drawn;
 *   7. (WB-PROGRAM-7) goal lines over time on a program object are taken from its own run, never from the values at the end;
 *   8. a scene object computes its lines itself (`line(when)`, compiled before it runs: period, max, happened; its group functions);
 *   9. the calculator's own lines (`calcLinesOf`) computed again by the calculator (`calcLinesWith`): a consequential error, also in an
 *      answer that keeps the strip; a wrong last step is no consequential error;
 *  10. V9 in the worksheet's own check (`workspaceGraph.ts`);
 *  11. (WB-VERDICT-15) where records of a Check meet: all copies merged on reading (two devices, either order, the same moment), an
 *      unreadable copy never replaces a readable one, a long record shortened before it is written (never cut inside its JSON).
 *
 *   node scripts/app-goal-verdict-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
const store = await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-goal-verdict-'));
const entry = join(workspace, 'entry.tsx');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * as V from '${app}pages/motion/bench/verdict';
export * as P from '${app}pages/motion/bench/places';
export * as G from '${app}pages/motion/scene/goal';
export { t } from '${app}core/i18n';
export { GoalList } from '${app}pages/motion/scene/GoalList';
export { TaskPanel } from '${app}pages/motion/bench/ui/TaskPanel';
export { partGoals } from '${app}cogita/worksheet/bench/sheetCheck';
export { TextRun } from '${app}pages/motion/text/textRun';
export { readTextWorld } from '${app}pages/motion/text/textModel';
export { drawingOf } from '${app}pages/motion/drawing';
export { Program } from '${app}pages/motion/liveRun';
export { readSceneTask, replaySamples, judgeAnswer, readBenchGiven, sampleNoteText, solutionGiven } from '${app}cogita/sceneTask';
export { checkInteractive, interactiveSpec } from '${app}cogita/interactive';
export { readCondition, conditionJson, readWorkspace } from '${app}cogita/workspace/workspace';
export { evaluateCriteria, goalHolds, goalEvent, goalRecord, keptRecord } from '${app}cogita/workspace/workspaceEvidence';
export { validateWorkspace, EVIDENCE_CODES } from '${app}cogita/workspace/workspaceGraph';
export { readWorkspaceState, textEvent, TEXT_MAX, GOAL_TEXT } from '${app}cogita/workspace/workspaceState';
export { mergePosition } from '${app}cogita/learn';
export { makeProgramObject } from '${app}pages/motion/bench/objects/programObject';
export { runProgram } from '${app}pages/motion/program/programRun';
export { sceneObject } from '${app}pages/motion/bench/objects/sceneObject';
export { calcLinesOf, calcLinesWith } from '${app}cogita/calc/calcModel';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', nodePaths: [join(process.cwd(), 'node_modules')],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
  outfile: join(workspace, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});

globalThis.BroadcastChannel = undefined;
let passed = 0;
const ok = (label) => { passed += 1; console.log(`ok   ${label}`); };

/* -- the neutral text (test wording, written for this check) ----------------------------------------------------------------------- */
const VERSES = [
  { loc: 'T 1', text: 'The baker woke before dawn and lit the oven.' },
  { loc: 'T 2', text: 'Then the miller came with two sacks of flour.' },
  { loc: 'T 3', text: 'The baker thanked him and paid him in bread.' },
  { loc: 'T 4', text: 'Together they watched the loaves rise, and the miller laughed.' },
  { loc: 'T 5', text: 'At noon the children of the village ran in.' },
  { loc: 'T 6', text: 'They ate the warm bread and sang for the baker.' }
];
const TEXTS = [{ id: 'tx', loc: 'T 1-6', label: 'Bakery (test)', verses: VERSES }];
/* who is who: the miller (three places: eight words, three, one), the children (seven and five words; "and sang" may be taken; "the
   baker" in T 6 must not), the baker (a bonus) */
const TARGETS = {
  miller: { label: 'Miller', places: [{ id: 'm1', text: 'tx', loc: 'T 2', words: [2, 9] }, { id: 'm2', text: 'tx', loc: 'T 4', words: [8, 10] }, { id: 'm3', text: 'tx', loc: 'T 3', words: [4, 4] }] },
  children: {
    label: 'Children', places: [{ id: 'c1', text: 'tx', loc: 'T 5', words: [3, 9] }, { id: 'c2', text: 'tx', loc: 'T 6', words: [1, 5] }],
    also: [{ text: 'tx', loc: 'T 6', words: [6, 7] }], not: [{ id: 'n1', text: 'tx', loc: 'T 6', words: [9, 10], why: 'The one they sing for is not one of them.' }]
  },
  baker: { label: 'Baker', places: [{ id: 'b1', text: 'tx', loc: 'T 1', words: [1, 2] }, { id: 'b2', text: 'tx', loc: 'T 3', words: [1, 2] }] }
};
const GOAL = [
  { id: 'groups', when: 'count(groups()) >= 2', label: 'At least two groups' },
  { id: 'bonus', when: "found('baker') >= 2", level: 'bonus', points: 1, label: 'You also saw the baker' }
];
const CHECK = [{ use: 'every-place', params: { of: 'miller' }, points: 4, id: 'miller' }, { use: 'every-place', params: { of: 'children' }, points: 2, id: 'children' }];

try {
  const m = await import(pathToFileURL(join(workspace, 'entry.mjs')).href);
  const { V, P, G } = m;
  const run = new m.TextRun(m.readTextWorld({ texts: TEXTS }));
  const functions = run.functions();
  const names = {}; run.publish(names);
  /* words n1…n2 of a verse → the words of the whole text (as a finger takes them) */
  const words = functions.get('words');
  const W = (loc, n1, n2 = n1) => { const r = words.run(['tx', loc]); const w = (n) => r.find((x) => x.fields.n === n).fields.w; return [w(n1), w(n2)]; };
  const task = m.readSceneTask({ kind: 'build', targets: TARGETS, goal: GOAL, check: CHECK });
  assert.ok(task !== null && task.extended && task.problems.length === 0, `the task reads: ${JSON.stringify(task?.problems)}`);
  assert.deepEqual(task.lines.map((l) => [l.id, l.level, l.points]), [['groups', 'must', 1], ['bonus', 'bonus', 1], ['miller', 'must', 4], ['children', 'must', 2]]);
  const member = (group, [a, b]) => ({ group, at: { object: 'text', at: { t: 'tx', a, b } } });
  /**
   * The bench as a verdict sees it: { id: [name, [pieces…]] } — marked on a text of its own, the members as the text object gives
   * them (`{ mark, g, t, a, b }`), its names and functions (`groups()`, `members(g)` of the text go first), the bench's registry.
   */
  const world = (groups, extra = {}) => {
    const registry = Object.entries(groups).map(([id, [name]]) => ({ id, kind: 'person', name, color: 'v1', letter: name.slice(0, 1) }));
    const r = new m.TextRun(m.readTextWorld({ texts: TEXTS }));
    r.setGroups(() => registry.map((g) => ({ id: g.id, name: g.name, letter: g.letter, kind: g.kind })));
    for (const [id, [, spans]] of Object.entries(groups)) for (const [a, b] of spans) assert.ok(r.mark('tx', a, b, id) !== null, `marked ${id} ${a}-${b}`);
    const members = r.state().segs.filter((g) => g.cat !== null).map((g) => ({ group: g.cat, at: { object: 'text', at: { mark: g.id, g: g.cat, t: g.t, a: g.a, b: g.b } } }));
    const own = {}; r.publish(own);
    return { groups: registry, members, names: own, functions: r.functions(), ...extra };
  };
  const judgeOf = (groups, extra = {}, t = task) => V.judge({ lines: t.lines, targets: t.targets, world: world(groups, extra) });
  const line = (j, id) => j.lines.find((l) => l.id === id);
  const checkOf = (j, memory = V.NO_CHECK, t = task) => V.check(memory, j, t.lines, t.targets);
  const M1 = W('T 2', 2, 9); const M2 = W('T 4', 8, 10); const M3 = W('T 3', 4);
  const C1 = W('T 5', 3, 9); const C2 = W('T 6', 1, 5); const ALSO = W('T 6', 6, 7); const NOT = W('T 6', 9, 10);
  const B1 = W('T 1', 1, 2); const B2 = W('T 3', 1, 2); const DAWN = W('T 1', 4, 5); const VERSE4 = W('T 4', 1, 10);
  const FULL_M = [M1, M2, M3];
  const FULL_C = [C1, C2];
  const messages = [];
  const said = (msg) => { const text = V.checkText(msg); messages.push(text); return text; };

  /* -- 1. places in words (rules 1–5) ------------------------------------------------------------------------------------------------ */
  const place = V.wordPlaces(functions).place;
  const span = (p, i = 0) => place(G.readTargetPlace(p, i));
  assert.deepEqual([span(TARGETS.miller.places[0]).a, span(TARGETS.miller.places[0]).b, span(TARGETS.miller.places[0]).unit], [...M1, W('T 2', 1, 9)], 'a place in words, with its verse');
  const rule = { fit: 0.6, slack: 2, whole: false };
  const cmp = (p, [a, b]) => P.comparePlace(span(p), { key: 'text:tx', a, b }, rule);
  /* a finger's selection by characters → the words it touches: the full stop is no word */
  const byChars = (loc, from, to) => {
    const r = words.run(['tx', loc]);
    const text = VERSES.find((v) => v.loc === loc).text;
    let at = 0;
    const hit = r.filter((x) => { const s = text.indexOf(x.fields.word, at); at = s + x.fields.word.length; return s < to && from < at; });
    return [hit[0].fields.w, hit[hit.length - 1].fields.w];
  };
  const t4 = VERSES[3].text;
  const withStop = byChars('T 4', t4.indexOf('the miller'), t4.length);
  const withoutStop = byChars('T 4', t4.indexOf('the miller'), t4.length - 1);
  assert.deepEqual(withStop, withoutStop, 'the full stop is no word');
  assert.deepEqual(withStop, M2);
  assert.equal(cmp(TARGETS.miller.places[1], withStop).match, 'found');
  assert.equal(cmp(TARGETS.miller.places[0], M1).match, 'found');
  assert.equal(cmp(TARGETS.miller.places[0], W('T 2', 1, 9)).match, 'found', 'one word more at the beginning');
  assert.equal(cmp(TARGETS.miller.places[1], W('T 4', 6, 10)).match, 'found', 'two words more at the beginning');
  assert.equal(cmp(TARGETS.miller.places[1], W('T 4', 3, 10)).match, 'close', 'five words more: three beyond the slack — 3/6');
  assert.equal(cmp(TARGETS.children.places[1], W('T 6', 2, 5)).match, 'found', 'one word less of five: 4/5 ≥ 0.6');
  assert.equal(cmp(TARGETS.miller.places[0], W('T 2', 2, 5)).match, 'close', 'half of eight: 0.5 — close');
  assert.equal(cmp(TARGETS.miller.places[0], W('T 2', 2, 3)).match, 'none', 'two words of eight: below half the fit');
  const whole = cmp(TARGETS.miller.places[1], VERSE4);
  assert.deepEqual([whole.match, whole.wholeUnit], ['close', true], 'the whole verse for three words: close');
  assert.equal(P.comparePlace(span(TARGETS.miller.places[1]), { key: 'text:tx', a: VERSE4[0], b: VERSE4[1] }, { ...rule, whole: true }).match, 'found', '"whole": true — the verse counts');
  assert.equal(P.touches(span(TARGETS.children.not[0]), { key: 'text:tx', a: NOT[0], b: NOT[1] }, 2), true, 'the `not` place itself');
  assert.equal(P.touches(span(TARGETS.children.not[0]), { key: 'text:tx', a: NOT[0] - 3, b: NOT[0] }, 2), false, 'one word of `not` at the edge of a longer piece is within the slack');
  ok('V1 rules 1–5: only words (the full stop is none), slack free at each end, fit 0.6 found / from half close, the whole verse close (found with "whole"), touching `not`');

  /* -- the table of cases ------------------------------------------------------------------------------------------------------------ */
  const exact = judgeOf({ g1: ['Miller', FULL_M], g2: ['Children', FULL_C] });
  assert.deepEqual(['groups', 'miller', 'children'].map((id) => line(exact, id).verdict), ['right', 'right', 'right']);
  ok('case: exactly the place → right');
  {
    /* 2026-12-26 (owner) — the place is right, its group is missing or wrong: the goal says it, verdict and points stay */
    const looseAt = (...spans) => ({ loose: spans.map(([a, b], i) => ({ object: 'text', at: { mark: `s${i}`, g: null, t: 'tx', a, b } })) });
    const strays = (j) => ['groups', 'bonus', 'miller', 'children'].map((id) => line(j, id).stray);
    const alone = judgeOf({}, looseAt(M1));
    assert.deepEqual([strays(alone), line(alone, 'miller').verdict, alone.score.points], [[null, null, 'noGroup', null], 'notYet', 0], 'only the goal whose place it is');
    assert.equal(line(alone, 'miller').message.startsWith('Right place, group missing — Miller'), true, line(alone, 'miller').message);
    assert.deepEqual(strays(judgeOf({}, looseAt(DAWN))), [null, null, null, null], 'a wrong place says nothing');
    assert.deepEqual(strays(judgeOf({}, looseAt(VERSE4))), [null, null, null, null], 'a place only nearly right says nothing either');
    const one = judgeOf({ g1: ['Miller', [M1, M2]], g2: ['Children', FULL_C] }, looseAt(M3));
    const same = judgeOf({ g1: ['Miller', [M1, M2]], g2: ['Children', FULL_C] });
    assert.deepEqual([strays(one), one.score, one.lines.map((l) => l.verdict)], [[null, null, 'noGroup', null], same.score, same.lines.map((l) => l.verdict)], 'the rest of the group is there: still said; nothing judged differently');
    const swapped = judgeOf({ g1: ['Miller', [M1, M2]], g2: ['Children', [C1, C2, M3]] });
    assert.deepEqual([strays(swapped), line(swapped, 'miller').message.startsWith('Right place, wrong group — Miller')], [[null, null, 'otherGroup', null], true], line(swapped, 'miller').message);
    assert.deepEqual(strays(exact), [null, null, null, null], 'all right: nothing to say (the baker nobody marked neither)');
    /* the same words asked for two things: the piece is at home in one — the other goal does not call it wrong */
    const both = V.judge({
      lines: G.readGoalLines([{ id: 'x', when: "found('x') == 1" }, { id: 'y', when: "found('y') == 1" }]),
      targets: V.readTargets({ x: { places: [TARGETS.children.places[0]] }, y: { places: [TARGETS.children.places[0]] } }), world: world({ g1: ['One', [C1]] })
    });
    assert.deepEqual(both.lines.map((l) => l.stray), [null, null], 'words may belong to two groups');
    const list = V.shownLines(task.lines, alone, null).lines.find((l) => l.line.id === 'miller');
    assert.deepEqual([list.verdict, list.stray], [null, 'noGroup'], 'the checklist says it before a Check too');
    /* on the screen: under the goal in the checklist and in the task panel (a done task says nothing more) */
    const listed = m.renderToStaticMarkup(m.createElement(m.GoalList, { lines: task.lines, now: alone, checked: null }));
    assert.equal(listed.split('data-goal-stray="noGroup"').length, 2, 'the checklist: one line');
    assert.ok(listed.includes(m.t('benchVerdict.stray.noGroup')));
    const goals = (j) => m.partGoals({ id: 'p', lines: task.lines }, j, null, j.state, { whole: '', line: (n) => String(n) }, null);
    const noop = () => undefined;
    const panel = (j, state = 'open') => m.renderToStaticMarkup(m.createElement(m.TaskPanel, {
      model: { tasks: [{ id: 'a', title: 'Who is who', text: '', state, goals: goals(j) }], materials: [] }, view: 'list', unfold: 'a', material: null, onView: noop, onUnfold: noop, onMaterial: noop
    }));
    const notes = (html) => [...html.matchAll(/data-bn-goal-note="">([^<]*)</g)].map((x) => x[1]);
    assert.deepEqual([notes(panel(alone)), notes(panel(swapped)), notes(panel(exact)), notes(panel(alone, 'done'))], [[m.t('benchVerdict.stray.noGroup')], [m.t('benchVerdict.stray.otherGroup')], [], []]);
    ok('case: right place, group missing / wrong group → the goal says it, no verdict or point changes');
  }
  const stop = judgeOf({ g1: ['Miller', [M1, withStop, M3]], g2: ['Children', FULL_C] });
  const noStop = judgeOf({ g1: ['Miller', [M1, withoutStop, M3]], g2: ['Children', FULL_C] });
  assert.deepEqual([line(stop, 'miller').verdict, line(noStop, 'miller').verdict, stop.state === noStop.state], ['right', 'right', true]);
  ok('case: the place and the full stop, or without it → right (the same state)');
  const more = judgeOf({ g1: ['Miller', [W('T 2', 1, 9), W('T 4', 6, 10), W('T 3', 3, 5)]], g2: ['Children', FULL_C] });
  assert.equal(line(more, 'miller').verdict, 'right');
  ok('case: one or two words more at the edge → right');
  const less = judgeOf({ g1: ['Miller', FULL_M], g2: ['Children', [C1, W('T 6', 2, 5)]] });
  assert.equal(line(less, 'children').verdict, 'right');
  ok('case: one word less at the edge of a place of five words → right');
  const half = judgeOf({ g1: ['Miller', [W('T 2', 2, 5), M2, M3]], g2: ['Children', FULL_C] });
  assert.deepEqual([line(half, 'miller').verdict, half.targets.get('miller').places[0].match, line(half, 'miller').points], ['close', 'close', 2]);
  ok('case: half of the place → close (half the points)');
  const verse = judgeOf({ g1: ['Miller', [M1, VERSE4, M3]], g2: ['Children', FULL_C] });
  assert.equal(line(verse, 'miller').verdict, 'close');
  const verseMsg = checkOf(verse).message;
  assert.ok(said(verseMsg).includes(m.t('benchVerdict.say.whichWords')), V.checkText(verseMsg));
  ok('case: the whole verse although three words are meant → close, "Which words exactly?"');
  const renamed = judgeOf({ g1: ['People', FULL_M], g2: ['Kids', FULL_C] });
  assert.deepEqual([line(renamed, 'miller').verdict, line(renamed, 'children').verdict], ['right', 'right']);
  ok('case: all places, the group named differently → right');
  const extra = judgeOf({ g1: ['Miller', [...FULL_M, DAWN]], g2: ['Children', FULL_C] });
  assert.equal(line(extra, 'miller').verdict, 'right');
  assert.equal(extra.pieces.find((p) => p.at.at.a === DAWN[0]).verdict, 'notJudged');
  const extraMsg = checkOf(extra).message;
  assert.ok(said(extraMsg).includes(m.t('benchVerdict.say.notJudged')) && extraMsg.asidePiece.at.a === DAWN[0] && extraMsg.done, V.checkText(extraMsg));
  ok('case: all places plus one the author did not mention → right; that one "not judged", said aside with the piece to point at');
  const notOne = judgeOf({ g1: ['Miller', FULL_M], g2: ['Children', [...FULL_C, NOT]] });
  assert.deepEqual([line(notOne, 'children').verdict, notOne.pieces.find((p) => p.at.at.a === NOT[0]).why], ['close', 'not']);
  const notMsg = checkOf(notOne).message;
  assert.ok(said(notMsg).includes('The one they sing for is not one of them.'), V.checkText(notMsg));
  ok('case: all places plus one from `not` → close, with the author\'s reason');
  const also = judgeOf({ g1: ['Miller', FULL_M], g2: ['Children', [...FULL_C, ALSO]] });
  assert.deepEqual([line(also, 'children').verdict, also.pieces.find((p) => p.at.at.a === ALSO[0]).why], ['right', 'also']);
  ok('`also`: may be in it, need not — right, never "not judged"');
  const split = judgeOf({ g1: ['Miller', [M1, M2]], g3: ['Guest', [M3]], g2: ['Children', FULL_C] });
  assert.deepEqual([line(split, 'miller').verdict, split.targets.get('miller').partners], ['right', ['g3']]);
  assert.ok(line(split, 'miller').message.includes(m.t('benchVerdict.say.split', { a: 'Miller', b: 'Guest' })), line(split, 'miller').message);
  messages.push(line(split, 'miller').message);
  ok('case: two groups that together are one target → not wrong; a kind remark ("… together are one: you may join them")');
  const nothing = judgeOf({});
  assert.deepEqual(nothing.lines.map((l) => l.verdict), ['notYet', 'notYet', 'notYet', 'notYet']);
  said(checkOf(nothing).message);
  ok('case: nothing → not yet (every line)');
  assert.deepEqual([exact.score, exact.done, line(exact, 'bonus').verdict], [{ points: 7, of: 7, bonus: 0, bonusOf: 1 }, true, 'notYet']);
  const allMsg = checkOf(exact).message;
  assert.ok(allMsg.done && allMsg.line === '' && allMsg.more, JSON.stringify(allMsg));
  assert.ok(![m.t('benchVerdict.line.wrong'), 'not yet', '✗'].some((w) => said(allMsg).toLowerCase().includes(w.toLowerCase())), V.checkText(allMsg));
  assert.equal(V.scoreText(exact.score), '7 of 7');
  ok('case: everything except the bonus → full score "7 of 7", the bonus line open (never ✗), no reproach');
  const first = checkOf(half);
  const again = checkOf(half, first.memory);
  assert.deepEqual([again.message, again.memory.checks], [first.message, 2]);
  const halfCopy = judgeOf({ g1: ['Miller', [W('T 2', 2, 5), M2, M3]], g2: ['Children', FULL_C] });
  assert.deepEqual(checkOf(halfCopy, again.memory).message, first.message, 'judged again, the same state: the same message');
  ok('case: Check twice without a change → the same message, not a more concrete one');
  const changedNow = judgeOf({ g1: ['Miller', [M1, M2]], g2: ['Children', FULL_C] });
  const shown = V.shownLines(task.lines, changedNow, exact);
  assert.deepEqual(shown.lines.map((l) => [l.line.id, l.verdict, l.stale]), [['groups', 'right', false], ['bonus', 'notYet', true], ['miller', 'right', true], ['children', 'right', true]]);
  assert.ok(V.isStale(line(exact, 'miller'), changedNow.state) && !V.isStale(line(exact, 'miller'), exact.state));
  const html = m.renderToStaticMarkup(m.createElement(m.GoalList, { lines: task.lines, now: changedNow, checked: exact }));
  assert.equal((html.match(/data-goal-stale="yes"/g) ?? []).length, 3, html);
  assert.ok(html.includes('is-stale') && html.includes(m.t('benchVerdict.goal.changed')) && html.includes('data-goal-score="7/7+0"') && html.includes('7 of 7'), html);
  ok('case: a change after a ✓ → the judged lines go grey ("changed since the last check"); the measured one ticks by itself (S6)');

  /* -- 2. V3–V8 ---------------------------------------------------------------------------------------------------------------------- */
  const swapped = judgeOf({ a: ['Children', FULL_M], b: ['Miller', FULL_C] });
  assert.deepEqual([line(swapped, 'miller').verdict, line(swapped, 'children').verdict, swapped.targets.get('miller').group], ['right', 'right', 'a']);
  const named = V.judge({ lines: G.readGoalLines([{ id: 'x', when: "groupOf('miller') == 'Children'" }]), targets: task.targets, world: world({ a: ['Children', FULL_M], b: ['Miller', FULL_C] }) });
  assert.equal(named.lines[0].verdict, 'right', 'groupOf gives the learner\'s own name');
  assert.deepEqual(V.assignGroups([[3, 2.9], [2.9, 0]]), [1, 0], 'the best TOTAL overlap (5.8), not the greedy first (3)');
  const one = judgeOf({ a: ['Everything', [...FULL_M, ...FULL_C]] });
  assert.equal([...one.targets.values()].filter((r) => r.group === 'a').length, 1, 'no group serves two targets');
  ok('V3 groups matched by content, not by name (names swapped → both right); exact assignment; no group serves two targets');

  const levels = G.readGoalLines([
    { id: 'm', when: "found('miller') >= 3", close: "found('miller') >= 1", points: 4, label: 'Miller' },
    { id: 's', when: "found('children') >= 2", level: 'should', points: 2, label: 'Children' },
    { id: 'n', when: 'count(groups()) > 3', level: 'never', label: 'More than three groups' },
    { id: 'k', when: "found('children') >= 1", level: 'should', points: 2, label: 'A child' },
    { id: 'b', when: "found('baker') >= 2", level: 'bonus', points: 1, label: 'Baker' }
  ]);
  const levelTask = { lines: levels, targets: task.targets };
  const lv = (groups) => V.judge({ lines: levels, targets: task.targets, world: world(groups) });
  const shouldMissing = lv({ g1: ['M', FULL_M], g2: ['C', [C1]], g3: ['B', [B1, B2]] });
  assert.deepEqual([shouldMissing.done, shouldMissing.score], [true, { points: 6, of: 8, bonus: 1, bonusOf: 1 }], '`should` counts, does not block');
  assert.equal(checkOf(shouldMissing, V.NO_CHECK, levelTask).message.line, 's', 'an open `should` is still said');
  const closeMust = lv({ g1: ['M', [M1, M3]], g2: ['C', FULL_C], g3: ['B', [B1, B2]] });
  assert.deepEqual([closeMust.done, closeMust.score.points], [false, 6], 'a close `must` blocks: half of 4');
  assert.equal(V.scoreText({ points: 7, of: 8, bonus: 1, bonusOf: 1 }), '7 of 8 · +1');
  assert.equal(V.scoreText(shouldMissing.score), '6 of 8 · +1');
  const never = lv({ g1: ['M', FULL_M], g2: ['C', FULL_C], g3: ['B', [B1, B2]], g4: ['X', [DAWN]] });
  assert.deepEqual([never.done, line(never, 'n').verdict, never.score.of], [false, 'wrong', 8], '`never` true blocks, never in the denominator');
  const neverMsg = checkOf(never, V.NO_CHECK, levelTask).message;
  assert.equal(neverMsg.line, 'n', 'a violated `never` is said first');
  said(neverMsg);
  const closeLine = G.readGoalLines([{ id: 'c', when: "found('miller') >= 3", close: "found('miller') >= 1", points: 4 }, { id: 'd', when: "found('miller') >= 3", close: "found('miller') >= 1", points: 4, closePoints: 3 }]);
  const cj = V.judge({ lines: closeLine, targets: task.targets, world: world({ g1: ['M', [M1]] }) });
  assert.deepEqual(cj.lines.map((l) => [l.verdict, l.points]), [['close', 2], ['close', 3]], 'close: half the points, or `closePoints`');
  assert.equal(V.judge({ lines: closeLine, targets: task.targets, world: world({ g1: ['M', [M1]] }), defaults: { ...V.VERDICT_FALLBACK, closeShare: 0.25 } }).lines[0].points, 1, 'the share from the bench\'s defaults');
  assert.deepEqual(G.readGoalLines([{ when: 'x > 1', label: 'old' }]).map((l) => [l.level, l.points, l.live]), [['must', 1, null]], 'an old line: must, one point');
  ok('V4 must · should · bonus · never; points; close = half (or closePoints); bonus never in the denominator ("7 of 8 · +1")');

  assert.deepEqual(task.lines.map((l) => [l.id, G.isLive(l)]), [['groups', true], ['bonus', false], ['miller', false], ['children', false]]);
  assert.deepEqual([G.isLive(G.readGoalLines(['between(period(led1.i), 0.8, 1.2)'])[0]), G.isLive(G.readGoalLines(['count(segments(lk)) > 2'])[0]), G.isLive(G.readGoalLines([{ when: 'appears(5)' }])[0]), G.isLive(G.readGoalLines([{ when: 'appears(5)', live: true }])[0])], [true, false, false, true]);
  ok('V5 `live`: what is measured (a scene, the number of groups) ticks by itself; judgements of a text or a calculation wait for Check; `live` overrides');

  /* V6: one message; help one step further only after a change */
  const missingOne = judgeOf({ g1: ['Miller', [M1, M3]], g2: ['Children', FULL_C] });
  let c = checkOf(missingOne);
  assert.deepEqual([c.message.line, c.message.step, c.message.main, c.message.detail], ['miller', 0, m.t('benchVerdict.line.places', { name: 'Miller', found: 2, count: 3 }), m.t('benchVerdict.say.missing', { count: 1 })]);
  assert.ok(V.checkText(c.message).startsWith(m.t('benchVerdict.check.rightCount', { count: 2, all: 3 })), 'first what is right');
  said(c.message);
  c = checkOf(missingOne, c.memory);
  assert.equal(c.message.step, 0, 'no change: the same step');
  const touched = judgeOf({ g1: ['Miller', [M1, M3, DAWN]], g2: ['Children', FULL_C] });
  c = checkOf(touched, c.memory);
  assert.deepEqual([c.message.step, c.message.detail], [1, m.t('benchVerdict.say.where.middle')]);
  said(c.message);
  c = checkOf(missingOne, c.memory);
  assert.deepEqual([c.message.step, c.message.reveal?.id, c.message.detail], [2, 'm2', m.t('benchVerdict.say.look')]);
  said(c.message);
  /* the author's `say` replaces the default, step by step */
  const authored = m.readSceneTask({ kind: 'build', targets: TARGETS, goal: [{ id: 'm', when: "found('miller') >= 3", close: "found('miller') >= 1", label: 'Miller: all his places', say: ['He comes back once more.', { place: { text: 'tx', loc: 'T 4', words: [8, 10] } }] }] });
  const aj = V.judge({ lines: authored.lines, targets: authored.targets, world: world({ g1: ['Miller', [M1, M3]] }) });
  let ac = checkOf(aj, V.NO_CHECK, authored);
  assert.equal(ac.message.detail, 'He comes back once more.');
  const aj2 = V.judge({ lines: authored.lines, targets: authored.targets, world: world({ g1: ['Miller', [M1, M3, DAWN]] }) });
  ac = checkOf(aj2, ac.memory, authored);
  assert.deepEqual([ac.message.reveal?.loc, ac.message.detail], ['T 4', m.t('benchVerdict.say.look')]);
  ok('V6 one message at a time (never, then must, then should; first what is right); help one step further only after a change; `say` replaces the default');

  /* V7: never the words of the solution in a message */
  const solutionWords = ['came', 'sacks', 'flour', 'laughed', 'village', 'warm', 'thanked'];
  for (const text of messages) for (const w of solutionWords) assert.ok(!text.toLowerCase().includes(w), `a message says "${w}": ${text}`);
  ok(`V7 never the words of the solution: ${messages.length} messages, none quotes a place`);

  /* V8: the default sentences in three languages, without any `say` */
  const sentences = (lang) => {
    store.app = lang;
    const out = [half, verse, extra, notOne, missingOne, exact, nothing].map((j) => V.checkText(checkOf(j).message));
    out.push(V.checkText(checkOf(touched, checkOf(missingOne).memory).message));
    out.push(judgeOf({ g1: ['Miller', [M1, M2]], g3: ['Guest', [M3]], g2: ['Children', FULL_C] }).lines.find((l) => l.id === 'miller').message);
    out.push(V.scoreText({ points: 7.5, of: 8, bonus: 1, bonusOf: 1 }));
    store.app = 'en';
    return out;
  };
  const en = sentences('en'); const de = sentences('de'); const pl = sentences('pl');
  for (const list of [en, de, pl]) for (const s of list) assert.ok(s !== '' && !s.includes('benchVerdict.') && !/\{\w+\}/.test(s), `a sentence: ${s}`);
  assert.ok(en.every((s, i) => s !== de[i] && s !== pl[i] && de[i] !== pl[i]), `three languages:\n${en.join('\n')}\n${de.join('\n')}\n${pl.join('\n')}`);
  assert.deepEqual([en[9], de[9], pl[9]], ['7.5 of 8 · +1', '7,5 von 8 · +1', '7,5 z 8 · +1']);
  ok(`V8 good sentences without any \`say\`, from the comparison, in en/de/pl (e.g. „${pl[4]}")`);

  /* -- 3. V9: points reach the criteria ----------------------------------------------------------------------------------------------- */
  assert.deepEqual(m.conditionJson(m.readCondition({ goal: '@x/q', line: 'miller' })), { goal: '@x/q', line: 'miller' });
  assert.deepEqual(m.conditionJson(m.readCondition({ goal: '@x/q', points: 6, verdict: 'close' })), { goal: '@x/q', points: 6, verdict: 'close' });
  const ws = m.readWorkspace('ws', {
    name: 'Bench (test)', phases: [{ name: 'P', tasks: [{ id: 't1', title: 'Who is who',
      criteria: { items: [{ name: 'Miller', weight: 2, when: { goal: '@x/q', line: 'miller' } }, { name: 'Points', required: true, when: { goal: '@x/q', points: 6 } }, { name: 'Done', when: { goal: '@x/q' } }], score: 0.5 } }] }]
  });
  const plan = { ws, tasks: [], deliverable: null, findings: new Map() };
  const stateWith = (j) => m.readWorkspaceState({ visited: ['t1'], chapters: j === null ? [] : [m.goalEvent('@x/q', j, 1000)] });
  const r0 = m.evaluateCriteria(plan, stateWith(null), 't1');
  assert.ok(r0 !== null, 'the task has its criteria');
  const rHalf = m.evaluateCriteria(plan, stateWith(half), 't1');
  const rAll = m.evaluateCriteria(plan, stateWith(exact), 't1');
  assert.deepEqual(r0.results.map((x) => x.met), [false, false, false]);
  assert.deepEqual([rHalf.results.map((x) => x.met), rHalf.passed], [[false, false, false], false], `half: ${JSON.stringify(half.score)}`);
  assert.deepEqual([rAll.results.map((x) => x.met), rAll.passed, rAll.metWeight], [[true, true, true], true, 4]);
  assert.equal(m.goalHolds(m.goalRecord(stateWith(half), '@x/q'), { line: 'miller', verdict: 'close' }), true, '`verdict: "close"` accepts nearly right');
  assert.equal(m.goalHolds(m.goalRecord(stateWith(half), '@x/q'), { points: 5 }), true, 'half: 1 + 2 + 2 = 5 points');
  /* done stays done (order §9.1): a worse Check after a full one keeps what was fulfilled; a better one raises it */
  const once = m.readWorkspaceState({ visited: ['t1'], chapters: [m.goalEvent('@x/q', exact, 1000)] });
  const worse = m.readWorkspaceState({ visited: ['t1'], chapters: [m.goalEvent('@x/q', exact, 1000), m.goalEvent('@x/q', half, 2000, once)] });
  assert.deepEqual([m.goalRecord(worse, '@x/q').points, m.goalRecord(worse, '@x/q').done, m.goalRecord(worse, '@x/q').lines.miller, m.evaluateCriteria(plan, worse, 't1').passed], [7, true, 'right', true]);
  const halfFirst = m.readWorkspaceState({ visited: ['t1'], chapters: [m.goalEvent('@x/q', half, 1000)] });
  const better = m.readWorkspaceState({ visited: ['t1'], chapters: [m.goalEvent('@x/q', half, 1000), m.goalEvent('@x/q', exact, 2000, halfFirst)] });
  assert.deepEqual([m.goalRecord(better, '@x/q').points, m.goalRecord(better, '@x/q').done], [7, true]);
  assert.deepEqual(m.keptRecord({ lines: { a: 'right', b: 'close', c: 'close' }, points: 3, of: 4, bonus: 1, done: false, state: 's1' }, { lines: { a: 'wrong', b: 'right', c: 'notYet' }, points: 2, of: 4, bonus: 0, done: false, state: 's2' }),
    { lines: { a: 'right', b: 'right', c: 'close' }, points: 3, of: 4, bonus: 1, done: false, state: 's2' });
  ok('V9 points reach the criteria: { goal, line } / { goal, points } / { goal } read, written, evaluated with weight, required, score; done stays done (a worse Check keeps what was fulfilled)');

  /* -- 4. V10: a checks kit, samples -------------------------------------------------------------------------------------------------- */
  const loose = m.readSceneTask({ kind: 'build', targets: TARGETS, check: { use: 'every-place', params: { of: 'miller' }, fit: 0.4, slack: 0 } });
  const lm = loose.targets.find((x) => x.id === 'miller');
  assert.deepEqual([lm.fit, lm.slack, loose.lines[0].about, loose.lines[0].label], [0.4, 0, "made('miller')", 'Miller: all places']);
  const loosely = V.judge({ lines: loose.lines, targets: loose.targets, world: world({ g1: ['M', [W('T 2', 2, 5), M2, M3]] }) });
  assert.equal(loosely.lines[0].verdict, 'right', 'fit 0.4 from the use: half of the place is found');
  assert.equal(m.readSceneTask({ kind: 'build', targets: TARGETS, check: { use: 'checks-base#at-least', params: { of: 'children', n: 2 } } }).lines[0].when, "found('children') >= 2");
  assert.deepEqual(m.readSceneTask({ kind: 'build', targets: TARGETS, check: [{ use: 'nope' }, { use: 'at-least', params: {} }] }).problems, ['unknown:nope', 'param:at-least.of']);
  const own = new Map([['@lab/checks#two', { id: 'two', params: [{ name: 'of', type: 'target' }], lines: [{ when: "found('{of}') >= 2", label: { en: '{of}: two', de: '{of}: zwei', pl: '{of}: dwa' } }] }]]);
  const ownTask = m.readSceneTask({ kind: 'build', targets: TARGETS, check: { use: '@lab/checks#two', params: { of: 'baker' } } }, own);
  assert.deepEqual([ownTask.lines[0].when, ownTask.lines[0].label], ["found('baker') >= 2", 'Baker: two']);
  /* the calculation constraints of the kit */
  const calcTask = m.readSceneTask({ kind: 'build', check: [{ use: 'in-calculation', params: { value: 219.91, tol: 0.01 }, id: 'mid' }, { use: 'calculation-way', params: { steps: [219.91, 43982.3, 439.82] }, id: 'way' }] });
  assert.deepEqual([calcTask.problems, calcTask.lines.map((l) => l.id)], [[], ['mid', 'way']]);
  ok('V10 `checks` kits: constraints by name with params, margins of the use (fit, slack), a world\'s own kit by lasting name, unknown names and missing params said');

  const drawing = { size: [360, 640], alt: 'Bakery (test)', elements: [{ type: 'world' }], world: { texts: TEXTS } };
  const live = m.drawingOf(drawing).live;
  const seg = (loc, w, cat) => ({ text: 'tx', loc, words: w, cat });
  const solvedSegs = [seg('T 2', [2, 9], 'mi'), seg('T 4', [8, 10], 'mi'), seg('T 3', [4, 4], 'mi'), seg('T 5', [3, 9], 'ch'), seg('T 6', [1, 5], 'ch')];
  const halfSegs = [seg('T 2', [2, 5], 'mi'), seg('T 4', [8, 10], 'mi'), seg('T 3', [4, 4], 'mi')];
  const samples = [
    { name: 'exact', text: { segments: solvedSegs }, expect: { miller: 'right', children: 'right' } },
    { name: 'half', text: { segments: halfSegs }, expect: { miller: 'close', children: 'not yet' } },
    { name: 'kids nearly', text: { segments: [seg('T 5', [3, 9], 'ch')] }, expect: { children: 'close', baker: 'not yet' } }
  ];
  const spec = { kind: 'build', targets: TARGETS, goal: GOAL, check: CHECK, solved: { text: { segments: solvedSegs } }, samples };
  const sq = m.readSceneTask(spec);
  const replay = m.replaySamples(sq, live, {});
  assert.deepEqual(replay.judged.map((j) => [V.verdictFor(j, 'miller'), V.verdictFor(j, 'children')]), [['right', 'right'], ['close', 'notYet'], ['notYet', 'close']]);
  assert.deepEqual([replay.solved.score, replay.solved.done], [{ points: 7, of: 7, bonus: 0, bonusOf: 1 }, true]);
  assert.deepEqual(replay.notes.map((n) => [n.code, n.name]), [['noNearSample', 'baker']], JSON.stringify(replay.notes));
  assert.equal(m.sampleNoteText(replay.notes[0]), m.t('benchVerdict.samples.noNearSample', { name: 'baker' }));
  const wrongSample = m.replaySamples(m.readSceneTask({ ...spec, samples: [{ ...samples[1], expect: { miller: 'right' } }] }), live, {});
  assert.deepEqual(wrongSample.notes.filter((n) => n.code === 'mismatch').map((n) => [n.name, n.detail]), [['half', 'miller: right ≠ close']]);
  const badSolved = m.replaySamples(m.readSceneTask({ ...spec, solved: { text: { segments: halfSegs } } }), live, {});
  assert.deepEqual(badSolved.notes.filter((n) => n.code === 'solvedNotFull').map((n) => n.detail), ['2/7']);
  ok('V10 samples replayed through the grader: each gives what it expects (else "mismatch"), a target without a nearly-right sample is named, `solved` must reach the full score');

  /* -- 5. R11: the calculator's lines --------------------------------------------------------------------------------------------- */
  const L = (n, value, expr, uses = []) => ({ n, name: '', shown: expr ?? '', value, error: null, uses, ...(expr === undefined ? {} : { expr }) });
  const STEPS = [219.91, 43982.3, 439.82];
  /* the story: the first line used 2·π·70 instead of π·70; everything after it follows correctly from it */
  const wrongFirst = [L(1, 2 * Math.PI * 70, '2*pi*70'), L(2, 2 * Math.PI * 70 * 200, 'L1*200', [1]), L(3, 2 * Math.PI * 70 * 2, 'L2/100', [2])];
  assert.deepEqual(V.calcChain(wrongFirst, STEPS, 0.01), { right: 0, steps: 3, wrongLine: 1, reason: '' });
  const wrongSecond = [L(1, Math.PI * 70, 'pi*70'), L(2, Math.PI * 70 * 100, 'L1*100', [1]), L(3, Math.PI * 70, 'L2/100', [2])];
  assert.deepEqual(V.calcChain(wrongSecond, STEPS, 0.01), { right: 1, steps: 3, wrongLine: 2, reason: '' });
  const noFormula = wrongSecond.map(({ expr, ...l }) => l);
  assert.deepEqual(V.calcChain(noFormula, STEPS, 0.01), { right: 1, steps: 3, wrongLine: -1, reason: 'noFormula' });
  const unrelated = [L(1, Math.PI * 70, 'pi*70'), L(2, 5, '2+3')];
  assert.equal(V.calcChain(unrelated, STEPS, 0.01).reason, 'notFound');
  assert.equal(V.calcChain([], STEPS).reason, 'noLines');
  assert.deepEqual(V.calcChain([L(1, Math.PI * 70, 'pi*70'), L(2, Math.PI * 70 * 200, 'L1*200', [1]), L(3, Math.PI * 140, 'L2/100', [2])], STEPS, 0.01), { right: 3, steps: 3, wrongLine: 0, reason: '' });
  const calcJudge = (lines) => V.judge({ lines: calcTask.lines, targets: [], world: { groups: [], members: [], names, functions, calc: lines } });
  const cw = calcJudge(wrongFirst);
  assert.deepEqual(cw.lines.map((l) => [l.id, l.verdict]), [['mid', 'wrong'], ['way', 'close']]);
  assert.ok(line(cw, 'way').message.includes(m.t('benchVerdict.calc.consequential', { line: 1 })), line(cw, 'way').message);
  const cn = calcJudge(noFormula);
  assert.deepEqual(cn.lines.map((l) => l.verdict), ['right', 'wrong']);
  assert.ok(line(cn, 'way').message.includes(m.t('benchVerdict.calc.firstRight', { count: 1, next: 2 })), line(cn, 'way').message);
  assert.deepEqual(calcJudge([]).lines.map((l) => l.verdict), ['notYet', 'notYet'], 'no calculation yet: not yet');
  const reads = V.judge({ lines: G.readGoalLines([{ when: 'appears(219.91, 0.01) && count(lines()) >= 3', live: true }]), targets: [], world: { groups: [], members: [], names, functions, calc: wrongSecond } });
  assert.equal(reads.lines[0].verdict, 'right');
  ok('R11 constraints read the lines: an intermediate result appears; a consequential error recognised (line 1 of the story, line 2), or why not (no formula, not found, no lines); in words');

  /* -- 6. the real grader ------------------------------------------------------------------------------------------------------- */
  const q = { form: 'interactive', prompt: 'Who is who? (test)', drawing, sceneTask: spec };
  const seeded = () => 0.5;
  const ispec = m.interactiveSpec(q, seeded);
  const sol = m.solutionGiven(sq, live, {});
  const full = m.checkInteractive(ispec, { vars: {}, world: sol.world, scene: sol.scene });
  assert.deepEqual([full.correct, full.correctness], [true, 1]);
  const p = new m.Program(live); p.settle(); p.text.apply({ segments: halfSegs });
  const partial = m.checkInteractive(ispec, { vars: {}, world: p.worldSnapshot(), scene: { tapped: null, cards: {} } });
  assert.deepEqual([partial.correct, partial.correctness], [false, 2 / 7], 'half: miller close (2 of 4), one group only, children not yet');
  const untouched = new m.Program(live); untouched.settle();
  assert.equal(m.checkInteractive(ispec, { vars: {}, world: untouched.worldSnapshot(), scene: { tapped: null, cards: {} } }).correct, false);
  /* the bench part of an answer: groups and members named by the bench, not the text's categories */
  const benchAnswer = { vars: {}, world: untouched.worldSnapshot(), scene: { tapped: null, cards: {} }, groups: [{ id: 'g1', name: 'Two' }, { id: 'g2', name: 'One' }], members: [...FULL_M.map((s) => member('g1', s)), ...FULL_C.map((s) => member('g2', s))] };
  assert.equal(m.readBenchGiven(benchAnswer).members.length, 5);
  assert.deepEqual([m.checkInteractive(ispec, benchAnswer).correct, m.judgeAnswer(sq, live, {}, benchAnswer).score.points], [true, 7]);
  /* an old task: graded exactly as before (a fresh run, the goal as one condition) */
  const oldTask = { kind: 'build', goal: [{ when: 'count(segments(tx)) >= 2', label: 'two pieces' }], solved: { text: { segments: solvedSegs } } };
  const old = m.readSceneTask(oldTask);
  assert.deepEqual([old.extended, old.lines.length, old.goal], [false, 0, 'count(segments(tx)) >= 2']);
  const oldSpec = m.interactiveSpec({ ...q, sceneTask: oldTask }, seeded);
  const oldSol = m.solutionGiven(old, live, {});
  assert.deepEqual([m.checkInteractive(oldSpec, { vars: {}, world: oldSol.world, scene: oldSol.scene }).correctness, m.checkInteractive(oldSpec, { vars: {}, world: untouched.worldSnapshot(), scene: { tapped: null, cards: {} } }).correctness], [1, 0]);
  assert.equal(m.judgeAnswer(old, live, {}, {}), null);
  ok('the real grader: targets graded line by line (solved 1, a half answer 2/7, untouched ✗); the bench part of an answer read; an old goal graded as before');

  /* -- 7. goal lines over time on a program object (WB-PROGRAM-7) ------------------------------------------------------------- */
  {
    const kit = JSON.parse(await readFile(join(process.cwd(), 'src/app/pages/motion/bench/kits/program-base.json'), 'utf8'));
    const lines = G.readGoalLines([
      { id: 'reached', when: 'happened(x == 3)', label: 'x reached 3', points: 2 },
      { id: 'over', when: 'happened(x > 5)', level: 'never', label: 'x above 5' },
      { id: 'end', when: 'x == 0', label: 'x back at 0' },
      { id: 'marked', when: 'count(groups()) >= 1', level: 'bonus', label: 'a line marked' }
    ]);
    const spec = (high) => ({
      table: [{ name: 'x', label: 'X (test)', value: 0, min: 0, max: 10 }], seconds: 6,
      lines: [{ id: 'l1', st: 'program-base#set', v: { target: 'x', value: high } }, { id: 'l2', st: 'program-base#wait', v: { s: 2 } }, { id: 'l3', st: 'program-base#set', v: { target: 'x', value: 0 } }]
    });
    const object = (high) => m.makeProgramObject({ id: 'prog', name: 'Program', spec: spec(high), statements: [kit], lang: 'en', run: async (input) => m.runProgram(input), delay: 0 });
    const handed = V.ownGoalsOf(lines);
    assert.deepEqual(handed.map((g) => g.id), ['reached', 'over', 'end'], 'a line with a bench function stays with the verdict');
    const o = object(3);
    o.setGoals(handed);
    const r = await o.settled();
    assert.deepEqual(r.goals.map((g) => [g.id, g.holds]), [['reached', true], ['over', false], ['end', true]]);
    assert.ok(V.isOwnRunner(o) && !V.isOwnRunner(run), 'known by its shape alone');
    const env = o.env({ groups: [], members: [] });
    const programWorld = (obj, own) => ({ groups: [], members: [], names: obj.env({ groups: [], members: [] }).names, functions: obj.env({ groups: [], members: [] }).functions, ...(own ? { ownRuns: [V.ownRunOf(obj)] } : {}) });
    const endOnly = V.judge({ lines, targets: [], world: programWorld(o, false) });
    assert.equal(line(endOnly, 'reached').verdict, 'wrong', 'the values at the end cannot say "happened" — this is what WB-PROGRAM-7 is about');
    assert.equal(env.names.x, 0);
    const overRun = V.judge({ lines, targets: [], world: programWorld(o, true) });
    assert.deepEqual(overRun.lines.map((l) => [l.id, l.verdict]), [['reached', 'right'], ['over', 'right'], ['end', 'right'], ['marked', 'notYet']]);
    assert.deepEqual([overRun.score, overRun.done], [{ points: 3, of: 3, bonus: 0, bonusOf: 1 }, true]);
    const o7 = object(7);
    o7.setGoals(handed);
    await o7.settled();
    const tooHigh = V.judge({ lines, targets: [], world: programWorld(o7, true) });
    assert.deepEqual([line(tooHigh, 'reached').verdict, line(tooHigh, 'over').verdict, tooHigh.done], ['wrong', 'wrong', false]);
    assert.equal(checkOf(tooHigh, V.NO_CHECK, { lines, targets: [] }).message.line, 'over', 'the `never` that happened is said first');
    assert.notEqual(tooHigh.state, overRun.state, 'another run, another state: a verdict of the old one goes grey');
    o.dispose(); o7.dispose();
  }
  ok('WB-PROGRAM-7 goal lines over time on a program object ("never above 5", "reached 3") taken from its own run (`ownRuns`), not from the values at the end; bench lines stay with the verdict');

  /* -- 8. a scene computes its lines itself (look-back words compiled before it runs; its group functions) --------------------- */
  {
    const blinker = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/scenes/blinker.json'), 'utf8'));
    const q5 = blinker.questions[4];
    const o = m.sceneObject({ id: 'scene', name: 'Blinker (test)', drawing: m.drawingOf(q5.drawing) });
    const A = (at) => ({ object: 'scene', at });
    assert.ok(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', value: 18000, p: [A({ part: 's1' })] }));
    const r1 = o.lastMade();
    assert.ok(o.perform({ insert: 'what', at: 'p' }, { what: 'part:0', value: 18000, p: [A({ part: 's2' })] }));
    const r2 = o.lastMade();
    assert.ok(o.perform({ insert: 'what', at: 'p' }, { what: 'part:1', value: 47, p: [A({ part: 's3' })] }));
    assert.ok(o.perform({ insert: 'what', at: 'p' }, { what: 'part:1', value: 47, p: [A({ part: 's4' })] }));
    assert.ok(o.perform({ mark: 'a', in: 'g' }, { a: [r1, r2], g: 'g1' }));
    const groups = [{ id: 'g1', kind: 'bench-base#group', name: 'Bases', color: 'v1', letter: 'B' }];
    const lines = G.readGoalLines([
      { id: 'blinks', when: q5.sceneTask.goal, label: 'blinks about once a second', points: 3 },
      { id: 'pair', when: 'memberCount("Bases") >= 2', label: 'two resistors in Bases' },
      { id: 'has', when: `contains(members("Bases"), "${r1.at.part}")`, label: 'the first resistor in Bases' }
    ]);
    assert.ok(V.isLineMaker(o));
    const env = o.env({ groups, members: o.members() });
    const measured = V.measuredBy([o], lines);
    o.program.runFor(q5.sceneTask.run, q5.sceneTask.after);
    const sceneWorld = (withMeasured) => ({ groups, members: o.members(), names: env.names, functions: env.functions, ...(withMeasured ? { measured } : {}) });
    const j = V.judge({ lines, targets: [], world: sceneWorld(true) });
    assert.deepEqual(j.lines.map((l) => [l.id, l.verdict]), [['blinks', 'right'], ['pair', 'right'], ['has', 'right']]);
    assert.deepEqual([j.score.points, j.score.of], [5, 5]);
    assert.equal(line(V.judge({ lines, targets: [], world: sceneWorld(false) }), 'blinks').verdict, 'wrong', 'asked only at the end, "period" has seen nothing of the run');
    assert.deepEqual(lines.map((l) => [l.id, G.isLive(l)]), [['blinks', true], ['pair', true], ['has', false]]);
  }
  ok('a scene computes its own lines (`line(when)` compiled before the run, `measuredBy`): "blinks about once a second" right after the run, wrong when asked at the end only; its `memberCount`, `members` (part ids) go first');

  /* -- 9. the calculator computes its lines again itself (calcLinesOf / calcLinesWith) ------------------------------------------- */
  {
    const num = (s) => ({ t: 'n', s });
    const op = (o) => ({ t: 'o', o });
    const PI = { t: 'c', c: 'π', v: Math.PI };
    const ref = (id) => ({ t: 'r', id });
    const strip = (lines) => ({ v: 1, seq: lines.length + 1, deg: true, at: 0, qs: {}, ways: {}, lines: lines.map((toks, i) => ({ id: `l${i + 1}`, toks })) });
    const STEPS = [219.91, 43982.3, 439.82];
    /* the story: 2·π·70 in the first line, everything after it right */
    const story = strip([[num('2'), op('*'), PI, op('*'), num('70')], [ref('l1'), op('*'), num('200')], [ref('l2'), op('/'), num('100')]]);
    const shown = m.calcLinesOf(story, 'en');
    assert.deepEqual(shown.map((l) => [l.n, Math.round(l.value * 100) / 100, l.uses]), [[1, 439.82, []], [2, 87964.59, [1]], [3, 879.65, [2]]]);
    const recalc = (s) => (n, v) => m.calcLinesWith(s, n, v, 'en');
    assert.deepEqual(V.calcChain(shown, STEPS, 0.01, recalc(story)), { right: 0, steps: 3, wrongLine: 1, reason: '' });
    assert.equal(V.calcChain(shown, STEPS, 0.01).reason, 'noFormula', 'without the calculator and without formulas: the reason');
    /* the last step wrong: nothing follows from it — no consequential error, the first two steps are right */
    const last = strip([[PI, op('*'), num('70')], [ref('l1'), op('*'), num('200')], [ref('l2'), op('/'), num('50')]]);
    const lastLines = m.calcLinesOf(last, 'en');
    assert.deepEqual(V.calcChain(lastLines, STEPS, 0.01, recalc(last)), { right: 2, steps: 3, wrongLine: -1, reason: 'notFound' });
    const calcJ = (lines, rc) => V.judge({ lines: calcTask.lines, targets: [], world: { groups: [], members: [], names, functions, calc: lines, ...(rc === undefined ? {} : { recalc: rc }) } });
    assert.ok(line(calcJ(shown, recalc(story)), 'way').message.includes(m.t('benchVerdict.calc.consequential', { line: 1 })));
    assert.equal(line(calcJ(shown, recalc(story)), 'way').verdict, 'close');
    const lastJ = calcJ(lastLines, recalc(last));
    assert.deepEqual([line(lastJ, 'way').verdict, line(lastJ, 'mid').verdict], ['wrong', 'right']);
    assert.ok(line(lastJ, 'way').message.includes(m.t('benchVerdict.calc.firstRight', { count: 2, next: 3 })), line(lastJ, 'way').message);
    /* an answer that keeps the strip: graded through the same calculator */
    const given = { vars: {}, strip: story };
    assert.equal(m.readBenchGiven(given).calc.length, 3);
    const judged = m.judgeAnswer(calcTask, live, {}, given);
    assert.deepEqual(judged.lines.map((l) => [l.id, l.verdict]), [['mid', 'wrong'], ['way', 'close']]);
    assert.ok(line(judged, 'way').message.includes(m.t('benchVerdict.calc.consequential', { line: 1 })));
  }
  ok('the calculator\'s own lines computed again by the calculator: the story\'s consequential error in line 1 (also in an answer that keeps the strip); a wrong last step is none — "the first 2 steps are right"');

  /* 10. V9 in the worksheet's own check (`workspaceGraph.ts`): a criterion on a bench goal of one of the part's questions is valid;
         a goal naming no question of the part is unknown; `line`/`points` without `goal`, or points ≤ 0, are invalid. */
  {
    const fixture = JSON.parse(await readFile(join(process.cwd(), 'scripts/fixtures/workspace-evidence.json'), 'utf8'));
    const pend = fixture.worksheets.find((d) => d.name === 'Pendulum');
    const codes = (extra) => {
      const { ref: _ref, ...data } = structuredClone(pend);
      data.phases[0].tasks[2].criteria.push(...extra);
      return m.validateWorkspace(m.readWorkspace('x', data)).filter((p) => m.EVIDENCE_CODES.includes(p.code)).map((p) => `${p.code}@${p.at}:${p.ids.join(',')}`);
    };
    const q = pend.phases[0].tasks[2].content.find((it) => it.question !== undefined).question;
    assert.deepEqual(codes([]), [], 'the fixture is clean');
    assert.deepEqual(codes([{ name: 'line', goal: q, line: 'every-place' }, { name: 'points', goal: q, points: 3 }, { name: 'done', goal: q }, { name: 'nearly', goal: q, line: 'a', verdict: 'close' }]), []);
    assert.deepEqual(codes([{ name: 'elsewhere', goal: '@ev/q/none' }]), ['workspace.criterionUnknown@t-g:@ev/q/none']);
    assert.deepEqual(codes([{ name: 'stray', line: 'x' }, { name: 'zero', goal: q, points: 0 }]), ['workspace.criterionInvalid@t-g:stray,zero']);
  }
  ok('V9 the worksheet check: bench goals of the part\'s questions are valid criteria ({goal}, {goal,line}, {goal,points}, verdict close); an unknown goal question is unknown; line or points without goal, or points 0, are invalid');

  /* 11. WB-VERDICT-15 — where records of a Check meet (learner data): every copy is merged where the place is read, whichever device
         wrote it and whichever came first; an unreadable copy never replaces a readable one; a record too long for an own text is made
         shorter before it is written, never cut inside its JSON. */
  {
    const Q = '@x/q';
    const place = (chapters, at) => ({ flow: 'worksheet:ws', step: 't1', visited: ['t1'], at, chapters });
    const textOf = (event) => event.split('|').slice(3).join('|');
    /* device A checks the full answer; device B never saw that Check (stale) and checks a half answer later */
    const a = place([m.goalEvent(Q, exact, 1000)], 1000);
    const b = place([m.goalEvent(Q, half, 2000, m.readWorkspaceState(undefined))], 2000);
    const bAlone = m.goalRecord(m.readWorkspaceState(b), Q);
    assert.deepEqual([bAlone.lines.miller === 'right', bAlone.done], [false, false], 'B\'s own Check is the weaker one');
    const ab = m.readWorkspaceState(m.mergePosition(a, b));
    const ba = m.readWorkspaceState(m.mergePosition(b, a));
    const rec = m.goalRecord(ab, Q);
    assert.deepEqual([rec.lines.miller, rec.points, rec.done, m.evaluateCriteria(plan, ab, 't1').passed], ['right', 7, true, true], JSON.stringify(rec));
    assert.deepEqual(m.goalRecord(ba, Q), rec, 'the same record whichever place came first');
    /* two copies written at the same moment: the same record in either order */
    const tieA = m.goalEvent(Q, exact, 1000);
    const tieB = m.goalEvent(Q, half, 1000);
    assert.deepEqual(m.goalRecord(m.readWorkspaceState(place([tieA, tieB], 1000)), Q), m.goalRecord(m.readWorkspaceState(place([tieB, tieA], 1000)), Q));
    /* B, now with A's copy, checks again: the copy it writes keeps what A reached by itself */
    const again = m.V.readVerdictRecord(textOf(m.goalEvent(Q, half, 3000, ab)));
    assert.deepEqual([again.lines.miller, again.points, again.done], ['right', 7, true]);
    /* an unreadable copy (a record cut inside, as before 2026-12-23), even the youngest, never replaces a readable one; alone it is no record */
    const broken = `ws:x|${m.GOAL_TEXT}${Q}|5000|{"lines":{"miller":"ri`;
    assert.deepEqual(m.goalRecord(m.readWorkspaceState(place([...a.chapters, broken], 5000)), Q), m.goalRecord(m.readWorkspaceState(a), Q));
    assert.equal(m.goalRecord(m.readWorkspaceState(place([broken], 5000)), Q), null);
    /* any other own text: the youngest, as before */
    const notes = (list) => m.readWorkspaceState(place(list, 2000)).texts.get('~deliverable').text;
    const first = m.textEvent('~deliverable', 1000, 'first');
    const second = m.textEvent('~deliverable', 2000, 'second');
    assert.deepEqual([notes([first, second]), notes([second, first])], ['second', 'second']);

    /* too long: what no criterion reads goes first (lines neither right nor close), then the state, then close lines, last right lines —
       each from the end; the result always fits and always reads */
    const lines = {};
    for (let i = 0; i < 40; i += 1) lines[`right-${i}`] = 'right';
    for (let i = 0; i < 40; i += 1) lines[`close-${i}`] = 'close';
    for (let i = 0; i < 40; i += 1) lines[`other-${i}`] = i % 2 === 0 ? 'wrong' : 'notYet';
    const big = { lines, points: 12.5, of: 80, bonus: 1, done: false, state: 'abcdef12' };
    const full = JSON.stringify(big);
    const kinds = (text) => {
      assert.doesNotThrow(() => JSON.parse(text), text.slice(-40));
      const r = m.V.readVerdictRecord(text);
      const n = (v) => Object.values(r.lines).filter((x) => (v === 'other' ? x !== 'right' && x !== 'close' : x === v)).length;
      return [n('right'), n('close'), n('other'), r.state, r.points, r.of, r.bonus, r.done];
    };
    const at = (max) => { const text = m.V.recordText(big, max); assert.ok(text.length <= max, `${text.length} > ${max}`); return text; };
    assert.equal(m.V.recordText(big, full.length), full, 'what fits stays as it is');
    assert.deepEqual(kinds(at(full.length - 1)), [40, 40, 39, 'abcdef12', 12.5, 80, 1, false]);
    assert.equal(m.V.readVerdictRecord(at(full.length - 1)).lines['other-39'], undefined, 'from the end');
    const noOther = JSON.stringify({ ...big, lines: Object.fromEntries(Object.entries(lines).filter(([k]) => !k.startsWith('other'))) });
    assert.deepEqual(kinds(at(noOther.length)), [40, 40, 0, 'abcdef12', 12.5, 80, 1, false]);
    assert.deepEqual(kinds(at(noOther.length - 1)), [40, 40, 0, '', 12.5, 80, 1, false], 'then the state');
    const fewer = m.V.readVerdictRecord(at(noOther.length - 120));
    assert.deepEqual([Object.values(fewer.lines).filter((v) => v === 'right').length, fewer.lines['close-0'], fewer.lines['close-39']], [40, 'close', undefined], 'then close lines from the end');
    const least = m.V.readVerdictRecord(at(300));
    assert.deepEqual([least.lines['right-0'], least.lines['right-39'], least.points, least.of, least.bonus, least.done], ['right', undefined, 12.5, 80, 1, false], 'right lines last, points always stay');

    /* through the place: three Checks (other devices) with right lines of their own lie there; the merged record is longer than an own
       text may be. The next Check writes a copy that fits and reads (its own lines first); read together nothing is lost. */
    const copies = [1, 2, 3].map((k) => m.textEvent(`${m.GOAL_TEXT}${Q}`, 100 * k, JSON.stringify({
      lines: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`seen-${k}-${String(i).padStart(3, '0')}`, 'right'])), points: k, of: 8, bonus: 0, done: false, state: `s${k}`
    })));
    assert.ok(copies.every((c) => textOf(c).length < m.TEXT_MAX), 'each copy alone fits');
    const three = m.readWorkspaceState(place(copies, 300));
    assert.ok(JSON.stringify(m.goalRecord(three, Q)).length > m.TEXT_MAX, 'together longer than an own text');
    const next = m.goalEvent(Q, exact, 400, three);
    assert.ok(textOf(next).length <= m.TEXT_MAX && m.V.readVerdictRecord(textOf(next)) !== null, `the copy written fits and reads (${textOf(next).length})`);
    const own = exact.lines.filter((l) => l.verdict === 'right' || l.verdict === 'close');
    assert.ok(own.length >= 2, JSON.stringify(exact.lines.map((l) => [l.id, l.verdict])));
    assert.deepEqual(own.map((l) => m.V.readVerdictRecord(textOf(next)).lines[l.id]), own.map((l) => l.verdict), 'the Check\'s own lines first (seen lines dropped from the end)');
    const allTogether = m.goalRecord(m.readWorkspaceState(place([...copies, next], 400)), Q);
    assert.deepEqual([Object.keys(allTogether.lines).filter((k) => k.startsWith('seen-')).length, allTogether.lines.miller, allTogether.points, allTogether.done], [300, 'right', 7, true]);
  }
  ok('WB-VERDICT-15 records meet: a stale device\'s weaker Check never undoes another\'s (either order, also at the same moment); an unreadable copy never replaces a readable one; other own texts: the youngest; a long record is shortened before (others → state → close → right, from the end), never cut, and nothing is lost when read together');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await rm(workspace, { recursive: true, force: true });
  console.log(`${passed} passed`);
}
