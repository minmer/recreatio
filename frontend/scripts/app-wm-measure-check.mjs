/**
 * 2026-12-26 — KNOWNESS IS THE ONE MEASURE FOR WINNING AND KEEPING TOWERS (`src/app/cogita/worldmap/model/` evidence, towers, legacy,
 * world; night order part 2, point 1 and "the day of the change"), on made-up worlds and learners only:
 *   1. what counts: every source but the own path, votes and the preview; right, partly right and wrong; an arena answer always; covers;
 *      `reachAt` (closed form) = `knownessAt`
 *   2. the state machine: won by itself at the answer that makes enough groups known at once; levels; one known group holds; warns; falls;
 *      won back; the circle; the tone; the worlds' own settings (`win`, no levels)
 *   3. random answers against a second, simple reading of the rule (`plainTower`), at random moments, for five settings
 *   4. incremental = full rebuild (answers, marks, credits, time, random order), what one answer touches; nothing changes before `nextAt`
 *   5. the arena: known questions are green and not asked, also when due; all others red; a right answer stays green until the round ends,
 *      however long; a broken-off round counts; changesOf
 *   6. the day of the change: what the old rules had won stays won, for a day at least; the ones never asked get a sensible time; credits,
 *      runs, samples, derived towers, faded ones; answers that arrive late; a learner without the day
 *   6b. nobody loses a won tower (`marks.ts`): a changed world, a late answer, other levels, another spacing; fallen and won again; the
 *      "attempts" only above the winning level; random learners and worlds
 *   7. without the map the same towers (`learnerTowers.ts`): the scope of the reviews
 *   8. the time it takes: 600 towers, several thousand groups
 *
 *   node scripts/app-wm-measure-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-measure-'));
const C = 'src/app/cogita/';
const entries = { m: `${C}worldmap/model/index.ts`, k: `${C}knowness.ts`, p: `${C}worldmap/play/playModel.ts`, r: `${C}worldmap/wmRuns.ts`, lt: `${C}worldmap/learnerTowers.ts`, fx: `${C}worldmap/wmFixtures.ts`, graph: `${C}worldmap/wmGraph.ts`, lines: `${C}worldmap/wmLines.ts` };
await build({
  entryPoints: entries, bundle: true, splitting: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const [M, K, P, R, LT, F, G, L] = await Promise.all(Object.keys(entries).map((n) => import(pathToFileURL(join(workspace, `${n}.js`)).href)));
await rm(workspace, { recursive: true, force: true });

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a === b) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${a}\n  want ${b}`); }
};
const truth = (name, cond, info = '') => { if (cond) { passed += 1; console.log(`ok   ${name}${info === '' ? '' : ` (${info})`}`); } else { failed += 1; console.error(`FAIL ${name}${info === '' ? '' : ` (${info})`}`); } };

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 1, 10);
/** 100 % for the first interval, 30 % after 12.2, 10 % after 111 of them (a first right answer: 15 minutes). */
const FIRST = K.DEFAULT_SPACING.first, TO_LOW = (10 / 0.09 - 1) / 9, TO_GONE = 111;

const rndOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function hand(spec, { rules, win, covers, pathTargets, regions } = {}) {
  const towers = [], cardGroup = new Map();
  for (const [id, needs, gs] of spec) {
    const groups = Array.isArray(gs) ? gs : Array.from({ length: gs }, (_, i) => `g/${id}/${i}`);
    for (const g of groups) cardGroup.set(`c/${g}`, g);
    towers.push({ id, needs, groups });
  }
  return M.buildModelWorld({ towers, cardGroup, ...(rules ? { rules } : {}), ...(win === undefined ? {} : { win }), ...(covers ? { covers: new Map(Object.entries(covers)) } : {}), ...(regions ? { regions } : {}),
    ...(pathTargets ? { pathTargets: new Map(Object.entries(pathTargets)) } : {}) });
}
const ans = (g, at, correctness = 1, via = 'rev') => ({ key: `c/${g}`, at, correctness, via });
const some = (mw, tower, k, at, via = 'rev', step = 1000) => mw.towers.get(tower).groups.slice(0, k).map((g, i) => ans(g, at + i * step, 1, via));

/* == 1. What counts ============================================================================================================ */
{
  let worst = 0;
  const rnd = rndOf(5);
  for (let i = 0; i < 4000; i += 1) {
    const s = { at: T0, interval: 5 * MIN * 10 ** (rnd() * 5), q: 0.25 + rnd() * 0.75, elapsed: 0, best: 0, lapsed: false, answers: 1 };
    for (const k of [1, 0.3, 0.1]) {
      const at = M.reachAt(s, k), start = K.knownessAt(s, T0);
      if (start <= k) { if (at > T0 + 1e-6 && at !== 0) worst = Infinity; continue; }
      worst = Math.max(worst, Math.abs(K.knownessAt(s, at) - k));
    }
  }
  truth('reachAt: the closed form is where the knowness passes 100 %, 30 %, 10 % (4 000 random states)', worst < 1e-6, String(worst));
  check('a first right answer: firm 15 minutes, 30 % after 3 h, 10 % after 27 h 45 min', [1, 0.3, 0.1].map((k) => Math.round((M.reachAt(K.step(null, { at: 0, correctness: 1 }), k)) / MIN)), [15, Math.round(15 * TO_LOW), 15 * TO_GONE]);
  check('a wrong answer never holds anything', M.reachAt(K.step(null, { at: 5, correctness: 0 }), 0.1), 0);
}
{
  const mw = hand([['A', [], 1], ['B', ['A'], 1]], { pathTargets: { 'f/a': ['A'], 'f/b': ['B'] } });
  const at = (list, o = {}) => { const st = M.buildModel(mw, list, T0 + MIN, o); const g = st.groups.get('g/A/0'); return [g?.held !== undefined && g.held !== null && M.knownAt(g, T0 + MIN), (g?.due ?? null) !== null, st.towers.get('A').phase, st.towers.get('A').met]; };
  const one = (via, c = 1) => [ans('g/A/0', T0, c, via)];
  check('own path: met, moves the review clock, never known, never wins', at(one('f/a')), [false, true, 'never', true]);
  check('another tower\'s path, review, run, task, helper, worksheet, class, repetition, arena: known, won',
    ['f/b', 'rev', '', 'run:1', 'episode:e', 'talk:s:1', 'worksheet:w', 'class:c', 'repeat:1', 'attack:r:1', 'placement', 'challenge:r1'].map((v) => at(one(v)).join()), Array(12).fill([true, true, 'won', true].join()));
  check('votes, class-only questions and the preview: nothing at all', [at(one('lesson-1'), { isVote: (v) => v === 'lesson-1' }), at(one('rev'), { classOnly: () => true }), at(one('podglad'))], Array(3).fill([false, false, 'never', false]));
  check('a wrong answer: met, due, not known', at(one('rev', 0)), [false, true, 'never', true]);
  check('a partly right answer counts with its knowness (half right: known)', at(one('rev', 0.5)), [true, true, 'won', true]);
  const own = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/0', T0 + DAY, 1, 'f/a')], T0 + DAY + MIN);
  const alone = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev')], T0 + DAY + MIN);
  check('own path after a real answer: the review moves on, what counts for the tower does not', [own.groups.get('g/A/0').due > alone.groups.get('g/A/0').due, own.towers.get('A').fallsAt === alone.towers.get('A').fallsAt], [true, true]);
  const ownWrong = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/0', T0 + HOUR, 0, 'f/a')], T0 + HOUR + MIN);
  check('a wrong answer on the own path takes nothing away', ownWrong.towers.get('A').phase, 'won');
  const slow = M.buildModel(mw, one('rev'), T0 + MIN, { spacing: { first: DAY, growth: 3 } });
  check('the learner\'s own spacing counts for the towers, too', Math.round((slow.towers.get('A').fallsAt - T0) / DAY), TO_GONE);
}
{
  /* covers: E contains M contains S. */
  const mw = hand([['E', [], ['e']], ['M', [], ['m']], ['S', [], ['s']]], { covers: { e: ['m'], m: ['s'] } });
  const st = M.buildModel(mw, [ans('e', T0)], T0 + MIN);
  const gone = (g) => st.groups.get(g).held.knownUntil - T0;
  check('covers: a right answer makes what it contains known, too (through every step), and wins those towers', [...st.towers.values()].map((t) => t.phase), ['won', 'won', 'won']);
  check('… sinking twice as fast as a real answer, never asked (no review date, not answered)', [gone('m') / gone('e'), gone('s') / gone('e'), st.groups.get('m').due, st.groups.get('m').answered], [0.5, 0.5, null, false]);
  const wrongTop = M.buildModel(mw, [ans('m', T0), ans('e', T0 + MIN, 0)], T0 + 2 * MIN);
  check('a wrong harder question takes nothing from what it contains', [wrongTop.towers.get('E').phase, wrongTop.towers.get('M').phase], ['never', 'won']);
  const wrongAfter = M.buildModel(mw, [ans('e', T0), ans('m', T0 + MIN, 0)], T0 + 2 * MIN);
  check('a later wrong answer to the contained question itself ends it', [M.knownAt(wrongAfter.groups.get('m'), T0 + 2 * MIN), M.knownAt(wrongAfter.groups.get('s'), T0 + 2 * MIN)], [false, true]);
  const long = [ans('m', T0), ans('m', T0 + DAY), ans('m', T0 + 4 * DAY)];
  const with1 = M.buildModel(mw, long, T0 + 4 * DAY + MIN), with2 = M.buildModel(mw, [...long, ans('e', T0 + 4 * DAY + 2 * MIN)], T0 + 4 * DAY + 3 * MIN);
  truth('a covered record never shortens a longer real answer', with2.groups.get('m').held.knownUntil >= with1.groups.get('m').held.knownUntil && with2.groups.get('m').due === with1.groups.get('m').due);
}

/* == 2. The state machine ====================================================================================================== */
{
  const mw = hand([['A', [], 20]]);
  const lv = (k) => { const t = M.buildModel(mw, some(mw, 'A', k, T0), T0 + MIN).towers.get('A'); return [t.level, t.phase, t.known]; };
  check('20 questions: 14 known → nothing; 15 (75 %) → level 1, won; 18 (90 %) → level 2; 20 → level 2', [lv(14), lv(15), lv(17), lv(18), lv(20)], [[0, 'never', 14], [1, 'won', 15], [1, 'won', 17], [2, 'won', 18], [2, 'won', 20]]);
  const list = some(mw, 'A', 15, T0, 'rev', MIN);
  let st = M.buildModel(mw, [], T0 - 1);
  const wonAt = [];
  for (const a of list) { const next = M.applyAnswers(mw, st, [a]); if (M.changesOf(mw, st, next).won.length > 0) wonAt.push(a.at); st = next; }
  check('won by itself at the very answer that makes enough known at once — once', [wonAt, st.towers.get('A').wonAt], [[list[14].at], list[14].at]);
  /* Spread over days the first ones are forgotten before the last comes: never enough at once. */
  const slow = M.buildModel(mw, some(mw, 'A', 20, T0, 'rev', 3 * HOUR), T0 + 20 * 3 * HOUR);
  check('the same answers spread over days: never enough known at once → not won', [slow.towers.get('A').phase, slow.towers.get('A').known < 15], ['never', true]);
  const t = st.towers.get('A'), last = list[14].at;
  check('falls when the last question sinks to 10 %: 111 intervals after the last answer', t.fallsAt - last, TO_GONE * FIRST);
  check('warns when all are below 30 %, at the latest 24 h before it falls', [t.warnsAt, t.warns], [Math.max(t.wonAt, Math.min(last + FIRST * TO_LOW, t.fallsAt - DAY)), false]);
  const held = M.applyAnswers(mw, st, [ans('g/A/0', last + 26 * HOUR), ans('g/A/0', last + 27 * HOUR)]);
  const h = M.advance(mw, held, last + 10 * DAY).towers.get('A');
  check('one known question holds the tower (and its level): days later 1 of 20 known, still won', [h.phase, h.level, h.known], ['won', 1, 1]);
  const fell = M.advance(mw, st, t.fallsAt);
  const f = fell.towers.get('A');
  check('at that moment it falls: level 0, fallen, not conquered, met', [f.phase, f.level, f.conquered, f.faded, f.met, f.warns, f.fallsAt], ['fallen', 0, false, true, true, false, null]);
  check('… and changesOf says so; the region loses it', [M.changesOf(mw, st, fell).fallen, fell.regions.get(M.ROOT).conqueredTowers, fell.regions.get(M.ROOT).fadedTowers], [['A'], 0, 1]);
  const back = M.applyAnswers(mw, fell, some(mw, 'A', 15, t.fallsAt + DAY));
  check('won back the same way', [back.towers.get('A').phase, M.changesOf(mw, fell, back).won], ['won', ['A']]);
  const partly = M.applyAnswers(mw, fell, some(mw, 'A', 14, t.fallsAt + DAY));
  check('… not with less than it needs', partly.towers.get('A').phase, 'fallen');
  const up = M.applyAnswers(mw, st, list.slice(0, 3).map((a, i) => ans(`g/A/${15 + i}`, last + MIN + i)));
  check('a higher level is told, too (raised, not won)', [M.changesOf(mw, st, up).raised, M.changesOf(mw, st, up).won], [[{ tower: 'A', from: 1, to: 2 }], []]);
  const wrong = M.applyAnswers(mw, up, some(mw, 'A', 10, last + 2 * MIN).map((a) => ({ ...a, correctness: 0 })));
  check('wrong answers lower the knowness, not the level: 8 of 18 left, still level 2', [wrong.towers.get('A').level, wrong.towers.get('A').known, wrong.towers.get('A').phase], [2, 8, 'won']);
  const all0 = M.applyAnswers(mw, st, list.map((a, i) => ({ ...a, at: last + MIN + i, correctness: 0 })));
  check('all wrong at once: it falls at the last of them', [all0.towers.get('A').phase, all0.towers.get('A').known], ['fallen', 0]);
}
{
  /* The circle and the tone. */
  const mw = hand([['A', [], 4]]);
  const st = M.buildModel(mw, [ans('g/A/0', T0 - 3 * DAY), ans('g/A/0', T0 - DAY), ans('g/A/1', T0 - HOUR), ans('g/A/2', T0 - MIN)], T0);
  const t = st.towers.get('A');
  check('circle: firm (≥ 100 %) / due (10 – 100 %) / unknown (< 10 %), together the questions of the tower', [t.circle, t.known, t.groups], [{ firm: 2, due: 1, unknown: 1 }, 3, 4]);
  const just = M.buildModel(mw, some(mw, 'A', 3, T0), T0 + MIN).towers.get('A');
  check('tone: a tower just won is green, one never won has none, a fallen one is red', [M.toneOf(just, T0 + MIN), M.toneOf(M.buildModel(mw, [], T0).towers.get('A'), T0), M.toneOf(M.buildModel(mw, some(mw, 'A', 3, T0 - 9 * DAY), T0).towers.get('A'), T0)], [1, null, 0]);
  let before = 2, steps = true, jumps = 0;
  for (let at = T0 + MIN; at < just.fallsAt; at += 5 * MIN) { const v = M.toneOf(just, at); if (v > before + 1e-12) steps = false; if (before <= 1) jumps = Math.max(jumps, before - v); before = v; }
  truth('tone: sinks without steps, down to red where it falls', steps && jumps < 0.2 && before < 0.01, `largest change in 5 minutes ${jumps.toFixed(2)}, last ${before.toFixed(3)}`);
}
{
  const three = [{ pct: 75, attempts: 'any' }, { pct: 85, attempts: 'any' }, { pct: 95, attempts: 'any' }];
  const at = (rules, win, k) => { const mw = hand([['A', [], 20]], { rules, win }); const t = M.buildModel(mw, some(mw, 'A', k, T0), T0 + MIN).towers.get('A'); return [t.level, t.phase, t.win]; };
  check('a world with other settings keeps them: 75/85/95 won at the last level', [at(three, 3, 15), at(three, 3, 17), at(three, 3, 19)], [[1, 'never', 3], [2, 'never', 3], [3, 'won', 3]]);
  check('… or from the second', [at(three, 2, 16), at(three, 2, 17)], [[1, 'never', 2], [2, 'won', 2]]);
  check('no levels: one rule from the share', [at(M.rulesOf({ levels: 0, rules: [], knownShare: 0.5 }), undefined, 9), at(M.rulesOf({ levels: 0, rules: [], knownShare: 0.5 }), undefined, 10)], [[0, 'never', 1], [1, 'won', 1]]);
  check('winLevelOf: openAt k → k; absent (only when conquered) → the last; at once → 1; no levels → 1', [[2, 1], [3, 2], [3, null], [3, 0], [0, null], [2, 9]].map(([levels, openAt]) => R.winLevelOf({ levels, openAt })), [1, 2, 3, 1, 1, 2]);
  /* attempts */
  const first = [{ pct: 50, attempts: 'any' }, { pct: 50, attempts: 'first' }];
  const mw = hand([['A', [], 4]], { rules: first });
  const tries = M.buildModel(mw, [...[0, 1].flatMap((i) => [ans(`g/A/${i}`, T0 + i, 0, 'run:1'), ans(`g/A/${i}`, T0 + MIN + i, 1, 'run:1')])], T0 + 2 * MIN);
  check('the attempts rule stays: two known after a correction give level 1, not "at the first try"', tries.towers.get('A').level, 1);
  const arena = M.buildModel(mw, [...[0, 1].flatMap((i) => [ans(`g/A/${i}`, T0 + i, 0, 'challenge:1'), ans(`g/A/${i}`, T0 + MIN + i, 1, 'challenge:1')])], T0 + 2 * MIN);
  check('… in the arena a wrong answer has already cost a try of the round', arena.towers.get('A').level, 2);
  const every = M.buildModel(mw, [0, 1, 2, 3].flatMap((i) => [ans(`g/A/${i}`, T0 + i, 0, 'run:1'), ans(`g/A/${i}`, T0 + MIN + i, 1, 'run:1')]), T0 + 2 * MIN);
  check('… and with every question known at once every level is reached', every.towers.get('A').level, 2);
  const empty = M.buildModel(hand([['E', [], 0]]), [], T0).towers.get('E');
  check('a tower without questions counts as won and never falls', [empty.phase, empty.fallsAt, M.toneOf(empty, T0)], ['won', null, 1]);
}

/* == 3. Random answers against a second, simple reading of the rule ============================================================= */
/** The rule read literally, answer by answer, with nothing but `knowness.ts`: no trail, no closed form, no `nextAt`. */
function plainTower(groups, answers, rules, win, now, spacing) {
  const mine = answers.filter((a) => groups.some((g) => a.key === `c/${g}`) && a.at <= now && a.via !== 'f/own').sort((a, b) => a.at - b.at || a.correctness - b.correctness);
  const states = new Map(), run = new Map(), tries = new Map();
  const known = (g, t) => (states.has(g) ? K.knownessAt(states.get(g), t) >= 0.1 && K.gradeOf(states.get(g).q) !== 'wrong' : false);
  let level = 0, won = false, fallen = false;
  const sink = (t) => { if (level > 0 && !groups.some((g) => known(g, t))) { level = 0; if (won) { won = false; fallen = true; } } };
  for (const a of mine) {
    const g = a.key.slice(2);
    sink(a.at);
    if (states.get(g)?.at === a.at) continue;
    states.set(g, K.step(states.get(g) ?? null, { at: a.at, correctness: a.correctness }, spacing));
    const r = run.get(g);
    if (K.gradeOf(a.correctness) === 'correct') { tries.set(g, a.via.startsWith('challenge:') ? 1 : 1 + (r?.via === a.via ? r.n : 0)); run.delete(g); }
    else { const n = r?.via === a.via ? r.n + 1 : 1; run.set(g, { via: a.via, n }); tries.set(g, 1 + n); }
    const ok = groups.filter((x) => known(x, a.at));
    let to = 0;
    if (ok.length === groups.length) to = rules.length;
    else for (const rule of rules) { const fit = ok.filter((x) => to < win || rule.attempts === 'any' || tries.get(x) <= (rule.attempts === 'one' ? 2 : 1)).length; if (fit / groups.length < rule.pct / 100 - 1e-9) break; to += 1; }
    if (to > level) level = to;
    if (!won && level >= win) { won = true; fallen = false; }
    sink(a.at);
  }
  sink(now);
  const circle = { firm: 0, due: 0, unknown: 0 };
  for (const g of groups) { const v = states.has(g) && K.gradeOf(states.get(g).q) !== 'wrong' ? K.knownessAt(states.get(g), now) : 0; circle[v > 1 ? 'firm' : v >= 0.1 ? 'due' : 'unknown'] += 1; }
  return { phase: won ? 'won' : fallen ? 'fallen' : 'never', level, circle };
}
const SETTINGS = [
  { rules: M.DEFAULT_RULES, win: 1 }, { rules: M.DEFAULT_RULES, win: 2 }, { rules: [{ pct: 100, attempts: 'any' }], win: 1 },
  { rules: [{ pct: 40, attempts: 'any' }, { pct: 60, attempts: 'first' }, { pct: 95, attempts: 'any' }], win: 2 }, { rules: [{ pct: 50, attempts: 'one' }], win: 1 }
];
/** Random answers: bursts of questions with pauses from minutes to months. */
function randomAnswers(mw, rnd, n, from = T0) {
  const ids = mw.order, out = [];
  let at = from;
  while (out.length < n) {
    const tower = ids[Math.floor(rnd() * ids.length)], groups = mw.towers.get(tower).groups;
    const via = ['rev', 'rev', 'challenge:x', `run:${out.length}`, 'f/own', 'placement'][Math.floor(rnd() * 6)], good = 0.45 + rnd() * 0.55;
    for (const g of groups) if (rnd() < 0.85) { at += Math.ceil(rnd() * 40_000); const x = rnd(); out.push(ans(g, at, x < good ? 1 : x < good + 0.1 ? 0.5 : 0, via)); if (rnd() < 0.1) out.push(ans(g, at + Math.ceil(rnd() * 30_000), 1, via)); }
    at += Math.ceil(MIN * 10 ** (rnd() * 4.9));
  }
  return out;
}
{
  let wrong = 0, seen = 0;
  const phases = { never: 0, won: 0, fallen: 0 };
  for (let round = 0; round < 60; round += 1) {
    const rnd = rndOf(1000 + round), set = SETTINGS[round % SETTINGS.length];
    const mw = hand([['A', [], 1 + Math.floor(rnd() * 3)], ['B', [], 4], ['D', ['A'], 9]], { ...set, pathTargets: { 'f/own': ['A', 'B', 'D'] } });
    const spacing = round % 7 === 6 ? { first: HOUR, growth: 2 } : K.DEFAULT_SPACING;
    const list = randomAnswers(mw, rnd, 60);
    const end = list[list.length - 1].at;
    for (let i = 0; i < 12; i += 1) {
      const now = i === 11 ? end + 200 * DAY : T0 + rnd() * (end - T0 + 20 * DAY);
      const st = M.buildModel(mw, list.filter((a) => a.at <= now), now, { spacing });
      for (const t of st.towers.values()) {
        const want = plainTower(mw.towers.get(t.id).groups, list, set.rules, set.win, now, spacing);
        seen += 1; phases[want.phase] += 1;
        if (t.phase !== want.phase || t.level !== want.level || JSON.stringify(t.circle) !== JSON.stringify(want.circle)) { wrong += 1; if (wrong < 4) console.error('  differs', round, i, t.id, t.phase, t.level, t.circle, want); }
      }
    }
  }
  truth('random answers: phase, level and circle as the rule read literally says — at every moment', wrong === 0 && phases.never > 50 && phases.won > 200 && phases.fallen > 200, `${seen} towers, ${JSON.stringify(phases)}`);
}

/* == 4. Incremental = full rebuild =============================================================================================== */
const pack = (s) => JSON.stringify([[...s.towers.values()].map((t) => [t.id, t.phase, t.level, t.circle, t.warns, t.warnsAt, t.fallsAt, t.wonAt, t.met, t.known, M.toneOf(t, s.now)]), [...s.regions.values()].map((r) => [r.key, Math.round(r.never), Math.round(r.met), Math.round(r.conquered), r.conqueredTowers, r.metTowers, r.fadedTowers])]);
const shuffle = (list, rnd) => { const l = list.slice(); for (let i = l.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
{
  let bad = 0, steps = 0, early = 0, stale = 0, wide = 0;
  for (let round = 0; round < 24; round += 1) {
    const rnd = rndOf(77 + round), set = SETTINGS[round % 3];
    const mw = hand([['A', [], 3], ['B', ['A'], 4], ['C', ['A'], ['g/A/0', 'c1', 'c2']], ['D', ['B', 'C'], 5]], { ...set, covers: { 'g/D/0': ['g/B/0'], 'g/B/0': ['g/A/0'], c1: ['g/A/1'] }, regions: [{ key: 'r', parent: null, towers: ['A', 'B'] }] });
    const list = randomAnswers(mw, rnd, 70);
    /* Half of the learners had the day of the change in the middle, with credits. */
    const since = round % 2 === 0 ? undefined : list[Math.floor(list.length * 0.5)].at + 1;
    const credits = new Map(since === undefined ? [] : [['B', [{ at: list[10].at, level: 1, from: 'placed' }]], ['D', [{ at: list[20].at, level: set.rules.length, from: 'run' }]]]);
    const o = { ...(since === undefined ? {} : { since, guardians: list[20].at }), credits };
    let gave = new Map();
    let st = M.buildModel(mw, [], T0, { ...o, gave });
    const given = [];
    for (let i = 0; i < list.length;) {
      const take = 1 + Math.floor(rnd() * 3), part = list.slice(i, i + take);
      i += take;
      const at = Math.max(st.now, part[part.length - 1].at);
      const was = st;
      st = M.applyAnswers(mw, st, part, at);
      given.push(...part);
      const may = new Set(part.flatMap((a) => { const g = a.key.slice(2); return [g, ...(mw.covers.get(g) ?? [])].flatMap((x) => mw.groups.get(x).towers); }));
      if ((since === undefined || part[0].at >= since) && !st.touched.towers.every((t) => may.has(t))) wide += 1;
      if (rnd() < 0.2) { const t = mw.order[Math.floor(rnd() * 4)]; gave = new Map([...gave, [`run${i}`, new Map([[t, st.now]])]]); st = M.applyGave(mw, st, gave, st.now); }
      if (rnd() < 0.3) st = M.advance(mw, st, st.now + rnd() * 3 * HOUR);
      steps += 1;
      const full = M.buildModel(mw, shuffle(given, rnd), st.now, { ...o, gave });
      if (pack(full) !== pack(st)) { bad += 1; if (bad < 3) console.error('  differs', round, i, `\n   ${pack(st)}\n   ${pack(full)}`); }
      /* Between two answers nothing changes before the first `nextAt`, and at that moment the time is right. */
      const next = Math.min(...[...st.towers.values()].map((t) => t.nextAt));
      if (Number.isFinite(next)) {
        const still = (s) => JSON.stringify([...s.towers.values()].map((t) => [t.phase, t.level, t.circle, t.warns]));
        const b = M.buildModel(mw, given, Math.max(st.now, next - 1), { ...o, gave });
        if (still(b) !== still(st)) stale += 1;
        const goes = M.advance(mw, st, next), there = M.buildModel(mw, given, next, { ...o, gave });
        if (pack(goes) !== pack(there)) early += 1;
      }
      void was;
    }
    const end = M.advance(mw, st, st.now + 400 * DAY), full = M.buildModel(mw, given, end.now, { ...o, gave });
    if (pack(end) !== pack(full)) bad += 1;
  }
  truth('answers one by one, marks, time = one full rebuild in any order (towers, regions, tone)', bad === 0, `${steps} steps, ${bad} differ`);
  check('nothing changes before `nextAt`; at `nextAt` advance is the full rebuild', [stale, early], [0, 0]);
  check('an answer touches only the towers of its question and of what it contains', wide, 0);
}

/* == 5. The arena ================================================================================================================ */
{
  const mw = hand([['A', [], 4], ['B', ['A'], 4]], { regions: [{ key: 'r', parent: null, towers: ['A', 'B'] }] });
  const cw = M.challengeWorldOf(mw);
  /* A: 0 known and long due, 1 answered right long ago and forgotten, 2 wrong, 3 never. */
  const start = T0 + 20 * DAY;
  const past = [ans('g/A/0', start - 5 * HOUR), ans('g/A/1', start - 5 * DAY), ans('g/A/2', start - HOUR, 0)];
  const st = M.buildModel(mw, past, start);
  check('known (from 10 %) is green and not asked, also when it is due; all others are red, also when the last answer was right',
    [M.lifeOf(cw, st, 'A'), st.groups.get('g/A/0').due < start], [['g/A/1', 'g/A/2', 'g/A/3'], true]);
  const dots = M.startChallenge(cw, st, { kind: 'tower', tower: 'A' }, start, 'dots');
  check('his dots at the start: 3 red, 1 green', [dots.guardians.get('A').lights.length, M.takenOf(cw, dots, 'A')], [3, 1]);
  /* The learner takes a week for the four questions of B: each has sunk below 10 % when the next is answered. */
  let cs = M.startChallenge(cw, st, { kind: 'tower', tower: 'B' }, start, 'long');
  let now = start; const answers = [...past], values = {}; const asked = [];
  while (!cs.done) {
    const q = M.nextAsk(cw, cs); asked.push(q.group); now += 40 * HOUR;
    answers.push(ans(q.group, now, 1, M.VIA.challenge('long')));
    const r = M.answerChallenge(cw, cs, q, true, 1000, now);
    Object.assign(values, M.gaveWayWrites(r.state, r.effect.gaveWay, now));
    cs = r.state;
  }
  check('a right answer keeps its dot green until the round ends, however long it takes: each red one asked once, all green', [asked.slice().sort(), M.takenOf(cw, cs, 'B'), cs.guardians.get('B').lights.length], [['g/B/0', 'g/B/1', 'g/B/2', 'g/B/3'], 4, 0]);
  const plain = M.buildModel(mw, answers, now), won = M.buildModel(mw, answers, now, { gave: M.gaveOf(values) });
  check('he gives way: the tower is won with every level, though by then only one question is still known', [plain.towers.get('B').phase, won.towers.get('B').phase, won.towers.get('B').level, won.towers.get('B').known], ['never', 'won', 2, 1]);
  check('… it falls when that last one sinks, like any other', [won.towers.get('B').fallsAt - now, M.advance(mw, won, now + 3 * DAY).towers.get('B').phase], [TO_GONE * FIRST, 'fallen']);
  check('… applyGave says the same', pack(M.applyGave(mw, plain, M.gaveOf(values), now)), pack(won));

  /* Broken off: what was right counts. */
  let c2 = M.startChallenge(cw, M.buildModel(mw, [], start), { kind: 'region', region: 'r' }, start, 'short');
  let live = M.buildModel(mw, [], start), t2 = start; const wonBy = [];
  for (let i = 0; i < 3; i += 1) {
    const q = M.nextAsk(cw, M.preferGuardian(c2, 'A')); t2 += 5000;
    const next = M.applyAnswers(mw, live, [ans(q.group, t2, 1, M.VIA.challenge('short'))]);
    wonBy.push(...M.changesOf(mw, live, next).won.map((t) => [t, i + 1]));
    live = next;
    c2 = M.answerChallenge(cw, M.preferGuardian(c2, 'A'), q, true, 1000, t2).state;
  }
  const tower = [...live.towers.values()].find((t) => t.conquered)?.id ?? null;
  check('a broken-off round counts: three of four right answers win the tower by itself (level 1), without his giving way', [tower === null ? null : [live.towers.get(tower).level, live.towers.get(tower).known], c2.won, wonBy.map((x) => x[1])], [[1, 3], [], [3]]);
  check('answers of an arena round that were wrong count, too', M.buildModel(mw, [ans('g/A/0', T0), ans('g/A/0', T0 + MIN, 0, 'challenge:x')], T0 + 2 * MIN).towers.get('A').known, 0);
  /* Guardians on the map: one at every tower. */
  const g = M.guardiansOf(cw, won, ['A', 'B']);
  check('a guardian at every tower: won with his colour, never won pale; the challenge of a region only with those not won', [g.map((x) => [x.tower, x.phase, x.lights, x.known, x.tone === null, x.warns]), M.standingGuardians(cw, won, ['A', 'B']).map((x) => x.tower)],
    [[['A', 'never', 4, 0, true, false], ['B', 'won', 3, 1, false, false]], ['A']]);
  /* A repetition round: only what is due. */
  const due = M.startChallenge(cw, st, { kind: 'repeat', at: 'tower', key: 'A', due: new Map([['A', ['g/A/0']]]) }, start, 'rep');
  check('a repetition round stays as it was: only what is due', [due.guardians.get('A').lights.map((l) => l.group), M.takenOf(cw, due, 'A')], [['g/A/0'], 0]);
}

/* == 6. The day of the change ==================================================================================================== */
{
  const mw = hand([['A', [], 4], ['B', ['A'], 4], ['C', ['B'], 4]]);
  const S = T0 + 100 * DAY, o = { since: S, guardians: S };
  /* Won long ago by a run at one go, never repeated: old "faded". */
  const old = some(mw, 'A', 4, T0);
  const st = M.buildModel(mw, old, S + MIN, o), A = st.towers.get('A');
  check('a tower won long ago and long faded: won on the day of the change, warns, falls after exactly 24 h', [A.phase, A.level, A.warns, A.fallsAt - S, A.wonAt], ['won', 2, true, DAY, S]);
  check('… one minute before still won, then fallen', [M.advance(mw, st, S + DAY - MIN).towers.get('A').phase, M.advance(mw, st, S + DAY).towers.get('A').phase], ['won', 'fallen']);
  const kept = M.applyAnswers(mw, st, [ans('g/A/0', S + HOUR)]);
  check('… one right answer within the day holds it on', [kept.towers.get('A').phase, kept.towers.get('A').fallsAt > S + DAY], ['won', true]);
  check('the same learner without the day (every answer new): fallen at once — what the day prevents', M.buildModel(mw, old, S + MIN).towers.get('A').phase, 'fallen');
  const many = [0, 1, 4, 14, 44, 90].flatMap((d) => some(mw, 'A', 4, T0 + d * DAY));
  const good = M.buildModel(mw, many, S + MIN, o).towers.get('A');
  check('a tower repeated well: nothing changes on that day', [good.phase, good.warns, good.fallsAt > S + 100 * DAY], ['won', false, true]);
  check('a new learner: nothing', [...M.buildModel(mw, [], S, o).towers.values()].map((t) => t.phase), ['never', 'never', 'never']);
  /* Lost by wrong answers before: not won. */
  check('lost by wrong answers before that day: not won', M.buildModel(mw, [...old, ...old.map((a) => ({ ...a, at: a.at + DAY, correctness: 0 }))], S + MIN, o).towers.get('A').phase, 'never');
  /* Credits, stored runs. */
  const placed = (values, runs = []) => M.creditsOf({ values, runs, effective: { levels: 2, rules: M.DEFAULT_RULES, openAt: 1 } });
  const cr = M.buildModel(mw, [], S + MIN, { ...o, credits: placed({ '~placed.A': S - 10 * DAY }) }), cA = cr.towers.get('A');
  check('won by a placement credit, never asked: won; as many questions known as the credit stood for (75 %), for 111 days from the day',
    [cA.phase, cA.level, cA.known, cA.warns, (cA.fallsAt - S) / DAY, cr.groups.get('g/A/0').answered], ['won', 1, 3, false, TO_GONE, false]);
  const oldCr = M.buildModel(mw, [], S + MIN, { ...o, credits: placed({ '~placed.A': S - 300 * DAY }) }).towers.get('A');
  check('… a credit from long ago the same (the old map held it without end)', [oldCr.phase, oldCr.warns, (oldCr.fallsAt - S) / DAY], ['won', false, TO_GONE]);
  const later = M.buildModel(mw, [], S + 5 * DAY, { ...o, credits: placed({ '~placed.A': S + 4 * DAY }) }).towers.get('A');
  check('a placement after the day still credits its tower (its knowness sinks like any other)', [later.phase, later.wonAt - S, Math.round((later.fallsAt - S) / DAY)], ['won', 4 * DAY, 4 + TO_GONE]);
  const back = M.buildModel(mw, [], S + MIN, { ...o, credits: placed({ '~placed.A': 0, '~placed.B': S - DAY, '~placed.C': S - DAY }) });
  check('a credit taken back takes the credits above it with it', [...back.towers.values()].map((t) => t.phase), ['never', 'never', 'never']);
  const own = M.buildModel(mw, some(mw, 'A', 4, S - HOUR), S + MIN, { ...o, credits: placed({ '~placed.A': 0, '~placed.B': S - DAY }) });
  check('… not when that tower was won by answers', [...own.towers.values()].map((t) => t.phase), ['won', 'won', 'never']);
  /* 2026-12-26 (review against the code before) — what the old map showed as won and the first reading of `legacy.ts` lost. */
  const wrongLater = M.buildModel(mw, [ans('g/A/0', S - 9 * DAY, 0), ans('g/A/1', S - 9 * DAY, 0.5)], S + MIN, { ...o, credits: placed({ '~placed.A': S - 10 * DAY }) }).towers.get('A');
  check('questions answered wrongly after the placement: still won (the map held it), those questions unknown', [wrongLater.phase, wrongLater.level, wrongLater.known, wrongLater.warns], ['won', 1, 2, false]);
  const allWrong = M.buildModel(mw, some(mw, 'A', 4, S - 9 * DAY).map((a) => ({ ...a, correctness: 0 })), S + MIN, { ...o, credits: placed({ '~placed.A': S - 10 * DAY }) });
  check('… all of them wrong: won, warns, falls after exactly 24 h', [allWrong.towers.get('A').phase, allWrong.towers.get('A').warns, allWrong.towers.get('A').fallsAt - S, M.advance(mw, allWrong, S + DAY).towers.get('A').phase], ['won', true, DAY, 'fallen']);
  const between = hand([['A', [], 2], ['E', ['A'], 0], ['B', ['E'], 2]]);
  check('a credit above a tower without questions holds, also when the one below that was taken back', M.buildModel(between, [], S + MIN, { ...o, credits: placed({ '~placed.A': 0, '~placed.B': S - DAY }) }).towers.get('B').phase, 'won');
  const open = M.creditsOf({ values: { '~placed.A': 0, '~placed.B': S - DAY }, effective: { levels: 2, rules: M.DEFAULT_RULES, openAt: 0 } });
  check('every tower open (`openAt` 0): a credit taken back takes no other with it', [...M.buildModel(mw, [], S + MIN, { ...o, credits: open }).towers.values()].map((t) => t.phase), ['never', 'won', 'never']);
  const run = { id: 'r', place: 'A', participants: [], startedAt: S - DAY, finishedAt: S - DAY, cards: 4, firstTry: 4, afterCorrection: 0, attempts: 4 };
  check('a stored run before that day holds its level, one after it does not (its answers do)', [M.buildModel(mw, [], S + MIN, { ...o, credits: placed({}, [run]) }).towers.get('A').level, M.buildModel(mw, [], S + 3 * DAY, { ...o, credits: placed({}, [{ ...run, startedAt: S + DAY, finishedAt: S + DAY }]) }).towers.get('A').level], [2, 0]);
  /* Derived and sampled (answers before the guardians' rules). */
  const der = M.buildModel(mw, some(mw, 'B', 4, S - 2 * DAY), S + MIN, o);
  check('won only through the tower above it (derived): won, its questions count as known for 111 days', [der.towers.get('A').phase, der.towers.get('A').known, Math.round((der.towers.get('A').fallsAt - S) / DAY)], ['won', 4, 109]);
  const afterCut = M.buildModel(mw, some(mw, 'B', 4, S - 2 * DAY), S + MIN, { since: S, guardians: S - 5 * DAY });
  check('… not from answers under the guardians\' rules', afterCut.towers.get('A').phase, 'never');
  const smp = M.buildModel(mw, [ans('g/A/0', S - HOUR, 1, 'attack:r:1'), ans('g/A/1', S - HOUR + 1, 1, 'attack:r:1')], S + MIN, o).towers.get('A');
  check('won by two samples of an attack: won, the two others seeded', [smp.phase, smp.known, smp.warns], ['won', 4, false]);
  /* A base without levels: a tower whose cards were all firm, learned on its own path only. */
  const path = hand([['A', [], 2]], { rules: M.rulesOf({ levels: 0, rules: [], knownShare: 1 }), pathTargets: { 'f/a': ['A'] } });
  const walked = [0, 1].flatMap((i) => [ans(`g/A/${i}`, S - 9 * DAY + i, 1, 'f/a'), ans(`g/A/${i}`, S - 5 * DAY + i, 1, 'f/a')]);
  const none = P.learnerOptions({ values: { '~rules.measure': S }, setting: { levels: 0, rules: [], openAt: null }, opened: S });
  const w0 = M.buildModel(path, walked, S + MIN, none).towers.get('A');
  check('a base without levels: a tower that stood conquered by its firm cards (own path) stays won; a new one is not won that way',
    [w0.phase, w0.known, w0.fallsAt > S + 100 * DAY, M.buildModel(path, walked.map((a) => ({ ...a, at: a.at + 20 * DAY })), S + 20 * DAY, none).towers.get('A').phase], ['won', 2, true, 'never']);
  const voted = walked.map((a) => ({ ...a, via: 'lesson1' })), isVote = (v) => v === 'lesson1';
  check('… firm by class votes: the same', [M.buildModel(path, voted, S + MIN, { ...none, isVote }).towers.get('A').phase, M.buildModel(path, voted, S + MIN, { isVote }).towers.get('A').phase], ['won', 'never']);
  /* The arena before the day: trial answers did not count, given-way ones did. */
  const trial = some(mw, 'A', 4, S - 9 * DAY, 'challenge:t');
  check('an arena round broken off before that day had won nothing', M.buildModel(mw, trial, S + MIN, { since: S, guardians: S - 20 * DAY }).towers.get('A').phase, 'never');
  check('… one in which he gave way had', M.buildModel(mw, trial, S + MIN, { since: S, guardians: S - 20 * DAY, gave: new Map([['t', new Map([['A', S - 9 * DAY + HOUR]])]]) }).towers.get('A').phase, 'won');
  check('… and answers still known on that day count by the new rule', M.buildModel(mw, some(mw, 'A', 4, S - HOUR, 'challenge:t'), S + MIN, { since: S, guardians: S - 20 * DAY }).towers.get('A').phase, 'won');
  /* An answer from before the day that arrives later (another device was offline). */
  const lateIn = M.applyAnswers(mw, M.buildModel(mw, [], S + HOUR, o), old, S + 2 * HOUR);
  check('answers from before the day that arrive later: read by the old rules, too', pack(lateIn), pack(M.buildModel(mw, old, S + 2 * HOUR, o)));
  /* The two moments of a learner. */
  check('rulesSinceOf: stored → stored; not yet → the moment of opening; ~rules.since never later than it', [M.rulesSinceOf({ '~rules.measure': 5, '~rules.since': 3 }, 9), M.rulesSinceOf({ '~rules.since': 3 }, 9), M.rulesSinceOf({}, 9), M.rulesSinceOf({ '~rules.measure': 20, '~rules.since': 30 }, 9)],
    [{ since: 5, guardians: 3 }, { since: 9, guardians: 3 }, { since: 9, guardians: 9 }, { since: 9, guardians: 9 }]);
  const D0 = M.MEASURE_FROM + 3 * DAY, day = (v, at = D0 + 0.5) => M.measureDayOf(v === undefined ? {} : { '~rules.measure': v }, at);
  check('the day to store: none yet → now; stored → nothing; a clock before the rule came stores nothing; a day stored far ahead is replaced',
    [day(undefined), day(D0 - DAY), day(D0 + HOUR), day(undefined, Date.UTC(2020, 0, 1)), day(D0 + 900 * DAY)], [D0, null, null, null, D0]);
}
{
  /* Nobody loses a tower: whatever the answers, every tower the old rules had won is won right after opening and a day long. */
  let had = 0, lost = 0, soon = 0;
  for (let round = 0; round < 80; round += 1) {
    const rnd = rndOf(4000 + round);
    const mw = hand([['A', [], 3], ['B', ['A'], 4], ['C', ['A'], 6], ['D', ['B', 'C'], 5]], { win: 1 + (round % 2) });
    const list = randomAnswers(mw, rnd, 60);
    const S = list[list.length - 1].at + rnd() * 60 * DAY, o = { since: S, guardians: T0 + rnd() * (S - T0), gave: new Map([['x', new Map([['B', S - DAY]])]]) };
    const legacy = M.buildModel(mw, list, S, o).legacy;
    for (const at of [S, S + MIN, S + DAY - 1]) {
      const st = M.buildModel(mw, list, at, o);
      for (const [t, level] of legacy.levels) if (level >= mw.win) { had += 1; if (st.towers.get(t).phase !== 'won' || st.towers.get(t).level < level) lost += 1; if (st.towers.get(t).fallsAt < S + DAY) soon += 1; }
    }
  }
  truth('random learners: every tower won before is won (with its level) and none falls within the first 24 h', lost === 0 && soon === 0 && had > 150, `${had} towers`);
}

/* == 6b. Nobody loses a won tower: marks (marks.ts), another spacing, attempts ===================================================== */
{
  const RULES = M.DEFAULT_RULES, S = T0 + 100 * DAY;
  const eff = (levels = 2, rules = RULES, openAt = 1) => ({ levels, rules, openAt });
  const world = (spec, e = eff()) => hand(spec, { rules: M.rulesOf({ ...e, knownShare: 1 }), win: R.winLevelOf(e) });
  /* What the open map does (`useWorldModel.ts`): compute, store what is due. `seen`: the day of the change is long over. */
  const visit = (mw, answers, values, now, o = {}) => {
    const own = P.learnerOptions({ values, opened: S, setting: o.setting ?? eff(), ...(o.spacing === undefined ? {} : { spacing: o.spacing }) });
    const was = o.spacing === undefined ? null : M.spacingBefore(values, o.spacing);
    const held = was === null ? null : M.keptMarks(mw, answers, now, own, was);
    const st = M.buildModel(mw, answers, now, { ...own, gave: M.withMarks(own.gave, held) });
    const writes = M.towerWrites({ world: mw, state: st, values, sign: o.spacing === undefined ? null : M.spacingSign(o.spacing), held, refresh: true, part: o.part === true });
    const next = { ...values };
    for (const [k, v] of Object.entries(writes)) if (v === null) delete next[k]; else next[k] = next[k] === undefined ? v : Math.min(next[k], v);
    return { st, writes, values: next, t: (id) => st.towers.get(id) };
  };
  const base = { '~rules.measure': S - 50 * DAY };
  const t = S + HOUR, won3 = [0, 1, 2].map((i) => ans(`g/A/${i}`, t + i));
  const w4 = world([['A', [], 4]]);
  const v1 = visit(w4, won3, base, t + MIN);
  check('C a tower won anywhere gets one mark with its level; the same state asks for nothing more', [v1.t('A').phase, v1.writes, visit(w4, won3, v1.values, t + 2 * MIN).writes], ['won', { '~gave.w1.A': t + MIN }, {}]);
  const names = (list) => [['A', [], list]];
  const changed = { 'one question added (3 of 5)': names(['g/A/0', 'g/A/1', 'g/A/2', 'g/A/3', 'n1']), 'a known one suspended (2 of 3)': names(['g/A/0', 'g/A/1', 'g/A/3']), 'two moved to another tower': [['A', [], ['g/A/0', 'g/A/3']], ['B', [], ['g/A/1', 'g/A/2']]] };
  for (const [what, spec] of Object.entries(changed)) {
    const mw = world(spec), bare = M.buildModel(mw, won3, t + HOUR, { since: S - 50 * DAY }), at = visit(mw, won3, v1.values, t + HOUR), last = Math.max(...mw.towers.get('A').groups.map((g) => at.st.groups.get(g)?.held?.knownUntil ?? 0));
    check(`C ${what}: without the mark not won, with it won; it falls when the last of its present questions is forgotten`,
      [bare.towers.get('A').phase, at.t('A').phase, at.t('A').fallsAt === last, M.advance(mw, at.st, last - 1).towers.get('A').phase, M.advance(mw, at.st, last).towers.get('A').phase], ['never', 'won', true, 'won', 'fallen']);
  }
  const all = world(names(['n1', 'n2'])), swapped = visit(all, won3, v1.values, t + 400 * DAY);
  check('C all its questions replaced: won and warning, it cannot fall — until one of the new ones has been known', [swapped.t('A').phase, swapped.t('A').warns, swapped.t('A').fallsAt, swapped.writes], ['won', true, null, {}]);
  const again = visit(all, [...won3, ans('n1', t + 400 * DAY)], v1.values, t + 400 * DAY + MIN).t('A');
  check('C … then it falls like any other', [again.phase, (again.fallsAt - t - 400 * DAY) / FIRST], ['won', TO_GONE]);
  check('C all its questions gone: won', visit(world(names([])), won3, v1.values, t + DAY).t('A').phase, 'won');
  const late = [...won3, ans('g/A/0', t + 0.5, 0)];
  check('C a wrong answer of another device from before the win: still won', [M.buildModel(w4, late, t + HOUR, { since: S - 50 * DAY }).towers.get('A').phase, visit(w4, late, v1.values, t + HOUR).t('A').phase], ['never', 'won']);
  check('C stricter levels later (95 %, the last one wins): still won', visit(world(names(4), eff(1, [{ pct: 95, attempts: 'any' }], null)), won3, v1.values, t + HOUR, { setting: eff(1, [{ pct: 95, attempts: 'any' }], null) }).t('A').phase, 'won');
  const arena = { ...base, '~gave.x.A': t + 10 };
  check('C won in the arena: his mark is enough, also for a changed world', [visit(w4, won3, arena, t + MIN).writes, visit(world(changed['one question added (3 of 5)']), won3, arena, t + HOUR).t('A').phase], [{}, 'won']);
  const held1 = [...won3, ans('g/A/1', t + 20 * HOUR)], h1 = visit(w4, held1, v1.values, t + 30 * HOUR), without = world(names(['g/A/0', 'g/A/2', 'g/A/3']));
  check('C one repeated question holds it, the others sank: a new mark; when the author takes that question away, it stays won', [Object.values(h1.writes), visit(without, held1, v1.values, t + 31 * HOUR).t('A').phase, visit(without, held1, h1.values, t + 31 * HOUR).t('A').phase], [[t + 30 * HOUR, null], 'fallen', 'won']);
  /* Fallen, and won again. */
  const gone = visit(w4, won3, v1.values, t + 3 * DAY);
  check('C seen fallen: the end takes the place of the mark', [gone.t('A').phase, gone.writes], ['fallen', { '~gave.f.A': t + 3 * DAY, '~gave.w1.A': null }]);
  check('C … from then on no change of the world wins it again', [visit(w4, won3, gone.values, t + 4 * DAY).writes, visit(w4, won3, gone.values, t + 4 * DAY).t('A').phase, visit(all, won3, gone.values, t + 4 * DAY).t('A').phase], [{}, 'fallen', 'fallen']);
  const more = [...won3, ...[0, 1, 2].map((i) => ans(`g/A/${i}`, t + 5 * DAY + i))], back = visit(w4, more, gone.values, t + 5 * DAY + MIN);
  check('C … won again by answers: a new mark, the end is deleted', [back.t('A').phase, back.writes, visit(world(changed['one question added (3 of 5)']), more, back.values, t + 5 * DAY + HOUR).t('A').phase], ['won', { '~gave.w1.A': t + 5 * DAY + MIN, '~gave.f.A': null }, 'won']);
  const unseen = visit(w4, more, v1.values, t + 5 * DAY + MIN);
  check('C … fallen and won again while nobody looked: a new name, because the earliest moment of a name stays', [Object.keys(unseen.writes).length, unseen.writes['~gave.w1.A'], Object.values(unseen.writes)[0]], [2, null, t + 5 * DAY + MIN]);
  /* A part of the world (a class): it only adds. */
  check('C in a part of the world: a won tower without a mark gets one; a fallen one no end, a held one no other mark, the spacing is not stored',
    [visit(w4, won3, base, t + MIN, { part: true, spacing: K.DEFAULT_SPACING }).writes, visit(w4, won3, v1.values, t + 3 * DAY, { part: true }).writes, visit(w4, held1, v1.values, t + 30 * HOUR, { part: true }).writes], [{ '~gave.w1.A': t + MIN }, {}, {}]);
  /* The day of the change. */
  const faded = [0, 1, 2, 3].map((i) => ans(`g/A/${i}`, S - 99 * DAY + i)), fresh = [0, 1, 2, 3].map((i) => ans(`g/B/${i}`, S - HOUR + i));
  const two = world([['A', [], 4], ['B', [], 4]]), day = visit(two, [...faded, ...fresh], { '~rules.measure': S }, S + MIN);
  check('C the day of the change: only what is still known gets a mark; what has only its 24 hours falls after them', [day.t('A').phase, day.t('B').phase, day.writes, visit(two, [...faded, ...fresh], day.values, S + DAY).t('A').phase], ['won', 'won', { '~gave.w2.B': S + MIN }, 'fallen']);
  /* A device whose clock is behind, or this browser's progress taken into an account whose day came later: marks from before the day. */
  const early = { '~rules.measure': t + 2 * HOUR, '~gave.w1.A': t + MIN };
  const added = world(changed['one question added (3 of 5)']);
  check('D a mark from before the learner\'s day: read at it — won while one is known, its 24 hours or fallen when none is', [visit(added, won3, early, t + 3 * HOUR).t('A').phase, visit(added, won3, { ...early, '~rules.measure': t + 9 * DAY }, t + 9 * DAY).t('A').phase, visit(all, won3, early, t + 3 * HOUR).t('A').phase], ['won', 'fallen', 'won']);

  /* A. Another spacing. */
  const std = K.DEFAULT_SPACING, often = { first: 5 * MIN, growth: 2 }, once = { first: 365 * DAY, growth: 1000 };
  check('A the sign of a spacing: both numbers in one value, and back', [std, often, once, { first: 100 * 365 * DAY, growth: 1_000_000 }, { first: MIN, growth: 1.35 }].map((s) => { const b = M.spacingOfSign(M.spacingSign(s)); return b.first === s.first && b.growth === s.growth && Number.isSafeInteger(M.spacingSign(s)); }), [true, true, true, true, true]);
  const rep = [...[0, 1, 2, 3].map((i) => ans(`g/A/${i}`, t + i)), ans('g/A/0', t + 20 * HOUR)], n = t + 30 * HOUR;
  const s0 = visit(w4, rep, base, n, { spacing: std });
  const s1 = visit(w4, rep, s0.values, n + MIN, { spacing: std });
  check('A the first time the sign and the marks in one write, then nothing', [Object.keys(s0.writes), s1.writes], [['~spacing.used', '~gave.w2.A'], {}]);
  const bare = M.buildModel(w4, rep, n + HOUR, { since: S - 50 * DAY, spacing: often }).towers.get('A').phase;
  /* His mark from the moment of the win; one question repeated since. */
  const s1b = { ...base, '~spacing.used': M.spacingSign(std), '~gave.w2.A': t + MIN };
  const s2 = visit(w4, rep, s1b, n + HOUR, { spacing: often });
  check('A 15 → 5 minutes: without it fallen at once although one question is known; with it won with its level, for as long as that one is known', [bare, s2.t('A').phase, s2.t('A').level, s2.t('A').known, s2.t('A').fallsAt > n + 30 * DAY, Object.keys(s2.writes).length], ['fallen', 'won', 2, 1, true, 2]);
  const s3 = visit(w4, rep, s2.values, n + 2 * HOUR, { spacing: often }), s4 = visit(w4, rep, s3.values, n + 26 * HOUR, { spacing: often });
  check('A … stored once; after its day the usual mark takes its place', [s3.writes, s3.t('A').phase, Object.values(s4.writes).filter((x) => x === null).length, s4.t('A').phase, visit(w4, rep, s4.values, n + 27 * HOUR, { spacing: often }).writes], [{}, 'won', 2, 'won', {}]);
  const once1 = visit(w4, won3, { ...base, '~spacing.used': M.spacingSign(once) }, t + 90 * DAY, { spacing: std });
  check('A "once and done" → standard, nothing known any more: warns, falls after exactly 24 h', [once1.t('A').phase, once1.t('A').warns, once1.t('A').fallsAt - t - 90 * DAY, visit(w4, won3, once1.values, t + 91 * DAY, { spacing: std }).t('A').phase], ['won', true, DAY, 'fallen']);
  check('A a longer spacing takes nothing: no mark for it', Object.keys(visit(w4, rep, s1.values, n + HOUR, { spacing: { first: DAY, growth: 5 } }).writes), ['~spacing.used']);

  /* B. Up to the winning level it only counts how many are known. */
  const ten = world([['A', [], 10]], eff(2, RULES, null)), miss = [ans('g/A/0', t - 3, 0), ans('g/A/0', t - 2, 0), ...Array.from({ length: 9 }, (_, i) => ans(`g/A/${i}`, t + i))];
  const strict = eff(3, [{ pct: 75, attempts: 'any' }, { pct: 85, attempts: 'one' }, { pct: 95, attempts: 'first' }], null), twenty = [ans('g/A/0', t - 1, 0), ...Array.from({ length: 19 }, (_, i) => ans(`g/A/${i}`, t + i))];
  check('B enough known at once wins, whatever it took: 9 of 10 at the third try (75/90, no openAt), 19 of 20 (75/85/95)', [M.buildModel(ten, miss, t + MIN).towers.get('A').phase, M.buildModel(world([['A', [], 20]], strict), twenty, t + MIN).towers.get('A').phase], ['won', 'won']);
  check('B … above the winning level the attempts count as before', [M.buildModel(world([['A', [], 10]]), miss, t + MIN).towers.get('A').level, M.buildModel(world([['A', [], 10]]), miss.slice(1), t + MIN).towers.get('A').level], [1, 2]);

  /* The own path first never makes a win weaker (it does not count at all): wrong and right there, then right in the arena = right in the arena. */
  const onPath = hand([['A', [], 4]], { win: 1, pathTargets: { flow: ['A'] } });
  const holds = (list) => { const x = M.buildModel(onPath, list, t + MIN, { since: S - 50 * DAY }).towers.get('A'); return [x.phase, x.warns, (x.fallsAt - t) / FIRST]; };
  const four = (g) => [0, 1, 2, 3].flatMap((i) => g(`g/A/${i}`));
  check('the own path before the arena takes nothing from the win; a wrong answer in the arena itself does (right again within 5 minutes: a 5-minute step)',
    [holds(four((g) => [ans(g, t - 16000, 0, 'flow'), ans(g, t - 8000, 1, 'flow'), ans(g, t, 1, 'challenge:r')])), holds(four((g) => [ans(g, t, 1, 'challenge:r')])), holds(four((g) => [ans(g, t - 8000, 0, 'challenge:r'), ans(g, t, 1, 'challenge:r')]))],
    [['won', false, TO_GONE], ['won', false, TO_GONE], ['won', true, TO_GONE / 3]]);

  /* Random learners and worlds. In the same world the marks change nothing, ever; in a changed one nothing that was won and marked is lost,
     and what falls later has no known question left. */
  let same = 0, differs = 0, kept = 0, lost = 0, wrongFall = 0, max = 0;
  for (let round = 0; round < 120; round += 1) {
    const rnd = rndOf(7000 + round), spec = Array.from({ length: 3 }, (_, i) => [`T${i}`, [], Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_v, j) => `T${i}q${j}`)]);
    const pool = spec.flatMap((s) => s[2]), mw = world(spec);
    const list = []; let at = t, values = { ...base };
    for (let i = 0; i < 24; i += 1) {
      at += Math.floor(rnd() ** 3 * 12 * DAY) + 1000;
      if (rnd() < 0.8) for (const g of pool) if (rnd() < 0.35) list.push(ans(g, at - Math.floor(rnd() * 900), rnd() < 0.85 ? 1 : 0));
      const v = visit(mw, list, values, at); values = v.values;
      const plain = M.buildModel(mw, list, at, { since: base['~rules.measure'] });
      for (const id of mw.order) { const a = v.t(id), b = plain.towers.get(id); same += 1; if (a.phase !== b.phase || a.level !== b.level || a.fallsAt !== b.fallsAt) differs += 1; }
      max = Math.max(max, Object.keys(values).filter((k) => k.startsWith('~gave.')).length);
      /* The author changes the world now, another device sends late wrong answers from before the marks. */
      const first = Math.min(at, ...Object.entries(values).filter(([k]) => k.startsWith('~gave.')).map((x) => x[1]));
      const spec2 = spec.map(([id, needs, gs]) => [id, needs, gs.filter(() => rnd() > 0.3).concat(rnd() < 0.5 ? [`new${round}${id}`, `new2${round}${id}`] : [])]);
      const lateWrong = pool.filter(() => rnd() < 0.2).map((g) => ans(g, first - 1 - Math.floor(rnd() * DAY), 0));
      const mw2 = world(spec2);
      for (const later of [at, at + 1, at + Math.floor(rnd() * 200 * DAY)]) {
        const x = visit(mw2, [...list, ...lateWrong], values, later);
        for (const id of mw.order) {
          if (v.t(id).phase !== 'won' || v.t(id).known === 0) continue;
          kept += 1;
          if (x.t(id).phase !== 'won' && later <= at + 1) lost += 1;
          if (x.t(id).phase !== 'won' && x.t(id).known > 0) wrongFall += 1;
        }
      }
    }
  }
  check('random: in an unchanged world the marks change nothing; in a changed one no marked tower is lost', [differs, lost, wrongFall], [0, 0, 0]);
  truth('random: … and there is never more than one mark of the host per tower', same > 5000 && kept > 3000 && max === 3, `${same} readings, ${kept} of changed worlds, at most ${max} marks for 3 towers`);
}

/* == 7. Without the map the same towers ========================================================================================== */
{
  const input = F.generatedWorld({ places: 40, stories: 6, seed: 11 });
  const world = G.readWorld(input), lines = L.linesOf(world, input.flows);
  const cards = input.cards.map((c) => ({ ...c }));
  const rnd = rndOf(9);
  const answers = new Map();
  let n = 0;
  for (const c of cards) if (rnd() < 0.7) answers.set(`a${n += 1}`, { key: c.key, at: T0 + n * 5000, correctness: rnd() < 0.85 ? 1 : 0, via: 'rev' });
  const values = { '~rules.measure': T0 - DAY, '~rules.since': T0 - 2 * DAY };
  const learner = { progress: { answers, values, suspended: new Set(), runs: new Map() }, spacing: K.DEFAULT_SPACING };
  const eff = { levels: 2, rules: R.RECOMMENDED_LEVELS.rules, knownShare: 1, openAt: 1 };
  const now = T0 + n * 5000 + HOUR;
  const mw = M.buildModelWorld(M.modelInputOf({ world, lines, cards, map: null, rules: M.rulesOf(eff), win: R.winLevelOf(eff) }));
  const map = new P.ModelKeeper(mw, P.learnerOptions({ values, setting: eff, opened: now, spacing: learner.spacing, runs: [] })).sync(answers, now);
  const lib = { docs: () => [] };
  const list = (s) => [...s.towers.values()].map((t) => [t.id, t.phase, t.level, t.fallsAt]);
  const without = LT.learnerTowers(lib, { world, lines }, cards, learner, eff, now);
  check('learnerTowers: the towers of the map, without the map', list(without), list(map));
  truth('… some won, some not', [...without.towers.values()].some((t) => t.conquered) && [...without.towers.values()].some((t) => !t.conquered), `${[...without.towers.values()].filter((t) => t.conquered).length} of ${without.towers.size}`);
  check('… kept for the same learner, moved on by time', [LT.learnerTowers(lib, { world, lines }, cards, learner, eff, now) === without, LT.learnerTowers(lib, { world, lines }, cards, learner, eff, now + 90 * DAY).regions.get(M.ROOT).conqueredTowers], [true, [...world.places.values()].filter((p) => p.cards.length === 0).length]);
  check('… nobody (a person who begins)', LT.learnerTowers(lib, { world, lines }, cards, null, eff, now).regions.get(M.ROOT).conqueredTowers, [...world.places.values()].filter((p) => p.cards.length === 0).length);
}

/* == 8. The time it takes ========================================================================================================= */
{
  const spec = Array.from({ length: 600 }, (_, i) => [`t${i}`, i === 0 ? [] : [`t${Math.floor(i / 3)}`], 8]);
  const mw = hand(spec, { regions: Array.from({ length: 20 }, (_, r) => ({ key: `r${r}`, parent: null, towers: spec.slice(r * 30, r * 30 + 30).map((s) => s[0]) })) });
  const rnd = rndOf(3), list = [];
  let at = T0;
  for (let i = 0; i < 24_000; i += 1) { at += rnd() * 5 * MIN; list.push(ans(`g/t${Math.floor(rnd() * 600)}/${Math.floor(rnd() * 8)}`, at, rnd() < 0.85 ? 1 : 0)); }
  const time = (f) => { const t = performance.now(); f(); return performance.now() - t; };
  const o = { since: T0 + 20 * DAY, guardians: T0 + 10 * DAY };
  let st = M.buildModel(mw, list, at, o);
  const full = Math.min(...[0, 1, 2].map(() => time(() => { st = M.buildModel(mw, list, at, o); })));
  const one = []; for (let i = 0; i < 200; i += 1) { at += 5000; one.push(time(() => { st = M.applyAnswers(mw, st, [ans(`g/t${Math.floor(rnd() * 600)}/${Math.floor(rnd() * 8)}`, at)]); })); }
  const tick = []; for (let i = 0; i < 200; i += 1) { at += MIN; tick.push(time(() => { st = M.advance(mw, st, at); })); }
  const mid = (l) => l.slice().sort((a, b) => a - b)[Math.floor(l.length / 2)];
  /* Generous limits (a machine shared with others): they only catch a step of another order. */
  truth('600 towers, 4 800 questions, 24 000 answers: built in under 1.5 s, one answer under 10 ms, a minute under 10 ms', full < 1500 && mid(one) < 10 && mid(tick) < 10, `${full.toFixed(0)} ms, ${mid(one).toFixed(2)} ms, ${mid(tick).toFixed(2)} ms`);
}

console.log(`\napp-wm-measure-check: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
