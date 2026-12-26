/**
 * 2026-12-19 — „POWTÓRZ (13)" ASKED NOTHING (owner, Gospels world): the tower panel offered a review of due cards, the run ended at
 * once with „0 cards, all at 100 %" while its own level line said „due 4". DB-free reproduction and regression check:
 *   1. the cause: the map conquered a tower by the world model, the run's scope counted stored runs only — every answered card of a
 *      tower without a stored run was `blocked` in `revision.ts` and the run asked nothing. With the map's state as the scope (what
 *      `WorldLandscape.startCards` passes) the run asks exactly the due units. 2026-12-26 — the second truth is gone: `reviewScopeFor`
 *      reads the same world model (`learnerTowers.ts`, checked in app-wm-measure-check and here).
 *   2. the button count = what the run asks: a variant group counts once (`dueCount`), implied-known cards are not counted
 *      (`dueOf` uses the run's rule).
 *   3. a run that asks nothing although cards wait says why (`emptyReason`), never „all at 100 %".
 *
 *   node scripts/app-wm-review-empty-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-review-empty-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export { start, answer, readPlan, emptyReason } from '${app}cogita/revision';
export { stateOf as cardStateOf, knownessAt } from '${app}cogita/knowness';
export { readWorld } from '${app}cogita/worldmap/wmGraph';
export { linesOf } from '${app}cogita/worldmap/wmLines';
export { stateOf, reviewable } from '${app}cogita/worldmap/wmState';
export { dueOf, dueCount } from '${app}cogita/worldmap/wmViews';
export { fakeLearner } from '${app}cogita/worldmap/wmFixtures';
export { learnerTowers } from '${app}cogita/worldmap/learnerTowers';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 19, 9);
const LEVELS = 2;
const REVIEW_QUIET = 3 * 60 * 1000;

/* A synthetic world: tower A (4 questions, two of them one variant group), tower B on A (2 questions). */
const card = (key, about, extra = {}) => ({ key, question: key, direction: '', entity: key, about: [about], prompt: [{ text: key }], answer: { form: 'truefalse', value: true }, explain: [], fingerprint: 'f', varies: false, requires: [], ...extra });
function worldOf(groups) {
  const entries = [];
  const cards = [];
  for (const [id, needs, n] of [['A', [], 4], ['B', ['A'], 2]]) {
    entries.push({ id, kinds: ['turm'], label: `Wieża ${id}`, refs: needs.map((to) => ({ field: 'wymaga', to, prerequisite: 'up', structure: 'up' })) });
    for (let i = 0; i < n; i += 1) {
      const key = `q/${id}/${i}`;
      entries.push({ id: key, kinds: ['question'], label: `Pytanie ${id} ${i + 1}`, refs: [{ field: 'about', to: id }] });
      cards.push(card(key, id, groups[key] === undefined ? {} : { group: groups[key] }));
    }
  }
  return { input: { entries, cards, flows: [] }, cards };
}

/* Learner progress: every card of A answered right once, 40 days ago — below 100 % now (due); B never seen. */
const marksOf = (keys) => { const m = {}; for (const k of keys) m[k] = [{ at: NOW - 40 * DAY, correctness: 1 }]; return (key) => m[key] ?? []; };
const A_KEYS = ['q/A/0', 'q/A/1', 'q/A/2', 'q/A/3'];

function open({ groups = {}, implied = new Set(), asked } = {}) {
  const { input, cards } = worldOf(groups);
  const marks = marksOf(A_KEYS);
  const world = M.readWorld(input);
  const lines = M.linesOf(world, []);
  const knowness = Object.fromEntries(cards.map((c) => [c.key, M.knownessAt(M.cardStateOf(marks(c.key)), NOW)]));
  const unit = new Map(cards.map((c) => [c.key, c.group ?? c.key]));
  /* The world model conquered A (evidence: the answers above) — NO stored run exists. */
  const learner = { ...M.fakeLearner({ now: NOW, levels: { A: LEVELS }, knowness }), impliedSkip: (k) => implied.has(k), unitOf: (k) => unit.get(k) ?? k, ...(asked === undefined ? {} : { asked }) };
  const state = M.stateOf(world, lines, learner, { levels: LEVELS, knownShare: 1, openAt: null });
  return { world, cards, marks, state };
}

/** What `WorldLandscape.startCards(keys, title, true)` builds and `RevisionRun` starts — with the given scope. */
function runReview(w, keys, scope) {
  const list = w.cards.filter((c) => keys.includes(c.key) && M.reviewable(c.key, w.state));
  const plan = M.readPlan(list, { mode: 'temporal', order: 'general', pick: 'weighted', stackSize: 5, endWhenDone: true, horizon: REVIEW_QUIET });
  let s = M.start({ review: scope, plan, all: w.cards, deps: [], now: NOW, seed: 'empty', marks: w.marks });
  const first = s.current;
  const empty = M.emptyReason(s, NOW);
  const asked = [];
  for (let i = 0; i < 40 && s.current !== null && s.why?.reason !== 'ahead'; i += 1) { asked.push(s.current); s = M.answer(s, 1, NOW + (i + 1) * 1000).session; }
  return { first, empty, asked };
}

/* == 1. The cause and the fix ================================================================================================== */
{
  const w = open();
  const due = M.dueOf(w.state, 'A');
  check('map: A conquered by the model (no stored run)', w.state.places.get('A').conquered, true);
  check('map: „Powtórz (N)" offers the 4 due cards of A', [due.length, M.dueCount(w.state, 'A')], [4, 4]);
  /* The scope the run used before: stored runs only — none, so nothing is conquered there. */
  const scopeOf = (won) => ({ world: { cardPlaces: w.world.cardPlaces }, settings: { levels: LEVELS }, places: new Map([...w.world.places.keys()].map((p) => [p, { conquered: won(p) }])) });
  const runsOnly = scopeOf(() => false);
  const before = runReview(w, due, runsOnly);
  check('reproduction: with the runs-only scope the run asks 0 cards (the owner\'s screen)', [before.first, before.asked.length], [null, 0]);
  check('reproduction: … and says why instead of „all at 100 %"', before.empty, 'notReviewable');
  const after = runReview(w, due, w.state);
  check('fix: with the map\'s scope the run asks every due card', [after.first !== null, [...new Set(after.asked)].sort()], [true, A_KEYS]);
  check('fix: a run that asks is never „empty"', after.empty, null);
  /* The scope without the map (home, reminder): the model over the learner's answers — here won before the day of the change. */
  const answers = new Map(A_KEYS.map((k, i) => [`a${i}`, { key: k, at: NOW - 40 * DAY, correctness: 1, via: 'rev' }]));
  const eff = { levels: LEVELS, rules: [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }], knownShare: 1, openAt: 1 };
  const towers = M.learnerTowers({ docs: () => [] }, { world: w.world, lines: M.linesOf(w.world, []) }, w.cards, { progress: { answers, values: {} } }, eff, NOW).towers;
  const home = runReview(w, due, scopeOf((p) => towers.get(p)?.conquered === true));
  check('fix: without the map (home, reminder) the same towers → the same cards', [towers.get('A').conquered, towers.get('B').conquered, [...new Set(home.asked)].sort()], [true, false, A_KEYS]);
}

/* == 2. The count is what the run asks ========================================================================================= */
{
  const w = open({ groups: { 'q/A/0': 'g1', 'q/A/1': 'g1' } });
  const due = M.dueOf(w.state, 'A');
  const r = runReview(w, due, w.state);
  check('variants: dueOf keeps every variant (the run chooses), dueCount counts the group once', [due.length, M.dueCount(w.state, 'A')], [4, 3]);
  check('variants: the run asks as many questions as the button says', r.asked.length, M.dueCount(w.state, 'A'));
}
{
  const w = open({ implied: new Set(['q/A/3']) });
  check('implied: a card known through what builds on it is not counted (the run would not ask it)', [M.dueOf(w.state, 'A').includes('q/A/3'), M.dueCount(w.state, 'A')], [false, 3]);
}

/* 2026-12-26 (owner: "I clicked on repetition and then got an information that wasn't done by me") — only what was answered before */
{
  const w = open({ asked: (k) => k !== 'q/A/2' });
  check('never answered: a card never asked is no repetition, though its tower is conquered', [M.dueOf(w.state, 'A'), M.dueCount(w.state, 'A')], [['q/A/0', 'q/A/1', 'q/A/3'], 3]);
}

/* == 3. Nothing waits: the honest „all at 100 %" stays ======================================================================== */
{
  const w = open();
  const plan = M.readPlan(w.cards.filter((c) => A_KEYS.includes(c.key)), { mode: 'temporal', endWhenDone: true });
  const s = M.start({ review: w.state, plan, all: w.cards, deps: [], now: NOW, seed: 'k', marks: (k) => (A_KEYS.includes(k) ? [...w.marks(k), { at: NOW - 60_000, correctness: 1 }] : []) });
  check('nothing waits: no reason (the end screen keeps „all at 100 %")', M.emptyReason(s, NOW), null);
}

/* == 4. The map really passes its scope ========================================================================================= */
{
  const src = await readFile(join(process.cwd(), 'src/app/cogita/worldmap/WorldLandscape.tsx'), 'utf8');
  check('WorldLandscape.startCards starts a review with the map\'s state as its scope', /review: true, scope: state/.test(src), true);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
