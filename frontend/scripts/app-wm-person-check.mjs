/**
 * 2026-12-24 — PEOPLE WHO ASK BEFORE THEY TALK, WITHOUT A SCREEN (`worldmap/model/person.ts`; documentation/world-map/GUARDIANS-ORDER.md
 * §7), on small invented worlds only.
 *   1. personNeedsOf: `needs` absent → the map's towers; `[]` → open to everybody (null); towers and questions split
 *   2. named questions: exactly these are asked (a question entry → its groups; a card key; a group), equivalent ones once
 *   3. answered elsewhere first (review, laboratory, an unfinished challenge, a covered question): no longer asked; asked again when it
 *      is forgotten (below 10 % knowness, 2026-12-26); an answer on the own path does not count here either
 *   4. a needed tower without named questions: its widest questions (most covers), at most WIDEST_MAX; a conquered tower nothing
 *   5. complete knowledge → a speech bubble at once; `needs: []` and a story already begun → a bubble; else a lock
 *   6. a conversation: answers via VIA.talk; a wrong one changes nothing, a right one is kept (asked no more), the lock turns into a
 *      bubble; questions that cover others of the list come first
 *
 *   node scripts/app-wm-person-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-person-'));
const W = 'src/app/cogita/worldmap/';
await build({
  entryPoints: { m: `${W}model/index.ts` }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'm.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const MIN = 60_000, DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 27, 10);

/** spec: [[id, needs, number of groups]] — groups g/<id>/<i>, one card each (c/<group>); question entries q/<group>. */
function world(spec, { covers, questions, pathTargets } = {}) {
  const towers = [];
  const cardGroup = new Map();
  const questionGroups = new Map();
  for (const [id, needs, n] of spec) {
    const groups = Array.from({ length: n }, (_, i) => `g/${id}/${i}`);
    for (const g of groups) { cardGroup.set(`c/${g}`, g); questionGroups.set(`q/${g}`, [g]); }
    towers.push({ id, needs, groups });
  }
  for (const [q, gs] of Object.entries(questions ?? {})) questionGroups.set(q, gs);
  return M.buildModelWorld({ towers, cardGroup, questionGroups, ...(covers ? { covers: new Map(Object.entries(covers)) } : {}), ...(pathTargets ? { pathTargets: new Map(Object.entries(pathTargets)) } : {}) });
}
const ans = (g, at, c, via) => ({ key: `c/${g}`, group: g, at, correctness: c, ...(via === undefined ? {} : { via }) });
const isTowerOf = (mw) => (id) => mw.towers.has(id);

/* == 1. What a story needs ====================================================================================================== */
{
  const mw = world([['A', [], 3], ['B', ['A'], 3]]);
  const isTower = isTowerOf(mw);
  check('needs absent: the towers the map derives (towers only, once)', M.personNeedsOf(undefined, ['A', 'B', 'A', 'nope'], isTower), { towers: ['A', 'B'], questions: [] });
  check('needs []: open to everybody (null)', M.personNeedsOf([], ['A', 'B'], isTower), null);
  check('needs with towers and questions: split (the map\'s own list does not count then)', M.personNeedsOf(['A', 'q/g/B/1', 'q/g/B/1'], ['B'], isTower), { towers: ['A'], questions: ['q/g/B/1'] });
  check('groupsOfRef: a question entry, a card key, a group; unknown → nothing', [M.groupsOfRef(mw, 'q/g/A/1'), M.groupsOfRef(mw, 'c/g/A/2'), M.groupsOfRef(mw, 'g/B/0'), M.groupsOfRef(mw, 'q/unknown')], [['g/A/1'], ['g/A/2'], ['g/B/0'], []]);
}

/* == 2./3. Named questions: exactly these, only what is not known ===================================================================== */
{
  const mw = world([['A', [], 4], ['B', ['A'], 3]], { covers: { 'g/B/0': ['g/A/0'] }, questions: { 'q/two': ['g/A/2', 'g/A/3'] }, pathTargets: { 'flow-A': ['A'] } });
  const cw = M.challengeWorldOf(mw);
  const needs = { towers: [], questions: ['q/g/A/1', 'q/two', 'q/g/B/2'] };
  const fresh = M.buildModel(mw, [], T0);
  check('named questions: exactly these (a question with two groups asks both)', [...M.personAsks(cw, fresh, needs)].sort(), ['g/A/1', 'g/A/2', 'g/A/3', 'g/B/2']);
  const elsewhere = M.buildModel(mw, [ans('g/A/1', T0 - 2 * MIN, 1, 'rev-1'), ans('g/A/2', T0 - MIN, 1, 'worksheet:lab1'), ans('g/B/2', T0 - MIN, 0, 'rev-1')], T0);
  check('answered right elsewhere first (review, laboratory): no longer asked; a wrong one still is', [...M.personAsks(cw, elsewhere, needs)].sort(), ['g/A/3', 'g/B/2']);
  const unfinished = M.buildModel(mw, [ans('g/A/3', T0 - MIN, 1, M.VIA.challenge('unfinished'))], T0);
  check('an answer in an unfinished challenge (no mark) is known: not asked', M.personAsks(cw, unfinished, needs).includes('g/A/3'), false);
  const covered = M.buildModel(mw, [ans('g/B/0', T0 - MIN, 1, 'rev-1')], T0);
  check('a covered question (B/0 covers A/0) is known: not asked', M.personAsks(cw, covered, { towers: [], questions: ['q/g/A/0'] }), []);
  const later = M.advance(mw, elsewhere, T0 + 30 * DAY);
  const own = M.buildModel(mw, [ans('g/A/1', T0 - MIN, 1, 'flow-A')], T0);
  check('an answer on the own path is not known here: still asked', M.personAsks(cw, own, needs).includes('g/A/1'), true);
  const nextDay = M.advance(mw, elsewhere, T0 + DAY);
  check('… a day later still known (one right answer holds 27 h 45 min): the same as at once', [...M.personAsks(cw, nextDay, needs)].sort(), ['g/A/3', 'g/B/2']);
  check('forgotten knowledge (below 10 %) is asked again', [...M.personAsks(cw, later, needs)].sort(), ['g/A/1', 'g/A/2', 'g/A/3', 'g/B/2']);
  const twins = world([['A', [], 3]], { covers: { 'g/A/0': ['g/A/1'], 'g/A/1': ['g/A/0'] } });
  check('two questions that cover each other (the same fact) are asked once', M.personAsks(M.challengeWorldOf(twins), M.buildModel(twins, [], T0), { towers: [], questions: ['q/g/A/0', 'q/g/A/1', 'q/g/A/2'] }), ['g/A/0', 'g/A/2']);
}

/* == 4. A needed tower without named questions: its widest ≤ WIDEST_MAX ============================================================= */
{
  const mw = world([['A', [], 6]], { covers: { 'g/A/1': ['g/A/0'], 'g/A/4': ['g/A/2', 'g/A/3'], 'g/A/5': ['g/A/4'] } });
  const cw = M.challengeWorldOf(mw);
  check('widest: most covers first (A/5 → A/4 → A/2, A/3; A/4; A/1), at most WIDEST_MAX', [M.widestOf(cw, 'A'), M.WIDEST_MAX], [['g/A/5', 'g/A/4', 'g/A/1'], 3]);
  check('a needed tower: its widest questions, the covering ones first', M.personAsks(cw, M.buildModel(mw, [], T0), { towers: ['A'], questions: [] }), ['g/A/5', 'g/A/4', 'g/A/1']);
  const plain = world([['P', [], 5]]);
  check('without covers: the later questions of the tower (they build on more), at most three', M.widestOf(M.challengeWorldOf(plain), 'P'), ['g/P/4', 'g/P/3', 'g/P/2']);
  const won = M.buildModel(plain, plain.towers.get('P').groups.map((g, i) => ans(g, T0 - 10 * MIN + i, 1, 'rev-1')), T0);
  check('a conquered needed tower asks nothing', M.personAsks(M.challengeWorldOf(plain), won, { towers: ['P'], questions: [] }), []);
  const small = world([['S', [], 2]]);
  check('a tower with fewer questions: all of them', [...M.widestOf(M.challengeWorldOf(small), 'S')].sort(), ['g/S/0', 'g/S/1']);
}

/* == 5. Bubble or lock ============================================================================================================= */
{
  const mw = world([['A', [], 3]]);
  const cw = M.challengeWorldOf(mw);
  const needs = { towers: [], questions: ['q/g/A/0', 'q/g/A/1'] };
  const knows = M.buildModel(mw, [ans('g/A/0', T0 - 2 * MIN, 1, 'rev-1'), ans('g/A/1', T0 - MIN, 1, 'rev-1')], T0);
  check('knowledge complete: a speech bubble at once, nothing asked', M.storyTalk(cw, knows, needs), { talk: 'bubble', asks: [] });
  check('something missing: a lock with what is missing', M.storyTalk(cw, M.buildModel(mw, [], T0), needs), { talk: 'lock', asks: ['g/A/0', 'g/A/1'] });
  check('needs []: always a bubble', M.storyTalk(cw, M.buildModel(mw, [], T0), null), { talk: 'bubble', asks: [] });
  check('a story already begun: a bubble (nothing one had is taken away)', M.storyTalk(cw, M.buildModel(mw, [], T0), needs, { begun: true }), { talk: 'bubble', asks: [] });
}

/* == 6. A conversation ============================================================================================================= */
{
  const mw = world([['A', [], 3], ['B', ['A'], 2]], { covers: { 'g/B/1': ['g/A/2'] } });
  const cw = M.challengeWorldOf(mw);
  const needs = { towers: [], questions: ['q/g/A/2', 'q/g/B/1', 'q/g/A/0'] };
  const answers = [];
  const model = (t) => M.buildModel(mw, answers, t);
  check('covering questions first (B/1 covers A/2 of the list)', M.personAsks(cw, model(T0), needs), ['g/B/1', 'g/A/2', 'g/A/0']);
  const via = M.VIA.talk('story-1', 'talk 1');
  answers.push(ans('g/B/1', T0 + MIN, 0, via));
  const wrong = model(T0 + MIN + 1);
  check('a wrong answer has no consequence: the same questions, nothing lost, still a lock', [M.storyTalk(cw, wrong, needs).talk, [...M.personAsks(cw, wrong, needs)].sort()], ['lock', ['g/A/0', 'g/A/2', 'g/B/1']]);
  answers.push(ans('g/B/1', T0 + 2 * MIN, 1, via));
  const right = model(T0 + 2 * MIN + 1);
  check('a right answer is kept: it and what it covers are asked no more (leave and come back: the same)', M.personAsks(cw, right, needs), ['g/A/0']);
  check('talk answers are ordinary answers (source helper)', right.answers.get('g/B/1').map((a) => a.source), ['helper', 'helper']);
  answers.push(ans('g/A/0', T0 + 3 * MIN, 1, via));
  check('the last one answered: the lock turns into a speech bubble', M.storyTalk(cw, model(T0 + 3 * MIN + 1), needs), { talk: 'bubble', asks: [] });
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
