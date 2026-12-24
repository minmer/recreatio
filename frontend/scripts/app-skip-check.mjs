/**
 * 2026-12-19 (owner: "give the possibility to skip a question without any bad consequences") — „POMIŃ”, pure logic, DB-free:
 *   1. revision (`revision.skip`): the queue rule in every mode — first skip → end of the run, second skip → it leaves the run;
 *      a skip records nothing (step, asked, states, levels, wrong unchanged); the lesson total shrinks; a variant group comes back
 *      as another variant
 *   2. conquest run (`wmRuns.runSkip`): never a first answer, never a failure; skipped twice unanswered → out of the denominator;
 *      an answered card keeps its result; a run of only first-try answers plus skips is still „Mistrzowsko"
 *   3. (attack / battle — removed 2026-12-24 with `attack.ts`; the guardians' challenge replaces them)
 *   4. 2026-12-24 — the guardians' challenge (`challenge.skipAsk`): another question next, no light out, none added, nobody grows,
 *      nothing proven or missed; set-aside questions come last and come back when nothing else is left (it has no end of its own)
 *
 *   node scripts/app-skip-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-skip-'));
const entries = { revision: 'src/app/cogita/revision.ts', runs: 'src/app/cogita/worldmap/wmRuns.ts', model: 'src/app/cogita/worldmap/model/index.ts' };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [R, W, M] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 19, 9);
const card = (id, extra = {}) => ({ question: id, direction: '', key: `k-${id}`, entity: id, about: [id], prompt: [{ text: id }], answer: { form: 'truefalse', value: true }, explain: [], fingerprint: 'f', varies: false, requires: [], ...extra });
const nothing = () => [];
const begin = (cards, config, seed = 'skip') => R.start({ plan: R.readPlan(cards, config), all: cards, marks: nothing, deps: [], now: T0, seed });
/** What a skip must never touch. */
const untouched = (s) => ({ step: s.step, asked: [...s.asked].sort(), states: s.states.size, levels: [...s.levels].sort(), wrong: [...s.wrongSinceCorrect].sort() });

/* == 0. The rule itself ======================================================================================================= */
check('rule: first skip → later, second → leave', [R.skipFate(0), R.skipFate(1), R.skipFate(2)], ['later', 'leave', 'leave']);

/* == 1. Revision ============================================================================================================== */
{
  const cards = ['a', 'b', 'c'].map((id) => card(id));
  let s = begin(cards, { mode: 'once', order: 'given', pick: 'next' });
  const order0 = [s.current, ...s.queue];
  check('once: the given order', order0, ['k-a', 'k-b', 'k-c']);
  const before = untouched(s);
  s = R.skip(s, T0 + 1000);
  check('once: skipped „a" goes to the end', [s.current, ...s.queue], ['k-b', 'k-c', 'k-a']);
  check('once: a skip records nothing (step, asked, states, levels, wrong)', untouched(s), before);
  check('once: the total stays 3 after the first skip', R.progress(s).total, 3);
  s = R.answer(s, 1, T0 + 2000).session;
  s = R.answer(s, 1, T0 + 3000).session;
  check('once: „a" comes back at the end', s.current, 'k-a');
  s = R.skip(s, T0 + 4000);
  check('once: skipped again → it leaves, the run ends', [s.current, R.progress(s).answered, R.progress(s).total, R.progress(s).done], [null, 2, 2, true]);
  check('once: skips counted for the result', R.skippedIn(s), 2);
}
{
  /* Temporal (the screenshot: „Powtórka: karty poniżej 100 %"), ending when nothing waits. */
  const cards = ['a', 'b', 'c'].map((id) => card(id));
  let s = begin(cards, { mode: 'temporal', order: 'given', pick: 'next', stackSize: 20, endWhenDone: true });
  const first = s.current;
  const lp0 = R.lessonProgress(s, T0);
  const before = untouched(s);
  s = R.skip(s, T0 + 1000);
  check('temporal: a skip records nothing', untouched(s), before);
  check('temporal: another card comes first', s.current !== first && s.current !== null, true);
  check('temporal: lesson total unchanged by a first skip', R.lessonProgress(s, T0 + 31_000).total, lp0.total);
  const seen = [];
  for (let i = 0; i < 10 && s.current !== null && s.current !== first; i += 1) { seen.push(s.current); s = R.answer(s, 1, T0 + 2000 + i * 1000).session; }
  check('temporal: the skipped card comes back only after the others', [seen.length, s.current], [2, first]);
  s = R.skip(s, T0 + 20_000);
  check('temporal: skipped twice → it leaves, the run ends', s.current, null);
  const lp = R.lessonProgress(s, T0 + 60_000);
  check('temporal: the lesson share is not hurt (done = total)', [lp.done, lp.total], [2, 2]);
}
{
  /* Levels (practice „Ćwicz te jeszcze raz"): the skipped card waits until the stack would be empty. */
  const cards = ['a', 'b'].map((id) => card(id));
  let s = R.start({ plan: R.practicePlan(cards), all: cards, marks: nothing, deps: [], now: T0, seed: 'lv' });
  const first = s.current;
  s = R.skip(s, T0 + 1000);
  check('levels: after a skip the other card', s.current !== first, true);
  for (let i = 0; i < 6 && s.current !== null && s.current !== first; i += 1) s = R.answer(s, 1, T0 + 2000 + i * 1000).session;
  check('levels: then the skipped one', s.current, first);
  s = R.answer(s, 1, T0 + 9000).session;
  check('levels: answered → the run ends normally', s.current, null);
}
{
  /* Variant groups: the unit comes back as another variant. */
  const cards = [card('v1', { group: 'G' }), card('v2', { group: 'G' }), card('x')];
  let s = begin(cards, { mode: 'once', order: 'given', pick: 'next' });
  const shown = s.current;
  check('variants: one unit per group in the run', R.progress(s).total, 2);
  s = R.skip(s, T0 + 1000);
  s = R.answer(s, 1, T0 + 2000).session;
  check('variants: the skipped unit comes back as the other variant', [shown.startsWith('k-v'), s.current !== shown, s.current?.startsWith('k-v')], [true, true, true]);
}
{
  /* A spacer that is skipped simply leaves (the wrong card comes back, nothing dropped). */
  const cards = [card('a')];
  const known = [-60, -30, -14, -6, -2].map((d) => ({ at: T0 + d * DAY, correctness: 1 }));
  const all = [card('a'), card('k')];
  let s = R.start({ plan: R.readPlan(cards, { mode: 'temporal', order: 'given', pick: 'next', stackSize: 5, endWhenDone: true }), all, marks: (key) => (key === 'k-k' ? known : []), deps: [], now: T0, seed: 'sp' });
  s = R.answer(s, 0, T0 + 1000).session;
  check('spacer: after a wrong answer, a known card in between', [s.current, s.why?.reason], ['k-k', 'spacer']);
  s = R.skip(s, T0 + 2000);
  check('spacer: skipped → the wrong card again, nothing left the run', [s.current, R.skippedIn(s)], ['k-a', 1]);
}

/* == 2. Conquest run ========================================================================================================== */
{
  let s = W.startRun('r1', 'P', ['a', 'b', 'c'], T0);
  const order = s.order.slice();
  const [x, y, z] = order;
  s = W.runSkip(s, x);
  check('run: first skip → end of the queue, no answer, no attempt', [s.queue, s.first, s.asked, s.attempts], [[y, z, x], {}, {}, 0]);
  s = W.runAnswer(s, y, 1);
  s = W.runAnswer(s, z, 1);
  check('run: the skipped card comes back last', W.runCard(s), x);
  s = W.runSkip(s, x);
  check('run: second skip → it leaves; the run is done', [W.runDone(s), s.left, W.counted(s)], [true, [x], order.filter((k) => k !== x)]);
  const rec = W.finishRun(s, T0 + 60_000, ['me']);
  check('run: the denominator shrinks — 2 of 2 first try, „Mistrzowsko"', [rec.cards, rec.firstTry, W.perfectRun(rec)], [2, 2, true]);
  check('run: skips counted for the screen', W.runSkips(s), 2);
}
{
  /* A wrong answer cannot be skipped away: the card keeps its result. */
  let s = W.startRun('r2', 'P', ['a', 'b'], T0);
  const [x, y] = s.order;
  s = W.runAnswer(s, x, 0);
  s = W.runAnswer(s, y, 1);
  check('run: the wrong card comes again', W.runCard(s), x);
  s = W.runSkip(s, x);
  s = W.runSkip(s, x);
  const rec = W.finishRun(s, T0 + 60_000, ['me']);
  check('run: skipping its correction keeps it counted (1 of 2 first try)', [W.runDone(s), rec.cards, rec.firstTry, W.perfectRun(rec)], [true, 2, 1, false]);
}
{
  /* The level rule after skips: 3 of 4 right first time, one card skipped away → 3/3 = 100 %. */
  let s = W.startRun('r3', 'P', ['a', 'b', 'c', 'd'], T0);
  const [x] = s.order;
  s = W.runSkip(s, x);
  for (const k of s.queue.slice(0, 3)) s = W.runAnswer(s, k, 1);
  s = W.runSkip(s, x);
  const rec = W.finishRun(s, T0 + 60_000, ['me']);
  check('run: level score from the counted cards only', [rec.cards, W.runScore(rec, 'first')], [3, 1]);
}

/* == 4. The guardians' challenge =============================================================================================== */
{
  const towers = [{ id: 'A', needs: [], groups: ['g/A/0', 'g/A/1', 'g/A/2'] }, { id: 'B', needs: ['A'], groups: ['g/B/0', 'g/B/1'] }];
  const cardGroup = new Map(towers.flatMap((t) => t.groups.map((g) => [`c/${g}`, g])));
  const mw = M.buildModelWorld({ towers, cardGroup });
  const cw = M.challengeWorldOf(mw);
  const st = M.buildModel(mw, [], T0);
  const cs = M.startChallenge(cw, st, { kind: 'region', region: M.ROOT }, T0, 'sk');
  const q0 = M.nextAsk(cw, cs);
  const sk = M.skipAsk(cw, cs, q0);
  const q1 = M.nextAsk(cw, sk);
  const lights = (x) => [...x.guardians.values()].map((g) => [g.tower, g.lights.length, g.lights.filter((l) => l.warm).length, g.grown, g.gaveWay]);
  check('challenge: skip → another question next', [q1 !== null, q1 !== null && `${q1.tower}|${q1.group}` !== `${q0.tower}|${q0.group}`], [true, true]);
  check('challenge: a skip counts nothing — the same lights, none warm, nobody grows, nothing proven or missed, the model untouched', [lights(sk), sk.proven.size, sk.missed.size, sk.base === cs.base, sk.asked], [lights(cs), cs.proven.size, cs.missed.size, true, cs.asked]);
  /* Set every question aside: they come back, the first set aside first; never stuck, never done by skipping. */
  let all = cs;
  const seen = new Set();
  for (let i = 0; i < 5; i += 1) { const q = M.nextAsk(cw, all); seen.add(`${q.tower}|${q.group}`); all = M.skipAsk(cw, all, q); }
  const back = M.nextAsk(cw, all);
  check('challenge: all five set aside → they come back (it has no end of its own; skipping never wins or loses)', [seen.size, back !== null, all.done, lights(all)], [5, true, false, lights(cs)]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
