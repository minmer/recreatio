/**
 * 2026-12-21 — DIE KLASSE GEHT EINE GESCHICHTE ZUSAMMEN, rein gerechnet (`cogita/lesson/together.ts`, `lessonTally.ts`), ohne Browser:
 *   1. die Einstellung gelesen (Grenzen, eine Stunde von früher hat keine);
 *   2. die Antwort der Klasse: die meisten Stimmen; Gleichstand und keine Stimme → das Los (überall dasselbe, über viele Fragen gleich verteilt);
 *   3. wann sich eine Abstimmung schliesst: die Uhr, alle haben geantwortet, ohne Uhr nur der Leiter;
 *   4. was von selbst geschieht: Folie, Erzähler, Frage, Wahl, Kapitel, Ende.
 *
 *   node scripts/app-lesson-together-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-together-'));
await build({ entryPoints: { tg: 'src/app/cogita/lesson/together.ts', lt: 'src/app/cogita/lesson/lessonTally.ts', dr: 'src/app/cogita/sessionDraft.ts' }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const [T, LT, DR] = await Promise.all(['tg', 'lt', 'dr'].map((n) => import(pathToFileURL(join(workspace, `${n}.js`)).href)));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const card = (answer) => ({ question: 'q', direction: '', key: 'k', prompt: [{ text: '?' }], answer, explain: [], fingerprint: 'f' });
const one = card({ form: 'one', options: ['a', 'b', 'c'], correct: 1 });
const vote = (participant, given, at = 1) => ({ participant, given, at });

/* 1 */
check('settings: none — an older lesson', [T.readTogether(undefined), LT.readLessonConfig({ parts: [{ flow: 'f' }] }).together], [undefined, undefined]);
check('settings: kept inside their limits', T.readTogether({ seconds: 9999, auto: true, slide: 1, answer: 0 }), { seconds: 600, auto: true, slide: 3, answer: 8 });
check('settings: read from the lesson', LT.readLessonConfig({ parts: [{ flow: 'f' }], together: { seconds: 50, auto: false } }).together, { seconds: 50, auto: false, slide: 0, answer: 8 });
const draft = { ...DR.newDraft({ kind: 'lesson', areaId: 'x', flow: 'f' }), together: { seconds: 30, auto: true, slide: 0, answer: 5 } };
check('settings: a saved draft (a point of a plan) keeps them', DR.readDraft(DR.draftJson(draft)).together, draft.together);

/* 2 */
check('answer: the most votes win', LT.classAnswer(one, [vote('a', 0), vote('b', 0), vote('c', 1)], 's:1'), { given: 0, correct: false, by: 'most' });
const tie = [vote('a', 0, 1), vote('b', 2, 2)];
const drawn = Array.from({ length: 200 }, (_, i) => LT.classAnswer(one, tie, `s:${i}`));
check('answer: a tie is drawn only among the tied', [drawn.every((d) => d.by === 'tie' && (d.given === 0 || d.given === 2)), drawn.filter((d) => d.given === 0).length > 60 && drawn.filter((d) => d.given === 0).length < 140], [true, true]);
check('answer: the draw does not depend on the order votes arrived', Array.from({ length: 50 }, (_, i) => LT.classAnswer(one, tie, `s:${i}`).given === LT.classAnswer(one, [vote('b', 2, 1), vote('a', 0, 2)], `s:${i}`).given).every(Boolean), true);
const empty = Array.from({ length: 300 }, (_, i) => LT.classAnswer(one, [], `s:${i}`));
check('answer: no votes — any option, all of them come up', [empty.every((d) => d.by === 'none'), [0, 1, 2].every((o) => empty.filter((d) => d.given === o).length > 60)], [true, true]);
check('answer: no votes on a typed question — no answer, counts as wrong', LT.classAnswer(card({ form: 'text', accept: ['x'] }), [], 's:1'), { given: null, correct: false, by: 'none' });
check('answer: without a seed as before', [LT.classAnswer(one, []), LT.classAnswer(one, tie)], [null, { given: 0, correct: false }]);
const poll = Array.from({ length: 200 }, (_, i) => LT.tallyPoll(3, [], [0, 2], `p:${i}`));
check('way: no votes — drawn among the open ones, the winner leads the order', [poll.every((p) => p.by === 'none' && (p.winner === 0 || p.winner === 2) && p.order[0] === p.winner && p.order.length === 2), new Set(poll.map((p) => p.winner)).size], [true, 2]);
check('way: the most votes win', LT.tallyPoll(3, [vote('a', 2), vote('b', 2), vote('c', 0)], [0, 1, 2], 'p').winner, 2);

/* 3 */
const by = (seconds, auto) => ({ seconds, auto, slide: 0, answer: 8 });
const open = { index: 3, step: 's1', kind: 'question', closed: false, closesAt: 50_000 };
check('closing: by the clock, with half a second for answers on the way', T.closesIn(by(50, false), open, 10_000, 2, 5), 40_500);
check('closing: sooner when everyone answered', T.closesIn(by(50, false), open, 10_000, 5, 5), 1000);
check('closing: overdue — at once', T.closesIn(by(50, false), open, 90_000, 0, 5), 0);
check('closing: nobody joined — the clock still closes it', T.closesIn(by(50, false), open, 49_000, 0, 0), 1500);
check('closing: no clock — the teacher; automatic: when everyone answered', [T.closesIn(by(0, false), { ...open, closesAt: null }, 0, 5, 5), T.closesIn(by(0, true), { ...open, closesAt: null }, 0, 5, 5), T.closesIn(by(0, true), { ...open, closesAt: null }, 0, 4, 5)], [null, 1000, null]);
check('closing: a closed vote or an older lesson — never', [T.closesIn(by(50, true), { ...open, closed: true }, 0, 5, 5), T.closesIn(undefined, open, 0, 5, 5)], [null, null]);

/* 4 */
const slide = { kind: 'show', flow: 'f', step: 's1', title: 'T', entity: { fields: [{ text: Array(46).fill('word').join(' ') }] } };
const move = (together, step, vote2 = null, narrated = false, more = false) => T.autoMove(together, step, vote2, narrated, more);
check('by hand: nothing happens by itself', [move(by(50, false), slide), move(undefined, slide)], [null, null]);
check('a slide: after the time to read it, or a fixed one', [move(by(50, true), slide).after, move({ ...by(50, true), slide: 12 }, slide).after, move(by(50, true), slide).do], [24, 12, 'next']);
check('a slide with a narrator: he goes on himself', move(by(50, true), slide, null, true), null);
const q = { kind: 'question', flow: 'f', step: 's1' };
check('a question: waits for the vote, then shows the answer', [move(by(50, true), q, open), move(by(50, true), q, { ...open, closed: true }).do, move(by(50, true), q, { ...open, closed: true }).after, move(by(50, true), q, { ...open, closed: true, step: 'other' })], [null, 'take', 8, null]);
const choice = (n) => ({ kind: 'choice', flow: 'f', step: 's1', title: null, options: [0, 1, 2].map((i) => ({ exit: `o${i}`, label: '', open: i < n })) });
check('a way: voted — taken; the only open one — gone; none — next', [move(by(50, true), choice(3), { ...open, closed: true }).do, move(by(50, true), choice(1)).exit, move(by(50, true), choice(0)).do], ['take', 'o0', 'next']);
check('the end: the next story, never the end of the lesson', [move(by(50, true), { kind: 'end', flow: 'f' }, null, false, true).do, move(by(50, true), { kind: 'end', flow: 'f' })], ['part', null]);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
