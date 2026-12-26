/**
 * 2026-12-18 — THE WORLD MODEL (`src/app/cogita/worldmap/model/`, spec Part B and the Part D rows for the engine), on synthetic
 * worlds only (hand-made towers, `wmFixtures.ts` generatedWorld with the regions view's nested regions):
 *   1. evidence: sources from `via`; own path does not count (but starts the clock); other towers' paths count; class votes and
 *      class-only questions never count; an arena answer always counts; tries; a wrong answer is 0 (2026-12-26: knowness is the one
 *      measure, `evidence.ts`; the state machine itself is checked in scripts/app-wm-measure-check.mjs). Samples and derived towers only
 *      in what the old rules had won before the learner's day of the change (`legacy.ts`), never from new answers (checked both ways)
 *   2. towers: level from the groups known at once (75 % / 90 %), won, warnsAt, fallsAt, warns → fallen; the circle; the tone
 *   3. incremental recompute: one answer touches only its tower and the regions above (counted); the incremental state equals a full
 *      rebuild; `advance` touches only the towers whose `nextAt` has passed
 *   4. ranks at 24 / 25 / 59 / 60 / 89 / 90 %, with and without a laboratory; core towers; grace period of a wobbling rank
 *   5./6. (the attack and the battle, `attack.ts`) — removed 2026-12-24: the challenge of the guardians replaces them
 *      (`challenge.ts`, checked in scripts/app-wm-challenge-check.mjs). Here only how it meets the model: every region at every
 *      level can be challenged (§9), and a tower won by a challenge warns and falls like any other (§9b)
 *   7. situations ≤ 3, one per kind, consistent with the region state, deterministic; training ordered foundation first
 *   8. settings reader (defaults, problems, refs); a laboratory's needed towers and question groups (`fortressOf`: the code
 *      keeps its old name, WB-RUIN-2); traps; friendly streak; the adapter from the world
 *
 *   node scripts/app-world-model-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-world-model-'));
const W = 'src/app/cogita/worldmap/';
const entries = {
  m: `${W}model/index.ts`, fx: `${W}wmFixtures.ts`, graph: `${W}wmGraph.ts`, lines: `${W}wmLines.ts`, rg: `${W}regions/rgBuild.ts`, hints: `${W}regions/rgHints.ts`
};
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [M, F, G, L, RG, H] = await Promise.all(Object.keys(entries).map(load));
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const truth = (name, cond, info = '') => check(info === '' ? name : `${name} (${info})`, cond, true);

const DAY = 86_400_000;
const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 1, 10);

/* -- Hand-made worlds ------------------------------------------------------------------------------------------------------- */
/** spec: [[id, needs, groups (count or list)]], regions: [{key, parent, towers}] */
function hand(spec, { regions, pathTargets, rules, groupTime } = {}) {
  const towers = [];
  const cardGroup = new Map();
  for (const [id, needs, gs] of spec) {
    const groups = Array.isArray(gs) ? gs : Array.from({ length: gs ?? 4 }, (_, i) => `g/${id}/${i}`);
    for (const g of groups) cardGroup.set(`c/${g}`, g);
    towers.push({ id, needs, groups });
  }
  return M.buildModelWorld({ towers, cardGroup, ...(regions ? { regions } : {}), ...(pathTargets ? { pathTargets: new Map(Object.entries(pathTargets)) } : {}), ...(rules ? { rules } : {}), ...(groupTime ? { groupTime: new Map(Object.entries(groupTime)) } : {}) });
}
/* The key of a hand-made card; `group` names the group directly (generated worlds: a card per group). */
const ans = (g, at, correctness = 1, via) => ({ key: `c/${g}`, group: g, at, correctness, ...(via === undefined ? {} : { via }) });
const allRight = (mw, tower, at, via = 'rev') => mw.towers.get(tower).groups.map((g, i) => ans(g, at + i * 1000, 1, via));

/* == 1. Evidence ============================================================================================================== */
{
  const ctx = { pathTargets: new Map([['f/a', new Set(['A'])], ['f/b', new Set(['B'])]]), isVote: (v) => v === 'lesson-1', isTask: (v) => v === 'task-1', classOnly: (k) => k === 'c/vote' };
  const src = (via, key = 'c/g/A/0') => M.sourceOf({ key, via }, ['A'], ctx);
  check('source: via → source', [undefined, '', 'rev-uuid', 'placement', 'attack:r:1', 'battle:t:1', 'run:x', 'fortress:l:1', 'episode:e', 'worksheet:w', 'class:c', 'podglad', 'f/a', 'f/b', 'lesson-1', 'task-1', M.VIA.challenge('run 1'), M.VIA.talk('story', 'talk-1')].map((v) => src(v)),
    ['review', 'review', 'review', 'placement', 'attack', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'ignore', 'own', 'path', 'vote', 'task', 'challenge', 'helper']);
  check('source: which of them count for the towers (all but own path, votes, the preview)', ['review', 'attack', 'placement', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'task', 'path', 'challenge', 'own', 'vote', 'ignore'].filter((x) => !M.COUNTING.has(x)), ['own', 'vote', 'ignore']);
  check('source: a class-only question is a vote, whatever its via', src('rev', 'c/vote'), 'vote');
}
{
  /* Own path: does not count, starts the clock. */
  const mw = hand([['A', [], 1], ['B', ['A'], 1]], { pathTargets: { 'f/a': ['A'], 'f/b': ['B'] } });
  const own = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/a')], T0 + MIN);
  const gA = own.groups.get('g/A/0');
  check('own path: answered (met), clock started, nothing known, tower not levelled', [gA.answered, gA.due !== null, gA.held, gA.counted, own.towers.get('A').level, own.towers.get('A').met], [true, true, null, 0, 0, true]);
  const later = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/a'), ans('g/A/0', T0 + DAY, 1, 'rev')], T0 + DAY + MIN);
  const only = M.buildModel(mw, [ans('g/A/0', T0 + DAY, 1, 'rev')], T0 + DAY + MIN);
  check('own path: the next answer elsewhere counts; the own-path answer had started the clock (due in 3 days instead of 15 min)',
    [later.groups.get('g/A/0').counted, later.groups.get('g/A/0').due - (T0 + DAY), only.groups.get('g/A/0').due - (T0 + DAY)], [1, 3 * DAY, 15 * MIN]);
  check('own path: … but not for the tower: its knowness is that of the one answer elsewhere', [later.towers.get('A').conquered, later.towers.get('A').fallsAt], [true, only.towers.get('A').fallsAt]);
  const other = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/b')], T0 + MIN);
  check('another tower\'s path counts (source path)', [other.answers.get('g/A/0')[0].source, other.groups.get('g/A/0').counted, other.towers.get('A').conquered], ['path', 1, true]);
  const votes = M.buildModel(mw, [ans('g/A/0', T0, 1, 'lesson-1')], T0 + MIN, { isVote: (v) => v === 'lesson-1' });
  check('class votes never count (not known, no clock, not even met)', [votes.groups.get('g/A/0')?.answered ?? false, votes.towers.get('A').level], [false, 0]);
  const classOnly = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev')], T0 + MIN, { classOnly: (k) => k === 'c/g/A/0' });
  check('class-only questions never count', classOnly.towers.get('A').level, 0);
  const preview = M.buildModel(mw, [ans('g/A/0', T0, 1, 'podglad')], T0 + MIN);
  check('the preview never counts', preview.towers.get('A').met, false);
}
{
  /* Tries; a wrong answer. */
  const mw = hand([['A', [], 4]]);
  const s = M.buildModel(mw, [ans('g/A/0', T0, 0, 'run:1'), ans('g/A/0', T0 + MIN, 1, 'run:1'), ans('g/A/1', T0, 0, 'rev'), ans('g/A/1', T0 + MIN, 1, 'run:1'), ans('g/A/2', T0, 1, 'rev')], T0 + 2 * MIN);
  check('tries: wrong then right under the same via → 2 (one correction); another via → first try', ['g/A/0', 'g/A/1', 'g/A/2'].map((g) => s.groups.get(g).held.tries), [2, 1, 1]);
  check('what a group holds after each counting answer (a wrong one: 0, a right one: 100 %)', s.groups.get('g/A/0').trail.map((h) => [h.at - T0, M.knownessIn(h, h.at) >= 1, h.knownUntil > h.at]), [[0, false, false], [MIN, true, true]]);
  const v = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/0', T0 + MIN, 0, 'rev')], T0 + 2 * MIN);
  check('a later wrong answer: the question is unknown (0)', [M.knownessIn(v.groups.get('g/A/0').held, T0 + 2 * MIN), M.knownAt(v.groups.get('g/A/0'), T0 + 2 * MIN), v.towers.get('A').known], [0, false, 0]);
  /* What the old rules had won: read once more for the answers before the learner's day (`legacyOf`), never for new ones. */
  const sampled = [ans('g/A/0', T0, 1, 'attack:r:1'), ans('g/A/1', T0 + 1000, 1, 'attack:r:1'), ans('g/A/2', T0 + 2000, 0, 'attack:r:1')];
  const S = T0 + MIN;
  const levelOf = (answers, o) => M.buildModel(mw, answers, S, { since: S, ...o }).legacy?.levels.get('A') ?? 0;
  check('BEFORE THE DAY attack samples: two right = 0,9 for the other groups; the wrong group counts 0 → (1+1+0+0,9)/4 = 72,5 %, level 0', levelOf(sampled), 0);
  check('BEFORE THE DAY … without the wrong one (1+1+0,9+0,9)/4 = 95 %: level 2; the two never asked are seeded', [levelOf(sampled.slice(0, 2)), M.buildModel(mw, sampled.slice(0, 2), S, { since: S }).towers.get('A').known], [2, 4]);
  check('BEFORE THE DAY … one sample alone (1+0,45·3)/4 = 58,75 %: level 0; answered under the guardians\' rules: no sample, 50 %, level 0', [levelOf(sampled.slice(0, 1)), levelOf(sampled.slice(0, 2), { guardians: T0 - DAY })], [0, 0]);
  const unsampled = M.buildModel(mw, sampled.slice(0, 2), S).towers.get('A');
  check('new answers never sample — only the answered questions are known (2 of 4)', [unsampled.known, unsampled.share, unsampled.level], [2, 0.5, 0]);
}
{
  /* Levels 75 / 90, what is known, warnsAt, fallsAt, warns → fallen. */
  const mw = hand([['A', [], 20]]);
  const answers = (k, at) => mw.towers.get('A').groups.slice(0, k).map((g, i) => ans(g, at + i, 1, 'rev'));
  const lv = (k) => M.buildModel(mw, answers(k, T0), T0 + MIN).towers.get('A').level;
  check('levels: 14/20 = 70 % → 0; 15/20 = 75 % → 1; 17/20 → 1; 18/20 = 90 % → 2', [lv(14), lv(15), lv(17), lv(18)], [0, 1, 1, 2]);
  const lit = M.buildModel(mw, answers(20, T0), T0 + MIN);
  const g0 = lit.groups.get('g/A/0'), GONE = 111 * 15 * MIN;
  check('firm (100 %) until the review is due, 15 min after a first right answer; known (10 %) for 111 times as long', [g0.held.firmUntil === g0.due, g0.due - T0, g0.held.knownUntil - T0], [true, 15 * MIN, GONE]);
  const tA = lit.towers.get('A');
  /* 20 answers at T0..T0+19 ms: the tower falls with the last of them. */
  check('fallsAt: the last question sinks below 10 % (27 h 45 min after the last answer); warnsAt: when all are below 30 %, at the latest a day before', [tA.fallsAt - T0, tA.warnsAt - T0 < 4 * 60 * MIN, tA.fallsAt - tA.warnsAt >= DAY], [GONE + 19, true, true]);
  const at = (t) => { const st = M.advance(mw, lit, t); const x = st.towers.get('A'); return { st, x }; };
  check('warns: not right after winning, not after an hour, but after four; still won', [tA.warns, at(T0 + 60 * MIN).x.warns, at(T0 + 4 * 60 * MIN).x.warns, at(T0 + 4 * 60 * MIN).x.conquered, tA.wonAt - T0], [false, false, true, true, 14]);
  const half = at(T0 + GONE + 10).x;
  check('half of it forgotten: the tower holds (one known question is enough), with its level', [half.known, half.circle, half.conquered, half.level], [9, { firm: 0, due: 9, unknown: 11 }, true, 2]);
  const adv = at(tA.fallsAt).st;
  check('advance past fallsAt: level 0, fallen, region opanowane → odkryte', [adv.towers.get('A').level, adv.towers.get('A').phase, adv.towers.get('A').faded, adv.towers.get('A').met, adv.regions.get(M.ROOT).conquered, adv.regions.get(M.ROOT).met, adv.regions.get(M.ROOT).fadedTowers], [0, 'fallen', true, true, 0, 20, 1]);
  check('advance touches only the towers whose nextAt has passed', adv.touched.towers, ['A']);
  check('advance before nextAt touches nothing', M.advance(mw, lit, T0 + 10 * MIN).touched.towers, []);
  const tones = [0, 1, 4, 12, 24, 27].map((h) => M.toneOf(tA, tA.wonAt + h * 60 * MIN));
  truth('the colour of his guardian: green (1) when just won, sinking without steps, near 0 before the fall; fallen 0', tones[0] === 1 && tones.every((x, i) => i === 0 || (x < tones[i - 1] && x >= 0)) && tones[5] < 0.02 && M.toneOf(adv.towers.get('A'), adv.now) === 0, tones.map((x) => x.toFixed(3)).join(' '));
  const empty = hand([['E', [], 0]]);
  check('a tower without groups counts as conquered (nothing to conquer)', M.buildModel(empty, [], T0).towers.get('E').conquered, true);
}
{
  /* Derived towers: only what the old rules had won. */
  const mw = hand([['P', [], 10], ['T', ['P'], 10]]);
  const S = T0 + MIN, before = { since: S };
  const levels = (list) => { const l = M.buildModel(mw, list, S, before).legacy.levels; return [l.get('P') ?? 0, l.get('T') ?? 0]; };
  check('BEFORE THE DAY derived: a fully known dependant gave its prerequisite 0,9 → level 2 of 2', levels(allRight(mw, 'T', T0)), [2, 2]);
  check('BEFORE THE DAY derived: 9/10 known above → 0,81 below: level 1', levels(allRight(mw, 'T', T0).slice(0, 9)), [1, 2]);
  check('BEFORE THE DAY derived: 8/10 above → 0,72 below: nothing (weight lower than an own answer)', levels(allRight(mw, 'T', T0).slice(0, 8)), [0, 1]);
  check('BEFORE THE DAY derived never flowed upwards (P known → T untouched)', levels(allRight(mw, 'P', T0)), [2, 0]);
  const p = M.buildModel(mw, allRight(mw, 'T', T0), S, before).towers.get('P');
  check('… such a tower stays won: as many questions seeded as the old share (90 % of 10)', [p.conquered, p.level, p.known, p.circle.unknown], [true, 2, 9, 1]);
  const now = M.buildModel(mw, allRight(mw, 'T', T0), T0 + MIN).towers.get('P');
  check('new answers above never derive — P stays at 0 (it is won in the normal way, when nothing is missing)', [now.known, now.share, now.conquered, now.met], [0, 0, false, false]);
}

/* == 2./3. Generated worlds with nested regions; incremental recompute ======================================================= */
function generated(places, seed = 7) {
  const input = F.generatedWorld({ places, stories: Math.max(4, Math.round(places / 25)), seed });
  const world = G.readWorld(input);
  const lines = L.linesOf(world, input.flows);
  const map = RG.regionMapOf(RG.rgInputOf(world, () => undefined, H.NO_HINTS));
  const cards = input.cards.map((c) => ({ key: c.key }));
  const mi = M.modelInputOf({ world, lines, cards, map });
  return { world, lines, map, mw: M.buildModelWorld(mi), mi };
}
const g10 = generated(10, 3), g600 = generated(600, 7);
{
  const { mw, map, world } = g600;
  check('adapter: every tower, every region of the regions view under ROOT', [mw.towers.size, mw.regions.size, mw.regions.get(M.ROOT).towers.length], [600, map.nodes.size + 1, 600]);
  check('adapter: nesting below ROOT (600 towers: 2+ levels)', mw.regions.get(M.ROOT).below >= 2, true);
  truth('adapter: tower paths go ROOT → its deepest region', [...mw.towers.values()].every((t) => t.path[0] === M.ROOT && t.path[t.path.length - 1] === (map.leafOf.get(t.id) ?? M.ROOT)));
  truth('adapter: groups = the cards of a place (no "group" → one per card)', [...mw.towers.values()].every((t) => t.groups.length === world.places.get(t.id).cards.length));
  const pt = M.pathTargetsOf(g600.lines);
  truth('adapter: path targets are towers', [...pt.values()].every((ts) => ts.every((x) => world.places.has(x))), String(pt.size));
  check('adapter: rulesOf — 0 levels → one rule at knownShare; 2 levels → their rules', [M.rulesOf({ levels: 0, rules: [], knownShare: 0.8 }), M.rulesOf({ levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }, { pct: 95, attempts: 'first' }], knownShare: 1 })],
    [[{ pct: 80, attempts: 'any' }], [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }]]);
  const coreRoot = mw.regions.get(M.ROOT).core;
  truth('core towers: computed per region (1–8), each with dependants in the region', coreRoot.length >= 1 && coreRoot.length <= 8, coreRoot.join(','));
}
{
  const { mw } = g600;
  const ids = mw.order;
  const rnd = (() => { let a = 42; return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; })();
  const pre = [];
  for (let i = 0; i < 400; i += 1) { const t = ids[Math.floor(rnd() * ids.length)]; const gs = mw.towers.get(t).groups; pre.push(ans(gs[Math.floor(rnd() * gs.length)], T0 + i * MIN, rnd() < 0.8 ? 1 : 0, rnd() < 0.5 ? 'rev' : 'attack:x:1')); }
  /* The learner's day of the change in the middle of the answers: the first 200 are read by the old rules, too. */
  const opts = { since: T0 + 200 * MIN };
  let st = M.buildModel(mw, pre, T0 + 400 * MIN, opts);
  /* A wrong answer on an untouched tower: exactly its tower and the regions above. */
  const fresh = ids.find((id) => mw.towers.get(id).needs.length > 0 && mw.towers.get(id).groups.every((g) => !st.groups.has(g)));
  const s1 = M.applyAnswers(mw, st, [ans(mw.towers.get(fresh).groups[0], T0 + 401 * MIN, 0, 'rev')]);
  check('incremental: one wrong answer touches its group, its tower and the regions above it — counted', [s1.touched.groups.length, s1.touched.towers, [...s1.touched.regions].sort()], [1, [fresh], [...mw.towers.get(fresh).path].sort()]);
  const s2 = M.applyAnswers(mw, s1, [ans(mw.towers.get(fresh).groups[1], T0 + 402 * MIN, 1, 'rev')]);
  check('incremental: a right answer the same — its tower and its regions only (no prerequisite any more)', [s2.touched.groups.length, s2.touched.towers, [...s2.touched.regions].sort()], [1, [fresh], [...mw.towers.get(fresh).path].sort()]);
  /* Many answers one by one = one full rebuild. */
  st = s2;
  const more = [];
  for (let i = 0; i < 60; i += 1) { const t = ids[Math.floor(rnd() * ids.length)]; const gs = mw.towers.get(t).groups; more.push(ans(gs[Math.floor(rnd() * gs.length)], T0 + (410 + i) * MIN, rnd() < 0.7 ? 1 : 0, 'rev')); }
  let maxTouched = 0;
  for (const a of more) { st = M.applyAnswers(mw, st, [a]); maxTouched = Math.max(maxTouched, st.touched.towers.length); }
  const all = [...pre, ans(mw.towers.get(fresh).groups[0], T0 + 401 * MIN, 0, 'rev'), ans(mw.towers.get(fresh).groups[1], T0 + 402 * MIN, 1, 'rev'), ...more];
  const full = M.buildModel(mw, all, st.now, opts);
  const pack = (s) => JSON.stringify([[...s.towers.values()].map((t) => [t.id, t.phase, t.level, t.conquered, t.warns, t.warnsAt, t.fallsAt, t.nextAt, t.circle, t.met]), [...s.regions.values()].map((r) => [r.key, r.never, r.met, r.conquered, r.conqueredTowers, r.fadedTowers])]);
  check('incremental: 60 answers one by one = one full rebuild (towers and regions)', pack(st) === pack(full), true);
  const shared = Math.max(...[...mw.groups.values()].map((g) => g.towers.length));
  truth('incremental: no answer touched more than the towers of its question', maxTouched <= shared, `${maxTouched} ≤ ${shared}`);
  const later = M.advance(mw, st, st.now + 3 * DAY);
  check('advance: recomputed exactly the towers whose nextAt passed', [...later.touched.towers].sort(), [...st.towers.values()].filter((t) => t.nextAt <= st.now + 3 * DAY).map((t) => t.id).sort());
  check('advance: … and that is one full rebuild at that moment', pack(later) === pack(M.buildModel(mw, all, later.now, opts)), true);
}

/* == 4. Ranks =================================================================================================================== */
{
  const spec = Array.from({ length: 100 }, (_, i) => [`t${i}`, [], 1]);
  const flat = hand(spec, { regions: [{ key: 'R', parent: null, towers: spec.map((s) => s[0]) }] });
  check('ranks: a flat region has no computed core', flat.regions.get('R').core, []);
  const rankAt = (k, fortress) => {
    const st = M.buildModel(flat, spec.slice(0, k).map(([id]) => ans(`g/${id}/0`, T0, 1, 'rev')), T0 + MIN);
    return M.readRank(flat, st, 'R', M.DEFAULT_MODEL_SETTINGS.ranks, fortress).rank;
  };
  check('ranks: 24 / 25 / 59 / 60 / 89 / 90 % without a laboratory → 1 2 2 3 3 4', [24, 25, 59, 60, 89, 90].map((k) => rankAt(k, 'none')), [1, 2, 2, 3, 3, 4]);
  check('ranks: with a laboratory — 90 % and open → 3; solved → 4; 89 % solved → 3', [rankAt(90, 'open'), rankAt(90, 'solved'), rankAt(89, 'solved')], [3, 4, 3]);
  /* Effort: a tower with two groups weighs double. */
  const heavy = hand([['big', [], 2], ['s1', [], 1], ['s2', [], 1]], { regions: [{ key: 'R', parent: null, towers: ['big', 's1', 's2'] }] });
  const hs = M.buildModel(heavy, [ans('g/big/0', T0, 1, 'rev'), ans('g/big/1', T0, 1, 'rev')], T0 + MIN);
  check('ranks: share by effort (the big tower = 50 %)', hs.regions.get('R').share, 0.5);
  /* Core: a root most others build on. */
  const chainSpec = [['C', [], 1], ...Array.from({ length: 9 }, (_, i) => [`d${i}`, ['C'], 1]), ...Array.from({ length: 5 }, (_, i) => [`e${i}`, [], 1])];
  const core = hand(chainSpec, { regions: [{ key: 'R', parent: null, towers: chainSpec.map((s) => s[0]) }] });
  check('core: the tower 9 of 15 others build on', core.regions.get('R').core, ['C']);
  const noCore = M.buildModel(core, ['e0', 'e1', 'e2', 'e3'].map((id) => ans(`g/${id}/0`, T0, 1, 'rev')), T0 + MIN);
  const rd = M.readRank(core, noCore, 'R', M.DEFAULT_MODEL_SETTINGS.ranks);
  check('core: 27 % but the core tower not started → rank 1, the next rank needs it started', [Math.round(rd.share * 100), rd.rank, rd.next.coreToStart], [27, 1, ['C']]);
  const started = M.buildModel(core, [ans('g/C/0', T0, 0, 'rev'), ...['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'e0', 'e1', 'e2', 'e3'].map((id) => ans(`g/${id}/0`, T0, 1, 'rev'))], T0 + MIN);
  const rs = M.readRank(core, started, 'R', M.DEFAULT_MODEL_SETTINGS.ranks);
  check('core: started (met, answered wrong) → rank 2 even at 67 %; rank 3 needs it conquered', [Math.round(rs.share * 100), rs.rank, rs.next.coreToConquer], [67, 2, ['C']]);
  const marked = M.buildModelWorld({ towers: spec.slice(0, 10).map(([id]) => ({ id, needs: [], groups: [`g/${id}/0`] })), cardGroup: new Map(), core: ['t3'], regions: [{ key: 'R', parent: null, towers: spec.slice(0, 10).map((s) => s[0]) }] });
  check('core: the author may mark a tower (settings.ranks.core)', marked.regions.get('R').core, ['t3']);
  const custom = M.readModelSettings({ ranks: { thresholds: [10, 50, 80] } }).value.ranks;
  const st50 = M.buildModel(flat, spec.slice(0, 50).map(([id]) => ans(`g/${id}/0`, T0, 1, 'rev')), T0 + MIN);
  check('ranks: own thresholds [10, 50, 80] → 50 % is rank 3', M.readRank(flat, st50, 'R', custom).rank, 3);
  /* Every level: the ROOT has a rank too. */
  check('ranks exist on every level (ROOT of a region tree)', M.readRank(flat, st50, M.ROOT, M.DEFAULT_MODEL_SETTINGS.ranks).rank, 2);

  /* Grace period. */
  const R = 'R';
  const t0 = T0;
  let stored = { held: null, since: 0 };
  const apply = (v) => { if (v.write !== null) stored = M.readStoredRank({ ...(stored.held === null ? {} : { [M.rankKey(R)]: stored.held }), [M.rankSinceKey(R)]: stored.since, ...v.write }, R); return v; };
  const a = apply(M.rankStep(R, 3, stored, t0, 7));
  check('wobble: first sight of rank 3 stores it', [a.rank, a.write], [3, { [M.rankKey(R)]: 3 }]);
  const b = apply(M.rankStep(R, 2, stored, t0 + DAY, 7));
  check('wobble: computed 2 → shown 3, wobbling, stores since, drops in 7 days', [b.rank, b.wobbling, b.write, b.dropsAt - (t0 + DAY)], [3, true, { [M.rankSinceKey(R)]: t0 + DAY }, 7 * DAY]);
  const c = apply(M.rankStep(R, 2, stored, t0 + 7 * DAY, 7));
  check('wobble: 6 days later → still 3, nothing written', [c.rank, c.wobbling, c.write], [3, true, null]);
  const d = apply(M.rankStep(R, 2, stored, t0 + 8 * DAY, 7));
  check('wobble: left alone a week → drops to 2', [d.rank, d.wobbling, d.write], [2, false, { [M.rankKey(R)]: 2, [M.rankSinceKey(R)]: 0 }]);
  stored = { held: 3, since: t0 };
  const e = apply(M.rankStep(R, 3, stored, t0 + 2 * DAY, 7));
  check('wobble: defended in time → back to 3, since cleared', [e.rank, e.wobbling, e.write], [3, false, { [M.rankSinceKey(R)]: 0 }]);
  check('wobble: graceDays 0 → drops at once', M.rankStep(R, 1, { held: 3, since: 0 }, t0, 0).rank, 1);
  check('rank names: world override per language, else the default key', [M.rankName({ pl: ['Rekrut', 'Łącznik', 'Żołnierz', 'Dowódca'] }, 4, 'pl'), M.rankName({ pl: ['a', 'b', 'c', 'd'] }, 1, 'de'), M.rankName({ '*': ['a', 'b', 'c', 'd'] }, 2, 'de'), M.rankNameKey(3)], ['Dowódca', null, 'b', 'cogitaWorldRanks.r3']);
}

/* == 5./6. A challenge run (the attack and the battle are gone; scripts/app-wm-challenge-check.mjs checks the machine) ===== */
/**
 * One run as the screen plays it: nextAsk → the answer recorded with the run's via → answerChallenge → the marks kept
 * (gaveWayWrites). `knows(tower)` → right. Returns the recorded answers, the kept values and the model after a reload.
 */
function challengeRun(mw, target, knows, id, at = T0) {
  const cw = M.challengeWorldOf(mw);
  const answers = [], values = {};
  let now = at;
  let cs = M.startChallenge(cw, M.buildModel(mw, [], at), target, at, id);
  for (let guard = 0; guard < 500 && !cs.done; guard += 1) {
    const q = M.nextAsk(cw, cs);
    if (q === null) break;
    now += 4000;
    const right = knows(q.tower);
    answers.push(ans(q.group, now, right ? 1 : 0, M.VIA.challenge(id)));
    const r = M.answerChallenge(cw, cs, q, right, 4000, now);
    if (r.effect.gaveWay.length > 0) Object.assign(values, M.gaveWayWrites(r.state, r.effect.gaveWay, now));
    cs = r.state;
  }
  return { cs, answers, values, now, model: M.buildModel(mw, answers, now, { gave: M.gaveOf(values) }) };
}

/* == 7. Situations and training ================================================================================================= */
{
  const { mw } = g600;
  const kids = mw.regions.get(M.ROOT).children;
  const k0 = mw.regions.get(kids[0]);
  /* In region 0 two towers fallen (answered once, 30 days ago) and four that warn (once, ten hours ago); in region 1 four just won. */
  const fallen = k0.towers.slice(0, 2), warn = k0.towers.slice(2, 6);
  const old = [...fallen.flatMap((t) => allRight(mw, t, T0 - 30 * DAY)), ...warn.flatMap((t) => allRight(mw, t, T0 - 10 * 60 * MIN))];
  const recent = mw.regions.get(kids[1]).towers.slice(0, 4).flatMap((t) => allRight(mw, t, T0 - MIN));
  const st = M.buildModel(mw, [...old, ...recent], T0);
  const rankView = (k) => (k === kids[2] ? M.rankStep(k, 1, { held: 2, since: T0 - DAY }, T0, 7) : null);
  const stories = [{ story: 'ep-locked', needs: [mw.regions.get(kids[2]).towers.at(-1)] }, { story: 'ep-open', part: 'seg2', needs: [] }];
  const sit = M.situationsOf({ world: mw, state: st, at: null, now: T0, rank: rankView, stories });
  check('situations: at most three, one per kind, ordered wobble · defence · ready (story cut at three)', sit.map((s) => s.kind), ['wobble', 'defence', 'ready']);
  const def = sit.find((s) => s.kind === 'defence');
  check('situations: defence names exactly the towers of its region that warn (won, below 30 % or a day before the fall)', [def.region, [...def.towers].sort()], [k0.key, warn.filter((t) => mw.towers.get(t).groups.length > 0).sort()]);
  check('situations: … a fallen tower is not among them: it is won again like any other', fallen.map((t) => [st.towers.get(t).phase, def.towers.includes(t)]), [['fallen', false], ['fallen', false]]);
  const ready = sit.find((s) => s.kind === 'ready');
  check('situations: "ready" is exactly the attackable towers of its region (the map\'s count)', ready.towers, M.attackableIn(mw, st, ready.region));
  check('situations: the wobble matches the rank view', sit[0], { kind: 'wobble', region: kids[2], rank: 2, computed: 1, dropsAt: T0 - DAY + 7 * DAY });
  check('situations: deterministic', JSON.stringify(M.situationsOf({ world: mw, state: st, at: null, now: T0, rank: rankView, stories })), JSON.stringify(sit));
  const two = M.situationsOf({ world: mw, state: st, at: null, now: T0, stories });
  check('situations: a story is offered only when its required towers are conquered', two.map((s) => (s.kind === 'story' ? s.story : s.kind)), ['defence', 'ready', 'ep-open']);
  check('situations: inside a leaf region its own state', M.situationsOf({ world: mw, state: st, at: k0.children.length === 0 ? k0.key : k0.children[0], now: T0 }).every((s) => s.kind !== 'wobble'), true);
  const none = M.situationsOf({ world: mw, state: M.buildModel(mw, [], T0), at: null, now: T0 });
  check('situations: a fresh learner — only what is true (ready to attack the foundation)', none.map((s) => s.kind), ['ready']);

  const reading = M.readRank(mw, st, kids[1], M.DEFAULT_MODEL_SETTINGS.ranks);
  const tr = M.trainingOf(mw, st, reading);
  const pos = new Map(tr.towers.map((t, i) => [t, i]));
  truth('training: towers not conquered, foundation first', tr.towers.every((t) => !st.towers.get(t).conquered) && tr.towers.every((t) => mw.towers.get(t).needs.every((n) => !pos.has(n) || pos.get(n) < pos.get(t))), tr.towers.join(','));
  truth('training: leads to the next rank (covers the missing effort, or takes every open tower)', tr.to === reading.rank + 1 && (tr.effort >= tr.missing - 1e-9 || tr.towers.length === mw.regions.get(kids[1]).towers.filter((t) => !st.towers.get(t).conquered).length), `${tr.effort} ≥ ${tr.missing}`);
  check('training: each tower with its explanation paths', [...tr.paths.keys()], tr.towers);
}

/* == 8. Settings, laboratory, traps, streak ==================================================================================== */
{
  const d = M.readModelSettings(undefined);
  check('settings: defaults', [d.value.ranks.thresholds, d.value.ranks.graceDays, d.value.figures, d.problems], [[25, 60, 90], 7, { knights: true, defenders: true }, []]);
  const example = { ranks: { thresholds: [25, 60, 90], names: { pl: ['Rekrut', 'Łącznik', 'Żołnierz', 'Dowódca'] }, graceDays: 7, core: ['@kwasy'] }, helpers: [{ name: 'Sowa', stories: ['@odc-1', '@odc-2'], freedBy: '@odc-1' }], figures: { knights: true, defenders: false } };
  check('settings: the documented example has no problems', M.readModelSettings(example).problems, []);
  check('settings: refs to resolve', M.modelSettingsRefs(example).map((r) => [r.path, r.want]), [['ranks.core.0', 'tower'], ['helpers.0.stories.0', 'episode'], ['helpers.0.stories.1', 'episode'], ['helpers.0.freedBy', 'episode']]);
  const bad = M.readModelSettings({ ranks: { thresholds: [60, 25, 90], names: { pl: ['a'], xx: ['a', 'b', 'c', 'd'] }, graceDays: -1, extra: 1 }, helpers: [{ name: 'X', stories: ['@a'], freedBy: '@b' }], figures: { knights: 'yes' } });
  check('settings: problems named with their path', bad.problems.map((p) => `${p.code}:${p.path}:${p.level}`), ['unknownKey:ranks.extra:warning', 'thresholds:ranks.thresholds:error', 'names:ranks.names.pl:error', 'namesLang:ranks.names.xx:warning', 'graceDays:ranks.graceDays:error', 'freedBy:helpers.0.freedBy:error', 'figures:figures.knights:error']);
  check('settings: bad values fall back to the defaults', [bad.value.ranks.thresholds, bad.value.ranks.graceDays, bad.value.helpers[0].freedBy], [[25, 60, 90], 7, '@a']);
  const v = M.readModelSettings(example).value;
  check('helpers: freed by the named story; "any" by any', [M.helperFreed(v.helpers[0], (e) => e === '@odc-2'), M.helperFreed(v.helpers[0], (e) => e === '@odc-1'), M.helperFreed({ ...v.helpers[0], freedBy: 'any' }, (e) => e === '@odc-2')], [false, true, true]);
  check('figures: world setting, reduced motion, simple graphics, menu', [M.figuresOn(v, 'knights', { reducedMotion: false, simple: false }), M.figuresOn(v, 'defenders', { reducedMotion: false, simple: false }), M.figuresOn(d.value, 'knights', { reducedMotion: true, simple: false }), M.figuresOn(d.value, 'knights', { reducedMotion: false, simple: true }), M.figuresOn(d.value, 'knights', { reducedMotion: false, simple: false, menuOff: true })], [true, false, false, false, false]);
}
{
  const mw = hand([['A', [], 2], ['B', [], 2], ['C', ['A', 'B'], 2]]);
  const st = M.buildModel(mw, [...allRight(mw, 'A', T0), ans('g/C/0', T0, 1, 'worksheet:lab1')], T0 + MIN);
  const f = M.fortressOf(mw, st, { id: 'lab1', needs: ['A', 'B'], tasks: [{ id: 'k1', groups: ['g/A/0', 'g/C/0'] }, { id: 'k2', groups: ['g/B/1'] }, { id: 'k3', groups: [] }] });
  check('laboratory: one entry per needed tower (done when conquered)', f.seals, [{ tower: 'A', broken: true }, { tower: 'B', broken: false }]);
  check('laboratory: one entry per question group of a task unless all its towers are conquered (named by its first tower not conquered); done when the question is known (10 %)', f.defenders.map((x) => [x.task, x.group, x.tower, x.beaten]), [['k1', 'g/C/0', 'C', true], ['k2', 'g/B/1', 'B', false]]);
  check('laboratory: a needed tower not conquered; not solved while a group is open → rank state open', [f.wallsDown, f.solved, f.state], [false, false, 'open']);
  const st2 = M.applyAnswers(mw, st, [ans('g/B/1', T0 + 2 * MIN, 1, 'fortress:lab1:x')]);
  check('laboratory: a right answer in it (via fortress:…, the old name kept) → solved', M.fortressOf(mw, st2, { id: 'lab1', needs: ['A', 'B'], tasks: [{ id: 'k1', groups: ['g/A/0', 'g/C/0'] }, { id: 'k2', groups: ['g/B/1'] }] }).state, 'solved');
}
{
  const can = (tag) => new Set(tag === 'sign' ? ['g1', 'g2'] : ['g3']);
  const traps = M.trapsOf([
    { at: 1, correctness: 0, group: 'g1', tags: ['sign'] }, { at: 2, correctness: 1, group: 'g1' }, { at: 3, correctness: 1, group: 'g3' }, { at: 4, correctness: 1, group: 'g2' },
    { at: 5, correctness: 0, group: 'g3', tags: ['unit'] }, { at: 6, correctness: 1, group: 'g3' }, { at: 7, correctness: 1, group: 'g2' }
  ], can, 3);
  check('traps: sprung by a tagged wrong answer, defused after 3 avoided (only on groups that can spring it)', traps.map((t) => [t.tag, t.sprung, t.avoided, t.defused]), [['sign', 1, 3, true], ['unit', 1, 1, false]]);
  const s1 = M.streakStep({}, T0);
  const s2 = M.streakStep(s1.write, T0 + 3 * 60 * MIN);
  const s3 = M.streakStep(s1.write, T0 + 5 * DAY);
  check('streak: one day counts once; rest days never break it', [s1.n, s2.write, s3.n], [1, null, 2]);
}

/* == 9. Every region at every level; variant groups; seen ======================================================================= */
{
  const { mw } = g600;
  const st = M.buildModel(mw, [], T0);
  const bad = [];
  const cw = M.challengeWorldOf(mw);
  for (const r of mw.regions.values()) {
    const cs = M.startChallenge(cw, st, { kind: 'region', region: r.key }, T0, `every-${r.key}`);
    const q = M.nextAsk(cw, cs);
    const tr = M.trainingOf(mw, st, M.readRank(mw, st, r.key, M.DEFAULT_MODEL_SETTINGS.ranks));
    if (q === null || !r.towers.includes(q.tower) || tr.to !== 2 || tr.towers.length === 0) bad.push(r.key);
    /* 2026-12-25 — everybody stands (no hidden cut); the learner's groups at most GROUP_MAX, every tower in exactly one. */
    if (cs.groups.some((x) => x.towers.length === 0 || x.towers.length > M.GROUP_MAX)) bad.push(`${r.key}:groups`);
    const inGroups = cs.groups.flatMap((x) => x.towers);
    if (cs.towers.length !== r.towers.length || inGroups.length !== r.towers.length || !inGroups.every((t) => r.towers.includes(t))) bad.push(`${r.key}:towers`);
  }
  check('Herausfordern / Kennenlernen: every region at every level can be challenged (all its towers stand, each in exactly one group of at most GROUP_MAX) and has a training', bad, []);
  const leaf = [...g10.mw.regions.values()].find((r) => r.key !== M.ROOT && r.children.length === 0 && r.towers.length <= M.GROUP_MAX);
  const lc = M.startChallenge(M.challengeWorldOf(g10.mw), M.buildModel(g10.mw, [], T0), { kind: 'region', region: leaf.key }, T0, 'leaf');
  check('challenge: a leaf region (no sub-regions, at most GROUP_MAX towers) is one sector and one group, gathered round its own centre', [lc.sectors.length, lc.groups.length, lc.towers.length, lc.gathering], [1, 1, leaf.towers.length, { center: 'region', key: leaf.key }]);
}
{
  const world = G.readWorld({ entries: [{ id: 'A', kinds: ['topic'], label: 'A', refs: [] }, ...['a', 'b', 'c'].map((q) => ({ id: q, kinds: ['question'], label: q, refs: [{ field: 'about', to: 'A' }] }))], cards: ['a', 'b', 'c'].map((q) => ({ key: q, question: q, about: ['A'] })), flows: [] });
  const mi = M.modelInputOf({ world, cards: [{ key: 'a', group: 'group:x', time: 2 }, { key: 'b', group: 'group:x', bound: [{ key: 'b@ep', fingerprint: '' }] }, { key: 'c' }] });
  check('adapter: variant groups are one group; a bound variant answers for it; time = the mean of its cards', [mi.towers[0].groups, mi.cardGroup.get('b@ep'), mi.groupTime.get('group:x')], [['group:x', 'c'], 'group:x', 1.5]);
  const mw = M.buildModelWorld(mi);
  const st = M.buildModel(mw, [{ key: 'b@ep', at: T0, correctness: 1, via: 'episode:ep' }, { key: 'c', at: T0, correctness: 1 }], T0 + MIN);
  check('variant groups: an answer in an episode (helper) on a bound variant counts for the group', [st.answers.get('group:x')[0].source, st.groups.get('group:x').counted, st.towers.get('A').conquered], ['helper', 1, true]);
  const seen = M.buildModel(mw, [], T0, { seen: (t) => t === 'A' });
  check('met: a tower seen elsewhere (its own path travelled) is "odkryte" without an answer', [seen.towers.get('A').met, seen.regions.get(M.ROOT).met], [true, mw.towers.get('A').effort]);
}

/* == 9b. Towers warn only when it is time, the same rule everywhere ============================================================== */
{
  const HOUR = 60 * MIN;
  const mw = hand([['A', [], 4], ['B', ['A'], 4]], { regions: [{ key: 'r', parent: null, towers: ['A', 'B'] }] });
  /* A challenge just won A: its guardian gave way, the mark is kept. */
  const won = challengeRun(mw, { kind: 'tower', tower: 'A' }, () => true, 'fade');
  check('won by a challenge: every question of A answered right, the guardian gave way, the mark kept → conquered after a reload; the answers alone say the same',
    [won.answers.length, won.cs.won, Object.keys(won.values), won.model.towers.get('A').conquered, M.buildModel(mw, won.answers, won.now).towers.get('A').conquered], [4, ['A'], ['~gave.fade.A'], true, true]);
  const A = won.model.towers.get('A');
  const sitNow = M.situationsOf({ world: mw, state: won.model, at: 'r', now: won.model.now });
  check('just conquered by a challenge: held for more than a day, NOT warning, no defence situation, map count 0',
    [A.conquered, A.fallsAt - won.model.now > DAY, A.warns, sitNow.some((s) => s.kind === 'defence'), M.warningCount(won.model.towers.values()), M.fadingIn(mw, won.model, 'r')],
    [true, true, false, false, 0, []]);
  /* Time passes: below 30 % after three hours → warns, defence offered for exactly these towers. */
  const later = won.model.now + 20 * HOUR;
  const aged = M.advance(mw, won.model, later);
  const sitLater = M.situationsOf({ world: mw, state: aged, at: 'r', now: later });
  const def = sitLater.find((s) => s.kind === 'defence');
  check('every question below 30 % → warns, defence offered; map count = defence towers',
    [aged.towers.get('A').warns, def?.towers, M.warningCount(aged.towers.values())], [true, M.fadingIn(mw, aged, 'r'), def?.towers.length]);
  check('one right answer ends the warning', M.applyAnswers(mw, aged, [ans('g/A/0', later + MIN, 1)]).towers.get('A').warns, false);
  /* Repeated with growing gaps: it warns when every question is below 30 %, long before the last day. */
  const rev = [0, 1, 2, 3].flatMap((d) => mw.towers.get('A').groups.map((g, i) => ans(g, T0 + d * 10 * DAY + i, 1)));
  const st = M.buildModel(mw, rev, T0 + 30 * DAY + MIN);
  const tl = st.towers.get('A');
  const at = (t) => M.advance(mw, st, t).towers.get('A');
  truth('repeated well: held for years; not warning before every question is below 30 %, warning after it, won until the fall',
    !tl.warns && !at(tl.warnsAt - 1).warns && at(tl.warnsAt).warns && at(tl.warnsAt).conquered && at(tl.fallsAt - 1).conquered && at(tl.fallsAt).faded && tl.fallsAt - tl.warnsAt > DAY && tl.fallsAt - st.now > 365 * DAY, `warns after ${Math.round((tl.warnsAt - T0) / DAY)} d, falls after ${Math.round((tl.fallsAt - T0) / DAY)} d`);
  const gone = M.advance(mw, aged, won.model.now + 3 * DAY);
  check('a fallen tower no longer warns: it stands among those to win again', [gone.towers.get('A').phase, gone.towers.get('A').warns, M.fadingIn(mw, gone, 'r'), M.attackableIn(mw, gone, 'r')], ['fallen', false, [], ['A']]);
}

/* == 10. Nothing done is lost by the switch (A6): placement credits and stored runs ============================================ */
{
  const HOUR = 60 * MIN;
  const REC = { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], openAt: 1 };
  const mw = hand([['P', [], 4], ['Q', ['P'], 4]]);
  const credits = M.creditsOf({ values: { '~placed.P': T0, '~placed.Q': 0, '~rank.x': 3 }, effective: REC });
  check('credits: ~placed.<tower> > 0 is a credit at the winning level; 0 says it was taken back; other values are none', [...credits], [['P', [{ at: T0, level: 1, from: 'placed' }]], ['Q', [{ at: 0, level: 0, from: 'placed' }]]]);
  check('credits: without openAt a credit gives all levels; with 0 levels it means conquered (the one rule)',
    [M.creditsOf({ values: { '~placed.P': T0 }, effective: { ...REC, openAt: null } }).get('P')[0].level, M.creditsOf({ values: { '~placed.P': T0 }, effective: { levels: 0, rules: [], openAt: null } }).get('P')[0].level], [2, 1]);
  /* The learner's day of the change: an hour after the credit. */
  const S = T0 + HOUR, day = { since: S };
  const none = M.buildModel(mw, [], S, day);
  const st = M.buildModel(mw, [], S, { ...day, credits });
  const P = st.towers.get('P');
  check('placement credit alone: the credited level (without it the model would lose it); the tower taken back stays unwon', [none.towers.get('P').level, P.level, P.conquered, P.met, st.towers.get('Q').level], [0, 1, true, true, 0]);
  const month = M.advance(mw, st, S + 30 * DAY).towers.get('P'), end = M.advance(mw, st, S + 112 * DAY).towers.get('P');
  check('placement credit: its questions (three of four) known for 111 days from the day of the change, warning before, then fallen', [P.known, (P.fallsAt - S) / DAY, month.conquered, month.warns, end.phase], [3, 111, true, true, 'fallen']);
  const all = M.buildModel(hand([['P', [], 4]], { rules: [{ pct: 100, attempts: 'any' }] }), [], S, { ...day, credits: M.creditsOf({ values: { '~placed.P': T0 }, effective: { levels: 0, rules: [], openAt: null } }) });
  check('placement credit with 0 levels: conquered', [all.towers.get('P').conquered, all.towers.get('P').known], [true, 4]);
  const g0 = mw.towers.get('P').groups[0];
  const after = M.buildModel(mw, [ans(g0, T0 + MIN, 0)], S, { ...day, credits });
  const before = M.buildModel(mw, [ans(g0, T0 - MIN, 0)], S, { ...day, credits });
  /* 2026-12-26 — the map (`wmState.ts` credited) had held a placed tower whatever was answered after it; only that question has no seed. */
  check('credit: a wrong answer after it or before it → still won; after it that question is unknown', [after.towers.get('P').level, after.groups.get(g0).held.knownUntil, before.towers.get('P').level], [1, 0, 1]);
  const newer = M.applyAnswers(mw, st, [ans(g0, S + MIN, 0)]);
  check('credit: a wrong answer on or after the day: this question is unknown, the tower holds by the others', [newer.towers.get('P').conquered, newer.towers.get('P').known], [true, 2]);
  const plus = M.buildModel(mw, [ans(g0, T0 + MIN, 1, 'placement')], S, { ...day, credits });
  check('credit + a placement answer after it: never counted twice (three of four known)', [plus.towers.get('P').known, plus.towers.get('P').level], [3, 1]);
  const applied = M.applyCredits(mw, none, credits);
  const pack = (s) => JSON.stringify([...s.towers.values()].map((t) => [t.id, t.phase, t.level, t.fallsAt, t.circle]));
  check('applyCredits: a new credit = a full rebuild with it', [applied.towers.get('P').level, pack(applied) === pack(st)], [1, true]);
  check('applyCredits: an empty list removes the credits again', M.applyCredits(mw, applied, new Map([['P', []]])).towers.get('P').level, 0);
}
{
  const HOUR = 60 * MIN;
  const REC = { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], openAt: 1 };
  const run = (id, place, at, cards, firstTry, afterCorrection = 0) => ({ id, place, participants: [], startedAt: at - 10 * MIN, finishedAt: at, cards, firstTry, afterCorrection, attempts: cards + afterCorrection });
  /* S: a plain run — 4 cards, all right first time, recorded as answers via run:<id>. */
  const mw = hand([['S', [], 4], ['R', [], 9]]);
  const sRun = run('r-s', 'S', T0, 4, 4);
  const sAns = mw.towers.get('S').groups.map((g, i) => ans(g, T0 - 4 * MIN + i * MIN, 1, 'run:r-s'));
  /* R: 10 cards, two of them variants of one group (the run counts cards, the model groups): 9 right first time, the second variant
     of group 8 wrong last — the run reached level 2 (9/10 = 90 %), its answers alone give the group-latest 8/9 = level 1. */
  const rGroups = mw.towers.get('R').groups;
  const rRun = run('r-r', 'R', T0, 10, 9);
  const rAns = [...rGroups.map((g, i) => ans(g, T0 - 10 * MIN + i * MIN, 1, 'run:r-r')), ans(rGroups[8], T0 - MIN / 2, 0, 'run:r-r')];
  const credits = M.creditsOf({ values: {}, runs: [sRun, rRun, run('r-s0', 'S', T0 - DAY, 4, 3)], effective: REC });
  check('credits from runs: only the highest level of a tower, at the moment it was reached', [credits.get('S'), credits.get('R')], [[{ at: T0, level: 2, from: 'run' }], [{ at: T0, level: 2, from: 'run' }]]);
  const since = T0 + HOUR, day = { since };
  const plain = M.buildModel(mw, [...sAns, ...rAns], since, day);
  const kept = M.buildModel(mw, [...sAns, ...rAns], since, { ...day, credits });
  check('stored runs: a plain run\'s answers alone already give its level (the credit adds nothing)', [plain.towers.get('S').level, kept.towers.get('S').level, kept.towers.get('S').known, plain.towers.get('S').fallsAt === kept.towers.get('S').fallsAt], [2, 2, 4, true]);
  const rOld = M.buildModel(mw, rAns, since, day).legacy.levels.get('R'), rKept = kept.legacy.levels.get('R');
  check('stored runs: where the answers came out lower by the old rule (variants of one group), the run\'s level is kept', [rOld, rKept, kept.towers.get('R').level, kept.towers.get('R').conquered], [1, 2, 2, true]);
  const late = (d) => { const t = M.advance(mw, kept, T0 + d * DAY).towers; return ['S', 'R'].map((id) => [t.get(id).phase, t.get(id).level, t.get(id).known]); };
  check('stored runs: S falls when its answers are forgotten; R is held by the question only the run had given it (111 days), then it falls, too',
    [late(1), late(2), late(110), late(112)], [[['won', 2, 4], ['won', 2, 9]], [['fallen', 0, 0], ['won', 2, 1]], [['fallen', 0, 0], ['won', 2, 1]], [['fallen', 0, 0], ['fallen', 0, 0]]]);
  const wrongLater = M.buildModel(mw, [...sAns, ans(mw.towers.get('S').groups[0], T0 + 30 * MIN, 0)], since, { ...day, credits });
  check('stored runs: a wrong review after the run had lowered it like any wrong answer', [wrongLater.legacy.levels.get('S'), wrongLater.towers.get('S').level], [1, 1]);
  const free = M.buildModel(mw, [...sAns, ans(mw.towers.get('S').groups[0], T0 + 30 * MIN, 0)], since);
  check('… by the new rule a wrong answer takes no level away: the question is unknown, the level stays until the tower falls', [free.towers.get('S').level, free.towers.get('S').known], [2, 3]);
  check('stored runs: with 0 levels runs give no level (as before)', M.creditsOf({ values: {}, runs: [sRun], effective: { levels: 0, rules: [], openAt: null } }).size, 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
