/**
 * 2026-12-18 — THE WORLD MODEL (`src/app/cogita/worldmap/model/`, spec Part B and the Part D rows for the engine), on synthetic
 * worlds only (hand-made towers, `wmFixtures.ts` generatedWorld with the regions view's nested regions):
 *   1. evidence: sources from `via`; own path does not count (but starts the clock); other towers' paths count; class votes and
 *      class-only questions never count; tries / first try; wrong voids; freshness = due (floor 0) or the floor; derived weight lower.
 *      2026-12-24 (guardians order §5): sampling and derived evidence only from answers before the learner's cut-over
 *      (`legacyUntil`) — towers won stay won; new answers never sample and never derive (checked both ways)
 *   2. towers: level from fresh evidence (75 % / 90 %), conquered, validUntil, fading → faded, peak
 *   3. incremental recompute: one answer touches only its tower (+ its direct prerequisites when its own evidence changed) and the
 *      regions above (counted); the incremental state equals a full rebuild; `advance` touches only towers past validUntil
 *   4. ranks at 24 / 25 / 59 / 60 / 89 / 90 %, with and without a laboratory; core towers; grace period of a wobbling rank
 *   5./6. (the attack and the battle, `attack.ts`) — removed 2026-12-24: the challenge of the guardians replaces them
 *      (`challenge.ts`, checked in scripts/app-wm-challenge-check.mjs). Here only how it meets the model: every region at every
 *      level can be challenged (§9), and a tower won by a challenge fades like any other (§9b)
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
    ['review', 'review', 'review', 'placement', 'attack', 'battle', 'run', 'fortress', 'helper', 'lab', 'class', 'ignore', 'own', 'path', 'vote', 'task', 'trial', 'helper']);
  check('source: a class-only question is a vote, whatever its via', src('rev', 'c/vote'), 'vote');
}
{
  /* Own path: does not count, starts the clock. */
  const mw = hand([['A', [], 1], ['B', ['A'], 1]], { pathTargets: { 'f/a': ['A'], 'f/b': ['B'] } });
  const own = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/a')], T0 + MIN);
  const gA = own.groups.get('g/A/0');
  check('own path: answered (met), clock started, no evidence, tower not levelled', [gA.answered, gA.due !== null, gA.evidence, own.towers.get('A').level, own.towers.get('A').met], [true, true, null, 0, true]);
  const later = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/a'), ans('g/A/0', T0 + DAY, 1, 'rev')], T0 + DAY + MIN, { freshFloor: 0 });
  const only = M.buildModel(mw, [ans('g/A/0', T0 + DAY, 1, 'rev')], T0 + DAY + MIN, { freshFloor: 0 });
  check('own path: the next answer elsewhere is evidence; the own-path answer had started the clock (3 days instead of 15 min)',
    [later.groups.get('g/A/0').evidence.source, later.groups.get('g/A/0').due - (T0 + DAY), only.groups.get('g/A/0').due - (T0 + DAY)], ['review', 3 * DAY, 15 * MIN]);
  check('own path: conquered by the evidence elsewhere', later.towers.get('A').conquered, true);
  const other = M.buildModel(mw, [ans('g/A/0', T0, 1, 'f/b')], T0 + MIN);
  check('another tower\'s path counts (source path)', [other.groups.get('g/A/0').evidence?.source, other.towers.get('A').conquered], ['path', true]);
  const votes = M.buildModel(mw, [ans('g/A/0', T0, 1, 'lesson-1')], T0 + MIN, { isVote: (v) => v === 'lesson-1' });
  check('class votes never count (no evidence, no clock, not even met)', [votes.groups.get('g/A/0')?.answered ?? false, votes.towers.get('A').level], [false, 0]);
  const classOnly = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev')], T0 + MIN, { classOnly: (k) => k === 'c/g/A/0' });
  check('class-only questions never count', classOnly.towers.get('A').level, 0);
  const preview = M.buildModel(mw, [ans('g/A/0', T0, 1, 'podglad')], T0 + MIN);
  check('the preview never counts', preview.towers.get('A').met, false);
}
{
  /* Tries, voiding. */
  const mw = hand([['A', [], 4]]);
  const s = M.buildModel(mw, [ans('g/A/0', T0, 0, 'run:1'), ans('g/A/0', T0 + MIN, 1, 'run:1'), ans('g/A/1', T0, 0, 'rev'), ans('g/A/1', T0 + MIN, 1, 'run:1'), ans('g/A/2', T0, 1, 'rev')], T0 + 2 * MIN);
  check('tries: wrong then right under the same via → 2 (one correction); another via → first try', ['g/A/0', 'g/A/1', 'g/A/2'].map((g) => [s.groups.get(g).evidence.tries, s.groups.get(g).evidence.firstTry]), [[2, false], [1, true], [1, true]]);
  check('evidence list carries {at, correct, firstTry, source, weight}', M.evidenceOf([{ at: T0, correctness: 0, source: 'review', via: 'x' }, { at: T0 + 1, correctness: 1, source: 'review', via: 'x' }]).map((e) => [e.correct, e.firstTry, e.source, e.weight]), [[false, false, 'review', 1], [true, false, 'review', 1]]);
  const v = M.buildModel(mw, [ans('g/A/0', T0, 1, 'rev'), ans('g/A/0', T0 + MIN, 0, 'rev')], T0 + 2 * MIN);
  check('a later wrong answer voids the evidence (wrongNow)', [v.groups.get('g/A/0').evidence, v.groups.get('g/A/0').wrongNow], [null, true]);
  const sampled = [ans('g/A/0', T0, 1, 'attack:r:1'), ans('g/A/1', T0 + 1000, 1, 'attack:r:1'), ans('g/A/2', T0 + 2000, 0, 'attack:r:1')];
  const sample = M.buildModel(mw, sampled, T0 + MIN, { legacyUntil: T0 + MIN });
  const t = sample.towers.get('A');
  check('LEGACY (answers before the cut-over) attack samples: two right = 0,9 for the other unvoided groups; the wrong group counts 0 → (1+1+0+0,9)/4 = 72,5 %, level 0', [Math.round(t.share * 1000) / 1000, t.level], [0.725, 0]);
  const unsampled = M.buildModel(mw, sampled, T0 + MIN).towers.get('A');
  check('guardian rules: new answers never sample — only the answered groups count → (1+1+0+0)/4 = 50 %', [unsampled.share, unsampled.level], [0.5, 0]);
  const cut = M.buildModel(mw, sampled, T0 + MIN, { legacyUntil: T0 + 500 }).towers.get('A');
  check('the cut-over between the answers: only the answer before it samples (one sample = 0,45) → (1+1+0+0,45)/4 = 61,25 %', Math.round(cut.share * 10000) / 10000, 0.6125);
}
{
  /* Levels 75 / 90, freshness, validUntil, fading → faded. */
  const mw = hand([['A', [], 20]]);
  const answers = (k, at) => mw.towers.get('A').groups.slice(0, k).map((g, i) => ans(g, at + i, 1, 'rev'));
  const lv = (k) => M.buildModel(mw, answers(k, T0), T0 + MIN).towers.get('A').level;
  check('levels: 14/20 = 70 % → 0; 15/20 = 75 % → 1; 17/20 → 1; 18/20 = 90 % → 2 (conquered)', [lv(14), lv(15), lv(17), lv(18)], [0, 1, 1, 2]);
  const lit = M.buildModel(mw, answers(20, T0), T0 + MIN, { freshFloor: 0 });
  const g0 = lit.groups.get('g/A/0');
  check('fresh = not due (floor 0): freshUntil is the review due, 15 min after a first right answer', [g0.freshUntil === g0.due, g0.due - T0], [true, 15 * MIN]);
  const floor = M.buildModel(mw, answers(20, T0), T0 + MIN);
  check('fresh with the default floor: at least one day after the evidence', floor.groups.get('g/A/0').freshUntil - T0, DAY);
  const tA = lit.towers.get('A');
  /* 20 answers at T0..T0+19 ms, all due at +15 min: the level holds until the 3rd expiry (18/20 still fresh at the first two). */
  check('validUntil: the level 2 (90 %) holds until the third group expires', tA.validUntil - (T0 + 15 * MIN), 2);
  check('fading: not right after winning (15 min held), only in the last quarter of that time; heldSince = the expiring evidence', [M.isFading(tA, T0 + MIN), M.isFading(tA, T0 + 12 * MIN), tA.heldSince], [false, true, T0 + 2]);
  const adv = M.advance(mw, lit, T0 + 20 * MIN);
  check('advance past validUntil: level 0, peak 2, faded, region opanowane → odkryte', [adv.towers.get('A').level, adv.towers.get('A').peak, adv.towers.get('A').faded, adv.regions.get(M.ROOT).conquered, adv.regions.get(M.ROOT).met], [0, 2, true, 0, 20]);
  check('advance touches only the towers past validUntil', adv.touched.towers, ['A']);
  check('advance before validUntil touches nothing', M.advance(mw, lit, T0 + 10 * MIN).touched.towers, []);
  const empty = hand([['E', [], 0]]);
  check('a tower without groups counts as conquered (nothing to conquer)', M.buildModel(empty, [], T0).towers.get('E').conquered, true);
}
{
  /* Derived evidence: lower weight. */
  const mw = hand([['P', [], 10], ['T', ['P'], 10]]);
  const legacy = { legacyUntil: T0 + MIN };
  const full = M.buildModel(mw, allRight(mw, 'T', T0), T0 + MIN, legacy);
  const p = full.towers.get('P'), t = full.towers.get('T');
  check('LEGACY derived: a fully known dependant gives its prerequisite 0,9 (direct: 1) — lower weight', [t.share, p.own, Math.round(p.derived * 100) / 100, Math.round(p.share * 100) / 100], [1, 0, 0.9, 0.9]);
  truth('LEGACY derived: weight lower than direct', p.share < t.share && M.DERIVED_WEIGHT < 1);
  const nine = M.buildModel(mw, allRight(mw, 'T', T0).slice(0, 9), T0 + MIN, legacy);
  check('LEGACY derived: 9/10 known above → 0,81 below: level 1, not conquered', [nine.towers.get('P').level, nine.towers.get('P').conquered], [1, false]);
  const direct = M.buildModel(mw, allRight(mw, 'P', T0), T0 + MIN, legacy);
  check('LEGACY derived never flows upwards (P known → T untouched)', direct.towers.get('T').share, 0);
  const now = M.buildModel(mw, allRight(mw, 'T', T0), T0 + MIN).towers.get('P');
  check('guardian rules: new answers above never derive — P stays at 0 (it is won in the normal way, when nothing is missing)', [now.derived, now.share, now.conquered], [0, 0, false]);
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
  /* The cut-over in the middle of the answers: the first 200 keep sampling and derived evidence, the rest do not. */
  const opts = { legacyUntil: T0 + 200 * MIN };
  let st = M.buildModel(mw, pre, T0 + 400 * MIN, opts);
  /* A wrong answer on an untouched tower: exactly its tower and the regions above. */
  const fresh = ids.find((id) => mw.towers.get(id).needs.length > 0 && mw.towers.get(id).groups.every((g) => !st.groups.has(g)));
  const s1 = M.applyAnswers(mw, st, [ans(mw.towers.get(fresh).groups[0], T0 + 401 * MIN, 0, 'rev')]);
  check('incremental: one wrong answer touches its group, its tower and the regions above it — counted', [s1.touched.groups.length, s1.touched.towers, [...s1.touched.regions].sort()], [1, [fresh], [...mw.towers.get(fresh).path].sort()]);
  const s2 = M.applyAnswers(mw, s1, [ans(mw.towers.get(fresh).groups[1], T0 + 402 * MIN, 1, 'rev')]);
  const allowed = new Set([fresh, ...mw.towers.get(fresh).needs]);
  const regs = new Set([fresh, ...mw.towers.get(fresh).needs].flatMap((t) => mw.towers.get(t).path));
  truth('incremental: a right answer touches its tower, its direct prerequisites (derived) and their regions only', s2.touched.towers.every((t) => allowed.has(t)) && s2.touched.regions.every((r) => regs.has(r)) && s2.touched.towers.includes(fresh),
    `${s2.touched.towers.length} towers, ${s2.touched.regions.length} regions of ${mw.towers.size} / ${mw.regions.size}`);
  /* Many answers one by one = one full rebuild. */
  st = s2;
  const more = [];
  for (let i = 0; i < 60; i += 1) { const t = ids[Math.floor(rnd() * ids.length)]; const gs = mw.towers.get(t).groups; more.push(ans(gs[Math.floor(rnd() * gs.length)], T0 + (410 + i) * MIN, rnd() < 0.7 ? 1 : 0, 'rev')); }
  let maxTouched = 0;
  for (const a of more) { st = M.applyAnswers(mw, st, [a]); maxTouched = Math.max(maxTouched, st.touched.towers.length); }
  const full = M.buildModel(mw, [...pre, ans(mw.towers.get(fresh).groups[0], T0 + 401 * MIN, 0, 'rev'), ans(mw.towers.get(fresh).groups[1], T0 + 402 * MIN, 1, 'rev'), ...more], st.now, opts);
  const pack = (s) => JSON.stringify([[...s.towers.values()].map((t) => [t.id, t.level, t.conquered, t.validUntil, t.faded, t.met]), [...s.regions.values()].map((r) => [r.key, r.never, r.met, r.conquered, r.conqueredTowers, r.fadedTowers])]);
  check('incremental: 60 answers one by one = one full rebuild (towers and regions)', pack(st) === pack(full), true);
  truth('incremental: no answer touched more than its tower and its direct prerequisites', maxTouched <= 1 + Math.max(...[...mw.towers.values()].map((t) => t.needs.length)), String(maxTouched));
  const later = M.advance(mw, st, st.now + 3 * DAY);
  check('advance: recomputed exactly the towers whose validUntil passed', [...later.touched.towers].sort(), [...st.towers.values()].filter((t) => t.validUntil !== null && t.validUntil <= st.now + 3 * DAY).map((t) => t.id).sort());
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
  /* Old evidence in region 0 (faded by now), fresh evidence in region 1. */
  const old = k0.towers.slice(0, 6).flatMap((t) => allRight(mw, t, T0 - 30 * DAY));
  const recent = mw.regions.get(kids[1]).towers.slice(0, 4).flatMap((t) => allRight(mw, t, T0 - MIN));
  const st = M.buildModel(mw, [...old, ...recent], T0, { freshFloor: 0 });
  const rankView = (k) => (k === kids[2] ? M.rankStep(k, 1, { held: 2, since: T0 - DAY }, T0, 7) : null);
  const stories = [{ story: 'ep-locked', needs: [mw.regions.get(kids[2]).towers.at(-1)] }, { story: 'ep-open', part: 'seg2', needs: [] }];
  const sit = M.situationsOf({ world: mw, state: st, at: null, now: T0, rank: rankView, stories });
  check('situations: at most three, one per kind, ordered wobble · defence · ready (story cut at three)', sit.map((s) => s.kind), ['wobble', 'defence', 'ready']);
  const def = sit.find((s) => s.kind === 'defence');
  truth('situations: defence names only faded / fading towers of its region', def.towers.length > 0 && def.towers.every((t) => mw.regions.get(def.region).towers.includes(t) && M.isFading(st.towers.get(t), T0)), `${def.region}: ${def.towers.length}`);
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
  check('laboratory: one entry per question group of a task unless all its towers are conquered (named by its first tower not conquered); done by fresh evidence', f.defenders.map((x) => [x.task, x.group, x.tower, x.beaten]), [['k1', 'g/C/0', 'C', true], ['k2', 'g/B/1', 'B', false]]);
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
  check('variant groups: an answer in an episode (helper) on a bound variant is evidence for the group', [st.groups.get('group:x').evidence.source, st.towers.get('A').conquered], ['helper', true]);
  const seen = M.buildModel(mw, [], T0, { seen: (t) => t === 'A' });
  check('met: a tower seen elsewhere (its own path travelled) is "odkryte" without an answer', [seen.towers.get('A').met, seen.regions.get(M.ROOT).met], [true, mw.towers.get('A').effort]);
}

/* == 9b. Fading only for towers held a while, the same rule everywhere ========================================================== */
{
  const HOUR = 60 * MIN;
  const mw = hand([['A', [], 4], ['B', ['A'], 4]], { regions: [{ key: 'r', parent: null, towers: ['A', 'B'] }] });
  /* A challenge just won A: its guardian gave way, the mark is kept (default floor: fresh one day). */
  const won = challengeRun(mw, { kind: 'tower', tower: 'A' }, () => true, 'fade');
  check('won by a challenge: every question of A answered right, the guardian gave way, the mark kept → conquered after a reload; without the mark not',
    [won.answers.length, won.cs.won, Object.keys(won.values), M.buildModel(mw, won.answers, won.now).towers.get('A').conquered], [4, ['A'], ['~gave.fade.A'], false]);
  const A = won.model.towers.get('A');
  const sitNow = M.situationsOf({ world: mw, state: won.model, at: 'r', now: won.model.now });
  check('just conquered by a challenge: level kept a day, NOT fading, no defence situation, map count 0',
    [A.conquered, A.validUntil !== null && A.validUntil - won.model.now < M.FADING_SOON, M.isFading(A, won.model.now), sitNow.some((s) => s.kind === 'defence'), M.fadingCount(won.model.towers.values(), won.model.now), M.fadingIn(mw, won.model, 'r', won.model.now)],
    [true, true, false, false, 0, []]);
  /* The same evidence aging: 20 hours later the day is running out → fading, defence offered for exactly these towers. */
  const later = won.model.now + 20 * HOUR;
  const aged = M.advance(mw, won.model, later);
  const sitLater = M.situationsOf({ world: mw, state: aged, at: 'r', now: later });
  const def = sitLater.find((s) => s.kind === 'defence');
  check('evidence aging toward validUntil (last quarter): fading → defence offered; map count = defence towers',
    [M.isFading(aged.towers.get('A'), later), def?.towers, M.fadingCount(aged.towers.values(), later)], [true, M.fadingIn(mw, aged, 'r', later), def?.towers.length]);
  /* Review evidence with a long interval: fading only in the last two days (the soon cap), not in its last quarter. */
  const rev = [0, 1, 2, 3].flatMap((d) => mw.towers.get('A').groups.map((g, i) => ans(g, T0 + d * 10 * DAY + i, 1)));
  const st = M.buildModel(mw, rev, T0 + 30 * DAY + MIN);
  const tl = st.towers.get('A');
  const left = (x) => tl.validUntil - x;
  truth('long-held evidence: not fading with more than two days left, fading inside the last two', !M.isFading(tl, tl.validUntil - 3 * DAY) && M.isFading(tl, tl.validUntil - DAY) && left(tl.validUntil - 3 * DAY) > M.FADING_SOON, `held ${Math.round((tl.validUntil - tl.heldSince) / DAY)} d`);
  check('faded towers always count as fading (defence for what has run out)', M.isFading(M.advance(mw, aged, won.model.now + 3 * DAY).towers.get('A'), won.model.now + 3 * DAY), true);
}

/* == 10. Nothing done is lost by the switch (A6): placement credits and stored runs ============================================ */
{
  const HOUR = 60 * MIN;
  const REC = { levels: 2, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], openAt: 1 };
  const mw = hand([['P', [], 4], ['Q', ['P'], 4]]);
  const credits = M.creditsOf({ values: { '~placed.P': T0, '~placed.Q': 0, '~rank.x': 3 }, effective: REC });
  check('credits: ~placed.<tower> > 0 is a credit at the openAt level (≥ 1); 0 (withdrawn) and other values are none', [...credits], [['P', [{ at: T0, level: 1, from: 'placed' }]]]);
  check('credits: without openAt a credit gives all levels; with 0 levels it means conquered (the one rule)',
    [M.creditsOf({ values: { '~placed.P': T0 }, effective: { ...REC, openAt: null } }).get('P')[0].level, M.creditsOf({ values: { '~placed.P': T0 }, effective: { levels: 0, rules: [], openAt: null } }).get('P')[0].level], [2, 1]);
  const none = M.buildModel(mw, [], T0 + HOUR);
  const st = M.buildModel(mw, [], T0 + HOUR, { credits });
  const P = st.towers.get('P');
  check('placement credit alone: the credited level while fresh (without it the model would lose it)', [none.towers.get('P').level, P.level, P.conquered, P.met, st.towers.get('Q').level], [0, 1, false, true, 0]);
  check('placement credit: fresh like an answer at its time (at least a day), then faded — not lost', [P.validUntil, M.advance(mw, st, T0 + 2 * DAY).towers.get('P').level, M.advance(mw, st, T0 + 2 * DAY).towers.get('P').peak, M.advance(mw, st, T0 + 2 * DAY).towers.get('P').faded], [T0 + DAY, 0, 1, true]);
  const all = M.buildModel(hand([['P', [], 4]], { rules: [{ pct: 100, attempts: 'any' }] }), [], T0 + HOUR, { credits: M.creditsOf({ values: { '~placed.P': T0 }, effective: { levels: 0, rules: [], openAt: null } }) });
  check('placement credit with 0 levels: conquered', all.towers.get('P').conquered, true);
  const g0 = mw.towers.get('P').groups[0];
  const after = M.buildModel(mw, [ans(g0, T0 + MIN, 0)], T0 + HOUR, { credits });
  const before = M.buildModel(mw, [ans(g0, T0 - MIN, 0)], T0 + HOUR, { credits });
  check('credit: a wrong answer AFTER it voids it for that group (defend it); one BEFORE it does not', [after.towers.get('P').level, after.towers.get('P').share, before.towers.get('P').level], [0, 0.5625, 1]);
  const plus = M.buildModel(mw, [ans(g0, T0 + MIN, 1, 'placement')], T0 + HOUR, { credits });
  check('credit + a placement answer after it: the best per group, never counted twice', [plus.towers.get('P').share, plus.towers.get('P').level], [0.8125, 1]);
  const applied = M.applyCredits(mw, none, credits);
  check('applyCredits: a new credit recomputes only its tower (and the regions above)', [applied.towers.get('P').level, applied.touched.towers, applied.touched.regions], [1, ['P'], [M.ROOT]]);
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
  const plain = M.buildModel(mw, [...sAns, ...rAns], T0 + HOUR);
  const kept = M.buildModel(mw, [...sAns, ...rAns], T0 + HOUR, { credits });
  check('stored runs: a plain run\'s answers alone already give its level (the credit adds nothing)', [plain.towers.get('S').level, kept.towers.get('S').level, kept.towers.get('S').share], [2, 2, 1]);
  check('stored runs: where the answers come out lower (variants of one group), the run\'s level is kept', [plain.towers.get('R').level, kept.towers.get('R').level, kept.towers.get('R').conquered], [1, 2, true]);
  const late = M.advance(mw, kept, T0 + 30 * DAY).towers.get('R');
  check('stored runs: the kept level fades like any evidence (faded, peak 2) — it can be defended', [late.level, late.peak, late.faded], [0, 2, true]);
  const wrongLater = M.buildModel(mw, [...sAns, ans(mw.towers.get('S').groups[0], T0 + 30 * MIN, 0)], T0 + HOUR, { credits });
  check('stored runs: a wrong review after the run lowers it like any wrong answer', wrongLater.towers.get('S').level, 1);
  check('stored runs: with 0 levels runs give no level (as before)', M.creditsOf({ values: {}, runs: [sRun], effective: { levels: 0, rules: [], openAt: null } }).size, 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
